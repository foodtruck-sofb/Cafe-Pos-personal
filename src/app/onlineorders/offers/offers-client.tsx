"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy, Share2, Sparkles, Ticket } from "lucide-react";
import { formatMoney } from "@/lib/money";
import type { WebsiteConfig } from "@/lib/website-config";
import { requestMealPassAction } from "./actions";

export function OffersClient({
  offersConfig,
  coupons,
  plans,
  currency,
  locale,
}: {
  offersConfig: WebsiteConfig["pages"]["offers"];
  coupons: { id: string; code: string; name: string; kind: string; value: number; minOrderPaise: number; endsAt: Date | null }[];
  plans: { id: string; name: string; description: string | null; mealsCount: number; pricePaise: number; savingsText: string | null; badgeText: string | null }[];
  currency: string;
  locale: string;
}) {
  const fmt = (p: number) => formatMoney(p, currency, locale);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [custName, setCustName] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [passResult, setPassResult] = useState<string | null>(null);
  const [passError, setPassError] = useState<string | null>(null);

  const selectedPlan = plans.find((p) => p.id === selectedPlanId) ?? null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 space-y-12">
      {/* Coupons */}
      <section>
        <h2 className="font-display text-2xl font-extrabold text-ink">{offersConfig.couponsTitle}</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {coupons.map((c) => (
            <div key={c.id} className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 shadow-xs">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-500">
                  <Ticket className="size-3" /> {c.kind === "percent" ? `${c.value / 100}% OFF` : `${fmt(c.value)} OFF`}
                </span>
                <h3 className="mt-2.5 font-display text-lg font-extrabold text-ink">{c.name}</h3>
                <p className="mt-1 text-xs text-muted">
                  {c.minOrderPaise > 0 ? `Min order ${fmt(c.minOrderPaise)}` : "No minimum order"}
                  {c.endsAt ? ` · Valid till ${new Date(c.endsAt).toLocaleDateString(locale)}` : ""}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
                <span className="font-mono text-sm font-extrabold text-ink">{c.code}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(c.code);
                      setCopiedId(c.id);
                      setTimeout(() => setCopiedId(null), 2000);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs font-bold text-ink hover:opacity-80"
                  >
                    {copiedId === c.id ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    <span>{copiedId === c.id ? "Copied" : "Copy"}</span>
                  </button>
                  <Link href="/onlineorders/order" className="rounded-lg bg-brand-800 px-3 py-1.5 text-xs font-bold text-white hover:opacity-90">
                    Order
                  </Link>
                </div>
              </div>
            </div>
          ))}
          {coupons.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-surface p-6 text-sm text-muted sm:col-span-3">
              No active promo codes right now. Check out our{" "}
              <Link href="/onlineorders/rewards" className="font-bold text-brand-700 underline">
                Loyalty Rewards
              </Link>{" "}
              or{" "}
              <Link href="/onlineorders/order" className="font-bold text-brand-700 underline">
                explore the menu
              </Link>
              .
            </div>
          ) : null}
        </div>
      </section>

      {/* Prepaid Meal Passes (only shown when active passes exist) */}
      {plans.length > 0 ? (
      <section>
        <h2 className="font-display text-2xl font-extrabold text-ink">{offersConfig.passesTitle}</h2>
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => (
            <div key={plan.id} className="flex flex-col justify-between rounded-2xl border border-brand-200 bg-surface p-6 shadow-xs">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-800">
                  <Sparkles className="size-3" /> {plan.badgeText || `${plan.mealsCount} Meals`}
                </span>
                <h3 className="mt-3 font-display text-xl font-extrabold text-ink">{plan.name}</h3>
                {plan.description ? <p className="mt-1 text-sm text-muted">{plan.description}</p> : null}
                {plan.savingsText ? <p className="mt-2 text-xs font-bold text-emerald-700">{plan.savingsText}</p> : null}
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
                <div>
                  <p className="font-display text-2xl font-extrabold text-brand-900">{fmt(plan.pricePaise)}</p>
                  <p className="text-[11px] text-muted">{fmt(Math.round(plan.pricePaise / plan.mealsCount))} / meal</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlanId(plan.id);
                    setPassResult(null);
                    setPassError(null);
                  }}
                  className="rounded-xl bg-brand-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-brand-900"
                >
                  Reserve Pass
                </button>
              </div>
            </div>
          ))}
        </div>

        {selectedPlan ? (
          <div className="mt-6 rounded-2xl border border-brand-300 bg-brand-50/70 p-6">
            <h3 className="font-display text-lg font-extrabold text-brand-950">Reserve: {selectedPlan.name} ({fmt(selectedPlan.pricePaise)})</h3>
            <p className="mt-1 text-xs text-muted">Enter your details to reserve this pass. Pay at the counter or via UPI to activate your {selectedPlan.mealsCount} meals.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <input
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                placeholder="Your Name"
                className="h-11 rounded-xl border border-line bg-white px-3 text-sm"
              />
              <input
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
                placeholder="Mobile Number"
                inputMode="tel"
                className="h-11 rounded-xl border border-line bg-white px-3 text-sm"
              />
              <button
                type="button"
                disabled={submitting || !custName.trim() || custPhone.trim().length < 7}
                onClick={async () => {
                  setSubmitting(true);
                  setPassError(null);
                  const r = await requestMealPassAction({ planId: selectedPlan.id, customerName: custName, customerPhone: custPhone });
                  setSubmitting(false);
                  if (r.ok) {
                    setPassResult(`Reserved ${r.planName} (${r.totalMeals} meals)! Pay at the counter to activate.`);
                    setSelectedPlanId(null);
                  } else setPassError(r.error);
                }}
                className="h-11 rounded-xl bg-brand-800 px-4 text-sm font-bold text-white hover:bg-brand-900 disabled:opacity-40"
              >
                {submitting ? "Reserving…" : "Confirm Reservation"}
              </button>
            </div>
            {passError ? <p className="mt-2 text-xs font-semibold text-red-600">{passError}</p> : null}
          </div>
        ) : null}

        {passResult ? (
          <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-bold text-emerald-900">
            {passResult}
          </div>
        ) : null}
      </section>
      ) : null}

      {/* Referral Section */}
      <section className="rounded-3xl bg-gradient-to-r from-brand-900 to-emerald-800 p-8 text-white shadow-lg">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div className="max-w-xl space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-xs font-bold text-emerald-200">
              <Share2 className="size-3.5" /> +{offersConfig.referralBonusPoints} Bonus Points
            </span>
            <h2 className="font-display text-2xl font-extrabold">{offersConfig.referralTitle}</h2>
            <p className="text-sm text-brand-100">{offersConfig.referralBody}</p>
          </div>
          <Link href="/onlineorders/rewards" className="shrink-0 rounded-2xl bg-white px-6 py-3.5 text-sm font-extrabold text-brand-950 hover:bg-brand-50">
            Get My Referral Code →
          </Link>
        </div>
      </section>
    </div>
  );
}
