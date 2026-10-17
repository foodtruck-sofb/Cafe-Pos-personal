"use server";

import type { z } from "zod";
import { db } from "@/server/db/client";
import { requestIp } from "@/server/auth/context";
import { placeQrOrder, PublicOrderInput, publicOrderStatus, submitFeedback } from "@/server/services/public-ordering";
import { toActionError, type ActionResult } from "@/server/actions/safe-action";

export async function qrOrderAction(slug: string, input: z.input<typeof PublicOrderInput>): Promise<ActionResult<{ orderNumber: string; publicToken: string; status: string; totalPaise: number }>> {
  try {
    const o = await placeQrOrder(db, { slug: String(slug), ip: await requestIp(), order: input });
    return { ok: true, data: { orderNumber: o.orderNumber, publicToken: o.publicToken, status: o.status, totalPaise: o.totalPaise } };
  } catch (err) {
    return toActionError(err);
  }
}

export async function orderStatusAction(token: string) {
  return publicOrderStatus(db, String(token));
}

export async function feedbackAction(input: { token: string; rating: number; comment?: string }): Promise<ActionResult<null>> {
  try {
    await submitFeedback(db, { ...input, ip: await requestIp() });
    return { ok: true, data: null };
  } catch (err) {
    return toActionError(err);
  }
}
