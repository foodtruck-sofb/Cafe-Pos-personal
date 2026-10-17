"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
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

export const saveExpenseCategoryAction = action(
  { schema: ExpenseCategoryInput, permission: "expenses.manage" },
  async (i, actor) => saveExpenseCategory(db, actor, i),
);
