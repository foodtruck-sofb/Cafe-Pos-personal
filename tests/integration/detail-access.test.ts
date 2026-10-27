import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { freshDb, setupBusiness } from "../helpers/db";
import type { Db } from "@/server/db/create";
import type { UserActor } from "@/server/actor";
import type { Permission } from "@/server/auth/permissions";
import * as s from "@/server/db/schema";
import { getCustomerForActor } from "@/server/services/customers";
import { getChecklistRunForActor } from "@/server/services/checklists";

let db: Db;
let owner: UserActor;
let customerId: string;
const staff = (permissions: Permission[]): UserActor => ({ ...owner, userId: randomUUID(), isOwner: false, permissions: new Set(permissions) });

beforeAll(async () => {
  db = await freshDb();
  owner = (await setupBusiness(db)).owner;
  const [c] = await db.insert(s.customers).values({ businessId: owner.businessId, name: "Private Person", phone: "9000000001" }).returning();
  customerId = c.id;
});

describe("GF-05: detail lookups check permissions", () => {
  it("customer profile requires customers.view", async () => {
    await expect(getCustomerForActor(db, staff(["pos.operate"]), customerId)).rejects.toThrow(/permission/);
    const viewer = await getCustomerForActor(db, staff(["customers.view"]), customerId);
    expect(viewer?.name).toBe("Private Person");
  });

  it("checklist run detail requires checklists.operate or checklists.manage", async () => {
    await expect(getChecklistRunForActor(db, staff(["pos.operate"]), randomUUID())).rejects.toThrow(/permission/);
    await expect(getChecklistRunForActor(db, staff(["checklists.operate"]), randomUUID())).resolves.toBeNull();
    await expect(getChecklistRunForActor(db, staff(["checklists.manage"]), randomUUID())).resolves.toBeNull();
  });
});
