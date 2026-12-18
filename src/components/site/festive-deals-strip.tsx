"use client";

import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { FESTIVE_MODE_PRESETS, type FestiveMode, type WebsiteConfig } from "@/lib/website-config";

export function FestiveDealsStrip({ config }: { config: WebsiteConfig }) {
  const mode = (config.brand.festiveMode ?? "none") as FestiveMode;
  if (mode === "none") return null;
  const preset = FESTIVE_MODE_PRESETS[mode];
  const badge = config.brand.festiveBadgeText?.trim() || preset.badgeText;
  const headline = config.brand.festiveHeadline?.trim() || preset.headline;
  const tiles = (config.brand.festiveDeals ?? []).slice(0, 4);

  return (
    <section className="mx-auto max-w-6xl px-4 pt-4 pb-2 sm:px-6">
      <div
        className="overflow-hidden rounded-3xl p-5 text-white shadow-lg sm:p-6"
        style={{ background: preset.bgGradient }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider"
              style={{ backgroundColor: preset.accentHex, color: preset.pillTextHex }}
            >
              <Sparkles className="size-3" />
              {preset.emoji ? `${preset.emoji} ` : ""}{badge}
            </span>
            <h2 className="mt-2 font-display text-xl font-extrabold sm:text-2xl">{headline}</h2>
          </div>
          <Link
            href="/onlineorders/order"
            className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-xs font-bold text-white backdrop-blur-xs hover:bg-white/25"
          >
            Order Festive Specials <ArrowRight className="size-3.5" />
          </Link>
        </div>

        {tiles.length > 0 ? (
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {tiles.map((tile) => (
              <Link
                key={tile.id}
                href={tile.href || "/onlineorders/order"}
                className="group rounded-2xl border border-white/15 bg-white/10 p-3.5 transition-all hover:-translate-y-0.5 hover:bg-white/15"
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
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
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
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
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
