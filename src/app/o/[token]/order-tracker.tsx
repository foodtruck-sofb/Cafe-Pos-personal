"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Award, Check, ChefHat, Clock, Copy, ExternalLink, PackageCheck, Share2, Star } from "lucide-react";
import type { PublicOrderStatus } from "@/server/services/public-ordering";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import { UpiQrCard } from "@/components/pos/upi-qr-card";
import { feedbackAction, orderStatusAction } from "../../q/[slug]/actions";

const STEPS = [
  { key: "pending_payment", label: "Pay at counter", icon: Clock },
  { key: "confirmed", label: "Order received", icon: Check },
  { key: "preparing", label: "Preparing", icon: ChefHat },
  { key: "ready", label: "Ready to collect", icon: PackageCheck },
];
const RANK: Record<string, number> = { pending_payment: 0, confirmed: 1, accepted: 1, preparing: 2, ready: 3, completed: 4 };

export function OrderTracker({ token, initial }: { token: string; initial: PublicOrderStatus }) {
  const [s, setS] = useState(initial);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [sent, setSent] = useState(false);
  const [submittedRating, setSubmittedRating] = useState(0);
  const [copiedRef, setCopiedRef] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (s.status === "completed" || s.status === "cancelled") return;
    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await orderStatusAction(token);
        if (next) setS(next);
      } catch {
        /* keep last known status */
      }
    };
    const t = setInterval(() => void poll(), 5000);
    const onVis = () => {
      if (document.visibilityState === "visible") void poll();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [token, s.status]);

  const rank = RANK[s.status] ?? 0;
  const fmt = (p: number) => formatMoney(p, s.currency, s.locale);

  return (
    <main className="mx-auto min-h-dvh max-w-md px-4 py-6 sm:py-8 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] ft-enter">
      {/* Brand & Order Number Hero Card */}
      <div className="rounded-3xl border border-line bg-gradient-to-b from-surface via-surface to-canvas p-6 text-center shadow-lg ring-1 ring-black/5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">
          <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
          {s.businessName}
        </span>
        <h1 className="mt-4 text-xs font-bold uppercase tracking-widest text-muted">
          {s.fulfillment === "delivery"
            ? "Your Delivery Order"
            : s.fulfillment === "dine_in"
              ? "Your Dine-In Order"
              : "Your Pickup Ticket"}
        </h1>
        <p className="mt-1 font-display text-7xl font-extrabold tracking-tight text-brand-950 sm:text-8xl">{s.orderNumber}</p>
        <p className="mt-2 text-xs text-muted">
          {s.fulfillment === "delivery"
            ? "Keep this screen open to track your delivery in real-time"
            : "Keep this screen open to track your meal in real-time"}
        </p>
      </div>

      {s.status === "cancelled" ? (
        <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-center text-sm font-semibold text-red-800">
          This order was cancelled. Please speak with the crew at the truck counter.
        </div>
      ) : (
        /* Progress Stepper */
        <div className="mt-8 rounded-3xl border border-line bg-surface p-6 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted">Preparation Progress</h2>
            <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-900">
              {s.fulfillment === "delivery" ? "Home Delivery" : s.fulfillment === "dine_in" ? "Dine-In" : "Self Pickup"}
            </span>
          </div>
          {s.fulfillment === "delivery" && s.deliveryAddress ? (
            <p className="mb-4 rounded-xl bg-canvas px-3 py-2 text-xs text-muted">
              Delivering to: <strong className="text-ink">{s.deliveryAddress}</strong>
            </p>
          ) : null}
          {s.scheduledFor ? (
            <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Scheduled for: <strong>{new Date(s.scheduledFor).toLocaleString()}</strong>
            </p>
          ) : null}
          <ol className="relative space-y-6" aria-label="Order progress">
            {STEPS.map((step, i) => {
              const done = rank > i || (rank === 4 && i <= 3);
              const current = rank === i;
              const Icon = step.icon;
              if (i === 0 && s.status !== "pending_payment" && s.paymentStatus !== "unpaid") return null;

              return (
                <li key={step.key} className="relative flex items-center gap-4" aria-current={current ? "step" : undefined}>
                  {/* Connecting Line */}
                  {i < STEPS.length - 1 && (
                    <div
                      className={cn(
                        "absolute left-5 top-10 h-6 w-0.5 -translate-x-1/2 transition-colors",
                        done ? "bg-emerald-500" : "bg-line",
                      )}
                    />
                  )}

                  <span
                    className={cn(
                      "relative z-10 grid size-10 shrink-0 place-items-center rounded-2xl transition-all duration-300 shadow-xs",
                      done
                        ? "bg-emerald-600 text-white shadow-emerald-600/30 ring-2 ring-emerald-500/30"
                        : current
                          ? "bg-accent-500 text-white shadow-accent-500/30 ring-4 ring-accent-500/20 animate-pulse"
                          : "border border-line bg-canvas text-muted",
                    )}
                  >
                    <Icon className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-base", current ? "font-bold text-ink" : done ? "font-semibold text-ink" : "text-muted")}>
                      {step.key === "pending_payment" && s.fulfillment === "delivery"
                        ? "Order Placed"
                        : step.key === "ready" && s.fulfillment === "delivery"
                          ? "Ready for Delivery"
                          : step.label}
                    </p>
                    {current && (
                      <p className="text-xs text-accent-600 font-medium">
                        {s.status === "ready"
                          ? s.fulfillment === "delivery"
                            ? "Packed & ready for delivery!"
                            : "Ready at counter for pickup!"
                          : "Currently in progress…"}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {s.status === "ready" ? (
        <div className="mt-6 flex items-center gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-50 p-4.5 text-emerald-950 shadow-md animate-bounce">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-600 text-white">
            <PackageCheck className="size-6" />
          </div>
          <div>
            <p className="font-bold text-base">Your order is ready!</p>
            <p className="text-xs text-emerald-800">
              {s.fulfillment === "delivery"
                ? "Your order is packed and ready for delivery!"
                : "Please collect it at the food truck service window."}
            </p>
          </div>
        </div>
      ) : null}

      {s.paymentStatus !== "paid" && s.status !== "cancelled" ? (
        <div className="mt-6 space-y-3">
          {s.directUpi ? (
            <UpiQrCard
              directUpi={s.directUpi}
              amountPaise={s.totalPaise - s.paidPaise}
              currency={s.currency}
              locale={s.locale}
              orderNumber={s.orderNumber}
            />
          ) : (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-center text-sm font-semibold text-amber-900 shadow-xs">
              {s.fulfillment === "delivery" ? "Amount to pay on delivery:" : "Amount to pay at the counter:"}{" "}
              <strong className="text-base">{fmt(s.totalPaise - s.paidPaise)}</strong>
            </div>
          )}
        </div>
      ) : null}

      {/* Items Summary Card */}
      <section className="mt-6 rounded-3xl border border-line bg-surface p-5 shadow-sm">
        <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted">Order Details</h2>
        <ul className="divide-y divide-line/60 text-sm">
          {s.items.map((i, idx) => (
            <li key={idx} className="py-2.5 flex justify-between items-baseline">
              <div>
                <span className="font-semibold text-ink">{i.quantity}× {i.name}</span>
                {i.modifiers.length ? <span className="block text-xs text-muted">+ {i.modifiers.join(", ")}</span> : null}
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex justify-between border-t border-line pt-3 font-bold text-ink">
          <span>Total Paid / Due</span>
          <span className="tabular font-display text-base text-brand-900">{fmt(s.totalPaise)}</span>
        </div>
      </section>

      {/* Customer Feedback */}
      {s.canGiveFeedback && !sent ? (
        <section className="mt-6 rounded-3xl border border-line bg-surface p-5 shadow-sm">
          <h2 className="text-sm font-bold text-ink">How was your meal?</h2>
          <p className="text-xs text-muted mb-3">Help our food truck crew serve you better</p>
          <div className="flex gap-2" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} star${n > 1 ? "s" : ""}`}
                onClick={() => setRating(n)}
                className="transition-transform hover:scale-110 active:scale-95 ft-press"
              >
                <Star className={cn("size-8 transition-colors", n <= rating ? "fill-accent-400 text-accent-500" : "text-line hover:text-accent-300")} />
              </button>
            ))}
          </div>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={500}
            placeholder="Tell us what you loved or how we can improve (optional)…"
            className="mt-3 w-full rounded-xl border border-line bg-canvas p-3 text-sm focus:border-brand-500 focus:bg-white focus:outline-none transition-colors"
            rows={3}
          />
          {error ? <p className="mt-1 text-xs text-red-600 font-semibold">{error}</p> : null}
          <button
            disabled={!rating}
            onClick={async () => {
              const r = await feedbackAction({ token, rating, comment });
              if (r.ok) {
                setSubmittedRating(rating);
                setSent(true);
              } else {
                setError(r.error);
              }
            }}
            className="mt-3 h-12 w-full rounded-2xl bg-brand-700 font-bold text-white shadow-md transition-all hover:bg-brand-800 disabled:opacity-40 disabled:cursor-not-allowed ft-press"
          >
            Submit Feedback
          </button>
        </section>
      ) : null}
      {sent ? (
        <div className="mt-6 space-y-3 rounded-2xl bg-emerald-50 p-4 text-center text-sm font-bold text-emerald-800 border border-emerald-200">
          <p>✨ Thank you for supporting {s.businessName}!</p>
          {submittedRating >= 4 && (s.googleReviewUrl || s.instagramHandle) ? (
            <div className="space-y-2 pt-1 text-xs font-normal text-emerald-900">
              <p>Loved your meal? Help others discover us:</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {s.googleReviewUrl ? (
                  <a
                    href={s.googleReviewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 font-bold text-white shadow-xs hover:bg-emerald-800"
                  >
                    <span>Post Google Review</span>
                    <ExternalLink className="size-3.5" />
                  </a>
                ) : null}
                {s.instagramHandle ? (
                  <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-white px-3 py-2 font-semibold text-emerald-800">
                    Tag {s.instagramHandle} on Instagram
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Loyalty & Viral WhatsApp Referral Card */}
      {(s.loyaltyPointsBalance !== null && s.loyaltyPointsBalance !== undefined) || s.referralCode ? (
        <section className="mt-6 rounded-3xl border border-brand-200 bg-gradient-to-br from-brand-50 to-surface p-5 shadow-sm">
          {s.loyaltyPointsEarned ? (
            <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-brand-700 px-3 py-1 text-xs font-bold text-white">
              <Award className="size-3.5" />
              <span>+{s.loyaltyPointsEarned} pts earned on this order!</span>
            </div>
          ) : null}
          {s.loyaltyPointsBalance !== null && s.loyaltyPointsBalance !== undefined ? (
            <p className="text-sm font-bold text-brand-950">
              Your Rewards Balance: <span className="text-brand-700">{s.loyaltyPointsBalance} pts</span>
            </p>
          ) : null}
          {s.referralCode ? (
            <div className="mt-3 space-y-2.5 border-t border-brand-200/70 pt-3">
              <p className="text-xs font-bold uppercase tracking-wider text-brand-800">
                Invite Friends · Earn +{s.referralBonusPoints ?? 50} pts
              </p>
              <p className="text-xs text-ink-secondary">
                Share your code <strong className="font-mono text-brand-900">{s.referralCode}</strong> with friends. When they order, you both earn bonus points!
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Try ${s.businessName}! Use my referral code ${s.referralCode} when ordering at ${typeof window !== "undefined" ? window.location.origin : ""}/onlineorders/order?ref=${s.referralCode}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
                >
                  <Share2 className="size-3.5" />
                  <span>Share on WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(s.referralCode ?? "");
                    setCopiedRef(true);
                    setTimeout(() => setCopiedRef(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-brand-300 bg-white px-3.5 py-2.5 text-xs font-bold text-brand-900 hover:bg-brand-50"
                >
                  <Copy className="size-3.5" />
                  <span>{copiedRef ? "Copied!" : s.referralCode}</span>
                </button>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      <div className="mt-6 flex items-center justify-center gap-4 text-xs font-semibold text-muted">
        <Link href="/onlineorders/order" className="hover:text-brand-800 underline underline-offset-4">Order More</Link>
        <span>·</span>
        <Link href="/onlineorders/rewards" className="hover:text-brand-800 underline underline-offset-4">My Rewards</Link>
        <span>·</span>
        <Link href="/onlineorders" className="hover:text-brand-800 underline underline-offset-4">Home</Link>
      </div>
    </main>
  );
}
