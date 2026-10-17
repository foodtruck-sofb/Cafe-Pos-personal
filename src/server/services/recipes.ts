import { and, desc, eq, max } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { actorUserId, assertCan, type Actor } from "../actor";
import { audit } from "../audit";
import { invalid, notFound } from "../errors";
import { perPortion } from "./inventory";

export const RecipeInput = z.object({
  variantId: z.uuid(),
  yieldPortions: z.number().positive().max(1000),
  instructions: z.string().trim().max(4000).nullish(),
  notes: z.string().trim().max(1000).nullish(),
  lines: z
    .array(
      z.object({
        ingredientId: z.uuid(),
        quantity: z.number().positive().max(1_000_000),
        wasteBps: z.number().int().min(0).max(9000).default(0),
        isOptional: z.boolean().default(false),
        substituteIngredientId: z.uuid().nullish(),
        notes: z.string().trim().max(200).nullish(),
      }),
    )
    .min(1, "Add at least one ingredient")
    .max(60),
});

/**
 * Saves a recipe as a NEW immutable version and makes it active.
 * Past orders keep a reference to the version (and cost snapshot) they were sold with.
 */
export async function saveRecipe(db: Db, actor: Actor, raw: z.input<typeof RecipeInput>) {
  assertCan(actor, "recipes.manage");
  const input = RecipeInput.parse(raw);
  const ids = input.lines.map((l) => l.ingredientId);
  if (new Set(ids).size !== ids.length) throw invalid("Each ingredient can appear only once per recipe.");
  return db.transaction(async (tx) => {
    const [variant] = await tx
      .select({ id: s.productVariants.id, productName: s.products.name, variantName: s.productVariants.name })
      .from(s.productVariants)
      .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
      .where(and(eq(s.productVariants.id, input.variantId), eq(s.products.businessId, actor.businessId)));
    if (!variant) throw notFound("Product variant");
    const ingredients = await tx.select({ id: s.ingredients.id }).from(s.ingredients).where(eq(s.ingredients.businessId, actor.businessId));
    const owned = new Set(ingredients.map((i) => i.id));
    for (const l of input.lines) {
      if (!owned.has(l.ingredientId) || (l.substituteIngredientId && !owned.has(l.substituteIngredientId))) throw invalid("Unknown ingredient in recipe.");
    }
    const [{ v }] = await tx.select({ v: max(s.recipeVersions.version) }).from(s.recipeVersions).where(eq(s.recipeVersions.variantId, input.variantId));
    await tx.update(s.recipeVersions).set({ isActive: false }).where(and(eq(s.recipeVersions.variantId, input.variantId), eq(s.recipeVersions.isActive, true)));
    const [version] = await tx
      .insert(s.recipeVersions)
      .values({
        variantId: input.variantId,
        version: (v ?? 0) + 1,
        yieldPortions: input.yieldPortions,
        instructions: input.instructions ?? null,
        notes: input.notes ?? null,
        isActive: true,
        createdBy: actorUserId(actor),
      })
      .returning();
    await tx.insert(s.recipeLines).values(input.lines.map((l) => ({ ...l, recipeVersionId: version.id, substituteIngredientId: l.substituteIngredientId ?? null, notes: l.notes ?? null })));
    await audit(tx, actor, {
      action: "recipe.version_created",
      entityType: "recipe",
      entityId: version.id,
      summary: `${variant.productName}${variant.variantName !== "Regular" ? ` (${variant.variantName})` : ""} v${version.version}`,
      after: input,
    });
    return version;
  });
}

export async function recipeHistory(db: DbOrTx, variantId: string) {
  return db.select().from(s.recipeVersions).where(eq(s.recipeVersions.variantId, variantId)).orderBy(desc(s.recipeVersions.version));
}

/** Detailed cost breakdown of the active recipe using current weighted-average ingredient costs. */
export async function recipeCostBreakdown(db: DbOrTx, businessId: string, variantId: string) {
  const [version] = await db
    .select()
    .from(s.recipeVersions)
    .where(and(eq(s.recipeVersions.variantId, variantId), eq(s.recipeVersions.isActive, true)));
  if (!version) return null;
  const lines = await db
    .select({
      id: s.recipeLines.id,
      ingredientId: s.recipeLines.ingredientId,
      name: s.ingredients.name,
      baseUnit: s.ingredients.baseUnit,
      kind: s.ingredients.kind,
      quantity: s.recipeLines.quantity,
      wasteBps: s.recipeLines.wasteBps,
      isOptional: s.recipeLines.isOptional,
      substituteIngredientId: s.recipeLines.substituteIngredientId,
      notes: s.recipeLines.notes,
      avg: s.ingredients.avgCostPaise,
    })
    .from(s.recipeLines)
    .innerJoin(s.ingredients, eq(s.ingredients.id, s.recipeLines.ingredientId))
    .where(and(eq(s.recipeLines.recipeVersionId, version.id), eq(s.ingredients.businessId, businessId)));
  const detailed = lines.map((l) => {
    const portionQty = perPortion({ ...l, yieldPortions: version.yieldPortions });
    return { ...l, portionQty, portionCostPaise: l.isOptional ? 0 : portionQty * l.avg, missingCost: l.avg <= 0 };
  });
  const food = detailed.filter((l) => l.kind !== "packaging").reduce((a, l) => a + l.portionCostPaise, 0);
  const packaging = detailed.filter((l) => l.kind === "packaging").reduce((a, l) => a + l.portionCostPaise, 0);
  return { version, lines: detailed, foodCostPaise: food, packagingCostPaise: packaging, totalPaise: food + packaging, hasMissingCosts: detailed.some((l) => l.missingCost && !l.isOptional) };
}
