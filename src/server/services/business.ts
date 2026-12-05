import { cache } from "react";
import { and, asc, count, eq, isNull, sql } from "drizzle-orm";
import type { DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { assertCan, type Actor } from "../actor";
import { audit } from "../audit";
import { cached, invalidateCache, invalidateCachePrefix } from "../cache";
import { notFound } from "../errors";

export type Settings = typeof s.businessSettings.$inferSelect;

const CONFIG_TTL_MS = 60_000;
const NOTIF_TTL_MS = 10_000;

const fetchSettings = cache(async (db: DbOrTx, businessId: string): Promise<Settings> => {
  return cached(`settings:${businessId}`, CONFIG_TTL_MS, async () => {
    const [row] = await db.select().from(s.businessSettings).where(eq(s.businessSettings.businessId, businessId)).limit(1);
    if (!row) throw notFound("Business settings");
    return row;
  });
});

export async function getSettings(db: DbOrTx, businessId: string): Promise<Settings> {
  return fetchSettings(db, businessId);
}

/** Single-business deployments: public pages (kiosk/QR) resolve the business from their device/QR record. */
export async function getPrimaryBusinessId(db: DbOrTx): Promise<string | null> {
  const [row] = await db.select({ id: s.businesses.id }).from(s.businesses).orderBy(s.businesses.createdAt).limit(1);
  return row?.id ?? null;
}

export async function demoDataPresent(db: DbOrTx, businessId: string): Promise<boolean> {
  return cached(`demo:${businessId}`, CONFIG_TTL_MS, async () => {
    const [[o], [e]] = await Promise.all([
      db
        .select({ id: s.orders.id })
        .from(s.orders)
        .where(and(eq(s.orders.businessId, businessId), eq(s.orders.isDemo, true)))
        .limit(1),
      db
        .select({ id: s.expenses.id })
        .from(s.expenses)
        .where(and(eq(s.expenses.businessId, businessId), eq(s.expenses.isDemo, true)))
        .limit(1),
    ]);
    return Boolean(o || e);
  });
}

export async function unreadNotificationCount(db: DbOrTx, businessId: string): Promise<number> {
  return cached(`unread:${businessId}`, NOTIF_TTL_MS, async () => {
    const [r] = await db
      .select({ n: count() })
      .from(s.notifications)
      .where(and(eq(s.notifications.businessId, businessId), isNull(s.notifications.readAt), isNull(s.notifications.resolvedAt)));
    return Number(r.n);
  });
}

export async function listChannels(db: DbOrTx, businessId: string, opts: { activeOnly?: boolean } = {}) {
  const activeOnly = Boolean(opts.activeOnly);
  return cached(`channels:${businessId}:${activeOnly ? "1" : "0"}`, CONFIG_TTL_MS, () =>
    db
      .select()
      .from(s.salesChannels)
      .where(and(eq(s.salesChannels.businessId, businessId), activeOnly ? eq(s.salesChannels.isActive, true) : undefined))
      .orderBy(s.salesChannels.sortOrder, s.salesChannels.name),
  );
}

export async function getChannelByCode(db: DbOrTx, businessId: string, code: string) {
  const channels = await listChannels(db, businessId);
  const row = channels.find((c) => c.code === code);
  if (!row) throw notFound(`Sales channel "${code}"`);
  return row;
}

export async function listLocationsLite(db: DbOrTx, businessId: string, opts: { activeOnly?: boolean } = {}) {
  const activeOnly = Boolean(opts.activeOnly);
  return cached(`locations:${businessId}:${activeOnly ? "1" : "0"}`, CONFIG_TTL_MS, () =>
    db
      .select({ id: s.locations.id, name: s.locations.name })
      .from(s.locations)
      .where(and(eq(s.locations.businessId, businessId), activeOnly ? eq(s.locations.isActive, true) : undefined))
      .orderBy(asc(s.locations.name)),
  );
}

export async function listCategoriesLite(db: DbOrTx, businessId: string) {
  return cached(`categories:${businessId}`, CONFIG_TTL_MS, () =>
    db
      .select({ id: s.categories.id, name: s.categories.name })
      .from(s.categories)
      .where(eq(s.categories.businessId, businessId))
      .orderBy(asc(s.categories.sortOrder), asc(s.categories.name)),
  );
}

/** Tax rates for each tax category: { categoryId: rates[] }. */
export async function taxRatesByCategory(db: DbOrTx, businessId: string) {
  const rows = await db
    .select({ categoryId: s.taxCategoryRates.taxCategoryId, id: s.taxRates.id, name: s.taxRates.name, rateBps: s.taxRates.rateBps })
    .from(s.taxCategoryRates)
    .innerJoin(s.taxRates, eq(s.taxRates.id, s.taxCategoryRates.taxRateId))
    .innerJoin(s.taxCategories, eq(s.taxCategories.id, s.taxCategoryRates.taxCategoryId))
    .where(and(eq(s.taxCategories.businessId, businessId), eq(s.taxRates.isActive, true)));
  const map = new Map<string, { id: string; name: string; rateBps: number }[]>();
  for (const r of rows) {
    const list = map.get(r.categoryId) ?? [];
    list.push({ id: r.id, name: r.name, rateBps: r.rateBps });
    map.set(r.categoryId, list);
  }
  return map;
}

export function sqlNow() {
  return sql`now()`;
}

export async function updateSettings(
  db: DbOrTx,
  actor: Actor,
  input: Partial<Omit<typeof s.businessSettings.$inferInsert, "businessId">>,
) {
  assertCan(actor, "settings.manage");
  const [row] = await db
    .update(s.businessSettings)
    .set(input)
    .where(eq(s.businessSettings.businessId, actor.businessId))
    .returning();
  if (!row) throw notFound("Business settings");
  await audit(db, actor, {
    action: "settings.updated",
    entityType: "business_settings",
    entityId: row.businessId,
    summary: `Updated business settings for ${row.displayName}`,
  });
  invalidateCache(`settings:${actor.businessId}`);
  invalidateCachePrefix(`channels:${actor.businessId}:`);
  invalidateCachePrefix("website:");
  return row;
}
