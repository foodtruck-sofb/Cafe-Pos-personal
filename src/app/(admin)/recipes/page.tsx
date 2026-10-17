import { and, asc, eq, ne } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { getSettings, taxRatesByCategory } from "@/server/services/business";
import { variantCosts } from "@/server/services/inventory";
import { formatters } from "@/lib/format";
import { netOfTax } from "@/lib/tax";
import { formatBps } from "@/lib/money";
import { Badge, Card, EmptyState, PageHeader, StatCard } from "@/components/ui/layout";
import { DataTable, parseListParams } from "@/components/ui/data-table";
import { FilterSelect, SearchBox } from "@/components/ui/client";

export const metadata = { title: "Recipes & Costing" };

export default async function RecipesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePermission("recipes.manage");
  const sp = await searchParams;
  const lp = parseListParams(sp, { sorts: [], defaultSort: "" });
  const settings = await getSettings(db, actor.businessId);
  const [variants, costs, taxMap] = await Promise.all([
    db
      .select({ variantId: s.productVariants.id, variant: s.productVariants.name, price: s.productVariants.basePricePaise, product: s.products.name, productId: s.products.id, taxCategoryId: s.products.taxCategoryId, category: s.categories.name })
      .from(s.productVariants)
      .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
      .leftJoin(s.categories, eq(s.categories.id, s.products.categoryId))
      .where(and(eq(s.products.businessId, actor.businessId), ne(s.products.status, "archived"), eq(s.productVariants.isActive, true), eq(s.products.kind, "standard")))
      .orderBy(asc(s.categories.sortOrder), asc(s.products.name)),
    variantCosts(db, actor.businessId),
    taxRatesByCategory(db, actor.businessId),
  ]);
  const f = formatters(settings);
  const rows = variants
    .map((v) => {
      const c = costs.get(v.variantId);
      const taxBps = (taxMap.get(v.taxCategoryId ?? settings.defaultTaxCategoryId ?? "") ?? []).reduce((a, r) => a + r.rateBps, 0);
      const net = netOfTax(v.price, taxBps, settings.pricesIncludeTax);
      const cost = c ? Math.round(c.foodPaise + c.packagingPaise) : null;
      const foodCostBps = cost !== null && net > 0 ? Math.round((cost / net) * 10_000) : null;
      return { ...v, cost, hasRecipe: !!c, missingCost: c?.missingCost ?? false, foodCostBps, grossMarginBps: foodCostBps === null ? null : 10_000 - foodCostBps };
    })
    .filter((r) => (lp.get("filter") === "missing" ? !r.hasRecipe : lp.get("filter") === "over" ? (r.foodCostBps ?? 0) > settings.targetFoodCostBps : true))
    .filter((r) => !lp.q || r.product.toLowerCase().includes(lp.q.toLowerCase()));
  const withRecipe = rows.filter((r) => r.hasRecipe && r.price > 0 && r.foodCostBps !== null);
  const avgFoodCost = withRecipe.length ? Math.round(withRecipe.reduce((a, r) => a + r.foodCostBps!, 0) / withRecipe.length) : null;

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader title="Recipes & Food Costing" description="Recipe cost per portion from current weighted-average ingredient costs. Past orders keep the cost snapshot from when they were sold." />
      <div className="mb-5 grid gap-3 sm:grid-cols-3 ft-reveal">
        <StatCard label="Items without a recipe" value={variants.filter((v) => !costs.has(v.variantId)).length} tone={variants.some((v) => !costs.has(v.variantId)) ? "warn" : "good"} href="/recipes?filter=missing" />
        <StatCard label="Average food cost (base price)" value={avgFoodCost === null ? "—" : formatBps(avgFoodCost)} sub={`Target ${formatBps(settings.targetFoodCostBps)}`} estimate />
        <StatCard label="Above target" value={withRecipe.filter((r) => r.foodCostBps! > settings.targetFoodCostBps).length} href="/recipes?filter=over" tone="warn" />
      </div>
      <div className="mb-4 flex flex-wrap gap-2 ft-reveal">
        <SearchBox placeholder="Search products" />
        <FilterSelect param="filter" label="Show" options={[{ value: "missing", label: "Missing recipe" }, { value: "over", label: "Above food-cost target" }]} />
      </div>
      <Card className="ft-card-hover shadow-sm">
        <DataTable
          rows={rows}
          rowKey={(r) => r.variantId}
          rowHref={(r) => `/recipes/${r.variantId}`}
          empty={<EmptyState title="Nothing to show" />}
          columns={[
            { key: "p", header: "Product", mobile: "title", cell: (r) => `${r.product}${r.variant !== "Regular" ? ` (${r.variant})` : ""}` },
            { key: "c", header: "Category", cell: (r) => r.category ?? "—" },
            { key: "price", header: "Base price", align: "right", cell: (r) => (r.price ? <span className="tabular">{f.money(r.price)}</span> : <Badge tone="amber">Not set</Badge>) },
            { key: "cost", header: "Cost / portion", align: "right", cell: (r) => (r.cost === null ? <Badge>No recipe</Badge> : <span className="tabular">{f.money(r.cost)}{r.missingCost ? " *" : ""}</span>) },
            {
              key: "fc",
              header: "Food cost %",
              align: "right",
              cell: (r) => (r.foodCostBps === null ? "—" : <span className={`tabular ${r.foodCostBps > settings.targetFoodCostBps ? "font-medium text-red-700" : ""}`}>{formatBps(r.foodCostBps)}</span>),
            },
            { key: "gm", header: "Gross margin", align: "right", cell: (r) => (r.grossMarginBps === null ? "—" : <span className="tabular">{formatBps(r.grossMarginBps)}</span>) },
          ]}
        />
      </Card>
      <p className="mt-3 text-xs text-muted">* Some ingredients have no cost yet — record opening stock or a goods receipt with a price. Percentages use base price excluding tax.</p>
    </div>
  );
}
