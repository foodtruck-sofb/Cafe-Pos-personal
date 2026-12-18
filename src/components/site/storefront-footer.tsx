"use client";

import Link from "next/link";
import {
  ArrowRight,
  Award,
  Camera,
  Clock,
  ExternalLink,
  Flame,
  Home,
  Info,
  LifeBuoy,
  MapPin,
  MessageCircle,
  Phone,
  ShoppingBag,
  Tag,
  UtensilsCrossed,
} from "lucide-react";
import type { WebsiteConfig } from "@/lib/website-config";

function NavLinkIcon({ href, label }: { href: string; label: string }) {
  const low = label.toLowerCase();
  if (href === "/onlineorders" || low === "home") return <Home className="size-3.5 shrink-0 opacity-75" />;
  if (href.includes("/order") || low.includes("menu")) return <UtensilsCrossed className="size-3.5 shrink-0 opacity-75" />;
  if (href.includes("/rewards") || low.includes("reward")) return <Award className="size-3.5 shrink-0 opacity-75" />;
  if (href.includes("/offers") || low.includes("offer")) return <Tag className="size-3.5 shrink-0 opacity-75" />;
  if (href.includes("/find-us") || low.includes("find")) return <MapPin className="size-3.5 shrink-0 opacity-75" />;
  if (low.includes("about") || low.includes("story")) return <Info className="size-3.5 shrink-0 opacity-75" />;
  if (low.includes("contact") || low.includes("help")) return <LifeBuoy className="size-3.5 shrink-0 opacity-75" />;
  return <ArrowRight className="size-3 shrink-0 opacity-65" />;
}

export function StorefrontFooter({
  config,
  navLinks,
  whatsappHref,
  primaryColor,
}: {
  config: WebsiteConfig;
  navLinks: WebsiteConfig["navigation"];
  whatsappHref: string | null;
  primaryColor: string;
}) {
  const customSocial = (config.contact.customLinks ?? []).filter(
    (l) => l.group === "social" && l.label.trim() && l.url.trim(),
  );
  const customFooter = (config.contact.customLinks ?? []).filter(
    (l) => l.group === "footer" && l.label.trim() && l.url.trim(),
  );

  return (
    <footer
      className="relative overflow-hidden border-t border-white/10 text-[#F2E8D8]"
      style={{ backgroundColor: "#0A0503" }}
    >
      {/* Left warm ember radial aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 bottom-16 size-80 rounded-full opacity-20 blur-3xl"
        style={{ backgroundColor: primaryColor }}
      />

      {/* Right-edge smoky grilled kebab skewer (desktop & large tablet) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 bottom-16 hidden w-56 overflow-hidden lg:block xl:w-72"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/footer-smoke-kebab.webp"
          alt=""
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover object-right opacity-95"
        />
        <div
          className="absolute inset-0"
          style={{
            background: "linear-gradient(90deg, #0A0503 0%, rgba(10,5,3,0.45) 35%, transparent 70%)",
          }}
        />
      </div>

      {/* Bottom full-width glowing charcoal ember coal bed */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 overflow-hidden sm:h-28"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/footer-coals-bg.webp"
          alt=""
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover object-bottom"
        />
        <div
          className="absolute inset-x-0 top-0 h-10"
          style={{
            background: "linear-gradient(180deg, #0A0503 0%, transparent 100%)",
          }}
        />
      </div>

      {/* Main Content */}
      <div className="relative z-10 mx-auto max-w-6xl px-4 pt-12 pb-24 sm:px-6 sm:pb-32">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-[1.35fr_0.9fr_1fr_1.15fr] lg:gap-0 lg:divide-x lg:divide-white/10">
          {/* Col 1: Brand & Social Icons */}
          <div className="space-y-4 lg:pr-8">
            <div className="flex items-start gap-2.5">
              {config.brand.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={config.brand.logoUrl}
                  alt={config.brand.siteTitle}
                  loading="lazy"
                  decoding="async"
                  className="size-10 shrink-0 rounded-xl border border-white/15 object-cover shadow-md"
                />
              ) : (
                <div
                  className="grid size-10 shrink-0 place-items-center rounded-xl text-white shadow-md"
                  style={{ backgroundColor: primaryColor }}
                >
                  <Flame className="size-5" />
                </div>
              )}
              <div className="min-w-0">
                <p className="font-display text-xl font-extrabold italic tracking-tight text-white">
                  {config.brand.siteTitle}
                </p>
                {config.brand.tagline ? (
                  <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#F2E8D8]/65">
                    {config.brand.tagline}
                  </p>
                ) : null}
              </div>
            </div>

            {config.brand.footerTagline ? (
              <p className="max-w-xs text-xs leading-relaxed text-[#F2E8D8]/75">
                {config.brand.footerTagline}
              </p>
            ) : null}

            <div className="flex flex-wrap gap-2.5 pt-1">
              {config.contact.instagramUrl ? (
                <a
                  href={config.contact.instagramUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Instagram"
                  className="ft-btn-spring grid size-10 place-items-center rounded-xl border border-white/15 bg-white/[0.04] text-[#F2E8D8] hover:border-white/30 hover:bg-white/10"
                >
                  <Camera className="size-4" />
                </a>
              ) : null}
              {config.contact.youtubeUrl ? (
                <a
                  href={config.contact.youtubeUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="YouTube"
                  className="ft-btn-spring inline-flex h-10 min-w-10 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-2.5 text-[11px] font-bold text-[#F2E8D8] hover:border-white/30 hover:bg-white/10"
                >
                  YT
                </a>
              ) : null}
              {whatsappHref ? (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="WhatsApp"
                  className="ft-btn-spring grid size-10 place-items-center rounded-xl border border-white/15 bg-white/[0.04] text-emerald-400 hover:border-emerald-400/40 hover:bg-emerald-500/15"
                >
                  <MessageCircle className="size-4" />
                </a>
              ) : null}
              {config.contact.facebookUrl ? (
                <a
                  href={config.contact.facebookUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Facebook"
                  className="ft-btn-spring inline-flex h-10 min-w-10 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-2.5 text-[11px] font-bold text-[#F2E8D8] hover:border-white/30 hover:bg-white/10"
                >
                  FB
                </a>
              ) : null}
              {config.contact.twitterUrl ? (
                <a
                  href={config.contact.twitterUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="X / Twitter"
                  className="ft-btn-spring inline-flex h-10 min-w-10 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-2.5 text-[11px] font-bold text-[#F2E8D8] hover:border-white/30 hover:bg-white/10"
                >
                  X
                </a>
              ) : null}
              {config.contact.googleMapsUrl ? (
                <a
                  href={config.contact.googleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Location"
                  className="ft-btn-spring grid size-10 place-items-center rounded-xl border border-white/15 bg-white/[0.04] text-[#F2E8D8] hover:border-white/30 hover:bg-white/10"
                >
                  <MapPin className="size-4" />
                </a>
              ) : null}
              {customSocial.map((link) => (
                <a
                  key={link.id}
                  href={link.url}
                  target={/^https?:\/\//i.test(link.url) ? "_blank" : undefined}
                  rel={/^https?:\/\//i.test(link.url) ? "noreferrer" : undefined}
                  className="ft-btn-spring inline-flex h-10 items-center rounded-xl border border-white/15 bg-white/[0.04] px-3 text-xs font-semibold text-[#F2E8D8] hover:border-white/30 hover:bg-white/10"
                >
                  {link.label}
                </a>
              ))}
            </div>
          </div>

          {/* Col 2: Quick Links */}
          <div className="space-y-3.5 lg:px-8">
            <div>
              <p className="font-display text-base font-extrabold text-white">Quick Links</p>
              <div className="mt-1.5 h-[2.5px] w-8 rounded-full" style={{ backgroundColor: primaryColor }} />
            </div>
            <ul className="space-y-2.5 text-xs text-[#F2E8D8]/85">
              {navLinks.map((item) => (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-2.5 transition-colors hover:text-white"
                  >
                    <NavLinkIcon href={item.href} label={item.label} />
                    <span>{item.label}</span>
                  </Link>
                </li>
              ))}
              {customFooter.map((link) => (
                <li key={link.id}>
                  {/^https?:\/\//i.test(link.url) ? (
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2.5 transition-colors hover:text-white"
                    >
                      <ExternalLink className="size-3.5 shrink-0 opacity-75" />
                      <span>{link.label}</span>
                    </a>
                  ) : (
                    <Link
                      href={link.url}
                      className="inline-flex items-center gap-2.5 transition-colors hover:text-white"
                    >
                      <ArrowRight className="size-3.5 shrink-0 opacity-75" />
                      <span>{link.label}</span>
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {/* Col 3: Find Us */}
          <div className="space-y-3.5 lg:px-8">
            <div>
              <p className="font-display text-base font-extrabold text-white">Find Us</p>
              <div className="mt-1.5 h-[2.5px] w-8 rounded-full" style={{ backgroundColor: primaryColor }} />
            </div>
            <ul className="space-y-2.5 text-xs text-[#F2E8D8]/85">
              {config.contact.address ? (
                <li className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-white/80" />
                  <span>{config.contact.address}</span>
                </li>
              ) : null}
              {config.contact.operatingHours ? (
                <li className="flex items-start gap-2.5">
                  <Clock className="mt-0.5 size-4 shrink-0 text-white/80" />
                  <span>{config.contact.operatingHours}</span>
                </li>
              ) : null}
              {config.contact.phone ? (
                <li className="flex items-center gap-2.5">
                  <Phone className="size-4 shrink-0 text-white/80" />
                  <span>{config.contact.phone}</span>
                </li>
              ) : null}
              {config.contact.googleMapsUrl ? (
                <li className="pt-1.5">
                  <a
                    href={config.contact.googleMapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="ft-btn-spring inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold text-white hover:bg-white/10"
                    style={{ borderColor: `${primaryColor}99` }}
                  >
                    <MapPin className="size-3.5" style={{ color: primaryColor }} />
                    View on Google Maps ↗
                  </a>
                </li>
              ) : null}
            </ul>
          </div>

          {/* Col 4: Order Now */}
          <div className="space-y-3.5 lg:pl-8 lg:pr-12">
            <div>
              <p className="font-display text-base font-extrabold text-white">Order Now</p>
              <div className="mt-1.5 h-[2.5px] w-8 rounded-full" style={{ backgroundColor: primaryColor }} />
            </div>
            <p className="text-xs leading-relaxed text-[#F2E8D8]/80">
              Craving charcoal bites? Order now for quick pickup or delivery.
            </p>
            <div className="pt-1">
              <Link
                href="/onlineorders/order"
                className="ft-btn-spring inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-extrabold text-white shadow-lg"
                style={{ backgroundColor: primaryColor }}
              >
                <ShoppingBag className="size-4" />
                Order Online →
              </Link>
            </div>
          </div>
        </div>

        {/* Horizontal Divider + Copyright & Legal Bar (above the coal bed) */}
        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-5 text-xs text-[#F2E8D8]/70 sm:flex-row">
          <p className="text-center sm:text-left">
            {config.brand.copyrightText || `© ${new Date().getFullYear()} ${config.brand.siteTitle}. All rights reserved.`}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link href="/onlineorders/p/privacy" className="hover:text-white">
              Privacy Policy
            </Link>
            <span className="opacity-30">|</span>
            <Link href="/onlineorders/p/terms" className="hover:text-white">
              Terms &amp; Conditions
            </Link>
            <span className="opacity-30">|</span>
            <Link href="/onlineorders/offers" className="hover:text-white">
              Offers &amp; Combos
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
