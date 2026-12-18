"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import {
  createPushCampaign,
  deletePushCampaign,
  deletePushTemplate,
  dispatchPushCampaignById,
  generateFreshVapidKeys,
  savePushTemplate,
} from "@/server/services/push";

export const createOrSendCampaignAction = action(
  {
    schema: z.object({
      title: z.string().trim().min(2).max(120),
      body: z.string().trim().min(2).max(300),
      imageUrl: z.string().trim().max(400).nullish(),
      targetUrl: z.string().trim().max(240).default("/onlineorders"),
      category: z.string().trim().max(40).default("offers"),
      audience: z.enum(["all", "registered", "guest", "active_recent", "inactive"]).default("all"),
      sendNow: z.boolean().default(true),
      scheduledAt: z.string().nullish(),
    }),
    permission: "promotions.manage",
    revalidate: ["/push-campaigns"],
  },
  async (input, actor) => {
    const campaign = await createPushCampaign(db, actor, input);
    return {
      ok: true,
      campaignId: campaign.id,
      status: campaign.status,
      sentCount: campaign.sentCount,
      failedCount: campaign.failedCount,
    };
  },
);

export const dispatchCampaignAction = action(
  {
    schema: z.object({ campaignId: z.uuid() }),
    permission: "promotions.manage",
    revalidate: ["/push-campaigns"],
  },
  async (input, actor) => {
    const campaign = await dispatchPushCampaignById(db, actor.businessId, input.campaignId);
    return { ok: true, sentCount: campaign.sentCount, failedCount: campaign.failedCount };
  },
);

export const deleteCampaignAction = action(
  {
    schema: z.object({ campaignId: z.uuid() }),
    permission: "promotions.manage",
    revalidate: ["/push-campaigns"],
  },
  async (input, actor) => {
    await deletePushCampaign(db, actor, input.campaignId);
    return { ok: true };
  },
);

export const saveTemplateAction = action(
  {
    schema: z.object({
      id: z.uuid().optional(),
      name: z.string().trim().min(2).max(80),
      category: z.string().trim().min(2).max(40),
      title: z.string().trim().min(2).max(120),
      body: z.string().trim().min(2).max(300),
      imageUrl: z.string().trim().max(400).nullish(),
      targetUrl: z.string().trim().max(240).default("/onlineorders"),
    }),
    permission: "promotions.manage",
    revalidate: ["/push-campaigns"],
  },
  async (input, actor) => {
    const tpl = await savePushTemplate(db, actor, input);
    return { ok: true, id: tpl.id };
  },
);

export const deleteTemplateAction = action(
  {
    schema: z.object({ templateId: z.uuid() }),
    permission: "promotions.manage",
    revalidate: ["/push-campaigns"],
  },
  async (input, actor) => {
    await deletePushTemplate(db, actor, input.templateId);
    return { ok: true };
  },
);

export const generateVapidKeysAction = action(
  {
    schema: z.object({}),
    permission: "promotions.manage",
  },
  async () => {
    const keys = generateFreshVapidKeys();
    return { ok: true, publicKey: keys.publicKey, privateKey: keys.privateKey };
  },
);
