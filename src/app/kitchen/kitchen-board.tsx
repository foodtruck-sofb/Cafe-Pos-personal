"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Bell, BellOff, CheckCircle2, ChefHat, CircleDot, CloudOff, Flame, LayoutList, Maximize, Minimize, Printer, RefreshCw, Rows3, Search, Soup, Wifi } from "lucide-react";
import type { KitchenTicket } from "@/server/services/kitchen";
import { cn } from "@/lib/cn";
import { Dialog } from "@/components/ui/client";
import { bumpOrderAction, itemStatusAction, kitchenQueueAction, type KitchenMenuItem } from "./actions";
import { StockPanel } from "./stock-panel";
import { elapsedSeconds, TicketCard, urgencyFor, type Column, type Density } from "./ticket-card";
import "./kitchen.css";

const POLL_MS = 4000;
/** No successful sync for this long → the board says it may be out of date. */
const STALE_MS = 15_000;
const FRESH_MS = 60_000;

const COLUMNS: { key: Column; title: string; match: (t: KitchenTicket) => boolean; empty: string; hint: string }[] = [
  { key: "new", title: "New", match: (t) => t.status === "confirmed" || t.status === "accepted", empty: "No new orders", hint: "New tickets appear here as soon as they're placed." },
  { key: "prep", title: "Preparing", match: (t) => t.status === "preparing", empty: "Nothing cooking", hint: "Start a new order to move it here." },
  { key: "ready", title: "Ready for pickup", match: (t) => t.status === "ready", empty: "Nothing waiting", hint: "Orders marked ready wait here until collected." },
];

function readPref<T extends string>(key: string, fallback: T, allowed: readonly T[]): T {
  try {
    const v = localStorage.getItem(key) as T | null;
    return v && allowed.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

/** Two-note chime; needs an AudioContext unlocked by a tap (browser autoplay rules). */
function chime(ctx: AudioContext | null) {
  if (!ctx || ctx.state !== "running") return;
  const at = ctx.currentTime;
  for (const [i, freq] of [880, 1320].entries()) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at + i * 0.18);
    g.gain.exponentialRampToValueAtTime(0.6, at + i * 0.18 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + i * 0.18 + 0.35);
    o.connect(g).connect(ctx.destination);
    o.start(at + i * 0.18);
    o.stop(at + i * 0.18 + 0.4);
  }
}

export function KitchenBoard(props: {
  initial: KitchenTicket[];
  warnMinutes: number;
  criticalMinutes: number;
  channels: { code: string; name: string }[];
  stations: string[];
  lockedStation: string | null;
  deviceName: string | null;
  kitchenName: string;
  timeZone: string;
  locale: string;
  canReprint: boolean;
  menu: KitchenMenuItem[];
}) {
  const { warnMinutes, criticalMinutes, lockedStation } = props;
  const [tickets, setTickets] = useState(props.initial);
  // 0 until mounted, so server and client render the same markup; real time starts after hydration.
  const [now, setNow] = useState(0);
  const [lastSync, setLastSync] = useState(0);
  const [failing, setFailing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sound, setSound] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [density, setDensity] = useState<Density>("comfortable");
  const [channel, setChannel] = useState("");
  const [station, setStation] = useState(lockedStation ?? "");
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [fresh, setFresh] = useState<Map<string, number>>(new Map());
  const [moved, setMoved] = useState<Set<string>>(new Set());
  const [detail, setDetail] = useState<KitchenTicket | null>(null);
  const [mobileTab, setMobileTab] = useState<Column>("new");
  const [fullscreen, setFullscreen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const known = useRef(new Set(props.initial.map((t) => t.id)));
  const lastStatus = useRef(new Map(props.initial.map((t) => [t.id, t.status])));
  const audio = useRef<AudioContext | null>(null);
  const soundRef = useRef(sound);
  const holdRef = useRef(false);
  const baselineRef = useRef(false);

  const timeFmt = useMemo(() => new Intl.DateTimeFormat(props.locale, { hour: "numeric", minute: "2-digit", timeZone: props.timeZone }), [props.locale, props.timeZone]);

  // Preferences survive reloads on this screen.
  useEffect(() => {
    const t = setTimeout(() => {
      setNow(Date.now());
      setLastSync(Date.now());
      setDensity(readPref("kds-density", "comfortable", ["comfortable", "compact"] as const));
      setSound(readPref("kds-sound", "off", ["on", "off"] as const) === "on");
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    try {
      localStorage.setItem("kds-sound", next ? "on" : "off");
    } catch {
      /* private mode */
    }
    // This tap unlocks audio, so play the chime once: staff hear what a new order sounds like (and that the speaker works).
    if (next) {
      audio.current ??= new AudioContext();
      const ctx = audio.current;
      void ctx.resume().then(() => {
        setAudioBlocked(false);
        chime(ctx);
      });
    }
  };
  useEffect(() => {
    soundRef.current = sound;
    if (sound) {
      audio.current ??= new AudioContext();
      void audio.current.resume().then(() => setAudioBlocked(audio.current?.state !== "running")).catch(() => setAudioBlocked(true));
    }
  }, [sound]);

  const refresh = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await kitchenQueueAction({ station: station || null, channelCode: channel || null });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setError(null);
      setFailing(false);
      setLastSync(Date.now());
      // Don't reshuffle cards while someone is acting on one or reading its details (applied on the next poll).
      if (holdRef.current) return;
      // After a filter change, orders that were already waiting become visible; they aren't new arrivals.
      const baseline = baselineRef.current;
      baselineRef.current = false;
      const arrivals = baseline ? [] : res.data.filter((t) => !known.current.has(t.id) && t.status !== "cancelled");
      const changed = res.data.filter((t) => lastStatus.current.has(t.id) && lastStatus.current.get(t.id) !== t.status);
      for (const t of res.data) {
        known.current.add(t.id); // ids are remembered, so reconnects never re-alert the same order
        lastStatus.current.set(t.id, t.status);
      }
      if (arrivals.length) {
        if (soundRef.current) chime(audio.current);
        setFresh((m) => {
          const next = new Map(m);
          for (const t of arrivals) next.set(t.id, Date.now());
          return next;
        });
      }
      if (changed.length) setMoved(new Set(changed.map((t) => t.id)));
      setTickets(res.data);
    } catch {
      setFailing(true);
    } finally {
      setSyncing(false);
    }
  }, [station, channel]);

  useEffect(() => {
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    const tick = setInterval(() => {
      if (document.visibilityState === "visible") setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [refresh]);
  const firstFilter = useRef(true);
  useEffect(() => {
    // Initial tickets are already known; only later filter changes need a silent baseline load.
    if (!firstFilter.current) baselineRef.current = true;
    firstFilter.current = false;
    const t = setTimeout(() => void refresh(), 0);
    return () => clearTimeout(t);
  }, [channel, station, refresh]);
  // Resume immediately when the tab/screen comes back or the network returns.
  useEffect(() => {
    const kick = () => document.visibilityState === "visible" && void refresh();
    window.addEventListener("online", kick);
    document.addEventListener("visibilitychange", kick);
    return () => {
      window.removeEventListener("online", kick);
      document.removeEventListener("visibilitychange", kick);
    };
  }, [refresh]);

  // Expire "new" highlights and move flashes.
  useEffect(() => {
    if (!moved.size) return;
    const t = setTimeout(() => setMoved(new Set()), 1400);
    return () => clearTimeout(t);
  }, [moved]);
  useEffect(() => {
    if (!fresh.size) return;
    const t = setTimeout(() => setFresh((m) => new Map([...m].filter(([, at]) => Date.now() - at < FRESH_MS))), 5000);
    return () => clearTimeout(t);
  }, [fresh, now]);

  useEffect(() => {
    const onFs = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const act = useCallback(
    async (t: KitchenTicket, to: "preparing" | "ready" | "completed") => {
      if (pending.has(t.id)) return; // one transition per order at a time
      setPending((p) => new Set(p).add(t.id));
      holdRef.current = true;
      setFresh((m) => {
        const next = new Map(m);
        next.delete(t.id);
        return next;
      });
      try {
        const res = await bumpOrderAction({ orderId: t.id, to });
        if (!res.ok) setError(res.error);
      } catch {
        setFailing(true);
      } finally {
        holdRef.current = false;
        setPending((p) => {
          const n = new Set(p);
          n.delete(t.id);
          return n;
        });
        await refresh();
      }
    },
    [pending, refresh],
  );

  const toggleItem = useCallback(
    async (itemId: string, status: string) => {
      try {
        const res = await itemStatusAction({ itemId, status: status === "ready" ? "preparing" : "ready" });
        if (!res.ok) setError(res.error);
        await refresh();
      } catch {
        setFailing(true);
      }
    },
    [refresh],
  );

  const open = useCallback((t: KitchenTicket) => {
    holdRef.current = true;
    setDetail(t);
  }, []);

  const q = query.trim().toLowerCase();
  const visible = q ? tickets.filter((t) => t.orderNumber.toLowerCase().includes(q)) : tickets;
  const cancelled = tickets.filter((t) => t.status === "cancelled");
  const stale = now > 0 && now - lastSync > STALE_MS;
  const conn: "live" | "reconnecting" | "stale" = failing ? "reconnecting" : stale ? "stale" : "live";
  const lateCount = tickets.filter((t) => (t.status === "confirmed" || t.status === "accepted" || t.status === "preparing") && urgencyFor(elapsedSeconds(t.confirmedAt ?? t.placedAt, now), warnMinutes, criticalMinutes) === "late").length;

  return (
    <div className="kds flex h-dvh flex-col overflow-hidden bg-[#eef1ec] text-[#10231a]">
      {/* Header */}
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 bg-[#0c3223] px-3 py-2 text-white sm:px-4">
        {props.deviceName ? null : (
          <Link href="/dashboard" aria-label="Back to dashboard" className="grid size-10 place-items-center rounded-xl transition hover:bg-white/10">
            <ArrowLeft className="size-5" />
          </Link>
        )}
        <div className="flex items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-xl bg-lime-300 text-[#0c3223]"><ChefHat className="size-5" aria-hidden /></span>
          <div className="leading-tight">
            <p className="text-base font-black">{props.kitchenName}</p>
            <p className="text-xs font-semibold text-white/60">Kitchen{lockedStation ? ` · ${lockedStation} station` : station ? ` · ${station}` : ""}{props.deviceName ? ` · ${props.deviceName}` : ""}</p>
          </div>
        </div>

        <span
          role="status"
          className={cn("inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-bold", conn === "live" ? "bg-lime-300/15 text-lime-200" : conn === "stale" ? "bg-amber-400 text-[#10231a]" : "bg-rose-600 text-white")}
          title={lastSync ? `Last update ${timeFmt.format(new Date(lastSync))}` : undefined}
        >
          {conn === "live" ? <Wifi className="size-4" /> : <CloudOff className="size-4" />}
          {conn === "live" ? "Live" : conn === "stale" ? `Last update ${Math.round((now - lastSync) / 1000)}s ago` : "Reconnecting…"}
        </span>

        <div className="hidden items-center gap-1.5 lg:flex" aria-label="Order counts">
          {COLUMNS.map((c) => (
            <span key={c.key} className="inline-flex h-9 items-center gap-2 rounded-full bg-white/10 px-3 text-sm font-bold">
              <CircleDot className={cn("size-3.5", c.key === "new" ? "text-white" : c.key === "prep" ? "text-sky-300" : "text-lime-300")} aria-hidden />
              {c.title} <span className="tabular">{tickets.filter(c.match).length}</span>
            </span>
          ))}
          {lateCount ? (
            <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-rose-600 px-3 text-sm font-black"><Flame className="size-4" aria-hidden /> {lateCount} overdue</span>
          ) : null}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <label className="relative">
            <span className="sr-only">Find order number</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/50" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Order #" className="h-10 w-28 rounded-full bg-white/10 pr-3 pl-9 text-sm font-semibold text-white placeholder:text-white/50 focus:w-40 focus:bg-white/15 focus:outline-2 focus:outline-lime-300 transition-all" />
          </label>
          <select aria-label="Filter by channel" value={channel} onChange={(e) => setChannel(e.target.value)} className="h-10 max-w-[150px] rounded-full bg-white/10 px-3 text-sm font-semibold focus:outline-2 focus:outline-lime-300 [&>option]:text-black">
            <option value="">All channels</option>
            {props.channels.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
          {!lockedStation && props.stations.length ? (
            <select aria-label="Filter by station" value={station} onChange={(e) => setStation(e.target.value)} className="h-10 max-w-[140px] rounded-full bg-white/10 px-3 text-sm font-semibold focus:outline-2 focus:outline-lime-300 [&>option]:text-black">
              <option value="">All stations</option>
              {props.stations.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          ) : null}
          <button
            type="button"
            onClick={() => {
              const next: Density = density === "comfortable" ? "compact" : "comfortable";
              setDensity(next);
              try {
                localStorage.setItem("kds-density", next);
              } catch {
                /* private mode */
              }
            }}
            className="grid size-10 place-items-center rounded-full transition hover:bg-white/10"
            aria-label={density === "comfortable" ? "Compact cards" : "Comfortable cards"}
            title={density === "comfortable" ? "Compact cards" : "Comfortable cards"}
          >
            {density === "comfortable" ? <Rows3 className="size-5" /> : <LayoutList className="size-5" />}
          </button>
          <StockPanel initial={props.menu} station={lockedStation ?? (station || null)} />
          <button type="button" onClick={toggleSound} aria-pressed={sound} className={cn("inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-bold transition", sound ? "bg-lime-300 text-[#0c3223]" : "bg-white/10 text-white/80 hover:bg-white/15")}>
            {sound ? <Bell className="size-4" /> : <BellOff className="size-4" />}
            <span className="hidden sm:inline">{sound ? "Sound on" : "Sound off"}</span>
          </button>
          <button type="button" onClick={() => void refresh()} className="grid size-10 place-items-center rounded-full transition hover:bg-white/10" aria-label="Refresh now" title="Refresh now">
            <RefreshCw className={cn("size-5", syncing && "animate-spin")} />
          </button>
          <button type="button" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())} className="grid size-10 place-items-center rounded-full transition hover:bg-white/10" aria-label={fullscreen ? "Exit full screen" : "Full screen"}>
            {fullscreen ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
          </button>
          {now ? <span className="hidden pl-1 text-lg font-black tabular xl:inline" aria-label="Current time">{timeFmt.format(new Date(now))}</span> : null}
        </div>
      </header>

      {sound && audioBlocked ? (
        <button type="button" onClick={() => void audio.current?.resume().then(() => setAudioBlocked(false))} className="shrink-0 bg-amber-400 px-4 py-2 text-left text-sm font-bold text-[#10231a]">
          Tap here once to allow the new-order sound on this screen.
        </button>
      ) : null}
      {error ? <p className="shrink-0 bg-amber-100 px-4 py-2 text-sm font-bold text-amber-900" role="alert">{error}</p> : null}
      {conn !== "live" ? (
        <p className="shrink-0 bg-rose-50 px-4 py-1.5 text-sm font-semibold text-rose-800" role="alert">
          Showing orders from {timeFmt.format(new Date(lastSync))}. They may be out of date until the connection returns.
        </p>
      ) : null}

      {/* Phone/tablet-portrait tabs */}
      <nav aria-label="Kitchen order states" className="flex shrink-0 gap-1 bg-white p-1.5 md:hidden">
        {COLUMNS.map((c) => (
          <button key={c.key} type="button" onClick={() => setMobileTab(c.key)} aria-pressed={mobileTab === c.key} className={cn("flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-black transition", mobileTab === c.key ? "bg-[#0c3223] text-white" : "text-[#10231a]/60")}>
            {c.title} <span className="tabular">{visible.filter(c.match).length}</span>
          </button>
        ))}
      </nav>

      <main className="grid min-h-0 flex-1 gap-3 p-3 md:grid-cols-3">
        {COLUMNS.map((col) => {
          const list = visible.filter(col.match);
          return (
            <section key={col.key} aria-label={col.title} className={cn("min-h-0 flex-col overflow-hidden rounded-2xl bg-white/60 ring-1 ring-black/[0.04]", mobileTab === col.key ? "flex" : "hidden md:flex")}>
              <h2 className="flex shrink-0 items-center justify-between gap-2 px-4 pt-3 pb-2">
                <span className="flex items-center gap-2 text-base font-black tracking-wide uppercase">
                  <span aria-hidden className={cn("size-2.5 rounded-full", col.key === "new" ? "bg-[#0c3223]" : col.key === "prep" ? "bg-sky-600" : "bg-lime-500")} />
                  {col.title}
                </span>
                <span className={cn("grid h-8 min-w-8 place-items-center rounded-full px-2 text-base font-black tabular", list.length ? "bg-[#0c3223] text-white" : "bg-black/[0.06] text-[#10231a]/50")}>{list.length}</span>
              </h2>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
                {list.length === 0 ? (
                  <div className="mt-2 flex items-center gap-3 rounded-2xl border border-dashed border-black/10 px-4 py-5 text-[#10231a]/55">
                    {col.key === "ready" ? <CheckCircle2 className="size-7 shrink-0" aria-hidden /> : <Soup className="size-7 shrink-0" aria-hidden />}
                    <div>
                      <p className="text-base font-bold text-[#10231a]/70">{q ? "No matching orders" : col.empty}</p>
                      <p className="text-sm">{q ? `Nothing matches “${query}”.` : col.hint}</p>
                    </div>
                  </div>
                ) : (
                  <div className="grid items-start gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))]">
                    {list.map((t) => (
                      <TicketCard
                        key={t.id}
                        ticket={t}
                        column={col.key}
                        now={now}
                        warnMinutes={warnMinutes}
                        criticalMinutes={criticalMinutes}
                        timeFmt={timeFmt}
                        density={density}
                        pending={pending.has(t.id)}
                        fresh={fresh.has(t.id)}
                        justMoved={moved.has(t.id)}
                        onAction={act}
                        onToggleItem={toggleItem}
                        onOpen={open}
                      />
                    ))}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </main>

      {cancelled.length ? (
        <footer className="flex shrink-0 flex-wrap items-center gap-2 bg-rose-600 px-4 py-2 text-sm text-white" role="status">
          <span className="font-black uppercase">Cancelled — stop cooking:</span>
          {cancelled.map((t) => (
            <span key={t.id} className="rounded-md bg-white/20 px-2 py-0.5 font-bold line-through">{t.orderNumber}</span>
          ))}
        </footer>
      ) : null}

      <Dialog
        open={!!detail}
        onClose={() => {
          holdRef.current = false;
          setDetail(null);
        }}
        title={detail ? `Order ${detail.orderNumber}` : ""}
        description={detail ? `${detail.channel} · ${detail.fulfillment.replace("_", " ")} · ${detail.paymentStatus.replace("_", " ")}` : undefined}
        size="md"
        footer={
          detail && props.canReprint ? (
            <button type="button" onClick={() => window.open(`/receipt/${detail.id}?print=1&type=kitchen`, "_blank", "width=420,height=700")} className="inline-flex h-11 items-center gap-2 rounded-full bg-[#0c3223] px-5 font-bold text-white">
              <Printer className="size-4" /> Reprint kitchen ticket
            </button>
          ) : undefined
        }
      >
        {detail ? (
          <div className="space-y-4 text-[#10231a]">
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-[#10231a]/55">Placed</dt><dd className="font-bold">{timeFmt.format(new Date(detail.placedAt))}</dd></div>
              <div><dt className="text-[#10231a]/55">Sent to kitchen</dt><dd className="font-bold">{detail.confirmedAt ? timeFmt.format(new Date(detail.confirmedAt)) : "—"}</dd></div>
              <div><dt className="text-[#10231a]/55">Ready</dt><dd className="font-bold">{detail.readyAt ? timeFmt.format(new Date(detail.readyAt)) : "—"}</dd></div>
              <div><dt className="text-[#10231a]/55">Customer</dt><dd className="font-bold">{detail.customerName ?? "—"}</dd></div>
            </dl>
            <ul className="divide-y divide-black/5 rounded-2xl ring-1 ring-black/5">
              {detail.items.map((i) => (
                <li key={i.id} className="px-4 py-3">
                  <p className="text-lg font-bold">{i.quantity} × {i.name}{i.variantName ? ` · ${i.variantName}` : ""}</p>
                  {i.modifiers.length ? <p className="text-sm font-semibold text-emerald-800">{i.modifiers.join(", ")}</p> : null}
                  {i.notes ? <p className="text-sm font-bold text-amber-800">{i.notes}</p> : null}
                  <p className="text-xs text-[#10231a]/50">{i.station ? `${i.station} · ` : ""}{i.prepStatus}</p>
                </li>
              ))}
            </ul>
            {detail.notes ? <p className="rounded-xl bg-amber-50 p-3 font-semibold text-amber-950">Note: {detail.notes}</p> : null}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
