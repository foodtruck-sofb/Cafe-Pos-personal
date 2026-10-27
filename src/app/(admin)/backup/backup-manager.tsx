"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Clock,
  Database,
  FileCode,
  HardDrive,
  ShieldAlert,
  Smartphone,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader, Notice } from "@/components/ui/layout";
import type { BackupRunRecord } from "@/server/services/backup";
import { downloadCsv, ExportButton, ListPager, ListToolbar, useListView } from "@/components/ui/list-kit";
import { runBackupAction } from "./actions";

export function BackupManager({
  backupRuns: initialRuns,
  backupReminderDays,
  initialDaysSinceLastBackup,
}: {
  backupRuns: BackupRunRecord[];
  backupReminderDays: number;
  initialDaysSinceLastBackup: number;
}) {
  const [runs, setRuns] = useState<BackupRunRecord[]>(initialRuns);
  const [daysSinceLastBackup, setDaysSinceLastBackup] = useState<number>(initialDaysSinceLastBackup);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const runView = useListView(runs, {
    getId: (r) => r.id,
    searchText: (r) => `${r.kind} ${r.status}`,
    filters: { kind: (r, v) => r.kind === v, status: (r, v) => r.status === v },
    sorts: { created: (a, b) => +new Date(a.createdAt) - +new Date(b.createdAt), size: (a, b) => (a.bytes ?? 0) - (b.bytes ?? 0) },
    defaultSort: "created",
    pageSize: 10,
  });

  const lastRun = runs[0];
  const lastRunDate = lastRun ? new Date(lastRun.createdAt) : null;
  const isOverdue = daysSinceLastBackup > backupReminderDays;

  const handleRunBackup = async (kind: "json_export" | "database_dump") => {
    setIsRunning(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await runBackupAction({ kind });
      if (res.ok) {
        setRuns((prev) => [res.data.backup, ...prev]);
        setDaysSinceLastBackup(0);
        setSuccessMsg(
          `Backup completed successfully (${Math.round((res.data.backup.bytes ?? 0) / 1024)} KB).`,
        );

        if (res.data.payloadJson) {
          const blob = new Blob([res.data.payloadJson], { type: "application/json;charset=utf-8;" });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.setAttribute("href", url);
          link.setAttribute("download", `pos_backup_${new Date().toISOString().split("T")[0]}.json`);
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(url);
        }
      } else {
        setError(res.error);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsRunning(false);
    }
  };

  const formatBytes = (bytes: number | null) => {
    if (!bytes) return "—";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="space-y-6">
      {isOverdue ? (
        <Notice
          tone="amber"
          title="Backup Reminder: Time to back up your food truck data"
        >
          It has been {daysSinceLastBackup === 999 ? "more than a week" : `${daysSinceLastBackup} days`} since your last recorded backup.
          Your policy requires a snapshot every {backupReminderDays} days.
        </Notice>
      ) : null}

      {successMsg ? (
        <Notice tone="green" title="Backup Created">
          {successMsg}
        </Notice>
      ) : null}

      {error ? (
        <Notice tone="red" title="Backup Failed">
          {error}
        </Notice>
      ) : null}

      {/* Status Overview Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardBody className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Last Backup</p>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  {lastRunDate ? lastRunDate.toLocaleDateString("en-IN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "Never"}
                </p>
                <div className="mt-1">
                  {lastRun?.status === "succeeded" ? (
                    <Badge tone="green">Healthy</Badge>
                  ) : lastRun?.status === "failed" ? (
                    <Badge tone="red">Failed</Badge>
                  ) : (
                    <Badge tone="amber">Pending</Badge>
                  )}
                </div>
              </div>
              <div className="flex size-10 items-center justify-center rounded-lg bg-lime-50 text-lime-700">
                <CheckCircle2 className="size-5" />
              </div>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Reminder Schedule</p>
                <p className="mt-1 text-lg font-bold text-slate-900">Every {backupReminderDays} Days</p>
                <p className="mt-1 text-xs text-slate-500">
                  {isOverdue ? "Overdue" : "Next reminder in good standing"}
                </p>
              </div>
              <div className="flex size-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                <Clock className="size-5" />
              </div>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Database Engine</p>
                <p className="mt-1 text-lg font-bold text-slate-900">Embedded PGlite</p>
                <p className="mt-1 text-xs text-slate-500">Dir: .data/pglite</p>
              </div>
              <div className="flex size-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
                <HardDrive className="size-5" />
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Manual Backup Trigger Card */}
      <Card>
        <CardHeader
          title="Create New Backup"
          description="Initiate an immediate point-in-time snapshot of your food truck database."
        />
        <CardBody className="p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h4 className="text-sm font-semibold text-slate-900">JSON Configuration &amp; Master Snapshot</h4>
              <p className="text-xs text-slate-600">
                Exports all menu items, price matrices, ingredients, recipes, suppliers, and tax settings in human-readable JSON. Automatically downloads a copy to your computer.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => handleRunBackup("json_export")}
                disabled={isRunning}
              >
                <FileCode className="mr-2 size-4" />
                {isRunning ? "Running..." : "Export JSON Snapshot"}
              </Button>
              <Button
                variant="secondary"
                onClick={() => handleRunBackup("database_dump")}
                disabled={isRunning}
              >
                <Database className="mr-2 size-4" />
                {isRunning ? "Running..." : "Record DB Checkpoint"}
              </Button>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Backup Runs History */}
      <Card>
        <CardHeader
          title="Backup Run History"
          description="Log of recent database checkpoints and configuration exports."
        />
        <ListToolbar
          view={runView}
          placeholder="Search…"
          filters={[
            { key: "kind", label: "Kind", options: [{ value: "json_export", label: "JSON snapshot" }, { value: "database_dump", label: "DB checkpoint" }] },
            { key: "status", label: "Status", options: [{ value: "succeeded", label: "Success" }, { value: "failed", label: "Failed" }] },
          ]}
          sorts={[
            { key: "created", label: "Date" },
            { key: "size", label: "Size" },
          ]}
        >
          <ExportButton
            onClick={() =>
              downloadCsv(
                `backup-history-${new Date().toISOString().slice(0, 10)}.csv`,
                ["Time", "Kind", "Status", "Bytes"],
                runView.filtered.map((r) => [new Date(r.createdAt).toISOString(), r.kind, r.status, r.bytes]),
              )
            }
          />
        </ListToolbar>
        <CardBody className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-6 py-3">Timestamp</th>
                  <th className="px-6 py-3">Kind</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Size</th>
                  <th className="px-6 py-3">Record Breakdown</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {runView.filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-slate-400">
                      No backups recorded yet. Click &quot;Export JSON Snapshot&quot; above to create your first backup.
                    </td>
                  </tr>
                ) : (
                  runView.visible.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/50">
                      <td className="whitespace-nowrap px-6 py-4 font-mono text-xs text-slate-900">
                        {new Date(r.createdAt).toLocaleString("en-IN", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="whitespace-nowrap px-6 py-4">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-900">
                          {r.kind === "json_export" ? (
                            <>
                              <FileCode className="size-3.5 text-brand-600" />
                              JSON Snapshot
                            </>
                          ) : (
                            <>
                              <Database className="size-3.5 text-blue-600" />
                              DB Checkpoint
                            </>
                          )}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-6 py-4">
                        {r.status === "succeeded" ? (
                          <Badge tone="green">Success</Badge>
                        ) : (
                          <Badge tone="red">Failed</Badge>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-6 py-4 font-mono text-xs text-slate-600">
                        {formatBytes(r.bytes)}
                      </td>
                      <td className="px-6 py-4">
                        {r.tableCounts ? (
                          <div className="flex flex-wrap gap-1">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                              Products: {r.tableCounts.products ?? 0}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                              Ingredients: {r.tableCounts.ingredients ?? 0}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                              Orders: {r.tableCounts.orders ?? 0}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                              Suppliers: {r.tableCounts.suppliers ?? 0}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardBody>
        <ListPager view={runView} />
      </Card>

      {/* Food Truck Hardware Disaster Recovery Guide */}
      <Card>
        <CardHeader
          title="Disaster Recovery &amp; Hardware Replacement Guide"
          description="Operational procedures for food truck staff when experiencing hardware failure, tablet loss, or connectivity outages."
        />
        <CardBody className="p-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="flex size-8 items-center justify-center rounded-md bg-brand-100 text-brand-800">
                <Smartphone className="size-4" />
              </div>
              <h4 className="text-sm font-semibold text-slate-900">1. Tablet / POS Failure</h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                If the primary billing tablet or POS terminal screen breaks during rush hour:
              </p>
              <ol className="list-decimal pl-4 text-xs text-slate-600 space-y-1">
                <li>Power on the emergency backup tablet or smartphone.</li>
                <li>Connect to the truck&apos;s local WiFi router.</li>
                <li>Navigate to the POS URL. Staff pin/credentials remain valid.</li>
                <li>No active orders or kitchen tickets will be lost.</li>
              </ol>
            </div>

            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="flex size-8 items-center justify-center rounded-md bg-blue-100 text-blue-800">
                <HardDrive className="size-4" />
              </div>
              <h4 className="text-sm font-semibold text-slate-900">2. Embedded Data Storage</h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                All relational data, recipes, and transactions are persisted in PGlite:
              </p>
              <ul className="list-disc pl-4 text-xs text-slate-600 space-y-1">
                <li>Database files reside in <code>.data/pglite/</code>.</li>
                <li>Write-ahead logs guarantee ACID safety across power losses.</li>
                <li>Do not manually delete or rename files in <code>.data/</code>.</li>
                <li>Nightly JSON snapshots protect against catastrophic drive damage.</li>
              </ul>
            </div>

            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="flex size-8 items-center justify-center rounded-md bg-amber-100 text-amber-800">
                <ShieldAlert className="size-4" />
              </div>
              <h4 className="text-sm font-semibold text-slate-900">3. Cell Signal Drop / Offline</h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                When serving food at remote parks, festivals, or highway stops without internet:
              </p>
              <ul className="list-disc pl-4 text-xs text-slate-600 space-y-1">
                <li>The food truck POS runs 100% locally on the truck&apos;s mini-server.</li>
                <li>Kitchen displays and thermal receipt printers continue printing.</li>
                <li>Cash transactions and UPI static QR receipts process normally.</li>
                <li>Platform webhook sync automatically catches up once internet returns.</li>
              </ul>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
