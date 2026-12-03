import { and, desc, eq, ne, sql } from "drizzle-orm";
import type { Db } from "../db/create";
import * as s from "../db/schema";
import { businessDay } from "@/lib/time";
import { getSettings, listChannels } from "./business";
import { orderNetExTax, periodMetrics, recognizedOrderWhere, refundsExTaxByChannel } from "./metrics";

export type ReportFilters = {
  fromDate?: string; // YYYY-MM-DD
  toDate?: string; // YYYY-MM-DD
  channelId?: string;
};

export type ReportData = {
  summary: {
    grossSalesPaise: number;
    netSalesPaise: number;
    discountPaise: number;
    taxPaise: number;
    orderCount: number;
    aovPaise: number;
    itemsSoldCount: number;
  };
  productSales: {
    variantId: string;
    productName: string;
    variantName: string;
    category: string;
    quantity: number;
    revenuePaise: number;
  }[];
  channelSales: {
    channelId: string;
    channelName: string;
    channelCode: string;
    orderCount: number;
    revenuePaise: number;
    percentage: number;
  }[];
  tenderBreakdown: {
    method: string;
    transactionCount: number;
    amountPaise: number;
  }[];
  dailyTrends: {
    date: string;
    grossPaise: number;
    orders: number;
  }[];
};

export async function getComprehensiveReport(
  db: Db,
  businessId: string,
  filters: ReportFilters = {},
): Promise<ReportData> {
  const settings = await getSettings(db, businessId);
  const today = businessDay(new Date(), settings.timezone);
  const range = { from: filters.fromDate || "2000-01-01", to: filters.toDate || today };
  const scope = { range, channelId: filters.channelId || null };
  const where = recognizedOrderWhere(businessId, scope);

  const [m, productRows, channelRows, refundMap, allChannels, paymentRows, dailyRows] = await Promise.all([
    periodMetrics(db, businessId, { ...scope, timeZone: settings.timezone, laborCostSource: settings.laborCostSource }),
    db
      .select({
        variantId: s.orderItems.variantId,
        productName: s.orderItems.name,
        variantName: s.orderItems.variantName,
        category: s.categories.name,
        quantity: sql<string>`coalesce(sum(${s.orderItems.quantity}), 0)`,
        revenue: sql<string>`coalesce(sum(${s.orderItems.taxableAmountPaise}), 0)`,
      })
      .from(s.orderItems)
      .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
      .leftJoin(s.products, eq(s.products.id, s.orderItems.productId))
      .leftJoin(s.categories, eq(s.categories.id, s.products.categoryId))
      .where(and(where, ne(s.orderItems.prepStatus, "voided")))
      .groupBy(s.orderItems.variantId, s.orderItems.name, s.orderItems.variantName, s.categories.name)
      .orderBy(desc(sql`6`))
      .limit(50),
    db
      .select({
        channelId: s.orders.channelId,
        channelName: s.salesChannels.name,
        channelCode: s.salesChannels.code,
        orderCount: sql<string>`count(*)`,
        revenue: sql<string>`coalesce(sum(${orderNetExTax}), 0)`,
      })
      .from(s.orders)
      .innerJoin(s.salesChannels, eq(s.salesChannels.id, s.orders.channelId))
      .where(where)
      .groupBy(s.orders.channelId, s.salesChannels.name, s.salesChannels.code)
      .orderBy(desc(sql`5`)),
    // Subtract refunds (ex tax) by the refunded order's channel so channel revenue sums to net sales.
    refundsExTaxByChannel(db, businessId, { ...scope, timeZone: settings.timezone }),
    listChannels(db, businessId),
    db
      .select({ method: s.payments.method, txCount: sql<string>`count(*)`, amount: sql<string>`coalesce(sum(${s.payments.amountPaise}), 0)` })
      .from(s.payments)
      .innerJoin(s.orders, eq(s.orders.id, s.payments.orderId))
      .where(and(where, eq(s.payments.status, "succeeded")))
      .groupBy(s.payments.method)
      .orderBy(desc(sql`3`)),
    db
      .select({ date: s.orders.businessDay, gross: sql<string>`coalesce(sum(${orderNetExTax}), 0)`, orders: sql<string>`count(*)` })
      .from(s.orders)
      .where(where)
      .groupBy(s.orders.businessDay)
      .orderBy(desc(s.orders.businessDay))
      .limit(62),
  ]);

  const channelNet = channelRows.map((r) => ({ ...r, revenue: String(Number(r.revenue) - (refundMap.get(r.channelId) ?? 0)) }));
  for (const [channelId, v] of refundMap) {
    if (channelNet.some((r) => r.channelId === channelId)) continue;
    const ch = allChannels.find((x) => x.id === channelId);
    if (ch) channelNet.push({ channelId, channelName: ch.name, channelCode: ch.code, orderCount: "0", revenue: String(-v) });
  }
  const channelTotal = channelNet.reduce((a, r) => a + Number(r.revenue), 0);

  return {
    summary: {
      grossSalesPaise: m.grossSalesPaise,
      netSalesPaise: m.netSalesPaise,
      discountPaise: m.discountPaise,
      taxPaise: m.taxCollectedPaise,
      orderCount: m.orders,
      aovPaise: m.aovPaise,
      itemsSoldCount: m.itemsSold,
    },
    productSales: productRows.map((r) => ({
      variantId: r.variantId || "",
      productName: r.productName,
      variantName: r.variantName || "Regular",
      category: r.category || "General",
      quantity: Number(r.quantity),
      revenuePaise: Number(r.revenue),
    })),
    channelSales: channelNet.map((c) => ({
      channelId: c.channelId,
      channelName: c.channelName,
      channelCode: c.channelCode,
      orderCount: Number(c.orderCount),
      revenuePaise: Number(c.revenue),
      percentage: channelTotal > 0 ? Math.round((Number(c.revenue) / channelTotal) * 100) : 0,
    })),
    tenderBreakdown: paymentRows.map((p) => ({ method: p.method, transactionCount: Number(p.txCount), amountPaise: Number(p.amount) })),
    dailyTrends: dailyRows.reverse().map((d) => ({ date: d.date, grossPaise: Number(d.gross), orders: Number(d.orders) })),
  };
}
