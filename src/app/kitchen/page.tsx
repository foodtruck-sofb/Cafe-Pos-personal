import { redirect } from "next/navigation";
import { db } from "@/server/db/client";
import { getDeviceOrUser, getDevice } from "@/server/auth/device-context";
import { getSettings, listChannels } from "@/server/services/business";
import { kitchenQueue } from "@/server/services/kitchen";
import { KitchenBoard } from "./kitchen-board";

export const metadata = { title: "Kitchen display" };

export default async function KitchenPage() {
  const actor = await getDeviceOrUser("kds", "kitchen.operate");
  if (!actor) redirect("/login");
  const dev = await getDevice();
  const [settings, channels, tickets] = await Promise.all([
    getSettings(db, actor.businessId),
    listChannels(db, actor.businessId, { activeOnly: true }),
    kitchenQueue(db, actor.businessId, { station: dev?.device.kdsStation ?? null }),
  ]);
  return (
    <KitchenBoard
      initial={tickets}
      warnMinutes={settings.kdsWarnMinutes}
      criticalMinutes={settings.kdsCriticalMinutes}
      channels={channels.map((c) => ({ code: c.code, name: c.name }))}
      lockedStation={dev?.device.kdsStation ?? null}
      deviceName={dev?.device.name ?? null}
    />
  );
}
