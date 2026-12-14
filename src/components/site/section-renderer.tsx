import Link from "next/link";
import { Award, Calendar, Clock, Dumbbell, Flame, Gift, HelpCircle, MapPin, Share2, Sparkles, Star, Ticket } from "lucide-react";
import { isDarkHex, type WebsiteConfig, type WebsiteSection } from "@/lib/website-config";
import type { ChannelMenu } from "@/server/services/menu";
import { formatMoney } from "@/lib/money";

export type SectionRenderContext = {
  config: WebsiteConfig;
  menu: ChannelMenu | null;
  currency: string;
  locale: string;
  locations: { id: string; name: string; address: string | null; notes: string | null }[];
  events: { id: string; name: string; startsAt: Date; locationName: string | null }[];
  coupons: { id: string; code: string; name: string; kind: string; value: number; minOrderPaise: number }[];
  mealPassPlans: { id: string; name: string; mealsCount: number; pricePaise: number; savingsText: string | null; badgeText: string | null }[];
  recentFeedback: { id: string; rating: number; comment: string | null; customerName: string | null }[];
};

function ItemIcon({ name }: { name: string }) {
  switch (name) {
    case "dumbbell":
      return <Dumbbell className="size-5" />;
    case "clock":
      return <Clock className="size-5" />;
    case "award":
      return <Award className="size-5" />;
    case "flame":
      return <Flame className="size-5" />;
    case "gift":
      return <Gift className="size-5" />;
    case "star":
      return <Star className="size-5 fill-amber-400 text-amber-500" />;
    case "help":
      return <HelpCircle className="size-5" />;
    default:
      return <Sparkles className="size-5" />;
  }
}

export function WebsiteSectionRenderer({
  section,
  ctx,
}: {
  section: WebsiteSection;
  ctx: SectionRenderContext;
}) {
  if (!section.enabled) return null;
  const fmt = (p: number) => formatMoney(p, ctx.currency, ctx.locale);
  const isDark = isDarkHex(ctx.config.brand.backgroundColor);
  const borderCol = isDark ? "rgba(255,255,255,0.09)" : "rgba(0,0,0,0.08)";
  const mutedCol = isDark ? "rgba(250,250,249,0.64)" : "rgba(28,25,23,0.62)";
  const cardStyle = {
    backgroundColor: ctx.config.brand.surfaceColor,
    border: `1px solid ${borderCol}`,
    color: ctx.config.brand.textColor,
  };

  switch (section.type) {
    case "hero":
      return (
        <section className="relative overflow-hidden border-b border-line bg-gradient-to-br from-brand-950 via-brand-900 to-brand-800 text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              {section.eyebrow ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-emerald-200 ring-1 ring-white/15">
                  <Sparkles className="size-3.5" /> {section.eyebrow}
                </span>
              ) : null}
              <h1 className="font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">
                {section.title}
              </h1>
              {section.subtitle ? (
                <p className="max-w-2xl text-base leading-relaxed text-brand-100/90 sm:text-lg">
                  {section.subtitle}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-3 pt-1">
                {section.ctaLabel ? (
                  <Link
                    href={section.ctaHref || "/onlineorders/order"}
                    className="inline-flex items-center justify-center rounded-2xl px-6 py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:opacity-95"
                    style={{ backgroundColor: ctx.config.brand.accentColor }}
                  >
                    {section.ctaLabel}
                  </Link>
                ) : null}
                {section.secondaryCtaLabel ? (
                  <Link
                    href={section.secondaryCtaHref || "/onlineorders/find-us"}
                    className="inline-flex items-center justify-center rounded-2xl border border-white/25 bg-white/10 px-6 py-3.5 text-sm font-bold text-white backdrop-blur-xs transition hover:bg-white/20"
                  >
                    {section.secondaryCtaLabel}
                  </Link>
                ) : null}
              </div>

              {section.items.length > 0 ? (
                <div className="grid gap-3 pt-4 sm:grid-cols-3">
                  {section.items.map((item) => (
                    <div key={item.id} className="rounded-2xl border border-white/15 bg-white/5 p-3.5 backdrop-blur-xs">
                      <div className="flex items-center gap-2 text-emerald-300">
                        <ItemIcon name={item.icon} />
                        <span className="text-sm font-extrabold text-white">{item.title}</span>
                      </div>
                      {item.description ? <p className="mt-1 text-xs text-brand-200">{item.description}</p> : null}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="lg:col-span-5">
              {section.imageUrl || ctx.config.brand.heroImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={section.imageUrl || ctx.config.brand.heroImageUrl}
                  alt={section.title}
                  className="aspect-[4/3] w-full rounded-3xl border border-white/15 object-cover shadow-2xl"
                />
              ) : (
                <div className="rounded-3xl border border-white/15 bg-white/5 p-6 backdrop-blur-md">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">Today&apos;s Menu Preview</p>
                  <div className="mt-4 space-y-3">
                    {(ctx.menu?.categories.flatMap((c) => c.products).filter((p) => p.available).slice(0, 4) ?? []).map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-3 rounded-2xl bg-white/10 px-4 py-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-white">{p.displayName}</p>
                          <p className="text-xs text-brand-200">
                            {p.proteinGrams ? `${p.proteinGrams}g protein` : "Freshly prepared"}
                            {p.calories ? ` · ${p.calories} kcal` : ""}
                          </p>
                        </div>
                        {p.variants[0] ? (
                          <span className="shrink-0 font-display text-sm font-extrabold text-amber-300">
                            {fmt(p.variants[0].pricePaise)}
                          </span>
                        ) : null}
                      </div>
                    ))}
                    {(!ctx.menu || ctx.menu.categories.every((c) => c.products.length === 0)) ? (
                      <p className="text-sm text-brand-200">Smoky charcoal grills, signature wraps, loaded fries, and chilled drinks cooked fresh to order.</p>
                    ) : null}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      );

    case "truck_status":
      return (
        <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              {section.eyebrow ? (
                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: ctx.config.brand.accentColor }}>
                  {section.eyebrow}
                </p>
              ) : null}
              <h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">{section.title}</h2>
              {section.subtitle ? <p className="mt-1 text-sm" style={{ color: mutedCol }}>{section.subtitle}</p> : null}
            </div>
            {section.ctaLabel ? (
              <Link href={section.ctaHref || "/onlineorders/find-us"} className="text-xs font-bold hover:underline" style={{ color: ctx.config.brand.accentColor }}>
                {section.ctaLabel} →
              </Link>
            ) : null}
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ctx.locations.slice(0, 3).map((loc) => (
              <div key={loc.id} className="rounded-3xl p-5 shadow-xs" style={cardStyle}>
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-400">
                    <span className="size-1.5 rounded-full bg-emerald-400" /> Active Pitch
                  </span>
                  <MapPin className="size-4" style={{ color: ctx.config.brand.accentColor }} />
                </div>
                <h3 className="mt-3 font-display text-lg font-bold">{loc.name}</h3>
                {loc.address ? <p className="mt-1 text-sm" style={{ color: mutedCol }}>{loc.address}</p> : null}
                {loc.notes ? <p className="mt-2 text-xs" style={{ color: mutedCol }}>{loc.notes}</p> : null}
              </div>
            ))}
            {ctx.events.slice(0, Math.max(0, 3 - ctx.locations.slice(0, 3).length)).map((ev) => (
              <div key={ev.id} className="rounded-3xl p-5 shadow-xs" style={cardStyle}>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-400">
                  <Calendar className="size-3" /> Upcoming Pop-Up
                </span>
                <h3 className="mt-3 font-display text-lg font-bold">{ev.name}</h3>
                <p className="mt-1 text-xs" style={{ color: mutedCol }}>
                  {new Date(ev.startsAt).toLocaleDateString(ctx.locale, { dateStyle: "medium" })}
                  {ev.locationName ? ` · ${ev.locationName}` : ""}
                </p>
              </div>
            ))}
          </div>
        </section>
      );

    case "menu_highlights": {
      const featured = (ctx.menu?.categories ?? [])
        .flatMap((c) => c.products.map((p) => ({ ...p, categoryName: c.name })))
        .filter((p) => p.available)
        .slice(0, 6);

      return (
        <section className="border-y border-line bg-surface py-12">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                {section.eyebrow ? <p className="text-xs font-bold uppercase tracking-wider text-brand-700">{section.eyebrow}</p> : null}
                <h2 className="mt-1 font-display text-2xl font-extrabold text-ink sm:text-3xl">{section.title}</h2>
                {section.subtitle ? <p className="mt-1 max-w-2xl text-sm text-muted">{section.subtitle}</p> : null}
              </div>
              {section.ctaLabel ? (
                <Link
                  href={section.ctaHref || "/onlineorders/order"}
                  className="rounded-xl bg-brand-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-brand-900"
                >
                  {section.ctaLabel} →
                </Link>
              ) : null}
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((p) => (
                <Link
                  key={p.id}
                  href="/onlineorders/order"
                  className="group flex flex-col justify-between rounded-2xl border border-line bg-canvas/50 p-4 transition hover:border-brand-400 hover:bg-surface hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded-md bg-brand-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-800">
                        {p.categoryName}
                      </span>
                      {p.proteinGrams ? (
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          {p.proteinGrams}g protein
                        </span>
                      ) : null}
                    </div>
                    <h3 className="mt-2.5 font-display text-base font-bold text-ink group-hover:text-brand-800">
                      {p.displayName}
                    </h3>
                    {p.description ? <p className="mt-1 line-clamp-2 text-xs text-muted">{p.description}</p> : null}
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-line/70 pt-3">
                    <span className="font-display text-base font-extrabold text-brand-900">
                      {p.variants[0] ? fmt(p.variants[0].pricePaise) : "View"}
                    </span>
                    <span className="text-xs font-bold text-brand-700 group-hover:underline">Order →</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      );
    }

    case "combos_offers":
      return (
        <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              {section.eyebrow ? <p className="text-xs font-bold uppercase tracking-wider text-amber-700">{section.eyebrow}</p> : null}
              <h2 className="mt-1 font-display text-2xl font-extrabold text-ink sm:text-3xl">{section.title}</h2>
              {section.subtitle ? <p className="mt-1 text-sm text-muted">{section.subtitle}</p> : null}
            </div>
            <div className="flex gap-2">
              {section.ctaLabel ? (
                <Link href={section.ctaHref || "/onlineorders/offers"} className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white hover:bg-amber-600">
                  {section.ctaLabel}
                </Link>
              ) : null}
              {section.secondaryCtaLabel ? (
                <Link href={section.secondaryCtaHref || "/onlineorders/rewards"} className="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-bold text-ink hover:bg-canvas">
                  {section.secondaryCtaLabel}
                </Link>
              ) : null}
            </div>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {ctx.coupons.slice(0, 2).map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-surface p-5">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                    <Ticket className="size-3" /> Promo Code
                  </span>
                  <h3 className="mt-2 font-display text-lg font-extrabold text-ink">{c.name}</h3>
                  <p className="text-xs text-muted">
                    {c.kind === "percent" ? `${c.value / 100}% off` : `${fmt(c.value)} off`}
                    {c.minOrderPaise > 0 ? ` · Min order ${fmt(c.minOrderPaise)}` : ""}
                  </p>
                </div>
                <span className="rounded-xl border border-dashed border-amber-400 bg-white px-3.5 py-2 font-mono text-sm font-extrabold text-amber-900">
                  {c.code}
                </span>
              </div>
            ))}
            {ctx.mealPassPlans.slice(0, 2).map((plan) => (
              <Link
                key={plan.id}
                href="/onlineorders/offers"
                className="flex items-center justify-between gap-4 rounded-2xl border border-brand-200 bg-gradient-to-r from-brand-50 to-surface p-5 transition hover:border-brand-400"
              >
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 px-2.5 py-0.5 text-[11px] font-bold text-brand-900">
                    {plan.badgeText || `${plan.mealsCount}-Meal Pass`}
                  </span>
                  <h3 className="mt-2 font-display text-lg font-extrabold text-ink">{plan.name}</h3>
                  {plan.savingsText ? <p className="text-xs font-semibold text-emerald-700">{plan.savingsText}</p> : null}
                </div>
                <span className="font-display text-lg font-extrabold text-brand-900">{fmt(plan.pricePaise)}</span>
              </Link>
            ))}
          </div>
        </section>
      );

    case "nutrition_stats":
      return (
        <section className="py-10" style={{ borderTop: `1px solid ${borderCol}`, borderBottom: `1px solid ${borderCol}` }}>
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            {section.eyebrow ? (
              <p className="text-xs font-bold uppercase tracking-wider" style={{ color: ctx.config.brand.accentColor }}>
                {section.eyebrow}
              </p>
            ) : null}
            <h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">{section.title}</h2>
            {section.subtitle ? <p className="mt-1 max-w-2xl text-sm" style={{ color: mutedCol }}>{section.subtitle}</p> : null}
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {section.items.map((item) => (
                <div key={item.id} className="rounded-3xl p-5 shadow-xs" style={cardStyle}>
                  <div className="flex items-center justify-between">
                    <span
                      className="grid size-10 place-items-center rounded-xl text-white"
                      style={{ backgroundColor: ctx.config.brand.primaryColor }}
                    >
                      <ItemIcon name={item.icon} />
                    </span>
                    {item.badge ? (
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                        style={{ backgroundColor: `${ctx.config.brand.accentColor}22`, color: ctx.config.brand.accentColor }}
                      >
                        {item.badge}
                      </span>
                    ) : null}
                  </div>
                  <h3 className="mt-4 font-display text-base font-extrabold">{item.title}</h3>
                  <p className="mt-1 text-sm" style={{ color: mutedCol }}>{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      );

    case "testimonials": {
      const reviews =
        ctx.recentFeedback.length > 0
          ? ctx.recentFeedback.map((f) => ({
              id: f.id,
              title: f.customerName || "Verified Customer",
              description: f.comment || "",
              badge: `${f.rating}★ Order`,
            }))
          : section.items;

      return (
        <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          {section.eyebrow ? (
            <p className="text-xs font-bold uppercase tracking-wider" style={{ color: ctx.config.brand.accentColor }}>
              {section.eyebrow}
            </p>
          ) : null}
          <h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">{section.title}</h2>
          {section.subtitle ? <p className="mt-1 text-sm" style={{ color: mutedCol }}>{section.subtitle}</p> : null}
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {reviews.slice(0, 3).map((rev) => (
              <div key={rev.id} className="rounded-3xl p-5 shadow-xs" style={cardStyle}>
                <div className="flex items-center justify-between">
                  <div className="flex gap-0.5 text-amber-400">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} className="size-4 fill-amber-400" />
                    ))}
                  </div>
                  {rev.badge ? (
                    <span className="text-[11px] font-bold" style={{ color: ctx.config.brand.accentColor }}>
                      {rev.badge}
                    </span>
                  ) : null}
                </div>
                <p className="mt-3 text-sm leading-relaxed" style={{ color: mutedCol }}>&ldquo;{rev.description}&rdquo;</p>
                <p className="mt-3 text-xs font-bold">— {rev.title}</p>
              </div>
            ))}
          </div>
        </section>
      );
    }

    case "referral_banner":
      return (
        <section className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <div
            className="flex flex-col items-start justify-between gap-6 rounded-3xl p-7 text-white shadow-xl sm:flex-row sm:items-center sm:p-9"
            style={{
              background: `linear-gradient(135deg, ${ctx.config.brand.primaryColor}, ${ctx.config.brand.accentColor})`,
            }}
          >
            <div className="max-w-xl space-y-2">
              {section.eyebrow ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-black/20 px-3 py-0.5 text-xs font-bold text-white">
                  <Share2 className="size-3.5" /> {section.eyebrow}
                </span>
              ) : null}
              <h2 className="font-display text-2xl font-extrabold sm:text-3xl">{section.title}</h2>
              {section.subtitle ? <p className="text-sm text-white/90">{section.subtitle}</p> : null}
            </div>
            {section.ctaLabel ? (
              <Link
                href={section.ctaHref || "/onlineorders/rewards"}
                className="shrink-0 rounded-full bg-white px-6 py-3.5 text-sm font-extrabold text-stone-950 shadow-md transition hover:opacity-95"
              >
                {section.ctaLabel} →
              </Link>
            ) : null}
          </div>
        </section>
      );

    case "faq":
      return (
        <section className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
          {section.eyebrow ? (
            <p className="text-xs font-bold uppercase tracking-wider" style={{ color: ctx.config.brand.accentColor }}>
              {section.eyebrow}
            </p>
          ) : null}
          <h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">{section.title}</h2>
          <div className="mt-6 space-y-3">
            {section.items.map((item) => (
              <details key={item.id} className="group rounded-2xl p-4 shadow-xs" style={cardStyle}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-display text-sm font-bold sm:text-base">
                  <span>{item.title}</span>
                  <span style={{ color: ctx.config.brand.accentColor }} className="transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2.5 text-sm leading-relaxed" style={{ color: mutedCol }}>{item.description}</p>
              </details>
            ))}
          </div>
        </section>
      );

    case "rich_text":
    case "cta_banner":
    default:
      return (
        <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
          <div className="rounded-3xl p-7 shadow-xs sm:p-10" style={cardStyle}>
            {section.eyebrow ? (
              <p className="text-xs font-bold uppercase tracking-wider" style={{ color: ctx.config.brand.accentColor }}>
                {section.eyebrow}
              </p>
            ) : null}
            <h2 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">{section.title}</h2>
            {section.subtitle ? <p className="mt-2 text-base font-medium" style={{ color: mutedCol }}>{section.subtitle}</p> : null}
            {section.body ? <p className="mt-4 whitespace-pre-line text-sm leading-relaxed" style={{ color: mutedCol }}>{section.body}</p> : null}
            {section.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={section.imageUrl} alt={section.title} className="mt-6 max-h-80 w-full rounded-2xl object-cover" style={{ border: `1px solid ${borderCol}` }} />
            ) : null}
            {(section.ctaLabel || section.secondaryCtaLabel) ? (
              <div className="mt-6 flex flex-wrap gap-3">
                {section.ctaLabel ? (
                  <Link
                    href={section.ctaHref || "/onlineorders/order"}
                    className="rounded-full px-5 py-2.5 text-sm font-bold text-white shadow-xs"
                    style={{ backgroundColor: ctx.config.brand.primaryColor }}
                  >
                    {section.ctaLabel}
                  </Link>
                ) : null}
                {section.secondaryCtaLabel ? (
                  <Link
                    href={section.secondaryCtaHref || "/onlineorders/find-us"}
                    className="rounded-full px-5 py-2.5 text-sm font-bold"
                    style={{ border: `1px solid ${borderCol}` }}
                  >
                    {section.secondaryCtaLabel}
                  </Link>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      );
  }
}
