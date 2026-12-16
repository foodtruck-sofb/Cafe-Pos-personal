import { eq, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { getChannelByCode, getSettings } from "@/server/services/business";
import { getDirectUpiConfig, getRazorpayConfig, getYoupiConfig } from "@/server/services/integrations/service";
import { loadChannelMenu } from "@/server/services/menu";
import { getWebsiteConfig, listCustomerMealPasses, listMealPassPlans } from "@/server/services/website";
import { WebsiteStudioClient } from "./website-studio-client";

export const dynamic = "force-dynamic";

export default async function WebsiteStudioPage() {
  const actor = await requirePermission("website.manage");
  const [settings, config, plans, customerPasses, directUpi, razorpay, youpi] = await Promise.all([
    getSettings(db, actor.businessId),
    getWebsiteConfig(db, actor.businessId),
    listMealPassPlans(db, actor.businessId),
    listCustomerMealPasses(db, actor.businessId),
    getDirectUpiConfig(db, actor.businessId),
    getRazorpayConfig(db, actor.businessId),
    getYoupiConfig(db, actor.businessId),
  ]);

  let menuCategories: {
    id: string;
    name: string;
    products: { id: string; displayName: string; available: boolean; pricePaise: number; imageUrl: string | null }[];
  }[] = [];
  try {
    const qrChannel = await getChannelByCode(db, actor.businessId, "qr");
    const menu = await loadChannelMenu(db, actor.businessId, qrChannel.id, { includeUnavailable: true });
    menuCategories = menu.categories.map((c) => ({
      id: c.id,
      name: c.name,
      products: c.products.map((p) => ({
        id: p.id,
        displayName: p.displayName,
        available: p.available,
        pricePaise: p.variants[0]?.pricePaise ?? 0,
        imageUrl: p.imageUrl,
      })),
    }));
  } catch {
    menuCategories = [];
  }

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const [orderStatsRow] = await db
    .select({
      ordersToday: sql<number>`count(*) filter (where ${s.orders.placedAt} >= ${startOfDay})::int`,
      waitingToAccept: sql<number>`count(*) filter (where ${s.orders.status} in ('open', 'pending_payment'))::int`,
      toDeliver: sql<number>`count(*) filter (where ${s.orders.status} in ('confirmed', 'preparing', 'ready'))::int`,
      cancelledToday: sql<number>`count(*) filter (where ${s.orders.placedAt} >= ${startOfDay} and ${s.orders.status} = 'cancelled')::int`,
    })
    .from(s.orders)
    .where(eq(s.orders.businessId, actor.businessId));

  return (
    <WebsiteStudioClient
      initialConfig={config}
      businessName={settings.displayName}
      currency={settings.currency}
      locale={settings.locale}
      plans={plans}
      customerPasses={customerPasses}
      menuCategories={menuCategories}
      storeStats={{
        ordersToday: orderStatsRow?.ordersToday ?? 0,
        waitingToAccept: orderStatsRow?.waitingToAccept ?? 0,
        toDeliver: orderStatsRow?.toDeliver ?? 0,
        cancelledToday: orderStatsRow?.cancelledToday ?? 0,
      }}
      gatewayStatus={{
        upiId: directUpi?.upiId ?? "",
        payeeName: directUpi?.payeeName ?? settings.displayName,
        merchantCode: directUpi?.merchantCode ?? "",
        upiConnected: Boolean(directUpi),
        razorpayKeyId: razorpay?.keyId ?? "",
        razorpayConnected: Boolean(razorpay),
        youpiBaseUrl: youpi?.baseUrl ?? "",
        youpiMerchantId: youpi?.merchantId ?? "",
        youpiConnected: Boolean(youpi),
      }}
    />
  );
}
