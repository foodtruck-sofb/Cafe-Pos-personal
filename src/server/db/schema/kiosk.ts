import { sql } from "drizzle-orm";
import { boolean, check, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { businessRef, businesses, createdAt, id, ts, updatedAt, users } from "./core";
import { categories, products } from "./catalog";
import { coupons } from "./pricing";

/**
 * Kiosk Studio: content for the customer kiosk. Never holds prices, payment settings or secrets —
 * prices, availability and modifiers always come from the live menu.
 */

/** Uploaded kiosk images/videos. Binary lives in storage; this is metadata. Private until `liveSince` is set. */
export const kioskMedia = pgTable(
  "kiosk_media",
  {
    id: id(),
    businessId: businessRef(),
    type: text("type").$type<"image" | "video">().notNull(),
    path: text("path").notNull(),
    thumbPath: text("thumb_path"),
    mime: text("mime").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    width: integer("width"),
    height: integer("height"),
    name: text("name").notNull(),
    description: text("description"),
    tags: text("tags").array().notNull().default(sql`ARRAY[]::text[]`),
    folder: text("folder"),
    /** Set when first referenced by published content; the file is then served without sign-in. */
    liveSince: ts("live_since"),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("kiosk_media_path_uq").on(t.path), index("kiosk_media_biz_idx").on(t.businessId, t.createdAt)],
);

/** Promotional campaigns. "scheduled" and "expired" are derived from the dates of a published campaign. */
export const kioskCampaigns = pgTable(
  "kiosk_campaigns",
  {
    id: id(),
    businessId: businessRef(),
    name: text("name").notNull(),
    description: text("description"),
    headline: text("headline").notNull(),
    subheadline: text("subheadline"),
    ctaLabel: text("cta_label"),
    mediaId: uuid("media_id").references(() => kioskMedia.id),
    startsAt: ts("starts_at"),
    endsAt: ts("ends_at"),
    status: text("status").$type<"draft" | "published" | "paused" | "archived">().notNull().default("draft"),
    priority: integer("priority").notNull().default(0),
    position: text("position").$type<"welcome" | "attract" | "menu">().notNull().default("attract"),
    productId: uuid("product_id").references(() => products.id),
    categoryId: uuid("category_id").references(() => categories.id),
    couponId: uuid("coupon_id").references(() => coupons.id),
    /** Customer-facing offer text; shown only while the linked coupon is redeemable on the kiosk. */
    offerText: text("offer_text"),
    durationSeconds: integer("duration_seconds").notNull().default(8),
    publishedAt: ts("published_at"),
    publishedBy: uuid("published_by").references(() => users.id),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("kiosk_campaign_live_idx").on(t.businessId, t.status, t.position),
    check("kiosk_campaign_window_ck", sql`${t.endsAt} is null or ${t.startsAt} is null or ${t.endsAt} > ${t.startsAt}`),
    check("kiosk_campaign_duration_ck", sql`${t.durationSeconds} between 3 and 60`),
  ],
);

/** The working draft (one per business). */
export const kioskDrafts = pgTable("kiosk_drafts", {
  businessId: uuid("business_id")
    .primaryKey()
    .references(() => businesses.id),
  config: jsonb("config").notNull(),
  baseVersion: integer("base_version"),
  updatedBy: uuid("updated_by").references(() => users.id),
  updatedAt: updatedAt(),
});

/** Immutable published snapshots. Rollback points the live pointer at an older row. */
export const kioskVersions = pgTable(
  "kiosk_versions",
  {
    id: id(),
    businessId: businessRef(),
    version: integer("version").notNull(),
    config: jsonb("config").notNull(),
    note: text("note"),
    publishedBy: uuid("published_by").references(() => users.id),
    publishedAt: createdAt(),
  },
  (t) => [uniqueIndex("kiosk_version_uq").on(t.businessId, t.version)],
);

/** Live pointer + maintenance switch. Maintenance takes effect immediately (no publish needed). */
export const kioskState = pgTable("kiosk_state", {
  businessId: uuid("business_id")
    .primaryKey()
    .references(() => businesses.id),
  liveVersionId: uuid("live_version_id").references(() => kioskVersions.id),
  maintenance: boolean("maintenance").notNull().default(false),
  maintenanceMessage: text("maintenance_message"),
  reopensAt: ts("reopens_at"),
  changedBy: uuid("changed_by").references(() => users.id),
  changedAt: updatedAt(),
});
