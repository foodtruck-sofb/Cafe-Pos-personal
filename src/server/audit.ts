import { and, desc, eq } from "drizzle-orm";
import type { DbOrTx } from "./db/create";
import { auditLogs } from "./db/schema";
import { actorLabel, type Actor } from "./actor";

const REDACT = /password|token|secret|credential|pin|otp|apikey|api_key/i;

function scrub(value: unknown): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (Array.isArray(value)) return value.map(scrub);
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, REDACT.test(k) ? "[redacted]" : scrub(v)]),
    );
  }
  return value;
}

export type AuditEntry = {
  action: string;
  entityType?: string;
  entityId?: string | null;
  summary?: string;
  before?: unknown;
  after?: unknown;
};

/** Append an audit record. Call inside the same transaction as the change it describes. */
export async function audit(tx: DbOrTx, actor: Actor, entry: AuditEntry) {
  const who = actorLabel(actor);
  await tx.insert(auditLogs).values({
    businessId: actor.businessId,
    actorType: who.type,
    actorId: who.id,
    actorName: who.name,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    summary: entry.summary,
    before: entry.before === undefined ? null : scrub(entry.before),
    after: entry.after === undefined ? null : scrub(entry.after),
    ip: actor.kind === "user" || actor.kind === "public" ? (actor.ip ?? null) : null,
  });
}

export async function listAuditLogs(
  db: DbOrTx,
  businessId: string,
  filter?: { actorType?: "user" | "device" | "system" | "provider" | "public"; action?: string; limit?: number },
) {
  return db
    .select()
    .from(auditLogs)
    .where(
      and(
        eq(auditLogs.businessId, businessId),
        filter?.actorType ? eq(auditLogs.actorType, filter.actorType) : undefined,
        filter?.action ? eq(auditLogs.action, filter.action) : undefined,
      ),
    )
    .orderBy(desc(auditLogs.createdAt))
    .limit(filter?.limit ?? 100);
}
