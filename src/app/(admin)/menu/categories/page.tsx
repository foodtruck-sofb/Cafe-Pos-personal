import { count, eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { PageHeader } from "@/components/ui/layout";
import { MenuTabs } from "../menu-tabs";
import { CategoryManager } from "./category-manager";

export const metadata = { title: "Categories" };

export default async function CategoriesPage() {
  const actor = await requirePermission("menu.view");
  const rows = await db
    .select({ c: s.categories, products: count(s.products.id) })
    .from(s.categories)
    .leftJoin(s.products, eq(s.products.categoryId, s.categories.id))
    .where(eq(s.categories.businessId, actor.businessId))
    .groupBy(s.categories.id)
    .orderBy(s.categories.sortOrder, s.categories.name);
  return (
    <>
      <PageHeader title="Menu & Products" description="Categories group the menu on the POS, kiosk and QR screens, and route items to kitchen stations." />
      <MenuTabs active="categories" />
      <CategoryManager
        canManage={can(actor, "menu.manage")}
        categories={rows.map((r) => ({
          id: r.c.id,
          name: r.c.name,
          menuGroup: r.c.menuGroup ?? "",
          description: r.c.description ?? "",
          imageUrl: r.c.imageUrl ?? "",
          icon: r.c.icon ?? "",
          isFeatured: r.c.isFeatured,
          seoTitle: r.c.seoTitle ?? "",
          seoDescription: r.c.seoDescription ?? "",
          sortOrder: r.c.sortOrder,
          kdsStation: r.c.kdsStation ?? "",
          isActive: r.c.isActive,
          products: Number(r.products),
        }))}
      />
    </>
  );
}
