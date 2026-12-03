"use client";

import dynamic from "next/dynamic";

function ChartSkeleton({ height = "h-64" }: { height?: string }) {
  return <div className={`${height} w-full animate-pulse rounded-2xl bg-canvas-alt/60`} aria-hidden />;
}

export const TopProductsRevenueChart = dynamic(
  () => import("./reports-charts").then((m) => m.TopProductsRevenueChart),
  { ssr: false, loading: () => <ChartSkeleton height="h-64" /> },
);

export const ChannelSharePieChart = dynamic(
  () => import("./reports-charts").then((m) => m.ChannelSharePieChart),
  { ssr: false, loading: () => <ChartSkeleton height="h-56" /> },
);

export const ChannelOrdersBarChart = dynamic(
  () => import("./reports-charts").then((m) => m.ChannelOrdersBarChart),
  { ssr: false, loading: () => <ChartSkeleton height="h-64" /> },
);

export const TenderBreakdownBarChart = dynamic(
  () => import("./reports-charts").then((m) => m.TenderBreakdownBarChart),
  { ssr: false, loading: () => <ChartSkeleton height="h-56" /> },
);

export const DailySalesAreaChart = dynamic(
  () => import("./reports-charts").then((m) => m.DailySalesAreaChart),
  { ssr: false, loading: () => <ChartSkeleton height="h-64" /> },
);
