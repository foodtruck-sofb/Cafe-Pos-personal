import { beforeAll, describe, expect, it } from "vitest";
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
});
