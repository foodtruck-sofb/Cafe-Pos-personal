import Link from "next/link";
import { Camera, Clock, Flame, MapPin, MessageCircle, Sparkles, UtensilsCrossed, Wrench } from "lucide-react";
import type { OfflineTemplate, WebsiteConfig } from "@/lib/website-config";

function TemplateIcon({ template }: { template: OfflineTemplate }) {
  switch (template) {
    case "coming_soon":
      return <Sparkles className="size-9" />;
    case "kitchen_upgrade":
      return <Wrench className="size-9" />;
    case "sold_out_today":
      return <UtensilsCrossed className="size-9" />;
    case "something_cooking":
    default:
      return <Flame className="size-9" />;
  }
}

export function OfflineScreen({ config }: { config: WebsiteConfig }) {
  const mode = config.offlineMode;
  const whatsappHref = config.contact.whatsappNumber
    ? `https://wa.me/${config.contact.whatsappNumber.replace(/[^\d]/g, "")}`
    : null;

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-brand-950 via-brand-900 to-brand-800 px-4 py-12 text-center text-white">
      <div className="pointer-events-none absolute -top-32 size-[520px] rounded-full bg-emerald-400/10 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-32 size-[420px] rounded-full bg-amber-400/10 blur-[120px]" />

      <div className="relative z-10 w-full max-w-xl space-y-6 rounded-3xl border border-white/15 bg-white/5 p-8 shadow-2xl backdrop-blur-md sm:p-12">
        <div className="mx-auto flex size-20 items-center justify-center rounded-3xl bg-white/10 text-amber-300 ring-1 ring-white/20 shadow-lg">
          <TemplateIcon template={mode.template} />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-300">{config.brand.siteTitle}</p>
          {mode.badgeText ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3.5 py-1 text-xs font-bold text-amber-200 ring-1 ring-amber-300/30">
              {mode.badgeText}
            </span>
          ) : null}
        </div>

        <h1 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
          {mode.headline}
        </h1>

        {mode.subtitle ? (
          <p className="mx-auto max-w-md text-sm leading-relaxed text-brand-100/90 sm:text-base">
            {mode.subtitle}
          </p>
        ) : null}

        {mode.reopenTimeText ? (
          <div className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-white">
            <Clock className="size-4 text-emerald-300" />
            <span>{mode.reopenTimeText}</span>
          </div>
        ) : null}

        {mode.showSocialLinks && (whatsappHref || config.contact.instagramUrl || config.contact.googleMapsUrl) ? (
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            {whatsappHref ? (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-500"
              >
                <MessageCircle className="size-4" /> Message on WhatsApp
              </a>
            ) : null}
            {config.contact.instagramUrl ? (
              <a
                href={config.contact.instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20"
              >
                <Camera className="size-4" /> {config.contact.instagramHandle || "Instagram"}
              </a>
            ) : null}
            {config.contact.googleMapsUrl ? (
              <a
                href={config.contact.googleMapsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20"
              >
                <MapPin className="size-4" /> Find Truck
              </a>
            ) : null}
          </div>
        ) : null}

        <div className="border-t border-white/10 pt-5">
          <Link href="/login" className="text-xs font-medium text-brand-200/70 underline underline-offset-4 hover:text-white">
            Staff & Admin Portal →
          </Link>
        </div>
      </div>
    </div>
  );
}
