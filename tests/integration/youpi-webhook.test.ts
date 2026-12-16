import { createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import * as s from "@/server/db/schema";
import { saveConnection } from "@/server/services/integrations/service";
import { handleYoupiWebhook } from "@/server/services/integrations/webhooks";
import { placeWebsiteOrder, saveWebsiteConfig } from "@/server/services/website";
import { defaultWebsiteConfig } from "@/lib/website-config";
import { saveCategory, saveProduct } from "@/server/services/catalog";
import { freshDb, setupBusiness } from "../helpers/db";

function signYoupi(secret: string, rawBody: string, timestampMs: number, deliveryId: string, event = "OBSERVED_SUCCESS") {
  const sig = "sha256=" + createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  return new Headers({
    "content-type": "application/json",
    "x-gateway-signature": sig,
    "x-gateway-timestamp": String(timestampMs),
    "x-gateway-delivery-id": deliveryId,
    "x-gateway-event": event,
  });
}

describe("YouPI-PG payment gateway webhook security", () => {
  it("rejects forged/stale signatures, ignores COD, rejects amount mismatch, and confirms genuine OBSERVED_SUCCESS once", async () => {
    const db = await freshDb();
    const { owner, businessId } = await setupBusiness(db);

    const secret = "youpi_whsec_test_123456";
    await saveConnection(db, owner, {
      provider: "youpi",
      credentials: {
        baseUrl: "https://youpi.example.com",
        apiKey: "yp_live_test_key",
        webhookSecret: secret,
      },
      syncOrders: true,
      syncMenu: false,
      syncAvailability: false,
      autoAcceptOrders: false,
    });

    const cfg = defaultWebsiteConfig("ASH & FLAMES");
    cfg.checkout.allowYoupi = true;
    await saveWebsiteConfig(db, owner, cfg);

    const cat = await saveCategory(db, owner, { name: "Charcoal", isActive: true });
    const prod = await saveProduct(db, owner, {
      categoryId: cat.id,
      name: "Malai Tikka",
      status: "active",
      variants: [{ name: "Regular", basePricePaise: 24900, isDefault: true, isActive: true }],
    });
    const [variant] = await db.select().from(s.productVariants).where(eq(s.productVariants.productId, prod.id));

    const order = await placeWebsiteOrder(db, {
      businessId,
      ip: "127.0.0.10",
      order: {
        idempotencyKey: "youpi-ord-1",
        items: [{ variantId: variant.id, quantity: 1, modifierOptionIds: [] }],
        customerName: "Omer",
        customerPhone: "9876543210",
        fulfillment: "pickup",
        paymentMethod: "online",
      },
    });
    expect(order.status).toBe("pending_payment");

    // 1. Forged signature -> 401
    const bodyOk = JSON.stringify({
      event: "OBSERVED_SUCCESS",
      payment_id: "yp_pay_1",
      amount: 24900,
      currency: "INR",
      method: "MANUAL_UPI",
      utr: "412345678901",
      metadata: { orderId: order.id },
    });
    const forged = await handleYoupiWebhook(
      db,
      bodyOk,
      new Headers({
        "x-gateway-signature": "sha256=deadbeef",
        "x-gateway-timestamp": String(Date.now()),
        "x-gateway-delivery-id": "deliv-forged",
      }),
    );
    expect(forged.status).toBe(401);

    // 2. Expired timestamp (> 5 mins old) -> 401
    const stale = await handleYoupiWebhook(
      db,
      bodyOk,
      signYoupi(secret, bodyOk, Date.now() - 10 * 60 * 1000, "deliv-stale"),
    );
    expect(stale.status).toBe(401);

    // 3. COD event ignored
    const codBody = JSON.stringify({
      event: "SUCCESS",
      payment_id: "yp_cod_1",
      amount: 24900,
      currency: "INR",
      method: "COD",
      metadata: { orderId: order.id },
    });
    const codRes = await handleYoupiWebhook(
      db,
      codBody,
      signYoupi(secret, codBody, Date.now(), "deliv-cod", "SUCCESS"),
    );
    expect(codRes.status).toBe(200);
    expect((codRes.body as { ignored?: string }).ignored).toBe("SUCCESS");

    // 4. Amount mismatch rejected
    const badAmtBody = JSON.stringify({
      event: "OBSERVED_SUCCESS",
      payment_id: "yp_pay_bad",
      amount: 100,
      currency: "INR",
      method: "MANUAL_UPI",
      metadata: { orderId: order.id },
    });
    const badAmtRes = await handleYoupiWebhook(
      db,
      badAmtBody,
      signYoupi(secret, badAmtBody, Date.now(), "deliv-bad-amt"),
    );
    expect(badAmtRes.status).toBe(200);
    expect((badAmtRes.body as { rejected?: string }).rejected).toContain("does not match");

    // 5. Genuine OBSERVED_SUCCESS confirms order + deduplicates retry
    const okRes1 = await handleYoupiWebhook(
      db,
      bodyOk,
      signYoupi(secret, bodyOk, Date.now(), "deliv-valid-1"),
    );
    expect(okRes1.status).toBe(200);
    expect((okRes1.body as { received?: boolean }).received).toBe(true);

    const [updatedOrder] = await db.select().from(s.orders).where(eq(s.orders.id, order.id));
    expect(updatedOrder.status).toBe("confirmed");
    expect(updatedOrder.paidPaise).toBe(24900);

    // Duplicate delivery ID must be ignored idempotently
    const okRes2 = await handleYoupiWebhook(
      db,
      bodyOk,
      signYoupi(secret, bodyOk, Date.now(), "deliv-valid-1"),
    );
    expect(okRes2.status).toBe(200);
    expect((okRes2.body as { duplicate?: boolean }).duplicate).toBe(true);
  });
});
