"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import {
  adjustCustomerPoints,
  CustomerInput,
  getCustomerForActor,
  saveCustomer,
  unsubscribeCustomer,
  bulkUnsubscribeCustomers,
  anonymizeCustomer,
} from "@/server/services/customers";
import { setCustomerPunchRewardOverride } from "@/server/services/punch-rewards";

export const saveCustomerAction = action(
  { schema: CustomerInput, permission: "customers.manage", revalidate: ["/customers"] },
  async (i, actor) => saveCustomer(db, actor, i),
);

export const adjustCustomerPointsAction = action(
  {
    schema: z.object({
      customerId: z.uuid(),
      pointsDelta: z.number().int(),
      reason: z.string().trim().min(3).max(200),
    }),
    permission: "customers.manage",
    revalidate: ["/customers"],
  },
  async (i, actor) => adjustCustomerPoints(db, actor, i.customerId, i.pointsDelta, i.reason),
);

export async function getCustomerDetailsAction(customerId: string) {
  const { getActor } = await import("@/server/auth/context");
  const actor = await getActor();
  if (!actor || !z.uuid().safeParse(customerId).success) return null;
  return getCustomerForActor(db, actor, customerId);
}

export const unsubscribeCustomerAction = action({ schema: z.object({ customerId: z.uuid() }), permission: "customers.manage", revalidate: ["/customers"] }, async (i, actor) => {
  await unsubscribeCustomer(db, actor, i.customerId);
  return null;
});

export const bulkUnsubscribeAction = action(
  { schema: z.object({ customerIds: z.array(z.uuid()).min(1).max(5000) }), permission: "customers.manage", revalidate: ["/customers"] },
  async (i, actor) => bulkUnsubscribeCustomers(db, actor, i.customerIds),
);

export const anonymizeCustomerAction = action(
  { schema: z.object({ customerId: z.uuid(), reason: z.string().trim().min(3).max(300) }), permission: "customers.manage", revalidate: ["/customers"] },
  async (i, actor) => {
    await anonymizeCustomer(db, actor, i.customerId, i.reason);
    return null;
  },
);

export const saveCustomerPunchRewardAction = action(
  {
    schema: z.object({
      customerId: z.uuid(),
      customReward: z
        .object({
          type: z.enum(["free_gift", "points", "coupon"]),
          label: z.string().trim().min(1).max(120),
          productId: z.string().trim().max(80).optional(),
          points: z.number().int().min(0).max(100_000).optional(),
          couponCode: z.string().trim().max(40).optional(),
        })
        .nullable(),
    }),
    permission: "customers.manage",
    revalidate: ["/customers"],
  },
  async (i, actor) => {
    await setCustomerPunchRewardOverride(db, actor, i.customerId, i.customReward);
    return { ok: true };
  },
);
