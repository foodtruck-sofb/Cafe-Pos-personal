"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import { bulkSetCouponsActive, CouponInput, saveCoupon } from "@/server/services/promotions";

export const saveCouponAction = action(
  { schema: CouponInput, permission: "promotions.manage", revalidate: ["/promotions"] },
  async (i, actor) => saveCoupon(db, actor, i),
);

export const bulkCouponsActiveAction = action(
  { schema: z.object({ couponIds: z.array(z.uuid()).min(1).max(500), isActive: z.boolean() }), permission: "promotions.manage", revalidate: ["/promotions"] },
  async (i, actor) => bulkSetCouponsActive(db, actor, i.couponIds, i.isActive),
);
