"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import { updateSettings } from "@/server/services/business";
import { getWebsiteConfig, saveWebsiteConfig } from "@/server/services/website";
import { PunchRewardItemSchema } from "@/lib/website-config";

const SaveSettingsInput = z.object({
  displayName: z.string().trim().min(2).max(100),
  legalName: z.string().trim().max(120).nullish(),
  taxRegistrationNumber: z.string().trim().max(60).nullish(),
  addressLine: z.string().trim().max(200).nullish(),
  city: z.string().trim().max(100).nullish(),
  state: z.string().trim().max(100).nullish(),
  postalCode: z.string().trim().max(20).nullish(),
  phone: z.string().trim().max(30).nullish(),
  email: z.string().trim().email().nullish(),
  brandColor: z.string().trim().regex(/^#[0-9a-f]{6}$/i).default("#1d4a3a"),
  timezone: z.string().default("Asia/Kolkata"),
  currency: z.string().default("INR"),
  pricesIncludeTax: z.boolean().default(true),
  orderNumberPrefix: z.string().trim().max(10).default("T"),
  invoicePrefix: z.string().trim().max(10).default("INV-"),
  receiptHeader: z.string().trim().max(300).nullish(),
  receiptFooter: z.string().trim().max(300).nullish(),
  receiptShowTaxBreakdown: z.boolean().default(true),
  defaultPrepMinutes: z.number().int().min(1).max(120).default(10),
  kdsWarnMinutes: z.number().int().min(1).max(120).default(10),
  kdsCriticalMinutes: z.number().int().min(2).max(240).default(20),
  allowNegativeStock: z.boolean().default(true),
  roundingMode: z.enum(["none", "nearest_rupee"]).default("nearest_rupee"),
  refundApprovalThresholdPaise: z.number().int().min(0).default(50000),
  loyaltyEnabled: z.boolean().default(true),
  loyaltyPointsPer100Paise: z.number().int().min(0).max(10000).default(1),
  loyaltyPointValuePaise: z.number().int().min(1).max(10000).default(100),
  loyaltyShortInfo: z.string().trim().max(240).optional(),
  minLoyaltyRedeemPaise: z.number().int().min(0).max(500_000).optional(),
  punchCardTarget: z.number().int().min(2).max(20).optional(),
  punchCardRewardText: z.string().trim().max(140).optional(),
  punchCardRewardPool: z.array(PunchRewardItemSchema).max(10).optional(),
});

export const saveSettingsAction = action(
  {
    schema: SaveSettingsInput,
    permission: "settings.manage",
    revalidate: ["/settings", "/dashboard", "/onlineorders", "/onlineorders/rewards"],
  },
  async (input, actor) => {
    const {
      loyaltyShortInfo,
      minLoyaltyRedeemPaise,
      punchCardTarget,
      punchCardRewardText,
      punchCardRewardPool,
      ...bizInput
    } = input;
    const row = await updateSettings(db, actor, bizInput);
    if (
      loyaltyShortInfo !== undefined ||
      minLoyaltyRedeemPaise !== undefined ||
      punchCardTarget !== undefined ||
      punchCardRewardText !== undefined ||
      punchCardRewardPool !== undefined
    ) {
      const cfg = await getWebsiteConfig(db, actor.businessId);
      await saveWebsiteConfig(db, actor, {
        ...cfg,
        pages: {
          ...cfg.pages,
          rewards: {
            ...cfg.pages.rewards,
            ...(loyaltyShortInfo !== undefined ? { loyaltyShortInfo } : {}),
            ...(minLoyaltyRedeemPaise !== undefined ? { minLoyaltyRedeemPaise } : {}),
            ...(punchCardTarget !== undefined ? { punchCardTarget } : {}),
            ...(punchCardRewardText !== undefined ? { punchCardRewardText } : {}),
            ...(punchCardRewardPool !== undefined ? { punchCardRewardPool } : {}),
          },
        },
      });
    }
    return { displayName: row.displayName };
  },
);
