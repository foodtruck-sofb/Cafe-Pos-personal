import { and, asc, eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { PageHeader } from "@/components/ui/layout";
import { MenuTabs } from "../menu-tabs";
import { ModifierManager } from "./modifier-manager";

export const metadata = { title: "Modifiers & add-ons" };

export default async function ModifiersPage() {
  const actor = await requirePermission("menu.view");
  const groups = await db.select().from(s.modifierGroups).where(and(eq(s.modifierGroups.businessId, actor.businessId), eq(s.modifierGroups.isActive, true))).orderBy(s.modifierGroups.name);
  const options = await db.select().from(s.modifierOptions).where(eq(s.modifierOptions.isActive, true)).orderBy(asc(s.modifierOptions.sortOrder));
  return (
    <>
      <PageHeader title="Menu & Products" description="Reusable option groups: add-ons, sauces, spice level. Attach them to products. Ingredient usage for add-ons is set in Recipes." />
      <MenuTabs active="modifiers" />
      <ModifierManager
        canManage={can(actor, "menu.manage")}
        groups={groups.map((g) => ({
          id: g.id,
          name: g.name,
          minSelect: g.minSelect,
          maxSelect: g.maxSelect,
          options: options.filter((o) => o.groupId === g.id).map((o) => ({ id: o.id, name: o.name, pricePaise: o.pricePaise, isAvailable: o.isAvailable })),
        }))}
      />
    </>
  );
}
