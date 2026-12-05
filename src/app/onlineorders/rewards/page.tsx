import { redirect } from "next/navigation";
import { db } from "@/server/db/client";
import { hasAnyUser } from "@/server/services/setup";
import { getPublicWebsiteBundle } from "@/server/services/website";
import { SiteShell } from "@/components/site/site-shell";
import { OfflineScreen } from "@/components/site/offline-screen";
import { RewardsClient } from "./rewards-client";

export const dynamic = "force-dynamic";

export default async function RewardsPage() {
  if (!(await hasAnyUser(db))) redirect("/setup");
  const bundle = await getPublicWebsiteBundle(db);
  if (!bundle) redirect("/setup");
  if (!bundle.config.offlineMode.isLive) return <OfflineScreen config={bundle.config} />;

  const cfg = bundle.config.pages.rewards;

  return (
    <SiteShell config={bundle.config}>
      <section className="border-b border-line bg-surface px-4 py-12 text-center sm:px-6">
        <h1 className="font-display text-3xl font-extrabold text-ink sm:text-4xl">{cfg.title}</h1>
        <p className="mx-auto mt-2 max-w-2xl text-sm text-muted sm:text-base">{cfg.subtitle}</p>
      </section>
      <RewardsClient
        rewardsConfig={cfg}
        businessName={bundle.settings.displayName}
        currency={bundle.settings.currency}
        locale={bundle.settings.locale}
        referralBonusPoints={bundle.config.pages.offers.referralBonusPoints}
      />
    </SiteShell>
  );
}
