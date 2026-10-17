import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { businessRef, createdAt, id, locations, trucks, ts, users } from "./core";
import { salesChannels } from "./catalog";
import { orders } from "./orders";

/**
 * classification decides how an expense enters profit:
 *  - operating: operating expenses (opex)
 *  - inventory_purchase: excluded from opex (cost reaches P&L as COGS when stock is consumed)
 *  - labor: opex unless labor cost source = attendance
 *  - platform_fee: marketplace commissions / payment fees, shown in contribution
 */
export type ExpenseClassification = "operating" | "inventory_purchase" | "labor" | "platform_fee";

export const expenseCategories = pgTable(
  "expense_categories",
  {
    id: id(),
    businessId: businessRef(),
    name: text("name").notNull(),
    classification: text("classification").$type<ExpenseClassification>().notNull().default("operating"),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [uniqueIndex("expense_categories_uq").on(t.businessId, t.name)],
);

export const recurringExpenses = pgTable("recurring_expenses", {
  id: id(),
  businessId: businessRef(),
  categoryId: uuid("category_id")
    .notNull()
    .references(() => expenseCategories.id),
  description: text("description").notNull(),
  amountPaise: integer("amount_paise").notNull(),
  frequency: text("frequency").$type<"weekly" | "monthly" | "quarterly" | "yearly">().notNull(),
  nextDueOn: date("next_due_on").notNull(),
  vendor: text("vendor"),
  locationId: uuid("location_id").references(() => locations.id),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
});

export const expenses = pgTable(
  "expenses",
  {
    id: id(),
    businessId: businessRef(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => expenseCategories.id),
    expenseDate: date("expense_date").notNull(),
    description: text("description").notNull(),
    vendor: text("vendor"),
    amountPaise: integer("amount_paise").notNull(),
    taxPaise: integer("tax_paise").notNull().default(0),
    paymentMethod: text("payment_method"),
    paymentStatus: text("payment_status").$type<"unpaid" | "paid">().notNull().default("paid"),
    paidFromCashSessionId: uuid("paid_from_cash_session_id"),
    status: text("status").$type<"submitted" | "approved" | "rejected">().notNull().default("approved"),
    truckId: uuid("truck_id").references(() => trucks.id),
    locationId: uuid("location_id").references(() => locations.id),
    eventId: uuid("event_id"),
    recurringId: uuid("recurring_id").references(() => recurringExpenses.id),
    isReimbursable: boolean("is_reimbursable").notNull().default(false),
    reimbursedAt: ts("reimbursed_at"),
    attachmentPath: text("attachment_path"),
    isDemo: boolean("is_demo").notNull().default(false),
    submittedBy: uuid("submitted_by").references(() => users.id),
    approvedBy: uuid("approved_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    index("expenses_date_idx").on(t.businessId, t.expenseDate),
    uniqueIndex("expenses_recurring_uq")
      .on(t.recurringId, t.expenseDate)
      .where(sql`${t.recurringId} is not null`),
    check("expense_amount_ck", sql`${t.amountPaise} > 0`),
  ],
);

/** Marketplace / payment-provider payouts, imported from statements or APIs. */
export const settlements = pgTable(
  "settlements",
  {
    id: id(),
    businessId: businessRef(),
    channelId: uuid("channel_id").references(() => salesChannels.id),
    provider: text("provider").notNull(),
    reference: text("reference").notNull(),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    payoutDate: date("payout_date"),
    grossSalesPaise: integer("gross_sales_paise").notNull().default(0),
    commissionPaise: integer("commission_paise").notNull().default(0),
    taxOnFeesPaise: integer("tax_on_fees_paise").notNull().default(0),
    otherDeductionsPaise: integer("other_deductions_paise").notNull().default(0),
    adjustmentsPaise: integer("adjustments_paise").notNull().default(0),
    netPayoutPaise: integer("net_payout_paise").notNull(),
    expectedNetPaise: integer("expected_net_paise"),
    status: text("status").$type<"imported" | "reconciled" | "discrepancy">().notNull().default("imported"),
    source: text("source").$type<"csv" | "manual" | "api">().notNull(),
    notes: text("notes"),
    importedBy: uuid("imported_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("settlements_ref_uq").on(t.businessId, t.provider, t.reference)],
);

export const settlementLines = pgTable(
  "settlement_lines",
  {
    id: id(),
    settlementId: uuid("settlement_id")
      .notNull()
      .references(() => settlements.id, { onDelete: "cascade" }),
    externalOrderId: text("external_order_id"),
    orderId: uuid("order_id").references(() => orders.id),
    grossPaise: integer("gross_paise").notNull().default(0),
    commissionPaise: integer("commission_paise").notNull().default(0),
    feesPaise: integer("fees_paise").notNull().default(0),
    netPaise: integer("net_paise").notNull().default(0),
    expectedNetPaise: integer("expected_net_paise"),
    status: text("status").$type<"matched" | "unmatched" | "mismatch">().notNull(),
    detail: text("detail"),
  },
  (t) => [index("settlement_lines_order_idx").on(t.orderId)],
);
