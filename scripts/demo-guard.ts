import type { DbTarget } from "../src/server/db/create";

/**
 * Demo/seed scripts write fake orders, overwrite menu prices and create a known owner login.
 * They must never run against production: refuse when NODE_ENV=production, and refuse any
 * Postgres target unless ALLOW_DEMO_SEED=1 is set explicitly (local PGlite is always allowed).
 */
export function assertDemoSeedAllowed(target: Pick<DbTarget, "kind">, env: Record<string, string | undefined> = process.env): void {
  if (env.NODE_ENV === "production") {
    throw new Error("Refusing to seed demo data: NODE_ENV is production.");
  }
  if (target.kind === "postgres" && env.ALLOW_DEMO_SEED !== "1") {
    throw new Error("Refusing to seed demo data into PostgreSQL (DATABASE_URL). Set ALLOW_DEMO_SEED=1 if this is a disposable database.");
  }
}
