import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { freshDb, setupBusiness } from "../helpers/db";
import type { Db } from "@/server/db/create";
import type { DeviceActor, UserActor } from "@/server/actor";
import type { Permission } from "@/server/auth/permissions";
import { listAvailability, setProductAvailability } from "@/server/services/catalog";

let db: Db;
let owner: UserActor;
let productId: string;
const user = (permissions: Permission[]): UserActor => ({ ...owner, isOwner: false, permissions: new Set(permissions) });
const device = (deviceType: DeviceActor["deviceType"]): DeviceActor => ({ kind: "device", deviceId: owner.userId, businessId: owner.businessId, name: "Screen", deviceType });

beforeAll(async () => {
  db = await freshDb();
  owner = (await setupBusiness(db, { importMenu: true })).owner;
  productId = (await listAvailability(db, owner.businessId))[0].id;
});

describe("kitchen sold-out toggles", () => {
  it("kitchen staff and paired kitchen displays can switch items off and on", async () => {
    await setProductAvailability(db, user(["kitchen.operate"]), productId, false, "Sold out");
    expect((await listAvailability(db, owner.businessId)).find((i) => i.id === productId)).toMatchObject({ isAvailable: false, unavailableReason: "Sold out" });
    await setProductAvailability(db, device("kds"), productId, true);
    const [p] = await db.select().from(s.products).where(eq(s.products.id, productId));
    expect(p).toMatchObject({ isAvailable: true, unavailableReason: null });
  });

  it("cashiers and non-kitchen devices cannot", async () => {
    await expect(setProductAvailability(db, user(["pos.operate"]), productId, false)).rejects.toThrow(/permission/);
    await expect(setProductAvailability(db, device("pos"), productId, false)).rejects.toThrow(/permission/);
  });

  it("lists only active items of this business", async () => {
    await db.update(s.products).set({ status: "archived" }).where(eq(s.products.id, productId));
    expect((await listAvailability(db, owner.businessId)).some((i) => i.id === productId)).toBe(false);
  });
});
