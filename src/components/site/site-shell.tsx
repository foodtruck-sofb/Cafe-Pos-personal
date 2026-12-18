"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  Bell,
  Camera,
  Flame,
  Heart,
  Home,
  LayoutGrid,
  LifeBuoy,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Tag,
  UserRound,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { isDarkHex, resolveDeliveryArea, type WebsiteConfig } from "@/lib/website-config";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import { requestPincodeAction } from "@/app/onlineorders/order/actions";
import { CartProvider, useWebCart } from "./cart-context";
import { CartDrawer } from "./cart-drawer";
import { HelpTicketModal } from "./help-ticket-modal";
import { PwaInstallAndPushManager } from "./pwa-install-and-push";
import { LiveOrderTrackingCard } from "./live-order-card";
import { readCustomerSession, SESSION_EVENT, type CustomerSession } from "@/lib/customer-session";

export type SiteSearchItem = {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  pricePaise: number;
  defaultVariantId?: string;
  defaultVariantName?: string;
  hasRequiredOptions?: boolean;
  proteinGrams?: number | null;
  imageUrl?: string | null;
  keywords: string;
};

export type SiteSearchCatalog = {
  items: SiteSearchItem[];
  categories: { id: string; name: string }[];
  currency: string;
  locale: string;
};

export function SiteShell({
  config,
  searchCatalog,
  channelId,
  businessName,
  directUpi,
  razorpayEnabled,
  youpiEnabled,
  children,
}: {
  config: WebsiteConfig;
  searchCatalog?: SiteSearchCatalog;
  channelId?: string;
  businessName?: string;
  directUpi?: { upiId: string; payeeName: string; merchantCode?: string } | null;
  razorpayEnabled?: boolean;
  youpiEnabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <CartProvider defaultFulfillment={config.checkout.defaultFulfillment}>
      <SiteShellInner config={config} searchCatalog={searchCatalog}>
        {children}
      </SiteShellInner>
      <CartDrawer
        config={config}
        searchCatalog={searchCatalog}
        channelId={channelId}
        businessName={businessName}
        directUpi={directUpi ?? null}
        razorpayEnabled={Boolean(razorpayEnabled)}
        youpiEnabled={Boolean(youpiEnabled)}
      />
    </CartProvider>
  );
}

function SiteShellInner({
  config,
  searchCatalog,
  children,
}: {
  config: WebsiteConfig;
  searchCatalog?: SiteSearchCatalog;
  children: React.ReactNode;
}) {
  const cart = useWebCart();
  const [locModalOpen, setLocModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinCheckMsg, setPinCheckMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [reqAreaName, setReqAreaName] = useState("");
  const [reqPhone, setReqPhone] = useState("");
  const [reqSaving, setReqSaving] = useState(false);
  const [reqDone, setReqDone] = useState(false);

  const enabledAreas = config.checkout.deliveryAreas.filter((a) => a.enabled);
  const showAreaPill = config.checkout.enableHomeDelivery && (enabledAreas.length > 0 || Boolean(config.checkout.serviceablePincodes));
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [headerSearch, setHeaderSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [pendingFromPath, setPendingFromPath] = useState<string | null>(null);
  const [customerSession, setCustomerSession] = useState<CustomerSession | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const navPending = pendingFromPath === pathname;
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sync = () => setCustomerSession(readCustomerSession());
    Promise.resolve().then(sync);
    window.addEventListener(SESSION_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SESSION_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    const href = config.brand.faviconUrl || "/brand/profile.png";
    const links = document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="shortcut icon"]');
    links.forEach((link) => {
      link.href = href;
      if (link.type === "image/svg+xml" && !href.endsWith(".svg")) {
        link.removeAttribute("type");
      }
    });
  }, [config.brand.faviconUrl]);

  useEffect(() => {
    const onLinkClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest("a[href]");
      if (!a) return;
      const href = a.getAttribute("href");
      if (!href || href.startsWith("http") || href.startsWith("mailto:") || href.startsWith("#")) return;
      if (href !== pathname && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        setPendingFromPath(pathname);
        setMobileOpen(false);
      }
    };
    document.addEventListener("click", onLinkClick);
    return () => document.removeEventListener("click", onLinkClick);
  }, [pathname]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const searchResults = useMemo(() => {
    if (!searchCatalog) return { categories: [], items: [] };
    const q = headerSearch.trim().toLowerCase();
    if (!q) {
      return {
        categories: searchCatalog.categories.slice(0, 5),
        items: searchCatalog.items.slice(0, 4),
      };
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    const matchedCats = searchCatalog.categories
      .filter((c) => tokens.every((t) => c.name.toLowerCase().includes(t)))
      .slice(0, 3);
    const matchedItems = searchCatalog.items
      .map((item) => {
        const hay = `${item.name} ${item.categoryName} ${item.keywords}`.toLowerCase();
        if (!tokens.every((t) => hay.includes(t))) return null;
        const starts = item.name.toLowerCase().startsWith(q) ? 2 : item.name.toLowerCase().includes(q) ? 1 : 0;
        return { item, score: starts };
      })
      .filter((x): x is { item: SiteSearchItem; score: number } => x !== null)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((x) => x.item);
    return { categories: matchedCats, items: matchedItems };
  }, [headerSearch, searchCatalog]);

  const isTasteHouse = config.brand.layoutTemplate === "tastehouse" || config.brand.layoutTemplate === "ember_grill";
  const effectiveBg = isTasteHouse ? "#f9f8f6" : config.brand.backgroundColor;
  const effectiveSurface = isTasteHouse ? "#ffffff" : config.brand.surfaceColor;
  const effectiveText = isTasteHouse ? "#1c1917" : config.brand.textColor;
  const effectivePrimary = isTasteHouse ? (config.brand.primaryColor === "#194432" ? "#f97316" : config.brand.primaryColor) : config.brand.primaryColor;
  const effectiveAccent = isTasteHouse ? (config.brand.accentColor === "#d97706" ? "#ea580c" : config.brand.accentColor) : config.brand.accentColor;

  const isDark = isDarkHex(effectiveBg);
  const borderCol = isDark ? "rgba(255,255,255,0.09)" : "rgba(0,0,0,0.08)";
  const mutedCol = isDark ? "rgba(250,250,249,0.64)" : "rgba(28,25,23,0.60)";

  const navLinks = [
    ...config.navigation.filter((n) => n.enabled),
    ...config.customPages
      .filter((p) => p.isPublished && p.showInNav)
      .slice(0, 2)
      .map((p) => ({ id: p.id, label: p.title, href: `/onlineorders/p/${p.slug}`, enabled: true })),
  ];

  const whatsappHref = config.contact.whatsappNumber
    ? `https://wa.me/${config.contact.whatsappNumber.replace(/[^\d]/g, "")}`
    : null;

  const sidebarIconFor = (href: string) => {
    if (href === "/onlineorders") return Home;
    if (href.includes("/order")) return UtensilsCrossed;
    if (href.includes("/offers")) return Tag;
    if (href.includes("/find-us")) return MapPin;
    if (href.includes("/rewards")) return Award;
    return LayoutGrid;
  };

  if (isTasteHouse) {
    return (
      <div
        className="flex min-h-dvh flex-col antialiased"
        style={
          {
            backgroundColor: effectiveBg,
            color: effectiveText,
            "--site-primary": effectivePrimary,
            "--site-accent": effectiveAccent,
            "--site-bg": effectiveBg,
            "--site-surface": effectiveSurface,
            "--site-text": effectiveText,
            "--site-border": borderCol,
            "--site-muted": mutedCol,
            "--color-brand-700": effectivePrimary,
            "--color-brand-800": effectivePrimary,
          } as React.CSSProperties
        }
      >
        {/* TasteHouse Top Header */}
        {navPending ? (
          <div className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-black/5">
            <div className="h-full w-1/3 rounded-full ft-nav-shimmer" style={{ backgroundColor: effectivePrimary }} />
          </div>
        ) : null}
        <header className="sticky top-0 z-40 border-b border-stone-200/80 bg-white/95 backdrop-blur-md">
          {/* Mobile App-Style Header (matching Ember & Grill layout) */}
          <div className="flex items-center justify-between px-4 py-2.5 md:hidden">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle menu"
              className="grid size-9 place-items-center rounded-xl text-stone-800 hover:bg-stone-100"
            >
              {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>

            <Link href="/onlineorders" className="flex flex-col items-center text-center">
              <div className="flex items-center gap-1.5">
                {config.brand.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={config.brand.logoUrl} alt={config.brand.siteTitle} className="size-5 rounded-full object-cover" />
                ) : (
                  <Flame className="size-4" style={{ color: effectivePrimary }} />
                )}
                <span className="font-display text-sm font-extrabold uppercase tracking-wider text-stone-900">
                  {config.brand.siteTitle}
                </span>
              </div>
              {config.brand.tagline ? (
                <span className="max-w-[190px] truncate text-[9px] font-bold uppercase tracking-widest text-stone-400">
                  {config.brand.tagline}
                </span>
              ) : null}
            </Link>

            <div className="flex items-center gap-1.5">
              <Link
                href="/onlineorders/offers"
                aria-label="Offers"
                className="relative grid size-9 place-items-center rounded-xl text-stone-700 hover:bg-stone-100"
              >
                <Bell className="size-5" />
                <span className="absolute top-1.5 right-1.5 size-2 rounded-full" style={{ backgroundColor: effectivePrimary }} />
              </Link>
              <button
                type="button"
                onClick={() => cart?.openDrawer()}
                aria-label="Open Cart"
                className="relative grid size-9 place-items-center rounded-xl text-stone-700 hover:bg-stone-100"
              >
                <ShoppingBag className="size-5" />
                {cart && cart.count > 0 ? (
                  <span
                    className="absolute -top-0.5 -right-0.5 grid min-w-4 h-4 place-items-center rounded-full px-1 text-[10px] font-extrabold text-white"
                    style={{ backgroundColor: effectivePrimary }}
                  >
                    {cart.count}
                  </span>
                ) : null}
              </button>
            </div>
          </div>

          {/* Mobile Search Row */}
          <div className="flex items-center gap-2 px-4 pb-3 md:hidden">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                router.push(
                  headerSearch.trim()
                    ? `/onlineorders/order?q=${encodeURIComponent(headerSearch.trim())}`
                    : "/onlineorders/order",
                );
              }}
              className="flex flex-1 items-center rounded-full border border-stone-200 bg-stone-50 px-3.5 py-2 focus-within:border-orange-400 focus-within:bg-white"
            >
              <Search className="size-4 text-stone-400 shrink-0" />
              <input
                value={headerSearch}
                onChange={(e) => setHeaderSearch(e.target.value)}
                placeholder="Search your favorite meal..."
                className="w-full bg-transparent px-2.5 text-xs text-stone-900 outline-none placeholder:text-stone-400"
              />
            </form>
            <Link
              href="/onlineorders/order"
              aria-label="Filter menu"
              className="grid size-9 shrink-0 place-items-center rounded-xl border border-stone-200 bg-white text-stone-700 shadow-2xs"
            >
              <SlidersHorizontal className="size-4" />
            </Link>
          </div>

          {/* Desktop Header */}
          <div className="mx-auto hidden max-w-[1400px] items-center justify-between gap-4 px-4 py-3 sm:px-6 md:flex">
            <Link href="/onlineorders" className="flex items-center gap-2.5 shrink-0">
              {config.brand.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={config.brand.logoUrl} alt={config.brand.siteTitle} className="size-9 rounded-full object-cover border border-stone-200" />
              ) : (
                <span
                  className="grid size-9 place-items-center rounded-full text-white shadow-xs"
                  style={{ backgroundColor: effectivePrimary }}
                >
                  <UtensilsCrossed className="size-4" />
                </span>
              )}
              <span className="font-display text-lg font-extrabold tracking-tight text-stone-900 whitespace-nowrap">
                {config.brand.siteTitle}
              </span>
            </Link>

            {/* Smart Autocomplete Search Bar */}
            <div ref={searchBoxRef} className="relative hidden flex-1 max-w-md md:block">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSearchFocused(false);
                  if (activeIdx >= 0 && searchResults.items[activeIdx]) {
                    const picked = searchResults.items[activeIdx];
                    router.push(`/onlineorders/order?q=${encodeURIComponent(picked.name)}`);
                    return;
                  }
                  router.push(
                    headerSearch.trim()
                      ? `/onlineorders/order?q=${encodeURIComponent(headerSearch.trim())}`
                      : "/onlineorders/order",
                  );
                }}
                className="flex items-center rounded-full border border-stone-200 bg-stone-50 p-1 pl-4 focus-within:border-orange-400 focus-within:bg-white focus-within:ring-2 focus-within:ring-orange-100"
              >
                <Search className="size-4 text-stone-400 shrink-0" />
                <input
                  value={headerSearch}
                  onFocus={() => {
                    setSearchFocused(true);
                    setActiveIdx(-1);
                  }}
                  onChange={(e) => {
                    setHeaderSearch(e.target.value);
                    setSearchFocused(true);
                    setActiveIdx(-1);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setSearchFocused(false);
                    else if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setActiveIdx((i) => Math.min(searchResults.items.length - 1, i + 1));
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setActiveIdx((i) => Math.max(-1, i - 1));
                    }
                  }}
                  placeholder={config.brand.searchPlaceholder}
                  className="h-8 flex-1 bg-transparent px-3 text-xs font-medium text-stone-800 placeholder:text-stone-400 focus:outline-none"
                />
                {headerSearch ? (
                  <button
                    type="button"
                    onClick={() => {
                      setHeaderSearch("");
                      setActiveIdx(-1);
                    }}
                    aria-label="Clear search"
                    className="mr-1 rounded-full p-1 text-stone-400 hover:text-stone-700"
                  >
                    <X className="size-3.5" />
                  </button>
                ) : null}
                <button
                  type="submit"
                  aria-label="Search menu"
                  className="grid size-8 shrink-0 place-items-center rounded-full text-white transition hover:opacity-90"
                  style={{ backgroundColor: effectivePrimary }}
                >
                  <Search className="size-3.5" />
                </button>
              </form>

              {/* Smart Suggestions Dropdown */}
              {searchFocused && searchCatalog ? (
                <div className="absolute inset-x-0 top-12 z-50 overflow-hidden rounded-2xl border border-stone-200 bg-white p-2 shadow-xl">
                  {searchResults.categories.length > 0 ? (
                    <div className="mb-2 border-b border-stone-100 px-2 pb-2">
                      <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-stone-400">
                        {headerSearch.trim() ? "Matching Categories" : "Popular Categories"}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {searchResults.categories.map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                              setSearchFocused(false);
                              router.push(`/onlineorders/order?category=${cat.id}`);
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-bold text-stone-700 hover:border-orange-300 hover:bg-orange-50"
                          >
                            <Sparkles className="size-3 text-orange-500" />
                            <span>{cat.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {searchResults.items.length > 0 ? (
                    <div className="space-y-0.5">
                      <p className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-stone-400">
                        {headerSearch.trim() ? "Matching Dishes" : "Quick Picks"}
                      </p>
                      {searchResults.items.map((item, idx) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSearchFocused(false);
                            setHeaderSearch(item.name);
                            router.push(`/onlineorders/order?q=${encodeURIComponent(item.name)}`);
                          }}
                          className={cn(
                            "flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition",
                            activeIdx === idx ? "bg-orange-50" : "hover:bg-stone-50",
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {item.imageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={item.imageUrl} alt={item.name} className="size-9 shrink-0 rounded-lg object-cover" />
                            ) : (
                              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-orange-50 text-orange-500">
                                <UtensilsCrossed className="size-4" />
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-stone-900">{item.name}</p>
                              <p className="truncate text-[10px] text-stone-500">
                                {item.categoryName}
                                {item.proteinGrams ? ` · ${item.proteinGrams}g protein` : ""}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {item.pricePaise > 0 ? (
                              <span className="text-xs font-extrabold text-stone-900">
                                {formatMoney(item.pricePaise, searchCatalog.currency, searchCatalog.locale)}
                              </span>
                            ) : null}
                            <ArrowRight className="size-3.5 text-stone-400" />
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="px-3 py-4 text-center text-xs text-stone-500">
                      No dishes match &ldquo;{headerSearch}&rdquo;. Try another keyword!
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {/* Right Utility Icons */}
            <div className="flex items-center gap-3 shrink-0">
              <Link href="/onlineorders/offers" className="hidden sm:flex flex-col items-center gap-0.5 text-[10px] font-semibold text-stone-600 hover:text-stone-900">
                <Heart className="size-4" />
                <span>Offers</span>
              </Link>
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                aria-label="Help & Support"
                className="flex flex-col items-center gap-0.5 text-[10px] font-semibold text-stone-600 hover:text-stone-900"
              >
                <LifeBuoy className="size-4" />
                <span>Help</span>
              </button>
              <button
                type="button"
                onClick={() => cart?.openDrawer()}
                className="relative flex flex-col items-center gap-0.5 text-[10px] font-semibold text-stone-700 hover:text-stone-950"
              >
                <span className="relative">
                  <ShoppingBag className="size-4" />
                  {cart && cart.count > 0 ? (
                    <span
                      className="absolute -top-1.5 -right-2 grid min-w-4 h-4 place-items-center rounded-full px-1 text-[9px] font-extrabold text-white"
                      style={{ backgroundColor: effectivePrimary }}
                    >
                      {cart.count}
                    </span>
                  ) : null}
                </span>
                <span>Cart</span>
              </button>
              <Link
                href="/onlineorders/rewards"
                aria-label={customerSession ? `Account (${customerSession.name})` : "Account & Rewards"}
                className="flex flex-col items-center gap-0.5 text-[10px] font-semibold text-stone-600 hover:text-stone-900"
              >
                <span className="relative">
                  <UserRound className="size-4" />
                  {customerSession ? (
                    <span className="absolute -top-0.5 -right-1 size-2 rounded-full bg-emerald-500 ring-2 ring-white" />
                  ) : null}
                </span>
                <span className="max-w-[64px] truncate">
                  {customerSession ? customerSession.name.split(" ")[0] || "Account" : "Account"}
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen((v) => !v)}
                aria-label="Toggle menu"
                className="grid size-9 place-items-center rounded-full border border-stone-200 bg-white text-stone-800 lg:hidden"
              >
                {mobileOpen ? <X className="size-4" /> : <Menu className="size-4" />}
              </button>
            </div>
          </div>

          {mobileOpen ? (
            <nav className="border-t border-stone-200 bg-white px-4 py-3 lg:hidden" aria-label="Mobile navigation">
              <div className="flex flex-col gap-1">
                {navLinks.map((item) => (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "rounded-xl px-3 py-2 text-sm font-semibold",
                      pathname === item.href ? "bg-orange-50 text-orange-700" : "text-stone-700 hover:bg-stone-50",
                    )}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </nav>
          ) : null}
        </header>

        {/* Left Sidebar + Main Content Body */}
        <div className="mx-auto flex w-full max-w-[1400px] flex-1 gap-6 px-4 py-6 sm:px-6 pb-24 lg:pb-10">
          <aside className="hidden w-52 shrink-0 flex-col gap-5 lg:flex">
            <nav className="space-y-1 rounded-2xl border border-stone-200/80 bg-white p-2.5 shadow-2xs" aria-label="Sidebar navigation">
              {navLinks.map((item) => {
                const Icon = sidebarIconFor(item.href);
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold transition",
                      active ? "text-white shadow-xs" : "text-stone-600 hover:bg-stone-50 hover:text-stone-900",
                    )}
                    style={active ? { backgroundColor: effectivePrimary } : undefined}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            {/* Sidebar Mini Promo Card */}
            {config.announcementBar.enabled ? (
              <div className="rounded-2xl border border-orange-200/70 bg-gradient-to-b from-orange-50 to-amber-50/40 p-4 text-center shadow-2xs">
                <p className="text-xs font-extrabold text-stone-900">{config.announcementBar.text}</p>
                <Link
                  href={config.announcementBar.ctaHref || "/onlineorders/offers"}
                  className="mt-3 inline-flex items-center justify-center rounded-full bg-white px-4 py-1.5 text-[11px] font-bold text-stone-900 shadow-xs hover:bg-stone-50"
                >
                  {config.announcementBar.ctaLabel || "Order Now"} →
                </Link>
              </div>
            ) : null}
          </aside>

          <main className="min-w-0 flex-1 ft-page-enter">
            <LiveOrderTrackingCard primaryColor={effectivePrimary} />
            {children}
          </main>
        </div>

        {/* Mobile Bottom Navigation with Elevated Center Order Button */}
        <nav
          aria-label="Bottom navigation"
          className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 items-end border-t border-stone-200 bg-white/95 px-2 pt-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom,0px))] shadow-xl backdrop-blur-md lg:hidden"
        >
          {[
            { href: "/onlineorders", label: "Home", icon: Home, center: false },
            { href: "/onlineorders/order", label: "Menu", icon: LayoutGrid, center: false },
            { href: "/onlineorders/order", label: "Order", icon: ShoppingBag, center: true },
            { href: "/onlineorders/offers", label: "Offers", icon: Tag, center: false },
            { href: "/onlineorders/rewards", label: customerSession ? "Account" : "Account", icon: UserRound, center: false },
          ].map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            if (item.center) {
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => cart?.openDrawer()}
                  className="-mt-5 flex flex-col items-center justify-center gap-0.5"
                >
                  <span
                    className="relative ft-btn-spring grid size-12 place-items-center rounded-full text-white shadow-lg ring-4 ring-white"
                    style={{ backgroundColor: effectivePrimary }}
                  >
                    <Icon className="size-5" />
                    {cart && cart.count > 0 ? (
                      <span className="absolute -top-1 -right-1 grid min-w-5 h-5 place-items-center rounded-full bg-stone-950 px-1 text-[10px] font-extrabold text-white ring-2 ring-white">
                        {cart.count}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-[10px] font-extrabold" style={{ color: effectivePrimary }}>
                    Cart
                  </span>
                </button>
              );
            }
            return (
              <Link
                key={item.label}
                href={item.href}
                className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[10px] font-bold"
                style={{ color: active ? effectivePrimary : "#78716c" }}
              >
                <Icon className="size-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* TasteHouse Clean Light 5-Column Footer */}
        <footer className="border-t border-stone-200 bg-white text-stone-600">
          <div className="mx-auto grid max-w-[1400px] gap-8 px-4 py-12 sm:px-6 md:grid-cols-5">
            <div className="md:col-span-2 space-y-3">
              <div className="flex items-center gap-2">
                {config.brand.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={config.brand.logoUrl} alt={config.brand.siteTitle} className="size-8 rounded-full object-cover" />
                ) : (
                  <span className="grid size-8 place-items-center rounded-full text-white" style={{ backgroundColor: effectivePrimary }}>
                    <UtensilsCrossed className="size-4" />
                  </span>
                )}
                <p className="font-display text-lg font-extrabold text-stone-900">{config.brand.siteTitle}</p>
              </div>
              <p className="max-w-sm text-xs leading-relaxed text-stone-500">
                {config.brand.footerTagline || config.brand.tagline}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {whatsappHref ? (
                  <a href={whatsappHref} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white">
                    <MessageCircle className="size-3.5" /> WhatsApp
                  </a>
                ) : null}
                {config.contact.instagramUrl ? (
                  <a href={config.contact.instagramUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700">
                    <Camera className="size-3.5" /> {config.contact.instagramHandle || "Instagram"}
                  </a>
                ) : null}
                {config.contact.facebookUrl ? (
                  <a href={config.contact.facebookUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700">
                    Facebook
                  </a>
                ) : null}
                {config.contact.youtubeUrl ? (
                  <a href={config.contact.youtubeUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700">
                    YouTube
                  </a>
                ) : null}
                {config.contact.twitterUrl ? (
                  <a href={config.contact.twitterUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700">
                    X / Twitter
                  </a>
                ) : null}
                {(config.contact.customLinks ?? [])
                  .filter((l) => l.group === "social" && l.label.trim() && l.url.trim())
                  .map((link) => (
                    <a
                      key={link.id}
                      href={link.url}
                      target={/^https?:\/\//i.test(link.url) ? "_blank" : undefined}
                      rel={/^https?:\/\//i.test(link.url) ? "noreferrer" : undefined}
                      className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                    >
                      {link.label}
                    </a>
                  ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-stone-900">Explore</p>
              <ul className="space-y-1.5 text-xs">
                {navLinks.map((item) => (
                  <li key={item.id}>
                    <Link href={item.href} className="hover:text-stone-900">{item.label}</Link>
                  </li>
                ))}
                {(config.contact.customLinks ?? [])
                  .filter((l) => l.group === "footer" && l.label.trim() && l.url.trim())
                  .map((link) => (
                    <li key={link.id}>
                      {/^https?:\/\//i.test(link.url) ? (
                        <a href={link.url} target="_blank" rel="noreferrer" className="hover:text-stone-900">
                          {link.label}
                        </a>
                      ) : (
                        <Link href={link.url} className="hover:text-stone-900">
                          {link.label}
                        </Link>
                      )}
                    </li>
                  ))}
              </ul>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-stone-900">Support &amp; Legal</p>
              <ul className="space-y-1.5 text-xs">
                <li><Link href="/onlineorders/order" className="hover:text-stone-900">Order Menu</Link></li>
                <li><Link href="/onlineorders/offers" className="hover:text-stone-900">Offers &amp; Combos</Link></li>
                <li><Link href="/onlineorders/rewards" className="hover:text-stone-900">Loyalty Rewards</Link></li>
                <li><Link href="/onlineorders/p/terms" className="hover:text-stone-900">Terms &amp; Conditions</Link></li>
                <li><Link href="/onlineorders/p/privacy" className="hover:text-stone-900">Privacy Policy</Link></li>
              </ul>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-stone-900">Contact &amp; Pickup</p>
              <ul className="space-y-1.5 text-xs">
                {config.contact.phone ? <li className="flex items-center gap-1.5"><Phone className="size-3.5" /> {config.contact.phone}</li> : null}
                {config.contact.address ? <li className="flex items-start gap-1.5"><MapPin className="mt-0.5 size-3.5 shrink-0" /> <span>{config.contact.address}</span></li> : null}
                <li className="pt-2">
                  <Link
                    href="/onlineorders/order"
                    className="inline-flex items-center rounded-full px-4 py-2 text-xs font-bold text-white"
                    style={{ backgroundColor: effectivePrimary }}
                  >
                    Order Pickup →
                  </Link>
                </li>
              </ul>
            </div>
          </div>
          <div className="border-t border-stone-200 px-4 py-4 text-center text-xs text-stone-400">
            {config.brand.copyrightText}
          </div>
        </footer>
        <HelpTicketModal open={helpOpen} onClose={() => setHelpOpen(false)} primaryColor={effectivePrimary} isLight={true} />
        <PwaInstallAndPushManager siteTitle={config.brand.siteTitle} primaryColor={effectivePrimary} />
      </div>
    );
  }

  return (
    <div
      className="flex min-h-dvh flex-col antialiased selection:bg-amber-500/30"
      style={
        {
          backgroundColor: config.brand.backgroundColor,
          color: config.brand.textColor,
          "--site-primary": config.brand.primaryColor,
          "--site-accent": config.brand.accentColor,
          "--site-bg": config.brand.backgroundColor,
          "--site-surface": config.brand.surfaceColor,
          "--site-text": config.brand.textColor,
          "--site-border": borderCol,
          "--site-muted": mutedCol,
          ...(isDark
            ? {
                "--color-canvas": config.brand.backgroundColor,
                "--color-surface": config.brand.surfaceColor,
                "--color-surface-subtle": "#1b1b1b",
                "--color-ink": config.brand.textColor,
                "--color-ink-secondary": "#d4d4d4",
                "--color-muted": "#a3a3a3",
                "--color-line": "rgba(255,255,255,0.12)",
                "--color-line-subtle": "rgba(255,255,255,0.08)",
                "--color-brand-50": "rgba(255,255,255,0.07)",
                "--color-brand-700": config.brand.primaryColor,
                "--color-brand-800": config.brand.primaryColor,
                "--color-brand-900": config.brand.accentColor,
              }
            : {
                "--color-brand-700": config.brand.primaryColor,
                "--color-brand-800": config.brand.primaryColor,
              }),
        } as unknown as React.CSSProperties
      }
    >
      {/* Announcement Bar */}
      {navPending ? (
        <div className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-black/10">
          <div className="h-full w-1/3 rounded-full ft-nav-shimmer" style={{ backgroundColor: config.brand.accentColor }} />
        </div>
      ) : null}
      {config.announcementBar.enabled && config.announcementBar.text ? (
        <div
          className="px-4 py-2 text-center text-xs font-semibold text-white"
          style={{
            background: `linear-gradient(90deg, ${config.brand.primaryColor}, ${config.brand.accentColor})`,
          }}
        >
          <span>{config.announcementBar.text}</span>
          {config.announcementBar.ctaLabel && config.announcementBar.ctaHref ? (
            <Link
              href={config.announcementBar.ctaHref}
              className="ml-2 inline-flex items-center rounded-full bg-black/25 px-2.5 py-0.5 font-bold text-white hover:bg-black/40"
            >
              {config.announcementBar.ctaLabel} →
            </Link>
          ) : null}
        </div>
      ) : null}

      {/* Crisp Single-Row Header */}
      <header
        className="sticky top-0 z-40 backdrop-blur-xl"
        style={{
          backgroundColor: isDark ? "rgba(12, 11, 10, 0.86)" : "rgba(255, 255, 255, 0.88)",
          borderBottom: `1px solid ${borderCol}`,
        }}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/onlineorders" className="flex items-center gap-2.5 shrink-0">
            {config.brand.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={config.brand.logoUrl}
                alt={config.brand.siteTitle}
                className="size-9 rounded-xl object-cover"
                style={{ border: `1px solid ${borderCol}` }}
              />
            ) : (
              <span
                className="grid size-9 shrink-0 place-items-center rounded-xl text-white shadow-xs"
                style={{
                  background: `linear-gradient(135deg, ${config.brand.primaryColor}, ${config.brand.accentColor})`,
                }}
              >
                <Flame className="size-4" />
              </span>
            )}
            <span className="font-display text-base font-extrabold tracking-tight sm:text-lg whitespace-nowrap">
              {config.brand.siteTitle}
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
            {navLinks.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={cn(
                    "whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider transition",
                    active ? "text-white shadow-xs" : "opacity-75 hover:opacity-100",
                  )}
                  style={active ? { backgroundColor: config.brand.primaryColor } : undefined}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {showAreaPill ? (
              <button
                type="button"
                onClick={() => {
                  setPinCheckMsg(null);
                  setReqDone(false);
                  setLocModalOpen(true);
                }}
                className="hidden lg:inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-[#F2E8D8] transition hover:opacity-90"
                style={{ backgroundColor: config.brand.surfaceColor, border: `1px solid ${borderCol}` }}
              >
                <MapPin className="size-3.5 text-[#FF8A24]" />
                <span className="max-w-[140px] truncate">
                  {cart?.deliveryAreaName ? `To ${cart.deliveryAreaName}` : cart?.deliveryPincode ? `Pin ${cart.deliveryPincode}` : "Select Area"}
                </span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => cart?.openDrawer()}
              aria-label="Open Cart"
              className="relative inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-extrabold text-white transition hover:opacity-90"
              style={{ backgroundColor: config.brand.surfaceColor, border: `1px solid ${borderCol}` }}
            >
              <ShoppingBag className="size-3.5 text-[#FF8A24]" />
              <span className="hidden sm:inline">Cart</span>
              {cart && cart.count > 0 ? (
                <span
                  className="grid min-w-5 h-5 place-items-center rounded-full px-1 text-[10px] font-extrabold text-white"
                  style={{ backgroundColor: config.brand.primaryColor }}
                >
                  {cart.count}
                </span>
              ) : null}
            </button>
            <Link
              href="/onlineorders/offers"
              aria-label="Offers & Deals"
              className="hidden sm:grid size-9 place-items-center rounded-full transition hover:opacity-80"
              style={{ backgroundColor: config.brand.surfaceColor, border: `1px solid ${borderCol}` }}
            >
              <Bell className="size-4" />
            </Link>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Help & Support"
              title="Help & Support"
              className="grid size-9 place-items-center rounded-full transition hover:opacity-80"
              style={{ backgroundColor: config.brand.surfaceColor, border: `1px solid ${borderCol}` }}
            >
              <LifeBuoy className="size-4" />
            </button>
            <Link
              href="/onlineorders/rewards"
              aria-label={customerSession ? `Account (${customerSession.name})` : "Account & Rewards"}
              className="relative inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition hover:opacity-80"
              style={{ backgroundColor: config.brand.surfaceColor, border: `1px solid ${borderCol}` }}
            >
              <span className="relative">
                <UserRound className="size-3.5" />
                {customerSession ? (
                  <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-emerald-400 ring-1 ring-black/40" />
                ) : null}
              </span>
              <span className="hidden sm:inline max-w-[80px] truncate">
                {customerSession ? customerSession.name.split(" ")[0] || "Account" : "Account"}
              </span>
            </Link>
            <Link
              href="/onlineorders/order"
              className="inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-extrabold text-white shadow-md transition hover:opacity-95 whitespace-nowrap"
              style={{
                background: `linear-gradient(135deg, ${config.brand.primaryColor}, ${config.brand.accentColor})`,
              }}
            >
              <ShoppingBag className="size-3.5" />
              <span>Order Now</span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle menu"
              className="grid size-9 place-items-center rounded-full md:hidden"
              style={{ backgroundColor: config.brand.surfaceColor, border: `1px solid ${borderCol}` }}
            >
              {mobileOpen ? <X className="size-4" /> : <Menu className="size-4" />}
            </button>
          </div>
        </div>

        {mobileOpen ? (
          <nav
            className="px-4 py-3 md:hidden"
            style={{ backgroundColor: config.brand.surfaceColor, borderTop: `1px solid ${borderCol}` }}
            aria-label="Mobile navigation"
          >
            <div className="flex flex-col gap-1">
              {navLinks.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className="rounded-xl px-3 py-2.5 text-sm font-bold"
                    style={
                      active
                        ? { backgroundColor: config.brand.primaryColor, color: "#ffffff" }
                        : undefined
                    }
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </nav>
        ) : null}
      </header>

      <main className="flex-1 pb-24 md:pb-10 ft-page-enter">
        <div className="mx-auto max-w-7xl px-4">
          <LiveOrderTrackingCard primaryColor={config.brand.primaryColor} />
        </div>
        {children}
      </main>

      <nav
        aria-label="Bottom navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 px-2 py-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom,0px))] shadow-2xl backdrop-blur-xl md:hidden"
        style={{
          backgroundColor: isDark ? "rgba(20, 18, 16, 0.94)" : "rgba(255, 255, 255, 0.94)",
          borderTop: `1px solid ${borderCol}`,
        }}
      >
        {[
          { href: "/onlineorders", label: "Home", icon: Home },
          { href: "/onlineorders/order", label: "Menu", icon: UtensilsCrossed },
          { href: "/onlineorders/offers", label: "Offers", icon: Tag },
          { href: "/onlineorders/find-us", label: "Find Us", icon: MapPin },
          { href: "/onlineorders/rewards", label: "Account", icon: UserRound },
        ].map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[10px] font-bold transition"
              style={{ color: active ? config.brand.accentColor : mutedCol }}
            >
              <span
                className={cn("grid size-7 place-items-center rounded-full transition", active && "text-white")}
                style={active ? { backgroundColor: config.brand.primaryColor } : undefined}
              >
                <Icon className="size-3.5" />
              </span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <footer
        className="mt-10"
        style={{
          backgroundColor: isDark ? "#080706" : "#141210",
          color: "#e7e5e4",
          borderTop: `1px solid ${borderCol}`,
        }}
      >
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-4">
          <div className="md:col-span-2 space-y-3">
            <div className="flex items-center gap-2.5">
              {config.brand.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={config.brand.logoUrl} alt={config.brand.siteTitle} className="h-9 w-auto rounded-lg object-contain" />
              ) : (
                <span
                  className="grid size-8 place-items-center rounded-lg text-white"
                  style={{ backgroundColor: config.brand.primaryColor }}
                >
                  <Flame className="size-4" />
                </span>
              )}
              <p className="font-display text-lg font-extrabold text-white">{config.brand.siteTitle}</p>
            </div>
            <p className="max-w-md text-sm text-stone-400">{config.brand.footerTagline || config.brand.tagline}</p>
            <div className="flex flex-wrap gap-2 pt-2">
              {whatsappHref ? (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  <MessageCircle className="size-3.5" /> WhatsApp
                </a>
              ) : null}
              {config.contact.instagramUrl ? (
                <a
                  href={config.contact.instagramUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <Camera className="size-3.5" /> {config.contact.instagramHandle || "Instagram"}
                </a>
              ) : null}
              {config.contact.facebookUrl ? (
                <a
                  href={config.contact.facebookUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                >
                  Facebook
                </a>
              ) : null}
              {config.contact.youtubeUrl ? (
                <a
                  href={config.contact.youtubeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                >
                  YouTube
                </a>
              ) : null}
              {config.contact.twitterUrl ? (
                <a
                  href={config.contact.twitterUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                >
                  X / Twitter
                </a>
              ) : null}
              {config.contact.googleMapsUrl ? (
                <a
                  href={config.contact.googleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <MapPin className="size-3.5" /> Directions
                </a>
              ) : null}
              {(config.contact.customLinks ?? [])
                .filter((l) => l.group === "social" && l.label.trim() && l.url.trim())
                .map((link) => (
                  <a
                    key={link.id}
                    href={link.url}
                    target={/^https?:\/\//i.test(link.url) ? "_blank" : undefined}
                    rel={/^https?:\/\//i.test(link.url) ? "noreferrer" : undefined}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                  >
                    {link.label}
                  </a>
                ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-stone-400">Quick Links</p>
            <ul className="space-y-1.5 text-sm">
              {navLinks.map((item) => (
                <li key={item.id}>
                  <Link href={item.href} className="text-stone-300 hover:text-white">
                    {item.label}
                  </Link>
                </li>
              ))}
              {(config.contact.customLinks ?? [])
                .filter((l) => l.group === "footer" && l.label.trim() && l.url.trim())
                .map((link) => (
                  <li key={link.id}>
                    {/^https?:\/\//i.test(link.url) ? (
                      <a href={link.url} target="_blank" rel="noreferrer" className="text-stone-300 hover:text-white">
                        {link.label}
                      </a>
                    ) : (
                      <Link href={link.url} className="text-stone-300 hover:text-white">
                        {link.label}
                      </Link>
                    )}
                  </li>
                ))}
            </ul>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-stone-400">Visit &amp; Order</p>
            <ul className="space-y-1.5 text-sm text-stone-300">
              {config.contact.phone ? (
                <li className="flex items-center gap-1.5">
                  <Phone className="size-3.5 shrink-0 text-stone-400" /> {config.contact.phone}
                </li>
              ) : null}
              {config.contact.operatingHours ? (
                <li className="text-xs text-stone-400">
                  Hours: <span className="text-stone-200">{config.contact.operatingHours}</span>
                </li>
              ) : null}
              {config.contact.email ? (
                <li className="text-xs text-stone-300">{config.contact.email}</li>
              ) : null}
              {config.contact.address ? (
                <li className="flex items-start gap-1.5">
                  <MapPin className="mt-0.5 size-3.5 shrink-0 text-stone-400" /> <span>{config.contact.address}</span>
                </li>
              ) : null}
              <li className="pt-2">
                <Link
                  href="/onlineorders/order"
                  className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-white"
                  style={{ backgroundColor: config.brand.primaryColor }}
                >
                  Order Pickup Online →
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10 px-4 py-4 text-center text-xs text-stone-500">
          {config.brand.copyrightText}
        </div>
      </footer>

      {locModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#141210] p-5 text-[#F2E8D8] shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold">Choose your delivery location</h3>
              <button type="button" onClick={() => setLocModalOpen(false)} className="rounded-lg p-1.5 hover:bg-white/10">
                <X className="size-4" />
              </button>
            </div>
            <div className="flex gap-2">
              <input
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Enter 6-digit pincode"
                maxLength={12}
                className="h-10 flex-1 rounded-xl border border-white/15 bg-[#1B1917] px-3 text-sm text-[#F2E8D8] focus:border-[#F36A18] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const res = resolveDeliveryArea(config.checkout, { pincode: pinInput.trim() });
                  if (res.serviceable) {
                    const label = res.area?.areaName || `Pin ${pinInput.trim()}`;
                    cart?.setDeliveryLocation({
                      areaId: res.area?.id ?? "",
                      areaName: res.area?.areaName ?? "",
                      pincode: pinInput.trim(),
                    });
                    setPinCheckMsg({
                      ok: true,
                      text: `Delivering to ${label} (${res.feePaise === 0 ? "Free delivery" : `₹${Math.round(res.feePaise / 100)} fee`})`,
                    });
                  } else {
                    setPinCheckMsg({ ok: false, text: "This pincode is not serviceable yet. Request it below!" });
                  }
                }}
                className="rounded-xl px-4 text-xs font-extrabold text-white"
                style={{ backgroundColor: config.brand.primaryColor || "#F36A18" }}
              >
                Check
              </button>
            </div>

            {pinCheckMsg ? (
              <div
                className={`rounded-xl border p-3 text-xs ${
                  pinCheckMsg.ok
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                    : "border-amber-500/40 bg-amber-500/15 text-amber-200"
                }`}
              >
                <p className="font-semibold">{pinCheckMsg.text}</p>
                {!pinCheckMsg.ok && !reqDone ? (
                  <div className="mt-2.5 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={reqAreaName}
                        onChange={(e) => setReqAreaName(e.target.value)}
                        placeholder="Area name"
                        className="h-8 rounded-lg border border-white/15 bg-[#101010] px-2.5 text-xs text-white"
                      />
                      <input
                        value={reqPhone}
                        onChange={(e) => setReqPhone(e.target.value)}
                        placeholder="Phone (optional)"
                        className="h-8 rounded-lg border border-white/15 bg-[#101010] px-2.5 text-xs text-white"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={reqSaving}
                      onClick={async () => {
                        setReqSaving(true);
                        const r = await requestPincodeAction({ pincode: pinInput.trim(), areaName: reqAreaName, phone: reqPhone });
                        setReqSaving(false);
                        if (r.ok) setReqDone(true);
                      }}
                      className="w-full rounded-lg bg-[#F36A18] py-1.5 text-xs font-bold text-white"
                    >
                      {reqSaving ? "Submitting..." : "Request this pincode"}
                    </button>
                  </div>
                ) : !pinCheckMsg.ok && reqDone ? (
                  <p className="mt-1 text-emerald-300 font-bold">Request sent! We will notify you once we expand here.</p>
                ) : null}
              </div>
            ) : null}

            {enabledAreas.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#F2E8D8]/60">Serviceable Delivery Areas</p>
                <div className="max-h-52 space-y-1.5 overflow-y-auto">
                  {enabledAreas.map((a) => {
                    const selected = cart?.deliveryAreaId === a.id;
                    const firstPin = a.pincodes.split(",")[0]?.trim() ?? "";
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          cart?.setDeliveryLocation({ areaId: a.id, areaName: a.areaName, pincode: firstPin });
                          setLocModalOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                          selected ? "border-[#F36A18] bg-[#F36A18]/15" : "border-white/10 bg-[#1B1917] hover:border-white/25"
                        }`}
                      >
                        <div>
                          <p className="font-bold text-[#F2E8D8]">{a.areaName}</p>
                          {a.pincodes ? <p className="text-[10px] text-[#F2E8D8]/55">Pincodes: {a.pincodes}</p> : null}
                        </div>
                        <span className="font-bold text-[#FF8A24]">
                          {a.deliveryFeePaise === 0 ? "Free delivery" : `₹${Math.round(a.deliveryFeePaise / 100)} fee`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      <HelpTicketModal open={helpOpen} onClose={() => setHelpOpen(false)} primaryColor={config.brand.primaryColor} isLight={!isDark} />
      <PwaInstallAndPushManager siteTitle={config.brand.siteTitle} primaryColor={config.brand.primaryColor} />
    </div>
  );
}
