import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { businessRef, createdAt, id, updatedAt } from "./core";

export const taxRates = pgTable(
  "tax_rates",
  {
    id: id(),
    businessId: businessRef(),
    name: text("name").notNull(),
    rateBps: integer("rate_bps").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [check("tax_rate_range_ck", sql`${t.rateBps} >= 0 and ${t.rateBps} <= 10000`)],
);

/** A tax category groups one or more rates (e.g. "Restaurant GST" = CGST + SGST). */
export const taxCategories = pgTable("tax_categories", {
  id: id(),
  businessId: businessRef(),
  name: text("name").notNull(),
  description: text("description"),
  createdAt: createdAt(),
});

export const taxCategoryRates = pgTable(
  "tax_category_rates",
  {
    taxCategoryId: uuid("tax_category_id")
      .notNull()
      .references(() => taxCategories.id, { onDelete: "cascade" }),
    taxRateId: uuid("tax_rate_id")
      .notNull()
      .references(() => taxRates.id),
  },
  (t) => [primaryKey({ columns: [t.taxCategoryId, t.taxRateId] })],
);

export type CommissionBasis = "gross_incl_tax" | "subtotal_ex_tax" | "net_after_discount_ex_tax";

/** Sales channels: POS, kiosk, QR, marketplaces, catering. New channels are configuration, not code. */
export const salesChannels = pgTable(
  "sales_channels",
  {
    id: id(),
    businessId: businessRef(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    kind: text("kind").$type<"direct" | "marketplace" | "catering">().notNull(),
    provider: text("provider"),
    isActive: boolean("is_active").notNull().default(true),
    commissionBps: integer("commission_bps").notNull().default(0),
    commissionBasis: text("commission_basis")
      .$type<CommissionBasis>()
      .notNull()
      .default("subtotal_ex_tax"),
    fixedFeePerOrderPaise: integer("fixed_fee_per_order_paise").notNull().default(0),
    taxOnCommissionBps: integer("tax_on_commission_bps").notNull().default(0),
    paymentFeeBps: integer("payment_fee_bps").notNull().default(0),
    packagingChargePaise: integer("packaging_charge_paise").notNull().default(0),
    commissionVerified: boolean("commission_verified").notNull().default(false),
    commissionNotes: text("commission_notes"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("channels_code_uq").on(t.businessId, t.code)],
);

export const categories = pgTable(
  "categories",
  {
    id: id(),
    businessId: businessRef(),
    name: text("name").notNull(),
    menuGroup: text("menu_group"),
    description: text("description"),
    imageUrl: text("image_url"),
    icon: text("icon"),
    isFeatured: boolean("is_featured").notNull().default(false),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    kdsStation: text("kds_station"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("categories_name_uq").on(t.businessId, t.name)],
);

export const products = pgTable(
  "products",
  {
    id: id(),
    businessId: businessRef(),
    categoryId: uuid("category_id").references(() => categories.id),
    name: text("name").notNull(),
    shortDescription: text("short_description"),
    description: text("description"),
    kind: text("kind").$type<"standard" | "combo">().notNull().default("standard"),
    imageUrl: text("image_url"),
    imageUrls: text("image_urls").array().notNull().default(sql`ARRAY[]::text[]`),
    ingredientsText: text("ingredients_text"),
    servingText: text("serving_text"),
    proteinGrams: integer("protein_grams"),
    calories: integer("calories"),
    nutritionVerified: boolean("nutrition_verified").notNull().default(false),
    allergens: text("allergens").array().notNull().default(sql`ARRAY[]::text[]`),
    dietaryLabels: text("dietary_labels").array().notNull().default(sql`ARRAY[]::text[]`),
    taxCategoryId: uuid("tax_category_id").references(() => taxCategories.id),
    prepMinutes: integer("prep_minutes"),
    isBestseller: boolean("is_bestseller").notNull().default(false),
    isSignature: boolean("is_signature").notNull().default(false),
    isNewArrival: boolean("is_new_arrival").notNull().default(false),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    status: text("status").$type<"active" | "inactive" | "archived">().notNull().default("active"),
    isAvailable: boolean("is_available").notNull().default(true),
    unavailableReason: text("unavailable_reason"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("products_category_idx").on(t.categoryId)],
);

/** Every sellable unit is a variant. Products without sizes have exactly one ("Regular"). */
export const productVariants = pgTable(
  "product_variants",
  {
    id: id(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id),
    name: text("name").notNull().default("Regular"),
    sku: text("sku"),
    basePricePaise: integer("base_price_paise").notNull().default(0),
    compareAtPricePaise: integer("compare_at_price_paise"),
    priceIsDemo: boolean("price_is_demo").notNull().default(false),
    isDefault: boolean("is_default").notNull().default(true),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("variants_sku_uq").on(t.sku).where(sql`${t.sku} is not null`),
    check("variant_price_ck", sql`${t.basePricePaise} >= 0`),
  ],
);

export const modifierGroups = pgTable("modifier_groups", {
  id: id(),
  businessId: businessRef(),
  name: text("name").notNull(),
  minSelect: integer("min_select").notNull().default(0),
  maxSelect: integer("max_select").notNull().default(1),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
});

export const modifierOptions = pgTable(
  "modifier_options",
  {
    id: id(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => modifierGroups.id),
    name: text("name").notNull(),
    pricePaise: integer("price_paise").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    isAvailable: boolean("is_available").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [check("modifier_price_ck", sql`${t.pricePaise} >= 0`)],
);

export const productModifierGroups = pgTable(
  "product_modifier_groups",
  {
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    groupId: uuid("group_id")
      .notNull()
      .references(() => modifierGroups.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.productId, t.groupId] })],
);

/** Components of a combo product (combo variant → component variants). */
export const comboItems = pgTable(
  "combo_items",
  {
    id: id(),
    comboVariantId: uuid("combo_variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "cascade" }),
    componentVariantId: uuid("component_variant_id")
      .notNull()
      .references(() => productVariants.id),
    quantity: integer("quantity").notNull().default(1),
  },
  (t) => [check("combo_qty_ck", sql`${t.quantity} > 0`)],
);
