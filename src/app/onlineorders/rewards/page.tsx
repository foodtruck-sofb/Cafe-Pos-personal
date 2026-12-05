import { redirect } from "next/navigation";
import { db } from "@/server/db/client";
import { getPublicWebsiteBundle } from "@/server/services/website";
import { RewardsClient } from "./rewards-client";

export const dynamic = "force-dynamic";

export default async function RewardsPage() {
  const bundle = await getPublicWebsiteBundle(db);
  if (!bundle) redirect("/setup");

  const cfg = bundle.config.pages.rewards;

  return (
    <>
      <section className="px-4 py-12 text-center sm:px-6" style={{ borderBottom: "1px solid var(--site-border)" }}>
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">{cfg.title}</h1>
        <p className="mx-auto mt-2 max-w-2xl text-sm sm:text-base" style={{ color: "var(--site-muted)" }}>{cfg.subtitle}</p>
      </section>
      <RewardsClient
        rewardsConfig={cfg}
        businessName={bundle.settings.displayName}
        currency={bundle.settings.currency}
        locale={bundle.settings.locale}
        referralBonusPoints={bundle.config.pages.offers.referralBonusPoints}
      />
    </>
  );
}
