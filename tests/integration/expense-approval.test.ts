import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { freshDb, setupBusiness } from "../helpers/db";
import type { Db } from "@/server/db/create";
import type { UserActor } from "@/server/actor";
import { saveExpense, saveExpenseCategory } from "@/server/services/finance";

let db: Db;
let owner: UserActor;
let clerk: UserActor;
let categoryId: string;
const statusOf = async (id: string) => (await db.select().from(s.expenses).where(eq(s.expenses.id, id)))[0];

beforeAll(async () => {
  db = await freshDb();
  owner = (await setupBusiness(db)).owner;
  // Same user row (FKs), but acting without owner rights or expenses.approve.
  clerk = { ...owner, isOwner: false, permissions: new Set(["expenses.manage"]) };
  categoryId = (await saveExpenseCategory(db, owner, { name: "GF08 test fuel" })).id;
});

describe("GF-08: expense approval", () => {
  const base = () => ({ categoryId, expenseDate: "2026-02-01", description: "Diesel", amountPaise: 50000 });

  it("expenses from users without expenses.approve start as submitted", async () => {
    const { id } = await saveExpense(db, clerk, base());
    expect((await statusOf(id)).status).toBe("submitted");
  });

  it("editing an approved expense without expenses.approve sends it back for approval", async () => {
    const { id } = await saveExpense(db, owner, base());
    expect((await statusOf(id)).status).toBe("approved");
    await saveExpense(db, clerk, { ...base(), id, amountPaise: 999999 });
    const row = await statusOf(id);
    expect(row.status).toBe("submitted");
    expect(row.approvedBy).toBeNull();
  });

  it("cannot edit another business's expense or use its category", async () => {
    const [biz] = await db.insert(s.businesses).values({ name: "Other Truck Co" }).returning();
    const other: UserActor = { ...owner, businessId: biz.id };
    const otherCat = (await saveExpenseCategory(db, other, { name: "GF08 test rent" })).id;
    const { id } = await saveExpense(db, other, { ...base(), categoryId: otherCat });
    await expect(saveExpense(db, owner, { ...base(), id })).rejects.toThrow(/not found/);
    await expect(saveExpense(db, owner, { ...base(), categoryId: otherCat })).rejects.toThrow(/not found/);
    expect((await statusOf(id)).amountPaise).toBe(50000);
  });
});
