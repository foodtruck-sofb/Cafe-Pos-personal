import { and, desc, eq, gte, lte, ne, sql } from "drizzle-orm";
import type { Db } from "../db/create";
import * as s from "../db/schema";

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
  const conditions = [
    eq(s.orders.businessId, businessId),
    ne(s.orders.status, "cancelled"),
  ];

  if (filters.fromDate) {
    conditions.push(gte(s.orders.businessDay, filters.fromDate));
  }
  if (filters.toDate) {
    conditions.push(lte(s.orders.businessDay, filters.toDate));
  }
  if (filters.channelId) {
    conditions.push(eq(s.orders.channelId, filters.channelId));
  }

  // 1. Overall Sales Summary
  // Standard Accounting Definition:
  // Gross Sales = Sum of undiscounted item subtotals (menu price + modifiers)
  // Discounts = Total promotional & manual discounts
  // Net Sales = Gross Sales - Discounts - Refunds (food revenue recognized)
  // Taxes & Charges = Collected on behalf of government/logistics (liabilities)
  const [summaryRow] = await db
    .select({
      grossSales: sql<string>`coalesce(sum(${s.orders.subtotalPaise}), 0)`,
      netSales: sql<string>`coalesce(sum(case when ${s.orders.paymentStatus} = 'refunded' then 0 else greatest(0, ${s.orders.subtotalPaise} - ${s.orders.discountPaise} - ${s.orders.refundedPaise}) end), 0)`,
      discounts: sql<string>`coalesce(sum(${s.orders.discountPaise}), 0)`,
      tax: sql<string>`coalesce(sum(${s.orders.taxPaise}), 0)`,
      charges: sql<string>`coalesce(sum(${s.orders.chargesPaise}), 0)`,
      refunds: sql<string>`coalesce(sum(${s.orders.refundedPaise}), 0)`,
      totalCollected: sql<string>`coalesce(sum(case when ${s.orders.paymentStatus} = 'refunded' then 0 else greatest(0, ${s.orders.totalPaise} - ${s.orders.refundedPaise}) end), 0)`,
      orderCount: sql<number>`count(*)`,
    })
    .from(s.orders)
    .where(and(...conditions));

  const grossSalesPaise = Number(summaryRow?.grossSales || 0);
  const netSalesPaise = Number(summaryRow?.netSales || 0);
  const discountPaise = Number(summaryRow?.discounts || 0);
  const taxPaise = Number(summaryRow?.tax || 0);
  const orderCount = Number(summaryRow?.orderCount || 0);
  const aovPaise = orderCount > 0 ? Math.round(netSalesPaise / orderCount) : 0;

  // 2. Total Items Sold across complete qualifying dataset (unclipped)
  const [itemsSoldRow] = await db
    .select({
      totalItemsSold: sql<number>`coalesce(sum(${s.orderItems.quantity}), 0)`,
    })
    .from(s.orderItems)
    .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
    .where(and(...conditions));

  const itemsSoldCount = Number(itemsSoldRow?.totalItemsSold || 0);

  // Top Product Variant Sales (for ranked table display)
  const productRows = await db
    .select({
      variantId: s.orderItems.variantId,
      productName: s.products.name,
      variantName: s.productVariants.name,
      category: s.categories.name,
      quantity: sql<number>`coalesce(sum(${s.orderItems.quantity}), 0)`,
      revenue: sql<string>`coalesce(sum(${s.orderItems.lineTotalPaise}), 0)`,
    })
    .from(s.orderItems)
    .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
    .leftJoin(s.productVariants, eq(s.productVariants.id, s.orderItems.variantId))
    .leftJoin(s.products, eq(s.products.id, s.productVariants.productId))
    .leftJoin(s.categories, eq(s.categories.id, s.products.categoryId))
    .where(and(...conditions))
    .groupBy(
      s.orderItems.variantId,
      s.products.name,
      s.productVariants.name,
      s.categories.name,
    )
    .orderBy(desc(sql`sum(${s.orderItems.lineTotalPaise})`))
    .limit(50);

  const productSales = productRows.map((r) => ({
    variantId: r.variantId || "",
    productName: r.productName || "Custom Item",
    variantName: r.variantName || "Regular",
    category: r.category || "General",
    quantity: Number(r.quantity),
    revenuePaise: Number(r.revenue),
  }));

  // 3. Channel Sales Breakdown (reconciles with Net Sales)
  const channelRows = await db
    .select({
      channelId: s.orders.channelId,
      channelName: s.salesChannels.name,
      channelCode: s.salesChannels.code,
      orderCount: sql<number>`count(*)`,
      revenue: sql<string>`coalesce(sum(case when ${s.orders.paymentStatus} = 'refunded' then 0 else greatest(0, ${s.orders.subtotalPaise} - ${s.orders.discountPaise} - ${s.orders.refundedPaise}) end), 0)`,
    })
    .from(s.orders)
    .innerJoin(s.salesChannels, eq(s.salesChannels.id, s.orders.channelId))
    .where(and(...conditions))
    .groupBy(s.orders.channelId, s.salesChannels.name, s.salesChannels.code)
    .orderBy(desc(sql`sum(case when ${s.orders.paymentStatus} = 'refunded' then 0 else greatest(0, ${s.orders.subtotalPaise} - ${s.orders.discountPaise} - ${s.orders.refundedPaise}) end)`));

  const channelSales = channelRows.map((c) => {
    const rev = Number(c.revenue);
    return {
      channelId: c.channelId,
      channelName: c.channelName,
      channelCode: c.channelCode,
      orderCount: Number(c.orderCount),
      revenuePaise: rev,
      percentage: netSalesPaise > 0 ? Math.round((rev / netSalesPaise) * 100) : 0,
    };
  });

  // 4. Payment Tender Breakdown
  const paymentConditions = [
    eq(s.payments.businessId, businessId),
    eq(s.payments.status, "succeeded"),
  ];

  const paymentRows = await db
    .select({
      method: s.payments.method,
      txCount: sql<number>`count(*)`,
      amount: sql<string>`coalesce(sum(${s.payments.amountPaise}), 0)`,
    })
    .from(s.payments)
    .innerJoin(s.orders, eq(s.orders.id, s.payments.orderId))
    .where(and(...conditions, ...paymentConditions))
    .groupBy(s.payments.method)
    .orderBy(desc(sql`sum(${s.payments.amountPaise})`));

  const tenderBreakdown = paymentRows.map((p) => ({
    method: p.method,
    transactionCount: Number(p.txCount),
    amountPaise: Number(p.amount),
  }));

  // 5. Daily Trends
  const dailyRows = await db
    .select({
      date: s.orders.businessDay,
      gross: sql<string>`coalesce(sum(${s.orders.totalPaise}), 0)`,
      orders: sql<number>`count(*)`,
    })
    .from(s.orders)
    .where(and(...conditions))
    .groupBy(s.orders.businessDay)
    .orderBy(s.orders.businessDay)
    .limit(31);

  const dailyTrends = dailyRows.map((d) => ({
    date: d.date,
    grossPaise: Number(d.gross),
    orders: Number(d.orders),
  }));

  return {
    summary: {
      grossSalesPaise,
      netSalesPaise,
      discountPaise,
      taxPaise,
      orderCount,
      aovPaise,
      itemsSoldCount,
    },
    productSales,
    channelSales,
    tenderBreakdown,
    dailyTrends,
  };
}
