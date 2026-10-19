import Link from "next/link";
import {
  ArrowUpRight,
  Boxes,
  ChefHat,
  Compass,
  FileCheck2,
  Gauge,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  TrendingUp,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { getSettings, listChannels } from "@/server/services/business";
import { getDashboardData } from "@/server/services/dashboard";
import { rangeFromParams } from "@/server/range";
import { formatters } from "@/lib/format";
import { Card, CardBody, CardHeader, Notice, PageHeader, StatCard } from "@/components/ui/layout";
import { DateRangeFilter } from "@/components/date-range";
import { FilterSelect } from "@/components/ui/client";
import { LinkButton } from "@/components/ui/button";
import {
  ChannelPieChart,
  HorizontalCategoryBarChart,
  HourlyBarChart,
  RevenueTrendChart,
} from "@/components/dashboard/dashboard-charts";
import * as s from "@/server/db/schema";
import { and, eq } from "drizzle-orm";

export const metadata = { title: "Overview Dashboard" };

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePermission("dashboard.view");
  const sp = await searchParams;
  const settings = await getSettings(db, actor.businessId);
  const f = formatters(settings);

  const { range, previous } = rangeFromParams(sp, settings.timezone, "today");
  const channelId = typeof sp.channel === "string" ? sp.channel : undefined;
  const locationId = typeof sp.location === "string" ? sp.location : undefined;
  const includeDemo = sp.demo === "1";

  const [dashboard, channels, locations, [activeCashSession]] = await Promise.all([
    getDashboardData(db, actor.businessId, {
      range,
      previous,
      timezone: settings.timezone,
      channelId,
      locationId,
      includeDemo,
    }),
    listChannels(db, actor.businessId),
    db.select({ id: s.locations.id, name: s.locations.name }).from(s.locations).where(eq(s.locations.businessId, actor.businessId)),
    db
      .select({ id: s.cashSessions.id, openedAt: s.cashSessions.openedAt, openingFloatPaise: s.cashSessions.openingFloatPaise })
      .from(s.cashSessions)
      .where(and(eq(s.cashSessions.businessId, actor.businessId), eq(s.cashSessions.status, "open")))
      .limit(1),
  ]);

  const { kpis, revenueTrend, salesByChannel, paymentBreakdown, topProducts, hourlyPerformance } = dashboard;

  // Comparison helper
  const calcChange = (curr: number, prev: number) => {
    if (!prev) return null;
    const diff = curr - prev;
    const pct = Math.round((diff / prev) * 100);
    return pct > 0 ? `+${pct}% vs prior` : `${pct}% vs prior`;
  };

  const salesChange = calcChange(kpis.grossSalesPaise, kpis.prevGrossSalesPaise);
  const ordersChange = calcChange(kpis.ordersCompleted, kpis.prevOrdersCompleted);

  return (
    <div className="space-y-6">
      {/* Page Header with Real-Time Quick Action Bar */}
      <PageHeader
        title="Food Truck Overview"
        description="Comprehensive real-time operations, sales velocity, live tickets, and recipe-level profit visibility."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <LinkButton href="/pos" className="bg-brand-700 hover:bg-brand-800 shadow-xs">
              <ShoppingCart className="size-4 mr-1.5" /> Open POS
            </LinkButton>
            <LinkButton href="/kitchen" variant="secondary">
              <ChefHat className="size-4 mr-1.5" /> Kitchen KDS
            </LinkButton>
            <LinkButton href="/orders" variant="secondary">
              <Receipt className="size-4 mr-1.5" /> Orders
            </LinkButton>
          </div>
        }
      />

      {/* Daily Operations Routine & Shift Hub */}
      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line bg-canvas/40 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-100 text-brand-800">
              <Compass className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">Daily Operations Workflow</p>
              <p className="text-xs text-muted truncate sm:whitespace-normal">
                {activeCashSession
                  ? `Shift is Active · Opened ${new Date(activeCashSession.openedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} with ${f.money(activeCashSession.openingFloatPaise)} float`
                  : "No shift currently open · Start morning preparation and record float"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {activeCashSession ? (
              <LinkButton href="/finance/cash" size="sm" className="bg-emerald-700 hover:bg-emerald-800 flex-1 sm:flex-initial justify-center">
                <Wallet className="size-3.5 mr-1" /> Reconcile &amp; Close Shift
              </LinkButton>
            ) : (
              <LinkButton href="/finance/cash" size="sm" className="bg-brand-700 hover:bg-brand-800 flex-1 sm:flex-initial justify-center">
                <Wallet className="size-3.5 mr-1" /> Open Shift &amp; Float
              </LinkButton>
            )}
            <LinkButton href="/safety" variant="secondary" size="sm" className="flex-1 sm:flex-initial justify-center">
              <FileCheck2 className="size-3.5 mr-1" /> Daily Checklists
            </LinkButton>
          </div>
        </div>

        {/* 3 Step Workflow Milestones */}
        <div className="grid grid-cols-1 divide-y divide-line sm:grid-cols-3 sm:divide-y-0 sm:divide-x text-xs">
          <div className="p-4">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-ink">1. Before Opening</span>
              <span className="rounded-full bg-brand-50 px-2 py-0.5 font-medium text-brand-700">Pre-Service</span>
            </div>
            <p className="mt-1 text-muted">Check ingredients, review opening safety checklist, and record cash drawer float.</p>
            <div className="mt-2.5 flex items-center gap-2">
              <Link href="/safety" className="text-brand-700 font-medium hover:underline">
                Safety logs →
              </Link>
              <span className="text-muted/40">·</span>
              <Link href="/inventory?status=low" className="text-brand-700 font-medium hover:underline">
                Stock check →
              </Link>
            </div>
          </div>

          <div className="p-4">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-ink">2. During Service</span>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800">Rush Hour</span>
            </div>
            <p className="mt-1 text-muted">Process tickets across Counter POS, Self-Service Kiosks, QR tables, and delivery apps.</p>
            <div className="mt-2.5 flex items-center gap-2">
              <Link href="/pos" className="text-brand-700 font-medium hover:underline">
                Take orders →
              </Link>
              <span className="text-muted/40">·</span>
              <Link href="/kitchen" className="text-brand-700 font-medium hover:underline">
                Cook tickets ({kpis.awaitingPrepCount}) →
              </Link>
            </div>
          </div>

          <div className="p-4">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-ink">3. Shift Closing</span>
              <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-800">End of Day</span>
            </div>
            <p className="mt-1 text-muted">Count physical cash, reconcile card/UPI settlements, log waste, and run closing report.</p>
            <div className="mt-2.5 flex items-center gap-2">
              <Link href="/finance/cash" className="text-brand-700 font-medium hover:underline">
                Count cash →
              </Link>
              <span className="text-muted/40">·</span>
              <Link href="/reports" className="text-brand-700 font-medium hover:underline">
                Closing report →
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Operational Attention Alerts */}
      {kpis.awaitingPrepCount > 0 || kpis.lowStockCount > 0 || kpis.paymentFailuresCount > 0 || kpis.settlementDiscrepanciesCount > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {kpis.awaitingPrepCount > 0 ? (
            <Link href="/kitchen" className="block transition-transform hover:-translate-y-0.5">
              <Notice tone="amber" title={`${kpis.awaitingPrepCount} Order(s) In Kitchen Queue`}>
                Open KDS to begin cooking and bump orders.
              </Notice>
            </Link>
          ) : null}
          {kpis.lowStockCount > 0 ? (
            <Link href="/inventory?status=low" className="block transition-transform hover:-translate-y-0.5">
              <Notice tone="red" title={`${kpis.lowStockCount} Ingredient(s) Low / Out`}>
                Ingredients below threshold. Order or restock soon.
              </Notice>
            </Link>
          ) : null}
          {kpis.paymentFailuresCount > 0 ? (
            <Link href="/orders?payment=failed" className="block transition-transform hover:-translate-y-0.5">
              <Notice tone="red" title={`${kpis.paymentFailuresCount} Failed Payment(s)`}>
                Orders requiring payment retries or manual settlement.
              </Notice>
            </Link>
          ) : null}
          {kpis.settlementDiscrepanciesCount > 0 ? (
            <Link href="/sales" className="block transition-transform hover:-translate-y-0.5">
              <Notice tone="amber" title={`${kpis.settlementDiscrepanciesCount} Payout Discrepancy`}>
                Third-party settlements differ from calculated totals.
              </Notice>
            </Link>
          ) : null}
        </div>
      ) : null}

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <DateRangeFilter defaultPreset="today" allowAll />
          <div className="flex flex-wrap items-center gap-2">
            <FilterSelect
              param="channel"
              label="All Channels"
              options={channels.map((c) => ({ value: c.id, label: c.name }))}
            />
            {locations.length > 1 ? (
              <FilterSelect
                param="location"
                label="All Locations"
                options={locations.map((l) => ({ value: l.id, label: l.name }))}
              />
            ) : null}
            <FilterSelect
              param="demo"
              label="Demo records"
              options={[{ value: "1", label: "Include demo records" }]}
            />
          </div>
        </div>
      </div>

      {/* PRIMARY HERO METRICS: 4 Most Critical Business Numbers */}
      <div>
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-xs font-semibold tracking-wider text-muted uppercase">Core Business Performance</h2>
          <span className="text-[11px] text-muted">Reconciled in real time</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Net Sales"
            value={f.money(kpis.netSalesPaise)}
            sub="Ex-tax, after discounts and refunds"
            tone="good"
            icon={TrendingUp}
            iconTone="emerald"
            trend={salesChange ? { value: salesChange, direction: kpis.grossSalesPaise >= (kpis.prevGrossSalesPaise || 0) ? "up" : "down" } : undefined}
            href="/orders"
          />
          <StatCard
            label="Completed Orders"
            value={kpis.ordersCompleted}
            sub="Total fulfilled customer tickets"
            tone="default"
            icon={Receipt}
            iconTone="brand"
            trend={ordersChange ? { value: ordersChange, direction: kpis.ordersCompleted >= (kpis.prevOrdersCompleted || 0) ? "up" : "down" } : undefined}
            href="/orders"
          />
          <StatCard
            label="Average Order Value"
            value={f.money(kpis.aovPaise)}
            sub="Average spend per ticket"
            icon={ShoppingBag}
            iconTone="blue"
            href="/orders"
          />
          <StatCard
            label="Est. Operating Profit"
            value={f.money(kpis.estimatedOperatingProfitPaise)}
            sub="After COGS, platform & payment fees, and expenses"
            estimate
            icon={Sparkles}
            iconTone="amber"
            tone={kpis.estimatedOperatingProfitPaise >= 0 ? "good" : "bad"}
            href="/reports"
          />
        </div>
      </div>

      {/* SECONDARY METRICS: Profitability & Cost Breakdown */}
      <div className="space-y-2.5">
        <h2 className="text-xs font-semibold tracking-wider text-muted uppercase">Cost Control &amp; Inventory</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Food Cost %"
            value={`${(kpis.foodCostBps / 100).toFixed(1)}%`}
            sub={`Target: ${(settings.targetFoodCostBps / 100).toFixed(0)}% max`}
            estimate
            icon={UtensilsCrossed}
            iconTone={kpis.foodCostBps <= settings.targetFoodCostBps ? "emerald" : "amber"}
            tone={kpis.foodCostBps <= settings.targetFoodCostBps ? "good" : "warn"}
            progress={{
              value: kpis.foodCostBps / 100,
              max: 50,
              target: settings.targetFoodCostBps / 100,
              label: `${(kpis.foodCostBps / 100).toFixed(1)}% cost`,
              targetLabel: `Target: ${(settings.targetFoodCostBps / 100).toFixed(0)}%`,
              tone: kpis.foodCostBps <= settings.targetFoodCostBps ? "emerald" : "amber",
            }}
            href="/recipes"
          />
          <StatCard
            label="Gross Margin %"
            value={`${(kpis.grossMarginBps / 100).toFixed(1)}%`}
            sub={`Min target: ${(settings.minMarginBps / 100).toFixed(0)}%`}
            estimate
            icon={Gauge}
            iconTone={kpis.grossMarginBps >= settings.minMarginBps ? "emerald" : "amber"}
            tone={kpis.grossMarginBps >= settings.minMarginBps ? "good" : "warn"}
            progress={{
              value: kpis.grossMarginBps / 100,
              max: 100,
              target: settings.minMarginBps / 100,
              label: `${(kpis.grossMarginBps / 100).toFixed(1)}% margin`,
              targetLabel: `Min: ${(settings.minMarginBps / 100).toFixed(0)}%`,
              tone: kpis.grossMarginBps >= settings.minMarginBps ? "emerald" : "rose",
            }}
            href="/pricing"
          />
          <StatCard
            label="Operating Expenses"
            value={f.money(kpis.operatingExpensesPaise)}
            sub="Fuel, maintenance & recorded expenses"
            icon={Wallet}
            iconTone="purple"
            href="/finance"
          />
          <StatCard
            label="Inventory Valuation"
            value={f.money(kpis.inventoryValuationPaise)}
            sub="Weighted-average cost of stock on truck"
            icon={Boxes}
            iconTone="brand"
            href="/inventory"
          />
        </div>
      </div>

      {/* Main Charts & Analytics Grids */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Revenue & Sales Trend */}
        <Card className="lg:col-span-2">
          <CardHeader
            title="Revenue Velocity &amp; Trend"
            description="Hourly net sales over the selected range"
            actions={
              <Link href="/reports" className="inline-flex items-center text-xs font-medium text-brand-700 hover:underline">
                Full reports <ArrowUpRight className="size-3.5 ml-1" />
              </Link>
            }
          />
          <CardBody>
            <RevenueTrendChart data={revenueTrend} currency={settings.currency === "INR" ? "₹" : "$"} />
          </CardBody>
        </Card>

        {/* Sales by Channel */}
        <Card>
          <CardHeader
            title="Sales by Channel"
            description="POS vs Kiosk vs QR vs Delivery"
            actions={
              <Link href="/pricing" className="inline-flex items-center text-xs font-medium text-brand-700 hover:underline">
                Price matrix <ArrowUpRight className="size-3.5 ml-1" />
              </Link>
            }
          />
          <CardBody>
            <ChannelPieChart data={salesByChannel} currency={settings.currency === "INR" ? "₹" : "$"} />
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Hourly Peak Order Times */}
        <Card>
          <CardHeader
            title="Peak Ordering Rush Hours"
            description="Ticket distribution across the day"
          />
          <CardBody>
            <HourlyBarChart data={hourlyPerformance} />
          </CardBody>
        </Card>

        {/* Payment Methods */}
        <Card>
          <CardHeader
            title="Tender &amp; Payments"
            description="Cash vs UPI vs Card breakdown"
            actions={
              <Link href="/finance/cash" className="inline-flex items-center text-xs font-medium text-brand-700 hover:underline">
                Drawer sessions <ArrowUpRight className="size-3.5 ml-1" />
              </Link>
            }
          />
          <CardBody>
            <HorizontalCategoryBarChart data={paymentBreakdown} currency={settings.currency === "INR" ? "₹" : "$"} />
          </CardBody>
        </Card>

        {/* Top Selling Products */}
        <Card>
          <CardHeader
            title="Best Selling Menu Items"
            description="Highest volume portions served"
            actions={
              <Link href="/menu" className="inline-flex items-center text-xs font-medium text-brand-700 hover:underline">
                Full catalog <ArrowUpRight className="size-3.5 ml-1" />
              </Link>
            }
          />
          <CardBody className="p-0">
            {topProducts.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">No dishes sold in this period.</div>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {(() => {
                  const maxQuantity = Math.max(...topProducts.map((p) => p.quantity), 1);
                  return topProducts.map((p, idx) => {
                    const pct = Math.round((p.quantity / maxQuantity) * 100);
                    return (
                      <li key={p.id || idx} className="group px-5 py-3 transition-colors hover:bg-canvas/50">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={cn(
                                "grid size-6 shrink-0 place-items-center rounded-lg text-xs font-bold shadow-2xs",
                                idx === 0
                                  ? "bg-amber-100 text-amber-900 border border-amber-300"
                                  : idx === 1
                                    ? "bg-slate-100 text-slate-800 border border-slate-300"
                                    : idx === 2
                                      ? "bg-orange-100 text-orange-900 border border-orange-300"
                                      : "bg-canvas text-muted border border-line",
                              )}
                            >
                              #{idx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-ink group-hover:text-brand-800 transition-colors">
                                {p.name}
                              </p>
                              <p className="text-[11px] text-muted">{p.quantity} portions served</p>
                            </div>
                          </div>
                          <span className="tabular font-display font-bold text-ink shrink-0">
                            {f.money(p.revenuePaise)}
                          </span>
                        </div>
                        {/* Visual portion share bar */}
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-canvas-alt border border-line-subtle">
                          <div
                            className="h-full rounded-full bg-emerald-600 transition-all duration-500 ease-out"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </li>
                    );
                  });
                })()}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
