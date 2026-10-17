"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import {
  createSettlement,
  CreateSettlementInput,
  reconcileSettlement,
} from "@/server/services/finance";

export const createSettlementAction = action(
  { schema: CreateSettlementInput, permission: "settlements.manage" },
  async (i, actor) => createSettlement(db, actor, i),
);

export const reconcileSettlementAction = action(
  { schema: z.object({ settlementId: z.uuid() }), permission: "settlements.manage" },
  async (i, actor) => reconcileSettlement(db, actor, i.settlementId),
);
