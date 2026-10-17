import { db } from "@/server/db/client";
import { getSettings } from "@/server/services/business";
import { loadChannelMenu, publicMenu } from "@/server/services/menu";
import { recordQrScan, resolveQr } from "@/server/services/public-ordering";
import { QrClient } from "./qr-client";

export const metadata = { title: "Order", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function QrPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const qr = await resolveQr(db, slug);
  if (!qr || qr.qr.status !== "active") {
    return (
      <main className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <h1 className="text-2xl font-semibold">This QR code is no longer active</h1>
          <p className="mt-2 text-muted">Please order at the counter, or scan the current code on the truck.</p>
        </div>
      </main>
    );
  }
  await recordQrScan(db, qr.qr.id);
  const [settings, directUpi] = await Promise.all([
    getSettings(db, qr.qr.businessId),
    import("@/server/services/integrations/service").then((m) => m.getDirectUpiConfig(db, qr.qr.businessId)),
  ]);
  const menu = publicMenu(await loadChannelMenu(db, qr.qr.businessId, qr.qr.channelId, { locationId: qr.qr.locationId, eventId: qr.qr.eventId }));
  return <QrClient slug={slug} menu={menu} businessName={settings.displayName} sendsToKitchenBeforePayment={settings.qrSendToKitchenBeforePayment} directUpi={directUpi} />;
}
