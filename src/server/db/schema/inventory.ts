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
import { businessRef, createdAt, id, trucks, ts, users } from "./core";
import { modifierOptions, productVariants, salesChannels } from "./catalog";

export type BaseUnit = "g" | "ml" | "pc";

const qty = (name: string) => numeric(name, { precision: 14, scale: 3, mode: "number" });
/** Cost in paise per base unit; fractional (e.g. ₹185/kg = 18.5 paise/g). */
const unitCost = (name: string) => numeric(name, { precision: 14, scale: 4, mode: "number" });

export const ingredients = pgTable(
  "ingredients",
  {
    id: id(),
    businessId: businessRef(),
    name: text("name").notNull(),
    sku: text("sku"),
    kind: text("kind").$type<"ingredient" | "packaging" | "supply">().notNull().default("ingredient"),
    baseUnit: text("base_unit").$type<BaseUnit>().notNull(),
    category: text("category"),
    /** Weighted-average cost, paise per base unit. Updated on every goods receipt. */
    avgCostPaise: unitCost("avg_cost_paise").notNull().default(0),
    lastCostPaise: unitCost("last_cost_paise"),
    reorderLevel: qty("reorder_level"),
    reorderQuantity: qty("reorder_quantity"),
    shelfLifeDays: integer("shelf_life_days"),
    storageNotes: text("storage_notes"),
    preferredSupplierId: uuid("preferred_supplier_id"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("ingredients_name_uq").on(t.businessId, sql`lower(${t.name})`)],
);

/** Purchase/count units for an ingredient, e.g. "kg" = 1000 g, "tray" = 30 pc. */
export const ingredientUnits = pgTable(
  "ingredient_units",
  {
    id: id(),
    ingredientId: uuid("ingredient_id")
      .notNull()
      .references(() => ingredients.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    factor: qty("factor").notNull(),
  },
  (t) => [
    uniqueIndex("ingredient_units_uq").on(t.ingredientId, t.name),
    check("unit_factor_ck", sql`${t.factor} > 0`),
  ],
);

export const inventoryLocations = pgTable("inventory_locations", {
  id: id(),
  businessId: businessRef(),
  name: text("name").notNull(),
  kind: text("kind").$type<"truck" | "storage" | "commissary">().notNull().default("truck"),
  truckId: uuid("truck_id").references(() => trucks.id),
  isDefault: boolean("is_default").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
});

/** Projection of the ledger. Updated only inside the same transaction as a stock movement. */
export const stockLevels = pgTable(
  "stock_levels",
  {
    ingredientId: uuid("ingredient_id")
      .notNull()
      .references(() => ingredients.id),
    locationId: uuid("location_id")
      .notNull()
      .references(() => inventoryLocations.id),
    quantity: qty("quantity").notNull().default(0),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.ingredientId, t.locationId] })],
);

export type MovementType =
  | "opening"
  | "purchase_receipt"
  | "consumption"
  | "consumption_reversal"
  | "waste"
  | "adjustment"
  | "count_variance"
  | "transfer_in"
  | "transfer_out"
  | "return_to_supplier"
  | "expired";

/** Auditable stock ledger. Quantity is signed (+in / −out), in the ingredient's base unit. */
export const stockMovements = pgTable(
  "stock_movements",
  {
    id: id(),
    businessId: businessRef(),
    ingredientId: uuid("ingredient_id")
      .notNull()
      .references(() => ingredients.id),
    locationId: uuid("location_id")
      .notNull()
      .references(() => inventoryLocations.id),
    type: text("type").$type<MovementType>().notNull(),
    quantity: qty("quantity").notNull(),
    unitCostPaise: unitCost("unit_cost_paise").notNull().default(0),
    totalCostPaise: integer("total_cost_paise").notNull().default(0),
    balanceAfter: qty("balance_after"),
    sourceType: text("source_type"),
    sourceId: text("source_id"),
    idempotencyKey: text("idempotency_key").notNull(),
    reason: text("reason"),
    actorId: uuid("actor_id").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("stock_movements_idem_uq").on(t.idempotencyKey),
    index("stock_movements_ing_idx").on(t.ingredientId, t.createdAt),
    index("stock_movements_source_idx").on(t.sourceType, t.sourceId),
    index("stock_movements_time_idx").on(t.businessId, t.createdAt),
    check("stock_movement_nonzero_ck", sql`${t.quantity} <> 0`),
  ],
);

/** Received lots, used for expiry alerts (no lot-level depletion: see docs/INVENTORY.md). */
export const stockLots = pgTable(
  "stock_lots",
  {
    id: id(),
    businessId: businessRef(),
    ingredientId: uuid("ingredient_id")
      .notNull()
      .references(() => ingredients.id),
    locationId: uuid("location_id")
      .notNull()
      .references(() => inventoryLocations.id),
    quantityReceived: qty("quantity_received").notNull(),
    receivedAt: ts("received_at").notNull().defaultNow(),
    expiresOn: date("expires_on"),
    sourceId: text("source_id"),
    isClosed: boolean("is_closed").notNull().default(false),
  },
  (t) => [index("stock_lots_expiry_idx").on(t.expiresOn)],
);

export const stockCounts = pgTable("stock_counts", {
  id: id(),
  businessId: businessRef(),
  locationId: uuid("location_id")
    .notNull()
    .references(() => inventoryLocations.id),
  status: text("status").$type<"in_progress" | "posted" | "cancelled">().notNull().default("in_progress"),
  notes: text("notes"),
  startedBy: uuid("started_by").references(() => users.id),
  postedBy: uuid("posted_by").references(() => users.id),
  createdAt: createdAt(),
  postedAt: ts("posted_at"),
});

export const stockCountLines = pgTable(
  "stock_count_lines",
  {
    id: id(),
    countId: uuid("count_id")
      .notNull()
      .references(() => stockCounts.id, { onDelete: "cascade" }),
    ingredientId: uuid("ingredient_id")
      .notNull()
      .references(() => ingredients.id),
    expectedQuantity: qty("expected_quantity").notNull(),
    countedQuantity: qty("counted_quantity"),
  },
  (t) => [uniqueIndex("stock_count_line_uq").on(t.countId, t.ingredientId)],
);

export const recipeVersions = pgTable(
  "recipe_versions",
  {
    id: id(),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id),
    version: integer("version").notNull(),
    yieldPortions: qty("yield_portions").notNull().default(1),
    instructions: text("instructions"),
    notes: text("notes"),
    isActive: boolean("is_active").notNull().default(false),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("recipe_version_uq").on(t.variantId, t.version),
    uniqueIndex("recipe_active_uq").on(t.variantId).where(sql`${t.isActive}`),
    check("recipe_yield_ck", sql`${t.yieldPortions} > 0`),
  ],
);

export const recipeLines = pgTable(
  "recipe_lines",
  {
    id: id(),
    recipeVersionId: uuid("recipe_version_id")
      .notNull()
      .references(() => recipeVersions.id, { onDelete: "cascade" }),
    ingredientId: uuid("ingredient_id")
      .notNull()
      .references(() => ingredients.id),
    /** Quantity per whole recipe batch, in the ingredient's base unit. */
    quantity: qty("quantity").notNull(),
    /** Trim/cooking loss; consumption = quantity × (1 + waste). */
    wasteBps: integer("waste_bps").notNull().default(0),
    isOptional: boolean("is_optional").notNull().default(false),
    substituteIngredientId: uuid("substitute_ingredient_id").references(() => ingredients.id),
    notes: text("notes"),
  },
  (t) => [check("recipe_line_qty_ck", sql`${t.quantity} > 0`)],
);

/** Extra stock consumed when a modifier option is chosen (e.g. extra cheese). */
export const modifierOptionIngredients = pgTable(
  "modifier_option_ingredients",
  {
    optionId: uuid("option_id")
      .notNull()
      .references(() => modifierOptions.id, { onDelete: "cascade" }),
    ingredientId: uuid("ingredient_id")
      .notNull()
      .references(() => ingredients.id),
    quantity: qty("quantity").notNull(),
  },
  (t) => [primaryKey({ columns: [t.optionId, t.ingredientId] })],
);

/** Per-order packaging consumed for a channel (e.g. delivery box + bag for marketplaces). */
export const channelPackaging = pgTable(
  "channel_packaging",
  {
    channelId: uuid("channel_id")
      .notNull()
      .references(() => salesChannels.id, { onDelete: "cascade" }),
    ingredientId: uuid("ingredient_id")
      .notNull()
      .references(() => ingredients.id),
    quantityPerOrder: qty("quantity_per_order").notNull(),
  },
  (t) => [primaryKey({ columns: [t.channelId, t.ingredientId] })],
);
