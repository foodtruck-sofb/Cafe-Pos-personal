import path from "node:path";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import type { Db, DbTarget } from "./create";

export const MIGRATIONS_DIR = path.join(process.cwd(), "drizzle");

export async function runMigrations(db: Db, target: DbTarget) {
  if (target.kind === "postgres") {
    await migratePg(db, { migrationsFolder: MIGRATIONS_DIR });
  } else {
    await migratePglite(db as unknown as PgliteDatabase<Record<string, unknown>>, {
      migrationsFolder: MIGRATIONS_DIR,
    });
  }
}
