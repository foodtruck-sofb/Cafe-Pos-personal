"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Flame,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  Truck,
  Utensils,
  X,
} from "lucide-react";
import { evaluateMilestones, resolveDeliveryArea, type WebsiteConfig } from "@/lib/website-config";
import type { SiteSearchCatalog } from "./site-shell";
import { formatMoney } from "@/lib/money";
import { useWebCart } from "./cart-context";

export function CartDrawer({
  config,
  searchCatalog,
}: {
  config: WebsiteConfig;
  searchCatalog?: SiteSearchCatalog;
}) {
  const cart = useWebCart();
  const router = useRouter();
  if (!cart || !cart.isOpen) return null;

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

  const payableEstimate = Math.max(
    0,
    cart.subtotalPaise - msEval.discountPaise + deliveryFeePaise + (ck.enableTipping ? cart.tipPaise : 0),
  );

  // Quick-add upsells from available catalog items not yet in cart
  const inCartIds = new Set(cart.items.map((i) => i.productId));
  const upsells = (searchCatalog?.items ?? [])
    .filter((it) => it.pricePaise > 0 && !inCartIds.has(it.id))
    .filter((it) => /dip|sauce|fries|roti|cola|sprite|thums|water|campa/i.test(`${it.name} ${it.categoryName}`))
    .slice(0, 4);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs">
      <div className="absolute inset-0" onClick={cart.closeDrawer} aria-hidden="true" />
      <aside
        aria-label="Your Cart"
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#141210] text-[#F2E8D8] shadow-2xl"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span
              className="grid size-9 place-items-center rounded-xl text-white"
              style={{ backgroundColor: config.brand.primaryColor || "#F36A18" }}
            >
              <ShoppingBag className="size-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-extrabold text-[#F2E8D8]">
                Your Order ({cart.count})
              </h2>
              <p className="text-[11px] text-[#F2E8D8]/60">
                {cart.fulfillment === "delivery"
                  ? `Home Delivery · ~${ck.estimatedDeliveryMinutes} mins`
                  : cart.fulfillment === "dine_in"
                    ? "Dine-In · Served fresh"
                    : `Self Pickup · ~${ck.estimatedPickupMinutes} mins`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {cart.items.length > 0 ? (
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
              className="rounded-xl border border-white/10 bg-[#1B1917] p-2 text-[#F2E8D8] hover:bg-white/10"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Multi-Tier Segmented Milestone Bar */}
        {milestones.length > 0 && cart.items.length > 0 ? (
          <div className="border-b border-white/10 bg-[#1B1917] px-5 py-3 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold">
              {nextMilestone ? (
                <span className="flex items-center gap-1.5 text-[#FF8A24]">
                  <Sparkles className="size-3.5 shrink-0" />
                  Add {fmt(nextMilestone.thresholdPaise - cart.subtotalPaise)} more to unlock {nextMilestone.badgeLabel || nextMilestone.title}
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-emerald-400">
                  <CheckCircle2 className="size-3.5 shrink-0" /> All milestone rewards unlocked!
                </span>
              )}
              <span className="text-[11px] text-[#F2E8D8]/60">{progressPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: nextMilestone ? config.brand.primaryColor || "#F36A18" : "#10b981",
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
                        unlocked ? "bg-emerald-500 text-white" : "border border-white/20 bg-black/30 text-[#F2E8D8]/50"
                      }`}
                    >
                      {unlocked ? "✓" : "·"}
                    </span>
                    <span className="mt-1 text-[10px] font-bold text-[#F2E8D8]/85">{fmt(m.thresholdPaise)}</span>
                    <span className="truncate max-w-full text-[9px] text-[#F2E8D8]/55">{m.badgeLabel || m.title}</span>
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
                        {isApplied ? <CheckCircle2 className="size-2.5" /> : <Flame className="size-2.5" />}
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
              {ck.enablePickup ? (
                <button
                  type="button"
                  onClick={() => cart.setFulfillment("pickup")}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                    cart.fulfillment === "pickup"
                      ? "border-[#F36A18] bg-[#F36A18]/15 text-[#FF8A24]"
                      : "border-white/10 bg-[#1B1917] text-[#F2E8D8]/70 hover:text-white"
                  }`}
                >
                  <Store className="size-3.5" /> Pickup
                </button>
              ) : null}
              {ck.enableHomeDelivery ? (
                <button
                  type="button"
                  onClick={() => cart.setFulfillment("delivery")}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                    cart.fulfillment === "delivery"
                      ? "border-[#F36A18] bg-[#F36A18]/15 text-[#FF8A24]"
                      : "border-white/10 bg-[#1B1917] text-[#F2E8D8]/70 hover:text-white"
                  }`}
                >
                  <Truck className="size-3.5" /> Delivery
                </button>
              ) : null}
              {ck.enableDineIn ? (
                <button
                  type="button"
                  onClick={() => cart.setFulfillment("dine_in")}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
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
                        <p className="text-[11px] text-[#F2E8D8]/60">{item.variantName}</p>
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
                        <Flame className="size-5" />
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

              {/* Quick-Add Upsells */}
              {upsells.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#F2E8D8]/60">
                    Pair With Your Grill
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {upsells.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => {
                          cart.closeDrawer();
                          router.push(`/onlineorders/order?item=${u.id}`);
                        }}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#1B1917] p-2.5 text-left transition hover:border-[#F36A18]/60"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#F2E8D8]">{u.name}</p>
                          <p className="text-[11px] text-[#FF8A24]">{fmt(u.pricePaise)}</p>
                        </div>
                        <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-[#F36A18]/20 text-[#FF8A24]">
                          <Plus className="size-3.5" />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Cutlery & Cooking Instructions */}
              {(ck.enableCutleryOption || ck.enableCookingInstructions) ? (
                <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#1B1917] p-3.5">
                  {ck.enableCookingInstructions ? (
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#F2E8D8]/60">
                        Cooking / Delivery Instructions
                      </label>
                      <input
                        value={cart.cookingNote}
                        onChange={(e) => cart.setCookingNote(e.target.value)}
                        placeholder="e.g. Less spicy, extra mint chutney, ring bell..."
                        className="mt-1.5 h-9 w-full rounded-xl border border-white/10 bg-[#101010] px-3 text-xs text-[#F2E8D8] placeholder:text-[#F2E8D8]/40 focus:border-[#F36A18] focus:outline-none"
                      />
                    </div>
                  ) : null}
                  {ck.enableCutleryOption ? (
                    <label className="flex items-center justify-between gap-2 text-xs font-semibold text-[#F2E8D8]/85">
                      <span>Request cutlery &amp; tissues</span>
                      <input
                        type="checkbox"
                        checked={cart.cutleryRequested}
                        onChange={(e) => cart.setCutleryRequested(e.target.checked)}
                        className="size-4 accent-[#F36A18]"
                      />
                    </label>
                  ) : null}
                </div>
              ) : null}

              {/* Tip Presets */}
              {ck.enableTipping && ck.tipPresetsPaise.length > 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#1B1917] p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#F2E8D8]/60">
                    Tip the Grill Team (Optional)
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {ck.tipPresetsPaise.map((amt) => {
                      const active = cart.tipPaise === amt;
                      return (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => cart.setTipPaise(active ? 0 : amt)}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                            active
                              ? "border-[#F36A18] bg-[#F36A18]/20 text-[#FF8A24]"
                              : "border-white/10 bg-[#101010] text-[#F2E8D8]/75 hover:text-white"
                          }`}
                        >
                          {fmt(amt)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>

        {/* Drawer Footer */}
        {cart.items.length > 0 ? (
          <div className="border-t border-white/10 bg-[#1B1917] p-5 space-y-3">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-[#F2E8D8]/75">
                <span>Items Subtotal</span>
                <span>{fmt(cart.subtotalPaise)}</span>
              </div>
              {msEval.discountPaise > 0 ? (
                <div className="flex justify-between text-emerald-400 font-semibold">
                  <span>Milestone Discount</span>
                  <span>-{fmt(msEval.discountPaise)}</span>
                </div>
              ) : null}
              {freeGiftItems.length > 0 ? (
                <>
                  <div className="flex justify-between text-[#F2E8D8]/65">
                    <span>Free Gift{freeGiftItems.length > 1 ? `s (${freeGiftItems.length})` : `: ${freeGiftItems[0].name}`}</span>
                    <span className="line-through">{fmt(freeGiftSavingsPaise)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-emerald-400">
                    <span>Free Gift Savings</span>
                    <span>-{fmt(freeGiftSavingsPaise)}</span>
                  </div>
                </>
              ) : null}
              {cart.fulfillment === "delivery" ? (
                <div className="flex justify-between text-[#F2E8D8]/75">
                  <span>{msEval.freeDelivery ? "Milestone Delivery" : `Home Delivery${areaResolved.area ? ` (${areaResolved.area.areaName})` : ""}`}</span>
                  <span className={deliveryFeePaise === 0 ? "font-bold text-emerald-400" : ""}>
                    {deliveryFeePaise === 0 ? "FREE" : fmt(deliveryFeePaise)}
                  </span>
                </div>
              ) : null}
              {cart.tipPaise > 0 && ck.enableTipping ? (
                <div className="flex justify-between text-[#F2E8D8]/75">
                  <span>Kitchen Tip</span>
                  <span>{fmt(cart.tipPaise)}</span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-white/10 pt-2 text-sm font-extrabold text-[#F2E8D8]">
                <span>Estimated Total</span>
                <span>{fmt(payableEstimate)}</span>
              </div>
            </div>

            {cart.fulfillment === "delivery" && ck.minDeliveryOrderPaise > 0 && cart.subtotalPaise < ck.minDeliveryOrderPaise ? (
              <p className="rounded-xl bg-amber-500/15 px-3 py-2 text-center text-xs font-semibold text-amber-300">
                Add {fmt(ck.minDeliveryOrderPaise - cart.subtotalPaise)} more to meet the {fmt(ck.minDeliveryOrderPaise)} minimum for Home Delivery.
              </p>
            ) : null}

            <button
              type="button"
              onClick={() => {
                cart.closeDrawer();
                router.push("/onlineorders/order?checkout=1");
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:brightness-110"
              style={{ backgroundColor: config.brand.primaryColor || "#F36A18" }}
            >
              Proceed to Checkout <ArrowRight className="size-4" />
            </button>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
