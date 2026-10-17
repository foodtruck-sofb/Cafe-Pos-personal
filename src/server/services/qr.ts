import { and, eq } from "drizzle-orm";
import QRCode from "qrcode";
import { z } from "zod";
import type { Db } from "../db/create";
import * as s from "../db/schema";
import { actorUserId, assertCan, type Actor } from "../actor";
import { audit } from "../audit";
import { randomSlug } from "../crypto";
import { notFound } from "../errors";
import { appUrl } from "../email";
import { getChannelByCode } from "./business";

export const QrInput = z.object({
  label: z.string().trim().min(2).max(80),
  purpose: z.enum(["truck", "counter", "location", "event", "pickup"]),
  truckId: z.uuid().nullish(),
  locationId: z.uuid().nullish(),
  eventId: z.uuid().nullish(),
});

export async function createQrCode(db: Db, actor: Actor, raw: z.input<typeof QrInput>) {
  assertCan(actor, "devices.manage");
  const input = QrInput.parse(raw);
  const channel = await getChannelByCode(db, actor.businessId, "qr");
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(s.qrCodes)
      .values({
        businessId: actor.businessId,
        slug: randomSlug(10),
        label: input.label,
        purpose: input.purpose,
        channelId: channel.id,
        truckId: input.truckId ?? null,
        locationId: input.locationId ?? null,
        eventId: input.eventId ?? null,
        createdBy: actorUserId(actor),
      })
      .returning();
    await audit(tx, actor, { action: "qr.created", entityType: "qr_code", entityId: row.id, summary: row.label });
    return row;
  });
}

export async function revokeQrCode(db: Db, actor: Actor, id: string, replace: boolean) {
  assertCan(actor, "devices.manage");
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(s.qrCodes)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(and(eq(s.qrCodes.id, id), eq(s.qrCodes.businessId, actor.businessId)))
      .returning();
    if (!row) throw notFound("QR code");
    let replacement: typeof row | null = null;
    if (replace) {
      [replacement] = await tx
        .insert(s.qrCodes)
        .values({ ...row, id: undefined, slug: randomSlug(10), status: "active", scans: 0, revokedAt: null, createdAt: new Date(), createdBy: actorUserId(actor), replacedById: null })
        .returning();
      await tx.update(s.qrCodes).set({ replacedById: replacement.id }).where(eq(s.qrCodes.id, row.id));
    }
    await audit(tx, actor, { action: replace ? "qr.replaced" : "qr.revoked", entityType: "qr_code", entityId: row.id, summary: row.label });
    return replacement;
  });
}

export function qrUrl(slug: string) {
  return appUrl(`/q/${slug}`);
}

export async function qrDataUrl(slug: string) {
  return QRCode.toDataURL(qrUrl(slug), { margin: 1, width: 512, errorCorrectionLevel: "M", color: { dark: "#0f2a20", light: "#ffffff" } });
}
