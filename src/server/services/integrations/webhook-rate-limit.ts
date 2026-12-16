import type { DbOrTx } from "@/server/db/create";
import { clientIp } from "@/server/auth/client-ip";
import { enforceRateLimit } from "@/server/rate-limit";

export const WEBHOOK_RATE_LIMIT = 120;
export const WEBHOOK_RATE_WINDOW_SECONDS = 60;

/**
 * Provider-aware rate limiting for webhook endpoints using the trusted right-hand proxy IP.
 * Preserves legitimate provider retries while protecting DB credential lookups and decryption.
 */
export async function enforceWebhookRateLimit(
  db: DbOrTx,
  provider: "razorpay" | "swiggy" | "zomato" | "youpi",
  headers: Headers,
  limit = WEBHOOK_RATE_LIMIT,
  windowSeconds = WEBHOOK_RATE_WINDOW_SECONDS,
) {
  const ip = clientIp((name) => headers.get(name)) ?? "unknown";
  await enforceRateLimit(
    db,
    `webhook:${provider}:${ip}`,
    limit,
    windowSeconds,
    "Too many webhook requests. Please retry shortly.",
  );
}
