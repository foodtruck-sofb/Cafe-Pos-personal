import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { listAuditLogs } from "@/server/audit";
import { AuditViewer } from "./audit-viewer";

export const metadata = {
  title: "Audit Logs | Food Truck Operations",
};

export default async function AuditPage() {
  const actor = await requirePermission("audit.view");
  const logs = await listAuditLogs(db, actor.businessId, { limit: 150 });

  return (
    <div className="ft-reveal space-y-6">
      <AuditViewer logs={logs} />
    </div>
  );
}
