import { redirect } from "next/navigation";
import { db } from "@/server/db/client";
import { getDevice, getDeviceOrUser } from "@/server/auth/device-context";
import { getChannelByCode, getSettings } from "@/server/services/business";
import { loadChannelMenu, publicMenu } from "@/server/services/menu";
import { getDirectUpiConfig } from "@/server/services/integrations/service";
import { KioskClient } from "./kiosk-client";

export const metadata = { title: "Order here" };

/** Customer kiosk. A paired, active kiosk device or a manager/owner preview can open it. */
export default async function KioskPage() {
  const dev = await getDevice();
  const actor = dev?.device.type === "kiosk" ? dev.actor : await getDeviceOrUser("kiosk", "devices.manage");
  if (!actor) redirect("/kiosk/pair");
  const d = dev?.device;
  const [settings, directUpi] = await Promise.all([
    getSettings(db, actor.businessId),
    getDirectUpiConfig(db, actor.businessId),
  ]);
  const channel = await getChannelByCode(db, actor.businessId, "kiosk");
  const channelId = d?.channelId ?? channel.id;
  const menu = publicMenu(await loadChannelMenu(db, actor.businessId, channelId, { locationId: d?.locationId ?? null }));
  return (
    <KioskClient
      menu={menu}
      businessName={settings.displayName}
      welcomeMessage={d?.welcomeMessage ?? `Welcome to ${settings.displayName}`}
      pickupInstructions={d?.pickupInstructions ?? "Pay at counter · Collect at window"}
      idleTimeoutSeconds={d?.idleTimeoutSeconds ?? 90}
      sendsToKitchenBeforePayment={settings.kioskSendToKitchenBeforePayment}
      directUpi={directUpi}
    />
  );
}
