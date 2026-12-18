import { redirect } from "next/navigation";
import { db } from "@/server/db/client";
import { getPublicWebsiteBundle } from "@/server/services/website";
import { AshFlamesStorefront } from "@/components/site/ash-flames-storefront";
import { HomeStorefront } from "@/components/site/home-storefront";
import { TasteHouseStorefront } from "@/components/site/tastehouse-storefront";
import { EmberGrillStorefront } from "@/components/site/ember-grill-storefront";
import { BurgryGoldStorefront } from "@/components/site/burgry-gold-storefront";
import { WebsiteSectionRenderer } from "@/components/site/section-renderer";
import { FestiveDealsStrip } from "@/components/site/festive-deals-strip";

export const dynamic = "force-dynamic";

export default async function OnlineOrdersHome() {
  const bundle = await getPublicWebsiteBundle(db);
  if (!bundle) redirect("/setup");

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
    <>
      <FestiveDealsStrip config={bundle.config} />
      {bundle.config.brand.layoutTemplate === "ash_flames" ? (
        <AshFlamesStorefront
          config={bundle.config}
          menu={bundle.menu}
          currency={bundle.settings.currency}
          locale={bundle.settings.locale}
          locations={bundle.locations}
          events={bundle.events}
          coupons={bundle.coupons}
          recentFeedback={bundle.recentFeedback}
        />
      ) : bundle.config.brand.layoutTemplate === "burgry_gold" ? (
        <BurgryGoldStorefront
          config={bundle.config}
          menu={bundle.menu}
          currency={bundle.settings.currency}
          locale={bundle.settings.locale}
          coupons={bundle.coupons}
          mealPassPlans={bundle.mealPassPlans}
          recentFeedback={bundle.recentFeedback}
        />
      ) : bundle.config.brand.layoutTemplate === "ember_grill" ? (
        <EmberGrillStorefront
          config={bundle.config}
          menu={bundle.menu}
          currency={bundle.settings.currency}
          locale={bundle.settings.locale}
          coupons={bundle.coupons}
          mealPassPlans={bundle.mealPassPlans}
        />
      ) : bundle.config.brand.layoutTemplate === "tastehouse" ? (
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
      {bundle.config.brand.layoutTemplate !== "ash_flames" &&
        bundle.config.homeSections
          .filter(
            (sec) =>
              sec.type !== "hero" &&
              sec.type !== "featured_categories" &&
              sec.type !== "signature_dishes" &&
              sec.type !== "menu_highlights" &&
              sec.type !== "combos_offers",
          )
          .map((sec) => (
            <WebsiteSectionRenderer key={sec.id} section={sec} ctx={ctx} />
          ))}
    </>
  );
}
