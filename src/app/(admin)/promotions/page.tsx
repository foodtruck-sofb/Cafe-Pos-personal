import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { listCoupons, listRedemptions } from "@/server/services/promotions";
import { PromotionManager } from "./promotion-manager";

export const metadata = {
  title: "Promotions & Coupons | Food Truck Operations",
};

export default async function PromotionsPage() {
  const actor = await requirePermission("promotions.manage");
  const canManage = can(actor, "promotions.manage");

  const [coupons, redemptions, channels] = await Promise.all([
    listCoupons(db, actor.businessId),
    listRedemptions(db, actor.businessId),
    db
      .select({
        id: s.salesChannels.id,
        name: s.salesChannels.name,
      })
      .from(s.salesChannels)
      .where(eq(s.salesChannels.businessId, actor.businessId)),
  ]);

  return (
    <div className="ft-reveal space-y-6">
      <PromotionManager
        coupons={coupons as Parameters<typeof PromotionManager>[0]["coupons"]}
        redemptions={redemptions as Parameters<typeof PromotionManager>[0]["redemptions"]}
        channels={channels}
        canManage={canManage}
      />
    </div>
  );
}
