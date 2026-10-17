import { notFound } from "next/navigation";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { getSettings, taxRatesByCategory } from "@/server/services/business";
import { recipeHistory } from "@/server/services/recipes";
import { netOfTax } from "@/lib/tax";
import { formatters } from "@/lib/format";
import { Badge, Card, CardBody, CardHeader, Notice, PageHeader } from "@/components/ui/layout";
import { OptionIngredients, RecipeEditor } from "./recipe-editor";

export const metadata = { title: "Recipe" };

export default async function RecipePage({ params }: { params: Promise<{ variantId: string }> }) {
  const actor = await requirePermission("recipes.manage");
  const { variantId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(variantId)) notFound();
  const [row] = await db
    .select({ v: s.productVariants, p: s.products })
    .from(s.productVariants)
    .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
    .where(and(eq(s.productVariants.id, variantId), eq(s.products.businessId, actor.businessId)));
  if (!row) notFound();
  const settings = await getSettings(db, actor.businessId);
  const [ingredients, units, history, taxMap, groupLinks] = await Promise.all([
    db.select().from(s.ingredients).where(and(eq(s.ingredients.businessId, actor.businessId), eq(s.ingredients.isActive, true))).orderBy(asc(s.ingredients.name)),
    db.select().from(s.ingredientUnits),
    recipeHistory(db, variantId),
    taxRatesByCategory(db, actor.businessId),
    db.select().from(s.productModifierGroups).where(eq(s.productModifierGroups.productId, row.p.id)),
  ]);
  const active = history.find((h) => h.isActive);
  const lines = active ? await db.select().from(s.recipeLines).where(eq(s.recipeLines.recipeVersionId, active.id)) : [];
  const groupIds = groupLinks.map((g) => g.groupId);
  const options = groupIds.length
    ? await db
        .select({ id: s.modifierOptions.id, name: s.modifierOptions.name, group: s.modifierGroups.name })
        .from(s.modifierOptions)
        .innerJoin(s.modifierGroups, eq(s.modifierGroups.id, s.modifierOptions.groupId))
        .where(and(inArray(s.modifierOptions.groupId, groupIds), eq(s.modifierOptions.isActive, true)))
    : [];
  const optionLines = options.length ? await db.select().from(s.modifierOptionIngredients).where(inArray(s.modifierOptionIngredients.optionId, options.map((o) => o.id))) : [];
  const taxBps = (taxMap.get(row.p.taxCategoryId ?? settings.defaultTaxCategoryId ?? "") ?? []).reduce((a, r) => a + r.rateBps, 0);
  const f = formatters(settings);

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        crumbs={[{ label: "Recipes & Costing", href: "/recipes" }, { label: row.p.name }]}
        title={`${row.p.name}${row.v.name !== "Regular" ? ` (${row.v.name})` : ""}`}
        description={active ? `Active recipe: version ${active.version}, saved ${f.dateTime(active.createdAt)}` : "No recipe yet — sales of this item don't deduct stock."}
      />
      {row.p.ingredientsText ? (
        <div className="mb-4 ft-fade-in">
          <Notice tone="blue" title="Menu ingredient list">
            {row.p.ingredientsText}
            {row.p.servingText ? ` · Serving ${row.p.servingText}` : ""}
          </Notice>
        </div>
      ) : null}
      <div className="grid gap-6 xl:grid-cols-[1fr_300px] ft-reveal">
        <div className="space-y-6">
          <RecipeEditor
            variantId={variantId}
            ingredients={ingredients.map((i) => ({ id: i.id, name: i.name, baseUnit: i.baseUnit, avgCostPaise: i.avgCostPaise, kind: i.kind, units: units.filter((u) => u.ingredientId === i.id).map((u) => ({ name: u.name, factor: u.factor })) }))}
            initial={active ? { yieldPortions: active.yieldPortions, instructions: active.instructions ?? "", notes: active.notes ?? "", lines } : null}
            pricePaise={row.v.basePricePaise}
            netPricePaise={netOfTax(row.v.basePricePaise, taxBps, settings.pricesIncludeTax)}
            targetFoodCostBps={settings.targetFoodCostBps}
            currency={settings.currency}
            locale={settings.locale}
          />
          <OptionIngredients
            options={options.map((o) => ({ ...o, lines: optionLines.filter((l) => l.optionId === o.id).map((l) => ({ ingredientId: l.ingredientId, quantity: l.quantity })) }))}
            ingredients={ingredients.map((i) => ({ id: i.id, name: i.name, baseUnit: i.baseUnit }))}
          />
        </div>
        <Card className="ft-card-hover shadow-sm h-fit">
          <CardHeader title="Version history" description="Saving creates a new version; old versions stay linked to past orders." />
          <CardBody>
            {history.length === 0 ? (
              <p className="text-sm text-muted">No versions yet.</p>
            ) : (
              <ol className="space-y-2 text-sm">
                {history.map((h) => (
                  <li key={h.id} className="flex items-center justify-between hover:bg-brand-50/30 rounded-lg p-2 transition-colors">
                    <span>
                      v{h.version} · {f.date(h.createdAt)}
                    </span>
                    {h.isActive ? <Badge tone="green">Active</Badge> : null}
                  </li>
                ))}
              </ol>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
