import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { decryptSecret } from "@/server/crypto";
import { razorpayAdapter } from "@/server/services/integrations/razorpay";
import { refreshPaymentStatus } from "@/server/services/payments";
import { transitionOrder } from "@/server/services/orders/lifecycle";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const eventId = String(payload.event_id || payload.id || `rzp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    const eventType = String(payload.event || "unknown");

    // Find any business connected with razorpay
    const connections = await db
      .select()
      .from(s.providerConnections)
      .where(eq(s.providerConnections.provider, "razorpay"));

    let signatureValid = false;
    let matchedBusinessId: string | null = null;

    for (const conn of connections) {
      if (!conn.encryptedCredentials) continue;
      try {
        const creds = JSON.parse(decryptSecret(conn.encryptedCredentials));
        if (razorpayAdapter.verifyWebhook?.(rawBody, req.headers, creds)) {
          signatureValid = true;
          matchedBusinessId = conn.businessId;
          break;
        }
      } catch {
        // ignore decryption errors for non-matching connections
      }
    }

    // In dev/test mode without stored secret, if secret is absent we record as unverified
    const status = signatureValid ? "processed" : "rejected";

    // Idempotent webhook storage
    const [existing] = await db
      .select({ id: s.webhookEvents.id })
      .from(s.webhookEvents)
      .where(and(eq(s.webhookEvents.provider, "razorpay"), eq(s.webhookEvents.eventId, eventId)));

    if (existing) {
      return NextResponse.json({ received: true, duplicate: true });
    }

    await db.insert(s.webhookEvents).values({
      businessId: matchedBusinessId,
      provider: "razorpay",
      eventId,
      eventType,
      signatureValid,
      payload,
      status,
      receivedAt: new Date(),
      processedAt: signatureValid ? new Date() : null,
    });

    if (signatureValid && eventType === "payment.captured" && matchedBusinessId) {
      const payloadObj = payload.payload as Record<string, unknown> | undefined;
      const paymentObj = payloadObj?.payment as Record<string, unknown> | undefined;
      const entity = paymentObj?.entity as Record<string, unknown> | undefined;
      const notes = entity?.notes as Record<string, unknown> | undefined;
      const orderId = typeof notes?.orderId === "string" ? notes.orderId : undefined;
      const amountPaise = typeof entity?.amount === "number" ? entity.amount : undefined;
      const paymentId = typeof entity?.id === "string" ? entity.id : undefined;

      if (orderId && amountPaise && paymentId) {
        await db.transaction(async (tx) => {
          const [order] = await tx
            .select()
            .from(s.orders)
            .where(and(eq(s.orders.id, orderId), eq(s.orders.businessId, matchedBusinessId)))
            .for("update");

          if (order && order.status !== "cancelled") {
            const idempotencyKey = `rzp_${paymentId}`;
            const [dup] = await tx
              .select({ id: s.payments.id })
              .from(s.payments)
              .where(eq(s.payments.idempotencyKey, idempotencyKey));

            if (!dup) {
              await tx.insert(s.payments).values({
                businessId: matchedBusinessId,
                orderId: order.id,
                method: "upi", // or online
                provider: "razorpay",
                status: "succeeded",
                amountPaise: Number(amountPaise),
                currency: "INR",
                reference: paymentId,
                verification: "provider_webhook",
                idempotencyKey,
                reconciliationStatus: "unreconciled",
                succeededAt: new Date(),
              });

              await refreshPaymentStatus(tx, order.id);

              if (order.status === "pending_payment") {
                await transitionOrder(
                  tx,
                  { kind: "system", businessId: matchedBusinessId },
                  order.id,
                  "accepted",
                  { reason: "Online payment confirmed via Razorpay webhook" },
                );
              }
            }
          }
        });
      }
    }

    return NextResponse.json({ received: true, valid: signatureValid });
  } catch (err) {
    console.error("Razorpay webhook error:", err);
    return NextResponse.json({ error: "Webhook intake failed" }, { status: 500 });
  }
}
