import { beforeAll, describe, expect, it } from "vitest";
import { eq, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import * as s from "@/server/db/schema";
import type { Db } from "@/server/db/create";
import type { UserActor } from "@/server/actor";
import { freshDb, setupBusiness } from "../helpers/db";
import { menuFixture } from "../helpers/fixtures";
import { createOrder } from "@/server/services/orders/create";
import { BACKUP_EXCLUDED_TABLES, createBackupRun, exportBackupSnapshot, listBackupRuns } from "@/server/services/backup";

let db: Db;
let owner: UserActor;
let orderId: string;

beforeAll(async () => {
  db = await freshDb();
  owner = (await setupBusiness(db)).owner;
  const f = await menuFixture(db, owner);
  const order = await createOrder(db, { kind: "public", businessId: owner.businessId }, { idempotencyKey: "bk-order-1", channelId: f.kiosk.id, items: [{ variantId: f.variant.id, quantity: 1 }] }, { source: "kiosk" });
  orderId = order.id;
  await db.insert(s.customers).values({ businessId: owner.businessId, name: "Asha", phone: "9800000001" });
  // A second business whose rows must not leak into the first one's backup.
  const [other] = await db.insert(s.businesses).values({ name: "Other Truck" }).returning();
  await db.insert(s.customers).values({ businessId: other.id, name: "Other", phone: "9800000002" });
});

describe("JSON backup export", () => {
  it("includes every business-scoped table, with operational data, and no secret columns", async () => {
    const snap = await exportBackupSnapshot(db, owner.businessId);
    const schemaTables = Object.entries(s).filter(([, t]) => is(t, PgTable)).map(([k]) => k);
    for (const name of schemaTables) if (!BACKUP_EXCLUDED_TABLES.has(name)) expect(snap.tables, name).toHaveProperty(name);

    expect(snap.tables.orders.map((o) => (o as { id: string }).id)).toContain(orderId);
    expect(snap.counts.orderItems).toBeGreaterThan(0);
    expect(snap.counts.auditLogs).toBeGreaterThan(0);
    expect(snap.tables.customers).toHaveLength(1);
    for (const key of ["payments", "refunds", "stockMovements", "cashSessions", "orderItems", "auditLogs"]) expect(snap.tables).toHaveProperty(key);

    const columns = new Set(Object.values(snap.tables).flatMap((rows) => rows.flatMap((r) => Object.keys(r as object))));
    for (const c of columns) expect(c).not.toMatch(/hash|secret|token|encrypted/i);
  });

  it("records the real byte size and drops the simulated DB checkpoint", async () => {
    const { backup, payloadJson } = await createBackupRun(db, owner);
    expect(backup.status).toBe("succeeded");
    expect(backup.kind).toBe("json_export");
    expect(backup.bytes).toBe(Buffer.byteLength(payloadJson!, "utf8"));
    expect(JSON.parse(payloadJson!).tables.orders).toHaveLength(1);

    // Old simulated checkpoints never count as a backup.
    await db.insert(s.backupRuns).values({ businessId: owner.businessId, kind: "database_dump", status: "succeeded", bytes: 131072 });
    const runs = await listBackupRuns(db, owner.businessId);
    expect(runs.every((r) => r.kind === "json_export")).toBe(true);
    const [row] = await db.select().from(s.backupRuns).where(eq(s.backupRuns.id, backup.id));
    expect(row.bytes).toBe(backup.bytes);
  });
});
