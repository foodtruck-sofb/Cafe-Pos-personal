import { and, eq, lt, sql } from "drizzle-orm";
import type { Db, Tx } from "../../db/create";
import * as s from "../../db/schema";
import type { OrderStatus } from "../../db/schema";
import { canTransition, reached, STATUS_LABEL } from "@/lib/order-status";
import { actorUserId, can, type Actor } from "../../actor";
import { audit } from "../../audit";
import { conflict, forbidden, invalid, logError, notFound } from "../../errors";
import { getSettings } from "../business";
import { deductInventoryForOrder, reverseOrderConsumption } from "../inventory";
import { raiseNotification } from "../notifications";
import { reverseLoyaltyForOrder } from "../customers";
import { releaseCouponRedemptions } from "../promotions";
import { sendOrderStatusPushToCustomer } from "../push";

const KITCHEN_TARGETS: OrderStatus[] = ["accepted", "preparing", "ready"];

function assertMayTransition(actor: Actor, to: OrderStatus) {
  if (actor.kind === "system" || actor.kind === "provider") return;
  if (actor.kind === "device") {
    if (actor.deviceType === "kds" && (KITCHEN_TARGETS.includes(to) || to === "completed")) return;
    throw forbidden();
  }
  if (actor.kind !== "user") throw forbidden();
  if (to === "cancelled") return; // depends on the current status; checked after loading the order
  if (KITCHEN_TARGETS.includes(to)) {
    if (!can(actor, "kitchen.operate") && !can(actor, "orders.manage")) throw forbidden();
    return;
  }
  if (!can(actor, "orders.manage") && !can(actor, "pos.operate")) throw forbidden();
}

/**
 * Moves an order through its lifecycle. Applies side effects atomically:
 * stock deduction at the configured consumption point, stock reversal for early cancellation
 * (per policy), timestamps, history and audit.
 */
export async function transitionOrder(
  db: Db | Tx,
  actor: Actor,
  orderId: string,
  to: OrderStatus,
  opts: { reason?: string; expectedFrom?: OrderStatus } = {},
) {
  assertMayTransition(actor, to);
  const run = async (tx: Tx) => {
    const [order] = await tx
      .select()
      .from(s.orders)
      .where(and(eq(s.orders.id, orderId), eq(s.orders.businessId, actor.businessId)))
      .for("update");
    if (!order) throw notFound("Order");
    if (order.status === to) return order; // idempotent repeat (e.g. double-tap on KDS)
    if (opts.expectedFrom && order.status !== opts.expectedFrom) throw conflict(`Order is now "${STATUS_LABEL[order.status]}". Refresh and try again.`);
    if (!canTransition(order.status, to)) throw invalid(`Can't move an order from "${STATUS_LABEL[order.status]}" to "${STATUS_LABEL[to]}".`);
    if (to === "cancelled") {
      // Discarding a held (never placed) cart is a POS action; cancelling a placed order needs orders.cancel.
      const allowed = order.status === "draft" ? can(actor, "pos.operate") || can(actor, "orders.cancel") : can(actor, "orders.cancel");
      if (actor.kind !== "system" && actor.kind !== "provider" && !allowed) throw forbidden("You need permission to cancel orders.");
      if (!opts.reason || opts.reason.trim().length < 3) throw invalid("A cancellation reason is required.");
    }

    const settings = await getSettings(tx, actor.businessId);
    const now = new Date();
    const patch: Partial<typeof s.orders.$inferInsert> = { status: to, updatedAt: now };
    if (to === "confirmed") patch.confirmedAt = now;
    if (to === "accepted") patch.acceptedAt = now;
    if (to === "ready") patch.readyAt = now;
    if (to === "completed") patch.completedAt = now;
    if (to === "cancelled") Object.assign(patch, { cancelledAt: now, cancelledBy: actorUserId(actor), cancelReason: opts.reason });
    await tx.update(s.orders).set(patch).where(eq(s.orders.id, order.id));

    if (KITCHEN_TARGETS.includes(to) || to === "completed") {
      const itemStatus = to === "ready" || to === "completed" ? "ready" : to === "preparing" ? "preparing" : null;
      if (itemStatus) {
        await tx
          .update(s.orderItems)
          .set({ prepStatus: itemStatus })
          .where(and(eq(s.orderItems.orderId, order.id), sql`${s.orderItems.prepStatus} not in ('voided','served','ready')`));
      }
    }

    if (to !== "cancelled" && reached(to, settings.inventoryConsumptionPoint)) {
      // The order is already placed (often paid): never block it on a stock shortage.
      await deductInventoryForOrder(tx, actor.businessId, order.id, actorUserId(actor), { allowShortfall: true });
    }

    if (to === "cancelled") {
      const wasPrepStarted = reached(order.status, "preparing");
      if (order.inventoryDeductedAt && !wasPrepStarted && settings.reverseStockOnCancelBeforePrep) {
        await reverseOrderConsumption(tx, actor.businessId, order.id, actorUserId(actor));
      }
      await reverseLoyaltyForOrder(tx, order.id);
      await releaseCouponRedemptions(tx, order.id);
      if (order.paidPaise - order.refundedPaise > 0) {
        await tx.update(s.orders).set({ needsReview: true, reviewReason: "Cancelled after payment — refund required" }).where(eq(s.orders.id, order.id));
        await raiseNotification(tx, actor.businessId, {
          type: "order_review",
          severity: "warning",
          title: `Refund needed for cancelled order ${order.orderNumber}`,
          body: `₹${((order.paidPaise - order.refundedPaise) / 100).toFixed(2)} was paid before cancellation.`,
          link: `/orders/${order.id}`,
          dedupeKey: `refund_needed:${order.id}`,
        });
      }
    }

    await tx.insert(s.orderStatusHistory).values({
      orderId: order.id,
      fromStatus: order.status,
      toStatus: to,
      source: actor.kind,
      actorId: actorUserId(actor),
      note: opts.reason ?? null,
    });
    await audit(tx, actor, {
      action: `order.${to}`,
      entityType: "order",
      entityId: order.id,
      summary: `${order.orderNumber}: ${STATUS_LABEL[order.status]} → ${STATUS_LABEL[to]}${opts.reason ? ` (${opts.reason})` : ""}`,
      before: { status: order.status },
      after: { status: to },
    });
    return { ...order, status: to };
  };
  // Inside an existing transaction this becomes a savepoint.
  const updated = await (db as Db).transaction(run);
  if (
    updated.customerId &&
    (to === "accepted" || to === "preparing" || to === "ready" || to === "completed")
  ) {
    const titleMap: Record<string, string> = {
      accepted: `Order #${updated.orderNumber} Accepted!`,
      preparing: `🔥 Firing Up Order #${updated.orderNumber}`,
      ready: updated.fulfillment === "pickup" ? `✅ Order #${updated.orderNumber} Ready for Pickup!` : `🛵 Order #${updated.orderNumber} Out / Ready!`,
      completed: `🎉 Order #${updated.orderNumber} Completed — Enjoy!`,
    };
    const bodyMap: Record<string, string> = {
      accepted: "Our kitchen received your order and will start grilling shortly.",
      preparing: "Your fresh charcoal items are on the grill right now.",
      ready: updated.fulfillment === "pickup" ? "Your order is packed hot and waiting at the counter." : "Your order is packed hot and heading your way.",
      completed: "Thank you for ordering from Ash & Flames! Tap to rate your meal.",
    };
    sendOrderStatusPushToCustomer(db as Db, actor.businessId, updated.customerId, {
      title: titleMap[to],
      body: bodyMap[to],
      url: updated.publicToken ? `/o/${updated.publicToken}` : "/onlineorders/rewards",
      tag: `af-order-${updated.id}`,
    }).catch(() => undefined);
  }
  return updated;
}

/** Item-level prep status for kitchen stations; bumps the order to "ready" when every item is ready. */
export async function setItemPrepStatus(db: Db, actor: Actor, orderItemId: string, status: "preparing" | "ready" | "served") {
  assertMayTransition(actor, status === "preparing" ? "preparing" : "ready");
  return db.transaction(async (tx) => {
    const [item] = await tx
      .select({ id: s.orderItems.id, orderId: s.orderItems.orderId, businessId: s.orders.businessId, orderStatus: s.orders.status })
      .from(s.orderItems)
      .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
      .where(eq(s.orderItems.id, orderItemId))
      .for("update");
    if (!item || item.businessId !== actor.businessId) throw notFound("Order item");
    if (item.orderStatus === "cancelled" || item.orderStatus === "completed") throw invalid("This order is closed.");
    await tx.update(s.orderItems).set({ prepStatus: status }).where(eq(s.orderItems.id, orderItemId));
    if (status === "preparing" && (item.orderStatus === "confirmed" || item.orderStatus === "accepted")) {
      await transitionOrder(tx, actor, item.orderId, "preparing");
    }
    const [{ remaining }] = await tx
      .select({ remaining: sql<number>`count(*) filter (where ${s.orderItems.prepStatus} in ('pending','preparing'))` })
      .from(s.orderItems)
      .where(eq(s.orderItems.orderId, item.orderId));
    if (Number(remaining) === 0 && item.orderStatus !== "ready") {
      const [o] = await tx.select({ status: s.orders.status }).from(s.orders).where(eq(s.orders.id, item.orderId));
      if (o && canTransitionToReady(o.status)) await transitionOrder(tx, actor, item.orderId, "ready");
    }
  });
}

function canTransitionToReady(status: OrderStatus) {
  return status === "confirmed" || status === "accepted" || status === "preparing";
}

/** Kiosk/QR orders left unpaid this long are cancelled by the maintenance sweep. */
export const PENDING_PAYMENT_TTL_MINUTES = 30;

/**
 * Cancels abandoned pending-payment orders through the normal cancel path (releases coupons, history, audit).
 * Orders with a payment in flight (status "pending") or any money received are left for staff to resolve.
 */
export async function expireAbandonedOrders(db: Db, businessId: string, now = new Date()) {
  const cutoff = new Date(now.getTime() - PENDING_PAYMENT_TTL_MINUTES * 60_000);
  const stale = await db
    .select({ id: s.orders.id })
    .from(s.orders)
    .where(and(eq(s.orders.businessId, businessId), eq(s.orders.status, "pending_payment"), eq(s.orders.paymentStatus, "unpaid"), eq(s.orders.paidPaise, 0), lt(s.orders.placedAt, cutoff)));
  const actor: Actor = { kind: "system", businessId, name: "Order expiry" };
  let expired = 0;
  for (const o of stale) {
    try {
      await transitionOrder(db, actor, o.id, "cancelled", { reason: `Not paid within ${PENDING_PAYMENT_TTL_MINUTES} minutes`, expectedFrom: "pending_payment" });
      expired++;
    } catch (err) {
      // Usually a payment landed meanwhile (expectedFrom conflict); either way, keep sweeping.
      logError("orders.expire", err, { orderId: o.id });
    }
  }
  return expired;
}
