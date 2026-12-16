import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { getSettings } from "@/server/services/business";
import { SettingsManager } from "./settings-manager";

export const metadata = {
  title: "Business & Operations Settings | Food Truck Operations",
};

export default async function SettingsPage() {
  const actor = await requirePermission("settings.manage");
  const canManage = can(actor, "settings.manage");
  const settings = await getSettings(db, actor.businessId);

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
        }}
        canManage={canManage}
      />
    </div>
  );
}
