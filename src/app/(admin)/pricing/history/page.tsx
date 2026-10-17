import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { PageHeader } from "@/components/ui/layout";
import { PricingTabs } from "../pricing-tabs";
import { listChannels } from "@/server/services/business";
import { PriceHistoryView, type PriceHistoryEntry } from "./history-view";

export const metadata = {
  title: "Price History & Audit Trail | Food Truck Operations",
};

export default async function PricingHistoryPage() {
  const actor = await requirePermission("pricing.manage");

  const [historyRows, channels] = await Promise.all([
    db
      .select({
        id: s.priceHistory.id,
        itemType: s.priceHistory.itemType,
        itemId: s.priceHistory.itemId,
        channelName: s.salesChannels.name,
        locationName: s.locations.name,
        oldPricePaise: s.priceHistory.oldPricePaise,
        newPricePaise: s.priceHistory.newPricePaise,
        effectiveAt: s.priceHistory.effectiveAt,
        reason: s.priceHistory.reason,
        publicationStatus: s.priceHistory.publicationStatus,
        actorName: s.users.name,
      })
      .from(s.priceHistory)
      .leftJoin(s.salesChannels, eq(s.salesChannels.id, s.priceHistory.channelId))
      .leftJoin(s.locations, eq(s.locations.id, s.priceHistory.locationId))
      .leftJoin(s.users, eq(s.users.id, s.priceHistory.actorId))
      .where(eq(s.priceHistory.businessId, actor.businessId))
      .orderBy(desc(s.priceHistory.effectiveAt), desc(s.priceHistory.createdAt))
      .limit(200),
    listChannels(db, actor.businessId),
  ]);

  // Resolve item names efficiently
  const variantIds = historyRows.filter((r) => r.itemType === "variant" || r.itemType === "base").map((r) => r.itemId);
  const modifierIds = historyRows.filter((r) => r.itemType === "modifier_option").map((r) => r.itemId);

  const [variants, modifiers] = await Promise.all([
    variantIds.length
      ? db
          .select({
            id: s.productVariants.id,
            name: sql<string>`concat(${s.products.name}, ' - ', ${s.productVariants.name})`,
          })
          .from(s.productVariants)
          .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
          .where(sql`${s.productVariants.id} IN ${variantIds}`)
      : [],
    modifierIds.length
      ? db
          .select({
            id: s.modifierOptions.id,
            name: s.modifierOptions.name,
          })
          .from(s.modifierOptions)
          .where(sql`${s.modifierOptions.id} IN ${modifierIds}`)
      : [],
  ]);

  const nameMap = new Map<string, string>();
  variants.forEach((v) => nameMap.set(v.id, v.name));
  modifiers.forEach((m) => nameMap.set(m.id, m.name));

  const historyEntries: PriceHistoryEntry[] = historyRows.map((r) => ({
    id: r.id,
    itemType: r.itemType,
    itemName: nameMap.get(r.itemId) || `Item #${r.itemId.slice(0, 8)}`,
    channelName: r.channelName,
    locationName: r.locationName,
    oldPricePaise: r.oldPricePaise,
    newPricePaise: r.newPricePaise,
    effectiveAt: r.effectiveAt.toISOString(),
    reason: r.reason,
    publicationStatus: r.publicationStatus,
    actorName: r.actorName,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Price History & Audit Trail"
        description="Comprehensive historical log of price updates, marketplace publications, and approval records."
        crumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Pricing", href: "/pricing" },
          { label: "History" },
        ]}
      />

      <PricingTabs active="history" />

      <PriceHistoryView history={historyEntries} channels={channels.map((c) => ({ id: c.id, name: c.name }))} />
    </div>
  );
}
