import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { actorUserId, assertCan, type Actor } from "../actor";
import { audit } from "../audit";
import { randomSlug } from "../crypto";
import { invalid, notFound } from "../errors";
import { getSettings } from "./business";
import { computeOrderRewardPoints, mergeWebsiteConfig } from "@/lib/website-config";
import { getCustomerPunchRewardState } from "./punch-rewards";

export function normalizePhone(phone: string): string {
  return phone.replace(/[^\d+]/g, "");
}

/** Finds or creates a customer by phone. Consent is only ever upgraded with an explicit opt-in. */
export async function upsertCustomerByPhone(
  tx: DbOrTx,
  businessId: string,
  c: { phone: string; name?: string; email?: string; birthday?: string; marketingConsent: boolean; consentSource: string },
): Promise<string> {
  const phone = normalizePhone(c.phone);
  const [existing] = await tx
    .select({
      id: s.customers.id,
      name: s.customers.name,
      email: s.customers.email,
      birthday: s.customers.birthday,
      consent: s.customers.marketingConsent,
      anonymizedAt: s.customers.anonymizedAt,
    })
    .from(s.customers)
    .where(and(eq(s.customers.businessId, businessId), eq(s.customers.phone, phone)))
    .limit(1);
  if (existing) {
    const patch: Partial<typeof s.customers.$inferInsert> = {};
    if (c.name && !existing.name) patch.name = c.name;
    if (c.email && !existing.email) patch.email = c.email;
    if (c.birthday && !existing.birthday) patch.birthday = c.birthday;
    if (c.marketingConsent && !existing.consent) Object.assign(patch, { marketingConsent: true, consentAt: new Date(), consentSource: c.consentSource, unsubscribedAt: null });
    if (Object.keys(patch).length) await tx.update(s.customers).set(patch).where(eq(s.customers.id, existing.id));
    return existing.id;
  }
  const [row] = await tx
    .insert(s.customers)
    .values({
      businessId,
      phone,
      name: c.name ?? null,
      email: c.email ?? null,
      birthday: c.birthday ?? null,
      marketingConsent: c.marketingConsent,
      consentAt: c.marketingConsent ? new Date() : null,
      consentSource: c.marketingConsent ? c.consentSource : null,
      referralCode: randomSlug(7).toUpperCase(),
    })
    .returning({ id: s.customers.id });
  return row.id;
}

/** Awards loyalty points once per order (idempotent ledger key). */
export async function awardLoyaltyForOrder(tx: DbOrTx, businessId: string, orderId: string) {
  const settings = await getSettings(tx, businessId);
  if (!settings.loyaltyEnabled) return 0;
  const [o] = await tx.select({ customerId: s.orders.customerId, totalPaise: s.orders.totalPaise }).from(s.orders).where(eq(s.orders.id, orderId));
  if (!o?.customerId) return 0;

  let loyaltyItemPoints: Record<string, number> = {};
  try {
    const [wc] = await tx
      .select({ config: s.websiteConfig.config })
      .from(s.websiteConfig)
      .where(eq(s.websiteConfig.businessId, businessId))
      .limit(1);
    if (wc?.config) {
      loyaltyItemPoints = mergeWebsiteConfig(wc.config, settings.displayName).pages.rewards.loyaltyItemPoints ?? {};
    }
  } catch {
    // ignore if website_config is unavailable
  }

  const orderItems = await tx
    .select({
      productId: s.orderItems.productId,
      quantity: s.orderItems.quantity,
      lineSubtotalPaise: s.orderItems.lineSubtotalPaise,
    })
    .from(s.orderItems)
    .where(eq(s.orderItems.orderId, orderId));

  const points = computeOrderRewardPoints(orderItems, loyaltyItemPoints, settings.loyaltyPointsPer100Paise, o.totalPaise);
  if (points <= 0) return 0;
  const inserted = await tx
    .insert(s.loyaltyLedger)
    .values({ customerId: o.customerId, orderId, points, reason: "earn", idempotencyKey: `order:${orderId}:earn` })
    .onConflictDoNothing()
    .returning({ id: s.loyaltyLedger.id });
  if (!inserted.length) return 0;
  await tx.update(s.customers).set({ pointsBalance: sql`${s.customers.pointsBalance} + ${points}` }).where(eq(s.customers.id, o.customerId));
  await tx.update(s.orders).set({ loyaltyPointsEarned: points }).where(eq(s.orders.id, orderId));
  return points;
}

/** Reverses earned points when an order is fully refunded or cancelled (never below zero). */
export async function reverseLoyaltyForOrder(tx: DbOrTx, orderId: string) {
  const [earn] = await tx.select().from(s.loyaltyLedger).where(eq(s.loyaltyLedger.idempotencyKey, `order:${orderId}:earn`));
  if (!earn) return;
  const inserted = await tx
    .insert(s.loyaltyLedger)
    .values({ customerId: earn.customerId, orderId, points: -earn.points, reason: "reversal", idempotencyKey: `order:${orderId}:earn-reversal` })
    .onConflictDoNothing()
    .returning({ id: s.loyaltyLedger.id });
  if (inserted.length) {
    await tx
      .update(s.customers)
      .set({ pointsBalance: sql`greatest(0, ${s.customers.pointsBalance} - ${earn.points})` })
      .where(eq(s.customers.id, earn.customerId));
  }
}

/* ---------------- Customer Directory & CRM ---------------- */

export const CustomerInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().max(100).nullish(),
  phone: z.string().trim().max(50).nullish(),
  email: z.string().trim().email().nullish(),
  birthday: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  marketingConsent: z.boolean().default(false),
  notes: z.string().trim().max(1000).nullish(),
});

export async function listCustomers(
  db: DbOrTx,
  businessId: string,
  filter?: { search?: string },
) {
  const customerList = await db
    .select({
      id: s.customers.id,
      name: s.customers.name,
      phone: s.customers.phone,
      email: s.customers.email,
      birthday: s.customers.birthday,
      marketingConsent: s.customers.marketingConsent,
      referralCode: s.customers.referralCode,
      pointsBalance: s.customers.pointsBalance,
      notes: s.customers.notes,
      createdAt: s.customers.createdAt,
    })
    .from(s.customers)
    .where(
      and(
        eq(s.customers.businessId, businessId),
        filter?.search
          ? sql`(${s.customers.name} ilike ${`%${filter.search}%`} or ${s.customers.phone} ilike ${`%${filter.search}%`} or ${s.customers.email} ilike ${`%${filter.search}%`})`
          : undefined,
      ),
    )
    .orderBy(desc(s.customers.createdAt))
    // ponytail: whole directory goes to the browser for filtering; move to server paging past ~5k customers.
    .limit(5000);

  // Compute spend stats per customer
  const orderStats = await db
    .select({
      customerId: s.orders.customerId,
      orderCount: sql<number>`count(${s.orders.id})`,
      totalSpendPaise: sql<number>`coalesce(sum(${s.orders.totalPaise}), 0)`,
      lastOrderAt: sql<Date>`max(${s.orders.createdAt})`,
    })
    .from(s.orders)
    .where(eq(s.orders.businessId, businessId))
    .groupBy(s.orders.customerId);

  const statsMap = new Map(orderStats.map((s) => [s.customerId, s]));

  return customerList.map((c) => {
    const stat = statsMap.get(c.id);
    return {
      ...c,
      orderCount: Number(stat?.orderCount ?? 0),
      totalSpendPaise: Number(stat?.totalSpendPaise ?? 0),
      lastOrderAt: stat?.lastOrderAt ?? null,
    };
  });
}

/** Customer profile (contact details, history) for a signed-in actor; requires customers.view. */
export async function getCustomerForActor(db: DbOrTx, actor: Actor, customerId: string) {
  assertCan(actor, "customers.view");
  return getCustomer(db, actor.businessId, customerId);
}

export async function getCustomer(db: DbOrTx, businessId: string, customerId: string) {
  const [customer] = await db
    .select()
    .from(s.customers)
    .where(and(eq(s.customers.id, customerId), eq(s.customers.businessId, businessId)));

  if (!customer) return null;

  const ledger = await db
    .select({
      id: s.loyaltyLedger.id,
      points: s.loyaltyLedger.points,
      reason: s.loyaltyLedger.reason,
      createdAt: s.loyaltyLedger.createdAt,
      orderId: s.loyaltyLedger.orderId,
    })
    .from(s.loyaltyLedger)
    .where(eq(s.loyaltyLedger.customerId, customerId))
    .orderBy(desc(s.loyaltyLedger.createdAt))
    .limit(50);

  const recentOrders = await db
    .select({
      id: s.orders.id,
      orderNumber: s.orders.orderNumber,
      totalPaise: s.orders.totalPaise,
      status: s.orders.status,
      paymentStatus: s.orders.paymentStatus,
      fulfillment: s.orders.fulfillment,
      deliveryAddress: s.orders.deliveryAddress,
      createdAt: s.orders.createdAt,
    })
    .from(s.orders)
    .where(and(eq(s.orders.customerId, customerId), eq(s.orders.businessId, businessId)))
    .orderBy(desc(s.orders.createdAt))
    .limit(20);

  let anniversary: string | null = null;
  let specialOccasions: Array<{ id: string; occasion: string; date: string; forWhom?: string; note?: string }> = [];
  let hasPasswordAccount = false;
  try {
    const [acc] = await db
      .select({
        anniversary: s.customerAccounts.anniversary,
        specialOccasions: s.customerAccounts.specialOccasions,
      })
      .from(s.customerAccounts)
      .where(and(eq(s.customerAccounts.businessId, businessId), eq(s.customerAccounts.customerId, customerId)))
      .limit(1);
    if (acc) {
      hasPasswordAccount = true;
      anniversary = acc.anniversary ?? null;
      specialOccasions = Array.isArray(acc.specialOccasions) ? acc.specialOccasions : [];
    }
  } catch {
    // customer_accounts may not exist yet on unmigrated instances
  }

  const punchState = await getCustomerPunchRewardState(db as Db, businessId, customerId).catch(() => ({
    customReward: null,
    awardedRewards: [],
  }));

  return {
    ...customer,
    hasPasswordAccount,
    anniversary,
    specialOccasions,
    customPunchReward: punchState.customReward,
    awardedPunchRewards: punchState.awardedRewards,
    ledger,
    recentOrders,
  };
}

export async function saveCustomer(db: Db, actor: Actor, raw: z.input<typeof CustomerInput>) {
  assertCan(actor, "customers.manage");
  const input = CustomerInput.parse(raw);

  return db.transaction(async (tx) => {
    if (input.id) {
      const [existing] = await tx
        .select()
        .from(s.customers)
        .where(and(eq(s.customers.id, input.id), eq(s.customers.businessId, actor.businessId)));
      if (!existing) throw notFound("Customer not found");

      const [updated] = await tx
        .update(s.customers)
        .set({
          name: input.name ?? null,
          phone: input.phone ? normalizePhone(input.phone) : null,
          email: input.email ?? null,
          birthday: input.birthday ?? null,
          marketingConsent: input.marketingConsent,
          notes: input.notes ?? null,
        })
        .where(eq(s.customers.id, input.id))
        .returning();

      await audit(tx, actor, {
        action: "customer.updated",
        entityType: "customer",
        entityId: updated.id,
        before: existing,
        after: updated,
      });
      return updated;
    }

    const [created] = await tx
      .insert(s.customers)
      .values({
        businessId: actor.businessId,
        name: input.name ?? null,
        phone: input.phone ? normalizePhone(input.phone) : null,
        email: input.email ?? null,
        birthday: input.birthday ?? null,
        marketingConsent: input.marketingConsent,
        consentAt: input.marketingConsent ? new Date() : null,
        consentSource: input.marketingConsent ? "manual_admin" : null,
        notes: input.notes ?? null,
        referralCode: randomSlug(7).toUpperCase(),
      })
      .returning();

    await audit(tx, actor, {
      action: "customer.created",
      entityType: "customer",
      entityId: created.id,
      after: created,
    });
    return created;
  });
}

export async function adjustCustomerPoints(
  db: Db,
  actor: Actor,
  customerId: string,
  pointsDelta: number,
  reasonDescription: string,
) {
  assertCan(actor, "customers.manage");
  if (!pointsDelta) throw invalid("Point adjustment cannot be zero");

  return db.transaction(async (tx) => {
    const [c] = await tx
      .select()
      .from(s.customers)
      .where(and(eq(s.customers.id, customerId), eq(s.customers.businessId, actor.businessId)))
      .for("update");

    if (!c) throw notFound("Customer not found");
    if (c.pointsBalance + pointsDelta < 0) {
      throw invalid(`Cannot reduce points below 0. Current balance is ${c.pointsBalance}.`);
    }

    const idemKey = `manual:${customerId}:${Date.now()}`;
    await tx.insert(s.loyaltyLedger).values({
      customerId,
      points: pointsDelta,
      reason: "adjustment",
      idempotencyKey: idemKey,
      actorId: actorUserId(actor),
    });

    const [updated] = await tx
      .update(s.customers)
      .set({ pointsBalance: sql`${s.customers.pointsBalance} + ${pointsDelta}` })
      .where(eq(s.customers.id, customerId))
      .returning();

    await audit(tx, actor, {
      action: "customer.points_adjusted",
      entityType: "customer",
      entityId: customerId,
      after: { delta: pointsDelta, reason: reasonDescription, newBalance: updated.pointsBalance },
    });

    return updated;
  });
}

/* ---------------- Customer Feedback ---------------- */

export async function listFeedback(db: DbOrTx, businessId: string) {
  return db
    .select({
      id: s.feedback.id,
      rating: s.feedback.rating,
      comment: s.feedback.comment,
      source: s.feedback.source,
      orderId: s.feedback.orderId,
      orderNumber: s.orders.orderNumber,
      customerName: s.customers.name,
      customerPhone: s.customers.phone,
      createdAt: s.feedback.createdAt,
    })
    .from(s.feedback)
    .leftJoin(s.orders, eq(s.orders.id, s.feedback.orderId))
    .leftJoin(s.customers, eq(s.customers.id, s.feedback.customerId))
    .where(eq(s.feedback.businessId, businessId))
    .orderBy(desc(s.feedback.createdAt))
    .limit(100);
}

export async function recordFeedback(
  db: DbOrTx,
  input: { businessId: string; orderId?: string; customerId?: string; rating: number; comment?: string; source?: string },
) {
  if (input.rating < 1 || input.rating > 5) throw invalid("Rating must be between 1 and 5");

  const [row] = await db
    .insert(s.feedback)
    .values({
      businessId: input.businessId,
      orderId: input.orderId ?? null,
      customerId: input.customerId ?? null,
      rating: input.rating,
      comment: input.comment ?? null,
      source: input.source ?? "qr",
    })
    .returning();

  return row;
}

/** Marketing opt-out. Keeps the customer and their loyalty; stops consented marketing. */
export async function unsubscribeCustomer(db: Db, actor: Actor, customerId: string) {
  assertCan(actor, "customers.manage");
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(s.customers)
      .set({ marketingConsent: false, unsubscribedAt: new Date() })
      .where(and(eq(s.customers.id, customerId), eq(s.customers.businessId, actor.businessId)))
      .returning();
    if (!row) throw notFound("Customer");
    await audit(tx, actor, { action: "customer.unsubscribed", entityType: "customer", entityId: customerId });
  });
}

/** Stops marketing to several customers at once (bulk action on the directory). */
export async function bulkUnsubscribeCustomers(db: Db, actor: Actor, customerIds: string[]) {
  assertCan(actor, "customers.manage");
  if (!customerIds.length) return 0;
  return db.transaction(async (tx) => {
    const rows = await tx
      .update(s.customers)
      .set({ marketingConsent: false, unsubscribedAt: new Date() })
      .where(and(eq(s.customers.businessId, actor.businessId), inArray(s.customers.id, customerIds), eq(s.customers.marketingConsent, true)))
      .returning({ id: s.customers.id });
    if (rows.length) await audit(tx, actor, { action: "customer.bulk_unsubscribed", entityType: "customer", summary: `Unsubscribed ${rows.length} customers from marketing` });
    return rows.length;
  });
}

/**
 * Data-deletion request: removes personal data from the customer record and from name/phone
 * snapshots on their past orders. Orders, amounts and tax records are kept (needed for accounts).
 */
export async function anonymizeCustomer(db: Db, actor: Actor, customerId: string, reason: string) {
  assertCan(actor, "customers.manage");
  if (reason.trim().length < 3) throw invalid("Record why (e.g. customer request on date).");
  await db.transaction(async (tx) => {
    const [row] = await tx.select().from(s.customers).where(and(eq(s.customers.id, customerId), eq(s.customers.businessId, actor.businessId))).for("update");
    if (!row) throw notFound("Customer");
    if (row.anonymizedAt) throw invalid("Already anonymised.");
    await tx
      .update(s.customers)
      .set({ name: null, phone: null, email: null, birthday: null, notes: null, referralCode: null, marketingConsent: false, consentAt: null, consentSource: null, unsubscribedAt: new Date(), pointsBalance: 0, anonymizedAt: new Date() })
      .where(eq(s.customers.id, customerId));
    await tx.update(s.orders).set({ customerName: null, customerPhone: null }).where(eq(s.orders.customerId, customerId));
    await tx.update(s.feedback).set({ comment: null }).where(eq(s.feedback.customerId, customerId));
    // Audit without the personal data itself.
    await audit(tx, actor, { action: "customer.anonymized", entityType: "customer", entityId: customerId, summary: reason.trim() });
  });
}
