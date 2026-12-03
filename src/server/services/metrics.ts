import { and, eq, gte, inArray, lt, lte, sql, type SQL } from "drizzle-orm";
import type { DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { RECOGNIZED_STATUSES } from "@/lib/order-status";
import { rangeBounds, type DateRange } from "@/lib/time";
import { num } from "../db/util";

/**
 * METRIC DEFINITIONS — the only place these are calculated. Dashboard, reports and exports all use it.
 *
 *  Recognised order   status in (confirmed, accepted, preparing, ready, completed); not demo (unless asked).
 *                     Drafts, unpaid kiosk/QR orders and cancellations are NOT sales.
 *  Gross sales        Σ order subtotal + charges at menu prices, before discounts (tax-inclusive when menu prices are).
 *  Discounts          Σ order discounts (business- and platform-funded).
 *  Refunds            Σ succeeded refunds dated in the period (by refund date) on recognised orders.
 *                     Refunds of cancelled orders never reduce sales (the order was never counted).
 *  Tax collected      Σ order tax − tax share of refunds.
 *  Net sales          Σ (order total − tax) − (refunds − refund tax). Excludes tax; after discounts and refunds.
 *  COGS (est.)        Σ recipe-cost snapshots taken when each order was placed. Refunds do not reverse COGS.
 *  Gross profit       Net sales − COGS.
 *  Platform fees      Σ estimated marketplace commission (+GST on it, fixed fee) snapshots on orders.
 *  Payment fees       Σ provider fees on succeeded payments for those orders.
 *  Contribution       Gross profit − platform fees − payment fees.
 *  Operating expenses Approved expenses dated in the period classified "operating" (+ "labor" when labor
 *                     source is expenses). Inventory purchases are excluded (they reach P&L via COGS);
 *                     "platform_fee" expenses are excluded (estimated per order instead) and shown separately.
 *  Labor (attendance) When labor source = attendance: approved attendance hours × hourly rate (+overtime).
 *  Operating profit   Contribution − operating expenses − attendance labor. An estimate, not audited accounts.
 *  Waste              Cost of waste + expiry write-off movements in the period.
 *  Cash collected     Σ succeeded payments dated in the period − all succeeded refunds (cash-flow view, not revenue).
 */

export type MetricFilters = {
  range: DateRange;
  timeZone: string;
  channelId?: string | null;
  locationId?: string | null;
  eventId?: string | null;
  includeDemo?: boolean;
  laborCostSource?: "expenses" | "attendance";
};

export type PeriodMetrics = {
  orders: number;
  itemsSold: number;
  grossSalesPaise: number;
  discountPaise: number;
  refundsPaise: number;
  taxCollectedPaise: number;
  netSalesPaise: number;
  cogsPaise: number;
  grossProfitPaise: number;
  platformFeesPaise: number;
  paymentFeesPaise: number;
  contributionPaise: number;
  operatingExpensesPaise: number;
  laborFromAttendancePaise: number;
  operatingProfitPaise: number;
  wastePaise: number;
  cashCollectedPaise: number;
  inventoryPurchasesPaise: number;
  recordedPlatformFeeExpensesPaise: number;
  aovPaise: number;
  foodCostBps: number | null;
  grossMarginBps: number | null;
  ordersMissingCost: number;
};

/** Conditions for recognised orders in a business-day range. */
export function recognizedOrderWhere(businessId: string, f: Omit<MetricFilters, "timeZone">): SQL {
  return and(
    eq(s.orders.businessId, businessId),
    inArray(s.orders.status, RECOGNIZED_STATUSES),
    gte(s.orders.businessDay, f.range.from),
    lte(s.orders.businessDay, f.range.to),
    f.includeDemo ? undefined : eq(s.orders.isDemo, false),
    f.channelId ? eq(s.orders.channelId, f.channelId) : undefined,
    f.locationId ? eq(s.orders.locationId, f.locationId) : undefined,
    f.eventId ? eq(s.orders.eventId, f.eventId) : undefined,
  )!;
}

export async function periodMetrics(db: DbOrTx, businessId: string, f: MetricFilters): Promise<PeriodMetrics> {
  const where = recognizedOrderWhere(businessId, f);
  const { start, end } = rangeBounds(f.range, f.timeZone);
  const orderScoped = !!(f.channelId || f.locationId || f.eventId);
  const laborSource = f.laborCostSource ?? "expenses";
  const recognised = inArray(s.orders.status, RECOGNIZED_STATUSES);

  const refundWhere = and(
    eq(s.refunds.businessId, businessId),
    eq(s.refunds.status, "succeeded"),
    gte(s.refunds.createdAt, start),
    lt(s.refunds.createdAt, end),
    f.includeDemo ? undefined : eq(s.orders.isDemo, false),
    f.channelId ? eq(s.orders.channelId, f.channelId) : undefined,
    f.locationId ? eq(s.orders.locationId, f.locationId) : undefined,
    f.eventId ? eq(s.orders.eventId, f.eventId) : undefined,
  );

  // Expenses: attributable by location/event only; channel filters don't apply to expenses.
  const expenseWhere = and(
    eq(s.expenses.businessId, businessId),
    eq(s.expenses.status, "approved"),
    gte(s.expenses.expenseDate, f.range.from),
    lte(s.expenses.expenseDate, f.range.to),
    f.includeDemo ? undefined : eq(s.expenses.isDemo, false),
    f.locationId ? eq(s.expenses.locationId, f.locationId) : undefined,
    f.eventId ? eq(s.expenses.eventId, f.eventId) : undefined,
  );

  const [[o], [items], [fees], [r], expenseRows, attendanceRows, [w], [cash]] = await Promise.all([
    db
      .select({
        orders: sql<string>`count(*)`,
        gross: sql<string>`coalesce(sum(${s.orders.subtotalPaise} + ${s.orders.chargesPaise}),0)`,
        discount: sql<string>`coalesce(sum(${s.orders.discountPaise}),0)`,
        tax: sql<string>`coalesce(sum(${s.orders.taxPaise}),0)`,
        exTax: sql<string>`coalesce(sum(${s.orders.totalPaise} - ${s.orders.taxPaise}),0)`,
        cogs: sql<string>`coalesce(sum(${s.orders.estimatedCogsPaise}),0)`,
        platform: sql<string>`coalesce(sum(${s.orders.estimatedCommissionPaise}),0)`,
        missingCost: sql<string>`count(*) filter (where ${s.orders.estimatedCogsPaise} = 0)`,
      })
      .from(s.orders)
      .where(where),
    db
      .select({ n: sql<string>`coalesce(sum(${s.orderItems.quantity}),0)` })
      .from(s.orderItems)
      .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
      .where(and(where, sql`${s.orderItems.prepStatus} <> 'voided'`)),
    db
      .select({ v: sql<string>`coalesce(sum(${s.payments.feePaise}),0)` })
      .from(s.payments)
      .innerJoin(s.orders, eq(s.orders.id, s.payments.orderId))
      .where(and(where, eq(s.payments.status, "succeeded"))),
    // Sales figures only net refunds of recognised orders (a cancelled order was never a sale); cash nets all refunds.
    db
      .select({
        amount: sql<string>`coalesce(sum(${s.refunds.amountPaise}) filter (where ${recognised}),0)`,
        tax: sql<string>`coalesce(sum(${s.refunds.taxPaise}) filter (where ${recognised}),0)`,
        all: sql<string>`coalesce(sum(${s.refunds.amountPaise}),0)`,
      })
      .from(s.refunds)
      .innerJoin(s.orders, eq(s.orders.id, s.refunds.orderId))
      .where(refundWhere),
    f.channelId
      ? Promise.resolve([] as { cls: string; v: string }[])
      : db
          .select({ cls: s.expenseCategories.classification, v: sql<string>`coalesce(sum(${s.expenses.amountPaise}),0)` })
          .from(s.expenses)
          .innerJoin(s.expenseCategories, eq(s.expenseCategories.id, s.expenses.categoryId))
          .where(expenseWhere)
          .groupBy(s.expenseCategories.classification),
    laborSource === "attendance" && !orderScoped
      ? db
          .select({
            minutes: sql<string>`extract(epoch from (${s.attendance.clockOutAt} - ${s.attendance.clockInAt})) / 60 - ${s.attendance.breakMinutes}`,
            payType: s.staffProfiles.payType,
            rate: s.staffProfiles.payRatePaise,
            otAfter: s.staffProfiles.overtimeAfterMinutes,
            otBps: s.staffProfiles.overtimeMultiplierBps,
          })
          .from(s.attendance)
          .innerJoin(s.staffProfiles, eq(s.staffProfiles.userId, s.attendance.userId))
          .where(and(eq(s.attendance.businessId, businessId), eq(s.attendance.status, "approved"), gte(s.attendance.clockInAt, start), lt(s.attendance.clockInAt, end), sql`${s.attendance.clockOutAt} is not null`))
      : Promise.resolve([]),
    orderScoped
      ? Promise.resolve([{ v: "0" }])
      : db
          .select({ v: sql<string>`coalesce(sum(-${s.stockMovements.totalCostPaise}),0)` })
          .from(s.stockMovements)
          .where(and(eq(s.stockMovements.businessId, businessId), inArray(s.stockMovements.type, ["waste", "expired"]), gte(s.stockMovements.createdAt, start), lt(s.stockMovements.createdAt, end))),
    db
      .select({ v: sql<string>`coalesce(sum(${s.payments.amountPaise}),0)` })
      .from(s.payments)
      .innerJoin(s.orders, eq(s.orders.id, s.payments.orderId))
      .where(
        and(
          eq(s.payments.businessId, businessId),
          eq(s.payments.status, "succeeded"),
          gte(s.payments.createdAt, start),
          lt(s.payments.createdAt, end),
          f.includeDemo ? undefined : eq(s.orders.isDemo, false),
          f.channelId ? eq(s.orders.channelId, f.channelId) : undefined,
          f.locationId ? eq(s.orders.locationId, f.locationId) : undefined,
        ),
      ),
  ]);

  const exp = (cls: string) => num(expenseRows.find((e) => e.cls === cls)?.v);
  const opex = exp("operating") + (laborSource === "expenses" ? exp("labor") : 0);

  let laborAttendance = 0;
  for (const a of attendanceRows) {
    const m = Math.max(0, num(a.minutes));
    if (a.payType === "hourly") {
      const regular = a.otAfter ? Math.min(m, a.otAfter) : m;
      const ot = m - regular;
      laborAttendance += Math.round((regular / 60) * a.rate + (ot / 60) * a.rate * (a.otBps / 10_000));
    } else if (a.payType === "daily") laborAttendance += a.rate;
  }

  const orders = num(o.orders);
  const refunds = num(r.amount);
  const net = num(o.exTax) - (refunds - num(r.tax));
  const cogs = num(o.cogs);
  const gp = net - cogs;
  const platform = num(o.platform);
  const payFees = num(fees.v);
  const contribution = gp - platform - payFees;
  const operating = contribution - opex - laborAttendance;
  return {
    orders,
    itemsSold: num(items.n),
    grossSalesPaise: num(o.gross),
    discountPaise: num(o.discount),
    refundsPaise: refunds,
    taxCollectedPaise: num(o.tax) - num(r.tax),
    netSalesPaise: net,
    cogsPaise: cogs,
    grossProfitPaise: gp,
    platformFeesPaise: platform,
    paymentFeesPaise: payFees,
    contributionPaise: contribution,
    operatingExpensesPaise: opex,
    laborFromAttendancePaise: laborAttendance,
    operatingProfitPaise: operating,
    wastePaise: Math.max(0, num(w.v)),
    cashCollectedPaise: num(cash.v) - num(r.all),
    inventoryPurchasesPaise: exp("inventory_purchase"),
    recordedPlatformFeeExpensesPaise: exp("platform_fee"),
    aovPaise: orders ? Math.round(net / orders) : 0,
    foodCostBps: net > 0 ? Math.round((cogs / net) * 10_000) : null,
    grossMarginBps: net > 0 ? Math.round((gp / net) * 10_000) : null,
    ordersMissingCost: num(o.missingCost),
  };
}

/** Refunds (ex tax) dated in the period, grouped by the refunded order's channel — so channel sums reconcile to net sales. */
export async function refundsExTaxByChannel(db: DbOrTx, businessId: string, f: MetricFilters): Promise<Map<string, number>> {
  const { start, end } = rangeBounds(f.range, f.timeZone);
  const rows = await db
    .select({ channelId: s.orders.channelId, v: sql<string>`coalesce(sum(${s.refunds.amountPaise} - ${s.refunds.taxPaise}),0)` })
    .from(s.refunds)
    .innerJoin(s.orders, eq(s.orders.id, s.refunds.orderId))
    .where(
      and(
        eq(s.refunds.businessId, businessId),
        eq(s.refunds.status, "succeeded"),
        inArray(s.orders.status, RECOGNIZED_STATUSES),
        gte(s.refunds.createdAt, start),
        lt(s.refunds.createdAt, end),
        f.includeDemo ? undefined : eq(s.orders.isDemo, false),
        f.channelId ? eq(s.orders.channelId, f.channelId) : undefined,
        f.locationId ? eq(s.orders.locationId, f.locationId) : undefined,
      ),
    )
    .groupBy(s.orders.channelId);
  return new Map(rows.map((r) => [r.channelId, num(r.v)]));
}

/** SQL expression for an order's net sales (ex tax) — used in grouped reports so groups sum to the total. */
export const orderNetExTax = sql<string>`(${s.orders.totalPaise} - ${s.orders.taxPaise})`;

/** Distinct identified customers on recognised orders in the period (guests without a customer record are not counted). */
export async function customersServed(db: DbOrTx, businessId: string, f: Omit<MetricFilters, "timeZone">): Promise<number> {
  const [r] = await db
    .select({ n: sql<string>`count(distinct ${s.orders.customerId})` })
    .from(s.orders)
    .where(recognizedOrderWhere(businessId, f));
  return num(r?.n);
}
