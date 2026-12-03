import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { decryptSecret, safeEqual } from "@/server/crypto";
import { AppError, errorHeaders, httpStatus, logError } from "@/server/errors";
import { recordWebhookEvent, webhookEventId } from "./webhooks";
import { enforceWebhookRateLimit } from "./webhook-rate-limit";

const MAX_WEBHOOK_BYTES = 512_000;
const REPLAY_WINDOW_MS = 15 * 60 * 1000;

const PartnerPayloadSchema = z.record(z.string(), z.unknown());

type PartnerConfig = {
  provider: "swiggy" | "zomato";
  label: string;
  secretEnvVar: string;
  enabledEnvVar: string;
  outletKey: "outlet_id" | "res_id";
  eventTypeKeys: string[];
  secretHeaders: string[];
  duplicateBody: Record<string, unknown>;
  ackBody: (eventId: string) => Record<string, unknown>;
};

function parseTimestampMs(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw < 1e12 ? raw * 1000 : raw;
  }
  if (typeof raw === "string" && raw.trim()) {
    const asNum = Number(raw);
    if (Number.isFinite(asNum)) return asNum < 1e12 ? asNum * 1000 : asNum;
    const parsed = Date.parse(raw);
    return Number.isNaN(parsed) ? Number.NaN : parsed;
  }
  return null;
}

/**
 * Shared intake for Swiggy / Zomato webhooks.
 * Strictly gated (503 when disabled or unconfigured), validates payload shape and optional
 * replay timestamps, authenticates via timing-safe shared secret, and leaves signatureValid=false
 * until official partner HMAC specs are onboarded.
 */
export async function handlePartnerWebhook(req: NextRequest, cfg: PartnerConfig) {
  try {
    if (process.env[cfg.enabledEnvVar] === "false") {
      return NextResponse.json(
        { error: `${cfg.label} webhook is disabled pending partner verification` },
        { status: 503 },
      );
    }

    const rawBody = await req.text();
    if (rawBody.length > MAX_WEBHOOK_BYTES) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    }
    await enforceWebhookRateLimit(db, cfg.provider, req.headers);

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const parsed = PartnerPayloadSchema.safeParse(rawJson);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid webhook payload: expected JSON object" }, { status: 400 });
    }
    const payload = parsed.data;

    const eventId = webhookEventId(cfg.provider, payload.order_id ?? payload.event_id ?? payload.id, rawBody);
    let rawEventType = "order.inbound";
    for (const k of cfg.eventTypeKeys) {
      if (typeof payload[k] === "string" && payload[k].trim()) {
        rawEventType = payload[k];
        break;
      }
    }
    const eventType = rawEventType.slice(0, 80);

    let matchedBusinessId: string | null = null;
    let configuredSecret = process.env[cfg.secretEnvVar] || null;

    if (!configuredSecret && payload[cfg.outletKey]) {
      const [conn] = await db
        .select({
          businessId: s.providerConnections.businessId,
          encryptedCredentials: s.providerConnections.encryptedCredentials,
        })
        .from(s.providerConnections)
        .where(
          and(
            eq(s.providerConnections.provider, cfg.provider),
            eq(s.providerConnections.externalOutletId, String(payload[cfg.outletKey])),
          ),
        );
      if (conn) {
        matchedBusinessId = conn.businessId;
        if (conn.encryptedCredentials) {
          try {
            const creds = JSON.parse(decryptSecret(conn.encryptedCredentials)) as Record<string, unknown>;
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
        { error: `${cfg.label} webhook is unconfigured: webhook secret is required` },
        { status: 503 },
      );
    }

    let incomingSecret: string | null = null;
    for (const h of cfg.secretHeaders) {
      const val = req.headers.get(h);
      if (val) {
        incomingSecret = val;
        break;
      }
    }
    if (!incomingSecret) {
      const auth = req.headers.get("authorization");
      incomingSecret = auth?.startsWith("Bearer ") ? auth.slice(7) : auth;
    }

    if (!incomingSecret || !safeEqual(incomingSecret, configuredSecret)) {
      return NextResponse.json(
        { error: "Unauthorized: Invalid or missing webhook credentials" },
        { status: 401 },
      );
    }

    // Replay protection when a timestamp is supplied by the caller.
    const rawTs = payload.timestamp ?? payload.created_at ?? payload.event_time ?? req.headers.get("x-webhook-timestamp");
    if (rawTs !== undefined && rawTs !== null) {
      const tsMs = parseTimestampMs(rawTs);
      if (tsMs === null || Number.isNaN(tsMs) || Math.abs(Date.now() - tsMs) > REPLAY_WINDOW_MS) {
        return NextResponse.json({ error: "Stale or invalid webhook timestamp" }, { status: 401 });
      }
    }

    // Authenticated via shared secret only; partner HMAC format awaits official onboarding.
    const signatureValid = false;
    const recordId = await recordWebhookEvent(db, {
      provider: cfg.provider,
      eventId,
      eventType,
      businessId: matchedBusinessId,
      signatureValid,
      payload,
    });
    if (!recordId) {
      return NextResponse.json(cfg.duplicateBody);
    }

    if (matchedBusinessId) {
      await db.insert(s.integrationLogs).values({
        businessId: matchedBusinessId,
        provider: cfg.provider,
        operation: `webhook:${eventType}`,
        outcome: "success",
        detail: `Received authenticated ${cfg.label} event ${eventId}`,
      });
    }

    return NextResponse.json(cfg.ackBody(eventId));
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json({ error: err.message }, { status: httpStatus(err), headers: errorHeaders(err) });
    }
    logError(`webhook.${cfg.provider}.route`, err);
    return NextResponse.json({ error: "Intake failed" }, { status: 500 });
  }
}
