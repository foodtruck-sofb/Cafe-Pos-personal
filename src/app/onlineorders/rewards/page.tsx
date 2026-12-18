import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/server/db/client";
import { getPublicWebsiteBundle } from "@/server/services/website";
import { resolveCartDrawerTheme } from "@/lib/website-config";
import { RewardsClient } from "./rewards-client";

export const dynamic = "force-dynamic";

export default async function RewardsPage() {
  const bundle = await getPublicWebsiteBundle(db);
  if (!bundle) redirect("/setup");

  const cfg = bundle.config.pages.rewards;
  const drawerTheme = resolveCartDrawerTheme(bundle.config);
  if (!cfg.enabled) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-extrabold">Rewards Page Unavailable</h1>
        <p className="mt-2 text-sm" style={{ color: "var(--site-muted)" }}>
          Browse our live menu to place an order.
        </p>
        <Link
          href="/onlineorders/order"
          className="mt-6 inline-block rounded-full px-5 py-2.5 text-sm font-bold text-white"
          style={{ backgroundColor: "var(--site-primary)" }}
        >
          Explore Menu
        </Link>
      </div>
    );
  }

  return (
    <>
      <section className="px-4 py-8 text-center sm:px-6" style={{ borderBottom: "1px solid var(--site-border)" }}>
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">My Account &amp; Rewards</h1>
        <p className="mx-auto mt-2 max-w-2xl text-sm sm:text-base" style={{ color: "var(--site-muted)" }}>
          View your orders &amp; receipts, loyalty points, punch card rewards, special days, and account settings.
        </p>
      </section>
      <RewardsClient
        rewardsConfig={cfg}
        businessName={bundle.settings.displayName}
        currency={bundle.settings.currency}
        locale={bundle.settings.locale}
        referralBonusPoints={bundle.config.pages.offers.referralBonusPoints}
        themePrimary={drawerTheme.primary}
        themeIsLight={drawerTheme.isLight}
      />
    </>
  );
}
