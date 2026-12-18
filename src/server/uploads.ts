import "server-only";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomToken } from "./crypto";
import { invalid } from "./errors";
import type { Actor } from "./actor";

/**
 * Storage adapter for uploads (menu images, invoice/receipt attachments).
 * By default, files are stored on local disk under UPLOAD_DIR (falling back to os.tmpdir()/uploads
 * on read-only serverless filesystems such as Vercel when UPLOAD_DIR is not set).
 * The S3 driver sends UNSIGNED requests (no SigV4), so it only works with a bucket that allows anonymous
 * read/write — and anyone can then read and overwrite the files. It refuses to run unless
 * S3_UNSIGNED_PUBLIC_BUCKET=1 acknowledges that. Persistent disk (UPLOAD_DIR on a volume) is the supported option.
 */
const defaultUploadDir =
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
    ? path.join(os.tmpdir(), "uploads")
    : path.join(process.cwd(), "uploads");
export const UPLOAD_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR ?? defaultUploadDir);

export type StorageDriver = "local" | "s3";

/** Throws when S3 is configured without the unsigned/public-bucket opt-in (checked on every upload read/write). */
export function getStorageDriver(): StorageDriver {
  if (!process.env.S3_BUCKET) return "local";
  if (process.env.S3_UNSIGNED_PUBLIC_BUCKET !== "1") {
    throw new Error(
      "S3_BUCKET is set, but the S3 upload driver sends unsigned requests and only works with a public (anonymous read/write) bucket. " +
        "Set S3_UNSIGNED_PUBLIC_BUCKET=1 to accept that, or unset S3_BUCKET and use persistent disk storage (UPLOAD_DIR on a mounted volume), which is the supported option.",
    );
  }
  return "s3";
}

const KINDS = {
  menu: { maxBytes: 2 * 1024 * 1024, types: ["png", "jpg", "webp"] as const, public: true },
  documents: { maxBytes: 8 * 1024 * 1024, types: ["png", "jpg", "webp", "pdf"] as const, public: false },
  /** Kiosk Studio media. Served only to kiosk editors until published content references it (see the uploads route). */
  kiosk: { maxBytes: 25 * 1024 * 1024, types: ["png", "jpg", "webp", "mp4", "webm"] as const, public: false },
};

/** Per-type cap inside a kind (images stay small enough for kiosk hardware). */
const IMAGE_MAX_BYTES = 8 * 1024 * 1024;
export type UploadType = "png" | "jpg" | "webp" | "gif" | "pdf" | "mp4" | "webm";
export const VIDEO_TYPES = new Set<UploadType>(["mp4", "webm"]);

export function sniff(buf: Uint8Array): UploadType | null {
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return "gif";
  if (buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50) return "webp";
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) return "pdf";
  // ISO base media ("....ftyp") — MP4 family; EBML header — WebM.
  if (buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) return "mp4";
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return "webm";
  return null;
}

export async function saveUpload(actor: Actor, file: File, kind: keyof typeof KINDS) {
  const rules = KINDS[kind];
  if (!file || file.size === 0) throw invalid("Choose a file.");
  if (file.size > rules.maxBytes) throw invalid(`File is too large (max ${Math.round(rules.maxBytes / 1024 / 1024)} MB).`);
  const buf = new Uint8Array(await file.arrayBuffer());
  const type = sniff(buf);
  if (!type || !(rules.types as readonly string[]).includes(type)) throw invalid(`Unsupported file type. Allowed: ${rules.types.join(", ")}.`);
  if (!VIDEO_TYPES.has(type) && buf.byteLength > IMAGE_MAX_BYTES) throw invalid("Images must be 8 MB or smaller.");
  return { ...(await storeBytes(actor.businessId, kind, buf, type)), type };
}

/** Writes already-validated bytes. Used directly for generated files such as thumbnails. */
export async function storeBytes(businessId: string, kind: keyof typeof KINDS, buf: Uint8Array, type: UploadType) {
  const rules = KINDS[kind];
  const name = `${randomToken(16)}.${type}`;
  const relativeKey = `${kind}/${businessId}/${name}`;

  if (getStorageDriver() === "s3") {
    await putS3Object(relativeKey, buf, getContentType(type));
    if (rules.public && process.env.S3_PUBLIC_URL_PREFIX) {
      const prefix = process.env.S3_PUBLIC_URL_PREFIX.replace(/\/$/, "");
      return { path: `${prefix}/${relativeKey}`, public: true };
    }
  } else {
    const dir = path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, kind, businessId);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(/*turbopackIgnore: true*/ dir, name), buf);
  }

  return { path: `/uploads/${relativeKey}`, public: rules.public };
}

/** Resolves an /uploads/... path to a file on disk or object storage key, refusing traversal. */
export function resolveUpload(segments: string[]): { file: string; kind: string; businessId: string; name: string; key: string } | null {
  if (segments.length !== 3) return null;
  const [kind, businessId, name] = segments;
  if (!(kind in KINDS) || !/^[0-9a-f-]{36}$/.test(businessId) || !/^[A-Za-z0-9_-]{16,40}\.(png|jpg|webp|pdf|mp4|webm)$/.test(name)) return null;
  const file = path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, kind, businessId, name);
  if (!file.startsWith(UPLOAD_DIR + path.sep)) return null;
  const key = `${kind}/${businessId}/${name}`;
  return { file, kind, businessId, name, key };
}

export async function readUploadData(resolved: { file: string; key: string }): Promise<Uint8Array | null> {
  if (getStorageDriver() === "s3") {
    return getS3Object(resolved.key);
  }
  try {
    const data = await fs.readFile(resolved.file);
    return new Uint8Array(data);
  } catch {
    return null;
  }
}

export function isPublicKind(kind: string) {
  return KINDS[kind as keyof typeof KINDS]?.public ?? false;
}

function getContentType(ext: string): string {
  const map: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    webp: "image/webp",
    pdf: "application/pdf",
    mp4: "video/mp4",
    webm: "video/webm",
  };
  return map[ext] || "application/octet-stream";
}

async function putS3Object(key: string, data: Uint8Array, contentType: string): Promise<void> {
  const bucket = process.env.S3_BUCKET!;
  const region = process.env.S3_REGION || "us-east-1";
  const endpoint = process.env.S3_ENDPOINT || `https://${bucket}.s3.${region}.amazonaws.com`;
  const url = `${endpoint.replace(/\/$/, "")}/${bucket}/${key}`;

  const res = await fetch(url, {
    method: "PUT",
    headers: {
      "Content-Type": contentType,
      "x-amz-content-sha256": "UNSIGNED-PAYLOAD",
    },
    body: Buffer.from(data),
  });
  if (!res.ok && res.status !== 200 && res.status !== 201) {
    throw new Error(`S3 upload failed with status ${res.status}: ${await res.text().catch(() => "")}`);
  }
}

async function getS3Object(key: string): Promise<Uint8Array | null> {
  const bucket = process.env.S3_BUCKET!;
  const region = process.env.S3_REGION || "us-east-1";
  const endpoint = process.env.S3_ENDPOINT || `https://${bucket}.s3.${region}.amazonaws.com`;
  const url = `${endpoint.replace(/\/$/, "")}/${bucket}/${key}`;

  const res = await fetch(url);
  if (!res.ok) return null;
  const ab = await res.arrayBuffer();
  return new Uint8Array(ab);
}
