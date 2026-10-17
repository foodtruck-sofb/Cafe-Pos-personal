"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import { addCashMovement, approveCashVariance, closeCashSession, openCashSession } from "@/server/services/cash";

const paise = z.number().int().min(0).max(100_000_000);

export const openSessionAction = action({ schema: z.object({ openingFloatPaise: paise, notes: z.string().trim().max(300).optional() }), permission: "cash.manage" }, async (i, actor) => {
  const row = await openCashSession(db, actor, i);
  return { id: row.id };
});

export const cashMovementAction = action(
  {
    schema: z.object({
      sessionId: z.uuid(),
      kind: z.enum(["pay_in", "pay_out", "deposit", "withdrawal", "expense"]),
      amountPaise: paise.refine((v) => v > 0, "Must be more than zero"),
      reason: z.string().trim().min(3).max(200),
    }),
    permission: "cash.manage",
  },
  async (i, actor) => {
    await addCashMovement(db, actor, i);
    return null;
  },
);

export const closeSessionAction = action(
  {
    schema: z.object({ sessionId: z.uuid(), countedCashPaise: paise, denominations: z.string().max(500).optional(), notes: z.string().trim().max(500).optional(), handOverToUserId: z.uuid().nullish() }),
    permission: "cash.manage",
  },
  async (i, actor) => closeCashSession(db, actor, i),
);

export const approveVarianceAction = action({ schema: z.object({ sessionId: z.uuid() }), permission: "cash.approve" }, async (i, actor) => {
  await approveCashVariance(db, actor, i.sessionId);
  return null;
});
