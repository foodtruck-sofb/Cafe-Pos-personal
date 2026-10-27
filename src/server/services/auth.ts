import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { Db, DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { decryptSecret, hashPassword, randomToken, sha256, verifyPassword } from "../crypto";
import { createSession, revokeAllSessions } from "../auth/sessions";
import { verifyTotp } from "../auth/totp";
import { enforceRateLimit, clearRateLimit } from "../rate-limit";
import { AppError, invalid } from "../errors";
import { appUrl, sendEmail } from "../email";

export const PASSWORD_MIN = 10;

export function validatePassword(pw: string): string | null {
  if (pw.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (pw.length > 200) return "Password is too long.";
  if (/^(.)\1+$/.test(pw)) return "Password is too simple.";
  return null;
}

// Pre-computed hash used to keep timing similar when the email is unknown.
let dummyHash: string | null = null;

async function logAuthEvent(db: DbOrTx, businessId: string | null, action: string, userId: string | null, name: string | null, ip: string | null, summary?: string) {
  await db.insert(s.auditLogs).values({ businessId, actorType: "user", actorId: userId, actorName: name, action, entityType: "user", entityId: userId, ip, summary });
}

export async function login(db: Db, input: { email: string; password: string; ip: string | null; userAgent: string | null }) {
  const email = input.email.trim().toLowerCase();
  await enforceRateLimit(db, `login:ip:${input.ip ?? "unknown"}`, 30, 15 * 60);
  await enforceRateLimit(db, `login:email:${email}`, 8, 15 * 60, "Too many failed attempts for this account. Try again in 15 minutes.");

  const [user] = await db.select().from(s.users).where(sql`lower(${s.users.email}) = ${email}`).limit(1);
  dummyHash ??= await hashPassword("timing-equaliser");
  const ok = await verifyPassword(input.password, user?.passwordHash ?? dummyHash);
  if (!user || !ok || user.status !== "active") {
    await logAuthEvent(db, user?.businessId ?? null, "auth.login_failed", user?.id ?? null, user?.name ?? email, input.ip, user && user.status !== "active" ? `Blocked: account ${user.status}` : "Invalid credentials");
    throw new AppError("Invalid email or password.", "unauthorized");
  }
  await clearRateLimit(db, `login:email:${email}`);
  const mfaPending = !!user.mfaEnabledAt;
  const session = await createSession(db, user.id, { mfaPending, ip: input.ip, userAgent: input.userAgent });
  await db.update(s.users).set({ lastLoginAt: new Date() }).where(eq(s.users.id, user.id));
  await logAuthEvent(db, user.businessId, mfaPending ? "auth.login_password_ok_mfa_required" : "auth.login", user.id, user.name, input.ip);
  return { token: session.token, mfaPending, user };
}

export async function completeMfa(db: Db, input: { sessionId: string; userId: string; code: string; ip: string | null }) {
  await enforceRateLimit(db, `mfa:${input.sessionId}`, 6, 10 * 60);
  // Per-user too: a new password login gives a new session, so a session-only limit can be reset at will.
  await enforceRateLimit(db, `mfa:user:${input.userId}`, 10, 15 * 60, "Too many incorrect codes for this account. Try again in 15 minutes.");
  const [user] = await db.select().from(s.users).where(eq(s.users.id, input.userId)).limit(1);
  if (!user?.mfaSecret || !verifyTotp(decryptSecret(user.mfaSecret), input.code)) {
    await logAuthEvent(db, user?.businessId ?? null, "auth.mfa_failed", input.userId, user?.name ?? null, input.ip);
    throw invalid("That code is not valid. Check your authenticator app and try again.");
  }
  await clearRateLimit(db, `mfa:user:${input.userId}`);
  await db.update(s.sessions).set({ mfaPending: false }).where(eq(s.sessions.id, input.sessionId));
  await logAuthEvent(db, user.businessId, "auth.login", user.id, user.name, input.ip, "After MFA");
}

/** Always succeeds from the caller's view (no account enumeration). */
export async function requestPasswordReset(db: Db, input: { email: string; ip: string | null }) {
  const email = input.email.trim().toLowerCase();
  await enforceRateLimit(db, `reset:ip:${input.ip ?? "unknown"}`, 10, 60 * 60);
  const [user] = await db.select().from(s.users).where(sql`lower(${s.users.email}) = ${email}`).limit(1);
  if (!user || user.status !== "active") return;
  const { link } = await issueAuthToken(db, user.id, "password_reset", 60);
  await sendEmail({
    to: user.email,
    subject: "Reset your password",
    text: `Hi ${user.name},\n\nUse this link within 60 minutes to set a new password:\n${link}\n\nIf you didn't ask for this, ignore this email.`,
  });
  await logAuthEvent(db, user.businessId, "auth.password_reset_requested", user.id, user.name, input.ip);
}

export async function issueAuthToken(db: DbOrTx, userId: string, purpose: "password_reset" | "invite" | "email_verify", minutes: number) {
  const token = randomToken(32);
  await db.insert(s.authTokens).values({ userId, purpose, tokenHash: sha256(token), expiresAt: new Date(Date.now() + minutes * 60_000) });
  const path = purpose === "email_verify" ? "/verify-email" : "/reset-password";
  return { token, link: appUrl(`${path}?token=${encodeURIComponent(token)}`) };
}

export async function resetPassword(db: Db, input: { token: string; password: string; ip: string | null }) {
  const problem = validatePassword(input.password);
  if (problem) throw invalid(problem, { password: [problem] });
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(s.authTokens)
      .where(
        and(
          eq(s.authTokens.tokenHash, sha256(input.token)),
          isNull(s.authTokens.usedAt),
          gt(s.authTokens.expiresAt, new Date()),
          sql`${s.authTokens.purpose} in ('password_reset','invite')`,
        ),
      )
      .limit(1)
      .for("update");
    if (!row) throw invalid("This link is invalid or has expired. Request a new one.");
    await tx.update(s.authTokens).set({ usedAt: new Date() }).where(eq(s.authTokens.id, row.id));
    const [user] = await tx
      .update(s.users)
      .set({ passwordHash: await hashPassword(input.password), status: "active", emailVerifiedAt: sql`coalesce(${s.users.emailVerifiedAt}, now())`, updatedAt: new Date() })
      .where(and(eq(s.users.id, row.userId), sql`${s.users.status} <> 'suspended'`))
      .returning();
    if (!user) throw invalid("This account is suspended. Contact the owner.");
    await revokeAllSessions(tx, user.id);
    await logAuthEvent(tx, user.businessId, row.purpose === "invite" ? "auth.invite_accepted" : "auth.password_reset", user.id, user.name, input.ip);
    return user;
  });
}

export async function verifyEmail(db: Db, token: string) {
  const [row] = await db
    .update(s.authTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(s.authTokens.tokenHash, sha256(token)), eq(s.authTokens.purpose, "email_verify"), isNull(s.authTokens.usedAt), gt(s.authTokens.expiresAt, new Date())))
    .returning();
  if (!row) return false;
  await db.update(s.users).set({ emailVerifiedAt: new Date() }).where(eq(s.users.id, row.userId));
  return true;
}
