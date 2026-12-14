import "server-only";
import { and, eq, notInArray } from "drizzle-orm";
import type { Db } from "../db/create";
import * as s from "../db/schema";
import { assertCan, type Actor } from "../actor";
import { audit } from "../audit";
import { invalidateCache, invalidateCachePrefix } from "../cache";
import { MENU } from "../seed/menu-data";
import { defaultWebsiteConfig } from "@/lib/website-config";

export type SyncResult = {
  categoriesUpserted: number;
  categoriesDeactivated: number;
  productsCreated: number;
  productsUpdated: number;
  productsDeactivated: number;
  brandingApplied: boolean;
};

/**
 * Non-destructive, idempotent sync of the approved Ash & Flames menu (10 categories,
 * 41 menu items + 1 draft Signature Platter) and optional branding defaults.
 *
 * Guarantees:
 * - Never drops or truncates tables.
 * - Never deletes historical orders or customer accounts.
 * - Never overwrites existing confirmed positive prices on existing products.
 * - Unpriced items remain unpublished (status="inactive", isAvailable=false).
 */
export async function syncAshAndFlamesCatalog(
  db: Db,
  actor: Actor,
  opts: { applyBranding?: boolean } = {},
): Promise<SyncResult> {
  assertCan(actor, "menu.manage");
  if (opts.applyBranding) assertCan(actor, "website.manage");

  const result = await db.transaction(async (tx) => {
    const businessId = actor.businessId;
    const approvedCatNames = MENU.map((c) => c.name);
    const approvedProductNames = MENU.flatMap((c) => c.items.map((i) => i.name));

    // 1. Deactivate old unrelated categories without deleting them (preserves FK integrity)
    const deactivatedCats = await tx
      .update(s.categories)
      .set({ isActive: false })
      .where(
        and(
          eq(s.categories.businessId, businessId),
          notInArray(s.categories.name, approvedCatNames),
          eq(s.categories.isActive, true),
        ),
      )
      .returning({ id: s.categories.id });

    // 2. Deactivate old unrelated products without deleting them (preserves order history)
    const deactivatedProds = await tx
      .update(s.products)
      .set({ status: "inactive", isAvailable: false, unavailableReason: "Replaced by Ash & Flames menu", updatedAt: new Date() })
      .where(
        and(
          eq(s.products.businessId, businessId),
          notInArray(s.products.name, approvedProductNames),
          eq(s.products.status, "active"),
        ),
      )
      .returning({ id: s.products.id });

    let categoriesUpserted = 0;
    let productsCreated = 0;
    let productsUpdated = 0;

    // 3. Upsert the 10 approved categories and 41 items + Signature Platter
    for (const [catIdx, cat] of MENU.entries()) {
      const [existingCat] = await tx
        .select()
        .from(s.categories)
        .where(and(eq(s.categories.businessId, businessId), eq(s.categories.name, cat.name)))
        .limit(1);

      let categoryId: string;
      if (existingCat) {
        await tx
          .update(s.categories)
          .set({
            menuGroup: cat.group,
            description: existingCat.description ?? cat.description ?? null,
            kdsStation: cat.station,
            isFeatured: cat.isFeatured ?? existingCat.isFeatured,
            isActive: true,
            sortOrder: catIdx + 1,
          })
          .where(eq(s.categories.id, existingCat.id));
        categoryId = existingCat.id;
      } else {
        const [createdCat] = await tx
          .insert(s.categories)
          .values({
            businessId,
            name: cat.name,
            menuGroup: cat.group,
            description: cat.description ?? null,
            kdsStation: cat.station,
            isFeatured: cat.isFeatured ?? false,
            isActive: true,
            sortOrder: catIdx + 1,
          })
          .returning({ id: s.categories.id });
        categoryId = createdCat.id;
      }
      categoriesUpserted++;

      for (const [itemIdx, item] of cat.items.entries()) {
        const [existingProd] = await tx
          .select()
          .from(s.products)
          .where(and(eq(s.products.businessId, businessId), eq(s.products.name, item.name)))
          .limit(1);

        if (existingProd) {
          const existingVariants = await tx
            .select()
            .from(s.productVariants)
            .where(and(eq(s.productVariants.productId, existingProd.id), eq(s.productVariants.isActive, true)));

          const hasConfirmedPositivePrice = existingVariants.some((v) => v.basePricePaise > 0);

          // If beverage has confirmed price and product currently has 0, set confirmed price (never overwrite positive prices)
          if (!hasConfirmedPositivePrice && item.pricePaise && item.pricePaise > 0 && existingVariants.length > 0) {
            await tx
              .update(s.productVariants)
              .set({ basePricePaise: item.pricePaise, priceIsDemo: false })
              .where(eq(s.productVariants.id, existingVariants[0].id));
          }

          const nowHasPrice = hasConfirmedPositivePrice || Boolean(item.pricePaise && item.pricePaise > 0);
          const nextStatus =
            item.name === "The Ash & Flames Signature Platter" && !hasConfirmedPositivePrice
              ? "inactive"
              : nowHasPrice
                ? "active"
                : "inactive";

          await tx
            .update(s.products)
            .set({
              categoryId,
              kind: item.kind ?? "standard",
              shortDescription: existingProd.shortDescription ?? item.shortDescription ?? null,
              description: existingProd.description ?? (item.description || null),
              servingText: existingProd.servingText ?? (item.serving || null),
              dietaryLabels: item.dietary,
              allergens: item.allergens,
              isSignature: item.isSignature ?? existingProd.isSignature,
              status: nextStatus,
              isAvailable: nextStatus === "active" ? (existingProd.isAvailable || nowHasPrice) : false,
              unavailableReason: nextStatus === "active" ? null : (existingProd.unavailableReason ?? "Price not set"),
              sortOrder: itemIdx + 1,
              updatedAt: new Date(),
            })
            .where(eq(s.products.id, existingProd.id));
          productsUpdated++;
        } else {
          const hasPrice = (item.pricePaise ?? 0) > 0;
          const isPublished = item.status ? item.status === "active" && hasPrice : hasPrice;
          const [createdProd] = await tx
            .insert(s.products)
            .values({
              businessId,
              categoryId,
              name: item.name,
              shortDescription: item.shortDescription ?? null,
              description: item.description || null,
              kind: item.kind ?? "standard",
              servingText: item.serving || null,
              ingredientsText: item.ingredients || null,
              proteinGrams: item.protein,
              calories: item.kcal,
              nutritionVerified: false,
              allergens: item.allergens,
              dietaryLabels: item.dietary,
              isSignature: item.isSignature ?? false,
              isBestseller: item.isBestseller ?? false,
              status: isPublished ? "active" : "inactive",
              isAvailable: isPublished,
              unavailableReason: isPublished ? null : "Price not set",
              sortOrder: itemIdx + 1,
            })
            .returning({ id: s.products.id });

          await tx.insert(s.productVariants).values({
            productId: createdProd.id,
            name: "Regular",
            basePricePaise: item.pricePaise ?? 0,
            isDefault: true,
            isActive: true,
          });
          productsCreated++;
        }
      }
    }

    // 4. Apply Ash & Flames branding & website defaults if requested
    if (opts.applyBranding) {
      await tx
        .update(s.businessSettings)
        .set({
          displayName: "ASH & FLAMES",
          brandColor: "#F36A18",
          logoUrl: "/brand/logo.webp",
          updatedAt: new Date(),
        })
        .where(eq(s.businessSettings.businessId, businessId));

      const freshConfig = defaultWebsiteConfig("ASH & FLAMES");
      await tx
        .insert(s.websiteConfig)
        .values({
          businessId,
          config: freshConfig,
          updatedBy: actor.kind === "user" ? actor.userId : null,
        })
        .onConflictDoUpdate({
          target: s.websiteConfig.businessId,
          set: {
            config: freshConfig,
            updatedBy: actor.kind === "user" ? actor.userId : null,
            updatedAt: new Date(),
          },
        });
    }

    await audit(tx, actor, {
      action: "ash_flames.catalog.synced",
      entityType: "business",
      entityId: businessId,
      summary: `Synced Ash & Flames catalog (${productsCreated} created, ${productsUpdated} updated, ${deactivatedProds.length} deactivated)`,
    });

    return {
      categoriesUpserted,
      categoriesDeactivated: deactivatedCats.length,
      productsCreated,
      productsUpdated,
      productsDeactivated: deactivatedProds.length,
      brandingApplied: Boolean(opts.applyBranding),
    };
  });

  invalidateCache(`categories:${actor.businessId}`);
  invalidateCachePrefix("website:");
  return result;
}
