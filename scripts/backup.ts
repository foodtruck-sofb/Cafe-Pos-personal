import fs from "node:fs";
import path from "node:path";
import { assertDataDirFree, createDb, resolveTarget } from "../src/server/db/create";
import * as s from "../src/server/db/schema";
import { exportBackupSnapshot } from "../src/server/services/backup";

async function main() {
  const target = resolveTarget();
  console.log(`[backup] Starting database backup (${target.kind === "postgres" ? "PostgreSQL" : `PGlite: ${target.dataDir}`})...`);

  // Copying the folder while a server writes to it gives a torn snapshot — refuse while another process holds the lock.
  if (target.kind === "pglite" && target.dataDir && fs.existsSync(target.dataDir)) assertDataDirFree(target.dataDir);
  const db = createDb(target);
  const backupDir = path.join(process.cwd(), "backups");
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupFilename = `backup-${timestamp}.json`;
  const backupFilePath = path.join(backupDir, backupFilename);

  // 1. Fetch businesses
  const businesses = await db.select().from(s.businesses);
  console.log(`[backup] Found ${businesses.length} business tenant(s).`);

  const businessExports: Record<string, unknown>[] = [];
  for (const b of businesses) {
    try {
      const data = await exportBackupSnapshot(db, b.id);
      businessExports.push(data);
    } catch (err) {
      console.warn(`[backup] Could not export business data for ${b.id}:`, (err as Error).message);
    }
  }

  // 2. Fetch system tables
  const [allUsers, allRoles, allLocations, allChannels] = await Promise.all([
    db.select({ id: s.users.id, email: s.users.email, name: s.users.name, isOwner: s.users.isOwner, businessId: s.users.businessId }).from(s.users),
    db.select().from(s.roles),
    db.select().from(s.locations),
    db.select().from(s.salesChannels),
  ]);

  const backupPayload = {
    metadata: {
      timestamp: new Date().toISOString(),
      targetKind: target.kind,
      version: "1.0",
      totalBusinesses: businesses.length,
    },
    system: {
      businesses,
      users: allUsers,
      roles: allRoles,
      locations: allLocations,
      channels: allChannels,
    },
    tenants: businessExports,
  };

  fs.writeFileSync(backupFilePath, JSON.stringify(backupPayload, null, 2), "utf8");
  const stats = fs.statSync(backupFilePath);
  console.log(`[backup] JSON data snapshot written to: ${backupFilePath} (${(stats.size / 1024).toFixed(2)} KB)`);

  // 3. For PGlite, also backup raw data directory if present
  if (target.kind === "pglite" && target.dataDir && fs.existsSync(target.dataDir)) {
    const rawBackupDir = path.join(backupDir, `pglite-${timestamp}`);
    // Close our own PGlite first so the copy is a consistent, fully-flushed folder; never copy the lock file.
    await (db as unknown as { $client: { close(): Promise<void> } }).$client.close();
    fs.cpSync(target.dataDir, rawBackupDir, { recursive: true, filter: (src) => path.basename(src) !== ".ft-lock" });
    console.log(`[backup] PGlite raw storage snapshot copied to: ${rawBackupDir}`);
  }

  console.log("[backup] Database backup completed successfully.");
  process.exit(0);
}

main().catch((err) => {
  console.error("[backup] Backup failed:", err);
  process.exit(1);
});
