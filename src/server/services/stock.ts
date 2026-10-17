import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/create";
import * as s from "../db/schema";
import { actorUserId, assertCan, type Actor } from "../actor";
import { audit } from "../audit";
import { invalid, isUniqueViolation, notFound } from "../errors";
import { randomToken } from "../crypto";
import { getSettings } from "./business";
import { closeLotsWhenEmpty, openCountForLocation, openStockLot, postMovement, round3, stockOnHand } from "./inventory";
import { raiseNotification } from "./notifications";
import { businessDay, rangeBounds } from "@/lib/time";

export const IngredientInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2).max(80),
  sku: z.string().trim().max(40).nullish(),
  kind: z.enum(["ingredient", "packaging", "supply"]),
  baseUnit: z.enum(["g", "ml", "pc"]),
  category: z.string().trim().max(40).nullish(),
  reorderLevel: z.number().min(0).max(10_000_000).nullish(),
  reorderQuantity: z.number().min(0).max(10_000_000).nullish(),
  shelfLifeDays: z.number().int().min(0).max(3650).nullish(),
  storageNotes: z.string().trim().max(300).nullish(),
  preferredSupplierId: z.uuid().nullish(),
  isActive: z.boolean().default(true),
  units: z.array(z.object({ name: z.string().trim().min(1).max(30), factor: z.number().positive().max(1_000_000) })).max(10).default([]),
});

export async function saveIngredient(db: Db, actor: Actor, raw: z.input<typeof IngredientInput>) {
  assertCan(actor, "inventory.adjust");
  const input = IngredientInput.parse(raw);
  try {
    return await db.transaction(async (tx) => {
      const values = {
        name: input.name,
        sku: input.sku ?? null,
        kind: input.kind,
        category: input.category ?? null,
        reorderLevel: input.reorderLevel ?? null,
        reorderQuantity: input.reorderQuantity ?? null,
        shelfLifeDays: input.shelfLifeDays ?? null,
        storageNotes: input.storageNotes ?? null,
        preferredSupplierId: input.preferredSupplierId ?? null,
        isActive: input.isActive,
      };
      let id = input.id;
      if (id) {
        const [before] = await tx.select().from(s.ingredients).where(and(eq(s.ingredients.id, id), eq(s.ingredients.businessId, actor.businessId)));
        if (!before) throw notFound("Ingredient");
        if (before.baseUnit !== input.baseUnit) {
          const [{ n }] = await tx.select({ n: sql<number>`count(*)` }).from(s.stockMovements).where(eq(s.stockMovements.ingredientId, id));
          if (Number(n) > 0) throw invalid("The base unit can't change after stock movements exist. Create a new ingredient instead.", { baseUnit: ["Locked"] });
        }
        await tx.update(s.ingredients).set({ ...values, baseUnit: input.baseUnit }).where(eq(s.ingredients.id, id));
        await audit(tx, actor, { action: "ingredient.updated", entityType: "ingredient", entityId: id, summary: input.name, before, after: values });
      } else {
        const [row] = await tx.insert(s.ingredients).values({ ...values, baseUnit: input.baseUnit, businessId: actor.businessId }).returning({ id: s.ingredients.id });
        id = row.id;
        await audit(tx, actor, { action: "ingredient.created", entityType: "ingredient", entityId: id, summary: input.name });
      }
      await tx.delete(s.ingredientUnits).where(eq(s.ingredientUnits.ingredientId, id));
      if (input.units.length) await tx.insert(s.ingredientUnits).values(input.units.map((u) => ({ ingredientId: id!, name: u.name, factor: u.factor })));
      return { id };
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw invalid("An ingredient with this name already exists.", { name: ["Already exists"] });
    throw err;
  }
}

export const StockAdjustInput = z.object({
  ingredientId: z.uuid(),
  locationId: z.uuid(),
  kind: z.enum(["opening", "waste", "adjustment", "expired"]),
  /** Positive amount in the ingredient's base unit. For adjustments, `direction` decides the sign. */
  quantity: z.number().positive().max(10_000_000),
  direction: z.enum(["in", "out"]).default("out"),
  unitCostPaise: z.number().min(0).max(10_000_000).optional(),
  reason: z.string().trim().min(3, "Give a reason").max(300),
  expiresOn: z.iso.date().nullish(),
  /** Client-generated key so a double-submitted form records once. */
  requestKey: z.string().min(8).max(100).optional(),
});

/** Opening stock, waste, expiry write-offs and manual adjustments — all through the ledger. */
export async function adjustStock(db: Db, actor: Actor, raw: z.input<typeof StockAdjustInput>) {
  assertCan(actor, "inventory.adjust");
  const input = StockAdjustInput.parse(raw);
  if (input.kind === "opening" && input.unitCostPaise === undefined) throw invalid("Opening stock needs a unit cost so it can be valued.", { unitCostPaise: ["Required"] });
  return db.transaction(async (tx) => {
    const [loc] = await tx.select().from(s.inventoryLocations).where(and(eq(s.inventoryLocations.id, input.locationId), eq(s.inventoryLocations.businessId, actor.businessId)));
    if (!loc) throw notFound("Inventory location");
    const settings = await getSettings(tx, actor.businessId);
    const sign = input.kind === "opening" || (input.kind === "adjustment" && input.direction === "in") ? 1 : -1;
    const key = `manual:${input.requestKey ?? randomToken(12)}`;
    const res = await postMovement(tx, {
      businessId: actor.businessId,
      ingredientId: input.ingredientId,
      locationId: input.locationId,
      type: input.kind,
      quantity: sign * input.quantity,
      unitCostPaise: input.unitCostPaise,
      sourceType: "manual",
      idempotencyKey: key,
      reason: input.reason,
      actorId: actorUserId(actor),
      allowNegative: settings.allowNegativeStock,
    });
    if (input.kind === "opening") await openStockLot(tx, { businessId: actor.businessId, ingredientId: input.ingredientId, locationId: input.locationId, quantity: input.quantity, expiresOn: input.expiresOn ?? null });
    if (sign < 0) await closeLotsWhenEmpty(tx, input.ingredientId);
    if (input.kind === "waste" || input.kind === "expired") await checkWasteThreshold(tx, actor.businessId, settings.wasteAlertPaisePerDay, settings.timezone);
    await audit(tx, actor, { action: `stock.${input.kind}`, entityType: "ingredient", entityId: input.ingredientId, summary: `${sign > 0 ? "+" : "−"}${input.quantity} — ${input.reason}`, after: { ...input, applied: res.applied } });
    return res;
  });
}

async function checkWasteThreshold(tx: Parameters<Parameters<Db["transaction"]>[0]>[0], businessId: string, thresholdPaise: number, tz: string) {
  const day = businessDay(new Date(), tz);
  const { start, end } = rangeBounds({ from: day, to: day }, tz);
  const [row] = await tx
    .select({ v: sql<string>`coalesce(sum(-${s.stockMovements.totalCostPaise}),0)` })
    .from(s.stockMovements)
    .where(and(eq(s.stockMovements.businessId, businessId), inArray(s.stockMovements.type, ["waste", "expired"]), sql`${s.stockMovements.createdAt} >= ${start}`, sql`${s.stockMovements.createdAt} < ${end}`));
  const waste = Number(row.v);
  if (waste >= thresholdPaise) {
    await raiseNotification(tx, businessId, {
      type: "high_wastage",
      severity: "warning",
      title: "High wastage today",
      body: `Waste recorded today is ₹${(waste / 100).toFixed(2)} (alert threshold ₹${(thresholdPaise / 100).toFixed(2)}).`,
      link: "/inventory/movements?type=waste",
      dedupeKey: `high_wastage:${day}`,
    });
  }
}

export async function transferStock(db: Db, actor: Actor, raw: { ingredientId: string; fromLocationId: string; toLocationId: string; quantity: number; reason: string; requestKey?: string }) {
  assertCan(actor, "inventory.adjust");
  if (raw.fromLocationId === raw.toLocationId) throw invalid("Choose two different locations.");
  if (!(raw.quantity > 0)) throw invalid("Quantity must be positive.");
  const key = raw.requestKey ?? randomToken(12);
  return db.transaction(async (tx) => {
    const locs = await tx.select().from(s.inventoryLocations).where(and(inArray(s.inventoryLocations.id, [raw.fromLocationId, raw.toLocationId]), eq(s.inventoryLocations.businessId, actor.businessId)));
    if (locs.length !== 2) throw notFound("Inventory location");
    const settings = await getSettings(tx, actor.businessId);
    const base = { businessId: actor.businessId, ingredientId: raw.ingredientId, sourceType: "transfer", sourceId: key, reason: raw.reason, actorId: actorUserId(actor) };
    await postMovement(tx, { ...base, locationId: raw.fromLocationId, type: "transfer_out", quantity: -raw.quantity, idempotencyKey: `transfer:${key}:out`, allowNegative: settings.allowNegativeStock });
    await postMovement(tx, { ...base, locationId: raw.toLocationId, type: "transfer_in", quantity: raw.quantity, idempotencyKey: `transfer:${key}:in` });
    await audit(tx, actor, { action: "stock.transfer", entityType: "ingredient", entityId: raw.ingredientId, summary: `${raw.quantity} moved: ${raw.reason}` });
  });
}

/* ---------- stock counts (stocktake) ---------- */

export async function startStockCount(db: Db, actor: Actor, locationId: string) {
  assertCan(actor, "inventory.adjust");
  return db.transaction(async (tx) => {
    if (await openCountForLocation(tx, actor.businessId, locationId)) throw invalid("A count is already in progress for this location.");
    const [count] = await tx.insert(s.stockCounts).values({ businessId: actor.businessId, locationId, startedBy: actorUserId(actor) }).returning();
    const ingredients = await tx.select({ id: s.ingredients.id }).from(s.ingredients).where(and(eq(s.ingredients.businessId, actor.businessId), eq(s.ingredients.isActive, true)));
    const levels = await tx.select().from(s.stockLevels).where(eq(s.stockLevels.locationId, locationId));
    if (ingredients.length) {
      await tx.insert(s.stockCountLines).values(
        ingredients.map((i) => ({ countId: count.id, ingredientId: i.id, expectedQuantity: round3(Number(levels.find((l) => l.ingredientId === i.id)?.quantity ?? 0)) })),
      );
    }
    await audit(tx, actor, { action: "stock_count.started", entityType: "stock_count", entityId: count.id });
    return count;
  });
}

export async function saveCountLine(db: Db, actor: Actor, input: { countId: string; ingredientId: string; countedQuantity: number | null }) {
  assertCan(actor, "inventory.adjust");
  const [count] = await db.select().from(s.stockCounts).where(and(eq(s.stockCounts.id, input.countId), eq(s.stockCounts.businessId, actor.businessId)));
  if (!count || count.status !== "in_progress") throw invalid("This count is not open.");
  if (input.countedQuantity !== null && !(input.countedQuantity >= 0)) throw invalid("Counted quantity can't be negative.");
  await db
    .update(s.stockCountLines)
    .set({ countedQuantity: input.countedQuantity })
    .where(and(eq(s.stockCountLines.countId, input.countId), eq(s.stockCountLines.ingredientId, input.ingredientId)));
}

/**
 * Posts a count: for every counted line, the variance against CURRENT stock (not the snapshot,
 * so sales during the count aren't double-counted) becomes a count_variance movement.
 */
export async function postStockCount(db: Db, actor: Actor, countId: string) {
  assertCan(actor, "inventory.adjust");
  return db.transaction(async (tx) => {
    const [count] = await tx.select().from(s.stockCounts).where(and(eq(s.stockCounts.id, countId), eq(s.stockCounts.businessId, actor.businessId))).for("update");
    if (!count) throw notFound("Stock count");
    if (count.status !== "in_progress") throw invalid("This count was already posted.");
    const lines = await tx.select().from(s.stockCountLines).where(eq(s.stockCountLines.countId, countId));
    const levels = await tx.select().from(s.stockLevels).where(eq(s.stockLevels.locationId, count.locationId));
    let adjusted = 0;
    for (const l of lines) {
      if (l.countedQuantity === null) continue;
      const current = round3(Number(levels.find((x) => x.ingredientId === l.ingredientId)?.quantity ?? 0));
      const diff = round3(l.countedQuantity - current);
      if (diff === 0) continue;
      await postMovement(tx, {
        businessId: actor.businessId,
        ingredientId: l.ingredientId,
        locationId: count.locationId,
        type: "count_variance",
        quantity: diff,
        sourceType: "stock_count",
        sourceId: countId,
        idempotencyKey: `count:${countId}:${l.ingredientId}`,
        reason: "Stocktake variance",
        actorId: actorUserId(actor),
      });
      adjusted++;
    }
    await tx.update(s.stockCounts).set({ status: "posted", postedBy: actorUserId(actor), postedAt: new Date() }).where(eq(s.stockCounts.id, countId));
    await audit(tx, actor, { action: "stock_count.posted", entityType: "stock_count", entityId: countId, summary: `${adjusted} variance movement(s)` });
    return { adjusted };
  });
}

/** Reorder suggestions: below reorder level, suggest reorder quantity (or enough to reach 2× level). */
export async function reorderSuggestions(db: Db, businessId: string) {
  const ings = await db.select().from(s.ingredients).where(and(eq(s.ingredients.businessId, businessId), eq(s.ingredients.isActive, true)));
  const onHand = await stockOnHand(db, businessId);
  return ings
    .filter((i) => i.reorderLevel !== null && (onHand.get(i.id) ?? 0) <= i.reorderLevel)
    .map((i) => {
      const qty = onHand.get(i.id) ?? 0;
      const suggested = i.reorderQuantity ?? Math.max(0, round3(i.reorderLevel! * 2 - qty));
      return { ingredient: i, onHand: qty, suggested, estimatedCostPaise: Math.round(suggested * i.avgCostPaise) };
    });
}
