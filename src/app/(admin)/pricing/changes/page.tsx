import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { getSettings } from "@/server/services/business";
import { formatters, humanize } from "@/lib/format";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/layout";
import { DataTable } from "@/components/ui/data-table";
import { PricingTabs } from "../pricing-tabs";

export const metadata = { title: "Price changes" };

export const BATCH_TONE: Record<string, "neutral" | "amber" | "green" | "red" | "blue"> = {
  draft: "neutral",
  pending_approval: "amber",
  approved: "blue",
  published: "green",
  partially_published: "amber",
  rejected: "red",
};

export default async function ChangesPage() {
  const actor = await requirePermission("pricing.manage");
  const settings = await getSettings(db, actor.businessId);
  const rows = await db
    .select({ b: s.priceChangeBatches, by: s.users.name, n: sql<number>`(select count(*) from price_change_items i where i.batch_id = ${s.priceChangeBatches.id})` })
    .from(s.priceChangeBatches)
    .leftJoin(s.users, eq(s.users.id, s.priceChangeBatches.createdBy))
    .where(eq(s.priceChangeBatches.businessId, actor.businessId))
    .orderBy(desc(s.priceChangeBatches.createdAt))
    .limit(100);
  const f = formatters(settings);
  return (
    <div className="ft-reveal space-y-6">
      <PageHeader title="Menu Pricing" description="Draft → validate → approve (for big changes) → publish. Every publication is recorded per channel." />
      <PricingTabs active="changes" />
      <Card className="ft-card-hover shadow-sm">
        <DataTable
          rows={rows}
          rowKey={(r) => r.b.id}
          rowHref={(r) => `/pricing/changes/${r.b.id}`}
          empty={<EmptyState title="No price changes yet" description="Edit prices in the matrix and save them as a draft." />}
          columns={[
            { key: "name", header: "Change", mobile: "title", cell: (r) => r.b.name },
            { key: "n", header: "Prices", align: "right", cell: (r) => Number(r.n) },
            { key: "status", header: "Status", cell: (r) => <Badge tone={BATCH_TONE[r.b.status]}>{humanize(r.b.status)}</Badge> },
            { key: "appr", header: "Approval", cell: (r) => (r.b.requiresApproval ? "Required" : "Not needed") },
            { key: "by", header: "Created", cell: (r) => `${f.dateTime(r.b.createdAt)} · ${r.by ?? ""}` },
            { key: "eff", header: "Effective", cell: (r) => (r.b.effectiveAt ? f.dateTime(r.b.effectiveAt) : "On publish") },
          ]}
        />
      </Card>
    </div>
  );
}
