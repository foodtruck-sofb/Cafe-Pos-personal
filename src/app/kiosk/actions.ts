"use server";

import { headers } from "next/headers";
import { db } from "@/server/db/client";
import { getDevice, setDeviceCookie, clearDeviceCookie } from "@/server/auth/device-context";
import { requestIp } from "@/server/auth/context";
import { pairDevice, reportDeviceError } from "@/server/services/devices";
import { placeKioskOrder, PublicOrderInput } from "@/server/services/public-ordering";
import { toActionError, type ActionResult } from "@/server/actions/safe-action";
import type { z } from "zod";

export async function pairAction(input: { code: string }): Promise<ActionResult<{ redirect: string }>> {
  try {
    const res = await pairDevice(db, { code: String(input.code ?? ""), ip: await requestIp() });
    await setDeviceCookie(res.token);
    const redirect = res.device.type === "kds" ? "/kitchen" : res.device.type === "kiosk" ? "/kiosk" : "/pos";
    return { ok: true, data: { redirect } };
  } catch (err) {
    return toActionError(err);
  }
}

export async function unpairAction(): Promise<void> {
  await clearDeviceCookie();
}

export async function kioskOrderAction(input: z.input<typeof PublicOrderInput>): Promise<ActionResult<{ orderNumber: string; publicToken: string; status: string; totalPaise: number }>> {
  const dev = await getDevice();
  if (!dev || dev.device.type !== "kiosk") return { ok: false, error: "This kiosk is not active. Please order at the counter." };
  try {
    const o = await placeKioskOrder(db, dev.actor, dev.device, input);
    return { ok: true, data: { orderNumber: o.orderNumber, publicToken: o.publicToken, status: o.status, totalPaise: o.totalPaise } };
  } catch (err) {
    const res = toActionError(err);
    if (!res.fieldErrors) await reportDeviceError(db, dev.device.id, `${res.error} (${(await headers()).get("user-agent")?.slice(0, 80) ?? ""})`).catch(() => {});
    return res;
  }
}
