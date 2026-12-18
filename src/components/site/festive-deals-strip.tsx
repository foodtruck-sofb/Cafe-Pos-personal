"use client";

import Link from "next/link";
import { ArrowRight, Flame, Sparkles } from "lucide-react";
import {
  FESTIVE_MODE_PRESETS,
  type FestiveCampaign,
  type FestiveMode,
  type WebsiteConfig,
} from "@/lib/website-config";

export function resolveActiveFestiveState(config: WebsiteConfig) {
  const settings = config.festiveSettings;
  if (settings && settings.globalEnabled === false) {
    return null;
  }

  const now = Date.now();
  let activeCamp: FestiveCampaign | null = null;

  if (settings?.activeCampaignId) {
    activeCamp = settings.campaigns.find((c) => c.id === settings.activeCampaignId) ?? null;
  }

  if (!activeCamp && settings?.campaigns?.length) {
    const eligible = settings.campaigns
      .filter((c) => {
        if (c.status !== "published") return false;
        const startOk = !c.startsAt || new Date(c.startsAt).getTime() <= now;
        const endOk = !c.endsAt || new Date(c.endsAt).getTime() >= now;
        return startOk && endOk;
      })
      .sort((a, b) => b.priority - a.priority);
    activeCamp = eligible[0] ?? null;
  }

  const modeKey = ((activeCamp?.theme || config.brand.festiveMode || "none") as FestiveMode);
  if (modeKey === "none" && !activeCamp) return null;

  const preset =
    FESTIVE_MODE_PRESETS[modeKey in FESTIVE_MODE_PRESETS ? modeKey : "diwali"];

  return {
    modeKey,
    preset,
    badge: activeCamp?.badgeText?.trim() || config.brand.festiveBadgeText?.trim() || preset.badgeText,
    headline: activeCamp?.headline?.trim() || config.brand.festiveHeadline?.trim() || preset.headline,
    subtitle: activeCamp?.subtitle?.trim() || "",
    mediaUrl: activeCamp?.mediaUrl?.trim() || "",
    mediaType: activeCamp?.mediaType || "none",
    tiles: (activeCamp?.deals?.length ? activeCamp.deals : config.brand.festiveDeals ?? []).slice(0, 4),
    enableParticles: settings?.enableParticles ?? true,
    reduceAnimations: settings?.reduceAnimations ?? false,
  };
}

function FestiveSvgDecorations({
  effect,
  accentHex,
}: {
  effect: "none" | "snow" | "diyas" | "lanterns" | "confetti" | "embers";
  accentHex: string;
}) {
  if (effect === "none") return null;

  if (effect === "snow") {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {[12, 28, 46, 67, 84, 93].map((left, i) => (
          <svg
            key={left}
            viewBox="0 0 24 24"
            className="ft-snow-fall absolute -top-2 size-4 text-white/35"
            style={{ left: `${left}%`, animationDelay: `${i * 0.9}s` }}
            fill="currentColor"
          >
            <circle cx="12" cy="12" r="3.5" />
          </svg>
        ))}
      </div>
    );
  }

  if (effect === "diyas") {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {[18, 52, 86].map((left, i) => (
          <svg
            key={left}
            viewBox="0 0 40 40"
            className="ft-diya-flicker absolute bottom-2 size-8 opacity-45"
            style={{ left: `${left}%`, animationDelay: `${i * 0.6}s` }}
          >
            <path d="M20 4 C23 10, 25 14, 20 18 C15 14, 17 10, 20 4 Z" fill={accentHex} />
            <path d="M10 22 Q20 32 30 22 Z" fill="#B45309" />
          </svg>
        ))}
      </div>
    );
  }

  if (effect === "lanterns") {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {[16, 78, 90].map((left, i) => (
          <svg
            key={left}
            viewBox="0 0 32 48"
            className="ft-lantern-sway absolute top-0 size-9 opacity-45"
            style={{ left: `${left}%`, animationDelay: `${i * 0.8}s` }}
          >
            <line x1="16" y1="0" x2="16" y2="12" stroke={accentHex} strokeWidth="1.5" />
            <polygon points="10,12 22,12 25,24 16,34 7,24" fill={accentHex} opacity="0.75" />
            <circle cx="16" cy="22" r="3" fill="#FFFBEB" />
          </svg>
        ))}
      </div>
    );
  }

  if (effect === "confetti") {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {[14, 34, 58, 76, 91].map((left, i) => (
          <span
            key={left}
            className="ft-confetti-float absolute top-3 size-2.5 rounded-xs"
            style={{
              left: `${left}%`,
              backgroundColor: i % 2 === 0 ? accentHex : "#FFFFFF",
              opacity: 0.35,
              animationDelay: `${i * 0.5}s`,
            }}
          />
        ))}
      </div>
    );
  }

  // embers
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="ft-ember-glow absolute -right-12 -bottom-12 size-48 rounded-full blur-3xl opacity-25"
        style={{ backgroundColor: accentHex }}
      />
    </div>
  );
}

export function FestiveDealsStrip({ config }: { config: WebsiteConfig }) {
  const state = resolveActiveFestiveState(config);
  if (!state) return null;

  const { preset, badge, headline, subtitle, mediaUrl, mediaType, tiles, enableParticles, reduceAnimations } = state;
  const gridColsClass =
    tiles.length === 1
      ? "grid-cols-1 max-w-md"
      : tiles.length === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : tiles.length === 3
          ? "grid-cols-1 sm:grid-cols-3"
          : "grid-cols-2 sm:grid-cols-4";

  const isTasteHouse = config.brand.layoutTemplate === "tastehouse";

  return (
    <section
      className={`${isTasteHouse ? "mb-4 pt-1" : "mx-auto max-w-6xl px-4 pt-4 pb-2 sm:px-6"} ${reduceAnimations ? "af-reduce-motion" : ""}`}
    >
      <div
        className="ft-page-enter relative overflow-hidden rounded-3xl p-5 text-white shadow-lg sm:p-6"
        style={{ background: preset.bgGradient }}
      >
        {enableParticles && !reduceAnimations ? (
          <FestiveSvgDecorations effect={preset.effect} accentHex={preset.accentHex} />
        ) : null}

        <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex-1 min-w-0">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider shadow-xs"
              style={{ backgroundColor: preset.accentHex, color: preset.pillTextHex }}
            >
              <Sparkles className="size-3" />
              {preset.emoji ? `${preset.emoji} ` : ""}{badge}
            </span>
            <h2 className="mt-2 font-display text-xl font-extrabold sm:text-2xl">{headline}</h2>
            {subtitle ? <p className="mt-1 text-xs text-white/80 sm:text-sm">{subtitle}</p> : null}
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {mediaUrl && mediaType !== "none" ? (
              <div className="h-20 w-32 overflow-hidden rounded-2xl border border-white/20 bg-black/25 shadow-md">
                {mediaType === "video" || /\.(mp4|webm)(\?|$)/i.test(mediaUrl) ? (
                  <video
                    src={mediaUrl}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="h-full w-full object-cover"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={mediaUrl}
                    alt={headline}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
            ) : null}

            <Link
              href="/onlineorders/order"
              className="ft-btn-spring inline-flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2.5 text-xs font-bold text-white backdrop-blur-xs hover:bg-white/25"
            >
              <Flame className="size-3.5" style={{ color: preset.accentHex }} />
              Order Festive Specials <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>

        {tiles.length > 0 ? (
          <div className={`relative z-10 mt-4 grid gap-2.5 ${gridColsClass}`}>
            {tiles.map((tile) => (
              <Link
                key={tile.id}
                href={tile.href || "/onlineorders/order"}
                className="ft-card-lift group rounded-2xl border border-white/15 bg-white/10 p-3.5 hover:bg-white/15"
              >
                {tile.badge ? (
                  <span
                    className="inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase"
                    style={{ backgroundColor: preset.accentHex, color: preset.pillTextHex }}
                  >
                    {tile.badge}
                  </span>
                ) : null}
                <p className="mt-1.5 text-sm font-extrabold text-white">{tile.title}</p>
                {tile.subtitle ? (
                  <p className="mt-0.5 text-[11px] text-white/75">{tile.subtitle}</p>
                ) : null}
              </Link>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function VegQuickFilterBar({
  vegOnly,
  onToggleVeg,
  quickFilter,
  onChangeQuickFilter,
  showVegToggle = true,
  showQuickFilters = true,
  isDark = false,
  primaryColor,
}: {
  vegOnly: boolean;
  onToggleVeg: () => void;
  quickFilter: "all" | "under199" | "bestsellers";
  onChangeQuickFilter: (f: "all" | "under199" | "bestsellers") => void;
  showVegToggle?: boolean;
  showQuickFilters?: boolean;
  isDark?: boolean;
  primaryColor: string;
}) {
  if (!showVegToggle && !showQuickFilters) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      {showQuickFilters ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all" as const, label: "All Items" },
            { id: "bestsellers" as const, label: "Bestsellers" },
            { id: "under199" as const, label: "Under ₹199" },
          ].map((pill) => {
            const active = quickFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => onChangeQuickFilter(pill.id)}
                className={`ft-pill-spring rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? "text-white shadow-xs"
                    : isDark
                      ? "border border-white/15 bg-white/5 text-white/80 hover:bg-white/10"
                      : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                }`}
                style={active ? { backgroundColor: primaryColor } : undefined}
              >
                {pill.label}
              </button>
            );
          })}
        </div>
      ) : <div />}

      {showVegToggle ? (
        <button
          type="button"
          onClick={onToggleVeg}
          role="switch"
          aria-checked={vegOnly}
          className={`ft-pill-spring inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
            vegOnly
              ? "border-emerald-500 bg-emerald-500/15 text-emerald-500"
              : isDark
                ? "border-white/15 bg-white/5 text-white/80"
                : "border-stone-200 bg-white text-stone-700"
          }`}
        >
          <span className="inline-flex size-3.5 items-center justify-center rounded-xs border border-emerald-600">
            <span className="size-1.5 rounded-full bg-emerald-600" />
          </span>
          VEG
          <span
            className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
              vegOnly ? "bg-emerald-500" : isDark ? "bg-white/20" : "bg-stone-300"
            }`}
          >
            <span
              className={`size-3 rounded-full bg-white transition-transform ${
                vegOnly ? "translate-x-3" : "translate-x-0"
              }`}
            />
          </span>
        </button>
      ) : null}
    </div>
  );
}
