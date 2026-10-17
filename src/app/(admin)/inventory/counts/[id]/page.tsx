import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { getSettings } from "@/server/services/business";
import { formatters } from "@/lib/format";
import { Notice, PageHeader } from "@/components/ui/layout";
import { CountSheet } from "./count-sheet";

export const metadata = { title: "Stocktake" };

export default async function CountPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePermission("inventory.view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [count] = await db
    .select({ c: s.stockCounts, location: s.inventoryLocations.name })
    .from(s.stockCounts)
    .innerJoin(s.inventoryLocations, eq(s.inventoryLocations.id, s.stockCounts.locationId))
    .where(and(eq(s.stockCounts.id, id), eq(s.stockCounts.businessId, actor.businessId)));
  if (!count) notFound();
  const lines = await db
    .select({ l: s.stockCountLines, name: s.ingredients.name, unit: s.ingredients.baseUnit, category: s.ingredients.category, avg: s.ingredients.avgCostPaise })
    .from(s.stockCountLines)
    .innerJoin(s.ingredients, eq(s.ingredients.id, s.stockCountLines.ingredientId))
    .where(eq(s.stockCountLines.countId, id))
    .orderBy(asc(s.ingredients.category), asc(s.ingredients.name));
  const settings = await getSettings(db, actor.businessId);
  const f = formatters(settings);
  const editable = count.c.status === "in_progress" && can(actor, "inventory.adjust");
  return (
    <>
      <PageHeader crumbs={[{ label: "Stocktakes", href: "/inventory/counts" }, { label: f.dateTime(count.c.createdAt) }]} title={`Stocktake · ${count.location}`} description={`Started ${f.dateTime(count.c.createdAt)}`} />
      {count.c.status === "posted" ? (
        <div className="mb-4">
          <Notice tone="green" title="Posted">
            Variances were recorded in the stock ledger on {f.dateTime(count.c.postedAt)}.
          </Notice>
        </div>
      ) : null}
      <CountSheet
        countId={id}
        editable={editable}
        currency={settings.currency}
        locale={settings.locale}
        lines={lines.map((r) => ({ ingredientId: r.l.ingredientId, name: r.name, unit: r.unit, category: r.category, expected: Number(r.l.expectedQuantity), counted: r.l.countedQuantity === null ? null : Number(r.l.countedQuantity), avg: r.avg }))}
      />
    </>
  );
}
