"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Award, Camera, Home, MapPin, Menu, MessageCircle, Phone, ShoppingBag, Tag, Utensils, UtensilsCrossed, X } from "lucide-react";
import type { WebsiteConfig } from "@/lib/website-config";
import { cn } from "@/lib/cn";

export function SiteShell({
  config,
  children,
}: {
  config: WebsiteConfig;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = [
    ...config.navigation.filter((n) => n.enabled),
    ...config.customPages
      .filter((p) => p.isPublished && p.showInNav)
      .map((p) => ({ id: p.id, label: p.title, href: `/onlineorders/p/${p.slug}`, enabled: true })),
  ];

  const whatsappHref = config.contact.whatsappNumber
    ? `https://wa.me/${config.contact.whatsappNumber.replace(/[^\d]/g, "")}`
    : null;

  return (
    <div
      className="flex min-h-dvh flex-col"
      style={
        {
          backgroundColor: config.brand.backgroundColor,
          color: config.brand.textColor,
          "--site-primary": config.brand.primaryColor,
          "--site-accent": config.brand.accentColor,
          "--site-bg": config.brand.backgroundColor,
          "--site-surface": config.brand.surfaceColor,
          "--site-text": config.brand.textColor,
        } as React.CSSProperties
      }
    >
      {/* Announcement Bar */}
      {config.announcementBar.enabled && config.announcementBar.text ? (
        <div
          className="px-4 py-2 text-center text-xs font-semibold text-white"
          style={{ backgroundColor: config.brand.primaryColor }}
        >
          <span>{config.announcementBar.text}</span>
          {config.announcementBar.ctaLabel && config.announcementBar.ctaHref ? (
            <Link
              href={config.announcementBar.ctaHref}
              className="ml-2 inline-flex items-center rounded-full bg-white/15 px-2.5 py-0.5 font-bold text-white underline-offset-2 hover:bg-white/25"
            >
              {config.announcementBar.ctaLabel} →
            </Link>
          ) : null}
        </div>
      ) : null}

      {/* Sticky Header */}
      <header
        className="sticky top-0 z-40 border-b border-line/80 backdrop-blur-md"
        style={{ backgroundColor: `${config.brand.surfaceColor}e8` }}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/onlineorders" className="flex items-center gap-2.5 min-w-0">
            {config.brand.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={config.brand.logoUrl} alt={config.brand.siteTitle} className="size-9 rounded-xl object-cover border border-line" />
            ) : (
              <span
                className="grid size-9 shrink-0 place-items-center rounded-xl text-white shadow-xs"
                style={{ backgroundColor: config.brand.primaryColor }}
              >
                <Utensils className="size-4" />
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate font-display text-base font-extrabold tracking-tight text-ink">
                {config.brand.siteTitle}
              </p>
              <p className="hidden truncate text-[11px] text-muted sm:block">{config.brand.tagline}</p>
            </div>
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
            {navLinks.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={cn(
                    "rounded-xl px-3 py-2 text-sm font-semibold transition-colors",
                    active ? "bg-brand-50 text-brand-900" : "text-ink-secondary hover:bg-canvas hover:text-ink",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/onlineorders/order"
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-95 sm:text-sm"
              style={{ backgroundColor: config.brand.accentColor }}
            >
              <ShoppingBag className="size-4" />
              <span>Order Now</span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle menu"
              className="grid size-9 place-items-center rounded-xl border border-line bg-surface text-ink md:hidden"
            >
              {mobileOpen ? <X className="size-4" /> : <Menu className="size-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileOpen ? (
          <nav className="border-t border-line bg-surface px-4 py-3 md:hidden" aria-label="Mobile navigation">
            <div className="flex flex-col gap-1">
              {navLinks.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "rounded-xl px-3 py-2.5 text-sm font-semibold",
                    pathname === item.href ? "bg-brand-50 text-brand-900" : "text-ink hover:bg-canvas",
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </nav>
        ) : null}
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-20 md:pb-0">{children}</main>

      {/* Mobile Bottom Navigation Bar (App-style) */}
      <nav
        aria-label="Bottom navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-surface/95 px-2 py-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom,0px))] shadow-lg backdrop-blur-md md:hidden"
      >
        {[
          { href: "/onlineorders", label: "Home", icon: Home },
          { href: "/onlineorders/order", label: "Menu", icon: UtensilsCrossed },
          { href: "/onlineorders/offers", label: "Offers", icon: Tag },
          { href: "/onlineorders/find-us", label: "Find Us", icon: MapPin },
          { href: "/onlineorders/rewards", label: "Rewards", icon: Award },
        ].map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[10px] font-bold transition",
                active ? "text-brand-800" : "text-muted",
              )}
              style={active ? { color: config.brand.accentColor } : undefined}
            >
              <Icon className="size-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      <footer className="border-t border-line bg-brand-950 text-brand-100">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-4">
          <div className="md:col-span-2 space-y-3">
            <p className="font-display text-lg font-extrabold text-white">{config.brand.siteTitle}</p>
            <p className="max-w-md text-sm text-brand-200/80">{config.brand.footerTagline || config.brand.tagline}</p>
            <div className="flex flex-wrap gap-2 pt-2">
              {whatsappHref ? (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  <MessageCircle className="size-3.5" /> WhatsApp
                </a>
              ) : null}
              {config.contact.instagramUrl ? (
                <a
                  href={config.contact.instagramUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <Camera className="size-3.5" /> {config.contact.instagramHandle || "Instagram"}
                </a>
              ) : null}
              {config.contact.googleMapsUrl ? (
                <a
                  href={config.contact.googleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <MapPin className="size-3.5" /> Directions
                </a>
              ) : null}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-brand-300">Explore</p>
            <ul className="space-y-1.5 text-sm">
              {navLinks.map((item) => (
                <li key={item.id}>
                  <Link href={item.href} className="text-brand-200 hover:text-white">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-brand-300">Visit &amp; Contact</p>
            <ul className="space-y-1.5 text-sm text-brand-200">
              {config.contact.phone ? (
                <li className="flex items-center gap-1.5">
                  <Phone className="size-3.5 shrink-0" /> {config.contact.phone}
                </li>
              ) : null}
              {config.contact.address ? (
                <li className="flex items-start gap-1.5">
                  <MapPin className="mt-0.5 size-3.5 shrink-0" /> <span>{config.contact.address}</span>
                </li>
              ) : null}
              <li className="pt-2">
                <Link href="/onlineorders/order" className="text-xs font-semibold text-brand-200 underline underline-offset-4 hover:text-white">
                  Order Pickup Online →
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10 px-4 py-4 text-center text-xs text-brand-300/70">
          {config.brand.copyrightText}
        </div>
      </footer>
    </div>
  );
}
