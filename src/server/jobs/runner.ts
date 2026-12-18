import { and, eq, lte, or, sql } from "drizzle-orm";
import type { Db } from "../db/create";
import * as s from "../db/schema";
import { raiseNotification } from "../services/notifications";
import { getSettings } from "../services/business";
import { generateDueRecurringExpenses, runDailyAlerts } from "../services/recurring";
import { businessDay } from "@/lib/time";
import { syncDueSheetBackups } from "../services/integrations/google-sheets";
import { expireAbandonedOrders } from "../services/orders/lifecycle";
import { processDuePushCampaigns } from "../services/push";

export async function enqueueJob(
  db: Db,
  job: {
    businessId: string;
    type: string;
    payload?: Record<string, unknown>;
    runAfter?: Date;
    dedupeKey?: string;
  },
) {
  const [row] = await db
    .insert(s.jobs)
    .values({
      businessId: job.businessId,
      type: job.type,
      payload: job.payload ?? {},
      runAfter: job.runAfter ?? new Date(),
      dedupeKey: job.dedupeKey ?? null,
      status: "queued",
    })
    .onConflictDoNothing()
    .returning();

  return row;
}

export async function runDueJobs(db: Db) {
  const now = new Date();
  const staleLockCutoff = new Date(now.getTime() - 5 * 60_000); // 5 minutes

  // Find due jobs
  const dueJobs = await db
    .select()
    .from(s.jobs)
    .where(
      and(
        or(
          eq(s.jobs.status, "queued"),
          and(eq(s.jobs.status, "running"), lte(s.jobs.lockedAt, staleLockCutoff)),
        ),
        lte(s.jobs.runAfter, now),
      ),
    )
    .limit(10);

  const results: { id: string; type: string; status: string; error?: string }[] = [];

  for (const job of dueJobs) {
    // Lock job
    const [locked] = await db
      .update(s.jobs)
      .set({
        status: "running",
        lockedAt: now,
        attempts: job.attempts + 1,
      })
      .where(and(eq(s.jobs.id, job.id), eq(s.jobs.status, job.status)))
      .returning();

    if (!locked) continue; // another worker took it

    try {
      await executeJobHandler(db, job);

      await db
        .update(s.jobs)
        .set({
          status: "succeeded",
          finishedAt: new Date(),
          lockedAt: null,
          lastError: null,
        })
        .where(eq(s.jobs.id, job.id));

      results.push({ id: job.id, type: job.type, status: "succeeded" });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      const isDead = locked.attempts >= locked.maxAttempts;
      const backoffMinutes = Math.min(60, Math.pow(2, locked.attempts));
      const nextRunAfter = new Date(now.getTime() + backoffMinutes * 60_000);

      await db
        .update(s.jobs)
        .set({
          status: isDead ? "dead" : "queued",
          runAfter: nextRunAfter,
          lockedAt: null,
          lastError: errMsg.slice(0, 1000),
        })
        .where(eq(s.jobs.id, job.id));

      results.push({ id: job.id, type: job.type, status: isDead ? "dead" : "failed", error: errMsg });
    }
  }

  // Periodic automated maintenance sweep if few jobs were executed
  const maintenanceResult = await runMaintenanceSweep(db);
  const pushCampaignsSent = await processDuePushCampaigns(db).catch(() => 0);

  return { processed: results.length, jobs: results, maintenance: maintenanceResult, pushCampaignsSent };
}

async function executeJobHandler(db: Db, job: typeof s.jobs.$inferSelect) {
  switch (job.type) {
    case "stock_alerts_scan": {
      if (!job.businessId) return;
      await scanLowStock(db, job.businessId);
      break;
    }
    case "cleanup_stale_sessions": {
      await db
        .delete(s.sessions)
        .where(lte(s.sessions.expiresAt, new Date()));
      break;
    }
    default:
      // Unknown job types fail (and eventually go "dead") instead of pretending to succeed.
      throw new Error(`No handler for job type "${job.type}"`);
  }
}

async function runMaintenanceSweep(db: Db) {
  const businesses = await db.select({ id: s.businesses.id }).from(s.businesses);
  let lowStockAlerts = 0;
  let recurringCreated = 0;
  let ordersExpired = 0;
  const daily: Record<string, unknown>[] = [];

  for (const b of businesses) {
    lowStockAlerts += await scanLowStock(db, b.id);
    const settings = await getSettings(db, b.id);
    recurringCreated += await generateDueRecurringExpenses(db, b.id, businessDay(new Date(), settings.timezone));
    daily.push(await runDailyAlerts(db, b.id));
    ordersExpired += await expireAbandonedOrders(db, b.id);
  }

  const sheetsBackup = await syncDueSheetBackups(db);

  return { sheetsBackup, businessesSwept: businesses.length, lowStockAlertsGenerated: lowStockAlerts, recurringExpensesCreated: recurringCreated, ordersExpired, daily };
}

async function scanLowStock(db: Db, businessId: string): Promise<number> {
  const lowItems = await db
    .select({
      id: s.ingredients.id,
      name: s.ingredients.name,
      reorderLevel: s.ingredients.reorderLevel,
      baseUnit: s.ingredients.baseUnit,
    })
    .from(s.ingredients)
    .where(and(eq(s.ingredients.businessId, businessId), eq(s.ingredients.isActive, true)));

  let alertsCount = 0;

  for (const item of lowItems) {
    if (!item.reorderLevel) continue;

    // Check balance from stockMovements
    const [bal] = await db
      .select({
        qty: sql<string>`coalesce(sum(${s.stockMovements.quantity}), 0)`,
      })
      .from(s.stockMovements)
      .where(
        and(
          eq(s.stockMovements.businessId, businessId),
          eq(s.stockMovements.ingredientId, item.id),
        ),
      );

    const currentQty = Number(bal?.qty || 0);
    if (currentQty <= item.reorderLevel) {
      await raiseNotification(db, businessId, {
        type: "low_stock",
        severity: currentQty <= 0 ? "critical" : "warning",
        title: `Low Stock: ${item.name}`,
        body: `Current balance is ${currentQty} ${item.baseUnit} (reorder level: ${item.reorderLevel} ${item.baseUnit}). Please create a purchase order.`,
        dedupeKey: `low_stock:${item.id}`,
        link: "/purchasing",
      });
      alertsCount++;
    }
  }

  return alertsCount;
}
