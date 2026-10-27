import { redirect } from "next/navigation";
import { db } from "@/server/db/client";
import { resolveKioskContext } from "@/server/kiosk-context";
import { getSettings } from "@/server/services/business";
import { loadChannelMenu, publicMenu } from "@/server/services/menu";
import { getDirectUpiConfig } from "@/server/services/integrations/service";
import { kioskRuntime } from "@/server/services/kiosk/config";
import { KioskApp } from "@/components/kiosk/app/kiosk-app";

export const metadata = { title: "Order here" };

/**
 * Customer kiosk. A paired, active kiosk device sees published Kiosk Studio content; a signed-in manager or
 * Kiosk Studio editor gets a preview (`?preview=draft` shows the unpublished draft and never places orders).
 */
export default async function KioskPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const param = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : null);
  const ctx = await resolveKioskContext({ wantDraft: param("preview") === "draft" });
  if (!ctx) redirect("/kiosk/pair");
  const d = ctx.device;
  const [settings, directUpi, menu, runtime] = await Promise.all([
    getSettings(db, ctx.businessId),
    getDirectUpiConfig(db, ctx.businessId),
    loadChannelMenu(db, ctx.businessId, ctx.channelId, { locationId: ctx.locationId }).then(publicMenu),
    kioskRuntime(db, ctx.businessId, ctx.channelId, { draft: ctx.draft }),
  ]);
  return (
    <KioskApp
      menu={menu}
      runtime={runtime}
      businessName={settings.displayName}
      pickupInstructions={d?.pickupInstructions ?? null}
      payAtCounter={d ? d.paymentMethods.includes("pay_at_counter") : true}
      directUpi={directUpi}
      preview={!d}
      previewScreen={d ? null : param("screen")}
      previewLanguage={param("lang")}
    />
  );
}
