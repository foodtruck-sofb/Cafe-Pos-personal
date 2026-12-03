"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Banknote, Check, ChevronRight, Clock, HandHelping, Loader2, Minus, Pencil, Plus, QrCode, RotateCcw, ShoppingBag, Smartphone, Ticket, Trash2, TriangleAlert, UtensilsCrossed, Wrench, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { CartLine } from "@/components/pos/product-dialog";
import { UpiQrCard, type DirectUpiDetails } from "@/components/pos/upi-qr-card";
import type { KioskQuote } from "@/app/kiosk/actions";
import { KioskChef, type ChefHandle } from "../chef";
import type { Texts } from "./kiosk-shared";

export type QuoteState = { loading: boolean; data: KioskQuote | null; error: string | null };
export type PayMethod = "counter" | "upi";

function Shell({ title, onBack, backLabel = "Back", children, aside }: { title: string; onBack?: () => void; backLabel?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-6xl flex-1 gap-8 px-6 py-8 sm:px-10 lg:grid-cols-[minmax(0,1fr)_380px]">
      <section className="min-w-0">
        {onBack ? (
          <button type="button" onClick={onBack} className="mb-5 inline-flex h-12 items-center gap-2 rounded-full pr-5 pl-3 text-lg font-bold text-ink transition hover:bg-white active:scale-95">
            <ArrowLeft className="size-6" /> {backLabel}
          </button>
        ) : null}
        <h1 className="mb-6 text-5xl font-black tracking-tight text-ink font-[family-name:var(--font-display)] km-title-in">{title}</h1>
        {children}
      </section>
      {aside ? <aside className="lg:pt-16">{aside}</aside> : null}
    </div>
  );
}

function Totals({ quote, fmt }: { quote: QuoteState; fmt: (p: number) => string }) {
  if (quote.error) return <p className="rounded-2xl bg-rose-50 p-4 text-base font-semibold text-rose-700" role="alert">{quote.error}</p>;
  if (!quote.data) return <p className="flex items-center gap-2 py-4 text-muted"><Loader2 className="size-5 animate-spin" /> Calculating your total…</p>;
  const q = quote.data;
  return (
    <dl className={cn("space-y-2 text-lg transition-opacity", quote.loading && "opacity-50")}>
      <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="tabular">{fmt(q.subtotalPaise)}</dd></div>
      {q.discountPaise ? <div className="flex justify-between font-semibold text-lime-700"><dt>Discount</dt><dd className="tabular">−{fmt(q.discountPaise)}</dd></div> : null}
      {q.chargesPaise ? <div className="flex justify-between"><dt className="text-muted">Packaging</dt><dd className="tabular">{fmt(q.chargesPaise)}</dd></div> : null}
      <div className="flex justify-between text-base"><dt className="text-muted">Taxes{q.pricesIncludeTax ? " (included)" : ""}</dt><dd className="tabular">{fmt(q.taxPaise)}</dd></div>
      {q.roundingPaise ? <div className="flex justify-between text-base"><dt className="text-muted">Rounding</dt><dd className="tabular">{fmt(q.roundingPaise)}</dd></div> : null}
      <div className="flex justify-between border-t border-line pt-3 text-3xl font-black text-ink"><dt>Total</dt><dd key={q.totalPaise} className="tabular km-rail-pulse">{fmt(q.totalPaise)}</dd></div>
    </dl>
  );
}

function BigButton({ children, onClick, disabled, tone = "primary", className }: { children: ReactNode; onClick: () => void; disabled?: boolean; tone?: "primary" | "accent" | "ghost"; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex h-18 w-full items-center justify-center gap-3 rounded-full px-8 text-2xl font-black transition active:scale-[0.98] disabled:opacity-40",
        tone === "primary" && "bg-brand-800 text-white shadow-xl shadow-brand-900/25",
        tone === "accent" && "bg-accent-400 text-brand-950 shadow-lg shadow-accent-400/30",
        tone === "ghost" && "bg-white text-ink ring-1 ring-line",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function CartScreen(props: {
  t: Texts;
  cart: CartLine[];
  images: Map<string, string | null>;
  removingKeys: Set<string>;
  fmt: (p: number) => string;
  quote: QuoteState;
  couponsEnabled: boolean;
  couponCode: string | null;
  onCoupon: (code: string | null) => void;
  couponError: string | null;
  changeQty: (key: string, delta: number) => void;
  removeItem: (key: string) => void;
  editItem: (line: CartLine) => void;
  clear: () => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const { t, fmt } = props;
  const [code, setCode] = useState(props.couponCode ?? "");
  const [confirmClear, setConfirmClear] = useState(false);
  return (
    <Shell
      title={t("cart", "headline")}
      onBack={props.onBack}
      backLabel="Keep ordering"
      aside={
        <div className="space-y-5 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-line">
          {props.couponsEnabled ? (
            <div>
              <p className="mb-2 flex items-center gap-2 text-sm font-bold text-ink"><Ticket className="size-4" /> Promo code</p>
              {props.couponCode ? (
                <div className="flex items-center justify-between rounded-2xl bg-lime-100 px-4 py-3 font-bold text-lime-900">
                  {props.couponCode}
                  <button type="button" onClick={() => props.onCoupon(null)} aria-label="Remove promo code" className="grid size-8 place-items-center rounded-full hover:bg-lime-200"><X className="size-4" /></button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={40} placeholder="Enter code" aria-label="Promo code" className="h-14 min-w-0 flex-1 rounded-2xl border border-line px-4 text-lg font-bold uppercase focus:border-lime-500 focus:ring-4 focus:ring-lime-300/40 focus:outline-none" />
                  <button type="button" disabled={!code.trim()} onClick={() => props.onCoupon(code.trim())} className="h-14 rounded-2xl bg-ink px-5 text-lg font-bold text-white disabled:opacity-40">Apply</button>
                </div>
              )}
              {props.couponError ? <p className="mt-2 text-sm font-semibold text-rose-700 km-shake" role="alert">{props.couponError}</p> : null}
            </div>
          ) : null}
          <Totals quote={props.quote} fmt={fmt} />
          <BigButton onClick={props.onNext} disabled={!props.cart.length || !props.quote.data || !!props.quote.error || props.quote.loading} tone="accent">
            Checkout <ChevronRight className="size-7" />
          </BigButton>
        </div>
      }
    >
      {props.cart.length === 0 ? (
        <div className="grid place-items-center rounded-3xl bg-white py-20 text-center text-xl text-muted ring-1 ring-line">
          <ShoppingBag className="mb-3 size-14 text-brand-200" />
          {t("cart", "emptyText")}
        </div>
      ) : (
        <>
          <ul className="space-y-3">
            {props.cart.map((l) => {
              const img = props.images.get(l.productId);
              return (
                <li key={l.key} className={cn("flex items-center gap-4 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-line", props.removingKeys.has(l.key) ? "ft-row-remove" : "km-line-in")}>
                  <span className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-2xl bg-canvas">
                    {img ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={img} alt="" className="size-full object-cover" />
                    ) : (
                      <UtensilsCrossed className="size-8 text-brand-300" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xl font-bold text-ink">{l.name}</p>
                    {l.variantName || l.modifierNames.length ? <p className="text-base text-muted">{[l.variantName, ...l.modifierNames].filter(Boolean).join(" · ")}</p> : null}
                    {l.notes ? <p className="text-sm text-amber-800">Note: {l.notes}</p> : null}
                    <p className="mt-1 text-lg font-extrabold text-ink tabular">{fmt(l.unitPricePaise * l.quantity)}</p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <div className="flex items-center gap-1 rounded-full bg-canvas p-1">
                      <button type="button" aria-label={`Fewer ${l.name}`} onClick={() => (l.quantity <= 1 ? props.removeItem(l.key) : props.changeQty(l.key, -1))} className="grid size-12 place-items-center rounded-full bg-white text-ink shadow-sm active:scale-90"><Minus className="size-5" /></button>
                      <span key={l.quantity} className="w-10 text-center text-xl font-black tabular km-rail-pulse">{l.quantity}</span>
                      <button type="button" aria-label={`More ${l.name}`} disabled={l.quantity >= 20} onClick={() => props.changeQty(l.key, 1)} className="grid size-12 place-items-center rounded-full bg-accent-400 text-brand-950 shadow-sm active:scale-90 disabled:opacity-40"><Plus className="size-5" /></button>
                    </div>
                    <div className="flex gap-1">
                      <button type="button" onClick={() => props.editItem(l)} className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink-secondary hover:bg-canvas"><Pencil className="size-4" /> Edit</button>
                      <button type="button" onClick={() => props.removeItem(l.key)} className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-rose-600 hover:bg-rose-50"><Trash2 className="size-4" /> Remove</button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-5">
            {confirmClear ? (
              <div className="flex flex-wrap items-center gap-3 rounded-3xl bg-rose-50 p-4 km-rise">
                <span className="flex-1 text-lg font-semibold text-rose-800">Remove everything from your order?</span>
                <button type="button" onClick={() => setConfirmClear(false)} className="h-12 rounded-full bg-white px-5 font-bold text-ink">Keep</button>
                <button type="button" onClick={props.clear} className="h-12 rounded-full bg-rose-600 px-5 font-bold text-white">Clear order</button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmClear(true)} className="inline-flex h-12 items-center gap-2 rounded-full px-4 font-semibold text-muted hover:bg-white"><Trash2 className="size-5" /> Clear order</button>
            )}
          </div>
        </>
      )}
    </Shell>
  );
}

export function DetailsScreen(props: {
  t: Texts;
  modes: ("takeaway" | "dine_in")[];
  mode: "takeaway" | "dine_in";
  setMode: (m: "takeaway" | "dine_in") => void;
  askName: "required" | "optional";
  name: string;
  setName: (v: string) => void;
  phone: string;
  setPhone: (v: string) => void;
  consent: boolean;
  setConsent: (v: boolean) => void;
  allowNotes: boolean;
  note: string;
  setNote: (v: string) => void;
  quote: QuoteState;
  itemCount: number;
  fmt: (p: number) => string;
  onBack: () => void;
  onNext: () => void;
}) {
  const { t } = props;
  const phoneOk = !props.phone.trim() || /^\+?[0-9 ]{10,16}$/.test(props.phone.trim());
  const nameOk = (props.askName === "optional" || props.name.trim().length > 0) && phoneOk;
  return (
    <Shell
      title={t("details", "headline")}
      onBack={props.onBack}
      aside={
        <div className="space-y-5 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-line">
          <p className="text-lg font-bold text-ink">{props.itemCount} item{props.itemCount === 1 ? "" : "s"}</p>
          <Totals quote={props.quote} fmt={props.fmt} />
          <BigButton onClick={props.onNext} disabled={!nameOk || !props.quote.data || props.quote.loading} tone="primary" className="hidden lg:flex">
            Continue to payment <ArrowRight className="size-7" />
          </BigButton>
        </div>
      }
    >
      <div className="space-y-8">
        {/* Order type: always visible; modes the business hasn't enabled are shown as unavailable, not hidden. */}
        <section>
          <h2 className="mb-3 text-xl font-bold text-ink">Order type</h2>
          <div className="grid grid-cols-2 gap-4" role="radiogroup" aria-label="Order type">
            {(["takeaway", "dine_in"] as const).map((m, i) => {
              const enabled = props.modes.includes(m);
              const active = props.mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={!enabled}
                  onClick={() => props.setMode(m)}
                  className={cn(
                    "flex min-h-40 flex-col items-center justify-center gap-2 rounded-3xl border-2 p-5 text-center transition active:scale-[0.98] disabled:cursor-not-allowed km-rise",
                    active ? "border-lime-500 bg-lime-50 shadow-lg shadow-lime-500/15" : enabled ? "border-line bg-white hover:border-ink/20" : "border-dashed border-line bg-canvas grayscale [&_*]:text-muted",
                  )}
                  style={{ animationDelay: `${i * 70}ms` }}
                >
                  <span className={cn("grid size-16 place-items-center rounded-2xl transition-colors", active ? "bg-brand-800 text-lime-300" : "bg-canvas text-ink")}>
                    {m === "takeaway" ? <ShoppingBag className="size-8" /> : <UtensilsCrossed className="size-8" />}
                  </span>
                  <span className="text-2xl font-black text-ink">{m === "takeaway" ? "Takeaway" : "Dine-in"}</span>
                  <span className="text-base text-muted">{!enabled ? "Not available today" : m === "takeaway" ? "Enjoy on the go" : "Eat at our area"}</span>
                </button>
              );
            })}
          </div>
        </section>
        <label className="block">
          <span className="mb-2 block text-xl font-bold text-ink">
            {t("details", "nameLabel")} {props.askName === "required" ? <span className="text-rose-600">*</span> : <span className="text-base font-medium text-muted">(optional)</span>}
          </span>
          <input value={props.name} onChange={(e) => props.setName(e.target.value)} maxLength={60} autoComplete="off" placeholder="E.g. John" className="h-18 w-full rounded-3xl border-2 border-line bg-white px-6 text-2xl font-bold text-ink placeholder:font-medium placeholder:text-muted/50 focus:border-lime-500 focus:ring-4 focus:ring-lime-300/40 focus:outline-none" />
          <span className="mt-2 block text-base text-muted">We&apos;ll call this name when your food is ready.</span>
        </label>
        <div>
          <label className="block">
            <span className="mb-2 block text-xl font-bold text-ink">
              Mobile number <span className="text-base font-medium text-muted">(optional)</span>
            </span>
            <input
              value={props.phone}
              onChange={(e) => props.setPhone(e.target.value.replace(/[^\d+ ]/g, ""))}
              maxLength={16}
              inputMode="tel"
              autoComplete="off"
              placeholder="10-digit mobile number"
              aria-invalid={!phoneOk}
              className="h-18 w-full rounded-3xl border-2 border-line bg-white px-6 text-2xl font-bold text-ink tabular placeholder:font-medium placeholder:text-muted/50 focus:border-lime-500 focus:ring-4 focus:ring-lime-300/40 focus:outline-none aria-invalid:border-rose-500"
            />
          </label>
          {!phoneOk ? <p className="mt-2 text-base font-semibold text-rose-700" role="alert">Please enter a 10-digit mobile number.</p> : null}
          <label className={cn("mt-4 flex items-start gap-4 rounded-3xl border-2 p-5 transition", props.consent ? "border-lime-500 bg-lime-50" : "border-line bg-white", !props.phone.trim() && "opacity-50")}>
            <input
              type="checkbox"
              checked={props.consent}
              disabled={!props.phone.trim()}
              onChange={(e) => props.setConsent(e.target.checked)}
              className="mt-1 size-7 shrink-0 rounded-lg accent-lime-600"
            />
            <span className="text-lg text-ink">
              <span className="block font-bold">Send me offers and rewards</span>
              <span className="text-base text-muted">By SMS or WhatsApp. You can stop anytime.</span>
            </span>
          </label>
        </div>
        {props.allowNotes ? (
          <label className="block">
            <span className="mb-2 block text-xl font-bold text-ink">Order note <span className="text-base font-medium text-muted">(optional)</span></span>
            <textarea value={props.note} onChange={(e) => props.setNote(e.target.value)} maxLength={200} rows={3} placeholder="E.g. no onions, extra crispy…" className="w-full resize-none rounded-3xl border-2 border-line bg-white px-6 py-4 text-xl text-ink placeholder:text-muted/50 focus:border-lime-500 focus:ring-4 focus:ring-lime-300/40 focus:outline-none" />
          </label>
        ) : null}
        {/* Phones/portrait: the summary column drops below, so repeat the main action here. */}
        <div className="lg:hidden">
          <BigButton onClick={props.onNext} disabled={!nameOk || !props.quote.data || props.quote.loading} tone="primary">
            Continue to payment <ArrowRight className="size-7" />
          </BigButton>
        </div>
      </div>
    </Shell>
  );
}

export function PaymentScreen(props: {
  t: Texts;
  methods: PayMethod[];
  totalPaise: number;
  fmt: (p: number) => string;
  submitting: PayMethod | null;
  preview: boolean;
  upiWait: { orderNumber: string; totalPaise: number; directUpi: DirectUpiDetails; currency: string; locale: string; paid: boolean } | null;
  onPick: (m: PayMethod) => void;
  onBack: () => void;
  onUpiDone: () => void;
}) {
  const { t, fmt } = props;
  if (props.upiWait) {
    const w = props.upiWait;
    return (
      <Shell title="Scan to pay with UPI">
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,420px)_1fr]">
          <div className="km-rise"><UpiQrCard directUpi={w.directUpi} amountPaise={w.totalPaise} currency={w.currency} locale={w.locale} orderNumber={w.orderNumber} /></div>
          <div className="space-y-5">
            <p className="text-2xl font-bold text-ink">Order {w.orderNumber} · {fmt(w.totalPaise)}</p>
            <p className="flex items-center gap-3 rounded-3xl bg-white p-5 text-lg text-ink ring-1 ring-line">
              {w.paid ? <Check className="size-7 text-lime-600" /> : <Loader2 className="size-7 animate-spin text-muted" />}
              {w.paid ? "Payment confirmed." : "Waiting for our crew to confirm your payment…"}
            </p>
            <p className="text-base text-muted">Your order is already with us. If anything goes wrong, show this order number at the counter — you won&apos;t be charged twice.</p>
            <BigButton onClick={props.onUpiDone} tone="primary">{w.paid ? "Continue" : "I've paid — show my order number"}</BigButton>
          </div>
        </div>
      </Shell>
    );
  }
  const options: Record<PayMethod, { icon: ReactNode; title: string; body: string }> = {
    counter: { icon: <Banknote className="size-10" />, title: "Pay at counter", body: t("payment", "counterNote") },
    upi: { icon: <Smartphone className="size-10" />, title: "Scan & pay with UPI", body: "Pay from any UPI app. Our crew confirms the payment." },
  };
  return (
    <Shell title={t("payment", "headline")} onBack={props.submitting ? undefined : props.onBack}>
      <p className="mb-6 text-3xl font-black text-ink tabular">To pay: {fmt(props.totalPaise)}</p>
      {props.preview ? <p className="mb-4 rounded-2xl bg-amber-50 p-4 font-semibold text-amber-900">Preview — payment and ordering are disabled.</p> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        {props.methods.map((m, i) => (
          <button key={m} type="button" disabled={!!props.submitting || props.preview} onClick={() => props.onPick(m)} className="flex min-h-48 flex-col items-start gap-3 rounded-3xl bg-white p-7 text-left shadow-sm ring-1 ring-line transition hover:-translate-y-1 hover:shadow-xl active:scale-[0.98] disabled:opacity-60 km-rise" style={{ animationDelay: `${i * 80}ms` }}>
            <span className="grid size-16 place-items-center rounded-2xl bg-lime-200 text-brand-800">{props.submitting === m ? <Loader2 className="size-9 animate-spin" /> : options[m].icon}</span>
            <span className="text-2xl font-black text-ink">{options[m].title}</span>
            <span className="text-base text-muted">{options[m].body}</span>
          </button>
        ))}
      </div>
      {props.submitting ? <p className="mt-6 flex items-center gap-2 text-lg font-semibold text-ink" role="status"><Loader2 className="size-5 animate-spin" /> Sending your order…</p> : null}
    </Shell>
  );
}

const STAGES = [
  { key: "received", label: "Received", statuses: ["pending_payment", "confirmed", "accepted"] },
  { key: "preparing", label: "Preparing", statuses: ["preparing"] },
  { key: "ready", label: "Ready", statuses: ["ready", "completed"] },
];

export function ConfirmationScreen({ chefRef, ...props }: {
  t: Texts;
  order: { orderNumber: string; token: string; totalPaise: number };
  status: { status: string; paymentStatus: string; paidPaise: number } | null;
  method: PayMethod | null;
  pickupText: string;
  showTracking: boolean;
  showMascot: boolean;
  chefRef: React.Ref<ChefHandle>;
  fmt: (p: number) => string;
  resetIn: number;
  onNew: () => void;
}) {
  const { t, order, fmt } = props;
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    if (!props.showTracking) return;
    let alive = true;
    void import("qrcode")
      .then(({ default: QRCode }) => QRCode.toDataURL(`${window.location.origin}/o/${order.token}`, { margin: 1, width: 240 }))
      .then((url) => alive && setQr(url))
      .catch(() => alive && setQr(null));
    return () => {
      alive = false;
    };
  }, [order.token, props.showTracking]);
  const paid = props.status?.paymentStatus === "paid";
  const stage = STAGES.findIndex((s) => s.statuses.includes(props.status?.status ?? "confirmed"));
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-5 px-6 py-6 text-center">
      {props.showMascot ? <KioskChef ref={chefRef} size={112} greeting="Thank you!" /> : <span className="grid size-24 place-items-center rounded-full bg-lime-300 text-brand-800 km-success"><Check className="size-14" /></span>}
      <h1 className="text-5xl font-black tracking-tight text-ink font-[family-name:var(--font-display)] km-title-in">{t("confirmation", "headline")}</h1>
      <div className="flex w-full flex-wrap items-stretch justify-center gap-4">
      <div className="w-full max-w-md rounded-[2rem] bg-white p-7 shadow-xl ring-1 ring-line km-success" style={{ animationDelay: "150ms" }}>
        <p className="text-sm font-bold tracking-widest text-muted uppercase">Your order number</p>
        <p className="mt-1 text-7xl font-black tracking-tighter text-ink tabular">{order.orderNumber}</p>
        <p className={cn("mt-4 inline-flex items-center gap-2 rounded-full px-4 py-2 text-base font-bold", paid ? "bg-lime-100 text-lime-800" : "bg-amber-50 text-amber-800")}>
          {paid ? <><Check className="size-5" /> Paid {fmt(props.status?.paidPaise ?? order.totalPaise)}</> : props.method === "upi" ? <><Clock className="size-5" /> UPI payment being confirmed</> : <><Banknote className="size-5" /> Pay {fmt(order.totalPaise)} at the counter</>}
        </p>
      </div>
      {qr ? (
        <div className="flex max-w-xs flex-col items-center justify-center gap-2 rounded-[2rem] bg-white p-5 text-center ring-1 ring-line km-success">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR code to track your order" className="size-28" />
          <span className="flex items-center gap-1.5 text-sm text-muted"><QrCode className="size-4 text-ink" />Track on your phone</span>
        </div>
      ) : null}
      </div>
      <ol className="flex w-full max-w-lg items-center" aria-label="Order progress">
        {STAGES.map((s, i) => (
          <li key={s.key} className="flex flex-1 items-center last:flex-none">
            <span className={cn("flex flex-col items-center gap-1 text-sm font-bold", i <= stage ? "text-brand-800" : "text-muted")}>
              <span className={cn("grid size-10 place-items-center rounded-full transition-colors", i <= stage ? "bg-brand-800 text-white" : "bg-white ring-1 ring-line")}>{i < stage || (i === stage && i === 2) ? <Check className="size-5" /> : i + 1}</span>
              {s.label}
            </span>
            {i < STAGES.length - 1 ? <span className={cn("mx-2 mb-6 h-1 flex-1 rounded-full", i < stage ? "bg-brand-800" : "bg-line")} /> : null}
          </li>
        ))}
      </ol>
      <p className="max-w-xl text-xl text-ink-secondary">{props.pickupText}</p>

      <BigButton onClick={props.onNew} tone="primary" className="max-w-md">
        <RotateCcw className="size-6" /> New order <span className="text-base font-semibold text-white/60">({props.resetIn}s)</span>
      </BigButton>
    </div>
  );
}

export function FailedScreen(props: { t: Texts; message: string | null; orderPlaced: boolean; onRetry: () => void; onOtherMethod: () => void; onBackToCart: () => void; busy: boolean }) {
  const { t } = props;
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-6 px-6 py-10 text-center">
      <span className="grid size-28 place-items-center rounded-full bg-rose-100 text-rose-600 km-shake"><TriangleAlert className="size-14" /></span>
      <h1 className="text-5xl font-black tracking-tight text-ink font-[family-name:var(--font-display)]">{t("failed", "headline")}</h1>
      <p className="max-w-xl text-xl text-ink-secondary">{props.message ? `${props.message} ` : ""}{t("failed", "message")}</p>
      <div className="grid w-full max-w-md gap-3">
        <BigButton onClick={props.onRetry} disabled={props.busy} tone="accent">{props.busy ? <Loader2 className="size-7 animate-spin" /> : <RotateCcw className="size-6" />} {props.orderPlaced ? "Check payment again" : "Try again"}</BigButton>
        <BigButton onClick={props.onOtherMethod} disabled={props.busy} tone="ghost">Choose another way to pay</BigButton>
        {!props.orderPlaced ? <BigButton onClick={props.onBackToCart} disabled={props.busy} tone="ghost">Back to my order</BigButton> : null}
      </div>
      <p className="flex items-center gap-2 text-base text-muted"><HandHelping className="size-5" /> {t("failed", "supportText")}</p>
    </div>
  );
}

export function MaintenanceScreen({ t, message, reopensAt, illustration }: { t: Texts; message: string | null; reopensAt: string | null; illustration: { url: string; type: "image" | "video" } | null }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-canvas px-8 text-center">
      {illustration ? (
        illustration.type === "video" ? <video src={illustration.url} autoPlay muted loop playsInline className="max-h-[45vh] rounded-3xl" /> : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={illustration.url} alt="" className="max-h-[45vh] w-auto km-float-slow" />
        )
      ) : (
        <span className="grid size-32 place-items-center rounded-full bg-amber-100 text-amber-700 km-float-slow"><Wrench className="size-16" /></span>
      )}
      <h1 className="text-6xl font-black tracking-tight text-ink font-[family-name:var(--font-display)] km-title-in">{t("maintenance", "headline")}</h1>
      <p className="max-w-2xl text-2xl text-ink-secondary">{message || t("maintenance", "message")}</p>
      {reopensAt ? <p className="rounded-full bg-white px-6 py-3 text-xl font-bold text-ink ring-1 ring-line">Back at {new Date(reopensAt).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}</p> : null}
    </div>
  );
}

export function StillThere({ seconds, onStay, onReset }: { seconds: number; onStay: () => void; onReset: () => void }) {
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/50 p-6 backdrop-blur-sm km-backdrop" role="alertdialog" aria-modal="true" aria-label="Are you still there?">
      <div className="w-full max-w-md rounded-[2rem] bg-white p-8 text-center shadow-2xl km-success">
        <p className="text-4xl font-black text-ink">Still there?</p>
        <p className="mt-2 text-lg text-muted">We&apos;ll clear this order in <span className="font-black text-ink tabular">{seconds}</span>s.</p>
        <div className="mt-6 grid gap-3">
          <BigButton onClick={onStay} tone="accent">I&apos;m still here</BigButton>
          <BigButton onClick={onReset} tone="ghost">Start over</BigButton>
        </div>
      </div>
    </div>
  );
}
