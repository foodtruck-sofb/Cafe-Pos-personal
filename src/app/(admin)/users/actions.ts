"use server";

import { db } from "@/server/db/client";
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
