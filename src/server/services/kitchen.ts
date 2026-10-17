import { and, asc, eq, gte, inArray, or, sql } from "drizzle-orm";
import type { DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { KITCHEN_STATUSES } from "@/lib/order-status";

export type KitchenTicket = {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  channel: string;
  channelKind: string;
  fulfillment: string;
  notes: string | null;
  customerName: string | null;
  placedAt: string;
  confirmedAt: string | null;
  readyAt: string | null;
  cancelledAt: string | null;
  items: { id: string; name: string; variantName: string | null; quantity: number; notes: string | null; prepStatus: string; station: string | null; modifiers: string[] }[];
};

/** Live kitchen queue: active orders, plus recently ready/cancelled ones so the kitchen sees changes. */
export async function kitchenQueue(db: DbOrTx, businessId: string, opts: { station?: string | null; channelCode?: string | null } = {}): Promise<KitchenTicket[]> {
  const since = new Date(Date.now() - 15 * 60_000);
  const rows = await db
    .select({ o: s.orders, channel: s.salesChannels.name, channelKind: s.salesChannels.kind, channelCode: s.salesChannels.code })
    .from(s.orders)
    .innerJoin(s.salesChannels, eq(s.salesChannels.id, s.orders.channelId))
    .where(
      and(
        eq(s.orders.businessId, businessId),
        or(inArray(s.orders.status, KITCHEN_STATUSES), and(eq(s.orders.status, "cancelled"), gte(s.orders.cancelledAt, since), sql`${s.orders.confirmedAt} is not null`)),
        opts.channelCode ? eq(s.salesChannels.code, opts.channelCode) : undefined,
      ),
    )
    .orderBy(asc(s.orders.confirmedAt), asc(s.orders.placedAt))
    .limit(80);
  if (!rows.length) return [];
  const ids = rows.map((r) => r.o.id);
  const items = await db.select().from(s.orderItems).where(inArray(s.orderItems.orderId, ids)).orderBy(asc(s.orderItems.createdAt));
  const mods = items.length ? await db.select().from(s.orderItemModifiers).where(inArray(s.orderItemModifiers.orderItemId, items.map((i) => i.id))) : [];
  return rows
    .map(({ o, channel, channelKind }) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      status: o.status,
      paymentStatus: o.paymentStatus,
      channel,
      channelKind,
      fulfillment: o.fulfillment,
      notes: o.notes,
      customerName: o.customerName,
      placedAt: o.placedAt.toISOString(),
      confirmedAt: o.confirmedAt?.toISOString() ?? null,
      readyAt: o.readyAt?.toISOString() ?? null,
      cancelledAt: o.cancelledAt?.toISOString() ?? null,
      items: items
        .filter((i) => i.orderId === o.id && i.prepStatus !== "voided")
        .filter((i) => !opts.station || i.kdsStation === opts.station)
        .map((i) => ({
          id: i.id,
          name: i.name,
          variantName: i.variantName,
          quantity: i.quantity,
          notes: i.notes,
          prepStatus: i.prepStatus,
          station: i.kdsStation,
          modifiers: mods.filter((m) => m.orderItemId === i.id).map((m) => m.name),
        })),
    }))
    .filter((t) => t.items.length > 0);
}
