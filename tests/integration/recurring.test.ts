import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import type { Db } from "@/server/db/create";
import type { UserActor } from "@/server/actor";
import { freshDb, setupBusiness } from "../helpers/db";
import { generateDueRecurringExpenses, nextOccurrence, saveRecurringExpense } from "@/server/services/recurring";
import { enqueueJob, runDueJobs } from "@/server/jobs/runner";

let db: Db;
let owner: UserActor;

beforeAll(async () => {
  db = await freshDb();
  owner = (await setupBusiness(db)).owner;
});

describe("recurring expenses", () => {
  it("handles month ends", () => {
    expect(nextOccurrence("2026-01-31", "monthly")).toBe("2026-02-28");
    expect(nextOccurrence("2026-02-28", "monthly")).toBe("2026-03-28");
    expect(nextOccurrence("2026-11-30", "quarterly")).toBe("2027-02-28");
    expect(nextOccurrence("2026-10-15", "weekly")).toBe("2026-10-22");
  });

  it("catches up missed periods once, as submitted expenses", async () => {
    const [cat] = await db.select().from(s.expenseCategories).where(eq(s.expenseCategories.name, "Rent & parking"));
    const r = await saveRecurringExpense(db, owner, { categoryId: cat.id, description: "Parking permit", amountPaise: 150000, frequency: "monthly", nextDueOn: "2026-07-10" });
    expect(await generateDueRecurringExpenses(db, owner.businessId, "2026-10-15")).toBe(4); // Jul, Aug, Sep, Oct
    expect(await generateDueRecurringExpenses(db, owner.businessId, "2026-10-15")).toBe(0);
    const rows = await db.select().from(s.expenses).where(eq(s.expenses.recurringId, r.id));
    expect(rows.every((e) => e.status === "submitted")).toBe(true);
    const [after] = await db.select().from(s.recurringExpenses).where(eq(s.recurringExpenses.id, r.id));
    expect(after.nextDueOn).toBe("2026-11-10");
  });

  it("unknown job types fail instead of reporting success", async () => {
    await enqueueJob(db, { businessId: owner.businessId, type: "does_not_exist", dedupeKey: "unknown-1" });
    const res = await runDueJobs(db);
    expect(res.jobs.find((j) => j.type === "does_not_exist")?.status).toBe("failed");
  });
});
