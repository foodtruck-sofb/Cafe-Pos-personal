import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import type { Db } from "@/server/db/create";
import type { UserActor } from "@/server/actor";
import { freshDb, setupBusiness } from "../helpers/db";
import { menuFixture, onHand } from "../helpers/fixtures";
import { adjustStock, saveIngredient } from "@/server/services/stock";
import { createOrder } from "@/server/services/orders/create";
import { transitionOrder } from "@/server/services/orders/lifecycle";
import { createRefund, recordPayment } from "@/server/services/payments";
import { createPurchaseOrder, receiveGoods, saveSupplier, transitionPOStatus } from "@/server/services/purchasing";
import { saveCoupon } from "@/server/services/promotions";
import { saveProduct } from "@/server/services/catalog";
import { periodMetrics } from "@/server/services/metrics";
import { runDueJobs } from "@/server/jobs/runner";
import { businessDay } from "@/lib/time";

const TZ = "Asia/Kolkata";
let db: Db;
let owner: UserActor;
let f: Awaited<ReturnType<typeof menuFixture>>;
let n = 0;
const k = () => `hardening-${++n}-${Date.now()}`;
const kioskActor = () => ({ kind: "public" as const, businessId: owner.businessId });

beforeAll(async () => {
  db = await freshDb();
  owner = (await setupBusiness(db)).owner;
  f = await menuFixture(db, owner);
});

describe("GF-10a weighted-average cost", () => {
  it("averages a receipt against total on-hand across all locations", async () => {
    const [store] = await db.insert(s.inventoryLocations).values({ businessId: owner.businessId, name: "Commissary", kind: "commissary" }).returning();
    const ing = await saveIngredient(db, owner, { name: "Paneer", kind: "ingredient", baseUnit: "g" });
    await adjustStock(db, owner, { ingredientId: ing.id, locationId: f.locationId, kind: "opening", quantity: 3000, unitCostPaise: 30, reason: "Opening stock" });
    await adjustStock(db, owner, { ingredientId: ing.id, locationId: store.id, kind: "opening", quantity: 1000, unitCostPaise: 70, reason: "Opening stock" });
    const [row] = await db.select().from(s.ingredients).where(eq(s.ingredients.id, ing.id));
    expect(row.avgCostPaise).toBeCloseTo((3000 * 30 + 1000 * 70) / 4000, 3);
  });
});

describe("GF-10b stock shortage never blocks a payment", () => {
  it("records the payment, lets stock go negative and raises a shortfall alert", async () => {
    await db.update(s.businessSettings).set({ allowNegativeStock: false });
    try {
      // 30 portions need 6600 g chicken; only ~5000 g on hand.
      const order = await createOrder(db, kioskActor(), { idempotencyKey: k(), channelId: f.kiosk.id, items: [{ variantId: f.variant.id, quantity: 30 }] }, { source: "kiosk" });
      expect(order.status).toBe("pending_payment");
      const res = await recordPayment(db, owner, { orderId: order.id, method: "upi", amountPaise: order.totalPaise, idempotencyKey: k() });
      expect(res.paymentStatus).toBe("paid");
      const [o] = await db.select().from(s.orders).where(eq(s.orders.id, order.id));
      expect(o.status).toBe("confirmed");
      expect(o.inventoryDeductedAt).not.toBeNull();
      expect(await onHand(db, owner.businessId, f.chicken.id)).toBeLessThan(0);
      const alerts = await db.select().from(s.notifications).where(and(eq(s.notifications.businessId, owner.businessId), eq(s.notifications.type, "stock_shortfall")));
      expect(alerts.length).toBe(1);

      // A brand-new POS sale (no money taken yet) is still refused.
      await expect(createOrder(db, owner, { idempotencyKey: k(), channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 1 }] }, { source: "pos" })).rejects.toThrow(/Not enough/);
    } finally {
      await db.update(s.businessSettings).set({ allowNegativeStock: true });
      await adjustStock(db, owner, { ingredientId: f.chicken.id, locationId: f.locationId, kind: "adjustment", direction: "in", quantity: 10000, reason: "Top up for later tests" });
    }
  });
});

describe("GF-10c goods receipt idempotency", () => {
  it("a double-submitted receipt with the same request key moves stock and bills once", async () => {
    const supplier = (await saveSupplier(db, owner, { name: "Dairy Co" })) as { id: string };
    const po = (await createPurchaseOrder(db, owner, {
      supplierId: supplier.id,
      deliveryLocationId: f.locationId,
      lines: [{ ingredientId: f.cheese.id, purchaseUnit: "pack", unitFactor: 10, quantityOrdered: 5, unitPricePaise: 9000 }],
    } as never)) as { id: string };
    await transitionPOStatus(db, owner, po.id, "approved");
    const [line] = await db.select().from(s.purchaseOrderLines).where(eq(s.purchaseOrderLines.purchaseOrderId, po.id));
    const before = await onHand(db, owner.businessId, f.cheese.id);
    const delivery = {
      supplierId: supplier.id,
      purchaseOrderId: po.id,
      locationId: f.locationId,
      requestKey: "grn-request-key-1",
      createInvoice: true,
      invoiceNumber: "INV-1",
      lines: [{ purchaseOrderLineId: line.id, ingredientId: f.cheese.id, purchaseUnit: "pack", unitFactor: 10, quantity: 2, unitPricePaise: 9000 }],
    };
    const first = await receiveGoods(db, owner, delivery);
    const second = await receiveGoods(db, owner, delivery);
    expect(second).toEqual({ receiptId: first.receiptId, duplicate: true });
    expect(await onHand(db, owner.businessId, f.cheese.id)).toBe(before + 20);
    const invoices = await db.select().from(s.purchaseInvoices).where(eq(s.purchaseInvoices.supplierId, supplier.id));
    expect(invoices.length).toBe(1);
    const [pl] = await db.select().from(s.purchaseOrderLines).where(eq(s.purchaseOrderLines.id, line.id));
    expect(Number(pl.quantityReceived)).toBe(2);
  });
});

describe("GF-11 sales figures", () => {
  it("a refund on a cancelled order does not reduce net sales (reconciliation)", async () => {
    const today = businessDay(new Date(), TZ);
    const range = { range: { from: today, to: today }, timeZone: TZ };
    const before = await periodMetrics(db, owner.businessId, range);
    const order = await createOrder(db, owner, { idempotencyKey: k(), channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 1 }] }, { source: "pos" });
    await recordPayment(db, owner, { orderId: order.id, method: "upi", amountPaise: order.totalPaise, idempotencyKey: k() });
    await transitionOrder(db, owner, order.id, "cancelled", { reason: "Customer left" });
    await createRefund(db, owner, { orderId: order.id, amountPaise: order.totalPaise, method: "upi", reason: "Cancelled", idempotencyKey: k() });
    const after = await periodMetrics(db, owner.businessId, range);
    expect(after.orders).toBe(before.orders);
    expect(after.netSalesPaise).toBe(before.netSalesPaise);
    expect(after.refundsPaise).toBe(before.refundsPaise);
    expect(after.taxCollectedPaise).toBe(before.taxCollectedPaise);
    // Cash view still nets the money in and out.
    expect(after.cashCollectedPaise).toBe(before.cashCollectedPaise);
  });

  it("COGS snapshot includes modifier ingredients and combo components", async () => {
    const withCheese = await createOrder(db, owner, { idempotencyKey: k(), channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 1, modifierOptionIds: [f.extraCheese.id] }] }, { source: "pos" });
    const [a] = await db.select().from(s.orders).where(eq(s.orders.id, withCheese.id));
    // 7100 recipe + 1 cheese slice at 1000 (cheese avg may have moved with the GRN at 900/slice).
    const [cheese] = await db.select().from(s.ingredients).where(eq(s.ingredients.id, f.cheese.id));
    expect(a.estimatedCogsPaise).toBe(7100 + Math.round(cheese.avgCostPaise));

    const combo = await saveProduct(db, owner, {
      categoryId: f.cat.id,
      name: "Double Thigh Combo",
      kind: "combo",
      variants: [{ name: "Regular", basePricePaise: 25000, isDefault: true }],
      comboComponents: [{ variantId: f.variant.id, quantity: 2 }],
    });
    const [cv] = await db.select().from(s.productVariants).where(eq(s.productVariants.productId, combo.id));
    const comboOrder = await createOrder(db, owner, { idempotencyKey: k(), channelId: f.pos.id, items: [{ variantId: cv.id, quantity: 1 }] }, { source: "pos" });
    const [b] = await db.select().from(s.orders).where(eq(s.orders.id, comboOrder.id));
    expect(b.estimatedCogsPaise).toBe(2 * 7100);
  });
});

describe("GF-14 abandoned unpaid orders", () => {
  it("the maintenance sweep cancels stale pending-payment orders and releases their coupon", async () => {
    const coupon = (await saveCoupon(db, owner, { code: "STALE10", name: "Stale", kind: "amount", value: 1000, usageLimit: 1 })) as { id: string };
    const order = await createOrder(db, kioskActor(), { idempotencyKey: k(), channelId: f.kiosk.id, items: [{ variantId: f.variant.id, quantity: 1 }], couponCode: "STALE10" }, { source: "kiosk" });
    expect(order.status).toBe("pending_payment");
    const fresh = await createOrder(db, kioskActor(), { idempotencyKey: k(), channelId: f.kiosk.id, items: [{ variantId: f.variant.id, quantity: 1 }] }, { source: "kiosk" });
    await db.update(s.orders).set({ placedAt: new Date(Date.now() - 31 * 60_000) }).where(eq(s.orders.id, order.id));

    await runDueJobs(db);

    const [o] = await db.select().from(s.orders).where(eq(s.orders.id, order.id));
    expect(o.status).toBe("cancelled");
    const [still] = await db.select().from(s.orders).where(eq(s.orders.id, fresh.id));
    expect(still.status).toBe("pending_payment");
    const [c] = await db.select().from(s.coupons).where(eq(s.coupons.id, coupon.id));
    expect(c.timesUsed).toBe(0);
    expect(await db.select().from(s.couponRedemptions).where(eq(s.couponRedemptions.orderId, order.id))).toEqual([]);
  });

  it("a normal cancellation releases the coupon use", async () => {
    const coupon = (await saveCoupon(db, owner, { code: "ONCE5", name: "Once", kind: "amount", value: 500, usageLimit: 1 })) as { id: string };
    const order = await createOrder(db, owner, { idempotencyKey: k(), channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 1 }], couponCode: "ONCE5" }, { source: "pos" });
    await transitionOrder(db, owner, order.id, "cancelled", { reason: "Mistake" });
    const [c] = await db.select().from(s.coupons).where(eq(s.coupons.id, coupon.id));
    expect(c.timesUsed).toBe(0);
    // The code can be used again.
    await createOrder(db, owner, { idempotencyKey: k(), channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 1 }], couponCode: "ONCE5" }, { source: "pos" });
  });
});
