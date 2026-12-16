import { describe, expect, it } from "vitest";
import {
  getAuthenticatedCustomerActiveOrders,
  loginCustomerAccount,
  registerCustomerAccount,
  signCustomerSessionToken,
  verifyCustomerSessionToken,
} from "@/server/services/customer-auth";
import { placeWebsiteOrder } from "@/server/services/website";
import { freshDb, setupBusiness } from "../helpers/db";
import { menuFixture } from "../helpers/fixtures";

describe("Customer Account Auth & Isolation", () => {
  it("registers, logs in, verifies signed tokens, and isolates customer active orders", async () => {
    const db = await freshDb();
    const { businessId, owner } = await setupBusiness(db);
    const { variant: firstVariant } = await menuFixture(db, owner);

    const alice = await registerCustomerAccount(db, businessId, "127.0.0.1", {
      name: "Alice Khan",
      phone: "9876500001",
      password: "alice-password-123",
      email: "alice@example.test",
    });
    expect(alice.customerId).toBeTruthy();

    await expect(
      registerCustomerAccount(db, businessId, "127.0.0.1", {
        name: "Fake Alice",
        phone: "9876500001",
        password: "another-password",
      }),
    ).rejects.toThrow(/already exists/i);

    await expect(
      loginCustomerAccount(db, businessId, "127.0.0.1", {
        phone: "9876500001",
        password: "wrong-password",
      }),
    ).rejects.toThrow(/Invalid mobile number or password/i);

    const loggedIn = await loginCustomerAccount(db, businessId, "127.0.0.1", {
      phone: "9876500001",
      password: "alice-password-123",
    });
    expect(loggedIn.customerId).toBe(alice.customerId);

    const token = signCustomerSessionToken(alice.customerId, businessId);
    const verified = verifyCustomerSessionToken(token);
    expect(verified?.cid).toBe(alice.customerId);
    expect(verifyCustomerSessionToken(`${token}tampered`)).toBeNull();

    const bob = await registerCustomerAccount(db, businessId, "127.0.0.1", {
      name: "Bob Verma",
      phone: "9876500002",
      password: "bob-password-123",
    });

    await placeWebsiteOrder(db, {
      businessId,
      ip: "127.0.0.1",
      order: {
        idempotencyKey: "web:alice-order-1",
        items: [{ variantId: firstVariant.id, quantity: 1, modifierOptionIds: [] }],
        customerName: "Alice Khan",
        customerPhone: "9876500001",
        marketingConsent: false,
      },
    });

    const aliceOrders = await getAuthenticatedCustomerActiveOrders(db, businessId, alice.customerId);
    const bobOrders = await getAuthenticatedCustomerActiveOrders(db, businessId, bob.customerId);

    expect(aliceOrders.length).toBe(1);
    expect(bobOrders.length).toBe(0);
  });
});
