"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import {
  deleteSupplierItem,
  saveSupplier,
  saveSupplierItem,
  SupplierInput,
  SupplierItemInput,
} from "@/server/services/purchasing";

export const saveSupplierAction = action(
  { schema: SupplierInput, permission: "suppliers.manage" },
  async (i, actor) => saveSupplier(db, actor, i),
);

export const saveSupplierItemAction = action(
  { schema: SupplierItemInput, permission: "suppliers.manage" },
  async (i, actor) => saveSupplierItem(db, actor, i),
);

export const deleteSupplierItemAction = action(
  { schema: z.object({ itemId: z.uuid() }), permission: "suppliers.manage" },
  async (i, actor) => deleteSupplierItem(db, actor, i.itemId),
);
