import "server-only";
import { createDb, type Db } from "./create";

const globalForDb = globalThis as unknown as { __ftDb?: Db };

/** Process-wide database handle (survives dev hot reloads). */
export const db: Db = globalForDb.__ftDb ?? createDb();
if (process.env.NODE_ENV !== "production") globalForDb.__ftDb = db;

export type { Db, Tx } from "./create";
