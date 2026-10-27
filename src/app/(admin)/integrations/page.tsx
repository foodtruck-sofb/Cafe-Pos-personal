import { asc, eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { getSettings } from "@/server/services/business";
import {
  listConnections,
  listIntegrationLogs,
  listProductMappings,
  listWebhookEvents,
} from "@/server/services/integrations/service";
import { IntegrationsHub } from "./integrations-hub";

export const metadata = {
  title: "Integrations & Gateways | Food Truck Operations",
};

export default async function IntegrationsPage() {
  const actor = await requirePermission("integrations.manage");
  const canManage = can(actor, "integrations.manage");

  const [settings, providers, mappings, webhooks, logs, channels, variants] = await Promise.all([
    getSettings(db, actor.businessId),
    listConnections(db, actor.businessId),
    listProductMappings(db, actor.businessId),
    listWebhookEvents(db, actor.businessId),
    listIntegrationLogs(db, actor.businessId),
    db
      .select({ id: s.salesChannels.id, name: s.salesChannels.name })
      .from(s.salesChannels)
      .where(eq(s.salesChannels.businessId, actor.businessId))
      .orderBy(asc(s.salesChannels.name)),
    db
      .select({
        id: s.productVariants.id,
        name: s.productVariants.name,
        productName: s.products.name,
        sku: s.productVariants.sku,
      })
      .from(s.productVariants)
      .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
      .where(eq(s.products.businessId, actor.businessId))
      .orderBy(asc(s.products.name), asc(s.productVariants.name)),
  ]);

  return (
    <div className="ft-reveal space-y-6">
      <IntegrationsHub
        providers={providers as Parameters<typeof IntegrationsHub>[0]["providers"]}
        mappings={mappings as Parameters<typeof IntegrationsHub>[0]["mappings"]}
        webhooks={webhooks as Parameters<typeof IntegrationsHub>[0]["webhooks"]}
        logs={logs as Parameters<typeof IntegrationsHub>[0]["logs"]}
        channels={channels}
        variants={variants}
        canManage={canManage}
        locale={settings.locale}
        timeZone={settings.timezone}
      />
    </div>
  );
}
