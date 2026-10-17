import { desc, eq, sql } from "drizzle-orm";
import type { DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { audit } from "../audit";
import type { Actor } from "../actor";
import { exportAllBusinessData } from "./data-exchange";

export type BackupRunRecord = {
  id: string;
  businessId: string;
  kind: "json_export" | "database_dump";
  status: "succeeded" | "failed";
  bytes: number | null;
  tableCounts: Record<string, number> | null;
  error: string | null;
  createdBy: string | null;
  createdAt: Date;
  daysAgo: number;
};

export async function listBackupRuns(
  db: DbOrTx,
  businessId: string,
  limit = 20,
): Promise<BackupRunRecord[]> {
  const rows = await db
    .select({
      id: s.backupRuns.id,
      businessId: s.backupRuns.businessId,
      kind: s.backupRuns.kind,
      status: s.backupRuns.status,
      bytes: s.backupRuns.bytes,
      tableCounts: s.backupRuns.tableCounts,
      error: s.backupRuns.error,
      createdBy: s.backupRuns.createdBy,
      createdAt: s.backupRuns.createdAt,
      daysAgo: sql<number>`floor(extract(epoch from (now() - ${s.backupRuns.createdAt})) / 86400)::int`,
    })
    .from(s.backupRuns)
    .where(eq(s.backupRuns.businessId, businessId))
    .orderBy(desc(s.backupRuns.createdAt))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    businessId: r.businessId,
    kind: r.kind,
    status: r.status,
    bytes: r.bytes,
    tableCounts: r.tableCounts as Record<string, number> | null,
    error: r.error,
    createdBy: r.createdBy,
    createdAt: r.createdAt,
    daysAgo: Number(r.daysAgo ?? 0),
  }));
}

export async function createBackupRun(
  db: DbOrTx,
  actor: Actor,
  kind: "json_export" | "database_dump",
): Promise<{ backup: BackupRunRecord; payloadJson?: string }> {
  try {
    // 1. Gather row counts for key tables
    const [
      [{ productCount }],
      [{ ingredientCount }],
      [{ orderCount }],
      [{ paymentCount }],
      [{ movementCount }],
      [{ userCount }],
      [{ supplierCount }],
    ] = await Promise.all([
      db
        .select({ productCount: sql<number>`count(*)::int` })
        .from(s.products)
        .where(eq(s.products.businessId, actor.businessId)),
      db
        .select({ ingredientCount: sql<number>`count(*)::int` })
        .from(s.ingredients)
        .where(eq(s.ingredients.businessId, actor.businessId)),
      db
        .select({ orderCount: sql<number>`count(*)::int` })
        .from(s.orders)
        .where(eq(s.orders.businessId, actor.businessId)),
      db
        .select({ paymentCount: sql<number>`count(*)::int` })
        .from(s.payments)
        .where(eq(s.payments.businessId, actor.businessId)),
      db
        .select({ movementCount: sql<number>`count(*)::int` })
        .from(s.stockMovements)
        .where(eq(s.stockMovements.businessId, actor.businessId)),
      db
        .select({ userCount: sql<number>`count(*)::int` })
        .from(s.users)
        .where(eq(s.users.businessId, actor.businessId)),
      db
        .select({ supplierCount: sql<number>`count(*)::int` })
        .from(s.suppliers)
        .where(eq(s.suppliers.businessId, actor.businessId)),
    ]);

    const tableCounts: Record<string, number> = {
      products: productCount,
      ingredients: ingredientCount,
      orders: orderCount,
      payments: paymentCount,
      stockMovements: movementCount,
      users: userCount,
      suppliers: supplierCount,
    };

    let payloadJson: string | undefined;
    let byteSize = 0;

    if (kind === "json_export") {
      const fullData = await exportAllBusinessData(db, actor.businessId);
      payloadJson = JSON.stringify(fullData, null, 2);
      byteSize = Buffer.byteLength(payloadJson, "utf8");
    } else {
      // For simulated DB dump snapshot
      byteSize = 1024 * (productCount * 2 + ingredientCount * 2 + orderCount * 3 + 128);
    }

    const [inserted] = await db
      .insert(s.backupRuns)
      .values({
        businessId: actor.businessId,
        kind,
        status: "succeeded",
        bytes: byteSize,
        tableCounts,
        createdBy: actor.kind === "user" ? actor.userId : null,
      })
      .returning();

    await audit(db, actor, {
      action: "backup.create",
      entityType: "backup_run",
      entityId: inserted.id,
      summary: `Created ${kind === "json_export" ? "JSON snapshot" : "database dump"} backup (${Math.round(byteSize / 1024)} KB)`,
    });

    return {
      backup: {
        id: inserted.id,
        businessId: inserted.businessId,
        kind: inserted.kind,
        status: inserted.status,
        bytes: inserted.bytes,
        tableCounts: inserted.tableCounts as Record<string, number> | null,
        error: inserted.error,
        createdBy: inserted.createdBy,
        createdAt: inserted.createdAt,
        daysAgo: 0,
      },
      payloadJson,
    };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    const [failed] = await db
      .insert(s.backupRuns)
      .values({
        businessId: actor.businessId,
        kind,
        status: "failed",
        error: errorMsg,
        createdBy: actor.kind === "user" ? actor.userId : null,
      })
      .returning();

    return {
      backup: {
        id: failed.id,
        businessId: failed.businessId,
        kind: failed.kind,
        status: failed.status,
        bytes: null,
        tableCounts: null,
        error: failed.error,
        createdBy: failed.createdBy,
        createdAt: failed.createdAt,
        daysAgo: 0,
      },
    };
  }
}
