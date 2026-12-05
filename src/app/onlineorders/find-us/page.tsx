import Link from "next/link";
import { redirect } from "next/navigation";
import { Calendar, MapPin, MessageCircle, Navigation } from "lucide-react";
import { db } from "@/server/db/client";
import { hasAnyUser } from "@/server/services/setup";
import { getPublicWebsiteBundle } from "@/server/services/website";
import { SiteShell } from "@/components/site/site-shell";
import { buildSearchCatalog } from "@/lib/website-search";
import { OfflineScreen } from "@/components/site/offline-screen";

export const dynamic = "force-dynamic";

export default async function FindUsPage() {
  if (!(await hasAnyUser(db))) redirect("/setup");
  const bundle = await getPublicWebsiteBundle(db);
  if (!bundle) redirect("/setup");
  if (!bundle.config.offlineMode.isLive) return <OfflineScreen config={bundle.config} />;

  const locCfg = bundle.config.pages.locations;
  const whatsappHref = bundle.config.contact.whatsappNumber
    ? `https://wa.me/${bundle.config.contact.whatsappNumber.replace(/[^\d]/g, "")}?text=${encodeURIComponent(`Hi ${bundle.config.brand.siteTitle}, I'd like to inquire about catering / an event booking.`)}`
    : null;

  return (
    <SiteShell
      config={bundle.config}
      searchCatalog={buildSearchCatalog(bundle.menu, bundle.settings.currency, bundle.settings.locale)}
    >
      <section className="px-4 py-12 text-center sm:px-6" style={{ borderBottom: "1px solid var(--site-border)" }}>
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">{locCfg.title}</h1>
        <p className="mx-auto mt-2 max-w-2xl text-sm sm:text-base" style={{ color: "var(--site-muted)" }}>{locCfg.subtitle}</p>
        {bundle.settings.operatingHours ? (
          <p
            className="mt-3 inline-flex items-center rounded-full px-3.5 py-1 text-xs font-bold text-white"
            style={{ backgroundColor: "var(--site-primary)" }}
          >
            Hours: {bundle.settings.operatingHours}
          </p>
        ) : null}
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 space-y-12">
        <div>
          <h2 className="font-display text-2xl font-extrabold">{locCfg.todaySpotlightTitle}</h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {bundle.locations.map((loc) => {
              const mapUrl =
                loc.latitude && loc.longitude
                  ? `https://www.google.com/maps/search/?api=1&query=${loc.latitude},${loc.longitude}`
                  : loc.address
                    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(loc.address)}`
                    : bundle.config.contact.googleMapsUrl || null;
              return (
                <div
                  key={loc.id}
                  className="flex flex-col justify-between rounded-3xl p-6 shadow-xs"
                  style={{ backgroundColor: "var(--site-surface)", border: "1px solid var(--site-border)" }}
                >
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-400">
                      <span className="size-1.5 rounded-full bg-emerald-400" /> Active Pitch
                    </span>
                    <h3 className="mt-3 font-display text-lg font-extrabold">{loc.name}</h3>
                    {loc.address ? <p className="mt-1 text-sm" style={{ color: "var(--site-muted)" }}>{loc.address}</p> : null}
                    {loc.notes ? <p className="mt-2 text-xs" style={{ color: "var(--site-muted)" }}>{loc.notes}</p> : null}
                  </div>
                  <div className="mt-5 flex flex-wrap gap-2 pt-4" style={{ borderTop: "1px solid var(--site-border)" }}>
                    <Link
                      href="/onlineorders/order"
                      className="rounded-full px-4 py-2 text-xs font-bold text-white"
                      style={{ backgroundColor: "var(--site-primary)" }}
                    >
                      Order Pickup
                    </Link>
                    {mapUrl ? (
                      <a
                        href={mapUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full px-4 py-2 text-xs font-bold"
                        style={{ border: "1px solid var(--site-border)" }}
                      >
                        <Navigation className="size-3.5" /> Directions
                      </a>
                    ) : null}
                  </div>
                </div>
              );
            })}
            {bundle.locations.length === 0 ? (
              <div
                className="rounded-2xl p-6 text-sm sm:col-span-3"
                style={{ backgroundColor: "var(--site-surface)", border: "1px dashed var(--site-border)", color: "var(--site-muted)" }}
              >
                No active truck pitches configured yet. Check back soon or contact us directly.
              </div>
            ) : null}
          </div>
        </div>

        {bundle.events.length > 0 ? (
          <div>
            <h2 className="font-display text-2xl font-extrabold text-ink">{locCfg.upcomingTitle}</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {bundle.events.map((ev) => (
                <div key={ev.id} className="flex items-start gap-4 rounded-2xl border border-amber-200 bg-amber-50/40 p-5">
                  <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-amber-500 text-white">
                    <Calendar className="size-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-extrabold text-ink">{ev.name}</h3>
                    <p className="mt-1 text-xs text-muted">
                      {new Date(ev.startsAt).toLocaleString(bundle.settings.locale, { dateStyle: "medium", timeStyle: "short" })}
                    </p>
                    {ev.locationName ? (
                      <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-brand-800">
                        <MapPin className="size-3.5" /> {ev.locationName}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Catering CTA */}
        <div className="rounded-3xl border border-brand-200 bg-gradient-to-r from-brand-900 to-brand-800 p-8 text-white shadow-lg">
          <h2 className="font-display text-2xl font-extrabold">{locCfg.cateringTitle}</h2>
          <p className="mt-2 max-w-2xl text-sm text-brand-100">{locCfg.cateringBody}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            {whatsappHref ? (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-400"
              >
                <MessageCircle className="size-4" /> {locCfg.cateringCtaLabel}
              </a>
            ) : null}
            {bundle.config.contact.cateringEmail || bundle.config.contact.email ? (
              <a
                href={`mailto:${bundle.config.contact.cateringEmail || bundle.config.contact.email}`}
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-bold text-white hover:bg-white/20"
              >
                Email Catering Team
              </a>
            ) : null}
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
