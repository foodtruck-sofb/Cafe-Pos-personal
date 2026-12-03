import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { DbOrTx } from "../db/create";
import { rolePermissions, roles, sessions, userRoles, users } from "../db/schema";
import { cached } from "../cache";
import { randomToken, sha256 } from "../crypto";
import { ALL_PERMISSIONS, type Permission } from "./permissions";

const PERMS_TTL_MS = 30_000;

export const SESSION_COOKIE = "ft_session";
export const SESSION_ABSOLUTE_MS = 7 * 24 * 60 * 60 * 1000;
export const SESSION_IDLE_MS = 16 * 60 * 60 * 1000;
const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

export async function createSession(
  db: DbOrTx,
  userId: string,
  opts: { mfaPending: boolean; ip?: string | null; userAgent?: string | null },
) {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_ABSOLUTE_MS);
  const [row] = await db
    .insert(sessions)
    .values({
      userId,
      tokenHash: sha256(token),
      mfaPending: opts.mfaPending,
      ip: opts.ip ?? null,
      userAgent: opts.userAgent?.slice(0, 300) ?? null,
      expiresAt,
    })
    .returning({ id: sessions.id });
  return { token, sessionId: row.id, expiresAt };
}

export type SessionUser = {
  sessionId: string;
  mfaPending: boolean;
  user: { id: string; businessId: string; name: string; email: string; isOwner: boolean; mfaEnabled: boolean };
  permissions: Set<Permission>;
};

/** Validates a raw session token. Returns null for unknown, expired, idle, revoked or suspended. */
export async function validateSessionToken(db: DbOrTx, token: string): Promise<SessionUser | null> {
  if (!token || token.length > 200) return null;
  const now = new Date();
  const [row] = await db
    .select({
      sessionId: sessions.id,
      mfaPending: sessions.mfaPending,
      lastSeenAt: sessions.lastSeenAt,
      userId: users.id,
      businessId: users.businessId,
      name: users.name,
      email: users.email,
      isOwner: users.isOwner,
      status: users.status,
      mfaEnabledAt: users.mfaEnabledAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, sha256(token)), isNull(sessions.revokedAt), gt(sessions.expiresAt, now)))
    .limit(1);
  if (!row || row.status !== "active") return null;
  if (now.getTime() - row.lastSeenAt.getTime() > SESSION_IDLE_MS) {
    await db.update(sessions).set({ revokedAt: now }).where(eq(sessions.id, row.sessionId));
    return null;
  }
  if (now.getTime() - row.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
    if (process.env.VITEST) {
      await db.update(sessions).set({ lastSeenAt: now }).where(eq(sessions.id, row.sessionId));
    } else {
      void db.update(sessions).set({ lastSeenAt: now }).where(eq(sessions.id, row.sessionId)).catch(() => {});
    }
  }
  return {
    sessionId: row.sessionId,
    mfaPending: row.mfaPending,
    user: {
      id: row.userId,
      businessId: row.businessId,
      name: row.name,
      email: row.email,
      isOwner: row.isOwner,
      mfaEnabled: !!row.mfaEnabledAt,
    },
    permissions: await loadPermissions(db, row.userId, row.isOwner),
  };
}

export async function loadPermissions(db: DbOrTx, userId: string, isOwner: boolean): Promise<Set<Permission>> {
  if (isOwner) return new Set(ALL_PERMISSIONS);
  const list = await cached(`perms:${userId}`, PERMS_TTL_MS, async () => {
    const rows = await db
      .selectDistinct({ permission: rolePermissions.permission })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .innerJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
      .where(eq(userRoles.userId, userId));
    const valid = new Set<string>(ALL_PERMISSIONS);
    return rows.map((r) => r.permission).filter((p): p is Permission => valid.has(p));
  });
  return new Set(list);
}

export async function revokeSession(db: DbOrTx, sessionId: string) {
  await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, sessionId));
}

export async function revokeAllSessions(db: DbOrTx, userId: string, exceptSessionId?: string) {
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(sessions.userId, userId),
        isNull(sessions.revokedAt),
        exceptSessionId ? sql`${sessions.id} <> ${exceptSessionId}` : undefined,
      ),
    );
}
