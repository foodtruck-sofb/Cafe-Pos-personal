"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { audit } from "@/server/audit";
import { forbidden, notFound } from "@/server/errors";
import { issueAuthToken } from "@/server/services/auth";
import { action } from "@/server/actions/safe-action";
import {
  saveRole,
  SaveRoleInput,
  saveUser,
  SaveUserInput,
} from "@/server/services/users";

export const saveUserAction = action(
  {
    schema: SaveUserInput,
    permission: "users.manage",
    revalidate: ["/users"],
  },
  async (input, actor) => {
    return saveUser(db, actor, input);
  },
);

export const saveRoleAction = action(
  {
    schema: SaveRoleInput,
    permission: "users.manage",
    revalidate: ["/users"],
  },
  async (input, actor) => {
    return saveRole(db, actor, input);
  },
);

/** Owner/admin issues a single-use 24 h reset link (for installs without email). Shown once. */
export const issueResetLinkAction = action({ schema: z.object({ userId: z.uuid() }), permission: "users.manage" }, async ({ userId }, actor) => {
  return db.transaction(async (tx) => {
    const [u] = await tx.select().from(s.users).where(and(eq(s.users.id, userId), eq(s.users.businessId, actor.businessId)));
    if (!u) throw notFound("User");
    if (u.isOwner && !actor.isOwner) throw forbidden("Only the owner can reset the owner account.");
    const { link } = await issueAuthToken(tx, u.id, "password_reset", 24 * 60);
    await audit(tx, actor, { action: "auth.reset_link_issued", entityType: "user", entityId: u.id, summary: u.email });
    return { link };
  });
});
