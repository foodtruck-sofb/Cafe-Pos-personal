"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  HardDrive,
  Layers,
  RefreshCw,
  Server,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import type { SystemHealthData } from "@/server/services/system-health";

export function SystemDashboard({ data }: { data: SystemHealthData }) {
  const router = useRouter();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = () => {
    setIsRefreshing(true);
    router.refresh();
    setTimeout(() => setIsRefreshing(false), 600);
  };

  const formatUptime = (seconds: number) => {
    const d = Math.floor(seconds / (3600 * 24));
    const h = Math.floor((seconds % (3600 * 24)) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    const parts = [];
    if (d > 0) parts.push(`${d}d`);
    if (h > 0) parts.push(`${h}h`);
    if (m > 0) parts.push(`${m}m`);
    parts.push(`${s}s`);
    return parts.join(" ");
  };

  return (
    <div className="space-y-6">
      {/* System Status Banner */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div
            className={`flex size-12 items-center justify-center rounded-xl ${
              data.status === "healthy"
                ? "bg-emerald-100 text-emerald-800"
                : data.status === "degraded"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-rose-100 text-rose-800"
            }`}
          >
            {data.status === "healthy" ? (
              <CheckCircle2 className="size-6" />
            ) : (
              <AlertTriangle className="size-6" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                System Status: {data.status.toUpperCase()}
              </h2>
              <span className="relative flex size-2.5">
                <span
                  className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                    data.status === "healthy" ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                <span
                  className={`relative inline-flex size-2.5 rounded-full ${
                    data.status === "healthy" ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Last checked: {new Date(data.checkedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button variant="secondary" onClick={handleRefresh} disabled={isRefreshing}>
            <RefreshCw className={`mr-2 size-4 ${isRefreshing ? "animate-spin" : ""}`} />
            {isRefreshing ? "Refreshing..." : "Refresh Diagnostics"}
          </Button>
        </div>
      </div>

      {/* Core Vitals 4-Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Database */}
        <Card>
          <CardBody className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Database Engine</span>
              <Database className="size-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-xl font-bold text-slate-900">{data.database.engine}</p>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
              <span>Status: <strong className="text-emerald-700">Connected</strong></span>
              <span>Latency: <strong className="font-mono text-slate-900">{data.database.pingLatencyMs} ms</strong></span>
            </div>
          </CardBody>
        </Card>

        {/* Runtime */}
        <Card>
          <CardBody className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Server Runtime</span>
              <Server className="size-4 text-blue-600" />
            </div>
            <p className="mt-2 text-xl font-bold text-slate-900">Node {data.server.nodeVersion}</p>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
              <span>Platform: <strong className="text-slate-700">{data.server.platform} ({data.server.arch})</strong></span>
              <span>Uptime: <strong className="font-mono text-slate-900">{formatUptime(data.server.uptimeSeconds)}</strong></span>
            </div>
          </CardBody>
        </Card>

        {/* Memory */}
        <Card>
          <CardBody className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Memory Usage</span>
              <Cpu className="size-4 text-indigo-600" />
            </div>
            <p className="mt-2 text-xl font-bold text-slate-900">{data.server.memoryHeapUsedMB} MB <span className="text-xs font-normal text-slate-500">Heap</span></p>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
              <span>RSS: <strong className="font-mono text-slate-900">{data.server.memoryRssMB} MB</strong></span>
              <span>Free OS: <strong className="font-mono text-slate-900">{data.server.freeMemGB} / {data.server.totalMemGB} GB</strong></span>
            </div>
          </CardBody>
        </Card>

        {/* Background Jobs */}
        <Card>
          <CardBody className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Background Jobs</span>
              <Zap className="size-4 text-amber-600" />
            </div>
            <p className="mt-2 text-xl font-bold text-slate-900">
              {data.jobs.pending + data.jobs.running} Active
            </p>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
              <span>Completed: <strong className="font-mono text-emerald-700">{data.jobs.completed}</strong></span>
              <span>Failed: <strong className={`font-mono ${data.jobs.failed > 0 ? "text-rose-600" : "text-slate-900"}`}>{data.jobs.failed}</strong></span>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Database Record Matrix */}
      <Card>
        <CardHeader
          title="Database Record Matrix"
          description="Live tally of records stored across all operational domain tables."
        />
        <CardBody className="p-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {Object.entries(data.tableCounts).map(([tableName, count]) => (
              <div
                key={tableName}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 transition hover:bg-slate-100/60"
              >
                <div>
                  <p className="text-xs font-medium capitalize text-slate-500">
                    {tableName.replace(/([A-Z])/g, " $1")}
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-bold text-slate-900">
                    {count.toLocaleString()}
                  </p>
                </div>
                <Badge tone="neutral">OK</Badge>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>

      {/* Architecture & Integrity Guarantees */}
      <Card>
        <CardHeader
          title="Architecture &amp; Data Integrity Guarantees"
          description="Food truck POS architectural properties and reliability controls."
        />
        <CardBody className="p-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ShieldCheck className="size-4 text-brand-700" />
                Integer Currency Guarantee
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                All prices, taxes, discounts, commissions, and ledgers are stored strictly in integer paise (₹1 = 100 paise). Floating-point rounding drift is mathematically prevented at the database schema level.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Layers className="size-4 text-brand-700" />
                Auditable Ledgers
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Inventory balances, cash drawer counts, and loyalty points are backed by immutable transaction ledgers (<code>stock_movements</code>, <code>cash_session_entries</code>, <code>loyalty_ledger</code>) with signed actors.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <HardDrive className="size-4 text-brand-700" />
                Local Zero-Latency Resilience
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                The food truck mini-server executes 100% on-premises without round-tripping to cloud servers for kitchen tickets or order creation, maintaining sub-10ms response times even during high festival rush.
              </p>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
