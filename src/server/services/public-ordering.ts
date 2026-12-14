import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/create";
import * as s from "../db/schema";
import type { DeviceActor, PublicActor } from "../actor";
import { enforceRateLimit } from "../rate-limit";
import { AppError, invalid, notFound } from "../errors";
import { getChannelByCode, getSettings } from "./business";
import { getDirectUpiConfig } from "./integrations/service";
import { createOrder, OrderItemInput } from "./orders/create";
import { STATUS_LABEL } from "@/lib/order-status";
import { getKioskState, kioskRuntime } from "./kiosk/config";
import { getWebsiteConfig } from "./website";

export const PublicOrderInput = z.object({
  idempotencyKey: z.string().min(8).max(100),
  items: z.array(OrderItemInput).min(1).max(30),
  customerName: z.string().trim().min(1, "Enter a name for pickup").max(60),
  customerPhone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ]{7,16}$/, "Enter a valid phone number")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  marketingConsent: z.boolean().default(false),
  notes: z.string().trim().max(200).optional(),
  couponCode: z.string().trim().max(40).optional(),
  /** Kiosk only; must be one of the service modes enabled in the published kiosk config. */
  fulfillment: z.enum(["takeaway", "dine_in"]).optional(),
});

export async function resolveQr(db: Db, slug: string) {
  if (!/^[a-z0-9]{6,20}$/.test(slug)) return null;
  const [qr] = await db
    .select({ qr: s.qrCodes, location: s.locations.name })
    .from(s.qrCodes)
    .leftJoin(s.locations, eq(s.locations.id, s.qrCodes.locationId))
    .where(eq(s.qrCodes.slug, slug))
    .limit(1);
  return qr ?? null;
}

export async function recordQrScan(db: Db, qrId: string) {
  await db.update(s.qrCodes).set({ scans: sql`${s.qrCodes.scans} + 1` }).where(eq(s.qrCodes.id, qrId));
}

/** QR order from a customer's phone. No account. Rate-limited per IP. Never marks anything paid. */
export async function placeQrOrder(db: Db, input: { slug: string; ip: string | null; order: z.input<typeof PublicOrderInput> }) {
  const qr = await resolveQr(db, input.slug);
  if (!qr || qr.qr.status !== "active") throw notFound("QR code");
  await enforceRateLimit(db, `qr-order:${input.ip ?? "unknown"}`, 8, 10 * 60, "Too many orders from this device. Please order at the counter.");
  const o = PublicOrderInput.parse(input.order);
  const settings = await getSettings(db, qr.qr.businessId);
  const actor: PublicActor = { kind: "public", businessId: qr.qr.businessId, ip: input.ip };
  return createOrder(
    db,
    actor,
    {
      idempotencyKey: `qr:${o.idempotencyKey}`,
      channelId: qr.qr.channelId,
      items: o.items,
      customer: { name: o.customerName, phone: o.customerPhone, marketingConsent: o.marketingConsent },
      notes: o.notes,
      couponCode: o.couponCode || undefined,
      locationId: qr.qr.locationId,
      eventId: qr.qr.eventId,
      fulfillment: "pickup",
    },
    { source: "qr", qrCodeId: qr.qr.id, truckId: qr.qr.truckId, sendToKitchenBeforePayment: settings.qrSendToKitchenBeforePayment },
  );
}

/** Kiosk order from a paired, active kiosk device. */
export async function placeKioskOrder(db: Db, device: DeviceActor, deviceRow: typeof s.devices.$inferSelect, raw: z.input<typeof PublicOrderInput>) {
  const o = PublicOrderInput.parse(raw);
  const state = await getKioskState(db, device.businessId);
  if (state?.maintenance) throw new AppError(state.maintenanceMessage || "The kiosk is paused right now. Please order at the counter.", "unavailable");
  const totalQty = o.items.reduce((a, i) => a + i.quantity, 0);
  if (totalQty > deviceRow.maxItemsPerOrder) throw invalid(`Kiosk orders are limited to ${deviceRow.maxItemsPerOrder} items. Please order larger quantities at the counter.`);
  await enforceRateLimit(db, `kiosk-order:${device.deviceId}`, 30, 10 * 60);
  const settings = await getSettings(db, device.businessId);
  const channelId = deviceRow.channelId ?? (await getChannelByCode(db, device.businessId, "kiosk")).id;
  const { config } = await kioskRuntime(db, device.businessId, channelId);
  const fulfillment = o.fulfillment ?? config.behavior.serviceModes[0];
  if (!config.behavior.serviceModes.includes(fulfillment)) throw invalid("That service option isn't available on this kiosk.");
  if (o.couponCode && !config.behavior.couponsEnabled) throw invalid("Promo codes can't be used on this kiosk.");
  return createOrder(
    db,
    device,
    {
      idempotencyKey: `kiosk:${device.deviceId}:${o.idempotencyKey}`,
      channelId,
      items: o.items,
      customer: { name: o.customerName, phone: o.customerPhone, marketingConsent: o.marketingConsent },
      notes: o.notes,
      couponCode: o.couponCode || undefined,
      locationId: deviceRow.locationId,
      // Kiosk takeaway orders have always been stored as "pickup"; keep that so KDS and reports don't change.
      fulfillment: fulfillment === "dine_in" ? "dine_in" : "pickup",
    },
    { source: "kiosk", deviceId: device.deviceId, truckId: deviceRow.truckId, sendToKitchenBeforePayment: settings.kioskSendToKitchenBeforePayment },
  );
}

export type PublicOrderStatus = {
  orderNumber: string;
  status: string;
  statusLabel: string;
  paymentStatus: string;
  fulfillment: string;
  deliveryAddress: string | null;
  deliveryFeePaise: number;
  tipPaise: number;
  scheduledFor: string | null;
  totalPaise: number;
  paidPaise: number;
  currency: string;
  locale: string;
  placedAt: string;
  readyAt: string | null;
  items: { name: string; quantity: number; modifiers: string[] }[];
  businessName: string;
  canGiveFeedback: boolean;
  directUpi?: { upiId: string; payeeName: string; merchantCode?: string } | null;
  referralCode?: string | null;
  loyaltyPointsBalance?: number | null;
  loyaltyPointsEarned?: number;
  googleReviewUrl?: string | null;
  instagramHandle?: string | null;
  referralBonusPoints?: number;
};

/** Status by public token. Exposes only what a customer needs — no internal ids, no other customers' data. */
export async function publicOrderStatus(db: Db, token: string): Promise<PublicOrderStatus | null> {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) return null;
  const [o] = await db.select().from(s.orders).where(eq(s.orders.publicToken, token)).limit(1);
  if (!o) return null;
  const [settings, directUpi, siteConfig] = await Promise.all([
    getSettings(db, o.businessId),
    getDirectUpiConfig(db, o.businessId),
    getWebsiteConfig(db, o.businessId),
  ]);
  const items = await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, o.id));
  const mods = items.length ? await db.select().from(s.orderItemModifiers).where(inArray(s.orderItemModifiers.orderItemId, items.map((i) => i.id))) : [];
  const [fb] = await db.select({ id: s.feedback.id }).from(s.feedback).where(and(eq(s.feedback.orderId, o.id))).limit(1);
  const cust = o.customerId
    ? (await db.select({ referralCode: s.customers.referralCode, pointsBalance: s.customers.pointsBalance }).from(s.customers).where(eq(s.customers.id, o.customerId)).limit(1))[0]
    : null;
  return {
    orderNumber: o.orderNumber,
    status: o.status,
    statusLabel: STATUS_LABEL[o.status],
    paymentStatus: o.paymentStatus,
    fulfillment: o.fulfillment,
    deliveryAddress: o.deliveryAddress,
    deliveryFeePaise: o.deliveryFeePaise,
    tipPaise: o.tipPaise,
    scheduledFor: o.scheduledFor?.toISOString() ?? null,
    totalPaise: o.totalPaise,
    paidPaise: o.paidPaise,
    currency: settings.currency,
    locale: settings.locale,
    placedAt: o.placedAt.toISOString(),
    readyAt: o.readyAt?.toISOString() ?? null,
    items: items.map((i) => ({ name: i.variantName ? `${i.name} (${i.variantName})` : i.name, quantity: i.quantity, modifiers: mods.filter((m) => m.orderItemId === i.id).map((m) => m.name) })),
    businessName: settings.displayName,
    canGiveFeedback: o.status === "completed" && !fb,
    directUpi,
    referralCode: cust?.referralCode ?? null,
    loyaltyPointsBalance: cust?.pointsBalance ?? null,
    loyaltyPointsEarned: o.loyaltyPointsEarned,
    googleReviewUrl: siteConfig.contact.googleReviewUrl || null,
    instagramHandle: siteConfig.contact.instagramHandle || null,
    referralBonusPoints: siteConfig.pages.offers.referralBonusPoints,
  };
}

export async function submitFeedback(db: Db, input: { token: string; rating: number; comment?: string; ip: string | null }) {
  await enforceRateLimit(db, `feedback:${input.ip ?? "unknown"}`, 10, 60 * 60);
  const rating = Math.round(input.rating);
  if (rating < 1 || rating > 5) throw invalid("Choose 1 to 5 stars.");
  const [o] = await db.select({ id: s.orders.id, businessId: s.orders.businessId, customerId: s.orders.customerId, status: s.orders.status }).from(s.orders).where(eq(s.orders.publicToken, input.token));
  if (!o || o.status !== "completed") throw invalid("Feedback opens once your order is completed.");
  const [existing] = await db.select({ id: s.feedback.id }).from(s.feedback).where(eq(s.feedback.orderId, o.id));
  if (existing) throw invalid("Thanks — we already have your feedback.");
  await db.insert(s.feedback).values({ businessId: o.businessId, orderId: o.id, customerId: o.customerId, rating, comment: input.comment?.trim().slice(0, 500) || null, source: "qr" });
}
