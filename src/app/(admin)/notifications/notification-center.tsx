"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  Filter,
  Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, EmptyState } from "@/components/ui/layout";
import { NOTIFICATION_TYPES } from "@/server/services/notifications";
import {
  dismissAllNotificationsAction,
  markNotificationReadAction,
  resolveNotificationAction,
} from "./actions";

export type NotificationItem = {
  id: string;
  type: string;
  severity: "info" | "warning" | "critical";
  title: string;
  body: string | null;
  link: string | null;
  dedupeKey: string;
  occurrences: number;
  createdAt: Date;
  lastOccurredAt: Date;
  readAt: Date | null;
  resolvedAt: Date | null;
};

export function NotificationCenter({
  initialNotifications,
}: {
  initialNotifications: NotificationItem[];
}) {
  const [items, setItems] = useState<NotificationItem[]>(initialNotifications);
  const [statusFilter, setStatusFilter] = useState<"open" | "resolved" | "all">("open");
  const [severityFilter, setSeverityFilter] = useState<"all" | "critical" | "warning" | "info">("all");
  const [isDismissingAll, setIsDismissingAll] = useState(false);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (statusFilter === "open" && item.resolvedAt) return false;
      if (statusFilter === "resolved" && !item.resolvedAt) return false;
      if (severityFilter !== "all" && item.severity !== severityFilter) return false;
      return true;
    });
  }, [items, statusFilter, severityFilter]);

  const unreadCount = useMemo(() => {
    return items.filter((i) => !i.resolvedAt).length;
  }, [items]);

  const handleMarkRead = async (id: string) => {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, readAt: new Date() } : i)),
    );
    await markNotificationReadAction({ notificationId: id });
  };

  const handleResolve = async (id: string) => {
    setItems((prev) =>
      prev.map((i) =>
        i.id === id ? { ...i, resolvedAt: new Date(), readAt: new Date() } : i,
      ),
    );
    await resolveNotificationAction({ notificationId: id });
  };

  const handleDismissAll = async () => {
    setIsDismissingAll(true);
    setItems((prev) =>
      prev.map((i) => ({ ...i, resolvedAt: new Date(), readAt: new Date() })),
    );
    await dismissAllNotificationsAction({});
    setIsDismissingAll(false);
  };

  const formatTimestamp = (date: Date) => {
    return new Date(date).toLocaleString("en-IN", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Bar with Filters & Batch Action */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {/* Status buttons */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setStatusFilter("open")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === "open"
                  ? "bg-brand-50 text-brand-800"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Open Alerts ({items.filter((i) => !i.resolvedAt).length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("resolved")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === "resolved"
                  ? "bg-brand-50 text-brand-800"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Resolved ({items.filter((i) => i.resolvedAt).length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === "all"
                  ? "bg-brand-50 text-brand-800"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              All ({items.length})
            </button>
          </div>

          {/* Severity selector */}
          <div className="inline-flex items-center gap-1 text-xs text-slate-500">
            <Filter className="size-3.5" />
            <select
              value={severityFilter}
              onChange={(e) =>
                setSeverityFilter(e.target.value as "all" | "critical" | "warning" | "info")
              }
              aria-label="Filter notifications by severity"
              className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 shadow-sm focus:border-brand-500 focus:outline-none"
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical Only</option>
              <option value="warning">Warnings Only</option>
              <option value="info">Info Only</option>
            </select>
          </div>
        </div>

        {unreadCount > 0 ? (
          <Button
            variant="secondary"
            onClick={handleDismissAll}
            disabled={isDismissingAll}
          >
            <CheckCheck className="mr-2 size-4" />
            Dismiss All Open Alerts
          </Button>
        ) : null}
      </div>

      {/* Notifications List */}
      <Card>
        <CardBody className="p-0">
          {filtered.length === 0 ? (
            <div className="py-12">
              <EmptyState
                title="All caught up!"
                description="No notifications matching the current filter."
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filtered.map((item) => {
                const isResolved = !!item.resolvedAt;
                const isUnread = !item.readAt && !isResolved;

                return (
                  <div
                    key={item.id}
                    className={`flex flex-col gap-4 p-5 transition sm:flex-row sm:items-start sm:justify-between ${
                      isUnread
                        ? "bg-amber-50/20"
                        : isResolved
                          ? "opacity-60 bg-slate-50/40"
                          : "hover:bg-slate-50/50"
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      {/* Icon */}
                      <div
                        className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                          item.severity === "critical"
                            ? "bg-rose-100 text-rose-700"
                            : item.severity === "warning"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-blue-100 text-blue-700"
                        }`}
                      >
                        {item.severity === "critical" ? (
                          <AlertCircle className="size-5" />
                        ) : item.severity === "warning" ? (
                          <AlertTriangle className="size-5" />
                        ) : (
                          <Info className="size-5" />
                        )}
                      </div>

                      {/* Content */}
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>
                          {item.occurrences > 1 ? (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                              {item.occurrences}x
                            </span>
                          ) : null}
                          <Badge
                            tone={
                              item.severity === "critical"
                                ? "red"
                                : item.severity === "warning"
                                  ? "amber"
                                  : "blue"
                            }
                          >
                            {NOTIFICATION_TYPES[item.type] ?? item.type}
                          </Badge>
                          {isResolved ? <Badge tone="neutral">Resolved</Badge> : null}
                        </div>

                        {item.body ? (
                          <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                            {item.body}
                          </p>
                        ) : null}

                        <div className="flex items-center gap-3 pt-1 text-[11px] text-slate-400">
                          <span className="flex items-center gap-1 font-mono">
                            <Clock className="size-3" />
                            {formatTimestamp(item.createdAt)}
                          </span>
                          {item.occurrences > 1 ? (
                            <span>
                              Last triggered: {formatTimestamp(item.lastOccurredAt)}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex shrink-0 items-center gap-2 sm:self-center">
                      {item.link ? (
                        <Link
                          href={item.link}
                          className="inline-flex items-center rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
                        >
                          View <ExternalLink className="ml-1 size-3" />
                        </Link>
                      ) : null}

                      {!isResolved ? (
                        <>
                          {isUnread ? (
                            <button
                              type="button"
                              onClick={() => handleMarkRead(item.id)}
                              className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                              title="Mark as read"
                            >
                              <Check className="size-4" />
                            </button>
                          ) : null}

                          <Button
                            variant="secondary"
                            onClick={() => handleResolve(item.id)}
                          >
                            <CheckCircle2 className="mr-1.5 size-3.5 text-emerald-600" />
                            Resolve
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
