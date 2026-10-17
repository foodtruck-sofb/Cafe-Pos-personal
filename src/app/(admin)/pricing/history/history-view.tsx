"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, History, Search, User } from "lucide-react";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";

export type PriceHistoryEntry = {
  id: string;
  itemType: string;
  itemName: string;
  channelName: string | null;
  locationName: string | null;
  oldPricePaise: number | null;
  newPricePaise: number | null;
  effectiveAt: string;
  reason: string | null;
  publicationStatus: string;
  actorName: string | null;
};

export function PriceHistoryView({
  history,
  channels,
}: {
  history: PriceHistoryEntry[];
  channels: { id: string; name: string }[];
}) {
  const [search, setSearch] = useState("");
  const [selectedChannel, setSelectedChannel] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");

  const filtered = useMemo(() => {
    return history.filter((h) => {
      const matchSearch =
        !search ||
        h.itemName.toLowerCase().includes(search.toLowerCase()) ||
        (h.reason && h.reason.toLowerCase().includes(search.toLowerCase()));
      const matchChannel =
        selectedChannel === "all" ||
        (selectedChannel === "direct" && !h.channelName) ||
        h.channelName === selectedChannel;
      const matchStatus = selectedStatus === "all" || h.publicationStatus === selectedStatus;
      return matchSearch && matchChannel && matchStatus;
    });
  }, [history, search, selectedChannel, selectedStatus]);

  // Statistics
  const stats = useMemo(() => {
    const total = history.length;
    const published = history.filter((h) => h.publicationStatus === "published").length;
    const manual = history.filter((h) => h.publicationStatus === "manually_confirmed").length;
    const pending = history.filter((h) => h.publicationStatus === "pending" || h.publicationStatus === "manual_action_required").length;
    return { total, published, manual, pending };
  }, [history]);

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case "published":
        return <Badge tone="green">Published</Badge>;
      case "manually_confirmed":
        return <Badge tone="blue">Manual Confirmed</Badge>;
      case "pending":
        return <Badge tone="amber">Pending</Badge>;
      case "manual_action_required":
        return <Badge tone="amber">Action Needed</Badge>;
      case "failed":
        return <Badge tone="red">Failed</Badge>;
      default:
        return <Badge tone="neutral">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-line bg-surface p-4 shadow-sm">
          <p className="text-xs font-medium text-muted">Total Price Events</p>
          <p className="text-2xl font-bold text-ink mt-1">{stats.total}</p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4 shadow-sm">
          <p className="text-xs font-medium text-muted">Direct / Auto Published</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">{stats.published}</p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4 shadow-sm">
          <p className="text-xs font-medium text-muted">Portal Confirmed</p>
          <p className="text-2xl font-bold text-blue-700 mt-1">{stats.manual}</p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4 shadow-sm">
          <p className="text-xs font-medium text-muted">Pending / Action Required</p>
          <p className="text-2xl font-bold text-amber-700 mt-1">{stats.pending}</p>
        </div>
      </div>

      {/* Filter Bar */}
      <Card>
        <CardBody className="py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="size-4 absolute left-3 top-2.5 text-muted pointer-events-none" />
              <input
                type="text"
                placeholder="Search by product name, ingredient, or batch reason..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-lg border border-line bg-canvas pl-9 pr-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedChannel}
                onChange={(e) => setSelectedChannel(e.target.value)}
                className="rounded-lg border border-line px-3 py-1.5 text-sm bg-surface focus:outline-none"
              >
                <option value="all">All Channels</option>
                {channels.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="rounded-lg border border-line px-3 py-1.5 text-sm bg-surface focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="published">Published</option>
                <option value="manually_confirmed">Manual Confirmed</option>
                <option value="manual_action_required">Action Required</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
              </select>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* History Table */}
      <Card>
        <CardHeader
          title={
            <div className="flex items-center gap-2">
              <History className="size-5 text-brand-700" />
              <span>Audit Trail of Price Adjustments</span>
            </div>
          }
          description="Immutable record of every base price and channel-specific override modification."
        />
        <CardBody className="p-0">
          {filtered.length === 0 ? (
            <div className="p-12 text-center text-muted">
              <p className="font-medium text-ink">No price change records found</p>
              <p className="text-sm mt-1">Adjust filters or modify a price to begin recording audit events.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-canvas/60 text-xs font-semibold uppercase text-muted">
                  <tr>
                    <th className="px-5 py-3">Effective Date</th>
                    <th className="px-5 py-3">Item / Target</th>
                    <th className="px-5 py-3">Channel / Location</th>
                    <th className="px-5 py-3">Price Adjustment</th>
                    <th className="px-5 py-3">Publication Status</th>
                    <th className="px-5 py-3">Reason / Context</th>
                    <th className="px-5 py-3">Changed By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map((h) => {
                    const oldP = h.oldPricePaise !== null ? h.oldPricePaise / 100 : null;
                    const newP = h.newPricePaise !== null ? h.newPricePaise / 100 : null;
                    const delta = oldP !== null && newP !== null ? newP - oldP : null;
                    const deltaPct = oldP && delta !== null ? ((delta / oldP) * 100).toFixed(1) : null;

                    return (
                      <tr key={h.id} className="hover:bg-canvas/50 transition-colors">
                        <td className="px-5 py-3.5 whitespace-nowrap text-xs text-muted">
                          <div className="font-medium text-ink">
                            {new Date(h.effectiveAt).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </div>
                          <div>
                            {new Date(h.effectiveAt).toLocaleTimeString("en-IN", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 font-medium text-ink">
                          <div>{h.itemName}</div>
                          <span className="text-[11px] text-muted uppercase font-normal">{h.itemType}</span>
                        </td>
                        <td className="px-5 py-3.5 text-muted">
                          <div>{h.channelName || "Base / All Channels"}</div>
                          {h.locationName && (
                            <div className="text-xs text-brand-700">{h.locationName}</div>
                          )}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 font-medium tabular">
                            {oldP !== null ? (
                              <span className="text-muted line-through">₹{oldP.toFixed(0)}</span>
                            ) : (
                              <span className="text-muted text-xs">New</span>
                            )}
                            <span className="text-muted">→</span>
                            {newP !== null ? (
                              <span className="font-bold text-ink">₹{newP.toFixed(0)}</span>
                            ) : (
                              <span className="text-muted italic">Removed</span>
                            )}
                            {delta !== null && delta !== 0 && (
                              <span
                                className={`inline-flex items-center text-xs font-semibold ml-1 ${
                                  delta > 0 ? "text-emerald-700" : "text-amber-700"
                                }`}
                              >
                                {delta > 0 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}
                                {deltaPct}%
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">{renderStatusBadge(h.publicationStatus)}</td>
                        <td className="px-5 py-3.5 text-xs text-muted max-w-xs truncate">
                          {h.reason || "Scheduled or manual adjustment"}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap text-xs text-muted">
                          <div className="flex items-center gap-1.5">
                            <User className="size-3.5 text-muted" />
                            <span>{h.actorName || "System / Auto"}</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
