"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  ChevronLeft,
  ChevronRight,
  Flame,
  Heart,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tag,
  UtensilsCrossed,
} from "lucide-react";
import { isDarkHex, type WebsiteConfig } from "@/lib/website-config";
import type { ChannelMenu, MenuProduct } from "@/server/services/menu";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import { useWebCart } from "./cart-context";

export function HomeStorefront({
  config,
  menu,
  currency,
  locale,
  coupons,
}: {
  config: WebsiteConfig;
  menu: ChannelMenu | null;
  currency: string;
  locale: string;
  coupons: { id: string; code: string; name: string; kind: string; value: number; minOrderPaise: number }[];
}) {
  const fmt = (p: number) => formatMoney(p, currency, locale);
  const cart = useWebCart();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [activeCatId, setActiveCatId] = useState<string>("all");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [slideIdx, setSlideIdx] = useState(0);

  const isDark = isDarkHex(config.brand.backgroundColor);
  const borderCol = isDark ? "rgba(255,255,255,0.09)" : "rgba(0,0,0,0.08)";
  const mutedCol = isDark ? "rgba(250,250,249,0.64)" : "rgba(28,25,23,0.62)";

  const heroSlides = useMemo(() => {
    const enabled = config.heroSlides.filter((s) => s.enabled);
    if (enabled.length > 0) return enabled;
    const hero = config.homeSections.find((s) => s.type === "hero" && s.enabled);
    return hero
      ? [
          {
            id: hero.id,
            enabled: true,
            eyebrow: hero.eyebrow,
            title: hero.title,
            subtitle: hero.subtitle,
            ctaLabel: hero.ctaLabel || "Order Now",
            ctaHref: hero.ctaHref || "/onlineorders/order",
            bannerHref: hero.ctaHref || "/onlineorders/order",
            imageUrl: hero.imageUrl || config.brand.heroImageUrl,
            bgColor: config.brand.primaryColor,
          },
        ]
      : [];
  }, [config]);

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const t = setInterval(() => {
      setSlideIdx((i) => (i + 1) % heroSlides.length);
    }, 5500);
    return () => clearInterval(t);
  }, [heroSlides.length]);

  const activeSlide = heroSlides[slideIdx % Math.max(1, heroSlides.length)] ?? null;
  const categories = useMemo(() => menu?.categories.filter((c) => c.products.some((p) => p.available)) ?? [], [menu]);

  const allProducts = useMemo(() => {
    const list: (MenuProduct & { categoryName: string; categoryIdResolved: string })[] = [];
    for (const c of categories) {
      for (const p of c.products) {
        if (p.available) list.push({ ...p, categoryName: c.name, categoryIdResolved: c.id });
      }
    }
    return list;
  }, [categories]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allProducts.filter((p) => {
      if (activeCatId !== "all" && p.categoryIdResolved !== activeCatId) return false;
      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        (p.description ?? "").toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q)
      );
    });
  }, [allProducts, activeCatId, search]);

  const popularProducts = filteredProducts.slice(0, 8);
  const topCoupon = coupons[0] ?? null;

  const toggleFav = (id: string) => {
    setFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 pt-6 pb-8 sm:px-6">
      {/* Greeting + Search Bar */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest" style={{ color: config.brand.accentColor }}>
              {config.brand.greetingText}
            </p>
            <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
              {config.brand.tagline}
            </h1>
          </div>
          <Link
            href="/onlineorders/rewards"
            className="hidden sm:inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition hover:opacity-90"
            style={{ backgroundColor: config.brand.surfaceColor, border: `1px solid ${borderCol}` }}
          >
            <Award className="size-4" style={{ color: config.brand.accentColor }} />
            <span>Check My Rewards</span>
          </Link>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 opacity-50" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={config.brand.searchPlaceholder}
              className="h-12 w-full rounded-2xl pr-4 pl-11 text-sm font-medium transition focus:outline-none"
              style={{
                backgroundColor: config.brand.surfaceColor,
                border: `1px solid ${borderCol}`,
                color: config.brand.textColor,
              }}
            />
          </div>
          <Link
            href="/onlineorders/order"
            aria-label="Filter and Order Menu"
            className="grid size-12 shrink-0 place-items-center rounded-2xl text-white shadow-md transition hover:opacity-95"
            style={{
              background: `linear-gradient(135deg, ${config.brand.primaryColor}, ${config.brand.accentColor})`,
            }}
          >
            <SlidersHorizontal className="size-4" />
          </Link>
        </div>
      </section>

      {/* Hero Promo Slider Carousel */}
      {activeSlide ? (
        <section
          className="relative overflow-hidden rounded-3xl p-6 text-white shadow-2xl sm:p-10"
          style={{
            background: `radial-gradient(circle at top right, ${config.brand.accentColor}38, transparent 55%), linear-gradient(135deg, ${activeSlide.bgColor || config.brand.primaryColor} 0%, #110e0c 100%)`,
            border: "1px solid rgba(255,255,255,0.1)",
          }}
        >
          <div className="grid items-center gap-8 md:grid-cols-12">
            <div className="space-y-4 md:col-span-7">
              {activeSlide.eyebrow ? (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white shadow-sm"
                  style={{ backgroundColor: config.brand.primaryColor }}
                >
                  <Flame className="size-3.5" /> {activeSlide.eyebrow}
                </span>
              ) : null}
              <Link href={activeSlide.bannerHref || activeSlide.ctaHref || "/onlineorders/order"} className="block group">
                <h2 className="font-display text-3xl font-extrabold leading-[1.1] tracking-tight text-white group-hover:opacity-90 sm:text-5xl">
                  {activeSlide.title}
                </h2>
              </Link>
              {activeSlide.subtitle ? (
                <p className="max-w-lg text-sm leading-relaxed text-stone-200/90 sm:text-base">
                  {activeSlide.subtitle}
                </p>
              ) : null}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {activeSlide.ctaLabel ? (
                  <Link
                    href={activeSlide.ctaHref || activeSlide.bannerHref || "/onlineorders/order"}
                    className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-extrabold text-white shadow-lg transition hover:scale-[1.02]"
                    style={{
                      background: `linear-gradient(135deg, ${config.brand.primaryColor}, ${config.brand.accentColor})`,
                    }}
                  >
                    <span>{activeSlide.ctaLabel}</span>
                    <ArrowRight className="size-4" />
                  </Link>
                ) : null}
                <Link
                  href="/onlineorders/find-us"
                  className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-5 py-3 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/20"
                >
                  Find Truck
                </Link>
              </div>
            </div>

            <Link
              href={activeSlide.bannerHref || activeSlide.ctaHref || "/onlineorders/order"}
              className="block md:col-span-5"
            >
              {activeSlide.imageUrl || config.brand.heroImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeSlide.imageUrl || config.brand.heroImageUrl}
                  alt={activeSlide.title}
                  className="aspect-[4/3] w-full rounded-2xl border border-white/15 object-cover shadow-2xl transition duration-300 hover:scale-[1.02]"
                />
              ) : (
                <div className="rounded-2xl border border-white/15 bg-black/35 p-5 backdrop-blur-md">
                  <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-amber-300">
                    <span>Fresh Off The Grill</span>
                    <Sparkles className="size-4" />
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {allProducts.slice(0, 3).map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-3 rounded-xl bg-white/10 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-white">{p.displayName}</p>
                          <p className="text-[11px] text-stone-300">
                            {p.proteinGrams ? `${p.proteinGrams}g protein` : p.categoryName}
                            {p.calories ? ` · ${p.calories} kcal` : ""}
                          </p>
                        </div>
                        <span className="shrink-0 font-display text-sm font-extrabold text-amber-300">
                          {p.variants[0] ? fmt(p.variants[0].pricePaise) : "View"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Link>
          </div>

          {heroSlides.length > 1 ? (
            <div className="mt-6 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                {heroSlides.map((sl, i) => (
                  <button
                    key={sl.id}
                    type="button"
                    aria-label={`Go to slide ${i + 1}`}
                    onClick={() => setSlideIdx(i)}
                    className={cn(
                      "h-2 rounded-full transition-all",
                      i === slideIdx % heroSlides.length ? "w-7 bg-white" : "w-2 bg-white/35 hover:bg-white/70",
                    )}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Previous slide"
                  onClick={() => setSlideIdx((i) => (i - 1 + heroSlides.length) % heroSlides.length)}
                  className="grid size-8 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next slide"
                  onClick={() => setSlideIdx((i) => (i + 1) % heroSlides.length)}
                  className="grid size-8 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Horizontal Category Filter Strip */}
      {categories.length > 0 ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold tracking-tight sm:text-xl">Browse Categories</h2>
            <Link href="/onlineorders/order" className="text-xs font-bold hover:underline" style={{ color: config.brand.accentColor }}>
              Full Menu →
            </Link>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveCatId("all")}
              className="flex shrink-0 items-center gap-2.5 rounded-2xl px-4 py-3 text-xs font-bold transition"
              style={
                activeCatId === "all"
                  ? { backgroundColor: config.brand.primaryColor, color: "#ffffff" }
                  : { backgroundColor: config.brand.surfaceColor, border: `1px solid ${borderCol}` }
              }
            >
              <UtensilsCrossed className="size-4" />
              <span>All Items</span>
            </button>
            {categories.map((cat) => {
              const firstImg = cat.products.find((p) => p.imageUrl)?.imageUrl;
              const active = activeCatId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCatId(cat.id)}
                  className="flex shrink-0 items-center gap-2.5 rounded-2xl px-4 py-3 text-xs font-bold transition"
                  style={
                    active
                      ? { backgroundColor: config.brand.primaryColor, color: "#ffffff" }
                      : { backgroundColor: config.brand.surfaceColor, border: `1px solid ${borderCol}` }
                  }
                >
                  {firstImg ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={firstImg} alt={cat.name} loading="lazy" decoding="async" className="size-6 rounded-full object-cover" />
                  ) : null}
                  <span className="whitespace-nowrap">{cat.name}</span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Signature Dishes / Popular Picks */}
      {popularProducts.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: config.brand.accentColor }}>
                Chef&apos;s Favorites
              </p>
              <h2 className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">{config.brand.popularTitle}</h2>
            </div>
            <Link
              href={activeCatId === "all" ? "/onlineorders/order" : `/onlineorders/order?category=${activeCatId}`}
              className="text-xs font-bold hover:underline"
              style={{ color: config.brand.accentColor }}
            >
              View All →
            </Link>
          </div>

          <div
            className={cn(
              "grid gap-4",
              popularProducts.length === 1
                ? "grid-cols-1 sm:grid-cols-2"
                : popularProducts.length === 2
                  ? "grid-cols-1 sm:grid-cols-2"
                  : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",
            )}
          >
            {popularProducts.map((p, idx) => {
              const isFav = favorites.includes(p.id);
              const price = p.variants[0]?.pricePaise ?? 0;
              return (
                <div
                  key={p.id}
                  className="group flex flex-col justify-between overflow-hidden rounded-3xl p-3.5 shadow-md transition hover:-translate-y-1"
                  style={{
                    backgroundColor: config.brand.surfaceColor,
                    border: `1px solid ${borderCol}`,
                  }}
                >
                  <div>
                    <div
                      className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl"
                      style={{
                        background: `linear-gradient(135deg, ${config.brand.primaryColor}35, ${config.brand.accentColor}20)`,
                      }}
                    >
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.imageUrl}
                          alt={p.displayName}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 opacity-60">
                          <UtensilsCrossed className="size-8" style={{ color: config.brand.accentColor }} />
                          <span className="text-[10px] font-bold uppercase tracking-widest">{p.categoryName}</span>
                        </div>
                      )}
                      <span
                        className="absolute top-2.5 left-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-xs"
                        style={{ backgroundColor: idx === 0 ? config.brand.primaryColor : config.brand.accentColor }}
                      >
                        {p.proteinGrams ? `${p.proteinGrams}g Protein` : idx === 0 ? "Bestseller" : "Popular"}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleFav(p.id)}
                        aria-label="Favorite"
                        className="absolute top-2.5 right-2.5 grid size-8 place-items-center rounded-full bg-black/50 text-white backdrop-blur-xs"
                      >
                        <Heart className={cn("size-4", isFav ? "fill-red-500 text-red-500" : "text-white")} />
                      </button>
                    </div>

                    <div className="mt-3.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-base font-extrabold line-clamp-1">{p.displayName}</h3>
                        <span className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-400 shrink-0">
                          <Star className="size-3.5 fill-amber-400" /> 4.9
                        </span>
                      </div>
                      <p className="line-clamp-2 text-xs leading-relaxed" style={{ color: mutedCol }}>
                        {p.description || (p.calories ? `${p.calories} kcal · Freshly prepared to order` : "Freshly prepared to order")}
                      </p>
                    </div>
                  </div>

                  <div
                    className="mt-4 flex items-center justify-between pt-3"
                    style={{ borderTop: `1px solid ${borderCol}` }}
                  >
                    <span className="font-display text-lg font-extrabold">{fmt(price)}</span>
                    <button
                      type="button"
                      disabled={price <= 0}
                      onClick={() => {
                        const defaultVar = p.variants[0];
                        const hasRequiredMods = p.modifierGroups.some((g) => g.minSelect > 0);
                        if (cart && defaultVar && p.variants.length === 1 && !hasRequiredMods) {
                          cart.addItem({
                            productId: p.id,
                            variantId: defaultVar.id,
                            name: p.displayName,
                            variantName: defaultVar.name,
                            unitPricePaise: defaultVar.pricePaise,
                            imageUrl: p.imageUrl,
                            modifierOptionIds: [],
                            modifierNames: [],
                          });
                          cart.openDrawer();
                        } else {
                          router.push(`/onlineorders/order?item=${p.id}`);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:opacity-95 disabled:opacity-40"
                      style={{ backgroundColor: config.brand.primaryColor }}
                    >
                      <Plus className="size-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Bento Deals & Rewards Strip */}
      <section className="grid gap-4 md:grid-cols-2">
        {topCoupon ? (
          <div
            className="flex flex-col justify-between gap-4 rounded-3xl p-6 text-white shadow-lg"
            style={{
              background: `linear-gradient(135deg, ${config.brand.primaryColor}, ${config.brand.accentColor})`,
            }}
          >
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-white/90">
                <Tag className="size-3.5" /> Special Offer
              </span>
              <h3 className="font-display text-2xl font-extrabold">{topCoupon.name}</h3>
              <p className="text-sm text-white/90">
                {topCoupon.kind === "percent" ? `${topCoupon.value / 100}% OFF` : `${fmt(topCoupon.value)} OFF`}
                {topCoupon.minOrderPaise > 0 ? ` above ${fmt(topCoupon.minOrderPaise)}` : ""} · Code:{" "}
                <strong className="font-mono underline">{topCoupon.code}</strong>
              </p>
            </div>
            <Link
              href="/onlineorders/order"
              className="inline-flex w-fit items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-extrabold text-stone-950 shadow-sm"
            >
              <span>Claim &amp; Order</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        ) : (
          <div
            className="flex flex-col justify-between gap-4 rounded-3xl p-6 text-white shadow-lg"
            style={{
              background: `linear-gradient(135deg, ${config.brand.primaryColor}, ${config.brand.accentColor})`,
            }}
          >
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-white/90">
                <Sparkles className="size-3.5" /> Signature Combos &amp; Deals
              </span>
              <h3 className="font-display text-2xl font-extrabold">Save With Charcoal Combos</h3>
              <p className="text-sm text-white/90">
                Order our signature wraps, loaded fries, and charcoal grills together for maximum value.
              </p>
            </div>
            <Link
              href="/onlineorders/offers"
              className="inline-flex w-fit items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-extrabold text-stone-950 shadow-sm"
            >
              <span>Explore Offers</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        )}

        <div
          className="flex flex-col justify-between gap-4 rounded-3xl p-6 shadow-md"
          style={{
            backgroundColor: config.brand.surfaceColor,
            border: `1px solid ${borderCol}`,
          }}
        >
          <div className="space-y-1.5">
            <span
              className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider"
              style={{ color: config.brand.accentColor }}
            >
              <Award className="size-3.5" /> Loyalty &amp; Punch Card
            </span>
            <h3 className="font-display text-2xl font-extrabold">Earn Points on Every Order</h3>
            <p className="text-sm" style={{ color: mutedCol }}>
              {config.pages.rewards.punchCardRewardText}
            </p>
          </div>
          <Link
            href="/onlineorders/rewards"
            className="inline-flex w-fit items-center gap-2 rounded-full px-5 py-2.5 text-xs font-extrabold text-white"
            style={{ backgroundColor: config.brand.primaryColor }}
          >
            <span>View My Points &amp; Stamps</span>
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </section>
    </div>
  );
}
