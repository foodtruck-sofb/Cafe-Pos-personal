"use client";

import { useMemo, useState } from "react";
import { Banknote, CreditCard, Smartphone, Trash2, Wallet } from "lucide-react";
import { Dialog } from "@/components/ui/client";
import { Button } from "@/components/ui/button";
import { formatMoney, parseMoney } from "@/lib/money";
import { newKey } from "@/lib/pos/offline-queue";
import { cn } from "@/lib/cn";
import { UpiQrCard, type DirectUpiDetails } from "./upi-qr-card";

export type PaymentDraft = {
  method: "cash" | "upi" | "card" | "wallet" | "other" | "marketplace";
  amountPaise: number;
  tenderedPaise?: number;
  reference?: string;
  idempotencyKey: string;
};

const METHODS = {
  cash: { label: "Cash", icon: Banknote },
  upi: { label: "UPI", icon: Smartphone },
  card: { label: "Card", icon: CreditCard },
  wallet: { label: "Wallet", icon: Wallet },
  other: { label: "Other", icon: Wallet },
  marketplace: { label: "Paid on platform", icon: Wallet },
} as const;

/**
 * Collects one or more payments for the order total.
 * Supports direct NPCI dynamic UPI QR generation directly to owner's personal or merchant VPA.
 */
export function CheckoutDialog({
  open,
  totalPaise,
  currency,
  locale,
  methods,
  offline,
  isMarketplace,
  submitting,
  orderNumber,
  directUpi,
  onClose,
  onConfirm,
}: {
  open: boolean;
  totalPaise: number;
  currency: string;
  locale: string;
  methods: string[];
  offline: boolean;
  isMarketplace: boolean;
  submitting: boolean;
  orderNumber?: string;
  directUpi?: DirectUpiDetails | null;
  onClose: () => void;
  onConfirm: (payments: PaymentDraft[]) => void;
}) {
  const [payments, setPayments] = useState<PaymentDraft[]>([]);
  const [tenderText, setTenderText] = useState("");
  const [refText, setRefText] = useState("");
  const [active, setActive] = useState<PaymentDraft["method"] | null>(null);
  const fmt = (p: number) => formatMoney(p, currency, locale);
  const paid = payments.reduce((a, p) => a + p.amountPaise, 0);
  const remaining = Math.max(0, totalPaise - paid);
  const change = payments.reduce((a, p) => a + Math.max(0, (p.tenderedPaise ?? p.amountPaise) - p.amountPaise), 0);
  const available = (isMarketplace ? ["marketplace", ...methods] : methods).filter((m) => m in METHODS && (!offline || m === "cash" || m === "upi")) as PaymentDraft["method"][];

  const quickCash = useMemo(() => {
    const r = remaining;
    const set = new Set([r, Math.ceil(r / 5000) * 5000, Math.ceil(r / 10000) * 10000, Math.ceil(r / 50000) * 50000, 200000]);
    return [...set].filter((x) => x >= r).sort((a, b) => a - b).slice(0, 5);
  }, [remaining]);

  const reset = () => {
    setPayments([]);
    setTenderText("");
    setRefText("");
    setActive(null);
  };

  const addPayment = (method: PaymentDraft["method"], amountPaise: number, tenderedPaise?: number, reference?: string) => {
    if (amountPaise <= 0) return;
    setPayments((p) => [...p, { method, amountPaise, tenderedPaise, reference: reference?.trim() || undefined, idempotencyKey: newKey("pay") }]);
    setTenderText("");
    setRefText("");
    setActive(null);
  };

  const tendered = parseMoney(tenderText);

  return (
    <Dialog
      open={open}
      onClose={() => {
        reset();
        onClose();
      }}
      title="Take payment"
      description={offline ? "Offline: cash or UPI only. The order syncs automatically when back online." : undefined}
      size="lg"
      footer={
        <div className="flex w-full flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
          <Button
            variant="secondary"
            size="lg"
            className="w-full sm:w-auto"
            disabled={submitting || payments.length > 0}
            onClick={() => onConfirm([])}
            title="Send to kitchen now and collect payment later from Recent orders"
          >
            Pay later
          </Button>
          <Button
            size="lg"
            className="w-full sm:w-auto"
            loading={submitting}
            disabled={remaining > 0}
            onClick={() => {
              onConfirm(payments);
            }}
          >
            {remaining > 0 ? `${fmt(remaining)} remaining` : change > 0 ? `Complete · change ${fmt(change)}` : "Complete order"}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex items-end justify-between rounded-2xl bg-gradient-to-r from-brand-900 via-brand-850 to-brand-800 p-4 text-white shadow-md ring-1 ring-white/10">
          <div>
            <p className="text-[11px] font-bold tracking-wider text-emerald-300 uppercase">Total Amount Due</p>
            <p className="tabular font-display text-3xl font-extrabold text-white tracking-tight">{fmt(totalPaise)}</p>
          </div>
          {paid > 0 ? (
            <div className="text-right text-xs">
              <p className="tabular text-brand-200">Paid: {fmt(paid)}</p>
              <p className="tabular font-bold text-amber-300 text-sm">Remaining: {fmt(remaining)}</p>
            </div>
          ) : null}
        </div>

        {payments.length ? (
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface overflow-hidden shadow-xs">
            {payments.map((p, i) => (
              <li key={p.idempotencyKey} className="flex items-center justify-between px-4 py-3 text-sm">
                <span className="flex items-center gap-2">
                  <span className="font-semibold text-ink">{METHODS[p.method].label}</span>
                  {p.reference ? <span className="text-xs text-muted font-mono">({p.reference})</span> : null}
                  {p.tenderedPaise && p.tenderedPaise > p.amountPaise ? (
                    <span className="text-xs text-muted">tendered {fmt(p.tenderedPaise)}</span>
                  ) : null}
                </span>
                <span className="flex items-center gap-3">
                  <span className="tabular font-bold text-emerald-700">{fmt(p.amountPaise)}</span>
                  <button
                    aria-label="Remove payment"
                    className="rounded-lg p-1.5 text-muted hover:bg-red-50 hover:text-red-600 transition-colors"
                    onClick={() => setPayments(payments.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        ) : null}

        {remaining > 0 ? (
          <>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {available.map((m) => {
                const Icon = METHODS[m].icon;
                const isChosen = active === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setActive(m)}
                    aria-pressed={isChosen}
                    className={cn(
                      "flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border text-sm font-semibold transition-all duration-150 ft-press",
                      isChosen
                        ? "border-emerald-600 bg-emerald-50 text-emerald-950 shadow-xs ring-2 ring-emerald-500/30"
                        : "border-line bg-surface text-ink hover:border-brand-300 hover:bg-canvas/60",
                    )}
                  >
                    <div
                      className={cn(
                        "grid size-9 place-items-center rounded-xl transition-colors",
                        isChosen ? "bg-emerald-600 text-white" : "bg-canvas text-muted",
                      )}
                    >
                      <Icon className="size-5" aria-hidden />
                    </div>
                    <span className="text-xs">{METHODS[m].label}</span>
                  </button>
                );
              })}
            </div>

            {active === "cash" ? (
              <div className="space-y-3 rounded-xl border border-line p-4">
                <p className="text-sm font-semibold">Cash received</p>
                <div className="flex flex-wrap gap-2">
                  {quickCash.map((v) => (
                    <Button key={v} variant="secondary" size="lg" onClick={() => addPayment("cash", remaining, v)}>
                      {v === remaining ? `Exact ${fmt(v)}` : fmt(v)}
                    </Button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    inputMode="decimal"
                    aria-label="Other amount received"
                    placeholder="Other amount"
                    value={tenderText}
                    onChange={(e) => setTenderText(e.target.value)}
                    className="h-11 sm:h-12 min-w-0 flex-1 rounded-xl border border-line px-3 text-base sm:text-lg focus:border-brand-500 focus:outline-none"
                  />
                  <Button
                    size="lg"
                    className="shrink-0"
                    disabled={!tendered || tendered <= 0}
                    onClick={() => tendered && addPayment("cash", Math.min(tendered, remaining), tendered)}
                  >
                    Add
                  </Button>
                </div>
                {tendered && tendered > remaining ? <p className="text-sm">Change due: <strong className="tabular">{fmt(tendered - remaining)}</strong></p> : null}
                {tendered && tendered < remaining ? <p className="text-sm text-muted">Part payment — the rest can be paid by another method.</p> : null}
              </div>
            ) : active === "upi" ? (
              <div className="space-y-4 rounded-xl border border-line p-4">
                {directUpi ? (
                  <UpiQrCard
                    directUpi={directUpi}
                    amountPaise={remaining}
                    currency={currency}
                    locale={locale}
                    orderNumber={orderNumber}
                  />
                ) : (
                  <div className="rounded-xl border border-dashed border-emerald-300 bg-emerald-50/60 p-4 text-xs text-emerald-950 space-y-2">
                    <div className="flex items-center gap-2 font-bold text-emerald-900 text-sm">
                      <Smartphone className="size-4 text-emerald-700" />
                      <span>Direct UPI QR Not Configured</span>
                    </div>
                    <p className="text-muted text-xs leading-relaxed">
                      Collect payments directly onto your personal or business device with 0% gateway commission. Add your UPI ID in{" "}
                      <a
                        href="/integrations"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-brand-700 underline hover:text-brand-800"
                      >
                        Admin → Integrations
                      </a>{" "}
                      to automatically display dynamic, scannable QR codes with exact order amounts here.
                    </p>
                  </div>
                )}

                <div className="space-y-2 pt-2 border-t border-line">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink">Staff Confirmation:</span>
                    <span className="text-muted text-[11px]">Verify amount on your UPI notification</span>
                  </div>
                  <input
                    aria-label="UPI reference (optional)"
                    placeholder="UPI Reference / UTR / Last 4 digits (optional)"
                    value={refText}
                    onChange={(e) => setRefText(e.target.value)}
                    className="h-11 w-full rounded-lg border border-line px-3 text-sm focus:border-brand-500 focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button size="lg" onClick={() => addPayment("upi", remaining, undefined, refText)}>
                      Received {fmt(remaining)}
                    </Button>
                    <PartialAmount onAdd={(amt) => addPayment("upi", Math.min(amt, remaining), undefined, refText)} />
                  </div>
                </div>
              </div>
            ) : active ? (
              <div className="space-y-3 rounded-xl border border-line p-4">
                <p className="text-sm font-semibold">
                  {METHODS[active].label} payment of {fmt(remaining)}
                </p>
                <p className="text-xs text-muted">
                  {active === "marketplace"
                    ? "The customer paid on the delivery platform. It will be matched against the platform settlement."
                    : "Confirm the payment succeeded on your UPI app / card terminal before completing."}
                </p>
                <input
                  aria-label="Reference (optional)"
                  placeholder="Reference (optional)"
                  value={refText}
                  onChange={(e) => setRefText(e.target.value)}
                  className="h-11 w-full rounded-lg border border-line px-3 text-sm focus:border-brand-500 focus:outline-none"
                />
                <div className="flex flex-wrap gap-2">
                  <Button size="lg" onClick={() => addPayment(active, remaining, undefined, refText)}>
                    Received {fmt(remaining)}
                  </Button>
                  <PartialAmount onAdd={(amt) => addPayment(active, Math.min(amt, remaining), undefined, refText)} />
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </Dialog>
  );
}

function PartialAmount({ onAdd }: { onAdd: (paise: number) => void }) {
  const [text, setText] = useState("");
  const v = parseMoney(text);
  return (
    <span className="flex gap-2">
      <input
        inputMode="decimal"
        aria-label="Partial amount"
        placeholder="Split amount"
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="h-12 w-32 rounded-lg border border-line px-3 focus:border-brand-500 focus:outline-none"
      />
      <Button variant="secondary" size="lg" disabled={!v || v <= 0} onClick={() => v && onAdd(v)}>
        Add part
      </Button>
    </span>
  );
}
