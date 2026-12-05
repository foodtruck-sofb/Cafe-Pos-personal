import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { getSettings } from "@/server/services/business";
import { getWebsiteConfig, listCustomerMealPasses, listMealPassPlans } from "@/server/services/website";
import { WebsiteStudioClient } from "./website-studio-client";

export const dynamic = "force-dynamic";

export default async function WebsiteStudioPage() {
  const actor = await requirePermission("website.manage");
  const [settings, config, plans, customerPasses] = await Promise.all([
    getSettings(db, actor.businessId),
    getWebsiteConfig(db, actor.businessId),
    listMealPassPlans(db, actor.businessId),
    listCustomerMealPasses(db, actor.businessId),
  ]);

  return (
    <WebsiteStudioClient
      initialConfig={config}
      businessName={settings.displayName}
      currency={settings.currency}
      locale={settings.locale}
      plans={plans}
      customerPasses={customerPasses}
    />
  );
}
