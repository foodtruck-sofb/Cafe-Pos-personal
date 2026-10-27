"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import {
  disconnectConnection,
  saveConnection,
  SaveConnectionInput,
  saveProductMapping,
  SaveMappingInput,
  verifyConnection,
} from "@/server/services/integrations/service";
import { syncSheetsBackup } from "@/server/services/integrations/google-sheets";

export const saveConnectionAction = action(
  {
    schema: SaveConnectionInput,
    permission: "integrations.manage",
    revalidate: ["/integrations"],
  },
  async (input, actor) => {
    return saveConnection(db, actor, input);
  },
);

export const verifyConnectionAction = action(
  {
    schema: z.object({ provider: z.string().min(1) }),
    permission: "integrations.manage",
    revalidate: ["/integrations"],
  },
  async (input, actor) => {
    return verifyConnection(db, actor, input.provider);
  },
);

export const disconnectConnectionAction = action(
  {
    schema: z.object({ provider: z.string().min(1) }),
    permission: "integrations.manage",
    revalidate: ["/integrations"],
  },
  async (input, actor) => {
    return disconnectConnection(db, actor, input.provider);
  },
);

export const saveMappingAction = action(
  {
    schema: SaveMappingInput,
    permission: "integrations.manage",
    revalidate: ["/integrations"],
  },
  async (input, actor) => {
    return saveProductMapping(db, actor, input);
  },
);

export const syncSheetsNowAction = action(
  {
    schema: z.object({}),
    permission: "integrations.manage",
    revalidate: ["/integrations"],
  },
  async (_input, actor) => {
    return syncSheetsBackup(db, actor.businessId);
  },
);
