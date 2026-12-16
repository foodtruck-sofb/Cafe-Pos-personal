import { and, asc, eq, ne } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { getSettings } from "@/server/services/business";
import { getWebsiteConfig } from "@/server/services/website";
import { SettingsManager } from "./settings-manager";

export const metadata = {
  title: "Business & Operations Settings | Food Truck Operations",
};

export default async function SettingsPage() {
  const actor = await requirePermission("settings.manage");
  const canManage = can(actor, "settings.manage");
  const [settings, websiteCfg, products, coupons] = await Promise.all([
    getSettings(db, actor.businessId),
    getWebsiteConfig(db, actor.businessId),
    db
      .select({ id: s.products.id, name: s.products.name })
      .from(s.products)
      .where(and(eq(s.products.businessId, actor.businessId), ne(s.products.status, "archived")))
      .orderBy(asc(s.products.name)),
    db
      .select({ code: s.coupons.code, name: s.coupons.name })
      .from(s.coupons)
      .where(and(eq(s.coupons.businessId, actor.businessId), eq(s.coupons.isActive, true)))
      .orderBy(asc(s.coupons.code)),
  ]);

  return (
    <div className="ft-reveal space-y-6">
      <SettingsManager
        settings={{
          displayName: settings.displayName,
          legalName: settings.legalName,
          taxRegistrationNumber: settings.taxRegistrationNumber,
          addressLine: settings.addressLine,
          city: settings.city,
          state: settings.state,
          postalCode: settings.postalCode,
          phone: settings.phone,
          email: settings.email,
          brandColor: settings.brandColor,
          timezone: settings.timezone,
          currency: settings.currency,
          pricesIncludeTax: settings.pricesIncludeTax,
          orderNumberPrefix: settings.orderNumberPrefix,
          invoicePrefix: settings.invoicePrefix,
          receiptHeader: settings.receiptHeader,
          receiptFooter: settings.receiptFooter,
          receiptShowTaxBreakdown: settings.receiptShowTaxBreakdown,
          defaultPrepMinutes: settings.defaultPrepMinutes,
          kdsWarnMinutes: settings.kdsWarnMinutes,
          kdsCriticalMinutes: settings.kdsCriticalMinutes,
          allowNegativeStock: settings.allowNegativeStock,
          roundingMode: settings.roundingMode,
          refundApprovalThresholdPaise: settings.refundApprovalThresholdPaise,
          loyaltyEnabled: settings.loyaltyEnabled,
          loyaltyPointsPer100Paise: settings.loyaltyPointsPer100Paise,
          loyaltyPointValuePaise: settings.loyaltyPointValuePaise,
          loyaltyShortInfo: websiteCfg.pages.rewards.loyaltyShortInfo,
          minLoyaltyRedeemPaise: websiteCfg.pages.rewards.minLoyaltyRedeemPaise ?? 10000,
          punchCardTarget: websiteCfg.pages.rewards.punchCardTarget,
          punchCardRewardText: websiteCfg.pages.rewards.punchCardRewardText,
          punchCardRewardPool: websiteCfg.pages.rewards.punchCardRewardPool ?? [],
        }}
        products={products}
        coupons={coupons}
        canManage={canManage}
      />
    </div>
  );
}
