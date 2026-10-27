"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import {
  bulkSetUserStatus,
  issueResetLink,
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
export const issueResetLinkAction = action({ schema: z.object({ userId: z.uuid() }), permission: "users.manage" }, async ({ userId }, actor) =>
  issueResetLink(db, actor, userId),
);

export const bulkUserStatusAction = action(
  { schema: z.object({ userIds: z.array(z.uuid()).min(1).max(500), status: z.enum(["active", "suspended"]) }), permission: "users.manage", revalidate: ["/users"] },
  async (i, actor) => bulkSetUserStatus(db, actor, i.userIds, i.status),
);
