"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { getDeviceOrUser } from "@/server/auth/device-context";
import { kitchenQueue } from "@/server/services/kitchen";
import { setItemPrepStatus, transitionOrder } from "@/server/services/orders/lifecycle";
import { toActionError, type ActionResult } from "@/server/actions/safe-action";
import type { KitchenTicket } from "@/server/services/kitchen";
import { AppError } from "@/server/errors";
import { listAvailability, setProductAvailability } from "@/server/services/catalog";
import { revalidatePath } from "next/cache";

async function kitchenActor() {
  const actor = await getDeviceOrUser("kds", "kitchen.operate");
  if (!actor) throw new AppError("This screen is not signed in.", "unauthorized");
  return actor;
}

export async function kitchenQueueAction(input: { station?: string | null; channelCode?: string | null }): Promise<ActionResult<KitchenTicket[]>> {
  try {
    const actor = await getDeviceOrUser("kds", "kitchen.operate");
    if (!actor) return { ok: false, error: "This screen is not signed in. Pair it as a kitchen display or sign in." };
    const parsed = z.object({ station: z.string().max(40).nullish(), channelCode: z.string().max(40).nullish() }).parse(input);
    return { ok: true, data: await kitchenQueue(db, actor.businessId, parsed) };
  } catch (err) {
    return toActionError(err);
  }
}

const Bump = z.object({ orderId: z.uuid(), to: z.enum(["accepted", "preparing", "ready", "completed"]), expectedFrom: z.string().optional() });

export async function bumpOrderAction(input: z.input<typeof Bump>): Promise<ActionResult<null>> {
  try {
    const actor = await kitchenActor();
    const p = Bump.parse(input);
    await transitionOrder(db, actor, p.orderId, p.to);
    return { ok: true, data: null };
  } catch (err) {
    return toActionError(err);
  }
}

export type KitchenMenuItem = Awaited<ReturnType<typeof listAvailability>>[number];

export async function kitchenMenuAction(): Promise<ActionResult<KitchenMenuItem[]>> {
  try {
    const actor = await kitchenActor();
    return { ok: true, data: await listAvailability(db, actor.businessId) };
  } catch (err) {
    return toActionError(err);
  }
}

export async function kitchenAvailabilityAction(input: { productId: string; isAvailable: boolean }): Promise<ActionResult<null>> {
  try {
    const actor = await kitchenActor();
    const p = z.object({ productId: z.uuid(), isAvailable: z.boolean() }).parse(input);
    await setProductAvailability(db, actor, p.productId, p.isAvailable, "Sold out");
    revalidatePath("/menu");
    return { ok: true, data: null };
  } catch (err) {
    return toActionError(err);
  }
}

export async function itemStatusAction(input: { itemId: string; status: "preparing" | "ready" }): Promise<ActionResult<null>> {
  try {
    const actor = await kitchenActor();
    const p = z.object({ itemId: z.uuid(), status: z.enum(["preparing", "ready"]) }).parse(input);
    await setItemPrepStatus(db, actor, p.itemId, p.status);
    return { ok: true, data: null };
  } catch (err) {
    return toActionError(err);
  }
}
