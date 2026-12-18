import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import { db } from "@/server/db/client";
import { getPublicWebsiteBundle } from "@/server/services/website";
import { SiteShell } from "@/components/site/site-shell";
import { buildSearchCatalog } from "@/lib/website-search";
import { OfflineScreen } from "@/components/site/offline-screen";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  try {
    const bundle = await getPublicWebsiteBundle(db);
    if (!bundle) {
      return {
        title: "ASH & FLAMES",
        manifest: "/onlineorders/manifest.webmanifest",
        appleWebApp: { capable: true, title: "ASH & FLAMES", statusBarStyle: "black-translucent" },
      };
    }
    const { brand, checkout } = bundle.config;
    const icon = brand.faviconUrl || "/pwa-icons/icon-192.png";
    return {
      title: {
        default: checkout.seoPageTitle || `${brand.siteTitle} — ${brand.tagline}`,
        template: `%s · ${brand.siteTitle}`,
      },
      description: checkout.seoMetaDescription || brand.footerTagline || brand.tagline,
      manifest: "/onlineorders/manifest.webmanifest",
      applicationName: brand.siteTitle,
      appleWebApp: {
        capable: true,
        title: brand.siteTitle,
        statusBarStyle: "black-translucent",
      },
      icons: {
        icon,
        apple: "/pwa-icons/apple-touch-icon.png",
      },
    };
  } catch {
    return {
      title: "ASH & FLAMES",
      manifest: "/onlineorders/manifest.webmanifest",
    };
  }
}

export async function generateViewport(): Promise<Viewport> {
  try {
    const bundle = await getPublicWebsiteBundle(db);
    return {
      themeColor: bundle?.config.brand.primaryColor || "#F36A18",
      width: "device-width",
      initialScale: 1,
      viewportFit: "cover",
    };
  } catch {
    return {
      themeColor: "#F36A18",
      width: "device-width",
      initialScale: 1,
      viewportFit: "cover",
    };
  }
}

export default async function OnlineOrdersLayout({ children }: { children: React.ReactNode }) {
  const bundle = await getPublicWebsiteBundle(db);
  if (!bundle) redirect("/setup");
  if (!bundle.config.offlineMode.isLive) return <OfflineScreen config={bundle.config} />;

  return (
    <SiteShell
      config={bundle.config}
      searchCatalog={buildSearchCatalog(bundle.menu, bundle.settings.currency, bundle.settings.locale)}
      channelId={bundle.channelId ?? undefined}
      businessName={bundle.settings.displayName}
      directUpi={bundle.directUpi}
      razorpayEnabled={bundle.razorpayEnabled}
      youpiEnabled={bundle.youpiEnabled}
    >
      {children}
    </SiteShell>
  );
}
