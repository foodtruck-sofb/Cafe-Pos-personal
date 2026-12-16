"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Clock, LifeBuoy, MessageSquare, Phone } from "lucide-react";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Dialog, useAction, useToast } from "@/components/ui/client";
import { updateSupportTicketAction } from "./actions";

export type SupportTicketRow = {
  id: string;
  ticketNumber: string;
  orderNumber: string | null;
  customerName: string;
  customerPhone: string;
  category: string;
  subject: string;
  description: string;
  priority: "normal" | "urgent";
  status: "open" | "in_progress" | "resolved" | "closed";
  adminReply: string | null;
  createdAt: string;
};

export function SupportManager({
  tickets,
  canManage,
  locale,
  timeZone,
}: {
  tickets: SupportTicketRow[];
  canManage: boolean;
  locale: string;
  timeZone: string;
}) {
  const toast = useToast();
  const fmtDateTime = (d: string) => new Date(d).toLocaleString(locale, { timeZone });

  const [filter, setFilter] = useState<"all" | "open" | "in_progress" | "resolved">("all");
  const [activeTicket, setActiveTicket] = useState<SupportTicketRow | null>(null);
  const [status, setStatus] = useState<"open" | "in_progress" | "resolved" | "closed">("in_progress");
  const [adminReply, setAdminReply] = useState("");

  const { run: runUpdate, pending } = useAction(updateSupportTicketAction, {
    onSuccess: () => {
      toast({ tone: "success", message: "Support ticket updated." });
      setActiveTicket(null);
    },
  });

  const filtered = useMemo(() => {
    if (filter === "all") return tickets;
    if (filter === "resolved") return tickets.filter((t) => t.status === "resolved" || t.status === "closed");
    return tickets.filter((t) => t.status === filter);
  }, [tickets, filter]);

  const counts = useMemo(() => {
    return {
      open: tickets.filter((t) => t.status === "open").length,
      inProgress: tickets.filter((t) => t.status === "in_progress").length,
      resolved: tickets.filter((t) => t.status === "resolved" || t.status === "closed").length,
    };
  }, [tickets]);

  const openModal = (t: SupportTicketRow) => {
    setActiveTicket(t);
    setStatus(t.status);
    setAdminReply(t.adminReply ?? "");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Customer Support Tickets</h1>
          <p className="text-sm text-muted">
            View customer issues, reply to tickets, and resolve alerts in your notification center.
          </p>
        </div>
        <Link
          href="/notifications"
          className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-bold text-ink hover:bg-canvas"
        >
          View Notifications →
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardBody className="flex items-center justify-between py-4">
            <div>
              <p className="text-xs font-semibold uppercase text-muted">Open Tickets</p>
              <p className="mt-1 text-2xl font-extrabold text-amber-700">{counts.open}</p>
            </div>
            <AlertCircle className="size-6 text-amber-500" />
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between py-4">
            <div>
              <p className="text-xs font-semibold uppercase text-muted">In Progress</p>
              <p className="mt-1 text-2xl font-extrabold text-sky-700">{counts.inProgress}</p>
            </div>
            <Clock className="size-6 text-sky-500" />
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between py-4">
            <div>
              <p className="text-xs font-semibold uppercase text-muted">Resolved / Closed</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-700">{counts.resolved}</p>
            </div>
            <CheckCircle2 className="size-6 text-emerald-500" />
          </CardBody>
        </Card>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: "all", label: `All (${tickets.length})` },
          { key: "open", label: `Open (${counts.open})` },
          { key: "in_progress", label: `In Progress (${counts.inProgress})` },
          { key: "resolved", label: `Resolved (${counts.resolved})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key as typeof filter)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition border ${
              filter === tab.key
                ? "bg-brand-800 text-white border-brand-800"
                : "bg-surface text-muted border-line hover:text-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <Card>
        <CardHeader title="Support Queue" description="Click any ticket to respond and update its status." />
        <CardBody className="p-0">
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted">
              <LifeBuoy className="mx-auto mb-2 size-8 opacity-40" />
              No support tickets in this view.
            </div>
          ) : (
            <div className="divide-y divide-line">
              {filtered.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-col justify-between gap-3 p-4 hover:bg-canvas/60 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-brand-800">{t.ticketNumber}</span>
                      <Badge
                        tone={
                          t.status === "resolved" || t.status === "closed"
                            ? "green"
                            : t.status === "in_progress"
                              ? "blue"
                              : "amber"
                        }
                      >
                        {t.status.replace("_", " ")}
                      </Badge>
                      {t.priority === "urgent" ? <Badge tone="red">Urgent</Badge> : null}
                      <span className="rounded-full bg-canvas px-2 py-0.5 text-[11px] font-semibold text-muted capitalize border border-line">
                        {t.category.replace("_", " ")}
                      </span>
                      {t.orderNumber ? (
                        <Link href={`/orders?q=${encodeURIComponent(t.orderNumber)}`} className="font-mono text-xs font-bold text-orange-700 hover:underline">
                          Order #{t.orderNumber}
                        </Link>
                      ) : null}
                    </div>
                    <p className="text-sm font-bold text-ink">{t.subject}</p>
                    <p className="text-xs text-muted line-clamp-2">{t.description}</p>
                    <p className="text-[11px] text-muted flex flex-wrap items-center gap-3 pt-0.5">
                      <span>👤 {t.customerName}</span>
                      <span>📞 {t.customerPhone}</span>
                      <span>🕒 {fmtDateTime(t.createdAt)}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={() => openModal(t)}>
                      <MessageSquare className="size-3.5 mr-1" />
                      {t.adminReply ? "View / Edit Reply" : "Reply & Resolve"}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <Dialog
        open={activeTicket !== null}
        onClose={() => setActiveTicket(null)}
        title={activeTicket ? `Ticket ${activeTicket.ticketNumber}: ${activeTicket.subject}` : "Ticket"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setActiveTicket(null)}>Close</Button>
            {canManage && activeTicket ? (
              <Button
                variant="primary"
                disabled={pending}
                onClick={() =>
                  runUpdate({
                    ticketId: activeTicket.id,
                    status,
                    adminReply: adminReply.trim() || null,
                  })
                }
              >
                {pending ? "Saving…" : "Save Update"}
              </Button>
            ) : null}
          </>
        }
      >
        {activeTicket ? (
          <div className="space-y-4 py-2 text-xs">
            <div className="rounded-xl border border-line bg-canvas p-3 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-ink">{activeTicket.customerName}</span>
                <a href={`tel:${activeTicket.customerPhone}`} className="inline-flex items-center gap-1 font-bold text-brand-700 hover:underline">
                  <Phone className="size-3" /> {activeTicket.customerPhone}
                </a>
              </div>
              <p className="text-ink">{activeTicket.description}</p>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-ink mb-1">Ticket Status</label>
              <select
                value={status}
                disabled={!canManage}
                onChange={(e) => setStatus(e.target.value as typeof status)}
                className="h-9 w-full rounded-lg border border-line bg-surface px-3 text-xs font-semibold"
              >
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved (resolves notification)</option>
                <option value="closed">Closed (resolves notification)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-ink mb-1">Reply to Customer</label>
              <textarea
                rows={3}
                disabled={!canManage}
                value={adminReply}
                onChange={(e) => setAdminReply(e.target.value)}
                placeholder="Write a helpful response visible in the customer's My Tickets list..."
                className="w-full rounded-lg border border-line bg-surface p-2.5 text-xs"
              />
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
