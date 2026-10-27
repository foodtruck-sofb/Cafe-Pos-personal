import { requirePermission } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { getSettings } from "@/server/services/business";
import { campaignState, listCampaigns } from "@/server/services/kiosk/campaigns";
import { listCoupons } from "@/server/services/promotions";
import { kioskMenuOptions, pickerMedia } from "../studio-data";
import { CampaignManager } from "./campaign-manager";

export const metadata = { title: "Kiosk campaigns" };

export default async function KioskCampaignsPage() {
  const actor = await requirePermission("kiosk.content");
  const now = new Date();
  const [settings, campaigns, media, menu, coupons] = await Promise.all([
    getSettings(db, actor.businessId),
    listCampaigns(db, actor.businessId),
    pickerMedia(actor.businessId),
    kioskMenuOptions(actor.businessId),
    listCoupons(db, actor.businessId),
  ]);
  return (
    <CampaignManager
      timezone={settings.timezone}
      canPublish={actor.isOwner || actor.permissions.has("kiosk.publish")}
      media={media}
      categories={menu.categories}
      products={menu.products}
      coupons={coupons.map((c) => ({ id: c.id, label: `${c.code} — ${c.name}`, active: c.isActive && (!c.endsAt || c.endsAt > now) }))}
      campaigns={campaigns.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        headline: c.headline,
        subheadline: c.subheadline,
        ctaLabel: c.ctaLabel,
        mediaId: c.mediaId,
        startsAt: c.startsAt?.toISOString() ?? null,
        endsAt: c.endsAt?.toISOString() ?? null,
        priority: c.priority,
        position: c.position,
        productId: c.productId,
        categoryId: c.categoryId,
        couponId: c.couponId,
        offerText: c.offerText,
        durationSeconds: c.durationSeconds,
        state: campaignState(c, now),
      }))}
    />
  );
}
