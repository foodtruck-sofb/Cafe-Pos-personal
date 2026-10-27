"use server";

import { headers } from "next/headers";
import { db } from "@/server/db/client";
import { getDevice, setDeviceCookie, clearDeviceCookie } from "@/server/auth/device-context";
import { requestIp } from "@/server/auth/context";
import { pairDevice, reportDeviceError } from "@/server/services/devices";
import { placeKioskOrder, PublicOrderInput, publicOrderStatus } from "@/server/services/public-ordering";
import { quoteOrder } from "@/server/services/orders/create";
import { getSettings } from "@/server/services/business";
import { kioskRuntime } from "@/server/services/kiosk/config";
import { resolveKioskContext } from "@/server/kiosk-context";
import { enforceRateLimit } from "@/server/rate-limit";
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

const QuoteInput = PublicOrderInput.pick({ items: true, couponCode: true });

export type KioskQuote = { subtotalPaise: number; discountPaise: number; chargesPaise: number; taxPaise: number; roundingPaise: number; totalPaise: number; pricesIncludeTax: boolean };

/** Server-side totals for the kiosk cart: same pricing, coupon and tax engine as order creation. */
export async function kioskQuoteAction(input: z.input<typeof QuoteInput>): Promise<ActionResult<KioskQuote>> {
  const ctx = await resolveKioskContext();
  if (!ctx) return { ok: false, error: "This kiosk is not active. Please order at the counter." };
  try {
    const q = QuoteInput.parse(input);
    await enforceRateLimit(db, `kiosk-quote:${ctx.device?.id ?? ctx.businessId}`, 240, 10 * 60);
    const { config } = await kioskRuntime(db, ctx.businessId, ctx.channelId, { draft: ctx.draft });
    if (q.couponCode && !config.behavior.couponsEnabled) return { ok: false, error: "Promo codes can't be used on this kiosk." };
    const settings = await getSettings(db, ctx.businessId);
    const r = await quoteOrder(db, { kind: "public", businessId: ctx.businessId }, { channelId: ctx.channelId, items: q.items, couponCode: q.couponCode || undefined, locationId: ctx.locationId });
    return {
      ok: true,
      data: { subtotalPaise: r.subtotalPaise, discountPaise: r.discountPaise, chargesPaise: r.chargesPaise, taxPaise: r.taxPaise, roundingPaise: r.roundingPaise, totalPaise: r.totalPaise, pricesIncludeTax: settings.pricesIncludeTax },
    };
  } catch (err) {
    return toActionError(err);
  }
}

/** Live status of an order this kiosk placed (payment is verified server-side: staff-recorded or provider webhook). */
export async function kioskOrderStatusAction(input: { token: string }): Promise<ActionResult<{ status: string; statusLabel: string; paymentStatus: string; totalPaise: number; paidPaise: number }>> {
  const ctx = await resolveKioskContext();
  if (!ctx) return { ok: false, error: "This kiosk is not active." };
  const token = String(input?.token ?? "");
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(token)) return { ok: false, error: "Unknown order." };
  const s = await publicOrderStatus(db, token);
  if (!s) return { ok: false, error: "Unknown order." };
  return { ok: true, data: { status: s.status, statusLabel: s.statusLabel, paymentStatus: s.paymentStatus, totalPaise: s.totalPaise, paidPaise: s.paidPaise } };
}
