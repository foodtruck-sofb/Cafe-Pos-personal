import { beforeAll, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import type { Db } from "@/server/db/create";
import type { UserActor } from "@/server/actor";
import { freshDb, setupBusiness } from "../helpers/db";
import { menuFixture, onHand } from "../helpers/fixtures";
import { encryptSecret } from "@/server/crypto";
import { createOrder } from "@/server/services/orders/create";
import { handleRazorpayWebhook } from "@/server/services/integrations/webhooks";

// Lets a test make processing fail once (a transient error) without touching the real code path.
const failNext = vi.hoisted(() => ({ on: false }));
vi.mock("@/server/services/payments", async (orig) => {
  const m = await orig<typeof import("@/server/services/payments")>();
  return {
    ...m,
    refreshPaymentStatus: (...a: Parameters<typeof m.refreshPaymentStatus>) => {
      if (failNext.on) {
        failNext.on = false;
        throw new Error("transient failure");
      }
      return m.refreshPaymentStatus(...a);
    },
  };
});

const SECRET = "whsec_test_123";
let db: Db;
let owner: UserActor;
let f: Awaited<ReturnType<typeof menuFixture>>;

function signed(body: object, secret = SECRET, eventId = "evt_1") {
  const raw = JSON.stringify(body);
  const h = new Headers({ "x-razorpay-signature": createHmac("sha256", secret).update(raw).digest("hex"), "x-razorpay-event-id": eventId });
  return { raw, h };
}

beforeAll(async () => {
  db = await freshDb();
  owner = (await setupBusiness(db)).owner;
  f = await menuFixture(db, owner);
  await db.insert(s.providerConnections).values({
    businessId: owner.businessId,
    provider: "razorpay",
    status: "connected",
    encryptedCredentials: encryptSecret(JSON.stringify({ keyId: "rzp_test_x", keySecret: "k", webhookSecret: SECRET })),
  });
});

describe("Razorpay webhook", () => {
  it("ignores forged events, applies the genuine one once, and confirms the order", async () => {
    const order = await createOrder(db, { kind: "public", businessId: owner.businessId }, { idempotencyKey: "rzp-order-1", channelId: f.kiosk.id, items: [{ variantId: f.variant.id, quantity: 1 }] }, { source: "kiosk" });
    expect(order.status).toBe("pending_payment");
    const stockBefore = await onHand(db, owner.businessId, f.chicken.id);
    const body = { event: "payment.captured", payload: { payment: { entity: { id: "pay_ABC", amount: order.totalPaise, currency: "INR", notes: { orderId: order.id } } } } };

    // Forged delivery with the same event id: rejected and NOT stored under that id.
    const forged = signed(body, "wrong-secret");
    expect((await handleRazorpayWebhook(db, forged.raw, forged.h)).status).toBe(401);

    const ok = signed(body);
    expect((await handleRazorpayWebhook(db, ok.raw, ok.h)).status).toBe(200);
    const [row] = await db.select().from(s.orders).where(eq(s.orders.id, order.id));
    expect(row.paymentStatus).toBe("paid");
    expect(row.status).toBe("confirmed");
    expect(await onHand(db, owner.businessId, f.chicken.id)).toBe(stockBefore - 220);

    // Retry of the same delivery and a second event for the same payment: no double payment.
    expect((await handleRazorpayWebhook(db, ok.raw, ok.h)).body).toMatchObject({ duplicate: true });
    const again = signed(body, SECRET, "evt_2");
    expect((await handleRazorpayWebhook(db, again.raw, again.h)).status).toBe(200);
    const pays = await db.select().from(s.payments).where(eq(s.payments.orderId, order.id));
    expect(pays).toHaveLength(1);
    expect(pays[0].verification).toBe("provider_webhook");

    const [evt] = await db.select().from(s.webhookEvents).where(eq(s.webhookEvents.eventId, "evt_1"));
    expect(evt.status).toBe("processed");
  });

  it("marks events for unknown orders as failed instead of losing them silently", async () => {
    const body = { event: "payment.captured", payload: { payment: { entity: { id: "pay_X", amount: 100, notes: { orderId: "00000000-0000-4000-8000-000000000000" } } } } };
    const r = signed(body, SECRET, "evt_3");
    expect((await handleRazorpayWebhook(db, r.raw, r.h)).status).toBe(500);
    const [evt] = await db.select().from(s.webhookEvents).where(eq(s.webhookEvents.eventId, "evt_3"));
    expect(evt.status).toBe("failed");
  });

  async function kioskOrder(key: string) {
    return createOrder(db, { kind: "public", businessId: owner.businessId }, { idempotencyKey: key, channelId: f.kiosk.id, items: [{ variantId: f.variant.id, quantity: 1 }] }, { source: "kiosk" });
  }
  const captured = (orderId: string, entity: Record<string, unknown>) => ({ event: "payment.captured", payload: { payment: { entity: { currency: "INR", notes: { orderId }, ...entity } } } });
  const eventRow = async (eventId: string) => (await db.select().from(s.webhookEvents).where(eq(s.webhookEvents.eventId, eventId)))[0];
  const orderRow = async (id: string) => (await db.select().from(s.orders).where(eq(s.orders.id, id)))[0];

  it("a delivery that failed processing is applied when Razorpay retries it", async () => {
    const order = await kioskOrder("rzp-retry-1");
    const r = signed(captured(order.id, { id: "pay_RETRY", amount: order.totalPaise }), SECRET, "evt_retry");
    failNext.on = true;
    expect((await handleRazorpayWebhook(db, r.raw, r.h)).status).toBe(500);
    expect((await eventRow("evt_retry")).status).toBe("failed");
    expect((await orderRow(order.id)).paymentStatus).toBe("unpaid");

    const retry = await handleRazorpayWebhook(db, r.raw, r.h);
    expect(retry.status).toBe(200);
    expect(retry.body).not.toMatchObject({ duplicate: true });
    expect((await orderRow(order.id)).paymentStatus).toBe("paid");
    const evt = await eventRow("evt_retry");
    expect(evt.status).toBe("processed");
    expect(evt.attempts).toBe(2);
    expect(evt.processedAt).not.toBeNull();
    // Once processed, further retries are duplicates.
    expect((await handleRazorpayWebhook(db, r.raw, r.h)).body).toMatchObject({ duplicate: true });
  });

  it("rejects a capture whose currency does not match the business", async () => {
    const order = await kioskOrder("rzp-cur-1");
    const r = signed(captured(order.id, { id: "pay_USD", amount: order.totalPaise, currency: "USD" }), SECRET, "evt_usd");
    expect((await handleRazorpayWebhook(db, r.raw, r.h)).body).toMatchObject({ rejected: expect.any(String) });
    const evt = await eventRow("evt_usd");
    expect(evt.status).toBe("rejected");
    expect(evt.error).toMatch(/currency/i);
    expect((await orderRow(order.id)).paymentStatus).toBe("unpaid");
    expect(await db.select().from(s.payments).where(eq(s.payments.orderId, order.id))).toHaveLength(0);
  });

  it("rejects a capture whose amount does not match the amount due", async () => {
    const order = await kioskOrder("rzp-amt-1");
    const r = signed(captured(order.id, { id: "pay_SHORT", amount: order.totalPaise - 1 }), SECRET, "evt_short");
    expect((await handleRazorpayWebhook(db, r.raw, r.h)).body).toMatchObject({ rejected: expect.any(String) });
    const evt = await eventRow("evt_short");
    expect(evt.status).toBe("rejected");
    expect(evt.error).toMatch(/amount/i);
    expect((await orderRow(order.id)).status).toBe("pending_payment");
    expect(await db.select().from(s.payments).where(eq(s.payments.orderId, order.id))).toHaveLength(0);
  });

  it("checks the Razorpay order id against the pending local payment", async () => {
    const order = await kioskOrder("rzp-oid-1");
    await db.insert(s.payments).values({ businessId: owner.businessId, orderId: order.id, method: "online", provider: "razorpay", status: "pending", amountPaise: order.totalPaise, providerOrderId: "order_LOCAL", verification: "provider_webhook", idempotencyKey: "rzp-pending-oid-1" });

    const wrong = signed(captured(order.id, { id: "pay_OID_X", amount: order.totalPaise, order_id: "order_OTHER" }), SECRET, "evt_oid_bad");
    expect((await handleRazorpayWebhook(db, wrong.raw, wrong.h)).body).toMatchObject({ rejected: expect.any(String) });
    expect((await eventRow("evt_oid_bad")).error).toMatch(/order id/i);

    const right = signed(captured(order.id, { id: "pay_OID_OK", amount: order.totalPaise, order_id: "order_LOCAL" }), SECRET, "evt_oid_ok");
    expect((await handleRazorpayWebhook(db, right.raw, right.h)).status).toBe(200);
    const pays = await db.select().from(s.payments).where(eq(s.payments.orderId, order.id));
    expect(pays).toHaveLength(1);
    expect(pays[0]).toMatchObject({ status: "succeeded", providerPaymentId: "pay_OID_OK" });
    expect((await orderRow(order.id)).paymentStatus).toBe("paid");
  });
});
