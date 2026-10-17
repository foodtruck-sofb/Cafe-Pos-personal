import os from "node:os";
import { and, eq, sql } from "drizzle-orm";
import type { DbOrTx } from "../db/create";
import * as s from "../db/schema";

export type SystemHealthData = {
  status: "healthy" | "degraded" | "critical";
  checkedAt: string;
  server: {
    nodeVersion: string;
    platform: string;
    arch: string;
    uptimeSeconds: number;
    memoryHeapUsedMB: number;
    memoryHeapTotalMB: number;
    memoryRssMB: number;
    totalMemGB: number;
    freeMemGB: number;
  };
  database: {
    engine: string;
    connected: boolean;
    pingLatencyMs: number;
  };
  tableCounts: Record<string, number>;
  jobs: {
    pending: number;
    running: number;
    failed: number;
    completed: number;
  };
  integrations: {
    totalWebhooks: number;
    failedWebhooks: number;
    totalLogs: number;
  };
};

export async function getSystemHealth(
  db: DbOrTx,
  businessId: string,
): Promise<SystemHealthData> {
  const startTime = Date.now();
  let dbConnected = true;
  let pingLatencyMs = 0;

  try {
    await db.execute(sql`SELECT 1`);
    pingLatencyMs = Date.now() - startTime;
  } catch {
    dbConnected = false;
  }

  // Count records across all major operational tables
  const [
    [{ orders }],
    [{ payments }],
    [{ cashSessions }],
    [{ products }],
    [{ ingredients }],
    [{ suppliers }],
    [{ stockMovements }],
    [{ users }],
    [{ auditLogs }],
    [{ notifications }],
    [{ webhooks }],
    [{ integrationLogs }],
  ] = await Promise.all([
    db.select({ orders: sql<number>`count(*)::int` }).from(s.orders).where(eq(s.orders.businessId, businessId)),
    db.select({ payments: sql<number>`count(*)::int` }).from(s.payments).where(eq(s.payments.businessId, businessId)),
    db.select({ cashSessions: sql<number>`count(*)::int` }).from(s.cashSessions).where(eq(s.cashSessions.businessId, businessId)),
    db.select({ products: sql<number>`count(*)::int` }).from(s.products).where(eq(s.products.businessId, businessId)),
    db.select({ ingredients: sql<number>`count(*)::int` }).from(s.ingredients).where(eq(s.ingredients.businessId, businessId)),
    db.select({ suppliers: sql<number>`count(*)::int` }).from(s.suppliers).where(eq(s.suppliers.businessId, businessId)),
    db.select({ stockMovements: sql<number>`count(*)::int` }).from(s.stockMovements).where(eq(s.stockMovements.businessId, businessId)),
    db.select({ users: sql<number>`count(*)::int` }).from(s.users).where(eq(s.users.businessId, businessId)),
    db.select({ auditLogs: sql<number>`count(*)::int` }).from(s.auditLogs).where(eq(s.auditLogs.businessId, businessId)),
    db.select({ notifications: sql<number>`count(*)::int` }).from(s.notifications).where(eq(s.notifications.businessId, businessId)),
    db.select({ webhooks: sql<number>`count(*)::int` }).from(s.webhookEvents).where(eq(s.webhookEvents.businessId, businessId)),
    db.select({ integrationLogs: sql<number>`count(*)::int` }).from(s.integrationLogs).where(eq(s.integrationLogs.businessId, businessId)),
  ]);

  // Jobs stats
  const jobRows = await db
    .select({ status: s.jobs.status, count: sql<number>`count(*)::int` })
    .from(s.jobs)
    .where(eq(s.jobs.businessId, businessId))
    .groupBy(s.jobs.status);

  const jobCounts = {
    pending: 0,
    running: 0,
    failed: 0,
    completed: 0,
  };

  for (const r of jobRows) {
    if (r.status === "queued") jobCounts.pending = r.count;
    else if (r.status === "running") jobCounts.running = r.count;
    else if (r.status === "failed" || r.status === "dead") jobCounts.failed += r.count;
    else if (r.status === "succeeded") jobCounts.completed = r.count;
  }

  // Failed webhooks
  const [failedWebhooks] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(s.webhookEvents)
    .where(and(eq(s.webhookEvents.businessId, businessId), eq(s.webhookEvents.status, "failed")));

  const mem = process.memoryUsage();

  const status: "healthy" | "degraded" | "critical" =
    !dbConnected
      ? "critical"
      : jobCounts.failed > 10 || (failedWebhooks?.count ?? 0) > 5 || pingLatencyMs > 500
        ? "degraded"
        : "healthy";

  return {
    status,
    checkedAt: new Date().toISOString(),
    server: {
      nodeVersion: process.version,
      platform: os.platform(),
      arch: os.arch(),
      uptimeSeconds: Math.floor(process.uptime()),
      memoryHeapUsedMB: Math.round(mem.heapUsed / (1024 * 1024)),
      memoryHeapTotalMB: Math.round(mem.heapTotal / (1024 * 1024)),
      memoryRssMB: Math.round(mem.rss / (1024 * 1024)),
      totalMemGB: Number((os.totalmem() / (1024 * 1024 * 1024)).toFixed(1)),
      freeMemGB: Number((os.freemem() / (1024 * 1024 * 1024)).toFixed(1)),
    },
    database: {
      engine: "PGlite (Embedded PostgreSQL)",
      connected: dbConnected,
      pingLatencyMs,
    },
    tableCounts: {
      orders,
      payments,
      cashSessions,
      products,
      ingredients,
      suppliers,
      stockMovements,
      users,
      auditLogs,
      notifications,
      webhooks,
      integrationLogs,
    },
    jobs: jobCounts,
    integrations: {
      totalWebhooks: webhooks,
      failedWebhooks: failedWebhooks?.count ?? 0,
      totalLogs: integrationLogs,
    },
  };
}
