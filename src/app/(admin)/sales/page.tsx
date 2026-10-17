import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { PageHeader } from "@/components/ui/layout";
import { listChannels } from "@/server/services/business";
import { listSettlements } from "@/server/services/finance";
import {
  SettlementManager,
  type SettlementRow,
  type ChannelOption,
} from "./settlement-manager";

export const metadata = {
  title: "Sales & Marketplace Settlements | Food Truck Operations",
};

export default async function SalesSettlementsPage() {
  const actor = await requirePermission("settlements.manage");
  const canManage = can(actor, "settlements.manage");

  const [settlementList, channels] = await Promise.all([
    listSettlements(db, actor.businessId),
    listChannels(db, actor.businessId),
  ]);

  const settlementRows: SettlementRow[] = settlementList.map((st) => ({
    id: st.id,
    provider: st.provider,
    reference: st.reference,
    channelId: st.channelId,
    channelName: st.channelName,
    periodStart: st.periodStart,
    periodEnd: st.periodEnd,
    payoutDate: st.payoutDate,
    grossSalesPaise: st.grossSalesPaise,
    commissionPaise: st.commissionPaise,
    taxOnFeesPaise: st.taxOnFeesPaise,
    otherDeductionsPaise: st.otherDeductionsPaise,
    netPayoutPaise: st.netPayoutPaise,
    expectedNetPaise: st.expectedNetPaise,
    status: st.status,
    source: st.source,
    createdAt: st.createdAt,
  }));

  const channelOptions: ChannelOption[] = channels.map((c) => ({
    id: c.id,
    name: c.name,
  }));

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        title="Marketplace Settlements & Reconciliation"
        description="Verify weekly bank deposits from Swiggy, Zomato, and UPI payment gateways against actual POS orders."
        crumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Sales & Settlements" },
        ]}
      />

      <SettlementManager
        settlements={settlementRows}
        channels={channelOptions}
        canManage={canManage}
      />
    </div>
  );
}
