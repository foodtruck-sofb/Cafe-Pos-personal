import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { freshDb, setupBusiness } from "../helpers/db";
import type { Db } from "@/server/db/create";
import type { UserActor } from "@/server/actor";
import { purgeDemoData } from "@/server/services/data-exchange";
import { createOrder } from "@/server/services/orders/create";
import { recordPayment } from "@/server/services/payments";
import { openCashSession } from "@/server/services/cash";
import { saveProduct } from "@/server/services/catalog";

let db: Db;
let owner: UserActor;
let staffUser: UserActor;
let variantId: string;
let posChannelId: string;

beforeAll(async () => {
  db = await freshDb();
  (globalThis as unknown as { __ftDb?: Db }).__ftDb = db;
  const ctx = await setupBusiness(db, { importMenu: true });
  owner = ctx.owner;

  // Create an unauthorized staff user (no settings.manage permission)
  staffUser = {
    kind: "user",
    userId: "staff-test-user-id",
    businessId: owner.businessId,
    name: "Staff Cashier",
    email: "staff@test.com",
    isOwner: false,
    permissions: new Set(["pos.operate", "orders.view"]),
    sessionId: "staff-session-1",
  };

  const [channel] = await db
    .select()
    .from(s.salesChannels)
    .where(eq(s.salesChannels.businessId, owner.businessId))
    .limit(1);
  posChannelId = channel.id;

  // Create a product variant
  const [product] = await db
    .select()
    .from(s.products)
    .where(eq(s.products.businessId, owner.businessId))
    .limit(1);

  const [variant] = await db
    .select()
    .from(s.productVariants)
    .where(eq(s.productVariants.productId, product.id))
    .limit(1);

  variantId = variant.id;

  // Set variant base price
  await db
    .update(s.productVariants)
    .set({ basePricePaise: 18000, priceIsDemo: true })
    .where(eq(s.productVariants.id, variantId));
  await db
    .update(s.products)
    .set({ isAvailable: true })
    .where(eq(s.products.id, product.id));
});

describe("Phase 2 Data Management: Demo Data Purge Service & Safeguards", () => {
  it("rejects purge request from unauthorized staff without settings.manage permission", async () => {
    await expect(purgeDemoData(db, staffUser)).rejects.toThrow(/Unauthorized/);
  });

  it("successfully purges demo transactions without SQL errors and preserves master catalog", async () => {
    // 1. Seed disposable test data: open shift, create order, record payment
    const [truck] = await db
      .select()
      .from(s.trucks)
      .where(eq(s.trucks.businessId, owner.businessId))
      .limit(1);

    await openCashSession(db, owner, {
      truckId: truck.id,
      openingFloatPaise: 100000,
    });

    const order = await createOrder(
      db,
      owner,
      {
        idempotencyKey: `purge-test-order-${Date.now()}`,
        channelId: posChannelId,
        items: [{ variantId, quantity: 2 }],
        customer: { name: "Test Purge Customer" },
      },
      { source: "pos" },
    );

    await recordPayment(db, owner, {
      orderId: order.id,
      method: "cash",
      amountPaise: order.totalPaise,
      idempotencyKey: `purge-test-pay-${Date.now()}`,
    });

    // Verify orders and cash sessions exist
    const preOrders = await db
      .select()
      .from(s.orders)
      .where(eq(s.orders.businessId, owner.businessId));
    expect(preOrders.length).toBeGreaterThan(0);

    const preSessions = await db
      .select()
      .from(s.cashSessions)
      .where(eq(s.cashSessions.businessId, owner.businessId));
    expect(preSessions.length).toBeGreaterThan(0);

    // 2. Execute purgeDemoData as owner
    const result = await purgeDemoData(db, owner);
    expect(result.deletedOrders).toBeGreaterThan(0);

    // 3. Verify transactions are deleted
    const postOrders = await db
      .select()
      .from(s.orders)
      .where(eq(s.orders.businessId, owner.businessId));
    expect(postOrders.length).toBe(0);

    const postPayments = await db
      .select()
      .from(s.payments)
      .where(eq(s.payments.businessId, owner.businessId));
    expect(postPayments.length).toBe(0);

    const postSessions = await db
      .select()
      .from(s.cashSessions)
      .where(eq(s.cashSessions.businessId, owner.businessId));
    expect(postSessions.length).toBe(0);

    const postMovements = await db.select().from(s.cashMovements);
    expect(postMovements.length).toBe(0);

    // 4. Verify catalog and business core are preserved
    const business = await db
      .select()
      .from(s.businesses)
      .where(eq(s.businesses.id, owner.businessId));
    expect(business.length).toBe(1);

    const products = await db
      .select()
      .from(s.products)
      .where(eq(s.products.businessId, owner.businessId));
    expect(products.length).toBeGreaterThan(0);

    // 5. Verify priceIsDemo was reset to false
    const [updatedVariant] = await db
      .select()
      .from(s.productVariants)
      .where(eq(s.productVariants.id, variantId));
    expect(updatedVariant.priceIsDemo).toBe(false);
  });
});
