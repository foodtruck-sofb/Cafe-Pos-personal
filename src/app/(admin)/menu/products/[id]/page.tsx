import { notFound } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { getProductDetail } from "@/server/services/catalog";
import { recipeCostBreakdown } from "@/server/services/recipes";
import { getSettings } from "@/server/services/business";
import { getWebsiteConfig } from "@/server/services/website";
import { formatters } from "@/lib/format";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/layout";
import { LinkButton } from "@/components/ui/button";
import { ProductForm } from "./product-form";
import { toFormData, type ProductFormData } from "./product-form-data";

export const metadata = { title: "Product" };

const EMPTY: ProductFormData = {
  categoryId: "",
  name: "",
  shortDescription: "",
  description: "",
  kind: "standard",
  imageUrl: "",
  imageUrls: [],
  ingredientsText: "",
  servingText: "",
  proteinGrams: "",
  calories: "",
  nutritionVerified: false,
  allergens: "",
  dietaryLabels: "",
  taxCategoryId: "",
  prepMinutes: "",
  isBestseller: false,
  isSignature: false,
  isNewArrival: false,
  seoTitle: "",
  seoDescription: "",
  sortOrder: "0",
  rewardPoints: "0",
  variants: [{ name: "Regular", sku: "", price: "", compareAtPrice: "", isDefault: true, isActive: true }],
  modifierGroupIds: [],
  comboComponents: [],
  status: "active",
};

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePermission("menu.view");
  const { id } = await params;
  const isNew = id === "new";
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const detail = isNew ? null : await getProductDetail(db, actor.businessId, id);
  if (!isNew && !detail) notFound();

  const [cats, taxCats, groups, options, candidates, settings, websiteCfg] = await Promise.all([
    db.select({ id: s.categories.id, name: s.categories.name }).from(s.categories).where(eq(s.categories.businessId, actor.businessId)).orderBy(s.categories.sortOrder),
    db.select({ id: s.taxCategories.id, name: s.taxCategories.name }).from(s.taxCategories).where(eq(s.taxCategories.businessId, actor.businessId)),
    db.select().from(s.modifierGroups).where(and(eq(s.modifierGroups.businessId, actor.businessId), eq(s.modifierGroups.isActive, true))),
    db.select({ groupId: s.modifierOptions.groupId, name: s.modifierOptions.name }).from(s.modifierOptions).where(eq(s.modifierOptions.isActive, true)),
    db
      .select({ variantId: s.productVariants.id, product: s.products.name, variant: s.productVariants.name })
      .from(s.productVariants)
      .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
      .where(and(eq(s.products.businessId, actor.businessId), eq(s.products.kind, "standard"), eq(s.productVariants.isActive, true), ne(s.products.status, "archived"))),
    getSettings(db, actor.businessId),
    getWebsiteConfig(db, actor.businessId),
  ]);
  const f = formatters(settings);
  const costs = detail ? await Promise.all(detail.variants.filter((v) => v.isActive).map(async (v) => ({ v, cost: await recipeCostBreakdown(db, actor.businessId, v.id) }))) : [];

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        crumbs={[{ label: "Menu & Products", href: "/menu" }, { label: isNew ? "New product" : detail!.product.name }]}
        title={isNew ? "New product" : detail!.product.name}
        description={detail?.product.status === "archived" ? "Archived — hidden from all ordering channels. Past orders are unaffected." : undefined}
        actions={!isNew ? <LinkButton href={`/pricing?product=${id}`} variant="secondary" className="shadow-sm">Channel prices</LinkButton> : null}
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_320px] ft-reveal">
        <ProductForm
          initial={
            detail
              ? {
                  ...toFormData(detail.product, detail.variants, detail.modifierGroupIds, detail.comboComponents),
                  rewardPoints: String(websiteCfg.pages.rewards.loyaltyItemPoints?.[id] ?? 0),
                }
              : EMPTY
          }
          categories={cats}
          taxCategories={taxCats}
          modifierGroups={groups.map((g) => ({
            id: g.id,
            name: g.name,
            summary: `${options.filter((o) => o.groupId === g.id).map((o) => o.name).slice(0, 4).join(", ")} · choose ${g.minSelect}–${g.maxSelect}`,
          }))}
          comboCandidates={candidates.filter((c) => !detail?.variants.some((v) => v.id === c.variantId)).map((c) => ({ variantId: c.variantId, label: c.variant === "Regular" ? c.product : `${c.product} (${c.variant})` }))}
          canManage={can(actor, "menu.manage")}
        />
        {!isNew ? (
          <div className="space-y-4 ft-reveal">
            <Card className="ft-card-hover shadow-sm">
              <CardHeader title="Food cost" description="From the active recipe at current average ingredient costs." />
              <CardBody className="space-y-3 text-sm">
                {costs.map(({ v, cost }) => (
                  <div key={v.id} className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{v.name}</p>
                      {cost ? (
                        <p className="text-xs text-muted">
                          Recipe v{cost.version.version}
                          {cost.hasMissingCosts ? " · some ingredients have no cost yet" : ""}
                        </p>
                      ) : (
                        <p className="text-xs text-amber-700">No recipe — stock won&apos;t be deducted</p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="tabular font-medium">{cost ? f.money(Math.round(cost.totalPaise)) : "—"}</p>
                      {cost && v.basePricePaise > 0 ? <p className="tabular text-xs text-muted">{((cost.totalPaise / v.basePricePaise) * 100).toFixed(1)}% of base price</p> : null}
                    </div>
                  </div>
                ))}
                <LinkButton href={`/recipes/${costs[0]?.v.id ?? ""}`} variant="secondary" size="sm" className="w-full">
                  Edit recipe
                </LinkButton>
              </CardBody>
            </Card>
          </div>
        ) : null}
      </div>
    </div>
  );
}
