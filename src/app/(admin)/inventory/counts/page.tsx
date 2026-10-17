import { desc, eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { getSettings } from "@/server/services/business";
import { inventoryLocations } from "@/server/services/inventory-queries";
import { formatters, humanize } from "@/lib/format";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/layout";
import { DataTable } from "@/components/ui/data-table";
import { InventoryTabs } from "../inventory-tabs";
import { StartCount } from "./start-count";

export const metadata = { title: "Stocktakes" };

export default async function CountsPage() {
  const actor = await requirePermission("inventory.view");
  const settings = await getSettings(db, actor.businessId);
  const [counts, locations] = await Promise.all([
    db
      .select({ c: s.stockCounts, location: s.inventoryLocations.name, by: s.users.name })
      .from(s.stockCounts)
      .innerJoin(s.inventoryLocations, eq(s.inventoryLocations.id, s.stockCounts.locationId))
      .leftJoin(s.users, eq(s.users.id, s.stockCounts.startedBy))
      .where(eq(s.stockCounts.businessId, actor.businessId))
      .orderBy(desc(s.stockCounts.createdAt))
      .limit(50),
    inventoryLocations(db, actor.businessId),
  ]);
  const f = formatters(settings);
  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        title="Inventory"
        description="Count what's physically there. Posting a count records variances against live stock as ledger movements."
        actions={can(actor, "inventory.adjust") ? <StartCount locations={locations.map((l) => ({ id: l.id, name: l.name }))} /> : null}
      />
      <InventoryTabs active="counts" />
      <Card className="ft-card-hover shadow-sm">
        <DataTable
          rows={counts}
          rowKey={(r) => r.c.id}
          rowHref={(r) => `/inventory/counts/${r.c.id}`}
          empty={<EmptyState title="No stocktakes yet" description="Start a count at closing time or weekly." />}
          columns={[
            { key: "date", header: "Started", mobile: "title", cell: (r) => f.dateTime(r.c.createdAt) },
            { key: "loc", header: "Location", cell: (r) => r.location },
            { key: "by", header: "By", cell: (r) => r.by ?? "—" },
            { key: "status", header: "Status", cell: (r) => <Badge tone={r.c.status === "posted" ? "green" : r.c.status === "in_progress" ? "amber" : "neutral"}>{humanize(r.c.status)}</Badge> },
            { key: "posted", header: "Posted", cell: (r) => f.dateTime(r.c.postedAt) },
          ]}
        />
      </Card>
    </div>
  );
}
