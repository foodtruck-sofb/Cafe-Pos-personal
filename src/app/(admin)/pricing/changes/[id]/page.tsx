import { notFound } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { Download } from "lucide-react";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { getSettings, listChannels, taxRatesByCategory } from "@/server/services/business";
import { variantCosts } from "@/server/services/inventory";
import { computeContribution } from "@/lib/pricing/economics";
import { formatters, humanize } from "@/lib/format";
import { formatBps } from "@/lib/money";
import { Badge, Card, Notice, PageHeader } from "@/components/ui/layout";
import { LinkButton } from "@/components/ui/button";
import { BATCH_TONE } from "../page";
import { BatchActions, ConfirmManual } from "./batch-actions";

export const metadata = { title: "Price change" };

const ITEM_TONE: Record<string, "neutral" | "amber" | "green" | "red" | "blue"> = {
  draft: "neutral",
  pending: "blue",
  published: "green",
  manually_confirmed: "green",
  failed: "red",
  unsupported: "red",
  manual_action_required: "amber",
};

export default async function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePermission("pricing.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [batch] = await db.select().from(s.priceChangeBatches).where(and(eq(s.priceChangeBatches.id, id), eq(s.priceChangeBatches.businessId, actor.businessId)));
  if (!batch) notFound();
  const settings = await getSettings(db, actor.businessId);
  const items = await db.select().from(s.priceChangeItems).where(eq(s.priceChangeItems.batchId, id));
  const variantIds = items.filter((i) => i.itemType === "variant").map((i) => i.itemId);
  const [names, channels, costs, taxMap] = await Promise.all([
    variantIds.length
      ? db
          .select({ id: s.productVariants.id, product: s.products.name, variant: s.productVariants.name, taxCategoryId: s.products.taxCategoryId })
          .from(s.productVariants)
          .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
          .where(inArray(s.productVariants.id, variantIds))
      : Promise.resolve([]),
    listChannels(db, actor.businessId),
    variantCosts(db, actor.businessId, variantIds),
    taxRatesByCategory(db, actor.businessId),
  ]);
  const f = formatters(settings);
  const rows = items.map((it) => {
    const n = names.find((x) => x.id === it.itemId);
    const ch = channels.find((c) => c.id === it.channelId)!;
    const c = costs.get(it.itemId);
    const taxBps = (taxMap.get(n?.taxCategoryId ?? settings.defaultTaxCategoryId ?? "") ?? []).reduce((a, r) => a + r.rateBps, 0);
    const econ = (price: number) =>
      computeContribution({ pricePaise: price, pricesIncludeTax: settings.pricesIncludeTax, taxRateBps: taxBps, foodCostPaise: c ? Math.round(c.foodPaise) : 0, packagingCostPaise: c ? Math.round(c.packagingPaise) : 0, channel: ch });
    const now = econ(it.newPricePaise);
    return {
      it,
      name: n ? `${n.product}${n.variant !== "Regular" ? ` (${n.variant})` : ""}` : "Modifier option",
      channel: ch,
      diff: it.newPricePaise - (it.oldPricePaise ?? 0),
      pct: it.oldPricePaise ? Math.round(((it.newPricePaise - it.oldPricePaise) / it.oldPricePaise) * 10_000) : null,
      hasCost: !!c,
      econ: now,
      oldMargin: it.oldPricePaise !== null && c ? econ(it.oldPricePaise).marginBps : null,
      belowMin: !!c && now.marginBps !== null && now.marginBps < settings.minMarginBps,
    };
  });
  const needsManual = rows.some((r) => r.it.status === "manual_action_required");

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        crumbs={[{ label: "Price changes", href: "/pricing/changes" }, { label: batch.name }]}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {batch.name} <Badge tone={BATCH_TONE[batch.status]}>{humanize(batch.status)}</Badge>
          </span>
        }
        description={`${batch.reason ?? "No reason given"} · ${batch.effectiveAt ? `effective ${f.dateTime(batch.effectiveAt)}` : "effective when published"}`}
        actions={
          <>
            <LinkButton href={`/api/export/price-batch/${id}`} variant="secondary" className="shadow-sm">
              <Download className="size-4" /> Export CSV
            </LinkButton>
            <BatchActions batchId={id} status={batch.status} canApprove={can(actor, "pricing.approve")} requiresApproval={batch.requiresApproval} />
          </>
        }
      />
      {rows.some((r) => r.belowMin) ? (
        <div className="mb-4 ft-fade-in">
          <Notice tone="amber" title="Some prices fall below your minimum margin">Check the highlighted rows before approving.</Notice>
        </div>
      ) : null}
      {needsManual ? (
        <div className="mb-4 ft-fade-in">
          <Notice tone="amber" title="Manual action required on delivery platforms">
            These prices are applied in this system, but the platform has no verified price API connected. Update them in the partner portal (use Export CSV), then confirm each row.
          </Notice>
        </div>
      ) : null}
      <Card className="ft-card-hover shadow-sm overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted uppercase">
              <th className="px-4 py-2.5">Item</th>
              <th className="px-3 py-2.5">Channel</th>
              <th className="px-3 py-2.5 text-right">Current</th>
              <th className="px-3 py-2.5 text-right">New</th>
              <th className="px-3 py-2.5 text-right">Change</th>
              <th className="px-3 py-2.5 text-right">Fees</th>
              <th className="px-3 py-2.5 text-right">Contribution</th>
              <th className="px-3 py-2.5 text-right">Margin</th>
              <th className="px-4 py-2.5">Publication</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/60">
            {rows.map((r) => (
              <tr key={r.it.id} className={`border-b border-line last:border-0 hover:bg-brand-50/30 transition-colors ${r.belowMin ? "bg-red-50/60" : ""}`}>
                <td className="px-4 py-2.5 font-medium">{r.name}</td>
                <td className="px-3 py-2.5">{r.channel.name}</td>
                <td className="tabular px-3 py-2.5 text-right">{r.it.oldPricePaise !== null ? f.money(r.it.oldPricePaise) : "—"}</td>
                <td className="tabular px-3 py-2.5 text-right font-semibold">{f.money(r.it.newPricePaise)}</td>
                <td className={`tabular px-3 py-2.5 text-right ${r.diff > 0 ? "text-emerald-700" : "text-red-700"}`}>
                  {r.diff > 0 ? "+" : ""}
                  {f.money(r.diff)}
                  {r.pct !== null ? ` (${r.pct > 0 ? "+" : ""}${formatBps(r.pct)})` : ""}
                </td>
                <td className="tabular px-3 py-2.5 text-right text-muted">{f.money(r.econ.commissionPaise + r.econ.taxOnCommissionPaise + r.econ.fixedFeePaise + r.econ.paymentFeePaise)}</td>
                <td className="tabular px-3 py-2.5 text-right">{r.hasCost ? f.money(r.econ.contributionPaise) : "No recipe"}</td>
                <td className="tabular px-3 py-2.5 text-right">
                  {r.econ.marginBps !== null && r.hasCost ? `${r.oldMargin !== null ? `${formatBps(r.oldMargin, 0)} → ` : ""}${formatBps(r.econ.marginBps, 0)}` : "—"}
                </td>
                <td className="px-4 py-2.5">
                  <Badge tone={ITEM_TONE[r.it.status] ?? "neutral"}>{humanize(r.it.status)}</Badge>
                  {r.it.statusDetail ? <p className="mt-1 max-w-xs text-xs text-muted">{r.it.statusDetail}</p> : null}
                  {r.it.status === "manual_action_required" ? <ConfirmManual itemId={r.it.id} /> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
