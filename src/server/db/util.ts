import type { SQL } from "drizzle-orm";
import type { DbOrTx } from "./create";

/** Runs raw SQL and returns rows, normalising node-postgres and PGlite result shapes. */
export async function queryRows<T>(db: DbOrTx, query: SQL): Promise<T[]> {
  const result = (await db.execute(query)) as unknown as { rows?: T[] } | T[];
  return Array.isArray(result) ? result : (result.rows ?? []);
}

/** Converts bigint/numeric strings returned by aggregates to numbers. */
export function num(value: unknown): number {
  if (value === null || value === undefined) return 0;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}
