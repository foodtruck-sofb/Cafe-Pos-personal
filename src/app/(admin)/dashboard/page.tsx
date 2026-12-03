import Link from "next/link";
import { AlertTriangle, ChefHat, Gauge, PackageOpen, Plus, Receipt, ShoppingCart, UtensilsCrossed, Wallet } from "lucide-react";
import { and, eq, inArray } from "drizzle-orm";
import { cn } from "@/lib/cn";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { getSettings, listChannels } from "@/server/services/business";
import { getDashboardData } from "@/server/services/dashboard";
import { rangeFromParams } from "@/server/range";
import { formatters } from "@/lib/format";
import { Notice } from "@/components/ui/layout";
import { DateRangeFilter } from "@/components/date-range";
import { FilterSelect } from "@/components/ui/client";
import { OrderStatusBadge } from "@/components/status-badges";
import { HorizontalCategoryBarChart, HourlyBarChart, RevenueTrendChart } from "@/components/dashboard/dashboard-charts-dynamic";
import { Donut, KpiTile, Meter, Panel, PanelLink, TrendChip, pctChange } from "@/components/dashboard/dash-ui";

export const metadata = { title: "Overview Dashboard" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePermission("dashboard.view");
  const sp = await searchParams;
  const settings = await getSettings(db, actor.businessId);
  const f = formatters(settings);
  const cur = settings.currency === "INR" ? "₹" : "$";

  const { range, previous } = rangeFromParams(sp, settings.timezone, "today");
  const channelId = typeof sp.channel === "string" ? sp.channel : undefined;
  const locationId = typeof sp.location === "string" ? sp.location : undefined;
  const includeDemo = sp.demo === "1";

  const [dashboard, channels, locations, [cashSession]] = await Promise.all([
    getDashboardData(db, actor.businessId, { range, previous, timezone: settings.timezone, channelId, locationId, includeDemo }),
    listChannels(db, actor.businessId),
    db.select({ id: s.locations.id, name: s.locations.name }).from(s.locations).where(eq(s.locations.businessId, actor.businessId)),
    db
      .select({ openedAt: s.cashSessions.openedAt, openingFloatPaise: s.cashSessions.openingFloatPaise })
      .from(s.cashSessions)
      .where(and(eq(s.cashSessions.businessId, actor.businessId), eq(s.cashSessions.status, "open")))
      .limit(1),
  ]);
  const { kpis, revenueTrend, salesByChannel, paymentBreakdown, topProducts, hourlyPerformance, lowStockItems, recentOrders } = dashboard;

  const topIds = topProducts.map((p) => p.id).filter(Boolean);
  const images = topIds.length
    ? new Map(
        (await db.select({ id: s.products.id, imageUrl: s.products.imageUrl }).from(s.products).where(and(eq(s.products.businessId, actor.businessId), inArray(s.products.id, topIds)))).map(
          (r) => [r.id, r.imageUrl] as const,
        ),
      )
    : new Map<string, string | null>();

  const netPct = pctChange(kpis.netSalesPaise, kpis.prevNetSalesPaise);
  const ordersPct = pctChange(kpis.ordersCompleted, kpis.prevOrdersCompleted);
  const marginPct = kpis.grossMarginBps / 100;
  const foodCostPct = kpis.foodCostBps / 100;
  const foodTarget = settings.targetFoodCostBps / 100;
  const channelTotal = salesByChannel.reduce((a, c) => a + Math.max(0, c.amountPaise), 0);
  const [topChannel] = [...salesByChannel].sort((a, b) => b.amountPaise - a.amountPaise);
  const [hero, ...restTop] = topProducts;

  return (
    <div className="space-y-5">
      {/* Title row + filters */}
      <div className="flex flex-wrap items-end justify-between gap-3 ft-fade-in">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink font-[family-name:var(--font-display)]">Overview</h1>
          <p className="mt-0.5 text-sm text-muted">
            {cashSession
              ? `Shift open since ${f.time(cashSession.openedAt)} · float ${f.money(cashSession.openingFloatPaise)}`
              : "No shift open — record the opening float before service."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/finance/cash"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-surface px-4 text-sm font-semibold text-ink ring-1 ring-line transition hover:ring-ink/30"
          >
            <Wallet className="size-4" /> {cashSession ? "Close shift" : "Open shift"}
          </Link>
          <Link
            href="/pos"
            className="group inline-flex h-10 items-center gap-2 rounded-full bg-[#151515] pr-1.5 pl-4 text-sm font-semibold text-white shadow-lg shadow-black/10 transition hover:bg-black"
          >
            New sale
            <span className="grid size-7 place-items-center rounded-full bg-lime-300 text-[#151515] transition-transform duration-300 group-hover:rotate-90">
              <Plus className="size-4" />
            </span>
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-3xl bg-surface p-2.5 ring-1 ring-line ft-fade-in">
        <DateRangeFilter defaultPreset="today" allowAll />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <FilterSelect param="channel" label="All channels" options={channels.map((c) => ({ value: c.id, label: c.name }))} />
          {locations.length > 1 ? <FilterSelect param="location" label="All locations" options={locations.map((l) => ({ value: l.id, label: l.name }))} /> : null}
          <FilterSelect param="demo" label="Demo records" options={[{ value: "1", label: "Include demo records" }]} />
        </div>
      </div>

      {kpis.paymentFailuresCount > 0 || kpis.settlementDiscrepanciesCount > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {kpis.paymentFailuresCount > 0 ? (
            <Link href="/orders?payment=failed">
              <Notice tone="red" title={`${kpis.paymentFailuresCount} failed payment(s)`}>Orders need a payment retry or manual settlement.</Notice>
            </Link>
          ) : null}
          {kpis.settlementDiscrepanciesCount > 0 ? (
            <Link href="/sales">
              <Notice tone="amber" title={`${kpis.settlementDiscrepanciesCount} payout discrepancy`}>Platform settlements differ from calculated totals.</Notice>
            </Link>
          ) : null}
        </div>
      ) : null}

      {/* KPI tiles */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <KpiTile dark label="Net sales" value={f.money(kpis.netSalesPaise)} icon={<Receipt className="size-5" />} href="/reports" footer={<TrendChip dark pct={netPct} />} />
        <KpiTile label="Orders" value={kpis.ordersCompleted.toLocaleString(settings.locale)} icon={<ShoppingCart className="size-5" />} href="/orders" footer={<TrendChip pct={ordersPct} />} delay={60} />
        <KpiTile label="Gross margin" value={`${marginPct.toFixed(1)}%`} icon={<Gauge className="size-5" />} href="/pricing" delay={120}
          footer={<span className="text-[11px] text-muted">Min target {(settings.minMarginBps / 100).toFixed(0)}% · estimate</span>}>
          <Meter value={marginPct} className="mt-3" tone={kpis.grossMarginBps >= settings.minMarginBps ? "lime" : "amber"} />
        </KpiTile>
        <KpiTile label="In kitchen queue" value={kpis.awaitingPrepCount} icon={<ChefHat className="size-5" />} href="/kitchen" delay={180}
          footer={<span className="text-[11px] text-muted">{kpis.itemsSold} items sold · AOV {f.money(kpis.aovPaise)}</span>} />
        <KpiTile danger label="Low stock items" value={kpis.lowStockCount} icon={<AlertTriangle className="size-5" />} href="/inventory?status=low" delay={240}
          footer={<span className={cn("text-[11px] font-medium", kpis.lowStockCount ? "text-rose-600" : "text-muted")}>{kpis.lowStockCount ? "At or below reorder level" : "All ingredients stocked"}</span>} />
      </div>

      {/* Revenue · channels · cost guide */}
      <div className="grid gap-4 lg:grid-cols-4">
        <Panel
          className="lg:col-span-2"
          delay={120}
          title={
            <span className="flex flex-wrap items-center gap-3">
              Revenue
              <span className="text-2xl font-bold tabular font-[family-name:var(--font-display)]">{f.money(kpis.netSalesPaise)}</span>
              <TrendChip pct={netPct} />
            </span>
          }
          action={<PanelLink href="/reports">Reports</PanelLink>}
        >
          <RevenueTrendChart data={revenueTrend} currency={cur} />
          <p className="mt-2 text-[11px] text-muted">Net sales ex tax, after discounts and refunds.</p>
        </Panel>

        <Panel title="Sales by channel" delay={180}>
          <div className="relative overflow-hidden rounded-2xl bg-[#151515] p-4 text-white">
            <div className="pointer-events-none absolute -top-10 -right-10 size-32 rounded-full bg-lime-300/20 blur-2xl ft-float" aria-hidden />
            <p className="text-xs text-white/55">Top channel</p>
            <p className="mt-1 text-lg font-bold">{topChannel?.name ?? "—"}</p>
            <p className="mt-0.5 inline-flex rounded-full bg-lime-300 px-2.5 py-0.5 text-xs font-bold text-[#151515] tabular">
              {topChannel ? f.money(topChannel.amountPaise) : f.money(0)}
            </p>
          </div>
          <ul className="mt-4 space-y-3">
            {salesByChannel.length === 0 ? <li className="text-sm text-muted">No sales in this period.</li> : null}
            {salesByChannel.slice(0, 5).map((c) => {
              const share = channelTotal ? Math.round((Math.max(0, c.amountPaise) / channelTotal) * 100) : 0;
              return (
                <li key={c.name}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="font-medium text-ink">{c.name}</span>
                    <span className="tabular text-muted">{share}% · {c.value} orders</span>
                  </div>
                  <Meter value={share} />
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel title="Cost guide" delay={240}>
          <div className="flex items-center gap-4">
            <Donut value={foodCostPct} max={Math.max(50, foodCostPct)} tone={kpis.foodCostBps <= settings.targetFoodCostBps ? "lime" : "rose"}>
              <span>
                <span className="block text-xl font-bold tabular">{foodCostPct.toFixed(1)}%</span>
                <span className="block text-[10px] text-muted">food cost</span>
              </span>
            </Donut>
            <div className="space-y-2 text-xs">
              <p>
                <span className="font-semibold text-ink">Target {foodTarget.toFixed(0)}%</span>
                <span className="block text-muted">{kpis.foodCostBps <= settings.targetFoodCostBps ? "Within target" : "Above target"}</span>
              </p>
              {kpis.ordersMissingCost ? <p className="text-amber-700">{kpis.ordersMissingCost} order(s) without recipe cost</p> : null}
            </div>
          </div>
          <dl className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
            {[
              ["Est. operating profit", kpis.estimatedOperatingProfitPaise, "/reports"],
              ["Operating expenses", kpis.operatingExpensesPaise, "/finance"],
              ["Waste", kpis.wasteCostPaise, "/inventory"],
              ["Stock value", kpis.inventoryValuationPaise, "/inventory"],
            ].map(([label, v, href]) => (
              <div key={label as string} className="flex justify-between">
                <dt>
                  <Link href={href as string} className="text-muted hover:text-ink hover:underline">{label}</Link>
                </dt>
                <dd className={cn("font-semibold tabular", (v as number) < 0 ? "text-rose-600" : "text-ink")}>{f.money(v as number)}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>

      {/* Orders · best sellers · low stock */}
      <div className="grid gap-4 lg:grid-cols-4">
        <Panel title="Recent orders" className="lg:col-span-2" delay={160} action={<PanelLink href="/orders">All orders</PanelLink>}>
          {recentOrders.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">No orders yet.</p>
          ) : (
            <div className="-mx-2 overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="px-2 pb-2 font-medium">Order</th>
                    <th className="px-2 pb-2 font-medium">Channel</th>
                    <th className="px-2 pb-2 font-medium">Time</th>
                    <th className="px-2 pb-2 text-right font-medium">Total</th>
                    <th className="px-2 pb-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {recentOrders.map((o, i) => (
                    <tr key={o.id} className="ft-slide-up transition-colors hover:bg-canvas/60" style={{ animationDelay: `${200 + i * 50}ms` }}>
                      <td className="px-2 py-2.5">
                        <Link href={`/orders/${o.id}`} className="font-semibold text-ink hover:underline">#{o.orderNumber}</Link>
                        {o.customerName ? <span className="block text-[11px] text-muted">{o.customerName}</span> : null}
                      </td>
                      <td className="px-2 py-2.5 text-ink-secondary">{o.channel}</td>
                      <td className="px-2 py-2.5 text-muted tabular">{f.time(o.placedAt)}</td>
                      <td className="px-2 py-2.5 text-right font-semibold tabular">{f.money(o.totalPaise)}</td>
                      <td className="px-2 py-2.5"><OrderStatusBadge status={o.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="Best sellers" delay={220} action={<PanelLink href="/menu">Menu</PanelLink>}>
          {hero ? (
            <>
              <div className="group relative overflow-hidden rounded-2xl bg-canvas-alt">
                <div className="grid aspect-[4/3] place-items-center overflow-hidden">
                  {images.get(hero.id) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={images.get(hero.id)!} alt="" loading="lazy" decoding="async" className="size-full object-cover transition-transform duration-700 group-hover:scale-110" />
                  ) : (
                    <UtensilsCrossed className="size-12 text-muted/40" aria-hidden />
                  )}
                </div>
                <div className="absolute inset-x-2 bottom-2 flex items-end justify-between gap-2 rounded-xl bg-white/90 p-2.5 backdrop-blur">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">{hero.name}</p>
                    <p className="text-[11px] text-muted">{hero.quantity} sold · {f.money(hero.revenuePaise)}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-lime-300 px-2 py-0.5 text-[10px] font-bold text-[#151515]">#1</span>
                </div>
              </div>
              <ul className="mt-3 space-y-2 text-sm">
                {restTop.slice(0, 3).map((p, i) => (
                  <li key={p.id || i} className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-canvas text-[10px] font-bold text-muted">{i + 2}</span>
                      <span className="truncate text-ink">{p.name}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted tabular">{p.quantity} sold</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="py-8 text-center text-sm text-muted">No dishes sold in this period.</p>
          )}
        </Panel>

        <Panel title="Low stock" delay={280} action={<PanelLink href="/inventory/reorder">Reorder</PanelLink>}>
          {lowStockItems.length === 0 ? (
            <div className="grid flex-1 place-items-center py-8 text-center text-sm text-muted">
              <PackageOpen className="mb-2 size-8 text-lime-500" aria-hidden />
              Everything is above its reorder level.
            </div>
          ) : (
            <ul className="space-y-3">
              {lowStockItems.map((it) => (
                <li key={it.id}>
                  <div className="mb-1 flex justify-between gap-2 text-sm">
                    <Link href={`/inventory/ingredients/${it.id}`} className="truncate font-medium text-ink hover:underline">{it.name}</Link>
                    <span className="shrink-0 text-xs text-muted tabular">
                      {f.qty(it.quantity, it.unit)} / {f.qty(it.reorderLevel, it.unit)}
                    </span>
                  </div>
                  <Meter value={it.quantity} max={it.reorderLevel} tone={it.quantity <= 0 ? "rose" : "amber"} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Rush hours · payments */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Rush hours" delay={200}>
          <HourlyBarChart data={hourlyPerformance} />
        </Panel>
        <Panel title="Payments" delay={260} action={<PanelLink href="/finance/cash">Cash drawer</PanelLink>}>
          <HorizontalCategoryBarChart data={paymentBreakdown} currency={cur} />
        </Panel>
      </div>
    </div>
  );
}
