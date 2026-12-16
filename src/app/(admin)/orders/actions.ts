"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { action } from "@/server/actions/safe-action";
import { transitionOrder } from "@/server/services/orders/lifecycle";
import { getOrderDetail } from "@/server/services/orders/queries";
import { getSettings } from "@/server/services/business";
import { formatters } from "@/lib/format";
import { parseOrderNotes } from "@/lib/order-notes";
import { buildGoogleMapsDirectionsUrl } from "@/lib/website-config";
import { createRefund, decideRefund, recordPayment, RefundInput, RecordPaymentInput } from "@/server/services/payments";
import { audit } from "@/server/audit";
import { resolveNotification } from "@/server/services/notifications";
import { notFound } from "@/server/errors";

export const transitionAction = action(
  {
    schema: z.object({ orderId: z.uuid(), to: z.enum(["confirmed", "accepted", "preparing", "ready", "completed", "cancelled"]), reason: z.string().trim().max(300).optional() }),
  },
  async (input, actor) => {
    await transitionOrder(db, actor, input.orderId, input.to, { reason: input.reason });
    return null;
  },
);

export const paymentAction = action({ schema: RecordPaymentInput }, async (input, actor) => recordPayment(db, actor, input));

export const refundAction = action({ schema: RefundInput, permission: "orders.refund" }, async (input, actor) => createRefund(db, actor, input));

export const decideRefundAction = action(
  { schema: z.object({ refundId: z.uuid(), approve: z.boolean() }), permission: "orders.refund_approve" },
  async (input, actor) => {
    await decideRefund(db, actor, input.refundId, input.approve);
    return null;
  },
);

export const markReviewedAction = action(
  { schema: z.object({ orderId: z.uuid(), reason: z.string().trim().min(3).max(300) }), permission: "orders.manage" },
  async (input, actor) => {
    await db.transaction(async (tx) => {
      const [o] = await tx
        .update(s.orders)
        .set({ needsReview: false })
        .where(and(eq(s.orders.id, input.orderId), eq(s.orders.businessId, actor.businessId)))
        .returning();
      if (!o) throw notFound("Order");
      await resolveNotification(tx, actor.businessId, `order_review:${o.id}`);
      await resolveNotification(tx, actor.businessId, `refund_needed:${o.id}`);
      await audit(tx, actor, { action: "order.reviewed", entityType: "order", entityId: o.id, summary: `${o.orderNumber}: ${input.reason}`, before: { reviewReason: o.reviewReason } });
    });
    return null;
  },
);

export const getRiderDispatchAction = action(
  { schema: z.object({ orderId: z.uuid() }), permission: "orders.view" },
  async (input, actor) => {
    const [detail, settings] = await Promise.all([
      getOrderDetail(db, actor.businessId, input.orderId),
      getSettings(db, actor.businessId),
    ]);
    if (!detail) throw notFound("Order");
    const o = detail.order;
    const f = formatters(settings);
    const parsed = parseOrderNotes(o.notes);
    const mapUrl = buildGoogleMapsDirectionsUrl(parsed.mapUrl, o.deliveryAddress);
    const duePaise = Math.max(0, o.totalPaise - o.paidPaise);

    return {
      orderId: o.id,
      orderNumber: o.orderNumber,
      businessName: settings.displayName,
      placedAt: f.dateTime(o.placedAt),
      fulfillment: o.fulfillment,
      status: o.status,
      paymentStatus: o.paymentStatus,
      totalPaise: o.totalPaise,
      paidPaise: o.paidPaise,
      duePaise,
      totalFormatted: f.money(o.totalPaise),
      dueFormatted: f.money(duePaise),
      customerName: o.customerName || "Guest",
      customerPhone: o.customerPhone || null,
      deliveryAddress: o.deliveryAddress || null,
      mapUrl,
      kitchenNote: parsed.kitchenNote || null,
      items: detail.items.map((item) => ({
        name: item.name,
        variantName: item.variantName,
        quantity: item.quantity,
        lineTotalFormatted: f.money(item.lineTotalPaise),
        modifiers: item.modifiers.map((m) => m.name),
      })),
    };
  },
);
