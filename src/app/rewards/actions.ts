"use server";

import { db } from "@/server/db/client";
import { getPrimaryBusinessId, lookupCustomerPortalByPhone } from "@/server/services/website";

export async function lookupRewardsPortalAction(phone: string) {
  const businessId = await getPrimaryBusinessId(db);
  if (!businessId) return null;
  return lookupCustomerPortalByPhone(db, businessId, phone);
}
