"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import { beginMfaSetup, changePassword, confirmMfa, disableMfa, revokeMySession, revokeOtherSessions, updateProfile } from "@/server/services/account";

export const updateProfileAction = action({ schema: z.object({ name: z.string(), phone: z.string().max(30).nullish() }) }, async (i, actor) => {
  await updateProfile(db, actor, i);
  return null;
});
export const changePasswordAction = action({ schema: z.object({ current: z.string().max(200), next: z.string().max(200) }) }, async (i, actor) => {
  await changePassword(db, actor, i);
  return null;
});
export const beginMfaAction = action({ schema: z.object({}) }, async (_i, actor) => beginMfaSetup(db, actor));
export const confirmMfaAction = action({ schema: z.object({ code: z.string().max(10) }) }, async (i, actor) => {
  await confirmMfa(db, actor, i.code);
  return null;
});
export const disableMfaAction = action({ schema: z.object({ password: z.string().max(200), code: z.string().max(10) }) }, async (i, actor) => {
  await disableMfa(db, actor, i);
  return null;
});
export const revokeSessionAction = action({ schema: z.object({ sessionId: z.uuid() }) }, async (i, actor) => {
  await revokeMySession(db, actor, i.sessionId);
  return null;
});
export const revokeOthersAction = action({ schema: z.object({}) }, async (_i, actor) => {
  await revokeOtherSessions(db, actor);
  return null;
});
