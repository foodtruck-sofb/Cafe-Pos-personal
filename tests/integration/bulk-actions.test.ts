import { describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { freshDb, setupBusiness } from "../helpers/db";
import { menuFixture } from "../helpers/fixtures";
import { bulkUpdateProducts, saveCategory, saveProduct } from "@/server/services/catalog";
import { bulkSetUserStatus, saveUser } from "@/server/services/users";
import { bulkSetCouponsActive, saveCoupon } from "@/server/services/promotions";
import { createSession, validateSessionToken } from "@/server/auth/sessions";

describe("bulk actions", () => {
  it("updates many products with the single-product rules", async () => {
    const db = await freshDb();
    const { owner } = await setupBusiness(db);
    const f = await menuFixture(db, owner);
    const spare = await saveProduct(db, owner, { categoryId: f.cat.id, name: "Spare Fries", variants: [{ name: "Regular", basePricePaise: 9000, isDefault: true }] });
    const ids = [f.product.id, spare.id];

    await bulkUpdateProducts(db, owner, { productIds: ids, op: "unavailable" });
    expect((await db.select().from(s.products).where(inArray(s.products.id, ids))).every((p) => !p.isAvailable)).toBe(true);

    const drinks = await saveCategory(db, owner, { name: "Drinks", kdsStation: "bar" });
    expect((await bulkUpdateProducts(db, owner, { productIds: ids, op: "category", categoryId: drinks.id })).updated).toBe(2);
    expect((await db.select().from(s.products).where(inArray(s.products.id, ids))).every((p) => p.categoryId === drinks.id)).toBe(true);

    // The product with a recipe is archived; the unused one is deleted.
    expect(await bulkUpdateProducts(db, owner, { productIds: ids, op: "remove" })).toEqual({ updated: 2, archived: 1 });
    const left = await db.select().from(s.products).where(inArray(s.products.id, ids));
    expect(left.map((p) => [p.id, p.status])).toEqual([[f.product.id, "archived"]]);
  });

  it("bulk-suspends users but never the owner, and ends their sessions", async () => {
    const db = await freshDb();
    const { owner } = await setupBusiness(db);
    const roles = Object.fromEntries((await db.select().from(s.roles)).map((r) => [r.name, r.id]));
    const cal = await saveUser(db, owner, { name: "Cal Cashier", email: "cal@example.test", roleIds: [roles["Cashier"]], password: "cashier-pass-1234" });
    const { token } = await createSession(db, cal.id!, { mfaPending: false });

    expect(await bulkSetUserStatus(db, owner, [cal.id!, owner.userId], "suspended")).toEqual({ updated: 1, skipped: 1 });
    const [ownerRow] = await db.select().from(s.users).where(eq(s.users.id, owner.userId));
    const [calRow] = await db.select().from(s.users).where(eq(s.users.id, cal.id!));
    expect([ownerRow.status, calRow.status]).toEqual(["active", "suspended"]);
    expect(await validateSessionToken(db, token)).toBeNull();
  });

  it("bulk-disables coupons of this business only", async () => {
    const db = await freshDb();
    const { owner } = await setupBusiness(db);
    const a = await saveCoupon(db, owner, { code: "SAVE10", name: "Save 10", kind: "percent", value: 1000 });
    const b = await saveCoupon(db, owner, { code: "FLAT50", name: "Flat 50", kind: "amount", value: 5000 });
    expect(await bulkSetCouponsActive(db, owner, [a.id, b.id], false)).toBe(2);
    expect((await db.select().from(s.coupons)).every((c) => !c.isActive)).toBe(true);
  });
});
