import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { freshDb, setupBusiness } from "../helpers/db";
import type { Db } from "@/server/db/create";
import type { UserActor } from "@/server/actor";
import { createOrder } from "@/server/services/orders/create";
import { recordPayment, createRefund } from "@/server/services/payments";
import { transitionOrder } from "@/server/services/orders/lifecycle";
import { getComprehensiveReport } from "@/server/services/reports";
import { getDashboardData } from "@/server/services/dashboard";

import { openCashSession } from "@/server/services/cash";

let db: Db;
let owner: UserActor;
let posChannelId: string;
let kioskChannelId: string;
let qrChannelId: string;
let variantIds: string[] = [];

beforeAll(async () => {
  db = await freshDb();
  (globalThis as unknown as { __ftDb?: Db }).__ftDb = db;
  const ctx = await setupBusiness(db, { importMenu: true });
  owner = ctx.owner;

  await openCashSession(db, owner, { openingFloatPaise: 50000 });

  // Channels
  const channels = await db
    .select()
    .from(s.salesChannels)
    .where(eq(s.salesChannels.businessId, owner.businessId));

  posChannelId = channels.find((c) => c.code === "pos")!.id;
  kioskChannelId = channels.find((c) => c.code === "kiosk")!.id;
  qrChannelId = channels.find((c) => c.code === "qr")!.id;

  // Insert discount coupon
  await db.insert(s.coupons).values({
    businessId: owner.businessId,
    code: "SPECIAL50",
    name: "Special ₹50 Off",
    kind: "amount",
    value: 5000,
    isActive: true,
  });

  // Ensure at least 60 variants exist to test large catalog volume calculation
  const [firstProduct] = await db
    .select()
    .from(s.products)
    .where(eq(s.products.businessId, owner.businessId))
    .limit(1);

  const existingVariants = await db.select().from(s.productVariants);
  const needed = 60 - existingVariants.length;
  if (needed > 0 && firstProduct) {
    for (let i = 0; i < needed; i++) {
      await db.insert(s.productVariants).values({
        productId: firstProduct.id,
        name: `Extra Variant ${i + 1}`,
        basePricePaise: 12000 + i * 100,
        priceIsDemo: false,
        isActive: true,
      });
    }
  }

  const allVariants = await db.select().from(s.productVariants);
  variantIds = allVariants.map((v) => v.id);

  // Set base price for all variants
  for (let i = 0; i < allVariants.length; i++) {
    await db
      .update(s.productVariants)
      .set({ basePricePaise: 10000 + i * 500, priceIsDemo: false })
      .where(eq(s.productVariants.id, allVariants[i].id));
  }
  await db
    .update(s.products)
    .set({ isAvailable: true })
    .where(eq(s.products.businessId, owner.businessId));
});

describe("Phase 3 Financial Correctness & Accounting Reconciliation", () => {
  it("enforces Net Sales <= Gross Sales, accounts for discounts, taxes, and refunds consistently", async () => {
    // 1. Order 1: POS Order, No Discount, ₹200.00 subtotal
    const ord1 = await createOrder(
      db,
      owner,
      {
        idempotencyKey: `fin-order-1-${Date.now()}`,
        channelId: posChannelId,
        items: [{ variantId: variantIds[0], quantity: 2 }],
      },
      { source: "pos" },
    );
    await recordPayment(db, owner, {
      orderId: ord1.id,
      method: "cash",
      amountPaise: ord1.totalPaise,
      idempotencyKey: `fin-pay-1-${Date.now()}`,
    });
    await transitionOrder(db, owner, ord1.id, "completed");

    // 2. Order 2: Kiosk Order, with coupon discount applied
    const ord2 = await createOrder(
      db,
      owner,
      {
        idempotencyKey: `fin-order-2-${Date.now()}`,
        channelId: kioskChannelId,
        items: [{ variantId: variantIds[1], quantity: 2 }],
        couponCode: "SPECIAL50",
      },
      { source: "kiosk" },
    );
    await recordPayment(db, owner, {
      orderId: ord2.id,
      method: "upi",
      amountPaise: ord2.totalPaise,
      idempotencyKey: `fin-pay-2-${Date.now()}`,
    });
    await transitionOrder(db, owner, ord2.id, "completed");

    // 3. Order 3: QR Order with Partial Refund
    const ord3 = await createOrder(
      db,
      owner,
      {
        idempotencyKey: `fin-order-3-${Date.now()}`,
        channelId: qrChannelId,
        items: [{ variantId: variantIds[2], quantity: 3 }],
      },
      { source: "qr" },
    );
    await recordPayment(db, owner, {
      orderId: ord3.id,
      method: "upi",
      amountPaise: ord3.totalPaise,
      idempotencyKey: `fin-pay-3-${Date.now()}`,
    });
    await transitionOrder(db, owner, ord3.id, "completed");
    // Refund ₹30.00 (3000 paise)
    await createRefund(db, owner, {
      orderId: ord3.id,
      amountPaise: 3000,
      method: "upi",
      reason: "Item unavailable",
      idempotencyKey: `fin-ref-3-${Date.now()}`,
    });

    // 4. Order 4: Fully Refunded Order
    const ord4 = await createOrder(
      db,
      owner,
      {
        idempotencyKey: `fin-order-4-${Date.now()}`,
        channelId: posChannelId,
        items: [{ variantId: variantIds[3], quantity: 1 }],
      },
      { source: "pos" },
    );
    await recordPayment(db, owner, {
      orderId: ord4.id,
      method: "cash",
      amountPaise: ord4.totalPaise,
      idempotencyKey: `fin-pay-4-${Date.now()}`,
    });
    await transitionOrder(db, owner, ord4.id, "completed");
    // Full refund
    await createRefund(db, owner, {
      orderId: ord4.id,
      amountPaise: ord4.totalPaise,
      method: "cash",
      reason: "Customer cancelled after payment",
      idempotencyKey: `fin-ref-4-${Date.now()}`,
    });

    // 5. Order 5: Cancelled Order (should be excluded from sales metrics)
    const ord5 = await createOrder(
      db,
      owner,
      {
        idempotencyKey: `fin-order-5-${Date.now()}`,
        channelId: posChannelId,
        items: [{ variantId: variantIds[4], quantity: 5 }],
      },
      { source: "pos" },
    );
    await transitionOrder(db, owner, ord5.id, "cancelled", { reason: "Mistake entry" });

    // 6. Fetch Reports Data
    const report = await getComprehensiveReport(db, owner.businessId);

    // Verify Accounting Invariants:
    // Net Sales MUST be <= Gross Sales
    expect(report.summary.netSalesPaise).toBeLessThanOrEqual(report.summary.grossSalesPaise);

    // Verify discounts are reported
    expect(report.summary.discountPaise).toBe(5000);

    // Cancelled orders (ord5) are NOT in order count or gross sales
    expect(report.summary.orderCount).toBe(4);

    // Check that channel breakdown sum reconciles with Net Sales
    const totalChannelRevenue = report.channelSales.reduce((acc, c) => acc + c.revenuePaise, 0);
    expect(totalChannelRevenue).toBe(report.summary.netSalesPaise);

    // 7. Fetch Dashboard Data and verify reconciliation with Reports Data
    const dashboard = await getDashboardData(db, owner.businessId, {
      range: null,
      previous: null,
      includeDemo: true,
    });

    // Dashboard Gross Sales must reconcile with Reports Gross Sales
    expect(dashboard.kpis.grossSalesPaise).toBe(report.summary.grossSalesPaise);
    // Dashboard Net Sales must reconcile with Reports Net Sales
    expect(dashboard.kpis.netSalesPaise).toBe(report.summary.netSalesPaise);
  });

  it("calculates items sold across the complete qualifying dataset without 50-item limit clipping", async () => {
    // Seed orders for 55 distinct items
    const testItems = variantIds.slice(0, 55).map((vid) => ({
      variantId: vid,
      quantity: 2,
    }));

    const bulkOrder = await createOrder(
      db,
      owner,
      {
        idempotencyKey: `bulk-vol-order-${Date.now()}`,
        channelId: posChannelId,
        items: testItems,
      },
      { source: "pos" },
    );
    await recordPayment(db, owner, {
      orderId: bulkOrder.id,
      method: "cash",
      amountPaise: bulkOrder.totalPaise,
      idempotencyKey: `bulk-vol-pay-${Date.now()}`,
    });
    await transitionOrder(db, owner, bulkOrder.id, "completed");

    const report = await getComprehensiveReport(db, owner.businessId);

    // 55 items * 2 qty each = 110 items from this order, plus items from previous orders
    // The previous bug capped items sold at top 50 products.
    // Total items sold MUST now be >= 110!
    expect(report.summary.itemsSoldCount).toBeGreaterThanOrEqual(110);

    // Product table displays top 50 items for UI responsiveness
    expect(report.productSales.length).toBeLessThanOrEqual(50);
  });
});
