import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import type { Db } from "@/server/db/create";
import type { UserActor } from "@/server/actor";
import { freshDb, setupBusiness } from "../helpers/db";
import { menuFixture } from "../helpers/fixtures";
import { confirmManualPublication, createPriceBatch, decideBatch, pricingMatrix, publishBatch, removeOverride, saveRule, submitBatch } from "@/server/services/pricing";
import { createOrder } from "@/server/services/orders/create";
import { saveProduct } from "@/server/services/catalog";
import { loadPermissions } from "@/server/auth/sessions";

let db: Db;
let owner: UserActor;
let f: Awaited<ReturnType<typeof menuFixture>>;

beforeAll(async () => {
  db = await freshDb();
  owner = (await setupBusiness(db)).owner;
  f = await menuFixture(db, owner);
  await db.update(s.salesChannels).set({ isActive: true, commissionBps: 2500, taxOnCommissionBps: 1800 }).where(eq(s.salesChannels.id, f.swiggy.id));
});

describe("channel pricing workflow", () => {
  it("keeps independent prices per channel and needs approval for big changes", async () => {
    const managerRole = (await db.select().from(s.roles).where(eq(s.roles.name, "Manager")))[0];
    const [u] = await db.insert(s.users).values({ businessId: owner.businessId, email: "mgr@example.test", name: "Manager" }).returning();
    await db.insert(s.userRoles).values({ userId: u.id, roleId: managerRole.id });
    const manager: UserActor = { ...owner, userId: u.id, isOwner: false, name: "Manager", permissions: await loadPermissions(db, u.id, false) };

    const batch = await createPriceBatch(db, manager, {
      name: "Marketplace uplift",
      items: [
        { channelId: f.swiggy.id, itemType: "variant", itemId: f.variant.id, newPricePaise: 19000 },
        { channelId: f.kiosk.id, itemType: "variant", itemId: f.variant.id, newPricePaise: 15000 },
      ],
    });
    expect(batch.requiresApproval).toBe(true); // 150 → 190 is +26.7% (≥ 20% threshold)
    await submitBatch(db, manager, batch.id);
    await expect(publishBatch(db, manager, batch.id)).rejects.toThrow(/waiting for approval/);
    await expect(decideBatch(db, manager, batch.id, true)).rejects.toThrow(/approval permission/);
    await decideBatch(db, owner, batch.id, true);

    const placedBefore = await createOrder(db, owner, { idempotencyKey: "before-publish-1", channelId: f.swiggy.id, items: [{ variantId: f.variant.id, quantity: 1 }], externalOrderId: "SW-1" }, { source: "pos" });
    expect(placedBefore.totalPaise).toBe(15000);

    const res = await publishBatch(db, manager, batch.id);
    // Unchanged kiosk price is skipped; Swiggy needs manual portal update.
    expect(res).toEqual({ published: 0, manualActionRequired: 1 });
    const items = await db.select().from(s.priceChangeItems).where(eq(s.priceChangeItems.batchId, batch.id));
    expect(items).toHaveLength(1);
    expect(items[0].status).toBe("manual_action_required");

    // Applied in this system for Swiggy; POS channel untouched.
    const { rows } = await pricingMatrix(db, owner.businessId);
    const row = rows.find((r) => r.variantId === f.variant.id)!;
    expect(row.cells.find((c) => c.channelId === f.swiggy.id)!.pricePaise).toBe(19000);
    expect(row.cells.find((c) => c.channelId === f.pos.id)!.pricePaise).toBe(15000);

    // Base price change does not overwrite the explicit Swiggy price.
    await saveProduct(db, owner, { id: f.product.id, name: "Peri Peri Chicken Thighs", categoryId: f.cat.id, variants: [{ id: f.variant.id, name: "Regular", basePricePaise: 16000, isDefault: true }], modifierGroupIds: [f.group.id] });
    const after = (await pricingMatrix(db, owner.businessId)).rows.find((r) => r.variantId === f.variant.id)!;
    expect(after.cells.find((c) => c.channelId === f.swiggy.id)!.pricePaise).toBe(19000);
    expect(after.cells.find((c) => c.channelId === f.pos.id)!.pricePaise).toBe(16000);

    // The order placed before publishing kept its price.
    const [o] = await db.select().from(s.orders).where(eq(s.orders.id, placedBefore.id));
    expect(o.totalPaise).toBe(15000);
    expect(o.estimatedCommissionPaise).toBeGreaterThan(0);

    await confirmManualPublication(db, owner, items[0].id, "Updated in Swiggy partner app");
    const [b] = await db.select().from(s.priceChangeBatches).where(eq(s.priceChangeBatches.id, batch.id));
    expect(b.status).toBe("published");
    const [it] = await db.select().from(s.priceChangeItems).where(eq(s.priceChangeItems.id, items[0].id));
    expect(it.status).toBe("manually_confirmed");

    const overrideId = after.cells.find((c) => c.channelId === f.swiggy.id)!.overrideId!;
    await removeOverride(db, owner, overrideId);
    const reverted = (await pricingMatrix(db, owner.businessId)).rows.find((r) => r.variantId === f.variant.id)!;
    expect(reverted.cells.find((c) => c.channelId === f.swiggy.id)!.source).toBe("base");
  });

  it("validates rules and reports conflicts", async () => {
    await expect(saveRule(db, owner, { name: "Bad", scope: "product", adjustment: "percent_markup", value: 1000, rounding: "none" })).rejects.toThrow();
    const a = await saveRule(db, owner, { name: "Zomato +20%", channelId: f.kiosk.id, scope: "all", adjustment: "percent_markup", value: 2000, rounding: "end_9" });
    expect(a.conflicts).toEqual([]);
    const b = await saveRule(db, owner, { name: "Zomato +10%", channelId: f.kiosk.id, scope: "all", adjustment: "percent_markup", value: 1000, rounding: "none" });
    expect(b.conflicts).toEqual(["Zomato +20%"]);
  });
});
