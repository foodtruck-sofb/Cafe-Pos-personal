import { createDb, resolveTarget } from "../src/server/db/create";
import { runMigrations } from "../src/server/db/migrate";

async function main() {
  try {
    process.loadEnvFile?.();
  } catch {
    // .env is optional; CI/Vercel inject env vars directly
  }
  const target = resolveTarget();
  console.log(`Applying migrations to ${target.kind === "postgres" ? "PostgreSQL (DATABASE_URL)" : `PGlite at ${target.dataDir}`}…`);
  const db = createDb(target);
  await runMigrations(db, target);
  console.log("Migrations applied.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
