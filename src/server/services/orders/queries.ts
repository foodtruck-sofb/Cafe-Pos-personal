import { and, asc, count, desc, eq, gte, ilike, inArray, lte, or } from "drizzle-orm";
import type { DbOrTx } from "../../db/create";
import * as s from "../../db/schema";

/** Full order with items, modifiers, taxes, charges, payments, refunds and history. */
export async function getOrderDetail(db: DbOrTx, businessId: string, orderId: string) {
  const [order] = await db
    .select({
      order: s.orders,
      channelName: s.salesChannels.name,
      channelCode: s.salesChannels.code,
      channelKind: s.salesChannels.kind,
      locationName: s.locations.name,
      createdByName: s.users.name,
    })
    .from(s.orders)
    .innerJoin(s.salesChannels, eq(s.salesChannels.id, s.orders.channelId))
    .leftJoin(s.locations, eq(s.locations.id, s.orders.locationId))
    .leftJoin(s.users, eq(s.users.id, s.orders.createdBy))
    .where(and(eq(s.orders.id, orderId), eq(s.orders.businessId, businessId)));
  if (!order) return null;
  const items = await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, orderId)).orderBy(asc(s.orderItems.createdAt));
  const [mods, taxes, charges, payments, refunds, history, fees] = await Promise.all([
    items.length ? db.select().from(s.orderItemModifiers).where(inArray(s.orderItemModifiers.orderItemId, items.map((i) => i.id))) : Promise.resolve([]),
    db.select().from(s.orderTaxes).where(eq(s.orderTaxes.orderId, orderId)),
    db.select().from(s.orderCharges).where(eq(s.orderCharges.orderId, orderId)),
    db
      .select({ payment: s.payments, recordedByName: s.users.name })
      .from(s.payments)
      .leftJoin(s.users, eq(s.users.id, s.payments.recordedBy))
      .where(eq(s.payments.orderId, orderId))
      .orderBy(asc(s.payments.createdAt)),
    db
      .select({ refund: s.refunds, requestedByName: s.users.name })
      .from(s.refunds)
      .leftJoin(s.users, eq(s.users.id, s.refunds.requestedBy))
      .where(eq(s.refunds.orderId, orderId))
      .orderBy(asc(s.refunds.createdAt)),
    db
      .select({ h: s.orderStatusHistory, actorName: s.users.name })
      .from(s.orderStatusHistory)
      .leftJoin(s.users, eq(s.users.id, s.orderStatusHistory.actorId))
      .where(eq(s.orderStatusHistory.orderId, orderId))
      .orderBy(desc(s.orderStatusHistory.createdAt)),
    db.select().from(s.orderFeeEstimates).where(eq(s.orderFeeEstimates.orderId, orderId)),
  ]);
  return {
    ...order,
    items: items.map((i) => ({ ...i, modifiers: mods.filter((m) => m.orderItemId === i.id) })),
    taxes,
    charges,
    payments,
    refunds,
    history,
    fees: fees[0] ?? null,
  };
}

export type OrderDetail = NonNullable<Awaited<ReturnType<typeof getOrderDetail>>>;

export type OrderFilters = {
  q?: string;
  status?: string;
  paymentStatus?: string;
  channelId?: string;
  from?: string;
  to?: string;
  review?: boolean;
  includeDemo?: boolean;
  sort: string;
  dir: "asc" | "desc";
  page: number;
  pageSize: number;
};

export async function listOrders(db: DbOrTx, businessId: string, f: OrderFilters) {
  const like = f.q ? `%${f.q}%` : null;
  const where = and(
    eq(s.orders.businessId, businessId),
    f.status ? eq(s.orders.status, f.status as s.OrderStatus) : undefined,
    f.paymentStatus ? eq(s.orders.paymentStatus, f.paymentStatus as s.PaymentStatus) : undefined,
    f.channelId === "__website__"
      ? ilike(s.orders.idempotencyKey, "web:%")
      : f.channelId
        ? eq(s.orders.channelId, f.channelId)
        : undefined,
    f.from ? gte(s.orders.businessDay, f.from) : undefined,
    f.to ? lte(s.orders.businessDay, f.to) : undefined,
    f.review ? eq(s.orders.needsReview, true) : undefined,
    f.includeDemo ? undefined : eq(s.orders.isDemo, false),
    like ? or(ilike(s.orders.orderNumber, like), ilike(s.orders.customerName, like), ilike(s.orders.customerPhone, like), ilike(s.orders.externalOrderId, like)) : undefined,
  );
  const sortCol = { placed: s.orders.placedAt, total: s.orders.totalPaise, number: s.orders.orderNumber }[f.sort] ?? s.orders.placedAt;
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: s.orders.id,
        orderNumber: s.orders.orderNumber,
        placedAt: s.orders.placedAt,
        status: s.orders.status,
        paymentStatus: s.orders.paymentStatus,
        totalPaise: s.orders.totalPaise,
        customerName: s.orders.customerName,
        channelName: s.salesChannels.name,
        idempotencyKey: s.orders.idempotencyKey,
        fulfillment: s.orders.fulfillment,
        externalOrderId: s.orders.externalOrderId,
        needsReview: s.orders.needsReview,
        isDemo: s.orders.isDemo,
        isOfflineSync: s.orders.isOfflineSync,
      })
      .from(s.orders)
      .innerJoin(s.salesChannels, eq(s.salesChannels.id, s.orders.channelId))
      .where(where)
      .orderBy(f.dir === "asc" ? asc(sortCol) : desc(sortCol), desc(s.orders.id))
      .limit(f.pageSize)
      .offset((f.page - 1) * f.pageSize),
    db.select({ total: count() }).from(s.orders).where(where),
  ]);
  return { rows, total: Number(total) };
}
