"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import { createBackupRun } from "@/server/services/backup";

export const runBackupAction = action(
  {
    schema: z.object({
      kind: z.enum(["json_export", "database_dump"]),
    }),
    permission: "backup.manage",
    revalidate: ["/backup"],
  },
  async ({ kind }, actor) => {
    return createBackupRun(db, actor, kind);
  },
);
