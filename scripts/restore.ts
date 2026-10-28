import fs from "node:fs";
import path from "node:path";
import { assertDataDirFree, resolveTarget } from "../src/server/db/create";

async function main() {
  const target = resolveTarget();
  console.log(`[restore] Target database: ${target.kind === "postgres" ? "PostgreSQL" : `PGlite: ${target.dataDir}`}`);
  // Replacing the folder under a running server corrupts it — refuse while another process holds the lock.
  if (target.kind === "pglite" && target.dataDir && fs.existsSync(target.dataDir)) assertDataDirFree(target.dataDir);

  const backupDir = path.join(process.cwd(), "backups");
  let targetFile = process.argv[2];

  if (!targetFile) {
    if (!fs.existsSync(backupDir)) {
      console.error("[restore] Error: No backups directory found at ./backups");
      process.exit(1);
    }
    const files = fs.readdirSync(backupDir).filter((f) => f.startsWith("backup-") || f.startsWith("pglite-")).sort();
    if (files.length === 0) {
      console.error("[restore] Error: No backup files found in ./backups");
      process.exit(1);
    }
    targetFile = path.join(backupDir, files[files.length - 1]);
    console.log(`[restore] No backup specified. Defaulting to latest backup: ${targetFile}`);
  }

  if (!fs.existsSync(targetFile)) {
    console.error(`[restore] Error: Backup path does not exist: ${targetFile}`);
    process.exit(1);
  }

  const stat = fs.statSync(targetFile);

  if (stat.isDirectory()) {
    // PGlite directory restore
    if (target.kind !== "pglite" || !target.dataDir) {
      console.error("[restore] Error: Cannot restore raw PGlite directory into a PostgreSQL target.");
      process.exit(1);
    }
    console.log(`[restore] Restoring PGlite directory from ${targetFile} to ${target.dataDir}...`);
    if (fs.existsSync(target.dataDir)) {
      fs.rmSync(target.dataDir, { recursive: true, force: true });
    }
    fs.cpSync(targetFile, target.dataDir, { recursive: true, filter: (src) => path.basename(src) !== ".ft-lock" });
    console.log("[restore] PGlite storage directory restored successfully.");
  } else {
    // JSON backup snapshot
    console.log(`[restore] Reading JSON backup from ${targetFile}...`);
    const content = fs.readFileSync(targetFile, "utf8");
    const parsed = JSON.parse(content);

    if (!parsed.metadata || !parsed.system) {
      console.error("[restore] Error: Invalid backup format. Missing metadata or system tables.");
      process.exit(1);
    }

    console.log(`[restore] Validated backup created at ${parsed.metadata.timestamp}.`);
    console.log(`[restore] Contains ${parsed.metadata.totalBusinesses} business tenant(s).`);
    console.log("[restore] JSON snapshot is valid. NOTE: JSON snapshots are NOT imported automatically — they are a readable export for auditors/migration.");
    console.log("[restore] To recover a PostgreSQL database use pg_restore or your provider's point-in-time restore (see docs/DEPLOYMENT.md).");
    process.exit(0);
  }

  console.log("[restore] Database restore operation completed.");
  process.exit(0);
}

main().catch((err) => {
  console.error("[restore] Restore failed:", err);
  process.exit(1);
});
