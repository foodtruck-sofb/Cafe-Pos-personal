"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, LifeBuoy, Loader2, MessageSquare, Send, X } from "lucide-react";
import { readCustomerSession } from "@/lib/customer-session";
import { listMySupportTicketsAction, submitSupportTicketAction } from "@/app/onlineorders/help/actions";

type MyTicket = Awaited<ReturnType<typeof listMySupportTicketsAction>>["tickets"][number];

const CATEGORIES = [
  { value: "order_issue", label: "Order Issue" },
  { value: "delivery_delay", label: "Delivery Delay" },
  { value: "missing_item", label: "Missing / Wrong Item" },
  { value: "payment_issue", label: "Payment / Refund Issue" },
  { value: "quality_feedback", label: "Food Quality" },
  { value: "general_help", label: "General Help" },
];

export function HelpTicketModal({
  open,
  onClose,
  prefillOrderNumber = "",
  primaryColor = "#F36A18",
  isLight = true,
}: {
  open: boolean;
  onClose: () => void;
  prefillOrderNumber?: string;
  primaryColor?: string;
  isLight?: boolean;
}) {
  const [tab, setTab] = useState<"raise" | "history">("raise");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [orderNumber, setOrderNumber] = useState(prefillOrderNumber);
  const [category, setCategory] = useState(prefillOrderNumber ? "order_issue" : "general_help");
  const [priority, setPriority] = useState<"normal" | "urgent">("normal");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null);

  const [tickets, setTickets] = useState<MyTicket[]>([]);
  const [authenticated, setAuthenticated] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);

  useEffect(() => {
    if (!open) return;
    Promise.resolve().then(() => {
      const sess = readCustomerSession();
      if (sess) {
        setName((prev) => prev || sess.name);
        setPhone((prev) => prev || sess.phone);
      }
      if (prefillOrderNumber) {
        setOrderNumber(prefillOrderNumber);
        setCategory("order_issue");
      }
      setSubmittedTicket(null);
      setError(null);
    });
  }, [open, prefillOrderNumber]);

  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await listMySupportTicketsAction();
      setAuthenticated(res.authenticated);
      setTickets(res.tickets);
    } finally {
      setLoadingHistory(false);
    }
  };

  if (!open || typeof document === "undefined") return null;

  const panelCls = isLight
    ? "border-stone-200 bg-white text-stone-900"
    : "border-white/10 bg-[#1B1917] text-[#F2E8D8]";
  const subTextCls = isLight ? "text-stone-500" : "text-[#F2E8D8]/65";
  const labelCls = isLight ? "text-stone-700" : "text-[#F2E8D8]/85";
  const inputCls = isLight
    ? "border-stone-200 bg-stone-50 text-stone-900 placeholder:text-stone-400"
    : "border-white/15 bg-[#121110] text-[#F2E8D8] placeholder:text-[#F2E8D8]/40";
  const tabWrapCls = isLight ? "border-stone-200 bg-stone-50" : "border-white/10 bg-[#121110]";
  const cardSurfaceCls = isLight ? "border-stone-200 bg-stone-50" : "border-white/10 bg-[#121110]";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await submitSupportTicketAction({
        customerName: name.trim(),
        customerPhone: phone.trim(),
        orderNumber: orderNumber.trim() || undefined,
        category,
        subject: subject.trim(),
        description: description.trim(),
        priority,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSubmittedTicket(res.data.ticketNumber);
      setSubject("");
      setDescription("");
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className={`max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border p-5 sm:p-6 shadow-2xl space-y-4 ${panelCls}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="grid size-10 shrink-0 place-items-center rounded-2xl text-white"
              style={{ backgroundColor: primaryColor }}
            >
              <LifeBuoy className="size-5" />
            </span>
            <div>
              <h3 className="font-display text-lg font-extrabold">Need Help? Support Desk</h3>
              <p className={`text-xs ${subTextCls}`}>Raise a support ticket and our team will respond right away.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help modal"
            className={`rounded-xl p-1.5 ${subTextCls} hover:opacity-80`}
          >
            <X className="size-4" />
          </button>
        </div>

        <div className={`inline-flex rounded-xl border p-1 ${tabWrapCls}`}>
          <button
            type="button"
            onClick={() => setTab("raise")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
              tab === "raise" ? "text-white" : subTextCls
            }`}
            style={tab === "raise" ? { backgroundColor: primaryColor } : undefined}
          >
            Raise a Ticket
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("history");
              void loadHistory();
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
              tab === "history" ? "text-white" : subTextCls
            }`}
            style={tab === "history" ? { backgroundColor: primaryColor } : undefined}
          >
            <MessageSquare className="size-3.5" /> My Tickets
          </button>
        </div>

        {tab === "raise" ? (
          submittedTicket ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center space-y-3 text-emerald-950">
              <CheckCircle2 className="mx-auto size-10 text-emerald-600" />
              <div>
                <p className="text-sm font-extrabold">Ticket Raised: {submittedTicket}</p>
                <p className="mt-1 text-xs text-emerald-800">
                  Our team has received a live notification and will get back to you shortly.
                </p>
              </div>
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedTicket(null);
                    setTab("history");
                    void loadHistory();
                  }}
                  className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white"
                >
                  View My Tickets
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-emerald-300 bg-white px-4 py-2 text-xs font-bold text-emerald-900"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label className={`block text-xs font-bold ${labelCls}`}>Your Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Syed Omer"
                    className={`mt-1 h-9 w-full rounded-xl border px-3 text-xs ${inputCls}`}
                  />
                </div>
                <div>
                  <label className={`block text-xs font-bold ${labelCls}`}>Mobile Number *</label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit number"
                    className={`mt-1 h-9 w-full rounded-xl border px-3 text-xs ${inputCls}`}
                  />
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className={`block text-xs font-bold ${labelCls}`}>Issue Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className={`mt-1 h-9 w-full rounded-xl border px-2.5 text-xs ${inputCls}`}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={`block text-xs font-bold ${labelCls}`}>Order # (optional)</label>
                  <input
                    type="text"
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    placeholder="e.g. AF001"
                    className={`mt-1 h-9 w-full rounded-xl border px-3 font-mono text-xs ${inputCls}`}
                  />
                </div>
              </div>

              <div>
                <label className={`block text-xs font-bold ${labelCls}`}>Subject *</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of the issue"
                  className={`mt-1 h-9 w-full rounded-xl border px-3 text-xs ${inputCls}`}
                />
              </div>

              <div>
                <label className={`block text-xs font-bold ${labelCls}`}>Details *</label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Tell us what happened so we can resolve it quickly..."
                  className={`mt-1 w-full rounded-xl border px-3 py-2 text-xs ${inputCls}`}
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className={`flex items-center gap-2 text-xs font-semibold ${labelCls}`}>
                  <input
                    type="checkbox"
                    checked={priority === "urgent"}
                    onChange={(e) => setPriority(e.target.checked ? "urgent" : "normal")}
                    className="size-3.5 rounded accent-orange-500"
                  />
                  Mark as Urgent (Active order issue)
                </label>
              </div>

              {error ? <p className="text-xs font-semibold text-red-500">{error}</p> : null}

              <button
                type="submit"
                disabled={submitting}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl text-xs font-extrabold text-white shadow-md disabled:opacity-50"
                style={{ backgroundColor: primaryColor }}
              >
                {submitting ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                {submitting ? "Submitting Ticket…" : "Submit Support Ticket"}
              </button>
            </form>
          )
        ) : loadingHistory ? (
          <div className={`flex items-center justify-center gap-2 py-8 text-xs ${subTextCls}`}>
            <Loader2 className="size-4 animate-spin" /> Loading your tickets…
          </div>
        ) : !authenticated ? (
          <div className={`rounded-2xl border p-5 text-center text-xs ${cardSurfaceCls} ${subTextCls}`}>
            Sign in on the <strong>Account / Rewards</strong> page to view your private support ticket history and admin replies.
          </div>
        ) : tickets.length === 0 ? (
          <div className={`rounded-2xl border p-5 text-center text-xs ${cardSurfaceCls} ${subTextCls}`}>
            You haven&apos;t raised any support tickets yet.
          </div>
        ) : (
          <div className="space-y-2.5 max-h-80 overflow-y-auto">
            {tickets.map((t) => (
              <div key={t.id} className={`rounded-2xl border p-3.5 space-y-1.5 text-xs ${cardSurfaceCls}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-extrabold">
                    {t.ticketNumber} {t.orderNumber ? `· #${t.orderNumber}` : ""}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      t.status === "resolved" || t.status === "closed"
                        ? "bg-emerald-100 text-emerald-800"
                        : t.status === "in_progress"
                          ? "bg-sky-100 text-sky-800"
                          : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {t.status.replace("_", " ")}
                  </span>
                </div>
                <p className="font-bold">{t.subject}</p>
                <p className={subTextCls}>{t.description}</p>
                {t.adminReply ? (
                  <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-950">
                    <span className="font-bold">Team Reply:</span> {t.adminReply}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
