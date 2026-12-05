"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, ChevronLeft, ChevronRight, Flame, Heart, Plus, Search, ShoppingBag, Star, Tag, UtensilsCrossed } from "lucide-react";
import type { WebsiteConfig } from "@/lib/website-config";
import type { ChannelMenu, MenuProduct } from "@/server/services/menu";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";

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
  const [search, setSearch] = useState("");
  const [activeCatId, setActiveCatId] = useState<string>("all");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [slideIdx, setSlideIdx] = useState(0);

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
    }, 5000);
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

  const popularProducts = filteredProducts.slice(0, 6);
  const bestSellingProducts = filteredProducts.slice(0, 4);
  const topCoupon = coupons[0] ?? null;

  const toggleFav = (id: string) => {
    setFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 pt-5 pb-8 sm:px-6">
      {/* Top App Greeting + Search Bar */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-muted">{config.brand.greetingText}</p>
            <h1 className="font-display text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
              {config.brand.tagline}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/onlineorders/offers"
              aria-label="Active Offers"
              className="relative grid size-10 place-items-center rounded-2xl border border-line bg-surface text-ink shadow-2xs hover:bg-brand-50"
            >
              <Bell className="size-4" />
              {coupons.length > 0 ? (
                <span
                  className="absolute -top-1 -right-1 grid size-4 place-items-center rounded-full text-[10px] font-extrabold text-white"
                  style={{ backgroundColor: config.brand.accentColor }}
                >
                  {coupons.length}
                </span>
              ) : null}
            </Link>
            <Link
              href="/onlineorders/order"
              aria-label="Order Bag"
              className="grid size-10 place-items-center rounded-2xl border border-line bg-surface text-ink shadow-2xs hover:bg-brand-50"
            >
              <ShoppingBag className="size-4" />
            </Link>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={config.brand.searchPlaceholder}
              className="h-12 w-full rounded-2xl border border-line bg-surface pr-4 pl-10 text-sm font-medium text-ink shadow-2xs transition focus:border-brand-500 focus:outline-none"
            />
          </div>
          <Link
            href="/onlineorders/order"
            className="inline-flex h-12 shrink-0 items-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold text-white shadow-sm transition hover:opacity-95 sm:px-5 sm:text-sm"
            style={{ backgroundColor: config.brand.accentColor }}
          >
            <span>Order Menu</span>
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>

      {/* Hero Promo Slider Carousel */}
      {activeSlide ? (
        <section
          className="relative overflow-hidden rounded-3xl p-6 text-white shadow-xl sm:p-9 transition-colors duration-500"
          style={{
            background: `linear-gradient(135deg, ${activeSlide.bgColor || config.brand.primaryColor} 0%, #1c1917 100%)`,
          }}
        >
          <div className="grid items-center gap-6 md:grid-cols-12">
            <div className="space-y-4 md:col-span-7">
              {activeSlide.eyebrow ? (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white shadow-xs"
                  style={{ backgroundColor: config.brand.accentColor }}
                >
                  <Flame className="size-3.5" /> {activeSlide.eyebrow}
                </span>
              ) : null}
              <Link href={activeSlide.bannerHref || activeSlide.ctaHref || "/onlineorders/order"} className="block group">
                <h2 className="font-display text-3xl font-extrabold leading-tight tracking-tight text-white group-hover:underline sm:text-4xl lg:text-5xl">
                  {activeSlide.title}
                </h2>
              </Link>
              {activeSlide.subtitle ? (
                <p className="max-w-lg text-sm leading-relaxed text-white/85 sm:text-base">
                  {activeSlide.subtitle}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-3 pt-1">
                {activeSlide.ctaLabel ? (
                  <Link
                    href={activeSlide.ctaHref || activeSlide.bannerHref || "/onlineorders/order"}
                    className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-extrabold text-white shadow-lg transition hover:opacity-95"
                    style={{ backgroundColor: config.brand.accentColor }}
                  >
                    <span>{activeSlide.ctaLabel}</span>
                    <ArrowRight className="size-4" />
                  </Link>
                ) : null}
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
                  className="aspect-[4/3] w-full rounded-2xl border border-white/15 object-cover shadow-2xl transition hover:scale-[1.01]"
                />
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  {allProducts.slice(0, 4).map((p) => (
                    <div
                      key={p.id}
                      className="rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-xs transition hover:bg-white/15"
                    >
                      <p className="truncate text-xs font-bold text-white">{p.displayName}</p>
                      <p className="mt-1 text-[11px] font-extrabold text-amber-300">
                        {p.variants[0] ? fmt(p.variants[0].pricePaise) : "View"}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Link>
          </div>

          {/* Slider Controls & Dots */}
          {heroSlides.length > 1 ? (
            <div className="mt-5 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                {heroSlides.map((sl, i) => (
                  <button
                    key={sl.id}
                    type="button"
                    aria-label={`Go to slide ${i + 1}`}
                    onClick={() => setSlideIdx(i)}
                    className={cn(
                      "h-2 rounded-full transition-all",
                      i === slideIdx % heroSlides.length ? "w-6 bg-white" : "w-2 bg-white/40 hover:bg-white/70",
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

      {/* Horizontal Category Circles / Pills */}
      {categories.length > 0 ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold text-ink">Categories</h2>
            <Link
              href="/onlineorders/order"
              className="text-xs font-bold hover:underline"
              style={{ color: config.brand.accentColor }}
            >
              View All →
            </Link>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveCatId("all")}
              className={cn(
                "flex shrink-0 flex-col items-center gap-1.5 rounded-2xl border px-4 py-3 text-xs font-bold transition",
                activeCatId === "all"
                  ? "border-brand-700 bg-brand-50 text-brand-950 shadow-xs"
                  : "border-line bg-surface text-ink-secondary hover:bg-canvas",
              )}
            >
              <span className="grid size-10 place-items-center rounded-full bg-brand-700 text-white">
                <UtensilsCrossed className="size-4" />
              </span>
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
                  className={cn(
                    "flex shrink-0 flex-col items-center gap-1.5 rounded-2xl border px-4 py-3 text-xs font-bold transition",
                    active
                      ? "border-brand-700 bg-brand-50 text-brand-950 shadow-xs"
                      : "border-line bg-surface text-ink-secondary hover:bg-canvas",
                  )}
                >
                  {firstImg ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={firstImg} alt={cat.name} className="size-10 rounded-full object-cover border border-line" />
                  ) : (
                    <span className="grid size-10 place-items-center rounded-full bg-amber-100 font-display text-sm font-extrabold text-amber-900">
                      {cat.name.slice(0, 1)}
                    </span>
                  )}
                  <span className="max-w-[84px] truncate">{cat.name}</span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Popular Picks Grid */}
      {popularProducts.length > 0 ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold text-ink">{config.brand.popularTitle}</h2>
            <Link
              href={activeCatId === "all" ? "/onlineorders/order" : `/onlineorders/order?category=${activeCatId}`}
              className="text-xs font-bold hover:underline"
              style={{ color: config.brand.accentColor }}
            >
              View All →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
            {popularProducts.map((p, idx) => {
              const isFav = favorites.includes(p.id);
              const price = p.variants[0]?.pricePaise ?? 0;
              return (
                <div
                  key={p.id}
                  className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-line bg-surface p-2.5 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div>
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-canvas">
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.imageUrl}
                          alt={p.displayName}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center text-brand-700/40">
                          <UtensilsCrossed className="size-6" />
                        </div>
                      )}
                      <span
                        className="absolute top-2 left-2 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-white"
                        style={{ backgroundColor: idx === 0 ? config.brand.accentColor : config.brand.primaryColor }}
                      >
                        {p.proteinGrams ? `${p.proteinGrams}g Protein` : idx === 0 ? "Bestseller" : "Popular"}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleFav(p.id)}
                        aria-label="Favorite"
                        className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-white/90 text-ink shadow-2xs"
                      >
                        <Heart className={cn("size-3.5", isFav ? "fill-red-500 text-red-500" : "text-muted")} />
                      </button>
                    </div>
                    <h3 className="mt-2.5 line-clamp-1 font-display text-sm font-bold text-ink">{p.displayName}</h3>
                    <p className="line-clamp-1 text-[11px] text-muted">
                      {p.calories ? `${p.calories} kcal · ` : ""}
                      {p.categoryName}
                    </p>
                    <div className="mt-1 flex items-center gap-1 text-[11px] font-bold text-amber-600">
                      <Star className="size-3 fill-amber-400 text-amber-500" /> 4.8
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between pt-2 border-t border-line/60">
                    <span className="font-display text-sm font-extrabold text-ink">{fmt(price)}</span>
                    <Link
                      href={`/onlineorders/order?category=${p.categoryIdResolved}`}
                      aria-label={`Order ${p.displayName}`}
                      className="grid size-8 place-items-center rounded-full text-white shadow-xs transition hover:opacity-90"
                      style={{ backgroundColor: config.brand.accentColor }}
                    >
                      <Plus className="size-4" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Special Offer Banner Card */}
      {topCoupon ? (
        <section
          className="flex flex-col justify-between gap-4 rounded-3xl p-6 text-white shadow-md sm:flex-row sm:items-center sm:p-7"
          style={{
            background: `linear-gradient(90deg, #1f140e 0%, ${config.brand.primaryColor} 100%)`,
          }}
        >
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Tag className="size-3.5" /> Special Offer
            </span>
            <h2 className="font-display text-2xl font-extrabold">{topCoupon.name}</h2>
            <p className="text-sm text-white/80">
              {topCoupon.kind === "percent" ? `${topCoupon.value / 100}% OFF` : `${fmt(topCoupon.value)} OFF`}
              {topCoupon.minOrderPaise > 0 ? ` on orders above ${fmt(topCoupon.minOrderPaise)}` : " on your online order"}
            </p>
            <div className="pt-1">
              <span className="inline-block rounded-xl bg-white px-3.5 py-1.5 font-mono text-xs font-extrabold text-ink">
                Use Code: {topCoupon.code}
              </span>
            </div>
          </div>
          <Link
            href="/onlineorders/order"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-extrabold text-white shadow-lg"
            style={{ backgroundColor: config.brand.accentColor }}
          >
            <span>Order Now</span>
            <ArrowRight className="size-4" />
          </Link>
        </section>
      ) : null}

      {/* Best Selling Horizontal Rows */}
      {bestSellingProducts.length > 0 ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold text-ink">{config.brand.bestSellingTitle}</h2>
            <Link
              href="/onlineorders/order"
              className="text-xs font-bold hover:underline"
              style={{ color: config.brand.accentColor }}
            >
              View All →
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {bestSellingProducts.map((p) => {
              const price = p.variants[0]?.pricePaise ?? 0;
              return (
                <Link
                  key={p.id}
                  href={`/onlineorders/order?category=${p.categoryIdResolved}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-3 shadow-2xs transition hover:border-brand-300 hover:shadow-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {p.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.imageUrl} alt={p.displayName} className="size-14 shrink-0 rounded-xl object-cover" />
                    ) : (
                      <div className="grid size-14 shrink-0 place-items-center rounded-xl bg-canvas text-brand-700/50">
                        <UtensilsCrossed className="size-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-bold text-ink">{p.displayName}</p>
                      <p className="truncate text-xs text-muted">
                        {p.proteinGrams ? `${p.proteinGrams}g protein` : p.categoryName}
                        {p.calories ? ` · ${p.calories} kcal` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-display text-sm font-extrabold text-ink">{fmt(price)}</span>
                    <span
                      className="grid size-9 place-items-center rounded-xl text-white"
                      style={{ backgroundColor: config.brand.accentColor }}
                    >
                      <Plus className="size-4" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
