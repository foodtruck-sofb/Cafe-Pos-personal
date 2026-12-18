import { and, desc, eq, getTableColumns, getTableName, is, sql } from "drizzle-orm";
import { PgTable, type PgColumn } from "drizzle-orm/pg-core";
import type { DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { audit } from "../audit";
import type { Actor } from "../actor";
import { SENSITIVE } from "./integrations/google-sheets";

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

/** "database_dump" rows were a simulated checkpoint (invented size, nothing written) — never shown as backups. */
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
    .where(and(eq(s.backupRuns.businessId, businessId), eq(s.backupRuns.kind, "json_export")))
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

type AnyTable = PgTable & { id: PgColumn };
/** Join path from a child table up to a business-scoped parent: [fk on the current table, parent table] per hop. */
type Hops = [PgColumn, AnyTable][];

/**
 * Tables without a businessId, scoped through their parents (same idea as SHEET_MODULES in google-sheets.ts).
 * Every other schema table with a businessId is exported directly.
 */
export const BACKUP_CHILD_TABLES: Record<string, Hops> = {
  rolePermissions: [[s.rolePermissions.roleId, s.roles]],
  userRoles: [[s.userRoles.userId, s.users]],
  notificationPrefs: [[s.notificationPrefs.userId, s.users]],
  staffProfiles: [[s.staffProfiles.userId, s.users]],
  taxCategoryRates: [[s.taxCategoryRates.taxCategoryId, s.taxCategories]],
  productVariants: [[s.productVariants.productId, s.products]],
  modifierOptions: [[s.modifierOptions.groupId, s.modifierGroups]],
  productModifierGroups: [[s.productModifierGroups.productId, s.products]],
  comboItems: [[s.comboItems.comboVariantId, s.productVariants], [s.productVariants.productId, s.products]],
  priceChangeItems: [[s.priceChangeItems.batchId, s.priceChangeBatches]],
  couponRedemptions: [[s.couponRedemptions.couponId, s.coupons]],
  ingredientUnits: [[s.ingredientUnits.ingredientId, s.ingredients]],
  stockLevels: [[s.stockLevels.ingredientId, s.ingredients]],
  stockCountLines: [[s.stockCountLines.countId, s.stockCounts]],
  recipeVersions: [[s.recipeVersions.variantId, s.productVariants], [s.productVariants.productId, s.products]],
  recipeLines: [[s.recipeLines.recipeVersionId, s.recipeVersions], [s.recipeVersions.variantId, s.productVariants], [s.productVariants.productId, s.products]],
  modifierOptionIngredients: [[s.modifierOptionIngredients.ingredientId, s.ingredients]],
  channelPackaging: [[s.channelPackaging.channelId, s.salesChannels]],
  orderItems: [[s.orderItems.orderId, s.orders]],
  orderItemModifiers: [[s.orderItemModifiers.orderItemId, s.orderItems], [s.orderItems.orderId, s.orders]],
  orderTaxes: [[s.orderTaxes.orderId, s.orders]],
  orderCharges: [[s.orderCharges.orderId, s.orders]],
  orderStatusHistory: [[s.orderStatusHistory.orderId, s.orders]],
  orderFeeEstimates: [[s.orderFeeEstimates.orderId, s.orders]],
  cashMovements: [[s.cashMovements.cashSessionId, s.cashSessions]],
  loyaltyLedger: [[s.loyaltyLedger.customerId, s.customers]],
  supplierItems: [[s.supplierItems.supplierId, s.suppliers]],
  supplierPriceHistory: [[s.supplierPriceHistory.supplierItemId, s.supplierItems], [s.supplierItems.supplierId, s.suppliers]],
  purchaseOrderLines: [[s.purchaseOrderLines.purchaseOrderId, s.purchaseOrders]],
  goodsReceiptLines: [[s.goodsReceiptLines.receiptId, s.goodsReceipts]],
  settlementLines: [[s.settlementLines.settlementId, s.settlements]],
  checklistTemplateItems: [[s.checklistTemplateItems.templateId, s.checklistTemplates]],
  checklistResponses: [[s.checklistResponses.runId, s.checklistRuns]],
};

/** Login sessions, one-time auth tokens, rate-limit counters and the job queue are not business data. */
export const BACKUP_EXCLUDED_TABLES = new Set(["sessions", "authTokens", "rateLimits", "jobs"]);

/** Column selection without password/PIN hashes, MFA secrets, tokens and encrypted credentials. */
function safeColumns(table: PgTable) {
  return Object.fromEntries(Object.entries(getTableColumns(table)).filter(([k]) => !SENSITIVE.test(k)));
}

async function childRows(db: DbOrTx, table: PgTable, hops: Hops, businessId: string) {
  let q = db.select({ row: safeColumns(table) }).from(table).$dynamic();
  for (const [fk, parent] of hops) q = q.innerJoin(parent, eq(fk, parent.id));
  const top = hops[hops.length - 1][1] as AnyTable & { businessId: PgColumn };
  return (await q.where(eq(top.businessId, businessId))).map((r) => r.row);
}

/**
 * Every business-scoped table, secret columns removed. ponytail: whole business in memory as one JSON document;
 * stream per table if a business outgrows a few hundred MB.
 */
const OPTIONAL_RUNTIME_TABLES = new Set([
  "support_tickets",
  "customer_reviews",
  "push_subscriptions",
  "push_templates",
  "push_campaigns",
  "push_delivery_logs",
]);

export async function exportBackupSnapshot(db: DbOrTx, businessId: string) {
  const existingRes = await db.execute(
    sql`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`,
  );
  const existingSet = new Set(
    (existingRes.rows as Array<{ table_name?: string }>).map((r) => String(r.table_name ?? "")),
  );
  const tables: Record<string, unknown[]> = {};
  tables.businesses = await db.select(safeColumns(s.businesses)).from(s.businesses).where(eq(s.businesses.id, businessId));
  for (const [name, table] of Object.entries(s)) {
    if (!is(table, PgTable) || name === "businesses" || BACKUP_EXCLUDED_TABLES.has(name)) continue;
    const sqlName = getTableName(table);
    if (sqlName && OPTIONAL_RUNTIME_TABLES.has(sqlName) && !existingSet.has(sqlName)) {
      tables[name] = [];
      continue;
    }
    const hops = BACKUP_CHILD_TABLES[name];
    if (hops) {
      tables[name] = await childRows(db, table, hops, businessId);
      continue;
    }
    const bizCol = (getTableColumns(table) as Record<string, PgColumn>).businessId;
    if (!bizCol) throw new Error(`Backup does not know how to scope table "${name}" — add it to BACKUP_CHILD_TABLES or BACKUP_EXCLUDED_TABLES.`);
    tables[name] = await db.select(safeColumns(table)).from(table).where(eq(bizCol, businessId));
  }
  const counts = Object.fromEntries(Object.entries(tables).map(([k, rows]) => [k, rows.length]));
  return { exportedAt: new Date().toISOString(), version: "2.0", businessId, counts, tables };
}

/** JSON export of all business data. Size is the exact UTF-8 byte length of the file handed to the user. */
export async function createBackupRun(db: DbOrTx, actor: Actor): Promise<{ backup: BackupRunRecord; payloadJson?: string }> {
  const kind = "json_export" as const;
  try {
    const snapshot = await exportBackupSnapshot(db, actor.businessId);
    const payloadJson = JSON.stringify(snapshot, null, 2);
    const byteSize = Buffer.byteLength(payloadJson, "utf8");

    const [inserted] = await db
      .insert(s.backupRuns)
      .values({
        businessId: actor.businessId,
        kind,
        status: "succeeded",
        bytes: byteSize,
        tableCounts: snapshot.counts,
        createdBy: actor.kind === "user" ? actor.userId : null,
      })
      .returning();

    await audit(db, actor, {
      action: "backup.create",
      entityType: "backup_run",
      entityId: inserted.id,
      summary: `Created JSON backup (${Math.round(byteSize / 1024)} KB)`,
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
