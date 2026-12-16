import { createHmac, timingSafeEqual } from "node:crypto";
import type { ProviderAdapter } from "./registry";

/**
 * YouPI-PG (self-hosted, zero-fee verified UPI gateway: https://github.com/youpi-pg/YouPI-PG).
 *
 * Security model:
 *  - Merchant API Key & Webhook Secret are stored encrypted in provider_connections (never sent to browsers).
 *  - Payment sessions are created server-to-server via POST /api/v1/payments.
 *  - Inbound webhooks are verified over the raw unparsed request body using HMAC-SHA256
 *    (X-Gateway-Signature: sha256=<hex>) + timestamp freshness (X-Gateway-Timestamp) + delivery-id deduplication.
 *  - Browser redirects/callbacks never confirm an order; only a verified webhook or server-side API check does.
 */

export type YoupiConfig = {
  baseUrl: string;
  apiKey: string;
  webhookSecret: string;
  merchantId?: string;
};

export type YoupiSessionResult = {
  paymentId: string;
  checkoutUrl: string;
  upiUri?: string;
  qrDataUrl?: string;
  status: string;
};

function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  const u = new URL(trimmed);
  if (u.protocol !== "https:" && u.protocol !== "http:") {
    throw new Error("YouPI-PG Base URL must use http:// or https://");
  }
  return u.toString().replace(/\/+$/, "");
}

function hmacSha256Hex(secret: string, rawBody: string): string {
  return createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
}

function safeEqualUtf8(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** Verifies YouPI-PG X-Gateway-Signature (`sha256=<hex>`) over the raw body and checks timestamp freshness. */
export function verifyYoupiWebhookSignature(
  rawBody: string,
  headers: Headers,
  webhookSecret: string,
  nowMs = Date.now(),
): boolean {
  const sigHeader = (headers.get("x-gateway-signature") ?? "").trim();
  if (!sigHeader || !webhookSecret) return false;

  const tsHeader = headers.get("x-gateway-timestamp");
  if (tsHeader) {
    const ts = Number(tsHeader);
    if (!Number.isFinite(ts) || Math.abs(nowMs - ts) > 5 * 60 * 1000) {
      return false;
    }
  }

  const normalizedSig = sigHeader.startsWith("sha256=") ? sigHeader : `sha256=${sigHeader}`;
  const expected = `sha256=${hmacSha256Hex(webhookSecret, rawBody)}`;
  return safeEqualUtf8(normalizedSig.toLowerCase(), expected.toLowerCase());
}

function buildAuthHeaders(creds: YoupiConfig): Record<string, string> {
  return {
    Authorization: `Bearer ${creds.apiKey}`,
    "X-API-Key": creds.apiKey,
    ...(creds.merchantId ? { "X-Merchant-Id": creds.merchantId } : {}),
  };
}

export async function youpiCreatePaymentSession(
  creds: YoupiConfig,
  input: {
    orderId: string;
    orderNumber: string;
    publicToken: string;
    amountPaise: number;
    currency: string;
    customerName?: string | null;
    customerPhone?: string | null;
    customerEmail?: string | null;
    idempotencyKey: string;
  },
): Promise<YoupiSessionResult> {
  const baseUrl = normalizeBaseUrl(creds.baseUrl);
  const res = await fetch(`${baseUrl}/api/v1/payments`, {
    method: "POST",
    headers: {
      ...buildAuthHeaders(creds),
      "Content-Type": "application/json",
      "Idempotency-Key": input.idempotencyKey,
    },
    body: JSON.stringify({
      order_id: input.orderNumber,
      amount: input.amountPaise,
      currency: input.currency.toUpperCase(),
      payment_method: "MANUAL_UPI",
      customer: {
        name: input.customerName || "Guest",
        ...(input.customerPhone ? { phone: input.customerPhone } : {}),
        ...(input.customerEmail ? { email: input.customerEmail } : {}),
      },
      metadata: {
        orderId: input.orderId,
        orderNumber: input.orderNumber,
        publicToken: input.publicToken,
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    throw new Error(`YouPI-PG session creation failed (HTTP ${res.status})`);
  }

  const data = (await res.json()) as Record<string, unknown>;
  const paymentId = String(data.payment_id ?? data.id ?? data.session_id ?? "");
  const checkoutUrl = String(data.checkout_url ?? data.url ?? "");
  if (!paymentId) throw new Error("YouPI-PG did not return a payment_id");

  return {
    paymentId,
    checkoutUrl: checkoutUrl || `${baseUrl}/checkout/${encodeURIComponent(paymentId)}`,
    upiUri: typeof data.upi_uri === "string" ? data.upi_uri : typeof data.upi_link === "string" ? data.upi_link : undefined,
    qrDataUrl: typeof data.qr_data_url === "string" ? data.qr_data_url : undefined,
    status: String(data.status ?? "PENDING"),
  };
}

export async function youpiFetchPaymentStatus(
  creds: YoupiConfig,
  providerPaymentId: string,
): Promise<{ status: string; amountPaise?: number; currency?: string; method?: string; utr?: string }> {
  const baseUrl = normalizeBaseUrl(creds.baseUrl);
  const res = await fetch(`${baseUrl}/api/v1/payments/${encodeURIComponent(providerPaymentId)}`, {
    headers: buildAuthHeaders(creds),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`YouPI-PG status check failed (HTTP ${res.status})`);
  }
  const data = (await res.json()) as Record<string, unknown>;
  return {
    status: String(data.status ?? "PENDING").toUpperCase(),
    amountPaise: typeof data.amount === "number" ? data.amount : undefined,
    currency: typeof data.currency === "string" ? data.currency.toUpperCase() : undefined,
    method: typeof data.method === "string" ? data.method.toUpperCase() : undefined,
    utr: typeof data.utr === "string" ? data.utr : undefined,
  };
}

export const youpiAdapter: ProviderAdapter = {
  id: "youpi",
  name: "YouPI-PG (Verified UPI)",
  kind: "payments",
  implementedCapabilities: ["payments"],
  requirements: [
    "Self-hosted YouPI-PG instance URL (HTTPS in production).",
    "Merchant API Key from your YouPI-PG dashboard.",
    "Webhook pointing to /api/webhooks/youpi with your X-Gateway-Signature secret.",
  ],
  credentialFields: [
    { key: "baseUrl", label: "YouPI-PG Server URL", secret: false, help: "e.g. https://pay.yourdomain.com" },
    { key: "apiKey", label: "Merchant API Key", secret: true },
    { key: "webhookSecret", label: "Webhook Secret", secret: true },
    { key: "merchantId", label: "Merchant ID (optional)", secret: false },
  ],
  docsNote:
    "Zero-fee verified UPI gateway. Payments are confirmed only by HMAC-SHA256 webhook (OBSERVED_SUCCESS / RECONCILED) or server-side API check.",
  async verifyConnection(creds) {
    if (!creds.baseUrl || !creds.apiKey || !creds.webhookSecret) {
      return { ok: false, detail: "Server URL, Merchant API Key, and Webhook Secret are required.", capabilities: [] };
    }
    try {
      const baseUrl = normalizeBaseUrl(creds.baseUrl);
      const res = await fetch(`${baseUrl}/api/v1/payments?limit=1`, {
        headers: { Authorization: `Bearer ${creds.apiKey}`, "X-API-Key": creds.apiKey },
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        return { ok: true, detail: `Connected to YouPI-PG at ${baseUrl}.`, capabilities: ["payments"] };
      }
      return { ok: false, detail: `YouPI-PG rejected credentials (HTTP ${res.status}).`, capabilities: [] };
    } catch (err) {
      return {
        ok: false,
        detail: `Could not reach YouPI-PG: ${err instanceof Error ? err.message : "network error"}.`,
        capabilities: [],
      };
    }
  },
  async publishPrices(_db, _b, items) {
    return items.map((i) => ({
      batchItemId: i.batchItemId,
      status: "unsupported" as const,
      detail: "YouPI-PG is a payment provider, not a sales channel.",
    }));
  },
  verifyWebhook(rawBody, headers, creds) {
    if (!creds.webhookSecret) return false;
    return verifyYoupiWebhookSignature(rawBody, headers, creds.webhookSecret);
  },
};
