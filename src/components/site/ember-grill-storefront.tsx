"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
  UtensilsCrossed,
} from "lucide-react";
import type { WebsiteConfig } from "@/lib/website-config";
import type { ChannelMenu, MenuProduct } from "@/server/services/menu";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import { useWebCart } from "./cart-context";

export function EmberGrillStorefront({
  config,
  menu,
  currency,
  locale,
  coupons,
  mealPassPlans,
}: {
  config: WebsiteConfig;
  menu: ChannelMenu | null;
  currency: string;
  locale: string;
  coupons: { id: string; code: string; name: string; kind: string; value: number; minOrderPaise: number }[];
  mealPassPlans: { id: string; name: string; mealsCount: number; pricePaise: number; savingsText: string | null }[];
}) {
  const fmt = (p: number) => formatMoney(p, currency, locale);
  const cart = useWebCart();
  const router = useRouter();
  const primary = config.brand.primaryColor === "#194432" ? "#ea580c" : config.brand.primaryColor;
  const [activeCatId, setActiveCatId] = useState<string>("all");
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
            eyebrow: hero.eyebrow || "HOT & FRESH",
            title: hero.title,
            subtitle: hero.subtitle,
            ctaLabel: hero.ctaLabel || "ORDER NOW",
            ctaHref: hero.ctaHref || "/onlineorders/order",
            bannerHref: hero.ctaHref || "/onlineorders/order",
            imageUrl: hero.imageUrl || config.brand.heroImageUrl,
            bgColor: "#14110f",
          },
        ]
      : [];
  }, [config]);

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const t = setInterval(() => setSlideIdx((i) => (i + 1) % heroSlides.length), 5500);
    return () => clearInterval(t);
  }, [heroSlides.length]);

  const activeSlide = heroSlides[slideIdx % Math.max(1, heroSlides.length)] ?? null;
  const categories = useMemo(() => menu?.categories ?? [], [menu]);

  const allProducts = useMemo(() => {
    const list: (MenuProduct & { categoryName: string; categoryIdResolved: string })[] = [];
    for (const c of categories) {
      for (const p of c.products) {
        list.push({ ...p, categoryName: c.name, categoryIdResolved: c.id });
      }
    }
    return list.sort((a, b) => Number(b.available) - Number(a.available));
  }, [categories]);

  const filteredProducts = useMemo(() => {
    if (activeCatId === "all") return allProducts;
    return allProducts.filter((p) => p.categoryIdResolved === activeCatId);
  }, [allProducts, activeCatId]);

  const popularDishes = filteredProducts.slice(0, 10);
  const featuredDish = allProducts[0] ?? null;
  const topCoupon = coupons[0] ?? null;
  const topPass = mealPassPlans[0] ?? null;

  const splitHeadline = (title: string) => {
    const words = title.trim().split(/\s+/);
    if (words.length <= 1) return { lead: title, accent: "" };
    const accent = words.pop()!;
    return { lead: words.join(" "), accent };
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* 1. Dark Charcoal Hero Card */}
      {activeSlide ? (
        <section
          key={activeSlide.id}
          className="ft-hero-slide relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#171311] via-[#1c1613] to-[#2a1a10] p-5 text-white shadow-xl sm:p-10"
        >
          <div className="grid items-center gap-6 md:grid-cols-12">
            <div className="space-y-3 sm:space-y-4 md:col-span-7">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-xs"
                style={{ backgroundColor: primary }}
              >
                <Flame className="size-3" />
                {activeSlide.eyebrow || "HOT & FRESH"}
              </span>

              {(() => {
                const { lead, accent } = splitHeadline(activeSlide.title);
                return (
                  <Link href={activeSlide.bannerHref || activeSlide.ctaHref || "/onlineorders/order"} className="block">
                    <h1 className="font-display text-2xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl">
                      {lead}{" "}
                      {accent ? (
                        <span className="block sm:inline" style={{ color: "#fb923c" }}>
                          {accent}
                        </span>
                      ) : null}
                    </h1>
                  </Link>
                );
              })()}

              {activeSlide.subtitle ? (
                <p className="max-w-md text-xs leading-relaxed text-stone-300 sm:text-base">{activeSlide.subtitle}</p>
              ) : null}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href={activeSlide.ctaHref || activeSlide.bannerHref || "/onlineorders/order"}
                  className="ft-btn-spring inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-extrabold uppercase tracking-wide text-white shadow-lg sm:px-6 sm:py-3 sm:text-sm"
                  style={{ backgroundColor: primary }}
                >
                  <span>{activeSlide.ctaLabel || "ORDER NOW"}</span>
                  <span className="grid size-5 place-items-center rounded-full bg-white text-stone-900">
                    <ArrowRight className="size-3" />
                  </span>
                </Link>
              </div>
            </div>

            <Link
              href={activeSlide.bannerHref || activeSlide.ctaHref || "/onlineorders/order"}
              className="relative block md:col-span-5"
            >
              {activeSlide.imageUrl || config.brand.heroImageUrl || featuredDish?.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeSlide.imageUrl || config.brand.heroImageUrl || featuredDish?.imageUrl || ""}
                  alt={activeSlide.title}
                  className="aspect-[4/3] w-full rounded-2xl object-cover shadow-2xl ring-1 ring-white/10"
                />
              ) : (
                <div className="grid aspect-[4/3] w-full place-items-center rounded-2xl bg-white/5 ring-1 ring-white/10">
                  <Flame className="size-16 text-orange-400" />
                </div>
              )}

              {featuredDish && featuredDish.variants[0]?.pricePaise > 0 ? (
                <div className="ft-hero-float hidden items-center justify-between rounded-2xl border border-white/15 bg-black/75 px-4 py-2.5 text-white shadow-xl backdrop-blur-md sm:absolute sm:-bottom-3 sm:left-4 sm:flex sm:min-w-[200px]">
                  <div>
                    <p className="text-xs font-extrabold">{featuredDish.displayName}</p>
                    <p className="text-[10px] text-stone-300">
                      {featuredDish.proteinGrams ? `${featuredDish.proteinGrams}g protein` : featuredDish.categoryName}
                    </p>
                  </div>
                  <span className="ml-3 font-display text-sm font-extrabold text-orange-400">
                    {fmt(featuredDish.variants[0].pricePaise)}
                  </span>
                </div>
              ) : null}
            </Link>
          </div>

          {heroSlides.length > 1 ? (
            <div className="mt-5 flex items-center justify-between">
              <div className="flex items-center gap-1.5 mx-auto">
                {heroSlides.map((sl, i) => (
                  <button
                    key={sl.id}
                    type="button"
                    aria-label={`Slide ${i + 1}`}
                    onClick={() => setSlideIdx(i)}
                    className={cn(
                      "h-2 rounded-full transition-all",
                      i === slideIdx % heroSlides.length ? "w-6 bg-orange-500" : "w-2 bg-white/30",
                    )}
                  />
                ))}
              </div>
              <div className="hidden items-center gap-1.5 sm:flex">
                <button
                  type="button"
                  aria-label="Previous slide"
                  onClick={() => setSlideIdx((i) => (i - 1 + heroSlides.length) % heroSlides.length)}
                  className="grid size-7 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next slide"
                  onClick={() => setSlideIdx((i) => (i + 1) % heroSlides.length)}
                  className="grid size-7 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* 2. Circular Category Medallions (5-up / horizontal scroll on narrow screens) */}
      {categories.length > 0 ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-extrabold text-stone-900 sm:text-lg">Explore Categories</h2>
            {activeCatId !== "all" ? (
              <button
                type="button"
                onClick={() => setActiveCatId("all")}
                className="text-xs font-bold"
                style={{ color: primary }}
              >
                Show All
              </button>
            ) : null}
          </div>
          <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-5 lg:grid-cols-6">
            {categories.map((cat, idx) => {
              const firstImg = cat.products.find((p) => p.imageUrl)?.imageUrl;
              const active = activeCatId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCatId(active ? "all" : cat.id)}
                  style={{ "--stagger-i": idx } as React.CSSProperties}
                  className="ft-stagger-in ft-pill-spring flex flex-col items-center gap-1.5 text-center"
                >
                  <div
                    className={cn(
                      "grid size-16 place-items-center overflow-hidden rounded-full border-2 bg-white shadow-xs transition sm:size-20",
                      active ? "border-orange-500 ring-2 ring-orange-200" : "border-stone-200/80",
                    )}
                  >
                    {firstImg ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={firstImg} alt={cat.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                    ) : (
                      <UtensilsCrossed className="size-6 text-orange-500" />
                    )}
                  </div>
                  <span
                    className={cn(
                      "line-clamp-1 text-[11px] font-bold sm:text-xs",
                      active ? "text-orange-600" : "text-stone-800",
                    )}
                  >
                    {cat.name}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* 3. Popular Picks Grid */}
      {popularDishes.length > 0 ? (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold text-stone-900 sm:text-xl">
              {activeCatId === "all"
                ? config.brand.popularTitle || "Popular Picks"
                : categories.find((c) => c.id === activeCatId)?.name ?? "Popular Picks"}
            </h2>
            <Link
              href={activeCatId === "all" ? "/onlineorders/order" : `/onlineorders/order?category=${activeCatId}`}
              className="inline-flex items-center gap-1 text-xs font-bold text-stone-600 hover:text-stone-900"
            >
              View All <ArrowRight className="size-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {popularDishes.map((p, idx) => {
              const price = p.variants[0]?.pricePaise ?? 0;
              const badgeLabel = idx === 0 ? "BESTSELLER" : idx === 1 ? "HOT DEAL" : p.proteinGrams ? `${p.proteinGrams}G PRO` : "NEW";
              const badgeColor = idx === 0 ? "#ea580c" : idx === 1 ? "#dc2626" : "#16a34a";
              return (
                <div
                  key={p.id}
                  style={{ "--stagger-i": idx } as React.CSSProperties}
                  className="ft-stagger-in ft-card-lift group flex flex-col justify-between rounded-2xl border border-stone-200/80 bg-white p-2.5 shadow-xs hover:shadow-md sm:p-3"
                >
                  <div>
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-stone-100">
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.imageUrl}
                          alt={p.displayName}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center text-stone-300">
                          <UtensilsCrossed className="size-8" />
                        </div>
                      )}
                      <span
                        className="absolute top-2 left-2 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-white shadow-xs"
                        style={{ backgroundColor: badgeColor }}
                      >
                        {badgeLabel}
                      </span>
                    </div>

                    <h3 className="mt-2.5 font-display text-xs font-extrabold text-stone-900 line-clamp-1 sm:text-sm">
                      {p.displayName}
                    </h3>
                    <div className="mt-0.5 flex items-center gap-1 text-[10px] font-semibold text-stone-500">
                      <Star className="size-3 fill-amber-400 text-amber-400" />
                      <span className="font-bold text-stone-700">4.8</span>
                      <span>· {p.calories ? `${p.calories} kcal` : p.categoryName}</span>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between pt-2 border-t border-stone-100">
                    <span className="font-display text-sm font-extrabold text-stone-900">
                      {price > 0 ? fmt(price) : "Price TBD"}
                    </span>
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
                      aria-label={`Order ${p.displayName}`}
                      className="ft-btn-spring grid size-7 place-items-center rounded-full text-white shadow-xs disabled:opacity-40"
                      style={{ backgroundColor: primary }}
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* 4. Dark "Meal of the Day" / Promo Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#14110f] via-[#1c1613] to-[#281a11] p-5 text-white shadow-lg sm:p-7">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-widest text-orange-400">
              <Sparkles className="size-3" /> MEAL OF THE DAY
            </p>
            <h3 className="font-display text-xl font-extrabold text-white sm:text-2xl">
              {topCoupon ? topCoupon.name : topPass ? topPass.name : "Combo + Sides + Drink"}
            </h3>
            <p className="text-xs text-stone-300">
              {topCoupon
                ? `Use code ${topCoupon.code} at checkout · Limited time offer`
                : topPass?.savingsText || "Limited time offer · Freshly grilled to order"}
            </p>
          </div>

          <div className="flex items-center gap-4 self-end sm:self-center">
            <div
              className="ft-hero-float grid size-16 shrink-0 place-items-center rounded-full text-center text-white shadow-lg"
              style={{ backgroundColor: primary }}
            >
              <div>
                <p className="text-[9px] font-bold uppercase leading-none">SAVE</p>
                <p className="font-display text-sm font-extrabold leading-tight">
                  {topCoupon
                    ? topCoupon.kind === "percent"
                      ? `${topCoupon.value}%`
                      : fmt(topCoupon.value)
                    : "20%"}
                </p>
              </div>
            </div>
            <Link
              href="/onlineorders/offers"
              className="ft-btn-spring inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-extrabold text-stone-900 shadow-sm hover:bg-stone-100"
            >
              Claim Offer <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* 5. Desktop Perks Strip */}
      <section className="hidden gap-3 sm:grid sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: Flame, title: "Flame-Grilled Fresh", sub: "Prepared hot to order" },
          { icon: Clock, title: "Fast Pickup", sub: "Skip the line with web order" },
          { icon: ShieldCheck, title: "Secure Payment", sub: "UPI, Razorpay & counter pay" },
          { icon: Award, title: "Loyalty Rewards", sub: "Earn points on every order" },
        ].map((perk, idx) => {
          const Icon = perk.icon;
          return (
            <div
              key={perk.title}
              style={{ "--stagger-i": idx } as React.CSSProperties}
              className="ft-stagger-in ft-card-lift group flex items-center gap-3 rounded-2xl border border-stone-200/80 bg-white p-4 shadow-2xs"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange-50 transition-transform duration-200 group-hover:scale-110" style={{ color: primary }}>
                <Icon className="size-5" />
              </span>
              <div>
                <p className="text-xs font-extrabold text-stone-900">{perk.title}</p>
                <p className="text-[11px] text-stone-500">{perk.sub}</p>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
