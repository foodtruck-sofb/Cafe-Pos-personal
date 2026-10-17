"use server";

import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { action } from "@/server/actions/safe-action";
import { RecipeInput, saveRecipe } from "@/server/services/recipes";
import { audit } from "@/server/audit";
import { invalid } from "@/server/errors";

export const saveRecipeAction = action({ schema: RecipeInput, permission: "recipes.manage" }, async (i, actor) => {
  const v = await saveRecipe(db, actor, i);
  return { id: v.id, version: v.version };
});

/** Ingredients consumed by a modifier option (e.g. Extra cheese → 1 cheese slice). Replaces the option's list. */
export const saveOptionIngredientsAction = action(
  {
    schema: z.object({
      optionId: z.uuid(),
      lines: z.array(z.object({ ingredientId: z.uuid(), quantity: z.number().positive().max(1_000_000) })).max(20),
    }),
    permission: "recipes.manage",
  },
  async (i, actor) => {
    await db.transaction(async (tx) => {
      const [opt] = await tx
        .select({ id: s.modifierOptions.id, name: s.modifierOptions.name })
        .from(s.modifierOptions)
        .innerJoin(s.modifierGroups, eq(s.modifierGroups.id, s.modifierOptions.groupId))
        .where(and(eq(s.modifierOptions.id, i.optionId), eq(s.modifierGroups.businessId, actor.businessId)));
      if (!opt) throw invalid("Unknown option.");
      if (i.lines.length) {
        const owned = await tx.select({ id: s.ingredients.id }).from(s.ingredients).where(and(eq(s.ingredients.businessId, actor.businessId), inArray(s.ingredients.id, i.lines.map((l) => l.ingredientId))));
        if (owned.length !== new Set(i.lines.map((l) => l.ingredientId)).size) throw invalid("Unknown ingredient.");
      }
      await tx.delete(s.modifierOptionIngredients).where(eq(s.modifierOptionIngredients.optionId, i.optionId));
      if (i.lines.length) await tx.insert(s.modifierOptionIngredients).values(i.lines.map((l) => ({ optionId: i.optionId, ...l })));
      await audit(tx, actor, { action: "modifier_option.ingredients_updated", entityType: "modifier_option", entityId: i.optionId, summary: opt.name, after: i.lines });
    });
    return null;
  },
);
