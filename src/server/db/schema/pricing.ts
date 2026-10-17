import { sql } from "drizzle-orm";
import { boolean, check, index, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { businessRef, createdAt, id, locations, ts, users } from "./core";
import { salesChannels } from "./catalog";

export type PriceItemType = "variant" | "modifier_option";

/**
 * Explicit per-channel price (optionally per location, optionally scheduled).
 * An override is an absolute price: changing the master/base price never changes it.
 */
export const channelPrices = pgTable(
  "channel_prices",
  {
    id: id(),
    businessId: businessRef(),
    channelId: uuid("channel_id")
      .notNull()
      .references(() => salesChannels.id),
    itemType: text("item_type").$type<PriceItemType>().notNull(),
    itemId: uuid("item_id").notNull(),
    locationId: uuid("location_id").references(() => locations.id),
    pricePaise: integer("price_paise"),
    isAvailable: boolean("is_available").notNull().default(true),
    displayName: text("display_name"),
    displayDescription: text("display_description"),
    startsAt: ts("starts_at"),
    endsAt: ts("ends_at"),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    index("channel_prices_lookup_idx").on(t.channelId, t.itemType, t.itemId),
    check("channel_price_ck", sql`${t.pricePaise} is null or ${t.pricePaise} >= 0`),
  ],
);

export type RuleAdjustment = "fixed_price" | "amount_delta" | "percent_markup" | "percent_discount";
export type RuleRounding = "none" | "nearest_1" | "nearest_5" | "nearest_10" | "end_9";
export type RuleScope = "all" | "category" | "product" | "variant";

/** Rule-based price adjustments. Exactly one best-matching rule applies (see pricing engine docs). */
export const pricingRules = pgTable(
  "pricing_rules",
  {
    id: id(),
    businessId: businessRef(),
    name: text("name").notNull(),
    channelId: uuid("channel_id").references(() => salesChannels.id),
    locationId: uuid("location_id").references(() => locations.id),
    eventId: uuid("event_id"),
    scope: text("scope").$type<RuleScope>().notNull(),
    scopeId: uuid("scope_id"),
    adjustment: text("adjustment").$type<RuleAdjustment>().notNull(),
    value: integer("value").notNull(),
    rounding: text("rounding").$type<RuleRounding>().notNull().default("none"),
    minPricePaise: integer("min_price_paise"),
    maxPricePaise: integer("max_price_paise"),
    minMarginBps: integer("min_margin_bps"),
    daysOfWeek: integer("days_of_week").array(),
    startMinute: integer("start_minute"),
    endMinute: integer("end_minute"),
    startsAt: ts("starts_at"),
    endsAt: ts("ends_at"),
    priority: integer("priority").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    check("rule_scope_ck", sql`(${t.scope} = 'all') = (${t.scopeId} is null)`),
    check(
      "rule_minutes_ck",
      sql`(${t.startMinute} is null or (${t.startMinute} between 0 and 1439)) and (${t.endMinute} is null or (${t.endMinute} between 0 and 1440))`,
    ),
  ],
);

export type PublicationStatus =
  | "draft"
  | "pending"
  | "published"
  | "failed"
  | "unsupported"
  | "manual_action_required"
  /** Owner confirmed an update made in a provider portal — not verified by any API. */
  | "manually_confirmed";

export const priceChangeBatches = pgTable("price_change_batches", {
  id: id(),
  businessId: businessRef(),
  name: text("name").notNull(),
  reason: text("reason"),
  status: text("status")
    .$type<"draft" | "pending_approval" | "approved" | "published" | "partially_published" | "rejected">()
    .notNull()
    .default("draft"),
  requiresApproval: boolean("requires_approval").notNull().default(false),
  effectiveAt: ts("effective_at"),
  createdBy: uuid("created_by").references(() => users.id),
  approvedBy: uuid("approved_by").references(() => users.id),
  approvedAt: ts("approved_at"),
  publishedAt: ts("published_at"),
  createdAt: createdAt(),
});

export const priceChangeItems = pgTable(
  "price_change_items",
  {
    id: id(),
    batchId: uuid("batch_id")
      .notNull()
      .references(() => priceChangeBatches.id, { onDelete: "cascade" }),
    channelId: uuid("channel_id")
      .notNull()
      .references(() => salesChannels.id),
    itemType: text("item_type").$type<PriceItemType>().notNull(),
    itemId: uuid("item_id").notNull(),
    locationId: uuid("location_id").references(() => locations.id),
    oldPricePaise: integer("old_price_paise"),
    newPricePaise: integer("new_price_paise").notNull(),
    status: text("status").$type<PublicationStatus>().notNull().default("draft"),
    statusDetail: text("status_detail"),
    externalReference: text("external_reference"),
    attempts: integer("attempts").notNull().default(0),
    verifiedAt: ts("verified_at"),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("price_change_item_uq").on(t.batchId, t.channelId, t.itemType, t.itemId, t.locationId),
    check("price_change_new_ck", sql`${t.newPricePaise} >= 0`),
  ],
);

export const priceHistory = pgTable(
  "price_history",
  {
    id: id(),
    businessId: businessRef(),
    channelId: uuid("channel_id").references(() => salesChannels.id),
    itemType: text("item_type").$type<PriceItemType | "base">().notNull(),
    itemId: uuid("item_id").notNull(),
    locationId: uuid("location_id"),
    oldPricePaise: integer("old_price_paise"),
    newPricePaise: integer("new_price_paise"),
    effectiveAt: ts("effective_at").notNull().defaultNow(),
    reason: text("reason"),
    publicationStatus: text("publication_status").$type<PublicationStatus>().notNull(),
    batchItemId: uuid("batch_item_id"),
    actorId: uuid("actor_id").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("price_history_item_idx").on(t.itemType, t.itemId, t.createdAt)],
);

export const coupons = pgTable(
  "coupons",
  {
    id: id(),
    businessId: businessRef(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    kind: text("kind").$type<"percent" | "amount">().notNull(),
    value: integer("value").notNull(),
    maxDiscountPaise: integer("max_discount_paise"),
    minOrderPaise: integer("min_order_paise").notNull().default(0),
    channelIds: uuid("channel_ids").array(),
    fundedBy: text("funded_by").$type<"business" | "platform">().notNull().default("business"),
    startsAt: ts("starts_at"),
    endsAt: ts("ends_at"),
    usageLimit: integer("usage_limit"),
    perCustomerLimit: integer("per_customer_limit"),
    timesUsed: integer("times_used").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    isAutomatic: boolean("is_automatic").notNull().default(false),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("coupons_code_uq").on(t.businessId, sql`upper(${t.code})`),
    check("coupon_value_ck", sql`${t.value} > 0 and (${t.kind} <> 'percent' or ${t.value} <= 10000)`),
  ],
);

export const couponRedemptions = pgTable(
  "coupon_redemptions",
  {
    id: id(),
    couponId: uuid("coupon_id")
      .notNull()
      .references(() => coupons.id),
    orderId: uuid("order_id").notNull(),
    customerId: uuid("customer_id"),
    discountPaise: integer("discount_paise").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("coupon_redemption_order_uq").on(t.couponId, t.orderId)],
);
