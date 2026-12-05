"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import { WebsiteConfigSchema } from "@/lib/website-config";
import {
  activateMealPass,
  deleteMealPassPlan,
  MealPassPlanInput,
  redeemMealPassPunch,
  saveMealPassPlan,
  saveWebsiteConfig,
} from "@/server/services/website";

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
