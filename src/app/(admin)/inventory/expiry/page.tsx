import Link from "next/link";
import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { getSettings } from "@/server/services/business";
import { expiringLots } from "@/server/services/inventory-queries";
import { formatters } from "@/lib/format";
import { businessDay } from "@/lib/time";
import { Badge, Card, EmptyState, Notice, PageHeader } from "@/components/ui/layout";
import { DataTable } from "@/components/ui/data-table";
import { InventoryTabs } from "../inventory-tabs";

export const metadata = { title: "Expiry" };

export default async function ExpiryPage() {
  const actor = await requirePermission("inventory.view");
  const settings = await getSettings(db, actor.businessId);
  const lots = await expiringLots(db, actor.businessId, Math.max(7, settings.expiryAlertDays));
  const today = businessDay(new Date(), settings.timezone);
  const f = formatters(settings);
  return (
    <div className="ft-reveal space-y-6">
      <PageHeader title="Inventory" description="Received batches with an expiry date in the next 7 days or already past." />
      <InventoryTabs active="expiry" />
      <div className="mb-4 ft-fade-in">
        <Notice tone="blue">
          Expiry tracking is per received batch. Stock isn&apos;t depleted batch-by-batch, so a listed batch may already be used — confirm on the shelf, then record
          any write-off as “Expired”.
        </Notice>
      </div>
      <Card className="ft-card-hover shadow-sm">
        <DataTable
          rows={lots}
          rowKey={(r) => r.lot.id}
          empty={<EmptyState title="Nothing expiring soon" />}
          columns={[
            { key: "ing", header: "Ingredient", mobile: "title", cell: (r) => <Link className="hover:underline" href={`/inventory/ingredients/${r.lot.ingredientId}`}>{r.ingredient}</Link> },
            { key: "exp", header: "Expires", cell: (r) => <span className="inline-flex items-center gap-2">{f.date(r.lot.expiresOn)} {r.lot.expiresOn! < today ? <Badge tone="red">Expired</Badge> : r.lot.expiresOn === today ? <Badge tone="amber">Today</Badge> : null}</span> },
            { key: "qty", header: "Received qty", align: "right", cell: (r) => <span className="tabular">{f.qty(Number(r.lot.quantityReceived), r.unit)}</span> },
            { key: "rcv", header: "Received", cell: (r) => f.date(r.lot.receivedAt) },
            { key: "loc", header: "Location", cell: (r) => r.location },
          ]}
        />
      </Card>
    </div>
  );
}
