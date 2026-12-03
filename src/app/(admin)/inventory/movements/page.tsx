import Link from "next/link";
import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { getSettings } from "@/server/services/business";
import { movementList, MOVEMENT_LABEL } from "@/server/services/inventory-queries";
import { rangeFromParams } from "@/server/range";
import { rangeBounds } from "@/lib/time";
import { formatters } from "@/lib/format";
import { Card, EmptyState, PageHeader } from "@/components/ui/layout";
import { DataTable, Pagination, parseListParams } from "@/components/ui/data-table";
import { FilterSelect } from "@/components/ui/client";
import { DateRangeFilter } from "@/components/date-range";
import { InventoryTabs } from "../inventory-tabs";

export const metadata = { title: "Stock ledger" };

export default async function MovementsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePermission("inventory.view");
  const sp = await searchParams;
  const settings = await getSettings(db, actor.businessId);
  const lp = parseListParams(sp, { sorts: [], defaultSort: "", pageSize: 50 });
  const { range } = rangeFromParams(sp, settings.timezone, "all");
  const bounds = range ? rangeBounds(range, settings.timezone) : null;
  const { rows, total } = await movementList(db, actor.businessId, { type: lp.get("type"), from: bounds?.start, to: bounds?.end, page: lp.page, pageSize: lp.pageSize });
  const f = formatters(settings);
  return (
    <>
      <PageHeader title="Inventory" description="The stock ledger is append-only: every change has a source, quantity, cost, person and reason." />
      <InventoryTabs active="movements" />
      <div className="mb-4 flex flex-col gap-3">
        <DateRangeFilter defaultPreset="all" allowAll />
        <FilterSelect param="type" label="Movement type" options={Object.entries(MOVEMENT_LABEL).map(([value, label]) => ({ value, label }))} />
      </div>
      <Card>
        <DataTable
          rows={rows}
          rowKey={(r) => r.m.id}
          empty={<EmptyState title="No stock movements" />}
          columns={[
            { key: "when", header: "When", mobile: "title", cell: (r) => f.dateTime(r.m.createdAt) },
            { key: "ingredient", header: "Ingredient", cell: (r) => <Link className="hover:underline" href={`/inventory/ingredients/${r.m.ingredientId}`}>{r.ingredient}</Link> },
            { key: "type", header: "Type", cell: (r) => MOVEMENT_LABEL[r.m.type] ?? r.m.type },
            { key: "qty", header: "Qty", align: "right", cell: (r) => <span className={`tabular ${Number(r.m.quantity) < 0 ? "text-red-700" : "text-lime-700"}`}>{Number(r.m.quantity) > 0 ? "+" : ""}{f.qty(Number(r.m.quantity), r.unit)}</span> },
            { key: "value", header: "Value", align: "right", cell: (r) => <span className="tabular">{f.money(r.m.totalCostPaise)}</span> },
            { key: "source", header: "Source", cell: (r) => (r.m.sourceType === "order" ? <Link className="hover:underline" href={`/orders/${r.m.sourceId}`}>Order</Link> : (r.m.sourceType ?? "—")) },
            { key: "by", header: "By / reason", cell: (r) => <span className="text-muted">{[r.actor, r.m.reason].filter(Boolean).join(" · ") || "System"}</span> },
          ]}
        />
        <Pagination basePath="/inventory/movements" params={lp.params} page={lp.page} pageSize={lp.pageSize} total={total} />
      </Card>
    </>
  );
}
