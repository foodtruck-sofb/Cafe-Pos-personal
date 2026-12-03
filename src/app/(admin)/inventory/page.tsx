import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { getSettings } from "@/server/services/business";
import { inventoryLocations, stockList } from "@/server/services/inventory-queries";
import { formatters, humanize } from "@/lib/format";
import { AlertTriangle, Boxes, PackageX } from "lucide-react";
import { cn } from "@/lib/cn";
import { Badge, Card, EmptyState, PageHeader, StatCard } from "@/components/ui/layout";
import { DataTable, parseListParams } from "@/components/ui/data-table";
import { FilterSelect, SearchBox, ActiveFilterChips } from "@/components/ui/client";
import { InventoryTabs } from "./inventory-tabs";
import { StockToolbar } from "./stock-dialogs";

export const metadata = { title: "Inventory" };

export default async function InventoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePermission("inventory.view");
  const sp = await searchParams;
  const lp = parseListParams(sp, { sorts: [], defaultSort: "" });
  const settings = await getSettings(db, actor.businessId);
  const [rows, locations, units] = await Promise.all([
    stockList(db, actor.businessId, { q: lp.q, kind: lp.get("kind"), status: lp.get("status"), locationId: lp.get("location") }),
    inventoryLocations(db, actor.businessId),
    db
      .select({
        ingredientId: s.ingredientUnits.ingredientId,
        name: s.ingredientUnits.name,
        factor: s.ingredientUnits.factor,
      })
      .from(s.ingredientUnits)
      .innerJoin(s.ingredients, eq(s.ingredients.id, s.ingredientUnits.ingredientId))
      .where(eq(s.ingredients.businessId, actor.businessId)),
  ]);
  const f = formatters(settings);
  const totalValue = rows.reduce((a, r) => a + r.valuePaise, 0);
  const low = rows.filter((r) => r.state === "low").length;
  const out = rows.filter((r) => r.state === "out").length;

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        title="Inventory"
        description="Ingredient and packaging stock, driven by an auditable ledger. Sales deduct stock automatically from recipes."
        actions={
          <StockToolbar
            canAdjust={can(actor, "inventory.adjust")}
            locations={locations.map((l) => ({ id: l.id, name: l.name }))}
            ingredients={rows.map((r) => ({ id: r.id, name: r.name, baseUnit: r.baseUnit, units: units.filter((u) => u.ingredientId === r.id).map((u) => ({ name: u.name, factor: u.factor })) }))}
          />
        }
      />
      <InventoryTabs active="stock" />
      <div className="mb-5 grid gap-3 sm:grid-cols-3 ft-reveal">
        <StatCard
          label="Stock Value (Avg Cost)"
          value={f.money(totalValue)}
          sub="Weighted-average cost × quantity on hand"
          icon={Boxes}
          iconTone="emerald"
          tone="good"
        />
        <StatCard
          label="Low Stock Alerts"
          value={low}
          sub="Ingredients nearing depletion"
          tone={low ? "warn" : "default"}
          icon={AlertTriangle}
          iconTone="amber"
          href="/inventory?status=low"
        />
        <StatCard
          label="Out of Stock Items"
          value={out}
          sub="Depleted stock blocking recipes"
          tone={out ? "bad" : "default"}
          icon={PackageX}
          iconTone="rose"
          href="/inventory?status=low"
        />
      </div>
      <div className="mb-4 flex flex-col gap-2 ft-reveal">
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox placeholder="Search ingredients" />
          <FilterSelect param="kind" label="Type" options={[{ value: "ingredient", label: "Ingredients" }, { value: "packaging", label: "Packaging" }, { value: "supply", label: "Supplies" }]} />
          <FilterSelect param="status" label="Stock" options={[{ value: "low", label: "Low / out only" }, { value: "inactive", label: "Inactive items" }]} />
          {locations.length > 1 ? <FilterSelect param="location" label="Location" options={locations.map((l) => ({ value: l.id, label: l.name }))} /> : null}
        </div>
        <ActiveFilterChips
          labels={{
            kind: { ingredient: "Ingredients", packaging: "Packaging", supply: "Supplies" },
            status: { low: "Low / Out only", inactive: "Inactive items" },
            location: Object.fromEntries(locations.map((l) => [l.id, l.name])),
          }}
        />
      </div>
      <Card className="ft-card-hover shadow-sm">
        <DataTable
          rows={rows}
          rowKey={(r) => r.id}
          rowHref={(r) => `/inventory/ingredients/${r.id}`}
          empty={<EmptyState title="No ingredients" description="Add ingredients, then record opening stock with its cost." />}
          columns={[
            { key: "name", header: "Ingredient", mobile: "title", cell: (r) => r.name },
            { key: "category", header: "Category", cell: (r) => r.category ?? "—" },
            { key: "kind", header: "Type", cell: (r) => humanize(r.kind) },
            {
              key: "onHand",
              header: "On hand & Level",
              align: "right",
              cell: (r) => {
                const reorder = r.reorderLevel ?? 0;
                const ratio = reorder > 0 ? Math.min(100, Math.round((r.onHand / (reorder * 2)) * 100)) : 100;
                return (
                  <div className="flex flex-col items-end gap-1">
                    <span className="tabular font-semibold text-ink">{f.qty(r.onHand, r.baseUnit)}</span>
                    <div className="h-1.5 w-16 overflow-hidden rounded-full bg-canvas-alt border border-line-subtle">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          r.state === "out"
                            ? "bg-rose-500"
                            : r.state === "low"
                              ? "bg-amber-500"
                              : "bg-lime-600",
                        )}
                        style={{ width: `${r.state === "out" ? 5 : Math.max(10, ratio)}%` }}
                      />
                    </div>
                  </div>
                );
              },
            },
            { key: "reorder", header: "Reorder at", align: "right", cell: (r) => (r.reorderLevel !== null ? <span className="tabular">{f.qty(r.reorderLevel, r.baseUnit)}</span> : "—") },
            { key: "cost", header: "Avg cost", align: "right", cell: (r) => <span className="tabular">{r.avgCostPaise ? `${f.money(Math.round(r.avgCostPaise * (r.baseUnit === "pc" ? 1 : 1000)))}/${r.baseUnit === "pc" ? "pc" : r.baseUnit === "g" ? "kg" : "L"}` : <Badge tone="amber">No cost</Badge>}</span> },
            { key: "value", header: "Value", align: "right", cell: (r) => <span className="tabular font-semibold text-ink">{f.money(r.valuePaise)}</span> },
            {
              key: "state",
              header: "Status",
              cell: (r) => (
                r.state === "out" ? (
                  <Badge tone="red">Out of stock</Badge>
                ) : r.state === "low" ? (
                  <Badge tone="amber">Low stock</Badge>
                ) : (
                  <Badge tone="green">In stock</Badge>
                )
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
