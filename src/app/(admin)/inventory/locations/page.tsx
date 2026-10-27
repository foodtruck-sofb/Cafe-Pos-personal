import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { inventoryLocations } from "@/server/services/inventory-queries";
import { humanize } from "@/lib/format";
import { Badge, Card, PageHeader } from "@/components/ui/layout";
import { InventoryTabs } from "../inventory-tabs";
import { AddLocation } from "./add-location";

export const metadata = { title: "Inventory locations" };

export default async function LocationsPage() {
  const actor = await requirePermission("inventory.view");
  const locations = await inventoryLocations(db, actor.businessId);
  return (
    <div className="ft-reveal space-y-6">
      <PageHeader title="Inventory" description="Where stock is kept: the truck, a commissary kitchen, a store room. Sales deduct from the default location." actions={can(actor, "inventory.adjust") ? <AddLocation /> : null} />
      <InventoryTabs active="locations" />
      <Card className="ft-card-hover shadow-sm">
        <ul className="divide-y divide-line">
          {locations.map((l) => (
            <li key={l.id} className="flex items-center justify-between px-5 py-3 hover:bg-brand-50/30 transition-colors">
              <span className="font-medium">{l.name}</span>
              <span className="flex flex-wrap gap-2">
                <Badge>{humanize(l.kind)}</Badge>
                {l.isDefault ? <Badge tone="green">Default (sales deduct here)</Badge> : null}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
