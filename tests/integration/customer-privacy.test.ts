import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { freshDb, setupBusiness } from "../helpers/db";
import { menuFixture } from "../helpers/fixtures";
import { createOrder } from "@/server/services/orders/create";
import { anonymizeCustomer, bulkUnsubscribeCustomers, unsubscribeCustomer, upsertCustomerByPhone } from "@/server/services/customers";

describe("customer privacy", () => {
  it("unsubscribes and anonymises without losing sales records", async () => {
    const db = await freshDb();
    const { owner } = await setupBusiness(db);
    const f = await menuFixture(db, owner);
    const o = await createOrder(db, owner, { idempotencyKey: "privacy-order-1", channelId: f.pos.id, items: [{ variantId: f.variant.id, quantity: 1 }], customer: { name: "Priya", phone: "9876543210", marketingConsent: true } }, { source: "pos" });
    const [c] = await db.select().from(s.customers).where(eq(s.customers.phone, "9876543210"));
    expect(c.marketingConsent).toBe(true);

    await unsubscribeCustomer(db, owner, c.id);
    expect((await db.select().from(s.customers).where(eq(s.customers.id, c.id)))[0].marketingConsent).toBe(false);

    await expect(anonymizeCustomer(db, owner, c.id, "")).rejects.toThrow(/why/);
    await anonymizeCustomer(db, owner, c.id, "Customer request 2026-10-19");
    const [after] = await db.select().from(s.customers).where(eq(s.customers.id, c.id));
    expect(after).toMatchObject({ name: null, phone: null, email: null });
    expect(after.anonymizedAt).not.toBeNull();
    const [order] = await db.select().from(s.orders).where(eq(s.orders.id, o.id));
    expect(order).toMatchObject({ customerName: null, customerPhone: null, totalPaise: o.totalPaise });
    const logs = await db.select().from(s.auditLogs).where(eq(s.auditLogs.action, "customer.anonymized"));
    expect(JSON.stringify(logs)).not.toContain("9876543210");
  });

  it("bulk-unsubscribes only opted-in customers of this business", async () => {
    const db = await freshDb();
    const { owner } = await setupBusiness(db);
    const [other] = await db.insert(s.businesses).values({ name: "Other Cafe" }).returning();
    const a = await upsertCustomerByPhone(db, owner.businessId, { phone: "9000000001", marketingConsent: true, consentSource: "pos" });
    const b = await upsertCustomerByPhone(db, owner.businessId, { phone: "9000000002", marketingConsent: false, consentSource: "pos" });
    const foreign = await upsertCustomerByPhone(db, other.id, { phone: "9000000003", marketingConsent: true, consentSource: "pos" });

    expect(await bulkUnsubscribeCustomers(db, owner, [a, b, foreign])).toBe(1);
    const rows = await db.select().from(s.customers);
    expect(rows.find((r) => r.id === a)?.marketingConsent).toBe(false);
    expect(rows.find((r) => r.id === foreign)?.marketingConsent).toBe(true);
  });
});
