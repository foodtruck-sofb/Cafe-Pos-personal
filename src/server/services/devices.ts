import { and, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { assertCan, type Actor, type DeviceActor } from "../actor";
import { audit } from "../audit";
import { randomDigits, randomToken, sha256 } from "../crypto";
import { enforceRateLimit } from "../rate-limit";
import { invalid, notFound } from "../errors";

export const DEVICE_COOKIE = "ft_device";
const PAIRING_MINUTES = 15;

export const DeviceInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2).max(60),
  type: z.enum(["pos", "kiosk", "kds", "printer"]),
  truckId: z.uuid().nullish(),
  locationId: z.uuid().nullish(),
  channelId: z.uuid().nullish(),
  idleTimeoutSeconds: z.number().int().min(20).max(900).default(90),
  maxItemsPerOrder: z.number().int().min(1).max(60).default(20),
  paymentMethods: z.array(z.enum(["pay_at_counter", "online"])).min(1).default(["pay_at_counter"]),
  pickupInstructions: z.string().trim().max(300).nullish(),
  welcomeMessage: z.string().trim().max(120).nullish(),
  largeText: z.boolean().default(false),
  highContrast: z.boolean().default(false),
  kdsStation: z.string().trim().max(40).nullish(),
  printerConnection: z.enum(["browser", "network_bridge", "none"]).default("browser"),
  printerAddress: z.string().trim().max(200).nullish(),
  paperWidthMm: z.number().int().min(40).max(120).default(80),
});

export async function saveDevice(db: Db, actor: Actor, raw: z.input<typeof DeviceInput>) {
  assertCan(actor, "devices.manage");
  const input = DeviceInput.parse(raw);
  return db.transaction(async (tx) => {
    const values = {
      name: input.name,
      type: input.type,
      truckId: input.truckId ?? null,
      locationId: input.locationId ?? null,
      channelId: input.channelId ?? null,
      idleTimeoutSeconds: input.idleTimeoutSeconds,
      maxItemsPerOrder: input.maxItemsPerOrder,
      paymentMethods: input.paymentMethods,
      pickupInstructions: input.pickupInstructions ?? null,
      welcomeMessage: input.welcomeMessage ?? null,
      largeText: input.largeText,
      highContrast: input.highContrast,
      kdsStation: input.kdsStation ?? null,
      printerConnection: input.printerConnection,
      printerAddress: input.printerAddress ?? null,
      paperWidthMm: input.paperWidthMm,
    };
    if (input.id) {
      const [row] = await tx.update(s.devices).set(values).where(and(eq(s.devices.id, input.id), eq(s.devices.businessId, actor.businessId))).returning();
      if (!row) throw notFound("Device");
      await audit(tx, actor, { action: "device.updated", entityType: "device", entityId: row.id, summary: row.name, after: values });
      return row;
    }
    const [row] = await tx.insert(s.devices).values({ ...values, businessId: actor.businessId, status: input.type === "printer" ? "active" : "pending" }).returning();
    await audit(tx, actor, { action: "device.created", entityType: "device", entityId: row.id, summary: `${row.type}: ${row.name}` });
    return row;
  });
}

/** Issues a short-lived one-time pairing code (shown once to the owner, typed on the device). */
export async function issuePairingCode(db: Db, actor: Actor, deviceId: string) {
  assertCan(actor, "devices.manage");
  const code = randomDigits(8);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(s.devices)
      .set({ pairingCodeHash: sha256(code), pairingExpiresAt: new Date(Date.now() + PAIRING_MINUTES * 60_000) })
      .where(and(eq(s.devices.id, deviceId), eq(s.devices.businessId, actor.businessId), sql`${s.devices.status} <> 'revoked'`))
      .returning();
    if (!row) throw notFound("Device");
    await audit(tx, actor, { action: "device.pairing_code_issued", entityType: "device", entityId: row.id, summary: row.name });
    return { code, expiresInMinutes: PAIRING_MINUTES };
  });
}

/** Device enters the pairing code; receives a long random token (stored hashed). Rate-limited per IP. */
export async function pairDevice(db: Db, input: { code: string; ip: string | null }) {
  await enforceRateLimit(db, `pair:${input.ip ?? "unknown"}`, 10, 15 * 60, "Too many pairing attempts. Wait 15 minutes.");
  const code = input.code.replace(/\D/g, "");
  if (code.length !== 8) throw invalid("Enter the 8-digit pairing code.");
  return db.transaction(async (tx) => {
    const [device] = await tx
      .select()
      .from(s.devices)
      .where(and(eq(s.devices.pairingCodeHash, sha256(code)), gt(s.devices.pairingExpiresAt, new Date()), sql`${s.devices.status} <> 'revoked'`))
      .for("update");
    if (!device) throw invalid("That code is invalid or expired. Ask the owner for a new one.");
    const token = randomToken(32);
    await tx
      .update(s.devices)
      .set({ tokenHash: sha256(token), pairingCodeHash: null, pairingExpiresAt: null, status: "active", lastSeenAt: new Date() })
      .where(eq(s.devices.id, device.id));
    await tx.insert(s.auditLogs).values({ businessId: device.businessId, actorType: "device", actorId: device.id, actorName: device.name, action: "device.paired", entityType: "device", entityId: device.id, ip: input.ip });
    return { token, device: { id: device.id, type: device.type, name: device.name } };
  });
}

export async function setDeviceStatus(db: Db, actor: Actor, deviceId: string, status: "active" | "disabled" | "revoked") {
  assertCan(actor, "devices.manage");
  return db.transaction(async (tx) => {
    const patch: Partial<typeof s.devices.$inferInsert> = { status };
    if (status === "revoked") Object.assign(patch, { tokenHash: null, pairingCodeHash: null, pairingExpiresAt: null });
    const [row] = await tx.update(s.devices).set(patch).where(and(eq(s.devices.id, deviceId), eq(s.devices.businessId, actor.businessId))).returning();
    if (!row) throw notFound("Device");
    await audit(tx, actor, { action: `device.${status}`, entityType: "device", entityId: row.id, summary: row.name });
    return row;
  });
}

export type DeviceRecord = typeof s.devices.$inferSelect;

/** Resolves a device token to an active device. Revoked/disabled devices are rejected immediately. */
export async function deviceFromToken(db: DbOrTx, token: string | undefined | null): Promise<{ actor: DeviceActor; device: DeviceRecord } | null> {
  if (!token || token.length > 200) return null;
  const [device] = await db.select().from(s.devices).where(eq(s.devices.tokenHash, sha256(token))).limit(1);
  if (!device || device.status !== "active") return null;
  if (!device.lastSeenAt || Date.now() - device.lastSeenAt.getTime() > 60_000) {
    await db.update(s.devices).set({ lastSeenAt: new Date() }).where(eq(s.devices.id, device.id));
  }
  return { actor: { kind: "device", deviceId: device.id, businessId: device.businessId, name: device.name, deviceType: device.type }, device };
}

export async function reportDeviceError(db: DbOrTx, deviceId: string, message: string) {
  await db.update(s.devices).set({ lastError: message.slice(0, 500), lastErrorAt: new Date() }).where(eq(s.devices.id, deviceId));
}
