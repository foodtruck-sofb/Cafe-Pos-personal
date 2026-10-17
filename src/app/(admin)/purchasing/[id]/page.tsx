import { and, asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { PageHeader } from "@/components/ui/layout";
import { getPurchaseOrder } from "@/server/services/purchasing";
import {
  PODetail,
  type PODetailData,
  type POLineDetail,
  type ReceiptDetail,
  type LocationOption,
} from "./po-detail";

export const metadata = {
  title: "Purchase Order Details | Food Truck Operations",
};

export default async function PurchaseOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await requirePermission("purchasing.manage");
  const canManage = can(actor, "purchasing.manage");
  const canApprove = can(actor, "purchasing.approve");

  let orderData;
  try {
    orderData = await getPurchaseOrder(db, actor.businessId, id);
  } catch {
    notFound();
  }

  const { po, lines, receipts } = orderData;

  const locations = await db
    .select({ id: s.inventoryLocations.id, name: s.inventoryLocations.name })
    .from(s.inventoryLocations)
    .where(and(eq(s.inventoryLocations.businessId, actor.businessId), eq(s.inventoryLocations.isActive, true)))
    .orderBy(asc(s.inventoryLocations.name));

  const poDetailData: PODetailData = {
    id: po.id,
    poNumber: po.poNumber,
    supplierId: po.supplierId,
    supplierName: po.supplierName,
    supplierPhone: po.supplierPhone,
    supplierEmail: po.supplierEmail,
    status: po.status,
    deliveryLocationId: po.deliveryLocationId,
    deliveryLocationName: po.deliveryLocationName,
    expectedOn: po.expectedOn,
    notes: po.notes,
    orderedTotalPaise: po.orderedTotalPaise,
    receivedTotalPaise: po.receivedTotalPaise,
    createdByName: po.createdByName,
    createdAt: po.createdAt,
  };

  const lineDetails: POLineDetail[] = lines.map((l) => ({
    id: l.id,
    ingredientId: l.ingredientId,
    ingredientName: l.ingredientName,
    baseUnit: l.baseUnit,
    purchaseUnit: l.purchaseUnit,
    unitFactor: Number(l.unitFactor),
    quantityOrdered: Number(l.quantityOrdered),
    quantityReceived: Number(l.quantityReceived),
    unitPricePaise: l.unitPricePaise,
  }));

  const receiptDetails: ReceiptDetail[] = receipts.map((r) => ({
    id: r.id,
    supplierDocumentRef: r.supplierDocumentRef,
    totalPaise: r.totalPaise,
    notes: r.notes,
    receivedAt: r.receivedAt,
    receivedByName: r.receivedByName,
  }));

  const locationOptions: LocationOption[] = locations;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Purchase Order: ${po.poNumber}`}
        description={`Supplier order fulfillment tracking for ${po.supplierName}.`}
        crumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Purchasing", href: "/purchasing" },
          { label: po.poNumber },
        ]}
      />

      <PODetail
        po={poDetailData}
        lines={lineDetails}
        receipts={receiptDetails}
        locations={locationOptions}
        canManage={canManage}
        canApprove={canApprove}
      />
    </div>
  );
}
