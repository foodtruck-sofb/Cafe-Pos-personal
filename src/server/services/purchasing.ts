import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { actorUserId, assertCan, type Actor } from "../actor";
import { audit } from "../audit";
import { notFound } from "../errors";
import { postMovement, round3 } from "./inventory";

/* ---------------- Suppliers ---------------- */

export const SupplierInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2).max(100),
  contactName: z.string().trim().max(100).nullish(),
  phone: z.string().trim().max(30).nullish(),
  email: z.string().trim().email().nullish().or(z.literal("")),
  address: z.string().trim().max(300).nullish(),
  taxRegistrationNumber: z.string().trim().max(50).nullish(),
  paymentTermsDays: z.number().int().min(0).max(365).default(0),
  notes: z.string().trim().max(500).nullish(),
  isActive: z.boolean().default(true),
});

export async function listSuppliers(db: DbOrTx, businessId: string) {
  const rows = await db
    .select({
      id: s.suppliers.id,
      name: s.suppliers.name,
      contactName: s.suppliers.contactName,
      phone: s.suppliers.phone,
      email: s.suppliers.email,
      address: s.suppliers.address,
      taxRegistrationNumber: s.suppliers.taxRegistrationNumber,
      paymentTermsDays: s.suppliers.paymentTermsDays,
      notes: s.suppliers.notes,
      isActive: s.suppliers.isActive,
      createdAt: s.suppliers.createdAt,
    })
    .from(s.suppliers)
    .where(eq(s.suppliers.businessId, businessId))
    .orderBy(desc(s.suppliers.isActive), asc(s.suppliers.name));

  return rows;
}

export async function getSupplier(db: DbOrTx, businessId: string, supplierId: string) {
  const [supplier] = await db
    .select()
    .from(s.suppliers)
    .where(and(eq(s.suppliers.id, supplierId), eq(s.suppliers.businessId, businessId)));
  if (!supplier) throw notFound("Supplier");

  const items = await db
    .select({
      id: s.supplierItems.id,
      ingredientId: s.supplierItems.ingredientId,
      ingredientName: s.ingredients.name,
      baseUnit: s.ingredients.baseUnit,
      supplierSku: s.supplierItems.supplierSku,
      purchaseUnit: s.supplierItems.purchaseUnit,
      unitFactor: s.supplierItems.unitFactor,
      pricePaise: s.supplierItems.pricePaise,
      updatedAt: s.supplierItems.updatedAt,
    })
    .from(s.supplierItems)
    .innerJoin(s.ingredients, eq(s.ingredients.id, s.supplierItems.ingredientId))
    .where(eq(s.supplierItems.supplierId, supplierId))
    .orderBy(asc(s.ingredients.name));

  const recentOrders = await db
    .select({
      id: s.purchaseOrders.id,
      poNumber: s.purchaseOrders.poNumber,
      status: s.purchaseOrders.status,
      orderedTotalPaise: s.purchaseOrders.orderedTotalPaise,
      receivedTotalPaise: s.purchaseOrders.receivedTotalPaise,
      createdAt: s.purchaseOrders.createdAt,
    })
    .from(s.purchaseOrders)
    .where(and(eq(s.purchaseOrders.supplierId, supplierId), eq(s.purchaseOrders.businessId, businessId)))
    .orderBy(desc(s.purchaseOrders.createdAt))
    .limit(10);

  return { supplier, items, recentOrders };
}

export async function saveSupplier(db: Db, actor: Actor, raw: z.input<typeof SupplierInput>) {
  assertCan(actor, "suppliers.manage");
  const input = SupplierInput.parse(raw);
  const values = {
    name: input.name,
    contactName: input.contactName ?? null,
    phone: input.phone ?? null,
    email: input.email ? input.email : null,
    address: input.address ?? null,
    taxRegistrationNumber: input.taxRegistrationNumber ?? null,
    paymentTermsDays: input.paymentTermsDays,
    notes: input.notes ?? null,
    isActive: input.isActive,
  };

  return db.transaction(async (tx) => {
    let id = input.id;
    if (id) {
      const [before] = await tx.select().from(s.suppliers).where(and(eq(s.suppliers.id, id), eq(s.suppliers.businessId, actor.businessId)));
      if (!before) throw notFound("Supplier");
      await tx.update(s.suppliers).set(values).where(eq(s.suppliers.id, id));
      await audit(tx, actor, { action: "supplier.updated", entityType: "supplier", entityId: id, summary: input.name, before, after: values });
    } else {
      const [row] = await tx.insert(s.suppliers).values({ ...values, businessId: actor.businessId }).returning({ id: s.suppliers.id });
      id = row.id;
      await audit(tx, actor, { action: "supplier.created", entityType: "supplier", entityId: id, summary: input.name });
    }
    return { id };
  });
}

export const SupplierItemInput = z.object({
  id: z.uuid().optional(),
  supplierId: z.uuid(),
  ingredientId: z.uuid(),
  supplierSku: z.string().trim().max(50).nullish(),
  purchaseUnit: z.string().trim().min(1).max(20),
  unitFactor: z.number().positive().max(1_000_000),
  pricePaise: z.number().int().min(0).max(1_000_000_00),
});

export async function saveSupplierItem(db: Db, actor: Actor, raw: z.input<typeof SupplierItemInput>) {
  assertCan(actor, "suppliers.manage");
  const input = SupplierItemInput.parse(raw);

  return db.transaction(async (tx) => {
    const [supplier] = await tx.select().from(s.suppliers).where(and(eq(s.suppliers.id, input.supplierId), eq(s.suppliers.businessId, actor.businessId)));
    if (!supplier) throw notFound("Supplier");

    const [ing] = await tx.select().from(s.ingredients).where(and(eq(s.ingredients.id, input.ingredientId), eq(s.ingredients.businessId, actor.businessId)));
    if (!ing) throw notFound("Ingredient");

    const values = {
      supplierId: input.supplierId,
      ingredientId: input.ingredientId,
      supplierSku: input.supplierSku ?? null,
      purchaseUnit: input.purchaseUnit,
      unitFactor: input.unitFactor,
      pricePaise: input.pricePaise,
      updatedAt: new Date(),
    };

    let id = input.id;
    if (id) {
      const [before] = await tx.select().from(s.supplierItems).where(eq(s.supplierItems.id, id));
      if (!before) throw notFound("Supplier item");
      await tx.update(s.supplierItems).set(values).where(eq(s.supplierItems.id, id));

      if (before.pricePaise !== input.pricePaise) {
        await tx.insert(s.supplierPriceHistory).values({
          supplierItemId: id,
          oldPricePaise: before.pricePaise,
          newPricePaise: input.pricePaise,
          source: "manual",
          actorId: actorUserId(actor),
        });
      }
      await audit(tx, actor, { action: "supplier_item.updated", entityType: "supplier_item", entityId: id, before, after: values });
    } else {
      const [row] = await tx
        .insert(s.supplierItems)
        .values(values)
        .onConflictDoUpdate({
          target: [s.supplierItems.supplierId, s.supplierItems.ingredientId, s.supplierItems.purchaseUnit],
          set: { pricePaise: input.pricePaise, unitFactor: input.unitFactor, supplierSku: input.supplierSku, updatedAt: new Date() },
        })
        .returning({ id: s.supplierItems.id });
      id = row.id;

      await tx.insert(s.supplierPriceHistory).values({
        supplierItemId: id,
        oldPricePaise: null,
        newPricePaise: input.pricePaise,
        source: "manual",
        actorId: actorUserId(actor),
      });

      await audit(tx, actor, { action: "supplier_item.created", entityType: "supplier_item", entityId: id, summary: `${ing.name} @ ₹${input.pricePaise / 100}` });
    }
    return { id };
  });
}

export async function deleteSupplierItem(db: Db, actor: Actor, itemId: string) {
  assertCan(actor, "suppliers.manage");
  return db.transaction(async (tx) => {
    const [item] = await tx
      .select({ id: s.supplierItems.id, supplierId: s.supplierItems.supplierId })
      .from(s.supplierItems)
      .innerJoin(s.suppliers, eq(s.suppliers.id, s.supplierItems.supplierId))
      .where(and(eq(s.supplierItems.id, itemId), eq(s.suppliers.businessId, actor.businessId)));
    if (!item) throw notFound("Supplier item");

    await tx.delete(s.supplierItems).where(eq(s.supplierItems.id, itemId));
    await audit(tx, actor, { action: "supplier_item.deleted", entityType: "supplier_item", entityId: itemId });
    return null;
  });
}

/* ---------------- Purchase Orders ---------------- */

export const POLineInput = z.object({
  ingredientId: z.uuid(),
  purchaseUnit: z.string().trim().min(1).max(20),
  unitFactor: z.number().positive().max(1_000_000),
  quantityOrdered: z.number().positive().max(10_000_000),
  unitPricePaise: z.number().int().min(0).max(1_000_000_00),
});

export const CreatePOInput = z.object({
  supplierId: z.uuid(),
  deliveryLocationId: z.uuid().nullish(),
  expectedOn: z.string().nullish(),
  notes: z.string().trim().max(500).nullish(),
  lines: z.array(POLineInput).min(1, "At least one item is required."),
});

export async function listPurchaseOrders(
  db: DbOrTx,
  businessId: string,
  filter?: { status?: string; supplierId?: string },
) {
  return db
    .select({
      id: s.purchaseOrders.id,
      poNumber: s.purchaseOrders.poNumber,
      supplierId: s.purchaseOrders.supplierId,
      supplierName: s.suppliers.name,
      status: s.purchaseOrders.status,
      deliveryLocationId: s.purchaseOrders.deliveryLocationId,
      deliveryLocationName: s.inventoryLocations.name,
      expectedOn: s.purchaseOrders.expectedOn,
      orderedTotalPaise: s.purchaseOrders.orderedTotalPaise,
      receivedTotalPaise: s.purchaseOrders.receivedTotalPaise,
      createdAt: s.purchaseOrders.createdAt,
    })
    .from(s.purchaseOrders)
    .innerJoin(s.suppliers, eq(s.suppliers.id, s.purchaseOrders.supplierId))
    .leftJoin(s.inventoryLocations, eq(s.inventoryLocations.id, s.purchaseOrders.deliveryLocationId))
    .where(
      and(
        eq(s.purchaseOrders.businessId, businessId),
        filter?.status ? eq(s.purchaseOrders.status, filter.status as "draft" | "pending_approval" | "approved" | "sent" | "partially_received" | "received" | "cancelled" | "closed") : undefined,
        filter?.supplierId ? eq(s.purchaseOrders.supplierId, filter.supplierId) : undefined,
      ),
    )
    .orderBy(desc(s.purchaseOrders.createdAt));
}

export async function getPurchaseOrder(db: DbOrTx, businessId: string, poId: string) {
  const [po] = await db
    .select({
      id: s.purchaseOrders.id,
      poNumber: s.purchaseOrders.poNumber,
      supplierId: s.purchaseOrders.supplierId,
      supplierName: s.suppliers.name,
      supplierPhone: s.suppliers.phone,
      supplierEmail: s.suppliers.email,
      status: s.purchaseOrders.status,
      deliveryLocationId: s.purchaseOrders.deliveryLocationId,
      deliveryLocationName: s.inventoryLocations.name,
      expectedOn: s.purchaseOrders.expectedOn,
      notes: s.purchaseOrders.notes,
      orderedTotalPaise: s.purchaseOrders.orderedTotalPaise,
      receivedTotalPaise: s.purchaseOrders.receivedTotalPaise,
      createdByName: s.users.name,
      createdAt: s.purchaseOrders.createdAt,
    })
    .from(s.purchaseOrders)
    .innerJoin(s.suppliers, eq(s.suppliers.id, s.purchaseOrders.supplierId))
    .leftJoin(s.inventoryLocations, eq(s.inventoryLocations.id, s.purchaseOrders.deliveryLocationId))
    .leftJoin(s.users, eq(s.users.id, s.purchaseOrders.createdBy))
    .where(and(eq(s.purchaseOrders.id, poId), eq(s.purchaseOrders.businessId, businessId)));

  if (!po) throw notFound("Purchase order");

  const lines = await db
    .select({
      id: s.purchaseOrderLines.id,
      ingredientId: s.purchaseOrderLines.ingredientId,
      ingredientName: s.ingredients.name,
      baseUnit: s.ingredients.baseUnit,
      purchaseUnit: s.purchaseOrderLines.purchaseUnit,
      unitFactor: s.purchaseOrderLines.unitFactor,
      quantityOrdered: s.purchaseOrderLines.quantityOrdered,
      quantityReceived: s.purchaseOrderLines.quantityReceived,
      unitPricePaise: s.purchaseOrderLines.unitPricePaise,
    })
    .from(s.purchaseOrderLines)
    .innerJoin(s.ingredients, eq(s.ingredients.id, s.purchaseOrderLines.ingredientId))
    .where(eq(s.purchaseOrderLines.purchaseOrderId, poId));

  const receipts = await db
    .select({
      id: s.goodsReceipts.id,
      supplierDocumentRef: s.goodsReceipts.supplierDocumentRef,
      totalPaise: s.goodsReceipts.totalPaise,
      notes: s.goodsReceipts.notes,
      receivedAt: s.goodsReceipts.receivedAt,
      receivedByName: s.users.name,
    })
    .from(s.goodsReceipts)
    .leftJoin(s.users, eq(s.users.id, s.goodsReceipts.receivedBy))
    .where(eq(s.goodsReceipts.purchaseOrderId, poId))
    .orderBy(desc(s.goodsReceipts.receivedAt));

  return { po, lines, receipts };
}

export async function createPurchaseOrder(db: Db, actor: Actor, raw: z.input<typeof CreatePOInput>) {
  assertCan(actor, "purchasing.manage");
  const input = CreatePOInput.parse(raw);

  return db.transaction(async (tx) => {
    const [supplier] = await tx.select().from(s.suppliers).where(and(eq(s.suppliers.id, input.supplierId), eq(s.suppliers.businessId, actor.businessId)));
    if (!supplier) throw notFound("Supplier");

    // Generate PO Number
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const [{ count }] = await tx
      .select({ count: sql<string>`count(*)` })
      .from(s.purchaseOrders)
      .where(and(eq(s.purchaseOrders.businessId, actor.businessId), sql`${s.purchaseOrders.poNumber} like ${`PO-${dateStr}-%`}`));
    const seq = (parseInt(count) + 1).toString().padStart(3, "0");
    const poNumber = `PO-${dateStr}-${seq}`;

    let totalPaise = 0;
    for (const l of input.lines) {
      totalPaise += Math.round(l.quantityOrdered * l.unitPricePaise);
    }

    const [po] = await tx
      .insert(s.purchaseOrders)
      .values({
        businessId: actor.businessId,
        poNumber,
        supplierId: input.supplierId,
        deliveryLocationId: input.deliveryLocationId ?? null,
        expectedOn: input.expectedOn ? input.expectedOn : null,
        notes: input.notes ?? null,
        orderedTotalPaise: totalPaise,
        status: "draft",
        createdBy: actorUserId(actor),
      })
      .returning();

    await tx.insert(s.purchaseOrderLines).values(
      input.lines.map((l) => ({
        purchaseOrderId: po.id,
        ingredientId: l.ingredientId,
        purchaseUnit: l.purchaseUnit,
        unitFactor: l.unitFactor,
        quantityOrdered: l.quantityOrdered,
        quantityReceived: 0,
        unitPricePaise: l.unitPricePaise,
      })),
    );

    await audit(tx, actor, { action: "po.created", entityType: "purchase_order", entityId: po.id, summary: `${poNumber} (${supplier.name}) — ₹${(totalPaise / 100).toFixed(2)}` });
    return { id: po.id, poNumber };
  });
}

export async function transitionPOStatus(
  db: Db,
  actor: Actor,
  poId: string,
  newStatus: "pending_approval" | "approved" | "sent" | "closed" | "cancelled",
) {
  assertCan(actor, "purchasing.manage");
  return db.transaction(async (tx) => {
    const [po] = await tx.select().from(s.purchaseOrders).where(and(eq(s.purchaseOrders.id, poId), eq(s.purchaseOrders.businessId, actor.businessId))).for("update");
    if (!po) throw notFound("Purchase order");

    const patch: Partial<typeof s.purchaseOrders.$inferInsert> = { status: newStatus };
    if (newStatus === "approved") {
      patch.approvedBy = actorUserId(actor);
      patch.approvedAt = new Date();
    }

    await tx.update(s.purchaseOrders).set(patch).where(eq(s.purchaseOrders.id, poId));
    await audit(tx, actor, { action: `po.${newStatus}`, entityType: "purchase_order", entityId: poId, summary: po.poNumber });
    return { status: newStatus };
  });
}

/* ---------------- Goods Receipt (GRN) ---------------- */

export const ReceiveGoodsLineInput = z.object({
  purchaseOrderLineId: z.uuid().nullish(),
  ingredientId: z.uuid(),
  purchaseUnit: z.string().trim().min(1).max(20),
  unitFactor: z.number().positive().max(1_000_000),
  quantity: z.number().positive().max(10_000_000),
  unitPricePaise: z.number().int().min(0).max(1_000_000_00),
  expiresOn: z.string().nullish(),
});

export const ReceiveGoodsInput = z.object({
  supplierId: z.uuid(),
  purchaseOrderId: z.uuid().nullish(),
  locationId: z.uuid(),
  supplierDocumentRef: z.string().trim().max(80).nullish(),
  notes: z.string().trim().max(500).nullish(),
  lines: z.array(ReceiveGoodsLineInput).min(1, "Receive at least one item."),
  createInvoice: z.boolean().default(false),
  invoiceNumber: z.string().trim().max(80).nullish(),
  invoiceDate: z.string().nullish(),
  dueDate: z.string().nullish(),
  taxPaise: z.number().int().min(0).default(0),
});

export async function receiveGoods(db: Db, actor: Actor, raw: z.input<typeof ReceiveGoodsInput>) {
  assertCan(actor, "purchasing.manage");
  const input = ReceiveGoodsInput.parse(raw);

  return db.transaction(async (tx) => {
    const [loc] = await tx.select().from(s.inventoryLocations).where(and(eq(s.inventoryLocations.id, input.locationId), eq(s.inventoryLocations.businessId, actor.businessId)));
    if (!loc) throw notFound("Delivery location");

    let totalPaise = 0;
    for (const l of input.lines) {
      totalPaise += Math.round(l.quantity * l.unitPricePaise);
    }

    const [grn] = await tx
      .insert(s.goodsReceipts)
      .values({
        businessId: actor.businessId,
        supplierId: input.supplierId,
        purchaseOrderId: input.purchaseOrderId ?? null,
        locationId: input.locationId,
        supplierDocumentRef: input.supplierDocumentRef ?? null,
        totalPaise,
        notes: input.notes ?? null,
        receivedBy: actorUserId(actor),
      })
      .returning();

    for (const l of input.lines) {
      const lineTotalPaise = Math.round(l.quantity * l.unitPricePaise);
      const [grnLine] = await tx
        .insert(s.goodsReceiptLines)
        .values({
          receiptId: grn.id,
          purchaseOrderLineId: l.purchaseOrderLineId ?? null,
          ingredientId: l.ingredientId,
          purchaseUnit: l.purchaseUnit,
          unitFactor: l.unitFactor,
          quantity: l.quantity,
          unitPricePaise: l.unitPricePaise,
          lineTotalPaise,
          expiresOn: l.expiresOn ? l.expiresOn : null,
        })
        .returning();

      // Base unit quantity and cost per base unit
      const baseQty = round3(l.quantity * l.unitFactor);
      const costPerBaseUnit = l.unitFactor > 0 ? l.unitPricePaise / l.unitFactor : l.unitPricePaise;

      // Post inventory movement to stock ledger
      await postMovement(tx, {
        businessId: actor.businessId,
        ingredientId: l.ingredientId,
        locationId: input.locationId,
        type: "purchase_receipt",
        quantity: baseQty,
        unitCostPaise: costPerBaseUnit,
        sourceType: "goods_receipt",
        sourceId: grn.id,
        idempotencyKey: `grn:${grn.id}:${grnLine.id}`,
        reason: `GRN received: doc ${input.supplierDocumentRef || "N/A"}`,
        actorId: actorUserId(actor),
      });

      // Update PO line received quantity if attached to a PO
      if (l.purchaseOrderLineId) {
        await tx
          .update(s.purchaseOrderLines)
          .set({
            quantityReceived: sql`${s.purchaseOrderLines.quantityReceived} + ${l.quantity}`,
          })
          .where(eq(s.purchaseOrderLines.id, l.purchaseOrderLineId));
      }
    }

    // If attached to a PO, update PO status and total received
    if (input.purchaseOrderId) {
      const poLines = await tx.select().from(s.purchaseOrderLines).where(eq(s.purchaseOrderLines.purchaseOrderId, input.purchaseOrderId));
      const allDone = poLines.every((pl) => Number(pl.quantityReceived) >= Number(pl.quantityOrdered));
      await tx
        .update(s.purchaseOrders)
        .set({
          receivedTotalPaise: sql`${s.purchaseOrders.receivedTotalPaise} + ${totalPaise}`,
          status: allDone ? "received" : "partially_received",
        })
        .where(eq(s.purchaseOrders.id, input.purchaseOrderId));
    }

    // Optional invoice creation
    if (input.createInvoice && input.invoiceNumber) {
      await tx.insert(s.purchaseInvoices).values({
        businessId: actor.businessId,
        supplierId: input.supplierId,
        purchaseOrderId: input.purchaseOrderId ?? null,
        receiptId: grn.id,
        invoiceNumber: input.invoiceNumber,
        invoiceDate: input.invoiceDate || new Date().toISOString().slice(0, 10),
        dueDate: input.dueDate ?? null,
        subtotalPaise: totalPaise,
        taxPaise: input.taxPaise,
        totalPaise: totalPaise + input.taxPaise,
        paidPaise: 0,
        status: "unpaid",
        createdBy: actorUserId(actor),
      });
    }

    await audit(tx, actor, { action: "grn.received", entityType: "goods_receipt", entityId: grn.id, summary: `GRN ₹${(totalPaise / 100).toFixed(2)}` });
    return { receiptId: grn.id };
  });
}
