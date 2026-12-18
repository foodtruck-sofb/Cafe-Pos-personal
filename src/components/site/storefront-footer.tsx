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
  MapPin,
  MessageCircle,
  Phone,
  ShoppingBag,
  Tag,
  UtensilsCrossed,
} from "lucide-react";
import type { WebsiteConfig } from "@/lib/website-config";

function NavLinkIcon({ href }: { href: string }) {
  if (href === "/onlineorders") return <Home className="size-3.5 shrink-0 opacity-75" />;
  if (href.includes("/order")) return <UtensilsCrossed className="size-3.5 shrink-0 opacity-75" />;
  if (href.includes("/rewards")) return <Award className="size-3.5 shrink-0 opacity-75" />;
  if (href.includes("/offers")) return <Tag className="size-3.5 shrink-0 opacity-75" />;
  if (href.includes("/find-us")) return <MapPin className="size-3.5 shrink-0 opacity-75" />;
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
      style={{
        background: "linear-gradient(180deg, #0D0907 0%, #140D0A 72%, #1E1009 100%)",
      }}
    >
      {/* Subtle glowing charcoal ember strip along bottom */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 overflow-hidden opacity-60"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/footer-embers.webp"
          alt=""
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover object-bottom mix-blend-screen opacity-80"
        />
        <div
          className="absolute inset-x-0 bottom-0 h-16"
          style={{
            background: `linear-gradient(to top, ${primaryColor}28, transparent)`,
          }}
        />
      </div>

      {/* Decorative grilled kebab skewer on the right edge (desktop) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-10 hidden w-64 opacity-85 lg:block"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/footer-kebab.webp"
          alt=""
          loading="lazy"
          decoding="async"
          className="w-full object-contain drop-shadow-[0_12px_28px_rgba(0,0,0,0.85)]"
        />
      </div>

      <div className="relative z-10 mx-auto max-w-6xl px-4 pt-12 pb-10 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-white/10">
          {/* Col 1: Brand & Social Icons */}
          <div className="space-y-4 lg:pr-8">
            <div className="flex items-center gap-2.5">
              {config.brand.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={config.brand.logoUrl}
                  alt={config.brand.siteTitle}
                  loading="lazy"
                  decoding="async"
                  className="size-10 rounded-xl border border-white/15 object-cover shadow-md"
                />
              ) : (
                <div
                  className="grid size-10 place-items-center rounded-xl text-white shadow-md"
                  style={{ backgroundColor: primaryColor }}
                >
                  <Flame className="size-5" />
                </div>
              )}
              <div>
                <p className="font-display text-lg font-extrabold tracking-tight text-white">
                  {config.brand.siteTitle}
                </p>
                {config.brand.tagline ? (
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#F2E8D8]/60">
                    {config.brand.tagline}
                  </p>
                ) : null}
              </div>
            </div>

            {config.brand.footerTagline ? (
              <p className="text-xs leading-relaxed text-[#F2E8D8]/70">
                {config.brand.footerTagline}
              </p>
            ) : null}

            <div className="flex flex-wrap gap-2 pt-1">
              {config.contact.instagramUrl ? (
                <a
                  href={config.contact.instagramUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Instagram"
                  className="ft-btn-spring grid size-9 place-items-center rounded-xl border border-white/15 bg-white/5 text-[#F2E8D8] hover:border-white/30 hover:bg-white/15"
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
                  className="ft-btn-spring inline-flex h-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-2.5 text-[11px] font-bold text-[#F2E8D8] hover:border-white/30 hover:bg-white/15"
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
                  className="ft-btn-spring grid size-9 place-items-center rounded-xl border border-white/15 bg-white/5 text-emerald-400 hover:border-emerald-400/40 hover:bg-emerald-500/15"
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
                  className="ft-btn-spring inline-flex h-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-2.5 text-[11px] font-bold text-[#F2E8D8] hover:border-white/30 hover:bg-white/15"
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
                  className="ft-btn-spring inline-flex h-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-2.5 text-[11px] font-bold text-[#F2E8D8] hover:border-white/30 hover:bg-white/15"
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
                  className="ft-btn-spring grid size-9 place-items-center rounded-xl border border-white/15 bg-white/5 text-[#F2E8D8] hover:border-white/30 hover:bg-white/15"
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
                  className="ft-btn-spring inline-flex h-9 items-center rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-[#F2E8D8] hover:border-white/30 hover:bg-white/15"
                >
                  {link.label}
                </a>
              ))}
            </div>
          </div>

          {/* Col 2: Quick Links */}
          <div className="space-y-3 lg:px-8">
            <div>
              <p className="font-display text-sm font-extrabold text-white">Quick Links</p>
              <div className="mt-1.5 h-0.5 w-8 rounded-full" style={{ backgroundColor: primaryColor }} />
            </div>
            <ul className="space-y-2 text-xs text-[#F2E8D8]/80">
              {navLinks.map((item) => (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-2 transition-colors hover:text-white"
                  >
                    <NavLinkIcon href={item.href} />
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
                      className="inline-flex items-center gap-2 transition-colors hover:text-white"
                    >
                      <ExternalLink className="size-3 shrink-0 opacity-70" />
                      <span>{link.label}</span>
                    </a>
                  ) : (
                    <Link
                      href={link.url}
                      className="inline-flex items-center gap-2 transition-colors hover:text-white"
                    >
                      <ArrowRight className="size-3 shrink-0 opacity-70" />
                      <span>{link.label}</span>
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {/* Col 3: Find Us */}
          <div className="space-y-3 lg:px-8">
            <div>
              <p className="font-display text-sm font-extrabold text-white">Find Us</p>
              <div className="mt-1.5 h-0.5 w-8 rounded-full" style={{ backgroundColor: primaryColor }} />
            </div>
            <ul className="space-y-2.5 text-xs text-[#F2E8D8]/80">
              {config.contact.address ? (
                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 size-3.5 shrink-0" style={{ color: primaryColor }} />
                  <span>{config.contact.address}</span>
                </li>
              ) : null}
              {config.contact.operatingHours ? (
                <li className="flex items-start gap-2">
                  <Clock className="mt-0.5 size-3.5 shrink-0" style={{ color: primaryColor }} />
                  <span>{config.contact.operatingHours}</span>
                </li>
              ) : null}
              {config.contact.phone ? (
                <li className="flex items-center gap-2">
                  <Phone className="size-3.5 shrink-0" style={{ color: primaryColor }} />
                  <span>{config.contact.phone}</span>
                </li>
              ) : null}
              {config.contact.googleMapsUrl ? (
                <li className="pt-1">
                  <a
                    href={config.contact.googleMapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="ft-btn-spring inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold text-white hover:bg-white/10"
                    style={{ borderColor: `${primaryColor}88` }}
                  >
                    <MapPin className="size-3.5" style={{ color: primaryColor }} />
                    View on Google Maps ↗
                  </a>
                </li>
              ) : null}
            </ul>
          </div>

          {/* Col 4: Order Now */}
          <div className="space-y-3 lg:pl-8">
            <div>
              <p className="font-display text-sm font-extrabold text-white">Order Now</p>
              <div className="mt-1.5 h-0.5 w-8 rounded-full" style={{ backgroundColor: primaryColor }} />
            </div>
            <p className="text-xs leading-relaxed text-[#F2E8D8]/75">
              Craving charcoal bites? Order now for quick pickup or doorstep delivery.
            </p>
            <div className="pt-1">
              <Link
                href="/onlineorders/order"
                className="ft-btn-spring inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-extrabold text-white shadow-lg"
                style={{ backgroundColor: primaryColor }}
              >
                <ShoppingBag className="size-3.5" />
                Order Online →
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Copyright & Legal Bar */}
        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-5 text-xs text-[#F2E8D8]/60 sm:flex-row">
          <p>{config.brand.copyrightText || `© ${new Date().getFullYear()} ${config.brand.siteTitle}. All rights reserved.`}</p>
          <div className="flex flex-wrap items-center gap-3">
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
