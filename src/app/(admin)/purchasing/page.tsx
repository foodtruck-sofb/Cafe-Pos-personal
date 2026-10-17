import { and, asc, eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { PageHeader } from "@/components/ui/layout";
import { listPurchaseOrders } from "@/server/services/purchasing";
import {
  POTable,
  type PORow,
  type SupplierOption,
  type LocationOption,
  type IngredientOption,
} from "./po-table";

export const metadata = {
  title: "Purchase Orders & Procurement | Food Truck Operations",
};

export default async function PurchasingPage() {
  const actor = await requirePermission("purchasing.manage");
  const canManage = can(actor, "purchasing.manage");

  const [poList, suppliers, locations, ingredients] = await Promise.all([
    listPurchaseOrders(db, actor.businessId),
    db
      .select({ id: s.suppliers.id, name: s.suppliers.name })
      .from(s.suppliers)
      .where(and(eq(s.suppliers.businessId, actor.businessId), eq(s.suppliers.isActive, true)))
      .orderBy(asc(s.suppliers.name)),
    db
      .select({ id: s.inventoryLocations.id, name: s.inventoryLocations.name })
      .from(s.inventoryLocations)
      .where(and(eq(s.inventoryLocations.businessId, actor.businessId), eq(s.inventoryLocations.isActive, true)))
      .orderBy(asc(s.inventoryLocations.name)),
    db
      .select({ id: s.ingredients.id, name: s.ingredients.name, baseUnit: s.ingredients.baseUnit })
      .from(s.ingredients)
      .where(and(eq(s.ingredients.businessId, actor.businessId), eq(s.ingredients.isActive, true)))
      .orderBy(asc(s.ingredients.name)),
  ]);

  const poRows: PORow[] = poList.map((po) => ({
    id: po.id,
    poNumber: po.poNumber,
    supplierId: po.supplierId,
    supplierName: po.supplierName,
    status: po.status,
    deliveryLocationId: po.deliveryLocationId,
    deliveryLocationName: po.deliveryLocationName,
    expectedOn: po.expectedOn,
    orderedTotalPaise: po.orderedTotalPaise,
    receivedTotalPaise: po.receivedTotalPaise,
    createdAt: po.createdAt,
  }));

  const supplierOptions: SupplierOption[] = suppliers;
  const locationOptions: LocationOption[] = locations;
  const ingredientOptions: IngredientOption[] = ingredients;

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        title="Purchase Orders & Procurement"
        description="Issue restocking orders, monitor vendor fulfillments, and receive goods directly into inventory valuation."
        crumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Purchasing", href: "/purchasing" },
          { label: "Orders" },
        ]}
      />

      <POTable
        purchaseOrders={poRows}
        suppliers={supplierOptions}
        locations={locationOptions}
        ingredients={ingredientOptions}
        canManage={canManage}
      />
    </div>
  );
}
