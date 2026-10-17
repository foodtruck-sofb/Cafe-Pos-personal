import { and, eq, sql } from "drizzle-orm";
import type { Db, DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { actorUserId, assertCan, type Actor } from "../actor";
import { audit } from "../audit";
import { conflict, invalid, isUniqueViolation, notFound } from "../errors";
import { getSettings } from "./business";
import { raiseNotification } from "./notifications";

export type CashSummary = {
  openingFloatPaise: number;
  cashSalesPaise: number;
  cashRefundsPaise: number;
  payInsPaise: number;
  payOutsPaise: number;
  depositsPaise: number;
  withdrawalsPaise: number;
  cashExpensesPaise: number;
  supplierCashPaymentsPaise: number;
  expectedPaise: number;
};

/**
 * Expected drawer cash = opening float + cash sales − cash refunds + pay-ins − pay-outs
 *   − bank deposits + cash added − cash expenses − supplier cash payments.
 * Derived from ledgers; never typed in.
 */
export async function cashSummary(db: DbOrTx, sessionId: string): Promise<CashSummary> {
  const [session] = await db.select().from(s.cashSessions).where(eq(s.cashSessions.id, sessionId));
  if (!session) throw notFound("Cash session");
  const [pay] = await db
    .select({ v: sql<string>`coalesce(sum(${s.payments.amountPaise}),0)` })
    .from(s.payments)
    .where(and(eq(s.payments.cashSessionId, sessionId), eq(s.payments.method, "cash"), eq(s.payments.status, "succeeded")));
  const [ref] = await db
    .select({ v: sql<string>`coalesce(sum(${s.refunds.amountPaise}),0)` })
    .from(s.refunds)
    .where(and(eq(s.refunds.cashSessionId, sessionId), eq(s.refunds.method, "cash"), eq(s.refunds.status, "succeeded")));
  const moves = await db
    .select({ kind: s.cashMovements.kind, v: sql<string>`coalesce(sum(${s.cashMovements.amountPaise}),0)` })
    .from(s.cashMovements)
    .where(eq(s.cashMovements.cashSessionId, sessionId))
    .groupBy(s.cashMovements.kind);
  const [sup] = await db
    .select({ v: sql<string>`coalesce(sum(${s.supplierPayments.amountPaise}),0)` })
    .from(s.supplierPayments)
    .where(eq(s.supplierPayments.cashSessionId, sessionId));
  const m = (k: string) => Number(moves.find((x) => x.kind === k)?.v ?? 0);
  const r: Omit<CashSummary, "expectedPaise"> = {
    openingFloatPaise: session.openingFloatPaise,
    cashSalesPaise: Number(pay.v),
    cashRefundsPaise: Number(ref.v),
    payInsPaise: m("pay_in"),
    payOutsPaise: m("pay_out"),
    depositsPaise: m("deposit"),
    withdrawalsPaise: m("withdrawal"),
    cashExpensesPaise: m("expense"),
    supplierCashPaymentsPaise: Number(sup.v),
  };
  return {
    ...r,
    expectedPaise:
      r.openingFloatPaise + r.cashSalesPaise - r.cashRefundsPaise + r.payInsPaise - r.payOutsPaise - r.depositsPaise + r.withdrawalsPaise - r.cashExpensesPaise - r.supplierCashPaymentsPaise,
  };
}

export async function openCashSession(db: Db, actor: Actor, input: { openingFloatPaise: number; truckId?: string | null; notes?: string }) {
  assertCan(actor, "cash.manage");
  if (!Number.isInteger(input.openingFloatPaise) || input.openingFloatPaise < 0) throw invalid("Opening float must be zero or more.");
  const settings = await getSettings(db, actor.businessId);
  const truckId = input.truckId ?? settings.defaultTruckId;
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(s.cashSessions)
        .values({
          businessId: actor.businessId,
          truckId,
          locationId: settings.defaultLocationId,
          openingFloatPaise: input.openingFloatPaise,
          notes: input.notes,
          openedBy: actorUserId(actor)!,
        })
        .returning();
      await audit(tx, actor, { action: "cash.session_opened", entityType: "cash_session", entityId: row.id, summary: `Opened with float ₹${(input.openingFloatPaise / 100).toFixed(2)}` });
      return row;
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw conflict("A cash session is already open for this truck. Close it first.");
    throw err;
  }
}

export async function addCashMovement(
  db: Db,
  actor: Actor,
  input: { sessionId: string; kind: "pay_in" | "pay_out" | "deposit" | "withdrawal" | "expense"; amountPaise: number; reason: string; expenseId?: string },
) {
  assertCan(actor, "cash.manage");
  if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) throw invalid("Amount must be greater than zero.");
  if (input.reason.trim().length < 3) throw invalid("Give a reason.");
  return db.transaction(async (tx) => {
    const [session] = await tx
      .select()
      .from(s.cashSessions)
      .where(and(eq(s.cashSessions.id, input.sessionId), eq(s.cashSessions.businessId, actor.businessId)))
      .for("update");
    if (!session) throw notFound("Cash session");
    if (session.status !== "open") throw invalid("This cash session is closed.");
    const [row] = await tx
      .insert(s.cashMovements)
      .values({ cashSessionId: session.id, kind: input.kind, amountPaise: input.amountPaise, reason: input.reason.trim(), expenseId: input.expenseId, actorId: actorUserId(actor) })
      .returning();
    await audit(tx, actor, { action: `cash.${input.kind}`, entityType: "cash_session", entityId: session.id, summary: `${input.kind} ₹${(input.amountPaise / 100).toFixed(2)}: ${input.reason}` });
    return row;
  });
}

/** Closes a drawer with the counted amount. Large variances raise an alert and need approval. */
export async function closeCashSession(
  db: Db,
  actor: Actor,
  input: { sessionId: string; countedCashPaise: number; denominations?: string; notes?: string; handOverToUserId?: string | null },
) {
  assertCan(actor, "cash.manage");
  if (!Number.isInteger(input.countedCashPaise) || input.countedCashPaise < 0) throw invalid("Counted cash must be zero or more.");
  return db.transaction(async (tx) => {
    const [session] = await tx
      .select()
      .from(s.cashSessions)
      .where(and(eq(s.cashSessions.id, input.sessionId), eq(s.cashSessions.businessId, actor.businessId)))
      .for("update");
    if (!session) throw notFound("Cash session");
    if (session.status !== "open") throw invalid("This cash session is already closed.");
    const summary = await cashSummary(tx, session.id);
    const variance = input.countedCashPaise - summary.expectedPaise;
    const settings = await getSettings(tx, actor.businessId);
    await tx
      .update(s.cashSessions)
      .set({
        status: "closed",
        expectedCashPaise: summary.expectedPaise,
        countedCashPaise: input.countedCashPaise,
        variancePaise: variance,
        denominations: input.denominations,
        notes: input.notes ?? session.notes,
        closedBy: actorUserId(actor),
        closedAt: new Date(),
        handedOverTo: input.handOverToUserId ?? null,
      })
      .where(eq(s.cashSessions.id, session.id));
    if (Math.abs(variance) >= settings.cashVarianceAlertPaise) {
      await raiseNotification(tx, actor.businessId, {
        type: "cash_variance",
        severity: "warning",
        title: `Cash variance ₹${(variance / 100).toFixed(2)}`,
        body: `Expected ₹${(summary.expectedPaise / 100).toFixed(2)}, counted ₹${(input.countedCashPaise / 100).toFixed(2)}. Review and approve.`,
        link: `/finance/cash/${session.id}`,
        dedupeKey: `cash_variance:${session.id}`,
      });
    }
    await audit(tx, actor, {
      action: "cash.session_closed",
      entityType: "cash_session",
      entityId: session.id,
      summary: `Closed. Expected ₹${(summary.expectedPaise / 100).toFixed(2)}, counted ₹${(input.countedCashPaise / 100).toFixed(2)}, variance ₹${(variance / 100).toFixed(2)}`,
      after: { ...summary, countedCashPaise: input.countedCashPaise, variancePaise: variance },
    });
    let nextSession: string | null = null;
    if (input.handOverToUserId) {
      const [next] = await tx
        .insert(s.cashSessions)
        .values({
          businessId: actor.businessId,
          truckId: session.truckId,
          locationId: session.locationId,
          openingFloatPaise: input.countedCashPaise,
          openedBy: input.handOverToUserId,
          notes: `Handover from previous session`,
        })
        .returning({ id: s.cashSessions.id });
      nextSession = next.id;
    }
    return { ...summary, variancePaise: variance, nextSessionId: nextSession };
  });
}

export async function approveCashVariance(db: Db, actor: Actor, sessionId: string) {
  assertCan(actor, "cash.approve");
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(s.cashSessions)
      .set({ approvedBy: actorUserId(actor) })
      .where(and(eq(s.cashSessions.id, sessionId), eq(s.cashSessions.businessId, actor.businessId), eq(s.cashSessions.status, "closed")))
      .returning();
    if (!row) throw notFound("Closed cash session");
    await tx.update(s.notifications).set({ resolvedAt: new Date() }).where(eq(s.notifications.dedupeKey, `cash_variance:${sessionId}`));
    await audit(tx, actor, { action: "cash.variance_approved", entityType: "cash_session", entityId: sessionId, summary: `Variance ₹${((row.variancePaise ?? 0) / 100).toFixed(2)} approved` });
  });
}
