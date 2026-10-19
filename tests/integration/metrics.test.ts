import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import type { Db } from "@/server/db/create";
import type { UserActor } from "@/server/actor";
import { freshDb, setupBusiness } from "../helpers/db";
import { menuFixture } from "../helpers/fixtures";
import { createOrder } from "@/server/services/orders/create";
import { createRefund, recordPayment } from "@/server/services/payments";
import { adjustStock } from "@/server/services/stock";
import { periodMetrics } from "@/server/services/metrics";
import { businessDay } from "@/lib/time";

const TZ = "Asia/Kolkata";
let db: Db;
let owner: UserActor;
let f: Awaited<ReturnType<typeof menuFixture>>;
let today: string;

beforeAll(async () => {
  db = await freshDb();
  owner = (await setupBusiness(db)).owner; // GST 5% inclusive preset
  f = await menuFixture(db, owner);
  today = businessDay(new Date(), TZ);

  // Two recognised POS orders of ₹150 each (incl. 5% GST): 7143 ex-tax... computed below.
  const a = await createOrder(db, owner, { idempotencyKey: "metrics-a-1", channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 1 }] }, { source: "pos" });
  await createOrder(db, owner, { idempotencyKey: "metrics-b-1", channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 1 }] }, { source: "pos" });
  // Not sales: a held draft and an unpaid kiosk order.
  await createOrder(db, owner, { idempotencyKey: "metrics-draft-1", channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 5 }], hold: true }, { source: "pos" });
  await createOrder(db, { kind: "public", businessId: owner.businessId }, { idempotencyKey: "metrics-kiosk-1", channelId: f.kiosk.id, items: [{ variantId: f.variant.id, quantity: 3 }] }, { source: "kiosk" });

  await recordPayment(db, owner, { orderId: a.id, method: "upi", amountPaise: 15000, idempotencyKey: "metrics-pay-a" });
  await createRefund(db, owner, { orderId: a.id, amountPaise: 5000, method: "upi", reason: "Late", idempotencyKey: "metrics-ref-a" });

  const cats = await db.select().from(s.expenseCategories).where(eq(s.expenseCategories.businessId, owner.businessId));
  const cat = (n: string) => cats.find((c) => c.name === n)!.id;
  await db.insert(s.expenses).values([
    { businessId: owner.businessId, categoryId: cat("Fuel"), expenseDate: today, description: "Diesel", amountPaise: 30000 },
    { businessId: owner.businessId, categoryId: cat("Staff wages"), expenseDate: today, description: "Helper", amountPaise: 50000 },
    { businessId: owner.businessId, categoryId: cat("Ingredients (direct purchase)"), expenseDate: today, description: "Market veg", amountPaise: 20000 },
    { businessId: owner.businessId, categoryId: cat("Fuel"), expenseDate: today, description: "Demo fuel", amountPaise: 99900, isDemo: true },
  ]);
  await adjustStock(db, owner, { ingredientId: f.chicken.id, locationId: f.locationId, kind: "waste", quantity: 100, reason: "Dropped" });
});

describe("period metrics", () => {
  it("counts only recognised orders and applies documented formulas", async () => {
    const m = await periodMetrics(db, owner.businessId, { range: { from: today, to: today }, timeZone: TZ });
    expect(m.orders).toBe(2);
    expect(m.grossSalesPaise).toBe(30000);
    // Net = Σ(total − tax) − (refund − refund tax). Each order: 15000 − 714 = 14286.
    const refundTax = Math.round((714 * 5000) / 15000);
    expect(m.refundsPaise).toBe(5000);
    expect(m.netSalesPaise).toBe(2 * 14286 - (5000 - refundTax));
    expect(m.taxCollectedPaise).toBe(2 * 714 - refundTax);
    expect(m.cogsPaise).toBe(2 * 7100);
    expect(m.grossProfitPaise).toBe(m.netSalesPaise - m.cogsPaise);
    // Opex = operating + labor (labor source = expenses); inventory purchases and demo excluded.
    expect(m.operatingExpensesPaise).toBe(30000 + 50000);
    expect(m.inventoryPurchasesPaise).toBe(20000);
    expect(m.operatingProfitPaise).toBe(m.contributionPaise - 80000);
    // Waste: 100 g at 30 paise/g.
    expect(m.wastePaise).toBe(3000);
    expect(m.cashCollectedPaise).toBe(15000 - 5000);
  });

  it("labor from attendance replaces wage expenses when configured", async () => {
    const m = await periodMetrics(db, owner.businessId, { range: { from: today, to: today }, timeZone: TZ, laborCostSource: "attendance" });
    expect(m.operatingExpensesPaise).toBe(30000);
  });

  it("channel filter scopes sales and leaves expenses out", async () => {
    const m = await periodMetrics(db, owner.businessId, { range: { from: today, to: today }, timeZone: TZ, channelId: f.kiosk.id });
    expect(m.orders).toBe(0);
    expect(m.operatingExpensesPaise).toBe(0);
  });
});
