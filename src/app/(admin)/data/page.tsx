import { eq, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { PageHeader } from "@/components/ui/layout";
import { DataManager } from "./data-manager";

export const metadata = {
  title: "Import & Export | Food Truck POS",
};

export default async function DataPage() {
  const actor = await requirePermission("data.export");

  const [
    [{ ingredientCount }],
    [{ productCount }],
    [{ supplierCount }],
    [{ orderCount }],
  ] = await Promise.all([
    db
      .select({ ingredientCount: sql<number>`count(*)::int` })
      .from(s.ingredients)
      .where(eq(s.ingredients.businessId, actor.businessId)),
    db
      .select({ productCount: sql<number>`count(*)::int` })
      .from(s.products)
      .where(eq(s.products.businessId, actor.businessId)),
    db
      .select({ supplierCount: sql<number>`count(*)::int` })
      .from(s.suppliers)
      .where(eq(s.suppliers.businessId, actor.businessId)),
    db
      .select({ orderCount: sql<number>`count(*)::int` })
      .from(s.orders)
      .where(eq(s.orders.businessId, actor.businessId)),
  ]);

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        title="Import & Export"
        description="Bulk import ingredients, menu products, and supplier contacts via CSV spreadsheets, export system data, or reset test orders before launch."
      />

      <DataManager
        ingredientCount={ingredientCount}
        productCount={productCount}
        supplierCount={supplierCount}
        orderCount={orderCount}
      />
    </div>
  );
}
