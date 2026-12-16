"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import { WebsiteConfigSchema } from "@/lib/website-config";
import { invalidateCachePrefix } from "@/server/cache";
import { saveConnection } from "@/server/services/integrations/service";
import {
  activateMealPass,
  deleteMealPassPlan,
  MealPassPlanInput,
  redeemMealPassPunch,
  saveMealPassPlan,
  saveWebsiteConfig,
} from "@/server/services/website";
import { deleteMediaAsset, updateMediaAssetMeta } from "@/server/services/media-assets";
import { syncAshAndFlamesCatalog } from "@/server/services/ash-flames-sync";

export const saveWebsiteGatewayAction = action(
  {
    schema: z.object({
      provider: z.enum(["direct_upi", "razorpay", "youpi"]),
      credentials: z.record(z.string(), z.string()),
    }),
    permission: "integrations.manage",
    revalidate: ["/onlineorders/order", "/website-studio", "/integrations"],
  },
  async (input, actor) => {
    const res = await saveConnection(db, actor, {
      provider: input.provider,
      credentials: input.credentials,
      syncOrders: true,
      syncMenu: false,
      syncAvailability: false,
      autoAcceptOrders: false,
    });
    invalidateCachePrefix("website:");
    return res;
  },
);

export const saveWebsiteConfigAction = action(
  {
    schema: WebsiteConfigSchema,
    permission: "website.manage",
    revalidate: ["/onlineorders", "/onlineorders/order", "/onlineorders/find-us", "/onlineorders/offers", "/onlineorders/rewards", "/website-studio"],
  },
  async (input, actor) => saveWebsiteConfig(db, actor, input),
);

export const saveMealPassPlanAction = action(
  {
    schema: MealPassPlanInput,
    permission: "website.manage",
    revalidate: ["/onlineorders", "/onlineorders/offers", "/website-studio"],
  },
  async (input, actor) => saveMealPassPlan(db, actor, input),
);

export const deleteMealPassPlanAction = action(
  {
    schema: z.object({ id: z.uuid() }),
    permission: "website.manage",
    revalidate: ["/onlineorders", "/onlineorders/offers", "/website-studio"],
  },
  async (input, actor) => deleteMealPassPlan(db, actor, input.id),
);

export const activateMealPassAction = action(
  {
    schema: z.object({ id: z.uuid() }),
    permission: "customers.manage",
    revalidate: ["/website-studio", "/onlineorders/rewards"],
  },
  async (input, actor) => activateMealPass(db, actor, input.id),
);

export const redeemMealPassPunchAction = action(
  {
    schema: z.object({ id: z.uuid() }),
    permission: "customers.manage",
    revalidate: ["/website-studio", "/onlineorders/rewards"],
  },
  async (input, actor) => redeemMealPassPunch(db, actor, input.id),
);

export const deleteMediaAssetAction = action(
  {
    schema: z.object({ id: z.uuid() }),
    permission: "website.manage",
    revalidate: ["/website-studio", "/menu"],
  },
  async (input, actor) => {
    await deleteMediaAsset(db, actor, input.id);
    return null;
  },
);

export const updateMediaAssetMetaAction = action(
  {
    schema: z.object({
      id: z.uuid(),
      altText: z.string().trim().max(200).optional(),
      category: z.enum(["product", "category", "banner", "brand", "general"]).optional(),
    }),
    permission: "website.manage",
    revalidate: ["/website-studio", "/menu"],
  },
  async (input, actor) => updateMediaAssetMeta(db, actor, input.id, { altText: input.altText, category: input.category }),
);

export const syncAshAndFlamesAction = action(
  {
    schema: z.object({ applyBranding: z.boolean().default(true) }),
    permission: "website.manage",
    revalidate: ["/website-studio", "/menu", "/menu/categories", "/onlineorders", "/onlineorders/order"],
  },
  async (input, actor) => syncAshAndFlamesCatalog(db, actor, { applyBranding: input.applyBranding }),
);
