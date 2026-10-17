import { asc, eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { PageHeader } from "@/components/ui/layout";
import { listSuppliers } from "@/server/services/purchasing";
import {
  SupplierList,
  type SupplierRow,
  type SupplierItemRow,
  type IngredientOption,
} from "./supplier-list";

export const metadata = {
  title: "Suppliers & Vendors | Food Truck Operations",
};

export default async function SuppliersPage() {
  const actor = await requirePermission("suppliers.manage");
  const canManage = can(actor, "suppliers.manage");

  const [suppliers, supplierItemRows, ingredients] = await Promise.all([
    listSuppliers(db, actor.businessId),
    db
      .select({
        id: s.supplierItems.id,
        supplierId: s.supplierItems.supplierId,
        ingredientId: s.supplierItems.ingredientId,
        ingredientName: s.ingredients.name,
        baseUnit: s.ingredients.baseUnit,
        supplierSku: s.supplierItems.supplierSku,
        purchaseUnit: s.supplierItems.purchaseUnit,
        unitFactor: s.supplierItems.unitFactor,
        pricePaise: s.supplierItems.pricePaise,
      })
      .from(s.supplierItems)
      .innerJoin(s.ingredients, eq(s.ingredients.id, s.supplierItems.ingredientId))
      .innerJoin(s.suppliers, eq(s.suppliers.id, s.supplierItems.supplierId))
      .where(eq(s.suppliers.businessId, actor.businessId))
      .orderBy(asc(s.ingredients.name)),
    db
      .select({
        id: s.ingredients.id,
        name: s.ingredients.name,
        baseUnit: s.ingredients.baseUnit,
      })
      .from(s.ingredients)
      .where(eq(s.ingredients.businessId, actor.businessId))
      .orderBy(asc(s.ingredients.name)),
  ]);

  const supplierListRows: SupplierRow[] = suppliers.map((sup) => ({
    id: sup.id,
    name: sup.name,
    contactName: sup.contactName,
    phone: sup.phone,
    email: sup.email,
    address: sup.address,
    taxRegistrationNumber: sup.taxRegistrationNumber,
    paymentTermsDays: sup.paymentTermsDays,
    notes: sup.notes,
    isActive: sup.isActive,
    createdAt: sup.createdAt,
  }));

  const items: SupplierItemRow[] = supplierItemRows.map((it) => ({
    id: it.id,
    supplierId: it.supplierId,
    ingredientId: it.ingredientId,
    ingredientName: it.ingredientName,
    baseUnit: it.baseUnit,
    supplierSku: it.supplierSku,
    purchaseUnit: it.purchaseUnit,
    unitFactor: Number(it.unitFactor),
    pricePaise: it.pricePaise,
  }));

  const ingredientOptions: IngredientOption[] = ingredients.map((ing) => ({
    id: ing.id,
    name: ing.name,
    baseUnit: ing.baseUnit,
  }));

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        title="Supplier & Vendor Directory"
        description="Maintain authorized raw food, beverage, and packaging suppliers with negotiated unit price books."
        crumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Purchasing", href: "/purchasing" },
          { label: "Suppliers" },
        ]}
      />

      <SupplierList
        suppliers={supplierListRows}
        supplierItems={items}
        ingredients={ingredientOptions}
        canManage={canManage}
      />
    </div>
  );
}
