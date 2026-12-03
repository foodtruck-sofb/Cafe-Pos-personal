import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { listChannels } from "@/server/services/business";
import { getComprehensiveReport } from "@/server/services/reports";
import { ReportsDashboard } from "./reports-dashboard";
import { ReportsTabs } from "./reports-tabs";

export const metadata = {
  title: "Reports & Analytics | Food Truck POS",
};

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePermission("reports.view");
  const params = await searchParams;

  const fromDate = typeof params.from === "string" ? params.from : "";
  const toDate = typeof params.to === "string" ? params.to : "";
  const channelId = typeof params.channel === "string" ? params.channel : "";

  const [reportData, channelRows] = await Promise.all([
    getComprehensiveReport(db, actor.businessId, {
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      channelId: channelId || undefined,
    }),
    listChannels(db, actor.businessId).then((rows) =>
      rows.map((r) => ({ id: r.id, name: r.name })).sort((a, b) => a.name.localeCompare(b.name)),
    ),
  ]);

  return (
    <div className="ft-reveal space-y-6">
      <ReportsTabs active="overview" />
      <ReportsDashboard
        data={reportData}
        channels={channelRows}
        currentFromDate={fromDate}
        currentToDate={toDate}
        currentChannelId={channelId}
      />
    </div>
  );
}
