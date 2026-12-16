import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { actorUserId, assertCan, type Actor } from "../actor";
import { audit } from "../audit";
import { applyBps } from "@/lib/money";
import { invalid, notFound } from "../errors";

export type CouponEvaluation = { couponId: string; code: string; discountPaise: number; fundedBy: "business" | "platform"; name: string };

/** Validates a coupon for an order and returns the discount. Throws a user-safe error when not applicable. */
export async function evaluateCoupon(
  tx: DbOrTx,
  businessId: string,
  code: string,
  ctx: { channelId: string; subtotalPaise: number; customerId?: string | null; at: Date; allowGuestPreview?: boolean },
): Promise<CouponEvaluation> {
  const [c] = await tx
    .select()
    .from(s.coupons)
    .where(and(eq(s.coupons.businessId, businessId), sql`upper(${s.coupons.code}) = upper(${code.trim()})`))
    .limit(1)
    .for("update");
  if (!c || !c.isActive) throw invalid("This coupon code is not valid.", { couponCode: ["Invalid code"] });
  if (c.startsAt && ctx.at < c.startsAt) throw invalid("This coupon is not active yet.", { couponCode: ["Not active yet"] });
  if (c.endsAt && ctx.at >= c.endsAt) throw invalid("This coupon has expired.", { couponCode: ["Expired"] });
  if (c.channelIds?.length && !c.channelIds.includes(ctx.channelId)) throw invalid("This coupon can't be used on this ordering channel.", { couponCode: ["Not valid here"] });
  if (ctx.subtotalPaise < c.minOrderPaise) throw invalid(`Minimum order for this coupon is ₹${(c.minOrderPaise / 100).toFixed(2)}.`, { couponCode: ["Minimum not met"] });
  if (c.usageLimit !== null && c.timesUsed >= c.usageLimit) throw invalid("This coupon has reached its usage limit.", { couponCode: ["Fully used"] });
  if (c.perCustomerLimit !== null) {
    if (!ctx.customerId) {
      if (!ctx.allowGuestPreview) {
        throw invalid("Add the customer to use this coupon.", { couponCode: ["Customer required"] });
      }
    } else {
      const [used] = await tx
        .select({ n: count() })
        .from(s.couponRedemptions)
        .where(and(eq(s.couponRedemptions.couponId, c.id), eq(s.couponRedemptions.customerId, ctx.customerId)));
      if (Number(used.n) >= c.perCustomerLimit) throw invalid("This customer has already used this coupon.", { couponCode: ["Already used"] });
    }
  }
  let discount = c.kind === "percent" ? applyBps(ctx.subtotalPaise, c.value) : c.value;
  if (c.maxDiscountPaise !== null) discount = Math.min(discount, c.maxDiscountPaise);
  discount = Math.min(discount, ctx.subtotalPaise);
  return { couponId: c.id, code: c.code, discountPaise: discount, fundedBy: c.fundedBy, name: c.name };
}

export async function recordCouponRedemption(tx: DbOrTx, ev: CouponEvaluation, orderId: string, customerId: string | null) {
  const inserted = await tx
    .insert(s.couponRedemptions)
    .values({ couponId: ev.couponId, orderId, customerId, discountPaise: ev.discountPaise })
    .onConflictDoNothing()
    .returning({ id: s.couponRedemptions.id });
  if (inserted.length) await tx.update(s.coupons).set({ timesUsed: sql`${s.coupons.timesUsed} + 1` }).where(eq(s.coupons.id, ev.couponId));
}

/** Gives back the coupon use(s) of a cancelled order so usage limits count only real sales. */
export async function releaseCouponRedemptions(tx: DbOrTx, orderId: string) {
  const released = await tx.delete(s.couponRedemptions).where(eq(s.couponRedemptions.orderId, orderId)).returning({ couponId: s.couponRedemptions.couponId });
  for (const r of released) await tx.update(s.coupons).set({ timesUsed: sql`greatest(${s.coupons.timesUsed} - 1, 0)` }).where(eq(s.coupons.id, r.couponId));
}

/* ---------------- Coupon & Promotion Management ---------------- */

export const CouponInput = z.object({
  id: z.uuid().optional(),
  code: z.string().trim().min(2).max(30),
  name: z.string().trim().min(2).max(100),
  kind: z.enum(["percent", "amount"]),
  /** For percent: basis points (1000 = 10%). For amount: paise (5000 = Rs 50). */
  value: z.number().int().positive(),
  maxDiscountPaise: z.number().int().positive().nullish(),
  minOrderPaise: z.number().int().nonnegative().default(0),
  channelIds: z.array(z.uuid()).nullish(),
  fundedBy: z.enum(["business", "platform"]).default("business"),
  startsAt: z.coerce.date().nullish(),
  endsAt: z.coerce.date().nullish(),
  usageLimit: z.number().int().positive().nullish(),
  perCustomerLimit: z.number().int().positive().nullish(),
  isActive: z.boolean().default(true),
  isAutomatic: z.boolean().default(false),
});

export async function listCoupons(db: DbOrTx, businessId: string) {
  return db
    .select()
    .from(s.coupons)
    .where(eq(s.coupons.businessId, businessId))
    .orderBy(desc(s.coupons.createdAt));
}

export async function saveCoupon(db: Db, actor: Actor, raw: z.input<typeof CouponInput>) {
  assertCan(actor, "promotions.manage");
  const input = CouponInput.parse(raw);

  if (input.kind === "percent" && input.value > 10000) {
    throw invalid("Percentage discount cannot exceed 100% (10,000 bps)");
  }

  return db.transaction(async (tx) => {
    const upperCode = input.code.toUpperCase();
    if (input.id) {
      const [existing] = await tx
        .select()
        .from(s.coupons)
        .where(and(eq(s.coupons.id, input.id), eq(s.coupons.businessId, actor.businessId)));
      if (!existing) throw notFound("Coupon not found");

      const [updated] = await tx
        .update(s.coupons)
        .set({
          code: upperCode,
          name: input.name,
          kind: input.kind,
          value: input.value,
          maxDiscountPaise: input.maxDiscountPaise ?? null,
          minOrderPaise: input.minOrderPaise,
          channelIds: input.channelIds ?? null,
          fundedBy: input.fundedBy,
          startsAt: input.startsAt ?? null,
          endsAt: input.endsAt ?? null,
          usageLimit: input.usageLimit ?? null,
          perCustomerLimit: input.perCustomerLimit ?? null,
          isActive: input.isActive,
          isAutomatic: input.isAutomatic,
        })
        .where(eq(s.coupons.id, input.id))
        .returning();

      await audit(tx, actor, {
        action: "coupon.updated",
        entityType: "coupon",
        entityId: updated.id,
        before: existing,
        after: updated,
      });
      return updated;
    }

    const [created] = await tx
      .insert(s.coupons)
      .values({
        businessId: actor.businessId,
        code: upperCode,
        name: input.name,
        kind: input.kind,
        value: input.value,
        maxDiscountPaise: input.maxDiscountPaise ?? null,
        minOrderPaise: input.minOrderPaise,
        channelIds: input.channelIds ?? null,
        fundedBy: input.fundedBy,
        startsAt: input.startsAt ?? null,
        endsAt: input.endsAt ?? null,
        usageLimit: input.usageLimit ?? null,
        perCustomerLimit: input.perCustomerLimit ?? null,
        isActive: input.isActive,
        isAutomatic: input.isAutomatic,
        createdBy: actorUserId(actor),
      })
      .returning();

    await audit(tx, actor, {
      action: "coupon.created",
      entityType: "coupon",
      entityId: created.id,
      after: created,
    });
    return created;
  });
}

export async function listRedemptions(db: DbOrTx, businessId: string, couponId?: string) {
  return db
    .select({
      id: s.couponRedemptions.id,
      couponId: s.couponRedemptions.couponId,
      couponCode: s.coupons.code,
      couponName: s.coupons.name,
      orderId: s.couponRedemptions.orderId,
      orderNumber: s.orders.orderNumber,
      orderTotalPaise: s.orders.totalPaise,
      customerId: s.couponRedemptions.customerId,
      customerName: s.customers.name,
      customerPhone: s.customers.phone,
      discountPaise: s.couponRedemptions.discountPaise,
      createdAt: s.couponRedemptions.createdAt,
    })
    .from(s.couponRedemptions)
    .innerJoin(s.coupons, eq(s.coupons.id, s.couponRedemptions.couponId))
    .innerJoin(s.orders, eq(s.orders.id, s.couponRedemptions.orderId))
    .leftJoin(s.customers, eq(s.customers.id, s.couponRedemptions.customerId))
    .where(
      and(
        eq(s.coupons.businessId, businessId),
        couponId ? eq(s.couponRedemptions.couponId, couponId) : undefined,
      ),
    )
    .orderBy(desc(s.couponRedemptions.createdAt))
    .limit(100);
}

export async function bulkSetCouponsActive(db: Db, actor: Actor, couponIds: string[], isActive: boolean) {
  assertCan(actor, "promotions.manage");
  return db.transaction(async (tx) => {
    const rows = await tx
      .update(s.coupons)
      .set({ isActive })
      .where(and(eq(s.coupons.businessId, actor.businessId), inArray(s.coupons.id, couponIds)))
      .returning({ code: s.coupons.code });
    await audit(tx, actor, { action: isActive ? "coupon.bulk_enabled" : "coupon.bulk_disabled", entityType: "coupon", summary: `${rows.length} coupon(s): ${rows.map((r) => r.code).join(", ").slice(0, 400)}` });
    return rows.length;
  });
}
