import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import sharp from "sharp";
import type { Db, DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { assertCan, can, type Actor } from "../actor";
import { audit } from "../audit";
import { invalid, notFound } from "../errors";
import { sniff } from "../uploads";

export type AssetCategory = "product" | "category" | "banner" | "brand" | "general";

export type MediaAssetSummary = {
  id: string;
  url: string;
  filename: string;
  altText: string;
  category: AssetCategory;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  createdAt: string;
};

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["png", "jpg", "webp", "gif", "mp4", "webm"]);
const MIME_MAP: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  webm: "video/webm",
};

function toSummary(row: {
  id: string;
  filename: string;
  altText: string;
  category: AssetCategory;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  createdAt: Date;
}): MediaAssetSummary {
  return {
    id: row.id,
    url: `/api/media/${row.id}`,
    filename: row.filename,
    altText: row.altText,
    category: row.category,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    width: row.width,
    height: row.height,
    createdAt: row.createdAt.toISOString(),
  };
}

async function processImageFile(file: File) {
  if (!file || file.size === 0) throw invalid("Choose an image file.");
  if (file.size > MAX_IMAGE_BYTES) throw invalid("Image must be 4 MB or smaller.");
  const raw = new Uint8Array(await file.arrayBuffer());
  const detected = sniff(raw);
  if (!detected || !ALLOWED_TYPES.has(detected)) {
    throw invalid("Unsupported format. Allowed: PNG, JPG, WebP, GIF, MP4, WebM.");
  }
  let width: number | null = null;
  let height: number | null = null;
  if (detected === "png" || detected === "jpg" || detected === "webp" || detected === "gif") {
    try {
      const meta = await sharp(raw).metadata();
      width = meta.width ?? null;
      height = meta.height ?? null;
    } catch {
      throw invalid("Invalid or corrupted image file.");
    }
  }
  return {
    mimeType: MIME_MAP[detected],
    sizeBytes: raw.byteLength,
    dataBase64: Buffer.from(raw).toString("base64"),
    width,
    height,
  };
}

export async function listMediaAssets(db: DbOrTx, businessId: string, category?: AssetCategory): Promise<MediaAssetSummary[]> {
  const rows = await db
    .select({
      id: s.mediaAssets.id,
      filename: s.mediaAssets.filename,
      altText: s.mediaAssets.altText,
      category: s.mediaAssets.category,
      mimeType: s.mediaAssets.mimeType,
      sizeBytes: s.mediaAssets.sizeBytes,
      width: s.mediaAssets.width,
      height: s.mediaAssets.height,
      createdAt: s.mediaAssets.createdAt,
    })
    .from(s.mediaAssets)
    .where(and(eq(s.mediaAssets.businessId, businessId), category ? eq(s.mediaAssets.category, category) : undefined))
    .orderBy(desc(s.mediaAssets.createdAt));
  return rows.map(toSummary);
}

export async function getMediaAssetBinary(db: DbOrTx, id: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const [row] = await db
    .select({
      id: s.mediaAssets.id,
      mimeType: s.mediaAssets.mimeType,
      sizeBytes: s.mediaAssets.sizeBytes,
      dataBase64: s.mediaAssets.dataBase64,
      filename: s.mediaAssets.filename,
    })
    .from(s.mediaAssets)
    .where(eq(s.mediaAssets.id, id))
    .limit(1);
  if (!row) return null;
  return {
    ...row,
    bytes: Buffer.from(row.dataBase64, "base64"),
  };
}

export async function uploadMediaAsset(
  db: Db,
  actor: Actor,
  file: File,
  opts: { category?: AssetCategory; altText?: string } = {},
): Promise<MediaAssetSummary> {
  if (!can(actor, "website.manage") && !can(actor, "menu.manage")) {
    assertCan(actor, "website.manage");
  }
  const processed = await processImageFile(file);
  const filename = (file.name || "asset.webp").replace(/[^\w.\- ]+/g, "_").slice(0, 120);
  const category = opts.category ?? "general";
  const altText = (opts.altText ?? "").trim().slice(0, 200);

  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(s.mediaAssets)
      .values({
        businessId: actor.businessId,
        filename,
        altText,
        category,
        mimeType: processed.mimeType,
        sizeBytes: processed.sizeBytes,
        dataBase64: processed.dataBase64,
        width: processed.width,
        height: processed.height,
        createdBy: actor.kind === "user" ? actor.userId : null,
      })
      .returning();

    await audit(tx, actor, {
      action: "media.asset.uploaded",
      entityType: "media_asset",
      entityId: created.id,
      summary: `Uploaded media asset "${filename}" (${category})`,
    });

    return toSummary(created);
  });
}

export async function replaceMediaAsset(
  db: Db,
  actor: Actor,
  id: string,
  file: File,
  opts: { altText?: string } = {},
): Promise<MediaAssetSummary> {
  if (!can(actor, "website.manage") && !can(actor, "menu.manage")) {
    assertCan(actor, "website.manage");
  }
  const processed = await processImageFile(file);
  const filename = (file.name || "asset.webp").replace(/[^\w.\- ]+/g, "_").slice(0, 120);

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.mediaAssets)
      .where(and(eq(s.mediaAssets.id, id), eq(s.mediaAssets.businessId, actor.businessId)));
    if (!existing) throw notFound("Media asset");

    const [updated] = await tx
      .update(s.mediaAssets)
      .set({
        filename,
        altText: opts.altText !== undefined ? opts.altText.trim().slice(0, 200) : existing.altText,
        mimeType: processed.mimeType,
        sizeBytes: processed.sizeBytes,
        dataBase64: processed.dataBase64,
        width: processed.width,
        height: processed.height,
      })
      .where(eq(s.mediaAssets.id, id))
      .returning();

    await audit(tx, actor, {
      action: "media.asset.replaced",
      entityType: "media_asset",
      entityId: id,
      summary: `Replaced media asset "${filename}"`,
    });

    return toSummary(updated);
  });
}

export async function updateMediaAssetMeta(
  db: Db,
  actor: Actor,
  id: string,
  input: { altText?: string; category?: AssetCategory },
): Promise<MediaAssetSummary> {
  if (!can(actor, "website.manage") && !can(actor, "menu.manage")) {
    assertCan(actor, "website.manage");
  }
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(s.mediaAssets)
      .where(and(eq(s.mediaAssets.id, id), eq(s.mediaAssets.businessId, actor.businessId)));
    if (!existing) throw notFound("Media asset");

    const [updated] = await tx
      .update(s.mediaAssets)
      .set({
        altText: input.altText !== undefined ? input.altText.trim().slice(0, 200) : existing.altText,
        category: input.category ?? existing.category,
      })
      .where(eq(s.mediaAssets.id, id))
      .returning();

    return toSummary(updated);
  });
}

export async function deleteMediaAsset(db: Db, actor: Actor, id: string): Promise<void> {
  if (!can(actor, "website.manage") && !can(actor, "menu.manage")) {
    assertCan(actor, "website.manage");
  }
  const url = `/api/media/${id}`;
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: s.mediaAssets.id, filename: s.mediaAssets.filename })
      .from(s.mediaAssets)
      .where(and(eq(s.mediaAssets.id, id), eq(s.mediaAssets.businessId, actor.businessId)));
    if (!existing) throw notFound("Media asset");

    const [usedProduct] = await tx
      .select({ name: s.products.name })
      .from(s.products)
      .where(
        and(
          eq(s.products.businessId, actor.businessId),
          sql`(${s.products.imageUrl} = ${url} OR ${url} = ANY(${s.products.imageUrls}))`,
        ),
      )
      .limit(1);
    if (usedProduct) {
      throw invalid(`Cannot delete "${existing.filename}" because it is assigned to product "${usedProduct.name}".`);
    }

    const [usedCategory] = await tx
      .select({ name: s.categories.name })
      .from(s.categories)
      .where(and(eq(s.categories.businessId, actor.businessId), eq(s.categories.imageUrl, url)))
      .limit(1);
    if (usedCategory) {
      throw invalid(`Cannot delete "${existing.filename}" because it is assigned to category "${usedCategory.name}".`);
    }

    const [site] = await tx
      .select({ config: s.websiteConfig.config })
      .from(s.websiteConfig)
      .where(eq(s.websiteConfig.businessId, actor.businessId))
      .limit(1);
    if (site && JSON.stringify(site.config).includes(url)) {
      throw invalid(`Cannot delete "${existing.filename}" because it is used in Website Studio branding or banners.`);
    }

    await tx.delete(s.mediaAssets).where(eq(s.mediaAssets.id, id));
    await audit(tx, actor, {
      action: "media.asset.deleted",
      entityType: "media_asset",
      entityId: id,
      summary: `Deleted media asset "${existing.filename}"`,
    });
  });
}
