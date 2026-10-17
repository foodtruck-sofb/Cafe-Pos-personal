import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db, Tx } from "../db/create";
import * as s from "../db/schema";
import type { PaymentMethod } from "../db/schema";
import { derivePaymentStatus } from "@/lib/order-status";
import { actorUserId, can, type Actor } from "../actor";
import { audit } from "../audit";
import { forbidden, invalid, isUniqueViolation, notFound } from "../errors";
import { getSettings } from "./business";
import { transitionOrder } from "./orders/lifecycle";
import { awardLoyaltyForOrder, reverseLoyaltyForOrder } from "./customers";
import { raiseNotification } from "./notifications";

/** Recomputes paid/refunded amounts and payment status from the payment & refund ledgers. */
export async function refreshPaymentStatus(tx: Tx, orderId: string) {
  const [agg] = await tx
    .select({
      paid: sql<string>`coalesce(sum(${s.payments.amountPaise}) filter (where ${s.payments.status} = 'succeeded'), 0)`,
      pending: sql<number>`count(*) filter (where ${s.payments.status} = 'pending')`,
    })
    .from(s.payments)
    .where(eq(s.payments.orderId, orderId));
  const [ref] = await tx
    .select({
      refunded: sql<string>`coalesce(sum(${s.refunds.amountPaise}) filter (where ${s.refunds.status} = 'succeeded'), 0)`,
    })
    .from(s.refunds)
    .where(eq(s.refunds.orderId, orderId));
  const [order] = await tx.select({ total: s.orders.totalPaise }).from(s.orders).where(eq(s.orders.id, orderId));
  const paid = Number(agg.paid);
  const refunded = Number(ref.refunded);
  const status = derivePaymentStatus(order.total, paid, refunded, Number(agg.pending) > 0);
  await tx.update(s.orders).set({ paidPaise: paid, refundedPaise: refunded, paymentStatus: status, updatedAt: new Date() }).where(eq(s.orders.id, orderId));
  return { paid, refunded, status, total: order.total };
}

export async function openCashSessionId(tx: Db | Tx, businessId: string): Promise<string | null> {
  const [row] = await tx
    .select({ id: s.cashSessions.id })
    .from(s.cashSessions)
    .where(and(eq(s.cashSessions.businessId, businessId), eq(s.cashSessions.status, "open")))
    .limit(1);
  return row?.id ?? null;
}

export const RecordPaymentInput = z.object({
  orderId: z.uuid(),
  method: z.enum(["cash", "upi", "card", "wallet", "other", "marketplace"]),
  amountPaise: z.number().int().positive(),
  tenderedPaise: z.number().int().positive().optional(),
  reference: z.string().trim().max(100).optional(),
  idempotencyKey: z.string().min(8).max(100),
  offline: z.boolean().default(false),
});

/**
 * Staff-recorded payment (cash, UPI/card confirmed on a separate terminal or app).
 * Recorded as "staff_recorded" — never presented as provider-verified.
 */
export async function recordPayment(db: Db, actor: Actor, raw: z.input<typeof RecordPaymentInput>) {
  const input = RecordPaymentInput.parse(raw);
  if (!(can(actor, "pos.operate") || can(actor, "orders.manage"))) throw forbidden();
  if (input.method === "marketplace" && !can(actor, "orders.manage")) throw forbidden();
  try {
    return await db.transaction(async (tx) => {
      const [dup] = await tx
        .select()
        .from(s.payments)
        .where(and(eq(s.payments.businessId, actor.businessId), eq(s.payments.idempotencyKey, input.idempotencyKey)));
      if (dup) return { paymentId: dup.id, changePaise: dup.changePaise ?? 0, duplicate: true };

      const [order] = await tx
        .select()
        .from(s.orders)
        .where(and(eq(s.orders.id, input.orderId), eq(s.orders.businessId, actor.businessId)))
        .for("update");
      if (!order) throw notFound("Order");
      if (order.status === "cancelled") throw invalid("This order is cancelled.");
      const settings = await getSettings(tx, actor.businessId);
      if (input.method !== "marketplace" && !settings.enabledPaymentMethods.includes(input.method)) {
        throw invalid(`${input.method.toUpperCase()} payments are disabled in settings.`);
      }
      const outstanding = order.totalPaise - order.paidPaise;
      if (outstanding <= 0) throw invalid("This order is already fully paid.");
      let amount = input.amountPaise;
      let change = 0;
      if (input.method === "cash") {
        const tendered = input.tenderedPaise ?? input.amountPaise;
        amount = Math.min(tendered, outstanding);
        change = tendered - amount;
      } else if (amount > outstanding) {
        throw invalid(`Amount exceeds the outstanding ₹${(outstanding / 100).toFixed(2)}.`);
      }
      const cashSessionId = input.method === "cash" ? await openCashSessionId(tx, actor.businessId) : null;
      if (input.method === "cash" && !cashSessionId && !input.offline) {
        throw invalid("Open a cash session (Cash & Daily Close) before taking cash.");
      }

      const [payment] = await tx
        .insert(s.payments)
        .values({
          businessId: actor.businessId,
          orderId: order.id,
          method: input.method as PaymentMethod,
          provider: input.method === "marketplace" ? "marketplace" : "manual",
          status: "succeeded",
          amountPaise: amount,
          currency: settings.currency,
          tenderedPaise: input.method === "cash" ? (input.tenderedPaise ?? amount) : null,
          changePaise: input.method === "cash" ? change : null,
          reference: input.reference ?? null,
          verification: input.offline ? "offline_unverified" : input.method === "marketplace" ? "marketplace_settlement" : "staff_recorded",
          idempotencyKey: input.idempotencyKey,
          cashSessionId,
          reconciliationStatus: input.method === "cash" ? "not_applicable" : "unreconciled",
          recordedBy: actorUserId(actor),
          succeededAt: new Date(),
        })
        .returning();

      const st = await refreshPaymentStatus(tx, order.id);
      if (st.status === "paid") {
        if (order.status === "pending_payment") await transitionOrder(tx, { kind: "system", businessId: actor.businessId, name: "Payment" }, order.id, "confirmed");
        await awardLoyaltyForOrder(tx, actor.businessId, order.id);
      }
      await audit(tx, actor, {
        action: "payment.recorded",
        entityType: "order",
        entityId: order.id,
        summary: `${order.orderNumber}: ${input.method} ₹${(amount / 100).toFixed(2)}${change ? `, change ₹${(change / 100).toFixed(2)}` : ""}`,
        after: { paymentId: payment.id, method: input.method, amountPaise: amount, verification: payment.verification },
      });
      return { paymentId: payment.id, changePaise: change, duplicate: false, paymentStatus: st.status };
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      const [dup] = await db.select().from(s.payments).where(and(eq(s.payments.businessId, actor.businessId), eq(s.payments.idempotencyKey, input.idempotencyKey)));
      if (dup) return { paymentId: dup.id, changePaise: dup.changePaise ?? 0, duplicate: true };
    }
    throw err;
  }
}

export const RefundInput = z.object({
  orderId: z.uuid(),
  amountPaise: z.number().int().positive(),
  method: z.enum(["cash", "upi", "card", "wallet", "other", "online", "marketplace"]),
  reason: z.string().trim().min(3, "Give a reason.").max(300),
  idempotencyKey: z.string().min(8).max(100),
});

/**
 * Records a refund. Above the configured threshold, refunds by users without approval rights wait for approval.
 * A refund never puts consumed ingredients back into stock.
 */
export async function createRefund(db: Db, actor: Actor, raw: z.input<typeof RefundInput>) {
  const input = RefundInput.parse(raw);
  if (!can(actor, "orders.refund")) throw forbidden("You need permission to issue refunds.");
  return db.transaction(async (tx) => {
    const [dup] = await tx.select().from(s.refunds).where(and(eq(s.refunds.businessId, actor.businessId), eq(s.refunds.idempotencyKey, input.idempotencyKey)));
    if (dup) return { refundId: dup.id, status: dup.status, duplicate: true };
    const [order] = await tx
      .select()
      .from(s.orders)
      .where(and(eq(s.orders.id, input.orderId), eq(s.orders.businessId, actor.businessId)))
      .for("update");
    if (!order) throw notFound("Order");
    const [pendingRow] = await tx
      .select({ pending: sql<string>`coalesce(sum(${s.refunds.amountPaise}),0)` })
      .from(s.refunds)
      .where(and(eq(s.refunds.orderId, order.id), eq(s.refunds.status, "pending_approval")));
    const refundable = order.paidPaise - order.refundedPaise - Number(pendingRow.pending);
    if (input.amountPaise > refundable) throw invalid(`At most ₹${(Math.max(0, refundable) / 100).toFixed(2)} can be refunded on this order.`);
    const settings = await getSettings(tx, actor.businessId);
    const needsApproval = input.amountPaise > settings.refundApprovalThresholdPaise && !can(actor, "orders.refund_approve");
    const cashSessionId = input.method === "cash" ? await openCashSessionId(tx, actor.businessId) : null;
    if (input.method === "cash" && !cashSessionId && !needsApproval) throw invalid("Open a cash session to refund cash.");
    const taxShare = order.totalPaise > 0 ? Math.round((order.taxPaise * input.amountPaise) / order.totalPaise) : 0;

    const [refund] = await tx
      .insert(s.refunds)
      .values({
        businessId: actor.businessId,
        orderId: order.id,
        amountPaise: input.amountPaise,
        taxPaise: taxShare,
        method: input.method as PaymentMethod,
        status: needsApproval ? "pending_approval" : "succeeded",
        reason: input.reason,
        idempotencyKey: input.idempotencyKey,
        cashSessionId,
        requestedBy: actorUserId(actor),
        approvedBy: needsApproval ? null : actorUserId(actor),
        completedAt: needsApproval ? null : new Date(),
      })
      .returning();

    if (!needsApproval) await afterRefundSucceeded(tx, actor.businessId, order.id);
    else {
      await raiseNotification(tx, actor.businessId, {
        type: "approval_required",
        severity: "warning",
        title: `Refund approval needed: ${order.orderNumber}`,
        body: `₹${(input.amountPaise / 100).toFixed(2)} — ${input.reason}`,
        link: `/orders/${order.id}`,
        dedupeKey: `refund_approval:${refund.id}`,
      });
    }
    await audit(tx, actor, {
      action: needsApproval ? "refund.requested" : "refund.issued",
      entityType: "order",
      entityId: order.id,
      summary: `${order.orderNumber}: refund ₹${(input.amountPaise / 100).toFixed(2)} via ${input.method} — ${input.reason}`,
      after: { refundId: refund.id, status: refund.status },
    });
    return { refundId: refund.id, status: refund.status, duplicate: false };
  });
}

async function afterRefundSucceeded(tx: Tx, businessId: string, orderId: string) {
  const st = await refreshPaymentStatus(tx, orderId);
  if (st.status === "refunded") await reverseLoyaltyForOrder(tx, orderId);
}

export async function decideRefund(db: Db, actor: Actor, refundId: string, approve: boolean) {
  if (!can(actor, "orders.refund_approve")) throw forbidden();
  return db.transaction(async (tx) => {
    const [r] = await tx
      .select()
      .from(s.refunds)
      .where(and(eq(s.refunds.id, refundId), eq(s.refunds.businessId, actor.businessId)))
      .for("update");
    if (!r) throw notFound("Refund");
    if (r.status !== "pending_approval") throw invalid("This refund was already decided.");
    if (approve && r.method === "cash") {
      const sessionId = await openCashSessionId(tx, actor.businessId);
      if (!sessionId) throw invalid("Open a cash session to pay out a cash refund.");
      await tx.update(s.refunds).set({ cashSessionId: sessionId }).where(eq(s.refunds.id, r.id));
    }
    await tx
      .update(s.refunds)
      .set({ status: approve ? "succeeded" : "rejected", approvedBy: actorUserId(actor), completedAt: new Date() })
      .where(eq(s.refunds.id, r.id));
    if (approve) await afterRefundSucceeded(tx, actor.businessId, r.orderId);
    await audit(tx, actor, { action: approve ? "refund.approved" : "refund.rejected", entityType: "order", entityId: r.orderId, summary: `Refund ₹${(r.amountPaise / 100).toFixed(2)} ${approve ? "approved" : "rejected"}` });
  });
}
