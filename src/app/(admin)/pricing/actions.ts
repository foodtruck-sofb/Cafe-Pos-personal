"use server";

import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { action } from "@/server/actions/safe-action";
import { audit } from "@/server/audit";
import { notFound } from "@/server/errors";
import {
  confirmManualPublication,
  createPriceBatch,
  CreateBatchInput,
  decideBatch,
  publishBatch,
  removeOverride,
  RuleInput,
  saveRule,
  setChannelAvailability,
  submitBatch,
} from "@/server/services/pricing";

export const createBatchAction = action({ schema: CreateBatchInput, permission: "pricing.manage" }, async (i, actor) => createPriceBatch(db, actor, i));
export const submitBatchAction = action({ schema: z.object({ batchId: z.uuid() }), permission: "pricing.manage" }, async (i, actor) => {
  await submitBatch(db, actor, i.batchId);
  return null;
});
export const decideBatchAction = action({ schema: z.object({ batchId: z.uuid(), approve: z.boolean() }), permission: "pricing.approve" }, async (i, actor) => {
  await decideBatch(db, actor, i.batchId, i.approve);
  return null;
});
export const publishBatchAction = action({ schema: z.object({ batchId: z.uuid() }), permission: "pricing.manage" }, async (i, actor) => publishBatch(db, actor, i.batchId));
export const confirmManualAction = action({ schema: z.object({ itemId: z.uuid(), reason: z.string().trim().min(3).max(300) }), permission: "pricing.manage" }, async (i, actor) => {
  await confirmManualPublication(db, actor, i.itemId, i.reason);
  return null;
});
export const removeOverrideAction = action({ schema: z.object({ overrideId: z.uuid() }), permission: "pricing.manage" }, async (i, actor) => {
  await removeOverride(db, actor, i.overrideId);
  return null;
});
export const channelAvailabilityAction = action(
  { schema: z.object({ channelId: z.uuid(), variantId: z.uuid(), available: z.boolean() }), permission: "pricing.manage" },
  async (i, actor) => {
    await setChannelAvailability(db, actor, i);
    return null;
  },
);
export const saveRuleAction = action({ schema: RuleInput, permission: "pricing.manage" }, async (i, actor) => saveRule(db, actor, i));

const ChannelInput = z.object({
  id: z.uuid(),
  name: z.string().trim().min(2).max(60),
  isActive: z.boolean(),
  commissionBps: z.number().int().min(0).max(10_000),
  commissionBasis: z.enum(["gross_incl_tax", "subtotal_ex_tax", "net_after_discount_ex_tax"]),
  fixedFeePerOrderPaise: z.number().int().min(0).max(1_000_000),
  taxOnCommissionBps: z.number().int().min(0).max(10_000),
  paymentFeeBps: z.number().int().min(0).max(10_000),
  packagingChargePaise: z.number().int().min(0).max(1_000_000),
  commissionVerified: z.boolean(),
  commissionNotes: z.string().trim().max(500).nullish(),
  packaging: z.array(z.object({ ingredientId: z.uuid(), quantityPerOrder: z.number().positive().max(100) })).max(10),
});

export const saveChannelAction = action({ schema: ChannelInput, permission: "settings.manage" }, async (i, actor) => {
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(s.salesChannels).where(and(eq(s.salesChannels.id, i.id), eq(s.salesChannels.businessId, actor.businessId)));
    if (!before) throw notFound("Channel");
    const { packaging, id, ...values } = i;
    await tx.update(s.salesChannels).set(values).where(eq(s.salesChannels.id, id));
    await tx.delete(s.channelPackaging).where(eq(s.channelPackaging.channelId, id));
    if (packaging.length) {
      const owned = await tx.select({ id: s.ingredients.id }).from(s.ingredients).where(and(eq(s.ingredients.businessId, actor.businessId), inArray(s.ingredients.id, packaging.map((p) => p.ingredientId))));
      if (owned.length !== new Set(packaging.map((p) => p.ingredientId)).size) throw notFound("Packaging item");
      await tx.insert(s.channelPackaging).values(packaging.map((p) => ({ channelId: id, ...p })));
    }
    await audit(tx, actor, { action: "channel.updated", entityType: "sales_channel", entityId: id, summary: values.name, before, after: i });
  });
  return null;
});

const NewChannel = z.object({ name: z.string().trim().min(2).max(60), code: z.string().trim().regex(/^[a-z0-9_]{2,30}$/, "Lowercase letters, numbers, underscore"), kind: z.enum(["direct", "marketplace", "catering"]) });
export const createChannelAction = action({ schema: NewChannel, permission: "settings.manage" }, async (i, actor) => {
  return db.transaction(async (tx) => {
    const [row] = await tx.insert(s.salesChannels).values({ businessId: actor.businessId, ...i, provider: i.kind === "marketplace" ? i.code : null, sortOrder: 50 }).returning();
    await audit(tx, actor, { action: "channel.created", entityType: "sales_channel", entityId: row.id, summary: row.name });
    return { id: row.id };
  });
});
