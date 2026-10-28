import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { DbOrTx } from "../db/create";
import * as s from "../db/schema";
import type { MovementType } from "../db/schema";
import { roundPaise } from "@/lib/money";
import { conflict, invalid, notFound } from "../errors";
import { raiseNotification, resolveNotification } from "./notifications";
import { getSettings } from "./business";

export const round3 = (n: number) => Math.round(n * 1000) / 1000;

export type MovementInput = {
  businessId: string;
  ingredientId: string;
  locationId: string;
  type: MovementType;
  /** Signed quantity in the ingredient's base unit. */
  quantity: number;
  /** Paise per base unit. Defaults to the current weighted-average cost. */
  unitCostPaise?: number;
  sourceType?: string;
  sourceId?: string;
  /** Globally unique key: repeating the same event never moves stock twice. */
  idempotencyKey: string;
  reason?: string;
  actorId?: string | null;
  allowNegative?: boolean;
};

export type MovementResult = { applied: boolean; balanceAfter: number | null; movementId: string | null };

/**
 * The only way stock changes. Inserts a ledger row (idempotent on key) and updates the
 * stock_levels projection in the same transaction. Receipts update weighted-average cost.
 * Must be called inside a transaction.
 */
export async function postMovement(tx: DbOrTx, m: MovementInput): Promise<MovementResult> {
  const quantity = round3(m.quantity);
  if (quantity === 0) return { applied: false, balanceAfter: null, movementId: null };

  const [ing] = await tx
    .select({ id: s.ingredients.id, name: s.ingredients.name, avg: s.ingredients.avgCostPaise, reorderLevel: s.ingredients.reorderLevel, baseUnit: s.ingredients.baseUnit })
    .from(s.ingredients)
    .where(and(eq(s.ingredients.id, m.ingredientId), eq(s.ingredients.businessId, m.businessId)))
    .for("update");
  if (!ing) throw notFound("Ingredient");

  const unitCost = m.unitCostPaise ?? ing.avg;
  const inserted = await tx
    .insert(s.stockMovements)
    .values({
      businessId: m.businessId,
      ingredientId: m.ingredientId,
      locationId: m.locationId,
      type: m.type,
      quantity,
      unitCostPaise: unitCost,
      totalCostPaise: roundPaise(Math.abs(quantity) * unitCost) * Math.sign(quantity),
      sourceType: m.sourceType,
      sourceId: m.sourceId,
      idempotencyKey: m.idempotencyKey,
      reason: m.reason,
      actorId: m.actorId ?? null,
    })
    .onConflictDoNothing({ target: s.stockMovements.idempotencyKey })
    .returning({ id: s.stockMovements.id });
  if (inserted.length === 0) return { applied: false, balanceAfter: null, movementId: null };

  const [level] = await tx
    .insert(s.stockLevels)
    .values({ ingredientId: m.ingredientId, locationId: m.locationId, quantity })
    .onConflictDoUpdate({
      target: [s.stockLevels.ingredientId, s.stockLevels.locationId],
      set: { quantity: sql`${s.stockLevels.quantity} + ${quantity}`, updatedAt: new Date() },
    })
    .returning({ quantity: s.stockLevels.quantity });
  const balance = round3(Number(level.quantity));

  if (balance < 0 && quantity < 0 && m.allowNegative === false) {
    throw conflict(`Not enough ${ing.name} in stock (would go to ${balance} ${ing.baseUnit}).`);
  }

  await tx.update(s.stockMovements).set({ balanceAfter: balance }).where(eq(s.stockMovements.id, inserted[0].id));

  // Weighted-average cost: only stock receipts change the average, weighted by on-hand across ALL locations.
  if (m.type === "purchase_receipt" || m.type === "opening") {
    const [all] = await tx
      .select({ total: sql<string>`coalesce(sum(${s.stockLevels.quantity}),0)` })
      .from(s.stockLevels)
      .where(eq(s.stockLevels.ingredientId, ing.id));
    const prevQty = round3(Number(all.total) - quantity);
    const newAvg = prevQty > 0 ? (prevQty * ing.avg + quantity * unitCost) / (prevQty + quantity) : unitCost;
    await tx
      .update(s.ingredients)
      .set({ avgCostPaise: Math.round(newAvg * 10_000) / 10_000, lastCostPaise: unitCost })
      .where(eq(s.ingredients.id, ing.id));
  }

  await checkLowStock(tx, m.businessId, ing.id, ing.name, ing.reorderLevel, ing.baseUnit);
  return { applied: true, balanceAfter: balance, movementId: inserted[0].id };
}

async function checkLowStock(tx: DbOrTx, businessId: string, ingredientId: string, name: string, reorderLevel: number | null, unit: string) {
  if (reorderLevel === null) return;
  const [row] = await tx
    .select({ total: sql<string>`coalesce(sum(${s.stockLevels.quantity}),0)` })
    .from(s.stockLevels)
    .where(eq(s.stockLevels.ingredientId, ingredientId));
  const total = Number(row.total);
  const key = `low_stock:${ingredientId}`;
  if (total <= reorderLevel) {
    await raiseNotification(tx, businessId, {
      type: "low_stock",
      severity: total <= 0 ? "critical" : "warning",
      title: `Low stock: ${name}`,
      body: `${round3(total)} ${unit} left (reorder level ${reorderLevel} ${unit}).`,
      link: `/inventory/ingredients/${ingredientId}`,
      dedupeKey: key,
    });
  } else {
    await resolveNotification(tx, businessId, key);
  }
}

/* ---------------- recipe requirements & costing ---------------- */

export type Requirement = { ingredientId: string; quantity: number };

type RecipeLine = { variantId: string; recipeVersionId: string; yieldPortions: number; ingredientId: string; quantity: number; wasteBps: number; isOptional: boolean };

export async function activeRecipeLines(tx: DbOrTx, variantIds: string[]): Promise<Map<string, { recipeVersionId: string; lines: RecipeLine[] }>> {
  const map = new Map<string, { recipeVersionId: string; lines: RecipeLine[] }>();
  if (variantIds.length === 0) return map;
  const rows = await tx
    .select({
      variantId: s.recipeVersions.variantId,
      recipeVersionId: s.recipeVersions.id,
      yieldPortions: s.recipeVersions.yieldPortions,
      ingredientId: s.recipeLines.ingredientId,
      quantity: s.recipeLines.quantity,
      wasteBps: s.recipeLines.wasteBps,
      isOptional: s.recipeLines.isOptional,
    })
    .from(s.recipeVersions)
    .leftJoin(s.recipeLines, eq(s.recipeLines.recipeVersionId, s.recipeVersions.id))
    .where(and(inArray(s.recipeVersions.variantId, variantIds), eq(s.recipeVersions.isActive, true)));
  for (const r of rows) {
    const entry = map.get(r.variantId) ?? { recipeVersionId: r.recipeVersionId, lines: [] };
    if (r.ingredientId) entry.lines.push(r as RecipeLine);
    map.set(r.variantId, entry);
  }
  return map;
}

/** Ingredient quantity consumed by ONE portion of a recipe line (yield and waste applied). */
export function perPortion(line: Pick<RecipeLine, "quantity" | "wasteBps" | "yieldPortions">): number {
  return (line.quantity * (1 + line.wasteBps / 10_000)) / line.yieldPortions;
}

export function addRequirement(map: Map<string, number>, ingredientId: string, qty: number) {
  map.set(ingredientId, round3((map.get(ingredientId) ?? 0) + qty));
}

type VariantCost = { recipeVersionId: string | null; foodPaise: number; packagingPaise: number; missingCost: boolean };

/**
 * Cost per portion (paise, fractional) for each variant with an active recipe, using current average costs.
 * Combos (when ids are given) cost the sum of their components, matching how stock is consumed.
 */
export async function variantCosts(tx: DbOrTx, businessId: string, variantIds?: string[]): Promise<Map<string, VariantCost>> {
  const out = await recipeCosts(tx, businessId, variantIds);
  if (!variantIds?.length) return out;
  const comps = await tx.select().from(s.comboItems).where(inArray(s.comboItems.comboVariantId, variantIds));
  if (!comps.length) return out;
  const compCosts = await recipeCosts(tx, businessId, [...new Set(comps.map((c) => c.componentVariantId))]);
  for (const id of new Set(comps.map((c) => c.comboVariantId))) {
    const e: VariantCost = { recipeVersionId: null, foodPaise: 0, packagingPaise: 0, missingCost: false };
    for (const c of comps.filter((x) => x.comboVariantId === id)) {
      const cc = compCosts.get(c.componentVariantId);
      if (!cc) e.missingCost = true;
      else {
        e.foodPaise += cc.foodPaise * c.quantity;
        e.packagingPaise += cc.packagingPaise * c.quantity;
        e.missingCost ||= cc.missingCost;
      }
    }
    out.set(id, e);
  }
  return out;
}

/** Ingredient cost (paise, fractional) of one unit of each modifier option, at current average costs. */
export async function modifierOptionCosts(tx: DbOrTx, optionIds: string[]) {
  const out = new Map<string, number>();
  if (optionIds.length === 0) return out;
  const rows = await tx
    .select({ optionId: s.modifierOptionIngredients.optionId, quantity: s.modifierOptionIngredients.quantity, avg: s.ingredients.avgCostPaise })
    .from(s.modifierOptionIngredients)
    .innerJoin(s.ingredients, eq(s.ingredients.id, s.modifierOptionIngredients.ingredientId))
    .where(inArray(s.modifierOptionIngredients.optionId, optionIds));
  for (const r of rows) out.set(r.optionId, (out.get(r.optionId) ?? 0) + r.quantity * r.avg);
  return out;
}

async function recipeCosts(tx: DbOrTx, businessId: string, variantIds?: string[]) {
  const where = variantIds
    ? and(inArray(s.recipeVersions.variantId, variantIds), eq(s.recipeVersions.isActive, true))
    : and(eq(s.recipeVersions.isActive, true), eq(s.ingredients.businessId, businessId));
  const rows = await tx
    .select({
      variantId: s.recipeVersions.variantId,
      recipeVersionId: s.recipeVersions.id,
      yieldPortions: s.recipeVersions.yieldPortions,
      quantity: s.recipeLines.quantity,
      wasteBps: s.recipeLines.wasteBps,
      isOptional: s.recipeLines.isOptional,
      avg: s.ingredients.avgCostPaise,
      kind: s.ingredients.kind,
    })
    .from(s.recipeVersions)
    .innerJoin(s.recipeLines, eq(s.recipeLines.recipeVersionId, s.recipeVersions.id))
    .innerJoin(s.ingredients, eq(s.ingredients.id, s.recipeLines.ingredientId))
    .where(where);
  const out = new Map<string, VariantCost>();
  for (const r of rows) {
    const e = out.get(r.variantId) ?? { recipeVersionId: r.recipeVersionId, foodPaise: 0, packagingPaise: 0, missingCost: false };
    if (!r.isOptional) {
      const c = perPortion(r) * r.avg;
      if (r.kind === "packaging") e.packagingPaise += c;
      else e.foodPaise += c;
      if (r.avg <= 0) e.missingCost = true;
    }
    out.set(r.variantId, e);
  }
  return out;
}

/* ---------------- order consumption ---------------- */

export async function defaultInventoryLocationId(tx: DbOrTx, businessId: string): Promise<string> {
  const [loc] = await tx
    .select({ id: s.inventoryLocations.id })
    .from(s.inventoryLocations)
    .where(and(eq(s.inventoryLocations.businessId, businessId), eq(s.inventoryLocations.isActive, true)))
    .orderBy(sql`${s.inventoryLocations.isDefault} desc`, s.inventoryLocations.createdAt)
    .limit(1);
  if (!loc) throw invalid("No inventory location is configured.");
  return loc.id;
}

/** Ingredient requirements for an order: recipes × qty, combos via components, modifiers, channel packaging. */
export async function orderRequirements(tx: DbOrTx, orderId: string) {
  const [order] = await tx.select({ channelId: s.orders.channelId }).from(s.orders).where(eq(s.orders.id, orderId));
  const items = await tx
    .select({ id: s.orderItems.id, variantId: s.orderItems.variantId, quantity: s.orderItems.quantity, prepStatus: s.orderItems.prepStatus, parentItemId: s.orderItems.parentItemId })
    .from(s.orderItems)
    .where(eq(s.orderItems.orderId, orderId));
  const req = new Map<string, number>();
  const missingRecipes: string[] = [];

  // Expand combos to their components.
  const lineVariants: { variantId: string; qty: number }[] = [];
  for (const it of items) {
    if (!it.variantId || it.prepStatus === "voided") continue;
    const components = await tx
      .select({ componentVariantId: s.comboItems.componentVariantId, quantity: s.comboItems.quantity })
      .from(s.comboItems)
      .where(eq(s.comboItems.comboVariantId, it.variantId));
    if (components.length) for (const c of components) lineVariants.push({ variantId: c.componentVariantId, qty: c.quantity * it.quantity });
    else lineVariants.push({ variantId: it.variantId, qty: it.quantity });
  }

  const recipes = await activeRecipeLines(tx, [...new Set(lineVariants.map((l) => l.variantId))]);
  for (const lv of lineVariants) {
    const recipe = recipes.get(lv.variantId);
    if (!recipe || recipe.lines.length === 0) {
      missingRecipes.push(lv.variantId);
      continue;
    }
    for (const line of recipe.lines) if (!line.isOptional) addRequirement(req, line.ingredientId, perPortion(line) * lv.qty);
  }

  const mods = await tx
    .select({ optionId: s.orderItemModifiers.modifierOptionId, qty: s.orderItems.quantity })
    .from(s.orderItemModifiers)
    .innerJoin(s.orderItems, eq(s.orderItems.id, s.orderItemModifiers.orderItemId))
    .where(and(eq(s.orderItems.orderId, orderId), sql`${s.orderItems.prepStatus} <> 'voided'`));
  const optionIds = mods.map((m) => m.optionId).filter((x): x is string => !!x);
  if (optionIds.length) {
    const optIng = await tx.select().from(s.modifierOptionIngredients).where(inArray(s.modifierOptionIngredients.optionId, optionIds));
    for (const m of mods) for (const oi of optIng.filter((o) => o.optionId === m.optionId)) addRequirement(req, oi.ingredientId, oi.quantity * m.qty);
  }

  if (order) {
    const pack = await tx.select().from(s.channelPackaging).where(eq(s.channelPackaging.channelId, order.channelId));
    for (const p of pack) addRequirement(req, p.ingredientId, p.quantityPerOrder);
  }
  return { requirements: req, missingRecipes: [...new Set(missingRecipes)] };
}

/**
 * Deducts stock for an order exactly once. Safe against retries and concurrent calls:
 * the order row is locked, inventory_deducted_at is checked, and each movement has a unique key.
 */
export async function deductInventoryForOrder(
  tx: DbOrTx,
  businessId: string,
  orderId: string,
  actorId: string | null,
  /** The sale is already committed (paid, accepted, synced): a shortage goes negative and is flagged instead of throwing. */
  opts: { allowShortfall?: boolean } = {},
) {
  const [order] = await tx
    .select({ id: s.orders.id, inventoryDeductedAt: s.orders.inventoryDeductedAt, orderNumber: s.orders.orderNumber, isDemo: s.orders.isDemo })
    .from(s.orders)
    .where(and(eq(s.orders.id, orderId), eq(s.orders.businessId, businessId)))
    .for("update");
  if (!order) throw notFound("Order");
  if (order.inventoryDeductedAt) return { deducted: false, reason: "already_deducted" as const };

  const settings = await getSettings(tx, businessId);
  const locationId = await defaultInventoryLocationId(tx, businessId);
  const { requirements, missingRecipes } = await orderRequirements(tx, orderId);
  const strict = !settings.allowNegativeStock && !opts.allowShortfall;
  let shortfall = false;
  for (const [ingredientId, qty] of requirements) {
    const res = await postMovement(tx, {
      businessId,
      ingredientId,
      locationId,
      type: "consumption",
      quantity: -qty,
      sourceType: "order",
      sourceId: orderId,
      idempotencyKey: `order:${orderId}:consume:${ingredientId}`,
      reason: `Order ${order.orderNumber}`,
      actorId,
      allowNegative: !strict,
    });
    if (!settings.allowNegativeStock && res.balanceAfter !== null && res.balanceAfter < 0) shortfall = true;
  }
  await tx.update(s.orders).set({ inventoryDeductedAt: new Date() }).where(eq(s.orders.id, orderId));
  if (shortfall) {
    await raiseNotification(tx, businessId, {
      type: "stock_shortfall",
      severity: "critical",
      title: `Stock went negative for order ${order.orderNumber}`,
      body: "A paid or accepted order used more stock than was on hand. Count the affected ingredients and correct the stock.",
      link: "/inventory/movements?type=consumption",
      dedupeKey: `stock_shortfall:${orderId}`,
    });
  }
  if (missingRecipes.length) {
    await raiseNotification(tx, businessId, {
      type: "inventory_sync_failed",
      severity: "warning",
      title: "Items sold without a recipe",
      body: "Stock was not deducted for some sold items because they have no active recipe. Add recipes under Recipes & Costing.",
      link: "/recipes?filter=missing",
      dedupeKey: "missing_recipes",
    });
  }
  return { deducted: true, missingRecipes };
}

/** Reverses an order's consumption (only used for cancellations before preparation, per settings). */
export async function reverseOrderConsumption(tx: DbOrTx, businessId: string, orderId: string, actorId: string | null) {
  const moves = await tx
    .select()
    .from(s.stockMovements)
    .where(and(eq(s.stockMovements.sourceType, "order"), eq(s.stockMovements.sourceId, orderId), eq(s.stockMovements.type, "consumption")));
  for (const mv of moves) {
    await postMovement(tx, {
      businessId,
      ingredientId: mv.ingredientId,
      locationId: mv.locationId,
      type: "consumption_reversal",
      quantity: -Number(mv.quantity),
      unitCostPaise: mv.unitCostPaise,
      sourceType: "order",
      sourceId: orderId,
      idempotencyKey: `order:${orderId}:reverse:${mv.ingredientId}:${mv.locationId}`,
      reason: "Order cancelled before preparation",
      actorId,
    });
  }
  return moves.length;
}

/* ---------------- manual stock operations ---------------- */

export async function stockOnHand(tx: DbOrTx, businessId: string, ingredientIds?: string[]) {
  const rows = await tx
    .select({ ingredientId: s.stockLevels.ingredientId, quantity: sql<string>`sum(${s.stockLevels.quantity})` })
    .from(s.stockLevels)
    .innerJoin(s.ingredients, eq(s.ingredients.id, s.stockLevels.ingredientId))
    .where(and(eq(s.ingredients.businessId, businessId), ingredientIds ? inArray(s.stockLevels.ingredientId, ingredientIds) : undefined))
    .groupBy(s.stockLevels.ingredientId);
  return new Map(rows.map((r) => [r.ingredientId, round3(Number(r.quantity))]));
}

export async function openStockLot(
  tx: DbOrTx,
  lot: { businessId: string; ingredientId: string; locationId: string; quantity: number; expiresOn: string | null; sourceId?: string },
) {
  if (!lot.expiresOn) return;
  await tx.insert(s.stockLots).values({
    businessId: lot.businessId,
    ingredientId: lot.ingredientId,
    locationId: lot.locationId,
    quantityReceived: lot.quantity,
    expiresOn: lot.expiresOn,
    sourceId: lot.sourceId,
  });
}

export async function closeLotsWhenEmpty(tx: DbOrTx, ingredientId: string) {
  const [row] = await tx
    .select({ total: sql<string>`coalesce(sum(${s.stockLevels.quantity}),0)` })
    .from(s.stockLevels)
    .where(eq(s.stockLevels.ingredientId, ingredientId));
  if (Number(row.total) <= 0) {
    await tx.update(s.stockLots).set({ isClosed: true }).where(and(eq(s.stockLots.ingredientId, ingredientId), eq(s.stockLots.isClosed, false)));
  }
}

export async function openCountForLocation(tx: DbOrTx, businessId: string, locationId: string) {
  const [row] = await tx
    .select()
    .from(s.stockCounts)
    .where(and(eq(s.stockCounts.businessId, businessId), eq(s.stockCounts.locationId, locationId), eq(s.stockCounts.status, "in_progress"), isNull(s.stockCounts.postedAt)))
    .limit(1);
  return row ?? null;
}
