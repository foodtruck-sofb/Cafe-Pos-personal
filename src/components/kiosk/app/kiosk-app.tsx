"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CloudOff, RotateCcw } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";
import { applyOrder, type LanguageCode } from "@/lib/kiosk-config";
import type { ChannelMenu, MenuProduct } from "@/server/services/menu";
import type { KioskRuntime } from "@/server/services/kiosk/config";
import { ProductDialog, type CartLine } from "@/components/pos/product-dialog";
import type { DirectUpiDetails } from "@/components/pos/upi-qr-card";
import { kioskOrderAction, kioskOrderStatusAction, kioskQuoteAction } from "@/app/kiosk/actions";
import { KioskMenu } from "../kiosk-menu";
import type { ChefHandle } from "../chef";
import { useKioskRuntime } from "./use-kiosk-runtime";
import { makeTexts, mediaUrl, PROTECTED_STEPS, themeStyle, type Step } from "./kiosk-shared";
import { AttractScreen, useAttractSlides, WelcomeScreen } from "./attract-screens";
import { CartScreen, ConfirmationScreen, DetailsScreen, FailedScreen, MaintenanceScreen, PaymentScreen, StillThere, type PayMethod, type QuoteState } from "./checkout-screens";

type Placed = { orderNumber: string; token: string; totalPaise: number; status: string };
const STILL_THERE_SECONDS = 15;
const CONFIRMATION_RESET_SECONDS = 30;
const UPI_WAIT_SECONDS = 180;

export function KioskApp(props: {
  menu: ChannelMenu;
  runtime: KioskRuntime;
  businessName: string;
  pickupInstructions: string | null;
  payAtCounter: boolean;
  directUpi: DirectUpiDetails | null;
  preview: boolean;
  previewScreen: string | null;
  previewLanguage: string | null;
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("welcome");
  const canApply = step === "welcome" || step === "attract";
  const { runtime, offline } = useKioskRuntime(props.runtime, canApply, props.preview);
  const cfg = runtime.config;
  const [language, setLanguage] = useState<LanguageCode>((props.previewLanguage as LanguageCode) || cfg.behavior.defaultLanguage);
  const t = useMemo(() => makeTexts(cfg, language), [cfg, language]);
  const fmt = useCallback((p: number) => formatMoney(p, props.menu.currency, props.menu.locale), [props.menu.currency, props.menu.locale]);
  const motion = cfg.theme.animation;
  const chefRef = useRef<ChefHandle>(null);
  const doneChefRef = useRef<ChefHandle>(null);

  /* ---------- menu as the kiosk shows it (display settings over live records) ---------- */
  const menu = useMemo<ChannelMenu>(() => {
    const d = cfg.display;
    const hidden = new Set(d.hiddenProductIds);
    const img = (p: MenuProduct) => mediaUrl(runtime, d.productImages[p.id])?.url ?? p.imageUrl;
    const categories = applyOrder(props.menu.categories, d.categoryOrder)
      .map((c) => ({ ...c, products: applyOrder(c.products.filter((p) => !hidden.has(p.id)), d.productOrder[c.id] ?? []).map((p) => ({ ...p, imageUrl: img(p) })) }))
      .filter((c) => c.products.length > 0);
    return { ...props.menu, categories };
  }, [props.menu, cfg.display, runtime]);
  const allProducts = useMemo(() => menu.categories.flatMap((c) => c.products), [menu]);
  const featured = useMemo(() => {
    const byId = new Map(allProducts.map((p) => [p.id, p]));
    const picked = cfg.display.featuredProductIds.map((id) => byId.get(id)).filter((p): p is MenuProduct => !!p && p.available);
    if (picked.length) return picked;
    // Nothing chosen in Studio: prefer dishes with photos, then any available dish (cards show mascot art).
    const available = allProducts.filter((p) => p.available);
    return [...available.filter((p) => p.imageUrl), ...available.filter((p) => !p.imageUrl)].slice(0, 4);
  }, [allProducts, cfg.display.featuredProductIds]);
  const categoryMeta = useMemo(
    () =>
      Object.fromEntries(
        menu.categories.map((c) => [c.id, { imageUrl: mediaUrl(runtime, cfg.display.categoryImages[c.id])?.url ?? null, badge: cfg.display.categoryBadges[c.id], description: cfg.display.categoryDescriptions[c.id] }]),
      ),
    [menu, runtime, cfg.display],
  );
  const images = useMemo(() => new Map(allProducts.map((p) => [p.id, p.imageUrl])), [allProducts]);
  const slides = useAttractSlides(runtime, menu, featured, fmt, t);

  /* ---------- order state (cleared on every reset) ---------- */
  const [cart, setCart] = useState<CartLine[]>([]);
  const [removingKeys, setRemovingKeys] = useState<Set<string>>(new Set());
  const [startCat, setStartCat] = useState<string | null>(null);
  const [menuKey, setMenuKey] = useState(0);
  const [selected, setSelected] = useState<MenuProduct | null>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [coupon, setCoupon] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [quote, setQuote] = useState<QuoteState>({ loading: false, data: null, error: null });
  const [mode, setMode] = useState<"takeaway" | "dine_in">(cfg.behavior.serviceModes[0]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [note, setNote] = useState("");
  const [orderKey, setOrderKey] = useState(() => crypto.randomUUID());
  const [submitting, setSubmitting] = useState<PayMethod | null>(null);
  const [method, setMethod] = useState<PayMethod | null>(null);
  const [placed, setPlaced] = useState<Placed | null>(null);
  const [orderStatus, setOrderStatus] = useState<{ status: string; paymentStatus: string; paidPaise: number } | null>(null);
  const [upiWaiting, setUpiWaiting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [large, setLarge] = useState(false);
  const [stillThere, setStillThere] = useState<number | null>(null);
  const [resetIn, setResetIn] = useState(CONFIRMATION_RESET_SECONDS);
  const lastActivity = useRef(0);

  const reset = useCallback(() => {
    setCart([]);
    setRemovingKeys(new Set());
    setStartCat(null);
    setSelected(null);
    setEditingKey(null);
    setCoupon(null);
    setCouponError(null);
    setQuote({ loading: false, data: null, error: null });
    setMode(cfg.behavior.serviceModes[0]);
    setName("");
    setPhone("");
    setConsent(false);
    setNote("");
    setOrderKey(crypto.randomUUID());
    setSubmitting(null);
    setMethod(null);
    setPlaced(null);
    setOrderStatus(null);
    setUpiWaiting(false);
    setFailure(null);
    setLarge(false);
    setStillThere(null);
    setLanguage(cfg.behavior.defaultLanguage);
    setStep("welcome");
  }, [cfg.behavior.serviceModes, cfg.behavior.defaultLanguage]);

  const startOrder = useCallback((target?: { categoryId?: string | null; productId?: string | null }) => {
    const product = target?.productId ? allProducts.find((p) => p.id === target.productId && p.available) : undefined;
    setStartCat(product?.categoryId ?? target?.categoryId ?? null);
    setMenuKey((k) => k + 1);
    setStep("menu");
    if (product && (product.variants.length > 1 || product.modifierGroups.length > 0)) setSelected(product);
  }, [allProducts]);

  /* ---------- preview: jump straight to a screen with clearly-labelled sample state ---------- */
  useEffect(() => {
    if (!props.preview || !props.previewScreen) return;
    const requested = props.previewScreen;
    const s = (requested === "categories" ? "menu" : requested) as Step;
    const sample = allProducts.filter((p) => p.available).slice(0, 2);
    const t = setTimeout(() => {
      if (["cart", "details", "payment", "confirmation", "failed"].includes(s)) {
        setCart(sample.map((p, i) => ({ key: `preview-${p.id}`, productId: p.id, variantId: p.variants[0].id, name: p.displayName, variantName: null, unitPricePaise: p.variants[0].pricePaise, modifierOptionIds: [], modifierNames: [], quantity: i + 1, rates: p.taxRates })));
      }
      if (s === "confirmation") setPlaced({ orderNumber: "PREVIEW", token: "preview-token", totalPaise: sample.reduce((a, p, i) => a + p.variants[0].pricePaise * (i + 1), 0), status: "confirmed" });
      if (["attract", "welcome", "menu", "cart", "details", "payment", "confirmation", "failed", "maintenance"].includes(s)) setStep(s);
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once for the requested preview screen
  }, []);

  /* ---------- cart ---------- */
  const addLine = useCallback((line: Omit<CartLine, "key">) => {
    setCart((prev) => {
      const base = editingKey ? prev.filter((l) => l.key !== editingKey) : prev;
      const same = base.find((l) => l.variantId === line.variantId && l.modifierOptionIds.join() === line.modifierOptionIds.join() && (l.notes ?? "") === (line.notes ?? ""));
      if (same) return base.map((l) => (l === same ? { ...l, quantity: Math.min(20, l.quantity + line.quantity) } : l));
      return [...base, { ...line, key: crypto.randomUUID() }];
    });
    setEditingKey(null);
    chefRef.current?.cheer(line.quantity > 1 ? `${line.quantity}× yum!` : "Yum!");
  }, [editingKey]);
  const changeQty = (key: string, delta: number) => setCart((prev) => prev.map((l) => (l.key === key ? { ...l, quantity: Math.min(20, Math.max(1, l.quantity + delta)) } : l)));
  const removeItem = (key: string) => {
    setRemovingKeys((p) => new Set(p).add(key));
    setTimeout(() => {
      setCart((prev) => prev.filter((l) => l.key !== key));
      setRemovingKeys((p) => {
        const n = new Set(p);
        n.delete(key);
        return n;
      });
    }, 160);
  };
  const count = cart.reduce((a, l) => a + l.quantity, 0);
  // Running item total for the rail only; the payable amount always comes from the server quote.
  const itemsSubtotal = cart.reduce((a, l) => a + l.unitPricePaise * l.quantity, 0);

  // Server quote: the only source of the payable amount shown on cart/details/payment.
  const cartSig = JSON.stringify(cart.map((l) => [l.variantId, l.quantity, l.modifierOptionIds])) + (coupon ?? "");
  useEffect(() => {
    if (!cart.length || !["cart", "details", "payment"].includes(step)) return;
    let cancelled = false;
    const tm = setTimeout(async () => {
      setQuote((q) => ({ ...q, loading: true, error: null }));
      const res = await kioskQuoteAction({ items: cart.map((l) => ({ variantId: l.variantId, quantity: l.quantity, modifierOptionIds: l.modifierOptionIds, notes: l.notes })), couponCode: coupon ?? undefined }).catch(() => null);
      if (cancelled) return;
      if (res?.ok) setQuote({ loading: false, data: res.data, error: null });
      else if (res && coupon) {
        // Invalid code: keep the message next to the code field, drop the code and requote without it.
        setCouponError(res.error);
        setCoupon(null);
      } else setQuote({ loading: false, data: null, error: res ? res.error : "Can't reach the kitchen right now. Please order at the counter." });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(tm);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cartSig captures the cart contents
  }, [cartSig, step]);

  /* ---------- placing the order ---------- */
  const methods: PayMethod[] = [...(props.payAtCounter || props.preview ? (["counter"] as const) : []), ...(props.directUpi ? (["upi"] as const) : [])];
  const submit = async (m: PayMethod) => {
    if (submitting) return;
    setMethod(m);
    setSubmitting(m);
    setFailure(null);
    try {
      const res = await kioskOrderAction({
        idempotencyKey: orderKey,
        items: cart.map((l) => ({ variantId: l.variantId, quantity: l.quantity, modifierOptionIds: l.modifierOptionIds, notes: l.notes })),
        customerName: name.trim() || "Guest",
        customerPhone: phone.trim() || undefined,
        marketingConsent: consent && !!phone.trim(),
        notes: note.trim() || undefined,
        couponCode: coupon ?? undefined,
        fulfillment: mode,
      });
      if (res.ok) {
        setPlaced({ orderNumber: res.data.orderNumber, token: res.data.publicToken, totalPaise: res.data.totalPaise, status: res.data.status });
        lastActivity.current = Date.now();
        if (m === "upi") setUpiWaiting(true);
        else {
          setResetIn(CONFIRMATION_RESET_SECONDS);
          setStep("confirmation");
        }
      } else {
        setFailure(res.error);
        setStep("failed");
      }
    } catch {
      // Unknown outcome: retrying with the same key returns the existing order instead of creating another.
      setFailure("We lost the connection while sending your order.");
      setStep("failed");
    } finally {
      setSubmitting(null);
    }
  };

  // Poll the verified payment/order status after the order exists.
  useEffect(() => {
    if (!placed || props.preview || !(upiWaiting || step === "confirmation")) return;
    let alive = true;
    const poll = async () => {
      const res = await kioskOrderStatusAction({ token: placed.token }).catch(() => null);
      if (alive && res?.ok) setOrderStatus({ status: res.data.status, paymentStatus: res.data.paymentStatus, paidPaise: res.data.paidPaise });
    };
    void poll();
    const tm = setInterval(poll, 4000);
    return () => {
      alive = false;
      clearInterval(tm);
    };
  }, [placed, upiWaiting, step, props.preview]);

  // UPI wait: confirmed → confirmation; no confirmation within the window → payment-uncertain screen.
  useEffect(() => {
    if (!upiWaiting) return;
    if (orderStatus?.paymentStatus === "paid") {
      const tm = setTimeout(() => {
        setUpiWaiting(false);
        setResetIn(CONFIRMATION_RESET_SECONDS);
        setStep("confirmation");
      }, 1200);
      return () => clearTimeout(tm);
    }
    const tm = setTimeout(() => {
      setUpiWaiting(false);
      setFailure("We couldn't confirm your UPI payment yet.");
      setStep("failed");
    }, UPI_WAIT_SECONDS * 1000);
    return () => clearTimeout(tm);
  }, [upiWaiting, orderStatus?.paymentStatus]);

  useEffect(() => {
    if (step !== "confirmation") return;
    const tm = setTimeout(() => doneChefRef.current?.cheer("Order placed!"), 700);
    return () => clearTimeout(tm);
  }, [step]);

  /* ---------- idle handling ---------- */
  useEffect(() => {
    lastActivity.current = Date.now();
    const touch = () => {
      lastActivity.current = Date.now();
      setStillThere(null);
    };
    window.addEventListener("pointerdown", touch);
    window.addEventListener("keydown", touch);
    return () => {
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
    };
  }, []);
  useEffect(() => {
    if (props.preview) return;
    const tm = setInterval(() => {
      const idle = (Date.now() - lastActivity.current) / 1000;
      if (step === "welcome" && idle > cfg.behavior.attractAfterSeconds) setStep("attract");
      else if (step === "confirmation") {
        const left = Math.max(0, CONFIRMATION_RESET_SECONDS - Math.floor(idle));
        setResetIn(left);
        if (left === 0) reset();
      } else if (step === "failed" && idle > cfg.behavior.idleSeconds * 2) reset();
      else if (step === "menu" || step === "cart" || ((PROTECTED_STEPS.includes(step) && !submitting && !upiWaiting))) {
        // Checkout steps get double the time; never during submission or while waiting for payment.
        const limit = cfg.behavior.idleSeconds * (PROTECTED_STEPS.includes(step) ? 2 : 1);
        if (idle > limit + STILL_THERE_SECONDS) reset();
        else if (idle > limit) setStillThere(Math.ceil(limit + STILL_THERE_SECONDS - idle));
      }
    }, 1000);
    return () => clearInterval(tm);
  }, [step, cfg.behavior.attractAfterSeconds, cfg.behavior.idleSeconds, submitting, upiWaiting, reset, props.preview]);

  // Maintenance: shown immediately when idle; a customer already checking out is allowed to finish (server still refuses new orders).
  const maintenance = runtime.maintenance.enabled && (canApply || step === "menu" || step === "cart" || step === "maintenance");
  useEffect(() => {
    if (!runtime.maintenance.enabled && step === "maintenance") {
      const tm = setTimeout(reset, 0);
      return () => clearTimeout(tm);
    }
  }, [runtime.maintenance.enabled, step, reset]);

  // Refresh live menu (prices, sold-out) every 5 minutes while idle.
  useEffect(() => {
    if (props.preview) return;
    const tm = setInterval(() => canApply && router.refresh(), 5 * 60_000);
    return () => clearInterval(tm);
  }, [router, canApply, props.preview]);

  const transition = motion === "off" ? "" : `km-screen-${cfg.theme.transition}`;
  const totalPaise = quote.data?.totalPaise ?? 0;

  let body: React.ReactNode;
  if (maintenance || step === "maintenance") {
    body = <MaintenanceScreen t={t} message={runtime.maintenance.message} reopensAt={runtime.maintenance.reopensAt} illustration={mediaUrl(runtime, cfg.screens.maintenance.mediaId)} />;
  } else if (step === "attract") {
    body = <AttractScreen slides={slides} onStart={startOrder} motion={motion} showMascot={cfg.theme.showMascot} />;
  } else if (step === "welcome") {
    body = (
      <WelcomeScreen runtime={runtime} t={t} businessName={props.businessName} menu={menu} featured={featured} fmt={fmt} language={language} onLanguage={setLanguage} large={large} onLarge={() => setLarge((v) => !v)} onStart={startOrder} motion={motion} />
    );
  } else {
    body = (
      <div className="flex min-h-dvh flex-col bg-canvas">
        <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-3 border-b border-line bg-white/95 px-5 backdrop-blur sm:px-8">
          <span className="flex items-center gap-2 text-lg font-black text-ink"><span className="grid size-9 place-items-center rounded-xl bg-brand-800 text-sm text-white">GF</span>{props.businessName}</span>
          <div className="flex items-center gap-2">
            {offline ? <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-sm font-semibold text-amber-800"><CloudOff className="size-4" /> Offline</span> : null}
            {step !== "confirmation" && !submitting && !upiWaiting ? (
              <button type="button" onClick={() => (cart.length ? confirm("Start over? Your order will be cleared.") && reset() : reset())} className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-base font-bold text-ink ring-1 ring-line hover:bg-canvas">
                <RotateCcw className="size-4" /> Start over
              </button>
            ) : null}
          </div>
        </header>
        <div key={step} className={cn("flex flex-1 flex-col", transition)}>
          {step === "menu" ? (
            <KioskMenu
              key={menuKey}
              menu={menu}
              cart={cart}
              removingKeys={removingKeys}
              totalPaise={itemsSubtotal}
              totalLabel="Items"
              fmt={fmt}
              startCategoryId={startCat}
              chefRef={chefRef}
              addLine={addLine}
              customize={setSelected}
              changeQty={changeQty}
              removeItem={removeItem}
              onReview={() => setStep("cart")}
              copy={{ headline: t("categories", "headline"), subheadline: t("categories", "subheadline"), soldOut: t("products", "soldOutLabel"), showDescriptions: cfg.screens.products.showDescriptions }}
              categoryMeta={categoryMeta}
              showChef={cfg.theme.showMascot}
              banner={<MenuBanner runtime={runtime} onOpen={startOrder} />}
            />
          ) : null}
          {step === "cart" ? (
            <CartScreen
              t={t}
              cart={cart}
              images={images}
              removingKeys={removingKeys}
              fmt={fmt}
              quote={quote}
              couponsEnabled={cfg.behavior.couponsEnabled}
              couponCode={coupon}
              onCoupon={(c) => {
                setCouponError(null);
                setCoupon(c);
              }}
              couponError={couponError}
              changeQty={changeQty}
              removeItem={removeItem}
              editItem={(l) => {
                const p = allProducts.find((x) => x.id === l.productId);
                if (!p) return;
                setEditingKey(l.key);
                setSelected(p);
              }}
              clear={reset}
              onBack={() => setStep("menu")}
              onNext={() => setStep("details")}
            />
          ) : null}
          {step === "details" ? (
            <DetailsScreen t={t} modes={cfg.behavior.serviceModes} mode={mode} setMode={setMode} askName={cfg.behavior.askName} name={name} setName={setName} phone={phone} setPhone={setPhone} consent={consent} setConsent={setConsent} allowNotes={cfg.behavior.allowNotes} note={note} setNote={setNote} quote={quote} itemCount={count} fmt={fmt} onBack={() => setStep("cart")} onNext={() => setStep("payment")} />
          ) : null}
          {step === "payment" ? (
            <PaymentScreen
              t={t}
              methods={methods}
              totalPaise={placed?.totalPaise ?? totalPaise}
              fmt={fmt}
              submitting={submitting}
              preview={props.preview}
              upiWait={upiWaiting && placed && props.directUpi ? { orderNumber: placed.orderNumber, totalPaise: placed.totalPaise, directUpi: props.directUpi, currency: props.menu.currency, locale: props.menu.locale, paid: orderStatus?.paymentStatus === "paid" } : null}
              onPick={submit}
              onBack={() => setStep("details")}
              onUpiDone={() => {
                setUpiWaiting(false);
                setResetIn(CONFIRMATION_RESET_SECONDS);
                setStep("confirmation");
              }}
            />
          ) : null}
          {step === "confirmation" && placed ? (
            <ConfirmationScreen t={t} order={placed} status={orderStatus} method={method} pickupText={props.pickupInstructions || t("confirmation", "pickupText")} showTracking={cfg.behavior.showTracking && !props.preview} showMascot={cfg.theme.showMascot} chefRef={doneChefRef} fmt={fmt} resetIn={resetIn} onNew={reset} />
          ) : null}
          {step === "failed" ? (
            <FailedScreen
              t={t}
              message={failure}
              orderPlaced={!!placed}
              busy={!!submitting}
              onRetry={async () => {
                if (placed) {
                  // The order exists: check the real payment status instead of paying again.
                  const res = await kioskOrderStatusAction({ token: placed.token }).catch(() => null);
                  if (res?.ok) setOrderStatus({ status: res.data.status, paymentStatus: res.data.paymentStatus, paidPaise: res.data.paidPaise });
                  if (res?.ok && res.data.paymentStatus === "paid") setStep("confirmation");
                  else if (method === "upi") {
                    setUpiWaiting(true);
                    setStep("payment");
                  }
                  else setStep("confirmation");
                } else if (method) void submit(method);
                else setStep("payment");
              }}
              onOtherMethod={() => {
                if (placed) {
                  // Already ordered: switch to paying at the counter for the same order.
                  setMethod("counter");
                  setUpiWaiting(false);
                  setResetIn(CONFIRMATION_RESET_SECONDS);
                  setStep("confirmation");
                } else setStep("payment");
              }}
              onBackToCart={() => setStep("cart")}
            />
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div style={themeStyle(cfg)} data-kmotion={motion} data-klarge={large ? "1" : undefined} className="min-h-dvh">
      {props.preview ? <div className="fixed top-0 left-1/2 z-[100] -translate-x-1/2 rounded-b-xl bg-amber-400 px-4 py-1 text-xs font-bold text-ink">PREVIEW · orders disabled</div> : null}
      <span className="sr-only" role="status" aria-live="polite">{count ? `${count} item${count === 1 ? "" : "s"} in your order` : ""}</span>
      {body}
      {selected ? (
        <ProductDialog
          product={selected}
          currency={props.menu.currency}
          locale={props.menu.locale}
          onClose={() => {
            setSelected(null);
            setEditingKey(null);
          }}
          onAdd={(line) => {
            addLine(line);
            setSelected(null);
          }}
          large
        />
      ) : null}
      {stillThere !== null ? <StillThere seconds={stillThere} onStay={() => { lastActivity.current = Date.now(); setStillThere(null); }} onReset={reset} /> : null}
    </div>
  );
}

function MenuBanner({ runtime, onOpen }: { runtime: KioskRuntime; onOpen: (target?: { categoryId?: string | null; productId?: string | null }) => void }) {
  const c = runtime.campaigns.find((x) => x.position === "menu");
  if (!c) return null;
  const m = mediaUrl(runtime, c.mediaId);
  return (
    <button type="button" onClick={() => onOpen({ categoryId: c.categoryId, productId: c.productId })} className="flex w-full items-center gap-5 overflow-hidden rounded-3xl bg-brand-800 p-3 pr-6 text-left text-white shadow-lg km-rise">
      {m ? (
        m.type === "video" ? <video src={m.url} autoPlay muted loop playsInline className="h-24 w-40 shrink-0 rounded-2xl object-cover" /> : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={m.url} alt="" className="h-24 w-40 shrink-0 rounded-2xl object-cover" />
        )
      ) : null}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-2xl font-black">{c.headline}</span>
        {c.subheadline ? <span className="block truncate text-white/70">{c.subheadline}</span> : null}
      </span>
      {c.offer ? <span className="shrink-0 rounded-full bg-lime-300 px-4 py-2 text-lg font-black text-ink">{c.offer.text}</span> : null}
    </button>
  );
}
