import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import type { Db } from "@/server/db/create";
import type { UserActor } from "@/server/actor";
import { freshDb, setupBusiness } from "../helpers/db";
import { menuFixture, movementsFor, onHand } from "../helpers/fixtures";
import { createOrder } from "@/server/services/orders/create";
import { transitionOrder } from "@/server/services/orders/lifecycle";
import { createRefund, recordPayment } from "@/server/services/payments";
import { openCashSession, closeCashSession, cashSummary } from "@/server/services/cash";
import { saveProduct } from "@/server/services/catalog";
import { loadPermissions } from "@/server/auth/sessions";

let db: Db;
let owner: UserActor;
let f: Awaited<ReturnType<typeof menuFixture>>;
let key = 0;
const k = () => `test-key-${++key}-${Date.now()}`;

beforeAll(async () => {
  db = await freshDb();
  const ctx = await setupBusiness(db);
  owner = ctx.owner;
  await db.update(s.businessSettings).set({ loyaltyEnabled: true });
  f = await menuFixture(db, owner);
});

describe("order creation", () => {
  it("prices server-side, snapshots cost, deducts stock exactly once", async () => {
    const before = await onHand(db, owner.businessId, f.chicken.id);
    const idem = k();
    const input = { idempotencyKey: idem, channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 2, modifierOptionIds: [f.extraCheese.id], clientUnitPricePaise: 1 }] };
    const order = await createOrder(db, owner, input, { source: "pos" });
    expect(order.status).toBe("confirmed");
    // 2 × (150 + 20) = 340 incl. 5% GST; client price ignored for online orders.
    expect(order.totalPaise).toBe(34000);

    const [row] = await db.select().from(s.orders).where(eq(s.orders.id, order.id));
    expect(row.taxPaise).toBe(34000 - Math.round((34000 * 10000) / 10500));
    // Recipe 7100 + extra cheese slice 1000 per portion.
    expect(row.estimatedCogsPaise).toBe(2 * (7100 + 1000));
    expect(row.inventoryDeductedAt).not.toBeNull();

    // Chicken: 2 × 220 g; cheese: 2 × 1 slice; box: 2.
    expect(await onHand(db, owner.businessId, f.chicken.id)).toBe(before - 440);
    expect(await onHand(db, owner.businessId, f.cheese.id)).toBe(48);

    // Retrying the same request returns the same order and does not deduct again.
    const again = await createOrder(db, owner, input, { source: "pos" });
    expect(again).toMatchObject({ id: order.id, duplicate: true });
    expect(await onHand(db, owner.businessId, f.chicken.id)).toBe(before - 440);

    // Further transitions do not deduct again either.
    await transitionOrder(db, owner, order.id, "preparing");
    await transitionOrder(db, owner, order.id, "ready");
    await transitionOrder(db, owner, order.id, "completed");
    expect((await movementsFor(db, order.id)).length).toBe(3);
  });

  it("handles concurrent submissions of the same order once", async () => {
    const idem = k();
    const input = { idempotencyKey: idem, channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 1 }] };
    const before = await onHand(db, owner.businessId, f.chicken.id);
    const results = await Promise.all([1, 2, 3].map(() => createOrder(db, owner, input, { source: "pos" })));
    expect(new Set(results.map((r) => r.id)).size).toBe(1);
    expect(await onHand(db, owner.businessId, f.chicken.id)).toBe(before - 220);
  });

  it("keeps historical order prices when the menu price changes", async () => {
    const order = await createOrder(db, owner, { idempotencyKey: k(), channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 1 }] }, { source: "pos" });
    await saveProduct(db, owner, { id: f.product.id, name: "Peri Peri Chicken Thighs", categoryId: f.cat.id, variants: [{ id: f.variant.id, name: "Regular", basePricePaise: 99900, isDefault: true }], modifierGroupIds: [f.group.id] });
    const [row] = await db.select().from(s.orders).where(eq(s.orders.id, order.id));
    const [item] = await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, order.id));
    expect(row.totalPaise).toBe(15000);
    expect(item.unitPricePaise).toBe(15000);
    const next = await createOrder(db, owner, { idempotencyKey: k(), channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 1 }] }, { source: "pos" });
    expect(next.totalPaise).toBe(99900);
    await saveProduct(db, owner, { id: f.product.id, name: "Peri Peri Chicken Thighs", categoryId: f.cat.id, variants: [{ id: f.variant.id, name: "Regular", basePricePaise: 15000, isDefault: true }], modifierGroupIds: [f.group.id] });
  });

  it("rejects invalid modifiers, unknown items and disabled channels", async () => {
    await expect(createOrder(db, owner, { idempotencyKey: k(), channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 1, modifierOptionIds: [f.cat.id] }] }, { source: "pos" })).rejects.toThrow(/Invalid option/);
    await expect(createOrder(db, owner, { idempotencyKey: k(), channelId: f.pos.id, items: [{ variantId: f.cat.id, quantity: 1 }] }, { source: "pos" })).rejects.toThrow(/not on the/);
    await expect(createOrder(db, owner, { idempotencyKey: k(), channelId: f.swiggy.id, items: [{ variantId: f.variant.id, quantity: 1 }] }, { source: "marketplace" })).rejects.toThrow(/disabled/);
  });

  it("kiosk orders wait for payment before reaching the kitchen or stock", async () => {
    const before = await onHand(db, owner.businessId, f.chicken.id);
    const order = await createOrder(db, { kind: "device", deviceId: "d", businessId: owner.businessId, name: "Kiosk", deviceType: "kiosk" }, { idempotencyKey: k(), channelId: f.kiosk.id, items: [{ variantId: f.variant.id, quantity: 1 }] }, { source: "kiosk" });
    expect(order.status).toBe("pending_payment");
    expect(await onHand(db, owner.businessId, f.chicken.id)).toBe(before);

    await openCashSession(db, owner, { openingFloatPaise: 50000 });
    const pay = await recordPayment(db, owner, { orderId: order.id, method: "cash", amountPaise: 15000, tenderedPaise: 20000, idempotencyKey: k() });
    expect(pay.changePaise).toBe(5000);
    const [row] = await db.select().from(s.orders).where(eq(s.orders.id, order.id));
    expect(row.status).toBe("confirmed");
    expect(row.paymentStatus).toBe("paid");
    expect(await onHand(db, owner.businessId, f.chicken.id)).toBe(before - 220);
  });
});

describe("payments, refunds, cancellation", () => {
  it("refunds never restock and respect refundable amount", async () => {
    const order = await createOrder(db, owner, { idempotencyKey: k(), channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 1 }] }, { source: "pos" });
    const payKey = k();
    await recordPayment(db, owner, { orderId: order.id, method: "upi", amountPaise: 15000, reference: "UPI123", idempotencyKey: payKey });
    const dup = await recordPayment(db, owner, { orderId: order.id, method: "upi", amountPaise: 15000, idempotencyKey: payKey });
    expect(dup.duplicate).toBe(true);
    await expect(recordPayment(db, owner, { orderId: order.id, method: "upi", amountPaise: 100, idempotencyKey: k() })).rejects.toThrow(/fully paid/);

    const stockBefore = await onHand(db, owner.businessId, f.chicken.id);
    await createRefund(db, owner, { orderId: order.id, amountPaise: 5000, method: "upi", reason: "Cold food", idempotencyKey: k() });
    let [row] = await db.select().from(s.orders).where(eq(s.orders.id, order.id));
    expect(row.paymentStatus).toBe("partially_refunded");
    await expect(createRefund(db, owner, { orderId: order.id, amountPaise: 20000, method: "upi", reason: "too much", idempotencyKey: k() })).rejects.toThrow(/At most/);
    await createRefund(db, owner, { orderId: order.id, amountPaise: 10000, method: "upi", reason: "Rest", idempotencyKey: k() });
    [row] = await db.select().from(s.orders).where(eq(s.orders.id, order.id));
    expect(row.paymentStatus).toBe("refunded");
    expect(await onHand(db, owner.businessId, f.chicken.id)).toBe(stockBefore);
  });

  it("large refunds by staff without approval rights wait for approval", async () => {
    const [cashierRole] = await db.select().from(s.roles).where(eq(s.roles.name, "Cashier"));
    await db.insert(s.rolePermissions).values({ roleId: cashierRole.id, permission: "orders.refund" });
    const [user] = await db.insert(s.users).values({ businessId: owner.businessId, email: "cashier@example.test", name: "Cashier" }).returning();
    await db.insert(s.userRoles).values({ userId: user.id, roleId: cashierRole.id });
    const cashier: UserActor = { ...owner, userId: user.id, isOwner: false, name: "Cashier", permissions: await loadPermissions(db, user.id, false) };
    const order = await createOrder(db, cashier, { idempotencyKey: k(), channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 4 }] }, { source: "pos" });
    await recordPayment(db, cashier, { orderId: order.id, method: "card", amountPaise: 60000, idempotencyKey: k() });
    const r = await createRefund(db, cashier, { orderId: order.id, amountPaise: 60000, method: "card", reason: "Wrong order", idempotencyKey: k() });
    expect(r.status).toBe("pending_approval");
    // Cashier can't cancel orders.
    await expect(transitionOrder(db, cashier, order.id, "cancelled", { reason: "x".repeat(5) })).rejects.toThrow(/permission/);
  });

  it("cancelling before preparation reverses stock; after preparation it does not", async () => {
    const start = await onHand(db, owner.businessId, f.chicken.id);
    const a = await createOrder(db, owner, { idempotencyKey: k(), channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 1 }] }, { source: "pos" });
    expect(await onHand(db, owner.businessId, f.chicken.id)).toBe(start - 220);
    await expect(transitionOrder(db, owner, a.id, "cancelled")).rejects.toThrow(/reason/);
    await transitionOrder(db, owner, a.id, "cancelled", { reason: "Customer left" });
    expect(await onHand(db, owner.businessId, f.chicken.id)).toBe(start);

    const b = await createOrder(db, owner, { idempotencyKey: k(), channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 1 }] }, { source: "pos" });
    await transitionOrder(db, owner, b.id, "preparing");
    await transitionOrder(db, owner, b.id, "cancelled", { reason: "Dropped on floor" });
    expect(await onHand(db, owner.businessId, f.chicken.id)).toBe(start - 220);
    await expect(transitionOrder(db, owner, b.id, "completed")).rejects.toThrow(/Can't move/);
  });

  it("closes the cash drawer with a derived expected amount", async () => {
    const [session] = await db.select().from(s.cashSessions).where(eq(s.cashSessions.status, "open"));
    const summary = await cashSummary(db, session.id);
    expect(summary.expectedPaise).toBe(50000 + 15000);
    const closed = await closeCashSession(db, owner, { sessionId: session.id, countedCashPaise: 64000 });
    expect(closed.variancePaise).toBe(-1000);
  });
});
