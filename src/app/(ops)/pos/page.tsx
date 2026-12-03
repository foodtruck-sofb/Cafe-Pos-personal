import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { getSettings, getChannelByCode } from "@/server/services/business";
import { loadChannelMenu } from "@/server/services/menu";
import { openCashSessionId } from "@/server/services/payments";
import { getDirectUpiConfig } from "@/server/services/integrations/service";
import { customersServed, periodMetrics } from "@/server/services/metrics";
import { addDays, businessDay } from "@/lib/time";
import { PosApp } from "@/components/pos/pos-app";
import type { PosKpis } from "@/components/pos/pos-kpis";
import type { UserActor } from "@/server/actor";

/** Today vs yesterday, from the shared metrics service. Only for staff allowed to see sales figures. */
async function todayKpis(actor: UserActor, timeZone: string, laborCostSource: "expenses" | "attendance"): Promise<PosKpis | null> {
  const allowed = actor.isOwner || actor.permissions.has("dashboard.view") || actor.permissions.has("reports.view");
  if (!allowed) return null;
  const today = businessDay(new Date(), timeZone);
  const yesterday = addDays(today, -1);
  const day = (d: string) => ({ from: d, to: d });
  const [cur, prev, custNow, custPrev] = await Promise.all([
    periodMetrics(db, actor.businessId, { range: day(today), timeZone, laborCostSource }),
    periodMetrics(db, actor.businessId, { range: day(yesterday), timeZone, laborCostSource }),
    customersServed(db, actor.businessId, { range: day(today) }),
    customersServed(db, actor.businessId, { range: day(yesterday) }),
  ]);
  return {
    netSales: [cur.netSalesPaise, prev.netSalesPaise],
    orders: [cur.orders, prev.orders],
    customers: [custNow, custPrev],
    aov: [cur.aovPaise, prev.aovPaise],
  };
}

export const metadata = { title: "POS" };

export default async function PosPage() {
  const actor = await requirePermission("pos.operate");
  const [settings, pos] = await Promise.all([
    getSettings(db, actor.businessId),
    getChannelByCode(db, actor.businessId, "pos"),
  ]);
  const [menu, channels, cashSession, directUpi, kpis] = await Promise.all([
    loadChannelMenu(db, actor.businessId, pos.id),
    db
      .select({ id: s.salesChannels.id, name: s.salesChannels.name, code: s.salesChannels.code, kind: s.salesChannels.kind })
      .from(s.salesChannels)
      .where(and(eq(s.salesChannels.businessId, actor.businessId), eq(s.salesChannels.isActive, true), inArray(s.salesChannels.kind, ["direct", "marketplace", "catering"])))
      .orderBy(s.salesChannels.sortOrder),
    openCashSessionId(db, actor.businessId),
    getDirectUpiConfig(db, actor.businessId),
    todayKpis(actor, settings.timezone, settings.laborCostSource),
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
      kpis={kpis}
      permissions={actor.isOwner ? null : [...actor.permissions]}
    />
  );
}
