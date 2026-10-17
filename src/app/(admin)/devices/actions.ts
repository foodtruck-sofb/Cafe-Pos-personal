"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import { DeviceInput, issuePairingCode, saveDevice, setDeviceStatus } from "@/server/services/devices";
import { createQrCode, QrInput, revokeQrCode } from "@/server/services/qr";

export const saveDeviceAction = action({ schema: DeviceInput, permission: "devices.manage" }, async (i, actor) => {
  const d = await saveDevice(db, actor, i);
  return { id: d.id };
});

export const pairingCodeAction = action({ schema: z.object({ deviceId: z.uuid() }), permission: "devices.manage" }, async (i, actor) => issuePairingCode(db, actor, i.deviceId));

export const deviceStatusAction = action(
  { schema: z.object({ deviceId: z.uuid(), status: z.enum(["active", "disabled", "revoked"]) }), permission: "devices.manage" },
  async (i, actor) => {
    await setDeviceStatus(db, actor, i.deviceId, i.status);
    return null;
  },
);

export const createQrAction = action({ schema: QrInput, permission: "devices.manage" }, async (i, actor) => {
  const q = await createQrCode(db, actor, i);
  return { id: q.id };
});

export const revokeQrAction = action({ schema: z.object({ id: z.uuid(), replace: z.boolean() }), permission: "devices.manage" }, async (i, actor) => {
  await revokeQrCode(db, actor, i.id, i.replace);
  return null;
});
