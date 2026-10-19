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

    const eventId = webhookEventId("swiggy", payload.order_id ?? payload.event_id ?? payload.id, rawBody);
    const eventType = String(payload.event_type || payload.status || "order.inbound");

    // Determine outlet / business and configured webhook secret
    let matchedBusinessId: string | null = null;
    let configuredSecret = process.env.SWIGGY_WEBHOOK_SECRET || null;

    if (!configuredSecret && payload.outlet_id) {
      const [conn] = await db
        .select({
          businessId: s.providerConnections.businessId,
          encryptedCredentials: s.providerConnections.encryptedCredentials,
        })
        .from(s.providerConnections)
        .where(
          and(
            eq(s.providerConnections.provider, "swiggy"),
            eq(s.providerConnections.externalOutletId, String(payload.outlet_id)),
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
        { error: "Swiggy webhook is unconfigured: webhook secret is required" },
        { status: 503 },
      );
    }

    const incomingSecret =
      req.headers.get("x-swiggy-secret") ||
      req.headers.get("x-webhook-secret") ||
      req.headers.get("x-swiggy-token") ||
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
    // NOTE: Official Swiggy partner payload HMAC format remains unverified until commercial agreement onboarding.
    const signatureValid = false;
    const recordId = await recordWebhookEvent(db, { provider: "swiggy", eventId, eventType, businessId: matchedBusinessId, signatureValid, payload });
    if (!recordId) {
      return NextResponse.json({ status: "acknowledged", duplicate: true });
    }

    if (matchedBusinessId) {
      await db.insert(s.integrationLogs).values({
        businessId: matchedBusinessId,
        provider: "swiggy",
        operation: `webhook:${eventType}`,
        outcome: "success",
        detail: `Received authenticated Swiggy event ${eventId}`,
      });
    }

    return NextResponse.json({ status: "acknowledged", eventId });
  } catch (err) {
    console.error("Swiggy webhook error:", err);
    return NextResponse.json({ error: "Intake failed" }, { status: 500 });
  }
}
