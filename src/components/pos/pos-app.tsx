"use client";

import { useFmt } from "@/components/ui/format";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CloudOff, History, PauseCircle, Printer, RefreshCw, Search, ShoppingBag, UserRound, Wifi, X } from "lucide-react";
import type { ChannelMenu, MenuProduct } from "@/server/services/menu";
import type { CreateOrderInput } from "@/server/services/orders/create";
import { calculateOrder } from "@/lib/order-calc";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import { backoffMs, cacheMenu, cachedMenu, newKey, offlineQueue, type QueuedCheckout } from "@/lib/pos/offline-queue";
import { STATUS_LABEL, PAYMENT_LABEL } from "@/lib/order-status";
import { Button } from "@/components/ui/button";
import { Dialog, useToast } from "@/components/ui/client";
import { ProductDialog, type CartLine } from "./product-dialog";
import { CheckoutDialog, type PaymentDraft } from "./checkout-dialog";
import type { DirectUpiDetails } from "./upi-qr-card";
import { PosSidebar } from "./pos-sidebar";
import { PosKpiRow, type PosKpis } from "./pos-kpis";
import { PosProductTile } from "./pos-product-tile";
import { PosCartLine } from "./pos-cart-line";
import {
  checkoutAction,
  collectPaymentAction,
  customerLookupAction,
  discardHeldAction,
  heldOrdersAction,
  holdAction,
  menuAction,
  quoteAction,
  recentOrdersAction,
} from "@/app/(ops)/pos/actions";

type Channel = { id: string; name: string; code: string; kind: string };
type CheckoutPayload = { order: CreateOrderInput; payments: PaymentDraft[]; resumeDraftId?: string };
type Done = { orderId: string; orderNumber: string; changePaise: number; offline: boolean; totalPaise: number; paymentStatus?: string };

export function PosApp({
  initialMenu,
  channels,
  paymentMethods,
  cashSessionOpen,
  userName,
  directUpi,
  kpis = null,
  permissions = null,
}: {
  initialMenu: ChannelMenu;
  channels: Channel[];
  paymentMethods: string[];
  cashSessionOpen: boolean;
  userName: string;
  directUpi?: DirectUpiDetails | null;
  kpis?: PosKpis | null;
  /** null = owner (all modules). */
  permissions?: string[] | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const [menu, setMenu] = useState<ChannelMenu>(initialMenu);
  const [channelId, setChannelId] = useState(initialMenu.channel.id);
  const [categoryId, setCategoryId] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  // Keys currently playing the exit animation before unmount.
  const [removingKeys, setRemovingKeys] = useState<Set<string>>(new Set());
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [selected, setSelected] = useState<MenuProduct | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  /** Pay was pressed with no customer: ask for name & phone first, then open checkout. */
  const [payAfterCustomer, setPayAfterCustomer] = useState(false);
  const [checkoutKey, setCheckoutKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [orderKey, setOrderKey] = useState(() => newKey("order"));
  const [customer, setCustomer] = useState<{ id?: string; name?: string; phone?: string; points?: number; marketingConsent?: boolean } | null>(null);
  const [notes, setNotes] = useState("");
  const [externalId, setExternalId] = useState("");
  const [coupon, setCoupon] = useState("");
  const [couponDiscount, setCouponDiscount] = useState<number | null>(null);
  const [resumeDraftId, setResumeDraftId] = useState<string | undefined>();
  const [online, setOnline] = useState(true);
  const [queue, setQueue] = useState<QueuedCheckout<CheckoutPayload>[]>([]);
  const [done, setDone] = useState<Done | null>(null);
  const [panel, setPanel] = useState<null | "held" | "recent" | "customer" | "queue">(null);
  const [burstProductId, setBurstProductId] = useState<string | null>(null);
  // Screen-reader confirmation for adds (visual feedback is the card burst + cart count, not a toast).
  const [addedAnnouncement, setAddedAnnouncement] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const fmt = useCallback((p: number) => formatMoney(p, menu.currency, menu.locale), [menu.currency, menu.locale]);
  const channel = channels.find((c) => c.id === channelId);
  const isMarketplace = channel?.kind === "marketplace";

  /* ---------- connectivity & offline queue ---------- */
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    const refreshQueue = () => setQueue(offlineQueue.list<CheckoutPayload>());
    update();
    refreshQueue();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    window.addEventListener("ft-queue-changed", refreshQueue);
    cacheMenu(initialMenu.channel.id, initialMenu);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener("ft-queue-changed", refreshQueue);
    };
  }, [initialMenu]);

  const syncQueue = useCallback(async () => {
    if (!navigator.onLine) return;
    for (const item of offlineQueue.list<CheckoutPayload>()) {
      if (item.rejected) continue;
      const due = new Date(item.createdAt).getTime() + (item.attempts ? backoffMs(item.attempts) : 0);
      if (item.attempts && Date.now() < due) continue;
      try {
        const res = await checkoutAction(item.payload);
        if (res.ok) {
          offlineQueue.remove(item.id);
          toast({ tone: "success", message: `Offline order synced as ${res.data.orderNumber}.` });
        } else {
          offlineQueue.update(item.id, { attempts: item.attempts + 1, lastError: res.error, rejected: true });
          toast({ tone: "error", message: `Offline order ${item.label} needs attention: ${res.error}` });
        }
      } catch {
        offlineQueue.update(item.id, { attempts: item.attempts + 1, lastError: "Network error" });
        setOnline(false);
        return;
      }
    }
  }, [toast]);

  useEffect(() => {
    const timer = online ? setTimeout(() => void syncQueue(), 0) : undefined;
    const t = setInterval(() => void syncQueue(), 20_000);
    return () => {
      if (timer) clearTimeout(timer);
      clearInterval(t);
    };
  }, [online, syncQueue]);

  /* ---------- keyboard shortcuts ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA";
      if (e.key === "/" && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === "F2" && cart.length) {
        e.preventDefault();
        if (!customer && !isMarketplace) {
          setPayAfterCustomer(true);
          setPanel("customer");
        } else setCheckoutOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cart.length, customer, isMarketplace]);

  /* ---------- menu ---------- */
  const switchChannel = async (id: string) => {
    if (cart.length && !confirm("Switching channel re-prices the cart from that channel's menu. Clear the cart?")) return;
    setCart([]);
    setChannelId(id);
    setCategoryId("all");
    try {
      const res = await menuAction({ channelId: id });
      if (res.ok) {
        setMenu(res.data);
        cacheMenu(id, res.data);
        return;
      }
      toast({ tone: "error", message: res.error });
    } catch {
      const cached = cachedMenu<ChannelMenu>(id);
      if (cached) {
        setMenu(cached);
        toast({ tone: "info", message: "Offline: using the last saved menu for this channel." });
      } else toast({ tone: "error", message: "Offline and no saved menu for this channel." });
    }
  };

  const products = useMemo(() => {
    const all = menu.categories.flatMap((c) => c.products);
    const q = query.trim().toLowerCase();
    return all.filter(
      (p) =>
        (categoryId === "all" || p.categoryId === categoryId || (categoryId === "uncategorized" && !p.categoryId)) &&
        (!q || p.name.toLowerCase().includes(q) || p.variants.some((v) => v.sku?.toLowerCase().includes(q))),
    );
  }, [menu, categoryId, query]);

  /* ---------- cart ---------- */
  const addLine = (line: Omit<CartLine, "key">) => {
    setCouponDiscount(null);
    setCart((prev) => {
      const same = prev.find((l) => l.variantId === line.variantId && l.modifierOptionIds.join() === line.modifierOptionIds.join() && (l.notes ?? "") === (line.notes ?? ""));
      if (same) return prev.map((l) => (l === same ? { ...l, quantity: Math.min(99, l.quantity + line.quantity) } : l));
      return [...prev, { ...line, key: crypto.randomUUID() }];
    });
    setBurstProductId(line.productId);
    setTimeout(() => setBurstProductId(null), 600);
    setAddedAnnouncement(`${line.quantity}× ${line.name} added`);
  };
  const quickAdd = (p: MenuProduct) => {
    if (!p.available) return;
    const avail = p.variants.filter((v) => v.available);
    if (avail.length === 1 && p.modifierGroups.length === 0) {
      const v = avail[0];
      addLine({ productId: p.id, variantId: v.id, name: p.displayName, variantName: null, unitPricePaise: v.pricePaise, modifierOptionIds: [], modifierNames: [], quantity: 1, rates: p.taxRates });
    } else setSelected(p);
  };
  const setQty = (key: string, q: number) => {
    setCouponDiscount(null);
    setCart((prev) => (q <= 0 ? prev.filter((l) => l.key !== key) : prev.map((l) => (l.key === key ? { ...l, quantity: Math.min(99, q) } : l))));
  };

  const totals = useMemo(() => {
    if (!cart.length) return null;
    return calculateOrder({
      lines: cart.map((l) => ({ key: l.key, quantity: l.quantity, unitPricePaise: l.unitPricePaise, rates: l.rates })),
      charges: menu.channel.packagingChargePaise ? [{ key: "pk", name: "Packaging", amountPaise: menu.channel.packagingChargePaise, rates: menu.chargeTaxRates }] : [],
      orderDiscountPaise: couponDiscount ?? 0,
      pricesIncludeTax: menu.pricesIncludeTax,
      roundToRupee: menu.roundToRupee,
    });
  }, [cart, menu, couponDiscount]);

  const startPay = () => {
    if (!customer && !isMarketplace) {
      setPayAfterCustomer(true);
      setPanel("customer");
    } else setCheckoutOpen(true);
  };

  const resetOrder = () => {
    setCart([]);
    setRemovingKeys(new Set());
    setCustomer(null);
    setNotes("");
    setExternalId("");
    setCoupon("");
    setCouponDiscount(null);
    setResumeDraftId(undefined);
    setOrderKey(newKey("order"));
    setCheckoutKey((k) => k + 1);
    setMobileCartOpen(false);
  };

  const buildOrder = (offline: boolean): CreateOrderInput => ({
    idempotencyKey: orderKey,
    channelId,
    items: cart.map((l) => ({
      variantId: l.variantId,
      quantity: l.quantity,
      modifierOptionIds: l.modifierOptionIds,
      notes: l.notes,
      ...(offline ? { clientUnitPricePaise: l.unitPricePaise } : {}),
    })),
    couponCode: couponDiscount !== null && coupon ? coupon : undefined,
    customer: customer?.id
      ? { id: customer.id }
      : customer?.phone
        ? { phone: customer.phone, name: customer.name, marketingConsent: customer.marketingConsent ?? false }
        : customer?.name
          ? { name: customer.name }
          : undefined,
    notes: notes || undefined,
    externalOrderId: isMarketplace && externalId ? externalId : undefined,
    fulfillment: isMarketplace ? "delivery" : "takeaway",
    ...(offline ? { offline: { placedAt: new Date(), menuVersion: menu.version } } : {}),
  });

  const applyCoupon = async () => {
    if (!coupon.trim() || !cart.length) return;
    const res = await quoteAction({ channelId, items: buildOrder(false).items, couponCode: coupon.trim() }).catch(() => null);
    if (!res) return toast({ tone: "error", message: "Coupons need a connection." });
    if (res.ok) {
      setCouponDiscount(res.data.discountPaise);
      toast({ tone: "success", message: `Coupon applied: −${fmt(res.data.discountPaise)}` });
    } else toast({ tone: "error", message: res.error });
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

  const checkout = async (payments: PaymentDraft[]) => {
    if (!totals || submitting) return;
    setSubmitting(true);
    const offlinePayload: CheckoutPayload = { order: buildOrder(true), payments, resumeDraftId };
    const queueOffline = () => {
      offlineQueue.add({ id: orderKey, createdAt: new Date().toISOString(), label: `${cart.length} item(s)`, totalPaise: totals.totalPaise, payload: offlinePayload });
      const change = payments.reduce((a, p) => a + Math.max(0, (p.tenderedPaise ?? p.amountPaise) - p.amountPaise), 0);
      setDone({ orderId: orderKey, orderNumber: "Offline", changePaise: change, offline: true, totalPaise: totals.totalPaise });
      setCheckoutOpen(false);
      resetOrder();
    };
    try {
      if (!navigator.onLine) return queueOffline();
      const res = await checkoutAction({ order: buildOrder(false), payments, resumeDraftId });
      if (res.ok) {
        const change = res.data.payments.reduce((a, p) => a + p.changePaise, 0);
        setDone({ orderId: res.data.id, orderNumber: res.data.orderNumber, changePaise: change, offline: false, totalPaise: res.data.totalPaise, paymentStatus: res.data.paymentStatus });
        setCheckoutOpen(false);
        resetOrder();
        router.refresh(); // update today's KPI cards
      } else toast({ tone: "error", message: res.error });
    } catch {
      setOnline(false);
      queueOffline();
    } finally {
      setSubmitting(false);
    }
  };

  const hold = async () => {
    if (!cart.length) return;
    try {
      const res = await holdAction(buildOrder(false));
      if (res.ok) {
        toast({ tone: "success", message: `Held as ${res.data.orderNumber}.` });
        resetOrder();
      } else toast({ tone: "error", message: res.error });
    } catch {
      toast({ tone: "error", message: "Holding an order needs a connection." });
    }
  };

  const imageById = useMemo(() => new Map(menu.categories.flatMap((c) => c.products).map((p) => [p.id, p.imageUrl])), [menu]);
  const allCategories = [{ id: "all", name: "All" }, ...menu.categories.map((c) => ({ id: c.id, name: c.name, count: c.products.length }))];

  return (
    <div className="theme-vault flex h-dvh w-full overflow-hidden ft-fade-in">
      <span className="sr-only" role="status" aria-live="polite">{addedAnnouncement}</span>
      <PosSidebar permissions={permissions} userName={userName} />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top bar */}
        <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-surface/80 px-3 py-2.5 backdrop-blur sm:px-5 sm:py-3 ft-slide-down">
          <Link href="/dashboard" className="grid size-9 place-items-center rounded-xl text-muted hover:bg-canvas lg:hidden ft-press" aria-label="Back to dashboard">
            <ArrowLeft className="size-5" />
          </Link>
          <div className="min-w-0 flex-1 sm:flex-none">
            <h1 className="truncate text-base font-semibold text-ink sm:text-lg">
              <span className="sm:hidden">POS</span>
              <span className="hidden sm:inline">
              Welcome back, {userName.split(" ")[0]} <span className="inline-block origin-[70%_70%] animate-[ft-chef-wave_1.6s_ease-in-out_2]" aria-hidden>👋</span>
              </span>
            </h1>
            <p className="hidden text-xs text-muted sm:block">Here&apos;s what&apos;s happening at the counter today.</p>
          </div>

          <div className="relative order-last w-full sm:order-none sm:ml-auto sm:w-64 xl:w-80">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search items or SKU"
              aria-label="Search menu"
              className="h-10 w-full rounded-xl border border-line bg-canvas pr-10 pl-9 text-sm transition focus:border-lime-500 focus:bg-surface focus:ring-4 focus:ring-lime-300/40 focus:outline-none"
            />
            <kbd className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded-md border border-line bg-surface px-1.5 text-[10px] font-semibold text-muted sm:block">/</kbd>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5">
            <select
              aria-label="Sales channel"
              value={channelId}
              onChange={(e) => switchChannel(e.target.value)}
              className="h-10 max-w-[120px] truncate rounded-xl border border-line bg-surface px-2 text-xs font-medium text-ink focus:border-brand-400 focus:outline-none sm:max-w-[170px] sm:text-sm"
            >
              {channels.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            {queue.length ? (
              <button onClick={() => setPanel("queue")} className="relative grid size-10 place-items-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-amber-200 transition hover:bg-amber-100 ft-press" aria-label={`${queue.length} offline order(s) to sync`} title="Offline orders to sync">
                <RefreshCw className="size-4" />
                <span className="absolute -top-1 -right-1 grid min-w-4 place-items-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white ft-pulse-soft">{queue.length}</span>
              </button>
            ) : null}
            <span
              className={cn("grid size-10 place-items-center rounded-xl", online ? "text-lime-600" : "bg-red-600 text-white")}
              role="status"
              title={online ? "Online" : "Offline"}
              aria-label={online ? "Online" : "Offline"}
            >
              {online ? <Wifi className="size-4" /> : <CloudOff className="size-4" />}
            </span>
            <button onClick={() => setPanel("held")} className="grid size-10 place-items-center rounded-xl text-ink-secondary transition hover:bg-brand-50 hover:text-brand-700 ft-press" aria-label="Held orders" title="Held orders">
              <PauseCircle className="size-[18px]" />
            </button>
            <button onClick={() => setPanel("recent")} className="grid size-10 place-items-center rounded-xl text-ink-secondary transition hover:bg-brand-50 hover:text-brand-700 ft-press" aria-label="Recent orders" title="Recent orders">
              <History className="size-[18px]" />
            </button>
          </div>
        </header>

        {!cashSessionOpen ? (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900 sm:text-sm">
            No cash drawer is open — cash payments are blocked. <Link href="/finance/cash" className="font-semibold underline">Open a cash session</Link>
          </div>
        ) : null}

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 sm:p-4 lg:overflow-hidden">
          <PosKpiRow kpis={kpis} fmt={fmt} />

          <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
            {/* Current sale */}
            <aside
              className={cn(
                "pos-card shrink-0 flex-col overflow-hidden lg:w-[380px] xl:w-[420px] ft-slide-up",
                mobileCartOpen
                  ? "fixed inset-0 z-50 flex rounded-none border-0 pb-[env(safe-area-inset-bottom,0px)] ft-drawer-slide"
                  : "hidden lg:flex",
              )}
              aria-label="Current sale"
            >
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-ink">Current Sale</h2>
                  <span key={cart.reduce((a, l) => a + l.quantity, 0)} className="tabular rounded-full bg-lime-300 px-2 py-0.5 text-xs font-semibold text-[#151515] ft-cart-pop">
                    {cart.reduce((a, l) => a + l.quantity, 0)}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => setPanel("customer")} className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition hover:bg-canvas sm:text-sm ft-press">
                    <UserRound className="size-4 text-muted" /> <span className="max-w-[110px] truncate">{customer?.name || customer?.phone || "Customer"}</span>
                  </button>
                  <button type="button" aria-label="Close cart drawer" onClick={() => setMobileCartOpen(false)} className="rounded-xl p-2 text-muted transition hover:bg-canvas lg:hidden ft-press">
                    <X className="size-5" />
                  </button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto">
                {cart.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-6 py-12 text-center text-sm text-muted">
                    <span className="mb-3 grid size-14 place-items-center rounded-2xl bg-brand-50 ft-float">
                      <ShoppingBag className="size-7 text-brand-400" aria-hidden />
                    </span>
                    <p className="font-medium text-ink">No items yet</p>
                    <p className="mt-0.5 text-xs">Tap a dish to start the sale.</p>
                  </div>
                ) : (
                  <ul className="divide-y divide-line-subtle">
                    {cart.map((l) => (
                      <PosCartLine
                        key={l.key}
                        line={l}
                        imageUrl={imageById.get(l.productId) ?? null}
                        fmt={fmt}
                        removing={removingKeys.has(l.key)}
                        onQty={setQty}
                        onRemove={removeItem}
                      />
                    ))}
                  </ul>
                )}
              </div>

              {cart.length ? (
                <div className="space-y-2 border-t border-line px-4 py-3">
                  {isMarketplace ? (
                    <input
                      value={externalId}
                      onChange={(e) => setExternalId(e.target.value)}
                      placeholder={`${channel?.name} order ID (required)`}
                      aria-label="Platform order ID"
                      className="h-10 w-full rounded-xl border border-line bg-surface px-3 text-sm focus:border-brand-400 focus:outline-none"
                    />
                  ) : null}
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="+ Add note for the kitchen"
                    aria-label="Order note"
                    maxLength={300}
                    className="h-10 w-full rounded-xl border border-dashed border-line bg-surface px-3 text-sm focus:border-brand-400 focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <input
                      value={coupon}
                      onChange={(e) => {
                        setCoupon(e.target.value.toUpperCase());
                        setCouponDiscount(null);
                      }}
                      placeholder="Promo code"
                      aria-label="Coupon code"
                      className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-sm uppercase focus:border-brand-400 focus:outline-none"
                    />
                    <Button variant="secondary" onClick={applyCoupon} disabled={!coupon.trim()}>
                      Apply
                    </Button>
                  </div>
                </div>
              ) : null}

              <div className="border-t border-line px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] lg:pb-4">
                {totals ? (
                  <dl className="tabular space-y-1.5 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-muted">Subtotal</dt>
                      <dd>{fmt(totals.subtotalPaise)}</dd>
                    </div>
                    {totals.discountPaise ? (
                      <div className="flex justify-between font-medium text-lime-700">
                        <dt>Discount</dt>
                        <dd>−{fmt(totals.discountPaise)}</dd>
                      </div>
                    ) : null}
                    {totals.chargesPaise ? (
                      <div className="flex justify-between">
                        <dt className="text-muted">Packaging charge</dt>
                        <dd>{fmt(totals.chargesPaise)}</dd>
                      </div>
                    ) : null}
                    <div className="flex justify-between text-muted">
                      <dt>Tax {menu.pricesIncludeTax ? "(included)" : ""}</dt>
                      <dd>{fmt(totals.taxPaise)}</dd>
                    </div>
                    {totals.roundingPaise ? (
                      <div className="flex justify-between text-xs text-muted">
                        <dt>Rounding</dt>
                        <dd>{fmt(totals.roundingPaise)}</dd>
                      </div>
                    ) : null}
                    <div className="flex items-baseline justify-between border-t border-line pt-2.5">
                      <dt className="font-semibold text-ink">Total</dt>
                      <dd key={totals.totalPaise} className="pos-bump text-2xl font-bold text-ink">{fmt(totals.totalPaise)}</dd>
                    </div>
                  </dl>
                ) : null}
                <div className="mt-3 grid grid-cols-[auto_auto_1fr] gap-2">
                  <Button variant="secondary" size="lg" onClick={hold} disabled={!cart.length || !online} title="Hold order (park cart)" aria-label="Hold order" className="px-3.5">
                    <PauseCircle className="size-5" />
                  </Button>
                  <Button variant="secondary" size="lg" onClick={() => confirm("Clear this order?") && resetOrder()} disabled={!cart.length} className="px-4">
                    Clear
                  </Button>
                  <Button
                    size="lg"
                    onClick={() => {
                      setMobileCartOpen(false);
                      startPay();
                    }}
                    disabled={!cart.length || (isMarketplace && !externalId.trim())}
                    className="pos-pay border-[#151515]! bg-[#151515]! text-base font-bold text-white shadow-lg shadow-black/25 hover:bg-black!"
                  >
                    Pay {totals ? fmt(totals.totalPaise) : ""}
                  </Button>
                </div>
              </div>
            </aside>

            {/* Menu */}
            <section className="pos-card flex min-w-0 flex-1 flex-col lg:min-h-0 lg:overflow-hidden ft-slide-up" aria-label="Menu">
              <nav aria-label="Categories" className="flex shrink-0 gap-2 overflow-x-auto px-3 pt-3 pb-2 [scrollbar-width:none] sm:px-4">
                {allCategories.map((c) => {
                  const active = c.id === categoryId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCategoryId(c.id)}
                      className={cn(
                        "shrink-0 rounded-xl px-4 py-2 text-sm font-medium whitespace-nowrap transition-all duration-200 ft-press",
                        active ? "bg-[#151515] text-white shadow-md shadow-black/20" : "bg-canvas text-ink-secondary hover:bg-brand-50 hover:text-brand-700",
                      )}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </nav>
              <div className="min-h-0 flex-1 p-3 pt-1 sm:p-4 sm:pt-1 lg:overflow-y-auto">
                {products.length === 0 ? (
                  <p className="py-16 text-center text-sm text-muted">
                    {menu.categories.length === 0 ? "No items are sellable on this channel yet. Set prices under Menu & Products." : "No items match."}
                  </p>
                ) : (
                  <ul key={`${categoryId}|${channelId}`} className="grid grid-cols-2 gap-2.5 pb-24 min-[520px]:grid-cols-3 sm:gap-3 md:grid-cols-4 lg:grid-cols-3 lg:pb-2 xl:grid-cols-4 2xl:grid-cols-5">
                    {products.map((p, index) => {
                      const prices = p.variants.filter((v) => v.available).map((v) => v.pricePaise);
                      return (
                        <li key={p.id} className="ft-scale-in" style={{ animationDelay: `${Math.min(index, 20) * 30}ms` }}>
                          <PosProductTile
                            product={p}
                            price={prices.length ? fmt(Math.min(...prices)) : "—"}
                            hasOptions={p.variants.length > 1 || p.modifierGroups.length > 0}
                            justAdded={burstProductId === p.id}
                            onAdd={quickAdd}
                          />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Mobile floating review & pay pill */}
      {cart.length > 0 && !mobileCartOpen && (
        <div className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] z-30 lg:hidden ft-slide-up">
          <button
            onClick={() => setMobileCartOpen(true)}
            className="flex h-14 w-full items-center justify-between rounded-2xl bg-[#151515] px-4 text-white shadow-2xl shadow-black/30 transition hover:bg-black active:scale-[0.98] sm:px-5 ft-press"
          >
            <span className="flex items-center gap-2 text-sm font-semibold">
              <ShoppingBag className="size-5" />
              <span>{cart.reduce((a, l) => a + l.quantity, 0)} item(s)</span>
            </span>
            <span className="text-sm font-bold">Review & Pay {totals ? fmt(totals.totalPaise) : ""} →</span>
          </button>
        </div>
      )}

      {selected ? <ProductDialog product={selected} currency={menu.currency} locale={menu.locale} onClose={() => setSelected(null)} onAdd={addLine} large /> : null}

      {totals ? (
        <CheckoutDialog
          key={checkoutKey}
          open={checkoutOpen}
          totalPaise={totals.totalPaise}
          currency={menu.currency}
          locale={menu.locale}
          methods={paymentMethods}
          offline={!online}
          isMarketplace={isMarketplace}
          submitting={submitting}
          orderNumber={orderKey.slice(-4).toUpperCase()}
          directUpi={directUpi}
          onClose={() => setCheckoutOpen(false)}
          onConfirm={checkout}
        />
      ) : null}

      <Dialog open={!!done} onClose={() => setDone(null)} title={done?.offline ? "Saved offline" : `Order ${done?.orderNumber}`} size="sm">
        {done ? (
          <div className="space-y-4 text-center">
            {done.changePaise > 0 ? (
              <div className="rounded-xl bg-accent-50 px-4 py-3">
                <p className="text-sm text-accent-600">Give change</p>
                <p className="tabular text-3xl font-semibold">{fmt(done.changePaise)}</p>
              </div>
            ) : null}
            {done.offline ? (
              <p className="text-sm text-muted">No connection. The order is queued on this device and will sync automatically. Don&apos;t clear browser data.</p>
            ) : (
              <p className="text-sm text-muted">
                Sent to the kitchen. Payment: {done.paymentStatus ? PAYMENT_LABEL[done.paymentStatus as keyof typeof PAYMENT_LABEL] : "—"}.
              </p>
            )}
            <div className="grid gap-2">
              {!done.offline ? (
                <>
                  <Button size="lg" variant="secondary" onClick={() => window.open(`/receipt/${done.orderId}?print=1`, "_blank", "width=420,height=700")}>
                    <Printer className="size-4" /> Print receipt
                  </Button>
                  <Button size="lg" variant="secondary" onClick={() => window.open(`/receipt/${done.orderId}?print=1&type=kitchen`, "_blank", "width=420,height=700")}>
                    <Printer className="size-4" /> Kitchen ticket
                  </Button>
                </>
              ) : null}
              <Button size="xl" onClick={() => setDone(null)}>
                New order
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>

      <SidePanels
        panel={panel}
        onClose={() => {
          setPanel(null);
          setPayAfterCustomer(false);
        }}
        askingBeforePay={payAfterCustomer}
        onCustomerDone={() => {
          setPanel(null);
          if (payAfterCustomer) {
            setPayAfterCustomer(false);
            setCheckoutOpen(true);
          }
        }}
        fmt={fmt}
        queue={queue}
        onSync={syncQueue}
        customer={customer}
        setCustomer={setCustomer}
        onResume={(d) => {
          const byVariant = new Map(menu.categories.flatMap((c) => c.products).flatMap((p) => p.variants.map((v) => [v.id, { p, v }] as const)));
          const lines: CartLine[] = [];
          for (const it of d.items) {
            const f = byVariant.get(it.variantId);
            if (!f) continue;
            const opts = f.p.modifierGroups.flatMap((g) => g.options).filter((o) => it.modifierOptionIds.includes(o.id));
            lines.push({
              key: crypto.randomUUID(),
              productId: f.p.id,
              variantId: f.v.id,
              name: f.p.displayName,
              variantName: f.v.name === "Regular" ? null : f.v.name,
              unitPricePaise: f.v.pricePaise + opts.reduce((a, o) => a + o.pricePaise, 0),
              modifierOptionIds: opts.map((o) => o.id),
              modifierNames: opts.map((o) => o.name),
              quantity: it.quantity,
              notes: it.notes,
              rates: f.p.taxRates,
            });
          }
          if (lines.length < d.items.length) toast({ tone: "info", message: "Some held items are no longer available and were skipped." });
          setCart(lines);
          setNotes(d.notes ?? "");
          setResumeDraftId(d.id);
          setPanel(null);
        }}
      />
    </div>
  );
}

type Held = { id: string; orderNumber: string; totalPaise: number; customerName: string | null; notes: string | null; createdAt: string; items: { variantId: string; quantity: number; notes?: string; modifierOptionIds: string[] }[] };
type Recent = { id: string; orderNumber: string; totalPaise: number; status: string; paymentStatus: string; placedAt: string; paidPaise: number };

function SidePanels({
  panel,
  onClose,
  fmt,
  queue,
  onSync,
  customer,
  setCustomer,
  onResume,
  askingBeforePay,
  onCustomerDone,
}: {
  askingBeforePay: boolean;
  onCustomerDone: () => void;
  panel: null | "held" | "recent" | "customer" | "queue";
  onClose: () => void;
  fmt: (p: number) => string;
  queue: QueuedCheckout<CheckoutPayload>[];
  onSync: () => Promise<void>;
  customer: { id?: string; name?: string; phone?: string; points?: number; marketingConsent?: boolean } | null;
  setCustomer: (c: { id?: string; name?: string; phone?: string; points?: number; marketingConsent?: boolean } | null) => void;
  onResume: (d: Held) => void;
}) {
  const dt = useFmt();
  const toast = useToast();
  const [held, setHeld] = useState<Held[]>([]);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [lookup, setLookup] = useState("");
  const [matches, setMatches] = useState<{ id: string; name: string | null; phone: string | null; points: number }[]>([]);
  const [newName, setNewName] = useState(customer?.name ?? "");
  const [newPhone, setNewPhone] = useState(customer?.phone ?? "");
  const [consent, setConsent] = useState(customer?.marketingConsent ?? false);
  const phoneOk = !newPhone.trim() || /^\+?[0-9 ]{10,16}$/.test(newPhone.trim());

  // Start each customer prompt from the current order's customer, not the previous order's typing.
  useEffect(() => {
    if (panel !== "customer") return;
    const t = setTimeout(() => {
      setNewName(customer?.name ?? "");
      setNewPhone(customer?.phone ?? "");
      setConsent(customer?.marketingConsent ?? false);
      setLookup("");
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel]);

  useEffect(() => {
    if (panel === "held") heldOrdersAction({}).then((r) => r.ok && setHeld(r.data)).catch(() => toast({ tone: "error", message: "Offline." }));
    if (panel === "recent") recentOrdersAction({}).then((r) => r.ok && setRecent(r.data)).catch(() => toast({ tone: "error", message: "Offline." }));
  }, [panel, toast]);

  useEffect(() => {
    if (lookup.trim().length < 3) {
      const t = setTimeout(() => setMatches([]), 0);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => customerLookupAction({ q: lookup }).then((r) => r.ok && setMatches(r.data)).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [lookup]);

  const collect = async (o: Recent, method: "cash" | "upi" | "card") => {
    const res = await collectPaymentAction({ orderId: o.id, method, amountPaise: o.totalPaise - o.paidPaise, idempotencyKey: newKey("pay") });
    if (res.ok) {
      toast({ tone: "success", message: `Payment recorded for ${o.orderNumber}${res.data.changePaise ? ` · change ${fmt(res.data.changePaise)}` : ""}` });
      const r = await recentOrdersAction({});
      if (r.ok) setRecent(r.data);
    } else toast({ tone: "error", message: res.error });
  };

  return (
    <>
      <Dialog open={panel === "held"} onClose={onClose} title="Held orders" size="md">
        {held.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">No held orders.</p>
        ) : (
          <ul className="divide-y divide-line">
            {held.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium">{h.orderNumber}</p>
                  <p className="text-xs text-muted">
                    {h.items.length} item(s) · {dt.time(h.createdAt)} {h.customerName ? `· ${h.customerName}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="tabular text-sm font-semibold">{fmt(h.totalPaise)}</span>
                  <Button size="sm" onClick={() => onResume(h)}>
                    Resume
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      if (!confirm("Discard this held order?")) return;
                      const r = await discardHeldAction({ orderId: h.id });
                      if (r.ok) setHeld(held.filter((x) => x.id !== h.id));
                      else toast({ tone: "error", message: r.error });
                    }}
                  >
                    Discard
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Dialog>

      <Dialog open={panel === "recent"} onClose={onClose} title="Recent orders" size="lg">
        <ul className="divide-y divide-line">
          {recent.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">
                  {o.orderNumber} <span className="text-xs font-normal text-muted">{dt.time(o.placedAt)}</span>
                </p>
                <p className="text-xs text-muted">
                  {STATUS_LABEL[o.status as keyof typeof STATUS_LABEL]} · {PAYMENT_LABEL[o.paymentStatus as keyof typeof PAYMENT_LABEL]}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="tabular text-sm font-semibold">{fmt(o.totalPaise)}</span>
                {o.paidPaise < o.totalPaise && o.status !== "cancelled" ? (
                  <>
                    <Button size="sm" onClick={() => collect(o, "cash")}>Cash</Button>
                    <Button size="sm" variant="secondary" onClick={() => collect(o, "upi")}>UPI</Button>
                    <Button size="sm" variant="secondary" onClick={() => collect(o, "card")}>Card</Button>
                  </>
                ) : null}
                <Button size="sm" variant="ghost" onClick={() => window.open(`/receipt/${o.id}?print=1`, "_blank", "width=420,height=700")}>
                  <Printer className="size-4" /> Reprint
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Dialog>

      <Dialog
        open={panel === "customer"}
        onClose={onClose}
        title={askingBeforePay ? "Customer details" : "Customer"}
        description={askingBeforePay ? "Ask for the customer's name and phone number. Skip if they'd rather not share." : "Phone is used for loyalty, receipts and, with consent, offers."}
        footer={
          <>
            <Button variant="ghost" onClick={() => { setCustomer(null); onCustomerDone(); }}>{askingBeforePay ? "Skip" : "Guest"}</Button>
            <Button
              onClick={() => {
                setCustomer({ name: newName.trim() || undefined, phone: newPhone.trim() || undefined, marketingConsent: consent && !!newPhone.trim() });
                onCustomerDone();
              }}
              disabled={(!newName.trim() && !newPhone.trim()) || !phoneOk}
            >
              {askingBeforePay ? "Continue to pay" : "Use these details"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <input value={lookup} onChange={(e) => setLookup(e.target.value)} placeholder="Search by phone or name" aria-label="Search customers" className="h-11 w-full rounded-lg border border-line px-3 text-sm" />
          {matches.length ? (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {matches.map((m) => (
                <li key={m.id}>
                  <button className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm ft-press transition hover:bg-canvas" onClick={() => {
                    setCustomer({ id: m.id, name: m.name ?? undefined, phone: m.phone ?? undefined, points: m.points });
                    onCustomerDone();
                  }}>
                    <span>{m.name ?? "—"}</span>
                    <span className="text-muted">{m.phone} · {m.points} pts</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="pt-2 text-xs font-semibold tracking-wide text-muted uppercase">Or new customer</p>
          <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Name" aria-label="Customer name" className="h-11 w-full rounded-lg border border-line px-3 text-sm" />
          <input value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="Phone (10 digits)" inputMode="tel" aria-label="Customer phone" aria-invalid={!phoneOk} className="h-11 w-full rounded-lg border border-line px-3 text-sm aria-invalid:border-red-500" />
          {!phoneOk ? <p className="text-xs font-medium text-red-600">Enter a 10-digit phone number.</p> : null}
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} disabled={!newPhone.trim()} className="mt-0.5 size-4 rounded border-line" />
            <span>Customer agrees to receive offers by SMS / WhatsApp</span>
          </label>
        </div>
      </Dialog>

      <Dialog open={panel === "queue"} onClose={onClose} title="Offline orders waiting to sync" size="md" footer={<Button onClick={() => void onSync()}>Sync now</Button>}>
        <ul className="divide-y divide-line">
          {queue.map((q) => (
            <li key={q.id} className="flex items-center justify-between gap-3 py-3 text-sm">
              <div>
                <p className="font-medium">{q.label} · {fmt(q.totalPaise)}</p>
                <p className="text-xs text-muted">{dt.dateTime(q.createdAt)} · attempts {q.attempts}{q.lastError ? ` · ${q.lastError}` : ""}</p>
              </div>
              {q.rejected ? (
                <Button size="sm" variant="danger" onClick={() => {
                  if (confirm("Discard this offline order? It will NOT be recorded. Make sure it was entered another way.")) offlineQueue.remove(q.id);
                }}>Discard</Button>
              ) : null}
            </li>
          ))}
        </ul>
      </Dialog>
    </>
  );
}
