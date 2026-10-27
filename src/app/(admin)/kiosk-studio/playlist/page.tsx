import { requirePermission } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { getDraft } from "@/server/services/kiosk/config";
import { listCampaigns } from "@/server/services/kiosk/campaigns";
import { kioskMenuOptions, pickerMedia } from "../studio-data";
import { PlaylistBuilder } from "./playlist-builder";

export const metadata = { title: "Kiosk attract playlist" };

export default async function KioskPlaylistPage() {
  const actor = await requirePermission("kiosk.content");
  const [draft, media, menu, campaigns] = await Promise.all([getDraft(db, actor.businessId), pickerMedia(actor.businessId), kioskMenuOptions(actor.businessId), listCampaigns(db, actor.businessId)]);
  return (
    <PlaylistBuilder
      playlist={draft.config.playlist}
      idleSeconds={draft.config.behavior.attractAfterSeconds}
      media={media}
      categories={menu.categories}
      products={menu.products}
      campaigns={campaigns.map((c) => ({ id: c.id, name: c.name, status: c.status }))}
    />
  );
}
