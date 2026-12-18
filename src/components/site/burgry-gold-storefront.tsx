"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Flame,
  Leaf,
  Play,
  Plus,
  Quote,
  Smartphone,
  Sparkles,
  Tag,
  Truck,
  Utensils,
  UtensilsCrossed,
} from "lucide-react";
import type { WebsiteConfig } from "@/lib/website-config";
import type { ChannelMenu, MenuProduct } from "@/server/services/menu";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import { useWebCart } from "./cart-context";

const CATEGORY_STRIP_COLORS = [
  "bg-[#ffba00] text-stone-950",
  "bg-[#007936] text-white",
  "bg-[#cc3333] text-white",
];

export function BurgryGoldStorefront({
  config,
  menu,
  currency,
  locale,
  coupons,
  mealPassPlans,
  recentFeedback,
}: {
  config: WebsiteConfig;
  menu: ChannelMenu | null;
  currency: string;
  locale: string;
  coupons: { id: string; code: string; name: string; kind: string; value: number; minOrderPaise: number }[];
  mealPassPlans: { id: string; name: string; mealsCount: number; pricePaise: number; savingsText: string | null }[];
  recentFeedback: { id: string; rating: number; comment: string | null; customerName: string | null }[];
}) {
  const fmt = (p: number) => formatMoney(p, currency, locale);
  const cart = useWebCart();
  const router = useRouter();
  const gold = "#ffba00";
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
            eyebrow: hero.eyebrow || "FRESH & FLAME-GRILLED",
            title: hero.title,
            subtitle: hero.subtitle,
            ctaLabel: hero.ctaLabel || "Order Now",
            ctaHref: hero.ctaHref || "/onlineorders/order",
            bannerHref: hero.ctaHref || "/onlineorders/order",
            imageUrl: hero.imageUrl || config.brand.heroImageUrl,
            bgColor: "#090909",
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

  const menuGridProducts = filteredProducts.slice(0, 8);
  const featuredDish = allProducts[0] ?? null;
  const stripCategories = categories.slice(0, 3);

  const reviews = useMemo(() => {
    const withText = recentFeedback.filter((r) => r.comment && r.comment.trim().length > 0).slice(0, 3);
    if (withText.length > 0) return withText;
    return [
      { id: "r1", rating: 5, customerName: "Aarav M.", comment: "Juicy, flame-grilled perfection every single time. Ordering ahead from my phone saves so much time!" },
      { id: "r2", rating: 5, customerName: "Sneha R.", comment: "Crispy sides, bold sauces, and super consistent portions. Easily my favorite spot in town." },
      { id: "r3", rating: 5, customerName: "Rohan K.", comment: "The combo deals and loyalty rewards are unbeatable. Always served piping hot!" },
    ];
  }, [recentFeedback]);

  return (
    <div className="bg-[#090909] text-white">
      {/* 1. Split Obsidian Hero Section */}
      {activeSlide ? (
        <section key={activeSlide.id} className="ft-hero-slide mx-auto max-w-6xl px-4 pt-8 pb-12 sm:px-6 sm:pt-14 sm:pb-16">
          <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
            {/* Left: Large Hero Image */}
            <div className="relative order-2 lg:order-1 lg:col-span-6">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-4 rounded-full opacity-25 blur-3xl"
                style={{ background: "radial-gradient(circle, #ffba00 0%, transparent 70%)" }}
              />
              {activeSlide.imageUrl || config.brand.heroImageUrl || featuredDish?.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeSlide.imageUrl || config.brand.heroImageUrl || featuredDish?.imageUrl || ""}
                  alt={activeSlide.title}
                  className="relative mx-auto aspect-[4/3] w-full max-w-lg rounded-3xl object-cover shadow-2xl ring-1 ring-white/10"
                />
              ) : (
                <div className="relative mx-auto grid aspect-[4/3] w-full max-w-lg place-items-center rounded-3xl bg-[#141414] ring-1 ring-white/10">
                  <Flame className="size-20 text-[#ffba00]" />
                </div>
              )}
            </div>

            {/* Right: Bold Uppercase Headline + 3 Icons + Gold CTA */}
            <div className="order-1 space-y-5 lg:order-2 lg:col-span-6">
              <h1 className="font-display text-3xl font-black uppercase leading-[1.05] tracking-tight text-white sm:text-5xl">
                {activeSlide.title}
              </h1>
              <div className="h-1 w-24 rounded-full" style={{ backgroundColor: gold }} />
              {activeSlide.subtitle ? (
                <p className="max-w-lg text-sm leading-relaxed text-neutral-400 sm:text-base">
                  {activeSlide.subtitle}
                </p>
              ) : null}

              {/* 3 Icon Pillars */}
              <div className="grid grid-cols-3 gap-4 pt-2 sm:max-w-sm">
                {[
                  { icon: Utensils, label: "Delicious" },
                  { icon: Droplets, label: "Fresh" },
                  { icon: Leaf, label: "Organic" },
                ].map((pillar) => {
                  const Icon = pillar.icon;
                  return (
                    <div key={pillar.label} className="flex flex-col items-start gap-1.5">
                      <Icon className="size-6" style={{ color: gold }} />
                      <span className="text-xs font-bold tracking-wide text-neutral-200">{pillar.label}</span>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href={activeSlide.ctaHref || "/onlineorders/order"}
                  className="ft-btn-spring inline-flex items-center gap-2 rounded-md px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-stone-950 shadow-lg"
                  style={{ backgroundColor: gold }}
                >
                  {activeSlide.ctaLabel || "Order Now"}
                </Link>
                {heroSlides.length > 1 ? (
                  <div className="flex items-center gap-1.5 ml-2">
                    <button
                      type="button"
                      aria-label="Previous slide"
                      onClick={() => setSlideIdx((i) => (i - 1 + heroSlides.length) % heroSlides.length)}
                      className="grid size-8 place-items-center rounded-md border border-white/15 bg-white/5 text-white hover:bg-white/10"
                    >
                      <ChevronLeft className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next slide"
                      onClick={() => setSlideIdx((i) => (i + 1) % heroSlides.length)}
                      className="grid size-8 place-items-center rounded-md border border-white/15 bg-white/5 text-white hover:bg-white/10"
                    >
                      <ChevronRight className="size-4" />
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* 2. 3-Color Category Highlight Strip */}
      {stripCategories.length > 0 ? (
        <section className="mx-auto max-w-6xl px-4 pb-10 sm:px-6">
          <div className="grid gap-4 sm:grid-cols-3">
            {stripCategories.map((cat, idx) => {
              const img = cat.products.find((p) => p.imageUrl)?.imageUrl;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setActiveCatId(cat.id);
                    document.getElementById("burgry-menu")?.scrollIntoView({ behavior: "smooth" });
                  }}
                  style={{ "--stagger-i": idx } as React.CSSProperties}
                  className={cn(
                    "ft-stagger-in ft-card-lift flex items-center gap-4 rounded-xl p-4 text-left shadow-md",
                    CATEGORY_STRIP_COLORS[idx % CATEGORY_STRIP_COLORS.length],
                  )}
                >
                  <div className="size-16 shrink-0 overflow-hidden rounded-lg bg-black/15">
                    {img ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={img} alt={cat.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                    ) : (
                      <div className="grid h-full w-full place-items-center">
                        <UtensilsCrossed className="size-7 opacity-80" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-black uppercase tracking-wide truncate">{cat.name}</h3>
                    <p className="text-xs opacity-85 line-clamp-1">{cat.products.length} signature items</p>
                    <span className="mt-1 inline-block text-[11px] font-extrabold uppercase tracking-wider underline underline-offset-4">
                      Buy Online
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* 3. 2-Column Payday Promo Cards */}
      <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
        <div className="grid gap-5 md:grid-cols-2">
          {[
            {
              eyebrow: "PAYDAY PROMO",
              title: coupons[0]?.name || "GET A 10% DISCOUNT ON PAYDAY WEEK",
              desc: coupons[0] ? `Use code ${coupons[0].code} on your online pickup order.` : "Freshly grilled favorites at special combo pricing.",
              href: "/onlineorders/offers",
              img: allProducts[0]?.imageUrl,
            },
            {
              eyebrow: mealPassPlans[0] ? "VALUE PASS" : "SIGNATURE COMBOS",
              title: mealPassPlans[0]?.name || "ASH & FLAMES SIGNATURE COMBOS",
              desc: mealPassPlans[0]?.savingsText || "Smoky charcoal grills, signature wraps, loaded fries, and chilled drinks.",
              href: "/onlineorders/offers",
              img: allProducts[1]?.imageUrl || allProducts[0]?.imageUrl,
            },
          ].map((promo, idx) => (
            <div
              key={idx}
              className="ft-card-lift flex flex-col justify-between gap-4 rounded-xl border border-white/10 bg-[#141414] p-6 sm:flex-row sm:items-center"
            >
              <div className="space-y-2">
                <p className="text-[11px] font-extrabold uppercase tracking-widest" style={{ color: gold }}>
                  {promo.eyebrow}
                </p>
                <h3 className="font-display text-lg font-black uppercase leading-snug text-white sm:text-xl">
                  {promo.title}
                </h3>
                <p className="text-xs text-neutral-400">{promo.desc}</p>
                <Link
                  href={promo.href}
                  className="inline-flex items-center gap-1 pt-1 text-xs font-extrabold uppercase tracking-wider"
                  style={{ color: gold }}
                >
                  Buy Online <ArrowRight className="size-3.5" />
                </Link>
              </div>
              <div className="size-24 shrink-0 self-end overflow-hidden rounded-xl bg-black/40 sm:size-28 sm:self-center">
                {promo.img ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={promo.img} alt={promo.title} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                ) : (
                  <div className="grid h-full w-full place-items-center text-[#ffba00]">
                    <Tag className="size-8" />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. About / Story Split Section */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6">
            {config.brand.heroImageUrl || featuredDish?.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={config.brand.heroImageUrl || featuredDish?.imageUrl || ""}
                alt={config.brand.siteTitle}
                loading="lazy"
                decoding="async"
                className="aspect-[16/10] w-full rounded-2xl object-cover shadow-xl ring-1 ring-white/10"
              />
            ) : (
              <div className="grid aspect-[16/10] w-full place-items-center rounded-2xl bg-[#141414] ring-1 ring-white/10">
                <UtensilsCrossed className="size-14 text-[#ffba00]" />
              </div>
            )}
          </div>
          <div className="space-y-4 lg:col-span-6">
            <h2 className="font-display text-2xl font-black uppercase leading-tight text-white sm:text-3xl">
              FIND YOUR BEST TASTED FOOD &amp; DRINK JUST IN ONE PLACE
            </h2>
            <div className="h-1 w-20 rounded-full" style={{ backgroundColor: gold }} />
            <p className="text-sm leading-relaxed text-neutral-400">
              {config.brand.tagline || "Crafted fresh daily with weighed portions, bold spices, and zero shortcuts."}
            </p>
            <div className="grid grid-cols-2 gap-3 pt-1 text-xs font-bold text-neutral-200">
              {["Best Price", "Fresh Ingredient", "Best Service", "Health Protocol"].map((item) => (
                <div key={item} className="flex items-center gap-2">
                  <Check className="size-4 shrink-0" style={{ color: gold }} />
                  <span>{item}</span>
                </div>
              ))}
            </div>
            <div className="pt-2">
              <Link
                href="/onlineorders/order"
                className="ft-btn-spring inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-stone-950"
                style={{ backgroundColor: gold }}
              >
                Explore Menu
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 5. OUR BEST MENU — Tabbed 4-Column Grid */}
      <section id="burgry-menu" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="text-center">
          <h2 className="font-display text-2xl font-black uppercase tracking-wide text-white sm:text-3xl">
            OUR BEST MENU
          </h2>
          <div className="mx-auto mt-3 h-1 w-20 rounded-full" style={{ backgroundColor: gold }} />
          <p className="mx-auto mt-3 max-w-xl text-xs text-neutral-400 sm:text-sm">
            Tap a category below to filter our freshly grilled menu and customize your pickup order.
          </p>
        </div>

        {/* Category Filter Tabs */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setActiveCatId("all")}
            className={cn(
              "ft-pill-spring rounded-md px-4 py-2 text-xs font-extrabold uppercase tracking-wider transition",
              activeCatId === "all" ? "bg-[#ffba00] text-stone-950" : "bg-[#181818] text-neutral-300 hover:bg-[#222]",
            )}
          >
            All
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveCatId(c.id)}
              className={cn(
                "ft-pill-spring rounded-md px-4 py-2 text-xs font-extrabold uppercase tracking-wider transition",
                activeCatId === c.id ? "bg-[#ffba00] text-stone-950" : "bg-[#181818] text-neutral-300 hover:bg-[#222]",
              )}
            >
              {c.name}
            </button>
          ))}
        </div>

        {/* Responsive 1 / 2 / 4 Column Dish Grid */}
        <div className="mt-8 grid grid-cols-1 gap-5 min-[480px]:grid-cols-2 lg:grid-cols-4">
          {menuGridProducts.map((p, idx) => {
            const price = p.variants[0]?.pricePaise ?? 0;
            return (
              <div
                key={p.id}
                style={{ "--stagger-i": idx } as React.CSSProperties}
                className="ft-stagger-in ft-card-lift group flex flex-col justify-between rounded-xl border border-white/10 bg-[#141414] p-4"
              >
                <div>
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-[#1d1d1d]">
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
                      <div className="grid h-full w-full place-items-center text-neutral-600">
                        <UtensilsCrossed className="size-10" />
                      </div>
                    )}
                  </div>
                  <h3 className="mt-4 font-display text-sm font-black uppercase tracking-wide text-white line-clamp-1">
                    {p.displayName}
                  </h3>
                  <p className="mt-1 text-xs text-neutral-400 line-clamp-2">
                    {p.description || (p.proteinGrams ? `${p.proteinGrams}g protein · ${p.categoryName}` : p.categoryName)}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between pt-2 border-t border-white/10">
                  <span className="font-display text-base font-extrabold" style={{ color: gold }}>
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
                    className="ft-btn-spring grid size-8 place-items-center rounded-md text-stone-950 disabled:opacity-40"
                    style={{ backgroundColor: gold }}
                  >
                    <Plus className="size-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. Full-Width "WE SERVE YOU THE BEST" Banner */}
      <section className="border-y border-white/10 bg-[#121212] px-4 py-14 text-center sm:px-6">
        <div className="mx-auto max-w-2xl space-y-4">
          <Link
            href="/onlineorders/order"
            aria-label="Order now"
            className="ft-btn-spring mx-auto grid size-14 place-items-center rounded-full text-stone-950 shadow-lg"
            style={{ backgroundColor: gold }}
          >
            <Play className="size-5 fill-current ml-0.5" />
          </Link>
          <h2 className="font-display text-2xl font-black uppercase tracking-wide text-white sm:text-3xl">
            WE SERVE YOU THE BEST
          </h2>
          <div className="mx-auto h-1 w-20 rounded-full" style={{ backgroundColor: gold }} />
          <p className="text-xs leading-relaxed text-neutral-400 sm:text-sm">
            Every order is cooked fresh to order with transparent nutrition, fast pickup tracking, and zero wait at the counter.
          </p>
        </div>
      </section>

      {/* 7. Mobile App / Phone Ordering Showcase */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="flex justify-center lg:col-span-5">
            <div className="w-64 rounded-[2.2rem] border-4 border-neutral-800 bg-white p-4 text-stone-900 shadow-2xl">
              <div className="mx-auto mb-3 h-1.5 w-14 rounded-full bg-stone-200" />
              <div className="rounded-2xl bg-[#141414] p-4 text-white">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#ffba00]">Quick Pickup</p>
                <p className="mt-1 font-display text-sm font-black uppercase">{config.brand.siteTitle}</p>
                <p className="mt-1 text-[11px] text-neutral-400">Skip the line — order straight from your phone.</p>
              </div>
              <div className="mt-3 space-y-2">
                {allProducts.slice(0, 2).map((item) => (
                  <div key={item.id} className="flex items-center justify-between rounded-xl border border-stone-200 p-2.5">
                    <span className="truncate text-xs font-bold">{item.displayName}</span>
                    <span className="text-xs font-extrabold text-orange-600">
                      {item.variants[0]?.pricePaise ? fmt(item.variants[0].pricePaise) : "Menu"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-7">
            <h2 className="font-display text-2xl font-black uppercase leading-tight text-white sm:text-3xl">
              DON&apos;T WORRY ! YOU CAN ORDER YOUR FOOD JUST BY PHONE
            </h2>
            <div className="h-1 w-20 rounded-full" style={{ backgroundColor: gold }} />
            <p className="max-w-xl text-sm text-neutral-400">
              Browse the live menu, customize your meal, apply promo codes or loyalty points, and track kitchen prep in real time.
            </p>
            <div className="space-y-3 pt-2">
              {[
                { icon: Truck, title: "Fast Pickup & Live Status", sub: "Know the exact minute your order hits the counter." },
                { icon: Sparkles, title: "Special Online Promos", sub: "Unlock meal passes, referral points, and punch card rewards." },
              ].map((feat) => {
                const Icon = feat.icon;
                return (
                  <div key={feat.title} className="flex items-center gap-4 rounded-xl border border-white/10 bg-[#141414] p-4">
                    <span className="grid size-11 shrink-0 place-items-center rounded-lg text-stone-950" style={{ backgroundColor: gold }}>
                      <Icon className="size-5" />
                    </span>
                    <div>
                      <p className="text-xs font-extrabold uppercase tracking-wide text-white">{feat.title}</p>
                      <p className="text-xs text-neutral-400">{feat.sub}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/onlineorders/order"
                className="ft-btn-spring inline-flex items-center gap-2 rounded-md bg-white px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-stone-950"
              >
                <Smartphone className="size-4" /> Order on Web
              </Link>
              <Link
                href="/onlineorders/rewards"
                className="ft-btn-spring inline-flex items-center gap-2 rounded-md border border-white/20 px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-white/10"
              >
                <Award className="size-4" style={{ color: gold }} /> My Rewards
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Customer Review 3-Column Grid */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="text-center">
          <h2 className="font-display text-2xl font-black uppercase tracking-wide text-white sm:text-3xl">
            CUSTOMER REVIEW
          </h2>
          <div className="mx-auto mt-3 h-1 w-20 rounded-full" style={{ backgroundColor: gold }} />
        </div>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {reviews.map((rev) => (
            <div key={rev.id} className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#141414] p-6">
              <p className="text-xs leading-relaxed text-neutral-300 sm:text-sm">&ldquo;{rev.comment}&rdquo;</p>
              <div className="mt-5 flex items-center justify-between pt-4 border-t border-white/10">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-full bg-white/10 text-xs font-extrabold text-[#ffba00]">
                    {(rev.customerName || "G").slice(0, 1).toUpperCase()}
                  </span>
                  <div>
                    <p className="text-xs font-extrabold uppercase text-white">{rev.customerName || "Verified Guest"}</p>
                    <p className="text-[10px] text-neutral-400">Regular Customer</p>
                  </div>
                </div>
                <Quote className="size-6" style={{ color: gold }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 9. Special Occasion Banner */}
      <section className="border-t border-white/10 bg-[#121212] px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-6xl flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-xl space-y-3">
            <h2 className="font-display text-2xl font-black uppercase leading-tight text-white sm:text-3xl">
              GET A SPECIAL OFFER FOR YOUR SPECIAL OCCASION
            </h2>
            <div className="h-1 w-20 rounded-full" style={{ backgroundColor: gold }} />
            <p className="text-xs leading-relaxed text-neutral-400 sm:text-sm">
              Planning an office lunch, party, or event catering? Reach out to our team for custom bulk menus and group discounts.
            </p>
          </div>
          <Link
            href="/onlineorders/find-us"
            className="ft-btn-spring inline-flex items-center gap-2 rounded-md px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-stone-950"
            style={{ backgroundColor: gold }}
          >
            Book Catering <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>

      {/* 10. Golden Exclusive Update Strip */}
      <section className="px-4 py-10 text-stone-950 sm:px-6" style={{ backgroundColor: gold }}>
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h3 className="font-display text-xl font-black uppercase sm:text-2xl">GET EXCLUSIVE UPDATE</h3>
            <p className="text-xs font-semibold text-stone-900/80">
              Join our rewards club to unlock birthday perks, referral bonuses, and weekly drops.
            </p>
          </div>
          <Link
            href="/onlineorders/rewards"
            className="ft-btn-spring inline-flex items-center gap-2 rounded-md bg-stone-950 px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-white shadow-md"
          >
            Join Rewards Club <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
