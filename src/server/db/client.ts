import "server-only";
import { createDb, type Db } from "./create";

const globalForDb = globalThis as unknown as { __ftDb?: Db };

/**
 * Process-wide database handle (survives dev hot reloads and binds dynamically in tests).
 * Opened on first query, never on import: Next dev loads page modules in helper worker processes,
 * and an import-time open there would grab the single-process PGlite folder from the server.
 */
export const db: Db = new Proxy({} as Db, {
  get(_target, prop, receiver) {
    const instance = globalForDb.__ftDb ?? (globalForDb.__ftDb = createDb());
    const val = Reflect.get(instance, prop, receiver);
    return typeof val === "function" ? val.bind(instance) : val;
  },
});

export type { Db, Tx } from "./create";
