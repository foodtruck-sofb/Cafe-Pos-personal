import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { getSettings } from "@/server/services/business";
import { qrDataUrl, qrUrl } from "@/server/services/qr";
import { formatters } from "@/lib/format";
import { businessDay } from "@/lib/time";
import { Notice, PageHeader, TabNav } from "@/components/ui/layout";
import { DeviceManager } from "./device-manager";
import { QrManager } from "./qr-manager";

export const metadata = { title: "Devices & Printers" };

export default async function DevicesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const actor = await requirePermission("devices.manage");
  const tab = (await searchParams).tab ?? "devices";
  const settings = await getSettings(db, actor.businessId);
  const f = formatters(settings);
  const [devices, trucks, locations, channels, qrs] = await Promise.all([
    db.select().from(s.devices).where(eq(s.devices.businessId, actor.businessId)).orderBy(s.devices.type, s.devices.name),
    db.select({ id: s.trucks.id, name: s.trucks.name }).from(s.trucks).where(eq(s.trucks.businessId, actor.businessId)),
    db.select({ id: s.locations.id, name: s.locations.name }).from(s.locations).where(and(eq(s.locations.businessId, actor.businessId), eq(s.locations.isActive, true))),
    db.select({ id: s.salesChannels.id, name: s.salesChannels.name }).from(s.salesChannels).where(and(eq(s.salesChannels.businessId, actor.businessId), eq(s.salesChannels.kind, "direct"))),
    tab === "qr"
      ? db
          .select({ q: s.qrCodes, location: s.locations.name, orders: sql<number>`(select count(*) from orders o where o.qr_code_id = ${s.qrCodes.id})` })
          .from(s.qrCodes)
          .leftJoin(s.locations, eq(s.locations.id, s.qrCodes.locationId))
          .where(eq(s.qrCodes.businessId, actor.businessId))
          .orderBy(desc(s.qrCodes.createdAt))
      : Promise.resolve([]),
  ]);
  const today = businessDay(new Date(), settings.timezone);
  const kioskStats = await db
    .select({ deviceId: s.orders.deviceId, n: sql<number>`count(*)`, total: sql<string>`coalesce(sum(${s.orders.totalPaise}),0)` })
    .from(s.orders)
    .where(and(eq(s.orders.businessId, actor.businessId), eq(s.orders.businessDay, today), sql`${s.orders.status} <> 'cancelled'`, sql`${s.orders.deviceId} is not null`))
    .groupBy(s.orders.deviceId);

  const rows = devices.map((d) => {
    const st = kioskStats.find((k) => k.deviceId === d.id);
    return {
      id: d.id,
      name: d.name,
      type: d.type,
      status: d.status,
      truckId: d.truckId,
      locationId: d.locationId,
      channelId: d.channelId,
      idleTimeoutSeconds: d.idleTimeoutSeconds,
      maxItemsPerOrder: d.maxItemsPerOrder,
      pickupInstructions: d.pickupInstructions,
      welcomeMessage: d.welcomeMessage,
      largeText: d.largeText,
      highContrast: d.highContrast,
      kdsStation: d.kdsStation,
      printerConnection: d.printerConnection,
      printerAddress: d.printerAddress,
      paperWidthMm: d.paperWidthMm,
      lastSeen: d.lastSeenAt ? f.dateTime(d.lastSeenAt) : null,
      lastError: d.lastError ? `${d.lastError} (${f.dateTime(d.lastErrorAt)})` : null,
      ordersToday: Number(st?.n ?? 0),
      salesToday: f.money(Number(st?.total ?? 0)),
    };
  });
  const qrRows = await Promise.all(
    qrs.map(async (r) => ({
      id: r.q.id,
      label: r.q.label,
      purpose: r.q.purpose,
      status: r.q.status,
      url: qrUrl(r.q.slug),
      image: r.q.status === "active" ? await qrDataUrl(r.q.slug) : null,
      scans: r.q.scans,
      orders: Number(r.orders),
      location: r.location,
      createdAt: r.q.createdAt.toISOString(),
    })),
  );

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader title="Devices & Printers" description="Kiosks, kitchen displays, receipt printers and QR ordering codes. Devices use revocable credentials; admin screens are never reachable from a kiosk." />
      <TabNav
        tabs={[
          { href: "/devices", label: "All devices", active: tab === "devices" },
          { href: "/devices?tab=kiosks", label: "Kiosks", active: tab === "kiosks" },
          { href: "/devices?tab=kds", label: "Kitchen displays", active: tab === "kds" },
          { href: "/devices?tab=printers", label: "Printers", active: tab === "printers" },
          { href: "/devices?tab=qr", label: "QR ordering", active: tab === "qr" },
        ]}
      />
      {tab === "qr" ? (
        <>
          {!process.env.APP_URL ? (
            <div className="mb-4 ft-fade-in">
              <Notice tone="amber" title="APP_URL is not set">
                QR codes currently point to http://localhost:3000, which phones can&apos;t reach. Set APP_URL to your public address before printing codes.
              </Notice>
            </div>
          ) : null}
          <QrManager codes={qrRows} locations={locations} trucks={trucks} />
        </>
      ) : (
        <>
          {tab === "printers" ? (
            <div className="mb-4 ft-fade-in">
              <Notice tone="blue" title="How printing works">
                Receipts and kitchen tickets open as print-ready pages (58/80 mm) and use the browser print dialog, which works with any installed receipt printer.
                Direct ESC/POS control and cash-drawer kick require a local print bridge app on the POS device — browsers can&apos;t control USB/network printers on their own.
              </Notice>
            </div>
          ) : null}
          <DeviceManager
            devices={rows}
            filterType={tab === "kiosks" ? "kiosk" : tab === "kds" ? "kds" : tab === "printers" ? "printer" : undefined}
            trucks={trucks}
            locations={locations}
            channels={channels}
          />
        </>
      )}
    </div>
  );
}
