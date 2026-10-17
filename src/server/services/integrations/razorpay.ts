import { createHmac, timingSafeEqual } from "node:crypto";
import type { ProviderAdapter } from "./registry";

/**
 * Razorpay (payments). Uses Razorpay's public REST API (https://razorpay.com/docs/api/):
 *  - Basic auth with key_id:key_secret
 *  - GET  /v1/payments?count=1   → credential check
 *  - POST /v1/orders              → create a payment order (amount in paise)
 *  - Webhooks signed with HMAC-SHA256(raw body, webhook secret) in X-Razorpay-Signature
 * Not exercised against a live Razorpay account in this build — verify in Razorpay test mode first.
 */
const API = "https://api.razorpay.com/v1";

function auth(creds: Record<string, string>) {
  return `Basic ${Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString("base64")}`;
}

function hmacHex(secret: string, body: string) {
  return createHmac("sha256", secret).update(body).digest("hex");
}

export function safeHexEqual(a: string, b: string) {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export async function razorpayCreateOrder(creds: Record<string, string>, input: { amountPaise: number; currency: string; receipt: string; notes?: Record<string, string> }) {
  const res = await fetch(`${API}/orders`, {
    method: "POST",
    headers: { Authorization: auth(creds), "Content-Type": "application/json" },
    body: JSON.stringify({ amount: input.amountPaise, currency: input.currency, receipt: input.receipt.slice(0, 40), notes: input.notes }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Razorpay order creation failed (${res.status})`);
  return (await res.json()) as { id: string; amount: number; currency: string; status: string };
}

/** Checkout success signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export function verifyCheckoutSignature(creds: Record<string, string>, orderId: string, paymentId: string, signature: string) {
  return safeHexEqual(hmacHex(creds.keySecret, `${orderId}|${paymentId}`), signature);
}

export const razorpayAdapter: ProviderAdapter = {
  id: "razorpay",
  name: "Razorpay",
  kind: "payments",
  implementedCapabilities: ["payments"],
  requirements: ["A Razorpay account (test mode works for trials).", "API key ID and secret from Razorpay Dashboard → Settings → API Keys.", "A webhook pointing to /api/webhooks/razorpay with the payment.captured and payment.failed events, and its secret."],
  credentialFields: [
    { key: "keyId", label: "Key ID", secret: false },
    { key: "keySecret", label: "Key secret", secret: true },
    { key: "webhookSecret", label: "Webhook secret", secret: true },
  ],
  docsNote: "Online payments are confirmed only by a signature-verified webhook or API response — never by the browser.",
  async verifyConnection(creds) {
    if (!creds.keyId || !creds.keySecret) return { ok: false, detail: "Key ID and secret are required.", capabilities: [] };
    try {
      const res = await fetch(`${API}/payments?count=1`, { headers: { Authorization: auth(creds) }, signal: AbortSignal.timeout(10_000) });
      if (res.ok) return { ok: true, detail: `Credentials accepted by Razorpay (${creds.keyId.startsWith("rzp_test_") ? "test mode" : "live mode"}).`, capabilities: ["payments"] };
      return { ok: false, detail: `Razorpay rejected the credentials (HTTP ${res.status}).`, capabilities: [] };
    } catch (err) {
      return { ok: false, detail: `Could not reach Razorpay: ${err instanceof Error ? err.message : "network error"}.`, capabilities: [] };
    }
  },
  async publishPrices(_db, _b, items) {
    return items.map((i) => ({ batchItemId: i.batchItemId, status: "unsupported" as const, detail: "Razorpay is a payment provider, not a sales channel." }));
  },
  verifyWebhook(rawBody, headers, creds) {
    const sig = headers.get("x-razorpay-signature");
    if (!sig || !creds.webhookSecret) return false;
    return safeHexEqual(hmacHex(creds.webhookSecret, rawBody), sig);
  },
};
