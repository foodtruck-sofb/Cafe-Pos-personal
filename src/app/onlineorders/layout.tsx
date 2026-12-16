import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { db } from "@/server/db/client";
import { hasAnyUser } from "@/server/services/setup";
import { getPublicWebsiteBundle } from "@/server/services/website";
import { SiteShell } from "@/components/site/site-shell";
import { buildSearchCatalog } from "@/lib/website-search";
import { OfflineScreen } from "@/components/site/offline-screen";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  try {
    const bundle = await getPublicWebsiteBundle(db);
    if (!bundle) return { title: "ASH & FLAMES" };
    const { brand, checkout } = bundle.config;
    const icon = brand.faviconUrl || "/brand/profile.png";
    return {
      title: {
        default: checkout.seoPageTitle || `${brand.siteTitle} — ${brand.tagline}`,
        template: `%s · ${brand.siteTitle}`,
      },
      description: checkout.seoMetaDescription || brand.footerTagline || brand.tagline,
      icons: { icon, apple: icon },
    };
  } catch {
    return { title: "ASH & FLAMES" };
  }
}

export default async function OnlineOrdersLayout({ children }: { children: React.ReactNode }) {
  if (!(await hasAnyUser(db))) redirect("/setup");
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
