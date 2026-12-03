import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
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
    const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
    const max = Number(process.env.DB_POOL_MAX ?? (isServerless ? 1 : 10));
    const pool = new Pool({
      connectionString: target.url,
      max,
      idleTimeoutMillis: isServerless ? 5000 : 10000,
      allowExitOnIdle: isServerless,
    });
    return drizzlePg(pool, { schema });
  }
  if (target.dataDir) lockDataDir(target.dataDir);
  const client = target.dataDir ? new PGlite(target.dataDir) : new PGlite();
  return drizzlePglite(client, { schema }) as unknown as Db;
}

function pidAlive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

/**
 * PGlite is single-process: a second process on the same folder (e.g. `npm run db:demo` while
 * `npm run dev` is running) keeps its own page cache and silently corrupts the data files.
 */
export function lockDataDir(dataDir: string) {
  const lock = path.join(dataDir, ".ft-lock");
  mkdirSync(dataDir, { recursive: true });
  assertDataDirFree(dataDir);
  writeFileSync(lock, String(process.pid));
  process.once("exit", () => {
    try {
      if (Number(readFileSync(lock, "utf8")) === process.pid) unlinkSync(lock);
    } catch {
      // already gone
    }
  });
}

/** Throws when another live process holds the folder's lock (used by db:backup / db:restore before touching files). */
export function assertDataDirFree(dataDir: string) {
  const lock = path.join(dataDir, ".ft-lock");
  try {
    const owner = Number(readFileSync(lock, "utf8"));
    if (owner && owner !== process.pid && pidAlive(owner)) {
      throw new Error(
        `The embedded database at ${dataDir} is already open in another process (PID ${owner}). ` +
          "Stop that process (e.g. the dev server) first, or use a different PGLITE_DIR.",
      );
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
}
