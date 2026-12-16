"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import {
  BulkProductInput,
  bulkUpdateProducts,
  CategoryInput,
  deleteCategory,
  duplicateProduct,
  ModifierGroupInput,
  ProductInput,
  removeProduct,
  restoreProduct,
  saveCategory,
  saveModifierGroup,
  saveProduct,
  setProductAvailability,
} from "@/server/services/catalog";
import { uploadMediaAsset } from "@/server/services/media-assets";
import { getWebsiteConfig, saveWebsiteConfig } from "@/server/services/website";

export const saveProductAction = action({ schema: ProductInput, permission: "menu.manage", revalidate: ["/menu"] }, async (input, actor) => saveProduct(db, actor, input));

export const saveProductRewardPointsAction = action(
  {
    schema: z.object({ productId: z.uuid(), rewardPoints: z.number().int().min(0).max(100_000) }),
    permission: "menu.manage",
    revalidate: ["/menu", "/onlineorders", "/onlineorders/order"],
  },
  async (input, actor) => {
    const cfg = await getWebsiteConfig(db, actor.businessId);
    const nextMap = { ...(cfg.pages.rewards.loyaltyItemPoints ?? {}) };
    if (input.rewardPoints > 0) {
      nextMap[input.productId] = input.rewardPoints;
    } else {
      delete nextMap[input.productId];
    }
    await saveWebsiteConfig(db, actor, {
      ...cfg,
      pages: {
        ...cfg.pages,
        rewards: {
          ...cfg.pages.rewards,
          loyaltyItemPoints: nextMap,
        },
      },
    });
    return { ok: true };
  },
);

export const availabilityAction = action(
  { schema: z.object({ productId: z.uuid(), isAvailable: z.boolean(), reason: z.string().trim().max(100).optional() }), permission: "menu.manage" },
  async (i, actor) => {
    await setProductAvailability(db, actor, i.productId, i.isAvailable, i.reason);
    return null;
  },
);

export const removeProductAction = action({ schema: z.object({ productId: z.uuid() }), permission: "menu.manage" }, async (i, actor) => removeProduct(db, actor, i.productId));

export const restoreProductAction = action({ schema: z.object({ productId: z.uuid() }), permission: "menu.manage" }, async (i, actor) => {
  await restoreProduct(db, actor, i.productId);
  return null;
});

export const bulkProductsAction = action({ schema: BulkProductInput, permission: "menu.view", revalidate: ["/menu"] }, async (i, actor) => bulkUpdateProducts(db, actor, i));

export const saveCategoryAction = action({ schema: CategoryInput, permission: "menu.manage", revalidate: ["/menu", "/menu/categories", "/onlineorders"] }, async (i, actor) => saveCategory(db, actor, i));

export const deleteCategoryAction = action({ schema: z.object({ categoryId: z.uuid() }), permission: "menu.manage", revalidate: ["/menu", "/menu/categories", "/onlineorders"] }, async (i, actor) => {
  await deleteCategory(db, actor, i.categoryId);
  return null;
});

export const duplicateProductAction = action({ schema: z.object({ productId: z.uuid() }), permission: "menu.manage", revalidate: ["/menu"] }, async (i, actor) => duplicateProduct(db, actor, i.productId));

export const saveModifierGroupAction = action({ schema: ModifierGroupInput, permission: "menu.manage" }, async (i, actor) => saveModifierGroup(db, actor, i));

export async function uploadProductImageAction(form: FormData) {
  return action({ schema: z.object({ file: z.instanceof(File) }), permission: "menu.manage" }, async ({ file }, actor) => {
    const asset = await uploadMediaAsset(db, actor, file, { category: "product" });
    return { path: asset.url, public: true, type: asset.mimeType };
  })({
    file: form.get("file") as File,
  });
}
