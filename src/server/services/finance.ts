import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { actorUserId, assertCan, can, type Actor } from "../actor";
import { audit } from "../audit";
import { notFound } from "../errors";

/* ---------------- Expense Categories ---------------- */

export const ExpenseCategoryInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2).max(60),
  classification: z.enum(["operating", "inventory_purchase", "labor", "platform_fee"]).default("operating"),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

export async function listExpenseCategories(db: DbOrTx, businessId: string) {
  return db
    .select()
    .from(s.expenseCategories)
    .where(eq(s.expenseCategories.businessId, businessId))
    .orderBy(asc(s.expenseCategories.sortOrder), asc(s.expenseCategories.name));
}

export async function saveExpenseCategory(db: Db, actor: Actor, raw: z.input<typeof ExpenseCategoryInput>) {
  assertCan(actor, "expenses.manage");
  const input = ExpenseCategoryInput.parse(raw);
  return db.transaction(async (tx) => {
    let id = input.id;
    if (id) {
      const updated = await tx
        .update(s.expenseCategories)
        .set(input)
        .where(and(eq(s.expenseCategories.id, id), eq(s.expenseCategories.businessId, actor.businessId)))
        .returning({ id: s.expenseCategories.id });
      if (!updated.length) throw notFound("Expense category");
    } else {
      const [row] = await tx.insert(s.expenseCategories).values({ ...input, businessId: actor.businessId }).returning({ id: s.expenseCategories.id });
      id = row.id;
    }
    await audit(tx, actor, { action: "expense_category.saved", entityType: "expense_category", entityId: id, summary: input.name });
    return { id };
  });
}

/* ---------------- Expenses ---------------- */

export const ExpenseInput = z.object({
  id: z.uuid().optional(),
  categoryId: z.uuid(),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD required"),
  description: z.string().trim().min(2).max(200),
  vendor: z.string().trim().max(100).nullish(),
  amountPaise: z.number().int().min(1).max(10_000_000_00),
  taxPaise: z.number().int().min(0).default(0),
  paymentMethod: z.string().trim().max(40).nullish(),
  paymentStatus: z.enum(["unpaid", "paid"]).default("paid"),
  truckId: z.uuid().nullish(),
  locationId: z.uuid().nullish(),
  isReimbursable: z.boolean().default(false),
  notes: z.string().trim().max(500).nullish(),
});

export async function listExpenses(
  db: DbOrTx,
  businessId: string,
  filter?: { from?: string; to?: string; categoryId?: string; status?: string },
) {
  return db
    .select({
      id: s.expenses.id,
      expenseDate: s.expenses.expenseDate,
      description: s.expenses.description,
      vendor: s.expenses.vendor,
      amountPaise: s.expenses.amountPaise,
      taxPaise: s.expenses.taxPaise,
      paymentMethod: s.expenses.paymentMethod,
      paymentStatus: s.expenses.paymentStatus,
      status: s.expenses.status,
      isReimbursable: s.expenses.isReimbursable,
      reimbursedAt: s.expenses.reimbursedAt,
      categoryId: s.expenses.categoryId,
      categoryName: s.expenseCategories.name,
      categoryClassification: s.expenseCategories.classification,
      locationId: s.expenses.locationId,
      locationName: s.locations.name,
      submittedByName: s.users.name,
      createdAt: s.expenses.createdAt,
    })
    .from(s.expenses)
    .innerJoin(s.expenseCategories, eq(s.expenseCategories.id, s.expenses.categoryId))
    .leftJoin(s.locations, eq(s.locations.id, s.expenses.locationId))
    .leftJoin(s.users, eq(s.users.id, s.expenses.submittedBy))
    .where(
      and(
        eq(s.expenses.businessId, businessId),
        filter?.from ? sql`${s.expenses.expenseDate} >= ${filter.from}` : undefined,
        filter?.to ? sql`${s.expenses.expenseDate} <= ${filter.to}` : undefined,
        filter?.categoryId ? eq(s.expenses.categoryId, filter.categoryId) : undefined,
        filter?.status ? eq(s.expenses.status, filter.status as "submitted" | "approved" | "rejected") : undefined,
      ),
    )
    .orderBy(desc(s.expenses.expenseDate), desc(s.expenses.createdAt));
}

export async function saveExpense(db: Db, actor: Actor, raw: z.input<typeof ExpenseInput>) {
  assertCan(actor, "expenses.manage");
  const input = ExpenseInput.parse(raw);

  return db.transaction(async (tx) => {
    const [category] = await tx
      .select({ id: s.expenseCategories.id })
      .from(s.expenseCategories)
      .where(and(eq(s.expenseCategories.id, input.categoryId), eq(s.expenseCategories.businessId, actor.businessId)));
    if (!category) throw notFound("Expense category");

    const values = {
      categoryId: input.categoryId,
      expenseDate: input.expenseDate,
      description: input.description,
      vendor: input.vendor ?? null,
      amountPaise: input.amountPaise,
      taxPaise: input.taxPaise,
      paymentMethod: input.paymentMethod ?? null,
      paymentStatus: input.paymentStatus,
      truckId: input.truckId ?? null,
      locationId: input.locationId ?? null,
      isReimbursable: input.isReimbursable,
    };

    // Only approvers may self-approve; anyone else's new or edited expense goes back for approval.
    const approval = can(actor, "expenses.approve")
      ? ({ status: "approved", approvedBy: actorUserId(actor) } as const)
      : ({ status: "submitted", approvedBy: null } as const);

    let id = input.id;
    if (id) {
      const updated = await tx
        .update(s.expenses)
        .set({ ...values, ...approval })
        .where(and(eq(s.expenses.id, id), eq(s.expenses.businessId, actor.businessId)))
        .returning({ id: s.expenses.id });
      if (!updated.length) throw notFound("Expense");
      await audit(tx, actor, { action: "expense.updated", entityType: "expense", entityId: id, summary: input.description });
    } else {
      const [row] = await tx
        .insert(s.expenses)
        .values({
          ...values,
          ...approval,
          businessId: actor.businessId,
          submittedBy: actorUserId(actor),
        })
        .returning({ id: s.expenses.id });
      id = row.id;
      await audit(tx, actor, { action: "expense.created", entityType: "expense", entityId: id, summary: `${input.description} (₹${input.amountPaise / 100})` });
    }
    return { id };
  });
}

export async function decideExpense(db: Db, actor: Actor, expenseId: string, approve: boolean) {
  assertCan(actor, "expenses.approve");
  return db.transaction(async (tx) => {
    const [exp] = await tx.select().from(s.expenses).where(and(eq(s.expenses.id, expenseId), eq(s.expenses.businessId, actor.businessId))).for("update");
    if (!exp) throw notFound("Expense");

    const status = approve ? "approved" : "rejected";
    await tx.update(s.expenses).set({ status, approvedBy: actorUserId(actor) }).where(eq(s.expenses.id, expenseId));
    await audit(tx, actor, { action: `expense.${status}`, entityType: "expense", entityId: expenseId, summary: exp.description });
    return { status };
  });
}

/* ---------------- Settlements & Reconciliation ---------------- */

export const SettlementLineInput = z.object({
  externalOrderId: z.string().trim().nullish(),
  orderId: z.uuid().nullish(),
  grossPaise: z.number().int().default(0),
  commissionPaise: z.number().int().default(0),
  feesPaise: z.number().int().default(0),
  netPaise: z.number().int().default(0),
  status: z.enum(["matched", "unmatched", "mismatch"]).default("unmatched"),
  detail: z.string().trim().max(300).nullish(),
});

export const CreateSettlementInput = z.object({
  channelId: z.uuid().nullish(),
  provider: z.string().trim().min(2).max(40),
  reference: z.string().trim().min(2).max(80),
  periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD required"),
  periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD required"),
  payoutDate: z.string().nullish(),
  grossSalesPaise: z.number().int().min(0).default(0),
  commissionPaise: z.number().int().min(0).default(0),
  taxOnFeesPaise: z.number().int().min(0).default(0),
  otherDeductionsPaise: z.number().int().default(0),
  adjustmentsPaise: z.number().int().default(0),
  netPayoutPaise: z.number().int(),
  notes: z.string().trim().max(500).nullish(),
  lines: z.array(SettlementLineInput).default([]),
});

export async function listSettlements(db: DbOrTx, businessId: string) {
  return db
    .select({
      id: s.settlements.id,
      provider: s.settlements.provider,
      reference: s.settlements.reference,
      channelId: s.settlements.channelId,
      channelName: s.salesChannels.name,
      periodStart: s.settlements.periodStart,
      periodEnd: s.settlements.periodEnd,
      payoutDate: s.settlements.payoutDate,
      grossSalesPaise: s.settlements.grossSalesPaise,
      commissionPaise: s.settlements.commissionPaise,
      taxOnFeesPaise: s.settlements.taxOnFeesPaise,
      otherDeductionsPaise: s.settlements.otherDeductionsPaise,
      netPayoutPaise: s.settlements.netPayoutPaise,
      expectedNetPaise: s.settlements.expectedNetPaise,
      status: s.settlements.status,
      source: s.settlements.source,
      createdAt: s.settlements.createdAt,
    })
    .from(s.settlements)
    .leftJoin(s.salesChannels, eq(s.salesChannels.id, s.settlements.channelId))
    .where(eq(s.settlements.businessId, businessId))
    .orderBy(desc(s.settlements.periodEnd), desc(s.settlements.createdAt));
}

export async function getSettlement(db: DbOrTx, businessId: string, settlementId: string) {
  const [settlement] = await db
    .select({
      id: s.settlements.id,
      provider: s.settlements.provider,
      reference: s.settlements.reference,
      channelId: s.settlements.channelId,
      channelName: s.salesChannels.name,
      periodStart: s.settlements.periodStart,
      periodEnd: s.settlements.periodEnd,
      payoutDate: s.settlements.payoutDate,
      grossSalesPaise: s.settlements.grossSalesPaise,
      commissionPaise: s.settlements.commissionPaise,
      taxOnFeesPaise: s.settlements.taxOnFeesPaise,
      otherDeductionsPaise: s.settlements.otherDeductionsPaise,
      adjustmentsPaise: s.settlements.adjustmentsPaise,
      netPayoutPaise: s.settlements.netPayoutPaise,
      expectedNetPaise: s.settlements.expectedNetPaise,
      status: s.settlements.status,
      source: s.settlements.source,
      notes: s.settlements.notes,
      createdAt: s.settlements.createdAt,
    })
    .from(s.settlements)
    .leftJoin(s.salesChannels, eq(s.salesChannels.id, s.settlements.channelId))
    .where(and(eq(s.settlements.id, settlementId), eq(s.settlements.businessId, businessId)));

  if (!settlement) throw notFound("Settlement");

  const lines = await db
    .select({
      id: s.settlementLines.id,
      externalOrderId: s.settlementLines.externalOrderId,
      orderId: s.settlementLines.orderId,
      orderNumber: s.orders.orderNumber,
      grossPaise: s.settlementLines.grossPaise,
      commissionPaise: s.settlementLines.commissionPaise,
      feesPaise: s.settlementLines.feesPaise,
      netPaise: s.settlementLines.netPaise,
      expectedNetPaise: s.settlementLines.expectedNetPaise,
      status: s.settlementLines.status,
      detail: s.settlementLines.detail,
    })
    .from(s.settlementLines)
    .leftJoin(s.orders, eq(s.orders.id, s.settlementLines.orderId))
    .where(eq(s.settlementLines.settlementId, settlementId));

  return { settlement, lines };
}

export async function createSettlement(db: Db, actor: Actor, raw: z.input<typeof CreateSettlementInput>) {
  assertCan(actor, "settlements.manage");
  const input = CreateSettlementInput.parse(raw);

  return db.transaction(async (tx) => {
    const [settlement] = await tx
      .insert(s.settlements)
      .values({
        businessId: actor.businessId,
        channelId: input.channelId ?? null,
        provider: input.provider,
        reference: input.reference,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        payoutDate: input.payoutDate ? input.payoutDate : null,
        grossSalesPaise: input.grossSalesPaise,
        commissionPaise: input.commissionPaise,
        taxOnFeesPaise: input.taxOnFeesPaise,
        otherDeductionsPaise: input.otherDeductionsPaise,
        adjustmentsPaise: input.adjustmentsPaise,
        netPayoutPaise: input.netPayoutPaise,
        source: "manual",
        status: "imported",
        notes: input.notes ?? null,
        importedBy: actorUserId(actor),
      })
      .returning();

    if (input.lines.length) {
      await tx.insert(s.settlementLines).values(
        input.lines.map((l) => ({
          settlementId: settlement.id,
          externalOrderId: l.externalOrderId ?? null,
          orderId: l.orderId ?? null,
          grossPaise: l.grossPaise,
          commissionPaise: l.commissionPaise,
          feesPaise: l.feesPaise,
          netPaise: l.netPaise,
          status: l.status,
          detail: l.detail ?? null,
        })),
      );
    }

    await audit(tx, actor, { action: "settlement.imported", entityType: "settlement", entityId: settlement.id, summary: `${input.provider} - Ref ${input.reference} (₹${input.netPayoutPaise / 100})` });
    return { id: settlement.id };
  });
}

export async function reconcileSettlement(db: Db, actor: Actor, settlementId: string) {
  assertCan(actor, "settlements.manage");
  return db.transaction(async (tx) => {
    const [settlement] = await tx.select().from(s.settlements).where(and(eq(s.settlements.id, settlementId), eq(s.settlements.businessId, actor.businessId))).for("update");
    if (!settlement) throw notFound("Settlement");

    const lines = await tx.select().from(s.settlementLines).where(eq(s.settlementLines.settlementId, settlementId));

    let matchedCount = 0;
    let mismatchCount = 0;

    for (const line of lines) {
      if (!line.externalOrderId) continue;

      // Find order matching externalOrderId in order external reference
      const [order] = await tx
        .select({ id: s.orders.id, totalPaise: s.orders.totalPaise })
        .from(s.orders)
        .where(
          and(
            eq(s.orders.businessId, actor.businessId),
            sql`lower(${s.orders.externalOrderId}) = lower(${line.externalOrderId})`,
          ),
        );

      if (order) {
        const isMatch = Math.abs(order.totalPaise - line.grossPaise) <= 500; // within Rs 5 tolerance
        const newStatus = isMatch ? "matched" : "mismatch";
        if (isMatch) matchedCount++;
        else mismatchCount++;

        await tx
          .update(s.settlementLines)
          .set({
            orderId: order.id,
            expectedNetPaise: order.totalPaise,
            status: newStatus,
            detail: isMatch ? "Automatically matched by external order ID" : `Gross discrepancy: Expected ₹${order.totalPaise / 100}, statement ₹${line.grossPaise / 100}`,
          })
          .where(eq(s.settlementLines.id, line.id));
      }
    }

    const finalStatus = mismatchCount > 0 ? "discrepancy" : matchedCount > 0 ? "reconciled" : settlement.status;
    await tx.update(s.settlements).set({ status: finalStatus }).where(eq(s.settlements.id, settlementId));

    await audit(tx, actor, { action: "settlement.reconciled", entityType: "settlement", entityId: settlementId, summary: `Matched ${matchedCount}, Discrepancies ${mismatchCount}` });
    return { status: finalStatus, matchedCount, mismatchCount };
  });
}
