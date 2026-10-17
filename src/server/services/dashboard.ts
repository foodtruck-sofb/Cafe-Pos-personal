import { and, count, eq, gte, lte, ne, sql } from "drizzle-orm";
import type { DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { rangeBounds, type DateRange } from "@/lib/time";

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
};

export type TrendPoint = {
  label: string;
  salesPaise: number;
  orders: number;
};

export type CategoryBreakdown = {
  name: string;
  value: number;
  amountPaise: number;
};

export type ProductPerformance = {
  id: string;
  name: string;
  quantity: number;
  revenuePaise: number;
};

export type HourlyPerformance = {
  hour: number;
  label: string;
  orders: number;
  revenuePaise: number;
};

export async function getDashboardData(db: DbOrTx, businessId: string, filters: DashboardFilters) {
  const { range, previous, timezone = "Asia/Kolkata", channelId, locationId, includeDemo = false } = filters;

  const currentBounds = range ? rangeBounds(range, timezone) : null;
  const previousBounds = previous ? rangeBounds(previous, timezone) : null;

  const baseOrderConditions = [
    eq(s.orders.businessId, businessId),
    includeDemo ? undefined : eq(s.orders.isDemo, false),
    channelId ? eq(s.orders.channelId, channelId) : undefined,
    locationId ? eq(s.orders.locationId, locationId) : undefined,
  ].filter(Boolean);

  const rangeOrderConditions = [
    ...baseOrderConditions,
    currentBounds ? gte(s.orders.placedAt, currentBounds.start) : undefined,
    currentBounds ? lte(s.orders.placedAt, currentBounds.end) : undefined,
  ].filter(Boolean);

  const prevRangeOrderConditions = previousBounds ? [
    ...baseOrderConditions,
    gte(s.orders.placedAt, previousBounds.start),
    lte(s.orders.placedAt, previousBounds.end),
  ].filter(Boolean) : null;

  // 1. Current period orders summary
  const [currOrdersSummary] = await db
    .select({
      totalCount: count(),
      completedCount: sql<number>`count(*) filter (where ${s.orders.status} in ('completed', 'ready', 'preparing', 'accepted', 'confirmed'))`,
      awaitingCount: sql<number>`count(*) filter (where ${s.orders.status} in ('confirmed', 'accepted'))`,
      grossSales: sql<number>`coalesce(sum(case when ${s.orders.status} != 'cancelled' then ${s.orders.subtotalPaise} else 0 end), 0)`,
      netSales: sql<number>`coalesce(sum(case when ${s.orders.status} != 'cancelled' and ${s.orders.paymentStatus} != 'refunded' then greatest(0, ${s.orders.subtotalPaise} - ${s.orders.discountPaise} - ${s.orders.refundedPaise}) else 0 end), 0)`,
      totalCogs: sql<number>`coalesce(sum(case when ${s.orders.status} != 'cancelled' and ${s.orders.paymentStatus} != 'refunded' then coalesce(${s.orders.estimatedCogsPaise}, 0) else 0 end), 0)`,
    })
    .from(s.orders)
    .where(and(...rangeOrderConditions));

  // Items sold in current period
  const [itemsSoldRow] = await db
    .select({
      totalItems: sql<number>`coalesce(sum(${s.orderItems.quantity}), 0)`,
    })
    .from(s.orderItems)
    .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
    .where(and(
      ...rangeOrderConditions,
      ne(s.orders.status, "cancelled"),
      ne(s.orders.paymentStatus, "refunded"),
    ));

  // Previous period orders summary (for comparison)
  let prevGrossSales = 0;
  let prevOrdersCompleted = 0;
  if (prevRangeOrderConditions) {
    const [prevSummary] = await db
      .select({
        completedCount: sql<number>`count(*) filter (where ${s.orders.status} in ('completed', 'ready', 'preparing', 'accepted', 'confirmed'))`,
        grossSales: sql<number>`coalesce(sum(case when ${s.orders.status} != 'cancelled' then ${s.orders.subtotalPaise} else 0 end), 0)`,
      })
      .from(s.orders)
      .where(and(...prevRangeOrderConditions));
    prevGrossSales = Number(prevSummary?.grossSales ?? 0);
    prevOrdersCompleted = Number(prevSummary?.completedCount ?? 0);
  }

  // 2. Operating Expenses in current period
  const expenseConditions = [
    eq(s.expenses.businessId, businessId),
    eq(s.expenses.status, "approved"),
    includeDemo ? undefined : eq(s.expenses.isDemo, false),
    range ? gte(s.expenses.expenseDate, range.from) : undefined,
    range ? lte(s.expenses.expenseDate, range.to) : undefined,
  ].filter(Boolean);

  const [expensesRow] = await db
    .select({
      totalOperating: sql<number>`coalesce(sum(case when ${s.expenseCategories.classification} = 'operating' then ${s.expenses.amountPaise} else 0 end), 0)`,
    })
    .from(s.expenses)
    .innerJoin(s.expenseCategories, eq(s.expenseCategories.id, s.expenses.categoryId))
    .where(and(...expenseConditions));

  // 3. Waste cost in current period
  const wasteConditions = [
    eq(s.stockMovements.businessId, businessId),
    eq(s.stockMovements.reason, "waste"),
    currentBounds ? gte(s.stockMovements.createdAt, currentBounds.start) : undefined,
    currentBounds ? lte(s.stockMovements.createdAt, currentBounds.end) : undefined,
  ].filter(Boolean);

  const [wasteRow] = await db
    .select({
      wasteCost: sql<number>`coalesce(sum(abs(${s.stockMovements.quantity}) * coalesce(${s.stockMovements.unitCostPaise}, 0)), 0)`,
    })
    .from(s.stockMovements)
    .where(and(...wasteConditions));

  // 4. Inventory Valuation and Low-Stock counts (Current snapshot)
  const stockRows = await db
    .select({
      quantity: s.stockLevels.quantity,
      reorderLevel: s.ingredients.reorderLevel,
      avgCostPaise: s.ingredients.avgCostPaise,
      baseUnit: s.ingredients.baseUnit,
    })
    .from(s.ingredients)
    .leftJoin(s.stockLevels, eq(s.stockLevels.ingredientId, s.ingredients.id))
    .where(and(eq(s.ingredients.businessId, businessId), eq(s.ingredients.isActive, true)));

  let inventoryValuationPaise = 0;
  let lowStockCount = 0;
  for (const r of stockRows) {
    const onHand = Number(r.quantity ?? 0);
    const avgCost = Number(r.avgCostPaise ?? 0);
    if (onHand > 0 && avgCost > 0) {
      inventoryValuationPaise += Math.round(onHand * avgCost);
    }
    if (r.reorderLevel !== null && onHand <= Number(r.reorderLevel)) {
      lowStockCount++;
    }
  }

  // 5. Operational exceptions: Payment failures and Settlement discrepancies
  const [failuresRow] = await db
    .select({ count: count() })
    .from(s.payments)
    .where(and(
      eq(s.payments.businessId, businessId),
      eq(s.payments.status, "failed"),
      currentBounds ? gte(s.payments.createdAt, currentBounds.start) : undefined,
      currentBounds ? lte(s.payments.createdAt, currentBounds.end) : undefined,
    ));

  const [discrepanciesRow] = await db
    .select({ count: count() })
    .from(s.settlements)
    .where(and(
      eq(s.settlements.businessId, businessId),
      eq(s.settlements.status, "discrepancy"),
    ));

  // Calculations
  const grossSalesPaise = Number(currOrdersSummary?.grossSales ?? 0);
  const netSalesPaise = Number(currOrdersSummary?.netSales ?? 0);
  const ordersCompleted = Number(currOrdersSummary?.completedCount ?? 0);
  const aovPaise = ordersCompleted > 0 ? Math.round(netSalesPaise / ordersCompleted) : 0;
  const itemsSold = Number(itemsSoldRow?.totalItems ?? 0);
  const totalCogsPaise = Number(currOrdersSummary?.totalCogs ?? 0);
  const operatingExpensesPaise = Number(expensesRow?.totalOperating ?? 0);
  const wasteCostPaise = Number(wasteRow?.wasteCost ?? 0);

  const estimatedGrossProfitPaise = netSalesPaise - totalCogsPaise;
  const estimatedOperatingProfitPaise = estimatedGrossProfitPaise - operatingExpensesPaise;
  const foodCostBps = netSalesPaise > 0 ? Math.round((totalCogsPaise / netSalesPaise) * 10000) : 0;
  const grossMarginBps = netSalesPaise > 0 ? Math.round((estimatedGrossProfitPaise / netSalesPaise) * 10000) : 0;

  const kpis: DashboardKpis = {
    grossSalesPaise,
    netSalesPaise,
    ordersCompleted,
    aovPaise,
    itemsSold,
    estimatedGrossProfitPaise,
    estimatedOperatingProfitPaise,
    operatingExpensesPaise,
    foodCostBps,
    grossMarginBps,
    wasteCostPaise,
    inventoryValuationPaise,
    lowStockCount,
    awaitingPrepCount: Number(currOrdersSummary?.awaitingCount ?? 0),
    paymentFailuresCount: Number(failuresRow?.count ?? 0),
    settlementDiscrepanciesCount: Number(discrepanciesRow?.count ?? 0),
    prevGrossSalesPaise: prevGrossSales,
    prevOrdersCompleted: prevOrdersCompleted,
  };

  // 6. Hour-of-day performance (computed first for hourly velocity mapping)
  const hourlyRows = await db
    .select({
      hour: sql<number>`extract(hour from ${s.orders.placedAt})::int`,
      orders: count(),
      revenue: sql<number>`coalesce(sum(${s.orders.totalPaise}), 0)`,
    })
    .from(s.orders)
    .where(and(
      ...rangeOrderConditions,
      ne(s.orders.status, "cancelled"),
      ne(s.orders.paymentStatus, "refunded"),
    ))
    .groupBy(sql`extract(hour from ${s.orders.placedAt})::int`)
    .orderBy(sql`extract(hour from ${s.orders.placedAt})::int`);

  const hourlyPerformance: HourlyPerformance[] = Array.from({ length: 24 }, (_, h) => {
    const match = hourlyRows.find((r) => r.hour === h);
    const ampm = h >= 12 ? (h === 12 ? "12 PM" : `${h - 12} PM`) : h === 0 ? "12 AM" : `${h} AM`;
    return {
      hour: h,
      label: ampm,
      orders: match ? Number(match.orders) : 0,
      revenuePaise: match ? Number(match.revenue) : 0,
    };
  });

  // 7. Trend data (Hourly for single day, Daily for multi-day date ranges)
  const isSingleDay = Boolean(range && range.from === range.to);
  let revenueTrend: TrendPoint[] = [];

  if (isSingleDay) {
    const activeHours = hourlyPerformance.filter((h) => h.hour >= 8 && h.hour <= 22);
    revenueTrend = activeHours.map((h) => ({
      label: h.label,
      salesPaise: h.revenuePaise,
      orders: h.orders,
    }));
  } else {
    const trendRows = await db
      .select({
        day: sql<string>`to_char(${s.orders.placedAt}, 'YYYY-MM-DD')`,
        sales: sql<number>`coalesce(sum(case when ${s.orders.status} != 'cancelled' and ${s.orders.paymentStatus} != 'refunded' then ${s.orders.totalPaise} else 0 end), 0)`,
        orders: sql<number>`count(*) filter (where ${s.orders.status} != 'cancelled' and ${s.orders.paymentStatus} != 'refunded')`,
      })
      .from(s.orders)
      .where(and(...rangeOrderConditions))
      .groupBy(sql`to_char(${s.orders.placedAt}, 'YYYY-MM-DD')`)
      .orderBy(sql`to_char(${s.orders.placedAt}, 'YYYY-MM-DD')`);

    revenueTrend = trendRows.map((r) => ({
      label: r.day,
      salesPaise: Number(r.sales),
      orders: Number(r.orders),
    }));
  }

  // 7. Sales by Channel
  const channelSalesRows = await db
    .select({
      channelName: s.salesChannels.name,
      revenue: sql<number>`coalesce(sum(case when ${s.orders.status} != 'cancelled' and ${s.orders.paymentStatus} != 'refunded' then ${s.orders.totalPaise} else 0 end), 0)`,
      orderCount: sql<number>`count(*) filter (where ${s.orders.status} != 'cancelled' and ${s.orders.paymentStatus} != 'refunded')`,
    })
    .from(s.orders)
    .innerJoin(s.salesChannels, eq(s.salesChannels.id, s.orders.channelId))
    .where(and(...rangeOrderConditions))
    .groupBy(s.salesChannels.name)
    .orderBy(sql`sum(${s.orders.totalPaise}) desc`);

  const salesByChannel: CategoryBreakdown[] = channelSalesRows.map((r) => ({
    name: r.channelName,
    value: Number(r.orderCount),
    amountPaise: Number(r.revenue),
  }));

  // 8. Sales by Location
  const locationSalesRows = await db
    .select({
      locationName: s.locations.name,
      revenue: sql<number>`coalesce(sum(case when ${s.orders.status} != 'cancelled' and ${s.orders.paymentStatus} != 'refunded' then ${s.orders.totalPaise} else 0 end), 0)`,
      orderCount: sql<number>`count(*) filter (where ${s.orders.status} != 'cancelled' and ${s.orders.paymentStatus} != 'refunded')`,
    })
    .from(s.orders)
    .innerJoin(s.locations, eq(s.locations.id, s.orders.locationId))
    .where(and(...rangeOrderConditions))
    .groupBy(s.locations.name)
    .orderBy(sql`sum(${s.orders.totalPaise}) desc`);

  const salesByLocation: CategoryBreakdown[] = locationSalesRows.map((r) => ({
    name: r.locationName,
    value: Number(r.orderCount),
    amountPaise: Number(r.revenue),
  }));

  // 9. Payment Methods Breakdown
  const paymentRows = await db
    .select({
      method: s.payments.method,
      amount: sql<number>`coalesce(sum(${s.payments.amountPaise}), 0)`,
      count: count(),
    })
    .from(s.payments)
    .where(and(
      eq(s.payments.businessId, businessId),
      eq(s.payments.status, "succeeded"),
      currentBounds ? gte(s.payments.createdAt, currentBounds.start) : undefined,
      currentBounds ? lte(s.payments.createdAt, currentBounds.end) : undefined,
    ))
    .groupBy(s.payments.method)
    .orderBy(sql`sum(${s.payments.amountPaise}) desc`);

  const paymentBreakdown: CategoryBreakdown[] = paymentRows.map((r) => ({
    name: r.method.toUpperCase(),
    value: Number(r.count),
    amountPaise: Number(r.amount),
  }));

  // 10. Top 5 Products by Quantity
  const topProductsRows = await db
    .select({
      id: s.orderItems.productId,
      name: s.orderItems.name,
      quantity: sql<number>`coalesce(sum(${s.orderItems.quantity}), 0)`,
      revenue: sql<number>`coalesce(sum(${s.orderItems.lineTotalPaise}), 0)`,
    })
    .from(s.orderItems)
    .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
    .where(and(
      ...rangeOrderConditions,
      ne(s.orders.status, "cancelled"),
      ne(s.orders.paymentStatus, "refunded"),
    ))
    .groupBy(s.orderItems.productId, s.orderItems.name)
    .orderBy(sql`sum(${s.orderItems.quantity}) desc`)
    .limit(5);

  const topProducts: ProductPerformance[] = topProductsRows.map((r) => ({
    id: r.id ?? "",
    name: r.name,
    quantity: Number(r.quantity),
    revenuePaise: Number(r.revenue),
  }));



  return {
    kpis,
    revenueTrend,
    salesByChannel,
    salesByLocation,
    paymentBreakdown,
    topProducts,
    hourlyPerformance,
  };
}
