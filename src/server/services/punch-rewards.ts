import "server-only";
import { and, eq, sql } from "drizzle-orm";
import type { Db } from "../db/create";
import * as s from "../db/schema";
import type { AwardedPunchReward, PunchRewardConfig } from "../db/schema/people";
import type { PunchRewardItem } from "@/lib/website-config";
import { assertCan, type Actor } from "../actor";

let ensurePromise: Promise<void> | null = null;

export async function ensureCustomerPunchRewardsTable(db: Db): Promise<void> {
  if (!ensurePromise) {
    ensurePromise = (async () => {
      try {
        await db.execute(sql`
          CREATE TABLE IF NOT EXISTS "customer_punch_rewards" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
            "business_id" uuid NOT NULL REFERENCES "public"."businesses"("id"),
            "customer_id" uuid NOT NULL REFERENCES "public"."customers"("id") ON DELETE CASCADE,
            "custom_reward" jsonb DEFAULT 'null'::jsonb,
            "awarded_rewards" jsonb DEFAULT '[]'::jsonb NOT NULL,
            "updated_at" timestamp with time zone DEFAULT now() NOT NULL
          )
        `);
        await db.execute(sql`
          CREATE UNIQUE INDEX IF NOT EXISTS "customer_punch_rewards_customer_uq"
          ON "customer_punch_rewards" ("business_id", "customer_id")
        `);
        await db.execute(sql`ALTER TABLE "customer_punch_rewards" ENABLE ROW LEVEL SECURITY`);
      } catch (err) {
        ensurePromise = null;
        throw err;
      }
    })();
  }
  return ensurePromise;
}

export async function getCustomerPunchRewardState(
  db: Db,
  businessId: string,
  customerId: string,
): Promise<{ customReward: PunchRewardConfig | null; awardedRewards: AwardedPunchReward[] }> {
  await ensureCustomerPunchRewardsTable(db);
  const [row] = await db
    .select({
      customReward: s.customerPunchRewards.customReward,
      awardedRewards: s.customerPunchRewards.awardedRewards,
    })
    .from(s.customerPunchRewards)
    .where(and(eq(s.customerPunchRewards.businessId, businessId), eq(s.customerPunchRewards.customerId, customerId)))
    .limit(1);

  return {
    customReward: row?.customReward ?? null,
    awardedRewards: Array.isArray(row?.awardedRewards) ? row.awardedRewards : [],
  };
}

export async function setCustomerPunchRewardOverride(
  db: Db,
  actor: Actor,
  customerId: string,
  customReward: PunchRewardConfig | null,
) {
  assertCan(actor, "customers.manage");
  await ensureCustomerPunchRewardsTable(db);

  const [existing] = await db
    .select({ id: s.customerPunchRewards.id })
    .from(s.customerPunchRewards)
    .where(and(eq(s.customerPunchRewards.businessId, actor.businessId), eq(s.customerPunchRewards.customerId, customerId)))
    .limit(1);

  if (existing) {
    await db
      .update(s.customerPunchRewards)
      .set({ customReward, updatedAt: new Date() })
      .where(eq(s.customerPunchRewards.id, existing.id));
  } else {
    await db.insert(s.customerPunchRewards).values({
      businessId: actor.businessId,
      customerId,
      customReward,
      awardedRewards: [],
    });
  }
}

export async function syncAndAwardCompletedPunchCards(
  db: Db,
  businessId: string,
  customerId: string,
  completedCards: number,
  rewardPool: PunchRewardItem[],
): Promise<{ customReward: PunchRewardConfig | null; awardedRewards: AwardedPunchReward[] }> {
  await ensureCustomerPunchRewardsTable(db);
  const state = await getCustomerPunchRewardState(db, businessId, customerId);
  if (completedCards <= state.awardedRewards.length) {
    return state;
  }

  const nextAwarded = [...state.awardedRewards];
  const canAward = Boolean(state.customReward) || rewardPool.length > 0;
  if (!canAward) return state;

  for (let cardNum = nextAwarded.length + 1; cardNum <= completedCards; cardNum += 1) {
    const picked: PunchRewardConfig | null = state.customReward
      ? state.customReward
      : rewardPool.length > 0
        ? rewardPool[Math.floor(Math.random() * rewardPool.length)]!
        : null;
    if (!picked) continue;

    if (picked.type === "points" && (picked.points ?? 0) > 0) {
      const pts = picked.points ?? 0;
      const inserted = await db
        .insert(s.loyaltyLedger)
        .values({
          customerId,
          points: pts,
          reason: "adjustment",
          idempotencyKey: `punch:${customerId}:card:${cardNum}`,
        })
        .onConflictDoNothing()
        .returning({ id: s.loyaltyLedger.id });
      if (inserted.length > 0) {
        await db
          .update(s.customers)
          .set({ pointsBalance: sql`${s.customers.pointsBalance} + ${pts}` })
          .where(eq(s.customers.id, customerId));
      }
    }

    nextAwarded.push({
      ...picked,
      cardNumber: cardNum,
      awardedAt: new Date().toISOString(),
      claimed: picked.type === "points",
    });
  }

  await db
    .insert(s.customerPunchRewards)
    .values({
      businessId,
      customerId,
      customReward: state.customReward,
      awardedRewards: nextAwarded,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [s.customerPunchRewards.businessId, s.customerPunchRewards.customerId],
      set: {
        awardedRewards: nextAwarded,
        updatedAt: new Date(),
      },
    });

  return {
    customReward: state.customReward,
    awardedRewards: nextAwarded,
  };
}
