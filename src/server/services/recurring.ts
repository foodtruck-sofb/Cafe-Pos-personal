import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { assertCan, type Actor } from "../actor";
import { audit } from "../audit";
import { notFound } from "../errors";
import { addDays, businessDay } from "@/lib/time";
import { getSettings } from "./business";
import { raiseNotification, resolveNotification } from "./notifications";
import { expiringLots } from "./inventory-queries";

export const RecurringExpenseInput = z.object({
  id: z.uuid().optional(),
  categoryId: z.uuid(),
  description: z.string().trim().min(2).max(200),
  amountPaise: z.number().int().positive().max(1_000_000_00),
  frequency: z.enum(["weekly", "monthly", "quarterly", "yearly"]),
  nextDueOn: z.iso.date(),
  vendor: z.string().trim().max(100).nullish(),
  locationId: z.uuid().nullish(),
  isActive: z.boolean().default(true),
});

export async function saveRecurringExpense(db: Db, actor: Actor, raw: z.input<typeof RecurringExpenseInput>) {
  assertCan(actor, "expenses.manage");
  const i = RecurringExpenseInput.parse(raw);
  return db.transaction(async (tx) => {
    const [cat] = await tx.select().from(s.expenseCategories).where(and(eq(s.expenseCategories.id, i.categoryId), eq(s.expenseCategories.businessId, actor.businessId)));
    if (!cat) throw notFound("Expense category");
    const values = { categoryId: i.categoryId, description: i.description, amountPaise: i.amountPaise, frequency: i.frequency, nextDueOn: i.nextDueOn, vendor: i.vendor ?? null, locationId: i.locationId ?? null, isActive: i.isActive };
    if (i.id) {
      const [row] = await tx.update(s.recurringExpenses).set(values).where(and(eq(s.recurringExpenses.id, i.id), eq(s.recurringExpenses.businessId, actor.businessId))).returning();
      if (!row) throw notFound("Recurring expense");
      await audit(tx, actor, { action: "recurring_expense.updated", entityType: "recurring_expense", entityId: row.id, summary: i.description, after: values });
      return row;
    }
    const [row] = await tx.insert(s.recurringExpenses).values({ ...values, businessId: actor.businessId }).returning();
    await audit(tx, actor, { action: "recurring_expense.created", entityType: "recurring_expense", entityId: row.id, summary: i.description });
    return row;
  });
}

export async function listRecurringExpenses(db: DbOrTx, businessId: string) {
  return db
    .select({ r: s.recurringExpenses, category: s.expenseCategories.name })
    .from(s.recurringExpenses)
    .innerJoin(s.expenseCategories, eq(s.expenseCategories.id, s.recurringExpenses.categoryId))
    .where(eq(s.recurringExpenses.businessId, businessId))
    .orderBy(desc(s.recurringExpenses.isActive), asc(s.recurringExpenses.nextDueOn));
}

export function nextOccurrence(day: string, frequency: "weekly" | "monthly" | "quarterly" | "yearly"): string {
  if (frequency === "weekly") return addDays(day, 7);
  const [y, m, d] = day.split("-").map(Number);
  const months = frequency === "monthly" ? 1 : frequency === "quarterly" ? 3 : 12;
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

/**
 * Creates expenses for every due occurrence up to today (catching up missed runs).
 * Idempotent: (recurring_id, expense_date) is unique, so re-running never duplicates.
 * Generated expenses are "submitted" — they still need approval before counting in profit.
 */
export async function generateDueRecurringExpenses(db: Db, businessId: string, today: string) {
  const due = await db
    .select()
    .from(s.recurringExpenses)
    .where(and(eq(s.recurringExpenses.businessId, businessId), eq(s.recurringExpenses.isActive, true), lte(s.recurringExpenses.nextDueOn, today)));
  let created = 0;
  for (const r of due) {
    await db.transaction(async (tx) => {
      let day = r.nextDueOn;
      let guard = 0;
      while (day <= today && guard++ < 60) {
        const rows = await tx
          .insert(s.expenses)
          .values({ businessId, categoryId: r.categoryId, expenseDate: day, description: `${r.description} (recurring)`, vendor: r.vendor, amountPaise: r.amountPaise, paymentStatus: "unpaid", status: "submitted", locationId: r.locationId, recurringId: r.id })
          .onConflictDoNothing()
          .returning({ id: s.expenses.id });
        created += rows.length;
        day = nextOccurrence(day, r.frequency);
      }
      await tx.update(s.recurringExpenses).set({ nextDueOn: day }).where(eq(s.recurringExpenses.id, r.id));
    });
  }
  if (created) {
    await raiseNotification(db, businessId, { type: "approval_required", severity: "info", title: `${created} recurring expense(s) ready for approval`, link: "/finance?status=submitted", dedupeKey: `recurring:${today}` });
  }
  return created;
}

/** Daily alerts: expiring batches, upcoming events, overdue backups. Deduplicated per item/day. */
export async function runDailyAlerts(db: Db, businessId: string) {
  const settings = await getSettings(db, businessId);
  const today = businessDay(new Date(), settings.timezone);
  const lots = await expiringLots(db, businessId, settings.expiryAlertDays);
  for (const l of lots) {
    await raiseNotification(db, businessId, {
      type: "expiring_stock",
      severity: l.lot.expiresOn! < today ? "critical" : "warning",
      title: `${l.lot.expiresOn! < today ? "Expired" : "Expiring soon"}: ${l.ingredient}`,
      body: `Batch received ${l.lot.receivedAt.toISOString().slice(0, 10)} expires ${l.lot.expiresOn}. Check the shelf and record any write-off.`,
      link: "/inventory/expiry",
      dedupeKey: `expiry:${l.lot.id}`,
    });
  }
  const soon = await db
    .select()
    .from(s.events)
    .where(and(eq(s.events.businessId, businessId), sql`${s.events.status} in ('confirmed','quoted')`, gte(sql`${s.events.startsAt}::date`, today), lte(sql`${s.events.startsAt}::date`, addDays(today, 2))));
  for (const e of soon) {
    await raiseNotification(db, businessId, { type: "upcoming_event", severity: "info", title: `Upcoming: ${e.name}`, body: `Starts ${e.startsAt.toISOString().slice(0, 16).replace("T", " ")} UTC. Check stock and staffing.`, link: "/locations", dedupeKey: `event:${e.id}` });
  }
  const [lastBackup] = await db.select({ at: s.backupRuns.createdAt }).from(s.backupRuns).where(and(eq(s.backupRuns.businessId, businessId), eq(s.backupRuns.kind, "json_export"), eq(s.backupRuns.status, "succeeded"))).orderBy(desc(s.backupRuns.createdAt)).limit(1);
  const overdue = !lastBackup || Date.now() - lastBackup.at.getTime() > settings.backupReminderDays * 86_400_000;
  if (overdue) {
    await raiseNotification(db, businessId, { type: "backup_failed", severity: "warning", title: "Backup overdue", body: lastBackup ? `Last successful backup ${lastBackup.at.toISOString().slice(0, 10)}.` : "No successful backup recorded yet.", link: "/backup", dedupeKey: "backup_overdue" });
  } else {
    await resolveNotification(db, businessId, "backup_overdue");
  }
  return { expiring: lots.length, upcomingEvents: soon.length, backupOverdue: overdue };
}
