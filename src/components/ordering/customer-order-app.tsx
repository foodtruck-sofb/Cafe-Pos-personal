"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, Clock, ChevronRight, RotateCcw, ShieldCheck, Sparkles, Type, Utensils, Contrast } from "lucide-react";
import type { ChannelMenu, MenuProduct } from "@/server/services/menu";
import { calculateOrder } from "@/lib/order-calc";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import { ProductDialog, type CartLine } from "@/components/pos/product-dialog";
import { UpiQrCard, type DirectUpiDetails } from "@/components/pos/upi-qr-card";
import { ProductCard } from "@/components/ui/product-card";
import { CartRow } from "@/components/ui/cart-row";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/client";
import { ChefMascot, TruckMascot, IngredientMascot, ConfettiBurst } from "@/components/kiosk/mascots";

export type PlaceOrderResult =
  | { ok: true; data: { orderNumber: string; publicToken: string; status: string; totalPaise: number } }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export type PlaceOrderInput = {
  idempotencyKey: string;
  items: { variantId: string; quantity: number; modifierOptionIds: string[]; notes?: string }[];
  customerName: string;
  customerPhone?: string;
  marketingConsent: boolean;
  notes?: string;
};

type Mode = "kiosk" | "qr";
type Step = "welcome" | "menu" | "review" | "done";

/**
 * Customer self-ordering for both the kiosk (touch screen, idle reset) and QR (customer's phone).
 * Prices shown are a preview; the server re-prices every order.
 *
 * Animation system:
 * - Welcome screen: staggered reveal + floating decorative elements
 * - Menu: staggered product card reveals on category change
 * - Cart: slide-up drawer with pop confirmation on add
 * - Confirmation: burst success animation + order number reveal
 * - All animations respect prefers-reduced-motion
 */
export function CustomerOrderApp({
  mode,
  menu,
  businessName,
  welcomeMessage,
  pickupInstructions,
  idleTimeoutSeconds = 90,
  payAtCounterOnly,
  sendsToKitchenBeforePayment,
  directUpi,
  placeOrder,
  onDone,
}: {
  mode: Mode;
  menu: ChannelMenu;
  businessName: string;
  welcomeMessage?: string | null;
  pickupInstructions?: string | null;
  idleTimeoutSeconds?: number;
  payAtCounterOnly: boolean;
  sendsToKitchenBeforePayment: boolean;
  directUpi?: DirectUpiDetails | null;
  placeOrder: (input: PlaceOrderInput) => Promise<PlaceOrderResult>;
  onDone?: (token: string) => void;
}) {
  const toast = useToast();
  const [step, setStep] = useState<Step>(mode === "kiosk" ? "welcome" : "menu");
  const [cart, setCart] = useState<CartLine[]>([]);
  // Keys currently playing the exit animation before unmount.
  const [removingKeys, setRemovingKeys] = useState<Set<string>>(new Set());
  const [categoryId, setCategoryId] = useState(menu.categories[0]?.id ?? "");
  const [selected, setSelected] = useState<MenuProduct | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ orderNumber: string; totalPaise: number; status: string; token: string } | null>(null);
  const [large, setLarge] = useState(false);
  const [contrast, setContrast] = useState(false);
  const [orderKey, setOrderKey] = useState(() => crypto.randomUUID());
  // Brief add-to-cart confirmation burst on the touched product card.
  const [burstProductId, setBurstProductId] = useState<string | null>(null);
  const [confetti, setConfetti] = useState(false);
  const lastActivity = useRef(0);
  const fmt = useCallback((p: number) => formatMoney(p, menu.currency, menu.locale), [menu.currency, menu.locale]);
  const category = menu.categories.find((c) => c.id === categoryId) ?? menu.categories[0];

  const reset = useCallback(() => {
    setCart([]);
    setRemovingKeys(new Set());
    setName("");
    setPhone("");
    setConsent(false);
    setNotes("");
    setError(null);
    setResult(null);
    setSelected(null);
    setOrderKey(crypto.randomUUID());
    setBurstProductId(null);
    setStep(mode === "kiosk" ? "welcome" : "menu");
  }, [mode]);

  // Kiosk: clear the previous customer's cart after inactivity or after the confirmation screen.
  useEffect(() => {
    if (mode !== "kiosk") return;
    lastActivity.current = Date.now();
    const touch = () => (lastActivity.current = Date.now());
    window.addEventListener("pointerdown", touch);
    window.addEventListener("keydown", touch);
    const t = setInterval(() => {
      const idle = (Date.now() - lastActivity.current) / 1000;
      if (step === "done" && idle > 20) reset();
      else if (step !== "welcome" && step !== "done" && idle > idleTimeoutSeconds) reset();
    }, 2000);
    return () => {
      clearInterval(t);
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
    };
  }, [mode, step, idleTimeoutSeconds, reset]);

  const totals = useMemo(
    () =>
      cart.length
        ? calculateOrder({
            lines: cart.map((l) => ({ key: l.key, quantity: l.quantity, unitPricePaise: l.unitPricePaise, rates: l.rates })),
            charges: menu.channel.packagingChargePaise ? [{ key: "pk", name: "Packaging", amountPaise: menu.channel.packagingChargePaise, rates: menu.chargeTaxRates }] : [],
            pricesIncludeTax: menu.pricesIncludeTax,
            roundToRupee: menu.roundToRupee,
          })
        : null,
    [cart, menu],
  );
  const count = cart.reduce((a, l) => a + l.quantity, 0);

  const addLine = (line: Omit<CartLine, "key">) => {
    setCart((prev) => {
      const same = prev.find((l) => l.variantId === line.variantId && l.modifierOptionIds.join() === line.modifierOptionIds.join() && (l.notes ?? "") === (line.notes ?? ""));
      if (same) return prev.map((l) => (l === same ? { ...l, quantity: Math.min(20, l.quantity + line.quantity) } : l));
      return [...prev, { ...line, key: crypto.randomUUID() }];
    });
    setBurstProductId(line.productId);
    setTimeout(() => setBurstProductId(null), 600);
    toast({ tone: "success", message: `${line.quantity}× ${line.name} added` });
  };

  const tap = (p: MenuProduct) => {
    if (!p.available) return;
    if (p.variants.length === 1 && p.modifierGroups.length === 0) {
      const v = p.variants[0];
      addLine({ productId: p.id, variantId: v.id, name: p.displayName, variantName: null, unitPricePaise: v.pricePaise, modifierOptionIds: [], modifierNames: [], quantity: 1, rates: p.taxRates });
    } else setSelected(p);
  };

  const removeItem = (key: string) => {
    setRemovingKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    setTimeout(() => {
      setCart((prev) => prev.filter((l) => l.key !== key));
      setRemovingKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }, 160);
  };

  const changeQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev.map((l) => (l.key === key ? { ...l, quantity: Math.min(20, Math.max(1, l.quantity + delta)) } : l)),
    );
  };

  const submit = async () => {
    if (!name.trim()) return setError("Please enter a name so we can call you when it's ready.");
    setSubmitting(true);
    setError(null);
    try {
      const res = await placeOrder({
        idempotencyKey: orderKey,
        items: cart.map((l) => ({ variantId: l.variantId, quantity: l.quantity, modifierOptionIds: l.modifierOptionIds, notes: l.notes })),
        customerName: name.trim(),
        customerPhone: phone.trim() || undefined,
        marketingConsent: consent,
        notes: notes.trim() || undefined,
      });
      if (res.ok) {
        setResult({ orderNumber: res.data.orderNumber, totalPaise: res.data.totalPaise, status: res.data.status, token: res.data.publicToken });
        setConfetti(true);
        setStep("done");
        lastActivity.current = Date.now();
        onDone?.(res.data.publicToken);
      } else setError(res.error);
    } catch {
      setError("We couldn't reach the server. Please try again, or order at the counter.");
    } finally {
      setSubmitting(false);
    }
  };

  const big = mode === "kiosk" || large;

  return (
    <div className={cn("flex min-h-dvh flex-col bg-canvas selection:bg-brand-100", big && "text-lg", contrast && "bg-white contrast-125")}>
      {/* Header */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-brand-900/30 bg-gradient-to-r from-brand-950 via-brand-900 to-brand-950 px-4 py-3 text-white shadow-lg ft-slide-down">
        <div className="flex items-center gap-3">
          {step === "review" ? (
            <button
              onClick={() => setStep("menu")}
              aria-label="Back to menu"
              className="flex size-10 items-center justify-center rounded-xl bg-white/10 text-white ft-press transition hover:bg-white/20"
            >
              <ArrowLeft className="size-5" />
            </button>
          ) : (
            <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30 ft-press ft-float">
              <Utensils className="size-5" />
            </div>
          )}
          <div>
            <p className="min-w-0 font-bold tracking-tight text-white font-[family-name:var(--font-display)]">{businessName}</p>
            <p className="text-xs font-medium text-emerald-300/80">
              {mode === "kiosk" ? "Self-Service Ordering Kiosk" : "Direct Mobile Order"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setLarge((v) => !v)}
            aria-pressed={large}
            aria-label="Toggle large text accessibility"
            title="Larger text"
            className={cn("flex size-10 items-center justify-center rounded-xl ft-press transition hover:bg-white/10", large ? "bg-white/25 text-white" : "text-brand-200")}
          >
            <Type className="size-5" />
          </button>
          <button
            onClick={() => setContrast((v) => !v)}
            aria-pressed={contrast}
            aria-label="Toggle high contrast accessibility"
            title="High contrast"
            className={cn("flex size-10 items-center justify-center rounded-xl ft-press transition hover:bg-white/10", contrast ? "bg-white/25 text-white" : "text-brand-200")}
          >
            <Contrast className="size-5" />
          </button>
          {mode === "kiosk" && step !== "welcome" ? (
            <button
              onClick={reset}
              className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white ft-press transition hover:bg-white/20"
            >
              <RotateCcw className="size-3.5" />
              Start over
            </button>
          ) : null}
        </div>
      </header>

      {/* STEP 1: Welcome (kiosk) */}
      {step === "welcome" ? (
        <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-brand-950 via-brand-900 to-brand-950 px-6 text-center text-white ft-welcome-burst">
          {/* Decorative floating gradients */}
          <div className="pointer-events-none absolute -top-40 size-[700px] rounded-full bg-emerald-500/10 blur-[120px] ft-float" style={{ animationDelay: "0s" }} />
          <div className="pointer-events-none absolute -bottom-40 size-[700px] rounded-full bg-accent-500/6 blur-[120px] ft-float" style={{ animationDelay: "1.5s" }} />
          <div className="pointer-events-none absolute top-1/3 left-10 size-[400px] rounded-full bg-brand-600/10 blur-[100px] ft-float" style={{ animationDelay: "3s" }} />

          <div className="relative z-10 flex max-w-xl flex-col items-center gap-6 ft-reveal">
            {/* Mascot lineup on welcome */}
            <div className="flex items-end gap-4 mt-4 mb-2">
              <ChefMascot className="chef-wave" />
              <TruckMascot className="truck-bounce" />
            </div>

            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-4 py-1.5 text-sm font-semibold tracking-wide text-emerald-300 ft-shimmer">
              <Sparkles className="size-4" /> Freshly prepared on the truck
            </span>

            <div className="space-y-2">
              <h1 className="text-4xl font-black tracking-tight sm:text-6xl font-[family-name:var(--font-display)]">
                {welcomeMessage || `Welcome to ${businessName}`}
              </h1>
              <p className="text-lg text-brand-200 sm:text-xl max-w-md">
                Order directly from our kitchen and skip the queue.
              </p>
            </div>

            <button
              onClick={() => setStep("menu")}
              className="group relative flex w-full max-w-md items-center justify-center gap-3 rounded-3xl bg-accent-500 py-6 text-2xl font-bold text-white shadow-2xl shadow-accent-500/40 ft-press transition-all hover:bg-accent-600 hover:shadow-accent-500/50 active:scale-98 ft-cart-pop"
            >
              <span>Tap to Start Order</span>
              <ChevronRight className="size-7 transition-transform group-hover:translate-x-1" />
            </button>

            <div className="grid grid-cols-3 gap-3 pt-6 text-xs text-brand-200/90 sm:text-sm">
              <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-white/5 p-3 text-center">
                <span className="flex size-7 items-center justify-center rounded-full bg-emerald-500/20 font-bold text-emerald-300">1</span>
                <span className="font-medium">Browse menu</span>
              </div>
              <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-white/5 p-3 text-center">
                <span className="flex size-7 items-center justify-center rounded-full bg-emerald-500/20 font-bold text-emerald-300">2</span>
                <span className="font-medium">Customize meal</span>
              </div>
              <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-white/5 p-3 text-center">
                <span className="flex size-7 items-center justify-center rounded-full bg-emerald-500/20 font-bold text-emerald-300">3</span>
                <span className="font-medium">Pick up with #</span>
              </div>
            </div>

            <p className="text-xs text-brand-300/70 max-w-md">
              {pickupInstructions || "Pay at the counter · Collect your fresh food when your order number is called"}
            </p>
          </div>
        </div>
      ) : null}

      {/* STEP 2: Menu */}
      {step === "menu" ? (
        <>
          {menu.categories.length === 0 ? (
            <div className="flex-1 px-6 pt-12">
              <EmptyState
                icon={<Utensils className="size-12 opacity-40" />}
                title="Kitchen currently resting"
                description="Ordering is not available right now. Please order at the counter."
              />
            </div>
          ) : (
            <>
              <nav aria-label="Categories" className="sticky top-0 z-20 flex gap-2 overflow-x-auto border-b border-line bg-surface/95 px-4 py-2.5 ft-slide-down">
                {menu.categories.map((c) => {
                  const isActive = category?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      onClick={() => setCategoryId(c.id)}
                      aria-pressed={isActive}
                      className={cn(
                        "flex shrink-0 items-center gap-2 rounded-full px-5 font-medium ft-press transition-all active:scale-95 ft-card-hover",
                        big ? "h-14 text-lg" : "h-11 text-sm",
                        isActive
                          ? "bg-brand-700 text-white shadow-sm shadow-brand-700/20"
                          : "border border-line bg-canvas text-ink hover:bg-brand-50 hover:border-brand-300",
                      )}
                    >
                      {c.name}
                      <span className={cn("flex size-5 items-center justify-center rounded-full text-[11px] font-bold", isActive ? "bg-white/20 text-white" : "bg-surface text-muted border border-line")}>
                        {c.products.length}
                      </span>
                    </button>
                  );
                })}
              </nav>

              <main className="flex-1 px-3 sm:px-4 pt-3 sm:pt-4 pb-44">
                {/* Decorative ingredient mascots above menu grid */}
                {mode === "kiosk" && (
                  <div className="mb-3 flex justify-center gap-2 ft-reveal">
                    <IngredientMascot type="tomato" size="sm" className="ingredient-float" style={{ animationDelay: "0ms" }} />
                    <IngredientMascot type="broccoli" size="sm" className="ingredient-wiggle" style={{ animationDelay: "400ms" }} />
                    <IngredientMascot type="cheese" size="sm" className="ingredient-float" style={{ animationDelay: "800ms" }} />
                    <IngredientMascot type="bun" size="sm" className="ingredient-wiggle" style={{ animationDelay: "1.2s" }} />
                  </div>
                )}
                <ul className={cn("grid gap-3 sm:gap-4", mode === "kiosk" ? "grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5" : "grid-cols-1 min-[500px]:grid-cols-2")}>
                  {category?.products.map((p, index) => {
                    const price = Math.min(...p.variants.map((v) => v.pricePaise));
                    const hasOptions = p.variants.length > 1 || p.modifierGroups.length > 0;
                    const isBurst = burstProductId === p.id;
                    // Staggered reveal: delay increases with index + category version bump
                    const staggerMs = index * 60;
                    return (
                      <li key={p.id} className={cn(isBurst && "ft-confirm-burst", "ft-kiosk-card-appear")} style={{ animationDelay: `${staggerMs}ms` }}>
                        <ProductCard
                          product={p}
                          size={mode === "kiosk" ? "large" : "comfortable"}
                          hasOptions={hasOptions}
                          pricePaise={price}
                          currency={menu.currency}
                          locale={menu.locale}
                          onAdd={tap}
                          className={cn(isBurst && "ring-2 ring-brand-500/40")}
                          staggerDelayMs={staggerMs}
                        />
                      </li>
                    );
                  })}
                </ul>

                {category?.products.some((p) => !p.available) && (
                  <p className="mt-6 text-center text-xs text-muted">
                    Some items are currently unavailable. Look for the “Sold out” badge.
                  </p>
                )}
              </main>

              {/* Floating cart review bar */}
              {count > 0 ? (
                <div className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-surface/95 p-3 sm:p-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] shadow-2xl backdrop-blur-md ft-drawer-slide">
                  <div className="mx-auto max-w-3xl">
                    <button
                      onClick={() => setStep("review")}
                      className={cn(
                        "flex w-full items-center justify-between rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-900 px-4 sm:px-6 font-bold text-white shadow-xl ft-press transition-all hover:opacity-95 active:scale-98",
                        big ? "h-16 sm:h-20 text-lg sm:text-xl" : "h-14 text-sm sm:text-base",
                      )}
                    >
                      <span className="flex items-center gap-2 sm:gap-2.5">
                        <span className="flex size-8 sm:size-9 items-center justify-center rounded-xl bg-white/20 text-xs sm:text-sm font-extrabold">{count}</span>
                        <span>Review Order</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="font-extrabold text-emerald-300 tabular">{totals ? fmt(totals.totalPaise) : ""}</span>
                        <ChevronRight className="size-5" />
                      </span>
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </>
      ) : null}

      {/* STEP 3: Review */}
      {step === "review" && totals ? (
        <main className="mx-auto w-full max-w-2xl flex-1 px-3.5 sm:px-4 py-5 sm:py-6 pb-40 ft-fade-in">
          <div className="mb-6 flex items-center justify-between border-b border-line pb-4 text-xs font-semibold text-muted">
            <span className="flex items-center gap-1.5 text-emerald-700">
              <CheckCircle2 className="size-4" /> 1. Menu Selected
            </span>
            <span className="h-0.5 w-8 bg-emerald-600" />
            <span className="flex items-center gap-1.5 text-brand-900 font-bold">
              <span className="flex size-4 items-center justify-center rounded-full bg-brand-900 text-[10px] text-white">2</span>
              2. Review & Details
            </span>
            <span className="h-0.5 w-8 bg-line" />
            <span className="flex items-center gap-1.5 text-muted">
              <span className="flex size-4 items-center justify-center rounded-full bg-line text-[10px] text-muted">3</span>
              3. Confirmation
            </span>
          </div>

          <h1 className="mb-4 text-2xl font-extrabold tracking-tight text-ink font-[family-name:var(--font-display)]">Review Your Order</h1>

          {/* Cart items */}
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface shadow-sm">
            {cart.map((l) => (
              <CartRow
                key={l.key}
                item={{ key: l.key, name: l.name, variantName: l.variantName, modifierNames: l.modifierNames, notes: l.notes, unitPricePaise: l.unitPricePaise, quantity: l.quantity }}
                currency={menu.currency}
                locale={menu.locale}
                removing={removingKeys.has(l.key)}
                onQuantityChange={(key, delta) => changeQty(key, delta)}
                onRemove={removeItem}
              />
            ))}
            {cart.length === 0 && (
              <li className="px-4 py-6 text-center text-sm text-muted">Your cart is empty.</li>
            )}
          </ul>

          {/* Order total summary */}
          <div className="mt-5 rounded-xl border border-line bg-surface p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-muted">Order Total Summary</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Subtotal</dt>
                <dd className="font-medium text-ink">{fmt(totals.subtotalPaise)}</dd>
              </div>
              {totals.chargesPaise ? (
                <div className="flex justify-between">
                  <dt className="text-muted">Packaging</dt>
                  <dd className="font-medium text-ink">{fmt(totals.chargesPaise)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between">
                <dt className="text-muted">Tax & GST{menu.pricesIncludeTax ? " (included)" : ""}</dt>
                <dd className="font-medium text-ink">{fmt(totals.taxPaise)}</dd>
              </div>
              <div className="flex justify-between border-t border-line/80 pt-3 text-xl font-black text-brand-900">
                <dt>Amount to Pay</dt>
                <dd className="tabular">{fmt(totals.totalPaise)}</dd>
              </div>
            </dl>
          </div>

          {/* Pickup details */}
          <div className="mt-5 space-y-4 rounded-xl border border-line bg-surface p-5 shadow-sm">
            <h2 className="text-sm font-bold uppercase tracking-wider text-muted">Pickup Details</h2>
            <label className="block">
              <span className="mb-1.5 block text-sm font-bold text-ink">Name for Pickup *</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="given-name"
                maxLength={60}
                placeholder="e.g. Alex"
                className={cn("w-full rounded-xl border border-line bg-white px-4 font-medium transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200", big ? "h-16 text-xl" : "h-12 text-base")}
              />
              <span className="mt-1 block text-xs text-muted">We will announce this name when your food is ready.</span>
            </label>

            {mode === "qr" ? (
              <>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-bold text-ink">Mobile Number (optional)</span>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="e.g. 9876543210"
                    className="h-12 w-full rounded-xl border border-line bg-white px-4 font-medium transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
                  />
                  <span className="mt-1 block text-xs text-muted">Receive an SMS when your order is ready.</span>
                </label>
                {phone.trim() ? (
                  <label className="flex items-start gap-2.5 text-xs text-muted">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      className="mt-0.5 size-4 accent-brand-700"
                    />
                    <span>Keep me informed of truck updates & loyalty rewards.</span>
                  </label>
                ) : null}
              </>
            ) : null}

            <label className="block">
              <span className="mb-1.5 block text-sm font-bold text-ink">Kitchen Instructions (optional)</span>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={200}
                placeholder="e.g. extra crispy, sauce on the side"
                className={cn("w-full rounded-xl border border-line bg-white px-4 font-medium transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200", big ? "h-16 text-lg" : "h-12 text-sm")}
              />
            </label>
          </div>

          {error ? (
            <div role="alert" className="mt-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-red-200 text-red-900 font-bold">!</span>
              <span>{error}</span>
            </div>
          ) : null}

          {/* Sticky checkout footer */}
          <div className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-surface/95 p-3.5 sm:p-4 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] shadow-2xl backdrop-blur-md ft-drawer-slide">
            <div className="mx-auto max-w-2xl space-y-2">
              <button
                onClick={submit}
                disabled={submitting}
                className={cn(
                  "flex w-full items-center justify-center gap-2 sm:gap-3 rounded-2xl bg-gradient-to-r from-accent-500 to-accent-600 font-extrabold text-white shadow-xl shadow-accent-500/40 ft-press transition-all hover:bg-accent-600 active:scale-98 disabled:opacity-60 disabled:cursor-not-allowed",
                  big ? "h-16 sm:h-20 text-xl sm:text-2xl" : "h-14 text-base sm:text-lg",
                )}
              >
                {submitting ? (
                  <span className="flex items-center gap-2"><Spinner /> Sending to Kitchen…</span>
                ) : (
                  <>
                    <span>{payAtCounterOnly ? "Confirm & Pay at Counter" : "Place Order"}</span>
                    <span className="tabular text-brand-100">· {fmt(totals.totalPaise)}</span>
                  </>
                )}
              </button>
              <div className="flex items-center justify-center gap-1.5 text-center text-xs text-muted">
                <ShieldCheck className="size-3.5 text-emerald-600" />
                <span>
                  {sendsToKitchenBeforePayment
                    ? "Kitchen starts cooking immediately. Please pay at counter upon pickup."
                    : "Your order is dispatched once settled at the truck counter."}
                </span>
              </div>
            </div>
          </div>
        </main>
      ) : null}

      {/* STEP 4: Confirmation */}
      {step === "done" && result ? (
        <main className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-6 py-12 text-center ft-scale-in">
          <div className="pointer-events-none absolute -top-32 size-[560px] rounded-full bg-emerald-500/10 blur-[120px] ft-float" style={{ animationDelay: "0s" }} />
          <ConfettiBurst active={confetti} />
          <div className="relative z-10 flex max-w-md flex-col items-center gap-6">
            <div className="flex size-20 items-center justify-center rounded-3xl bg-emerald-100 text-emerald-700 ring-8 ring-emerald-100 shadow-lg ft-checkout-burst">
              <CheckCircle2 className="size-12" aria-hidden />
            </div>

            <div className="space-y-1">
              <h1 className="text-2xl font-black text-ink font-[family-name:var(--font-display)]">Order Sent to Kitchen!</h1>
              <p className="text-sm font-medium text-muted">Thank you, <span className="font-bold text-ink">{name}</span></p>
            </div>

            <div className="w-full rounded-2xl border-2 border-emerald-500/30 bg-gradient-to-b from-white to-emerald-50/40 p-6 shadow-xl ft-scale-in">
              <p className="text-xs font-extrabold uppercase tracking-widest text-emerald-800">Your Pickup Order Number</p>
              <p className="mt-2 text-7xl font-black tracking-tighter text-brand-950 sm:text-8xl tabular">{result.orderNumber}</p>
              <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-emerald-600/10 px-4 py-1.5 text-xs font-bold text-emerald-800">
                <Clock className="size-3.5" /> Est. Preparation: 8–12 mins
              </div>
            </div>

            <div className="w-full space-y-2 rounded-xl border border-line bg-surface p-4 text-left text-xs text-muted">
              <p className="font-bold text-ink">Next Steps:</p>
              <p className="flex items-start gap-2">
                <span className="font-bold text-brand-800">1.</span>
                <span>{result.status === "pending_payment" ? `Please pay ${fmt(result.totalPaise)} via UPI or at the counter to finalize.` : "Order is paid and being prepared."}</span>
              </p>
              <p className="flex items-start gap-2">
                <span className="font-bold text-brand-800">2.</span>
                <span>{pickupInstructions || "Keep your order number handy. We'll announce your number at the pickup window."}</span>
              </p>
            </div>

            {directUpi && result.status === "pending_payment" ? (
              <div className="w-full text-left">
                <UpiQrCard
                  directUpi={directUpi}
                  amountPaise={result.totalPaise}
                  currency={menu.currency}
                  locale={menu.locale}
                  orderNumber={result.orderNumber}
                />
              </div>
            ) : null}

            {mode === "kiosk" ? (
              <div className="w-full space-y-3 pt-4">
                <button
                  onClick={reset}
                  className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-brand-900 px-8 text-xl font-bold text-white shadow-lg ft-press transition hover:bg-brand-950 active:scale-98"
                >
                  <RotateCcw className="size-5" />
                  <span>Start New Customer Order</span>
                </button>
                <p className="text-xs text-muted">Auto-resetting kiosk in 20 seconds…</p>
              </div>
            ) : null}
          </div>
        </main>
      ) : null}

      {selected ? (
        <ProductDialog
          product={selected}
          currency={menu.currency}
          locale={menu.locale}
          onClose={() => setSelected(null)}
          onAdd={addLine}
          large={big}
        />
      ) : null}
    </div>
  );
}

function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block animate-spin rounded-full border-2 border-current border-r-transparent", className)}
    />
  );
}
