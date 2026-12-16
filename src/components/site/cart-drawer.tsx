"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Flame,
  Gift,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  Trash2,
  Truck,
  Utensils,
  X,
} from "lucide-react";
import {
  computeMilestoneProgressPct,
  computeOrderRewardPoints,
  evaluateMilestones,
  resolveCartDrawerTheme,
  resolveDeliveryArea,
  type WebsiteConfig,
} from "@/lib/website-config";
import { formatMoney } from "@/lib/money";
import { previewCouponAction } from "@/app/onlineorders/order/actions";
import type { SiteSearchCatalog } from "./site-shell";
import { useWebCart } from "./cart-context";
import { CartCheckoutView } from "./cart-checkout-view";

export function CartDrawer({
  config,
  searchCatalog,
  channelId,
  businessName = "ASH & FLAMES",
  directUpi = null,
  razorpayEnabled = false,
  youpiEnabled = false,
}: {
  config: WebsiteConfig;
  searchCatalog?: SiteSearchCatalog;
  channelId?: string;
  businessName?: string;
  directUpi?: { upiId: string; payeeName: string; merchantCode?: string } | null;
  razorpayEnabled?: boolean;
  youpiEnabled?: boolean;
}) {
  const cart = useWebCart();
  if (!cart || !cart.isOpen) return null;

  return (
    <CartDrawerInner
      config={config}
      searchCatalog={searchCatalog}
      channelId={channelId}
      businessName={businessName}
      directUpi={directUpi}
      razorpayEnabled={razorpayEnabled}
      youpiEnabled={youpiEnabled}
    />
  );
}

function CartDrawerInner({
  config,
  searchCatalog,
  channelId,
  businessName,
  directUpi,
  razorpayEnabled,
  youpiEnabled,
}: {
  config: WebsiteConfig;
  searchCatalog?: SiteSearchCatalog;
  channelId?: string;
  businessName: string;
  directUpi: { upiId: string; payeeName: string; merchantCode?: string } | null;
  razorpayEnabled: boolean;
  youpiEnabled: boolean;
}) {
  const cart = useWebCart()!;
  const router = useRouter();
  const [view, setView] = useState<"cart" | "checkout" | "confirmed">("cart");
  const [couponOpen, setCouponOpen] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const [couponError, setCouponError] = useState<string | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; name: string; discountPaise: number } | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderNumber: string;
    publicToken: string;
    totalPaise: number;
    status: string;
  } | null>(null);

  const currency = searchCatalog?.currency ?? "INR";
  const locale = searchCatalog?.locale ?? "en-IN";
  const fmt = (p: number) => formatMoney(p, currency, locale);
  const ck = config.checkout;
  const theme = resolveCartDrawerTheme(config);
  const isLight = theme.isLight;

  const milestones = [...(ck.milestones ?? [])].sort((a, b) => a.thresholdPaise - b.thresholdPaise);
  const visibleMilestones = milestones.slice(0, 4);
  const nextMilestone = milestones.find((m) => cart.subtotalPaise < m.thresholdPaise) ?? null;
  const progressPct = computeMilestoneProgressPct(cart.subtotalPaise, visibleMilestones);

  const msEval = evaluateMilestones(
    cart.subtotalPaise,
    milestones,
    ck.milestoneRewardRule ?? "stack_all",
    cart.selectedMilestoneId,
  );

  const areaResolved = resolveDeliveryArea(ck, {
    areaId: cart.deliveryAreaId,
    pincode: cart.deliveryPincode,
  });

  const catalogById = new Map((searchCatalog?.items ?? []).map((it) => [it.id, it]));
  const freeGiftItems = msEval.freeGiftProductIds
    .map((id) => catalogById.get(id))
    .filter((it): it is NonNullable<typeof it> => Boolean(it));
  const freeGiftSavingsPaise = freeGiftItems.reduce((sum, it) => sum + Math.max(0, it.pricePaise), 0);

  const deliveryFeePaise =
    cart.fulfillment === "delivery"
      ? msEval.freeDelivery || (areaResolved.freeAbovePaise > 0 && cart.subtotalPaise >= areaResolved.freeAbovePaise)
        ? 0
        : areaResolved.feePaise
      : 0;

  const freeThreshold = areaResolved.freeAbovePaise > 0 ? areaResolved.freeAbovePaise : ck.freeDeliveryThresholdPaise;
  const remainingForFreeDelivery =
    cart.fulfillment === "delivery" && deliveryFeePaise > 0 && freeThreshold > cart.subtotalPaise
      ? freeThreshold - cart.subtotalPaise
      : 0;

  const couponDiscountPaise = appliedCoupon?.discountPaise ?? 0;
  const payableEstimate = Math.max(
    0,
    cart.subtotalPaise - couponDiscountPaise - msEval.discountPaise + deliveryFeePaise + (ck.enableTipping ? cart.tipPaise : 0),
  );

  const earnedPointsEstimate = computeOrderRewardPoints(
    cart.items.map((i) => ({
      productId: i.productId,
      quantity: i.quantity,
      lineSubtotalPaise: i.unitPricePaise * i.quantity,
    })),
    config.pages.rewards.loyaltyItemPoints,
    0,
    cart.subtotalPaise,
  );

  // Quick-add upsells from available catalog items not yet in cart
  const inCartIds = new Set(cart.items.map((i) => i.productId));
  const upsells = (searchCatalog?.items ?? [])
    .filter((it) => it.pricePaise > 0 && !inCartIds.has(it.id))
    .filter((it) => /dip|sauce|fries|roti|cola|sprite|thums|water|campa/i.test(`${it.name} ${it.categoryName}`))
    .slice(0, 4);

  async function handleApplyCouponInCart() {
    if (!channelId || !couponInput.trim()) return;
    setCheckingCoupon(true);
    setCouponError(null);
    try {
      const res = await previewCouponAction(channelId, couponInput.trim().toUpperCase(), cart.subtotalPaise);
      if (res.ok) {
        setAppliedCoupon({ code: res.code, name: res.name, discountPaise: res.discountPaise });
        setCouponInput("");
        setCouponOpen(false);
      } else {
        setCouponError(res.error);
      }
    } finally {
      setCheckingCoupon(false);
    }
  }

  // Theme-aware surface classes
  const shellBg = isLight ? "bg-[#f9f8f6] text-stone-900 border-stone-200" : "bg-[#141210] text-[#F2E8D8] border-white/10";
  const barBg = isLight ? "bg-white border-stone-200" : "bg-[#1B1917] border-white/10";
  const cardBg = isLight ? "bg-white border-stone-200 shadow-2xs" : "bg-[#1B1917] border-white/10";
  const inputCls = isLight
    ? "border-stone-200 bg-[#f9f8f6] text-stone-900 placeholder:text-stone-400"
    : "border-white/10 bg-[#101010] text-[#F2E8D8] placeholder:text-[#F2E8D8]/35";
  const mutedText = isLight ? "text-stone-500" : "text-[#F2E8D8]/60";
  const divideCls = isLight ? "divide-stone-100" : "divide-white/10";

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs">
      <div className="absolute inset-0" onClick={cart.closeDrawer} aria-hidden="true" />
      <aside
        aria-label="Your Cart"
        className={`relative z-10 flex h-full w-full max-w-md flex-col border-l shadow-2xl ${shellBg}`}
      >
        {/* Drawer Header */}
        <div className={`flex items-center justify-between border-b px-5 py-3.5 ${barBg}`}>
          {view === "checkout" ? (
            <button
              type="button"
              onClick={() => setView("cart")}
              className="flex items-center gap-2 text-sm font-extrabold hover:opacity-80"
            >
              <ArrowLeft className="size-4" /> Checkout
            </button>
          ) : view === "confirmed" ? (
            <span className="flex items-center gap-2 text-sm font-extrabold text-emerald-600">
              <CheckCircle2 className="size-4" /> Order Confirmed
            </span>
          ) : (
            <div className="flex items-center gap-2.5">
              <span
                className="grid size-8 place-items-center rounded-xl"
                style={{ backgroundColor: theme.primary, color: theme.primaryText }}
              >
                <ShoppingBag className="size-4" />
              </span>
              <h2 className="font-display text-base font-extrabold">
                Your Cart ({cart.count} {cart.count === 1 ? "item" : "items"})
              </h2>
            </div>
          )}

          <div className="flex items-center gap-2">
            {view === "cart" && cart.items.length > 0 ? (
              <button
                type="button"
                onClick={cart.clearCart}
                className={`rounded-lg px-2 py-1 text-[11px] font-semibold hover:text-red-500 ${mutedText}`}
              >
                Clear
              </button>
            ) : null}
            <button
              type="button"
              onClick={cart.closeDrawer}
              aria-label="Close cart"
              className={`rounded-xl p-1.5 ${isLight ? "text-stone-500 hover:bg-stone-100 hover:text-stone-900" : "text-[#F2E8D8]/70 hover:bg-white/10 hover:text-white"}`}
            >
              <X className="size-5" />
            </button>
          </div>
        </div>

        {/* Top Announcement Strip inside Cart */}
        {view === "cart" && config.announcementBar?.enabled && config.announcementBar.text ? (
          <div
            className="px-4 py-1.5 text-center text-[11px] font-semibold"
            style={{
              backgroundColor: isLight ? "#1c1917" : "#1B1917",
              color: "#f9f8f6",
            }}
          >
            {config.announcementBar.text}
          </div>
        ) : null}

        {view === "confirmed" && confirmedOrder ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
            <div className="grid size-16 place-items-center rounded-full bg-emerald-500/15 text-emerald-500">
              <CheckCircle2 className="size-9" />
            </div>
            <h3 className="mt-4 font-display text-xl font-extrabold">
              Order #{confirmedOrder.orderNumber} Placed!
            </h3>
            <p className={`mt-1.5 text-xs ${mutedText}`}>
              Total: <strong className={isLight ? "text-stone-900" : "text-white"}>{fmt(confirmedOrder.totalPaise)}</strong> · Status:{" "}
              <span className="capitalize font-semibold text-emerald-500">{confirmedOrder.status.replace("_", " ")}</span>
            </p>
            <div className="mt-6 flex w-full max-w-xs flex-col gap-2.5">
              <Link
                href={`/o/${confirmedOrder.publicToken}`}
                onClick={cart.closeDrawer}
                className="inline-flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-extrabold shadow-sm"
                style={{ backgroundColor: theme.primary, color: theme.primaryText }}
              >
                Track Live Order <ArrowRight className="size-4" />
              </Link>
              <button
                type="button"
                onClick={() => {
                  setConfirmedOrder(null);
                  setView("cart");
                  cart.closeDrawer();
                }}
                className={`rounded-xl border py-2.5 text-xs font-bold ${isLight ? "border-stone-200 text-stone-700 hover:bg-stone-100" : "border-white/15 text-[#F2E8D8]/80 hover:bg-white/10"}`}
              >
                Continue Browsing
              </button>
            </div>
          </div>
        ) : view === "checkout" ? (
          <CartCheckoutView
            config={config}
            currency={currency}
            locale={locale}
            channelId={channelId}
            businessName={businessName}
            directUpi={directUpi}
            razorpayEnabled={razorpayEnabled}
            youpiEnabled={youpiEnabled}
            msEval={{ freeDelivery: msEval.freeDelivery, discountPaise: msEval.discountPaise }}
            freeGiftItems={freeGiftItems.map((g) => ({
              id: g.id,
              name: g.name,
              pricePaise: g.pricePaise,
              imageUrl: g.imageUrl,
            }))}
            freeGiftSavingsPaise={freeGiftSavingsPaise}
            appliedCoupon={appliedCoupon}
            onApplyCoupon={(c) => setAppliedCoupon(c)}
            onRemoveCoupon={() => setAppliedCoupon(null)}
            onOrderSuccess={(ord) => {
              cart.clearCart();
              setAppliedCoupon(null);
              setConfirmedOrder(ord);
              setView("confirmed");
            }}
          />
        ) : (
          <>
            {/* Cart Milestone Progress Bar */}
            {visibleMilestones.length > 0 && cart.items.length > 0 ? (
              <div className={`border-b px-5 py-3 space-y-2.5 ${barBg}`}>
                <div className="flex items-center justify-center gap-1.5 text-xs font-bold">
                  <Sparkles className="size-3.5 shrink-0" style={{ color: theme.primary }} />
                  {nextMilestone ? (
                    <span>
                      Add <strong style={{ color: theme.primary }}>{fmt(nextMilestone.thresholdPaise - cart.subtotalPaise)}</strong> more to unlock{" "}
                      <strong>{nextMilestone.badgeLabel || nextMilestone.title}</strong>
                    </span>
                  ) : (
                    <span className="text-emerald-500">All milestone rewards unlocked!</span>
                  )}
                </div>

                {/* Progress Track */}
                <div className={`relative h-2 w-full overflow-hidden rounded-full ${isLight ? "bg-stone-200" : "bg-white/10"}`}>
                  <div
                    className="h-full rounded-full transition-[width] duration-500 ease-out"
                    style={{
                      width: `${progressPct}%`,
                      backgroundColor: nextMilestone ? theme.primary : "#10B981",
                    }}
                  />
                </div>

                {/* Milestone Nodes */}
                <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${visibleMilestones.length}, minmax(0, 1fr))` }}>
                  {visibleMilestones.map((m) => {
                    const unlocked = cart.subtotalPaise >= m.thresholdPaise;
                    return (
                      <div key={m.id} className="flex flex-col items-center text-center">
                        <span
                          className={`grid size-6 place-items-center rounded-full text-[10px] font-bold transition-all duration-300 ${
                            unlocked
                              ? "scale-105 bg-emerald-500 text-white shadow-sm"
                              : isLight
                                ? "border border-stone-300 bg-white text-stone-500"
                                : "border border-white/20 bg-black/30 text-[#F2E8D8]/60"
                          }`}
                        >
                          {unlocked ? "✓" : m.rewardType === "free_gift" ? "🎁" : "%"}
                        </span>
                        <span className="mt-1 text-[10px] font-bold">{fmt(m.thresholdPaise)}</span>
                        <span className={`max-w-full truncate text-[9px] ${mutedText}`}>{m.badgeLabel || m.title}</span>
                      </div>
                    );
                  })}
                </div>

                {msEval.unlocked.length > 0 ? (
                  <div className={`rounded-xl border p-2.5 transition-all duration-300 ${isLight ? "border-emerald-200 bg-emerald-50" : "border-emerald-500/30 bg-emerald-500/10"}`}>
                    <p className={`text-[10px] font-extrabold uppercase tracking-wider ${isLight ? "text-emerald-700" : "text-emerald-300"}`}>
                      Unlocked Milestone Rewards {ck.milestoneRewardRule === "pick_one" && msEval.unlocked.length > 1 ? "(Pick 1)" : ""}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {msEval.unlocked.map((m) => {
                        const isApplied = msEval.applied.some((a) => a.id === m.id);
                        const canPick = ck.milestoneRewardRule === "pick_one" && msEval.unlocked.length > 1;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            disabled={!canPick}
                            onClick={() => canPick && cart.setSelectedMilestoneId(m.id)}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold transition ${
                              isApplied
                                ? "bg-emerald-600 text-white"
                                : isLight
                                  ? "border border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-100"
                                  : "border border-emerald-500/40 bg-black/20 text-emerald-200 hover:bg-emerald-500/20"
                            }`}
                          >
                            {isApplied ? <CheckCircle2 className="size-2.5" /> : <Gift className="size-2.5" />}
                            {m.badgeLabel || m.title}
                            {m.rewardType === "free_gift" && m.giftName ? ` (${m.giftName})` : ""}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Drawer Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {/* Fulfillment Switcher */}
              {(ck.enablePickup || ck.enableHomeDelivery || ck.enableDineIn) ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {ck.enableHomeDelivery ? (
                    <button
                      type="button"
                      onClick={() => cart.setFulfillment("delivery")}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        cart.fulfillment === "delivery"
                          ? isLight
                            ? "border-orange-500 bg-orange-50 text-orange-700"
                            : "border-[#F36A18] bg-[#F36A18]/15 text-[#FF8A24]"
                          : isLight
                            ? "border-stone-200 bg-white text-stone-600 hover:text-stone-900"
                            : "border-white/10 bg-[#1B1917] text-[#F2E8D8]/70 hover:text-white"
                      }`}
                    >
                      <Truck className="size-3.5" /> Delivery
                    </button>
                  ) : null}
                  {ck.enablePickup ? (
                    <button
                      type="button"
                      onClick={() => cart.setFulfillment("pickup")}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        cart.fulfillment === "pickup"
                          ? isLight
                            ? "border-orange-500 bg-orange-50 text-orange-700"
                            : "border-[#F36A18] bg-[#F36A18]/15 text-[#FF8A24]"
                          : isLight
                            ? "border-stone-200 bg-white text-stone-600 hover:text-stone-900"
                            : "border-white/10 bg-[#1B1917] text-[#F2E8D8]/70 hover:text-white"
                      }`}
                    >
                      <Store className="size-3.5" /> Pickup
                    </button>
                  ) : null}
                  {ck.enableDineIn ? (
                    <button
                      type="button"
                      onClick={() => cart.setFulfillment("dine_in")}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        cart.fulfillment === "dine_in"
                          ? isLight
                            ? "border-orange-500 bg-orange-50 text-orange-700"
                            : "border-[#F36A18] bg-[#F36A18]/15 text-[#FF8A24]"
                          : isLight
                            ? "border-stone-200 bg-white text-stone-600 hover:text-stone-900"
                            : "border-white/10 bg-[#1B1917] text-[#F2E8D8]/70 hover:text-white"
                      }`}
                    >
                      <Utensils className="size-3.5" /> Dine-In
                    </button>
                  ) : null}
                </div>
              ) : null}

              {/* Empty State */}
              {cart.items.length === 0 ? (
                <div className={`flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-12 text-center ${cardBg}`}>
                  <ShoppingBag className="size-10" style={{ color: theme.primary }} />
                  <p className="mt-3 font-display text-base font-bold">Your cart is empty</p>
                  <p className={`mt-1 text-xs ${mutedText}`}>
                    Add charcoal grills, wraps, loaded fries, or chilled drinks to get started.
                  </p>
                  <Link
                    href="/onlineorders/order"
                    onClick={cart.closeDrawer}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold"
                    style={{ backgroundColor: theme.primary, color: theme.primaryText }}
                  >
                    Explore Menu <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              ) : (
                <>
                  {/* Cart Items */}
                  <ul className={`divide-y overflow-hidden rounded-2xl border ${cardBg} ${divideCls}`}>
                    {cart.items.map((item) => (
                      <li key={item.key} className="flex items-center gap-3 p-3.5">
                        {item.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={item.imageUrl} alt={item.name} className="size-14 shrink-0 rounded-xl object-cover" />
                        ) : (
                          <div className={`grid size-14 shrink-0 place-items-center rounded-xl ${isLight ? "bg-orange-50 text-orange-600" : "bg-[#141210] text-[#B85B2A]"}`}>
                            <Flame className="size-5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold">{item.name}</p>
                          {item.variantName && item.variantName !== "Regular" ? (
                            <span className={`mt-0.5 inline-block rounded-md border px-1.5 py-0.5 text-[10px] ${isLight ? "border-stone-200 bg-stone-50 text-stone-600" : "border-white/10 bg-black/30 text-[#F2E8D8]/70"}`}>
                              {item.variantName}
                            </span>
                          ) : null}
                          {item.modifierNames.length > 0 ? (
                            <p className="truncate text-[11px]" style={{ color: theme.primary }}>
                              + {item.modifierNames.join(", ")}
                            </p>
                          ) : null}
                          <p className="mt-1 text-xs font-extrabold">
                            {fmt(item.unitPricePaise * item.quantity)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <div className={`flex items-center rounded-xl border ${isLight ? "border-stone-200 bg-[#f9f8f6]" : "border-white/15 bg-[#101010]"}`}>
                            <button
                              type="button"
                              onClick={() => cart.updateQuantity(item.key, -1)}
                              aria-label="Decrease quantity"
                              className="p-1.5 opacity-80 hover:opacity-100"
                            >
                              <Minus className="size-3.5" />
                            </button>
                            <span className="min-w-6 text-center text-xs font-bold">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() => cart.updateQuantity(item.key, 1)}
                              aria-label="Increase quantity"
                              className="p-1.5 opacity-80 hover:opacity-100"
                            >
                              <Plus className="size-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => cart.removeItem(item.key)}
                            aria-label="Remove item"
                            className="rounded-lg p-1.5 opacity-50 hover:text-red-500 hover:opacity-100"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}

                    {freeGiftItems.map((gift) => (
                      <li key={`gift-${gift.id}`} className={`flex items-center gap-3 p-3.5 ${isLight ? "bg-emerald-50/70" : "bg-emerald-950/25"}`}>
                        {gift.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={gift.imageUrl} alt={gift.name} className="size-14 shrink-0 rounded-xl object-cover ring-1 ring-emerald-500/40" />
                        ) : (
                          <div className="grid size-14 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-500">
                            <Gift className="size-5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-bold">{gift.name}</p>
                            <span className="shrink-0 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                              FREE GIFT
                            </span>
                          </div>
                          <p className={`text-[11px] ${isLight ? "text-emerald-700" : "text-emerald-300/80"}`}>Unlocked Milestone Reward</p>
                          <div className="mt-1 flex items-center gap-2 text-xs">
                            {gift.pricePaise > 0 ? (
                              <span className={`line-through ${mutedText}`}>{fmt(gift.pricePaise)}</span>
                            ) : null}
                            <span className="font-extrabold text-emerald-500">{fmt(0)} (FREE)</span>
                          </div>
                        </div>
                        <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-bold text-emerald-500">
                          ×1
                        </span>
                      </li>
                    ))}
                  </ul>

                  {/* Collapsible Coupon Accordion */}
                  {channelId ? (
                    <div className={`overflow-hidden rounded-2xl border ${cardBg}`}>
                      <button
                        type="button"
                        onClick={() => setCouponOpen((v) => !v)}
                        className="flex w-full items-center justify-between px-4 py-3 text-xs font-bold"
                      >
                        <span className="flex items-center gap-2">
                          <Tag className="size-3.5" style={{ color: theme.primary }} />
                          {appliedCoupon ? `Coupon Applied: ${appliedCoupon.code} (-${fmt(appliedCoupon.discountPaise)})` : "Enter coupon code"}
                        </span>
                        <ChevronDown className={`size-4 opacity-60 transition ${couponOpen ? "rotate-180" : ""}`} />
                      </button>
                      {couponOpen ? (
                        <div className={`border-t px-4 py-3 space-y-2 ${isLight ? "border-stone-100" : "border-white/10"}`}>
                          {appliedCoupon ? (
                            <div className="flex items-center justify-between text-xs text-emerald-600">
                              <span>{appliedCoupon.name}</span>
                              <button type="button" onClick={() => setAppliedCoupon(null)} className="text-red-500 hover:underline">
                                Remove
                              </button>
                            </div>
                          ) : (
                            <div className="flex gap-2">
                              <input
                                value={couponInput}
                                onChange={(e) => {
                                  setCouponInput(e.target.value.toUpperCase());
                                  setCouponError(null);
                                }}
                                placeholder="ENTER COUPON CODE"
                                className={`h-9 flex-1 rounded-xl border px-3 font-mono text-xs uppercase focus:outline-none ${inputCls}`}
                              />
                              <button
                                type="button"
                                disabled={!couponInput.trim() || checkingCoupon}
                                onClick={handleApplyCouponInCart}
                                className="rounded-xl px-3.5 text-xs font-extrabold disabled:opacity-40"
                                style={{ backgroundColor: theme.primary, color: theme.primaryText }}
                              >
                                {checkingCoupon ? "…" : "Apply"}
                              </button>
                            </div>
                          )}
                          {couponError ? <p className="text-[11px] text-red-500">{couponError}</p> : null}
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {/* You Might Also Like (1-Tap Add) */}
                  {upsells.length > 0 ? (
                    <div className="space-y-2">
                      <p className="text-xs font-extrabold">You Might Also Like</p>
                      <div className="grid grid-cols-2 gap-2.5">
                        {upsells.map((u) => (
                          <div key={u.id} className={`flex flex-col justify-between gap-2 rounded-2xl border p-3 ${cardBg}`}>
                            <div className="flex items-center gap-2.5">
                              {u.imageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={u.imageUrl} alt={u.name} className="size-10 shrink-0 rounded-xl object-cover" />
                              ) : (
                                <div className={`grid size-10 shrink-0 place-items-center rounded-xl text-xs font-extrabold ${isLight ? "bg-emerald-50 text-emerald-700" : "bg-emerald-500/15 text-emerald-300"}`}>
                                  {u.name.slice(0, 1).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold">{u.name}</p>
                                <p className="text-[11px] font-bold" style={{ color: theme.primary }}>{fmt(u.pricePaise)}</p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                if (!u.hasRequiredOptions && u.defaultVariantId) {
                                  cart.addItem({
                                    productId: u.id,
                                    variantId: u.defaultVariantId,
                                    name: u.name,
                                    variantName: u.defaultVariantName ?? "Regular",
                                    unitPricePaise: u.pricePaise,
                                    imageUrl: u.imageUrl,
                                    modifierOptionIds: [],
                                    modifierNames: [],
                                  });
                                } else {
                                  cart.closeDrawer();
                                  router.push(`/onlineorders/order?item=${u.id}`);
                                }
                              }}
                              className={`w-full rounded-xl border py-1.5 text-[11px] font-extrabold transition ${
                                isLight
                                  ? "border-stone-200 bg-[#f9f8f6] text-stone-800 hover:border-orange-400 hover:text-orange-600"
                                  : "border-white/15 bg-[#101010] text-[#F2E8D8] hover:border-[#F36A18] hover:text-[#FF8A24]"
                              }`}
                            >
                              + Add
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </>
              )}
            </div>

            {/* Sticky Cart Footer with Full Bill Breakdown */}
            {cart.items.length > 0 ? (
              <div className={`border-t p-5 space-y-2.5 ${barBg}`}>
                <div className="space-y-1.5 text-xs">
                  <div className={`flex justify-between ${mutedText}`}>
                    <span>Items Subtotal ({cart.count} {cart.count === 1 ? "item" : "items"})</span>
                    <span className={isLight ? "font-semibold text-stone-800" : "font-semibold text-[#F2E8D8]"}>{fmt(cart.subtotalPaise)}</span>
                  </div>
                  {couponDiscountPaise > 0 ? (
                    <div className="flex justify-between text-emerald-500 font-semibold">
                      <span>Coupon ({appliedCoupon?.code})</span>
                      <span>-{fmt(couponDiscountPaise)}</span>
                    </div>
                  ) : null}
                  {msEval.discountPaise > 0 ? (
                    <div className="flex justify-between text-emerald-500 font-semibold">
                      <span>Milestone Discount</span>
                      <span>-{fmt(msEval.discountPaise)}</span>
                    </div>
                  ) : null}
                  {freeGiftItems.length > 0 ? (
                    <>
                      <div className={`flex justify-between ${mutedText}`}>
                        <span>Free Gift{freeGiftItems.length > 1 ? `s (${freeGiftItems.length})` : `: ${freeGiftItems[0].name}`}</span>
                        <span className="line-through">{fmt(freeGiftSavingsPaise)}</span>
                      </div>
                      <div className="flex justify-between text-emerald-500 font-semibold">
                        <span>Free Gift Savings</span>
                        <span>-{fmt(freeGiftSavingsPaise)}</span>
                      </div>
                    </>
                  ) : null}
                  {cart.fulfillment === "delivery" ? (
                    <>
                      <div className={`flex justify-between ${mutedText}`}>
                        <span>
                          {msEval.freeDelivery
                            ? "Milestone Delivery"
                            : `Home Delivery${areaResolved.area ? ` (${areaResolved.area.areaName})` : ""}`}
                        </span>
                        <span className={deliveryFeePaise === 0 ? "font-bold text-emerald-500" : isLight ? "font-semibold text-stone-800" : "font-semibold text-[#F2E8D8]"}>
                          {deliveryFeePaise === 0 ? "FREE" : fmt(deliveryFeePaise)}
                        </span>
                      </div>
                      {remainingForFreeDelivery > 0 ? (
                        <p className="text-[11px] font-medium" style={{ color: theme.primary }}>
                          Add {fmt(remainingForFreeDelivery)} more for FREE delivery
                        </p>
                      ) : null}
                    </>
                  ) : null}
                  {cart.tipPaise > 0 && ck.enableTipping ? (
                    <div className={`flex justify-between ${mutedText}`}>
                      <span>Kitchen Tip</span>
                      <span>{fmt(cart.tipPaise)}</span>
                    </div>
                  ) : null}
                  <div className={`flex justify-between border-t pt-2 text-sm font-extrabold ${isLight ? "border-stone-200 text-stone-900" : "border-white/10 text-[#F2E8D8]"}`}>
                    <span>Estimated Total</span>
                    <span>{fmt(payableEstimate)}</span>
                  </div>
                  {(earnedPointsEstimate > 0 || config.pages.rewards.loyaltyShortInfo) ? (
                    <div className={`rounded-xl px-3 py-2 text-[11px] ${isLight ? "bg-amber-50 text-amber-900 border border-amber-200" : "bg-amber-500/10 text-amber-200 border border-amber-500/20"}`}>
                      {earnedPointsEstimate > 0 ? (
                        <p className="font-extrabold">
                          You&apos;ll earn +{earnedPointsEstimate} reward pts on this order!
                        </p>
                      ) : null}
                      {config.pages.rewards.loyaltyShortInfo ? (
                        <p className="opacity-85">{config.pages.rewards.loyaltyShortInfo}</p>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {cart.fulfillment === "delivery" && ck.minDeliveryOrderPaise > 0 && cart.subtotalPaise < ck.minDeliveryOrderPaise ? (
                  <p className={`rounded-xl px-3 py-1.5 text-center text-[11px] font-semibold ${isLight ? "bg-amber-50 text-amber-800 border border-amber-200" : "bg-amber-500/15 text-amber-300"}`}>
                    Add {fmt(ck.minDeliveryOrderPaise - cart.subtotalPaise)} more for {fmt(ck.minDeliveryOrderPaise)} minimum delivery.
                  </p>
                ) : null}

                <p className={`text-[10px] ${mutedText}`}>
                  By continuing, you agree to our{" "}
                  <Link href="/onlineorders/p/terms" onClick={cart.closeDrawer} className="underline hover:opacity-80">
                    T&amp;C
                  </Link>{" "}
                  &amp;{" "}
                  <Link href="/onlineorders/p/privacy" onClick={cart.closeDrawer} className="underline hover:opacity-80">
                    Privacy Notice
                  </Link>
                </p>

                <button
                  type="button"
                  onClick={() => setView("checkout")}
                  className="flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left shadow-lg transition hover:brightness-110"
                  style={{ backgroundColor: theme.primary, color: theme.primaryText }}
                >
                  <div>
                    <p className="text-sm font-extrabold">Checkout</p>
                    <p className="text-[10px] opacity-85">UPI, Cards &amp; Cash on Delivery</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-lg bg-black/20 px-2 py-0.5 text-[10px] font-bold">UPI</span>
                    <ChevronRight className="size-4" />
                  </div>
                </button>
              </div>
            ) : null}
          </>
        )}
      </aside>
    </div>
  );
}
