import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/create";
import * as s from "../../db/schema";
import { decryptSecret, sha256 } from "../../crypto";
import { logError } from "../../errors";
import { razorpayAdapter } from "./razorpay";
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

async function markEvent(db: Db, id: string, status: "processed" | "ignored" | "failed", error?: string) {
  await db.update(s.webhookEvents).set({ status, error: error ?? null, processedAt: new Date() }).where(eq(s.webhookEvents.id, id));
}

type RazorpayResult = { status: number; body: Record<string, unknown> };

/**
 * Razorpay webhook intake:
 *  1. verify HMAC signature against each stored Razorpay connection — forged events are NOT stored under
 *     their claimed id (so they can't block the genuine delivery) and get 401;
 *  2. store the event once (provider event id from X-Razorpay-Event-Id);
 *  3. payment.captured → record a provider-verified payment (idempotent on Razorpay payment id),
 *     confirm the order if it was awaiting payment; failures mark the event "failed" for retry.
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

  const eventType = String(payload.event ?? "unknown");
  const eventId = webhookEventId("razorpay", headers.get("x-razorpay-event-id") ?? payload.event_id, rawBody);
  const recordId = await recordWebhookEvent(db, { provider: "razorpay", eventId, eventType, businessId, signatureValid: true, payload });
  if (!recordId) return { status: 200, body: { received: true, duplicate: true } };
  await db.update(s.providerConnections).set({ lastWebhookAt: new Date() }).where(and(eq(s.providerConnections.provider, "razorpay"), eq(s.providerConnections.businessId, businessId)));

  if (eventType !== "payment.captured") {
    await markEvent(db, recordId, "ignored");
    return { status: 200, body: { received: true, ignored: eventType } };
  }

  const entity = ((payload.payload as Record<string, unknown> | undefined)?.payment as Record<string, unknown> | undefined)?.entity as Record<string, unknown> | undefined;
  const notes = entity?.notes as Record<string, unknown> | undefined;
  const orderId = typeof notes?.orderId === "string" ? notes.orderId : null;
  const amountPaise = typeof entity?.amount === "number" ? entity.amount : null;
  const paymentId = typeof entity?.id === "string" ? entity.id : null;
  if (!orderId || !amountPaise || !paymentId) {
    await markEvent(db, recordId, "ignored", "Missing order id, amount or payment id");
    return { status: 200, body: { received: true, ignored: "unlinked payment" } };
  }

  try {
    await db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(s.orders)
        .where(and(eq(s.orders.id, orderId), eq(s.orders.businessId, businessId)))
        .for("update");
      if (!order) throw new Error("Order not found for payment");
      await tx
        .insert(s.payments)
        .values({
          businessId,
          orderId: order.id,
          method: "online",
          provider: "razorpay",
          status: "succeeded",
          amountPaise,
          currency: typeof entity?.currency === "string" ? entity.currency : "INR",
          reference: paymentId,
          providerPaymentId: paymentId,
          providerOrderId: typeof entity?.order_id === "string" ? entity.order_id : null,
          feePaise: typeof entity?.fee === "number" ? entity.fee : 0,
          verification: "provider_webhook",
          idempotencyKey: `razorpay:${paymentId}`,
          succeededAt: new Date(),
        })
        .onConflictDoNothing();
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
    });
    await markEvent(db, recordId, "processed");
    return { status: 200, body: { received: true } };
  } catch (err) {
    logError("webhook.razorpay", err, { eventId });
    await markEvent(db, recordId, "failed", err instanceof Error ? err.message : "Processing failed");
    await raiseNotification(db, businessId, { type: "payment_failed", severity: "critical", title: "A Razorpay payment could not be applied", body: `Event ${eventId}. Check System Health → webhooks.`, link: "/system", dedupeKey: `webhook_failed:${eventId}` });
    return { status: 500, body: { error: "Processing failed; will be retried by Razorpay" } };
  }
}
