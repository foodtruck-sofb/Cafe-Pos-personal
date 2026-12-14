import { and, count, eq, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { actorUserId, assertCan, can, type Actor } from "../actor";
import { audit } from "../audit";
import { conflict, forbidden, invalid, isUniqueViolation, notFound } from "../errors";

const money = z.number().int().min(0).max(10_000_000);

const imageUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine((v) => !v || /^(https:\/\/|\/uploads\/|\/api\/media\/|\/brand\/)/.test(v), "Use an https:// URL or an uploaded image");

export const CategoryInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, "Name is required").max(60),
  menuGroup: z.string().trim().max(40).nullish(),
  description: z.string().trim().max(300).nullish(),
  imageUrl: imageUrlSchema.nullish(),
  icon: z.string().trim().max(40).nullish(),
  isFeatured: z.boolean().default(false),
  seoTitle: z.string().trim().max(120).nullish(),
  seoDescription: z.string().trim().max(240).nullish(),
  sortOrder: z.number().int().min(0).max(10_000).default(0),
  kdsStation: z.string().trim().max(40).nullish(),
  isActive: z.boolean().default(true),
});

export async function saveCategory(db: Db, actor: Actor, raw: z.input<typeof CategoryInput>) {
  assertCan(actor, "menu.manage");
  const input = CategoryInput.parse(raw);
  try {
    const row = await db.transaction(async (tx) => {
      if (input.id) {
        const [before] = await tx.select().from(s.categories).where(and(eq(s.categories.id, input.id), eq(s.categories.businessId, actor.businessId)));
        if (!before) throw notFound("Category");
        const [updated] = await tx.update(s.categories).set({ ...input, id: undefined }).where(eq(s.categories.id, input.id)).returning();
        await audit(tx, actor, { action: "category.updated", entityType: "category", entityId: updated.id, summary: updated.name, before, after: updated });
        return updated;
      }
      const [created] = await tx.insert(s.categories).values({ ...input, businessId: actor.businessId }).returning();
      await audit(tx, actor, { action: "category.created", entityType: "category", entityId: created.id, summary: created.name });
      return created;
    });
    const { invalidateCache } = await import("../cache");
    invalidateCache(`categories:${actor.businessId}`);
    return row;
  } catch (err) {
    if (isUniqueViolation(err)) throw invalid("A category with this name already exists.", { name: ["Already exists"] });
    throw err;
  }
}

export async function deleteCategory(db: Db, actor: Actor, categoryId: string) {
  assertCan(actor, "menu.manage");
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.categories)
      .where(and(eq(s.categories.id, categoryId), eq(s.categories.businessId, actor.businessId)));
    if (!existing) throw notFound("Category");

    const [{ n }] = await tx
      .select({ n: count() })
      .from(s.products)
      .where(and(eq(s.products.businessId, actor.businessId), eq(s.products.categoryId, categoryId)));
    if (Number(n) > 0) {
      throw invalid(`Cannot delete "${existing.name}" because ${n} product(s) still belong to it. Move or remove them first.`);
    }

    await tx.delete(s.categories).where(eq(s.categories.id, categoryId));
    await audit(tx, actor, { action: "category.deleted", entityType: "category", entityId: categoryId, summary: existing.name });
  }).then(async () => {
    const { invalidateCache } = await import("../cache");
    invalidateCache(`categories:${actor.businessId}`);
  });
}

export const VariantInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1).max(40),
  sku: z
    .string()
    .trim()
    .max(40)
    .transform((v) => v || null)
    .nullish(),
  basePricePaise: money,
  compareAtPricePaise: money.nullish(),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export const ProductInput = z.object({
  id: z.uuid().optional(),
  categoryId: z.uuid().nullish(),
  name: z.string().trim().min(2, "Name is required").max(80),
  shortDescription: z.string().trim().max(200).nullish(),
  description: z.string().trim().max(1000).nullish(),
  kind: z.enum(["standard", "combo"]).default("standard"),
  imageUrl: imageUrlSchema.nullish(),
  imageUrls: z.array(imageUrlSchema).max(10).default([]),
  ingredientsText: z.string().trim().max(500).nullish(),
  servingText: z.string().trim().max(80).nullish(),
  proteinGrams: z.number().int().min(0).max(500).nullish(),
  calories: z.number().int().min(0).max(5000).nullish(),
  nutritionVerified: z.boolean().default(false),
  allergens: z.array(z.string().trim().min(1).max(30)).max(20).default([]),
  dietaryLabels: z.array(z.string().trim().min(1).max(30)).max(20).default([]),
  taxCategoryId: z.uuid().nullish(),
  prepMinutes: z.number().int().min(0).max(240).nullish(),
  isBestseller: z.boolean().default(false),
  isSignature: z.boolean().default(false),
  isNewArrival: z.boolean().default(false),
  seoTitle: z.string().trim().max(120).nullish(),
  seoDescription: z.string().trim().max(240).nullish(),
  status: z.enum(["active", "inactive"]).optional(),
  sortOrder: z.number().int().min(0).max(10_000).default(0),
  variants: z.array(VariantInput).min(1, "Add at least one size/variant").max(10),
  modifierGroupIds: z.array(z.uuid()).max(10).default([]),
  comboComponents: z.array(z.object({ variantId: z.uuid(), quantity: z.number().int().min(1).max(10) })).max(10).default([]),
});
export type ProductInput = z.input<typeof ProductInput>;

/**
 * Create or update a product with its variants and modifier groups.
 * Base price changes are written to price history. Variants that have been sold are never deleted:
 * removing them from the form deactivates them.
 */
export async function saveProduct(db: Db, actor: Actor, raw: ProductInput) {
  assertCan(actor, "menu.manage");
  const input = ProductInput.parse(raw);
  const names = input.variants.map((v) => v.name.toLowerCase());
  if (new Set(names).size !== names.length) throw invalid("Variant names must be unique.", { variants: ["Duplicate variant name"] });
  const skus = input.variants.map((v) => v.sku).filter(Boolean);
  if (new Set(skus).size !== skus.length) throw invalid("Each SKU must be unique.", { variants: ["Duplicate SKU"] });
  if (input.kind === "combo" && input.comboComponents.length === 0) throw invalid("A combo needs at least one component.", { comboComponents: ["Required"] });
  if (!input.variants.some((v) => v.isDefault)) input.variants[0].isDefault = true;

  try {
    return await db.transaction(async (tx) => {
      if (input.categoryId) {
        const [c] = await tx.select({ id: s.categories.id }).from(s.categories).where(and(eq(s.categories.id, input.categoryId), eq(s.categories.businessId, actor.businessId)));
        if (!c) throw invalid("Unknown category.");
      }
      if (input.status === "active" && !input.variants.some((v) => v.isActive && v.basePricePaise > 0)) {
        throw invalid("Set a positive price before publishing this product.", { variants: ["Price required to publish"] });
      }
      const normalizedGallery = input.imageUrls.filter((u): u is string => Boolean(u));
      const primaryImage = input.imageUrl ?? normalizedGallery[0] ?? null;
      const productValues = {
        categoryId: input.categoryId ?? null,
        name: input.name,
        shortDescription: input.shortDescription ?? null,
        description: input.description ?? null,
        kind: input.kind,
        imageUrl: primaryImage,
        imageUrls: normalizedGallery,
        ingredientsText: input.ingredientsText ?? null,
        servingText: input.servingText ?? null,
        proteinGrams: input.proteinGrams ?? null,
        calories: input.calories ?? null,
        nutritionVerified: input.nutritionVerified,
        allergens: input.allergens,
        dietaryLabels: input.dietaryLabels,
        taxCategoryId: input.taxCategoryId ?? null,
        prepMinutes: input.prepMinutes ?? null,
        isBestseller: input.isBestseller,
        isSignature: input.isSignature,
        isNewArrival: input.isNewArrival,
        seoTitle: input.seoTitle ?? null,
        seoDescription: input.seoDescription ?? null,
        ...(input.status !== undefined ? { status: input.status } : {}),
        sortOrder: input.sortOrder,
        updatedAt: new Date(),
      };
      let productId = input.id;
      let before: unknown = null;
      if (productId) {
        const [existing] = await tx.select().from(s.products).where(and(eq(s.products.id, productId), eq(s.products.businessId, actor.businessId))).for("update");
        if (!existing) throw notFound("Product");
        before = existing;
        await tx.update(s.products).set(productValues).where(eq(s.products.id, productId));
      } else {
        const [row] = await tx.insert(s.products).values({ ...productValues, businessId: actor.businessId }).returning({ id: s.products.id });
        productId = row.id;
      }

      const existingVariants = await tx.select().from(s.productVariants).where(eq(s.productVariants.productId, productId));
      const keepIds = new Set<string>();
      for (const [i, v] of input.variants.entries()) {
        const prior = v.id ? existingVariants.find((x) => x.id === v.id) : undefined;
        if (v.id && !prior) throw invalid("Unknown variant.");
        if (prior) {
          keepIds.add(prior.id);
          await tx
            .update(s.productVariants)
            .set({ name: v.name, sku: v.sku ?? null, basePricePaise: v.basePricePaise, compareAtPricePaise: v.compareAtPricePaise ?? null, isDefault: v.isDefault, isActive: v.isActive, sortOrder: i, priceIsDemo: prior.basePricePaise === v.basePricePaise ? prior.priceIsDemo : false })
            .where(eq(s.productVariants.id, prior.id));
          if (prior.basePricePaise !== v.basePricePaise) {
            await tx.insert(s.priceHistory).values({
              businessId: actor.businessId,
              channelId: null,
              itemType: "base",
              itemId: prior.id,
              oldPricePaise: prior.basePricePaise,
              newPricePaise: v.basePricePaise,
              reason: "Base price edited",
              publicationStatus: "published",
              actorId: actorUserId(actor),
            });
          }
        } else {
          const [row] = await tx
            .insert(s.productVariants)
            .values({ productId, name: v.name, sku: v.sku ?? null, basePricePaise: v.basePricePaise, compareAtPricePaise: v.compareAtPricePaise ?? null, isDefault: v.isDefault, isActive: v.isActive, sortOrder: i })
            .returning({ id: s.productVariants.id });
          keepIds.add(row.id);
          await tx.insert(s.priceHistory).values({
            businessId: actor.businessId,
            itemType: "base",
            itemId: row.id,
            oldPricePaise: null,
            newPricePaise: v.basePricePaise,
            reason: "Variant created",
            publicationStatus: "published",
            actorId: actorUserId(actor),
          });
        }
      }
      const removed = existingVariants.filter((v) => !keepIds.has(v.id)).map((v) => v.id);
      if (removed.length) await tx.update(s.productVariants).set({ isActive: false, isDefault: false }).where(inArray(s.productVariants.id, removed));

      await tx.delete(s.productModifierGroups).where(eq(s.productModifierGroups.productId, productId));
      if (input.modifierGroupIds.length) {
        const owned = await tx.select({ id: s.modifierGroups.id }).from(s.modifierGroups).where(and(inArray(s.modifierGroups.id, input.modifierGroupIds), eq(s.modifierGroups.businessId, actor.businessId)));
        if (owned.length !== new Set(input.modifierGroupIds).size) throw invalid("Unknown modifier group.");
        await tx.insert(s.productModifierGroups).values(input.modifierGroupIds.map((groupId, i) => ({ productId: productId!, groupId, sortOrder: i })));
      }

      if (input.kind === "combo") {
        const comboVariant = [...keepIds][0];
        await tx.delete(s.comboItems).where(eq(s.comboItems.comboVariantId, comboVariant));
        await tx.insert(s.comboItems).values(input.comboComponents.map((c) => ({ comboVariantId: comboVariant, componentVariantId: c.variantId, quantity: c.quantity })));
      }

      // Seeded items start unavailable until priced; pricing them makes them sellable.
      const [p] = await tx.select().from(s.products).where(eq(s.products.id, productId));
      if (!p.isAvailable && p.unavailableReason === "Price not set" && input.variants.some((v) => v.basePricePaise > 0)) {
        await tx.update(s.products).set({ isAvailable: true, unavailableReason: null }).where(eq(s.products.id, productId));
      }

      await audit(tx, actor, {
        action: input.id ? "product.updated" : "product.created",
        entityType: "product",
        entityId: productId,
        summary: input.name,
        before,
        after: { ...productValues, variants: input.variants },
      });
      return { id: productId };
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw invalid("That SKU is already used by another product.", { variants: ["SKU already used"] });
    throw err;
  }
}

/** Who may mark items sold out / back on: menu managers, kitchen staff, and paired kitchen displays. */
export function canToggleAvailability(actor: Actor): boolean {
  if (actor.kind === "device") return actor.deviceType === "kds";
  return can(actor, "menu.manage") || can(actor, "kitchen.operate");
}

/** Active menu items with their on/off state, for the kitchen's sold-out panel. */
export async function listAvailability(db: DbOrTx, businessId: string) {
  return db
    .select({
      id: s.products.id,
      name: s.products.name,
      isAvailable: s.products.isAvailable,
      unavailableReason: s.products.unavailableReason,
      category: s.categories.name,
      station: s.categories.kdsStation,
    })
    .from(s.products)
    .leftJoin(s.categories, eq(s.categories.id, s.products.categoryId))
    .where(and(eq(s.products.businessId, businessId), eq(s.products.status, "active")))
    .orderBy(s.categories.sortOrder, s.categories.name, s.products.sortOrder, s.products.name);
}

export async function setProductAvailability(db: Db, actor: Actor, productId: string, isAvailable: boolean, reason?: string) {
  if (!canToggleAvailability(actor)) throw forbidden();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(s.products)
      .set({ isAvailable, unavailableReason: isAvailable ? null : (reason?.trim() || "Sold out"), updatedAt: new Date() })
      .where(and(eq(s.products.id, productId), eq(s.products.businessId, actor.businessId)))
      .returning();
    if (!row) throw notFound("Product");
    await audit(tx, actor, { action: isAvailable ? "product.available" : "product.unavailable", entityType: "product", entityId: productId, summary: `${row.name}${isAvailable ? "" : `: ${row.unavailableReason}`}` });
    return row;
  });
}

export const BulkProductInput = z.object({
  productIds: z.array(z.uuid()).min(1).max(200),
  op: z.enum(["available", "unavailable", "category", "remove", "restore"]),
  categoryId: z.uuid().optional(),
});

/** Applies one change to many products, reusing the single-product rules (scoping, archive-vs-delete, audit). */
export async function bulkUpdateProducts(db: Db, actor: Actor, raw: z.input<typeof BulkProductInput>) {
  const i = BulkProductInput.parse(raw);
  if (i.op === "category") {
    assertCan(actor, "menu.manage");
    if (!i.categoryId) throw invalid("Pick a category");
    return db.transaction(async (tx) => {
      const [cat] = await tx.select().from(s.categories).where(and(eq(s.categories.id, i.categoryId!), eq(s.categories.businessId, actor.businessId)));
      if (!cat) throw notFound("Category");
      const rows = await tx
        .update(s.products)
        .set({ categoryId: cat.id, updatedAt: new Date() })
        .where(and(inArray(s.products.id, i.productIds), eq(s.products.businessId, actor.businessId)))
        .returning({ id: s.products.id });
      await audit(tx, actor, { action: "product.bulk_category", entityType: "product", summary: `${rows.length} product(s) moved to ${cat.name}` });
      return { updated: rows.length, archived: 0 };
    });
  }
  let updated = 0;
  let archived = 0;
  // ponytail: one transaction per product; fine at menu sizes (≤200 per call).
  for (const id of i.productIds) {
    if (i.op === "available" || i.op === "unavailable") await setProductAvailability(db, actor, id, i.op === "available");
    else if (i.op === "restore") await restoreProduct(db, actor, id);
    else if ((await removeProduct(db, actor, id)).result === "archived") archived++;
    updated++;
  }
  return { updated, archived };
}

/**
 * Deletion rule: a product that was ever sold, or has recipes/stock links, can only be archived
 * (historical orders keep their snapshot). A never-used product is deleted.
 */
export async function removeProduct(db: Db, actor: Actor, productId: string) {
  assertCan(actor, "menu.manage");
  return db.transaction(async (tx) => {
    const [p] = await tx.select().from(s.products).where(and(eq(s.products.id, productId), eq(s.products.businessId, actor.businessId)));
    if (!p) throw notFound("Product");
    const variantIds = (await tx.select({ id: s.productVariants.id }).from(s.productVariants).where(eq(s.productVariants.productId, productId))).map((v) => v.id);
    const [{ sold }] = await tx.select({ sold: count() }).from(s.orderItems).where(eq(s.orderItems.productId, productId));
    const [{ recipes }] = variantIds.length
      ? await tx.select({ recipes: count() }).from(s.recipeVersions).where(inArray(s.recipeVersions.variantId, variantIds))
      : [{ recipes: 0 }];
    const [{ combos }] = variantIds.length
      ? await tx.select({ combos: count() }).from(s.comboItems).where(inArray(s.comboItems.componentVariantId, variantIds))
      : [{ combos: 0 }];
    if (Number(sold) > 0 || Number(recipes) > 0 || Number(combos) > 0) {
      await tx.update(s.products).set({ status: "archived", isAvailable: false, updatedAt: new Date() }).where(eq(s.products.id, productId));
      await audit(tx, actor, { action: "product.archived", entityType: "product", entityId: productId, summary: `${p.name} archived (has sales, recipes or combo links)` });
      return { result: "archived" as const };
    }
    await tx.delete(s.productModifierGroups).where(eq(s.productModifierGroups.productId, productId));
    if (variantIds.length) {
      await tx.delete(s.channelPrices).where(and(eq(s.channelPrices.itemType, "variant"), inArray(s.channelPrices.itemId, variantIds)));
      await tx.delete(s.comboItems).where(inArray(s.comboItems.comboVariantId, variantIds));
      await tx.delete(s.externalProductMappings).where(inArray(s.externalProductMappings.variantId, variantIds));
      await tx.delete(s.productVariants).where(inArray(s.productVariants.id, variantIds));
    }
    await tx.delete(s.products).where(eq(s.products.id, productId));
    await audit(tx, actor, { action: "product.deleted", entityType: "product", entityId: productId, summary: p.name, before: p });
    return { result: "deleted" as const };
  });
}

export async function restoreProduct(db: Db, actor: Actor, productId: string) {
  assertCan(actor, "menu.manage");
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(s.products)
      .set({ status: "active", updatedAt: new Date() })
      .where(and(eq(s.products.id, productId), eq(s.products.businessId, actor.businessId)))
      .returning();
    if (!row) throw notFound("Product");
    await audit(tx, actor, { action: "product.restored", entityType: "product", entityId: productId, summary: row.name });
  });
}

export const ModifierGroupInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1).max(60),
  minSelect: z.number().int().min(0).max(10),
  maxSelect: z.number().int().min(1).max(20),
  options: z
    .array(z.object({ id: z.uuid().optional(), name: z.string().trim().min(1).max(60), pricePaise: money, isAvailable: z.boolean().default(true) }))
    .min(1, "Add at least one option")
    .max(30),
});

export async function saveModifierGroup(db: Db, actor: Actor, raw: z.input<typeof ModifierGroupInput>) {
  assertCan(actor, "menu.manage");
  const input = ModifierGroupInput.parse(raw);
  if (input.minSelect > input.maxSelect) throw invalid("Minimum can't exceed maximum.", { minSelect: ["Must be ≤ maximum"] });
  if (input.minSelect > input.options.length) throw invalid("Minimum exceeds the number of options.");
  return db.transaction(async (tx) => {
    let groupId = input.id;
    if (groupId) {
      const [g] = await tx
        .update(s.modifierGroups)
        .set({ name: input.name, minSelect: input.minSelect, maxSelect: input.maxSelect })
        .where(and(eq(s.modifierGroups.id, groupId), eq(s.modifierGroups.businessId, actor.businessId)))
        .returning();
      if (!g) throw notFound("Modifier group");
    } else {
      const [g] = await tx.insert(s.modifierGroups).values({ businessId: actor.businessId, name: input.name, minSelect: input.minSelect, maxSelect: input.maxSelect }).returning();
      groupId = g.id;
    }
    const existing = await tx.select().from(s.modifierOptions).where(eq(s.modifierOptions.groupId, groupId));
    const keep = new Set<string>();
    for (const [i, o] of input.options.entries()) {
      const prior = o.id ? existing.find((x) => x.id === o.id) : undefined;
      if (prior) {
        keep.add(prior.id);
        await tx.update(s.modifierOptions).set({ name: o.name, pricePaise: o.pricePaise, isAvailable: o.isAvailable, isActive: true, sortOrder: i }).where(eq(s.modifierOptions.id, prior.id));
        if (prior.pricePaise !== o.pricePaise) {
          await tx.insert(s.priceHistory).values({ businessId: actor.businessId, itemType: "base", itemId: prior.id, oldPricePaise: prior.pricePaise, newPricePaise: o.pricePaise, reason: "Modifier price edited", publicationStatus: "published", actorId: actorUserId(actor) });
        }
      } else {
        const [row] = await tx.insert(s.modifierOptions).values({ groupId, name: o.name, pricePaise: o.pricePaise, isAvailable: o.isAvailable, sortOrder: i }).returning({ id: s.modifierOptions.id });
        keep.add(row.id);
      }
    }
    const removed = existing.filter((x) => !keep.has(x.id)).map((x) => x.id);
    if (removed.length) await tx.update(s.modifierOptions).set({ isActive: false }).where(inArray(s.modifierOptions.id, removed));
    await audit(tx, actor, { action: input.id ? "modifier_group.updated" : "modifier_group.created", entityType: "modifier_group", entityId: groupId, summary: input.name, after: input });
    return { id: groupId };
  });
}

export async function listProducts(
  db: DbOrTx,
  businessId: string,
  opts: { q?: string; categoryId?: string; status?: string; availability?: string; sort: string; dir: "asc" | "desc"; page: number; pageSize: number },
) {
  const where = and(
    eq(s.products.businessId, businessId),
    opts.status ? eq(s.products.status, opts.status as "active") : ne(s.products.status, "archived"),
    opts.categoryId ? eq(s.products.categoryId, opts.categoryId) : undefined,
    opts.availability === "available" ? eq(s.products.isAvailable, true) : opts.availability === "unavailable" ? eq(s.products.isAvailable, false) : undefined,
    opts.q ? sql`(${s.products.name} ilike ${"%" + opts.q + "%"} or exists (select 1 from product_variants pv where pv.product_id = ${s.products.id} and pv.sku ilike ${"%" + opts.q + "%"}))` : undefined,
  );
  const sortCol = { name: s.products.name, updated: s.products.updatedAt, category: s.categories.name }[opts.sort] ?? s.products.name;
  const rows = await db
    .select({
      id: s.products.id,
      name: s.products.name,
      kind: s.products.kind,
      status: s.products.status,
      isAvailable: s.products.isAvailable,
      unavailableReason: s.products.unavailableReason,
      categoryName: s.categories.name,
      imageUrl: s.products.imageUrl,
      updatedAt: s.products.updatedAt,
      minPrice: sql<number>`(select min(base_price_paise) from product_variants pv where pv.product_id = ${s.products.id} and pv.is_active)`,
      maxPrice: sql<number>`(select max(base_price_paise) from product_variants pv where pv.product_id = ${s.products.id} and pv.is_active)`,
      variantCount: sql<number>`(select count(*) from product_variants pv where pv.product_id = ${s.products.id} and pv.is_active)`,
      hasRecipe: sql<boolean>`exists (select 1 from recipe_versions rv join product_variants pv on pv.id = rv.variant_id where pv.product_id = ${s.products.id} and rv.is_active)`,
    })
    .from(s.products)
    .leftJoin(s.categories, eq(s.categories.id, s.products.categoryId))
    .where(where)
    .orderBy(opts.dir === "asc" ? sql`${sortCol} asc nulls last` : sql`${sortCol} desc nulls last`, s.products.id)
    .limit(opts.pageSize)
    .offset((opts.page - 1) * opts.pageSize);
  const [{ total }] = await db.select({ total: count() }).from(s.products).leftJoin(s.categories, eq(s.categories.id, s.products.categoryId)).where(where);
  return { rows: rows.map((r) => ({ ...r, minPrice: Number(r.minPrice ?? 0), maxPrice: Number(r.maxPrice ?? 0), variantCount: Number(r.variantCount) })), total: Number(total) };
}

export async function getProductDetail(db: DbOrTx, businessId: string, productId: string) {
  const [product] = await db.select().from(s.products).where(and(eq(s.products.id, productId), eq(s.products.businessId, businessId)));
  if (!product) return null;
  const [variants, groups, combos] = await Promise.all([
    db.select().from(s.productVariants).where(eq(s.productVariants.productId, productId)).orderBy(s.productVariants.sortOrder),
    db.select({ groupId: s.productModifierGroups.groupId }).from(s.productModifierGroups).where(eq(s.productModifierGroups.productId, productId)).orderBy(s.productModifierGroups.sortOrder),
    db
      .select({ variantId: s.comboItems.componentVariantId, quantity: s.comboItems.quantity })
      .from(s.comboItems)
      .innerJoin(s.productVariants, eq(s.productVariants.id, s.comboItems.comboVariantId))
      .where(eq(s.productVariants.productId, productId)),
  ]);
  return { product, variants, modifierGroupIds: groups.map((g) => g.groupId), comboComponents: combos };
}

export async function ensureNotDuplicateName(db: DbOrTx, businessId: string, name: string, exceptId?: string) {
  const [dup] = await db
    .select({ id: s.products.id })
    .from(s.products)
    .where(and(eq(s.products.businessId, businessId), sql`lower(${s.products.name}) = lower(${name})`, exceptId ? ne(s.products.id, exceptId) : undefined, ne(s.products.status, "archived")))
    .limit(1);
  if (dup) throw conflict(`A product named "${name}" already exists.`);
}

export async function duplicateProduct(db: Db, actor: Actor, productId: string) {
  assertCan(actor, "menu.manage");
  return db.transaction(async (tx) => {
    const [source] = await tx
      .select()
      .from(s.products)
      .where(and(eq(s.products.id, productId), eq(s.products.businessId, actor.businessId)));
    if (!source) throw notFound("Product");

    const variants = await tx.select().from(s.productVariants).where(eq(s.productVariants.productId, productId)).orderBy(s.productVariants.sortOrder);
    const modLinks = await tx.select().from(s.productModifierGroups).where(eq(s.productModifierGroups.productId, productId)).orderBy(s.productModifierGroups.sortOrder);

    const [copy] = await tx
      .insert(s.products)
      .values({
        businessId: actor.businessId,
        categoryId: source.categoryId,
        name: `${source.name} (Copy)`.slice(0, 80),
        shortDescription: source.shortDescription,
        description: source.description,
        kind: source.kind,
        imageUrl: source.imageUrl,
        imageUrls: source.imageUrls,
        ingredientsText: source.ingredientsText,
        servingText: source.servingText,
        proteinGrams: source.proteinGrams,
        calories: source.calories,
        nutritionVerified: source.nutritionVerified,
        allergens: source.allergens,
        dietaryLabels: source.dietaryLabels,
        taxCategoryId: source.taxCategoryId,
        prepMinutes: source.prepMinutes,
        isBestseller: false,
        isSignature: false,
        isNewArrival: source.isNewArrival,
        seoTitle: source.seoTitle,
        seoDescription: source.seoDescription,
        status: "inactive",
        isAvailable: false,
        unavailableReason: "Draft copy",
        sortOrder: source.sortOrder + 1,
      })
      .returning({ id: s.products.id });

    for (const v of variants) {
      await tx.insert(s.productVariants).values({
        productId: copy.id,
        name: v.name,
        sku: null,
        basePricePaise: v.basePricePaise,
        compareAtPricePaise: v.compareAtPricePaise,
        isDefault: v.isDefault,
        isActive: v.isActive,
        sortOrder: v.sortOrder,
      });
    }

    if (modLinks.length) {
      await tx.insert(s.productModifierGroups).values(
        modLinks.map((m) => ({ productId: copy.id, groupId: m.groupId, sortOrder: m.sortOrder })),
      );
    }

    await audit(tx, actor, {
      action: "product.duplicated",
      entityType: "product",
      entityId: copy.id,
      summary: `Duplicated "${source.name}"`,
    });
    return { id: copy.id };
  });
}
