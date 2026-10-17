"use server";

import { and, desc, eq, ilike, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { action } from "@/server/actions/safe-action";
import { createOrder, CreateOrderInput, quoteOrder } from "@/server/services/orders/create";
import { recordPayment } from "@/server/services/payments";
import { transitionOrder } from "@/server/services/orders/lifecycle";
import { loadChannelMenu } from "@/server/services/menu";
import { openCashSessionId } from "@/server/services/payments";
import { invalid } from "@/server/errors";

const PaymentEntry = z.object({
  method: z.enum(["cash", "upi", "card", "wallet", "other", "marketplace"]),
  amountPaise: z.number().int().positive(),
  tenderedPaise: z.number().int().positive().optional(),
  reference: z.string().trim().max(100).optional(),
  idempotencyKey: z.string().min(8).max(100),
});

const CheckoutInput = z.object({
  order: CreateOrderInput,
  payments: z.array(PaymentEntry).max(6).default([]),
  resumeDraftId: z.uuid().optional(),
});

/**
 * Creates the order and records each payment. Every step is idempotent, so a retry after a
 * network failure completes the same order instead of duplicating it.
 */
export const checkoutAction = action({ schema: CheckoutInput, permission: "pos.operate" }, async (input, actor) => {
  const offline = !!input.order.offline;
  const cashSessionId = await openCashSessionId(db, actor.businessId);
  const order = await createOrder(db, actor, input.order, { source: "pos", cashSessionId });
  const results: { method: string; changePaise: number }[] = [];
  for (const p of input.payments) {
    const r = await recordPayment(db, actor, { orderId: order.id, ...p, offline });
    results.push({ method: p.method, changePaise: r.changePaise });
  }
  if (input.resumeDraftId && input.resumeDraftId !== order.id) {
    const [draft] = await db.select({ status: s.orders.status }).from(s.orders).where(and(eq(s.orders.id, input.resumeDraftId), eq(s.orders.businessId, actor.businessId)));
    if (draft?.status === "draft") await transitionOrder(db, actor, input.resumeDraftId, "cancelled", { reason: `Resumed as order ${order.orderNumber}` });
  }
  const [row] = await db.select({ paymentStatus: s.orders.paymentStatus, paidPaise: s.orders.paidPaise }).from(s.orders).where(eq(s.orders.id, order.id));
  return { ...order, payments: results, paymentStatus: row.paymentStatus, paidPaise: row.paidPaise };
});

export const holdAction = action({ schema: CreateOrderInput, permission: "pos.operate" }, async (input, actor) => {
  return createOrder(db, actor, { ...input, hold: true }, { source: "pos" });
});

export const menuAction = action({ schema: z.object({ channelId: z.uuid() }), permission: "pos.operate" }, async ({ channelId }, actor) => {
  return loadChannelMenu(db, actor.businessId, channelId);
});

export const quoteAction = action(
  { schema: CreateOrderInput.pick({ channelId: true, items: true, couponCode: true, locationId: true }), permission: "pos.operate" },
  async (input, actor) => quoteOrder(db, actor, input),
);

export const heldOrdersAction = action({ schema: z.object({}), permission: "pos.operate" }, async (_i, actor) => {
  const drafts = await db
    .select({ id: s.orders.id, orderNumber: s.orders.orderNumber, totalPaise: s.orders.totalPaise, customerName: s.orders.customerName, notes: s.orders.notes, createdAt: s.orders.createdAt, channelId: s.orders.channelId })
    .from(s.orders)
    .where(and(eq(s.orders.businessId, actor.businessId), eq(s.orders.status, "draft")))
    .orderBy(desc(s.orders.createdAt))
    .limit(30);
  const items = drafts.length
    ? await db
        .select({ orderId: s.orderItems.orderId, id: s.orderItems.id, variantId: s.orderItems.variantId, quantity: s.orderItems.quantity, notes: s.orderItems.notes })
        .from(s.orderItems)
        .where(inArray(s.orderItems.orderId, drafts.map((d) => d.id)))
    : [];
  const mods = items.length
    ? await db
        .select({ orderItemId: s.orderItemModifiers.orderItemId, optionId: s.orderItemModifiers.modifierOptionId })
        .from(s.orderItemModifiers)
        .where(inArray(s.orderItemModifiers.orderItemId, items.map((i) => i.id)))
    : [];
  return drafts.map((d) => ({
    ...d,
    createdAt: d.createdAt.toISOString(),
    items: items
      .filter((i) => i.orderId === d.id)
      .map((i) => ({ variantId: i.variantId!, quantity: i.quantity, notes: i.notes ?? undefined, modifierOptionIds: mods.filter((m) => m.orderItemId === i.id && m.optionId).map((m) => m.optionId!) })),
  }));
});

export const discardHeldAction = action({ schema: z.object({ orderId: z.uuid() }), permission: "pos.operate" }, async ({ orderId }, actor) => {
  const [o] = await db.select({ status: s.orders.status }).from(s.orders).where(and(eq(s.orders.id, orderId), eq(s.orders.businessId, actor.businessId)));
  if (o?.status !== "draft") throw invalid("Only held orders can be discarded here.");
  await transitionOrder(db, actor, orderId, "cancelled", { reason: "Held cart discarded" });
  return null;
});

export const customerLookupAction = action({ schema: z.object({ q: z.string().trim().min(3).max(40) }), permission: "pos.operate" }, async ({ q }, actor) => {
  const digits = q.replace(/[^\d]/g, "");
  return db
    .select({ id: s.customers.id, name: s.customers.name, phone: s.customers.phone, points: s.customers.pointsBalance })
    .from(s.customers)
    .where(and(eq(s.customers.businessId, actor.businessId), or(digits.length >= 3 ? ilike(s.customers.phone, `%${digits}%`) : undefined, ilike(s.customers.name, `%${q}%`))))
    .limit(8);
});

export const recentOrdersAction = action({ schema: z.object({}), permission: "pos.operate" }, async (_i, actor) => {
  const rows = await db
    .select({ id: s.orders.id, orderNumber: s.orders.orderNumber, totalPaise: s.orders.totalPaise, status: s.orders.status, paymentStatus: s.orders.paymentStatus, placedAt: s.orders.placedAt, paidPaise: s.orders.paidPaise })
    .from(s.orders)
    .where(and(eq(s.orders.businessId, actor.businessId), inArray(s.orders.status, ["pending_payment", "confirmed", "accepted", "preparing", "ready", "completed"])))
    .orderBy(desc(s.orders.placedAt))
    .limit(20);
  return rows.map((r) => ({ ...r, placedAt: r.placedAt.toISOString() }));
});

export const collectPaymentAction = action(
  { schema: PaymentEntry.extend({ orderId: z.uuid() }), permission: "pos.operate" },
  async (input, actor) => recordPayment(db, actor, input),
);
