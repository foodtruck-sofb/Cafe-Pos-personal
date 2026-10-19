import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import type { Db } from "@/server/db/create";
import type { UserActor } from "@/server/actor";
import { freshDb, setupBusiness } from "../helpers/db";
import { menuFixture, onHand } from "../helpers/fixtures";
import { createPurchaseOrder, createPurchaseReturn, receiveGoods, saveSupplier, transitionPOStatus } from "@/server/services/purchasing";
import { loadPermissions } from "@/server/auth/sessions";

let db: Db;
let owner: UserActor;
let f: Awaited<ReturnType<typeof menuFixture>>;

beforeAll(async () => {
  db = await freshDb();
  owner = (await setupBusiness(db)).owner;
  f = await menuFixture(db, owner);
});

describe("purchasing", () => {
  it("guards PO status, updates avg cost, opens expiry lots, tracks supplier prices, and handles returns", async () => {
    const supplier = await saveSupplier(db, owner, { name: "Fresh Meats" });
    const supplierId = (supplier as { id: string }).id;
    const other = (await saveSupplier(db, owner, { name: "Other Co" })) as { id: string };
    const po = (await createPurchaseOrder(db, owner, {
      supplierId,
      deliveryLocationId: f.locationId,
      lines: [{ ingredientId: f.chicken.id, purchaseUnit: "kg", unitFactor: 1000, quantityOrdered: 2, unitPricePaise: 40000 }],
    } as never)) as { id: string };
    const [line] = await db.select().from(s.purchaseOrderLines).where(eq(s.purchaseOrderLines.purchaseOrderId, po.id));
    const delivery = { supplierId, purchaseOrderId: po.id, locationId: f.locationId, lines: [{ purchaseOrderLineId: line.id, ingredientId: f.chicken.id, purchaseUnit: "kg", unitFactor: 1000, quantity: 2, unitPricePaise: 40000, expiresOn: "2030-01-05" }] };

    // Draft POs can't be received; a manager without approval rights can't approve.
    await expect(receiveGoods(db, owner, delivery)).rejects.toThrow(/Can't receive against a draft/);
    const [mgrRole] = await db.select().from(s.roles).where(eq(s.roles.name, "Inventory manager"));
    const [u] = await db.insert(s.users).values({ businessId: owner.businessId, email: "inv@example.test", name: "Inv" }).returning();
    await db.insert(s.userRoles).values({ userId: u.id, roleId: mgrRole.id });
    const inv: UserActor = { ...owner, userId: u.id, isOwner: false, permissions: await loadPermissions(db, u.id, false) };
    await expect(transitionPOStatus(db, inv, po.id, "approved")).rejects.toThrow(/approval permission/);
    await transitionPOStatus(db, owner, po.id, "approved");
    await expect(receiveGoods(db, owner, { ...delivery, supplierId: other.id })).rejects.toThrow(/different supplier/);

    const before = await onHand(db, owner.businessId, f.chicken.id);
    await receiveGoods(db, owner, delivery);
    expect(await onHand(db, owner.businessId, f.chicken.id)).toBe(before + 2000);
    const [ing] = await db.select().from(s.ingredients).where(eq(s.ingredients.id, f.chicken.id));
    // Weighted average of existing stock at 30 p/g and 2000 g at 40 p/g.
    expect(ing.avgCostPaise).toBeCloseTo((before * 30 + 2000 * 40) / (before + 2000), 3);
    const lots = await db.select().from(s.stockLots).where(eq(s.stockLots.ingredientId, f.chicken.id));
    expect(lots.some((l) => l.expiresOn === "2030-01-05")).toBe(true);
    const [poRow] = await db.select().from(s.purchaseOrders).where(eq(s.purchaseOrders.id, po.id));
    expect(poRow.status).toBe("received");
    const items = await db.select().from(s.supplierItems).where(eq(s.supplierItems.supplierId, supplierId));
    expect(items[0].pricePaise).toBe(40000);

    await expect(transitionPOStatus(db, owner, po.id, "approved")).rejects.toThrow(/can't become/);

    const ret = await createPurchaseReturn(db, owner, { supplierId, locationId: f.locationId, ingredientId: f.chicken.id, quantity: 500, creditPaise: 20000, reason: "Off smell", requestKey: "return-key-1" });
    expect(ret.duplicate).toBe(false);
    const again = await createPurchaseReturn(db, owner, { supplierId, locationId: f.locationId, ingredientId: f.chicken.id, quantity: 500, creditPaise: 20000, reason: "Off smell", requestKey: "return-key-1" });
    expect(again.duplicate).toBe(true);
    expect(await onHand(db, owner.businessId, f.chicken.id)).toBe(before + 1500);
  });
});
