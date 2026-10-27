"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { and, eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { action } from "@/server/actions/safe-action";
import { audit } from "@/server/audit";
import { notFound } from "@/server/errors";
import { getSettings } from "@/server/services/business";
import { generateDueRecurringExpenses, RecurringExpenseInput, saveRecurringExpense } from "@/server/services/recurring";
import { businessDay } from "@/lib/time";
import {
  decideExpense,
  ExpenseCategoryInput,
  ExpenseInput,
  saveExpense,
  saveExpenseCategory,
} from "@/server/services/finance";

export const saveExpenseAction = action(
  { schema: ExpenseInput, permission: "expenses.manage" },
  async (i, actor) => saveExpense(db, actor, i),
);

export const decideExpenseAction = action(
  {
    schema: z.object({
      expenseId: z.uuid(),
      approve: z.boolean(),
    }),
    permission: "expenses.approve",
  },
  async (i, actor) => decideExpense(db, actor, i.expenseId, i.approve),
);

export const bulkDecideExpensesAction = action(
  { schema: z.object({ expenseIds: z.array(z.uuid()).min(1).max(500), approve: z.boolean() }), permission: "expenses.approve" },
  async (i, actor) => {
    // ponytail: one transaction per expense, reusing the single-expense rules; fine at a few hundred.
    for (const id of i.expenseIds) await decideExpense(db, actor, id, i.approve);
    return i.expenseIds.length;
  },
);

export const saveExpenseCategoryAction = action(
  { schema: ExpenseCategoryInput, permission: "expenses.manage" },
  async (i, actor) => saveExpenseCategory(db, actor, i),
);

export const saveRecurringAction = action(
  { schema: RecurringExpenseInput, permission: "expenses.manage" },
  async (i, actor) => {
    const r = await saveRecurringExpense(db, actor, i);
    return { id: r.id };
  },
);

/** Generate any due recurring expenses now (also runs daily via /api/jobs/run). */
export const runRecurringNowAction = action({ schema: z.object({}), permission: "expenses.manage" }, async (_i, actor) => {
  const settings = await getSettings(db, actor.businessId);
  return { created: await generateDueRecurringExpenses(db, actor.businessId, businessDay(new Date(), settings.timezone)) };
});

export const markReimbursedAction = action({ schema: z.object({ expenseId: z.uuid() }), permission: "expenses.approve" }, async (i, actor) => {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(s.expenses)
      .set({ reimbursedAt: new Date(), paymentStatus: "paid" })
      .where(and(eq(s.expenses.id, i.expenseId), eq(s.expenses.businessId, actor.businessId), eq(s.expenses.isReimbursable, true)))
      .returning();
    if (!row) throw notFound("Reimbursable expense");
    await audit(tx, actor, { action: "expense.reimbursed", entityType: "expense", entityId: row.id, summary: `${row.description} ₹${(row.amountPaise / 100).toFixed(2)}` });
  });
  return null;
});
