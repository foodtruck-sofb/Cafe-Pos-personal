import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { randomToken } from "./crypto";
import { invalid } from "./errors";
import type { Actor } from "./actor";

/**
 * Local file storage for uploads (menu images, invoice/receipt attachments).
 * Files are stored under UPLOAD_DIR (default ./uploads) with random names; type is verified by
 * magic bytes, not the client's claimed MIME type. On serverless hosts the local disk is not
 * durable — configure a persistent volume or replace this module with object storage (see docs/DEPLOYMENT.md).
 */
export const UPLOAD_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR ?? path.join(process.cwd(), "uploads"));

const KINDS = {
  menu: { maxBytes: 2 * 1024 * 1024, types: ["png", "jpg", "webp"] as const, public: true },
  documents: { maxBytes: 8 * 1024 * 1024, types: ["png", "jpg", "webp", "pdf"] as const, public: false },
};

function sniff(buf: Uint8Array): "png" | "jpg" | "webp" | "pdf" | null {
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50) return "webp";
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) return "pdf";
  return null;
}

export async function saveUpload(actor: Actor, file: File, kind: keyof typeof KINDS) {
  const rules = KINDS[kind];
  if (!file || file.size === 0) throw invalid("Choose a file.");
  if (file.size > rules.maxBytes) throw invalid(`File is too large (max ${Math.round(rules.maxBytes / 1024 / 1024)} MB).`);
  const buf = new Uint8Array(await file.arrayBuffer());
  const type = sniff(buf);
  if (!type || !(rules.types as readonly string[]).includes(type)) throw invalid(`Unsupported file type. Allowed: ${rules.types.join(", ")}.`);
  const name = `${randomToken(16)}.${type}`;
  const dir = path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, kind, actor.businessId);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), buf);
  return { path: `/uploads/${kind}/${actor.businessId}/${name}`, public: rules.public };
}

/** Resolves an /uploads/... path to a file on disk, refusing traversal. */
export function resolveUpload(segments: string[]): { file: string; kind: string; businessId: string } | null {
  if (segments.length !== 3) return null;
  const [kind, businessId, name] = segments;
  if (!(kind in KINDS) || !/^[0-9a-f-]{36}$/.test(businessId) || !/^[A-Za-z0-9_-]{16,40}\.(png|jpg|webp|pdf)$/.test(name)) return null;
  const file = path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, kind, businessId, name);
  if (!file.startsWith(UPLOAD_DIR + path.sep)) return null;
  return { file, kind, businessId };
}

export function isPublicKind(kind: string) {
  return KINDS[kind as keyof typeof KINDS]?.public ?? false;
}
