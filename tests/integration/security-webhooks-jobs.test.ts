import { beforeAll, describe, expect, it, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { GET as jobsGet, POST as jobsPost } from "@/server/../app/api/jobs/run/route";
import { POST as swiggyPost } from "@/server/../app/api/webhooks/swiggy/route";
import { POST as zomatoPost } from "@/server/../app/api/webhooks/zomato/route";
import { encryptSecret, decryptSecret } from "@/server/crypto";
import { freshDb, setupBusiness } from "../helpers/db";
import type { Db } from "@/server/db/create";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { eq } from "drizzle-orm";

let testDb: Db;

beforeAll(async () => {
  testDb = await freshDb();
  (globalThis as unknown as { __ftDb?: Db }).__ftDb = testDb;
  await setupBusiness(testDb);
});

describe("Phase 1 Security: /api/jobs/run authentication", () => {
  const originalCronSecret = process.env.CRON_SECRET;

  afterEach(() => {
    process.env.CRON_SECRET = originalCronSecret;
  });

  it("rejects with 500 when CRON_SECRET is missing or empty (missing configuration)", async () => {
    delete process.env.CRON_SECRET;

    const req = new NextRequest("http://localhost:3000/api/jobs/run", {
      method: "POST",
    });
    const res = await jobsPost(req);
    expect(res.status).toBe(500);

    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error).toContain("CRON_SECRET is not configured");
  });

  it("rejects with 401 when Authorization header is missing (unauthorized)", async () => {
    process.env.CRON_SECRET = "test-cron-secret-123";

    const req = new NextRequest("http://localhost:3000/api/jobs/run", {
      method: "GET",
    });
    const res = await jobsGet(req);
    expect(res.status).toBe(401);

    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error).toContain("Unauthorized cron request");
  });

  it("rejects with 401 when Authorization token is invalid", async () => {
    process.env.CRON_SECRET = "test-cron-secret-123";

    const req = new NextRequest("http://localhost:3000/api/jobs/run", {
      method: "POST",
      headers: {
        authorization: "Bearer wrong-token-456",
      },
    });
    const res = await jobsPost(req);
    expect(res.status).toBe(401);

    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error).toContain("Unauthorized cron request");
  });

  it("succeeds with 200 when valid Bearer token is provided", async () => {
    process.env.CRON_SECRET = "test-cron-secret-123";

    const req = new NextRequest("http://localhost:3000/api/jobs/run", {
      method: "POST",
      headers: {
        authorization: "Bearer test-cron-secret-123",
      },
    });
    const res = await jobsPost(req);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.timestamp).toBeDefined();
  });
});

describe("Phase 1 Security: Swiggy Webhook Authentication & Verification", () => {
  const originalSecret = process.env.SWIGGY_WEBHOOK_SECRET;

  afterEach(() => {
    process.env.SWIGGY_WEBHOOK_SECRET = originalSecret;
  });

  it("rejects with 503 when Swiggy webhook secret is not configured", async () => {
    delete process.env.SWIGGY_WEBHOOK_SECRET;

    const req = new NextRequest("http://localhost:3000/api/webhooks/swiggy", {
      method: "POST",
      body: JSON.stringify({
        order_id: "sw_test_001",
        status: "order.placed",
      }),
    });

    const res = await swiggyPost(req);
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error).toContain("unconfigured");
  });

  it("rejects with 401 when webhook secret is invalid or missing header", async () => {
    process.env.SWIGGY_WEBHOOK_SECRET = "swiggy-secret-valid-999";

    const req = new NextRequest("http://localhost:3000/api/webhooks/swiggy", {
      method: "POST",
      body: JSON.stringify({
        order_id: "sw_test_002",
        status: "order.placed",
      }),
      headers: {
        "x-swiggy-secret": "wrong-secret",
      },
    });

    const res = await swiggyPost(req);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toContain("Unauthorized");
  });

  it("accepts authenticated request, sets signatureValid=false (does not pretend HMAC is verified)", async () => {
    process.env.SWIGGY_WEBHOOK_SECRET = "swiggy-secret-valid-999";
    const testOrderId = `sw_test_${Date.now()}`;

    const req = new NextRequest("http://localhost:3000/api/webhooks/swiggy", {
      method: "POST",
      body: JSON.stringify({
        order_id: testOrderId,
        status: "order.placed",
        customer: { name: "Rohan" },
      }),
      headers: {
        "x-swiggy-secret": "swiggy-secret-valid-999",
      },
    });

    const res = await swiggyPost(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("acknowledged");

    // Verify stored event in DB
    const [event] = await db
      .select()
      .from(s.webhookEvents)
      .where(eq(s.webhookEvents.eventId, testOrderId));

    expect(event).toBeDefined();
    expect(event.provider).toBe("swiggy");
    // Explicitly verified: signatureValid is FALSE because partner HMAC payload format is pending official agreement
    expect(event.signatureValid).toBe(false);
    expect(event.status).toBe("received");
  });
});

describe("Phase 1 Security: Zomato Webhook Authentication & Verification", () => {
  const originalSecret = process.env.ZOMATO_WEBHOOK_SECRET;

  afterEach(() => {
    process.env.ZOMATO_WEBHOOK_SECRET = originalSecret;
  });

  it("rejects with 503 when Zomato webhook secret is not configured", async () => {
    delete process.env.ZOMATO_WEBHOOK_SECRET;

    const req = new NextRequest("http://localhost:3000/api/webhooks/zomato", {
      method: "POST",
      body: JSON.stringify({
        order_id: "zom_test_001",
        action: "order.placed",
      }),
    });

    const res = await zomatoPost(req);
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error).toContain("unconfigured");
  });

  it("rejects with 401 when webhook secret is invalid or missing header", async () => {
    process.env.ZOMATO_WEBHOOK_SECRET = "zomato-secret-valid-888";

    const req = new NextRequest("http://localhost:3000/api/webhooks/zomato", {
      method: "POST",
      body: JSON.stringify({
        order_id: "zom_test_002",
        action: "order.placed",
      }),
      headers: {
        "x-zomato-secret": "invalid-secret",
      },
    });

    const res = await zomatoPost(req);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toContain("Unauthorized");
  });

  it("accepts authenticated request, sets signatureValid=false (does not pretend HMAC is verified)", async () => {
    process.env.ZOMATO_WEBHOOK_SECRET = "zomato-secret-valid-888";
    const testOrderId = `zom_test_${Date.now()}`;

    const req = new NextRequest("http://localhost:3000/api/webhooks/zomato", {
      method: "POST",
      body: JSON.stringify({
        order_id: testOrderId,
        action: "order.placed",
      }),
      headers: {
        authorization: "Bearer zomato-secret-valid-888",
      },
    });

    const res = await zomatoPost(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("success");

    // Verify stored event in DB
    const [event] = await db
      .select()
      .from(s.webhookEvents)
      .where(eq(s.webhookEvents.eventId, testOrderId));

    expect(event).toBeDefined();
    expect(event.provider).toBe("zomato");
    expect(event.signatureValid).toBe(false);
    expect(event.status).toBe("received");
  });
});

describe("Phase 1 Security: APP_ENCRYPTION_KEY Requirements and Symmetric Encryption", () => {
  it("encrypts and decrypts secret data reliably with a 32-byte key", () => {
    const plainText = JSON.stringify({ apiKey: "rzp_live_secret_key", webhookSecret: "whsec_live_123" });
    const encrypted = encryptSecret(plainText);
    expect(encrypted).not.toBe(plainText);
    expect(encrypted.startsWith("v1.")).toBe(true);

    const decrypted = decryptSecret(encrypted);
    expect(decrypted).toBe(plainText);
    const parsed = JSON.parse(decrypted);
    expect(parsed.apiKey).toBe("rzp_live_secret_key");
  });
});
