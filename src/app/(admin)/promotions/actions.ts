"use server";

import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import { CouponInput, saveCoupon } from "@/server/services/promotions";

export const saveCouponAction = action(
  { schema: CouponInput, permission: "promotions.manage", revalidate: ["/promotions"] },
  async (i, actor) => saveCoupon(db, actor, i),
);
