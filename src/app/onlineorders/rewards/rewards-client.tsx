"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  Cake,
  Check,
  Copy,
  ExternalLink,
  Gift,
  Heart,
  LifeBuoy,
  Lock,
  LogIn,
  LogOut,
  Plus,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Stamp,
  Star,
  Trash2,
  UserCog,
  UserPlus,
} from "lucide-react";
import { formatMoney } from "@/lib/money";
import { clearCustomerSession, saveCustomerSession } from "@/lib/customer-session";
import type { WebsiteConfig } from "@/lib/website-config";
import type { SpecialOccasion } from "@/server/db/schema/people";
import { useWebCart } from "@/components/site/cart-context";
import { HelpTicketModal } from "@/components/site/help-ticket-modal";
import { OrderReceiptModal, type ReceiptOrderData } from "@/components/site/order-receipt-modal";
import { PushPreferencesCard } from "@/components/site/pwa-install-and-push";
import {
  changeCustomerPasswordAction,
  getAuthenticatedPortalAction,
  loginCustomerAction,
  logoutCustomerAction,
  registerCustomerAction,
  submitOrderReviewAction,
  updateCustomerCelebrationsAction,
  updateCustomerProfileAction,
} from "./actions";

type PortalData = NonNullable<Awaited<ReturnType<typeof getAuthenticatedPortalAction>>["portal"]>;

const ORDER_STATUS_META: Record<string, { label: string; badgeClass: string }> = {
  pending_payment: { label: "Awaiting Payment", badgeClass: "bg-amber-100 text-amber-800 border-amber-200" },
  open: { label: "Order Placed", badgeClass: "bg-amber-100 text-amber-800 border-amber-200" },
  confirmed: { label: "Confirmed", badgeClass: "bg-sky-100 text-sky-800 border-sky-200" },
  accepted: { label: "Confirmed", badgeClass: "bg-sky-100 text-sky-800 border-sky-200" },
  preparing: { label: "Preparing", badgeClass: "bg-orange-100 text-orange-800 border-orange-200" },
  ready: { label: "Ready", badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  completed: { label: "Completed", badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  cancelled: { label: "Cancelled", badgeClass: "bg-red-100 text-red-700 border-red-200" },
};

function isOrderActive(status: string): boolean {
  return status !== "completed" && status !== "cancelled";
}

export function RewardsClient({
  rewardsConfig,
  businessName,
  currency,
  locale,
  referralBonusPoints,
  themePrimary = "#F36A18",
  themeIsLight = true,
}: {
  rewardsConfig: WebsiteConfig["pages"]["rewards"];
  businessName: string;
  currency: string;
  locale: string;
  referralBonusPoints: number;
  themePrimary?: string;
  themeIsLight?: boolean;
}) {
  const cart = useWebCart();
  const fmt = (p: number) => formatMoney(p, currency, locale);

  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [data, setData] = useState<PortalData | null>(null);
  const [sessionName, setSessionName] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [helpOrderNum, setHelpOrderNum] = useState<string | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<ReceiptOrderData | null>(null);
  const [accountTab, setAccountTab] = useState<"orders" | "rewards" | "occasions" | "profile">("rewards");

  const cardSurface = themeIsLight
    ? "border-stone-200 bg-white text-stone-900"
    : "border-white/10 bg-[#1B1917] text-[#F2E8D8]";
  const subSurface = themeIsLight
    ? "border-stone-200 bg-stone-50 text-stone-700"
    : "border-white/10 bg-[#121110] text-[#F2E8D8]/85";
  const mutedCls = themeIsLight ? "text-stone-500" : "text-[#F2E8D8]/60";
  const inputThemeCls = themeIsLight
    ? "border-stone-200 bg-stone-50 text-stone-900 placeholder:text-stone-400"
    : "border-white/15 bg-[#121110] text-[#F2E8D8] placeholder:text-[#F2E8D8]/40";

  const [birthday, setBirthday] = useState("");
  const [anniversary, setAnniversary] = useState("");
  const [specialOccasions, setSpecialOccasions] = useState<SpecialOccasion[]>([]);
  const [marketingConsent, setMarketingConsent] = useState(true);
  const [newOccLabel, setNewOccLabel] = useState("Wife's Birthday");
  const [newOccDate, setNewOccDate] = useState("");
  const [newOccNote, setNewOccNote] = useState("");
  const [savingCelebrations, setSavingCelebrations] = useState(false);
  const [celebrationsMsg, setCelebrationsMsg] = useState<string | null>(null);
  const [celebrationsErr, setCelebrationsErr] = useState<string | null>(null);

  const [profileName, setProfileName] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<string | null>(null);
  const [passwordErr, setPasswordErr] = useState<string | null>(null);

  const hydrateCelebrations = (portal: PortalData | null) => {
    if (!portal) return;
    setBirthday(portal.birthday ?? "");
    setAnniversary(portal.anniversary ?? "");
    setSpecialOccasions(portal.specialOccasions ?? []);
    setMarketingConsent(Boolean(portal.marketingConsent));
    setProfileName(portal.fullName ?? "");
    setProfileEmail(portal.email ?? "");
  };

  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      try {
        const res = await getAuthenticatedPortalAction();
        if (!active) return;
        if (res.authenticated && res.portal) {
          setData(res.portal);
          hydrateCelebrations(res.portal);
          setSessionName(res.name);
          setPhone(res.phone);
          saveCustomerSession({ name: res.name, phone: res.phone });
        }
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      const res = await loginCustomerAction({ phone: phone.trim(), password });
      if (!res.ok) {
        setAuthError(res.error);
        return;
      }
      setData(res.data.portal);
      hydrateCelebrations(res.data.portal);
      setSessionName(res.data.name);
      saveCustomerSession({ name: res.data.name, phone: res.data.phone });
      setPassword("");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      const res = await registerCustomerAction({
        name: name.trim(),
        phone: phone.trim(),
        password,
        email: email.trim() || undefined,
        birthday: birthday || undefined,
        anniversary: anniversary || undefined,
        marketingConsent,
      });
      if (!res.ok) {
        setAuthError(res.error);
        return;
      }
      setData(res.data.portal);
      hydrateCelebrations(res.data.portal);
      setSessionName(res.data.name);
      saveCustomerSession({ name: res.data.name, phone: res.data.phone });
      setPassword("");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveCelebrations = async (nextOccasions = specialOccasions) => {
    setSavingCelebrations(true);
    setCelebrationsMsg(null);
    setCelebrationsErr(null);
    try {
      const res = await updateCustomerCelebrationsAction({
        birthday: birthday || null,
        anniversary: anniversary || null,
        specialOccasions: nextOccasions,
        marketingConsent,
      });
      if (!res.ok) {
        setCelebrationsErr(res.error);
        return;
      }
      if (res.data) {
        setData(res.data);
        hydrateCelebrations(res.data);
      }
      setCelebrationsMsg("Special days saved! We'll send you personalized offers & surprise menu ideas.");
    } finally {
      setSavingCelebrations(false);
    }
  };

  const handleSignOut = async () => {
    await logoutCustomerAction();
    clearCustomerSession();
    setData(null);
    setSessionName(null);
    setPhone("");
    setPassword("");
  };

  const handleReorder = (ord: PortalData["recentOrders"][number]) => {
    if (!cart || ord.items.length === 0) return;
    for (const item of ord.items) {
      for (let q = 0; q < item.quantity; q += 1) {
        cart.addItem({
          productId: item.productId,
          variantId: item.variantId,
          name: item.name,
          variantName: item.variantName || "Regular",
          unitPricePaise: item.unitPricePaise,
          modifierOptionIds: item.modifierOptionIds,
          modifierNames: [],
        });
      }
    }
    cart.openDrawer();
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-10">
      {loading ? (
        <div className="rounded-3xl border border-line bg-surface p-8 text-center text-sm font-medium text-muted shadow-sm">
          Loading your account…
        </div>
      ) : !data ? (
        <div className="rounded-3xl border border-line bg-surface p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-700">
                <ShieldCheck className="size-4" /> Protected Customer Account
              </span>
              <h2 className="mt-1 font-display text-xl font-extrabold text-ink">
                {authTab === "login" ? "Sign in to your account" : "Create your customer account"}
              </h2>
              <p className="text-xs text-muted">
                Your order history, live tracking, loyalty points, and punch cards are private to your signed-in account.
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-line bg-canvas p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthTab("login");
                  setAuthError(null);
                }}
                className={
                  authTab === "login"
                    ? "inline-flex items-center gap-1.5 rounded-lg bg-brand-800 px-3.5 py-2 text-xs font-bold text-white shadow-xs"
                    : "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold text-muted hover:text-ink"
                }
              >
                <LogIn className="size-3.5" /> Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab("register");
                  setAuthError(null);
                }}
                className={
                  authTab === "register"
                    ? "inline-flex items-center gap-1.5 rounded-lg bg-brand-800 px-3.5 py-2 text-xs font-bold text-white shadow-xs"
                    : "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold text-muted hover:text-ink"
                }
              >
                <UserPlus className="size-3.5" /> Create Account
              </button>
            </div>
          </div>

          {authTab === "login" ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-ink">Mobile Number</label>
                  <input
                    name="customerPhone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    inputMode="tel"
                    required
                    placeholder="e.g. 9876543210"
                    className="mt-1 h-11 w-full rounded-xl border border-line bg-canvas px-3.5 text-sm font-medium text-ink focus:border-brand-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink">Password</label>
                  <input
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder="Enter your password"
                    className="mt-1 h-11 w-full rounded-xl border border-line bg-canvas px-3.5 text-sm font-medium text-ink focus:border-brand-500 focus:outline-none"
                  />
                </div>
              </div>
              {authError ? <p className="text-xs font-semibold text-red-600">{authError}</p> : null}
              <button
                type="submit"
                disabled={submitting || phone.trim().length < 7 || !password}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-800 px-6 text-sm font-bold text-white hover:bg-brand-900 disabled:opacity-40"
              >
                <Lock className="size-4" />
                <span>{submitting ? "Signing in…" : "Sign In"}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-ink">Full Name *</label>
                  <input
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    placeholder="e.g. Syed Omer"
                    className="mt-1 h-11 w-full rounded-xl border border-line bg-canvas px-3.5 text-sm font-medium text-ink focus:border-brand-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink">Mobile Number *</label>
                  <input
                    name="customerPhone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    inputMode="tel"
                    required
                    placeholder="e.g. 9876543210"
                    className="mt-1 h-11 w-full rounded-xl border border-line bg-canvas px-3.5 text-sm font-medium text-ink focus:border-brand-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink">Email (optional)</label>
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1 h-11 w-full rounded-xl border border-line bg-canvas px-3.5 text-sm font-medium text-ink focus:border-brand-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink">Create Password * (min 6 chars)</label>
                  <input
                    name="newPassword"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder="At least 6 characters"
                    className="mt-1 h-11 w-full rounded-xl border border-line bg-canvas px-3.5 text-sm font-medium text-ink focus:border-brand-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink">Birthday (optional — for birthday treats)</label>
                  <input
                    name="birthday"
                    type="date"
                    value={birthday}
                    onChange={(e) => setBirthday(e.target.value)}
                    className="mt-1 h-11 w-full rounded-xl border border-line bg-canvas px-3.5 text-sm font-medium text-ink focus:border-brand-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink">Anniversary (optional — for special offers)</label>
                  <input
                    name="anniversary"
                    type="date"
                    value={anniversary}
                    onChange={(e) => setAnniversary(e.target.value)}
                    className="mt-1 h-11 w-full rounded-xl border border-line bg-canvas px-3.5 text-sm font-medium text-ink focus:border-brand-500 focus:outline-none"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={marketingConsent}
                  onChange={(e) => setMarketingConsent(e.target.checked)}
                  className="size-4 rounded accent-orange-500"
                />
                <span>Send me exclusive birthday, anniversary &amp; surprise celebration offers</span>
              </label>
              {authError ? <p className="text-xs font-semibold text-red-600">{authError}</p> : null}
              <button
                type="submit"
                disabled={submitting || name.trim().length < 2 || phone.trim().length < 7 || password.length < 6}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-800 px-6 text-sm font-bold text-white hover:bg-brand-900 disabled:opacity-40"
              >
                <UserPlus className="size-4" />
                <span>{submitting ? "Creating Account…" : "Create Account"}</span>
              </button>
            </form>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Swiggy-style Account Header Card */}
          <div className={`rounded-3xl border p-5 sm:p-6 shadow-xs ${cardSurface}`}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full bg-emerald-500" />
                  <h2 className="font-display text-xl font-extrabold">{sessionName || data.fullName}</h2>
                </div>
                <p className={`mt-0.5 text-xs ${mutedCls}`}>
                  {data.phone}
                  {data.email ? ` · ${data.email}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHelpOrderNum("")}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition hover:opacity-85"
                  style={{ borderColor: themePrimary, color: themePrimary }}
                >
                  <LifeBuoy className="size-3.5" /> Help
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className={`inline-flex items-center gap-1 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${subSurface}`}
                >
                  <LogOut className="size-3.5" /> Sign Out
                </button>
              </div>
            </div>

            {/* Segmented Account Tabs */}
            <div className={`mt-5 flex flex-wrap gap-1.5 rounded-2xl border p-1.5 ${subSurface}`}>
              {[
                { id: "rewards", label: `Rewards & Punch (${data.pointsBalance} pts)` },
                { id: "orders", label: `My Orders (${data.recentOrders.length})` },
                { id: "occasions", label: "Special Days" },
                { id: "profile", label: "Profile & Security" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAccountTab(t.id as typeof accountTab)}
                  className={`flex-1 min-w-[120px] rounded-xl px-3 py-2 text-xs font-extrabold transition ${
                    accountTab === t.id ? "text-white shadow-xs" : mutedCls
                  }`}
                  style={accountTab === t.id ? { backgroundColor: themePrimary } : undefined}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {accountTab === "rewards" ? (
          <>
          {/* Points & Punch Card */}
          <div className="grid gap-5 md:grid-cols-2">
            <div className="rounded-3xl border border-brand-200 bg-gradient-to-br from-brand-900 to-brand-800 p-6 text-white shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-200">Hi, {data.firstName}</span>
                <Award className="size-5 text-amber-300" />
              </div>
              <p className="mt-3 font-display text-4xl font-extrabold">{data.pointsBalance} pts</p>
              <p className="mt-1 text-sm text-brand-100">Worth {fmt(data.pointsValuePaise)} in order discounts</p>
              {rewardsConfig.loyaltyShortInfo ? (
                <p className="mt-2 rounded-xl bg-white/10 px-3 py-2 text-[11px] text-brand-50">
                  {rewardsConfig.loyaltyShortInfo}
                </p>
              ) : null}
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
              <p className="mt-3 text-xs text-muted">
                {data.customPunchReward ? `Your special reward: ${data.customPunchReward.label}` : rewardsConfig.punchCardRewardText}
              </p>
              {data.awardedPunchRewards && data.awardedPunchRewards.length > 0 ? (
                <div className="mt-3 space-y-1.5 border-t border-line pt-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                    Your Unlocked Punch Rewards
                  </p>
                  {data.awardedPunchRewards.map((aw) => (
                    <div key={aw.cardNumber} className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs border border-emerald-200">
                      <span className="font-bold text-emerald-950">
                        <Gift className="size-3.5 inline mr-1 text-orange-600" />
                        Card #{aw.cardNumber}: {aw.label}
                      </span>
                      {aw.couponCode ? (
                        <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-brand-800 border border-emerald-200">
                          {aw.couponCode}
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}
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

          {/* Special Days & Surprise Celebrations */}
          </>
          ) : null}

          {accountTab === "occasions" ? (
          <div className={`rounded-3xl border p-6 shadow-xs space-y-4 ${cardSurface}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-orange-700">
                  <Sparkles className="size-4" /> Special Days &amp; Surprise Celebrations (Optional)
                </p>
                <h2 className="mt-1 font-display text-lg font-extrabold text-ink">
                  Birthdays, Anniversaries &amp; Loved Ones
                </h2>
                <p className="text-xs text-muted">
                  Save your special dates — whether it&apos;s your birthday, anniversary, or surprising your wife/family — so we can send exclusive offers and curated celebration menus.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-line bg-white p-3.5">
                <label className="flex items-center gap-1.5 text-xs font-bold text-ink">
                  <Cake className="size-3.5 text-orange-600" /> Your Birthday
                </label>
                <input
                  type="date"
                  value={birthday}
                  onChange={(e) => setBirthday(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-line bg-canvas px-3 text-xs font-medium text-ink"
                />
              </div>
              <div className="rounded-2xl border border-line bg-white p-3.5">
                <label className="flex items-center gap-1.5 text-xs font-bold text-ink">
                  <Heart className="size-3.5 text-rose-600" /> Anniversary
                </label>
                <input
                  type="date"
                  value={anniversary}
                  onChange={(e) => setAnniversary(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-line bg-canvas px-3 text-xs font-medium text-ink"
                />
              </div>
            </div>

            {/* Additional Special Occasions */}
            <div className="rounded-2xl border border-line bg-white p-4 space-y-3">
              <p className="text-xs font-bold text-ink">Add Another Special Occasion (Wife&apos;s Birthday, Family Celebration, etc.)</p>
              <div className="flex flex-wrap gap-1.5">
                {["Wife's Birthday", "Husband's Birthday", "Parents' Anniversary", "Kids' Birthday", "Surprise Dinner"].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setNewOccLabel(preset)}
                    className={
                      newOccLabel === preset
                        ? "rounded-full bg-brand-800 px-2.5 py-1 text-[11px] font-bold text-white"
                        : "rounded-full border border-line bg-canvas px-2.5 py-1 text-[11px] font-semibold text-muted hover:text-ink"
                    }
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  value={newOccLabel}
                  onChange={(e) => setNewOccLabel(e.target.value)}
                  placeholder="Occasion (e.g. Wife's Birthday)"
                  className="h-10 rounded-xl border border-line bg-canvas px-3 text-xs text-ink"
                />
                <input
                  type="date"
                  value={newOccDate}
                  onChange={(e) => setNewOccDate(e.target.value)}
                  className="h-10 rounded-xl border border-line bg-canvas px-3 text-xs text-ink"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newOccNote}
                    onChange={(e) => setNewOccNote(e.target.value)}
                    placeholder="Note (e.g. Loves Malai Tikka)"
                    className="h-10 flex-1 rounded-xl border border-line bg-canvas px-3 text-xs text-ink"
                  />
                  <button
                    type="button"
                    disabled={!newOccLabel.trim() || !newOccDate}
                    onClick={() => {
                      const next: SpecialOccasion[] = [
                        ...specialOccasions,
                        {
                          id: crypto.randomUUID(),
                          occasion: newOccLabel.trim(),
                          date: newOccDate,
                          ...(newOccNote.trim() ? { note: newOccNote.trim() } : {}),
                        },
                      ];
                      setSpecialOccasions(next);
                      setNewOccDate("");
                      setNewOccNote("");
                    }}
                    className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-brand-800 px-3 text-xs font-bold text-white disabled:opacity-40"
                  >
                    <Plus className="size-3.5" /> Add
                  </button>
                </div>
              </div>

              {specialOccasions.length > 0 ? (
                <div className="divide-y divide-line rounded-xl border border-line bg-canvas/50">
                  {specialOccasions.map((occ) => (
                    <div key={occ.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      <div>
                        <span className="font-bold text-ink">{occ.occasion}</span>
                        <span className="ml-2 text-muted">{occ.date}</span>
                        {occ.note ? <span className="ml-2 italic text-muted">· {occ.note}</span> : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => setSpecialOccasions((prev) => prev.filter((x) => x.id !== occ.id))}
                        aria-label={`Remove ${occ.occasion}`}
                        className="rounded-lg p-1 text-muted hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  checked={marketingConsent}
                  onChange={(e) => setMarketingConsent(e.target.checked)}
                  className="size-4 rounded accent-orange-500"
                />
                <span>Send me special occasion offers &amp; custom celebration menus</span>
              </label>
              <button
                type="button"
                disabled={savingCelebrations}
                onClick={() => handleSaveCelebrations()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-800 px-5 text-xs font-bold text-white shadow-xs hover:bg-brand-900 disabled:opacity-40"
              >
                {savingCelebrations ? "Saving…" : "Save Special Days"}
              </button>
            </div>
            {celebrationsMsg ? <p className="text-xs font-semibold text-emerald-700">{celebrationsMsg}</p> : null}
            {celebrationsErr ? <p className="text-xs font-semibold text-red-600">{celebrationsErr}</p> : null}
          </div>
          ) : null}

          {/* Account Details & Password */}
          {accountTab === "profile" ? (
          <div className="grid gap-5 md:grid-cols-2">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingProfile(true);
                setProfileMsg(null);
                setProfileErr(null);
                try {
                  const res = await updateCustomerProfileAction({
                    name: profileName.trim(),
                    email: profileEmail.trim() || null,
                  });
                  if (!res.ok) {
                    setProfileErr(res.error);
                    return;
                  }
                  if (res.data) {
                    setData(res.data);
                    hydrateCelebrations(res.data);
                    setSessionName(res.data.fullName);
                    saveCustomerSession({ name: res.data.fullName, phone: res.data.phone });
                  }
                  setProfileMsg("Profile details updated!");
                } finally {
                  setSavingProfile(false);
                }
              }}
              className="rounded-3xl border border-line bg-surface p-6 shadow-xs space-y-3"
            >
              <div className="flex items-center gap-2">
                <UserCog className="size-4 text-brand-700" />
                <h2 className="font-display text-base font-extrabold text-ink">Profile Details</h2>
              </div>
              <div>
                <label className="block text-xs font-bold text-ink">Full Name *</label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className={`mt-1 h-10 w-full rounded-xl border px-3 text-xs font-medium ${inputThemeCls}`}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-ink">Mobile Number</label>
                <input
                  type="tel"
                  value={data.phone}
                  disabled
                  className="mt-1 h-10 w-full rounded-xl border border-line bg-canvas/60 px-3 text-xs font-medium text-muted"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-ink">Email (optional)</label>
                <input
                  type="email"
                  value={profileEmail}
                  onChange={(e) => setProfileEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1 h-10 w-full rounded-xl border border-line bg-canvas px-3 text-xs font-medium text-ink"
                />
              </div>
              {profileMsg ? <p className="text-xs font-semibold text-emerald-700">{profileMsg}</p> : null}
              {profileErr ? <p className="text-xs font-semibold text-red-600">{profileErr}</p> : null}
              <button
                type="submit"
                disabled={savingProfile || profileName.trim().length < 2}
                className="inline-flex h-10 items-center justify-center rounded-xl bg-brand-800 px-5 text-xs font-bold text-white hover:bg-brand-900 disabled:opacity-40"
              >
                {savingProfile ? "Saving…" : "Save Details"}
              </button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPasswordMsg(null);
                setPasswordErr(null);
                if (newPassword.length < 6) {
                  setPasswordErr("New password must be at least 6 characters.");
                  return;
                }
                if (newPassword !== confirmPassword) {
                  setPasswordErr("New passwords do not match.");
                  return;
                }
                setSavingPassword(true);
                try {
                  const res = await changeCustomerPasswordAction({ currentPassword, newPassword });
                  if (!res.ok) {
                    setPasswordErr(res.error);
                    return;
                  }
                  setCurrentPassword("");
                  setNewPassword("");
                  setConfirmPassword("");
                  setPasswordMsg("Password updated successfully!");
                } finally {
                  setSavingPassword(false);
                }
              }}
              className="rounded-3xl border border-line bg-surface p-6 shadow-xs space-y-3"
            >
              <div className="flex items-center gap-2">
                <Lock className="size-4 text-brand-700" />
                <h2 className="font-display text-base font-extrabold text-ink">Update Password</h2>
              </div>
              <div>
                <label className="block text-xs font-bold text-ink">Current Password *</label>
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-line bg-canvas px-3 text-xs font-medium text-ink"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-ink">New Password * (min 6 chars)</label>
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-line bg-canvas px-3 text-xs font-medium text-ink"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-ink">Confirm New Password *</label>
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-line bg-canvas px-3 text-xs font-medium text-ink"
                />
              </div>
              {passwordMsg ? <p className="text-xs font-semibold text-emerald-700">{passwordMsg}</p> : null}
              {passwordErr ? <p className="text-xs font-semibold text-red-600">{passwordErr}</p> : null}
              <button
                type="submit"
                disabled={savingPassword || !currentPassword || newPassword.length < 6}
                className="inline-flex h-10 items-center justify-center rounded-xl bg-brand-800 px-5 text-xs font-bold text-white hover:bg-brand-900 disabled:opacity-40"
              >
                {savingPassword ? "Updating…" : "Update Password"}
              </button>
            </form>
            <div className="md:col-span-2">
              <PushPreferencesCard primaryColor={themePrimary} />
            </div>
          </div>
          ) : null}

          {/* Order History with Status, Live Tracking & Working Reorder */}
          {accountTab === "orders" ? (
          <div className={`rounded-3xl border p-6 shadow-xs ${cardSurface}`}>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold text-ink">Your Orders</h2>
              <Link href="/onlineorders/order" className="text-xs font-bold text-brand-700 hover:underline">
                Order New →
              </Link>
            </div>
            {data.recentOrders.length === 0 ? (
              <p className="mt-4 text-sm text-muted">You haven&apos;t placed any orders yet.</p>
            ) : (
              <div className="mt-4 divide-y divide-line">
                {data.recentOrders.map((ord) => {
                  const meta = ORDER_STATUS_META[ord.status] ?? {
                    label: ord.status.replace(/_/g, " "),
                    badgeClass: "bg-stone-100 text-stone-700 border-stone-200",
                  };
                  const active = isOrderActive(ord.status);
                  return (
                    <div key={ord.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-ink">
                            #{ord.orderNumber} · {fmt(ord.totalPaise)}
                          </span>
                          <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                          <span className="rounded-full bg-canvas px-2 py-0.5 text-[11px] font-semibold capitalize text-muted">
                            {ord.fulfillment}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {ord.items.map((item, idx) => (
                            <button
                              key={`${ord.id}-${item.variantId}-${idx}`}
                              type="button"
                              disabled={!cart}
                              onClick={() => {
                                if (!cart) return;
                                cart.addItem({
                                  productId: item.productId,
                                  variantId: item.variantId,
                                  name: item.name,
                                  variantName: item.variantName || "Regular",
                                  unitPricePaise: item.unitPricePaise,
                                  modifierOptionIds: item.modifierOptionIds,
                                  modifierNames: [],
                                });
                                cart.openDrawer();
                              }}
                              title="1-tap add this item to cart"
                              className="inline-flex items-center gap-1 rounded-lg border border-line bg-canvas/70 px-2 py-1 text-[11px] font-semibold text-ink transition-colors hover:border-brand-500 hover:bg-brand-50"
                            >
                              <Plus className="size-3 text-emerald-600" />
                              {item.quantity}× {item.name}
                            </button>
                          ))}
                        </div>
                        <p className="text-[11px] text-muted">
                          Placed {new Date(ord.placedAt).toLocaleString()}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {active && ord.publicToken ? (
                          <Link
                            href={`/o/${ord.publicToken}`}
                            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white shadow-xs"
                            style={{ backgroundColor: themePrimary }}
                          >
                            <ExternalLink className="size-3.5" />
                            Track Live →
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setReceiptOrder(ord as ReceiptOrderData)}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold ${subSurface}`}
                          >
                            <ExternalLink className="size-3.5" />
                            View Receipt
                          </button>
                        )}
                        {!active && ord.items.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => handleReorder(ord)}
                            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white"
                            style={{ backgroundColor: themePrimary }}
                          >
                            <ShoppingBag className="size-3.5" /> Reorder
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setHelpOrderNum(ord.orderNumber)}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${subSurface}`}
                        >
                          <LifeBuoy className="size-3.5" /> Need Help
                        </button>
                      </div>

                      {!active && ord.status !== "cancelled" ? (
                        <OrderRatingRow
                          order={ord}
                          primaryColor={themePrimary}
                          subSurface={subSurface}
                          onUpdated={(updatedPortal) => {
                            if (updatedPortal) setData(updatedPortal);
                          }}
                        />
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          ) : null}
        </div>
      )}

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
      <HelpTicketModal
        open={helpOrderNum !== null}
        onClose={() => setHelpOrderNum(null)}
        prefillOrderNumber={helpOrderNum ?? ""}
        primaryColor={themePrimary}
        isLight={themeIsLight}
      />
      <OrderReceiptModal
        order={receiptOrder}
        businessName={businessName}
        fmt={fmt}
        onClose={() => setReceiptOrder(null)}
        onReorder={(ord) => handleReorder(ord as PortalData["recentOrders"][number])}
        onHelp={(num) => setHelpOrderNum(num)}
        primaryColor={themePrimary}
        isLight={themeIsLight}
      />
    </div>
  );
}

function OrderRatingRow({
  order,
  primaryColor,
  subSurface,
  onUpdated,
}: {
  order: PortalData["recentOrders"][number];
  primaryColor: string;
  subSurface: string;
  onUpdated: (portal: PortalData | null) => void;
}) {
  const existing = order.review ?? null;
  const [foodRating, setFoodRating] = useState<number>(existing?.foodRating ?? 0);
  const [deliveryRating, setDeliveryRating] = useState<number>(existing?.deliveryRating ?? 0);
  const [comment, setComment] = useState<string>(existing?.comment ?? "");
  const [expanded, setExpanded] = useState<boolean>(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const deliveryLabel = order.fulfillment === "pickup" ? "Pickup Rating" : "Delivery Rating";

  const handleStarClick = async (type: "food" | "delivery", stars: number) => {
    setErrorMsg(null);
    setSavedMsg(null);
    const nextFood = type === "food" ? stars : foodRating || 5;
    const nextDelivery = type === "delivery" ? stars : deliveryRating || undefined;
    if (type === "food") setFoodRating(stars);
    if (type === "delivery") {
      setDeliveryRating(stars);
      if (!foodRating) setFoodRating(5);
    }
    setExpanded(true);
    setSaving(true);
    try {
      const res = await submitOrderReviewAction({
        orderId: order.id,
        foodRating: nextFood,
        deliveryRating: nextDelivery ?? null,
        comment: comment.trim() || undefined,
      });
      if (res.ok) {
        setSavedMsg("Rating saved!");
        onUpdated(res.data ?? null);
      } else {
        setErrorMsg(res.error);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!foodRating) {
      setErrorMsg("Please tap a star rating for Food first.");
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      const res = await submitOrderReviewAction({
        orderId: order.id,
        foodRating,
        deliveryRating: deliveryRating || null,
        comment: comment.trim(),
      });
      if (res.ok) {
        setSavedMsg("Thank you! Your review is live.");
        setExpanded(false);
        onUpdated(res.data ?? null);
      } else {
        setErrorMsg(res.error);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-2.5 w-full rounded-2xl border border-line/80 bg-canvas/50 px-3.5 py-2.5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:divide-x sm:divide-line">
        <div className="flex items-center justify-between sm:pr-3">
          <span className="text-xs font-semibold text-ink">Food Rating</span>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                disabled={saving}
                onClick={() => handleStarClick("food", n)}
                aria-label={`Rate food ${n} stars`}
                className="p-0.5 transition-transform hover:scale-110"
              >
                <Star
                  className={`size-4 ${
                    n <= foodRating ? "fill-amber-400 text-amber-400" : "text-stone-300"
                  }`}
                />
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between sm:pl-3">
          <span className="text-xs font-semibold text-ink">{deliveryLabel}</span>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                disabled={saving}
                onClick={() => handleStarClick("delivery", n)}
                aria-label={`Rate ${deliveryLabel.toLowerCase()} ${n} stars`}
                className="p-0.5 transition-transform hover:scale-110"
              >
                <Star
                  className={`size-4 ${
                    n <= deliveryRating ? "fill-amber-400 text-amber-400" : "text-stone-300"
                  }`}
                />
              </button>
            ))}
          </div>
        </div>
      </div>

      {existing && !expanded ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-2 text-[11px] text-muted">
          <span className="truncate">
            {existing.comment ? `“${existing.comment}”` : "✓ Rated — thank you for your feedback!"}
          </span>
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="font-bold text-brand-700 hover:underline shrink-0"
          >
            {existing.comment ? "Edit Review" : "+ Add Written Review"}
          </button>
        </div>
      ) : null}

      {expanded ? (
        <form onSubmit={handleSaveComment} className="mt-2.5 flex flex-col gap-2 border-t border-line/60 pt-2.5 sm:flex-row sm:items-center">
          <input
            type="text"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share what you loved about the food or delivery..."
            maxLength={400}
            className={`h-9 flex-1 rounded-xl border px-3 text-xs ${subSurface}`}
          />
          <div className="flex items-center gap-1.5">
            <button
              type="submit"
              disabled={saving}
              className="h-9 rounded-xl px-3.5 text-xs font-bold text-white disabled:opacity-60"
              style={{ backgroundColor: primaryColor }}
            >
              {saving ? "Saving..." : "Save Review"}
            </button>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="h-9 rounded-xl border border-line px-2.5 text-xs font-semibold text-muted hover:text-ink"
            >
              Close
            </button>
          </div>
        </form>
      ) : null}

      {savedMsg ? <p className="mt-1.5 text-[11px] font-semibold text-emerald-600">{savedMsg}</p> : null}
      {errorMsg ? <p className="mt-1.5 text-[11px] font-semibold text-rose-600">{errorMsg}</p> : null}
    </div>
  );
}
