import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "../db/create";
import * as s from "../db/schema";
import { assertCan, type Actor } from "../actor";
import { invalid, notFound } from "../errors";
import { enforceRateLimit } from "../rate-limit";

export type ReviewSource = "website" | "qr" | "google" | "whatsapp" | "admin";

export type PublicReviewItem = {
  id: string;
  orderId: string | null;
  orderNumber: string | null;
  customerName: string;
  foodRating: number;
  deliveryRating: number | null;
  rating: number;
  comment: string;
  source: ReviewSource;
  isVerified: boolean;
  isFeatured: boolean;
  adminReply: string | null;
  createdAt: string;
};

export type PublicReviewStats = {
  totalCount: number;
  avgFoodRating: number;
  avgDeliveryRating: number | null;
  avgOverallRating: number;
};

const ensuredDbs = new WeakMap<object, Promise<void>>();

export async function ensureCustomerReviewsTable(db: Db): Promise<void> {
  let p = ensuredDbs.get(db);
  if (!p) {
    p = (async () => {
      try {
        await db.execute(sql`
          CREATE TABLE IF NOT EXISTS "customer_reviews" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
            "business_id" uuid NOT NULL REFERENCES "public"."businesses"("id"),
            "order_id" uuid,
            "order_number" text,
            "customer_id" uuid REFERENCES "public"."customers"("id") ON DELETE SET NULL,
            "customer_name" text NOT NULL,
            "food_rating" integer NOT NULL,
            "delivery_rating" integer,
            "rating" integer NOT NULL,
            "comment" text DEFAULT '' NOT NULL,
            "source" text DEFAULT 'website' NOT NULL,
            "is_verified" boolean DEFAULT true NOT NULL,
            "is_published" boolean DEFAULT true NOT NULL,
            "is_featured" boolean DEFAULT false NOT NULL,
            "admin_reply" text,
            "replied_at" timestamp with time zone,
            "created_at" timestamp with time zone DEFAULT now() NOT NULL,
            "updated_at" timestamp with time zone DEFAULT now() NOT NULL
          )
        `);
        await db.execute(sql`
          CREATE INDEX IF NOT EXISTS "customer_reviews_biz_pub_idx"
          ON "customer_reviews" ("business_id", "is_published", "created_at")
        `);
        await db.execute(sql`
          CREATE INDEX IF NOT EXISTS "customer_reviews_biz_order_idx"
          ON "customer_reviews" ("business_id", "order_id")
        `);
        await db.execute(sql`ALTER TABLE "customer_reviews" ENABLE ROW LEVEL SECURITY`);
      } catch (err) {
        ensuredDbs.delete(db);
        throw err;
      }
    })();
    ensuredDbs.set(db, p);
  }
  return p;
}

function clampRating(val: number, fieldName: string): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n) || n < 1 || n > 5) {
    throw invalid(`${fieldName} must be between 1 and 5 stars.`);
  }
  return n;
}

function computeOverall(foodRating: number, deliveryRating: number | null): number {
  if (deliveryRating && deliveryRating >= 1 && deliveryRating <= 5) {
    return Math.round((foodRating + deliveryRating) / 2);
  }
  return foodRating;
}

export async function submitCustomerOrderReview(
  db: Db,
  businessId: string,
  ip: string,
  input: {
    customerId: string;
    customerName: string;
    orderId: string;
    foodRating: number;
    deliveryRating?: number | null;
    comment?: string;
  },
) {
  await enforceRateLimit(db, `reviews:order:${ip}`, 15, 60_000);
  await ensureCustomerReviewsTable(db);

  const [ord] = await db
    .select({
      id: s.orders.id,
      orderNumber: s.orders.orderNumber,
      customerId: s.orders.customerId,
    })
    .from(s.orders)
    .where(and(eq(s.orders.id, input.orderId), eq(s.orders.businessId, businessId)))
    .limit(1);

  if (!ord || ord.customerId !== input.customerId) {
    throw notFound("Order not found for your account.");
  }

  const foodRating = clampRating(input.foodRating, "Food rating");
  const deliveryRating =
    input.deliveryRating !== undefined && input.deliveryRating !== null
      ? clampRating(input.deliveryRating, "Delivery rating")
      : null;
  const rating = computeOverall(foodRating, deliveryRating);
  const comment = (input.comment ?? "").trim().slice(0, 1000);
  const customerName = input.customerName.trim().slice(0, 80) || "Verified Guest";

  const [existing] = await db
    .select()
    .from(s.customerReviews)
    .where(
      and(
        eq(s.customerReviews.businessId, businessId),
        eq(s.customerReviews.orderId, ord.id),
      ),
    )
    .limit(1);

  if (existing) {
    const nextDelivery = deliveryRating ?? existing.deliveryRating ?? null;
    const nextOverall = computeOverall(foodRating, nextDelivery);
    const [updated] = await db
      .update(s.customerReviews)
      .set({
        customerName,
        foodRating,
        deliveryRating: nextDelivery,
        rating: nextOverall,
        comment: input.comment !== undefined ? comment : existing.comment,
        updatedAt: new Date(),
      })
      .where(eq(s.customerReviews.id, existing.id))
      .returning();
    return updated;
  }

  const [created] = await db
    .insert(s.customerReviews)
    .values({
      businessId,
      orderId: ord.id,
      orderNumber: ord.orderNumber,
      customerId: input.customerId,
      customerName,
      foodRating,
      deliveryRating,
      rating,
      comment,
      source: "website",
      isVerified: true,
      isPublished: true,
      isFeatured: false,
    })
    .returning();

  return created;
}

export async function submitPublicStoreReview(
  db: Db,
  businessId: string,
  ip: string,
  input: {
    customerName: string;
    foodRating: number;
    deliveryRating?: number | null;
    comment: string;
    orderNumber?: string;
  },
) {
  await enforceRateLimit(db, `reviews:public:${ip}`, 5, 60_000);
  await ensureCustomerReviewsTable(db);

  const customerName = input.customerName.trim().slice(0, 80);
  if (customerName.length < 2) throw invalid("Please enter your name.");
  const foodRating = clampRating(input.foodRating, "Food rating");
  const deliveryRating =
    input.deliveryRating !== undefined && input.deliveryRating !== null
      ? clampRating(input.deliveryRating, "Delivery/Service rating")
      : null;
  const comment = input.comment.trim().slice(0, 1000);
  if (comment.length < 4) throw invalid("Please share a short review (at least 4 characters).");

  const orderNumber = input.orderNumber?.trim().slice(0, 30) || null;
  let matchedOrderId: string | null = null;
  let isVerified = false;
  if (orderNumber) {
    const cleanNum = orderNumber.replace(/^#/, "");
    const [ord] = await db
      .select({ id: s.orders.id })
      .from(s.orders)
      .where(and(eq(s.orders.businessId, businessId), eq(s.orders.orderNumber, cleanNum)))
      .limit(1);
    if (ord) {
      matchedOrderId = ord.id;
      isVerified = true;
    }
  }

  const [created] = await db
    .insert(s.customerReviews)
    .values({
      businessId,
      orderId: matchedOrderId,
      orderNumber: orderNumber ? orderNumber.replace(/^#/, "") : null,
      customerName,
      foodRating,
      deliveryRating,
      rating: computeOverall(foodRating, deliveryRating),
      comment,
      source: "website",
      isVerified,
      isPublished: true,
      isFeatured: false,
    })
    .returning();

  return created;
}

export async function listOrderReviewsMap(
  db: Db,
  businessId: string,
  orderIds: string[],
): Promise<Map<string, { foodRating: number; deliveryRating: number | null; rating: number; comment: string; createdAt: string }>> {
  const map = new Map<string, { foodRating: number; deliveryRating: number | null; rating: number; comment: string; createdAt: string }>();
  if (orderIds.length === 0) return map;
  await ensureCustomerReviewsTable(db);

  const rows = await db
    .select()
    .from(s.customerReviews)
    .where(and(eq(s.customerReviews.businessId, businessId), inArray(s.customerReviews.orderId, orderIds)));

  for (const r of rows) {
    if (r.orderId) {
      map.set(r.orderId, {
        foodRating: r.foodRating,
        deliveryRating: r.deliveryRating,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt.toISOString(),
      });
    }
  }
  return map;
}

export async function listPublicReviews(
  db: Db,
  businessId: string,
  limit = 12,
): Promise<{ reviews: PublicReviewItem[]; stats: PublicReviewStats }> {
  await ensureCustomerReviewsTable(db);

  const rows = await db
    .select()
    .from(s.customerReviews)
    .where(and(eq(s.customerReviews.businessId, businessId), eq(s.customerReviews.isPublished, true)))
    .orderBy(desc(s.customerReviews.isFeatured), desc(s.customerReviews.createdAt))
    .limit(limit);

  const allPublished = await db
    .select({
      foodRating: s.customerReviews.foodRating,
      deliveryRating: s.customerReviews.deliveryRating,
      rating: s.customerReviews.rating,
    })
    .from(s.customerReviews)
    .where(and(eq(s.customerReviews.businessId, businessId), eq(s.customerReviews.isPublished, true)));

  const totalCount = allPublished.length;
  const avgFoodRating =
    totalCount > 0 ? Math.round((allPublished.reduce((sum, r) => sum + r.foodRating, 0) / totalCount) * 10) / 10 : 0;
  const deliveryRated = allPublished.filter((r) => typeof r.deliveryRating === "number" && r.deliveryRating > 0);
  const avgDeliveryRating =
    deliveryRated.length > 0
      ? Math.round((deliveryRated.reduce((sum, r) => sum + (r.deliveryRating ?? 0), 0) / deliveryRated.length) * 10) / 10
      : null;
  const avgOverallRating =
    totalCount > 0 ? Math.round((allPublished.reduce((sum, r) => sum + r.rating, 0) / totalCount) * 10) / 10 : 0;

  return {
    reviews: rows.map((r) => ({
      id: r.id,
      orderId: r.orderId,
      orderNumber: r.orderNumber,
      customerName: r.customerName,
      foodRating: r.foodRating,
      deliveryRating: r.deliveryRating,
      rating: r.rating,
      comment: r.comment,
      source: r.source,
      isVerified: r.isVerified,
      isFeatured: r.isFeatured,
      adminReply: r.adminReply,
      createdAt: r.createdAt.toISOString(),
    })),
    stats: {
      totalCount,
      avgFoodRating,
      avgDeliveryRating,
      avgOverallRating,
    },
  };
}

export async function listAdminReviews(db: Db, actor: Actor) {
  assertCan(actor, "customers.view");
  await ensureCustomerReviewsTable(db);

  return db
    .select()
    .from(s.customerReviews)
    .where(eq(s.customerReviews.businessId, actor.businessId))
    .orderBy(desc(s.customerReviews.isFeatured), desc(s.customerReviews.createdAt))
    .limit(250);
}

export async function createAdminReview(
  db: Db,
  actor: Actor,
  input: {
    customerName: string;
    foodRating: number;
    deliveryRating?: number | null;
    comment: string;
    orderNumber?: string | null;
    source?: ReviewSource;
    isVerified?: boolean;
    isPublished?: boolean;
    isFeatured?: boolean;
    adminReply?: string | null;
  },
) {
  assertCan(actor, "customers.manage");
  await ensureCustomerReviewsTable(db);

  const customerName = input.customerName.trim().slice(0, 80);
  if (customerName.length < 2) throw invalid("Customer name is required.");
  const foodRating = clampRating(input.foodRating, "Food rating");
  const deliveryRating =
    input.deliveryRating !== undefined && input.deliveryRating !== null
      ? clampRating(input.deliveryRating, "Delivery rating")
      : null;
  const adminReply = input.adminReply?.trim() || null;

  const [created] = await db
    .insert(s.customerReviews)
    .values({
      businessId: actor.businessId,
      orderNumber: input.orderNumber?.trim().replace(/^#/, "") || null,
      customerName,
      foodRating,
      deliveryRating,
      rating: computeOverall(foodRating, deliveryRating),
      comment: input.comment.trim().slice(0, 1000),
      source: input.source ?? "admin",
      isVerified: input.isVerified ?? true,
      isPublished: input.isPublished ?? true,
      isFeatured: input.isFeatured ?? false,
      adminReply,
      repliedAt: adminReply ? new Date() : null,
    })
    .returning();

  return created;
}

export async function updateAdminReview(
  db: Db,
  actor: Actor,
  input: {
    reviewId: string;
    customerName?: string;
    foodRating?: number;
    deliveryRating?: number | null;
    comment?: string;
    orderNumber?: string | null;
    source?: ReviewSource;
    isVerified?: boolean;
    isPublished?: boolean;
    isFeatured?: boolean;
    adminReply?: string | null;
  },
) {
  assertCan(actor, "customers.manage");
  await ensureCustomerReviewsTable(db);

  const [existing] = await db
    .select()
    .from(s.customerReviews)
    .where(and(eq(s.customerReviews.id, input.reviewId), eq(s.customerReviews.businessId, actor.businessId)))
    .limit(1);

  if (!existing) throw notFound("Review not found.");

  const nextFood = input.foodRating !== undefined ? clampRating(input.foodRating, "Food rating") : existing.foodRating;
  const nextDelivery =
    input.deliveryRating === null
      ? null
      : input.deliveryRating !== undefined
        ? clampRating(input.deliveryRating, "Delivery rating")
        : existing.deliveryRating;
  const nextReply = input.adminReply !== undefined ? input.adminReply?.trim() || null : existing.adminReply;

  const [updated] = await db
    .update(s.customerReviews)
    .set({
      customerName: input.customerName !== undefined ? input.customerName.trim().slice(0, 80) : existing.customerName,
      foodRating: nextFood,
      deliveryRating: nextDelivery,
      rating: computeOverall(nextFood, nextDelivery),
      comment: input.comment !== undefined ? input.comment.trim().slice(0, 1000) : existing.comment,
      orderNumber: input.orderNumber !== undefined ? input.orderNumber?.trim().replace(/^#/, "") || null : existing.orderNumber,
      source: input.source ?? existing.source,
      isVerified: input.isVerified ?? existing.isVerified,
      isPublished: input.isPublished ?? existing.isPublished,
      isFeatured: input.isFeatured ?? existing.isFeatured,
      adminReply: nextReply,
      repliedAt: nextReply && nextReply !== existing.adminReply ? new Date() : existing.repliedAt,
      updatedAt: new Date(),
    })
    .where(eq(s.customerReviews.id, existing.id))
    .returning();

  return updated;
}

export async function deleteAdminReview(db: Db, actor: Actor, reviewId: string) {
  assertCan(actor, "customers.manage");
  await ensureCustomerReviewsTable(db);

  const [existing] = await db
    .select({ id: s.customerReviews.id })
    .from(s.customerReviews)
    .where(and(eq(s.customerReviews.id, reviewId), eq(s.customerReviews.businessId, actor.businessId)))
    .limit(1);

  if (!existing) throw notFound("Review not found.");
  await db.delete(s.customerReviews).where(eq(s.customerReviews.id, existing.id));
  return { ok: true };
}
