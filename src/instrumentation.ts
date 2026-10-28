/**
 * Runs once per server start. With the embedded development database (PGlite) we apply pending
 * migrations automatically. Real Postgres is migrated explicitly with `npm run db:migrate`
 * as a deploy step, so multiple instances never race.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build" || process.env.npm_lifecycle_event === "build") return;
  if (process.env.NODE_ENV === "production") {
    const { productionEnvProblems } = await import("./server/env-check");
    const problems = productionEnvProblems();
    // Refuse to serve with unsafe config rather than discover it after the first real order.
    if (problems.length) throw new Error(`Production config is incomplete:\n- ${problems.join("\n- ")}`);
  }
  const { resolveTarget } = await import("./server/db/create");
  const target = resolveTarget();
  const { db } = await import("./server/db/client");
  const { startSheetsBackupTimer } = await import("./server/sheets-timer");
  startSheetsBackupTimer(db);
  if (target.kind !== "pglite") return;
  const { runMigrations } = await import("./server/db/migrate");
  try {
    await runMigrations(db, target);
  } catch (error) {
    // PGlite embedded WASM may fail to initialize on some Node versions/environments.
    // Do not crash the dev server — surface the warning so the owner can connect a real DB later.
    console.warn("[PGlite] Migrations skipped — embedded DB unavailable:", error instanceof Error ? error.message : String(error));
  }
}

