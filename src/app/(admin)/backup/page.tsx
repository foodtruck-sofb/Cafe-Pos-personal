import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { PageHeader } from "@/components/ui/layout";
import { listBackupRuns } from "@/server/services/backup";
import { BackupManager } from "./backup-manager";

export const metadata = {
  title: "Backup & Recovery | Food Truck POS",
};

export default async function BackupPage() {
  const actor = await requirePermission("backup.manage");

  const [runs, business] = await Promise.all([
    listBackupRuns(db, actor.businessId, 50),
    db
      .select({ backupReminderDays: s.businessSettings.backupReminderDays })
      .from(s.businessSettings)
      .where(eq(s.businessSettings.businessId, actor.businessId))
      .then((rows) => rows[0]),
  ]);

  const daysSinceLastBackup = runs[0]?.daysAgo ?? 999;

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        title="Backup & Recovery"
        description="Point-in-time database snapshots, JSON master exports, and emergency disaster recovery workflows for food truck operations."
      />

      <BackupManager
        backupRuns={runs}
        backupReminderDays={business?.backupReminderDays ?? 7}
        initialDaysSinceLastBackup={daysSinceLastBackup}
      />
    </div>
  );
}
