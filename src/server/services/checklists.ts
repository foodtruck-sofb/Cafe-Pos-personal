import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { actorUserId, assertCan, can, type Actor } from "../actor";
import { audit } from "../audit";
import { forbidden, invalid, notFound } from "../errors";

/* ---------------- Checklist Templates & Items ---------------- */

export const ChecklistItemInput = z.object({
  id: z.uuid().optional(),
  label: z.string().trim().min(2).max(200),
  kind: z.enum(["check", "temperature", "number", "text"]).default("check"),
  minValue: z.number().nullish(),
  maxValue: z.number().nullish(),
  unit: z.string().trim().max(20).nullish(),
  isRequired: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

export const ChecklistTemplateInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2).max(100),
  category: z.string().trim().min(2).max(60),
  frequency: z.enum(["per_shift", "daily", "weekly", "monthly", "on_demand"]).default("daily"),
  responsibleRole: z.string().trim().max(50).nullish(),
  dueTime: z.string().trim().max(10).nullish(),
  isActive: z.boolean().default(true),
  items: z.array(ChecklistItemInput).default([]),
});

export async function listChecklistTemplates(db: DbOrTx, businessId: string) {
  const templates = await db
    .select()
    .from(s.checklistTemplates)
    .where(eq(s.checklistTemplates.businessId, businessId))
    .orderBy(asc(s.checklistTemplates.name));

  const allItems = await db
    .select()
    .from(s.checklistTemplateItems)
    .orderBy(asc(s.checklistTemplateItems.sortOrder));

  const itemsMap = new Map<string, (typeof allItems)[0][]>();
  for (const item of allItems) {
    const list = itemsMap.get(item.templateId) ?? [];
    list.push(item);
    itemsMap.set(item.templateId, list);
  }

  return templates.map((t) => ({
    ...t,
    items: itemsMap.get(t.id) ?? [],
  }));
}

export async function saveChecklistTemplate(db: Db, actor: Actor, raw: z.input<typeof ChecklistTemplateInput>) {
  assertCan(actor, "checklists.manage");
  const input = ChecklistTemplateInput.parse(raw);

  return db.transaction(async (tx) => {
    let templateId = input.id;
    if (templateId) {
      const [existing] = await tx
        .select()
        .from(s.checklistTemplates)
        .where(and(eq(s.checklistTemplates.id, templateId), eq(s.checklistTemplates.businessId, actor.businessId)));
      if (!existing) throw notFound("Template not found");

      await tx
        .update(s.checklistTemplates)
        .set({
          name: input.name,
          category: input.category,
          frequency: input.frequency,
          responsibleRole: input.responsibleRole ?? null,
          dueTime: input.dueTime ?? null,
          isActive: input.isActive,
        })
        .where(eq(s.checklistTemplates.id, templateId));

      // Replace items
      await tx.delete(s.checklistTemplateItems).where(eq(s.checklistTemplateItems.templateId, templateId));
    } else {
      const [created] = await tx
        .insert(s.checklistTemplates)
        .values({
          businessId: actor.businessId,
          name: input.name,
          category: input.category,
          frequency: input.frequency,
          responsibleRole: input.responsibleRole ?? null,
          dueTime: input.dueTime ?? null,
          isActive: input.isActive,
        })
        .returning();
      templateId = created.id;
    }

    if (input.items?.length && templateId) {
      await tx.insert(s.checklistTemplateItems).values(
        input.items.map((item, idx) => ({
          templateId: templateId as string,
          label: item.label,
          kind: item.kind,
          minValue: item.minValue ?? null,
          maxValue: item.maxValue ?? null,
          unit: item.unit ?? null,
          isRequired: item.isRequired,
          sortOrder: item.sortOrder ?? idx,
        })),
      );
    }

    return { id: templateId };
  });
}

/* ---------------- Checklist Operational Runs ---------------- */

export async function listChecklistRuns(
  db: DbOrTx,
  businessId: string,
  filter?: { day?: string; truckId?: string },
) {
  return db
    .select({
      id: s.checklistRuns.id,
      day: s.checklistRuns.day,
      status: s.checklistRuns.status,
      exceptionCount: s.checklistRuns.exceptionCount,
      notes: s.checklistRuns.notes,
      createdAt: s.checklistRuns.createdAt,
      completedAt: s.checklistRuns.completedAt,
      templateId: s.checklistRuns.templateId,
      templateName: s.checklistTemplates.name,
      templateCategory: s.checklistTemplates.category,
      truckId: s.checklistRuns.truckId,
      truckName: s.trucks.name,
      startedByName: s.users.name,
    })
    .from(s.checklistRuns)
    .innerJoin(s.checklistTemplates, eq(s.checklistTemplates.id, s.checklistRuns.templateId))
    .leftJoin(s.trucks, eq(s.trucks.id, s.checklistRuns.truckId))
    .leftJoin(s.users, eq(s.users.id, s.checklistRuns.startedBy))
    .where(
      and(
        eq(s.checklistRuns.businessId, businessId),
        filter?.day ? eq(s.checklistRuns.day, filter.day) : undefined,
        filter?.truckId ? eq(s.checklistRuns.truckId, filter.truckId) : undefined,
      ),
    )
    .orderBy(desc(s.checklistRuns.createdAt))
    .limit(100);
}

/** Checklist run detail for a signed-in actor; requires checklists.operate or checklists.manage. */
export async function getChecklistRunForActor(db: DbOrTx, actor: Actor, runId: string) {
  if (!can(actor, "checklists.operate") && !can(actor, "checklists.manage")) throw forbidden();
  return getChecklistRun(db, actor.businessId, runId);
}

export async function getChecklistRun(db: DbOrTx, businessId: string, runId: string) {
  const [run] = await db
    .select({
      id: s.checklistRuns.id,
      day: s.checklistRuns.day,
      status: s.checklistRuns.status,
      exceptionCount: s.checklistRuns.exceptionCount,
      notes: s.checklistRuns.notes,
      createdAt: s.checklistRuns.createdAt,
      completedAt: s.checklistRuns.completedAt,
      templateId: s.checklistRuns.templateId,
      templateName: s.checklistTemplates.name,
      templateCategory: s.checklistTemplates.category,
      truckId: s.checklistRuns.truckId,
      truckName: s.trucks.name,
      startedByName: s.users.name,
    })
    .from(s.checklistRuns)
    .innerJoin(s.checklistTemplates, eq(s.checklistTemplates.id, s.checklistRuns.templateId))
    .leftJoin(s.trucks, eq(s.trucks.id, s.checklistRuns.truckId))
    .leftJoin(s.users, eq(s.users.id, s.checklistRuns.startedBy))
    .where(and(eq(s.checklistRuns.id, runId), eq(s.checklistRuns.businessId, businessId)));

  if (!run) return null;

  const items = await db
    .select()
    .from(s.checklistTemplateItems)
    .where(eq(s.checklistTemplateItems.templateId, run.templateId))
    .orderBy(asc(s.checklistTemplateItems.sortOrder));

  const responses = await db
    .select()
    .from(s.checklistResponses)
    .where(eq(s.checklistResponses.runId, runId));

  const responseMap = new Map(responses.map((r) => [r.itemId, r]));

  return {
    ...run,
    items: items.map((item) => ({
      ...item,
      response: responseMap.get(item.id) || null,
    })),
  };
}

export async function startChecklistRun(
  db: Db,
  actor: Actor,
  input: { templateId: string; truckId?: string; locationId?: string; day?: string },
) {
  assertCan(actor, "checklists.operate");

  return db.transaction(async (tx) => {
    const [template] = await tx
      .select()
      .from(s.checklistTemplates)
      .where(and(eq(s.checklistTemplates.id, input.templateId), eq(s.checklistTemplates.businessId, actor.businessId)));

    if (!template) throw notFound("Checklist template not found");

    const today = input.day ?? new Date().toISOString().slice(0, 10);

    const [run] = await tx
      .insert(s.checklistRuns)
      .values({
        businessId: actor.businessId,
        templateId: input.templateId,
        day: today,
        truckId: input.truckId ?? null,
        locationId: input.locationId ?? null,
        status: "in_progress",
        startedBy: actorUserId(actor),
      })
      .returning();

    await audit(tx, actor, {
      action: "checklist.started",
      entityType: "checklist_run",
      entityId: run.id,
      after: run,
    });

    return run;
  });
}

export async function recordChecklistResponse(
  db: Db,
  actor: Actor,
  runId: string,
  itemId: string,
  response: {
    checked?: boolean;
    numericValue?: number;
    textValue?: string;
    note?: string;
  },
) {
  assertCan(actor, "checklists.operate");

  return db.transaction(async (tx) => {
    const [run] = await tx
      .select()
      .from(s.checklistRuns)
      .where(and(eq(s.checklistRuns.id, runId), eq(s.checklistRuns.businessId, actor.businessId)));

    if (!run) throw notFound("Checklist run not found");
    if (run.status === "completed") throw invalid("Checklist run is already completed");

    const [item] = await tx
      .select()
      .from(s.checklistTemplateItems)
      .where(and(eq(s.checklistTemplateItems.id, itemId), eq(s.checklistTemplateItems.templateId, run.templateId)));

    if (!item) throw notFound("Checklist item not found");

    // Evaluate exception
    let isException = false;
    if (item.kind === "check" && response.checked === false && item.isRequired) {
      isException = true;
    } else if ((item.kind === "temperature" || item.kind === "number") && response.numericValue !== undefined) {
      if (item.minValue !== null && response.numericValue < item.minValue) isException = true;
      if (item.maxValue !== null && response.numericValue > item.maxValue) isException = true;
    }

    const [res] = await tx
      .insert(s.checklistResponses)
      .values({
        runId,
        itemId,
        checked: response.checked ?? null,
        numericValue: response.numericValue ?? null,
        textValue: response.textValue ?? null,
        isException,
        note: response.note ?? null,
        respondedBy: actorUserId(actor),
      })
      .onConflictDoUpdate({
        target: [s.checklistResponses.runId, s.checklistResponses.itemId],
        set: {
          checked: response.checked ?? null,
          numericValue: response.numericValue ?? null,
          textValue: response.textValue ?? null,
          isException,
          note: response.note ?? null,
          respondedBy: actorUserId(actor),
          respondedAt: new Date(),
        },
      })
      .returning();

    // Recalculate run exceptions
    const allResponses = await tx
      .select({ isException: s.checklistResponses.isException })
      .from(s.checklistResponses)
      .where(eq(s.checklistResponses.runId, runId));

    const totalExceptions = allResponses.filter((r) => r.isException).length;

    await tx
      .update(s.checklistRuns)
      .set({ exceptionCount: totalExceptions })
      .where(eq(s.checklistRuns.id, runId));

    return res;
  });
}

export async function completeChecklistRun(db: Db, actor: Actor, runId: string, notes?: string) {
  assertCan(actor, "checklists.operate");

  return db.transaction(async (tx) => {
    const [run] = await tx
      .select()
      .from(s.checklistRuns)
      .where(and(eq(s.checklistRuns.id, runId), eq(s.checklistRuns.businessId, actor.businessId)));

    if (!run) throw notFound("Checklist run not found");

    const [completed] = await tx
      .update(s.checklistRuns)
      .set({
        status: "completed",
        completedAt: new Date(),
        completedBy: actorUserId(actor),
        notes: notes ?? run.notes,
      })
      .where(eq(s.checklistRuns.id, runId))
      .returning();

    await audit(tx, actor, {
      action: "checklist.completed",
      entityType: "checklist_run",
      entityId: completed.id,
      before: run,
      after: completed,
    });

    return completed;
  });
}
