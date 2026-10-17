import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { listChecklistRuns, listChecklistTemplates } from "@/server/services/checklists";
import { listLocations, listTrucks } from "@/server/services/locations";
import { SafetyManager } from "./safety-manager";

export const metadata = {
  title: "Food Safety & Compliance | Food Truck Operations",
};

export default async function SafetyPage() {
  const actor = await requirePermission("checklists.operate");
  const canOperate = can(actor, "checklists.operate");
  const canManage = can(actor, "checklists.manage");

  const [templates, runs, trucks, locations] = await Promise.all([
    listChecklistTemplates(db, actor.businessId),
    listChecklistRuns(db, actor.businessId),
    listTrucks(db, actor.businessId),
    listLocations(db, actor.businessId),
  ]);

  return (
    <div className="ft-reveal space-y-6">
      <SafetyManager
        templates={templates as Parameters<typeof SafetyManager>[0]["templates"]}
        runs={runs as Parameters<typeof SafetyManager>[0]["runs"]}
        trucks={trucks}
        locations={locations}
        canOperate={canOperate}
        canManage={canManage}
      />
    </div>
  );
}
