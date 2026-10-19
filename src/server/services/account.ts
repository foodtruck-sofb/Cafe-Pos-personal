import { and, desc, eq, gt, isNull, ne } from "drizzle-orm";
import QRCode from "qrcode";
import type { Db } from "../db/create";
import * as s from "../db/schema";
import type { UserActor } from "../actor";
import { audit } from "../audit";
import { decryptSecret, encryptSecret, hashPassword, verifyPassword } from "../crypto";
import { generateTotpSecret, otpauthUrl, verifyTotp } from "../auth/totp";
import { revokeAllSessions } from "../auth/sessions";
import { enforceRateLimit } from "../rate-limit";
import { invalid, notFound } from "../errors";
import { validatePassword } from "./auth";
import { getSettings } from "./business";

async function me(db: Db, actor: UserActor) {
  const [u] = await db.select().from(s.users).where(eq(s.users.id, actor.userId));
  if (!u) throw notFound("User");
  return u;
}

export async function updateProfile(db: Db, actor: UserActor, input: { name: string; phone?: string | null }) {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 100) throw invalid("Enter your name.", { name: ["Required"] });
  await db.update(s.users).set({ name, phone: input.phone?.trim() || null, updatedAt: new Date() }).where(eq(s.users.id, actor.userId));
  await audit(db, actor, { action: "account.profile_updated", entityType: "user", entityId: actor.userId });
}

/** Requires the current password; signs out every other session. */
export async function changePassword(db: Db, actor: UserActor, input: { current: string; next: string }) {
  await enforceRateLimit(db, `pwchange:${actor.userId}`, 5, 15 * 60);
  const u = await me(db, actor);
  if (!(await verifyPassword(input.current, u.passwordHash))) throw invalid("Current password is incorrect.", { current: ["Incorrect"] });
  const problem = validatePassword(input.next);
  if (problem) throw invalid(problem, { next: [problem] });
  await db.update(s.users).set({ passwordHash: await hashPassword(input.next), updatedAt: new Date() }).where(eq(s.users.id, u.id));
  await revokeAllSessions(db, u.id, actor.sessionId);
  await audit(db, actor, { action: "auth.password_changed", entityType: "user", entityId: u.id, summary: "Other sessions signed out" });
}

/** Step 1: create a secret (stored encrypted, not active until confirmed) and return a QR to scan. */
export async function beginMfaSetup(db: Db, actor: UserActor) {
  const u = await me(db, actor);
  if (u.mfaEnabledAt) throw invalid("Two-step verification is already on.");
  const secret = generateTotpSecret();
  await db.update(s.users).set({ mfaSecret: encryptSecret(secret) }).where(eq(s.users.id, u.id));
  const settings = await getSettings(db, u.businessId);
  const url = otpauthUrl(secret, u.email, settings.displayName);
  return { secret, qr: await QRCode.toDataURL(url, { margin: 1, width: 240 }) };
}

/** Step 2: confirm with a code from the app; only then is MFA enforced at sign-in. */
export async function confirmMfa(db: Db, actor: UserActor, code: string) {
  await enforceRateLimit(db, `mfa-setup:${actor.userId}`, 8, 10 * 60);
  const u = await me(db, actor);
  if (!u.mfaSecret) throw invalid("Start setup first.");
  if (!verifyTotp(decryptSecret(u.mfaSecret), code)) throw invalid("That code didn't match. Check the time on your phone and try again.", { code: ["Invalid code"] });
  await db.update(s.users).set({ mfaEnabledAt: new Date() }).where(eq(s.users.id, u.id));
  await audit(db, actor, { action: "auth.mfa_enabled", entityType: "user", entityId: u.id });
}

export async function disableMfa(db: Db, actor: UserActor, input: { password: string; code: string }) {
  await enforceRateLimit(db, `mfa-disable:${actor.userId}`, 5, 15 * 60);
  const u = await me(db, actor);
  if (!u.mfaEnabledAt || !u.mfaSecret) throw invalid("Two-step verification is not on.");
  if (!(await verifyPassword(input.password, u.passwordHash))) throw invalid("Password is incorrect.", { password: ["Incorrect"] });
  if (!verifyTotp(decryptSecret(u.mfaSecret), input.code)) throw invalid("Code is incorrect.", { code: ["Invalid"] });
  await db.update(s.users).set({ mfaEnabledAt: null, mfaSecret: null }).where(eq(s.users.id, u.id));
  await audit(db, actor, { action: "auth.mfa_disabled", entityType: "user", entityId: u.id });
}

export async function listMySessions(db: Db, actor: UserActor) {
  const rows = await db
    .select()
    .from(s.sessions)
    .where(and(eq(s.sessions.userId, actor.userId), isNull(s.sessions.revokedAt), gt(s.sessions.expiresAt, new Date())))
    .orderBy(desc(s.sessions.lastSeenAt));
  return rows.map((r) => ({ id: r.id, current: r.id === actor.sessionId, ip: r.ip, userAgent: r.userAgent, createdAt: r.createdAt, lastSeenAt: r.lastSeenAt }));
}

export async function revokeMySession(db: Db, actor: UserActor, sessionId: string) {
  const [row] = await db
    .update(s.sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(s.sessions.id, sessionId), eq(s.sessions.userId, actor.userId), ne(s.sessions.id, actor.sessionId)))
    .returning();
  if (!row) throw notFound("Session");
  await audit(db, actor, { action: "auth.session_revoked", entityType: "session", entityId: sessionId });
}

export async function revokeOtherSessions(db: Db, actor: UserActor) {
  await revokeAllSessions(db, actor.userId, actor.sessionId);
  await audit(db, actor, { action: "auth.sessions_revoked", entityType: "user", entityId: actor.userId, summary: "All other sessions" });
}
