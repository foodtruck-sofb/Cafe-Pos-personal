import { cache } from "react";
import { revalidatePath } from "next/cache";
import { and, asc, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import sharp from "sharp";
import { z } from "zod";
import { sniff } from "../uploads";
import type { Db, DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { assertCan, type Actor, type PublicActor } from "../actor";
import { audit } from "../audit";
import { invalid, notFound } from "../errors";
import { enforceRateLimit } from "../rate-limit";
import { cached, invalidateCachePrefix } from "../cache";
import { mergeWebsiteConfig, resolveDeliveryArea, WebsiteConfigSchema, type WebsiteConfig } from "@/lib/website-config";
import { getChannelByCode, getSettings } from "./business";
import { loadChannelMenu } from "./menu";
import { getDirectUpiConfig, getRazorpayConfig, getYoupiConfig } from "./integrations/service";
import { razorpayCreateOrder, verifyCheckoutSignature } from "./integrations/razorpay";
import { youpiCreatePaymentSession, youpiFetchPaymentStatus } from "./integrations/youpi";
import { refreshPaymentStatus } from "./payments";
import { transitionOrder } from "./orders/lifecycle";
import { evaluateCoupon } from "./promotions";
import { normalizePhone, upsertCustomerByPhone } from "./customers";
import { syncAndAwardCompletedPunchCards } from "./punch-rewards";
import { listOrderReviewsMap, listPublicReviews } from "./reviews";
import { createOrder, OrderItemInput } from "./orders/create";

export async function getPrimaryBusinessId(db: DbOrTx): Promise<string | null> {
  const [biz] = await db.select({ id: s.businesses.id }).from(s.businesses).limit(1);
  return biz?.id ?? null;
}

export async function getWebsiteConfig(db: DbOrTx, businessId: string): Promise<WebsiteConfig> {
  const [settings] = await db
    .select({ displayName: s.businessSettings.displayName, logoUrl: s.businessSettings.logoUrl, phone: s.businessSettings.phone, email: s.businessSettings.email, addressLine: s.businessSettings.addressLine })
    .from(s.businessSettings)
    .where(eq(s.businessSettings.businessId, businessId))
    .limit(1);

  const [row] = await db
    .select({ config: s.websiteConfig.config })
    .from(s.websiteConfig)
    .where(eq(s.websiteConfig.businessId, businessId))
    .limit(1);

  const merged = mergeWebsiteConfig(row?.config, settings?.displayName ?? "ASH & FLAMES");
  if (!merged.brand.logoUrl && settings?.logoUrl) merged.brand.logoUrl = settings.logoUrl;
  if (!merged.contact.phone && settings?.phone) merged.contact.phone = settings.phone;
  if (!merged.contact.email && settings?.email) merged.contact.email = settings.email;
  if (!merged.contact.address && settings?.addressLine) merged.contact.address = settings.addressLine;
  return merged;
}

export async function saveWebsiteConfig(db: Db, actor: Actor, raw: unknown): Promise<WebsiteConfig> {
  assertCan(actor, "website.manage");
  const parsed = WebsiteConfigSchema.parse(raw);
  await db.transaction(async (tx) => {
    await tx
      .insert(s.websiteConfig)
      .values({
        businessId: actor.businessId,
        config: parsed,
        updatedBy: actor.kind === "user" ? actor.userId : null,
      })
      .onConflictDoUpdate({
        target: s.websiteConfig.businessId,
        set: {
          config: parsed,
          updatedBy: actor.kind === "user" ? actor.userId : null,
          updatedAt: new Date(),
        },
      });
    await audit(tx, actor, {
      action: "website.config.updated",
      entityType: "website_config",
      entityId: actor.businessId,
      summary: `Updated customer website configuration (${parsed.customPages.length} custom pages)`,
    });
  });
  invalidateCachePrefix("website:");
  try {
    revalidatePath("/onlineorders", "layout");
  } catch {
    // Ignore outside Next.js request/action context (e.g. Vitest)
  }
  return parsed;
}

/* ---------------- Meal Pass Plans & Customer Passes ---------------- */

export const MealPassPlanInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300).nullish(),
  mealsCount: z.number().int().min(2).max(60),
  pricePaise: z.number().int().positive(),
  savingsText: z.string().trim().max(60).nullish(),
  badgeText: z.string().trim().max(40).nullish(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

export async function listMealPassPlans(db: DbOrTx, businessId: string, opts?: { activeOnly?: boolean }) {
  return db
    .select()
    .from(s.mealPassPlans)
    .where(and(eq(s.mealPassPlans.businessId, businessId), opts?.activeOnly ? eq(s.mealPassPlans.isActive, true) : undefined))
    .orderBy(asc(s.mealPassPlans.sortOrder), asc(s.mealPassPlans.pricePaise));
}

export async function saveMealPassPlan(db: Db, actor: Actor, raw: z.input<typeof MealPassPlanInput>) {
  assertCan(actor, "website.manage");
  const input = MealPassPlanInput.parse(raw);
  return db.transaction(async (tx) => {
    if (input.id) {
      const [existing] = await tx
        .select()
        .from(s.mealPassPlans)
        .where(and(eq(s.mealPassPlans.id, input.id), eq(s.mealPassPlans.businessId, actor.businessId)));
      if (!existing) throw notFound("Meal pass plan");
      const [updated] = await tx
        .update(s.mealPassPlans)
        .set({
          name: input.name,
          description: input.description ?? null,
          mealsCount: input.mealsCount,
          pricePaise: input.pricePaise,
          savingsText: input.savingsText ?? null,
          badgeText: input.badgeText ?? null,
          isActive: input.isActive,
          sortOrder: input.sortOrder,
        })
        .where(eq(s.mealPassPlans.id, input.id))
        .returning();
      return updated;
    }
    const [created] = await tx
      .insert(s.mealPassPlans)
      .values({
        businessId: actor.businessId,
        name: input.name,
        description: input.description ?? null,
        mealsCount: input.mealsCount,
        pricePaise: input.pricePaise,
        savingsText: input.savingsText ?? null,
        badgeText: input.badgeText ?? null,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      })
      .returning();
    return created;
  }).then((res) => {
    invalidateCachePrefix("website:");
    return res;
  });
}

export async function deleteMealPassPlan(db: Db, actor: Actor, planId: string) {
  assertCan(actor, "website.manage");
  await db
    .update(s.mealPassPlans)
    .set({ isActive: false })
    .where(and(eq(s.mealPassPlans.id, planId), eq(s.mealPassPlans.businessId, actor.businessId)));
  invalidateCachePrefix("website:");
}

export async function listCustomerMealPasses(db: DbOrTx, businessId: string) {
  return db
    .select({
      id: s.customerMealPasses.id,
      customerId: s.customerMealPasses.customerId,
      customerName: s.customers.name,
      customerPhone: s.customers.phone,
      planName: s.customerMealPasses.planName,
      totalMeals: s.customerMealPasses.totalMeals,
      remainingMeals: s.customerMealPasses.remainingMeals,
      status: s.customerMealPasses.status,
      createdAt: s.customerMealPasses.createdAt,
    })
    .from(s.customerMealPasses)
    .innerJoin(s.customers, eq(s.customers.id, s.customerMealPasses.customerId))
    .where(eq(s.customerMealPasses.businessId, businessId))
    .orderBy(desc(s.customerMealPasses.createdAt))
    .limit(100);
}

export async function activateMealPass(db: Db, actor: Actor, passId: string) {
  assertCan(actor, "customers.manage");
  const [updated] = await db
    .update(s.customerMealPasses)
    .set({ status: "active" })
    .where(and(eq(s.customerMealPasses.id, passId), eq(s.customerMealPasses.businessId, actor.businessId)))
    .returning();
  if (!updated) throw notFound("Meal pass");
  return updated;
}

export async function redeemMealPassPunch(db: Db, actor: Actor, passId: string) {
  assertCan(actor, "customers.manage");
  return db.transaction(async (tx) => {
    const [pass] = await tx
      .select()
      .from(s.customerMealPasses)
      .where(and(eq(s.customerMealPasses.id, passId), eq(s.customerMealPasses.businessId, actor.businessId)))
      .for("update");
    if (!pass) throw notFound("Meal pass");
    if (pass.status !== "active" || pass.remainingMeals <= 0) {
      throw invalid("This meal pass is not active or has no meals remaining.");
    }
    const nextMeals = pass.remainingMeals - 1;
    const [updated] = await tx
      .update(s.customerMealPasses)
      .set({
        remainingMeals: nextMeals,
        status: nextMeals === 0 ? "exhausted" : "active",
      })
      .where(eq(s.customerMealPasses.id, passId))
      .returning();
    return updated;
  });
}

export async function requestPublicMealPass(
  db: Db,
  businessId: string,
  ip: string | null,
  raw: { planId: string; customerName: string; customerPhone: string },
) {
  const siteCfg = await getWebsiteConfig(db, businessId);
  if (!siteCfg.offlineMode.isLive) throw invalid("Online ordering is currently paused. Check back soon!");
  await enforceRateLimit(db, `meal-pass:${ip ?? "unknown"}`, 6, 10 * 60, "Too many pass requests. Please ask at the counter.");
  const phone = normalizePhone(raw.customerPhone);
  if (phone.length < 7) throw invalid("Enter a valid phone number.");
  const [plan] = await db
    .select()
    .from(s.mealPassPlans)
    .where(and(eq(s.mealPassPlans.id, raw.planId), eq(s.mealPassPlans.businessId, businessId), eq(s.mealPassPlans.isActive, true)));
  if (!plan) throw notFound("Meal pass plan");

  return db.transaction(async (tx) => {
    const customerId = await upsertCustomerByPhone(tx, businessId, {
      phone,
      name: raw.customerName.trim() || undefined,
      marketingConsent: true,
      consentSource: "website_pass",
    });
    const [pass] = await tx
      .insert(s.customerMealPasses)
      .values({
        businessId,
        customerId,
        planId: plan.id,
        planName: plan.name,
        totalMeals: plan.mealsCount,
        remainingMeals: plan.mealsCount,
        status: "pending_payment",
      })
      .returning();
    return { pass, plan };
  });
}

/* ---------------- Public Website Bundle & Customer Portal ---------------- */

export const getPublicWebsiteBundle = cache(async (db: Db) => {
  return cached("website:public-bundle", 60_000, () => loadPublicWebsiteBundleUncached(db));
});

async function loadPublicWebsiteBundleUncached(db: Db) {
  const businessId = await getPrimaryBusinessId(db);
  if (!businessId) return null;

  const [settings, config] = await Promise.all([
    getSettings(db, businessId),
    getWebsiteConfig(db, businessId),
  ]);
  const now = new Date();

  let qrChannel: typeof s.salesChannels.$inferSelect | null = null;
  try {
    qrChannel = await getChannelByCode(db, businessId, "qr");
  } catch {
    const [fallback] = await db
      .select()
      .from(s.salesChannels)
      .where(and(eq(s.salesChannels.businessId, businessId), eq(s.salesChannels.isActive, true)))
      .limit(1);
    qrChannel = fallback ?? null;
  }

  const [menu, directUpi, razorpayCfg, youpiCfg, activeLocations, upcomingEvents, activeCoupons, plans, legacyFeedback, publicReviewsData] = await Promise.all([
    qrChannel ? loadChannelMenu(db, businessId, qrChannel.id, { includeUnavailable: true }) : Promise.resolve(null),
    getDirectUpiConfig(db, businessId),
    getRazorpayConfig(db, businessId),
    getYoupiConfig(db, businessId),
    db.select().from(s.locations).where(and(eq(s.locations.businessId, businessId), eq(s.locations.isActive, true))).orderBy(asc(s.locations.name)),
    db
      .select({
        id: s.events.id,
        name: s.events.name,
        kind: s.events.kind,
        startsAt: s.events.startsAt,
        endsAt: s.events.endsAt,
        status: s.events.status,
        locationName: s.locations.name,
        locationAddress: s.locations.address,
      })
      .from(s.events)
      .leftJoin(s.locations, eq(s.locations.id, s.events.locationId))
      .where(and(eq(s.events.businessId, businessId), gte(s.events.endsAt, now), inArray(s.events.status, ["confirmed", "quoted", "inquiry"])))
      .orderBy(asc(s.events.startsAt))
      .limit(8),
    db
      .select({
        id: s.coupons.id,
        code: s.coupons.code,
        name: s.coupons.name,
        kind: s.coupons.kind,
        value: s.coupons.value,
        maxDiscountPaise: s.coupons.maxDiscountPaise,
        minOrderPaise: s.coupons.minOrderPaise,
        endsAt: s.coupons.endsAt,
      })
      .from(s.coupons)
      .where(
        and(
          eq(s.coupons.businessId, businessId),
          eq(s.coupons.isActive, true),
          or(isNull(s.coupons.startsAt), sql`${s.coupons.startsAt} <= ${now}`),
          or(isNull(s.coupons.endsAt), sql`${s.coupons.endsAt} > ${now}`),
        ),
      )
      .orderBy(desc(s.coupons.createdAt))
      .limit(12),
    listMealPassPlans(db, businessId, { activeOnly: true }),
    db
      .select({
        id: s.feedback.id,
        rating: s.feedback.rating,
        comment: s.feedback.comment,
        customerName: s.customers.name,
        createdAt: s.feedback.createdAt,
      })
      .from(s.feedback)
      .leftJoin(s.customers, eq(s.customers.id, s.feedback.customerId))
      .where(and(eq(s.feedback.businessId, businessId), gte(s.feedback.rating, 4)))
      .orderBy(desc(s.feedback.createdAt))
      .limit(6),
    listPublicReviews(db, businessId, 12),
  ]);

  const hiddenCats = new Set(config.menuVisibility.hiddenCategoryIds);
  const hiddenProds = new Set(config.menuVisibility.hiddenProductIds);
  const filteredMenu = menu
    ? {
        ...menu,
        categories: menu.categories
          .filter((c) => !hiddenCats.has(c.id))
          .map((c) => ({
            ...c,
            products: c.products.filter((p) => !hiddenProds.has(p.id)),
          }))
          .filter((c) => c.products.length > 0),
      }
    : null;

  return {
    businessId,
    channelId: qrChannel?.id ?? null,
    settings: {
      displayName: settings.displayName,
      currency: settings.currency,
      locale: settings.locale,
      operatingHours: settings.operatingHours,
      loyaltyEnabled: settings.loyaltyEnabled,
      loyaltyPointsPer100Paise: settings.loyaltyPointsPer100Paise,
      loyaltyPointValuePaise: settings.loyaltyPointValuePaise,
      qrSendToKitchenBeforePayment: settings.qrSendToKitchenBeforePayment,
    },
    config,
    menu: filteredMenu,
    directUpi: config.checkout.allowDirectUpi ? directUpi : null,
    razorpayEnabled: config.checkout.allowRazorpay && Boolean(razorpayCfg),
    youpiEnabled: config.checkout.allowYoupi && Boolean(youpiCfg),
    locations: activeLocations,
    events: upcomingEvents,
    coupons: activeCoupons,
    mealPassPlans: plans,
    recentFeedback:
      publicReviewsData.reviews.length > 0
        ? publicReviewsData.reviews
        : legacyFeedback
            .filter((f) => f.comment && f.comment.trim().length > 0)
            .map((f) => ({
              id: f.id,
              orderId: null,
              orderNumber: null,
              customerName: f.customerName || "Verified Guest",
              foodRating: f.rating,
              deliveryRating: null,
              rating: f.rating,
              comment: f.comment || "",
              source: "qr" as const,
              isVerified: true,
              isFeatured: false,
              adminReply: null,
              createdAt: f.createdAt.toISOString(),
            })),
    reviewStats: publicReviewsData.stats,
  };
}

type PortalCustomerRow = {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  birthday: string | null;
  marketingConsent: boolean;
  pointsBalance: number;
  referralCode: string | null;
};

async function buildCustomerPortal(db: Db, businessId: string, cust: PortalCustomerRow) {
  const settings = await getSettings(db, businessId);
  const config = await getWebsiteConfig(db, businessId);
  const punchTarget = config.pages.rewards.punchCardTarget || 5;

  let anniversary: string | null = null;
  let specialOccasions: Array<{ id: string; occasion: string; date: string; forWhom?: string; note?: string }> = [];
  try {
    const [acc] = await db
      .select({
        anniversary: s.customerAccounts.anniversary,
        specialOccasions: s.customerAccounts.specialOccasions,
      })
      .from(s.customerAccounts)
      .where(and(eq(s.customerAccounts.businessId, businessId), eq(s.customerAccounts.customerId, cust.id)))
      .limit(1);
    if (acc) {
      anniversary = acc.anniversary ?? null;
      specialOccasions = Array.isArray(acc.specialOccasions) ? acc.specialOccasions : [];
    }
  } catch {
    // customer_accounts may not exist yet in older test DBs or unmigrated instances
  }

  const [orderCountRow] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(s.orders)
    .where(
      and(
        eq(s.orders.businessId, businessId),
        eq(s.orders.customerId, cust.id),
        sql`${s.orders.status} != 'cancelled'`,
        sql`${s.orders.totalPaise} > 0`,
      ),
    );

  const totalOrders = orderCountRow?.n ?? 0;
  const completedCards = Math.floor(totalOrders / punchTarget);
  const punchState = await syncAndAwardCompletedPunchCards(
    db,
    businessId,
    cust.id,
    completedCards,
    config.pages.rewards.punchCardRewardPool ?? [],
  ).catch(() => ({ customReward: null, awardedRewards: [] }));

  const recentOrderRows = await db
    .select({
      id: s.orders.id,
      orderNumber: s.orders.orderNumber,
      publicToken: s.orders.publicToken,
      fulfillment: s.orders.fulfillment,
      paymentStatus: s.orders.paymentStatus,
      subtotalPaise: s.orders.subtotalPaise,
      discountPaise: s.orders.discountPaise,
      chargesPaise: s.orders.chargesPaise,
      taxPaise: s.orders.taxPaise,
      totalPaise: s.orders.totalPaise,
      couponCode: s.orders.couponCode,
      deliveryAddress: s.orders.deliveryAddress,
      status: s.orders.status,
      placedAt: s.orders.placedAt,
      completedAt: s.orders.completedAt,
    })
    .from(s.orders)
    .where(and(eq(s.orders.businessId, businessId), eq(s.orders.customerId, cust.id), sql`${s.orders.status} != 'cancelled'`))
    .orderBy(desc(s.orders.placedAt))
    .limit(10);

  const activeOrderRows = await db
    .select({
      id: s.orders.id,
      orderNumber: s.orders.orderNumber,
      publicToken: s.orders.publicToken,
      fulfillment: s.orders.fulfillment,
      paymentStatus: s.orders.paymentStatus,
      totalPaise: s.orders.totalPaise,
      status: s.orders.status,
      placedAt: s.orders.placedAt,
    })
    .from(s.orders)
    .where(
      and(
        eq(s.orders.businessId, businessId),
        eq(s.orders.customerId, cust.id),
        sql`${s.orders.status} NOT IN ('completed', 'cancelled')`,
      ),
    )
    .orderBy(desc(s.orders.placedAt))
    .limit(5);

  const recentOrderIds = recentOrderRows.map((o) => o.id);
  const itemRows = recentOrderIds.length
    ? await db
        .select({
          id: s.orderItems.id,
          orderId: s.orderItems.orderId,
          productId: s.orderItems.productId,
          variantId: s.orderItems.variantId,
          name: s.orderItems.name,
          variantName: s.orderItems.variantName,
          unitPricePaise: s.orderItems.unitPricePaise,
          quantity: s.orderItems.quantity,
        })
        .from(s.orderItems)
        .where(inArray(s.orderItems.orderId, recentOrderIds))
    : [];

  const orderItemIds = itemRows.map((i) => i.id);
  const modRows = orderItemIds.length
    ? await db
        .select({
          orderItemId: s.orderItemModifiers.orderItemId,
          modifierOptionId: s.orderItemModifiers.modifierOptionId,
        })
        .from(s.orderItemModifiers)
        .where(inArray(s.orderItemModifiers.orderItemId, orderItemIds))
    : [];

  const modsByItem = new Map<string, string[]>();
  for (const m of modRows) {
    if (!m.modifierOptionId) continue;
    const arr = modsByItem.get(m.orderItemId) ?? [];
    arr.push(m.modifierOptionId);
    modsByItem.set(m.orderItemId, arr);
  }

  const chargeRows = recentOrderIds.length
    ? await db
        .select({
          orderId: s.orderCharges.orderId,
          name: s.orderCharges.name,
          amountPaise: s.orderCharges.amountPaise,
        })
        .from(s.orderCharges)
        .where(inArray(s.orderCharges.orderId, recentOrderIds))
    : [];

  const passes = await db
    .select({
      id: s.customerMealPasses.id,
      planName: s.customerMealPasses.planName,
      totalMeals: s.customerMealPasses.totalMeals,
      remainingMeals: s.customerMealPasses.remainingMeals,
      status: s.customerMealPasses.status,
    })
    .from(s.customerMealPasses)
    .where(and(eq(s.customerMealPasses.customerId, cust.id), inArray(s.customerMealPasses.status, ["active", "pending_payment"])))
    .orderBy(desc(s.customerMealPasses.createdAt));

  const [refStats] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(s.customers)
    .where(and(eq(s.customers.businessId, businessId), eq(s.customers.referredBy, cust.id)));

  const [refPts] = await db
    .select({ total: sql<number>`coalesce(sum(${s.loyaltyLedger.points}), 0)::int` })
    .from(s.loyaltyLedger)
    .where(and(eq(s.loyaltyLedger.customerId, cust.id), eq(s.loyaltyLedger.reason, "referral")));

  const orderReviewsMap = await listOrderReviewsMap(
    db,
    businessId,
    recentOrderRows.map((o) => o.id),
  );

  return {
    customerId: cust.id,
    fullName: cust.name ?? "Customer",
    firstName: cust.name?.split(" ")[0] ?? "Guest",
    phone: cust.phone ?? "",
    email: cust.email ?? "",
    birthday: cust.birthday ?? null,
    anniversary,
    specialOccasions,
    marketingConsent: cust.marketingConsent,
    pointsBalance: cust.pointsBalance,
    pointsValuePaise: cust.pointsBalance * settings.loyaltyPointValuePaise,
    loyaltyEnabled: settings.loyaltyEnabled,
    referralCode: cust.referralCode,
    referralCount: refStats?.count ?? 0,
    referralPointsEarned: refPts?.total ?? 0,
    totalOrders,
    punchProgress: totalOrders % punchTarget,
    punchTarget,
    completedCards,
    customPunchReward: punchState.customReward,
    awardedPunchRewards: punchState.awardedRewards,
    passes,
    activeOrders: activeOrderRows.map((o) => ({
      ...o,
      placedAt: o.placedAt.toISOString(),
    })),
    recentOrders: recentOrderRows.map((o) => ({
      ...o,
      placedAt: o.placedAt.toISOString(),
      completedAt: o.completedAt ? o.completedAt.toISOString() : null,
      review: orderReviewsMap.get(o.id) ?? null,
      charges: chargeRows
        .filter((c) => c.orderId === o.id)
        .map((c) => ({ name: c.name, amountPaise: c.amountPaise })),
      items: itemRows
        .filter((i) => i.orderId === o.id && i.variantId)
        .map((i) => ({
          productId: i.productId ?? i.variantId!,
          variantId: i.variantId!,
          name: i.name,
          variantName: i.variantName ?? "Regular",
          unitPricePaise: i.unitPricePaise,
          quantity: i.quantity,
          modifierOptionIds: modsByItem.get(i.id) ?? [],
        })),
    })),
  };
}

export async function getCustomerPortalById(db: Db, businessId: string, customerId: string) {
  const [cust] = await db
    .select({
      id: s.customers.id,
      name: s.customers.name,
      phone: s.customers.phone,
      email: s.customers.email,
      birthday: s.customers.birthday,
      marketingConsent: s.customers.marketingConsent,
      pointsBalance: s.customers.pointsBalance,
      referralCode: s.customers.referralCode,
    })
    .from(s.customers)
    .where(and(eq(s.customers.businessId, businessId), eq(s.customers.id, customerId), isNull(s.customers.anonymizedAt)))
    .limit(1);

  if (!cust) return null;
  return buildCustomerPortal(db, businessId, cust);
}

export async function lookupCustomerPortalByPhone(db: Db, businessId: string, rawPhone: string) {
  const phone = normalizePhone(rawPhone);
  if (phone.length < 7) return null;

  const [cust] = await db
    .select({
      id: s.customers.id,
      name: s.customers.name,
      phone: s.customers.phone,
      email: s.customers.email,
      birthday: s.customers.birthday,
      marketingConsent: s.customers.marketingConsent,
      pointsBalance: s.customers.pointsBalance,
      referralCode: s.customers.referralCode,
    })
    .from(s.customers)
    .where(and(eq(s.customers.businessId, businessId), eq(s.customers.phone, phone), isNull(s.customers.anonymizedAt)))
    .limit(1);

  if (!cust) return null;
  return buildCustomerPortal(db, businessId, cust);
}

export async function previewPublicCoupon(
  db: Db,
  businessId: string,
  input: { code: string; channelId: string; subtotalPaise: number; customerPhone?: string },
) {
  let customerId: string | null = null;
  if (input.customerPhone) {
    const phone = normalizePhone(input.customerPhone);
    const [c] = await db
      .select({ id: s.customers.id })
      .from(s.customers)
      .where(and(eq(s.customers.businessId, businessId), eq(s.customers.phone, phone)))
      .limit(1);
    customerId = c?.id ?? null;
  }
  return db.transaction((tx) =>
    evaluateCoupon(tx, businessId, input.code, {
      channelId: input.channelId,
      subtotalPaise: input.subtotalPaise,
      customerId,
      at: new Date(),
      allowGuestPreview: true,
    }),
  );
}

export async function joinPublicRewards(
  db: Db,
  businessId: string,
  ip: string | null,
  raw: { name: string; phone: string },
) {
  await enforceRateLimit(db, `join-rewards:${ip ?? "unknown"}`, 10, 10 * 60, "Too many attempts. Please try again shortly.");
  const phone = normalizePhone(raw.phone);
  if (phone.length < 7) throw invalid("Enter a valid mobile number.");
  const name = raw.name.trim();
  if (!name) throw invalid("Enter your name.");

  await db.transaction((tx) =>
    upsertCustomerByPhone(tx, businessId, {
      phone,
      name,
      marketingConsent: true,
      consentSource: "website_rewards",
    }),
  );
  return lookupCustomerPortalByPhone(db, businessId, phone);
}

export async function validatePublicReferralCode(
  db: Db,
  businessId: string,
  code: string,
  customerPhone?: string,
): Promise<{ valid: true; referrerName: string; bonusPoints: number } | { valid: false; error: string }> {
  const clean = code.trim().toUpperCase();
  if (clean.length < 4) return { valid: false, error: "Enter a valid referral code." };
  const [referrer] = await db
    .select({ id: s.customers.id, name: s.customers.name, phone: s.customers.phone })
    .from(s.customers)
    .where(and(eq(s.customers.businessId, businessId), eq(s.customers.referralCode, clean), isNull(s.customers.anonymizedAt)))
    .limit(1);
  if (!referrer) return { valid: false, error: "Referral code not found." };
  if (customerPhone && referrer.phone && normalizePhone(customerPhone) === referrer.phone) {
    return { valid: false, error: "You cannot use your own referral code." };
  }
  const cfg = await getWebsiteConfig(db, businessId);
  return {
    valid: true,
    referrerName: referrer.name?.split(" ")[0] ?? "a friend",
    bonusPoints: cfg.pages.offers.referralBonusPoints,
  };
}

export const WebOrderInput = z.object({
  idempotencyKey: z.string().min(8).max(100),
  items: z.array(OrderItemInput).min(1).max(30),
  customerName: z.string().trim().min(1, "Enter a name for pickup").max(60),
  customerPhone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ]{7,16}$/, "Enter a valid phone number")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  customerEmail: z
    .string()
    .trim()
    .email("Enter a valid email")
    .max(120)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  customerBirthday: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid birthday")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  marketingConsent: z.boolean().default(false),
  notes: z.string().trim().max(200).optional(),
  couponCode: z.string().trim().max(40).optional(),
  loyaltyPointsToRedeem: z.number().int().min(0).max(100_000).default(0),
  referralCode: z.string().trim().max(30).optional(),
  fulfillment: z.enum(["pickup", "delivery", "dine_in"]).default("pickup"),
  deliveryAddress: z.string().trim().max(300).optional(),
  deliveryLandmark: z.string().trim().max(120).optional(),
  deliveryPincode: z.string().trim().max(20).optional(),
  deliveryAreaId: z.string().trim().max(60).optional(),
  selectedMilestoneId: z.string().trim().max(60).optional(),
  paymentMethod: z.enum(["online", "counter"]).optional(),
  leaveAtDoor: z.boolean().default(false),
  substitutionPreference: z.enum(["call_me", "swap_similar", "remove"]).optional(),
  mapsLocationUrl: z.string().trim().max(300).optional(),
  paymentScreenshotUrl: z.string().trim().max(300).optional(),
  tipPaise: z.number().int().min(0).max(50_000).default(0),
  scheduledFor: z.string().trim().max(40).optional(),
  cutleryRequested: z.boolean().default(false),
});

export async function placeWebsiteOrder(
  db: Db,
  input: { businessId: string; ip: string | null; order: z.input<typeof WebOrderInput>; authenticatedCustomerId?: string },
) {
  const siteCfg = await getWebsiteConfig(db, input.businessId);
  if (!siteCfg.offlineMode.isLive) throw invalid("Online ordering is currently paused. Check back soon!");
  await enforceRateLimit(db, `web-order:${input.ip ?? "unknown"}`, 8, 10 * 60, "Too many orders from this device. Please order at the counter.");
  const o = WebOrderInput.parse(input.order);

  // Validate fulfillment mode against Website Studio settings
  if (o.fulfillment === "pickup" && !siteCfg.checkout.enablePickup) {
    throw invalid("Self pickup is currently disabled.");
  }
  let resolvedArea = { area: null as { id: string; areaName: string } | null, feePaise: siteCfg.checkout.deliveryFeePaise, freeAbovePaise: siteCfg.checkout.freeDeliveryThresholdPaise, serviceable: true };
  if (o.fulfillment === "delivery") {
    if (!siteCfg.checkout.enableHomeDelivery) throw invalid("Home delivery is currently unavailable.");
    if (!o.deliveryAddress || o.deliveryAddress.trim().length < 5) {
      throw invalid("Enter your complete delivery address.");
    }
    if (!o.customerPhone) {
      throw invalid("Mobile number is required for home delivery.");
    }
    resolvedArea = resolveDeliveryArea(siteCfg.checkout, { areaId: o.deliveryAreaId, pincode: o.deliveryPincode });
    if (!resolvedArea.serviceable) {
      throw invalid("Sorry, we don't deliver to this area/pincode yet. You can request this pincode or choose Self Pickup.");
    }
  }
  if (o.fulfillment === "dine_in" && !siteCfg.checkout.enableDineIn) {
    throw invalid("Dine-in ordering is currently unavailable.");
  }

  let scheduledForDate: Date | undefined;
  if (o.scheduledFor) {
    if (!siteCfg.checkout.enableScheduledOrders) throw invalid("Scheduled ordering is disabled.");
    const parsed = new Date(o.scheduledFor);
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() < Date.now() - 60_000) {
      throw invalid("Choose a valid future time slot.");
    }
    scheduledForDate = parsed;
  }

  const tipPaise = siteCfg.checkout.enableTipping ? o.tipPaise : 0;
  const isCodDelivery = o.fulfillment === "delivery" && o.paymentMethod === "counter";
  const codFeePaise = isCodDelivery ? siteCfg.checkout.codFeePaise : 0;
  const codMaxLimitPaise = isCodDelivery ? siteCfg.checkout.codMaxLimitPaise : 0;

  const extraNotes = [
    o.notes,
    resolvedArea.area ? `Area: ${resolvedArea.area.areaName}` : null,
    o.leaveAtDoor && siteCfg.checkout.leaveAtDoorEnabled ? "Leave at door" : null,
    o.substitutionPreference && siteCfg.checkout.substitutionPreferenceEnabled
      ? `If unavailable: ${o.substitutionPreference.replace("_", " ")}`
      : null,
    o.mapsLocationUrl ? `Map: ${o.mapsLocationUrl}` : null,
    o.paymentScreenshotUrl ? `Payment proof: ${o.paymentScreenshotUrl}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const settings = await getSettings(db, input.businessId);
  if ((o.loyaltyPointsToRedeem ?? 0) > 0) {
    const minRedeemPaise = siteCfg.pages.rewards.minLoyaltyRedeemPaise ?? 10_000;
    const redeemValuePaise = (o.loyaltyPointsToRedeem ?? 0) * settings.loyaltyPointValuePaise;
    if (minRedeemPaise > 0 && redeemValuePaise < minRedeemPaise) {
      throw invalid(`You need at least ₹${Math.round(minRedeemPaise / 100)} worth of points to redeem.`);
    }
  }
  const channel = await getChannelByCode(db, input.businessId, "qr");
  const actor: PublicActor = { kind: "public", businessId: input.businessId, ip: input.ip };

  const created = await createOrder(
    db,
    actor,
    {
      idempotencyKey: `web:${o.idempotencyKey}`,
      channelId: channel.id,
      items: o.items,
      customer: {
        name: o.customerName,
        phone: o.customerPhone,
        email: o.customerEmail,
        birthday: o.customerBirthday,
        marketingConsent: o.marketingConsent,
      },
      notes: extraNotes || undefined,
      couponCode: o.couponCode || undefined,
      loyaltyPointsToRedeem: o.loyaltyPointsToRedeem,
      fulfillment: o.fulfillment,
      deliveryAddress: o.fulfillment === "delivery" ? o.deliveryAddress : undefined,
      deliveryLandmark: o.fulfillment === "delivery" ? o.deliveryLandmark : undefined,
      deliveryPincode: o.fulfillment === "delivery" ? o.deliveryPincode : undefined,
      tipPaise,
      scheduledFor: scheduledForDate,
      cutleryRequested: siteCfg.checkout.enableCutleryOption ? o.cutleryRequested : false,
    },
    {
      source: "qr",
      sendToKitchenBeforePayment: settings.qrSendToKitchenBeforePayment,
      requirePositivePrices: true,
      deliveryRule:
        o.fulfillment === "delivery"
          ? {
              feePaise: resolvedArea.feePaise,
              freeThresholdPaise: resolvedArea.freeAbovePaise,
              minOrderPaise: siteCfg.checkout.minDeliveryOrderPaise,
              gstRateBps: siteCfg.checkout.deliveryGstRateBps,
            }
          : undefined,
      milestoneRule:
        siteCfg.checkout.milestones.length > 0
          ? {
              milestones: siteCfg.checkout.milestones,
              rule: siteCfg.checkout.milestoneRewardRule,
              selectedMilestoneId: o.selectedMilestoneId,
            }
          : undefined,
      codFeePaise,
      codMaxLimitPaise,
    },
  );

  // Apply referral bonus if a valid referral code was supplied and customer has phone
  if (o.referralCode && o.customerPhone && !created.duplicate) {
    const refCode = o.referralCode.trim().toUpperCase();
    const config = await getWebsiteConfig(db, input.businessId);
    const bonus = config.pages.offers.referralBonusPoints;
    if (bonus > 0) {
      await db.transaction(async (tx) => {
        const [referrer] = await tx
          .select({ id: s.customers.id })
          .from(s.customers)
          .where(and(eq(s.customers.businessId, input.businessId), eq(s.customers.referralCode, refCode)))
          .limit(1);
        const [orderRow] = await tx.select({ customerId: s.orders.customerId }).from(s.orders).where(eq(s.orders.id, created.id)).limit(1);
        if (referrer && orderRow?.customerId && referrer.id !== orderRow.customerId) {
          const [referee] = await tx.select({ referredBy: s.customers.referredBy }).from(s.customers).where(eq(s.customers.id, orderRow.customerId)).limit(1);
          if (referee && !referee.referredBy) {
            await tx.update(s.customers).set({ referredBy: referrer.id }).where(eq(s.customers.id, orderRow.customerId));
            const r1 = await tx
              .insert(s.loyaltyLedger)
              .values({ customerId: referrer.id, orderId: created.id, points: bonus, reason: "referral", idempotencyKey: `ref:${created.id}:referrer` })
              .onConflictDoNothing()
              .returning({ id: s.loyaltyLedger.id });
            if (r1.length) {
              await tx.update(s.customers).set({ pointsBalance: sql`${s.customers.pointsBalance} + ${bonus}` }).where(eq(s.customers.id, referrer.id));
            }
            const r2 = await tx
              .insert(s.loyaltyLedger)
              .values({ customerId: orderRow.customerId, orderId: created.id, points: bonus, reason: "referral", idempotencyKey: `ref:${created.id}:referee` })
              .onConflictDoNothing()
              .returning({ id: s.loyaltyLedger.id });
            if (r2.length) {
              await tx.update(s.customers).set({ pointsBalance: sql`${s.customers.pointsBalance} + ${bonus}` }).where(eq(s.customers.id, orderRow.customerId));
            }
          }
        }
      });
    }
  }

  return created;
}

export async function createWebsiteRazorpayPaymentOrder(
  db: Db,
  businessId: string,
  publicToken: string,
) {
  const creds = await getRazorpayConfig(db, businessId);
  if (!creds) throw invalid("Online Razorpay checkout is not configured.");
  const [order] = await db
    .select()
    .from(s.orders)
    .where(and(eq(s.orders.businessId, businessId), eq(s.orders.publicToken, publicToken)))
    .limit(1);
  if (!order) throw notFound("Order");
  const duePaise = order.totalPaise - order.paidPaise;
  if (duePaise <= 0) throw invalid("This order is already paid.");

  const settings = await getSettings(db, businessId);
  const rzOrder = await razorpayCreateOrder(creds, {
    amountPaise: duePaise,
    currency: settings.currency,
    receipt: order.orderNumber,
    notes: { orderId: order.id, orderNumber: order.orderNumber },
  });

  await db.insert(s.payments).values({
    businessId,
    orderId: order.id,
    method: "online",
    provider: "razorpay",
    providerOrderId: rzOrder.id,
    amountPaise: duePaise,
    currency: settings.currency,
    status: "pending",
    verification: "provider_api",
    idempotencyKey: `razorpay-order:${rzOrder.id}`,
  });

  return {
    keyId: creds.keyId,
    razorpayOrderId: rzOrder.id,
    amountPaise: duePaise,
    currency: settings.currency,
    orderNumber: order.orderNumber,
    businessName: settings.displayName,
    customerName: order.customerName ?? "Guest",
    customerPhone: order.customerPhone ?? "",
  };
}

export async function createWebsiteYoupiPaymentSession(
  db: Db,
  businessId: string,
  publicToken: string,
) {
  const creds = await getYoupiConfig(db, businessId);
  if (!creds) throw invalid("YouPI-PG verified UPI checkout is not configured.");
  const [order] = await db
    .select()
    .from(s.orders)
    .where(and(eq(s.orders.businessId, businessId), eq(s.orders.publicToken, publicToken)))
    .limit(1);
  if (!order) throw notFound("Order");
  const duePaise = order.totalPaise - order.paidPaise;
  if (duePaise <= 0) throw invalid("This order is already paid.");

  const settings = await getSettings(db, businessId);
  const session = await youpiCreatePaymentSession(creds, {
    orderId: order.id,
    orderNumber: order.orderNumber,
    publicToken,
    amountPaise: duePaise,
    currency: settings.currency,
    customerName: order.customerName,
    idempotencyKey: `youpi-session:${order.id}:${duePaise}`,
  });

  await db
    .insert(s.payments)
    .values({
      businessId,
      orderId: order.id,
      method: "upi",
      provider: "youpi",
      providerPaymentId: session.paymentId,
      amountPaise: duePaise,
      currency: settings.currency,
      status: "pending",
      verification: "provider_api",
      idempotencyKey: `youpi-session:${session.paymentId}`,
    })
    .onConflictDoNothing();

  return {
    paymentId: session.paymentId,
    checkoutUrl: session.checkoutUrl,
    upiUri: session.upiUri,
    qrDataUrl: session.qrDataUrl,
    amountPaise: duePaise,
    currency: settings.currency,
    orderNumber: order.orderNumber,
  };
}

export async function checkWebsiteYoupiPaymentStatus(
  db: Db,
  businessId: string,
  publicToken: string,
) {
  const creds = await getYoupiConfig(db, businessId);
  if (!creds) throw invalid("YouPI-PG is not configured.");
  const [order] = await db
    .select()
    .from(s.orders)
    .where(and(eq(s.orders.businessId, businessId), eq(s.orders.publicToken, publicToken)))
    .limit(1);
  if (!order) throw notFound("Order");
  if (order.paidPaise >= order.totalPaise && order.totalPaise > 0) {
    return { paid: true, status: order.status };
  }

  const [pending] = await db
    .select()
    .from(s.payments)
    .where(and(eq(s.payments.orderId, order.id), eq(s.payments.provider, "youpi"), eq(s.payments.status, "pending")))
    .limit(1);
  if (!pending?.providerPaymentId) {
    return { paid: false, status: order.status };
  }

  const remote = await youpiFetchPaymentStatus(creds, pending.providerPaymentId);
  const verifiedPaid =
    ["OBSERVED_SUCCESS", "RECONCILED", "SUCCESS", "PAID", "COMPLETED"].includes(remote.status) &&
    remote.method !== "COD" &&
    remote.method !== "CASH" &&
    (remote.amountPaise === undefined || remote.amountPaise === pending.amountPaise);

  if (!verifiedPaid) {
    return { paid: false, status: order.status, remoteStatus: remote.status };
  }

  return db.transaction(async (tx) => {
    await tx
      .update(s.payments)
      .set({
        status: "succeeded",
        reference: remote.utr || pending.providerPaymentId,
        verification: "provider_api",
        succeededAt: new Date(),
      })
      .where(eq(s.payments.id, pending.id));
    const st = await refreshPaymentStatus(tx, order.id);
    if (order.status === "pending_payment" && st.status === "paid") {
      await transitionOrder(tx, { kind: "provider", businessId, provider: "youpi" }, order.id, "confirmed", {
        reason: remote.utr ? `Verified UPI payment via YouPI-PG (UTR ${remote.utr})` : "Verified UPI payment via YouPI-PG API",
      });
    }
    return { paid: st.status === "paid", status: "confirmed" };
  });
}

export async function verifyWebsiteRazorpayPayment(
  db: Db,
  businessId: string,
  input: {
    publicToken: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  },
) {
  const creds = await getRazorpayConfig(db, businessId);
  if (!creds) throw invalid("Razorpay is not configured.");
  const valid = verifyCheckoutSignature(
    creds,
    input.razorpayOrderId,
    input.razorpayPaymentId,
    input.razorpaySignature,
  );
  if (!valid) throw invalid("Payment signature verification failed.");

  return db.transaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(s.orders)
      .where(and(eq(s.orders.businessId, businessId), eq(s.orders.publicToken, input.publicToken)))
      .for("update");
    if (!order) throw notFound("Order");

    const [already] = await tx
      .select({ id: s.payments.id })
      .from(s.payments)
      .where(and(eq(s.payments.provider, "razorpay"), eq(s.payments.providerPaymentId, input.razorpayPaymentId)));
    if (already) return { paid: true, status: order.status };

    const [pending] = await tx
      .select()
      .from(s.payments)
      .where(and(eq(s.payments.orderId, order.id), eq(s.payments.providerOrderId, input.razorpayOrderId), eq(s.payments.status, "pending")))
      .limit(1);

    if (pending) {
      await tx
        .update(s.payments)
        .set({
          status: "succeeded",
          providerPaymentId: input.razorpayPaymentId,
          reference: input.razorpayPaymentId,
          verification: "provider_api",
          succeededAt: new Date(),
        })
        .where(eq(s.payments.id, pending.id));
    }

    const st = await refreshPaymentStatus(tx, order.id);
    if (order.status === "pending_payment" && st.status === "paid") {
      await transitionOrder(tx, { kind: "provider", businessId, provider: "razorpay" }, order.id, "confirmed", {
        reason: "Online payment verified via Razorpay Checkout",
      });
      return { paid: true, status: "confirmed" };
    }
    return { paid: st.status === "paid", status: order.status };
  });
}

export async function uploadPublicPaymentProof(
  db: Db,
  businessId: string,
  ip: string | null,
  file: File,
): Promise<{ url: string }> {
  await enforceRateLimit(db, `pay-proof:${ip ?? "unknown"}`, 10, 10 * 60, "Too many uploads. Please try again shortly.");
  if (!file || file.size === 0) throw invalid("Choose a payment screenshot to upload.");
  if (file.size > 4 * 1024 * 1024) throw invalid("Screenshot must be 4 MB or smaller.");
  const buf = Buffer.from(await file.arrayBuffer());
  const kind = sniff(buf);
  if (!kind || !["png", "jpg", "webp"].includes(kind)) {
    throw invalid("Upload a valid PNG, JPG, or WebP screenshot.");
  }
  const mimeType = kind === "png" ? "image/png" : kind === "webp" ? "image/webp" : "image/jpeg";
  const meta = await sharp(buf).metadata().catch(() => ({ width: null, height: null }));
  const safeName = (file.name || `upi-proof.${kind}`).replace(/[^\w.-]+/g, "_").slice(0, 80);

  const [row] = await db
    .insert(s.mediaAssets)
    .values({
      businessId,
      filename: safeName,
      altText: "UPI Payment Screenshot",
      category: "general",
      mimeType,
      sizeBytes: buf.length,
      width: meta.width ?? null,
      height: meta.height ?? null,
      dataBase64: buf.toString("base64"),
    })
    .returning({ id: s.mediaAssets.id });

  return { url: `/api/media/${row.id}` };
}
