import { redirect } from "next/navigation";
import { and, eq, isNotNull } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { getDeviceOrUser, getDevice } from "@/server/auth/device-context";
import { getSettings, listChannels } from "@/server/services/business";
import { kitchenQueue } from "@/server/services/kitchen";
import { listAvailability } from "@/server/services/catalog";
import { KitchenBoard } from "./kitchen-board";

export const metadata = { title: "Kitchen display" };

export default async function KitchenPage() {
  const actor = await getDeviceOrUser("kds", "kitchen.operate");
  if (!actor) redirect("/login");
  const dev = await getDevice();
  const lockedStation = dev?.device.type === "kds" ? (dev.device.kdsStation ?? null) : null;
  const [settings, channels, tickets, stationRows, menu] = await Promise.all([
    getSettings(db, actor.businessId),
    listChannels(db, actor.businessId, { activeOnly: true }),
    kitchenQueue(db, actor.businessId, { station: lockedStation }),
    db
      .selectDistinct({ station: s.categories.kdsStation })
      .from(s.categories)
      .where(and(eq(s.categories.businessId, actor.businessId), isNotNull(s.categories.kdsStation))),
    listAvailability(db, actor.businessId),
  ]);
  return (
    <KitchenBoard
      initial={tickets}
      warnMinutes={settings.kdsWarnMinutes}
      criticalMinutes={settings.kdsCriticalMinutes}
      channels={channels.map((c) => ({ code: c.code, name: c.name }))}
      stations={stationRows.map((r) => r.station!).filter(Boolean).sort()}
      lockedStation={lockedStation}
      deviceName={dev?.device.type === "kds" ? dev.device.name : null}
      kitchenName={settings.displayName}
      timeZone={settings.timezone}
      locale={settings.locale}
      // Kitchen tickets print through the signed-in receipt page; paired KDS devices can't open it.
      canReprint={actor.kind === "user"}
      menu={menu}
    />
  );
}
