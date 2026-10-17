"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/server/db/client";
import { clearSessionCookie, getSession, requestIp, setSessionCookie } from "@/server/auth/context";
import { revokeSession } from "@/server/auth/sessions";
import { completeMfa, login, requestPasswordReset, resetPassword, validatePassword } from "@/server/services/auth";
import { bootstrapBusiness, hasAnyUser } from "@/server/services/setup";
import { createSession } from "@/server/auth/sessions";
import { homeFor } from "@/lib/nav";
import { loadPermissions } from "@/server/auth/sessions";
import { toActionError, zodFieldErrors, type ActionResult } from "@/server/actions/safe-action";
import { safeEqual } from "@/server/crypto";

const LoginSchema = z.object({ email: z.email("Enter a valid email."), password: z.string().min(1, "Enter your password.") });

export async function loginAction(input: z.input<typeof LoginSchema>): Promise<ActionResult<{ redirect: string }>> {
  const parsed = LoginSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: zodFieldErrors(parsed.error) };
  try {
    const h = await headers();
    const res = await login(db, { ...parsed.data, ip: await requestIp(), userAgent: h.get("user-agent") });
    await setSessionCookie(res.token);
    if (res.mfaPending) return { ok: true, data: { redirect: "/login/mfa" } };
    const perms = await loadPermissions(db, res.user.id, res.user.isOwner);
    return { ok: true, data: { redirect: homeFor(perms, res.user.isOwner) } };
  } catch (err) {
    return toActionError(err);
  }
}

export async function mfaAction(input: { code: string }): Promise<ActionResult<{ redirect: string }>> {
  try {
    const session = await getSession();
    if (!session || !session.mfaPending) return { ok: false, error: "Your sign-in session expired. Please sign in again." };
    await completeMfa(db, { sessionId: session.sessionId, userId: session.user.id, code: String(input.code ?? ""), ip: await requestIp() });
    return { ok: true, data: { redirect: homeFor(session.permissions, session.user.isOwner) } };
  } catch (err) {
    return toActionError(err);
  }
}

export async function logoutAction() {
  const session = await getSession();
  if (session) await revokeSession(db, session.sessionId);
  await clearSessionCookie();
  redirect("/login");
}

export async function forgotPasswordAction(input: { email: string }): Promise<ActionResult<null>> {
  const parsed = z.object({ email: z.email("Enter a valid email.") }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Enter a valid email.", fieldErrors: zodFieldErrors(parsed.error) };
  try {
    await requestPasswordReset(db, { email: parsed.data.email, ip: await requestIp() });
    return { ok: true, data: null };
  } catch (err) {
    return toActionError(err);
  }
}

export async function resetPasswordAction(input: { token: string; password: string }): Promise<ActionResult<null>> {
  try {
    await resetPassword(db, { token: String(input.token ?? ""), password: String(input.password ?? ""), ip: await requestIp() });
    return { ok: true, data: null };
  } catch (err) {
    return toActionError(err);
  }
}

const SetupSchema = z.object({
  businessName: z.string().trim().min(2, "Enter your business name.").max(120),
  ownerName: z.string().trim().min(2, "Enter your name.").max(120),
  ownerEmail: z.email("Enter a valid email."),
  ownerPassword: z.string(),
  timezone: z.string().min(3).max(64),
  currency: z.string().length(3),
  importMenu: z.boolean(),
  gstPreset: z.boolean(),
  setupToken: z.string().optional(),
});

/**
 * First-run owner setup. Only possible while the database has no users.
 * In production SETUP_TOKEN must be supplied, so nobody else can claim a freshly deployed instance.
 */
export async function setupAction(input: z.input<typeof SetupSchema>): Promise<ActionResult<{ redirect: string }>> {
  const parsed = SetupSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: zodFieldErrors(parsed.error) };
  const pwProblem = validatePassword(parsed.data.ownerPassword);
  if (pwProblem) return { ok: false, error: pwProblem, fieldErrors: { ownerPassword: [pwProblem] } };
  try {
    Intl.DateTimeFormat("en", { timeZone: parsed.data.timezone });
  } catch {
    return { ok: false, error: "Unknown time zone.", fieldErrors: { timezone: ["Unknown time zone."] } };
  }
  const required = process.env.SETUP_TOKEN;
  if (process.env.NODE_ENV === "production") {
    if (!required) return { ok: false, error: "Set the SETUP_TOKEN environment variable on the server, then retry." };
    if (!safeEqual(parsed.data.setupToken ?? "", required)) return { ok: false, error: "Setup token is incorrect.", fieldErrors: { setupToken: ["Incorrect token."] } };
  }
  try {
    if (await hasAnyUser(db)) return { ok: false, error: "Setup has already been completed. Sign in instead." };
    const ids = await bootstrapBusiness(db, parsed.data);
    const h = await headers();
    const session = await createSession(db, ids.ownerId, { mfaPending: false, ip: await requestIp(), userAgent: h.get("user-agent") });
    await setSessionCookie(session.token);
    return { ok: true, data: { redirect: "/dashboard?welcome=1" } };
  } catch (err) {
    return toActionError(err);
  }
}
