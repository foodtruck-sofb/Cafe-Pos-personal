import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { decryptSecret, safeEqual } from "@/server/crypto";
import { recordWebhookEvent, webhookEventId } from "@/server/services/integrations/webhooks";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const eventId = webhookEventId("zomato", payload.order_id ?? payload.event_id ?? payload.id, rawBody);
    const eventType = String(payload.event_type || payload.action || "order.inbound");

    let matchedBusinessId: string | null = null;
    let configuredSecret = process.env.ZOMATO_WEBHOOK_SECRET || null;

    if (!configuredSecret && payload.res_id) {
      const [conn] = await db
        .select({
          businessId: s.providerConnections.businessId,
          encryptedCredentials: s.providerConnections.encryptedCredentials,
        })
        .from(s.providerConnections)
        .where(
          and(
            eq(s.providerConnections.provider, "zomato"),
            eq(s.providerConnections.externalOutletId, String(payload.res_id)),
          ),
        );
      if (conn) {
        matchedBusinessId = conn.businessId;
        if (conn.encryptedCredentials) {
          try {
            const creds = JSON.parse(decryptSecret(conn.encryptedCredentials));
            if (typeof creds.webhookSecret === "string" && creds.webhookSecret.trim()) {
              configuredSecret = creds.webhookSecret;
            }
          } catch {
            // ignore decryption failure
          }
        }
      }
    }

    if (!configuredSecret) {
      return NextResponse.json(
        { error: "Zomato webhook is unconfigured: webhook secret is required" },
        { status: 503 },
      );
    }

    const incomingSecret =
      req.headers.get("x-zomato-secret") ||
      req.headers.get("x-webhook-secret") ||
      req.headers.get("x-zomato-token") ||
      (req.headers.get("authorization")?.startsWith("Bearer ")
        ? req.headers.get("authorization")?.slice(7)
        : req.headers.get("authorization"));

    if (!incomingSecret || !safeEqual(incomingSecret, configuredSecret)) {
      return NextResponse.json(
        { error: "Unauthorized: Invalid or missing webhook credentials" },
        { status: 401 },
      );
    }

    // Authenticated via shared secret only.
    // NOTE: Official Zomato partner payload HMAC format remains unverified until commercial agreement onboarding.
    const signatureValid = false;
    const recordId = await recordWebhookEvent(db, { provider: "zomato", eventId, eventType, businessId: matchedBusinessId, signatureValid, payload });
    if (!recordId) {
      return NextResponse.json({ status: "success", message: "Duplicate event acknowledged" });
    }

    if (matchedBusinessId) {
      await db.insert(s.integrationLogs).values({
        businessId: matchedBusinessId,
        provider: "zomato",
        operation: `webhook:${eventType}`,
        outcome: "success",
        detail: `Received authenticated Zomato event ${eventId}`,
      });
    }

    return NextResponse.json({ status: "success", message: "Event received" });
  } catch (err) {
    console.error("Zomato webhook error:", err);
    return NextResponse.json({ error: "Intake failed" }, { status: 500 });
  }
}
