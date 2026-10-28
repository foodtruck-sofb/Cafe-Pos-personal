"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BarChart3,
  Calendar,
  CreditCard,
  DollarSign,
  Download,
  Layers,
  Percent,
  Receipt,
  TrendingUp,
  UtensilsCrossed,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader, StatCard } from "@/components/ui/layout";
import { cn } from "@/lib/cn";
import type { ReportData } from "@/server/services/reports";

export type ChannelOption = {
  id: string;
  name: string;
};

const CHANNEL_COLORS: Record<string, string> = {
  pos: "#151515",
  "in-house pos": "#151515",
  kiosk: "#a3e635",
  "self-service kiosk": "#a3e635",
  qr: "#64748b",
  "qr table / counter": "#64748b",
  swiggy: "#ea580c",
  zomato: "#e11d48",
};

const FALLBACK_PALETTE = ["#151515", "#a3e635", "#64748b", "#ea580c", "#4d7c0f", "#d97706", "#a8a29e"];

const TENDER_COLORS: Record<string, string> = {
  cash: "#a3e635",
  upi: "#151515",
  card: "#64748b",
  wallet: "#7c3aed",
};

export function ReportsDashboard({
  data,
  channels,
  currentFromDate,
  currentToDate,
  currentChannelId,
}: {
  data: ReportData;
  channels: ChannelOption[];
  currentFromDate: string;
  currentToDate: string;
  currentChannelId: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [activeTab, setActiveTab] = useState<"products" | "channels" | "tenders" | "daily">("products");
  const [fromDate, setFromDate] = useState(currentFromDate);
  const [toDate, setToDate] = useState(currentToDate);
  const [channelId, setChannelId] = useState(currentChannelId);

  const applyFilters = (newFrom = fromDate, newTo = toDate, newChannel = channelId) => {
    const params = new URLSearchParams(searchParams.toString());
    if (newFrom) params.set("from", newFrom);
    else params.delete("from");
    if (newTo) params.set("to", newTo);
    else params.delete("to");
    if (newChannel) params.set("channel", newChannel);
    else params.delete("channel");
    router.push(`/reports?${params.toString()}`);
  };

  const handlePreset = (preset: "today" | "7d" | "30d") => {
    const today = new Date().toISOString().slice(0, 10);
    if (preset === "today") {
      setFromDate(today);
      setToDate(today);
      applyFilters(today, today, channelId);
    } else if (preset === "7d") {
      const past = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
      setFromDate(past);
      setToDate(today);
      applyFilters(past, today, channelId);
    } else if (preset === "30d") {
      const past = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
      setFromDate(past);
      setToDate(today);
      applyFilters(past, today, channelId);
    }
  };

  const downloadCsv = () => {
    let csv = "";
    if (activeTab === "products") {
      csv = "Product,Variant,Category,Quantity Sold,Revenue (INR)\n";
      data.productSales.forEach((p) => {
        csv += `"${p.productName}","${p.variantName}","${p.category}",${p.quantity},${(p.revenuePaise / 100).toFixed(2)}\n`;
      });
    } else if (activeTab === "channels") {
      csv = "Channel Name,Code,Orders,Net Revenue (INR),Percentage of Sales\n";
      data.channelSales.forEach((c) => {
        csv += `"${c.channelName}","${c.channelCode}",${c.orderCount},${(c.revenuePaise / 100).toFixed(2)},${c.percentage}%\n`;
      });
    } else if (activeTab === "tenders") {
      csv = "Payment Tender,Transaction Count,Amount (INR)\n";
      data.tenderBreakdown.forEach((t) => {
        csv += `"${t.method.toUpperCase()}",${t.transactionCount},${(t.amountPaise / 100).toFixed(2)}\n`;
      });
    } else {
      csv = "Business Date,Orders,Gross Revenue (INR)\n";
      data.dailyTrends.forEach((d) => {
        csv += `"${d.date}",${d.orders},${(d.grossPaise / 100).toFixed(2)}\n`;
      });
    }

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `report_${activeTab}_${fromDate || "all"}_to_${toDate || "all"}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Top products chart data
  const topProductsChartData = useMemo(() => {
    return data.productSales.slice(0, 5).map((p) => ({
      name: p.productName.length > 16 ? `${p.productName.slice(0, 15)}…` : p.productName,
      fullName: p.productName,
      revenue: Math.round(p.revenuePaise / 100),
      quantity: p.quantity,
    }));
  }, [data.productSales]);

  // Channel pie chart data
  const totalChannelRevenue = useMemo(
    () => data.channelSales.reduce((a, b) => a + b.revenuePaise, 0),
    [data.channelSales],
  );

  const channelChartData = useMemo(() => {
    return data.channelSales.map((c) => {
      const key = c.channelName.toLowerCase().trim();
      const codeKey = c.channelCode.toLowerCase().trim();
      const color =
        CHANNEL_COLORS[key] ??
        CHANNEL_COLORS[codeKey] ??
        FALLBACK_PALETTE[Math.abs(c.channelName.length) % FALLBACK_PALETTE.length];
      return {
        name: c.channelName,
        revenue: Math.round(c.revenuePaise / 100),
        orders: c.orderCount,
        percentage: c.percentage,
        color,
      };
    });
  }, [data.channelSales]);

  // Tender chart data
  const totalTenderPaise = useMemo(
    () => data.tenderBreakdown.reduce((a, b) => a + b.amountPaise, 0),
    [data.tenderBreakdown],
  );

  const tenderChartData = useMemo(() => {
    return data.tenderBreakdown.map((t) => {
      const key = t.method.toLowerCase().trim();
      const color = TENDER_COLORS[key] ?? "#151515";
      const pct = totalTenderPaise > 0 ? Math.round((t.amountPaise / totalTenderPaise) * 100) : 0;
      return {
        name: t.method.toUpperCase(),
        amount: Math.round(t.amountPaise / 100),
        transactions: t.transactionCount,
        percentage: pct,
        color,
      };
    });
  }, [data.tenderBreakdown, totalTenderPaise]);

  // Daily trends chart data
  const dailyChartData = useMemo(() => {
    if (!data.dailyTrends || data.dailyTrends.length === 0) return [];
    let items = data.dailyTrends.map((d) => ({
      date: d.date,
      revenue: Math.round(d.grossPaise / 100),
      orders: d.orders,
    }));
    if (items.length === 1) {
      items = [{ date: "Baseline", revenue: 0, orders: 0 }, ...items];
    }
    return items;
  }, [data.dailyTrends]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink font-display">
            Reports &amp; Financial Intelligence
          </h1>
          <p className="text-sm text-muted">
            Aggregated sales analysis, item velocity, channel breakdown, and accounting data exports.
          </p>
        </div>

        <Button variant="secondary" onClick={downloadCsv} className="w-full sm:w-auto shrink-0 justify-center shadow-2xs">
          <Download className="size-4 mr-1.5" />
          Export CSV ({activeTab.toUpperCase()})
        </Button>
      </div>

      {/* Date & Filter Control Bar */}
      <Card>
        <CardBody className="p-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-muted uppercase mr-1">Quick Ranges:</span>
            <Button size="sm" variant="ghost" onClick={() => handlePreset("today")}>
              Today
            </Button>
            <Button size="sm" variant="ghost" onClick={() => handlePreset("7d")}>
              Last 7 Days
            </Button>
            <Button size="sm" variant="ghost" onClick={() => handlePreset("30d")}>
              Last 30 Days
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 w-full lg:w-auto">
            <div className="flex items-center gap-1.5 text-xs flex-1 min-w-[130px] sm:flex-initial">
              <span className="text-muted shrink-0">From:</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-lg border border-line px-2 py-1.5 text-xs bg-surface text-ink focus:border-brand-500 focus:outline-none w-full"
              />
            </div>

            <div className="flex items-center gap-1.5 text-xs flex-1 min-w-[130px] sm:flex-initial">
              <span className="text-muted shrink-0">To:</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-lg border border-line px-2 py-1.5 text-xs bg-surface text-ink focus:border-brand-500 focus:outline-none w-full"
              />
            </div>

            <select
              value={channelId}
              onChange={(e) => setChannelId(e.target.value)}
              className="rounded-lg border border-line px-2.5 py-1.5 text-xs bg-surface text-ink focus:border-brand-500 focus:outline-none w-full sm:w-auto"
            >
              <option value="">All Sales Channels</option>
              {channels.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name}
                </option>
              ))}
            </select>

            <Button size="sm" variant="primary" onClick={() => applyFilters()} className="w-full sm:w-auto justify-center">
              Apply Filter
            </Button>
          </div>
        </CardBody>
      </Card>

      {/* Summary KPI Cards with Visual Elements */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Net Sales"
          value={`₹${(data.summary.netSalesPaise / 100).toLocaleString("en-IN")}`}
          sub="Total receipts after discounts"
          tone="good"
          icon={DollarSign}
          iconTone="emerald"
        />
        <StatCard
          label="Orders Completed"
          value={data.summary.orderCount}
          sub="Customer tickets fulfilled"
          icon={Receipt}
          iconTone="brand"
        />
        <StatCard
          label="Avg Order Value (AOV)"
          value={`₹${(data.summary.aovPaise / 100).toFixed(0)}`}
          sub="Average ticket customer spend"
          icon={TrendingUp}
          iconTone="blue"
        />
        <StatCard
          label="Taxes Collected"
          value={`₹${(data.summary.taxPaise / 100).toLocaleString("en-IN")}`}
          sub="GST liability on sales"
          icon={Percent}
          iconTone="amber"
        />
      </div>

      {/* Tabs */}
      <div className="border-b border-line flex gap-3 sm:gap-6 text-xs sm:text-sm font-medium overflow-x-auto scrollbar-hide -mx-3.5 px-3.5 sm:mx-0 sm:px-0">
        <button
          onClick={() => setActiveTab("products")}
          className={`shrink-0 whitespace-nowrap pb-3 border-b-2 flex items-center gap-1.5 sm:gap-2 transition-colors ${
            activeTab === "products"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <UtensilsCrossed className="size-4 shrink-0" />
          Product Sales Velocity ({data.productSales.length})
        </button>
        <button
          onClick={() => setActiveTab("channels")}
          className={`shrink-0 whitespace-nowrap pb-3 border-b-2 flex items-center gap-1.5 sm:gap-2 transition-colors ${
            activeTab === "channels"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Layers className="size-4 shrink-0" />
          Channel Performance ({data.channelSales.length})
        </button>
        <button
          onClick={() => setActiveTab("tenders")}
          className={`shrink-0 whitespace-nowrap pb-3 border-b-2 flex items-center gap-1.5 sm:gap-2 transition-colors ${
            activeTab === "tenders"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <CreditCard className="size-4 shrink-0" />
          Payment Tender Breakdown ({data.tenderBreakdown.length})
        </button>
        <button
          onClick={() => setActiveTab("daily")}
          className={`shrink-0 whitespace-nowrap pb-3 border-b-2 flex items-center gap-1.5 sm:gap-2 transition-colors ${
            activeTab === "daily"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <BarChart3 className="size-4 shrink-0" />
          Daily Revenue History ({data.dailyTrends.length})
        </button>
      </div>

      {/* TAB 1: PRODUCT SALES VELOCITY */}
      {activeTab === "products" && (
        <div className="space-y-6">
          {topProductsChartData.length > 0 ? (
            <Card>
              <CardHeader
                title="Top Products by Revenue & Volume"
                description="Visual comparison of top revenue-contributing dishes."
              />
              <CardBody className="pt-2">
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={topProductsChartData}
                      layout="vertical"
                      margin={{ top: 8, right: 30, left: 20, bottom: 0 }}
                    >
                      <XAxis
                        type="number"
                        stroke="#94a3b8"
                        fontSize={11}
                        tickFormatter={(v) => `₹${v}`}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        stroke="#94a3b8"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#ffffff",
                          borderRadius: "0.75rem",
                          border: "1px solid #e2e8e3",
                          boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
                          fontSize: "12px",
                        }}
                        formatter={(val, name) => [
                          name === "revenue" ? `₹${val}` : `${val} portions`,
                          name === "revenue" ? "Revenue" : "Volume",
                        ]}
                      />
                      <Bar dataKey="revenue" fill="#a3e635" radius={[0, 6, 6, 0]} maxBarSize={32} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardBody>
            </Card>
          ) : null}

          <Card>
            <CardHeader
              title="Product &amp; Variant Sales Rankings"
              description="Sorted by gross revenue contribution across the selected date range."
            />
            <CardBody className="p-0">
              {data.productSales.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted">No product sales in this period.</div>
              ) : (
                <div className="divide-y divide-line">
                  {(() => {
                    const maxQty = Math.max(...data.productSales.map((p) => p.quantity), 1);
                    return data.productSales.map((p, idx) => {
                      const pct = Math.round((p.quantity / maxQty) * 100);
                      return (
                        <div
                          key={p.variantId + idx}
                          className="p-4 hover:bg-canvas/50 transition-colors space-y-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={cn(
                                  "size-8 rounded-xl flex items-center justify-center font-bold text-xs shadow-2xs shrink-0",
                                  idx === 0
                                    ? "bg-amber-100 text-amber-900 border border-amber-300"
                                    : idx === 1
                                      ? "bg-slate-100 text-slate-800 border border-slate-300"
                                      : idx === 2
                                        ? "bg-orange-100 text-orange-900 border border-orange-300"
                                        : "bg-surface border border-line text-muted",
                                )}
                              >
                                #{idx + 1}
                              </div>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-ink truncate">{p.productName}</span>
                                  {p.variantName !== "Regular" ? (
                                    <span className="text-xs text-muted">({p.variantName})</span>
                                  ) : null}
                                  <Badge tone="neutral">{p.category}</Badge>
                                </div>
                                <p className="text-xs text-muted mt-0.5">{p.quantity} units sold</p>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <p className="text-base font-bold font-display text-ink">
                                ₹{(p.revenuePaise / 100).toLocaleString("en-IN")}
                              </p>
                              <p className="text-[11px] text-muted">
                                Avg ₹{(p.quantity > 0 ? p.revenuePaise / (100 * p.quantity) : 0).toFixed(0)} / unit
                              </p>
                            </div>
                          </div>

                          {/* Visual Quantity Bar */}
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas-alt border border-line-subtle">
                            <div
                              className="h-full rounded-full bg-lime-600 transition-all duration-500 ease-out"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      )}

      {/* TAB 2: CHANNEL PERFORMANCE */}
      {activeTab === "channels" && (
        <div className="space-y-6">
          {channelChartData.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2">
              {/* Donut Chart: Revenue Share */}
              <Card>
                <CardHeader
                  title="Revenue Share by Channel"
                  description="Proportion of total gross earnings across order modes."
                />
                <CardBody className="flex flex-col items-center pt-2">
                  <div className="relative h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={channelChartData}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={84}
                          paddingAngle={3}
                          dataKey="revenue"
                        >
                          {channelChartData.map((entry, index) => (
                            <Cell key={`ch-pie-${index}`} fill={entry.color} stroke="#ffffff" strokeWidth={2} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#ffffff",
                            borderRadius: "0.75rem",
                            border: "1px solid #e2e8e3",
                            fontSize: "12px",
                          }}
                          formatter={(v, name) => [`₹${v}`, String(name)]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted">Total Sales</span>
                      <span className="tabular font-display text-xl font-extrabold text-ink">
                        ₹{Math.round(totalChannelRevenue / 100).toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    {channelChartData.map((c) => (
                      <div
                        key={c.name}
                        className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1 text-xs"
                      >
                        <span className="size-2 rounded-full" style={{ backgroundColor: c.color }} />
                        <span className="font-semibold text-ink">{c.name}</span>
                        <span className="text-muted">({c.percentage}%)</span>
                      </div>
                    ))}
                  </div>
                </CardBody>
              </Card>

              {/* Bar Chart: Orders per Channel */}
              <Card>
                <CardHeader
                  title="Tickets Handled per Channel"
                  description="Order volume processed per touchpoint."
                />
                <CardBody className="pt-2">
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={channelChartData} margin={{ top: 12, right: 10, left: -20, bottom: 0 }}>
                        <XAxis
                          dataKey="name"
                          stroke="#94a3b8"
                          fontSize={11}
                          tickLine={false}
                          axisLine={false}
                        />
                        <YAxis
                          stroke="#94a3b8"
                          fontSize={11}
                          tickLine={false}
                          axisLine={false}
                          allowDecimals={false}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#ffffff",
                            borderRadius: "0.75rem",
                            border: "1px solid #e2e8e3",
                            fontSize: "12px",
                          }}
                          formatter={(v) => [`${v} orders`, "Orders"]}
                        />
                        <Bar dataKey="orders" radius={[6, 6, 0, 0]} maxBarSize={44}>
                          {channelChartData.map((entry, index) => (
                            <Cell key={`bar-ch-${index}`} fill={entry.color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardBody>
              </Card>
            </div>
          ) : null}

          <Card>
            <CardHeader
              title="Ordering Channel Breakdown"
              description="Revenue distribution and ticket volume per sales channel."
            />
            <CardBody className="p-0">
              {data.channelSales.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted">No channel data in this period.</div>
              ) : (
                <div className="divide-y divide-line">
                  {data.channelSales.map((c) => {
                    const key = c.channelName.toLowerCase().trim();
                    const codeKey = c.channelCode.toLowerCase().trim();
                    const color =
                      CHANNEL_COLORS[key] ??
                      CHANNEL_COLORS[codeKey] ??
                      FALLBACK_PALETTE[Math.abs(c.channelName.length) % FALLBACK_PALETTE.length];
                    return (
                      <div
                        key={c.channelId}
                        className="p-4 hover:bg-canvas/50 transition-colors space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div
                              className="px-2.5 py-1 rounded-lg font-bold text-xs uppercase text-white shadow-2xs"
                              style={{ backgroundColor: color }}
                            >
                              {c.channelCode}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-ink">{c.channelName}</span>
                                <Badge tone="blue">{c.percentage}% of Revenue</Badge>
                              </div>
                              <p className="text-xs text-muted mt-0.5">{c.orderCount} orders processed</p>
                            </div>
                          </div>

                          <div className="text-right">
                            <p className="text-base font-bold font-display text-ink">
                              ₹{(c.revenuePaise / 100).toLocaleString("en-IN")}
                            </p>
                            <p className="text-[11px] text-muted">
                              AOV ₹{(c.orderCount > 0 ? c.revenuePaise / (100 * c.orderCount) : 0).toFixed(0)}
                            </p>
                          </div>
                        </div>

                        {/* Visual Channel Share Bar */}
                        <div className="h-2 w-full overflow-hidden rounded-full bg-canvas-alt border border-line-subtle">
                          <div
                            className="h-full rounded-full transition-all duration-500 ease-out"
                            style={{ width: `${c.percentage}%`, backgroundColor: color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      )}

      {/* TAB 3: PAYMENT TENDERS */}
      {activeTab === "tenders" && (
        <div className="space-y-6">
          {tenderChartData.length > 0 ? (
            <Card>
              <CardHeader
                title="Tender Collections by Method"
                description="Visual comparison of payments settled via Cash, UPI, and Cards."
              />
              <CardBody className="pt-2">
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={tenderChartData}
                      margin={{ top: 8, right: 30, left: 35, bottom: 0 }}
                    >
                      <XAxis
                        type="number"
                        stroke="#94a3b8"
                        fontSize={11}
                        tickFormatter={(v) => `₹${v}`}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        stroke="#94a3b8"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#ffffff",
                          borderRadius: "0.75rem",
                          border: "1px solid #e2e8e3",
                          fontSize: "12px",
                        }}
                        formatter={(v) => [`₹${v}`, "Settled"]}
                      />
                      <Bar dataKey="amount" radius={[0, 6, 6, 0]} maxBarSize={32}>
                        {tenderChartData.map((entry, index) => (
                          <Cell key={`bar-td-${index}`} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardBody>
            </Card>
          ) : null}

          <Card>
            <CardHeader
              title="Payment Method Distribution"
              description="Breakdown of succeeded payments by tender type (Cash, UPI, Card, Online)."
            />
            <CardBody className="p-0">
              {data.tenderBreakdown.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted">No payment transactions recorded.</div>
              ) : (
                <div className="divide-y divide-line">
                  {data.tenderBreakdown.map((t) => {
                    const key = t.method.toLowerCase().trim();
                    const color = TENDER_COLORS[key] ?? "#151515";
                    const pct =
                      totalTenderPaise > 0 ? Math.round((t.amountPaise / totalTenderPaise) * 100) : 0;
                    return (
                      <div
                        key={t.method}
                        className="p-4 hover:bg-canvas/50 transition-colors space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div
                              className="px-2.5 py-1 rounded-lg font-bold text-xs uppercase text-white shadow-2xs"
                              style={{ backgroundColor: color }}
                            >
                              {t.method}
                            </div>
                            <div>
                              <span className="font-semibold text-ink capitalize">{t.method} Payments</span>
                              <p className="text-xs text-muted mt-0.5">
                                {t.transactionCount} transactions settled
                              </p>
                            </div>
                          </div>

                          <div className="text-right">
                            <p className="text-base font-bold font-display text-ink">
                              ₹{(t.amountPaise / 100).toLocaleString("en-IN")}
                            </p>
                            <span className="text-[11px] font-semibold text-muted">{pct}% share</span>
                          </div>
                        </div>

                        {/* Visual Tender Share Bar */}
                        <div className="h-2 w-full overflow-hidden rounded-full bg-canvas-alt border border-line-subtle">
                          <div
                            className="h-full rounded-full transition-all duration-500 ease-out"
                            style={{ width: `${pct}%`, backgroundColor: color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      )}

      {/* TAB 4: DAILY TRENDS */}
      {activeTab === "daily" && (
        <div className="space-y-6">
          {dailyChartData.length > 0 ? (
            <Card>
              <CardHeader
                title="Daily Gross Revenue Trajectory"
                description="Progression of daily customer receipts across the selected period."
              />
              <CardBody className="pt-2">
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={dailyChartData}
                      margin={{ top: 12, right: 12, left: -10, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="reportsDailyGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#84cc16" stopOpacity={0.4} />
                          <stop offset="60%" stopColor="#d9f99d" stopOpacity={0.12} />
                          <stop offset="100%" stopColor="#d9f99d" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <XAxis
                        dataKey="date"
                        stroke="#94a3b8"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                        dy={6}
                      />
                      <YAxis
                        stroke="#94a3b8"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v) => `₹${v}`}
                        dx={-4}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#ffffff",
                          borderRadius: "1rem",
                          border: "1px solid #e2e8e3",
                          boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.1)",
                          fontSize: "12px",
                        }}
                        formatter={(val, name) => [
                          name === "revenue" ? `₹${val}` : `${val} orders`,
                          name === "revenue" ? "Gross Sales" : "Tickets",
                        ]}
                      />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="#84cc16"
                        strokeWidth={3}
                        fillOpacity={1}
                        fill="url(#reportsDailyGrad)"
                        activeDot={{
                          r: 6,
                          fill: "#84cc16",
                          stroke: "#ffffff",
                          strokeWidth: 2.5,
                        }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardBody>
            </Card>
          ) : null}

          <Card>
            <CardHeader
              title="Daily Sales &amp; Volume History"
              description="Day-by-day sales progression in the selected range."
            />
            <CardBody className="p-0">
              {data.dailyTrends.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted">No daily records found.</div>
              ) : (
                <div className="divide-y divide-line">
                  {(() => {
                    const maxDailyPaise = Math.max(...data.dailyTrends.map((d) => d.grossPaise), 1);
                    return data.dailyTrends.map((d) => {
                      const pct = Math.round((d.grossPaise / maxDailyPaise) * 100);
                      return (
                        <div
                          key={d.date}
                          className="p-4 hover:bg-canvas/50 transition-colors space-y-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="grid size-9 place-items-center rounded-xl bg-canvas border border-line text-muted">
                                <Calendar className="size-4" />
                              </div>
                              <div>
                                <span className="font-bold text-ink">{d.date}</span>
                                <p className="text-xs text-muted mt-0.5">{d.orders} orders fulfilled</p>
                              </div>
                            </div>

                            <p className="text-base font-bold font-display text-ink">
                              ₹{(d.grossPaise / 100).toLocaleString("en-IN")}
                            </p>
                          </div>

                          {/* Visual Proportional Bar */}
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas-alt border border-line-subtle">
                            <div
                              className="h-full rounded-full bg-brand-700 transition-all duration-500 ease-out"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  );
}
