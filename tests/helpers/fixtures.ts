import { and, eq } from "drizzle-orm";
import type { Db } from "@/server/db/create";
import * as s from "@/server/db/schema";
import type { UserActor } from "@/server/actor";
import { saveProduct, saveCategory } from "@/server/services/catalog";
import { saveIngredient, adjustStock } from "@/server/services/stock";
import { saveRecipe } from "@/server/services/recipes";
import { getChannelByCode } from "@/server/services/business";
import { defaultInventoryLocationId, stockOnHand } from "@/server/services/inventory";

export async function menuFixture(db: Db, owner: UserActor) {
  const cat = await saveCategory(db, owner, { name: "Grill", kdsStation: "grill" });
  const chicken = await saveIngredient(db, owner, { name: "Chicken thigh", kind: "ingredient", baseUnit: "g", reorderLevel: 1000 });
  const box = await saveIngredient(db, owner, { name: "Box", kind: "packaging", baseUnit: "pc" });
  const cheese = await saveIngredient(db, owner, { name: "Cheese slice", kind: "ingredient", baseUnit: "pc" });
  const locationId = await defaultInventoryLocationId(db, owner.businessId);
  // 5 kg at ₹0.30/g (30 paise/g), 100 boxes at ₹5, 50 cheese slices at ₹10.
  await adjustStock(db, owner, { ingredientId: chicken.id, locationId, kind: "opening", quantity: 5000, unitCostPaise: 30, reason: "Opening stock" });
  await adjustStock(db, owner, { ingredientId: box.id, locationId, kind: "opening", quantity: 100, unitCostPaise: 500, reason: "Opening stock" });
  await adjustStock(db, owner, { ingredientId: cheese.id, locationId, kind: "opening", quantity: 50, unitCostPaise: 1000, reason: "Opening stock" });

  const [group] = await db.insert(s.modifierGroups).values({ businessId: owner.businessId, name: "Extras", minSelect: 0, maxSelect: 2 }).returning();
  const [extraCheese] = await db.insert(s.modifierOptions).values({ groupId: group.id, name: "Extra cheese", pricePaise: 2000 }).returning();
  await db.insert(s.modifierOptionIngredients).values({ optionId: extraCheese.id, ingredientId: cheese.id, quantity: 1 });

  const product = await saveProduct(db, owner, {
    categoryId: cat.id,
    name: "Peri Peri Chicken Thighs",
    variants: [{ name: "Regular", basePricePaise: 15000, isDefault: true }],
    modifierGroupIds: [group.id],
  });
  const [variant] = await db.select().from(s.productVariants).where(eq(s.productVariants.productId, product.id));
  // 200 g chicken with 10% trim loss + 1 box per portion ⇒ cost 220×30 + 500 = 7100 paise.
  await saveRecipe(db, owner, {
    variantId: variant.id,
    yieldPortions: 1,
    lines: [
      { ingredientId: chicken.id, quantity: 200, wasteBps: 1000 },
      { ingredientId: box.id, quantity: 1 },
    ],
  });
  const pos = await getChannelByCode(db, owner.businessId, "pos");
  const kiosk = await getChannelByCode(db, owner.businessId, "kiosk");
  const swiggy = await getChannelByCode(db, owner.businessId, "swiggy");
  return { cat, chicken, box, cheese, locationId, group, extraCheese, product, variant, pos, kiosk, swiggy };
}

export async function onHand(db: Db, businessId: string, ingredientId: string) {
  return (await stockOnHand(db, businessId, [ingredientId])).get(ingredientId) ?? 0;
}

export async function movementsFor(db: Db, sourceId: string) {
  return db.select().from(s.stockMovements).where(and(eq(s.stockMovements.sourceType, "order"), eq(s.stockMovements.sourceId, sourceId)));
}
