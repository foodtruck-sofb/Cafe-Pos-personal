"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { action } from "@/server/actions/safe-action";
import { transitionOrder } from "@/server/services/orders/lifecycle";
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
