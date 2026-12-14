import { boolean, integer, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { businessRef, businesses, createdAt, id, ts, updatedAt, users } from "./core";
import { customers } from "./people";

/**
 * Customer Website CMS: stores the complete editable website configuration
 * (brand theme, navigation, footer, built-in page sections, custom pages,
 * loyalty/punch-card display settings, and growth widgets) per business.
 */
export const websiteConfig = pgTable("website_config", {
  businessId: uuid("business_id")
    .primaryKey()
    .references(() => businesses.id),
  config: jsonb("config").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id),
  updatedAt: updatedAt(),
});

/** Prepaid meal pass plans (e.g. 5-Meal or 10-Meal Protein Pass) managed by admin. */
export const mealPassPlans = pgTable("meal_pass_plans", {
  id: id(),
  businessId: businessRef(),
  name: text("name").notNull(),
  description: text("description"),
  mealsCount: integer("meals_count").notNull(),
  pricePaise: integer("price_paise").notNull(),
  savingsText: text("savings_text"),
  badgeText: text("badge_text"),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
});

/** Customer-owned meal passes with remaining meal punches. */
export const customerMealPasses = pgTable("customer_meal_passes", {
  id: id(),
  businessId: businessRef(),
  customerId: uuid("customer_id")
    .notNull()
    .references(() => customers.id, { onDelete: "cascade" }),
  planId: uuid("plan_id").references(() => mealPassPlans.id),
  planName: text("plan_name").notNull(),
  totalMeals: integer("total_meals").notNull(),
  remainingMeals: integer("remaining_meals").notNull(),
  status: text("status")
    .$type<"pending_payment" | "active" | "exhausted" | "cancelled">()
    .notNull()
    .default("pending_payment"),
  expiresAt: ts("expires_at"),
  createdAt: createdAt(),
});

/** Central Media Asset Library: persists uploaded images in PostgreSQL for Vercel-safe serving. */
export const mediaAssets = pgTable("media_assets", {
  id: id(),
  businessId: businessRef(),
  filename: text("filename").notNull(),
  altText: text("alt_text").notNull().default(""),
  category: text("category")
    .$type<"product" | "category" | "banner" | "brand" | "general">()
    .notNull()
    .default("general"),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  dataBase64: text("data_base64").notNull(),
  width: integer("width"),
  height: integer("height"),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: createdAt(),
});
