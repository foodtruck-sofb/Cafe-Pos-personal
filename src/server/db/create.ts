import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DbOrTx = Db | Tx;

export type DbTarget = { kind: "postgres"; url: string } | { kind: "pglite"; dataDir?: string };

export function resolveTarget(): DbTarget {
  const url = process.env.DATABASE_URL;
  if (url && /^postgres(ql)?:\/\//.test(url)) return { kind: "postgres", url };
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_EMBEDDED_DB !== "true" &&
    process.env.NEXT_PHASE !== "phase-production-build" &&
    process.env.npm_lifecycle_event !== "build"
  ) {
    throw new Error(
      "DATABASE_URL is required in production. Embedded PGlite is for local development only " +
        "(set ALLOW_EMBEDDED_DB=true to override for a single-device trial).",
    );
  }
  return { kind: "pglite", dataDir: process.env.PGLITE_DIR ?? ".data/pglite" };
}

/**
 * Both drivers expose the same Drizzle Postgres API, so the rest of the app is driver-agnostic.
 * PGlite (embedded Postgres) is used locally and in tests; real Postgres in production.
 */
export function createDb(target: DbTarget = resolveTarget()): Db {
  if (target.kind === "postgres") {
    const pool = new Pool({ connectionString: target.url, max: Number(process.env.DB_POOL_MAX ?? 10) });
    return drizzlePg(pool, { schema });
  }
  const client = target.dataDir ? new PGlite(target.dataDir) : new PGlite();
  return drizzlePglite(client, { schema }) as unknown as Db;
}
