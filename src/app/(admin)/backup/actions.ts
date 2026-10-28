"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import { createBackupRun } from "@/server/services/backup";

export const runBackupAction = action(
  {
    schema: z.object({}),
    permission: "backup.manage",
    revalidate: ["/backup"],
  },
  async (_input, actor) => {
    return createBackupRun(db, actor);
  },
);
