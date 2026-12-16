import Link from "next/link";
import { redirect } from "next/navigation";
import { Calendar, Clock, MapPin, MessageCircle, Navigation, Phone } from "lucide-react";
import { db } from "@/server/db/client";
import { buildGoogleMapsDirectionsUrl, buildGoogleMapsEmbedUrl } from "@/lib/website-config";
import { getPublicWebsiteBundle } from "@/server/services/website";

export const dynamic = "force-dynamic";

export default async function FindUsPage() {
  const bundle = await getPublicWebsiteBundle(db);
  if (!bundle) redirect("/setup");

  const locCfg = bundle.config.pages.locations;
  if (!locCfg.enabled) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-extrabold">Locations Page Unavailable</h1>
        <p className="mt-2 text-sm" style={{ color: "var(--site-muted)" }}>
          Check our menu or contact us directly for current pickup &amp; delivery hours.
        </p>
        <Link
          href="/onlineorders"
          className="mt-6 inline-block rounded-full px-5 py-2.5 text-sm font-bold text-white"
          style={{ backgroundColor: "var(--site-primary)" }}
        >
          Back to Home
        </Link>
      </div>
    );
  }

  const whatsappHref = bundle.config.contact.whatsappNumber
    ? `https://wa.me/${bundle.config.contact.whatsappNumber.replace(/[^\d]/g, "")}?text=${encodeURIComponent(`Hi ${bundle.config.brand.siteTitle}, I'd like to inquire about catering / an event booking.`)}`
    : null;

  const primaryLoc = bundle.locations[0] ?? null;
  const mapQuerySource =
    locCfg.mapEmbedQuery ||
    bundle.config.contact.googleMapsUrl ||
    (primaryLoc?.latitude && primaryLoc?.longitude ? `${primaryLoc.latitude},${primaryLoc.longitude}` : "");
  const fallbackAddress = primaryLoc?.address || bundle.config.contact.address || "";
  const mapEmbedUrl = locCfg.showMapEmbed !== false ? buildGoogleMapsEmbedUrl(mapQuerySource, fallbackAddress) : null;
  const directionsUrl = buildGoogleMapsDirectionsUrl(mapQuerySource, fallbackAddress);
  const hoursDisplay = locCfg.hoursLabel || bundle.settings.operatingHours;

  return (
    <>
      <section className="px-4 py-12 text-center sm:px-6" style={{ borderBottom: "1px solid var(--site-border)" }}>
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">{locCfg.title}</h1>
        <p className="mx-auto mt-2 max-w-2xl text-sm sm:text-base" style={{ color: "var(--site-muted)" }}>{locCfg.subtitle}</p>
        {hoursDisplay ? (
          <p
            className="mt-4 inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold text-white shadow-xs"
            style={{ backgroundColor: "var(--site-primary)" }}
          >
            <Clock className="size-3.5" /> {hoursDisplay}
          </p>
        ) : null}
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 space-y-12">
        {/* Interactive Google Maps Preview + Contact Quick Card */}
        {mapEmbedUrl ? (
          <div
            className="grid gap-6 overflow-hidden rounded-3xl p-4 shadow-xs sm:p-6 lg:grid-cols-12"
            style={{ backgroundColor: "var(--site-surface)", border: "1px solid var(--site-border)" }}
          >
            <div className="overflow-hidden rounded-2xl border lg:col-span-8" style={{ borderColor: "var(--site-border)" }}>
              <iframe
                title={`${bundle.config.brand.siteTitle} Location Map`}
                src={mapEmbedUrl}
                className="h-72 w-full sm:h-80"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
            <div className="flex flex-col justify-between gap-4 lg:col-span-4">
              <div className="space-y-3">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold"
                  style={{ backgroundColor: "color-mix(in srgb, var(--site-primary) 15%, transparent)", color: "var(--site-primary)" }}
                >
                  <MapPin className="size-3.5" /> Visit Us / Pickup Spot
                </span>
                <h2 className="font-display text-xl font-extrabold">{bundle.config.brand.siteTitle}</h2>
                {fallbackAddress ? (
                  <p className="text-sm leading-relaxed" style={{ color: "var(--site-muted)" }}>
                    {fallbackAddress}
                  </p>
                ) : null}
                {hoursDisplay ? (
                  <p className="flex items-center gap-2 text-xs font-semibold">
                    <Clock className="size-3.5" style={{ color: "var(--site-primary)" }} />
                    <span>{hoursDisplay}</span>
                  </p>
                ) : null}
                {bundle.config.contact.phone ? (
                  <p className="flex items-center gap-2 text-xs font-semibold">
                    <Phone className="size-3.5" style={{ color: "var(--site-primary)" }} />
                    <span>{bundle.config.contact.phone}</span>
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2.5 pt-2">
                {directionsUrl ? (
                  <a
                    href={directionsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-extrabold text-white shadow-xs"
                    style={{ backgroundColor: "var(--site-primary)" }}
                  >
                    <Navigation className="size-3.5" /> Get Directions
                  </a>
                ) : null}
                <Link
                  href="/onlineorders/order"
                  className="inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-bold"
                  style={{ border: "1px solid var(--site-border)" }}
                >
                  Order Pickup
                </Link>
              </div>
            </div>
          </div>
        ) : null}

        <div>
          <h2 className="font-display text-2xl font-extrabold">{locCfg.todaySpotlightTitle}</h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {bundle.locations.map((loc) => {
              const mapUrl =
                loc.latitude && loc.longitude
                  ? `https://www.google.com/maps/search/?api=1&query=${loc.latitude},${loc.longitude}`
                  : loc.address
                    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(loc.address)}`
                    : directionsUrl;
              return (
                <div
                  key={loc.id}
                  className="flex flex-col justify-between rounded-3xl p-6 shadow-xs"
                  style={{ backgroundColor: "var(--site-surface)", border: "1px solid var(--site-border)" }}
                >
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-500">
                      <span className="size-1.5 rounded-full bg-emerald-500" /> Active Location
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
                Check back soon for our live locations and hours, or contact us directly.
              </div>
            ) : null}
          </div>
        </div>

        {bundle.events.length > 0 ? (
          <div>
            <h2 className="font-display text-2xl font-extrabold">{locCfg.upcomingTitle}</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {bundle.events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start gap-4 rounded-2xl p-5"
                  style={{ backgroundColor: "var(--site-surface)", border: "1px solid var(--site-border)" }}
                >
                  <div
                    className="grid size-11 shrink-0 place-items-center rounded-xl text-white"
                    style={{ backgroundColor: "var(--site-primary)" }}
                  >
                    <Calendar className="size-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-extrabold">{ev.name}</h3>
                    <p className="mt-1 text-xs" style={{ color: "var(--site-muted)" }}>
                      {new Date(ev.startsAt).toLocaleString(bundle.settings.locale, { dateStyle: "medium", timeStyle: "short" })}
                    </p>
                    {ev.locationName ? (
                      <p className="mt-1 flex items-center gap-1 text-xs font-semibold" style={{ color: "var(--site-primary)" }}>
                        <MapPin className="size-3.5" /> {ev.locationName}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Theme-Adaptive Catering CTA */}
        {locCfg.showCateringBanner !== false ? (
          <div
            className="rounded-3xl p-8 shadow-sm"
            style={{
              backgroundColor: "var(--site-surface)",
              border: "1px solid var(--site-border)",
            }}
          >
            <span
              className="inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider"
              style={{ backgroundColor: "color-mix(in srgb, var(--site-primary) 15%, transparent)", color: "var(--site-primary)" }}
            >
              Events &amp; Catering
            </span>
            <h2 className="mt-3 font-display text-2xl font-extrabold">{locCfg.cateringTitle}</h2>
            <p className="mt-2 max-w-2xl text-sm" style={{ color: "var(--site-muted)" }}>{locCfg.cateringBody}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              {whatsappHref ? (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-500"
                >
                  <MessageCircle className="size-4" /> {locCfg.cateringCtaLabel}
                </a>
              ) : null}
              {bundle.config.contact.cateringEmail || bundle.config.contact.email ? (
                <a
                  href={`mailto:${bundle.config.contact.cateringEmail || bundle.config.contact.email}`}
                  className="inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-bold"
                  style={{ border: "1px solid var(--site-border)" }}
                >
                  Email Catering Team
                </a>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>
    </>
  );
}
