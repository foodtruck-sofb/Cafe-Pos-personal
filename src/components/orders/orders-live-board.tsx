"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellRing, Check, Columns3, List, Volume2, VolumeX } from "lucide-react";
import { transitionAction } from "@/app/(admin)/orders/actions";
import { formatMoney } from "@/lib/money";
import { isWebsiteOrder } from "@/lib/order-notes";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/status-badges";
import { Button } from "@/components/ui/button";
import { RiderShareButton } from "./rider-share-button";

export type LiveOrderRow = {
  id: string;
  orderNumber: string;
  placedAt: string;
  status: string;
  paymentStatus: string;
  totalPaise: number;
  customerName: string | null;
  channelName: string;
  idempotencyKey: string | null;
  fulfillment: string;
  externalOrderId: string | null;
};

const KANBAN_COLUMNS: {
  key: string;
  title: string;
  statuses: string[];
  nextAction?: { to: "confirmed" | "preparing" | "ready" | "completed"; label: string };
}[] = [
  { key: "pending", title: "Awaiting Payment", statuses: ["pending_payment", "open"], nextAction: { to: "confirmed", label: "Accept / Confirm" } },
  { key: "confirmed", title: "Confirmed", statuses: ["confirmed", "accepted"], nextAction: { to: "preparing", label: "Start Preparing" } },
  { key: "preparing", title: "Preparing", statuses: ["preparing"], nextAction: { to: "ready", label: "Mark Ready" } },
  { key: "ready", title: "Ready", statuses: ["ready"], nextAction: { to: "completed", label: "Complete" } },
  { key: "completed", title: "Completed", statuses: ["completed"] },
];

function playRingChime(ctx: AudioContext) {
  const now = ctx.currentTime;
  const freqs = [880, 1174.66, 880];
  freqs.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now + idx * 0.16);
    gain.gain.setValueAtTime(0.001, now + idx * 0.16);
    gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.16 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.16);
    osc.stop(now + idx * 0.16 + 0.15);
  });
}

export function OrdersLiveControls({
  rows,
  currency,
  locale,
  listView,
}: {
  rows: LiveOrderRow[];
  currency: string;
  locale: string;
  listView: React.ReactNode;
}) {
  const router = useRouter();
  const [view, setView] = useState<"list" | "kanban">("list");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [acknowledgedIds, setAcknowledgedIds] = useState<string[]>([]);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const fmt = (p: number) => formatMoney(p, currency, locale);

  // Orders waiting for staff action ring continuously until acted upon or acknowledged
  const waitingOrders = rows.filter(
    (r) =>
      (r.status === "pending_payment" || r.status === "open") &&
      !acknowledgedIds.includes(r.id),
  );

  // Auto-refresh live orders every 8s while visible
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    }, 8000);
    return () => clearInterval(t);
  }, [router]);

  // Unlock AudioContext on first user interaction
  useEffect(() => {
    const unlock = () => {
      if (!audioCtxRef.current && typeof window !== "undefined") {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AC) audioCtxRef.current = new AC();
      }
      if (audioCtxRef.current?.state === "suspended") {
        void audioCtxRef.current.resume();
      }
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // Continuous ring loop while waitingOrders.length > 0 && soundEnabled
  useEffect(() => {
    if (!soundEnabled || waitingOrders.length === 0) return;

    const ring = () => {
      try {
        if (!audioCtxRef.current && typeof window !== "undefined") {
          const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AC) audioCtxRef.current = new AC();
        }
        const ctx = audioCtxRef.current;
        if (ctx && ctx.state === "running") {
          playRingChime(ctx);
        }
      } catch {
        // ignore audio errors
      }
    };

    ring();
    const timer = setInterval(ring, 3500);
    return () => clearInterval(timer);
  }, [soundEnabled, waitingOrders.length]);

  async function handleTransition(orderId: string, to: "confirmed" | "preparing" | "ready" | "completed") {
    setBusyOrderId(orderId);
    setAcknowledgedIds((prev) => (prev.includes(orderId) ? prev : [...prev, orderId]));
    try {
      await transitionAction({ orderId, to });
      router.refresh();
    } finally {
      setBusyOrderId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Continuous Alert Banner for Unactioned Orders */}
      {waitingOrders.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-amber-500 bg-amber-50 px-4 py-3 text-amber-950 shadow-md">
          <div className="flex items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-500 text-white animate-pulse">
              <BellRing className="size-5" />
            </span>
            <div>
              <p className="text-sm font-extrabold">
                {waitingOrders.length} New {waitingOrders.length === 1 ? "Order" : "Orders"} Waiting for Action
              </p>
              <p className="text-xs text-amber-800">
                Latest: <strong>{waitingOrders[0].orderNumber}</strong> ({isWebsiteOrder(waitingOrders[0].idempotencyKey) ? "Own Website" : waitingOrders[0].channelName} · {fmt(waitingOrders[0].totalPaise)})
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/orders/${waitingOrders[0].id}`}
              className="rounded-xl bg-brand-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-700"
            >
              Open {waitingOrders[0].orderNumber}
            </Link>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setAcknowledgedIds((prev) => [...new Set([...prev, ...waitingOrders.map((o) => o.id)])])}
            >
              <Check className="mr-1 size-3.5" /> Acknowledge &amp; Silence
            </Button>
          </div>
        </div>
      ) : null}

      {/* View Switcher & Sound Alert Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-line bg-surface p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setView("list")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              view === "list" ? "bg-brand-800 text-white" : "text-ink-secondary hover:bg-canvas"
            }`}
          >
            <List className="size-3.5" /> List View
          </button>
          <button
            type="button"
            onClick={() => setView("kanban")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              view === "kanban" ? "bg-brand-800 text-white" : "text-ink-secondary hover:bg-canvas"
            }`}
          >
            <Columns3 className="size-3.5" /> Kanban Board
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!audioCtxRef.current && typeof window !== "undefined") {
              const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
              if (AC) audioCtxRef.current = new AC();
            }
            if (audioCtxRef.current?.state === "suspended") void audioCtxRef.current.resume();
            setSoundEnabled((v) => !v);
          }}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
            soundEnabled ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-line bg-surface text-muted"
          }`}
        >
          {soundEnabled ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />}
          {soundEnabled ? "Ring Alert: ON" : "Ring Alert: Muted"}
        </button>
      </div>

      {/* View Content */}
      {view === "list" ? (
        listView
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          {KANBAN_COLUMNS.map((col) => {
            const colOrders = rows.filter((r) => col.statuses.includes(r.status));
            return (
              <div key={col.key} className="flex flex-col rounded-2xl border border-line bg-canvas/50 p-3">
                <div className="mb-3 flex items-center justify-between px-1">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink">{col.title}</h3>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-ink border border-line">
                    {colOrders.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {colOrders.map((o) => {
                    const isWeb = isWebsiteOrder(o.idempotencyKey);
                    return (
                      <div key={o.id} className="rounded-xl border border-line bg-white p-3 shadow-2xs space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <Link href={`/orders/${o.id}`} className="font-mono text-sm font-extrabold text-brand-800 hover:underline">
                            {o.orderNumber}
                          </Link>
                          <span className="text-xs font-extrabold text-ink tabular">{fmt(o.totalPaise)}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              isWeb ? "bg-orange-100 text-orange-800" : "bg-stone-100 text-stone-700"
                            }`}
                          >
                            {isWeb ? "Own Website" : o.channelName}
                          </span>
                          <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold capitalize text-stone-700">
                            {o.fulfillment.replace("_", " ")}
                          </span>
                        </div>
                        <p className="truncate text-xs text-muted">{o.customerName || "Guest"}</p>
                        <div className="flex items-center justify-between gap-1 pt-1">
                          <OrderStatusBadge status={o.status} />
                          <PaymentStatusBadge status={o.paymentStatus} />
                        </div>
                        {o.status === "ready" ? (
                          <RiderShareButton orderId={o.id} orderNumber={o.orderNumber} compact />
                        ) : null}
                        {col.nextAction ? (
                          <Button
                            size="sm"
                            variant="primary"
                            className="w-full"
                            disabled={busyOrderId === o.id}
                            onClick={() => handleTransition(o.id, col.nextAction!.to)}
                          >
                            {busyOrderId === o.id ? "Updating…" : col.nextAction.label}
                          </Button>
                        ) : null}
                      </div>
                    );
                  })}
                  {colOrders.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted">No orders</p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
