"use client";

import { useMemo, useState } from "react";
import {
  Clock,
  Eye,
  Filter,
  Layers,
  Search,
  Shield,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Dialog } from "@/components/ui/client";
import { useFmt } from "@/components/ui/format";

export type AuditLogRow = {
  id: string;
  actorType: "user" | "device" | "system" | "provider" | "public";
  actorId: string | null;
  actorName: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  summary: string | null;
  before: unknown;
  after: unknown;
  ip: string | null;
  createdAt: Date;
};

export function AuditViewer({ logs }: { logs: AuditLogRow[] }) {
  const fmt = useFmt();
  const [search, setSearch] = useState("");
  const [actorFilter, setActorFilter] = useState<string>("all");
  const [selectedEntry, setSelectedEntry] = useState<AuditLogRow | null>(null);

  const filteredLogs = useMemo(() => {
    return logs.filter((l) => {
      if (actorFilter !== "all" && l.actorType !== actorFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        l.action.toLowerCase().includes(q) ||
        l.actorName?.toLowerCase().includes(q) ||
        l.summary?.toLowerCase().includes(q) ||
        l.entityType?.toLowerCase().includes(q)
      );
    });
  }, [logs, search, actorFilter]);

  const actorStats = useMemo(() => {
    return {
      user: logs.filter((l) => l.actorType === "user").length,
      device: logs.filter((l) => l.actorType === "device").length,
      system: logs.filter((l) => l.actorType === "system").length,
      provider: logs.filter((l) => l.actorType === "provider").length,
    };
  }, [logs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Immutable Audit Trail</h1>
          <p className="text-sm text-muted">
            Append-only security log tracking all operational changes, user logins, device syncs, and financial mutations.
          </p>
        </div>
      </div>

      {/* KPI Overview */}
      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Total Logged Events</p>
              <p className="text-2xl font-bold text-ink mt-0.5">{logs.length}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-lime-50 text-lime-700">
              <Shield className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">User Actions</p>
              <p className="text-2xl font-bold text-blue-700 mt-0.5">{actorStats.user}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-700">
              <User className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Device & POS Events</p>
              <p className="text-2xl font-bold text-purple-700 mt-0.5">{actorStats.device}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-purple-50 text-purple-700">
              <Layers className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Automated / Webhook</p>
              <p className="text-2xl font-bold text-amber-700 mt-0.5">
                {actorStats.system + actorStats.provider}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-50 text-amber-700">
              <Clock className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Filter Toolbar */}
      <Card>
        <CardBody className="p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
            <input
              type="text"
              placeholder="Search action, actor, summary..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-line bg-surface focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Filter className="h-4 w-4 shrink-0 text-muted" />
            <select
              aria-label="Filter by actor type"
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              className="flex-1 sm:flex-initial rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
            >
              <option value="all">All Actor Types</option>
              <option value="user">User Accounts</option>
              <option value="device">Terminals & Devices</option>
              <option value="system">Background Jobs & System</option>
              <option value="provider">Aggregators & Providers</option>
              <option value="public">Public Kiosk / QR</option>
            </select>
          </div>
        </CardBody>
      </Card>

      {/* Logs Table */}
      <Card>
        <CardHeader
          title="Security & Mutation Ledger"
          description={`Showing ${filteredLogs.length} matching audit events.`}
        />
        <CardBody className="p-0">
          {filteredLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted">No audit events match your filter.</div>
          ) : (
            <div className="divide-y divide-line">
              {filteredLogs.map((log) => {
                const actorTone =
                  log.actorType === "user"
                    ? "blue"
                    : log.actorType === "device"
                    ? "green"
                    : log.actorType === "provider"
                    ? "amber"
                    : "neutral";

                const hasDiff = log.before !== null || log.after !== null;

                return (
                  <div key={log.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-surface-subtle transition-colors">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="text-right w-24 flex-shrink-0">
                        <p className="text-xs font-semibold text-ink">
                          {fmt.date(log.createdAt)}
                        </p>
                        <p className="text-[11px] text-muted">
                          {fmt.time(log.createdAt)}
                        </p>
                      </div>

                      <div className="min-w-0 border-l border-line pl-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-xs text-ink bg-surface px-1.5 py-0.5 rounded border border-line">
                            {log.action}
                          </span>
                          <Badge tone={actorTone}>{log.actorType.toUpperCase()}</Badge>
                          <span className="text-xs font-semibold text-ink">
                            {log.actorName || log.actorId || "System Worker"}
                          </span>
                          {log.ip && (
                            <span className="text-[11px] text-muted font-mono">({log.ip})</span>
                          )}
                        </div>

                        {log.summary && (
                          <p className="text-xs text-muted mt-0.5">{log.summary}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {hasDiff && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setSelectedEntry(log)}
                        >
                          <Eye className="h-3.5 w-3.5 mr-1" />
                          View Diff
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Before / After Diff Inspector Modal */}
      <Dialog
        open={!!selectedEntry}
        onClose={() => setSelectedEntry(null)}
        title={selectedEntry ? `State Inspection: ${selectedEntry.action}` : "Audit Diff"}
        footer={
          <Button variant="secondary" onClick={() => setSelectedEntry(null)}>Close</Button>
        }
      >
        {selectedEntry && (
          <div className="space-y-4 py-2">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-ink">Actor:</span>
              <span>{selectedEntry.actorName} ({selectedEntry.actorType})</span>
              <span className="text-muted ml-auto">
                {fmt.dateTime(selectedEntry.createdAt)}
              </span>
            </div>

            {selectedEntry.summary && (
              <p className="text-xs text-ink bg-surface-subtle p-2.5 rounded-lg border border-line">
                {selectedEntry.summary}
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <h4 className="text-xs font-bold text-red-700 uppercase mb-1">State Before</h4>
                <pre className="max-h-60 overflow-y-auto p-3 rounded-lg bg-gray-900 text-red-300 font-mono text-[11px] whitespace-pre-wrap">
                  {selectedEntry.before ? JSON.stringify(selectedEntry.before, null, 2) : "null (New entity)"}
                </pre>
              </div>

              <div>
                <h4 className="text-xs font-bold text-lime-700 uppercase mb-1">State After</h4>
                <pre className="max-h-60 overflow-y-auto p-3 rounded-lg bg-gray-900 text-lime-300 font-mono text-[11px] whitespace-pre-wrap">
                  {selectedEntry.after ? JSON.stringify(selectedEntry.after, null, 2) : "null (Deleted entity)"}
                </pre>
              </div>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
