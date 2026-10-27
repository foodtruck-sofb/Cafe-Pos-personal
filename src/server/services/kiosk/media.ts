import { and, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbOrTx } from "../../db/create";
import * as s from "../../db/schema";
import { assertCan, actorUserId, type Actor } from "../../actor";
import { audit } from "../../audit";
import { conflict, invalid, notFound } from "../../errors";
import { saveUpload, sniff, storeBytes, VIDEO_TYPES } from "../../uploads";
import { parseKioskConfig, referencedMediaIds } from "@/lib/kiosk-config";

export type MediaRow = typeof s.kioskMedia.$inferSelect;

/** Smallest sensible image for a full-screen kiosk slot; smaller images are refused rather than shown blurry. */
const MIN_IMAGE_EDGE = 320;
const MAX_IMAGE_EDGE = 8000;

async function imageInfo(bytes: Uint8Array): Promise<{ width: number; height: number; thumb: Uint8Array | null }> {
  // sharp ships with Next.js; import lazily so routes that never upload don't load it.
  const sharp = (await import("sharp")).default;
  const img = sharp(bytes, { failOn: "error" });
  const meta = await img.metadata();
  if (!meta.width || !meta.height) throw invalid("Couldn't read that image.");
  const thumb = await img.rotate().resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
  return { width: meta.width, height: meta.height, thumb: new Uint8Array(thumb) };
}

export async function uploadMedia(db: Db, actor: Actor, file: File, meta: { name?: string; folder?: string | null; replaceId?: string }) {
  assertCan(actor, "kiosk.content");
  let replacing: MediaRow | undefined;
  if (meta.replaceId) {
    [replacing] = await db.select().from(s.kioskMedia).where(and(eq(s.kioskMedia.id, meta.replaceId), eq(s.kioskMedia.businessId, actor.businessId)));
    if (!replacing) throw notFound("Media");
    // Replacing a published file changes what live kiosks show, so it needs publish rights.
    if (replacing.liveSince) assertCan(actor, "kiosk.publish");
  }
  // Validate the image before anything is written, so rejected uploads leave no files behind.
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const sniffed = sniff(head);
  let info: Awaited<ReturnType<typeof imageInfo>> | null = null;
  if (sniffed && !VIDEO_TYPES.has(sniffed) && file.size <= 8 * 1024 * 1024) {
    info = await imageInfo(new Uint8Array(await file.arrayBuffer())).catch(() => {
      throw invalid("That file isn't a valid image.");
    });
    if (Math.min(info.width, info.height) < MIN_IMAGE_EDGE) throw invalid(`Image is too small (${info.width}×${info.height}). Use at least ${MIN_IMAGE_EDGE}px on the short side.`);
    if (Math.max(info.width, info.height) > MAX_IMAGE_EDGE) throw invalid(`Image is too large (${info.width}×${info.height}). Keep it under ${MAX_IMAGE_EDGE}px.`);
  }
  if (replacing && (sniffed && VIDEO_TYPES.has(sniffed) ? "video" : "image") !== replacing.type) throw invalid(`Replace a ${replacing.type} with another ${replacing.type}.`);
  const saved = await saveUpload(actor, file, "kiosk");
  const width = info?.width ?? null;
  const height = info?.height ?? null;
  const thumbPath = info?.thumb ? (await storeBytes(actor.businessId, "kiosk", info.thumb, "webp")).path : null;
  const name = (meta.name?.trim() || file.name || "Untitled").replace(/\.[a-z0-9]+$/i, "").slice(0, 80);
  return db.transaction(async (tx) => {
    if (replacing) {
      const [row] = await tx
        .update(s.kioskMedia)
        .set({ path: saved.path, thumbPath, mime: saved.type === "jpg" ? "image/jpeg" : VIDEO_TYPES.has(saved.type) ? `video/${saved.type}` : `image/${saved.type}`, sizeBytes: file.size, width, height, liveSince: replacing.liveSince ? new Date() : null })
        .where(eq(s.kioskMedia.id, replacing.id))
        .returning();
      await audit(tx, actor, { action: "kiosk.media.replaced", entityType: "kiosk_media", entityId: row.id, summary: `Replaced file for ${row.name}${replacing.liveSince ? " (live)" : ""}` });
      return row;
    }
    const [row] = await tx
      .insert(s.kioskMedia)
      .values({
        businessId: actor.businessId,
        type: VIDEO_TYPES.has(saved.type) ? "video" : "image",
        path: saved.path,
        thumbPath,
        mime: saved.type === "jpg" ? "image/jpeg" : VIDEO_TYPES.has(saved.type) ? `video/${saved.type}` : `image/${saved.type}`,
        sizeBytes: file.size,
        width,
        height,
        name,
        folder: meta.folder?.trim() || null,
        createdBy: actorUserId(actor),
      })
      .returning();
    await audit(tx, actor, { action: "kiosk.media.uploaded", entityType: "kiosk_media", entityId: row.id, summary: `Uploaded ${row.type} ${row.name}` });
    return row;
  });
}

export const MediaUpdateInput = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300).nullish(),
  tags: z.array(z.string().trim().toLowerCase().min(1).max(24)).max(12).default([]),
  folder: z.string().trim().max(40).nullish(),
});

export async function updateMedia(db: Db, actor: Actor, raw: z.input<typeof MediaUpdateInput>) {
  assertCan(actor, "kiosk.content");
  const v = MediaUpdateInput.parse(raw);
  const [row] = await db
    .update(s.kioskMedia)
    .set({ name: v.name, description: v.description ?? null, tags: [...new Set(v.tags)], folder: v.folder || null })
    .where(and(eq(s.kioskMedia.id, v.id), eq(s.kioskMedia.businessId, actor.businessId)))
    .returning();
  if (!row) throw notFound("Media");
  return row;
}

export async function listMedia(db: DbOrTx, businessId: string, f: { q?: string; type?: "image" | "video"; folder?: string } = {}) {
  const q = f.q?.trim();
  return db
    .select()
    .from(s.kioskMedia)
    .where(
      and(
        eq(s.kioskMedia.businessId, businessId),
        f.type ? eq(s.kioskMedia.type, f.type) : undefined,
        f.folder ? eq(s.kioskMedia.folder, f.folder) : undefined,
        q ? or(ilike(s.kioskMedia.name, `%${q}%`), sql`${q.toLowerCase()} = any(${s.kioskMedia.tags})`) : undefined,
      ),
    )
    .orderBy(desc(s.kioskMedia.createdAt))
    .limit(300);
}

export type MediaUsage = { where: string }[];

/** Everywhere a media item is referenced: draft, live version, campaigns. */
export async function mediaUsage(db: DbOrTx, businessId: string, mediaId: string): Promise<MediaUsage> {
  const out: MediaUsage = [];
  const [draft] = await db.select({ config: s.kioskDrafts.config }).from(s.kioskDrafts).where(eq(s.kioskDrafts.businessId, businessId));
  if (draft && referencedMediaIds(parseKioskConfig(draft.config)).includes(mediaId)) out.push({ where: "Draft kiosk content" });
  const [live] = await db
    .select({ config: s.kioskVersions.config, version: s.kioskVersions.version })
    .from(s.kioskState)
    .innerJoin(s.kioskVersions, eq(s.kioskVersions.id, s.kioskState.liveVersionId))
    .where(eq(s.kioskState.businessId, businessId));
  if (live && referencedMediaIds(parseKioskConfig(live.config)).includes(mediaId)) out.push({ where: `Live kiosk content (v${live.version})` });
  const campaigns = await db
    .select({ name: s.kioskCampaigns.name, status: s.kioskCampaigns.status })
    .from(s.kioskCampaigns)
    .where(and(eq(s.kioskCampaigns.businessId, businessId), eq(s.kioskCampaigns.mediaId, mediaId)));
  for (const c of campaigns) out.push({ where: `Campaign “${c.name}” (${c.status})` });
  return out;
}

/** Deletes metadata only when nothing references the file. Files stay in storage (published versions may point at them). */
export async function deleteMedia(db: Db, actor: Actor, mediaId: string) {
  assertCan(actor, "kiosk.content");
  const [row] = await db.select().from(s.kioskMedia).where(and(eq(s.kioskMedia.id, mediaId), eq(s.kioskMedia.businessId, actor.businessId)));
  if (!row) throw notFound("Media");
  const used = await mediaUsage(db, actor.businessId, mediaId);
  if (used.length) throw conflict(`Still used in: ${used.map((u) => u.where).join(", ")}. Remove it there first.`);
  const versions = await db.select({ config: s.kioskVersions.config }).from(s.kioskVersions).where(eq(s.kioskVersions.businessId, actor.businessId));
  if (versions.some((v) => referencedMediaIds(parseKioskConfig(v.config)).includes(mediaId))) {
    throw conflict("An older published version uses this file, so rollback could need it. Keep it, or rename and move it to an archive folder.");
  }
  await db.transaction(async (tx) => {
    await tx.delete(s.kioskMedia).where(eq(s.kioskMedia.id, mediaId));
    await audit(tx, actor, { action: "kiosk.media.deleted", entityType: "kiosk_media", entityId: mediaId, summary: `Deleted ${row.type} ${row.name}` });
  });
}

/** Publishing makes referenced files viewable without sign-in. */
export async function markMediaLive(tx: DbOrTx, businessId: string, ids: string[]) {
  if (!ids.length) return;
  await tx
    .update(s.kioskMedia)
    .set({ liveSince: new Date() })
    .where(and(eq(s.kioskMedia.businessId, businessId), inArray(s.kioskMedia.id, ids), isNull(s.kioskMedia.liveSince)));
}

/** True when a stored file path may be served publicly (used by the uploads route). */
export async function isLiveMediaPath(db: DbOrTx, path: string): Promise<boolean> {
  const [row] = await db
    .select({ id: s.kioskMedia.id })
    .from(s.kioskMedia)
    .where(and(or(eq(s.kioskMedia.path, path), eq(s.kioskMedia.thumbPath, path)), sql`${s.kioskMedia.liveSince} is not null`))
    .limit(1);
  return !!row;
}

export type MediaRef = { id: string; type: "image" | "video"; url: string; thumb: string | null; width: number | null; height: number | null; name: string };

export async function mediaRefs(db: DbOrTx, businessId: string, ids: string[]): Promise<Record<string, MediaRef>> {
  if (!ids.length) return {};
  const rows = await db.select().from(s.kioskMedia).where(and(eq(s.kioskMedia.businessId, businessId), inArray(s.kioskMedia.id, ids)));
  return Object.fromEntries(rows.map((r) => [r.id, { id: r.id, type: r.type, url: r.path, thumb: r.thumbPath, width: r.width, height: r.height, name: r.name }]));
}
