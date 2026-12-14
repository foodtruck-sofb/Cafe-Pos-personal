"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronDown,
  Clock,
  Flame,
  MapPin,
  Search,
  Sparkles,
  Star,
  Tag,
  UtensilsCrossed,
} from "lucide-react";
import type { WebsiteConfig, WebsiteSection } from "@/lib/website-config";
import type { ChannelMenu, MenuProduct } from "@/server/services/menu";
import { formatMoney } from "@/lib/money";
import { useWebCart } from "./cart-context";

export type AshFlamesStorefrontProps = {
  config: WebsiteConfig;
  menu: ChannelMenu | null;
  currency: string;
  locale: string;
  locations: { id: string; name: string; address: string | null; notes: string | null }[];
  events: { id: string; name: string; locationName: string | null; locationAddress: string | null; startsAt: Date | string }[];
  coupons: { code: string; name: string; kind: string; value: number; minOrderPaise: number }[];
  recentFeedback: { id: string; rating: number; comment: string | null; customerName: string | null; createdAt: Date | string }[];
};

function isSlideScheduled(slide: WebsiteConfig["heroSlides"][number], nowMs: number) {
  if (!slide.enabled) return false;
  if (slide.startsAt) {
    const s = Date.parse(slide.startsAt);
    if (!Number.isNaN(s) && nowMs < s) return false;
  }
  if (slide.endsAt) {
    const e = Date.parse(slide.endsAt);
    if (!Number.isNaN(e) && nowMs > e) return false;
  }
  return true;
}

function DietaryDot({ labels }: { labels: string[] }) {
  const lower = labels.map((l) => l.toLowerCase());
  const isVeg = lower.includes("vegetarian") || lower.includes("vegan");
  const isNonVeg = lower.includes("non-veg") || lower.includes("eggetarian");
  if (!isVeg && !isNonVeg) return null;
  return (
    <span
      title={isVeg ? "Vegetarian" : "Non-Vegetarian"}
      className={`inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] border ${
        isVeg ? "border-emerald-500" : "border-red-500"
      }`}
    >
      <span className={`size-2 rounded-full ${isVeg ? "bg-emerald-500" : "bg-red-500"}`} />
    </span>
  );
}

function AshProductCard({
  product,
  currency,
  locale,
  primaryColor,
  surfaceColor,
}: {
  product: MenuProduct;
  currency: string;
  locale: string;
  primaryColor: string;
  surfaceColor: string;
}) {
  const cart = useWebCart();
  const activeVariants = product.variants.filter((v) => v.available && v.pricePaise > 0);
  if (activeVariants.length === 0) return null;
  const minVariant = activeVariants.reduce((best, v) => (v.pricePaise < best.pricePaise ? v : best), activeVariants[0]);
  const hasCompareAt = Boolean(minVariant.compareAtPricePaise && minVariant.compareAtPricePaise > minVariant.pricePaise);
  const summary = product.shortDescription || product.servingText || product.description || "";
  const needsCustomise = activeVariants.length > 1 || product.modifierGroups.some((g) => g.minSelect > 0);

  return (
    <article
      className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 transition-all duration-300 hover:-translate-y-1 hover:border-[#F36A18]/50 hover:shadow-[0_14px_34px_-12px_rgba(243,106,24,0.35)]"
      style={{ backgroundColor: surfaceColor }}
    >
      <div>
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#141210]">
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.imageUrl}
              alt={product.displayName}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#1B1917] via-[#141210] to-[#26160c] text-[#B85B2A]">
              <Flame className="size-8 opacity-75" />
              <span className="text-[10px] font-bold tracking-[0.2em] uppercase text-[#F2E8D8]/50">Ash &amp; Flames</span>
            </div>
          )}

          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            {product.isSignature ? (
              <span className="rounded-full bg-[#F36A18] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow">
                Signature
              </span>
            ) : product.isBestseller ? (
              <span className="rounded-full bg-[#B85B2A] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow">
                Bestseller
              </span>
            ) : product.isNewArrival ? (
              <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow">
                New
              </span>
            ) : null}
          </div>
        </div>

        <div className="space-y-2 p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-base font-bold leading-snug text-[#F2E8D8] line-clamp-2">
              {product.displayName}
            </h3>
            <DietaryDot labels={product.dietaryLabels} />
          </div>

          {summary ? (
            <p className="text-xs leading-relaxed text-[#F2E8D8]/70 line-clamp-2">{summary}</p>
          ) : null}

          {activeVariants.length > 1 ? (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {activeVariants.map((v) => (
                <span key={v.id} className="rounded-md border border-white/10 bg-black/30 px-2 py-0.5 text-[10px] font-semibold text-[#F2E8D8]/80">
                  {v.name} · {formatMoney(v.pricePaise, currency, locale)}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-white/10 px-4 py-3">
        <div className="flex items-baseline gap-2">
          <span className="font-display text-base font-extrabold text-[#F2E8D8]">
            {activeVariants.length > 1 ? `From ${formatMoney(minVariant.pricePaise, currency, locale)}` : formatMoney(minVariant.pricePaise, currency, locale)}
          </span>
          {hasCompareAt ? (
            <span className="text-xs text-[#F2E8D8]/40 line-through">
              {formatMoney(minVariant.compareAtPricePaise!, currency, locale)}
            </span>
          ) : null}
        </div>
        {needsCustomise ? (
          <Link
            href={`/onlineorders/order?item=${product.id}`}
            className="inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition hover:brightness-110"
            style={{ backgroundColor: primaryColor }}
          >
            Choose <ArrowRight className="size-3.5" />
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (!cart) return;
              cart.addItem({
                productId: product.id,
                variantId: minVariant.id,
                name: product.displayName,
                variantName: minVariant.name,
                unitPricePaise: minVariant.pricePaise,
                imageUrl: product.imageUrl,
                modifierOptionIds: [],
                modifierNames: [],
              });
              cart.openDrawer();
            }}
            className="inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition hover:brightness-110"
            style={{ backgroundColor: primaryColor }}
          >
            Add <ArrowRight className="size-3.5" />
          </button>
        )}
      </div>
    </article>
  );
}

export function AshFlamesStorefront({
  config,
  menu,
  currency,
  locale,
  locations,
  events,
  coupons,
  recentFeedback,
}: AshFlamesStorefrontProps) {
  const hiddenCats = new Set(config.menuVisibility.hiddenCategoryIds);
  const hiddenProds = new Set(config.menuVisibility.hiddenProductIds);

  const visibleCategories = (menu?.categories ?? [])
    .filter((c) => !hiddenCats.has(c.id))
    .map((c) => ({
      ...c,
      products: c.products.filter(
        (p) => !hiddenProds.has(p.id) && p.available && p.variants.some((v) => v.available && v.pricePaise > 0),
      ),
    }))
    .filter((c) => c.products.length > 0);

  const allProducts = visibleCategories.flatMap((c) => c.products);
  const [selectedCatId, setSelectedCatId] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);

  const [nowMs] = useState(() => Date.now());
  const activeSlides = config.heroSlides.filter((sl) => isSlideScheduled(sl, nowMs));
  const [slideIdx, setSlideIdx] = useState(0);
  const currentSlide = activeSlides[slideIdx % Math.max(1, activeSlides.length)] ?? null;

  const flaggedSignatures = allProducts.filter((p) => p.isSignature);
  const signatureDishes = flaggedSignatures.length > 0 ? flaggedSignatures.slice(0, 6) : allProducts.slice(0, 4);

  const comboCat = visibleCategories.find((c) => c.name.toLowerCase().includes("combo"));
  const comboByKind = allProducts.filter((p) => p.kind === "combo");
  const comboProducts = (comboCat?.products.length ? comboCat.products : comboByKind).slice(0, 6);

  const q = query.trim().toLowerCase();
  const baseCatalogue =
    selectedCatId === "all"
      ? allProducts
      : visibleCategories.find((c) => c.id === selectedCatId)?.products ?? [];
  const filteredCatalogue = q
    ? baseCatalogue.filter((p) =>
        `${p.displayName} ${p.shortDescription ?? ""} ${p.description ?? ""}`.toLowerCase().includes(q),
      )
    : baseCatalogue;

  const primary = config.brand.primaryColor || "#F36A18";
  const accent = config.brand.accentColor || "#B85B2A";
  const bg = config.brand.backgroundColor || "#101010";
  const surface = config.brand.surfaceColor || "#1B1917";

  const renderSection = (sec: WebsiteSection) => {
    if (!sec.enabled) return null;

    if (sec.type === "hero") {
      const heroTitle = currentSlide?.title || sec.title || config.brand.siteTitle;
      const heroSub = currentSlide?.subtitle || sec.subtitle || config.brand.tagline;
      const heroEyebrow = currentSlide?.eyebrow || sec.eyebrow || config.brand.tagline;
      const heroImg = currentSlide?.imageUrl || sec.imageUrl || config.brand.heroImageUrl || "/brand/banner.png";
      const heroMobileImg = currentSlide?.mobileImageUrl || heroImg;
      const ctaLabel = currentSlide?.ctaLabel || sec.ctaLabel || "Order Now";
      const ctaHref = currentSlide?.ctaHref || sec.ctaHref || "/onlineorders/order";

      return (
        <section
          key={sec.id}
          className="relative overflow-hidden border-b border-white/10"
          style={{ backgroundColor: sec.bgColor || bg }}
        >
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(243,106,24,0.22),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(184,91,42,0.16),transparent_50%)]" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-16">
            <div className="space-y-5 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#B85B2A]/50 bg-[#1B1917]/90 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#FF8A24]">
                <Flame className="size-3.5" />
                <span>{heroEyebrow}</span>
              </div>
              <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#F2E8D8] sm:text-5xl lg:text-6xl">
                {heroTitle}
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-[#F2E8D8]/75 sm:text-lg">
                {heroSub}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href={ctaHref}
                  className="inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:brightness-110"
                  style={{ backgroundColor: primary }}
                >
                  {ctaLabel} <ArrowRight className="size-4" />
                </Link>
                {sec.secondaryCtaLabel ? (
                  <Link
                    href={sec.secondaryCtaHref || "/onlineorders/order"}
                    className="inline-flex items-center gap-2 rounded-2xl border border-[#B85B2A]/60 bg-[#1B1917] px-6 py-3.5 text-sm font-bold text-[#F2E8D8] transition hover:border-[#F36A18]"
                  >
                    {sec.secondaryCtaLabel}
                  </Link>
                ) : null}
              </div>

              {sec.items.length > 0 ? (
                <div className="grid grid-cols-3 gap-3 pt-4">
                  {sec.items.slice(0, 3).map((stat) => (
                    <div key={stat.id} className="rounded-xl border border-white/10 bg-[#1B1917]/80 p-3">
                      <p className="text-xs font-extrabold text-[#FF8A24]">{stat.title}</p>
                      <p className="mt-0.5 text-[11px] text-[#F2E8D8]/65">{stat.description}</p>
                    </div>
                  ))}
                </div>
              ) : null}

              {activeSlides.length > 1 ? (
                <div className="flex items-center gap-2 pt-1">
                  {activeSlides.map((sl, i) => (
                    <button
                      key={sl.id}
                      type="button"
                      onClick={() => setSlideIdx(i)}
                      aria-label={`Slide ${i + 1}`}
                      className={`h-2 rounded-full transition-all ${
                        i === slideIdx % activeSlides.length ? "w-6 bg-[#F36A18]" : "w-2 bg-white/25"
                      }`}
                    />
                  ))}
                </div>
              ) : null}
            </div>

            <div className="lg:col-span-5">
              <div className="relative overflow-hidden rounded-3xl border border-[#B85B2A]/40 bg-[#1B1917] shadow-2xl">
                {heroImg ? (
                  <picture>
                    <source media="(max-width: 640px)" srcSet={heroMobileImg} />
                    <img src={heroImg} alt={heroTitle} className="aspect-[4/3] w-full object-cover" />
                  </picture>
                ) : (
                  <div className="grid aspect-[4/3] place-items-center bg-[#1B1917] p-8 text-center">
                    <Flame className="size-16 text-[#F36A18]" />
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      );
    }

    if (sec.type === "featured_categories") {
      if (visibleCategories.length === 0) return null;
      return (
        <section key={sec.id} className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              {sec.eyebrow ? <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: accent }}>{sec.eyebrow}</p> : null}
              <h2 className="mt-1 font-display text-2xl font-extrabold text-[#F2E8D8] sm:text-3xl">{sec.title}</h2>
              {sec.subtitle ? <p className="mt-1 text-sm text-[#F2E8D8]/70">{sec.subtitle}</p> : null}
            </div>
            <Link href={sec.ctaHref || "/onlineorders/order"} className="text-xs font-bold uppercase tracking-wider text-[#FF8A24] hover:underline">
              {sec.ctaLabel || "View Full Menu"} →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {visibleCategories.map((cat) => (
              <Link
                key={cat.id}
                href={`/onlineorders/order?cat=${cat.id}`}
                className="group overflow-hidden rounded-2xl border border-white/10 transition hover:-translate-y-0.5 hover:border-[#F36A18]/60"
                style={{ backgroundColor: surface }}
              >
                <div className="aspect-[16/10] w-full overflow-hidden bg-[#141210]">
                  {cat.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cat.imageUrl} alt={cat.name} className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1B1917] to-[#26160c] text-[#F36A18]">
                      <UtensilsCrossed className="size-6 opacity-80" />
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <p className="font-display text-sm font-bold text-[#F2E8D8] line-clamp-1">{cat.name}</p>
                  <p className="mt-0.5 text-[11px] text-[#F2E8D8]/60">{cat.products.length} item{cat.products.length === 1 ? "" : "s"}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      );
    }

    if (sec.type === "signature_dishes") {
      if (signatureDishes.length === 0) return null;
      return (
        <section key={sec.id} className="border-y border-white/10 bg-[#141210]">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                {sec.eyebrow ? <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: accent }}>{sec.eyebrow}</p> : null}
                <h2 className="mt-1 font-display text-2xl font-extrabold text-[#F2E8D8] sm:text-3xl">{sec.title}</h2>
                {sec.subtitle ? <p className="mt-1 text-sm text-[#F2E8D8]/70">{sec.subtitle}</p> : null}
              </div>
              <Link
                href={sec.ctaHref || "/onlineorders/order"}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white"
                style={{ backgroundColor: primary }}
              >
                {sec.ctaLabel || "Order Signatures"} <ArrowRight className="size-3.5" />
              </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {signatureDishes.map((p) => (
                <AshProductCard key={p.id} product={p} currency={currency} locale={locale} primaryColor={primary} surfaceColor={surface} />
              ))}
            </div>
          </div>
        </section>
      );
    }

    if (sec.type === "menu_highlights") {
      return (
        <section key={sec.id} id="menu" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              {sec.eyebrow ? <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: accent }}>{sec.eyebrow}</p> : null}
              <h2 className="mt-1 font-display text-2xl font-extrabold text-[#F2E8D8] sm:text-3xl">{sec.title}</h2>
              {sec.subtitle ? <p className="mt-1 text-sm text-[#F2E8D8]/70">{sec.subtitle}</p> : null}
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#F2E8D8]/45" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={config.brand.searchPlaceholder || "Search menu..."}
                className="h-10 w-full rounded-xl border border-white/15 bg-[#1B1917] pl-9 pr-3 text-sm text-[#F2E8D8] placeholder:text-[#F2E8D8]/45 focus:border-[#F36A18] focus:outline-none"
              />
            </div>
          </div>

          {visibleCategories.length > 0 ? (
            <div className="mb-6 flex gap-2 overflow-x-auto pb-2">
              <button
                type="button"
                onClick={() => setSelectedCatId("all")}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                  selectedCatId === "all" ? "text-white" : "border border-white/10 bg-[#1B1917] text-[#F2E8D8]/75 hover:text-white"
                }`}
                style={selectedCatId === "all" ? { backgroundColor: primary } : undefined}
              >
                All ({allProducts.length})
              </button>
              {visibleCategories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCatId(c.id)}
                  className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                    selectedCatId === c.id ? "text-white" : "border border-white/10 bg-[#1B1917] text-[#F2E8D8]/75 hover:text-white"
                  }`}
                  style={selectedCatId === c.id ? { backgroundColor: primary } : undefined}
                >
                  {c.name} ({c.products.length})
                </button>
              ))}
            </div>
          ) : null}

          {filteredCatalogue.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#1B1917] p-8 text-center text-sm text-[#F2E8D8]/70">
              No published items match your filter yet. Check back soon or explore our other categories!
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {filteredCatalogue.map((p) => (
                <AshProductCard key={p.id} product={p} currency={currency} locale={locale} primaryColor={primary} surfaceColor={surface} />
              ))}
            </div>
          )}
        </section>
      );
    }

    if (sec.type === "combos_offers") {
      if (comboProducts.length === 0 && coupons.length === 0) return null;
      return (
        <section key={sec.id} className="border-y border-white/10 bg-[#141210]">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                {sec.eyebrow ? <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: accent }}>{sec.eyebrow}</p> : null}
                <h2 className="mt-1 font-display text-2xl font-extrabold text-[#F2E8D8] sm:text-3xl">{sec.title}</h2>
                {sec.subtitle ? <p className="mt-1 text-sm text-[#F2E8D8]/70">{sec.subtitle}</p> : null}
              </div>
              <Link href="/onlineorders/offers" className="text-xs font-bold uppercase tracking-wider text-[#FF8A24] hover:underline">
                View All Offers →
              </Link>
            </div>

            {comboProducts.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {comboProducts.map((p) => (
                  <AshProductCard key={p.id} product={p} currency={currency} locale={locale} primaryColor={primary} surfaceColor={surface} />
                ))}
              </div>
            ) : null}

            {coupons.length > 0 ? (
              <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {coupons.slice(0, 3).map((c) => (
                  <div key={c.code} className="flex items-center justify-between rounded-2xl border border-[#B85B2A]/40 bg-[#1B1917] p-4">
                    <div>
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#F36A18]/20 px-2 py-0.5 font-mono text-xs font-bold text-[#FF8A24]">
                        <Tag className="size-3" /> {c.code}
                      </span>
                      <p className="mt-1.5 text-sm font-bold text-[#F2E8D8]">{c.name}</p>
                    </div>
                    <Link href="/onlineorders/order" className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-[#F2E8D8] hover:bg-white/20">
                      Apply
                    </Link>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </section>
      );
    }

    if (sec.type === "truck_status") {
      return (
        <section key={sec.id} className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="rounded-3xl border border-white/10 p-6 sm:p-8" style={{ backgroundColor: surface }}>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                {sec.eyebrow ? <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: accent }}>{sec.eyebrow}</p> : null}
                <h2 className="mt-1 font-display text-2xl font-extrabold text-[#F2E8D8]">{sec.title}</h2>
                {sec.subtitle ? <p className="mt-1 text-sm text-[#F2E8D8]/70">{sec.subtitle}</p> : null}
              </div>
              {config.contact.googleMapsUrl ? (
                <a
                  href={config.contact.googleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white"
                  style={{ backgroundColor: primary }}
                >
                  <MapPin className="size-3.5" /> Open in Maps
                </a>
              ) : null}
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {config.contact.operatingHours ? (
                <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FF8A24]">
                    <Clock className="size-4" /> Operating Hours
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[#F2E8D8]">{config.contact.operatingHours}</p>
                </div>
              ) : null}
              {locations.slice(0, 2).map((loc) => (
                <div key={loc.id} className="rounded-2xl border border-white/10 bg-black/25 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FF8A24]">
                    <MapPin className="size-4" /> {loc.name}
                  </div>
                  {loc.address ? <p className="mt-2 text-sm text-[#F2E8D8]/80">{loc.address}</p> : null}
                  {loc.notes ? <p className="mt-1 text-xs text-[#F2E8D8]/55">{loc.notes}</p> : null}
                </div>
              ))}
              {events.slice(0, 1).map((ev) => (
                <div key={ev.id} className="rounded-2xl border border-white/10 bg-black/25 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FF8A24]">
                    <Sparkles className="size-4" /> Upcoming Pop-Up
                  </div>
                  <p className="mt-2 text-sm font-bold text-[#F2E8D8]">{ev.name}</p>
                  {ev.locationName ? <p className="mt-1 text-xs text-[#F2E8D8]/70">{ev.locationName}</p> : null}
                </div>
              ))}
            </div>
          </div>
        </section>
      );
    }

    if (sec.type === "testimonials") {
      const hasReviews = recentFeedback.length > 0 || sec.items.length > 0;
      if (!hasReviews) return null;
      return (
        <section key={sec.id} className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="mb-6">
            {sec.eyebrow ? <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: accent }}>{sec.eyebrow}</p> : null}
            <h2 className="mt-1 font-display text-2xl font-extrabold text-[#F2E8D8]">{sec.title}</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {recentFeedback.length > 0
              ? recentFeedback.slice(0, 3).map((fb) => (
                  <div key={fb.id} className="rounded-2xl border border-white/10 p-5" style={{ backgroundColor: surface }}>
                    <div className="flex gap-1 text-[#FF8A24]">
                      {Array.from({ length: fb.rating }).map((_, idx) => (
                        <Star key={idx} className="size-4 fill-current" />
                      ))}
                    </div>
                    {fb.comment ? <p className="mt-3 text-sm text-[#F2E8D8]/85">&ldquo;{fb.comment}&rdquo;</p> : null}
                    <p className="mt-3 text-xs font-bold text-[#F2E8D8]/60">— {fb.customerName || "Verified Guest"}</p>
                  </div>
                ))
              : sec.items.slice(0, 3).map((item) => (
                  <div key={item.id} className="rounded-2xl border border-white/10 p-5" style={{ backgroundColor: surface }}>
                    <p className="text-xs font-bold text-[#FF8A24]">{item.badge}</p>
                    <p className="mt-2 text-sm text-[#F2E8D8]/85">&ldquo;{item.description}&rdquo;</p>
                    <p className="mt-3 text-xs font-bold text-[#F2E8D8]/60">— {item.title}</p>
                  </div>
                ))}
          </div>
        </section>
      );
    }

    if (sec.type === "faq") {
      if (sec.items.length === 0) return null;
      return (
        <section key={sec.id} className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
          <div className="mb-6 text-center">
            {sec.eyebrow ? <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: accent }}>{sec.eyebrow}</p> : null}
            <h2 className="mt-1 font-display text-2xl font-extrabold text-[#F2E8D8]">{sec.title}</h2>
          </div>
          <div className="space-y-2.5">
            {sec.items.map((item) => {
              const isOpen = openFaqId === item.id;
              return (
                <div key={item.id} className="overflow-hidden rounded-2xl border border-white/10" style={{ backgroundColor: surface }}>
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left text-sm font-bold text-[#F2E8D8]"
                  >
                    <span>{item.title}</span>
                    <ChevronDown className={`size-4 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                  </button>
                  {isOpen ? (
                    <div className="border-t border-white/10 px-5 py-3.5 text-sm leading-relaxed text-[#F2E8D8]/75">
                      {item.description}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    // Generic fallback for rich_text, cta_banner, referral_banner, nutrition_stats
    return (
      <section key={sec.id} className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="rounded-3xl border border-white/10 p-6 sm:p-8" style={{ backgroundColor: sec.bgColor || surface }}>
          {sec.eyebrow ? <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: accent }}>{sec.eyebrow}</p> : null}
          {sec.title ? <h2 className="mt-1 font-display text-2xl font-extrabold text-[#F2E8D8]">{sec.title}</h2> : null}
          {sec.subtitle ? <p className="mt-2 max-w-2xl text-sm text-[#F2E8D8]/75">{sec.subtitle}</p> : null}
          {sec.body ? <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#F2E8D8]/80">{sec.body}</p> : null}
          {sec.ctaLabel ? (
            <div className="mt-5">
              <Link
                href={sec.ctaHref || "/onlineorders/order"}
                className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-extrabold text-white"
                style={{ backgroundColor: primary }}
              >
                {sec.ctaLabel} <ArrowRight className="size-3.5" />
              </Link>
            </div>
          ) : null}
        </div>
      </section>
    );
  };

  return (
    <div style={{ backgroundColor: bg, color: config.brand.textColor || "#F2E8D8" }}>
      {config.homeSections.map((sec) => renderSection(sec))}
    </div>
  );
}
