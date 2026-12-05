import { redirect } from "next/navigation";
import { db } from "@/server/db/client";
import { hasAnyUser } from "@/server/services/setup";
import { getPublicWebsiteBundle } from "@/server/services/website";
import { SiteShell } from "@/components/site/site-shell";
import { buildSearchCatalog } from "@/lib/website-search";
import { OfflineScreen } from "@/components/site/offline-screen";
import { HomeStorefront } from "@/components/site/home-storefront";
import { TasteHouseStorefront } from "@/components/site/tastehouse-storefront";
import { WebsiteSectionRenderer } from "@/components/site/section-renderer";

export const dynamic = "force-dynamic";

export default async function OnlineOrdersHome() {
  if (!(await hasAnyUser(db))) redirect("/setup");
  const bundle = await getPublicWebsiteBundle(db);
  if (!bundle) redirect("/setup");
  if (!bundle.config.offlineMode.isLive) return <OfflineScreen config={bundle.config} />;

  const ctx = {
    config: bundle.config,
    menu: bundle.menu,
    currency: bundle.settings.currency,
    locale: bundle.settings.locale,
    locations: bundle.locations,
    events: bundle.events,
    coupons: bundle.coupons,
    mealPassPlans: bundle.mealPassPlans,
    recentFeedback: bundle.recentFeedback,
  };

  return (
    <SiteShell
      config={bundle.config}
      searchCatalog={buildSearchCatalog(bundle.menu, bundle.settings.currency, bundle.settings.locale)}
    >
      {bundle.config.brand.layoutTemplate === "tastehouse" ? (
        <TasteHouseStorefront
          config={bundle.config}
          menu={bundle.menu}
          currency={bundle.settings.currency}
          locale={bundle.settings.locale}
          coupons={bundle.coupons}
          mealPassPlans={bundle.mealPassPlans}
        />
      ) : (
        <HomeStorefront
          config={bundle.config}
          menu={bundle.menu}
          currency={bundle.settings.currency}
          locale={bundle.settings.locale}
          coupons={bundle.coupons}
        />
      )}
      {bundle.config.homeSections
        .filter((sec) => sec.type !== "hero" && sec.type !== "menu_highlights" && sec.type !== "combos_offers")
        .map((sec) => (
          <WebsiteSectionRenderer key={sec.id} section={sec} ctx={ctx} />
        ))}
    </SiteShell>
  );
}
