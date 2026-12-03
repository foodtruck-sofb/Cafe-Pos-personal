"use client";

import dynamic from "next/dynamic";

function ChartSkeleton({ height = "h-72" }: { height?: string }) {
  return <div className={`${height} w-full animate-pulse rounded-2xl bg-canvas-alt/60`} aria-hidden />;
}

export const RevenueTrendChart = dynamic(
  () => import("./dashboard-charts").then((m) => m.RevenueTrendChart),
  { ssr: false, loading: () => <ChartSkeleton height="h-72" /> },
);

export const ChannelPieChart = dynamic(
  () => import("./dashboard-charts").then((m) => m.ChannelPieChart),
  { ssr: false, loading: () => <ChartSkeleton height="h-64" /> },
);

export const HourlyBarChart = dynamic(
  () => import("./dashboard-charts").then((m) => m.HourlyBarChart),
  { ssr: false, loading: () => <ChartSkeleton height="h-64" /> },
);

export const HorizontalCategoryBarChart = dynamic(
  () => import("./dashboard-charts").then((m) => m.HorizontalCategoryBarChart),
  { ssr: false, loading: () => <ChartSkeleton height="h-64" /> },
);
