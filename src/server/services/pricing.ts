import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { resolveModifierPrice, resolveVariantPrice, detectRuleConflicts, type RuleRow } from "@/lib/pricing/engine";
import { computeContribution } from "@/lib/pricing/economics";
import { actorUserId, assertCan, can, type Actor } from "../actor";
import { audit } from "../audit";
import { forbidden, invalid, notFound } from "../errors";
import { getSettings, listChannels, taxRatesByCategory } from "./business";
import { loadPricingInputs } from "./menu";
import { variantCosts } from "./inventory";
import { raiseNotification } from "./notifications";
import { providerFor } from "./integrations/registry";

export type MatrixCell = {
  channelId: string;
  pricePaise: number;
  source: "base" | "override" | "rule";
  label: string;
  available: boolean;
  overrideId: string | null;
  marginBps: number | null;
  contributionPaise: number;
  belowMinMargin: boolean;
};
export type MatrixRow = {
  variantId: string;
  productId: string;
  product: string;
  variant: string;
  category: string | null;
  basePricePaise: number;
  costPaise: number | null;
  taxBps: number;
  cells: MatrixCell[];
};

/** Effective price of every variant on every channel right now, with unit economics. */
export async function pricingMatrix(db: DbOrTx, businessId: string, f: { productId?: string; categoryId?: string; q?: string } = {}) {
  const settings = await getSettings(db, businessId);
  const channels = await listChannels(db, businessId);
  const variants = await db
    .select({
      variantId: s.productVariants.id,
      productId: s.products.id,
      product: s.products.name,
      variant: s.productVariants.name,
      base: s.productVariants.basePricePaise,
      categoryId: s.products.categoryId,
      category: s.categories.name,
      taxCategoryId: s.products.taxCategoryId,
    })
    .from(s.productVariants)
    .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
    .leftJoin(s.categories, eq(s.categories.id, s.products.categoryId))
    .where(
      and(
        eq(s.products.businessId, businessId),
        ne(s.products.status, "archived"),
        eq(s.productVariants.isActive, true),
        f.productId ? eq(s.products.id, f.productId) : undefined,
        f.categoryId ? eq(s.products.categoryId, f.categoryId) : undefined,
        f.q ? sql`${s.products.name} ilike ${"%" + f.q + "%"}` : undefined,
      ),
    )
    .orderBy(asc(s.categories.sortOrder), asc(s.products.name), asc(s.productVariants.sortOrder));
  const [costs, taxMap, perChannel] = await Promise.all([
    variantCosts(db, businessId, variants.map((v) => v.variantId)),
    taxRatesByCategory(db, businessId),
    Promise.all(channels.map(async (c) => ({ channel: c, ...(await loadPricingInputs(db, businessId, c.id)) }))),
  ]);
  const now = new Date();
  const rows: MatrixRow[] = variants.map((v) => {
    const c = costs.get(v.variantId);
    const cost = c ? Math.round(c.foodPaise + c.packagingPaise) : null;
    const taxBps = (taxMap.get(v.taxCategoryId ?? settings.defaultTaxCategoryId ?? "") ?? []).reduce((a, r) => a + r.rateBps, 0);
    return {
      variantId: v.variantId,
      productId: v.productId,
      product: v.product,
      variant: v.variant,
      category: v.category,
      basePricePaise: v.base,
      costPaise: cost,
      taxBps,
      cells: perChannel.map(({ channel, overrides, rules }) => {
        const r = resolveVariantPrice({ variantId: v.variantId, productId: v.productId, categoryId: v.categoryId, basePricePaise: v.base }, overrides, rules, {
          channelId: channel.id,
          locationId: null,
          at: now,
          timeZone: settings.timezone,
        });
        const econ = computeContribution({ pricePaise: r.pricePaise, pricesIncludeTax: settings.pricesIncludeTax, taxRateBps: taxBps, foodCostPaise: c ? Math.round(c.foodPaise) : 0, packagingCostPaise: c ? Math.round(c.packagingPaise) : 0, channel });
        return {
          channelId: channel.id,
          pricePaise: r.pricePaise,
          source: r.source,
          label: r.label,
          available: r.available,
          overrideId: r.source === "override" ? r.sourceId : null,
          marginBps: cost === null ? null : econ.marginBps,
          contributionPaise: econ.contributionPaise,
          belowMinMargin: cost !== null && econ.marginBps !== null && econ.marginBps < settings.minMarginBps,
        };
      }),
    };
  });
  return { rows, channels, settings };
}

/* ---------------- price change batches ---------------- */

export const BatchItemInput = z.object({
  channelId: z.uuid(),
  itemType: z.enum(["variant", "modifier_option"]),
  itemId: z.uuid(),
  locationId: z.uuid().nullish(),
  newPricePaise: z.number().int().min(0).max(10_000_000),
});

export const CreateBatchInput = z.object({
  name: z.string().trim().min(2).max(80),
  reason: z.string().trim().max(500).optional(),
  effectiveAt: z.coerce.date().nullish(),
  items: z.array(BatchItemInput).min(1, "No price changes to save.").max(2000),
});

async function currentPrice(db: DbOrTx, businessId: string, channelId: string, itemType: "variant" | "modifier_option", itemId: string, locationId: string | null, tz: string) {
  const { overrides, rules } = await loadPricingInputs(db, businessId, channelId);
  if (itemType === "modifier_option") {
    const [o] = await db.select().from(s.modifierOptions).where(eq(s.modifierOptions.id, itemId));
    if (!o) throw notFound("Modifier option");
    return resolveModifierPrice(itemId, o.pricePaise, overrides, { channelId, locationId, at: new Date(), timeZone: tz }).pricePaise;
  }
  const [v] = await db
    .select({ base: s.productVariants.basePricePaise, productId: s.products.id, categoryId: s.products.categoryId, businessId: s.products.businessId })
    .from(s.productVariants)
    .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
    .where(eq(s.productVariants.id, itemId));
  if (!v || v.businessId !== businessId) throw notFound("Product variant");
  return resolveVariantPrice({ variantId: itemId, productId: v.productId, categoryId: v.categoryId, basePricePaise: v.base }, overrides, rules, { channelId, locationId, at: new Date(), timeZone: tz }).pricePaise;
}

/** Saves edited channel prices as a draft batch. Nothing changes on any channel until it is published. */
export async function createPriceBatch(db: Db, actor: Actor, raw: z.input<typeof CreateBatchInput>) {
  assertCan(actor, "pricing.manage");
  const input = CreateBatchInput.parse(raw);
  const settings = await getSettings(db, actor.businessId);
  return db.transaction(async (tx) => {
    const channelIds = [...new Set(input.items.map((i) => i.channelId))];
    const owned = await tx.select({ id: s.salesChannels.id }).from(s.salesChannels).where(and(inArray(s.salesChannels.id, channelIds), eq(s.salesChannels.businessId, actor.businessId)));
    if (owned.length !== channelIds.length) throw invalid("Unknown channel in batch.");
    const [batch] = await tx
      .insert(s.priceChangeBatches)
      .values({ businessId: actor.businessId, name: input.name, reason: input.reason, effectiveAt: input.effectiveAt ?? null, createdBy: actorUserId(actor) })
      .returning();
    let maxChangeBps = 0;
    for (const it of input.items) {
      const old = await currentPrice(tx, actor.businessId, it.channelId, it.itemType, it.itemId, it.locationId ?? null, settings.timezone);
      if (old === it.newPricePaise) continue;
      if (old > 0) maxChangeBps = Math.max(maxChangeBps, Math.round((Math.abs(it.newPricePaise - old) / old) * 10_000));
      else maxChangeBps = 10_000;
      await tx
        .insert(s.priceChangeItems)
        .values({ batchId: batch.id, channelId: it.channelId, itemType: it.itemType, itemId: it.itemId, locationId: it.locationId ?? null, oldPricePaise: old, newPricePaise: it.newPricePaise })
        .onConflictDoUpdate({
          target: [s.priceChangeItems.batchId, s.priceChangeItems.channelId, s.priceChangeItems.itemType, s.priceChangeItems.itemId, s.priceChangeItems.locationId],
          set: { newPricePaise: it.newPricePaise },
        });
    }
    const requiresApproval = maxChangeBps >= settings.priceChangeApprovalBps;
    await tx.update(s.priceChangeBatches).set({ requiresApproval }).where(eq(s.priceChangeBatches.id, batch.id));
    await audit(tx, actor, { action: "pricing.batch_created", entityType: "price_batch", entityId: batch.id, summary: `${input.name}: ${input.items.length} change(s)${requiresApproval ? " — needs approval" : ""}` });
    return { id: batch.id, requiresApproval };
  });
}

export async function submitBatch(db: Db, actor: Actor, batchId: string) {
  assertCan(actor, "pricing.manage");
  return db.transaction(async (tx) => {
    const [b] = await tx.select().from(s.priceChangeBatches).where(and(eq(s.priceChangeBatches.id, batchId), eq(s.priceChangeBatches.businessId, actor.businessId))).for("update");
    if (!b) throw notFound("Price change batch");
    if (b.status !== "draft") throw invalid("Only drafts can be submitted.");
    const autoApprove = !b.requiresApproval || can(actor, "pricing.approve");
    await tx
      .update(s.priceChangeBatches)
      .set(autoApprove ? { status: "approved", approvedBy: actorUserId(actor), approvedAt: new Date() } : { status: "pending_approval" })
      .where(eq(s.priceChangeBatches.id, batchId));
    if (!autoApprove) {
      await raiseNotification(tx, actor.businessId, { type: "approval_required", severity: "warning", title: `Price changes need approval: ${b.name}`, link: `/pricing/changes/${batchId}`, dedupeKey: `price_batch:${batchId}` });
    }
    await audit(tx, actor, { action: autoApprove ? "pricing.batch_approved" : "pricing.batch_submitted", entityType: "price_batch", entityId: batchId, summary: b.name });
  });
}

export async function decideBatch(db: Db, actor: Actor, batchId: string, approve: boolean) {
  if (!can(actor, "pricing.approve")) throw forbidden("Approving price changes needs the pricing approval permission.");
  return db.transaction(async (tx) => {
    const [b] = await tx.select().from(s.priceChangeBatches).where(and(eq(s.priceChangeBatches.id, batchId), eq(s.priceChangeBatches.businessId, actor.businessId))).for("update");
    if (!b) throw notFound("Price change batch");
    if (b.status !== "pending_approval") throw invalid("This batch isn't waiting for approval.");
    await tx
      .update(s.priceChangeBatches)
      .set(approve ? { status: "approved", approvedBy: actorUserId(actor), approvedAt: new Date() } : { status: "rejected" })
      .where(eq(s.priceChangeBatches.id, batchId));
    await tx.update(s.notifications).set({ resolvedAt: new Date() }).where(eq(s.notifications.dedupeKey, `price_batch:${batchId}`));
    await audit(tx, actor, { action: approve ? "pricing.batch_approved" : "pricing.batch_rejected", entityType: "price_batch", entityId: batchId, summary: b.name });
  });
}

/**
 * Publishes an approved batch:
 *  - every item becomes the channel's explicit price in this system (effective now or at effectiveAt);
 *  - marketplace items are additionally sent to the provider adapter. Without a verified price API
 *    the item is marked "manual_action_required" — never "published".
 */
export async function publishBatch(db: Db, actor: Actor, batchId: string) {
  assertCan(actor, "pricing.manage");
  const result = await db.transaction(async (tx) => {
    const [b] = await tx.select().from(s.priceChangeBatches).where(and(eq(s.priceChangeBatches.id, batchId), eq(s.priceChangeBatches.businessId, actor.businessId))).for("update");
    if (!b) throw notFound("Price change batch");
    if (b.status !== "approved") throw invalid(b.status === "pending_approval" ? "This batch is waiting for approval." : "Only approved batches can be published.");
    const items = await tx.select().from(s.priceChangeItems).where(eq(s.priceChangeItems.batchId, batchId));
    const channels = await listChannels(tx, actor.businessId);
    const startsAt = b.effectiveAt && b.effectiveAt > new Date() ? b.effectiveAt : null;
    for (const it of items) {
      // Close the previous open-ended override for the same target; scheduled ones are left as configured.
      if (!startsAt) {
        await tx
          .delete(s.channelPrices)
          .where(
            and(
              eq(s.channelPrices.channelId, it.channelId),
              eq(s.channelPrices.itemType, it.itemType),
              eq(s.channelPrices.itemId, it.itemId),
              it.locationId ? eq(s.channelPrices.locationId, it.locationId) : isNull(s.channelPrices.locationId),
              isNull(s.channelPrices.startsAt),
              isNull(s.channelPrices.endsAt),
            ),
          );
      }
      await tx.insert(s.channelPrices).values({
        businessId: actor.businessId,
        channelId: it.channelId,
        itemType: it.itemType,
        itemId: it.itemId,
        locationId: it.locationId,
        pricePaise: it.newPricePaise,
        startsAt,
        createdBy: actorUserId(actor),
      });
      const channel = channels.find((c) => c.id === it.channelId)!;
      const status: s.PublicationStatus = channel.kind === "marketplace" ? "pending" : "published";
      await tx.update(s.priceChangeItems).set({ status, statusDetail: channel.kind === "marketplace" ? "Applied in this system; sending to platform…" : null, updatedAt: new Date() }).where(eq(s.priceChangeItems.id, it.id));
      await tx.insert(s.priceHistory).values({
        businessId: actor.businessId,
        channelId: it.channelId,
        itemType: it.itemType,
        itemId: it.itemId,
        locationId: it.locationId,
        oldPricePaise: it.oldPricePaise,
        newPricePaise: it.newPricePaise,
        effectiveAt: startsAt ?? new Date(),
        reason: b.reason ?? b.name,
        publicationStatus: status,
        batchItemId: it.id,
        actorId: actorUserId(actor),
      });
    }
    await tx.update(s.priceChangeBatches).set({ status: "published", publishedAt: new Date() }).where(eq(s.priceChangeBatches.id, batchId));
    await audit(tx, actor, { action: "pricing.batch_published", entityType: "price_batch", entityId: batchId, summary: `${b.name}: ${items.length} price(s)` });
    return { items, channels };
  });

  // External publication happens outside the DB transaction (network calls); outcomes are recorded per item.
  const marketplace = result.items.filter((i) => result.channels.find((c) => c.id === i.channelId)?.kind === "marketplace");
  const byProvider = new Map<string, typeof marketplace>();
  for (const it of marketplace) {
    const provider = result.channels.find((c) => c.id === it.channelId)!.provider ?? "unknown";
    byProvider.set(provider, [...(byProvider.get(provider) ?? []), it]);
  }
  let manual = 0;
  for (const [provider, items] of byProvider) {
    const adapter = providerFor(provider);
    const outcome = await adapter.publishPrices(db, actor.businessId, items.map((i) => ({ itemId: i.itemId, itemType: i.itemType, pricePaise: i.newPricePaise, batchItemId: i.id })));
    for (const o of outcome) {
      await db.update(s.priceChangeItems).set({ status: o.status, statusDetail: o.detail, externalReference: o.externalReference ?? null, attempts: sql`${s.priceChangeItems.attempts} + 1`, updatedAt: new Date() }).where(eq(s.priceChangeItems.id, o.batchItemId));
      await db.update(s.priceHistory).set({ publicationStatus: o.status }).where(eq(s.priceHistory.batchItemId, o.batchItemId));
      if (o.status !== "published") manual++;
    }
  }
  if (manual) {
    await db.update(s.priceChangeBatches).set({ status: "partially_published" }).where(eq(s.priceChangeBatches.id, batchId));
    await raiseNotification(db, actor.businessId, {
      type: "menu_publication_failed",
      severity: "warning",
      title: `${manual} marketplace price(s) need manual update`,
      body: "Prices are applied in this system. Update them in the platform's partner portal (export available), then confirm.",
      link: `/pricing/changes/${batchId}`,
      dedupeKey: `price_manual:${batchId}`,
    });
  }
  return { published: result.items.length - manual, manualActionRequired: manual };
}

/** Owner confirms they updated a marketplace price in the provider portal. Recorded as manual, never as API-verified. */
export async function confirmManualPublication(db: Db, actor: Actor, itemId: string, note: string) {
  assertCan(actor, "pricing.manage");
  if (note.trim().length < 3) throw invalid("Add a short note (e.g. where you updated it).");
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ it: s.priceChangeItems, businessId: s.priceChangeBatches.businessId, batchId: s.priceChangeBatches.id })
      .from(s.priceChangeItems)
      .innerJoin(s.priceChangeBatches, eq(s.priceChangeBatches.id, s.priceChangeItems.batchId))
      .where(eq(s.priceChangeItems.id, itemId));
    if (!row || row.businessId !== actor.businessId) throw notFound("Price change");
    if (row.it.status === "published") throw invalid("Already published.");
    await tx
      .update(s.priceChangeItems)
      .set({ status: "manually_confirmed" as s.PublicationStatus, statusDetail: `Confirmed manually by ${actor.kind === "user" ? actor.name : "system"}: ${note.trim()} (not verified via API)`, updatedAt: new Date() })
      .where(eq(s.priceChangeItems.id, itemId));
    await tx.update(s.priceHistory).set({ publicationStatus: "manually_confirmed" as s.PublicationStatus }).where(eq(s.priceHistory.batchItemId, itemId));
    const remaining = await tx
      .select({ id: s.priceChangeItems.id })
      .from(s.priceChangeItems)
      .where(and(eq(s.priceChangeItems.batchId, row.batchId), sql`${s.priceChangeItems.status} not in ('published','manually_confirmed')`));
    if (remaining.length === 0) {
      await tx.update(s.priceChangeBatches).set({ status: "published" }).where(eq(s.priceChangeBatches.id, row.batchId));
      await tx.update(s.notifications).set({ resolvedAt: new Date() }).where(eq(s.notifications.dedupeKey, `price_manual:${row.batchId}`));
    }
    await audit(tx, actor, { action: "pricing.manual_confirmation", entityType: "price_batch_item", entityId: itemId, summary: note });
  });
}

/** Removes an explicit channel price so the item falls back to rules / base price. */
export async function removeOverride(db: Db, actor: Actor, overrideId: string) {
  assertCan(actor, "pricing.manage");
  return db.transaction(async (tx) => {
    const [o] = await tx.select().from(s.channelPrices).where(and(eq(s.channelPrices.id, overrideId), eq(s.channelPrices.businessId, actor.businessId)));
    if (!o) throw notFound("Channel price");
    await tx.delete(s.channelPrices).where(eq(s.channelPrices.id, overrideId));
    await tx.insert(s.priceHistory).values({
      businessId: actor.businessId,
      channelId: o.channelId,
      itemType: o.itemType,
      itemId: o.itemId,
      locationId: o.locationId,
      oldPricePaise: o.pricePaise,
      newPricePaise: null,
      reason: "Channel price removed (falls back to rules/base)",
      publicationStatus: "published",
      actorId: actorUserId(actor),
    });
    await audit(tx, actor, { action: "pricing.override_removed", entityType: "channel_price", entityId: overrideId, before: o });
  });
}

/** Channel availability (sell / don't sell on this channel) — an override with no price. */
export async function setChannelAvailability(db: Db, actor: Actor, input: { channelId: string; variantId: string; available: boolean }) {
  assertCan(actor, "pricing.manage");
  return db.transaction(async (tx) => {
    const existing = await tx
      .select()
      .from(s.channelPrices)
      .where(and(eq(s.channelPrices.businessId, actor.businessId), eq(s.channelPrices.channelId, input.channelId), eq(s.channelPrices.itemType, "variant"), eq(s.channelPrices.itemId, input.variantId), isNull(s.channelPrices.locationId), isNull(s.channelPrices.startsAt), isNull(s.channelPrices.endsAt)));
    if (existing.length) {
      await tx.update(s.channelPrices).set({ isAvailable: input.available }).where(inArray(s.channelPrices.id, existing.map((e) => e.id)));
    } else {
      await tx.insert(s.channelPrices).values({ businessId: actor.businessId, channelId: input.channelId, itemType: "variant", itemId: input.variantId, pricePaise: null, isAvailable: input.available, createdBy: actorUserId(actor) });
    }
    await audit(tx, actor, { action: input.available ? "pricing.channel_enabled" : "pricing.channel_disabled", entityType: "product_variant", entityId: input.variantId, summary: `Channel ${input.channelId}` });
  });
}

/* ---------------- pricing rules ---------------- */

export const RuleInput = z
  .object({
    id: z.uuid().optional(),
    name: z.string().trim().min(2).max(80),
    channelId: z.uuid().nullish(),
    locationId: z.uuid().nullish(),
    eventId: z.uuid().nullish(),
    scope: z.enum(["all", "category", "product", "variant"]),
    scopeId: z.uuid().nullish(),
    adjustment: z.enum(["fixed_price", "amount_delta", "percent_markup", "percent_discount"]),
    value: z.number().int().min(-10_000_000).max(10_000_000),
    rounding: z.enum(["none", "nearest_1", "nearest_5", "nearest_10", "end_9"]),
    minPricePaise: z.number().int().min(0).nullish(),
    maxPricePaise: z.number().int().min(0).nullish(),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).nullish(),
    startMinute: z.number().int().min(0).max(1439).nullish(),
    endMinute: z.number().int().min(0).max(1440).nullish(),
    startsAt: z.coerce.date().nullish(),
    endsAt: z.coerce.date().nullish(),
    priority: z.number().int().min(-100).max(100).default(0),
    isActive: z.boolean().default(true),
  })
  .refine((r) => (r.scope === "all") === !r.scopeId, { message: "Choose what the rule applies to.", path: ["scopeId"] })
  .refine((r) => !(r.adjustment.startsWith("percent") && (r.value < 0 || r.value > 10_000)), { message: "Percentage must be between 0 and 100.", path: ["value"] })
  .refine((r) => r.adjustment !== "fixed_price" || r.value >= 0, { message: "Price can't be negative.", path: ["value"] })
  .refine((r) => !r.startsAt || !r.endsAt || r.endsAt > r.startsAt, { message: "End must be after start.", path: ["endsAt"] })
  .refine((r) => r.minPricePaise == null || r.maxPricePaise == null || r.maxPricePaise >= r.minPricePaise, { message: "Max must be ≥ min.", path: ["maxPricePaise"] })
  .refine((r) => (r.startMinute == null) === (r.endMinute == null), { message: "Set both start and end time.", path: ["endMinute"] });

export async function saveRule(db: Db, actor: Actor, raw: z.input<typeof RuleInput>) {
  assertCan(actor, "pricing.manage");
  const input = RuleInput.parse(raw);
  return db.transaction(async (tx) => {
    const values = {
      name: input.name,
      channelId: input.channelId ?? null,
      locationId: input.locationId ?? null,
      eventId: input.eventId ?? null,
      scope: input.scope,
      scopeId: input.scopeId ?? null,
      adjustment: input.adjustment,
      value: input.value,
      rounding: input.rounding,
      minPricePaise: input.minPricePaise ?? null,
      maxPricePaise: input.maxPricePaise ?? null,
      daysOfWeek: input.daysOfWeek?.length ? input.daysOfWeek : null,
      startMinute: input.startMinute ?? null,
      endMinute: input.endMinute ?? null,
      startsAt: input.startsAt ?? null,
      endsAt: input.endsAt ?? null,
      priority: input.priority,
      isActive: input.isActive,
    };
    let id = input.id;
    if (id) {
      const [before] = await tx.select().from(s.pricingRules).where(and(eq(s.pricingRules.id, id), eq(s.pricingRules.businessId, actor.businessId)));
      if (!before) throw notFound("Pricing rule");
      await tx.update(s.pricingRules).set(values).where(eq(s.pricingRules.id, id));
      await audit(tx, actor, { action: "pricing.rule_updated", entityType: "pricing_rule", entityId: id, summary: input.name, before, after: values });
    } else {
      const [row] = await tx.insert(s.pricingRules).values({ ...values, businessId: actor.businessId, createdBy: actorUserId(actor) }).returning({ id: s.pricingRules.id });
      id = row.id;
      await audit(tx, actor, { action: "pricing.rule_created", entityType: "pricing_rule", entityId: id, summary: input.name, after: values });
    }
    const all = await tx.select().from(s.pricingRules).where(eq(s.pricingRules.businessId, actor.businessId));
    const conflicts = detectRuleConflicts(all as RuleRow[]).filter((c) => c.a.id === id || c.b.id === id);
    return { id, conflicts: conflicts.map((c) => (c.a.id === id ? c.b.name : c.a.name)) };
  });
}

export async function listRules(db: DbOrTx, businessId: string) {
  const rules = await db.select().from(s.pricingRules).where(eq(s.pricingRules.businessId, businessId)).orderBy(desc(s.pricingRules.isActive), desc(s.pricingRules.priority), asc(s.pricingRules.name));
  return { rules, conflicts: detectRuleConflicts(rules as RuleRow[]) };
}
