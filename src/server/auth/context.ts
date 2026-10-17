import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "../db/client";
import { AppError, forbidden } from "../errors";
import type { UserActor } from "../actor";
import type { Permission } from "./permissions";
import { SESSION_COOKIE, SESSION_ABSOLUTE_MS, validateSessionToken, type SessionUser } from "./sessions";

export async function requestIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

/** Per-request cached session lookup. */
export const getSession = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return validateSessionToken(db, token);
});

function toActor(s: SessionUser, ip: string | null): UserActor {
  return {
    kind: "user",
    userId: s.user.id,
    businessId: s.user.businessId,
    name: s.user.name,
    email: s.user.email,
    isOwner: s.user.isOwner,
    permissions: s.permissions,
    sessionId: s.sessionId,
    ip,
  };
}

/** Current signed-in actor, or null. Sessions awaiting MFA are not signed in. */
export const getActor = cache(async (): Promise<UserActor | null> => {
  const s = await getSession();
  if (!s || s.mfaPending) return null;
  return toActor(s, await requestIp());
});

/** For pages: redirect to login when signed out. */
export async function requireActor(): Promise<UserActor> {
  const actor = await getActor();
  if (!actor) {
    const s = await getSession();
    redirect(s?.mfaPending ? "/login/mfa" : "/login");
  }
  return actor;
}

/** For pages: send users without the permission to the 403 page. */
export async function requirePermission(...permissions: Permission[]): Promise<UserActor> {
  const actor = await requireActor();
  for (const p of permissions) if (!actor.isOwner && !actor.permissions.has(p)) redirect(`/forbidden?need=${encodeURIComponent(p)}`);
  return actor;
}

/** For route handlers: throws AppError (mapped to 401/403 JSON). */
export async function requireApiPermission(...permissions: Permission[]): Promise<UserActor> {
  const actor = await getActor();
  if (!actor) throw new AppError("Not signed in.", "unauthorized");
  for (const p of permissions) if (!actor.isOwner && !actor.permissions.has(p)) throw forbidden();
  return actor;
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SESSION_ABSOLUTE_MS / 1000),
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}
