"use client";

import { memo } from "react";
import { AlertOctagon, Bike, Check, CheckCheck, ChefHat, Clock, Flame, Info, Loader2, MessageSquareWarning, Monitor, QrCode, ShoppingBag, Store, Tablet, TimerReset, Utensils } from "lucide-react";
import type { KitchenTicket } from "@/server/services/kitchen";
import { cn } from "@/lib/cn";

export type Column = "new" | "prep" | "ready";
export type Density = "comfortable" | "compact";
export type Urgency = "ok" | "soon" | "late";

/** Only notes that actually mention an allergy are flagged — nothing is inferred from item names. */
const ALLERGY = /allerg|anaphyla|epipen|\bnut[- ]?free\b|gluten[- ]?free|no (peanut|nut|dairy|gluten|egg|shellfish)/i;

export function elapsedSeconds(fromIso: string | null, now: number) {
  return fromIso ? Math.max(0, Math.floor((now - new Date(fromIso).getTime()) / 1000)) : 0;
}

export function urgencyFor(seconds: number, warnMinutes: number, criticalMinutes: number): Urgency {
  if (seconds >= criticalMinutes * 60) return "late";
  if (seconds >= warnMinutes * 60) return "soon";
  return "ok";
}

function clock(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m}:${String(s).padStart(2, "0")}`;
}

function ChannelIcon({ kind, channel }: { kind: string; channel: string }) {
  const c = channel.toLowerCase();
  const Icon = kind === "marketplace" ? Bike : c.includes("kiosk") ? Tablet : c.includes("qr") ? QrCode : kind === "catering" ? Store : Monitor;
  return <Icon className="size-4 shrink-0" aria-hidden />;
}

const FULFILLMENT: Record<string, { label: string; icon: typeof ShoppingBag }> = {
  takeaway: { label: "Takeaway", icon: ShoppingBag },
  pickup: { label: "Pickup", icon: ShoppingBag },
  dine_in: { label: "Dine-in", icon: Utensils },
  delivery: { label: "Delivery", icon: Bike },
};

export const TicketCard = memo(function TicketCard({
  ticket: t,
  column,
  now,
  warnMinutes,
  criticalMinutes,
  timeFmt,
  density,
  pending,
  fresh,
  justMoved,
  onAction,
  onToggleItem,
  onOpen,
}: {
  ticket: KitchenTicket;
  column: Column;
  now: number;
  warnMinutes: number;
  criticalMinutes: number;
  timeFmt: Intl.DateTimeFormat;
  density: Density;
  pending: boolean;
  fresh: boolean;
  justMoved: boolean;
  onAction: (t: KitchenTicket, to: "preparing" | "ready" | "completed") => void;
  onToggleItem: (itemId: string, status: string) => void;
  onOpen: (t: KitchenTicket) => void;
}) {
  const startedFrom = t.confirmedAt ?? t.placedAt;
  // Ready orders time how long they've waited for collection; others time since the kitchen got them.
  const secs = column === "ready" ? elapsedSeconds(t.readyAt ?? startedFrom, now) : elapsedSeconds(startedFrom, now);
  const urgency = column === "ready" || !now ? "ok" : urgencyFor(secs, warnMinutes, criticalMinutes);
  const f = FULFILLMENT[t.fulfillment] ?? { label: t.fulfillment.replace("_", " "), icon: ShoppingBag };
  const compact = density === "compact";
  const doneItems = t.items.filter((i) => i.prepStatus === "ready").length;
  const allergy = [t.notes, ...t.items.map((i) => i.notes)].some((n) => n && ALLERGY.test(n));

  return (
    <article
      className={cn(
        "relative flex flex-col overflow-hidden rounded-2xl bg-white text-[#10231a] shadow-[0_1px_2px_rgba(12,50,35,0.08),0_8px_24px_-12px_rgba(12,50,35,0.25)] ring-1 transition-shadow",
        urgency === "late" ? "ring-2 ring-rose-500 kds-late" : urgency === "soon" ? "ring-2 ring-amber-400" : "ring-black/5",
        fresh && "kds-arrive",
        justMoved && "kds-moved",
      )}
      aria-label={`Order ${t.orderNumber}`}
    >
      <span aria-hidden className={cn("h-1.5 w-full", column === "new" ? "bg-[#0c3223]" : column === "prep" ? "bg-sky-600" : "bg-lime-500")} />
      <div className={cn("flex flex-col", compact ? "gap-2 p-3" : "gap-3 p-4")}>
        <header className="flex items-start justify-between gap-2">
          <button type="button" onClick={() => onOpen(t)} className="group min-w-0 text-left" aria-label={`Details for order ${t.orderNumber}`}>
            <span className="flex items-center gap-2">
              <span className={cn("font-black tracking-tight tabular", compact ? "text-2xl" : "text-[2rem] leading-none")}>{t.orderNumber}</span>
              {fresh ? <span className="rounded-full bg-[#0c3223] px-2 py-0.5 text-[11px] font-black tracking-wider text-lime-300 uppercase">New</span> : null}
              <Info className="size-4 text-[#10231a]/30 transition group-hover:text-[#10231a]/70" aria-hidden />
            </span>
          </button>
          <span
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 font-bold tabular",
              compact ? "text-sm" : "text-base",
              urgency === "late" ? "bg-rose-600 text-white" : urgency === "soon" ? "bg-amber-100 text-amber-900" : column === "ready" ? "bg-lime-100 text-lime-900" : "bg-emerald-50 text-emerald-900",
            )}
            title={column === "ready" ? "Waiting for pickup" : `Target ${warnMinutes} min · overdue at ${criticalMinutes} min`}
          >
            {urgency === "late" ? <Flame className="size-4" aria-hidden /> : urgency === "soon" ? <TimerReset className="size-4" aria-hidden /> : <Clock className="size-4" aria-hidden />}
            {now ? clock(secs) : "–:––"}
            {urgency === "late" ? <span className="text-[11px] font-black tracking-wider uppercase">Overdue</span> : urgency === "soon" ? <span className="text-[11px] font-black tracking-wider uppercase">Due soon</span> : column === "ready" ? <span className="text-[11px] font-bold uppercase">waiting</span> : null}
          </span>
        </header>

        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-[#10231a]/70">
          <span className="inline-flex items-center gap-1 rounded-md bg-[#0c3223]/[0.06] px-1.5 py-0.5 text-[#0c3223]">
            <ChannelIcon kind={t.channelKind} channel={t.channel} /> {t.channel}
          </span>
          <span className="inline-flex items-center gap-1"><f.icon className="size-4" aria-hidden /> {f.label}</span>
          <span>· {timeFmt.format(new Date(t.placedAt))}</span>
          {t.customerName ? <span className="truncate">· {t.customerName.split(" ")[0]}</span> : null}
          {t.paymentStatus !== "paid" ? <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-black text-amber-900 uppercase">Unpaid</span> : null}
        </p>

        {allergy ? (
          <p className="flex items-center gap-2 rounded-xl bg-rose-600 px-3 py-2 text-sm font-black tracking-wide text-white uppercase" role="note">
            <AlertOctagon className="size-5 shrink-0" aria-hidden /> Allergy note — read before cooking
          </p>
        ) : null}

        <ul className="divide-y divide-black/[0.06]">
          {t.items.map((i) => {
            const done = i.prepStatus === "ready";
            const checkable = column === "prep";
            const content = (
              <>
                <span className={cn("grid shrink-0 place-items-center rounded-lg font-black tabular", compact ? "size-8 text-base" : "size-10 text-lg", done ? "bg-lime-200 text-lime-900" : "bg-[#0c3223] text-white")}>
                  {done ? <Check className="size-5" aria-label="done" /> : i.quantity}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block font-bold leading-snug", compact ? "text-base" : "text-xl", done && "text-[#10231a]/40 line-through")}>
                    {done ? `${i.quantity} × ` : ""}
                    {i.name}
                    {i.variantName ? <span className="font-semibold text-[#10231a]/60"> · {i.variantName}</span> : null}
                  </span>
                  {i.modifiers.length ? (
                    <span className="mt-1 flex flex-wrap gap-1">
                      {i.modifiers.map((m, k) => (
                        <span key={k} className={cn("rounded-md px-1.5 py-0.5 text-sm font-bold", /^(no|without|less|extra)\b/i.test(m) ? "bg-amber-100 text-amber-900" : "bg-emerald-50 text-emerald-900")}>
                          {m}
                        </span>
                      ))}
                    </span>
                  ) : null}
                  {i.notes ? (
                    <span className="mt-1 flex items-start gap-1.5 text-sm font-bold text-amber-800">
                      <MessageSquareWarning className="mt-0.5 size-4 shrink-0" aria-hidden /> {i.notes}
                    </span>
                  ) : null}
                </span>
                {i.station ? <span className="shrink-0 rounded-md bg-black/[0.05] px-1.5 py-0.5 text-[11px] font-bold text-[#10231a]/60 uppercase">{i.station}</span> : null}
              </>
            );
            return (
              <li key={i.id}>
                {checkable ? (
                  <button type="button" onClick={() => onToggleItem(i.id, i.prepStatus)} aria-pressed={done} aria-label={`${i.quantity} ${i.name}: mark ${done ? "not done" : "done"}`} className={cn("flex w-full items-start gap-3 rounded-lg text-left transition hover:bg-black/[0.03] focus-visible:outline-2 focus-visible:outline-[#0c3223]", compact ? "py-1.5" : "py-2")}>
                    {content}
                  </button>
                ) : (
                  <div className={cn("flex items-start gap-3", compact ? "py-1.5" : "py-2")}>{content}</div>
                )}
              </li>
            );
          })}
        </ul>

        {t.notes ? (
          <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-base font-semibold text-amber-950 ring-1 ring-amber-200">
            <MessageSquareWarning className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden />
            <span><span className="font-black">Note:</span> {t.notes}</span>
          </p>
        ) : null}

        {column === "prep" && t.items.length > 1 ? (
          <p className="text-xs font-bold text-[#10231a]/55 tabular">{doneItems}/{t.items.length} items done · tap an item to tick it off</p>
        ) : null}

        <button
          type="button"
          disabled={pending}
          aria-busy={pending}
          onClick={() => onAction(t, column === "new" ? "preparing" : column === "prep" ? "ready" : "completed")}
          className={cn(
            "flex w-full items-center justify-center gap-2 rounded-xl font-black transition active:scale-[0.98] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#0c3223]",
            compact ? "h-12 text-base" : "h-14 text-lg",
            column === "new" && "bg-[#0c3223] text-white hover:bg-[#123f2d]",
            column === "prep" && "bg-emerald-600 text-white hover:bg-emerald-700",
            column === "ready" && "bg-lime-300 text-[#0c3223] hover:bg-lime-400",
          )}
        >
          {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : column === "new" ? <ChefHat className="size-5" aria-hidden /> : column === "prep" ? <CheckCheck className="size-5" aria-hidden /> : <Check className="size-5" aria-hidden />}
          {pending ? "Updating…" : column === "new" ? "Start preparing" : column === "prep" ? "Mark ready" : "Picked up"}
        </button>
      </div>
    </article>
  );
});
