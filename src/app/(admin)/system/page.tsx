import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { PageHeader } from "@/components/ui/layout";
import { getSystemHealth } from "@/server/services/system-health";
import { SystemDashboard } from "./system-dashboard";

export const metadata = {
  title: "System Health & Diagnostics | Food Truck POS",
};

export default async function SystemPage() {
  const actor = await requirePermission("system.view");
  const healthData = await getSystemHealth(db, actor.businessId);

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        title="System Health & Diagnostics"
        description="Real-time telemetry for database engine, server memory, background queues, and system record counts."
      />

      <SystemDashboard data={healthData} />
    </div>
  );
}
