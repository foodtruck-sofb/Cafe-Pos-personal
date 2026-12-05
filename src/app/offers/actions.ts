"use server";

import { db } from "@/server/db/client";
import { requestIp } from "@/server/auth/context";
import { toActionError } from "@/server/actions/safe-action";
import { getPrimaryBusinessId, requestPublicMealPass } from "@/server/services/website";

export async function requestMealPassAction(input: {
  planId: string;
  customerName: string;
  customerPhone: string;
}): Promise<{ ok: true; planName: string; totalMeals: number } | { ok: false; error: string }> {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { ok: false, error: "Store is not configured." };
    const ip = await requestIp();
    const res = await requestPublicMealPass(db, businessId, ip, input);
    return { ok: true, planName: res.plan.name, totalMeals: res.plan.mealsCount };
  } catch (err) {
    return toActionError(err);
  }
}
