"use client";

import Link from "next/link";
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
import { ShoppingCart, TrendingUp, Clock, CreditCard, Layers } from "lucide-react";
import type { CategoryBreakdown, HourlyPerformance, TrendPoint } from "@/server/services/dashboard";
import { LinkButton } from "@/components/ui/button";

const CHANNEL_COLORS: Record<string, string> = {
  "in-house pos": "#151515",
  "pos": "#151515",
  "self-service kiosk": "#a3e635",
  "kiosk": "#a3e635",
  "qr table / counter": "#64748b",
  "qr": "#64748b",
  "swiggy": "#ea580c",
  "zomato": "#e11d48",
};

const FALLBACK_PALETTE = ["#151515", "#a3e635", "#64748b", "#ea580c", "#4d7c0f", "#d97706", "#a8a29e"];

const METHOD_COLORS: Record<string, string> = {
  cash: "#a3e635",
  upi: "#151515",
  card: "#64748b",
  wallet: "#7c3aed",
  marketplace: "#ea580c",
  other: "#64748b",
};

export function RevenueTrendChart({ data, currency = "₹" }: { data: TrendPoint[]; currency?: string }) {
  const totalSales = (data ?? []).reduce((acc, curr) => acc + curr.salesPaise, 0);

  if (!data || data.length === 0 || totalSales === 0) {
    return (
      <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-canvas/40 p-6 text-center">
        <div className="grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-700 shadow-xs">
          <TrendingUp className="size-6" />
        </div>
        <p className="mt-3 text-sm font-bold text-ink">No sales recorded in this timeframe</p>
        <p className="mt-1 max-w-sm text-xs text-muted leading-relaxed">
          Once orders are placed via POS, self-service kiosk, or QR menus, real-time velocity curves will illuminate here.
        </p>
        <div className="mt-4 flex items-center gap-2">
          <LinkButton href="/pos" size="sm" className="bg-brand-700 hover:bg-brand-800">
            <ShoppingCart className="size-3.5 mr-1" /> Open POS
          </LinkButton>
          <Link href="/orders" className="text-xs font-semibold text-brand-700 hover:underline">
            View orders →
          </Link>
        </div>
      </div>
    );
  }

  // If there's only 1 point, add a morning baseline so area fills gracefully
  let chartData = data.map((d) => ({
    ...d,
    salesFormatted: Math.round(d.salesPaise / 100),
  }));

  if (chartData.length === 1) {
    chartData = [
      { label: "Opening", salesPaise: 0, orders: 0, salesFormatted: 0 },
      ...chartData,
    ];
  }

  return (
    <div className="h-72 w-full pt-1">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 12, right: 12, left: -10, bottom: 0 }}>
          <defs>
            <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a3e635" stopOpacity={0.55} />
              <stop offset="60%" stopColor="#d9f99d" stopOpacity={0.2} />
              <stop offset="100%" stopColor="#d9f99d" stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="label"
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
            tickFormatter={(val) => `${currency}${val}`}
            dx={-4}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#ffffff",
              borderRadius: "1rem",
              border: "1px solid #e2e8e3",
              boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)",
              fontSize: "12px",
              padding: "10px 14px",
            }}
            formatter={(value, name) => [
              name === "salesFormatted" ? `${currency}${value}` : String(value ?? 0),
              name === "salesFormatted" ? "Net Revenue" : "Tickets",
            ]}
          />
          <Area
            type="monotone"
            dataKey="salesFormatted"
            stroke="#84cc16"
            strokeWidth={3}
            fillOpacity={1}
            fill="url(#revenueGrad)"
            activeDot={{
              r: 6,
              fill: "#151515",
              stroke: "#ffffff",
              strokeWidth: 2.5,
              className: "shadow-lg",
            }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ChannelPieChart({ data, currency = "₹" }: { data: CategoryBreakdown[]; currency?: string }) {
  if (!data || data.length === 0) {
    return (
      <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-canvas/40 p-6 text-center">
        <div className="grid size-12 place-items-center rounded-2xl bg-amber-50 text-amber-700 shadow-xs">
          <Layers className="size-6" />
        </div>
        <p className="mt-3 text-sm font-bold text-ink">No channel volume yet</p>
        <p className="mt-1 max-w-xs text-xs text-muted leading-relaxed">
          Compare revenue and ticket share across POS, Kiosk, QR, Swiggy, and Zomato.
        </p>
        <Link href="/pricing" className="mt-3 text-xs font-semibold text-brand-700 hover:underline">
          Manage channel pricing →
        </Link>
      </div>
    );
  }

  const totalPaise = data.reduce((a, b) => a + b.amountPaise, 0);
  const totalOrders = data.reduce((a, b) => a + b.value, 0);

  const formatted = data.map((d) => {
    const key = d.name.toLowerCase().trim();
    const color = CHANNEL_COLORS[key] ?? FALLBACK_PALETTE[Math.abs(d.name.length) % FALLBACK_PALETTE.length];
    const pct = totalPaise > 0 ? Math.round((d.amountPaise / totalPaise) * 100) : 0;
    return {
      name: d.name,
      value: Math.round(d.amountPaise / 100),
      rawAmount: d.amountPaise,
      orders: d.value,
      percentage: pct,
      color,
    };
  });

  return (
    <div className="flex flex-col items-center pt-1">
      {/* Donut Container with Centered Metric Callout */}
      <div className="relative h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={formatted}
              cx="50%"
              cy="50%"
              innerRadius={62}
              outerRadius={84}
              paddingAngle={3}
              dataKey="value"
            >
              {formatted.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} stroke="#ffffff" strokeWidth={2} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                backgroundColor: "#ffffff",
                borderRadius: "1rem",
                border: "1px solid #e2e8e3",
                boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.1)",
                fontSize: "12px",
                padding: "10px 14px",
              }}
              formatter={(value, name) => [`${currency}${value}`, String(name)]}
            />
          </PieChart>
        </ResponsiveContainer>

        {/* Center Donut Hole KPI */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted">Total Sales</span>
          <span className="tabular font-display text-xl font-extrabold text-ink">
            {currency}{Math.round(totalPaise / 100).toLocaleString("en-IN")}
          </span>
          <span className="text-[11px] font-semibold text-lime-700">{totalOrders} orders</span>
        </div>
      </div>

      {/* Custom High-Contrast Legend Chips */}
      <div className="mt-2 flex w-full flex-wrap justify-center gap-2 text-xs">
        {formatted.map((f) => (
          <div
            key={f.name}
            className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-2.5 py-1 text-ink shadow-2xs"
          >
            <span className="size-2.5 rounded-full" style={{ backgroundColor: f.color }} />
            <span className="font-semibold text-ink">{f.name}</span>
            <span className="font-bold text-muted text-[11px]">({f.percentage}%)</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HourlyBarChart({ data }: { data: HourlyPerformance[] }) {
  const activeHours = (data ?? []).filter((d) => d.hour >= 8 && d.hour <= 22);
  const totalOrders = activeHours.reduce((acc, curr) => acc + curr.orders, 0);
  const maxOrders = Math.max(...activeHours.map((h) => h.orders), 1);

  if (!data || data.length === 0 || totalOrders === 0) {
    return (
      <div className="flex min-h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-canvas/40 p-6 text-center">
        <div className="grid size-12 place-items-center rounded-2xl bg-canvas text-muted shadow-xs">
          <Clock className="size-6 text-muted/70" />
        </div>
        <p className="mt-3 text-sm font-bold text-ink">No hourly order traffic</p>
        <p className="mt-1 max-w-xs text-xs text-muted leading-relaxed">
          Order velocity will identify your lunch &amp; dinner peak rush hours.
        </p>
      </div>
    );
  }

  return (
    <div className="h-56 w-full pt-1">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={activeHours} margin={{ top: 12, right: 10, left: -22, bottom: 0 }}>
          <XAxis
            dataKey="label"
            stroke="#94a3b8"
            fontSize={10}
            tickLine={false}
            axisLine={false}
            dy={4}
          />
          <YAxis
            stroke="#94a3b8"
            fontSize={10}
            tickLine={false}
            axisLine={false}
            allowDecimals={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#ffffff",
              borderRadius: "0.75rem",
              border: "1px solid #e2e8e3",
              boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
              fontSize: "12px",
            }}
            formatter={(val) => [String(val ?? 0), "Tickets"]}
          />
          <Bar dataKey="orders" radius={[6, 6, 0, 0]}>
            {activeHours.map((entry, index) => {
              const isPeak = entry.orders === maxOrders && entry.orders > 0;
              return (
                <Cell
                  key={`bar-${index}`}
                  fill={isPeak ? "#a3e635" : "#151515"}
                  className="transition-colors hover:opacity-80"
                />
              );
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function HorizontalCategoryBarChart({ data, currency = "₹" }: { data: CategoryBreakdown[]; currency?: string }) {
  if (!data || data.length === 0) {
    return (
      <div className="flex min-h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-canvas/40 p-6 text-center">
        <div className="grid size-12 place-items-center rounded-2xl bg-canvas text-muted shadow-xs">
          <CreditCard className="size-6 text-muted/70" />
        </div>
        <p className="mt-3 text-sm font-bold text-ink">No payment records</p>
        <p className="mt-1 max-w-xs text-xs text-muted leading-relaxed">
          Cash, UPI, QR, and Card splits will appear as sales settle.
        </p>
      </div>
    );
  }

  const totalPaise = data.reduce((a, b) => a + b.amountPaise, 0);

  const formatted = data.slice(0, 5).map((d) => {
    const key = d.name.toLowerCase().trim();
    const color = METHOD_COLORS[key] ?? "#151515";
    const amount = Math.round(d.amountPaise / 100);
    const pct = totalPaise > 0 ? Math.round((d.amountPaise / totalPaise) * 100) : 0;
    return {
      name: d.name.toUpperCase(),
      amount,
      orders: d.value,
      percentage: pct,
      color,
    };
  });

  return (
    <div className="h-56 w-full pt-1">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          layout="vertical"
          data={formatted}
          margin={{ top: 8, right: 30, left: 35, bottom: 0 }}
        >
          <XAxis
            type="number"
            domain={[0, "auto"]}
            stroke="#94a3b8"
            fontSize={11}
            tickFormatter={(v) => `${currency}${v}`}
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
            formatter={(v) => [`${currency}${v}`, "Collected"]}
          />
          <Bar dataKey="amount" radius={[0, 6, 6, 0]}>
            {formatted.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

