"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Bell, BellOff, CheckCheck, ChefHat, CloudOff, Flame, Maximize } from "lucide-react";
import type { KitchenTicket } from "@/server/services/kitchen";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/badge";
import { bumpOrderAction, itemStatusAction, kitchenQueueAction } from "./actions";

const POLL_MS = 4000;

function minutesSince(iso: string | null, now: number) {
  if (!iso) return 0;
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
}

function urgencyLabel(mins: number, warnMinutes: number, criticalMinutes: number) {
  if (mins >= criticalMinutes) return "crit";
  if (mins >= warnMinutes) return "warn";
  return "ok";
}

function beep() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g);
    g.connect(ctx.destination);
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.2, ctx.currentTime);
    o.start();
    o.stop(ctx.currentTime + 0.25);
  } catch {
    /* audio unavailable */
  }
}

export function KitchenBoard({
  initial,
  warnMinutes,
  criticalMinutes,
  channels,
  lockedStation,
  deviceName,
}: {
  initial: KitchenTicket[];
  warnMinutes: number;
  criticalMinutes: number;
  channels: { code: string; name: string }[];
  lockedStation: string | null;
  deviceName: string | null;
}) {
  const [tickets, setTickets] = useState(initial);
  const [now, setNow] = useState(() => Date.now());
  const [connected, setConnected] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sound, setSound] = useState(false);
  const [channel, setChannel] = useState<string>("");
  const [busy, setBusy] = useState<string | null>(null);
  const [arriving, setArriving] = useState<Set<string>>(new Set());
  const [mobileTab, setMobileTab] = useState<string>("new");
  const known = useRef(new Set(initial.map((t) => t.id)));

  const refresh = useCallback(async () => {
    try {
      const res = await kitchenQueueAction({ station: lockedStation, channelCode: channel || null });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setError(null);
      setConnected(true);
      const fresh = res.data.filter((t) => !known.current.has(t.id) && t.status !== "cancelled");
      if (fresh.length && sound) beep();
      if (fresh.length) setArriving(new Set(fresh.map((t) => t.id)));
      for (const t of res.data) known.current.add(t.id);
      setTickets(res.data);
    } catch {
      setConnected(false);
    }
  }, [lockedStation, channel, sound]);

  // Clear the arrival highlight after the animation window.
  useEffect(() => {
    if (arriving.size === 0) return;
    const t = setTimeout(() => setArriving(new Set()), 250);
    return () => clearTimeout(t);
  }, [arriving]);

  useEffect(() => {
    const t = setInterval(() => void refresh(), POLL_MS);
    const c = setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      clearInterval(t);
      clearInterval(c);
    };
  }, [refresh]);

  useEffect(() => {
    const t = setTimeout(() => void refresh(), 0);
    return () => clearTimeout(t);
  }, [channel, refresh]);

  const bump = async (t: KitchenTicket, to: "preparing" | "ready" | "completed") => {
    setBusy(t.id);
    try {
      const res = await bumpOrderAction({ orderId: t.id, to });
      if (!res.ok) setError(res.error);
      await refresh();
    } catch {
      setConnected(false);
    } finally {
      setBusy(null);
    }
  };

  const toggleItem = async (itemId: string, status: string) => {
    try {
      await itemStatusAction({ itemId, status: status === "ready" ? "preparing" : "ready" });
      await refresh();
    } catch {
      setConnected(false);
    }
  };

  const columns: { key: string; title: string; match: (t: KitchenTicket) => boolean }[] = [
    { key: "new", title: "New", match: (t) => t.status === "confirmed" || t.status === "accepted" },
    { key: "prep", title: "Preparing", match: (t) => t.status === "preparing" },
    { key: "ready", title: "Ready for pickup", match: (t) => t.status === "ready" },
  ];
  const cancelled = tickets.filter((t) => t.status === "cancelled");

  return (
    <div className="flex h-dvh flex-col bg-[#101614] text-white">
      <header className="flex h-14 shrink-0 items-center gap-2 sm:gap-3 border-b border-white/10 px-2.5 sm:px-4">
        {deviceName ? null : (
          <Link href="/dashboard" aria-label="Back" className="rounded-xl p-1.5 sm:p-2 ft-press transition hover:bg-white/10">
            <ArrowLeft className="size-5" />
          </Link>
        )}
        <ChefHat className="size-5 text-accent-400 shrink-0" aria-hidden />
        <span className="font-semibold text-sm sm:text-base truncate max-w-[120px] sm:max-w-none">
          Kitchen{lockedStation ? ` · ${lockedStation}` : ""}
        </span>
        {deviceName ? <span className="hidden sm:inline text-sm text-white/50">{deviceName}</span> : null}
        <select
          aria-label="Filter by channel"
          value={channel}
          onChange={(e) => setChannel(e.target.value)}
          className="ml-1 sm:ml-2 h-9 max-w-[110px] min-[400px]:max-w-[140px] sm:max-w-[180px] truncate rounded-xl bg-white/10 px-2 text-xs sm:text-sm focus:ring-2 focus:ring-brand-500 [&>option]:text-black"
        >
          <option value="">All channels</option>
          {channels.map((c) => (
            <option key={c.code} value={c.code}>{c.name}</option>
          ))}
        </select>
        <div className="ml-auto flex items-center gap-1 sm:gap-2 text-sm">
          {!connected ? (
            <span className="flex items-center gap-1 sm:gap-1.5 rounded-xl bg-red-600 px-2 sm:px-3 py-1.5 font-medium text-xs sm:text-sm" role="alert" title="Connection lost — showing last known orders">
              <CloudOff className="size-4 shrink-0" />
              <span className="hidden sm:inline">Connection lost</span>
            </span>
          ) : null}
          <button onClick={() => setSound((s) => !s)} className="flex items-center gap-1 sm:gap-1.5 rounded-xl px-2 sm:px-3 py-1.5 text-xs sm:text-sm ft-press transition hover:bg-white/10" aria-pressed={sound}>
            {sound ? <Bell className="size-4 text-emerald-400" /> : <BellOff className="size-4 text-white/60" />}
            <span className="hidden min-[480px]:inline">{sound ? "Sound on" : "Sound off"}</span>
          </button>
          <button onClick={() => document.documentElement.requestFullscreen?.()} className="rounded-xl p-2 ft-press transition hover:bg-white/10" aria-label="Full screen">
            <Maximize className="size-4" />
          </button>
        </div>
      </header>
      {error ? <p className="bg-amber-600 px-4 py-1.5 text-sm font-medium">{error}</p> : null}

      {/* Mobile Tab Navigation for small screens */}
      <nav aria-label="Kitchen order states" className="flex border-b border-white/10 bg-white/5 md:hidden">
        {columns.map((col) => {
          const count = tickets.filter(col.match).length;
          const active = mobileTab === col.key;
          return (
            <button
              key={col.key}
              type="button"
              onClick={() => setMobileTab(col.key)}
              className={cn(
                "flex flex-1 items-center justify-center gap-1.5 py-3 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors",
                active
                  ? "border-accent-400 text-white bg-white/10"
                  : "border-transparent text-white/60 hover:text-white hover:bg-white/5",
              )}
            >
              <span>{col.title}</span>
              <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular", active ? "bg-accent-500 text-white" : "bg-white/10 text-white/70")}>
                {count}
              </span>
            </button>
          );
        })}
      </nav>

      <div className="grid min-h-0 flex-1 gap-3 overflow-hidden p-2.5 sm:p-3 md:grid-cols-3">
        {columns.map((col) => {
          const list = tickets.filter(col.match);
          const isMobileVisible = mobileTab === col.key;
          return (
            <section
              key={col.key}
              className={cn(
                "min-h-0 flex-col rounded-xl bg-white/5",
                isMobileVisible ? "flex" : "hidden md:flex",
              )}
              aria-label={col.title}
            >
              <h2 className="flex items-center justify-between px-3 py-2 text-sm font-semibold tracking-wide text-white/70 uppercase">
                {col.title} <span className="rounded-full bg-white/10 px-2 text-xs">{list.length}</span>
              </h2>
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 pt-0">
                {list.map((t) => {
                  const mins = minutesSince(t.confirmedAt ?? t.placedAt, now);
                  const level = urgencyLabel(mins, warnMinutes, criticalMinutes);
                  const isArriving = arriving.has(t.id);
                  return (
                    <article
                      key={t.id}
                      className={cn(
                        "rounded-xl p-3 shadow-lg ring-2 ft-transition",
                        "border-brand-500/10",
                        isArriving ? "ft-ticket-arrive ring-brand-500/50 bg-brand-900/10" : "bg-[#1b2421]",
                        level === "crit" ? "ring-red-500" : level === "warn" ? "ring-amber-400" : "ring-white/10",
                      )}
                    >
                      <header className="mb-2 flex items-start justify-between gap-2">
                        <div>
                          <p className="text-2xl font-bold">{t.orderNumber}</p>
                          <p className="text-xs text-white/60">
                            {t.channel} · {t.fulfillment.replace("_", " ")}
                            {t.customerName ? ` · ${t.customerName}` : ""}
                            {t.paymentStatus !== "paid" ? <span className="ml-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">unpaid</span> : null}
                          </p>
                        </div>
                        <span className={cn("tabular flex items-center gap-1 rounded-xl px-2 py-1 text-lg font-semibold", level === "crit" ? "bg-red-500/20 text-red-300" : level === "warn" ? "bg-amber-400/20 text-amber-200" : "bg-white/10 text-white/90")}>
                          {level === "crit" ? <Flame className="size-4" /> : null}
                          <Badge variant={level === "crit" ? "error" : level === "warn" ? "warn" : "default"} size="sm" className="ml-1.5 whitespace-nowrap border-0 bg-transparent text-[10px]">
                            {mins}m
                          </Badge>
                        </span>
                      </header>
                      <ul className="space-y-1.5">
                        {t.items.map((i) => (
                          <li key={i.id}>
                            <button
                              onClick={() => toggleItem(i.id, i.prepStatus)}
                              className={cn("w-full rounded-lg px-2.5 py-1.5 text-left ft-press transition hover:bg-white/5", i.prepStatus === "ready" && "text-white/40 line-through")}
                            >
                              <span className="text-lg font-semibold">
                                {i.quantity}× {i.name}
                                {i.variantName ? ` (${i.variantName})` : ""}
                              </span>
                              {i.modifiers.length ? <span className="block text-sm text-accent-400">+ {i.modifiers.join(", ")}</span> : null}
                              {i.notes ? <span className="block text-sm font-semibold text-amber-300">“{i.notes}”</span> : null}
                            </button>
                          </li>
                        ))}
                      </ul>
                      {t.notes ? <p className="mt-2 rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-sm text-amber-200">Note: {t.notes}</p> : null}
                      <div className="mt-3 grid gap-2">
                        {col.key === "new" ? (
                          <button disabled={busy === t.id} onClick={() => bump(t, "preparing")} className="h-14 rounded-xl bg-accent-500 text-lg font-semibold ft-press transition hover:bg-accent-600 disabled:opacity-50 disabled:cursor-not-allowed">
                            Start preparing
                          </button>
                        ) : null}
                        {col.key === "prep" ? (
                          <button disabled={busy === t.id} onClick={() => bump(t, "ready")} className="h-14 rounded-xl bg-emerald-600 text-lg font-semibold ft-press transition hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed">
                            <CheckCheck className="mr-2 inline size-5" /> Ready
                          </button>
                        ) : null}
                        {col.key === "ready" ? (
                          <button disabled={busy === t.id} onClick={() => bump(t, "completed")} className="h-14 rounded-xl bg-white/15 text-lg font-semibold ft-press transition hover:bg-white/25 disabled:opacity-50 disabled:cursor-not-allowed">
                            Picked up
                          </button>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
                {list.length === 0 ? <p className="py-10 text-center text-sm text-white/40">Nothing here</p> : null}
              </div>
            </section>
          );
        })}
      </div>
      {cancelled.length ? (
        <footer className="flex flex-wrap gap-2 border-t border-white/10 bg-red-950/60 px-4 py-2 text-sm" role="status">
          <span className="font-semibold text-red-300">Cancelled:</span>
          {cancelled.map((t) => (
            <span key={t.id} className="rounded bg-red-600/30 px-2 py-0.5 line-through">{t.orderNumber}</span>
          ))}
        </footer>
      ) : null}
    </div>
  );
}
