import "server-only";
import { eq } from "drizzle-orm";
import { db } from "./db/client";
import * as s from "./db/schema";
import { getDevice } from "./auth/device-context";
import { getActor } from "./auth/context";
import { getChannelByCode } from "./services/business";

export type KioskContext = {
  businessId: string;
  channelId: string;
  locationId: string | null;
  device: typeof s.devices.$inferSelect | null;
  /** True for a signed-in editor viewing the draft in Kiosk Studio. Never true for a paired kiosk. */
  draft: boolean;
};

/**
 * Who is looking at the kiosk: a paired kiosk device (live content), or a signed-in user previewing it.
 * Draft preview needs Kiosk Studio access; a plain preview needs devices.manage or Kiosk Studio access.
 */
export async function resolveKioskContext(opts: { wantDraft?: boolean } = {}): Promise<KioskContext | null> {
  const dev = await getDevice();
  if (dev && dev.device.type === "kiosk") {
    const channelId = dev.device.channelId ?? (await getChannelByCode(db, dev.actor.businessId, "kiosk")).id;
    // Heartbeat for "last sync" in Kiosk Studio. Cheap single-row update.
    await db.update(s.devices).set({ lastSeenAt: new Date() }).where(eq(s.devices.id, dev.device.id));
    return { businessId: dev.actor.businessId, channelId, locationId: dev.device.locationId, device: dev.device, draft: false };
  }
  const user = await getActor();
  if (!user) return null;
  const editor = user.isOwner || user.permissions.has("kiosk.content") || user.permissions.has("kiosk.publish");
  if (!editor && !user.permissions.has("devices.manage")) return null;
  const channelId = (await getChannelByCode(db, user.businessId, "kiosk")).id;
  return { businessId: user.businessId, channelId, locationId: null, device: null, draft: !!opts.wantDraft && editor };
}
