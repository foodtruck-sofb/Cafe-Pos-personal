import { and, eq, isNull, sql } from "drizzle-orm";
import type { DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { invalidateCache } from "../cache";

export type NotificationInput = {
  type: string;
  severity?: "info" | "warning" | "critical";
  title: string;
  body?: string;
  link?: string;
  /** Same key while unresolved ⇒ one notification whose occurrence count increases (no alert spam). */
  dedupeKey: string;
};

export const NOTIFICATION_TYPES: Record<string, string> = {
  low_stock: "Low stock",
  stock_shortfall: "Stock shortfalls",
  expiring_stock: "Expiring ingredients",
  order_failed: "Failed orders",
  payment_failed: "Payment failures",
  provider_disconnected: "Disconnected providers",
  menu_publication_failed: "Failed menu/price publication",
  inventory_sync_failed: "Inventory problems",
  settlement_discrepancy: "Settlement discrepancies",
  cash_variance: "Unusual cash variance",
  high_wastage: "High wastage",
  upcoming_event: "Upcoming events",
  shift_change: "Staff shift changes",
  backup_failed: "Backups",
  system_error: "System errors",
  checklist_exception: "Food-safety exceptions",
  approval_required: "Approvals required",
  order_review: "Orders needing review",
  support_ticket: "Customer support tickets",
};

export async function raiseNotification(db: DbOrTx, businessId: string, n: NotificationInput) {
  await db.execute(sql`
    insert into notifications (business_id, type, severity, title, body, link, dedupe_key)
    values (${businessId}, ${n.type}, ${n.severity ?? "info"}, ${n.title}, ${n.body ?? null}, ${n.link ?? null}, ${n.dedupeKey})
    on conflict (business_id, dedupe_key) where resolved_at is null
    do update set occurrences = notifications.occurrences + 1,
                  last_occurred_at = now(),
                  body = excluded.body,
                  severity = excluded.severity`);
}

export async function resolveNotification(db: DbOrTx, businessId: string, dedupeKey: string) {
  await db
    .update(s.notifications)
    .set({ resolvedAt: new Date() })
    .where(and(eq(s.notifications.businessId, businessId), eq(s.notifications.dedupeKey, dedupeKey), isNull(s.notifications.resolvedAt)));
}

export async function listNotifications(
  db: DbOrTx,
  businessId: string,
  options: {
    status?: "open" | "resolved" | "all";
    severity?: "info" | "warning" | "critical";
    limit?: number;
  } = {},
) {
  const conditions = [eq(s.notifications.businessId, businessId)];

  if (options.status === "open") {
    conditions.push(isNull(s.notifications.resolvedAt));
  } else if (options.status === "resolved") {
    conditions.push(sql`${s.notifications.resolvedAt} is not null`);
  }

  if (options.severity) {
    conditions.push(eq(s.notifications.severity, options.severity));
  }

  return db
    .select()
    .from(s.notifications)
    .where(and(...conditions))
    .orderBy(sql`${s.notifications.createdAt} desc`)
    .limit(options.limit ?? 100);
}

export async function markNotificationRead(db: DbOrTx, businessId: string, notificationId: string) {
  await db
    .update(s.notifications)
    .set({ readAt: new Date() })
    .where(and(eq(s.notifications.businessId, businessId), eq(s.notifications.id, notificationId)));
  invalidateCache(`unread:${businessId}`);
}

export async function resolveNotificationById(db: DbOrTx, businessId: string, notificationId: string) {
  await db
    .update(s.notifications)
    .set({ resolvedAt: new Date() })
    .where(and(eq(s.notifications.businessId, businessId), eq(s.notifications.id, notificationId)));
  invalidateCache(`unread:${businessId}`);
}

export async function dismissAllNotifications(db: DbOrTx, businessId: string) {
  await db
    .update(s.notifications)
    .set({ resolvedAt: new Date(), readAt: new Date() })
    .where(and(eq(s.notifications.businessId, businessId), isNull(s.notifications.resolvedAt)));
  invalidateCache(`unread:${businessId}`);
}

