import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/server/db/client";
import { hasAnyUser } from "@/server/services/setup";
import { getPublicWebsiteBundle } from "@/server/services/website";
import { SiteShell } from "@/components/site/site-shell";
import { buildSearchCatalog } from "@/lib/website-search";
import { OfflineScreen } from "@/components/site/offline-screen";
import { WebOrderClient } from "./web-order-client";

export const dynamic = "force-dynamic";

export default async function OrderPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string; category?: string; q?: string }>;
}) {
  if (!(await hasAnyUser(db))) redirect("/setup");
  const bundle = await getPublicWebsiteBundle(db);
  if (!bundle) redirect("/setup");
  if (!bundle.config.offlineMode.isLive) return <OfflineScreen config={bundle.config} />;
  const sp = await searchParams;

  if (!bundle.menu || !bundle.channelId || !bundle.config.pages.order.enabled) {
    return (
      <SiteShell config={bundle.config}>
        <div className="mx-auto max-w-2xl px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-extrabold text-ink">Online Ordering Unavailable</h1>
          <p className="mt-2 text-sm text-muted">Please visit us at the truck counter or check back soon.</p>
          <Link href="/onlineorders" className="mt-6 inline-block rounded-xl bg-brand-800 px-5 py-2.5 text-sm font-bold text-white">
            Back to Home
          </Link>
        </div>
      </SiteShell>
    );
  }

  return (
    <SiteShell
      config={bundle.config}
      searchCatalog={buildSearchCatalog(bundle.menu, bundle.settings.currency, bundle.settings.locale)}
    >
      <div className="px-4 py-6 text-center" style={{ borderBottom: "1px solid var(--site-border)" }}>
        <h1 className="font-display text-2xl font-extrabold sm:text-3xl">{bundle.config.pages.order.title}</h1>
        {bundle.config.pages.order.subtitle ? (
          <p className="mt-1 text-sm" style={{ color: "var(--site-muted)" }}>{bundle.config.pages.order.subtitle}</p>
        ) : null}
      </div>
      <WebOrderClient
        menu={bundle.menu}
        channelId={bundle.channelId}
        businessName={bundle.settings.displayName}
        sendsToKitchenBeforePayment={bundle.settings.qrSendToKitchenBeforePayment}
        directUpi={bundle.directUpi}
        razorpayEnabled={bundle.razorpayEnabled}
        orderConfig={bundle.config.pages.order}
        checkoutConfig={bundle.config.checkout}
        initialReferralCode={sp.ref?.trim().toUpperCase() || ""}
        initialCategoryId={sp.category || ""}
        initialSearch={sp.q || ""}
      />
    </SiteShell>
  );
}
