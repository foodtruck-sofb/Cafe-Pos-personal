"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import { DRAFT_SECTIONS, discardDraft, MaintenanceInput, publishDraft, rollbackTo, saveDraftSection, setMaintenance } from "@/server/services/kiosk/config";
import { archiveExpiredCampaigns, CampaignInput, duplicateCampaign, saveCampaign, setCampaignStatus } from "@/server/services/kiosk/campaigns";
import { deleteMedia, MediaUpdateInput, mediaUsage, updateMedia } from "@/server/services/kiosk/media";

const STUDIO = ["/kiosk-studio", "/kiosk-studio/screens", "/kiosk-studio/media", "/kiosk-studio/campaigns", "/kiosk-studio/playlist", "/kiosk-studio/theme", "/kiosk-studio/display", "/kiosk-studio/publish"];

export const saveSectionAction = action(
  { schema: z.object({ section: z.enum(DRAFT_SECTIONS), value: z.unknown() }), permission: "kiosk.content", revalidate: STUDIO },
  async (i, actor) => {
    await saveDraftSection(db, actor, i.section, i.value);
    return true;
  },
);

export const publishAction = action(
  { schema: z.object({ note: z.string().max(200).optional() }), permission: "kiosk.publish", revalidate: STUDIO },
  async (i, actor) => {
    const v = await publishDraft(db, actor, i.note);
    return { version: v.version };
  },
);

export const discardDraftAction = action({ schema: z.object({}), permission: "kiosk.content", revalidate: STUDIO }, async (_i, actor) => {
  await discardDraft(db, actor);
  return true;
});

export const rollbackAction = action({ schema: z.object({ versionId: z.uuid() }), permission: "kiosk.publish", revalidate: STUDIO }, async (i, actor) => {
  const v = await rollbackTo(db, actor, i.versionId);
  return { version: v.version };
});

export const maintenanceAction = action({ schema: MaintenanceInput, permission: "kiosk.publish", revalidate: STUDIO }, async (i, actor) => {
  await setMaintenance(db, actor, i);
  return true;
});

export const updateMediaAction = action({ schema: MediaUpdateInput, permission: "kiosk.content", revalidate: ["/kiosk-studio/media"] }, async (i, actor) => {
  await updateMedia(db, actor, i);
  return true;
});

export const deleteMediaAction = action({ schema: z.object({ id: z.uuid() }), permission: "kiosk.content", revalidate: ["/kiosk-studio/media"] }, async (i, actor) => {
  await deleteMedia(db, actor, i.id);
  return true;
});

export const mediaUsageAction = action({ schema: z.object({ id: z.uuid() }), permission: "kiosk.content" }, async (i, actor) => mediaUsage(db, actor.businessId, i.id));

export const saveCampaignAction = action({ schema: CampaignInput, permission: "kiosk.content", revalidate: ["/kiosk-studio/campaigns", "/kiosk-studio"] }, async (i, actor) => {
  const row = await saveCampaign(db, actor, i);
  return { id: row.id };
});

export const campaignStatusAction = action(
  { schema: z.object({ id: z.uuid(), status: z.enum(["draft", "published", "paused", "archived"]) }), permission: "kiosk.content", revalidate: ["/kiosk-studio/campaigns", "/kiosk-studio"] },
  async (i, actor) => {
    await setCampaignStatus(db, actor, i.id, i.status);
    return true;
  },
);

export const duplicateCampaignAction = action({ schema: z.object({ id: z.uuid() }), permission: "kiosk.content", revalidate: ["/kiosk-studio/campaigns"] }, async (i, actor) => {
  const row = await duplicateCampaign(db, actor, i.id);
  return { id: row.id };
});

export const archiveExpiredAction = action({ schema: z.object({}), permission: "kiosk.publish", revalidate: ["/kiosk-studio/campaigns", "/kiosk-studio"] }, async (_i, actor) =>
  archiveExpiredCampaigns(db, actor),
);
