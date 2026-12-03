"use client";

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

export function TopProductsRevenueChart({
  data,
}: {
  data: { name: string; fullName?: string; revenue: number; quantity: number }[];
}) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 8, right: 30, left: 20, bottom: 0 }}>
          <XAxis
            type="number"
            stroke="#94a3b8"
            fontSize={11}
            tickFormatter={(v) => `₹${v}`}
            axisLine={false}
            tickLine={false}
          />
          <YAxis type="category" dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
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
  );
}

export function ChannelSharePieChart({
  data,
}: {
  data: { name: string; revenue: number; color: string }[];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie data={data} cx="50%" cy="50%" innerRadius={60} outerRadius={84} paddingAngle={3} dataKey="revenue">
          {data.map((entry, index) => (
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
  );
}

export function ChannelOrdersBarChart({
  data,
}: {
  data: { name: string; orders: number; color: string }[];
}) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 12, right: 10, left: -20, bottom: 0 }}>
          <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
          <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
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
            {data.map((entry, index) => (
              <Cell key={`bar-ch-${index}`} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TenderBreakdownBarChart({
  data,
}: {
  data: { name: string; amount: number; color: string }[];
}) {
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart layout="vertical" data={data} margin={{ top: 8, right: 30, left: 35, bottom: 0 }}>
          <XAxis
            type="number"
            stroke="#94a3b8"
            fontSize={11}
            tickFormatter={(v) => `₹${v}`}
            axisLine={false}
            tickLine={false}
          />
          <YAxis type="category" dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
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
            {data.map((entry, index) => (
              <Cell key={`bar-td-${index}`} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DailySalesAreaChart({
  data,
}: {
  data: { date: string; revenue: number; orders: number }[];
}) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 12, left: -10, bottom: 0 }}>
          <defs>
            <linearGradient id="reportsDailyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#84cc16" stopOpacity={0.4} />
              <stop offset="60%" stopColor="#d9f99d" stopOpacity={0.12} />
              <stop offset="100%" stopColor="#d9f99d" stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} dy={6} />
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
  );
}
