import "server-only";
import { createDb, type Db } from "./create";

const globalForDb = globalThis as unknown as { __ftDb?: Db };

/** Process-wide database handle (survives dev hot reloads and binds dynamically in tests). */
export const db: Db = new Proxy({} as Db, {
  get(_target, prop, receiver) {
    const instance = globalForDb.__ftDb ?? (globalForDb.__ftDb = createDb());
    const val = Reflect.get(instance, prop, receiver);
    return typeof val === "function" ? val.bind(instance) : val;
  },
});
if (!process.env.VITEST && process.env.NODE_ENV !== "production" && !globalForDb.__ftDb) {
  // eagerly initialize in development
  globalForDb.__ftDb = createDb();
}

export type { Db, Tx } from "./create";
