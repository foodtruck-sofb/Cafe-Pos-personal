import { and, asc, eq, ne } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { PageHeader } from "@/components/ui/layout";
import { PricingTabs } from "../pricing-tabs";
import { getSettings, listChannels, taxRatesByCategory } from "@/server/services/business";
import { variantCosts } from "@/server/services/inventory";
import { MarginSimulator, type SimulatorProduct, type SimulatorChannel } from "./margin-simulator";

export const metadata = {
  title: "Contribution Margin Simulator | Food Truck Operations",
};

export default async function PricingSimulatorPage() {
  const actor = await requirePermission("pricing.manage");
  const settings = await getSettings(db, actor.businessId);

  const [channels, variants, taxMap] = await Promise.all([
    listChannels(db, actor.businessId),
    db
      .select({
        variantId: s.productVariants.id,
        productId: s.products.id,
        productName: s.products.name,
        variantName: s.productVariants.name,
        basePricePaise: s.productVariants.basePricePaise,
        taxCategoryId: s.products.taxCategoryId,
      })
      .from(s.productVariants)
      .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
      .where(and(eq(s.products.businessId, actor.businessId), ne(s.products.status, "archived"), eq(s.productVariants.isActive, true)))
      .orderBy(asc(s.products.name), asc(s.productVariants.sortOrder)),
    taxRatesByCategory(db, actor.businessId),
  ]);

  const costs = await variantCosts(
    db,
    actor.businessId,
    variants.map((v) => v.variantId),
  );

  const defaultTaxBps = (taxMap.get(settings.defaultTaxCategoryId ?? "") ?? []).reduce((a, r) => a + r.rateBps, 0) || 500; // default 5% GST

  const simulatorProducts: SimulatorProduct[] = variants.map((v) => {
    const c = costs.get(v.variantId);
    const taxBps = (taxMap.get(v.taxCategoryId ?? settings.defaultTaxCategoryId ?? "") ?? []).reduce((a, r) => a + r.rateBps, 0) || defaultTaxBps;
    return {
      id: v.productId,
      name: v.productName,
      variantId: v.variantId,
      variantName: v.variantName,
      basePricePaise: v.basePricePaise,
      foodCostPaise: c ? Math.round(c.foodPaise) : 0,
      packagingCostPaise: c ? Math.round(c.packagingPaise) : 0,
      taxBps,
    };
  });

  const simulatorChannels: SimulatorChannel[] = channels.map((c) => ({
    id: c.id,
    name: c.name,
    code: c.code,
    kind: c.kind,
    commissionBps: c.commissionBps,
    commissionBasis: c.commissionBasis,
    fixedFeePerOrderPaise: c.fixedFeePerOrderPaise,
    taxOnCommissionBps: c.taxOnCommissionBps,
    paymentFeeBps: c.paymentFeeBps,
    packagingChargePaise: c.packagingChargePaise,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Unit Economics & Margin Simulator"
        description="Verify real contribution margins, aggregator commissions, and packaging expenses before publishing prices."
        crumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Pricing", href: "/pricing" },
          { label: "Simulator" },
        ]}
      />

      <PricingTabs active="simulator" />

      <MarginSimulator
        products={simulatorProducts}
        channels={simulatorChannels}
        defaultTaxBps={defaultTaxBps}
        pricesIncludeTax={settings.pricesIncludeTax}
        minMarginBps={settings.minMarginBps}
      />
    </div>
  );
}
