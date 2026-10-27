import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbOrTx } from "../../db/create";
import * as s from "../../db/schema";
import { assertCan, actorUserId, type Actor } from "../../actor";
import { audit } from "../../audit";
import { conflict, invalid, notFound } from "../../errors";
import { defaultKioskConfig, parseKioskConfig, referencedMediaIds, type KioskConfig } from "@/lib/kiosk-config";
import { liveCampaigns, type LiveCampaign } from "./campaigns";
import { markMediaLive, mediaRefs, type MediaRef } from "./media";

export type KioskStateRow = typeof s.kioskState.$inferSelect;

async function liveVersion(db: DbOrTx, businessId: string) {
  const [row] = await db
    .select({ id: s.kioskVersions.id, version: s.kioskVersions.version, config: s.kioskVersions.config, publishedAt: s.kioskVersions.publishedAt, publishedBy: s.users.name })
    .from(s.kioskState)
    .innerJoin(s.kioskVersions, eq(s.kioskVersions.id, s.kioskState.liveVersionId))
    .leftJoin(s.users, eq(s.users.id, s.kioskVersions.publishedBy))
    .where(eq(s.kioskState.businessId, businessId));
  return row ? { ...row, config: parseKioskConfig(row.config) } : null;
}

export async function getKioskState(db: DbOrTx, businessId: string) {
  const [state] = await db.select().from(s.kioskState).where(eq(s.kioskState.businessId, businessId));
  return state ?? null;
}

/** The working draft; starts as a copy of the live config (or defaults). */
export async function getDraft(db: DbOrTx, businessId: string) {
  const [row] = await db.select().from(s.kioskDrafts).where(eq(s.kioskDrafts.businessId, businessId));
  const live = await liveVersion(db, businessId);
  if (!row) return { config: live?.config ?? defaultKioskConfig(), baseVersion: live?.version ?? null, updatedAt: null as Date | null, dirty: false, live };
  const config = parseKioskConfig(row.config);
  const dirty = JSON.stringify(config) !== JSON.stringify(live?.config ?? defaultKioskConfig());
  return { config, baseVersion: row.baseVersion, updatedAt: row.updatedAt, dirty, live };
}

export async function saveDraft(db: Db, actor: Actor, raw: unknown) {
  assertCan(actor, "kiosk.content");
  const parsed = parseDraft(raw);
  const live = await liveVersion(db, actor.businessId);
  await db
    .insert(s.kioskDrafts)
    .values({ businessId: actor.businessId, config: parsed, baseVersion: live?.version ?? null, updatedBy: actorUserId(actor) })
    .onConflictDoUpdate({ target: s.kioskDrafts.businessId, set: { config: parsed, updatedBy: actorUserId(actor), updatedAt: new Date() } });
  return parsed;
}

function parseDraft(raw: unknown): KioskConfig {
  try {
    return parseKioskConfig(raw);
  } catch (e) {
    if (e instanceof z.ZodError) {
      const first = e.issues[0];
      throw invalid(`${first.path.join(" › ") || "Config"}: ${first.message}`);
    }
    throw e;
  }
}

export type PublishProblem = { field: string; message: string };

/** Everything that would break or mislead on a live kiosk. Publishing is refused while any problem exists. */
export async function validateForPublish(db: DbOrTx, businessId: string, config: KioskConfig): Promise<PublishProblem[]> {
  const problems: PublishProblem[] = [];
  const mediaIds = referencedMediaIds(config);
  const media = await mediaRefs(db, businessId, mediaIds);
  for (const idm of mediaIds) if (!media[idm]) problems.push({ field: "media", message: "A selected image or video was deleted. Pick another one." });
  const bg = config.screens.welcome.backgroundMediaId;
  if (bg && media[bg] && media[bg].type === "image" && (media[bg].width ?? 0) < 1024) problems.push({ field: "screens.welcome.backgroundMediaId", message: "Welcome background should be at least 1024px wide." });
  if (!config.screens.welcome.headline.trim()) problems.push({ field: "screens.welcome.headline", message: "Welcome headline is required." });
  if (!config.screens.welcome.ctaLabel.trim()) problems.push({ field: "screens.welcome.ctaLabel", message: "Welcome button label is required." });
  if (!config.behavior.languages.includes(config.behavior.defaultLanguage)) problems.push({ field: "behavior.defaultLanguage", message: "Default language must be one of the enabled languages." });
  if (config.behavior.attractAfterSeconds > config.behavior.idleSeconds) problems.push({ field: "behavior.attractAfterSeconds", message: "Attract mode must start before (or when) the session resets." });

  const productIds = [...new Set([...config.display.featuredProductIds, ...config.display.hiddenProductIds, ...Object.keys(config.display.productImages), ...config.playlist.slides.map((x) => x.productId).filter((x): x is string => !!x)])];
  if (productIds.length) {
    const found = new Set((await db.select({ id: s.products.id }).from(s.products).where(and(eq(s.products.businessId, businessId), inArray(s.products.id, productIds)))).map((r) => r.id));
    if (productIds.some((p) => !found.has(p))) problems.push({ field: "display", message: "A selected product no longer exists. Re-check featured, hidden and playlist products." });
  }
  const categoryIds = [...new Set([...config.display.featuredCategoryIds, ...config.display.categoryOrder, ...config.playlist.slides.map((x) => x.categoryId).filter((x): x is string => !!x)])];
  if (categoryIds.length) {
    const found = new Set((await db.select({ id: s.categories.id }).from(s.categories).where(and(eq(s.categories.businessId, businessId), inArray(s.categories.id, categoryIds)))).map((r) => r.id));
    if (categoryIds.some((c) => !found.has(c))) problems.push({ field: "display", message: "A selected category no longer exists." });
  }
  const campaignIds = config.playlist.slides.map((x) => x.campaignId).filter((x): x is string => !!x);
  if (campaignIds.length) {
    const rows = await db.select({ id: s.kioskCampaigns.id }).from(s.kioskCampaigns).where(and(eq(s.kioskCampaigns.businessId, businessId), inArray(s.kioskCampaigns.id, campaignIds)));
    if (rows.length !== new Set(campaignIds).size) problems.push({ field: "playlist", message: "A playlist slide points at a deleted campaign." });
  }
  for (const slide of config.playlist.slides) {
    if (slide.kind === "media" && !slide.mediaId) problems.push({ field: "playlist", message: `Slide “${slide.headline || slide.id}” needs an image or video.` });
    if (slide.kind === "campaign" && !slide.campaignId) problems.push({ field: "playlist", message: `Slide “${slide.headline || slide.id}” needs a campaign.` });
    if (slide.kind === "product" && !slide.productId) problems.push({ field: "playlist", message: `Slide “${slide.headline || slide.id}” needs a product.` });
    if (slide.kind === "category" && !slide.categoryId) problems.push({ field: "playlist", message: `Slide “${slide.headline || slide.id}” needs a category.` });
  }
  return problems;
}

export async function publishDraft(db: Db, actor: Actor, note?: string) {
  assertCan(actor, "kiosk.publish");
  const draft = await getDraft(db, actor.businessId);
  const problems = await validateForPublish(db, actor.businessId, draft.config);
  if (problems.length) throw invalid(`Fix before publishing: ${problems.map((p) => p.message).join(" ")}`);
  return db.transaction(async (tx) => {
    // Serialise publishes per business so version numbers never collide.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`kiosk-publish:${actor.businessId}`}))`);
    const [{ next }] = await tx
      .select({ next: sql<number>`coalesce(max(${s.kioskVersions.version}), 0) + 1` })
      .from(s.kioskVersions)
      .where(eq(s.kioskVersions.businessId, actor.businessId));
    const [version] = await tx
      .insert(s.kioskVersions)
      .values({ businessId: actor.businessId, version: Number(next), config: draft.config, note: note?.trim().slice(0, 200) || null, publishedBy: actorUserId(actor) })
      .returning();
    await tx
      .insert(s.kioskState)
      .values({ businessId: actor.businessId, liveVersionId: version.id, changedBy: actorUserId(actor) })
      .onConflictDoUpdate({ target: s.kioskState.businessId, set: { liveVersionId: version.id, changedBy: actorUserId(actor), changedAt: new Date() } });
    await tx
      .insert(s.kioskDrafts)
      .values({ businessId: actor.businessId, config: draft.config, baseVersion: version.version, updatedBy: actorUserId(actor) })
      .onConflictDoUpdate({ target: s.kioskDrafts.businessId, set: { baseVersion: version.version } });
    await markMediaLive(tx, actor.businessId, referencedMediaIds(draft.config));
    await audit(tx, actor, { action: "kiosk.published", entityType: "kiosk_version", entityId: version.id, summary: `Published kiosk content v${version.version}${note ? ` — ${note}` : ""}` });
    return version;
  });
}

/** Throws away draft edits: the draft becomes the live config again. */
export async function discardDraft(db: Db, actor: Actor) {
  assertCan(actor, "kiosk.content");
  const live = await liveVersion(db, actor.businessId);
  const config = live?.config ?? defaultKioskConfig();
  await db
    .insert(s.kioskDrafts)
    .values({ businessId: actor.businessId, config, baseVersion: live?.version ?? null, updatedBy: actorUserId(actor) })
    .onConflictDoUpdate({ target: s.kioskDrafts.businessId, set: { config, baseVersion: live?.version ?? null, updatedBy: actorUserId(actor), updatedAt: new Date() } });
}

/** Points live kiosks at an earlier version (after re-validating it) and resets the draft to match. */
export async function rollbackTo(db: Db, actor: Actor, versionId: string) {
  assertCan(actor, "kiosk.publish");
  const [target] = await db.select().from(s.kioskVersions).where(and(eq(s.kioskVersions.id, versionId), eq(s.kioskVersions.businessId, actor.businessId)));
  if (!target) throw notFound("Version");
  const config = parseKioskConfig(target.config);
  const problems = await validateForPublish(db, actor.businessId, config);
  if (problems.length) throw conflict(`v${target.version} can't go live any more: ${problems.map((p) => p.message).join(" ")}`);
  await db.transaction(async (tx) => {
    await tx
      .insert(s.kioskState)
      .values({ businessId: actor.businessId, liveVersionId: target.id, changedBy: actorUserId(actor) })
      .onConflictDoUpdate({ target: s.kioskState.businessId, set: { liveVersionId: target.id, changedBy: actorUserId(actor), changedAt: new Date() } });
    await tx
      .insert(s.kioskDrafts)
      .values({ businessId: actor.businessId, config, baseVersion: target.version, updatedBy: actorUserId(actor) })
      .onConflictDoUpdate({ target: s.kioskDrafts.businessId, set: { config, baseVersion: target.version, updatedBy: actorUserId(actor), updatedAt: new Date() } });
    await markMediaLive(tx, actor.businessId, referencedMediaIds(config));
    await audit(tx, actor, { action: "kiosk.rolled_back", entityType: "kiosk_version", entityId: target.id, summary: `Rolled kiosk content back to v${target.version}` });
  });
  return target;
}

export async function listVersions(db: DbOrTx, businessId: string) {
  return db
    .select({ id: s.kioskVersions.id, version: s.kioskVersions.version, note: s.kioskVersions.note, publishedAt: s.kioskVersions.publishedAt, publishedBy: s.users.name })
    .from(s.kioskVersions)
    .leftJoin(s.users, eq(s.users.id, s.kioskVersions.publishedBy))
    .where(eq(s.kioskVersions.businessId, businessId))
    .orderBy(desc(s.kioskVersions.version))
    .limit(50);
}

export const MaintenanceInput = z.object({
  enabled: z.boolean(),
  message: z.string().trim().max(200).nullish(),
  reopensAt: z.coerce.date().nullish(),
});

/** Immediate switch: blocks new kiosk orders; existing orders, payments and the kitchen are unaffected. */
export async function setMaintenance(db: Db, actor: Actor, raw: z.input<typeof MaintenanceInput>) {
  assertCan(actor, "kiosk.publish");
  const v = MaintenanceInput.parse(raw);
  await db.transaction(async (tx) => {
    await tx
      .insert(s.kioskState)
      .values({ businessId: actor.businessId, maintenance: v.enabled, maintenanceMessage: v.message ?? null, reopensAt: v.reopensAt ?? null, changedBy: actorUserId(actor) })
      .onConflictDoUpdate({
        target: s.kioskState.businessId,
        set: { maintenance: v.enabled, maintenanceMessage: v.message ?? null, reopensAt: v.reopensAt ?? null, changedBy: actorUserId(actor), changedAt: new Date() },
      });
    await audit(tx, actor, { action: v.enabled ? "kiosk.maintenance.on" : "kiosk.maintenance.off", entityType: "kiosk_state", summary: v.enabled ? "Kiosk ordering paused (maintenance)" : "Kiosk ordering resumed" });
  });
}

export async function isKioskInMaintenance(db: DbOrTx, businessId: string): Promise<boolean> {
  return (await getKioskState(db, businessId))?.maintenance ?? false;
}

export type KioskRuntime = {
  /** Changes whenever anything a kiosk shows changes; kiosks compare it to decide whether to reload. */
  stamp: string;
  version: number | null;
  source: "live" | "default" | "draft";
  config: KioskConfig;
  campaigns: LiveCampaign[];
  media: Record<string, MediaRef>;
  maintenance: { enabled: boolean; message: string | null; reopensAt: string | null };
};

/** What a kiosk renders. `draft` is only for signed-in editors previewing in Kiosk Studio. */
export async function kioskRuntime(db: DbOrTx, businessId: string, channelId: string, opts: { draft?: boolean; now?: Date } = {}): Promise<KioskRuntime> {
  const now = opts.now ?? new Date();
  const [state, live] = await Promise.all([getKioskState(db, businessId), liveVersion(db, businessId)]);
  const config = opts.draft ? (await getDraft(db, businessId)).config : (live?.config ?? defaultKioskConfig());
  const campaigns = await liveCampaigns(db, businessId, channelId, now);
  const playlistCampaignIds = new Set(config.playlist.slides.map((x) => x.campaignId).filter(Boolean));
  // Campaigns referenced by playlist slides but not live (paused/expired/draft) are dropped by liveCampaigns.
  const visibleCampaigns = campaigns.filter((c) => c.position !== "attract" || config.playlist.includeCampaigns || playlistCampaignIds.has(c.id));
  const media = await mediaRefs(db, businessId, [...referencedMediaIds(config), ...visibleCampaigns.map((c) => c.mediaId).filter((x): x is string => !!x)]);
  const maintenance = { enabled: state?.maintenance ?? false, message: state?.maintenanceMessage ?? null, reopensAt: state?.reopensAt?.toISOString() ?? null };
  const source = opts.draft ? "draft" : live ? "live" : "default";
  const stamp = [source, live?.version ?? 0, maintenance.enabled ? 1 : 0, maintenance.message ?? "", visibleCampaigns.map((c) => c.id + (c.offer ? "o" : "")).join(","), opts.draft ? JSON.stringify(config).length : ""].join("|");
  return { stamp, version: live?.version ?? null, source, config, campaigns: visibleCampaigns, media, maintenance };
}

export const DRAFT_SECTIONS = ["screens", "theme", "behavior", "display", "playlist", "translations"] as const;
export type DraftSection = (typeof DRAFT_SECTIONS)[number];

/** Replaces one section of the draft; other sections (possibly edited by someone else) are kept. */
export async function saveDraftSection(db: Db, actor: Actor, section: DraftSection, value: unknown) {
  assertCan(actor, "kiosk.content");
  const { config } = await getDraft(db, actor.businessId);
  return saveDraft(db, actor, { ...config, [section]: value });
}
