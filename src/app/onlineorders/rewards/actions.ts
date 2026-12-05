"use server";

import { db } from "@/server/db/client";
import { requestIp } from "@/server/auth/context";
import { toActionError } from "@/server/actions/safe-action";
import {
  getPrimaryBusinessId,
  joinPublicRewards,
  lookupCustomerPortalByPhone,
} from "@/server/services/website";

export async function lookupRewardsPortalAction(phone: string) {
  const businessId = await getPrimaryBusinessId(db);
  if (!businessId) return null;
  return lookupCustomerPortalByPhone(db, businessId, phone);
}

export async function joinRewardsAction(input: { name: string; phone: string }) {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { ok: false as const, error: "Store is not configured." };
    const ip = await requestIp();
    const portal = await joinPublicRewards(db, businessId, ip, input);
    if (!portal) return { ok: false as const, error: "Could not create rewards profile." };
    return { ok: true as const, data: portal };
  } catch (err) {
    return toActionError(err);
  }
}
