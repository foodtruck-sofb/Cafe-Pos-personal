import { redirect } from "next/navigation";
import { db } from "@/server/db/client";
import { getDevice } from "@/server/auth/device-context";
import { getChannelByCode, getSettings } from "@/server/services/business";
import { loadChannelMenu, publicMenu } from "@/server/services/menu";
import { getDirectUpiConfig } from "@/server/services/integrations/service";
import { KioskClient } from "./kiosk-client";

export const metadata = { title: "Order here" };

/** Customer kiosk. Only a paired, active kiosk device can open it — no admin access from here. */
export default async function KioskPage() {
  const dev = await getDevice();
  if (!dev || dev.device.type !== "kiosk") redirect("/kiosk/pair");
  const d = dev.device;
  const [settings, directUpi] = await Promise.all([
    getSettings(db, d.businessId),
    getDirectUpiConfig(db, d.businessId),
  ]);
  const channelId = d.channelId ?? (await getChannelByCode(db, d.businessId, "kiosk")).id;
  const menu = publicMenu(await loadChannelMenu(db, d.businessId, channelId, { locationId: d.locationId }));
  return (
    <KioskClient
      menu={menu}
      businessName={settings.displayName}
      welcomeMessage={d.welcomeMessage}
      pickupInstructions={d.pickupInstructions}
      idleTimeoutSeconds={d.idleTimeoutSeconds}
      sendsToKitchenBeforePayment={settings.kioskSendToKitchenBeforePayment}
      directUpi={directUpi}
    />
  );
}
