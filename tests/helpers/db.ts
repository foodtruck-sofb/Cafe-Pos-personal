import { createDb, type Db } from "@/server/db/create";
import { runMigrations } from "@/server/db/migrate";
import { bootstrapBusiness } from "@/server/services/setup";
import { loadPermissions } from "@/server/auth/sessions";
import type { UserActor } from "@/server/actor";

/** Fresh in-memory Postgres (PGlite) with all migrations applied. */
export async function freshDb(): Promise<Db> {
  const db = createDb({ kind: "pglite" });
  await runMigrations(db, { kind: "pglite" });
  return db;
}

export async function setupBusiness(db: Db, opts: { importMenu?: boolean; gstPreset?: boolean } = {}) {
  const ids = await bootstrapBusiness(db, {
    businessName: "Test Truck Co",
    ownerName: "Owner",
    ownerEmail: "owner@example.test",
    ownerPassword: "correct horse battery staple",
    importMenu: opts.importMenu ?? false,
    gstPreset: opts.gstPreset ?? true,
  });
  const owner: UserActor = {
    kind: "user",
    userId: ids.ownerId,
    businessId: ids.businessId,
    name: "Owner",
    email: "owner@example.test",
    isOwner: true,
    permissions: await loadPermissions(db, ids.ownerId, true),
    sessionId: "test",
  };
  return { ...ids, owner };
}
