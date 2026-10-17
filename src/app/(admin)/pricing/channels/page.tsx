import { asc, eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { PageHeader } from "@/components/ui/layout";
import { PricingTabs } from "../pricing-tabs";
import { ChannelManager, type FullChannel, type IngredientOption } from "./channel-manager";

export const metadata = {
  title: "Sales Channels & Fee Configurations | Food Truck Operations",
};

export default async function PricingChannelsPage() {
  const actor = await requirePermission("settings.manage");
  const canManage = can(actor, "settings.manage");

  const [channels, packagingRows, ingredients] = await Promise.all([
    db
      .select()
      .from(s.salesChannels)
      .where(eq(s.salesChannels.businessId, actor.businessId))
      .orderBy(asc(s.salesChannels.sortOrder), asc(s.salesChannels.name)),
    db
      .select({
        channelId: s.channelPackaging.channelId,
        ingredientId: s.channelPackaging.ingredientId,
        quantityPerOrder: s.channelPackaging.quantityPerOrder,
        ingredientName: s.ingredients.name,
      })
      .from(s.channelPackaging)
      .innerJoin(s.ingredients, eq(s.ingredients.id, s.channelPackaging.ingredientId)),
    db
      .select({
        id: s.ingredients.id,
        name: s.ingredients.name,
        unit: s.ingredients.baseUnit,
      })
      .from(s.ingredients)
      .where(eq(s.ingredients.businessId, actor.businessId))
      .orderBy(asc(s.ingredients.name)),
  ]);

  const fullChannels: FullChannel[] = channels.map((c) => {
    const pkg = packagingRows
      .filter((p) => p.channelId === c.id)
      .map((p) => ({
        ingredientId: p.ingredientId,
        ingredientName: p.ingredientName,
        quantityPerOrder: Number(p.quantityPerOrder),
      }));

    return {
      id: c.id,
      name: c.name,
      code: c.code,
      kind: c.kind,
      provider: c.provider,
      isActive: c.isActive,
      commissionBps: c.commissionBps,
      commissionBasis: c.commissionBasis,
      fixedFeePerOrderPaise: c.fixedFeePerOrderPaise,
      taxOnCommissionBps: c.taxOnCommissionBps,
      paymentFeeBps: c.paymentFeeBps,
      packagingChargePaise: c.packagingChargePaise,
      commissionVerified: c.commissionVerified,
      commissionNotes: c.commissionNotes,
      packaging: pkg,
    };
  });

  const ingredientOptions: IngredientOption[] = ingredients.map((i) => ({
    id: i.id,
    name: i.name,
    unit: i.unit,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Channels & Fee Configurations"
        description="Configure commissions, contract bases, packaging rules, and payment fees for POS, Kiosk, Swiggy, and Zomato."
        crumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Pricing", href: "/pricing" },
          { label: "Channels & Fees" },
        ]}
      />

      <PricingTabs active="channels" />

      <ChannelManager
        channels={fullChannels}
        packagingIngredients={ingredientOptions}
        canManage={canManage}
      />
    </div>
  );
}
