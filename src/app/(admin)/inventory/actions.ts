"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import { adjustStock, IngredientInput, postStockCount, saveCountLine, saveIngredient, startStockCount, StockAdjustInput, transferStock } from "@/server/services/stock";
import * as s from "@/server/db/schema";
import { audit } from "@/server/audit";

export const saveIngredientAction = action({ schema: IngredientInput, permission: "inventory.adjust" }, async (i, actor) => saveIngredient(db, actor, i));

export const adjustStockAction = action({ schema: StockAdjustInput, permission: "inventory.adjust" }, async (i, actor) => adjustStock(db, actor, i));

export const transferAction = action(
  {
    schema: z.object({
      ingredientId: z.uuid(),
      fromLocationId: z.uuid(),
      toLocationId: z.uuid(),
      quantity: z.number().positive().max(10_000_000),
      reason: z.string().trim().min(3).max(200),
      requestKey: z.string().min(8).max(100),
    }),
    permission: "inventory.adjust",
  },
  async (i, actor) => {
    await transferStock(db, actor, i);
    return null;
  },
);

export const startCountAction = action({ schema: z.object({ locationId: z.uuid() }), permission: "inventory.adjust" }, async (i, actor) => startStockCount(db, actor, i.locationId));

export const saveCountLineAction = action(
  { schema: z.object({ countId: z.uuid(), ingredientId: z.uuid(), countedQuantity: z.number().min(0).max(10_000_000).nullable() }), permission: "inventory.adjust" },
  async (i, actor) => {
    await saveCountLine(db, actor, i);
    return null;
  },
);

export const postCountAction = action({ schema: z.object({ countId: z.uuid() }), permission: "inventory.adjust" }, async (i, actor) => postStockCount(db, actor, i.countId));

export const addLocationAction = action(
  { schema: z.object({ name: z.string().trim().min(2).max(60), kind: z.enum(["truck", "storage", "commissary"]) }), permission: "inventory.adjust" },
  async (i, actor) => {
    return db.transaction(async (tx) => {
      const [row] = await tx.insert(s.inventoryLocations).values({ businessId: actor.businessId, name: i.name, kind: i.kind }).returning();
      await audit(tx, actor, { action: "inventory_location.created", entityType: "inventory_location", entityId: row.id, summary: row.name });
      return row;
    });
  },
);
