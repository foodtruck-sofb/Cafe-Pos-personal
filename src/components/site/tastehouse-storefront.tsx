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
  Heart,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  UtensilsCrossed,
} from "lucide-react";
import type { WebsiteConfig } from "@/lib/website-config";
import type { ChannelMenu, MenuProduct } from "@/server/services/menu";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import { useWebCart } from "./cart-context";

const PASTEL_BG = [
  "bg-blue-50/80 border-blue-100",
  "bg-emerald-50/80 border-emerald-100",
  "bg-amber-50/80 border-amber-100",
  "bg-rose-50/80 border-rose-100",
  "bg-violet-50/80 border-violet-100",
];

export function TasteHouseStorefront({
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
  const primary = config.brand.primaryColor === "#194432" ? "#f97316" : config.brand.primaryColor;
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
            bgColor: primary,
          },
        ]
      : [];
  }, [config, primary]);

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

  const toggleFav = (id: string) => {
    setFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-8">
      {/* 1. TasteHouse Hero Banner Slider */}
      {activeSlide ? (
        <section key={activeSlide.id} className="ft-hero-slide relative overflow-hidden rounded-3xl border border-orange-200/70 bg-gradient-to-br from-[#fdf5ec] via-[#fcebd9] to-[#f8dec4] p-6 shadow-sm sm:p-10">
          <div className="grid items-center gap-8 md:grid-cols-12">
            <div className="space-y-4 md:col-span-7">
              {activeSlide.eyebrow ? (
                <p className="text-[11px] font-extrabold uppercase tracking-widest" style={{ color: primary }}>
                  {activeSlide.eyebrow}
                </p>
              ) : null}
              <Link href={activeSlide.bannerHref || activeSlide.ctaHref || "/onlineorders/order"} className="block group">
                <h1 className="font-display text-3xl font-extrabold leading-[1.08] tracking-tight text-stone-900 sm:text-5xl">
                  {(() => {
                    const words = activeSlide.title.trim().split(/\s+/);
                    if (words.length <= 2) return activeSlide.title;
                    const head = words.slice(0, -2).join(" ");
                    const tail = words.slice(-2).join(" ");
                    return (
                      <>
                        <span>{head} </span>
                        <span className="block sm:inline" style={{ color: primary }}>{tail}</span>
                      </>
                    );
                  })()}
                </h1>
              </Link>
              {activeSlide.subtitle ? (
                <p className="max-w-lg text-sm leading-relaxed text-stone-600 sm:text-base">{activeSlide.subtitle}</p>
              ) : null}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href={activeSlide.ctaHref || activeSlide.bannerHref || "/onlineorders/order"}
                  className="ft-btn-spring inline-flex items-center gap-2 rounded-full px-6 py-3 text-xs font-extrabold text-white shadow-md hover:opacity-95 sm:text-sm"
                  style={{ backgroundColor: primary }}
                >
                  <span>{activeSlide.ctaLabel || "Order Now"}</span>
                  <ArrowRight className="size-4" />
                </Link>
                <Link
                  href="/onlineorders/order"
                  className="inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white px-5 py-3 text-xs font-bold text-stone-800 shadow-2xs hover:bg-stone-50 sm:text-sm"
                >
                  <span>Explore Menu</span>
                  <Play className="size-3.5 fill-current" style={{ color: primary }} />
                </Link>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <div className="flex -space-x-2">
                  {["A", "S", "R"].map((ch) => (
                    <span
                      key={ch}
                      className="grid size-7 place-items-center rounded-full border-2 border-white bg-orange-100 text-[10px] font-extrabold text-orange-800"
                    >
                      {ch}
                    </span>
                  ))}
                </div>
                <p className="text-xs font-semibold text-stone-600">
                  <strong className="text-stone-900">Freshly Cooked</strong> · Pick up hot at the truck
                </p>
              </div>
            </div>

            <Link
              href={activeSlide.bannerHref || activeSlide.ctaHref || "/onlineorders/order"}
              className="relative block md:col-span-5"
            >
              {activeSlide.imageUrl || config.brand.heroImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeSlide.imageUrl || config.brand.heroImageUrl}
                  alt={activeSlide.title}
                  className="aspect-[4/3] w-full rounded-2xl object-cover shadow-lg"
                />
              ) : (
                <div className="grid aspect-[4/3] w-full place-items-center rounded-2xl bg-white/70 p-6 shadow-md backdrop-blur-xs">
                  <UtensilsCrossed className="size-16 text-orange-400" />
                </div>
              )}

              {featuredDish ? (
                <div className="ft-hero-float mt-3 flex items-center justify-between rounded-2xl border border-stone-200/80 bg-white/95 px-4 py-3 shadow-lg backdrop-blur-xs sm:absolute sm:-bottom-3 sm:left-4 sm:mt-0 sm:min-w-[210px]">
                  <div>
                    <p className="text-xs font-extrabold text-stone-900">{featuredDish.displayName}</p>
                    <p className="text-[11px] text-stone-500">
                      {featuredDish.proteinGrams ? `${featuredDish.proteinGrams}g protein` : featuredDish.categoryName}
                    </p>
                  </div>
                  <span className="ml-3 font-display text-sm font-extrabold" style={{ color: primary }}>
                    {featuredDish.variants[0] ? fmt(featuredDish.variants[0].pricePaise) : ""}
                  </span>
                </div>
              ) : null}
            </Link>
          </div>

          {heroSlides.length > 1 ? (
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                aria-label="Previous slide"
                onClick={() => setSlideIdx((i) => (i - 1 + heroSlides.length) % heroSlides.length)}
                className="grid size-7 place-items-center rounded-full bg-white text-stone-700 shadow-xs hover:bg-stone-50"
              >
                <ChevronLeft className="size-4" />
              </button>
              <div className="flex items-center gap-1.5">
                {heroSlides.map((sl, i) => (
                  <button
                    key={sl.id}
                    type="button"
                    aria-label={`Slide ${i + 1}`}
                    onClick={() => setSlideIdx(i)}
                    className={cn("h-2 rounded-full transition-all", i === slideIdx % heroSlides.length ? "w-5" : "w-2 bg-stone-300")}
                    style={i === slideIdx % heroSlides.length ? { backgroundColor: primary } : undefined}
                  />
                ))}
              </div>
              <button
                type="button"
                aria-label="Next slide"
                onClick={() => setSlideIdx((i) => (i + 1) % heroSlides.length)}
                className="grid size-7 place-items-center rounded-full bg-white text-stone-700 shadow-xs hover:bg-stone-50"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* 2. 4-Column Trust / Perks Strip */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: Flame, title: "Cooked Fresh Daily", sub: "Prepared hot to order" },
          { icon: Clock, title: "Fast Pickup", sub: "Skip the line with QR & web" },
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

      {/* 3. Explore by Category (Pastel Cards) */}
      {categories.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold text-stone-900 sm:text-xl">Explore by Category</h2>
            <Link href="/onlineorders/order" className="text-xs font-bold text-stone-600 hover:text-stone-900">
              View All →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {categories.map((cat, idx) => {
              const firstImg = cat.products.find((p) => p.imageUrl)?.imageUrl;
              const active = activeCatId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCatId(active ? "all" : cat.id)}
                  style={{ "--stagger-i": idx } as React.CSSProperties}
                  className={cn(
                    "ft-stagger-in ft-pill-spring flex flex-col items-center rounded-2xl border p-4 text-center hover:shadow-sm",
                    PASTEL_BG[idx % PASTEL_BG.length],
                    active && "ring-2 ring-orange-500 scale-[1.02]",
                  )}
                >
                  {firstImg ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={firstImg} alt={cat.name} loading="lazy" decoding="async" className="size-16 rounded-full object-cover shadow-xs" />
                  ) : (
                    <div className="grid size-16 place-items-center rounded-full bg-white text-orange-500 shadow-xs">
                      <UtensilsCrossed className="size-6" />
                    </div>
                  )}
                  <p className="mt-3 text-sm font-extrabold text-stone-900 line-clamp-1">{cat.name}</p>
                  <p className="text-[11px] text-stone-500">{cat.products.length} Dishes</p>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* 4. Popular Dishes (5-Column Clean White Cards) */}
      {popularDishes.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold text-stone-900 sm:text-xl">
              {activeCatId === "all"
                ? config.brand.popularTitle
                : categories.find((c) => c.id === activeCatId)?.name ?? config.brand.popularTitle}
            </h2>
            <Link
              href={activeCatId === "all" ? "/onlineorders/order" : `/onlineorders/order?category=${activeCatId}`}
              className="text-xs font-bold text-stone-600 hover:text-stone-900"
            >
              View All →
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
            {popularDishes.map((p, idx) => {
              const isFav = favorites.includes(p.id);
              const price = p.variants[0]?.pricePaise ?? 0;
              return (
                <div
                  key={p.id}
                  style={{ "--stagger-i": idx } as React.CSSProperties}
                  className="ft-stagger-in ft-card-lift group flex flex-col justify-between rounded-2xl border border-stone-200/80 bg-white p-3 shadow-2xs hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white",
                          idx % 2 === 0 ? "bg-emerald-600" : "bg-orange-500",
                        )}
                      >
                        {p.proteinGrams ? `${p.proteinGrams}g Protein` : idx === 0 ? "Bestseller" : "Popular"}
                      </span>
                      <button type="button" onClick={() => toggleFav(p.id)} aria-label="Favorite" className="ft-btn-spring text-stone-400 hover:text-rose-500">
                        <Heart className={cn("size-4 transition-colors", isFav && "ft-heart-pop fill-rose-500 text-rose-500")} />
                      </button>
                    </div>

                    <div className="mx-auto my-3 aspect-square w-28 overflow-hidden rounded-full bg-stone-50">
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.imageUrl} alt={p.displayName} loading="lazy" decoding="async" className="h-full w-full object-cover transition group-hover:scale-105" />
                      ) : (
                        <div className="grid h-full w-full place-items-center text-stone-300">
                          <UtensilsCrossed className="size-8" />
                        </div>
                      )}
                    </div>

                    <h3 className="text-center font-display text-sm font-extrabold text-stone-900 line-clamp-1">
                      {p.displayName}
                    </h3>
                    <p className="mt-0.5 text-center text-[11px] text-stone-500 line-clamp-1">
                      {p.calories ? `${p.calories} kcal` : p.categoryName}
                    </p>
                    {(config.pages.rewards.loyaltyItemPoints?.[p.id] ?? 0) > 0 ? (
                      <p className="mt-1 text-center">
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200">
                          Earn +{config.pages.rewards.loyaltyItemPoints[p.id]} pts
                        </span>
                      </p>
                    ) : null}
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-stone-100 pt-2.5">
                    <div>
                      <span className="font-display text-sm font-extrabold text-stone-900">{fmt(price)}</span>
                      <span className="ml-1.5 inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-500">
                        <Star className="size-3 fill-amber-400" /> 4.8
                      </span>
                    </div>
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
                      className="ft-btn-spring grid size-7 place-items-center rounded-lg text-white shadow-xs hover:opacity-90 disabled:opacity-40"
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

      {/* 5. 2-Column Promo Banners (Mint Offer + Peach Combo/Pass) */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="flex items-center justify-between gap-4 rounded-3xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50 to-teal-50/70 p-6">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
              <Tag className="size-3.5" /> {topCoupon ? "Limited Time Offer" : "Rewards Program"}
            </span>
            <h3 className="font-display text-2xl font-extrabold text-stone-900">
              {topCoupon
                ? topCoupon.kind === "percent"
                  ? `Flat ${topCoupon.value / 100}% OFF`
                  : `Flat ${fmt(topCoupon.value)} OFF`
                : "Earn Points & Free Meals"}
            </h3>
            <p className="text-xs text-stone-600">
              {topCoupon ? (
                <>
                  Use code <strong className="font-mono text-stone-900">{topCoupon.code}</strong> at checkout!
                </>
              ) : (
                config.pages.rewards.punchCardRewardText
              )}
            </p>
            <Link
              href={topCoupon ? "/onlineorders/order" : "/onlineorders/rewards"}
              className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
            >
              <span>Order Now</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="hidden sm:grid size-24 shrink-0 place-items-center rounded-2xl bg-white/80 text-emerald-600 shadow-xs">
            <Award className="size-10" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-3xl border border-orange-200/70 bg-gradient-to-br from-orange-50 to-amber-50/70 p-6">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider" style={{ color: primary }}>
              <Sparkles className="size-3.5" /> {topPass ? "Special Value Pass" : "Signature Combos"}
            </span>
            <h3 className="font-display text-2xl font-extrabold text-stone-900">
              {topPass ? topPass.name : "Charcoal Grill Combos"}
            </h3>
            <p className="text-xs text-stone-600">
              {topPass
                ? `${topPass.mealsCount} meals for ${fmt(topPass.pricePaise)}${topPass.savingsText ? ` · ${topPass.savingsText}` : ""}`
                : "Charcoal grills, signature wraps, loaded fries & chilled drinks cooked fresh."}
            </p>
            <Link
              href="/onlineorders/offers"
              className="mt-2 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-white"
              style={{ backgroundColor: primary }}
            >
              <span>Explore Offers</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="hidden sm:grid size-24 shrink-0 place-items-center rounded-2xl bg-white/80 text-orange-500 shadow-xs">
            <Flame className="size-10" />
          </div>
        </div>
      </section>

      {/* 6. Trusted Strip */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-stone-200/80 bg-white px-6 py-4 text-xs font-bold text-stone-400">
        <span className="text-stone-600">Trusted by Food Lovers</span>
        <div className="flex flex-wrap items-center gap-6 text-sm font-extrabold tracking-tight text-stone-400">
          <span>Direct Pickup</span>
          <span>UPI &amp; Razorpay</span>
          <span>Live Order Tracker</span>
          <span>Google Reviews</span>
        </div>
      </section>
    </div>
  );
}
