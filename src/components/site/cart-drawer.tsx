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
import { evaluateMilestones, resolveDeliveryArea, type WebsiteConfig } from "@/lib/website-config";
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
}: {
  config: WebsiteConfig;
  searchCatalog?: SiteSearchCatalog;
  channelId?: string;
  businessName?: string;
  directUpi?: { upiId: string; payeeName: string; merchantCode?: string } | null;
  razorpayEnabled?: boolean;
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
}: {
  config: WebsiteConfig;
  searchCatalog?: SiteSearchCatalog;
  channelId?: string;
  businessName: string;
  directUpi: { upiId: string; payeeName: string; merchantCode?: string } | null;
  razorpayEnabled: boolean;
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

  const milestones = [...(ck.milestones ?? [])].sort((a, b) => a.thresholdPaise - b.thresholdPaise);
  const nextMilestone = milestones.find((m) => cart.subtotalPaise < m.thresholdPaise) ?? null;
  const maxThreshold = milestones.length > 0 ? milestones[milestones.length - 1].thresholdPaise : 0;
  const progressPct =
    maxThreshold > 0 ? Math.min(100, Math.round((cart.subtotalPaise / maxThreshold) * 100)) : 100;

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

  const couponDiscountPaise = appliedCoupon?.discountPaise ?? 0;
  const payableEstimate = Math.max(
    0,
    cart.subtotalPaise - couponDiscountPaise - msEval.discountPaise + deliveryFeePaise + (ck.enableTipping ? cart.tipPaise : 0),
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

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs">
      <div className="absolute inset-0" onClick={cart.closeDrawer} aria-hidden="true" />
      <aside
        aria-label="Your Cart"
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#141210] text-[#F2E8D8] shadow-2xl"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          {view === "checkout" ? (
            <button
              type="button"
              onClick={() => setView("cart")}
              className="flex items-center gap-2 text-sm font-extrabold text-[#F2E8D8] hover:text-[#FF8A24]"
            >
              <ArrowLeft className="size-4" /> Checkout
            </button>
          ) : view === "confirmed" ? (
            <span className="flex items-center gap-2 text-sm font-extrabold text-emerald-400">
              <CheckCircle2 className="size-4" /> Order Confirmed
            </span>
          ) : (
            <div className="flex items-center gap-2.5">
              <span
                className="grid size-8 place-items-center rounded-xl text-white"
                style={{ backgroundColor: config.brand.primaryColor || "#F36A18" }}
              >
                <ShoppingBag className="size-4" />
              </span>
              <div>
                <h2 className="font-display text-base font-extrabold text-[#F2E8D8]">
                  Your Cart ({cart.count} {cart.count === 1 ? "item" : "items"})
                </h2>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            {view === "cart" && cart.items.length > 0 ? (
              <button
                type="button"
                onClick={cart.clearCart}
                className="rounded-lg px-2 py-1 text-[11px] font-semibold text-[#F2E8D8]/60 hover:bg-white/10 hover:text-red-400"
              >
                Clear
              </button>
            ) : null}
            <button
              type="button"
              onClick={cart.closeDrawer}
              aria-label="Close cart"
              className="rounded-xl p-1.5 text-[#F2E8D8]/70 hover:bg-white/10 hover:text-white"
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
              backgroundColor: "#1B1917",
              color: "#F2E8D8",
            }}
          >
            {config.announcementBar.text}
          </div>
        ) : null}

        {view === "confirmed" && confirmedOrder ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
            <div className="grid size-16 place-items-center rounded-full bg-emerald-500/20 text-emerald-400">
              <CheckCircle2 className="size-9" />
            </div>
            <h3 className="mt-4 font-display text-xl font-extrabold text-[#F2E8D8]">
              Order #{confirmedOrder.orderNumber} Placed!
            </h3>
            <p className="mt-1.5 text-xs text-[#F2E8D8]/70">
              Total: <strong className="text-white">{fmt(confirmedOrder.totalPaise)}</strong> · Status:{" "}
              <span className="capitalize text-emerald-300">{confirmedOrder.status.replace("_", " ")}</span>
            </p>
            <div className="mt-6 flex w-full max-w-xs flex-col gap-2.5">
              <Link
                href={`/o/${confirmedOrder.publicToken}`}
                onClick={cart.closeDrawer}
                className="inline-flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-extrabold text-white"
                style={{ backgroundColor: config.brand.primaryColor || "#F36A18" }}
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
                className="rounded-xl border border-white/15 py-2.5 text-xs font-bold text-[#F2E8D8]/80 hover:bg-white/10"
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
            {milestones.length > 0 && cart.items.length > 0 ? (
              <div className="border-b border-white/10 bg-[#1B1917] px-5 py-3 space-y-2.5">
                <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-[#F2E8D8]">
                  <Sparkles className="size-3.5 text-[#FF8A24]" />
                  {nextMilestone ? (
                    <span>
                      Add <strong className="text-[#FF8A24]">{fmt(nextMilestone.thresholdPaise - cart.subtotalPaise)}</strong> more to unlock{" "}
                      <strong>{nextMilestone.badgeLabel || nextMilestone.title}</strong>
                    </span>
                  ) : (
                    <span className="text-emerald-400">All milestone rewards unlocked!</span>
                  )}
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${progressPct}%`,
                      backgroundColor: nextMilestone ? config.brand.primaryColor || "#F36A18" : "#10B981",
                    }}
                  />
                </div>
                <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.min(4, milestones.length)}, minmax(0, 1fr))` }}>
                  {milestones.slice(0, 4).map((m) => {
                    const unlocked = cart.subtotalPaise >= m.thresholdPaise;
                    return (
                      <div key={m.id} className="flex flex-col items-center text-center">
                        <span
                          className={`grid size-5 place-items-center rounded-full text-[10px] font-bold ${
                            unlocked ? "bg-emerald-500 text-white" : "border border-white/20 bg-black/30 text-[#F2E8D8]/60"
                          }`}
                        >
                          {unlocked ? "✓" : m.rewardType === "free_gift" ? "🎁" : "%"}
                        </span>
                        <span className="mt-1 text-[10px] font-bold text-[#F2E8D8]/85">{fmt(m.thresholdPaise)}</span>
                        <span className="max-w-full truncate text-[9px] text-[#F2E8D8]/55">{m.badgeLabel || m.title}</span>
                      </div>
                    );
                  })}
                </div>

                {msEval.unlocked.length > 0 ? (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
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
                                ? "bg-emerald-500 text-white"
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
                          ? "border-[#F36A18] bg-[#F36A18]/15 text-[#FF8A24]"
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
                          ? "border-[#F36A18] bg-[#F36A18]/15 text-[#FF8A24]"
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
                          ? "border-[#F36A18] bg-[#F36A18]/15 text-[#FF8A24]"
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
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#1B1917] px-6 py-12 text-center">
                  <ShoppingBag className="size-10 text-[#B85B2A]" />
                  <p className="mt-3 font-display text-base font-bold text-[#F2E8D8]">Your cart is empty</p>
                  <p className="mt-1 text-xs text-[#F2E8D8]/60">
                    Add charcoal grills, wraps, loaded fries, or chilled drinks to get started.
                  </p>
                  <Link
                    href="/onlineorders/order"
                    onClick={cart.closeDrawer}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold text-white"
                    style={{ backgroundColor: config.brand.primaryColor || "#F36A18" }}
                  >
                    Explore Menu <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              ) : (
                <>
                  {/* Cart Items */}
                  <ul className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-[#1B1917]">
                    {cart.items.map((item) => (
                      <li key={item.key} className="flex items-center gap-3 p-3.5">
                        {item.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={item.imageUrl} alt={item.name} className="size-14 shrink-0 rounded-xl object-cover" />
                        ) : (
                          <div className="grid size-14 shrink-0 place-items-center rounded-xl bg-[#141210] text-[#B85B2A]">
                            <Flame className="size-5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-[#F2E8D8]">{item.name}</p>
                          {item.variantName && item.variantName !== "Regular" ? (
                            <span className="mt-0.5 inline-block rounded-md border border-white/10 bg-black/30 px-1.5 py-0.5 text-[10px] text-[#F2E8D8]/70">
                              {item.variantName}
                            </span>
                          ) : null}
                          {item.modifierNames.length > 0 ? (
                            <p className="truncate text-[11px] text-[#FF8A24]">+ {item.modifierNames.join(", ")}</p>
                          ) : null}
                          <p className="mt-1 text-xs font-extrabold text-[#F2E8D8]">
                            {fmt(item.unitPricePaise * item.quantity)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <div className="flex items-center rounded-xl border border-white/15 bg-[#101010]">
                            <button
                              type="button"
                              onClick={() => cart.updateQuantity(item.key, -1)}
                              aria-label="Decrease quantity"
                              className="p-1.5 text-[#F2E8D8]/80 hover:text-white"
                            >
                              <Minus className="size-3.5" />
                            </button>
                            <span className="min-w-6 text-center text-xs font-bold">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() => cart.updateQuantity(item.key, 1)}
                              aria-label="Increase quantity"
                              className="p-1.5 text-[#F2E8D8]/80 hover:text-white"
                            >
                              <Plus className="size-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => cart.removeItem(item.key)}
                            aria-label="Remove item"
                            className="rounded-lg p-1.5 text-[#F2E8D8]/45 hover:bg-white/10 hover:text-red-400"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}

                    {freeGiftItems.map((gift) => (
                      <li key={`gift-${gift.id}`} className="flex items-center gap-3 bg-emerald-950/25 p-3.5">
                        {gift.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={gift.imageUrl} alt={gift.name} className="size-14 shrink-0 rounded-xl object-cover ring-1 ring-emerald-500/40" />
                        ) : (
                          <div className="grid size-14 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-400">
                            <Gift className="size-5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-bold text-[#F2E8D8]">{gift.name}</p>
                            <span className="shrink-0 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300">
                              FREE GIFT
                            </span>
                          </div>
                          <p className="text-[11px] text-emerald-300/80">Unlocked Milestone Reward</p>
                          <div className="mt-1 flex items-center gap-2 text-xs">
                            {gift.pricePaise > 0 ? (
                              <span className="text-[#F2E8D8]/45 line-through">{fmt(gift.pricePaise)}</span>
                            ) : null}
                            <span className="font-extrabold text-emerald-400">{fmt(0)} (FREE)</span>
                          </div>
                        </div>
                        <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-bold text-emerald-300">
                          ×1
                        </span>
                      </li>
                    ))}
                  </ul>

                  {/* Collapsible Coupon Accordion */}
                  {channelId ? (
                    <div className="rounded-2xl border border-white/10 bg-[#1B1917] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setCouponOpen((v) => !v)}
                        className="flex w-full items-center justify-between px-4 py-3 text-xs font-bold text-[#F2E8D8]"
                      >
                        <span className="flex items-center gap-2">
                          <Tag className="size-3.5 text-[#FF8A24]" />
                          {appliedCoupon ? `Coupon Applied: ${appliedCoupon.code} (-${fmt(appliedCoupon.discountPaise)})` : "Enter coupon code"}
                        </span>
                        <ChevronDown className={`size-4 text-[#F2E8D8]/60 transition ${couponOpen ? "rotate-180" : ""}`} />
                      </button>
                      {couponOpen ? (
                        <div className="border-t border-white/10 px-4 py-3 space-y-2">
                          {appliedCoupon ? (
                            <div className="flex items-center justify-between text-xs text-emerald-300">
                              <span>{appliedCoupon.name}</span>
                              <button type="button" onClick={() => setAppliedCoupon(null)} className="text-red-400 hover:underline">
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
                                className="h-9 flex-1 rounded-xl border border-white/10 bg-[#101010] px-3 font-mono text-xs uppercase text-[#F2E8D8] placeholder:text-[#F2E8D8]/35 focus:border-[#F36A18] focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={!couponInput.trim() || checkingCoupon}
                                onClick={handleApplyCouponInCart}
                                className="rounded-xl bg-[#F36A18] px-3.5 text-xs font-extrabold text-white disabled:opacity-40"
                              >
                                {checkingCoupon ? "…" : "Apply"}
                              </button>
                            </div>
                          )}
                          {couponError ? <p className="text-[11px] text-red-400">{couponError}</p> : null}
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {/* You Might Also Like (1-Tap Add) */}
                  {upsells.length > 0 ? (
                    <div className="space-y-2">
                      <p className="text-xs font-extrabold text-[#F2E8D8]">You Might Also Like</p>
                      <div className="grid grid-cols-2 gap-2.5">
                        {upsells.map((u) => (
                          <div
                            key={u.id}
                            className="flex flex-col justify-between gap-2 rounded-2xl border border-white/10 bg-[#1B1917] p-3"
                          >
                            <div className="flex items-center gap-2.5">
                              {u.imageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={u.imageUrl} alt={u.name} className="size-10 shrink-0 rounded-xl object-cover" />
                              ) : (
                                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-xs font-extrabold text-emerald-300">
                                  {u.name.slice(0, 1).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-[#F2E8D8]">{u.name}</p>
                                <p className="text-[11px] font-bold text-[#FF8A24]">{fmt(u.pricePaise)}</p>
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
                              className="w-full rounded-xl border border-white/15 bg-[#101010] py-1.5 text-[11px] font-extrabold text-[#F2E8D8] hover:border-[#F36A18] hover:text-[#FF8A24]"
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

            {/* Sticky Cart Footer */}
            {cart.items.length > 0 ? (
              <div className="border-t border-white/10 bg-[#1B1917] p-5 space-y-2.5">
                <div className="space-y-1 text-xs">
                  {freeGiftItems.length > 0 ? (
                    <div className="flex justify-between text-emerald-400 font-semibold">
                      <span>Free Gift Savings ({freeGiftItems.length})</span>
                      <span>-{fmt(freeGiftSavingsPaise)}</span>
                    </div>
                  ) : null}
                  {couponDiscountPaise > 0 ? (
                    <div className="flex justify-between text-emerald-400 font-semibold">
                      <span>Coupon ({appliedCoupon?.code})</span>
                      <span>-{fmt(couponDiscountPaise)}</span>
                    </div>
                  ) : null}
                  {msEval.discountPaise > 0 ? (
                    <div className="flex justify-between text-emerald-400 font-semibold">
                      <span>Milestone Discount</span>
                      <span>-{fmt(msEval.discountPaise)}</span>
                    </div>
                  ) : null}
                  <div className="flex justify-between text-sm font-extrabold text-[#F2E8D8]">
                    <span>Estimated Total</span>
                    <span>{fmt(payableEstimate)}</span>
                  </div>
                </div>

                {cart.fulfillment === "delivery" && ck.minDeliveryOrderPaise > 0 && cart.subtotalPaise < ck.minDeliveryOrderPaise ? (
                  <p className="rounded-xl bg-amber-500/15 px-3 py-1.5 text-center text-[11px] font-semibold text-amber-300">
                    Add {fmt(ck.minDeliveryOrderPaise - cart.subtotalPaise)} more for {fmt(ck.minDeliveryOrderPaise)} minimum delivery.
                  </p>
                ) : null}

                <p className="text-[10px] text-[#F2E8D8]/55">
                  By continuing, you agree to our{" "}
                  <Link href="/onlineorders/p/terms" onClick={cart.closeDrawer} className="underline hover:text-[#FF8A24]">
                    T&amp;C
                  </Link>{" "}
                  &amp;{" "}
                  <Link href="/onlineorders/p/privacy" onClick={cart.closeDrawer} className="underline hover:text-[#FF8A24]">
                    Privacy Notice
                  </Link>
                </p>

                <button
                  type="button"
                  onClick={() => setView("checkout")}
                  className="flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left text-white shadow-lg transition hover:brightness-110"
                  style={{ backgroundColor: config.brand.primaryColor || "#F36A18" }}
                >
                  <div>
                    <p className="text-sm font-extrabold">Checkout</p>
                    <p className="text-[10px] text-white/85">UPI, Cards &amp; Cash on Delivery</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-lg bg-black/25 px-2 py-0.5 text-[10px] font-bold">UPI</span>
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
