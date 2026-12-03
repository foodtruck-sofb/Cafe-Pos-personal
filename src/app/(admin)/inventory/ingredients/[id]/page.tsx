import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { getSettings } from "@/server/services/business";
import { inventoryLocations, movementList, MOVEMENT_LABEL } from "@/server/services/inventory-queries";
import { formatters } from "@/lib/format";
import { Card, CardBody, CardHeader, DescriptionList, PageHeader } from "@/components/ui/layout";
import { DataTable, Pagination, parseListParams } from "@/components/ui/data-table";
import { IngredientEditButton } from "./edit-button";

export const metadata = { title: "Ingredient" };

export default async function IngredientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePermission("inventory.view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sp = await searchParams;
  const lp = parseListParams(sp, { sorts: [], defaultSort: "", pageSize: 30 });
  const [ing] = await db.select().from(s.ingredients).where(and(eq(s.ingredients.id, id), eq(s.ingredients.businessId, actor.businessId)));
  if (!ing) notFound();
  const settings = await getSettings(db, actor.businessId);
  const [units, levels, locations, moves, supplierPrices, usedIn, [{ n: movementCount }]] = await Promise.all([
    db.select().from(s.ingredientUnits).where(eq(s.ingredientUnits.ingredientId, id)),
    db.select().from(s.stockLevels).where(eq(s.stockLevels.ingredientId, id)),
    inventoryLocations(db, actor.businessId),
    movementList(db, actor.businessId, { ingredientId: id, page: lp.page, pageSize: lp.pageSize }),
    db
      .select({ item: s.supplierItems, supplier: s.suppliers.name })
      .from(s.supplierItems)
      .innerJoin(s.suppliers, eq(s.suppliers.id, s.supplierItems.supplierId))
      .where(eq(s.supplierItems.ingredientId, id)),
    db
      .select({ product: s.products.name, variant: s.productVariants.name, variantId: s.productVariants.id, qty: s.recipeLines.quantity, yieldPortions: s.recipeVersions.yieldPortions })
      .from(s.recipeLines)
      .innerJoin(s.recipeVersions, and(eq(s.recipeVersions.id, s.recipeLines.recipeVersionId), eq(s.recipeVersions.isActive, true)))
      .innerJoin(s.productVariants, eq(s.productVariants.id, s.recipeVersions.variantId))
      .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
      .where(eq(s.recipeLines.ingredientId, id)),
    db.select({ n: sql<number>`count(*)` }).from(s.stockMovements).where(eq(s.stockMovements.ingredientId, id)),
  ]);
  const f = formatters(settings);
  const onHand = levels.reduce((a, l) => a + Number(l.quantity), 0);
  const per = ing.baseUnit === "pc" ? 1 : 1000;
  const perLabel = ing.baseUnit === "pc" ? "pc" : ing.baseUnit === "g" ? "kg" : "L";

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        crumbs={[{ label: "Inventory", href: "/inventory" }, { label: ing.name }]}
        title={ing.name}
        description={`${ing.kind} · base unit ${ing.baseUnit}${ing.isActive ? "" : " · inactive"}`}
        actions={
          can(actor, "inventory.adjust") ? (
            <IngredientEditButton
              locked={Number(movementCount) > 0}
              ingredient={{
                id: ing.id,
                name: ing.name,
                sku: ing.sku ?? "",
                kind: ing.kind,
                baseUnit: ing.baseUnit,
                category: ing.category ?? "",
                reorderLevel: ing.reorderLevel?.toString() ?? "",
                reorderQuantity: ing.reorderQuantity?.toString() ?? "",
                shelfLifeDays: ing.shelfLifeDays?.toString() ?? "",
                storageNotes: ing.storageNotes ?? "",
                isActive: ing.isActive,
                units: units.map((u) => ({ name: u.name, factor: String(u.factor) })),
              }}
              locations={locations.map((l) => ({ id: l.id, name: l.name }))}
              unitsForStock={units.map((u) => ({ name: u.name, factor: u.factor }))}
            />
          ) : null
        }
      />
      <div className="grid gap-6 lg:grid-cols-3 ft-reveal">
        <Card className="ft-card-hover shadow-sm">
          <CardHeader title="Stock" />
          <CardBody>
            <DescriptionList
              items={[
                { label: "On hand", value: f.qty(Math.round(onHand * 1000) / 1000, ing.baseUnit) },
                { label: "Weighted avg. cost", value: ing.avgCostPaise ? `${f.money(Math.round(ing.avgCostPaise * per))} / ${perLabel}` : "No cost yet" },
                { label: "Last purchase cost", value: ing.lastCostPaise ? `${f.money(Math.round(ing.lastCostPaise * per))} / ${perLabel}` : "—" },
                { label: "Stock value", value: f.money(Math.max(0, Math.round(onHand * ing.avgCostPaise))) },
                { label: "Reorder level", value: ing.reorderLevel !== null ? f.qty(ing.reorderLevel, ing.baseUnit) : "Not set" },
                { label: "Shelf life", value: ing.shelfLifeDays ? `${ing.shelfLifeDays} days` : "—" },
                ...levels.map((l) => ({ label: locations.find((x) => x.id === l.locationId)?.name ?? "Location", value: f.qty(Number(l.quantity), ing.baseUnit) })),
              ]}
            />
            {ing.storageNotes ? <p className="mt-4 text-sm text-muted">{ing.storageNotes}</p> : null}
          </CardBody>
        </Card>
        <Card className="ft-card-hover shadow-sm">
          <CardHeader title="Used in recipes" />
          <CardBody>
            {usedIn.length === 0 ? (
              <p className="text-sm text-muted">Not used in any active recipe.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {usedIn.map((u) => (
                  <li key={u.variantId} className="flex justify-between gap-2 hover:bg-brand-50/30 rounded-lg p-2 transition-colors">
                    <Link href={`/recipes/${u.variantId}`} className="hover:underline">
                      {u.product}
                      {u.variant !== "Regular" ? ` (${u.variant})` : ""}
                    </Link>
                    <span className="tabular text-muted">{f.qty(Math.round((u.qty / u.yieldPortions) * 1000) / 1000, ing.baseUnit)}/portion</span>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
        <Card className="ft-card-hover shadow-sm">
          <CardHeader title="Supplier prices" />
          <CardBody>
            {supplierPrices.length === 0 ? (
              <p className="text-sm text-muted">No supplier prices yet. Add them under Suppliers.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {supplierPrices.map((p) => (
                  <li key={p.item.id} className="flex justify-between gap-2 hover:bg-brand-50/30 rounded-lg p-2 transition-colors">
                    <span>{p.supplier}</span>
                    <span className="tabular">
                      {f.money(p.item.pricePaise)} / {p.item.purchaseUnit}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
      <Card className="ft-card-hover shadow-sm mt-6">
        <CardHeader title="Stock ledger" description="Every movement for this ingredient, newest first." />
        <DataTable
          rows={moves.rows}
          rowKey={(r) => r.m.id}
          columns={[
            { key: "when", header: "When", mobile: "title", cell: (r) => f.dateTime(r.m.createdAt) },
            { key: "type", header: "Type", cell: (r) => MOVEMENT_LABEL[r.m.type] ?? r.m.type },
            { key: "qty", header: "Qty", align: "right", cell: (r) => <span className={`tabular ${Number(r.m.quantity) < 0 ? "text-red-700" : "text-lime-700"}`}>{Number(r.m.quantity) > 0 ? "+" : ""}{f.qty(Number(r.m.quantity), r.unit)}</span> },
            { key: "bal", header: "Balance", align: "right", cell: (r) => (r.m.balanceAfter !== null ? <span className="tabular">{f.qty(Number(r.m.balanceAfter), r.unit)}</span> : "—") },
            { key: "cost", header: "Value", align: "right", cell: (r) => <span className="tabular">{f.money(r.m.totalCostPaise)}</span> },
            { key: "loc", header: "Location", cell: (r) => r.location },
            { key: "by", header: "By / reason", cell: (r) => <span className="text-muted">{[r.actor, r.m.reason].filter(Boolean).join(" · ") || "System"}</span> },
          ]}
        />
        <Pagination basePath={`/inventory/ingredients/${id}`} params={lp.params} page={lp.page} pageSize={lp.pageSize} total={moves.total} />
      </Card>
    </div>
  );
}
