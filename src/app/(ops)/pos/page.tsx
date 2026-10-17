import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { getSettings, getChannelByCode } from "@/server/services/business";
import { loadChannelMenu } from "@/server/services/menu";
import { openCashSessionId } from "@/server/services/payments";
import { getDirectUpiConfig } from "@/server/services/integrations/service";
import { PosApp } from "@/components/pos/pos-app";

export const metadata = { title: "POS" };

export default async function PosPage() {
  const actor = await requirePermission("pos.operate");
  const settings = await getSettings(db, actor.businessId);
  const pos = await getChannelByCode(db, actor.businessId, "pos");
  const [menu, channels, cashSession, directUpi] = await Promise.all([
    loadChannelMenu(db, actor.businessId, pos.id),
    db
      .select({ id: s.salesChannels.id, name: s.salesChannels.name, code: s.salesChannels.code, kind: s.salesChannels.kind })
      .from(s.salesChannels)
      .where(and(eq(s.salesChannels.businessId, actor.businessId), eq(s.salesChannels.isActive, true), inArray(s.salesChannels.kind, ["direct", "marketplace", "catering"])))
      .orderBy(s.salesChannels.sortOrder),
    openCashSessionId(db, actor.businessId),
    getDirectUpiConfig(db, actor.businessId),
  ]);
  // Kiosk and QR channels are customer-driven; staff POS sells on POS, catering and (manual entry) marketplaces.
  const posChannels = channels.filter((c) => c.code !== "kiosk" && c.code !== "qr");
  return (
    <PosApp
      initialMenu={menu}
      channels={posChannels}
      paymentMethods={settings.enabledPaymentMethods}
      cashSessionOpen={!!cashSession}
      userName={actor.name}
      directUpi={directUpi}
    />
  );
}
