import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "@/server/db/create";
import * as s from "@/server/db/schema";
import { freshDb, setupBusiness } from "../helpers/db";
import {
  listNotifications,
  raiseNotification,
  resolveNotificationById,
} from "@/server/services/notifications";
import {
  exportAllBusinessData,
  exportIngredientsCSV,
  importIngredientsCSV,
} from "@/server/services/data-exchange";
import { createBackupRun, listBackupRuns } from "@/server/services/backup";
import { getSystemHealth } from "@/server/services/system-health";

let db: Db;
let ctx: Awaited<ReturnType<typeof setupBusiness>>;

beforeAll(async () => {
  db = await freshDb();
  ctx = await setupBusiness(db, { importMenu: true });
});

describe("notifications lifecycle", () => {
  it("raises, deduplicates, and resolves alerts without spam", async () => {
    // 1. Raise notification
    await raiseNotification(db, ctx.businessId, {
      type: "low_stock",
      severity: "warning",
      title: "Low stock alert: Arabica Beans",
      body: "Current level is below reorder point",
      dedupeKey: "stock:arabica_beans",
    });

    let notifs = await listNotifications(db, ctx.businessId, { status: "open" });
    expect(notifs.length).toBe(1);
    expect(notifs[0].occurrences).toBe(1);
    expect(notifs[0].title).toBe("Low stock alert: Arabica Beans");

    // 2. Raise same alert again -> increments occurrences, does NOT duplicate
    await raiseNotification(db, ctx.businessId, {
      type: "low_stock",
      severity: "warning",
      title: "Low stock alert: Arabica Beans",
      body: "Current level is critically low",
      dedupeKey: "stock:arabica_beans",
    });

    notifs = await listNotifications(db, ctx.businessId, { status: "open" });
    expect(notifs.length).toBe(1);
    expect(notifs[0].occurrences).toBe(2);
    expect(notifs[0].body).toBe("Current level is critically low");

    // 3. Resolve notification
    await resolveNotificationById(db, ctx.businessId, notifs[0].id);

    const openNotifs = await listNotifications(db, ctx.businessId, { status: "open" });
    expect(openNotifs.length).toBe(0);

    const allNotifs = await listNotifications(db, ctx.businessId, { status: "all" });
    expect(allNotifs.length).toBe(1);
    expect(allNotifs[0].resolvedAt).not.toBeNull();
  });
});

describe("data exchange and csv import/export", () => {
  it("exports and imports ingredients CSV cleanly", async () => {
    const csvExport = await exportIngredientsCSV(db, ctx.businessId);
    expect(csvExport).toContain('"Name","SKU","Kind","Base Unit","Category"');

    // Import new ingredient via CSV
    const newIngredientCsv = `Name,SKU,Kind,Base Unit,Category,Avg Cost (INR),Reorder Level,Reorder Quantity
Premium Vanilla Bean,ING-VAN-01,ingredient,g,Spices,4.50,100,500`;

    const res = await importIngredientsCSV(db, ctx.businessId, newIngredientCsv);
    expect(res.created).toBe(1);
    expect(res.errors.length).toBe(0);

    // Verify presence in db
    const [vanilla] = await db
      .select()
      .from(s.ingredients)
      .where(eq(s.ingredients.sku, "ING-VAN-01"));

    expect(vanilla).toBeDefined();
    expect(vanilla.name).toBe("Premium Vanilla Bean");
    expect(vanilla.baseUnit).toBe("g");
    expect(vanilla.avgCostPaise).toBe(450);
  });

  it("exports comprehensive JSON business snapshot", async () => {
    const snapshot = await exportAllBusinessData(db, ctx.businessId);
    expect(snapshot.version).toBe("1.0");
    expect(snapshot.exportedAt).toBeDefined();
    expect(snapshot.counts).toBeDefined();
    expect((snapshot.counts as Record<string, number>).products).toBeGreaterThan(0);
    expect((snapshot.counts as Record<string, number>).channels).toBeGreaterThan(0);
  });
});

describe("backup and recovery", () => {
  it("creates and lists backup runs with table counts", async () => {
    const result = await createBackupRun(db, ctx.owner, "json_export");
    expect(result.backup.status).toBe("succeeded");
    expect(result.backup.bytes).toBeGreaterThan(0);
    expect(result.backup.tableCounts).toBeDefined();
    expect(result.backup.tableCounts?.products).toBeGreaterThan(0);

    const runs = await listBackupRuns(db, ctx.businessId);
    expect(runs.length).toBeGreaterThanOrEqual(1);
    expect(runs[0].id).toBe(result.backup.id);
    expect(runs[0].daysAgo).toBe(0);
  });
});

describe("system health diagnostics", () => {
  it("returns healthy status and valid telemetry", async () => {
    const health = await getSystemHealth(db, ctx.businessId);
    expect(health.status).toBe("healthy");
    expect(health.database.connected).toBe(true);
    expect(health.database.pingLatencyMs).toBeGreaterThanOrEqual(0);
    expect(health.server.nodeVersion).toBeDefined();
    expect(health.tableCounts.products).toBeGreaterThan(0);
  });
});
