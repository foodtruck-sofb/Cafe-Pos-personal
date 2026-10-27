"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import {
  ChecklistTemplateInput,
  completeChecklistRun,
  getChecklistRunForActor,
  recordChecklistResponse,
  saveChecklistTemplate,
  startChecklistRun,
} from "@/server/services/checklists";

export const saveTemplateAction = action(
  { schema: ChecklistTemplateInput, permission: "checklists.manage", revalidate: ["/safety"] },
  async (i, actor) => saveChecklistTemplate(db, actor, i),
);

export const startRunAction = action(
  {
    schema: z.object({
      templateId: z.uuid(),
      truckId: z.uuid().optional(),
      locationId: z.uuid().optional(),
      day: z.string().optional(),
    }),
    permission: "checklists.operate",
    revalidate: ["/safety"],
  },
  async (i, actor) => startChecklistRun(db, actor, i),
);

export const recordResponseAction = action(
  {
    schema: z.object({
      runId: z.uuid(),
      itemId: z.uuid(),
      checked: z.boolean().optional(),
      numericValue: z.number().optional(),
      textValue: z.string().optional(),
      note: z.string().optional(),
    }),
    permission: "checklists.operate",
    revalidate: ["/safety"],
  },
  async (i, actor) => recordChecklistResponse(db, actor, i.runId, i.itemId, i),
);

export const completeRunAction = action(
  {
    schema: z.object({
      runId: z.uuid(),
      notes: z.string().optional(),
    }),
    permission: "checklists.operate",
    revalidate: ["/safety"],
  },
  async (i, actor) => completeChecklistRun(db, actor, i.runId, i.notes),
);

export async function getRunDetailsAction(runId: string) {
  const { getActor } = await import("@/server/auth/context");
  const actor = await getActor();
  if (!actor || !z.uuid().safeParse(runId).success) return null;
  return getChecklistRunForActor(db, actor, runId);
}
