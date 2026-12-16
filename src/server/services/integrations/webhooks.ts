import { and, eq, isNotNull, sql } from "drizzle-orm";
import type { Db, Tx } from "../../db/create";
import * as s from "../../db/schema";
import { decryptSecret, sha256 } from "../../crypto";
import { logError } from "../../errors";
import { razorpayAdapter } from "./razorpay";
import { youpiAdapter } from "./youpi";
import { refreshPaymentStatus } from "../payments";
import { transitionOrder } from "../orders/lifecycle";
import { raiseNotification } from "../notifications";

/**
 * Stable event id: provider id when present, otherwise a hash of the raw body.
 * Never random — retries of the same delivery must map to the same id.
 */
export function webhookEventId(provider: string, explicitId: unknown, rawBody: string): string {
  const id = typeof explicitId === "string" || typeof explicitId === "number" ? String(explicitId).trim() : "";
  return id ? id.slice(0, 200) : `${provider}:body:${sha256(rawBody)}`;
}

/** Inserts the event once. Returns null when this (provider, eventId) was already received. Race-safe. */
export async function recordWebhookEvent(
  db: Db,
  e: { provider: string; eventId: string; eventType: string; businessId: string | null; signatureValid: boolean; payload: unknown },
) {
  const [row] = await db
    .insert(s.webhookEvents)
    .values({ ...e, payload: e.payload as object, status: "received" })
    .onConflictDoNothing({ target: [s.webhookEvents.provider, s.webhookEvents.eventId] })
    .returning({ id: s.webhookEvents.id });
  return row?.id ?? null;
}

/** Outcome of one processing attempt. processed/ignored/rejected are final; failed stays retryable. */
async function markEvent(db: Db | Tx, id: string, status: "processed" | "ignored" | "failed" | "rejected", error?: string) {
  await db
    .update(s.webhookEvents)
    .set({ status, error: error ?? null, attempts: sql`${s.webhookEvents.attempts} + 1`, processedAt: status === "failed" ? null : new Date() })
    .where(eq(s.webhookEvents.id, id));
}

type RazorpayResult = { status: number; body: Record<string, unknown> };
type Entity = Record<string, unknown> | undefined;

/** A capture that must not be applied (wrong amount, currency or Razorpay order). Final — retrying won't fix it. */
class PaymentMismatch extends Error {}

/**
 * Razorpay webhook intake:
 *  1. verify HMAC signature against each stored Razorpay connection — forged events are NOT stored under
 *     their claimed id (so they can't block the genuine delivery) and get 401;
 *  2. store the event once (provider event id from X-Razorpay-Event-Id). It counts as done only once
 *     processed/ignored/rejected; a "received" or "failed" event is processed again when Razorpay retries;
 *  3. payment.captured → check amount, currency and Razorpay order id against the local order/payment, then record a
 *     provider-verified payment (idempotent on Razorpay payment id) and confirm the order if it was awaiting payment.
 *     The payment and the event's final status commit in one transaction; mismatches are stored as "rejected".
 */
export async function handleRazorpayWebhook(db: Db, rawBody: string, headers: Headers): Promise<RazorpayResult> {
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return { status: 400, body: { error: "Invalid JSON" } };
  }

  const connections = await db.select().from(s.providerConnections).where(eq(s.providerConnections.provider, "razorpay"));
  let businessId: string | null = null;
  for (const conn of connections) {
    if (!conn.encryptedCredentials) continue;
    try {
      const creds = JSON.parse(decryptSecret(conn.encryptedCredentials)) as Record<string, string>;
      if (razorpayAdapter.verifyWebhook?.(rawBody, headers, creds)) {
        businessId = conn.businessId;
        break;
      }
    } catch {
      // Undecryptable credentials for one connection must not stop checking the others.
    }
  }
  if (!businessId) {
    if (connections.length) {
      await db.insert(s.integrationLogs).values({ businessId: connections[0].businessId, provider: "razorpay", operation: "webhook", outcome: "failure", detail: "Rejected: signature did not verify" });
    }
    return { status: 401, body: { error: "Invalid signature" } };
  }
  const bizId: string = businessId;

  const eventType = String(payload.event ?? "unknown");
  const eventId = webhookEventId("razorpay", headers.get("x-razorpay-event-id") ?? payload.event_id, rawBody);
  await recordWebhookEvent(db, { provider: "razorpay", eventId, eventType, businessId: bizId, signatureValid: true, payload });
  await db.update(s.providerConnections).set({ lastWebhookAt: new Date() }).where(and(eq(s.providerConnections.provider, "razorpay"), eq(s.providerConnections.businessId, bizId)));

  let recordId: string | null = null;
  try {
    return await db.transaction(async (tx): Promise<RazorpayResult> => {
      // Row lock serialises concurrent deliveries of one event: the later one sees the earlier one's final status.
      const [evt] = await tx
        .select({ id: s.webhookEvents.id, status: s.webhookEvents.status })
        .from(s.webhookEvents)
        .where(and(eq(s.webhookEvents.provider, "razorpay"), eq(s.webhookEvents.eventId, eventId)))
        .for("update");
      if (!evt) throw new Error("Webhook event row missing");
      if (evt.status !== "received" && evt.status !== "failed") return { status: 200, body: { received: true, duplicate: true } };
      recordId = evt.id;

      if (eventType !== "payment.captured") {
        await markEvent(tx, evt.id, "ignored");
        return { status: 200, body: { received: true, ignored: eventType } };
      }
      const entity = ((payload.payload as Record<string, unknown> | undefined)?.payment as Record<string, unknown> | undefined)?.entity as Entity;
      const notes = entity?.notes as Record<string, unknown> | undefined;
      const orderId = typeof notes?.orderId === "string" ? notes.orderId : null;
      const amountPaise = typeof entity?.amount === "number" ? entity.amount : null;
      const paymentId = typeof entity?.id === "string" ? entity.id : null;
      if (!orderId || !amountPaise || !paymentId) {
        await markEvent(tx, evt.id, "ignored", "Missing order id, amount or payment id");
        return { status: 200, body: { received: true, ignored: "unlinked payment" } };
      }
      try {
        await applyCapture(tx, bizId, orderId, paymentId, amountPaise, entity);
      } catch (err) {
        if (!(err instanceof PaymentMismatch)) throw err;
        // Checks run before any write, so nothing of the capture was applied.
        await markEvent(tx, evt.id, "rejected", err.message);
        await raiseNotification(tx, bizId, { type: "payment_failed", severity: "critical", title: "A Razorpay payment did not match its order", body: `${err.message}. Not applied — check it in Razorpay. Event ${eventId}.`, link: `/orders/${orderId}`, dedupeKey: `webhook_rejected:${eventId}` });
        return { status: 200, body: { received: true, rejected: err.message } };
      }
      await markEvent(tx, evt.id, "processed");
      return { status: 200, body: { received: true } };
    });
  } catch (err) {
    logError("webhook.razorpay", err, { eventId });
    if (recordId) await markEvent(db, recordId, "failed", err instanceof Error ? err.message : "Processing failed");
    await raiseNotification(db, bizId, { type: "payment_failed", severity: "critical", title: "A Razorpay payment could not be applied", body: `Event ${eventId}. Check System Health → webhooks.`, link: "/system", dedupeKey: `webhook_failed:${eventId}` });
    return { status: 500, body: { error: "Processing failed; will be retried by Razorpay" } };
  }
}

/** Records a captured payment once it matches the local order (and the pending Razorpay payment, if one exists). */
async function applyCapture(tx: Tx, businessId: string, orderId: string, paymentId: string, amountPaise: number, entity: Entity) {
  const [order] = await tx
    .select()
    .from(s.orders)
    .where(and(eq(s.orders.id, orderId), eq(s.orders.businessId, businessId)))
    .for("update");
  if (!order) throw new Error("Order not found for payment");
  const [already] = await tx
    .select({ id: s.payments.id })
    .from(s.payments)
    .where(and(eq(s.payments.provider, "razorpay"), eq(s.payments.providerPaymentId, paymentId)));
  if (already) return; // applied earlier through another event for the same payment

  const [settings] = await tx.select({ currency: s.businessSettings.currency }).from(s.businessSettings).where(eq(s.businessSettings.businessId, businessId));
  const biz = { currency: settings?.currency ?? "INR" };
  const currency = typeof entity?.currency === "string" ? entity.currency.toUpperCase() : null;
  if (currency !== biz.currency.toUpperCase()) throw new PaymentMismatch(`Currency ${currency ?? "missing"} does not match ${biz.currency}`);

  const providerOrderId = typeof entity?.order_id === "string" ? entity.order_id : null;
  const pending = await tx
    .select()
    .from(s.payments)
    .where(and(eq(s.payments.orderId, order.id), eq(s.payments.provider, "razorpay"), eq(s.payments.status, "pending"), isNotNull(s.payments.providerOrderId)));
  const local = pending.find((p) => p.providerOrderId === providerOrderId);
  if (pending.length && !local) throw new PaymentMismatch(`Razorpay order id ${providerOrderId ?? "missing"} does not match the pending payment`);
  const due = local ? local.amountPaise : order.totalPaise - order.paidPaise;
  if (amountPaise !== due) throw new PaymentMismatch(`Captured amount ${amountPaise} paise does not match ${due} paise due`);

  const captured = {
    status: "succeeded" as const,
    amountPaise,
    currency: biz.currency,
    reference: paymentId,
    providerPaymentId: paymentId,
    providerOrderId,
    feePaise: typeof entity?.fee === "number" ? entity.fee : 0,
    verification: "provider_webhook" as const,
    succeededAt: new Date(),
  };
  if (local) {
    await tx.update(s.payments).set(captured).where(eq(s.payments.id, local.id));
  } else {
    await tx
      .insert(s.payments)
      .values({ ...captured, businessId, orderId: order.id, method: "online", provider: "razorpay", idempotencyKey: `razorpay:${paymentId}` })
      .onConflictDoNothing();
  }
  const st = await refreshPaymentStatus(tx, order.id);
  if (order.status === "cancelled") {
    await raiseNotification(tx, businessId, {
      type: "payment_failed",
      severity: "warning",
      title: `Online payment received for cancelled order ${order.orderNumber}`,
      body: "Refund the customer from the order page.",
      link: `/orders/${order.id}`,
      dedupeKey: `paid_cancelled:${order.id}`,
    });
  } else if (order.status === "pending_payment" && st.status === "paid") {
    await transitionOrder(tx, { kind: "provider", businessId, provider: "razorpay" }, order.id, "confirmed", { reason: "Online payment confirmed by Razorpay webhook" });
  }
}

const YOUPI_SUCCESS_EVENTS = new Set([
  "OBSERVED_SUCCESS",
  "PAYMENT_OBSERVED_SUCCESS",
  "RECONCILED",
  "PAYMENT_RECONCILED",
  "SUCCESS",
]);

/**
 * Processes a YouPI-PG webhook: verifies HMAC-SHA256 signature over raw bytes + timestamp freshness,
 * deduplicates by X-Gateway-Delivery-Id, verifies amount/currency/method, and confirms the order.
 */
export async function handleYoupiWebhook(db: Db, rawBody: string, headers: Headers): Promise<RazorpayResult> {
  const connections = await db.select().from(s.providerConnections).where(eq(s.providerConnections.provider, "youpi"));
  let businessId: string | null = null;
  for (const conn of connections) {
    if (!conn.encryptedCredentials || conn.status === "disconnected") continue;
    try {
      const creds = JSON.parse(decryptSecret(conn.encryptedCredentials)) as Record<string, string>;
      if (youpiAdapter.verifyWebhook?.(rawBody, headers, creds)) {
        businessId = conn.businessId;
        break;
      }
    } catch {
      // Ignore unreadable credentials for unrelated connections
    }
  }
  if (!businessId) {
    if (connections.length) {
      await db.insert(s.integrationLogs).values({
        businessId: connections[0].businessId,
        provider: "youpi",
        operation: "webhook",
        outcome: "failure",
        detail: "Rejected: YouPI-PG signature or timestamp did not verify",
      });
    }
    return { status: 401, body: { error: "Invalid YouPI-PG signature" } };
  }
  const bizId = businessId;

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return { status: 400, body: { error: "Malformed JSON" } };
  }

  const eventType = String(headers.get("x-gateway-event") ?? payload.event ?? "unknown").toUpperCase();
  const eventId = webhookEventId(
    "youpi",
    headers.get("x-gateway-delivery-id") ?? payload.delivery_id ?? payload.event_id,
    rawBody,
  );
  await recordWebhookEvent(db, { provider: "youpi", eventId, eventType, businessId: bizId, signatureValid: true, payload });
  await db
    .update(s.providerConnections)
    .set({ lastWebhookAt: new Date() })
    .where(and(eq(s.providerConnections.provider, "youpi"), eq(s.providerConnections.businessId, bizId)));

  let recordId: string | null = null;
  try {
    return await db.transaction(async (tx): Promise<RazorpayResult> => {
      const [evt] = await tx
        .select({ id: s.webhookEvents.id, status: s.webhookEvents.status })
        .from(s.webhookEvents)
        .where(and(eq(s.webhookEvents.provider, "youpi"), eq(s.webhookEvents.eventId, eventId)))
        .for("update");
      if (!evt) throw new Error("Webhook event row missing");
      if (evt.status !== "received" && evt.status !== "failed") return { status: 200, body: { received: true, duplicate: true } };
      recordId = evt.id;

      const method = String(payload.method ?? payload.payment_method ?? "").toUpperCase();
      if (!YOUPI_SUCCESS_EVENTS.has(eventType) || method === "COD" || method === "CASH") {
        await markEvent(tx, evt.id, "ignored", method === "COD" ? "COD event ignored for digital settlement" : undefined);
        return { status: 200, body: { received: true, ignored: eventType } };
      }

      const dataObj = (payload.data && typeof payload.data === "object" ? payload.data : payload) as Record<string, unknown>;
      const metadata = (dataObj.metadata && typeof dataObj.metadata === "object" ? dataObj.metadata : {}) as Record<string, unknown>;
      const orderId = typeof metadata.orderId === "string" ? metadata.orderId : null;
      const providerPaymentId = String(dataObj.payment_id ?? dataObj.session_id ?? dataObj.id ?? "");
      const amountPaise = typeof dataObj.amount === "number" ? dataObj.amount : null;
      const currency = typeof dataObj.currency === "string" ? dataObj.currency.toUpperCase() : "INR";
      const utr = typeof dataObj.utr === "string" ? dataObj.utr : null;

      if (!orderId || !providerPaymentId || amountPaise === null) {
        await markEvent(tx, evt.id, "ignored", "Missing orderId, payment_id, or amount");
        return { status: 200, body: { received: true, ignored: "unlinked payment" } };
      }

      try {
        await applyYoupiCapture(tx, bizId, orderId, providerPaymentId, amountPaise, currency, utr);
      } catch (err) {
        if (!(err instanceof PaymentMismatch)) throw err;
        await markEvent(tx, evt.id, "rejected", err.message);
        await raiseNotification(tx, bizId, {
          type: "payment_failed",
          severity: "critical",
          title: "A YouPI-PG payment did not match its order",
          body: `${err.message}. Not applied — Event ${eventId}.`,
          link: `/orders/${orderId}`,
          dedupeKey: `webhook_rejected:${eventId}`,
        });
        return { status: 200, body: { received: true, rejected: err.message } };
      }

      await markEvent(tx, evt.id, "processed");
      return { status: 200, body: { received: true } };
    });
  } catch (err) {
    logError("webhook.youpi", err, { eventId });
    if (recordId) await markEvent(db, recordId, "failed", err instanceof Error ? err.message : "Processing failed");
    await raiseNotification(db, bizId, {
      type: "payment_failed",
      severity: "critical",
      title: "A YouPI-PG payment could not be applied",
      body: `Event ${eventId}. Check System Health → webhooks.`,
      link: "/system",
      dedupeKey: `webhook_failed:${eventId}`,
    });
    return { status: 500, body: { error: "Processing failed; will be retried by YouPI-PG" } };
  }
}

async function applyYoupiCapture(
  tx: Tx,
  businessId: string,
  orderId: string,
  providerPaymentId: string,
  amountPaise: number,
  currency: string,
  utr: string | null,
) {
  const [order] = await tx
    .select()
    .from(s.orders)
    .where(and(eq(s.orders.id, orderId), eq(s.orders.businessId, businessId)))
    .for("update");
  if (!order) throw new Error("Order not found for YouPI-PG payment");

  const [already] = await tx
    .select({ id: s.payments.id })
    .from(s.payments)
    .where(and(eq(s.payments.provider, "youpi"), eq(s.payments.providerPaymentId, providerPaymentId), eq(s.payments.status, "succeeded")));
  if (already) return;

  const [settings] = await tx.select({ currency: s.businessSettings.currency }).from(s.businessSettings).where(eq(s.businessSettings.businessId, businessId));
  const bizCurrency = (settings?.currency ?? "INR").toUpperCase();
  if (currency !== bizCurrency) throw new PaymentMismatch(`Currency ${currency} does not match ${bizCurrency}`);

  const pending = await tx
    .select()
    .from(s.payments)
    .where(and(eq(s.payments.orderId, order.id), eq(s.payments.provider, "youpi"), eq(s.payments.status, "pending")));
  const local = pending.find((p) => p.providerPaymentId === providerPaymentId) ?? pending[0];
  const due = local ? local.amountPaise : order.totalPaise - order.paidPaise;
  if (amountPaise !== due) throw new PaymentMismatch(`YouPI-PG amount ${amountPaise} paise does not match ${due} paise due`);

  const captured = {
    status: "succeeded" as const,
    amountPaise,
    currency: bizCurrency,
    reference: utr || providerPaymentId,
    providerPaymentId,
    feePaise: 0,
    verification: "provider_webhook" as const,
    succeededAt: new Date(),
  };

  if (local) {
    await tx.update(s.payments).set(captured).where(eq(s.payments.id, local.id));
  } else {
    await tx
      .insert(s.payments)
      .values({ ...captured, businessId, orderId: order.id, method: "upi", provider: "youpi", idempotencyKey: `youpi:${providerPaymentId}` })
      .onConflictDoNothing();
  }

  const st = await refreshPaymentStatus(tx, order.id);
  if (order.status === "cancelled") {
    await raiseNotification(tx, businessId, {
      type: "payment_failed",
      severity: "warning",
      title: `YouPI-PG payment received for cancelled order ${order.orderNumber}`,
      body: "Refund the customer from the order page.",
      link: `/orders/${order.id}`,
      dedupeKey: `paid_cancelled:${order.id}`,
    });
  } else if (order.status === "pending_payment" && st.status === "paid") {
    await transitionOrder(tx, { kind: "provider", businessId, provider: "youpi" }, order.id, "confirmed", {
      reason: utr ? `Verified UPI payment via YouPI-PG (UTR ${utr})` : "Verified UPI payment via YouPI-PG webhook",
    });
  }
}
