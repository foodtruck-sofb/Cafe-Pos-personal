import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db, Tx } from "../../db/create";
import * as s from "../../db/schema";
import type { OrderStatus } from "../../db/schema";
import { calculateOrder, type CalcLine } from "@/lib/order-calc";
import { evaluateMilestones, type CartMilestone } from "@/lib/website-config";
import { estimateOrderFees } from "@/lib/pricing/economics";
import { businessDay } from "@/lib/time";
import { roundPaise } from "@/lib/money";
import { reached } from "@/lib/order-status";
import { actorUserId, type Actor } from "../../actor";
import { audit } from "../../audit";
import { randomToken } from "../../crypto";
import { AppError, conflict, forbidden, invalid, isUniqueViolation } from "../../errors";
import { getSettings } from "../business";
import { indexMenu, loadChannelMenu } from "../menu";
import { deductInventoryForOrder, modifierOptionCosts, variantCosts } from "../inventory";
import { evaluateCoupon, recordCouponRedemption, type CouponEvaluation } from "../promotions";
import { upsertCustomerByPhone } from "../customers";
import { raiseNotification } from "../notifications";

export const OrderItemInput = z.object({
  variantId: z.uuid(),
  quantity: z.number().int().min(1).max(99),
  modifierOptionIds: z.array(z.uuid()).max(20).default([]),
  notes: z.string().trim().max(200).optional(),
  /** Price the client displayed/charged. Only honoured for offline-synced staff POS orders. */
  clientUnitPricePaise: z.number().int().min(0).optional(),
});

export const CreateOrderInput = z.object({
  idempotencyKey: z.string().min(8).max(100),
  channelId: z.uuid(),
  items: z.array(OrderItemInput).min(1, "Add at least one item.").max(60),
  couponCode: z.string().trim().max(40).optional(),
  customer: z
    .object({
      id: z.uuid().optional(),
      name: z.string().trim().max(80).optional(),
      phone: z.string().trim().regex(/^\+?[0-9 ]{7,16}$/, "Enter a valid phone number").optional(),
      email: z.string().trim().email().max(120).optional(),
      birthday: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      marketingConsent: z.boolean().optional(),
    })
    .optional(),
  notes: z.string().trim().max(300).optional(),
  fulfillment: z.enum(["takeaway", "dine_in", "delivery", "pickup"]).default("takeaway"),
  deliveryAddress: z.string().trim().max(300).optional(),
  deliveryLandmark: z.string().trim().max(120).optional(),
  deliveryPincode: z.string().trim().max(20).optional(),
  tipPaise: z.number().int().min(0).max(50_000).default(0),
  scheduledFor: z.coerce.date().optional(),
  cutleryRequested: z.boolean().default(false),
  hold: z.boolean().default(false),
  locationId: z.uuid().nullish(),
  eventId: z.uuid().nullish(),
  externalOrderId: z.string().trim().max(100).optional(),
  offline: z.object({ placedAt: z.coerce.date(), menuVersion: z.string().max(40).optional() }).optional(),
  loyaltyPointsToRedeem: z.number().int().min(0).max(100_000).default(0),
});
export type CreateOrderInput = z.input<typeof CreateOrderInput>;

export type OrderContext = {
  source: "pos" | "kiosk" | "qr" | "marketplace" | "manual";
  deviceId?: string | null;
  qrCodeId?: string | null;
  cashSessionId?: string | null;
  truckId?: string | null;
  /** Whether kitchen may start before payment (kiosk/QR policy). Staff POS always sends to kitchen. */
  sendToKitchenBeforePayment?: boolean;
  /** Reject items/orders with zero or negative price (used for public website orders). */
  requirePositivePrices?: boolean;
  /** Authoritative server-side delivery fee rule for public web orders. */
  deliveryRule?: { feePaise: number; freeThresholdPaise: number; minOrderPaise: number; gstRateBps?: number };
  /** Authoritative server-side milestone reward config. */
  milestoneRule?: {
    milestones: CartMilestone[];
    rule: "pick_one" | "stack_all" | "highest_only";
    selectedMilestoneId?: string;
  };
  /** Optional Cash on Delivery fee (paise). */
  codFeePaise?: number;
  /** Optional max subtotal (paise) allowed for COD orders (0 = no limit). */
  codMaxLimitPaise?: number;
  isDemo?: boolean;
};

export type CreatedOrder = { id: string; orderNumber: string; publicToken: string; status: OrderStatus; totalPaise: number; duplicate: boolean };

async function nextOrderNumber(tx: Tx, businessId: string, day: string, prefix: string): Promise<string> {
  const [row] = await tx
    .insert(s.orderSequences)
    .values({ businessId, day, lastNumber: 1 })
    .onConflictDoUpdate({ target: [s.orderSequences.businessId, s.orderSequences.day], set: { lastNumber: sql`${s.orderSequences.lastNumber} + 1` } })
    .returning({ n: s.orderSequences.lastNumber });
  return `${prefix}${String(row.n).padStart(3, "0")}`;
}

async function existingByKey(db: Db | Tx, businessId: string, key: string): Promise<CreatedOrder | null> {
  const [o] = await db
    .select({ id: s.orders.id, orderNumber: s.orders.orderNumber, publicToken: s.orders.publicToken, status: s.orders.status, totalPaise: s.orders.totalPaise })
    .from(s.orders)
    .where(and(eq(s.orders.businessId, businessId), eq(s.orders.idempotencyKey, key)))
    .limit(1);
  return o ? { ...o, duplicate: true } : null;
}

/**
 * Central order intake for every channel. Server-side pricing, tax and totals; immutable snapshots;
 * idempotent on (business, idempotencyKey); inventory deducted once at the configured consumption point.
 */
export async function createOrder(db: Db, actor: Actor, rawInput: CreateOrderInput, ctx: OrderContext): Promise<CreatedOrder> {
  const input = CreateOrderInput.parse(rawInput);
  const businessId = actor.businessId;

  const prior = await existingByKey(db, businessId, input.idempotencyKey);
  if (prior) return prior;

  if (input.offline && !(actor.kind === "user" && ctx.source === "pos")) throw forbidden("Offline order sync is only allowed from a signed-in POS.");

  try {
    return await db.transaction(async (tx) => {
      const settings = await getSettings(tx, businessId);
      const [channel] = await tx.select().from(s.salesChannels).where(and(eq(s.salesChannels.id, input.channelId), eq(s.salesChannels.businessId, businessId)));
      if (!channel) throw invalid("Unknown sales channel.");
      if (!channel.isActive) throw invalid(`The ${channel.name} channel is disabled.`);
      if (input.externalOrderId) {
        const [dup] = await tx
          .select({ id: s.orders.id })
          .from(s.orders)
          .where(and(eq(s.orders.channelId, channel.id), eq(s.orders.externalOrderId, input.externalOrderId)))
          .limit(1);
        if (dup) throw conflict(`Order ${input.externalOrderId} from ${channel.name} was already recorded.`);
      }

      const placedAt = input.offline?.placedAt ?? new Date();
      const pricingAt = input.offline ? placedAt : new Date();
      const menu = await loadChannelMenu(tx, businessId, channel.id, { locationId: input.locationId, eventId: input.eventId, at: pricingAt, includeUnavailable: true });
      const byVariant = indexMenu(menu);

      const reviewReasons: string[] = [];
      const lines: (CalcLine & {
        productId: string;
        variantId: string;
        name: string;
        variantName: string;
        basePricePaise: number;
        modifiersPaise: number;
        priceSource: string;
        notes?: string;
        kdsStation: string | null;
        taxCategoryId: string | null;
        modifiers: { optionId: string; groupName: string; name: string; pricePaise: number }[];
      })[] = [];

      for (const [i, item] of input.items.entries()) {
        const found = byVariant.get(item.variantId);
        if (!found) throw invalid(`Item ${i + 1} is not on the ${channel.name} menu.`);
        const { product, variant } = found;
        if (!product.available || !variant.available) {
          if (!input.offline) throw invalid(`${product.name} is currently unavailable.`);
          reviewReasons.push(`${product.name} was unavailable when synced`);
        }
        // Modifier validation: options must belong to this product's groups and respect min/max.
        const chosen: { optionId: string; groupName: string; name: string; pricePaise: number }[] = [];
        for (const g of product.modifierGroups) {
          const picked = g.options.filter((o) => item.modifierOptionIds.includes(o.id));
          if (picked.length < g.minSelect) throw invalid(`Choose at least ${g.minSelect} option(s) for "${g.name}" on ${product.name}.`);
          if (picked.length > g.maxSelect) throw invalid(`Choose at most ${g.maxSelect} option(s) for "${g.name}" on ${product.name}.`);
          for (const o of picked) {
            if (!o.available && !input.offline) throw invalid(`${o.name} is unavailable.`);
            chosen.push({ optionId: o.id, groupName: g.name, name: o.name, pricePaise: o.pricePaise });
          }
        }
        if (chosen.length !== new Set(item.modifierOptionIds).size) throw invalid(`Invalid option selected for ${product.name}.`);

        const modifiersPaise = chosen.reduce((a, m) => a + m.pricePaise, 0);
        let unitPrice = variant.pricePaise + modifiersPaise;
        if (ctx.requirePositivePrices && unitPrice <= 0) {
          throw invalid(`${product.name} does not have a price set yet and cannot be ordered online.`);
        }
        if (input.offline && item.clientUnitPricePaise !== undefined && item.clientUnitPricePaise !== unitPrice) {
          reviewReasons.push(`${product.name}: charged ${item.clientUnitPricePaise / 100} offline, current price ${unitPrice / 100}`);
          unitPrice = item.clientUnitPricePaise;
        }
        lines.push({
          key: String(i),
          quantity: item.quantity,
          unitPricePaise: unitPrice,
          rates: product.taxRates,
          productId: product.id,
          variantId: variant.id,
          name: product.name,
          variantName: variant.name,
          basePricePaise: variant.pricePaise,
          modifiersPaise,
          priceSource: input.offline && unitPrice !== variant.pricePaise + modifiersPaise ? "offline_client" : variant.priceSource,
          notes: item.notes,
          kdsStation: product.kdsStation,
          taxCategoryId: product.taxCategoryId,
          modifiers: chosen,
        });
      }

      const subtotalPreview = lines.reduce((a, l) => a + l.unitPricePaise * l.quantity, 0);
      if (ctx.requirePositivePrices && subtotalPreview <= 0) {
        throw invalid("Order subtotal must be greater than zero.");
      }

      const msEval = ctx.milestoneRule
        ? evaluateMilestones(
            subtotalPreview,
            ctx.milestoneRule.milestones,
            ctx.milestoneRule.rule,
            ctx.milestoneRule.selectedMilestoneId,
          )
        : { unlocked: [], applied: [], freeDelivery: false, discountPaise: 0, freeGifts: [], freeGiftProductIds: [] };

      if (msEval.freeGiftProductIds.length > 0) {
        const giftProductSet = new Set(msEval.freeGiftProductIds);
        for (const cat of menu.categories) {
          for (const p of cat.products) {
            if (!giftProductSet.has(p.id) || !p.available) continue;
            const v = p.variants.find((vr) => vr.available) ?? p.variants[0];
            if (!v) continue;
            lines.push({
              key: `gift:${p.id}`,
              productId: p.id,
              variantId: v.id,
              quantity: 1,
              unitPricePaise: 0,
              rates: [],
              name: p.name,
              variantName: "Free Gift",
              basePricePaise: 0,
              modifiersPaise: 0,
              priceSource: "milestone_gift",
              notes: "Milestone Free Gift",
              kdsStation: p.kdsStation,
              taxCategoryId: p.taxCategoryId,
              modifiers: [],
            });
          }
        }
      }

      if (ctx.codMaxLimitPaise && ctx.codMaxLimitPaise > 0 && subtotalPreview > ctx.codMaxLimitPaise) {
        throw invalid(`Cash on Delivery is available only for orders up to ₹${Math.round(ctx.codMaxLimitPaise / 100)}. Please pay online.`);
      }

      let computedDeliveryFeePaise = 0;
      if (input.fulfillment === "delivery" && ctx.deliveryRule) {
        if (ctx.deliveryRule.minOrderPaise > 0 && subtotalPreview < ctx.deliveryRule.minOrderPaise) {
          throw invalid(`Minimum order for home delivery is ₹${Math.round(ctx.deliveryRule.minOrderPaise / 100)}.`);
        }
        const freeAt = ctx.deliveryRule.freeThresholdPaise;
        const thresholdFree = freeAt > 0 && subtotalPreview >= freeAt;
        computedDeliveryFeePaise = thresholdFree || msEval.freeDelivery ? 0 : ctx.deliveryRule.feePaise;
      }

      const codFee = ctx.codFeePaise && ctx.codFeePaise > 0 ? ctx.codFeePaise : 0;
      const giftNote = msEval.freeGifts.length > 0 ? `Free Gift: ${msEval.freeGifts.join(", ")}` : "";
      const finalNotes = [input.notes, giftNote].filter(Boolean).join(" · ") || null;

      let customerId: string | null = input.customer?.id ?? null;
      if (!customerId && input.customer?.phone) {
        customerId = await upsertCustomerByPhone(tx, businessId, {
          phone: input.customer.phone,
          name: input.customer.name,
          email: input.customer.email,
          birthday: input.customer.birthday,
          marketingConsent: input.customer.marketingConsent ?? false,
          consentSource: ctx.source,
        });
      }

      let coupon: CouponEvaluation | null = null;
      if (input.couponCode) coupon = await evaluateCoupon(tx, businessId, input.couponCode, { channelId: channel.id, subtotalPaise: subtotalPreview, customerId, at: placedAt });

      let loyaltyDiscount = 0;
      if (input.loyaltyPointsToRedeem > 0) {
        if (!settings.loyaltyEnabled) throw invalid("Loyalty is not enabled.");
        if (!customerId) throw invalid("Attach a customer to redeem points.");
        const [cust] = await tx.select({ points: s.customers.pointsBalance }).from(s.customers).where(eq(s.customers.id, customerId)).for("update");
        if (!cust || cust.points < input.loyaltyPointsToRedeem) throw invalid("Not enough loyalty points.");
        loyaltyDiscount = input.loyaltyPointsToRedeem * settings.loyaltyPointValuePaise;
      }

      const deliveryRates =
        ctx.deliveryRule?.gstRateBps && ctx.deliveryRule.gstRateBps > 0
          ? [{ id: "delivery-gst", name: "Delivery GST", rateBps: ctx.deliveryRule.gstRateBps }]
          : [];
      const charges = [
        ...(channel.packagingChargePaise > 0
          ? [{ key: "packaging", name: "Packaging", amountPaise: channel.packagingChargePaise, rates: menu.chargeTaxRates }]
          : []),
        ...(computedDeliveryFeePaise > 0
          ? [{ key: "delivery", name: "Home Delivery", amountPaise: computedDeliveryFeePaise, rates: deliveryRates }]
          : []),
        ...(codFee > 0
          ? [{ key: "cod", name: "COD Fee", amountPaise: codFee, rates: [] }]
          : []),
        ...(input.tipPaise > 0
          ? [{ key: "tip", name: "Kitchen Tip", amountPaise: input.tipPaise, rates: [] }]
          : []),
      ];
      const calc = calculateOrder({
        lines,
        charges,
        orderDiscountPaise: (coupon?.discountPaise ?? 0) + loyaltyDiscount + msEval.discountPaise,
        pricesIncludeTax: settings.pricesIncludeTax,
        roundToRupee: settings.roundingMode === "nearest_rupee",
      });

      // Cost & commission snapshots (estimates, labelled as such in reports).
      const costs = await variantCosts(tx, businessId, lines.map((l) => l.variantId));
      const modCosts = await modifierOptionCosts(tx, [...new Set(lines.flatMap((l) => l.modifiers.map((m) => m.optionId)))]);
      const unitCosts = lines.map((l) => {
        const c = costs.get(l.variantId);
        const mods = l.modifiers.reduce((a, m) => a + (modCosts.get(m.optionId) ?? 0), 0);
        return { recipeVersionId: c?.recipeVersionId ?? null, unitCostPaise: c ? roundPaise(c.foodPaise + c.packagingPaise + mods) : 0 };
      });
      const estimatedCogs = unitCosts.reduce((a, c, i) => a + c.unitCostPaise * lines[i].quantity, 0);
      const undiscounted = calculateOrder({ lines, charges, pricesIncludeTax: settings.pricesIncludeTax, roundToRupee: false });
      const exTax = (r: typeof calc) => r.lines.reduce((a, l) => a + l.taxablePaise, 0) + r.charges.reduce((a, c) => a + c.amountPaise - (settings.pricesIncludeTax ? c.taxPaise : 0), 0);
      const econ = estimateOrderFees({
        channel,
        grossInclTaxPaise: calc.totalPaise,
        subtotalExTaxPaise: exTax(undiscounted),
        netAfterDiscountExTaxPaise: exTax(calc),
      });
      // Marketplace fees exclude payment fees here: platforms settle net of them, captured on settlement import.
      const commission = econ.commissionPaise + econ.taxOnCommissionPaise + econ.fixedFeePaise;

      const requiresPayment = (ctx.source === "kiosk" || ctx.source === "qr") && !ctx.sendToKitchenBeforePayment && calc.totalPaise > 0;
      const status: OrderStatus = input.hold ? "draft" : requiresPayment ? "pending_payment" : "confirmed";
      const day = businessDay(placedAt, settings.timezone);
      const orderNumber = await nextOrderNumber(tx, businessId, day, settings.orderNumberPrefix);
      const now = new Date();

      const [order] = await tx
        .insert(s.orders)
        .values({
          businessId,
          orderNumber,
          businessDay: day,
          publicToken: randomToken(18),
          channelId: channel.id,
          truckId: ctx.truckId ?? settings.defaultTruckId,
          locationId: input.locationId ?? settings.defaultLocationId,
          eventId: input.eventId ?? null,
          qrCodeId: ctx.qrCodeId ?? null,
          deviceId: ctx.deviceId ?? null,
          cashSessionId: ctx.cashSessionId ?? null,
          externalOrderId: input.externalOrderId ?? null,
          idempotencyKey: input.idempotencyKey,
          status,
          paymentStatus: calc.totalPaise === 0 ? "paid" : "unpaid",
          fulfillment: input.fulfillment,
          deliveryAddress: input.deliveryAddress ?? null,
          deliveryLandmark: input.deliveryLandmark ?? null,
          deliveryPincode: input.deliveryPincode ?? null,
          deliveryFeePaise: computedDeliveryFeePaise,
          tipPaise: input.tipPaise,
          scheduledFor: input.scheduledFor ?? null,
          cutleryRequested: input.cutleryRequested,
          customerId,
          customerName: input.customer?.name ?? null,
          customerPhone: input.customer?.phone ?? null,
          notes: finalNotes,
          pricesIncludeTax: settings.pricesIncludeTax,
          subtotalPaise: calc.subtotalPaise,
          discountPaise: calc.discountPaise,
          chargesPaise: calc.chargesPaise,
          taxPaise: calc.taxPaise,
          roundingPaise: calc.roundingPaise,
          totalPaise: calc.totalPaise,
          estimatedCogsPaise: estimatedCogs,
          estimatedCommissionPaise: channel.kind === "marketplace" ? commission : 0,
          couponId: coupon?.couponId ?? null,
          couponCode: coupon?.code ?? null,
          discountFundedBy: calc.discountPaise > 0 ? (coupon?.fundedBy ?? "business") : null,
          loyaltyPointsRedeemed: input.loyaltyPointsToRedeem,
          isOfflineSync: !!input.offline,
          needsReview: reviewReasons.length > 0,
          reviewReason: reviewReasons.join("; ") || null,
          isDemo: ctx.isDemo ?? false,
          createdBy: actorUserId(actor),
          placedAt,
          confirmedAt: status === "confirmed" ? now : null,
        })
        .returning();

      for (const [i, l] of lines.entries()) {
        const r = calc.lines[i];
        const [item] = await tx
          .insert(s.orderItems)
          .values({
            orderId: order.id,
            productId: l.productId,
            variantId: l.variantId,
            name: l.name,
            variantName: l.variantName === "Regular" ? null : l.variantName,
            quantity: l.quantity,
            unitPricePaise: l.unitPricePaise,
            basePricePaise: l.basePricePaise,
            modifiersPaise: l.modifiersPaise,
            lineSubtotalPaise: r.lineSubtotalPaise,
            lineDiscountPaise: r.lineDiscountPaise,
            taxableAmountPaise: r.taxablePaise,
            lineTaxPaise: r.taxPaise,
            lineTotalPaise: r.lineTotalPaise,
            taxCategoryId: l.taxCategoryId,
            taxRateBps: l.rates.reduce((a, x) => a + x.rateBps, 0),
            priceSource: l.priceSource,
            recipeVersionId: unitCosts[i].recipeVersionId,
            unitCostPaise: unitCosts[i].unitCostPaise,
            notes: l.notes ?? null,
            kdsStation: l.kdsStation,
          })
          .returning({ id: s.orderItems.id });
        if (l.modifiers.length) {
          await tx.insert(s.orderItemModifiers).values(l.modifiers.map((m) => ({ orderItemId: item.id, modifierOptionId: m.optionId, groupName: m.groupName, name: m.name, pricePaise: m.pricePaise })));
        }
      }
      if (calc.taxes.length) {
        await tx.insert(s.orderTaxes).values(calc.taxes.map((t) => ({ orderId: order.id, taxRateId: t.rateId, name: t.name, rateBps: t.rateBps, taxablePaise: t.taxablePaise, taxPaise: t.taxPaise })));
      }
      if (calc.charges.length) {
        await tx.insert(s.orderCharges).values(calc.charges.map((c) => ({ orderId: order.id, kind: "packaging" as const, name: c.name, amountPaise: c.amountPaise })));
      }
      if (channel.kind === "marketplace") {
        await tx.insert(s.orderFeeEstimates).values({
          orderId: order.id,
          commissionBasePaise: econ.commissionBasePaise,
          commissionPaise: econ.commissionPaise,
          taxOnCommissionPaise: econ.taxOnCommissionPaise,
          fixedFeePaise: econ.fixedFeePaise,
          paymentFeePaise: econ.paymentFeePaise,
          commissionBps: channel.commissionBps,
          verifiedRates: channel.commissionVerified,
        });
      }
      await tx.insert(s.orderStatusHistory).values({ orderId: order.id, fromStatus: null, toStatus: status, source: ctx.source, actorId: actorUserId(actor), note: input.offline ? "Synced from offline queue" : null });

      if (coupon) await recordCouponRedemption(tx, coupon, order.id, customerId);
      if (input.loyaltyPointsToRedeem > 0 && customerId) {
        await tx.insert(s.loyaltyLedger).values({ customerId, orderId: order.id, points: -input.loyaltyPointsToRedeem, reason: "redeem", idempotencyKey: `order:${order.id}:redeem`, actorId: actorUserId(actor) });
        await tx.update(s.customers).set({ pointsBalance: sql`${s.customers.pointsBalance} - ${input.loyaltyPointsToRedeem}` }).where(eq(s.customers.id, customerId));
      }

      // New POS sales respect "no negative stock"; offline syncs and marketplace orders already happened.
      if (reached(status, settings.inventoryConsumptionPoint)) {
        await deductInventoryForOrder(tx, businessId, order.id, actorUserId(actor), { allowShortfall: !!input.offline || !!input.externalOrderId });
      }

      if (order.needsReview) {
        await raiseNotification(tx, businessId, {
          type: "order_review",
          severity: "warning",
          title: `Order ${orderNumber} needs review`,
          body: order.reviewReason ?? undefined,
          link: `/orders/${order.id}`,
          dedupeKey: `order_review:${order.id}`,
        });
      }

      await audit(tx, actor, {
        action: "order.created",
        entityType: "order",
        entityId: order.id,
        summary: `${orderNumber} via ${channel.name}: ${lines.length} line(s), total ${calc.totalPaise / 100}`,
        after: { status, totalPaise: calc.totalPaise, channel: channel.code, items: lines.map((l) => ({ v: l.variantId, q: l.quantity, p: l.unitPricePaise })) },
      });

      return { id: order.id, orderNumber, publicToken: order.publicToken, status, totalPaise: calc.totalPaise, duplicate: false };
    });
  } catch (err) {
    // A concurrent request with the same idempotency key won the race: return its order.
    if (isUniqueViolation(err)) {
      const existing = await existingByKey(db, businessId, input.idempotencyKey);
      if (existing) return existing;
    }
    if (err instanceof AppError) throw err;
    throw err;
  }
}

/** Order lines needed to build a preview cart quote without persisting (kiosk/QR/POS display). */
export async function quoteOrder(db: Db, actor: Actor, raw: Pick<CreateOrderInput, "channelId" | "items" | "couponCode" | "locationId">) {
  const settings = await getSettings(db, actor.businessId);
  const menu = await loadChannelMenu(db, actor.businessId, raw.channelId, { locationId: raw.locationId ?? null });
  const byVariant = indexMenu(menu);
  const items = z.array(OrderItemInput).parse(raw.items);
  const lines: CalcLine[] = items.map((it, i) => {
    const f = byVariant.get(it.variantId);
    if (!f) throw invalid("An item in the cart is no longer on the menu.");
    const mods = f.product.modifierGroups.flatMap((g) => g.options).filter((o) => it.modifierOptionIds.includes(o.id));
    return { key: String(i), quantity: it.quantity, unitPricePaise: f.variant.pricePaise + mods.reduce((a, m) => a + m.pricePaise, 0), rates: f.product.taxRates };
  });
  let discount = 0;
  if (raw.couponCode) {
    const ev = await db.transaction((tx) =>
      evaluateCoupon(tx, actor.businessId, raw.couponCode!, { channelId: raw.channelId, subtotalPaise: lines.reduce((a, l) => a + l.unitPricePaise * l.quantity, 0), at: new Date() }),
    );
    discount = ev.discountPaise;
  }
  return calculateOrder({
    lines,
    charges: menu.channel.packagingChargePaise ? [{ key: "packaging", name: "Packaging", amountPaise: menu.channel.packagingChargePaise, rates: menu.chargeTaxRates }] : [],
    orderDiscountPaise: discount,
    pricesIncludeTax: settings.pricesIncludeTax,
    roundToRupee: settings.roundingMode === "nearest_rupee",
  });
}

export async function orderIdsForVariants(db: Db, variantIds: string[]) {
  if (!variantIds.length) return [];
  return db.selectDistinct({ id: s.orderItems.orderId }).from(s.orderItems).where(inArray(s.orderItems.variantId, variantIds));
}
