"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, HandHelping, Type } from "lucide-react";
import { cn } from "@/lib/cn";
import { LANGUAGES, type LanguageCode } from "@/lib/kiosk-config";
import type { ChannelMenu, MenuProduct } from "@/server/services/menu";
import type { KioskRuntime } from "@/server/services/kiosk/config";
import type { LiveCampaign } from "@/server/services/kiosk/campaigns";
import { KioskChef } from "../chef";
import { FoodMascot } from "../mascots";
import { mediaUrl, type Texts } from "./kiosk-shared";

type StartFn = (target?: { categoryId?: string | null; productId?: string | null }) => void;

function Backdrop({ media, kenBurns }: { media: { url: string; type: "image" | "video" } | null; kenBurns: boolean }) {
  if (!media) {
    return (
      <div aria-hidden className="absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-32 size-[38rem] rounded-full bg-lime-300/25 blur-3xl km-float-slow" />
        <div className="absolute -right-40 -bottom-48 size-[42rem] rounded-full bg-amber-300/20 blur-3xl km-float-slow" style={{ animationDelay: "-6s" }} />
        <div className="absolute top-[18%] right-[12%] km-float-slow"><FoodMascot kind="bun" size={110} /></div>
        <div className="absolute bottom-[16%] left-[8%] km-float-slow" style={{ animationDelay: "-3s" }}><FoodMascot kind="fries" size={90} /></div>
        <div className="absolute right-[34%] bottom-[10%] km-float-slow" style={{ animationDelay: "-8s" }}><FoodMascot kind="drink" size={80} /></div>
      </div>
    );
  }
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden">
      {media.type === "video" ? (
        <video src={media.url} autoPlay muted loop playsInline className="size-full object-cover" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={media.url} alt="" className={cn("size-full object-cover", kenBurns && "km-kenburns")} />
      )}
    </div>
  );
}

function priceFrom(p: MenuProduct) {
  const prices = p.variants.filter((v) => v.available).map((v) => v.pricePaise);
  return prices.length ? Math.min(...prices) : null;
}

export function WelcomeScreen(props: {
  runtime: KioskRuntime;
  t: Texts;
  businessName: string;
  menu: ChannelMenu;
  featured: MenuProduct[];
  fmt: (p: number) => string;
  language: LanguageCode;
  onLanguage: (l: LanguageCode) => void;
  large: boolean;
  onLarge: () => void;
  onStart: StartFn;
  motion: "full" | "subtle" | "off";
}) {
  const { runtime, t } = props;
  const cfg = runtime.config;
  const bg = mediaUrl(runtime, cfg.screens.welcome.backgroundMediaId);
  const logo = mediaUrl(runtime, cfg.theme.logoMediaId);
  const promos = runtime.campaigns.filter((c) => c.position === "welcome");
  const [promoIndex, setPromoIndex] = useState(0);
  const promo = promos.length ? promos[promoIndex % promos.length] : null;
  useEffect(() => {
    if (promos.length < 2) return;
    const t = setTimeout(() => setPromoIndex((i) => i + 1), (promo?.durationSeconds ?? 8) * 1000);
    return () => clearTimeout(t);
  }, [promoIndex, promos.length, promo?.durationSeconds]);

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-[#0c3223] text-white">
      <Backdrop media={bg} kenBurns={props.motion === "full"} />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-[#0c3223] via-[#0c3223]/85 to-[#0c3223]/30" />

      <header className="relative z-10 flex items-center justify-between gap-4 px-6 pt-6 sm:px-10">
        <div className="flex items-center gap-3 km-rise">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo.url} alt="" className="h-12 w-auto max-w-40 object-contain" />
          ) : (
            <span className="grid size-12 place-items-center rounded-2xl bg-lime-300 text-lg font-black text-[#0c3223]">GF</span>
          )}
          <span className="text-lg font-bold tracking-tight">{props.businessName}</span>
        </div>
        <div className="flex items-center gap-2 km-rise" style={{ animationDelay: "120ms" }}>
          {cfg.behavior.languages.length > 1
            ? cfg.behavior.languages.map((l) => (
                <button key={l} type="button" onClick={() => props.onLanguage(l)} aria-pressed={props.language === l} className={cn("h-11 rounded-full px-4 text-sm font-bold transition", props.language === l ? "bg-white text-[#0c3223]" : "bg-white/10 text-white hover:bg-white/20")}>
                  {LANGUAGES[l]}
                </button>
              ))
            : null}
          {cfg.behavior.largeTextToggle ? (
            <button type="button" onClick={props.onLarge} aria-pressed={props.large} aria-label="Larger text" className={cn("grid size-11 place-items-center rounded-full transition", props.large ? "bg-white text-[#0c3223]" : "bg-white/10 hover:bg-white/20")}>
              <Type className="size-5" />
            </button>
          ) : null}
        </div>
      </header>

      <main className="relative z-10 grid flex-1 items-center gap-10 px-6 py-5 sm:px-10 lg:grid-cols-[1.15fr_1fr]">
        <div className="max-w-2xl">
          {cfg.theme.showMascot ? <KioskChef size={124} greeting={t("welcome", "ctaLabel")} className="mb-1 -ml-3" /> : null}
          <h1 className="text-5xl leading-[1.02] font-black tracking-tight text-balance sm:text-7xl font-[family-name:var(--font-display)] km-title-in">{t("welcome", "headline")}</h1>
          <p className="mt-5 max-w-xl text-xl leading-relaxed text-white/80 sm:text-2xl km-rise" style={{ animationDelay: "160ms" }}>{t("welcome", "subheadline")}</p>
          <button type="button" onClick={() => props.onStart()} className="group relative mt-7 inline-flex h-20 items-center gap-4 rounded-full bg-lime-300 pr-3 pl-10 text-2xl font-black text-[#0c3223] shadow-[0_20px_60px_-15px_rgba(190,242,100,0.7)] transition active:scale-[0.97] km-rise km-cta-pulse" style={{ animationDelay: "260ms" }}>
            {t("welcome", "ctaLabel")}
            <span className="grid size-14 place-items-center rounded-full bg-[#0c3223] text-lime-300 transition-transform duration-300 group-hover:translate-x-1">
              <ArrowRight className="size-7" />
            </span>
          </button>
          <p className="mt-5 flex items-center gap-2 text-sm text-white/60"><HandHelping className="size-4" /> {t("failed", "supportText")}</p>
        </div>

        {cfg.screens.welcome.showFeaturedProducts && props.featured.length ? (
          <ul className="grid grid-cols-2 gap-4">
            {props.featured.slice(0, 4).map((p, i) => {
              const price = priceFrom(p);
              return (
                <li key={p.id} className="km-rise" style={{ animationDelay: `${300 + i * 90}ms` }}>
                  <button type="button" onClick={() => props.onStart({ categoryId: p.categoryId, productId: p.id })} className={cn("group w-full overflow-hidden rounded-3xl bg-white/10 text-left ring-1 ring-white/15 backdrop-blur-md transition hover:-translate-y-1 hover:bg-white/15", i % 2 === 1 && "lg:translate-y-4")}>
                    <span className="block aspect-[16/10] overflow-hidden">
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.imageUrl} alt="" className="size-full object-cover transition-transform duration-700 group-hover:scale-110" />
                      ) : (
                        <span className="grid size-full place-items-center bg-white/5"><FoodMascot kind={(["bun", "fries", "drink", "cheese"] as const)[i]} size={80} /></span>
                      )}
                    </span>
                    <span className="block p-4">
                      <span className="block truncate text-lg font-bold">{p.displayName}</span>
                      {price !== null ? <span className="text-lg font-black text-lime-300 tabular">{props.fmt(price)}</span> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </main>

      {promo ? (
        <footer className="relative z-10 px-6 pb-5 sm:px-10">
          <button key={promo.id} type="button" onClick={() => props.onStart({ categoryId: promo.categoryId, productId: promo.productId })} className="flex w-full items-center gap-5 overflow-hidden rounded-3xl bg-white p-3 pr-6 text-left text-[#0c3223] shadow-2xl km-rise">
            <PromoMedia runtime={runtime} campaign={promo} className="h-24 w-36 shrink-0 rounded-2xl" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-2xl font-black">{promo.headline}</span>
              {promo.subheadline ? <span className="block truncate text-base text-[#0c3223]/70">{promo.subheadline}</span> : null}
            </span>
            {promo.offer ? <span className="shrink-0 rounded-full bg-lime-300 px-4 py-2 text-lg font-black">{promo.offer.text}</span> : null}
            {promo.ctaLabel ? <span className="shrink-0 rounded-full bg-[#0c3223] px-5 py-3 text-lg font-bold text-white">{promo.ctaLabel}</span> : null}
          </button>
        </footer>
      ) : null}
    </div>
  );
}

function PromoMedia({ runtime, campaign, className }: { runtime: KioskRuntime; campaign: LiveCampaign; className?: string }) {
  const m = mediaUrl(runtime, campaign.mediaId);
  if (!m) return <span className={cn("block bg-lime-200", className)} />;
  return m.type === "video" ? <video src={m.url} autoPlay muted loop playsInline className={cn("object-cover", className)} /> : (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={m.url} alt="" className={cn("object-cover", className)} />
  );
}

type Slide = {
  key: string;
  media: { url: string; type: "image" | "video" } | null;
  headline: string;
  body: string;
  cta: string;
  offer: string | null;
  duration: number;
  transition: "slide" | "fade" | "zoom";
  target?: { categoryId?: string | null; productId?: string | null };
};

/** Resolves the playlist against live data: inactive campaigns and unavailable products are skipped. */
export function useAttractSlides(runtime: KioskRuntime, menu: ChannelMenu, featured: MenuProduct[], fmt: (p: number) => string, t: Texts): Slide[] {
  return useMemo(() => {
    const cfg = runtime.config;
    const products = new Map(menu.categories.flatMap((c) => c.products).map((p) => [p.id, p]));
    const categories = new Map(menu.categories.map((c) => [c.id, c]));
    const campaigns = new Map(runtime.campaigns.map((c) => [c.id, c]));
    const cta = t("attract", "ctaLabel");
    const out: Slide[] = [];
    const fromCampaign = (c: LiveCampaign, duration: number, transition: Slide["transition"], key: string): Slide => ({
      key,
      media: mediaUrl(runtime, c.mediaId),
      headline: c.headline,
      body: c.subheadline ?? "",
      cta: c.ctaLabel || cta,
      offer: c.offer?.text ?? null,
      duration,
      transition,
      target: { categoryId: c.categoryId, productId: c.productId && products.get(c.productId)?.available ? c.productId : null },
    });
    for (const s of cfg.playlist.slides) {
      if (s.kind === "media") {
        const media = mediaUrl(runtime, s.mediaId);
        if (media) out.push({ key: s.id, media, headline: s.headline, body: s.body, cta: s.ctaLabel || cta, offer: null, duration: s.durationSeconds, transition: s.transition });
      } else if (s.kind === "campaign") {
        const c = s.campaignId ? campaigns.get(s.campaignId) : undefined;
        if (c) out.push(fromCampaign(c, s.durationSeconds, s.transition, s.id));
      } else if (s.kind === "product") {
        const p = s.productId ? products.get(s.productId) : undefined;
        if (p?.available) {
          const price = priceFrom(p);
          out.push({ key: s.id, media: p.imageUrl ? { url: p.imageUrl, type: "image" } : null, headline: s.headline || p.displayName, body: s.body || (price !== null ? fmt(price) : ""), cta: s.ctaLabel || cta, offer: null, duration: s.durationSeconds, transition: s.transition, target: { categoryId: p.categoryId, productId: p.id } });
        }
      } else if (s.kind === "category") {
        const c = s.categoryId ? categories.get(s.categoryId) : undefined;
        if (c) {
          const img = mediaUrl(runtime, cfg.display.categoryImages[c.id]) ?? (c.products.find((p) => p.imageUrl)?.imageUrl ? { url: c.products.find((p) => p.imageUrl)!.imageUrl!, type: "image" as const } : null);
          out.push({ key: s.id, media: img, headline: s.headline || c.name, body: s.body, cta: s.ctaLabel || cta, offer: null, duration: s.durationSeconds, transition: s.transition, target: { categoryId: c.id } });
        }
      }
    }
    if (cfg.playlist.includeCampaigns) {
      const used = new Set(cfg.playlist.slides.map((s) => s.campaignId));
      for (const c of runtime.campaigns) if (c.position === "attract" && !used.has(c.id)) out.push(fromCampaign(c, c.durationSeconds, "fade", `c-${c.id}`));
    }
    if (out.length) return out;
    // Default branded playlist: real featured dishes, then a brand slide.
    for (const p of featured.slice(0, 4)) {
      const price = priceFrom(p);
      out.push({ key: `f-${p.id}`, media: p.imageUrl ? { url: p.imageUrl, type: "image" } : null, headline: p.displayName, body: price !== null ? fmt(price) : "", cta, offer: null, duration: 6, transition: "fade", target: { categoryId: p.categoryId, productId: p.id } });
    }
    out.push({ key: "brand", media: mediaUrl(runtime, cfg.screens.welcome.backgroundMediaId), headline: t("welcome", "headline"), body: t("welcome", "subheadline"), cta, offer: null, duration: 7, transition: "zoom" });
    return out;
  }, [runtime, menu, featured, fmt, t]);
}

export function AttractScreen({ slides, onStart, motion, showMascot }: { slides: Slide[]; onStart: StartFn; motion: "full" | "subtle" | "off"; showMascot: boolean }) {
  const [i, setI] = useState(0);
  const slide = slides[i % slides.length];
  useEffect(() => {
    const timer = setTimeout(() => setI((n) => (n + 1) % slides.length), slide.duration * 1000);
    return () => clearTimeout(timer);
  }, [i, slide.duration, slides.length]);

  return (
    // A div (not a button): the chef inside is its own button.
    <div
      role="button"
      tabIndex={0}
      onClick={() => onStart(slide.target)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onStart(slide.target)}
      className="relative block h-dvh w-full cursor-pointer overflow-hidden bg-[#0c3223] text-left text-white"
      aria-label={`${slide.headline}. ${slide.cta}`}
    >
      <div key={slide.key + i} className={cn("absolute inset-0", motion !== "off" && `km-slide-${slide.transition}`)}>
        <Backdrop media={slide.media} kenBurns={motion === "full"} />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#0c3223] via-[#0c3223]/40 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-8 sm:p-14">
          {slide.offer ? <span className="mb-4 inline-block rounded-full bg-lime-300 px-5 py-2 text-xl font-black text-[#0c3223] km-rise">{slide.offer}</span> : null}
          <h2 className="max-w-4xl text-6xl leading-[1] font-black tracking-tight text-balance sm:text-8xl font-[family-name:var(--font-display)] km-title-in">{slide.headline}</h2>
          {slide.body ? <p className="mt-4 max-w-2xl text-2xl text-white/80 km-rise" style={{ animationDelay: "150ms" }}>{slide.body}</p> : null}
          <span className="mt-8 inline-flex h-20 items-center gap-4 rounded-full bg-white pr-3 pl-10 text-2xl font-black text-[#0c3223] km-rise km-cta-pulse" style={{ animationDelay: "280ms" }}>
            {slide.cta}
            <span className="grid size-14 place-items-center rounded-full bg-lime-300"><ArrowRight className="size-7" /></span>
          </span>
        </div>
      </div>
      {showMascot ? <span className="pointer-events-none absolute top-8 right-8"><KioskChef size={120} float={motion !== "off"} /></span> : null}
      <span className="absolute top-8 left-8 flex gap-2" aria-hidden>
        {slides.map((s, j) => (
          <span key={s.key} className="h-1.5 w-12 overflow-hidden rounded-full bg-white/25">
            {j === i % slides.length ? <span className="block h-full origin-left bg-lime-300 km-progress" style={{ animationDuration: `${slide.duration}s` }} /> : j < i % slides.length ? <span className="block h-full bg-white/70" /> : null}
          </span>
        ))}
      </span>
    </div>
  );
}
