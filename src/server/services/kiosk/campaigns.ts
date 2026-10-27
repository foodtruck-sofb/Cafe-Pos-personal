import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbOrTx } from "../../db/create";
import * as s from "../../db/schema";
import { assertCan, actorUserId, type Actor } from "../../actor";
import { audit } from "../../audit";
import { invalid, notFound } from "../../errors";
import { markMediaLive } from "./media";

export type CampaignRow = typeof s.kioskCampaigns.$inferSelect;
export type CampaignState = "draft" | "scheduled" | "live" | "expired" | "paused" | "archived";

export const CampaignInput = z
  .object({
    id: z.uuid().optional(),
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(300).nullish(),
    headline: z.string().trim().min(1).max(80),
    subheadline: z.string().trim().max(160).nullish(),
    ctaLabel: z.string().trim().max(30).nullish(),
    mediaId: z.uuid().nullish(),
    startsAt: z.coerce.date().nullish(),
    endsAt: z.coerce.date().nullish(),
    priority: z.number().int().min(0).max(100).default(0),
    position: z.enum(["welcome", "attract", "menu"]).default("attract"),
    productId: z.uuid().nullish(),
    categoryId: z.uuid().nullish(),
    couponId: z.uuid().nullish(),
    offerText: z.string().trim().max(80).nullish(),
    durationSeconds: z.number().int().min(3).max(60).default(8),
  })
  .refine((v) => !v.startsAt || !v.endsAt || v.endsAt > v.startsAt, { message: "End must be after start", path: ["endsAt"] })
  .refine((v) => !v.offerText || v.couponId, { message: "An offer needs a linked coupon so the discount is really applied", path: ["offerText"] });

/** Status shown in the admin. Scheduled/expired are derived from the dates of a published campaign. */
export function campaignState(c: Pick<CampaignRow, "status" | "startsAt" | "endsAt">, now: Date): CampaignState {
  if (c.status !== "published") return c.status;
  if (c.startsAt && c.startsAt > now) return "scheduled";
  if (c.endsAt && c.endsAt <= now) return "expired";
  return "live";
}

/** Deterministic order for overlapping campaigns: priority, then most recent start, then oldest first. */
export function compareCampaigns(a: CampaignRow, b: CampaignRow): number {
  return b.priority - a.priority || (b.startsAt?.getTime() ?? 0) - (a.startsAt?.getTime() ?? 0) || a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id);
}

export async function listCampaigns(db: DbOrTx, businessId: string) {
  return db.select().from(s.kioskCampaigns).where(and(eq(s.kioskCampaigns.businessId, businessId), ne(s.kioskCampaigns.status, "archived"))).orderBy(desc(s.kioskCampaigns.updatedAt));
}

async function assertRefs(db: DbOrTx, businessId: string, v: z.infer<typeof CampaignInput>) {
  if (v.mediaId) {
    const [m] = await db.select({ id: s.kioskMedia.id }).from(s.kioskMedia).where(and(eq(s.kioskMedia.id, v.mediaId), eq(s.kioskMedia.businessId, businessId)));
    if (!m) throw invalid("That image or video no longer exists.", { mediaId: ["Choose another file"] });
  }
  if (v.productId) {
    const [p] = await db.select({ id: s.products.id }).from(s.products).where(and(eq(s.products.id, v.productId), eq(s.products.businessId, businessId)));
    if (!p) throw invalid("Linked product not found.");
  }
  if (v.categoryId) {
    const [c] = await db.select({ id: s.categories.id }).from(s.categories).where(and(eq(s.categories.id, v.categoryId), eq(s.categories.businessId, businessId)));
    if (!c) throw invalid("Linked category not found.");
  }
  if (v.couponId) {
    const [c] = await db.select({ id: s.coupons.id }).from(s.coupons).where(and(eq(s.coupons.id, v.couponId), eq(s.coupons.businessId, businessId)));
    if (!c) throw invalid("Linked coupon not found.");
  }
}

export async function saveCampaign(db: Db, actor: Actor, raw: z.input<typeof CampaignInput>) {
  assertCan(actor, "kiosk.content");
  const v = CampaignInput.parse(raw);
  await assertRefs(db, actor.businessId, v);
  const values = {
    name: v.name,
    description: v.description ?? null,
    headline: v.headline,
    subheadline: v.subheadline ?? null,
    ctaLabel: v.ctaLabel ?? null,
    mediaId: v.mediaId ?? null,
    startsAt: v.startsAt ?? null,
    endsAt: v.endsAt ?? null,
    priority: v.priority,
    position: v.position,
    productId: v.productId ?? null,
    categoryId: v.categoryId ?? null,
    couponId: v.couponId ?? null,
    offerText: v.offerText ?? null,
    durationSeconds: v.durationSeconds,
    updatedAt: new Date(),
  };
  return db.transaction(async (tx) => {
    if (v.id) {
      const [before] = await tx.select().from(s.kioskCampaigns).where(and(eq(s.kioskCampaigns.id, v.id), eq(s.kioskCampaigns.businessId, actor.businessId)));
      if (!before) throw notFound("Campaign");
      const [row] = await tx.update(s.kioskCampaigns).set(values).where(eq(s.kioskCampaigns.id, v.id)).returning();
      // Editing live content counts as publishing it: only publishers may change a published campaign.
      if (before.status === "published") {
        assertCan(actor, "kiosk.publish");
        if (row.mediaId) await markMediaLive(tx, actor.businessId, [row.mediaId]);
      }
      await audit(tx, actor, { action: "kiosk.campaign.updated", entityType: "kiosk_campaign", entityId: row.id, summary: `Updated campaign ${row.name}` });
      return row;
    }
    const [row] = await tx
      .insert(s.kioskCampaigns)
      .values({ ...values, businessId: actor.businessId, status: "draft", createdBy: actorUserId(actor) })
      .returning();
    await audit(tx, actor, { action: "kiosk.campaign.created", entityType: "kiosk_campaign", entityId: row.id, summary: `Created campaign ${row.name}` });
    return row;
  });
}

export async function setCampaignStatus(db: Db, actor: Actor, campaignId: string, status: "draft" | "published" | "paused" | "archived") {
  assertCan(actor, status === "draft" ? "kiosk.content" : "kiosk.publish");
  return db.transaction(async (tx) => {
    const [c] = await tx.select().from(s.kioskCampaigns).where(and(eq(s.kioskCampaigns.id, campaignId), eq(s.kioskCampaigns.businessId, actor.businessId)));
    if (!c) throw notFound("Campaign");
    if (status === "published") {
      if (!c.headline.trim()) throw invalid("Add a headline before publishing.");
      if (c.position !== "menu" && !c.mediaId) throw invalid("Add an image or video before publishing a welcome or attract campaign.");
      if (c.mediaId) await markMediaLive(tx, actor.businessId, [c.mediaId]);
    }
    const [row] = await tx
      .update(s.kioskCampaigns)
      .set({ status, updatedAt: new Date(), ...(status === "published" ? { publishedAt: new Date(), publishedBy: actorUserId(actor) } : {}) })
      .where(eq(s.kioskCampaigns.id, campaignId))
      .returning();
    await audit(tx, actor, { action: `kiosk.campaign.${status}`, entityType: "kiosk_campaign", entityId: c.id, summary: `Campaign ${c.name}: ${c.status} → ${status}` });
    return row;
  });
}

export async function duplicateCampaign(db: Db, actor: Actor, campaignId: string) {
  assertCan(actor, "kiosk.content");
  const [c] = await db.select().from(s.kioskCampaigns).where(and(eq(s.kioskCampaigns.id, campaignId), eq(s.kioskCampaigns.businessId, actor.businessId)));
  if (!c) throw notFound("Campaign");
  // The copy starts as a draft: no id, status or publish stamps carried over.
  return saveCampaign(db, actor, {
    name: `${c.name} (copy)`.slice(0, 80),
    description: c.description,
    headline: c.headline,
    subheadline: c.subheadline,
    ctaLabel: c.ctaLabel,
    mediaId: c.mediaId,
    startsAt: c.startsAt,
    endsAt: c.endsAt,
    priority: c.priority,
    position: c.position,
    productId: c.productId,
    categoryId: c.categoryId,
    couponId: c.couponId,
    offerText: c.offerText,
    durationSeconds: c.durationSeconds,
  });
}

/** Moves expired published campaigns to archived. Safe to run any time. */
export async function archiveExpiredCampaigns(db: Db, actor: Actor, now = new Date()) {
  assertCan(actor, "kiosk.publish");
  const rows = await db.select().from(s.kioskCampaigns).where(and(eq(s.kioskCampaigns.businessId, actor.businessId), eq(s.kioskCampaigns.status, "published")));
  const expired = rows.filter((c) => campaignState(c, now) === "expired");
  for (const c of expired) await setCampaignStatus(db, actor, c.id, "archived");
  return expired.length;
}

export type LiveCampaign = {
  id: string;
  headline: string;
  subheadline: string | null;
  ctaLabel: string | null;
  mediaId: string | null;
  position: "welcome" | "attract" | "menu";
  productId: string | null;
  categoryId: string | null;
  durationSeconds: number;
  /** Present only when the linked coupon is redeemable on this channel right now. */
  offer: { text: string; code: string | null; endsAt: string | null } | null;
};

/** Campaigns a kiosk may show right now: published, inside their window, ordered deterministically. */
export async function liveCampaigns(db: DbOrTx, businessId: string, channelId: string, now = new Date()): Promise<LiveCampaign[]> {
  const rows = (await db.select().from(s.kioskCampaigns).where(and(eq(s.kioskCampaigns.businessId, businessId), eq(s.kioskCampaigns.status, "published"))).orderBy(asc(s.kioskCampaigns.createdAt)))
    .filter((c) => campaignState(c, now) === "live")
    .sort(compareCampaigns);
  const couponIds = [...new Set(rows.map((c) => c.couponId).filter((x): x is string => !!x))];
  const coupons = couponIds.length ? await db.select().from(s.coupons).where(inArray(s.coupons.id, couponIds)) : [];
  const redeemable = new Map(
    coupons
      .filter(
        (c) =>
          c.isActive &&
          (!c.startsAt || c.startsAt <= now) &&
          (!c.endsAt || c.endsAt > now) &&
          (!c.channelIds?.length || c.channelIds.includes(channelId)) &&
          (c.usageLimit === null || c.timesUsed < c.usageLimit),
      )
      .map((c) => [c.id, c]),
  );
  return rows.map((c) => {
    const coupon = c.couponId ? redeemable.get(c.couponId) : undefined;
    return {
      id: c.id,
      headline: c.headline,
      subheadline: c.subheadline,
      ctaLabel: c.ctaLabel,
      mediaId: c.mediaId,
      position: c.position,
      productId: c.productId,
      categoryId: c.categoryId,
      durationSeconds: c.durationSeconds,
      offer: coupon && c.offerText ? { text: c.offerText, code: coupon.isAutomatic ? null : coupon.code, endsAt: coupon.endsAt?.toISOString() ?? null } : null,
    };
  });
}
