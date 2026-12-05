import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { getChannelByCode, getSettings } from "@/server/services/business";
import { loadChannelMenu } from "@/server/services/menu";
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

  let menuCategories: {
    id: string;
    name: string;
    products: { id: string; displayName: string; available: boolean }[];
  }[] = [];
  try {
    const qrChannel = await getChannelByCode(db, actor.businessId, "qr");
    const menu = await loadChannelMenu(db, actor.businessId, qrChannel.id, { includeUnavailable: true });
    menuCategories = menu.categories.map((c) => ({
      id: c.id,
      name: c.name,
      products: c.products.map((p) => ({ id: p.id, displayName: p.displayName, available: p.available })),
    }));
  } catch {
    menuCategories = [];
  }

  return (
    <WebsiteStudioClient
      initialConfig={config}
      businessName={settings.displayName}
      currency={settings.currency}
      locale={settings.locale}
      plans={plans}
      customerPasses={customerPasses}
      menuCategories={menuCategories}
    />
  );
}
