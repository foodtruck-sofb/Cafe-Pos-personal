import Link from "next/link";
import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { getSettings } from "@/server/services/business";
import { reorderSuggestions } from "@/server/services/stock";
import { formatters } from "@/lib/format";
import { Card, EmptyState, PageHeader } from "@/components/ui/layout";
import { DataTable } from "@/components/ui/data-table";
import { LinkButton } from "@/components/ui/button";
import { InventoryTabs } from "../inventory-tabs";

export const metadata = { title: "Reorder" };

export default async function ReorderPage() {
  const actor = await requirePermission("inventory.view");
  const settings = await getSettings(db, actor.businessId);
  const rows = await reorderSuggestions(db, actor.businessId);
  const f = formatters(settings);
  return (
    <>
      <PageHeader
        title="Inventory"
        description="Items at or below their reorder level, with a suggested quantity (reorder quantity, or enough to reach twice the reorder level)."
        actions={can(actor, "purchasing.manage") && rows.length ? <LinkButton href="/purchasing/new?fromReorder=1">Create purchase order</LinkButton> : null}
      />
      <InventoryTabs active="reorder" />
      <Card>
        <DataTable
          rows={rows}
          rowKey={(r) => r.ingredient.id}
          empty={<EmptyState title="Nothing to reorder" description="Set reorder levels on ingredients to get suggestions here." />}
          columns={[
            { key: "ing", header: "Ingredient", mobile: "title", cell: (r) => <Link className="hover:underline" href={`/inventory/ingredients/${r.ingredient.id}`}>{r.ingredient.name}</Link> },
            { key: "on", header: "On hand", align: "right", cell: (r) => <span className="tabular">{f.qty(r.onHand, r.ingredient.baseUnit)}</span> },
            { key: "lvl", header: "Reorder level", align: "right", cell: (r) => <span className="tabular">{f.qty(r.ingredient.reorderLevel ?? 0, r.ingredient.baseUnit)}</span> },
            { key: "sug", header: "Suggested", align: "right", cell: (r) => <span className="tabular font-medium">{f.qty(r.suggested, r.ingredient.baseUnit)}</span> },
            { key: "cost", header: "Est. cost", align: "right", cell: (r) => <span className="tabular">{r.estimatedCostPaise ? f.money(r.estimatedCostPaise) : "—"}</span> },
          ]}
        />
      </Card>
    </>
  );
}
