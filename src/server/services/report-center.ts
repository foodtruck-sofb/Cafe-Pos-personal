import { and, asc, desc, eq, gte, inArray, lt, lte, sql } from "drizzle-orm";
import type { DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { rangeBounds, type DateRange } from "@/lib/time";
import { num } from "../db/util";
import { orderNetExTax, periodMetrics, recognizedOrderWhere, refundsExTaxByChannel } from "./metrics";
import type { Settings } from "./business";

export type ColType = "text" | "money" | "int" | "qty" | "pct" | "date" | "datetime";
export type ReportColumn = { key: string; label: string; type: ColType };
export type ReportRow = Record<string, string | number | null>;
export type ReportTable = { columns: ReportColumn[]; rows: ReportRow[]; totals?: ReportRow; notes?: string[] };
export type ReportContext = { db: DbOrTx; businessId: string; range: DateRange; settings: Settings; channelId?: string | null; locationId?: string | null; includeDemo?: boolean };
export type ReportDef = { id: string; group: string; title: string; description: string; filters: ("channel" | "location")[]; run: (c: ReportContext) => Promise<ReportTable> };

const col = (key: string, label: string, type: ColType = "text"): ReportColumn => ({ key, label, type });
const bps = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 10_000) : null);
const sumBy = (rows: ReportRow[], keys: string[]) => Object.fromEntries(keys.map((k) => [k, rows.reduce((a, r) => a + num(r[k]), 0)]));
const where = (c: ReportContext) => recognizedOrderWhere(c.businessId, { range: c.range, channelId: c.channelId, locationId: c.locationId, includeDemo: c.includeDemo });
const bounds = (c: ReportContext) => rangeBounds(c.range, c.settings.timezone);
const EST = "COGS and fees are estimates from recipe-cost and commission snapshots taken at order time.";

async function salesByGroup(c: ReportContext, groupExpr: ReturnType<typeof sql>, label: string): Promise<ReportTable> {
  const rows = await c.db
    .select({
      g: sql<string>`${groupExpr}`,
      orders: sql<string>`count(*)`,
      gross: sql<string>`sum(${s.orders.subtotalPaise} + ${s.orders.chargesPaise})`,
      discount: sql<string>`sum(${s.orders.discountPaise})`,
      tax: sql<string>`sum(${s.orders.taxPaise})`,
      net: sql<string>`sum(${orderNetExTax})`,
      cogs: sql<string>`sum(${s.orders.estimatedCogsPaise})`,
    })
    .from(s.orders)
    .where(where(c))
    .groupBy(sql`1`)
    .orderBy(sql`1`);
  const out = rows.map((r) => ({ period: r.g, orders: num(r.orders), gross: num(r.gross), discount: num(r.discount), tax: num(r.tax), net: num(r.net), cogs: num(r.cogs), gp: num(r.net) - num(r.cogs) }));
  return {
    columns: [col("period", label, label === "Day" ? "date" : "text"), col("orders", "Orders", "int"), col("gross", "Gross sales", "money"), col("discount", "Discounts", "money"), col("tax", "Tax", "money"), col("net", "Net sales (before refunds)", "money"), col("cogs", "COGS (est.)", "money"), col("gp", "Gross profit (est.)", "money")],
    rows: out,
    totals: { period: "Total", ...sumBy(out, ["orders", "gross", "discount", "tax", "net", "cogs", "gp"]) },
    notes: ["Refunds are dated when issued — see the Refunds report and Profit & loss.", EST],
  };
}

async function productReport(c: ReportContext, byCategory: boolean): Promise<ReportTable> {
  const key = byCategory ? sql`coalesce(${s.categories.name}, 'Uncategorised')` : sql`${s.orderItems.name} || coalesce(' (' || ${s.orderItems.variantName} || ')', '')`;
  const rows = await c.db
    .select({
      name: sql<string>`${key}`,
      qty: sql<string>`sum(${s.orderItems.quantity})`,
      revenue: sql<string>`sum(${s.orderItems.taxableAmountPaise})`,
      cogs: sql<string>`sum(${s.orderItems.unitCostPaise} * ${s.orderItems.quantity})`,
      noCost: sql<string>`count(*) filter (where ${s.orderItems.unitCostPaise} = 0)`,
    })
    .from(s.orderItems)
    .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
    .leftJoin(s.products, eq(s.products.id, s.orderItems.productId))
    .leftJoin(s.categories, eq(s.categories.id, s.products.categoryId))
    .where(and(where(c), sql`${s.orderItems.prepStatus} <> 'voided'`))
    .groupBy(sql`1`)
    .orderBy(desc(sql`3`));
  const total = rows.reduce((a, r) => a + num(r.revenue), 0);
  const out = rows.map((r) => {
    const rev = num(r.revenue);
    const cogs = num(r.cogs);
    return { name: r.name, qty: num(r.qty), revenue: rev, share: bps(rev, total), cogs, gp: rev - cogs, margin: bps(rev - cogs, rev), foodCost: bps(cogs, rev), costMissing: num(r.noCost) > 0 ? "Yes" : "" };
  });
  return {
    columns: [col("name", byCategory ? "Category" : "Product"), col("qty", "Qty", "int"), col("revenue", "Net revenue", "money"), col("share", "Share", "pct"), col("cogs", "COGS (est.)", "money"), col("gp", "Gross profit", "money"), col("margin", "Margin", "pct"), col("foodCost", "Food cost", "pct"), col("costMissing", "No recipe cost")],
    rows: out,
    totals: { name: "Total", ...sumBy(out, ["qty", "revenue", "cogs", "gp"]), margin: bps(out.reduce((a, r) => a + r.gp, 0), total) },
    notes: ["Net revenue is after discounts, excluding tax.", EST],
  };
}

async function channelReport(c: ReportContext, onlyKind?: "marketplace"): Promise<ReportTable> {
  const rows = await c.db
    .select({
      id: s.salesChannels.id,
      name: s.salesChannels.name,
      kind: s.salesChannels.kind,
      verified: s.salesChannels.commissionVerified,
      orders: sql<string>`count(*)`,
      net: sql<string>`sum(${orderNetExTax})`,
      cogs: sql<string>`sum(${s.orders.estimatedCogsPaise})`,
      fees: sql<string>`sum(${s.orders.estimatedCommissionPaise})`,
      discount: sql<string>`sum(${s.orders.discountPaise})`,
    })
    .from(s.orders)
    .innerJoin(s.salesChannels, eq(s.salesChannels.id, s.orders.channelId))
    .where(and(where(c), onlyKind ? eq(s.salesChannels.kind, onlyKind) : undefined))
    .groupBy(s.salesChannels.id, s.salesChannels.name, s.salesChannels.kind, s.salesChannels.commissionVerified)
    .orderBy(desc(sql`6`));
  const refunds = await refundsExTaxByChannel(c.db, c.businessId, { range: c.range, timeZone: c.settings.timezone, locationId: c.locationId, includeDemo: c.includeDemo });
  const out = rows.map((r) => {
    const refund = refunds.get(r.id) ?? 0;
    const net = num(r.net) - refund;
    const contribution = net - num(r.cogs) - num(r.fees);
    return { channel: r.name, orders: num(r.orders), refunds: refund, net, aov: num(r.orders) ? Math.round(net / num(r.orders)) : 0, discount: num(r.discount), cogs: num(r.cogs), fees: num(r.fees), contribution, margin: bps(contribution, net), rates: r.kind === "marketplace" ? (r.verified ? "Verified" : "Unverified") : "" };
  });
  return {
    columns: [col("channel", "Channel"), col("orders", "Orders", "int"), col("refunds", "Refunds (ex tax)", "money"), col("net", "Net sales", "money"), col("aov", "Avg order", "money"), col("discount", "Discounts", "money"), col("cogs", "COGS (est.)", "money"), col("fees", "Platform fees (est.)", "money"), col("contribution", "Contribution", "money"), col("margin", "Margin", "pct"), col("rates", "Fee rates")],
    rows: out,
    totals: { channel: "Total", ...sumBy(out, ["orders", "refunds", "net", "discount", "cogs", "fees", "contribution"]) },
    notes: ["Platform fees use each channel's configured commission basis. Unverified rates must be checked against your agreement.", EST],
  };
}

async function movementReport(c: ReportContext, types: s.MovementType[], groupByReason: boolean): Promise<ReportTable> {
  const { start, end } = bounds(c);
  const rows = await c.db
    .select({
      ingredient: s.ingredients.name,
      unit: s.ingredients.baseUnit,
      reason: groupByReason ? sql<string>`coalesce(${s.stockMovements.reason}, '')` : sql<string>`''`,
      qty: sql<string>`sum(-${s.stockMovements.quantity})`,
      cost: sql<string>`sum(-${s.stockMovements.totalCostPaise})`,
      n: sql<string>`count(*)`,
    })
    .from(s.stockMovements)
    .innerJoin(s.ingredients, eq(s.ingredients.id, s.stockMovements.ingredientId))
    .where(and(eq(s.stockMovements.businessId, c.businessId), inArray(s.stockMovements.type, types), gte(s.stockMovements.createdAt, start), lt(s.stockMovements.createdAt, end)))
    .groupBy(s.ingredients.name, s.ingredients.baseUnit, sql`3`)
    .orderBy(desc(sql`5`));
  const out = rows.map((r) => ({ ingredient: r.ingredient, reason: r.reason, qty: Math.round(num(r.qty) * 1000) / 1000, unit: r.unit, cost: num(r.cost), entries: num(r.n) }));
  return {
    columns: [col("ingredient", "Ingredient"), ...(groupByReason ? [col("reason", "Reason")] : []), col("qty", "Quantity", "qty"), col("unit", "Unit"), col("cost", "Cost", "money"), col("entries", "Entries", "int")],
    rows: out,
    totals: { ingredient: "Total", ...sumBy(out, ["cost", "entries"]) },
  };
}

export const REPORTS: ReportDef[] = [
  { id: "daily-sales", group: "Sales", title: "Daily sales", description: "Orders, gross, discounts, tax and net sales per business day.", filters: ["channel", "location"], run: (c) => salesByGroup(c, sql`${s.orders.businessDay}`, "Day") },
  { id: "sales-by-period", group: "Sales", title: "Sales by month", description: "Monthly totals for trend and seasonality.", filters: ["channel", "location"], run: (c) => salesByGroup(c, sql`to_char(${s.orders.businessDay}, 'YYYY-MM')`, "Month") },
  { id: "sales-by-weekday", group: "Sales", title: "Day-of-week performance", description: "Which days sell best.", filters: ["channel", "location"], run: (c) => salesByGroup(c, sql`to_char(${s.orders.businessDay}, 'ID-Dy')`, "Weekday") },
  { id: "sales-by-hour", group: "Sales", title: "Hour-of-day performance", description: "Orders and net sales by hour (business time zone).", filters: ["channel", "location"], run: (c) => salesByGroup(c, sql`lpad(extract(hour from (${s.orders.placedAt} at time zone ${c.settings.timezone}))::text, 2, '0') || ':00'`, "Hour") },
  { id: "products", group: "Menu", title: "Product performance & profitability", description: "Quantity, net revenue, estimated cost, margin and food cost per item.", filters: ["channel", "location"], run: (c) => productReport(c, false) },
  { id: "categories", group: "Menu", title: "Category performance", description: "The same, grouped by menu category.", filters: ["channel", "location"], run: (c) => productReport(c, true) },
  { id: "channels", group: "Channels", title: "Channel comparison", description: "Net sales, fees and contribution per sales channel.", filters: ["location"], run: (c) => channelReport(c) },
  { id: "marketplaces", group: "Channels", title: "Marketplace sales & commissions", description: "Swiggy, Zomato and other marketplace channels with estimated commission.", filters: ["location"], run: (c) => channelReport(c, "marketplace") },
  {
    id: "kiosks",
    group: "Channels",
    title: "Kiosk performance",
    description: "Orders and sales per kiosk device, including unpaid kiosk orders.",
    filters: [],
    run: async (c) => {
      const rows = await c.db
        .select({
          device: s.devices.name,
          placed: sql<string>`count(*)`,
          paid: sql<string>`count(*) filter (where ${s.orders.status} in ('confirmed','accepted','preparing','ready','completed'))`,
          abandoned: sql<string>`count(*) filter (where ${s.orders.status} in ('pending_payment','cancelled'))`,
          net: sql<string>`coalesce(sum(${orderNetExTax}) filter (where ${s.orders.status} in ('confirmed','accepted','preparing','ready','completed')),0)`,
        })
        .from(s.orders)
        .innerJoin(s.devices, eq(s.devices.id, s.orders.deviceId))
        .where(and(eq(s.orders.businessId, c.businessId), gte(s.orders.businessDay, c.range.from), lte(s.orders.businessDay, c.range.to), eq(s.devices.type, "kiosk"), c.includeDemo ? undefined : eq(s.orders.isDemo, false)))
        .groupBy(s.devices.name);
      const out = rows.map((r) => ({ device: r.device, placed: num(r.placed), confirmed: num(r.paid), notCompleted: num(r.abandoned), conversion: bps(num(r.paid), num(r.placed)), net: num(r.net), aov: num(r.paid) ? Math.round(num(r.net) / num(r.paid)) : 0 }));
      return { columns: [col("device", "Kiosk"), col("placed", "Orders placed", "int"), col("confirmed", "Confirmed", "int"), col("notCompleted", "Unpaid / cancelled", "int"), col("conversion", "Conversion", "pct"), col("net", "Net sales", "money"), col("aov", "Avg order", "money")], rows: out, totals: { device: "Total", ...sumBy(out, ["placed", "confirmed", "notCompleted", "net"]) } };
    },
  },
  {
    id: "qr",
    group: "Channels",
    title: "QR ordering performance",
    description: "Scans, orders and sales per QR code.",
    filters: [],
    run: async (c) => {
      const rows = await c.db
        .select({
          label: s.qrCodes.label,
          status: s.qrCodes.status,
          scans: s.qrCodes.scans,
          placed: sql<string>`count(${s.orders.id})`,
          paid: sql<string>`count(${s.orders.id}) filter (where ${s.orders.status} in ('confirmed','accepted','preparing','ready','completed'))`,
          net: sql<string>`coalesce(sum(${orderNetExTax}) filter (where ${s.orders.status} in ('confirmed','accepted','preparing','ready','completed')),0)`,
        })
        .from(s.qrCodes)
        .leftJoin(s.orders, and(eq(s.orders.qrCodeId, s.qrCodes.id), gte(s.orders.businessDay, c.range.from), lte(s.orders.businessDay, c.range.to), c.includeDemo ? undefined : eq(s.orders.isDemo, false)))
        .where(eq(s.qrCodes.businessId, c.businessId))
        .groupBy(s.qrCodes.id, s.qrCodes.label, s.qrCodes.status, s.qrCodes.scans);
      const out = rows.map((r) => ({ label: r.label, status: r.status, scans: r.scans, placed: num(r.placed), confirmed: num(r.paid), net: num(r.net) }));
      return { columns: [col("label", "QR code"), col("status", "Status"), col("scans", "Scans (all time)", "int"), col("placed", "Orders placed", "int"), col("confirmed", "Confirmed", "int"), col("net", "Net sales", "money")], rows: out, notes: ["Scan counts are lifetime totals; orders are for the selected range."] };
    },
  },
  {
    id: "promotions",
    group: "Menu",
    title: "Promotion & coupon impact",
    description: "Uses, discount given and sales on orders that used each coupon.",
    filters: ["channel", "location"],
    run: async (c) => {
      const rows = await c.db
        .select({ code: s.orders.couponCode, funded: s.orders.discountFundedBy, n: sql<string>`count(*)`, discount: sql<string>`sum(${s.orders.discountPaise})`, net: sql<string>`sum(${orderNetExTax})` })
        .from(s.orders)
        .where(and(where(c), sql`${s.orders.couponCode} is not null`))
        .groupBy(s.orders.couponCode, s.orders.discountFundedBy)
        .orderBy(desc(sql`4`));
      const out = rows.map((r) => ({ code: r.code, funded: r.funded, uses: num(r.n), discount: num(r.discount), net: num(r.net), avg: num(r.n) ? Math.round(num(r.net) / num(r.n)) : 0 }));
      return { columns: [col("code", "Coupon"), col("funded", "Funded by"), col("uses", "Uses", "int"), col("discount", "Discount given", "money"), col("net", "Net sales on these orders", "money"), col("avg", "Avg order", "money")], rows: out, totals: { code: "Total", ...sumBy(out, ["uses", "discount", "net"]) } };
    },
  },
  {
    id: "price-changes",
    group: "Menu",
    title: "Price changes",
    description: "Every channel and base price change in the period.",
    filters: [],
    run: async (c) => {
      const { start, end } = bounds(c);
      const rows = await c.db
        .select({ h: s.priceHistory, channel: s.salesChannels.name, actor: s.users.name, product: s.products.name, variant: s.productVariants.name })
        .from(s.priceHistory)
        .leftJoin(s.salesChannels, eq(s.salesChannels.id, s.priceHistory.channelId))
        .leftJoin(s.users, eq(s.users.id, s.priceHistory.actorId))
        .leftJoin(s.productVariants, eq(s.productVariants.id, s.priceHistory.itemId))
        .leftJoin(s.products, eq(s.products.id, s.productVariants.productId))
        .where(and(eq(s.priceHistory.businessId, c.businessId), gte(s.priceHistory.createdAt, start), lt(s.priceHistory.createdAt, end)))
        .orderBy(desc(s.priceHistory.createdAt));
      return {
        columns: [col("when", "When", "datetime"), col("item", "Item"), col("channel", "Channel"), col("old", "Old", "money"), col("new", "New", "money"), col("status", "Publication"), col("by", "By"), col("reason", "Reason")],
        rows: rows.map((r) => ({ when: r.h.createdAt.toISOString(), item: r.product ? `${r.product}${r.variant && r.variant !== "Regular" ? ` (${r.variant})` : ""}` : "Modifier", channel: r.channel ?? "Base price", old: r.h.oldPricePaise, new: r.h.newPricePaise, status: r.h.publicationStatus, by: r.actor, reason: r.h.reason })),
      };
    },
  },
  { id: "ingredient-consumption", group: "Inventory", title: "Ingredient consumption", description: "Stock used by sales (from recipes), net of reversals.", filters: [], run: (c) => movementReport(c, ["consumption", "consumption_reversal"], false) },
  { id: "wastage", group: "Inventory", title: "Wastage", description: "Waste and expiry write-offs by ingredient and reason.", filters: [], run: (c) => movementReport(c, ["waste", "expired"], true) },
  {
    id: "stock-movements",
    group: "Inventory",
    title: "Stock movement summary",
    description: "Ledger totals by movement type.",
    filters: [],
    run: async (c) => {
      const { start, end } = bounds(c);
      const rows = await c.db
        .select({ type: s.stockMovements.type, n: sql<string>`count(*)`, value: sql<string>`sum(${s.stockMovements.totalCostPaise})` })
        .from(s.stockMovements)
        .where(and(eq(s.stockMovements.businessId, c.businessId), gte(s.stockMovements.createdAt, start), lt(s.stockMovements.createdAt, end)))
        .groupBy(s.stockMovements.type)
        .orderBy(asc(s.stockMovements.type));
      const out = rows.map((r) => ({ type: r.type.replace(/_/g, " "), entries: num(r.n), value: num(r.value) }));
      return { columns: [col("type", "Movement type"), col("entries", "Entries", "int"), col("value", "Value (+in / −out)", "money")], rows: out, totals: { type: "Net change", ...sumBy(out, ["entries", "value"]) } };
    },
  },
  {
    id: "inventory-valuation",
    group: "Inventory",
    title: "Inventory valuation (now)",
    description: "Current stock on hand × weighted-average cost. Not date-filtered.",
    filters: [],
    run: async (c) => {
      const rows = await c.db
        .select({ name: s.ingredients.name, kind: s.ingredients.kind, unit: s.ingredients.baseUnit, avg: s.ingredients.avgCostPaise, qty: sql<string>`coalesce(sum(${s.stockLevels.quantity}),0)` })
        .from(s.ingredients)
        .leftJoin(s.stockLevels, eq(s.stockLevels.ingredientId, s.ingredients.id))
        .where(and(eq(s.ingredients.businessId, c.businessId), eq(s.ingredients.isActive, true)))
        .groupBy(s.ingredients.id, s.ingredients.name, s.ingredients.kind, s.ingredients.baseUnit, s.ingredients.avgCostPaise)
        .orderBy(asc(s.ingredients.name));
      const out = rows.map((r) => ({ name: r.name, kind: r.kind, qty: Math.round(num(r.qty) * 1000) / 1000, unit: r.unit, value: Math.max(0, Math.round(num(r.qty) * r.avg)) }));
      return { columns: [col("name", "Item"), col("kind", "Type"), col("qty", "On hand", "qty"), col("unit", "Unit"), col("value", "Value", "money")], rows: out, totals: { name: "Total", ...sumBy(out, ["value"]) }, notes: ["Negative stock is valued at zero; fix it with a stocktake."] };
    },
  },
  {
    id: "supplier-purchases",
    group: "Purchasing",
    title: "Supplier purchases",
    description: "Goods received, invoiced and paid per supplier.",
    filters: [],
    run: async (c) => {
      const { start, end } = bounds(c);
      const received = await c.db
        .select({ id: s.suppliers.id, name: s.suppliers.name, v: sql<string>`coalesce(sum(${s.goodsReceipts.totalPaise}),0)`, n: sql<string>`count(${s.goodsReceipts.id})` })
        .from(s.suppliers)
        .leftJoin(s.goodsReceipts, and(eq(s.goodsReceipts.supplierId, s.suppliers.id), gte(s.goodsReceipts.receivedAt, start), lt(s.goodsReceipts.receivedAt, end)))
        .where(eq(s.suppliers.businessId, c.businessId))
        .groupBy(s.suppliers.id, s.suppliers.name);
      const invoiced = await c.db
        .select({ id: s.purchaseInvoices.supplierId, v: sql<string>`sum(${s.purchaseInvoices.totalPaise})`, outstanding: sql<string>`sum(${s.purchaseInvoices.totalPaise} - ${s.purchaseInvoices.paidPaise}) filter (where ${s.purchaseInvoices.status} <> 'void')` })
        .from(s.purchaseInvoices)
        .where(and(eq(s.purchaseInvoices.businessId, c.businessId), gte(s.purchaseInvoices.invoiceDate, c.range.from), lte(s.purchaseInvoices.invoiceDate, c.range.to)))
        .groupBy(s.purchaseInvoices.supplierId);
      const paid = await c.db
        .select({ id: s.supplierPayments.supplierId, v: sql<string>`sum(${s.supplierPayments.amountPaise})` })
        .from(s.supplierPayments)
        .where(and(eq(s.supplierPayments.businessId, c.businessId), gte(s.supplierPayments.paidOn, c.range.from), lte(s.supplierPayments.paidOn, c.range.to)))
        .groupBy(s.supplierPayments.supplierId);
      const out = received.map((r) => ({ supplier: r.name, receipts: num(r.n), received: num(r.v), invoiced: num(invoiced.find((x) => x.id === r.id)?.v), paid: num(paid.find((x) => x.id === r.id)?.v), outstanding: num(invoiced.find((x) => x.id === r.id)?.outstanding) })).filter((r) => r.receipts || r.invoiced || r.paid);
      return { columns: [col("supplier", "Supplier"), col("receipts", "Deliveries", "int"), col("received", "Goods received", "money"), col("invoiced", "Invoiced", "money"), col("paid", "Paid", "money"), col("outstanding", "Outstanding on these invoices", "money")], rows: out, totals: { supplier: "Total", ...sumBy(out, ["receipts", "received", "invoiced", "paid", "outstanding"]) } };
    },
  },
  {
    id: "expenses",
    group: "Finance",
    title: "Expense analysis",
    description: "Approved expenses by category, with how each is treated in profit.",
    filters: ["location"],
    run: async (c) => {
      const rows = await c.db
        .select({ name: s.expenseCategories.name, cls: s.expenseCategories.classification, n: sql<string>`count(*)`, v: sql<string>`sum(${s.expenses.amountPaise})`, tax: sql<string>`sum(${s.expenses.taxPaise})` })
        .from(s.expenses)
        .innerJoin(s.expenseCategories, eq(s.expenseCategories.id, s.expenses.categoryId))
        .where(and(eq(s.expenses.businessId, c.businessId), eq(s.expenses.status, "approved"), gte(s.expenses.expenseDate, c.range.from), lte(s.expenses.expenseDate, c.range.to), c.includeDemo ? undefined : eq(s.expenses.isDemo, false), c.locationId ? eq(s.expenses.locationId, c.locationId) : undefined))
        .groupBy(s.expenseCategories.name, s.expenseCategories.classification)
        .orderBy(desc(sql`4`));
      const treat: Record<string, string> = { operating: "Operating expense", labor: c.settings.laborCostSource === "expenses" ? "Operating (labor)" : "Excluded — labor from attendance", inventory_purchase: "Excluded — inventory (via COGS)", platform_fee: "Excluded — estimated per order" };
      const out = rows.map((r) => ({ category: r.name, treatment: treat[r.cls], entries: num(r.n), amount: num(r.v), tax: num(r.tax) }));
      return { columns: [col("category", "Category"), col("treatment", "In profit as"), col("entries", "Entries", "int"), col("amount", "Amount", "money"), col("tax", "Tax", "money")], rows: out, totals: { category: "Total", ...sumBy(out, ["entries", "amount", "tax"]) } };
    },
  },
  {
    id: "pnl",
    group: "Finance",
    title: "Estimated profit & loss",
    description: "The full profit bridge using the documented metric definitions.",
    filters: ["location"],
    run: async (c) => {
      const m = await periodMetrics(c.db, c.businessId, { range: c.range, timeZone: c.settings.timezone, locationId: c.locationId, includeDemo: c.includeDemo, laborCostSource: c.settings.laborCostSource });
      const line = (label: string, amount: number, note = "") => ({ line: label, amount, pct: bps(amount, m.netSalesPaise), note });
      return {
        columns: [col("line", "Line"), col("amount", "Amount", "money"), col("pct", "% of net sales", "pct"), col("note", "Notes")],
        rows: [
          line("Gross sales (menu prices)", m.grossSalesPaise, `${m.orders} orders`),
          line("− Discounts", -m.discountPaise),
          line("− Refunds", -m.refundsPaise, "Dated when refunded"),
          line("− Tax collected", -m.taxCollectedPaise, "Owed to tax authority, not revenue"),
          line("Net sales", m.netSalesPaise),
          line("− Cost of goods sold (est.)", -m.cogsPaise, m.ordersMissingCost ? `${m.ordersMissingCost} order(s) had no recipe cost` : ""),
          line("Gross profit", m.grossProfitPaise),
          line("− Platform commissions & fees (est.)", -m.platformFeesPaise),
          line("− Payment processing fees", -m.paymentFeesPaise),
          line("Contribution", m.contributionPaise),
          line("− Operating expenses", -m.operatingExpensesPaise),
          ...(c.settings.laborCostSource === "attendance" ? [line("− Labor (from attendance)", -m.laborFromAttendancePaise)] : []),
          line("Estimated operating profit", m.operatingProfitPaise),
          line("Memo: inventory purchases (cash, not P&L)", m.inventoryPurchasesPaise),
          line("Memo: platform-fee expenses recorded", m.recordedPlatformFeeExpensesPaise, "Compare against estimated platform fees"),
          line("Memo: waste (already inside COGS/stock)", m.wastePaise),
          line("Memo: cash collected", m.cashCollectedPaise, "Payments received − refunds"),
        ],
        notes: ["Estimate for management use — not audited accounts. Gross sales less discounts, refunds and tax may differ from net sales by rounding and packaging charges.", EST],
      };
    },
  },
  {
    id: "cash-closing",
    group: "Finance",
    title: "Cash closing",
    description: "Every closed drawer: expected, counted, variance and approval.",
    filters: [],
    run: async (c) => {
      const { start, end } = bounds(c);
      const rows = await c.db
        .select({ cs: s.cashSessions, opener: s.users.name })
        .from(s.cashSessions)
        .leftJoin(s.users, eq(s.users.id, s.cashSessions.openedBy))
        .where(and(eq(s.cashSessions.businessId, c.businessId), eq(s.cashSessions.status, "closed"), gte(s.cashSessions.closedAt, start), lt(s.cashSessions.closedAt, end)))
        .orderBy(desc(s.cashSessions.closedAt));
      const out = rows.map((r) => ({ closed: r.cs.closedAt?.toISOString() ?? null, by: r.opener, float: r.cs.openingFloatPaise, expected: r.cs.expectedCashPaise ?? 0, counted: r.cs.countedCashPaise ?? 0, variance: r.cs.variancePaise ?? 0, approved: r.cs.approvedBy ? "Yes" : "" }));
      return { columns: [col("closed", "Closed", "datetime"), col("by", "Opened by"), col("float", "Float", "money"), col("expected", "Expected", "money"), col("counted", "Counted", "money"), col("variance", "Variance", "money"), col("approved", "Approved")], rows: out, totals: { closed: "Total", ...sumBy(out, ["expected", "counted", "variance"]) } };
    },
  },
  {
    id: "payment-reconciliation",
    group: "Finance",
    title: "Payment reconciliation",
    description: "Payments by method and verification, plus recognised orders not fully paid.",
    filters: ["channel"],
    run: async (c) => {
      const { start, end } = bounds(c);
      const rows = await c.db
        .select({ method: s.payments.method, verification: s.payments.verification, rec: s.payments.reconciliationStatus, n: sql<string>`count(*)`, v: sql<string>`sum(${s.payments.amountPaise})`, fee: sql<string>`sum(${s.payments.feePaise})` })
        .from(s.payments)
        .innerJoin(s.orders, eq(s.orders.id, s.payments.orderId))
        .where(and(eq(s.payments.businessId, c.businessId), eq(s.payments.status, "succeeded"), gte(s.payments.createdAt, start), lt(s.payments.createdAt, end), c.channelId ? eq(s.orders.channelId, c.channelId) : undefined, c.includeDemo ? undefined : eq(s.orders.isDemo, false)))
        .groupBy(s.payments.method, s.payments.verification, s.payments.reconciliationStatus)
        .orderBy(asc(s.payments.method));
      const [unpaid] = await c.db.select({ n: sql<string>`count(*)`, v: sql<string>`coalesce(sum(${s.orders.totalPaise} - ${s.orders.paidPaise}),0)` }).from(s.orders).where(and(where(c), sql`${s.orders.paidPaise} < ${s.orders.totalPaise}`));
      const out = rows.map((r) => ({ method: r.method, verification: r.verification.replace(/_/g, " "), status: r.rec.replace(/_/g, " "), count: num(r.n), amount: num(r.v), fees: num(r.fee) }));
      return {
        columns: [col("method", "Method"), col("verification", "How verified"), col("status", "Reconciliation"), col("count", "Payments", "int"), col("amount", "Amount", "money"), col("fees", "Fees", "money")],
        rows: out,
        totals: { method: "Total", ...sumBy(out, ["count", "amount", "fees"]) },
        notes: [`${num(unpaid.n)} recognised order(s) in this period are not fully paid (₹${(num(unpaid.v) / 100).toFixed(2)} outstanding).`, "\"staff recorded\" means a staff member confirmed the payment; only \"provider webhook/api\" is verified by the payment provider."],
      };
    },
  },
  {
    id: "settlements",
    group: "Finance",
    title: "Settlements",
    description: "Imported marketplace / payment payouts and their reconciliation status.",
    filters: [],
    run: async (c) => {
      const rows = await c.db
        .select()
        .from(s.settlements)
        .where(and(eq(s.settlements.businessId, c.businessId), lte(s.settlements.periodStart, c.range.to), gte(s.settlements.periodEnd, c.range.from)))
        .orderBy(desc(s.settlements.periodEnd));
      const out = rows.map((r) => ({ provider: r.provider, reference: r.reference, period: `${r.periodStart} → ${r.periodEnd}`, gross: r.grossSalesPaise, commission: r.commissionPaise + r.taxOnFeesPaise, deductions: r.otherDeductionsPaise - r.adjustmentsPaise, net: r.netPayoutPaise, expected: r.expectedNetPaise, difference: r.expectedNetPaise === null ? null : r.netPayoutPaise - r.expectedNetPaise, status: r.status }));
      return { columns: [col("provider", "Provider"), col("reference", "Reference"), col("period", "Period"), col("gross", "Gross", "money"), col("commission", "Commission + tax", "money"), col("deductions", "Other deductions", "money"), col("net", "Payout", "money"), col("expected", "Expected", "money"), col("difference", "Difference", "money"), col("status", "Status")], rows: out, totals: { provider: "Total", ...sumBy(out, ["gross", "commission", "deductions", "net"]) } };
    },
  },
  {
    id: "locations",
    group: "Places",
    title: "Location profitability",
    description: "Net sales, COGS, fees and location-tagged expenses per location.",
    filters: [],
    run: async (c) => {
      const locs = await c.db.select().from(s.locations).where(eq(s.locations.businessId, c.businessId));
      const out = [];
      for (const l of locs) {
        const m = await periodMetrics(c.db, c.businessId, { range: c.range, timeZone: c.settings.timezone, locationId: l.id, includeDemo: c.includeDemo, laborCostSource: "expenses" });
        if (!m.orders && !m.operatingExpensesPaise) continue;
        out.push({ location: l.name, orders: m.orders, net: m.netSalesPaise, aov: m.aovPaise, cogs: m.cogsPaise, fees: m.platformFeesPaise + m.paymentFeesPaise, expenses: m.operatingExpensesPaise, profit: m.operatingProfitPaise, margin: bps(m.operatingProfitPaise, m.netSalesPaise) });
      }
      return { columns: [col("location", "Location"), col("orders", "Orders", "int"), col("net", "Net sales", "money"), col("aov", "Avg order", "money"), col("cogs", "COGS (est.)", "money"), col("fees", "Fees", "money"), col("expenses", "Location expenses", "money"), col("profit", "Location profit", "money"), col("margin", "Margin", "pct")], rows: out, totals: { location: "Total", ...sumBy(out, ["orders", "net", "cogs", "fees", "expenses", "profit"]) }, notes: ["Only expenses tagged with a location are counted against it (fees, parking, fuel for that trip). Untagged overheads are not allocated.", EST] };
    },
  },
  {
    id: "events",
    group: "Places",
    title: "Event profitability",
    description: "Sales, costs, participation fee and booking revenue per event.",
    filters: [],
    run: async (c) => {
      const evs = await c.db.select().from(s.events).where(and(eq(s.events.businessId, c.businessId), lte(sql`${s.events.startsAt}::date`, c.range.to), gte(sql`${s.events.endsAt}::date`, c.range.from)));
      const out = [];
      for (const e of evs) {
        const m = await periodMetrics(c.db, c.businessId, { range: { from: "2000-01-01", to: "2999-12-31" }, timeZone: c.settings.timezone, eventId: e.id, includeDemo: c.includeDemo, laborCostSource: "expenses" });
        const [b] = await c.db.select({ v: sql<string>`coalesce(sum(${s.eventBookings.depositPaidPaise} + ${s.eventBookings.balancePaidPaise}),0)` }).from(s.eventBookings).where(eq(s.eventBookings.eventId, e.id));
        out.push({ event: e.name, status: e.status, orders: m.orders, net: m.netSalesPaise, bookings: num(b.v), cogs: m.cogsPaise, fee: e.participationFeePaise, expenses: m.operatingExpensesPaise, profit: m.operatingProfitPaise - e.participationFeePaise });
      }
      return { columns: [col("event", "Event"), col("status", "Status"), col("orders", "Orders", "int"), col("net", "Net sales", "money"), col("bookings", "Booking payments", "money"), col("cogs", "COGS (est.)", "money"), col("fee", "Participation fee", "money"), col("expenses", "Event expenses", "money"), col("profit", "Event profit (est.)", "money")], rows: out, notes: ["Orders and expenses must be tagged with the event. Booking payments are shown separately (catering orders already appear in net sales when linked)."] };
    },
  },
  {
    id: "labor",
    group: "People",
    title: "Staff shifts & labor cost",
    description: "Hours, estimated cost and sales taken per staff member.",
    filters: [],
    run: async (c) => {
      const { start, end } = bounds(c);
      const rows = await c.db
        .select({
          id: s.users.id,
          name: s.users.name,
          minutes: sql<string>`coalesce(sum(extract(epoch from (${s.attendance.clockOutAt} - ${s.attendance.clockInAt})) / 60 - ${s.attendance.breakMinutes}) filter (where ${s.attendance.clockOutAt} is not null),0)`,
          shifts: sql<string>`count(${s.attendance.id})`,
          payType: s.staffProfiles.payType,
          rate: s.staffProfiles.payRatePaise,
        })
        .from(s.users)
        .leftJoin(s.attendance, and(eq(s.attendance.userId, s.users.id), gte(s.attendance.clockInAt, start), lt(s.attendance.clockInAt, end), sql`${s.attendance.status} <> 'rejected'`))
        .leftJoin(s.staffProfiles, eq(s.staffProfiles.userId, s.users.id))
        .where(eq(s.users.businessId, c.businessId))
        .groupBy(s.users.id, s.users.name, s.staffProfiles.payType, s.staffProfiles.payRatePaise);
      const sales = await c.db.select({ id: s.orders.createdBy, n: sql<string>`count(*)`, v: sql<string>`sum(${orderNetExTax})` }).from(s.orders).where(where(c)).groupBy(s.orders.createdBy);
      const out = rows
        .map((r) => {
          const hours = Math.round((num(r.minutes) / 60) * 100) / 100;
          const cost = r.payType === "hourly" ? Math.round(hours * (r.rate ?? 0)) : r.payType === "daily" ? num(r.shifts) * (r.rate ?? 0) : 0;
          const sl = sales.find((x) => x.id === r.id);
          return { name: r.name, shifts: num(r.shifts), hours, cost, orders: num(sl?.n), sales: num(sl?.v), salesPerHour: hours ? Math.round(num(sl?.v) / hours) : 0 };
        })
        .filter((r) => r.shifts || r.orders);
      return { columns: [col("name", "Staff"), col("shifts", "Shifts", "int"), col("hours", "Hours", "qty"), col("cost", "Labor cost (est.)", "money"), col("orders", "Orders taken", "int"), col("sales", "Net sales taken", "money"), col("salesPerHour", "Sales / hour", "money")], rows: out, totals: { name: "Total", ...sumBy(out, ["shifts", "hours", "cost", "orders", "sales"]) }, notes: ["Cost uses configured hourly/daily rates without overtime or statutory components; it is not payroll."] };
    },
  },
  {
    id: "refunds-cancellations",
    group: "Sales",
    title: "Refunds & cancellations",
    description: "Every refund and cancelled order with reason and person.",
    filters: ["channel"],
    run: async (c) => {
      const { start, end } = bounds(c);
      const refunds = await c.db
        .select({ r: s.refunds, order: s.orders.orderNumber, by: s.users.name })
        .from(s.refunds)
        .innerJoin(s.orders, eq(s.orders.id, s.refunds.orderId))
        .leftJoin(s.users, eq(s.users.id, s.refunds.requestedBy))
        .where(and(eq(s.refunds.businessId, c.businessId), gte(s.refunds.createdAt, start), lt(s.refunds.createdAt, end), c.channelId ? eq(s.orders.channelId, c.channelId) : undefined));
      const cancels = await c.db
        .select({ o: s.orders, by: s.users.name })
        .from(s.orders)
        .leftJoin(s.users, eq(s.users.id, s.orders.cancelledBy))
        .where(and(eq(s.orders.businessId, c.businessId), eq(s.orders.status, "cancelled"), gte(s.orders.cancelledAt, start), lt(s.orders.cancelledAt, end), sql`${s.orders.cancelReason} <> 'Held cart discarded'`, c.channelId ? eq(s.orders.channelId, c.channelId) : undefined));
      const rows = [
        ...refunds.map((x) => ({ when: x.r.createdAt.toISOString(), kind: "Refund", order: x.order, amount: x.r.amountPaise, status: x.r.status.replace(/_/g, " "), reason: x.r.reason, by: x.by })),
        ...cancels.map((x) => ({ when: x.o.cancelledAt!.toISOString(), kind: "Cancellation", order: x.o.orderNumber, amount: x.o.totalPaise, status: x.o.paidPaise > x.o.refundedPaise ? "paid — refund due" : "unpaid", reason: x.o.cancelReason, by: x.by })),
      ].sort((a, b) => b.when.localeCompare(a.when));
      return { columns: [col("when", "When", "datetime"), col("kind", "Type"), col("order", "Order"), col("amount", "Amount", "money"), col("status", "Status"), col("reason", "Reason"), col("by", "By")], rows, notes: ["Refunds never return ingredients to stock. Cancellations before preparation reverse stock if enabled in settings."] };
    },
  },
  {
    id: "tax-summary",
    group: "Finance",
    title: "Tax summary",
    description: "Taxable value and tax by rate, for your accountant. Verify before filing.",
    filters: ["channel", "location"],
    run: async (c) => {
      const rows = await c.db
        .select({ name: s.orderTaxes.name, rate: s.orderTaxes.rateBps, taxable: sql<string>`sum(${s.orderTaxes.taxablePaise})`, tax: sql<string>`sum(${s.orderTaxes.taxPaise})`, n: sql<string>`count(distinct ${s.orderTaxes.orderId})` })
        .from(s.orderTaxes)
        .innerJoin(s.orders, eq(s.orders.id, s.orderTaxes.orderId))
        .where(where(c))
        .groupBy(s.orderTaxes.name, s.orderTaxes.rateBps)
        .orderBy(asc(s.orderTaxes.name));
      const m = await periodMetrics(c.db, c.businessId, { range: c.range, timeZone: c.settings.timezone, channelId: c.channelId, locationId: c.locationId, includeDemo: c.includeDemo });
      const out = rows.map((r) => ({ tax: r.name, rate: r.rate, orders: num(r.n), taxable: num(r.taxable), amount: num(r.tax) }));
      return {
        columns: [col("tax", "Tax"), col("rate", "Rate", "pct"), col("orders", "Orders", "int"), col("taxable", "Taxable value", "money"), col("amount", "Tax", "money")],
        rows: out,
        totals: { tax: "Total", ...sumBy(out, ["amount"]) },
        notes: [`Tax share of refunds in this period: ₹${((m.taxCollectedPaise - out.reduce((a, r) => a + r.amount, 0)) / -100).toFixed(2)}. Net tax collected: ₹${(m.taxCollectedPaise / 100).toFixed(2)}.`, "Rates are your configured rates. This is not a tax return — confirm treatment with your accountant."],
      };
    },
  },
  {
    id: "exceptions",
    group: "Operations",
    title: "Audit & operational exceptions",
    description: "Orders needing review, offline syncs, cash variances, failed webhooks and sensitive actions.",
    filters: [],
    run: async (c) => {
      const { start, end } = bounds(c);
      const review = await c.db.select({ o: s.orders }).from(s.orders).where(and(eq(s.orders.businessId, c.businessId), eq(s.orders.needsReview, true), gte(s.orders.placedAt, start), lt(s.orders.placedAt, end)));
      const variances = await c.db.select().from(s.cashSessions).where(and(eq(s.cashSessions.businessId, c.businessId), eq(s.cashSessions.status, "closed"), sql`abs(${s.cashSessions.variancePaise}) >= ${c.settings.cashVarianceAlertPaise}`, gte(s.cashSessions.closedAt, start), lt(s.cashSessions.closedAt, end)));
      const hooks = await c.db.select().from(s.webhookEvents).where(and(inArray(s.webhookEvents.status, ["failed", "rejected"]), gte(s.webhookEvents.receivedAt, start), lt(s.webhookEvents.receivedAt, end)));
      const sensitive = await c.db
        .select()
        .from(s.auditLogs)
        .where(and(eq(s.auditLogs.businessId, c.businessId), gte(s.auditLogs.createdAt, start), lt(s.auditLogs.createdAt, end), sql`${s.auditLogs.action} ~ '^(refund\\.|order\\.cancelled|pricing\\.batch_published|role\\.|user\\.|auth\\.login_failed|stock\\.adjustment|cash\\.variance)'`))
        .orderBy(desc(s.auditLogs.createdAt))
        .limit(300);
      const rows = [
        ...review.map((x) => ({ when: x.o.placedAt.toISOString(), type: "Order needs review", detail: `${x.o.orderNumber}: ${x.o.reviewReason ?? ""}`, by: x.o.isOfflineSync ? "offline sync" : "" })),
        ...variances.map((v) => ({ when: v.closedAt!.toISOString(), type: "Cash variance", detail: `₹${((v.variancePaise ?? 0) / 100).toFixed(2)} ${v.approvedBy ? "(approved)" : "(not approved)"}`, by: "" })),
        ...hooks.map((h) => ({ when: h.receivedAt.toISOString(), type: `Webhook ${h.status}`, detail: `${h.provider} ${h.eventType ?? ""} ${h.error ?? ""}`.trim(), by: "" })),
        ...sensitive.map((a) => ({ when: a.createdAt.toISOString(), type: a.action, detail: a.summary ?? "", by: a.actorName ?? a.actorType })),
      ].sort((a, b) => b.when.localeCompare(a.when));
      return { columns: [col("when", "When", "datetime"), col("type", "Type"), col("detail", "Detail"), col("by", "By")], rows };
    },
  },
];

export function reportById(id: string) {
  return REPORTS.find((r) => r.id === id) ?? null;
}
