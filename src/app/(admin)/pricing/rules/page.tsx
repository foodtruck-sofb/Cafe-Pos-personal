import { and, asc, eq, ne, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { PageHeader } from "@/components/ui/layout";
import { PricingTabs } from "../pricing-tabs";
import { listChannels } from "@/server/services/business";
import { listRules } from "@/server/services/pricing";
import { RuleBuilder, type RuleItem, type ConflictItem } from "./rule-builder";

export const metadata = {
  title: "Pricing Rules | Food Truck Operations",
};

export default async function PricingRulesPage() {
  const actor = await requirePermission("pricing.manage");
  const canManage = can(actor, "pricing.manage");

  const [{ rules, conflicts }, channels, categories, products, variants, locations] = await Promise.all([
    listRules(db, actor.businessId),
    listChannels(db, actor.businessId),
    db
      .select({ id: s.categories.id, name: s.categories.name })
      .from(s.categories)
      .where(eq(s.categories.businessId, actor.businessId))
      .orderBy(asc(s.categories.sortOrder), asc(s.categories.name)),
    db
      .select({ id: s.products.id, name: s.products.name })
      .from(s.products)
      .where(and(eq(s.products.businessId, actor.businessId), ne(s.products.status, "archived")))
      .orderBy(asc(s.products.name)),
    db
      .select({
        id: s.productVariants.id,
        name: sql<string>`concat(${s.products.name}, ' - ', ${s.productVariants.name})`,
      })
      .from(s.productVariants)
      .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
      .where(and(eq(s.products.businessId, actor.businessId), eq(s.productVariants.isActive, true)))
      .orderBy(asc(s.products.name), asc(s.productVariants.sortOrder)),
    db
      .select({ id: s.locations.id, name: s.locations.name })
      .from(s.locations)
      .where(eq(s.locations.businessId, actor.businessId))
      .orderBy(asc(s.locations.name)),
  ]);

  const serializedRules: RuleItem[] = rules.map((r) => ({
    id: r.id,
    name: r.name,
    channelId: r.channelId,
    locationId: r.locationId,
    eventId: r.eventId,
    scope: r.scope,
    scopeId: r.scopeId,
    adjustment: r.adjustment,
    value: r.value,
    rounding: r.rounding,
    minPricePaise: r.minPricePaise,
    maxPricePaise: r.maxPricePaise,
    daysOfWeek: r.daysOfWeek,
    startMinute: r.startMinute,
    endMinute: r.endMinute,
    startsAt: r.startsAt ? r.startsAt.toISOString() : null,
    endsAt: r.endsAt ? r.endsAt.toISOString() : null,
    priority: r.priority,
    isActive: r.isActive,
  }));

  const serializedConflicts: ConflictItem[] = conflicts.map((c) => ({
    a: { id: c.a.id, name: c.a.name },
    b: { id: c.b.id, name: c.b.name },
    reason: `Both rules target ${c.a.scope} with identical priority (${c.a.priority}) and overlapping schedule`,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pricing Rules Engine"
        description="Automate channel markups, dynamic happy hours, and price rounding policies across POS, Kiosk, and Delivery aggregators."
        crumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Pricing", href: "/pricing" },
          { label: "Rules" },
        ]}
      />

      <PricingTabs active="rules" />

      <RuleBuilder
        rules={serializedRules}
        conflicts={serializedConflicts}
        channels={channels.map((c) => ({ id: c.id, name: c.name }))}
        categories={categories}
        products={products}
        variants={variants}
        locations={locations}
        canManage={canManage}
      />
    </div>
  );
}
