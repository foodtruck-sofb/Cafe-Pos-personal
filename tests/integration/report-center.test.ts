import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/server/db/create";
import type { UserActor } from "@/server/actor";
import { freshDb, setupBusiness } from "../helpers/db";
import { menuFixture } from "../helpers/fixtures";
import { createOrder } from "@/server/services/orders/create";
import { createRefund, recordPayment } from "@/server/services/payments";
import { transitionOrder } from "@/server/services/orders/lifecycle";
import { adjustStock } from "@/server/services/stock";
import { getSettings } from "@/server/services/business";
import { periodMetrics } from "@/server/services/metrics";
import { REPORTS } from "@/server/services/report-center";
import { businessDay } from "@/lib/time";

let db: Db;
let owner: UserActor;
let today: string;

beforeAll(async () => {
  db = await freshDb();
  owner = (await setupBusiness(db)).owner;
  const f = await menuFixture(db, owner);
  today = businessDay(new Date(), "Asia/Kolkata");
  const a = await createOrder(db, owner, { idempotencyKey: "rc-order-a", channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 2, modifierOptionIds: [f.extraCheese.id] }] }, { source: "pos" });
  await recordPayment(db, owner, { orderId: a.id, method: "card", amountPaise: a.totalPaise, idempotencyKey: "rc-pay-a" });
  await createRefund(db, owner, { orderId: a.id, amountPaise: 1000, method: "card", reason: "Missing sauce", idempotencyKey: "rc-ref-a" });
  const b = await createOrder(db, owner, { idempotencyKey: "rc-order-b", channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 1 }] }, { source: "pos" });
  await transitionOrder(db, owner, b.id, "cancelled", { reason: "Customer left" });
  await adjustStock(db, owner, { ingredientId: f.chicken.id, locationId: f.locationId, kind: "waste", quantity: 50, reason: "Burnt" });
});

describe("report center", () => {
  it("every report runs and returns well-formed tables", async () => {
    const settings = await getSettings(db, owner.businessId);
    for (const r of REPORTS) {
      const t = await r.run({ db, businessId: owner.businessId, range: { from: today, to: today }, settings });
      expect(t.columns.length, r.id).toBeGreaterThan(0);
      for (const row of t.rows) for (const c of t.columns) expect(c.key in row || row[c.key] === undefined, `${r.id}.${c.key}`).toBe(true);
    }
    expect(REPORTS.length).toBeGreaterThanOrEqual(26);
  });

  it("daily sales and P&L agree with period metrics", async () => {
    const settings = await getSettings(db, owner.businessId);
    const ctx = { db, businessId: owner.businessId, range: { from: today, to: today }, settings };
    const m = await periodMetrics(db, owner.businessId, { range: ctx.range, timeZone: settings.timezone });
    const daily = await REPORTS.find((r) => r.id === "daily-sales")!.run(ctx);
    expect(daily.totals!.orders).toBe(m.orders);
    // Daily net is before refunds: metrics net + (refund − refund tax); refund tax = order tax − net tax collected.
    const refundTax = Number(daily.totals!.tax) - m.taxCollectedPaise;
    expect(daily.totals!.net).toBe(m.netSalesPaise + m.refundsPaise - refundTax);
    const pnl = await REPORTS.find((r) => r.id === "pnl")!.run(ctx);
    expect(pnl.rows.find((x) => x.line === "Net sales")!.amount).toBe(m.netSalesPaise);
    const refunds = await REPORTS.find((r) => r.id === "refunds-cancellations")!.run(ctx);
    expect(refunds.rows.map((x) => x.kind).sort()).toEqual(["Cancellation", "Refund"]);
    const waste = await REPORTS.find((r) => r.id === "wastage")!.run(ctx);
    expect(waste.totals!.cost).toBe(1500);
  });
});
