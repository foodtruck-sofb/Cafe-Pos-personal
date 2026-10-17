import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { pricingMatrix } from "@/server/services/pricing";
import { AlertTriangle, Gauge, Layers, Store } from "lucide-react";
import { EmptyState, Card, Notice, PageHeader, StatCard } from "@/components/ui/layout";
import { FilterSelect, SearchBox } from "@/components/ui/client";
import { parseListParams } from "@/components/ui/data-table";
import { PricingTabs } from "./pricing-tabs";
import { PriceMatrix } from "./price-matrix";

export const metadata = { title: "Menu Pricing" };

export default async function PricingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePermission("pricing.manage");
  const lp = parseListParams(await searchParams, { sorts: [], defaultSort: "" });
  const [{ rows, channels, settings }, cats] = await Promise.all([
    pricingMatrix(db, actor.businessId, { productId: lp.get("product"), categoryId: lp.get("category"), q: lp.q }),
    db.select({ id: s.categories.id, name: s.categories.name }).from(s.categories).where(eq(s.categories.businessId, actor.businessId)).orderBy(s.categories.sortOrder),
  ]);
  const unverified = channels.filter((c) => c.kind === "marketplace" && c.isActive && !c.commissionVerified);

  let totalMarginBps = 0;
  let marginCount = 0;
  let belowMarginCount = 0;
  for (const r of rows) {
    for (const c of r.cells) {
      if (c.marginBps !== null && c.available) {
        totalMarginBps += c.marginBps;
        marginCount++;
        if (c.belowMinMargin) belowMarginCount++;
      }
    }
  }
  const avgMarginPct = marginCount > 0 ? (totalMarginBps / (marginCount * 100)).toFixed(0) : "0";

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        title="Menu Pricing"
        description="Independent prices per channel. Explicit channel prices beat rules, rules beat the base price, and base-price edits never overwrite a channel price."
      />
      <PricingTabs active="matrix" />

      <div className="mb-5 grid gap-3 sm:grid-cols-4 ft-reveal">
        <StatCard
          label="Average Menu Margin"
          value={`${avgMarginPct}%`}
          sub="Gross contribution across all channels"
          icon={Gauge}
          iconTone="emerald"
          tone="good"
          progress={{
            value: Number(avgMarginPct),
            max: 100,
            target: settings.minMarginBps / 100,
            label: `${avgMarginPct}% avg`,
            targetLabel: `Min: ${(settings.minMarginBps / 100).toFixed(0)}%`,
            tone: Number(avgMarginPct) >= settings.minMarginBps / 100 ? "emerald" : "amber",
          }}
        />
        <StatCard
          label="Active Channels"
          value={channels.filter((c) => c.isActive).length}
          sub="POS, Kiosk, QR & Delivery apps"
          icon={Store}
          iconTone="brand"
        />
        <StatCard
          label="Below Target Alerts"
          value={belowMarginCount}
          sub="Prices breaching minimum margin policy"
          tone={belowMarginCount > 0 ? "bad" : "good"}
          icon={AlertTriangle}
          iconTone={belowMarginCount > 0 ? "rose" : "emerald"}
        />
        <StatCard
          label="Catalog Offerings"
          value={rows.length}
          sub="Individual dish sizes & variants"
          icon={Layers}
          iconTone="blue"
        />
      </div>

      {unverified.length ? (
        <div className="mb-4 ft-fade-in">
          <Notice tone="amber" title="Unverified marketplace fees">
            {unverified.map((c) => c.name).join(", ")}: commission settings haven&apos;t been confirmed against your agreement, so margins shown are estimates. Update them under Channels &amp; fees.
          </Notice>
        </div>
      ) : null}
      <div className="mb-4 flex flex-wrap gap-2 ft-reveal">
        <SearchBox placeholder="Search products" />
        <FilterSelect param="category" label="Category" options={cats.map((c) => ({ value: c.id, label: c.name }))} />
      </div>
      {rows.length === 0 ? (
        <Card className="ft-card-hover shadow-sm">
          <EmptyState title="No products" description="Add products under Menu &amp; Products first." />
        </Card>
      ) : (
        <PriceMatrix
          rows={rows}
          channels={channels.map((c) => ({ id: c.id, name: c.name, kind: c.kind, isActive: c.isActive }))}
          currency={settings.currency}
          locale={settings.locale}
          minMarginBps={settings.minMarginBps}
          canEdit={can(actor, "pricing.manage")}
        />
      )}
    </div>
  );
}
