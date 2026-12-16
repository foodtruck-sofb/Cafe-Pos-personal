"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, ChefHat, Clock, PackageCheck, X } from "lucide-react";
import { orderStatusAction } from "@/app/q/[slug]/actions";
import { getAuthenticatedActiveOrdersAction } from "@/app/onlineorders/rewards/actions";
import { clearActiveOrder, readActiveOrder, SESSION_EVENT, type ActiveTrackedOrder } from "@/lib/customer-session";
import { formatMoney } from "@/lib/money";
import type { PublicOrderStatus } from "@/server/services/public-ordering";

const STEPS = [
  { key: "pending_payment", label: "Received" },
  { key: "confirmed", label: "Confirmed" },
  { key: "preparing", label: "Preparing" },
  { key: "ready", label: "Ready" },
];

const RANK: Record<string, number> = {
  pending_payment: 0,
  open: 0,
  confirmed: 1,
  accepted: 1,
  preparing: 2,
  ready: 3,
  completed: 4,
};

export function LiveOrderTrackingCard({ primaryColor }: { primaryColor: string }) {
  const [tracked, setTracked] = useState<ActiveTrackedOrder | null>(null);
  const [live, setLive] = useState<PublicOrderStatus | null>(null);

  useEffect(() => {
    let mounted = true;
    const sync = () => {
      Promise.resolve().then(async () => {
        try {
          const serverOrders = await getAuthenticatedActiveOrdersAction();
          if (mounted && serverOrders.length > 0) {
            const first = serverOrders[0]!;
            setTracked({
              publicToken: first.publicToken,
              orderNumber: first.orderNumber,
              totalPaise: first.totalPaise,
            });
            return;
          }
        } catch {
          // ignore and fall back to localStorage
        }
        if (mounted) {
          setTracked(readActiveOrder());
        }
      });
    };
    sync();
    window.addEventListener(SESSION_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      mounted = false;
      window.removeEventListener(SESSION_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (!tracked?.publicToken) return;
    let active = true;

    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await orderStatusAction(tracked.publicToken);
        if (active && next) setLive(next);
      } catch {
        // keep last state
      }
    };

    void poll();
    if (live?.status === "completed" || live?.status === "cancelled") return;
    const t = setInterval(() => void poll(), 6000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [tracked?.publicToken, live?.status]);

  if (!tracked || !live) return null;

  const rank = RANK[live.status] ?? 0;
  const isTerminal = live.status === "completed" || live.status === "cancelled";
  const statusCopy =
    live.status === "cancelled"
      ? "Order cancelled"
      : live.status === "completed"
        ? live.fulfillment === "delivery"
          ? "Delivered — enjoy your meal!"
          : "Order collected — enjoy your meal!"
        : live.status === "ready"
          ? live.fulfillment === "delivery"
            ? "Packed & ready for delivery!"
            : "Ready for pickup at counter!"
          : live.status === "preparing"
            ? "Kitchen is grilling your order fresh…"
            : live.status === "confirmed" || live.status === "accepted"
              ? "Order confirmed by kitchen!"
              : "Order received — awaiting confirmation";

  const Icon =
    live.status === "ready" || live.status === "completed"
      ? PackageCheck
      : live.status === "preparing"
        ? ChefHat
        : live.status === "confirmed" || live.status === "accepted"
          ? Check
          : Clock;

  return (
    <div className="mx-auto mb-5 max-w-5xl rounded-2xl border border-orange-200/80 bg-white p-4 text-stone-900 shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="grid size-10 shrink-0 place-items-center rounded-xl text-white"
            style={{ backgroundColor: live.status === "cancelled" ? "#dc2626" : primaryColor }}
          >
            <Icon className="size-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                {!isTerminal ? <span className="size-2 rounded-full bg-emerald-500 animate-ping" /> : null}
                Order #{live.orderNumber}
              </span>
              <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-stone-700">
                {live.fulfillment === "delivery" ? "Home Delivery" : live.fulfillment === "dine_in" ? "Dine-In" : "Self Pickup"}
              </span>
              <span className="text-xs font-bold text-stone-700">{formatMoney(live.totalPaise, live.currency, live.locale)}</span>
            </div>
            <p className="text-sm font-extrabold text-stone-900">{statusCopy}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/o/${tracked.publicToken}`}
            className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:brightness-110"
            style={{ backgroundColor: primaryColor }}
          >
            Track Live <ArrowRight className="size-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => {
              clearActiveOrder();
              setTracked(null);
              setLive(null);
            }}
            aria-label="Dismiss live order tracker"
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      {live.status !== "cancelled" ? (
        <div className="mt-3 grid grid-cols-4 gap-2">
          {STEPS.map((st, idx) => {
            const done = rank >= idx;
            return (
              <div key={st.key} className="space-y-1">
                <div
                  className="h-1.5 w-full rounded-full transition-all duration-300"
                  style={{ backgroundColor: done ? primaryColor : "#e7e5e4" }}
                />
                <p className={`text-[10px] font-bold ${done ? "text-stone-900" : "text-stone-400"}`}>{st.label}</p>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
