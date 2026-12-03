import { and, count, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import type { DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { businessDay, rangeBounds, type DateRange } from "@/lib/time";
import { KITCHEN_STATUSES } from "@/lib/order-status";
import { num } from "../db/util";
import { periodMetrics, recognizedOrderWhere, orderNetExTax, refundsExTaxByChannel, type PeriodMetrics } from "./metrics";
import { getSettings } from "./business";

export type DashboardFilters = {
  range: DateRange | null;
  previous: DateRange | null;
  timezone?: string;
  channelId?: string;
  locationId?: string;
  includeDemo?: boolean;
};

export type DashboardKpis = {
  grossSalesPaise: number;
  netSalesPaise: number;
  ordersCompleted: number;
  aovPaise: number;
  itemsSold: number;
  estimatedGrossProfitPaise: number;
  estimatedOperatingProfitPaise: number;
  operatingExpensesPaise: number;
  foodCostBps: number;
  grossMarginBps: number;
  wasteCostPaise: number;
  inventoryValuationPaise: number;
  lowStockCount: number;
  awaitingPrepCount: number;
  paymentFailuresCount: number;
  settlementDiscrepanciesCount: number;
  prevGrossSalesPaise: number;
  prevOrdersCompleted: number;
  prevNetSalesPaise: number;
  refundsPaise: number;
  discountPaise: number;
  taxCollectedPaise: number;
  platformFeesPaise: number;
  paymentFeesPaise: number;
  contributionPaise: number;
  laborFromAttendancePaise: number;
  laborHours: number;
  laborCostPaise: number;
  ordersMissingCost: number;
};

export type TrendPoint = { label: string; salesPaise: number; orders: number };
export type CategoryBreakdown = { name: string; value: number; amountPaise: number };
export type ProductPerformance = { id: string; name: string; quantity: number; revenuePaise: number; cogsPaise?: number; imageUrl?: string | null };
export type LowStockItem = { id: string; name: string; unit: string; quantity: number; reorderLevel: number };
export type HourlyPerformance = { hour: number; label: string; orders: number; revenuePaise: number };

const hourLabel = (h: number) => (h === 0 ? "12 AM" : h < 12 ? `${h} AM` : h === 12 ? "12 PM" : `${h - 12} PM`);

/** Owner dashboard. All money KPIs come from periodMetrics so they match the reports exactly. */
export async function getDashboardData(db: DbOrTx, businessId: string, filters: DashboardFilters) {
  const settings = await getSettings(db, businessId);
  const tz = filters.timezone ?? settings.timezone;
  const today = businessDay(new Date(), tz);
  const range: DateRange = filters.range ?? { from: "2000-01-01", to: today };
  const scope = { channelId: filters.channelId, locationId: filters.locationId, includeDemo: filters.includeDemo };
  const base = { timeZone: tz, laborCostSource: settings.laborCostSource, ...scope };
  const where = recognizedOrderWhere(businessId, { range, ...scope });
  const { start, end } = rangeBounds(range, tz);
  const localTs = sql`(${s.orders.placedAt} at time zone ${tz})`;

  const [
    cur,
    prev,
    [awaiting],
    stockRows,
    recentOrders,
    [failures],
    [discrepancies],
    [labor],
    hourlyRows,
    multiDayRows,
    channelRows,
    channelRefunds,
    locationRows,
    paymentRows,
    productRows,
  ] = await Promise.all([
    periodMetrics(db, businessId, { ...base, range }),
    filters.previous ? periodMetrics(db, businessId, { ...base, range: filters.previous }) : Promise.resolve(null as PeriodMetrics | null),
    db
      .select({ n: count() })
      .from(s.orders)
      .where(and(eq(s.orders.businessId, businessId), inArray(s.orders.status, KITCHEN_STATUSES.filter((x) => x !== "ready")), filters.includeDemo ? undefined : eq(s.orders.isDemo, false))),
    db
      .select({ id: s.ingredients.id, name: s.ingredients.name, unit: s.ingredients.baseUnit, qty: sql<string>`coalesce(sum(${s.stockLevels.quantity}),0)`, reorder: s.ingredients.reorderLevel, avg: s.ingredients.avgCostPaise })
      .from(s.ingredients)
      .leftJoin(s.stockLevels, eq(s.stockLevels.ingredientId, s.ingredients.id))
      .where(and(eq(s.ingredients.businessId, businessId), eq(s.ingredients.isActive, true)))
      .groupBy(s.ingredients.id),
    // Latest tickets (any status except drafts), newest first — an activity feed, not a sales figure.
    db
      .select({
        id: s.orders.id,
        orderNumber: s.orders.orderNumber,
        channel: s.salesChannels.name,
        customerName: s.orders.customerName,
        totalPaise: s.orders.totalPaise,
        status: s.orders.status,
        paymentStatus: s.orders.paymentStatus,
        placedAt: s.orders.placedAt,
      })
      .from(s.orders)
      .innerJoin(s.salesChannels, eq(s.salesChannels.id, s.orders.channelId))
      .where(and(eq(s.orders.businessId, businessId), sql`${s.orders.status} <> 'draft'`, filters.includeDemo ? undefined : eq(s.orders.isDemo, false), filters.channelId ? eq(s.orders.channelId, filters.channelId) : undefined))
      .orderBy(desc(s.orders.placedAt))
      .limit(6),
    db
      .select({ n: count() })
      .from(s.payments)
      .where(and(eq(s.payments.businessId, businessId), eq(s.payments.status, "failed"), gte(s.payments.createdAt, start), lt(s.payments.createdAt, end))),
    db.select({ n: count() }).from(s.settlements).where(and(eq(s.settlements.businessId, businessId), eq(s.settlements.status, "discrepancy"))),
    db
      .select({
        minutes: sql<string>`coalesce(sum(extract(epoch from (${s.attendance.clockOutAt} - ${s.attendance.clockInAt})) / 60 - ${s.attendance.breakMinutes}),0)`,
        cost: sql<string>`coalesce(sum(case when ${s.staffProfiles.payType} = 'hourly' then (extract(epoch from (${s.attendance.clockOutAt} - ${s.attendance.clockInAt})) / 3600 - ${s.attendance.breakMinutes} / 60.0) * ${s.staffProfiles.payRatePaise} when ${s.staffProfiles.payType} = 'daily' then ${s.staffProfiles.payRatePaise} else 0 end),0)`,
      })
      .from(s.attendance)
      .leftJoin(s.staffProfiles, eq(s.staffProfiles.userId, s.attendance.userId))
      .where(and(eq(s.attendance.businessId, businessId), gte(s.attendance.clockInAt, start), lt(s.attendance.clockInAt, end), sql`${s.attendance.clockOutAt} is not null`, sql`${s.attendance.status} <> 'rejected'`)),
    // Charts — grouped in the business time zone, recognised orders only, net sales ex tax.
    db
      .select({ hour: sql<number>`extract(hour from ${localTs})::int`, orders: count(), revenue: sql<string>`coalesce(sum(${orderNetExTax}),0)` })
      .from(s.orders)
      .where(where)
      .groupBy(sql`1`),
    range.from === range.to
      ? Promise.resolve([])
      : db
          .select({ day: s.orders.businessDay, sales: sql<string>`coalesce(sum(${orderNetExTax}),0)`, orders: count() })
          .from(s.orders)
          .where(where)
          .groupBy(s.orders.businessDay)
          .orderBy(s.orders.businessDay),
    db
      .select({ id: s.salesChannels.id, name: s.salesChannels.name, revenue: sql<string>`coalesce(sum(${orderNetExTax}),0)`, n: count() })
      .from(s.orders)
      .innerJoin(s.salesChannels, eq(s.salesChannels.id, s.orders.channelId))
      .where(where)
      .groupBy(s.salesChannels.id, s.salesChannels.name)
      .orderBy(desc(sql`3`)),
    refundsExTaxByChannel(db, businessId, { ...base, range }),
    db
      .select({ name: s.locations.name, revenue: sql<string>`coalesce(sum(${orderNetExTax}),0)`, n: count() })
      .from(s.orders)
      .innerJoin(s.locations, eq(s.locations.id, s.orders.locationId))
      .where(where)
      .groupBy(s.locations.name)
      .orderBy(desc(sql`2`)),
    db
      .select({ method: s.payments.method, amount: sql<string>`coalesce(sum(${s.payments.amountPaise}),0)`, n: count() })
      .from(s.payments)
      .innerJoin(s.orders, eq(s.orders.id, s.payments.orderId))
      .where(and(where, eq(s.payments.status, "succeeded")))
      .groupBy(s.payments.method)
      .orderBy(desc(sql`2`)),
    db
      .select({
        id: s.orderItems.productId,
        name: s.orderItems.name,
        quantity: sql<string>`coalesce(sum(${s.orderItems.quantity}),0)`,
        revenue: sql<string>`coalesce(sum(${s.orderItems.taxableAmountPaise}),0)`,
        cogs: sql<string>`coalesce(sum(${s.orderItems.unitCostPaise} * ${s.orderItems.quantity}),0)`,
        imageUrl: sql<string | null>`max(${s.products.imageUrl})`,
      })
      .from(s.orderItems)
      .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
      .leftJoin(s.products, eq(s.products.id, s.orderItems.productId))
      .where(and(where, sql`${s.orderItems.prepStatus} <> 'voided'`))
      .groupBy(s.orderItems.productId, s.orderItems.name)
      .orderBy(desc(sql`3`))
      .limit(10),
  ]);

  let inventoryValuationPaise = 0;
  let lowStockCount = 0;
  const lowStockItems: LowStockItem[] = [];
  for (const r of stockRows) {
    const q = num(r.qty);
    if (q > 0) inventoryValuationPaise += Math.round(q * r.avg);
    if (r.reorder !== null && q <= r.reorder) {
      lowStockCount++;
      lowStockItems.push({ id: r.id, name: r.name, unit: r.unit, quantity: q, reorderLevel: num(r.reorder) });
    }
  }
  lowStockItems.sort((a, b) => a.quantity / (a.reorderLevel || 1) - b.quantity / (b.reorderLevel || 1));

  const hourlyPerformance: HourlyPerformance[] = Array.from({ length: 24 }, (_, h) => {
    const m = hourlyRows.find((r) => Number(r.hour) === h);
    return { hour: h, label: hourLabel(h), orders: m ? Number(m.orders) : 0, revenuePaise: m ? num(m.revenue) : 0 };
  });

  let revenueTrend: TrendPoint[];
  if (range.from === range.to) {
    const active = hourlyPerformance.filter((h) => h.orders > 0);
    const lo = Math.min(8, ...active.map((h) => h.hour));
    const hi = Math.max(22, ...active.map((h) => h.hour));
    revenueTrend = hourlyPerformance.filter((h) => h.hour >= lo && h.hour <= hi).map((h) => ({ label: h.label, salesPaise: h.revenuePaise, orders: h.orders }));
  } else {
    revenueTrend = multiDayRows.map((r) => ({ label: r.day, salesPaise: num(r.sales), orders: Number(r.orders) }));
  }

  const kpis: DashboardKpis = {
    grossSalesPaise: cur.grossSalesPaise,
    netSalesPaise: cur.netSalesPaise,
    ordersCompleted: cur.orders,
    aovPaise: cur.aovPaise,
    itemsSold: cur.itemsSold,
    estimatedGrossProfitPaise: cur.grossProfitPaise,
    estimatedOperatingProfitPaise: cur.operatingProfitPaise,
    operatingExpensesPaise: cur.operatingExpensesPaise,
    foodCostBps: cur.foodCostBps ?? 0,
    grossMarginBps: cur.grossMarginBps ?? 0,
    wasteCostPaise: cur.wastePaise,
    inventoryValuationPaise,
    lowStockCount,
    awaitingPrepCount: Number(awaiting.n),
    paymentFailuresCount: Number(failures.n),
    settlementDiscrepanciesCount: Number(discrepancies.n),
    prevGrossSalesPaise: prev?.grossSalesPaise ?? 0,
    prevOrdersCompleted: prev?.orders ?? 0,
    prevNetSalesPaise: prev?.netSalesPaise ?? 0,
    refundsPaise: cur.refundsPaise,
    discountPaise: cur.discountPaise,
    taxCollectedPaise: cur.taxCollectedPaise,
    platformFeesPaise: cur.platformFeesPaise,
    paymentFeesPaise: cur.paymentFeesPaise,
    contributionPaise: cur.contributionPaise,
    laborFromAttendancePaise: cur.laborFromAttendancePaise,
    laborHours: Math.round((num(labor.minutes) / 60) * 10) / 10,
    laborCostPaise: Math.round(num(labor.cost)),
    ordersMissingCost: cur.ordersMissingCost,
  };

  return {
    kpis,
    metrics: cur,
    revenueTrend,
    salesByChannel: channelRows.map((r) => ({ name: r.name, value: Number(r.n), amountPaise: num(r.revenue) - (channelRefunds.get(r.id) ?? 0) })) as CategoryBreakdown[],
    salesByLocation: locationRows.map((r) => ({ name: r.name, value: Number(r.n), amountPaise: num(r.revenue) })) as CategoryBreakdown[],
    paymentBreakdown: paymentRows.map((r) => ({ name: r.method.toUpperCase(), value: Number(r.n), amountPaise: num(r.amount) })) as CategoryBreakdown[],
    topProducts: productRows.map((r) => ({ id: r.id ?? "", name: r.name, quantity: num(r.quantity), revenuePaise: num(r.revenue), cogsPaise: num(r.cogs), imageUrl: r.imageUrl ?? null })) as ProductPerformance[],
    hourlyPerformance,
    lowStockItems: lowStockItems.slice(0, 5),
    recentOrders,
  };
}
