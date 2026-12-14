import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { businessRef, createdAt, devices, id, locations, trucks, ts, users } from "./core";
import { modifierOptions, productVariants, products, salesChannels, taxCategories, taxRates } from "./catalog";
import { recipeVersions } from "./inventory";
import { customers } from "./people";

export const ORDER_STATUSES = [
  "draft",
  "pending_payment",
  "confirmed",
  "accepted",
  "preparing",
  "ready",
  "completed",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = [
  "unpaid",
  "pending",
  "partially_paid",
  "paid",
  "partially_refunded",
  "refunded",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const orderSequences = pgTable(
  "order_sequences",
  {
    businessId: businessRef(),
    day: date("day").notNull(),
    lastNumber: integer("last_number").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.businessId, t.day] })],
);

export const orders = pgTable(
  "orders",
  {
    id: id(),
    businessId: businessRef(),
    orderNumber: text("order_number").notNull(),
    businessDay: date("business_day").notNull(),
    /** Random public token used in customer-facing tracking URLs (never the internal id). */
    publicToken: text("public_token").notNull(),
    channelId: uuid("channel_id")
      .notNull()
      .references(() => salesChannels.id),
    truckId: uuid("truck_id").references(() => trucks.id),
    locationId: uuid("location_id").references(() => locations.id),
    eventId: uuid("event_id"),
    qrCodeId: uuid("qr_code_id"),
    deviceId: uuid("device_id").references(() => devices.id),
    cashSessionId: uuid("cash_session_id"),
    externalOrderId: text("external_order_id"),
    idempotencyKey: text("idempotency_key").notNull(),
    status: text("status").$type<OrderStatus>().notNull(),
    paymentStatus: text("payment_status").$type<PaymentStatus>().notNull().default("unpaid"),
    fulfillment: text("fulfillment").$type<"takeaway" | "dine_in" | "delivery" | "pickup">().notNull().default("takeaway"),
    deliveryAddress: text("delivery_address"),
    deliveryLandmark: text("delivery_landmark"),
    deliveryPincode: text("delivery_pincode"),
    deliveryFeePaise: integer("delivery_fee_paise").notNull().default(0),
    tipPaise: integer("tip_paise").notNull().default(0),
    scheduledFor: ts("scheduled_for"),
    cutleryRequested: boolean("cutlery_requested").notNull().default(false),
    customerId: uuid("customer_id").references(() => customers.id),
    customerName: text("customer_name"),
    customerPhone: text("customer_phone"),
    notes: text("notes"),
    pricesIncludeTax: boolean("prices_include_tax").notNull(),
    subtotalPaise: integer("subtotal_paise").notNull(),
    discountPaise: integer("discount_paise").notNull().default(0),
    chargesPaise: integer("charges_paise").notNull().default(0),
    taxPaise: integer("tax_paise").notNull().default(0),
    roundingPaise: integer("rounding_paise").notNull().default(0),
    totalPaise: integer("total_paise").notNull(),
    paidPaise: integer("paid_paise").notNull().default(0),
    refundedPaise: integer("refunded_paise").notNull().default(0),
    /** Estimated cost of goods (recipe snapshot at order time). Label as estimate in reports. */
    estimatedCogsPaise: integer("estimated_cogs_paise").notNull().default(0),
    estimatedCommissionPaise: integer("estimated_commission_paise").notNull().default(0),
    couponId: uuid("coupon_id"),
    couponCode: text("coupon_code"),
    discountFundedBy: text("discount_funded_by").$type<"business" | "platform">(),
    loyaltyPointsEarned: integer("loyalty_points_earned").notNull().default(0),
    loyaltyPointsRedeemed: integer("loyalty_points_redeemed").notNull().default(0),
    inventoryDeductedAt: ts("inventory_deducted_at"),
    isOfflineSync: boolean("is_offline_sync").notNull().default(false),
    needsReview: boolean("needs_review").notNull().default(false),
    reviewReason: text("review_reason"),
    isDemo: boolean("is_demo").notNull().default(false),
    cancelReason: text("cancel_reason"),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
    placedAt: ts("placed_at").notNull().defaultNow(),
    confirmedAt: ts("confirmed_at"),
    acceptedAt: ts("accepted_at"),
    readyAt: ts("ready_at"),
    completedAt: ts("completed_at"),
    cancelledAt: ts("cancelled_at"),
    cancelledBy: uuid("cancelled_by").references(() => users.id),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("orders_idem_uq").on(t.businessId, t.idempotencyKey),
    uniqueIndex("orders_public_token_uq").on(t.publicToken),
    uniqueIndex("orders_external_uq")
      .on(t.channelId, t.externalOrderId)
      .where(sql`${t.externalOrderId} is not null`),
    uniqueIndex("orders_number_uq").on(t.businessId, t.businessDay, t.orderNumber),
    index("orders_status_idx").on(t.businessId, t.status),
    index("orders_day_idx").on(t.businessId, t.businessDay),
    index("orders_placed_idx").on(t.businessId, t.placedAt),
    check(
      "orders_status_ck",
      sql`${t.status} in ('draft','pending_payment','confirmed','accepted','preparing','ready','completed','cancelled')`,
    ),
    check(
      "orders_payment_status_ck",
      sql`${t.paymentStatus} in ('unpaid','pending','partially_paid','paid','partially_refunded','refunded')`,
    ),
    check("orders_money_ck", sql`${t.totalPaise} >= 0 and ${t.subtotalPaise} >= 0 and ${t.discountPaise} >= 0`),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: id(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    parentItemId: uuid("parent_item_id"),
    productId: uuid("product_id").references(() => products.id),
    variantId: uuid("variant_id").references(() => productVariants.id),
    name: text("name").notNull(),
    variantName: text("variant_name"),
    quantity: integer("quantity").notNull(),
    /** Unit price incl. modifiers, as charged (gross of tax if prices include tax). */
    unitPricePaise: integer("unit_price_paise").notNull(),
    basePricePaise: integer("base_price_paise").notNull(),
    modifiersPaise: integer("modifiers_paise").notNull().default(0),
    lineSubtotalPaise: integer("line_subtotal_paise").notNull(),
    lineDiscountPaise: integer("line_discount_paise").notNull().default(0),
    taxableAmountPaise: integer("taxable_amount_paise").notNull().default(0),
    lineTaxPaise: integer("line_tax_paise").notNull().default(0),
    lineTotalPaise: integer("line_total_paise").notNull(),
    taxCategoryId: uuid("tax_category_id").references(() => taxCategories.id),
    taxRateBps: integer("tax_rate_bps").notNull().default(0),
    priceSource: text("price_source"),
    recipeVersionId: uuid("recipe_version_id").references(() => recipeVersions.id),
    unitCostPaise: integer("unit_cost_paise").notNull().default(0),
    notes: text("notes"),
    kdsStation: text("kds_station"),
    prepStatus: text("prep_status").$type<"pending" | "preparing" | "ready" | "served" | "voided">().notNull().default("pending"),
    createdAt: createdAt(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId), check("order_item_qty_ck", sql`${t.quantity} > 0`)],
);

export const orderItemModifiers = pgTable("order_item_modifiers", {
  id: id(),
  orderItemId: uuid("order_item_id")
    .notNull()
    .references(() => orderItems.id, { onDelete: "cascade" }),
  modifierOptionId: uuid("modifier_option_id").references(() => modifierOptions.id),
  groupName: text("group_name"),
  name: text("name").notNull(),
  pricePaise: integer("price_paise").notNull(),
});

export const orderTaxes = pgTable("order_taxes", {
  id: id(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  taxRateId: uuid("tax_rate_id").references(() => taxRates.id),
  name: text("name").notNull(),
  rateBps: integer("rate_bps").notNull(),
  taxablePaise: integer("taxable_paise").notNull(),
  taxPaise: integer("tax_paise").notNull(),
});

export const orderCharges = pgTable("order_charges", {
  id: id(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  kind: text("kind").$type<"packaging" | "service" | "delivery" | "other">().notNull(),
  name: text("name").notNull(),
  amountPaise: integer("amount_paise").notNull(),
});

export const orderStatusHistory = pgTable(
  "order_status_history",
  {
    id: id(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    source: text("source").notNull(),
    actorId: uuid("actor_id").references(() => users.id),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("order_history_order_idx").on(t.orderId)],
);

export type PaymentMethod = "cash" | "upi" | "card" | "online" | "marketplace" | "wallet" | "other";

export const payments = pgTable(
  "payments",
  {
    id: id(),
    businessId: businessRef(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id),
    method: text("method").$type<PaymentMethod>().notNull(),
    provider: text("provider").notNull().default("manual"),
    status: text("status").$type<"pending" | "succeeded" | "failed" | "cancelled">().notNull(),
    amountPaise: integer("amount_paise").notNull(),
    currency: text("currency").notNull().default("INR"),
    tenderedPaise: integer("tendered_paise"),
    changePaise: integer("change_paise"),
    feePaise: integer("fee_paise").notNull().default(0),
    reference: text("reference"),
    providerPaymentId: text("provider_payment_id"),
    providerOrderId: text("provider_order_id"),
    /** How the payment was established — staff attestation is not provider verification. */
    verification: text("verification")
      .$type<"staff_recorded" | "provider_webhook" | "provider_api" | "marketplace_settlement" | "offline_unverified">()
      .notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    cashSessionId: uuid("cash_session_id"),
    settlementId: uuid("settlement_id"),
    reconciliationStatus: text("reconciliation_status")
      .$type<"unreconciled" | "matched" | "discrepancy" | "not_applicable">()
      .notNull()
      .default("unreconciled"),
    failureReason: text("failure_reason"),
    recordedBy: uuid("recorded_by").references(() => users.id),
    createdAt: createdAt(),
    succeededAt: ts("succeeded_at"),
  },
  (t) => [
    uniqueIndex("payments_idem_uq").on(t.businessId, t.idempotencyKey),
    uniqueIndex("payments_provider_uq")
      .on(t.provider, t.providerPaymentId)
      .where(sql`${t.providerPaymentId} is not null`),
    index("payments_order_idx").on(t.orderId),
    index("payments_time_idx").on(t.businessId, t.createdAt),
    check("payments_amount_ck", sql`${t.amountPaise} > 0`),
  ],
);

export const refunds = pgTable(
  "refunds",
  {
    id: id(),
    businessId: businessRef(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id),
    paymentId: uuid("payment_id").references(() => payments.id),
    amountPaise: integer("amount_paise").notNull(),
    taxPaise: integer("tax_paise").notNull().default(0),
    method: text("method").$type<PaymentMethod>().notNull(),
    status: text("status").$type<"pending_approval" | "succeeded" | "failed" | "rejected">().notNull(),
    reason: text("reason").notNull(),
    providerRefundId: text("provider_refund_id"),
    idempotencyKey: text("idempotency_key").notNull(),
    cashSessionId: uuid("cash_session_id"),
    requestedBy: uuid("requested_by").references(() => users.id),
    approvedBy: uuid("approved_by").references(() => users.id),
    createdAt: createdAt(),
    completedAt: ts("completed_at"),
  },
  (t) => [
    uniqueIndex("refunds_idem_uq").on(t.businessId, t.idempotencyKey),
    index("refunds_order_idx").on(t.orderId),
    check("refunds_amount_ck", sql`${t.amountPaise} > 0`),
  ],
);

/** A cash drawer session (shift). Expected cash is derived, never typed. */
export const cashSessions = pgTable(
  "cash_sessions",
  {
    id: id(),
    businessId: businessRef(),
    truckId: uuid("truck_id").references(() => trucks.id),
    locationId: uuid("location_id").references(() => locations.id),
    status: text("status").$type<"open" | "closed">().notNull().default("open"),
    openingFloatPaise: integer("opening_float_paise").notNull(),
    expectedCashPaise: integer("expected_cash_paise"),
    countedCashPaise: integer("counted_cash_paise"),
    variancePaise: integer("variance_paise"),
    denominations: text("denominations"),
    notes: text("notes"),
    openedBy: uuid("opened_by")
      .notNull()
      .references(() => users.id),
    closedBy: uuid("closed_by").references(() => users.id),
    handedOverTo: uuid("handed_over_to").references(() => users.id),
    approvedBy: uuid("approved_by").references(() => users.id),
    openedAt: ts("opened_at").notNull().defaultNow(),
    closedAt: ts("closed_at"),
  },
  (t) => [
    uniqueIndex("cash_session_open_uq")
      .on(t.businessId, t.truckId)
      .where(sql`${t.status} = 'open'`),
  ],
);

export const cashMovements = pgTable(
  "cash_movements",
  {
    id: id(),
    cashSessionId: uuid("cash_session_id")
      .notNull()
      .references(() => cashSessions.id),
    kind: text("kind").$type<"pay_in" | "pay_out" | "deposit" | "withdrawal" | "expense">().notNull(),
    amountPaise: integer("amount_paise").notNull(),
    reason: text("reason").notNull(),
    expenseId: uuid("expense_id"),
    actorId: uuid("actor_id").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [check("cash_movement_amount_ck", sql`${t.amountPaise} > 0`)],
);

/** Order-level fee ledger for marketplace estimates (kept numeric for fractional bps math). */
export const orderFeeEstimates = pgTable("order_fee_estimates", {
  orderId: uuid("order_id")
    .primaryKey()
    .references(() => orders.id, { onDelete: "cascade" }),
  commissionBasePaise: integer("commission_base_paise").notNull(),
  commissionPaise: integer("commission_paise").notNull(),
  taxOnCommissionPaise: integer("tax_on_commission_paise").notNull(),
  fixedFeePaise: integer("fixed_fee_paise").notNull(),
  paymentFeePaise: integer("payment_fee_paise").notNull(),
  commissionBps: numeric("commission_bps", { precision: 8, scale: 2, mode: "number" }).notNull(),
  verifiedRates: boolean("verified_rates").notNull(),
});
