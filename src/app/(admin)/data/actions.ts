"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import {
  exportAllBusinessData,
  exportCatalogCSV,
  exportIngredientsCSV,
  exportSuppliersCSV,
  importCatalogCSV,
  importIngredientsCSV,
  importSuppliersCSV,
  purgeDemoData,
} from "@/server/services/data-exchange";

export const exportCSVAction = action(
  {
    schema: z.object({
      type: z.enum(["ingredients", "catalog", "suppliers"]),
    }),
    permission: "data.export",
  },
  async ({ type }, actor) => {
    let csv = "";
    if (type === "ingredients") {
      csv = await exportIngredientsCSV(db, actor.businessId);
    } else if (type === "catalog") {
      csv = await exportCatalogCSV(db, actor.businessId);
    } else if (type === "suppliers") {
      csv = await exportSuppliersCSV(db, actor.businessId);
    }
    return { type, csv };
  },
);

export const importCSVAction = action(
  {
    schema: z.object({
      type: z.enum(["ingredients", "catalog", "suppliers"]),
      csvText: z.string().min(5, "CSV content cannot be empty"),
    }),
    permission: "data.import",
    revalidate: ["/inventory", "/menu", "/suppliers", "/pricing", "/purchasing"],
  },
  async ({ type, csvText }, actor) => {
    if (type === "ingredients") {
      return importIngredientsCSV(db, actor.businessId, csvText);
    } else if (type === "catalog") {
      return importCatalogCSV(db, actor.businessId, csvText);
    } else {
      return importSuppliersCSV(db, actor.businessId, csvText);
    }
  },
);

export const exportAllJSONAction = action(
  {
    schema: z.object({}),
    permission: "data.export",
  },
  async (_, actor) => {
    return exportAllBusinessData(db, actor.businessId);
  },
);

export const purgeDemoDataAction = action(
  {
    schema: z.object({
      confirmation: z.literal("PURGE_DEMO_DATA", {
        message: 'You must type "PURGE_DEMO_DATA" exactly to confirm.',
      }),
    }),
    permission: "settings.manage",
    revalidate: [
      "/dashboard",
      "/orders",
      "/finance",
      "/inventory",
      "/sales",
      "/kitchen",
      "/purchasing",
    ],
  },
  async (_, actor) => {
    return purgeDemoData(db, actor);
  },
);
