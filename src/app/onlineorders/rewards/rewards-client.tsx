"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Award, Check, Copy, Gift, LogOut, Search, Share2, ShoppingBag, Stamp } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { clearCustomerSession, readCustomerSession, saveCustomerSession } from "@/lib/customer-session";
import type { WebsiteConfig } from "@/lib/website-config";
import { joinRewardsAction, lookupRewardsPortalAction } from "./actions";

type PortalData = NonNullable<Awaited<ReturnType<typeof lookupRewardsPortalAction>>>;

export function RewardsClient({
  rewardsConfig,
  businessName,
  currency,
  locale,
  referralBonusPoints,
}: {
  rewardsConfig: WebsiteConfig["pages"]["rewards"];
  businessName: string;
  currency: string;
  locale: string;
  referralBonusPoints: number;
}) {
  const fmt = (p: number) => formatMoney(p, currency, locale);
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<PortalData | null>(null);
  const [searched, setSearched] = useState(false);
  const [joinName, setJoinName] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [sessionName, setSessionName] = useState<string | null>(null);

  useEffect(() => {
    Promise.resolve().then(async () => {
      const sess = readCustomerSession();
      if (!sess || sess.phone.trim().length < 7) return;
      setSessionName(sess.name);
      setPhone(sess.phone);
      setLoading(true);
      setSearched(true);
      try {
        const res = await lookupRewardsPortalAction(sess.phone.trim());
        setData(res);
      } finally {
        setLoading(false);
      }
    });
  }, []);

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phone.trim().length < 7) return;
    setLoading(true);
    setSearched(true);
    try {
      const res = await lookupRewardsPortalAction(phone.trim());
      setData(res);
      if (res) {
        saveCustomerSession({ name: res.firstName, phone: phone.trim() });
        setSessionName(res.firstName);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-10">
      {/* Phone Lookup Form */}
      <form onSubmit={search} className="rounded-3xl border border-line bg-surface p-6 shadow-sm">
        <label className="block text-sm font-bold text-ink">Enter your mobile number</label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            inputMode="tel"
            placeholder="e.g. 9876543210"
            className="h-12 flex-1 rounded-xl border border-line bg-canvas px-4 text-base font-medium text-ink focus:border-brand-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || phone.trim().length < 7}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-800 px-6 text-sm font-bold text-white hover:bg-brand-900 disabled:opacity-40"
          >
            <Search className="size-4" />
            <span>{loading ? "Checking…" : "Check My Rewards"}</span>
          </button>
        </div>
      </form>

      {searched && !loading && !data ? (
        <div className="rounded-3xl border border-amber-200 bg-amber-50 p-6 text-center space-y-4">
          <div>
            <p className="font-bold text-amber-950">No rewards profile found for that number yet.</p>
            <p className="mt-1 text-sm text-amber-800">
              Join free right now to get your personal referral code and start earning points!
            </p>
          </div>
          <div className="mx-auto flex max-w-md flex-col gap-2 sm:flex-row">
            <input
              value={joinName}
              onChange={(e) => setJoinName(e.target.value)}
              placeholder="Your Name"
              className="h-11 flex-1 rounded-xl border border-amber-300 bg-white px-3.5 text-sm text-stone-900"
            />
            <button
              type="button"
              disabled={joining || !joinName.trim()}
              onClick={async () => {
                setJoining(true);
                setJoinError(null);
                const r = await joinRewardsAction({ name: joinName.trim(), phone: phone.trim() });
                setJoining(false);
                if (r.ok) {
                  setData(r.data);
                  saveCustomerSession({ name: r.data.firstName, phone: phone.trim() });
                  setSessionName(r.data.firstName);
                } else setJoinError(r.error);
              }}
              className="h-11 rounded-xl bg-brand-800 px-5 text-xs font-bold text-white hover:bg-brand-900 disabled:opacity-40"
            >
              {joining ? "Creating…" : "Get My Referral Code"}
            </button>
          </div>
          {joinError ? <p className="text-xs font-semibold text-red-600">{joinError}</p> : null}
        </div>
      ) : null}

      {data ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2 font-semibold text-emerald-900">
              <span className="size-2 rounded-full bg-emerald-500" />
              Signed in as <span className="font-bold">{sessionName || data.firstName}</span> ({phone})
            </div>
            <button
              type="button"
              onClick={() => {
                clearCustomerSession();
                setSessionName(null);
                setData(null);
                setSearched(false);
                setPhone("");
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100"
            >
              <LogOut className="size-3" />
              Switch / Sign Out
            </button>
          </div>
          {/* Points & Punch Card */}
          <div className="grid gap-5 md:grid-cols-2">
            <div className="rounded-3xl border border-brand-200 bg-gradient-to-br from-brand-900 to-brand-800 p-6 text-white shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-200">Hi, {data.firstName}</span>
                <Award className="size-5 text-amber-300" />
              </div>
              <p className="mt-3 font-display text-4xl font-extrabold">{data.pointsBalance} pts</p>
              <p className="mt-1 text-sm text-brand-100">Worth {fmt(data.pointsValuePaise)} in order discounts</p>
              <Link href="/onlineorders/order" className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-brand-950">
                Redeem at Checkout →
              </Link>
            </div>

            <div className="rounded-3xl border border-line bg-surface p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-700">
                  <Stamp className="size-4" /> Punch Card ({data.punchProgress}/{data.punchTarget})
                </span>
                {data.completedCards > 0 ? (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    {data.completedCards}× Completed!
                  </span>
                ) : null}
              </div>
              <div className="mt-4 flex flex-wrap gap-2.5">
                {Array.from({ length: data.punchTarget }).map((_, idx) => {
                  const filled = idx < data.punchProgress;
                  return (
                    <div
                      key={idx}
                      className={
                        filled
                          ? "grid size-11 place-items-center rounded-2xl bg-emerald-600 text-white shadow-xs"
                          : "grid size-11 place-items-center rounded-2xl border-2 border-dashed border-line bg-canvas text-xs font-bold text-muted"
                      }
                    >
                      {filled ? <Check className="size-5" /> : idx + 1}
                    </div>
                  );
                })}
              </div>
              <p className="mt-3 text-xs text-muted">{rewardsConfig.punchCardRewardText}</p>
            </div>
          </div>

          {/* Active Meal Passes */}
          {data.passes.length > 0 ? (
            <div className="rounded-3xl border border-line bg-surface p-6 shadow-xs">
              <h2 className="font-display text-lg font-extrabold text-ink">Your Meal Passes</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {data.passes.map((pass) => (
                  <div key={pass.id} className="flex items-center justify-between rounded-2xl border border-brand-200 bg-brand-50/50 p-4">
                    <div>
                      <p className="font-bold text-ink">{pass.planName}</p>
                      <p className="text-xs text-muted">
                        Status: <span className="font-semibold capitalize">{pass.status.replace("_", " ")}</span>
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-display text-xl font-extrabold text-brand-800">
                        {pass.remainingMeals}/{pass.totalMeals}
                      </p>
                      <p className="text-[11px] text-muted">meals left</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Referral Share */}
          {data.referralCode ? (
            <div className="rounded-3xl border border-emerald-200 bg-emerald-50/60 p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800">
                    <Gift className="size-4" /> Refer & Earn +{referralBonusPoints} pts
                  </p>
                  <p className="mt-1 text-sm text-ink">
                    Your personal code: <strong className="font-mono text-brand-900">{data.referralCode}</strong>
                  </p>
                  <p className="mt-1 text-xs text-emerald-900">
                    Friends referred: <strong>{data.referralCount}</strong> · Referral points earned: <strong>+{data.referralPointsEarned} pts</strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(`Try ${businessName}! Use my referral code ${data.referralCode} when ordering at ${typeof window !== "undefined" ? window.location.origin : ""}/onlineorders/order?ref=${data.referralCode}`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <Share2 className="size-3.5" /> Share on WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(data.referralCode ?? "");
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2.5 text-xs font-bold text-emerald-900"
                  >
                    {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    <span>{copied ? "Copied" : "Copy Code"}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {/* Recent Orders */}
          {data.recentOrders.length > 0 ? (
            <div className="rounded-3xl border border-line bg-surface p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold text-ink">Recent Orders</h2>
                <Link href="/onlineorders/order" className="text-xs font-bold text-brand-700 hover:underline">
                  Order New →
                </Link>
              </div>
              <div className="mt-4 divide-y divide-line">
                {data.recentOrders.map((ord) => (
                  <div key={ord.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-bold text-ink">
                        #{ord.orderNumber} · {fmt(ord.totalPaise)}
                      </p>
                      <p className="text-xs text-muted">
                        {ord.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                      </p>
                    </div>
                    <Link
                      href="/onlineorders/order"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-canvas px-3.5 py-2 text-xs font-bold text-ink hover:bg-brand-50"
                    >
                      <ShoppingBag className="size-3.5" /> Order Again
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* How It Works */}
      {rewardsConfig.howItWorksSteps.length > 0 ? (
        <section>
          <h2 className="font-display text-xl font-extrabold text-ink">How Rewards Work</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {rewardsConfig.howItWorksSteps.map((st, i) => (
              <div key={st.id} className="rounded-2xl border border-line bg-surface p-5">
                <span className="grid size-8 place-items-center rounded-xl bg-brand-700 text-xs font-extrabold text-white">
                  {i + 1}
                </span>
                <h3 className="mt-3 font-display text-base font-bold text-ink">{st.title}</h3>
                <p className="mt-1 text-xs text-muted">{st.description}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
