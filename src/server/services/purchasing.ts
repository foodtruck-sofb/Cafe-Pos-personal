import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { actorUserId, assertCan, can, type Actor } from "../actor";
import { audit } from "../audit";
import { forbidden, invalid, isUniqueViolation, notFound } from "../errors";
import { closeLotsWhenEmpty, openStockLot, postMovement, round3 } from "./inventory";
import { getSettings } from "./business";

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
      const [before] = await tx.select().from(s.supplierItems).where(and(eq(s.supplierItems.id, id), eq(s.supplierItems.supplierId, input.supplierId)));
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
  if (newStatus === "approved" && !can(actor, "purchasing.approve")) throw forbidden("Approving purchase orders needs the purchasing approval permission.");
  return db.transaction(async (tx) => {
    const [po] = await tx.select().from(s.purchaseOrders).where(and(eq(s.purchaseOrders.id, poId), eq(s.purchaseOrders.businessId, actor.businessId))).for("update");
    if (!po) throw notFound("Purchase order");
    const allowed: Record<string, string[]> = {
      draft: ["pending_approval", "approved", "cancelled"],
      pending_approval: ["approved", "cancelled"],
      approved: ["sent", "cancelled"],
      sent: ["cancelled", "closed"],
      partially_received: ["closed"],
      received: ["closed"],
      closed: [],
      cancelled: [],
    };
    if (!allowed[po.status]?.includes(newStatus)) throw invalid(`A ${po.status.replace(/_/g, " ")} purchase order can't become ${newStatus.replace(/_/g, " ")}.`);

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
  /** Client-generated key so a double-submitted delivery moves stock and bills once. */
  requestKey: z.string().min(8).max(100).optional(),
});

async function receiptByKey(db: DbOrTx, businessId: string, requestKey: string | undefined) {
  if (!requestKey) return null;
  const [row] = await db.select({ id: s.goodsReceipts.id }).from(s.goodsReceipts).where(and(eq(s.goodsReceipts.businessId, businessId), eq(s.goodsReceipts.requestKey, requestKey)));
  return row ? { receiptId: row.id, duplicate: true as const } : null;
}

export async function receiveGoods(db: Db, actor: Actor, raw: z.input<typeof ReceiveGoodsInput>) {
  assertCan(actor, "purchasing.manage");
  const input = ReceiveGoodsInput.parse(raw);
  const prior = await receiptByKey(db, actor.businessId, input.requestKey);
  if (prior) return prior;
  try {
    return await receiveGoodsTx(db, actor, input);
  } catch (err) {
    // A concurrent submit with the same key won the race: return its receipt.
    if (isUniqueViolation(err)) {
      const dup = await receiptByKey(db, actor.businessId, input.requestKey);
      if (dup) return dup;
    }
    throw err;
  }
}

function receiveGoodsTx(db: Db, actor: Actor, input: z.output<typeof ReceiveGoodsInput>) {
  return db.transaction(async (tx) => {
    const [loc] = await tx.select().from(s.inventoryLocations).where(and(eq(s.inventoryLocations.id, input.locationId), eq(s.inventoryLocations.businessId, actor.businessId)));
    if (!loc) throw notFound("Delivery location");
    const [supplier] = await tx.select({ id: s.suppliers.id }).from(s.suppliers).where(and(eq(s.suppliers.id, input.supplierId), eq(s.suppliers.businessId, actor.businessId)));
    if (!supplier) throw notFound("Supplier");
    const ingredientIds = [...new Set(input.lines.map((l) => l.ingredientId))];
    const owned = await tx.select({ id: s.ingredients.id }).from(s.ingredients).where(and(eq(s.ingredients.businessId, actor.businessId), inArray(s.ingredients.id, ingredientIds)));
    if (owned.length !== ingredientIds.length) throw invalid("Unknown ingredient in delivery.");
    for (const l of input.lines) if (l.expiresOn && !/^\d{4}-\d{2}-\d{2}$/.test(l.expiresOn)) throw invalid("Expiry dates must be YYYY-MM-DD.");

    if (input.purchaseOrderId) {
      const [po] = await tx
        .select()
        .from(s.purchaseOrders)
        .where(and(eq(s.purchaseOrders.id, input.purchaseOrderId), eq(s.purchaseOrders.businessId, actor.businessId)))
        .for("update");
      if (!po) throw notFound("Purchase order");
      if (po.supplierId !== input.supplierId) throw invalid("This purchase order belongs to a different supplier.");
      if (!["approved", "sent", "partially_received"].includes(po.status)) throw invalid(`Can't receive against a ${po.status.replace(/_/g, " ")} purchase order.`);
      const poLineIds = (await tx.select({ id: s.purchaseOrderLines.id }).from(s.purchaseOrderLines).where(eq(s.purchaseOrderLines.purchaseOrderId, po.id))).map((x) => x.id);
      for (const l of input.lines) if (l.purchaseOrderLineId && !poLineIds.includes(l.purchaseOrderLineId)) throw invalid("A delivery line doesn't belong to this purchase order.");
    } else if (input.lines.some((l) => l.purchaseOrderLineId)) {
      throw invalid("Purchase order lines given without a purchase order.");
    }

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
        requestKey: input.requestKey ?? null,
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
      await openStockLot(tx, { businessId: actor.businessId, ingredientId: l.ingredientId, locationId: input.locationId, quantity: baseQty, expiresOn: l.expiresOn ?? null, sourceId: grn.id });

      // Keep the supplier price list current; every change is recorded in price history.
      const [item] = await tx
        .select()
        .from(s.supplierItems)
        .where(and(eq(s.supplierItems.supplierId, input.supplierId), eq(s.supplierItems.ingredientId, l.ingredientId), eq(s.supplierItems.purchaseUnit, l.purchaseUnit)));
      if (!item) {
        const [created] = await tx.insert(s.supplierItems).values({ supplierId: input.supplierId, ingredientId: l.ingredientId, purchaseUnit: l.purchaseUnit, unitFactor: l.unitFactor, pricePaise: l.unitPricePaise }).returning({ id: s.supplierItems.id });
        await tx.insert(s.supplierPriceHistory).values({ supplierItemId: created.id, oldPricePaise: null, newPricePaise: l.unitPricePaise, source: "receipt", actorId: actorUserId(actor) });
      } else if (item.pricePaise !== l.unitPricePaise) {
        await tx.update(s.supplierItems).set({ pricePaise: l.unitPricePaise, updatedAt: new Date() }).where(eq(s.supplierItems.id, item.id));
        await tx.insert(s.supplierPriceHistory).values({ supplierItemId: item.id, oldPricePaise: item.pricePaise, newPricePaise: l.unitPricePaise, source: "receipt", actorId: actorUserId(actor) });
      }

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
    return { receiptId: grn.id, duplicate: false as const };
  });
}

/* ---------------- Supplier Invoices & Payments ---------------- */

export const CreatePurchaseInvoiceInput = z.object({
  supplierId: z.uuid(),
  invoiceNumber: z.string().trim().min(1).max(100),
  invoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").nullish(),
  subtotalPaise: z.number().int().min(0),
  taxPaise: z.number().int().min(0).default(0),
  totalPaise: z.number().int().min(0),
  purchaseOrderId: z.uuid().nullish(),
  receiptId: z.uuid().nullish(),
  attachmentPath: z.string().trim().max(300).nullish(),
  notes: z.string().trim().max(500).nullish(),
});

export async function createPurchaseInvoice(
  db: Db,
  actor: Actor,
  raw: z.input<typeof CreatePurchaseInvoiceInput>,
) {
  if (!can(actor, "suppliers.pay") && !can(actor, "purchasing.manage")) {
    throw forbidden("You need permission to create supplier invoices.");
  }
  const input = CreatePurchaseInvoiceInput.parse(raw);

  const [supplier] = await db
    .select({ id: s.suppliers.id, name: s.suppliers.name })
    .from(s.suppliers)
    .where(and(eq(s.suppliers.id, input.supplierId), eq(s.suppliers.businessId, actor.businessId)));
  if (!supplier) throw notFound("Supplier");

  // Check duplicate invoice number for this supplier
  const [existing] = await db
    .select({ id: s.purchaseInvoices.id })
    .from(s.purchaseInvoices)
    .where(and(eq(s.purchaseInvoices.supplierId, input.supplierId), eq(s.purchaseInvoices.invoiceNumber, input.invoiceNumber)));
  if (existing) {
    throw invalid(`Invoice ${input.invoiceNumber} has already been recorded for ${supplier.name}.`);
  }

  const [invoice] = await db
    .insert(s.purchaseInvoices)
    .values({
      businessId: actor.businessId,
      supplierId: input.supplierId,
      purchaseOrderId: input.purchaseOrderId ?? null,
      receiptId: input.receiptId ?? null,
      invoiceNumber: input.invoiceNumber,
      invoiceDate: input.invoiceDate,
      dueDate: input.dueDate ?? null,
      subtotalPaise: input.subtotalPaise,
      taxPaise: input.taxPaise,
      totalPaise: input.totalPaise,
      paidPaise: 0,
      status: "unpaid",
      attachmentPath: input.attachmentPath ?? null,
      notes: input.notes ?? null,
      createdBy: actorUserId(actor),
    })
    .returning();

  await audit(db, actor, {
    action: "purchase_invoice.created",
    entityType: "purchase_invoice",
    entityId: invoice.id,
    summary: `Invoice ${invoice.invoiceNumber} for ${supplier.name} (₹${(invoice.totalPaise / 100).toFixed(2)})`,
  });

  return invoice;
}

export async function listPurchaseInvoices(
  db: DbOrTx,
  businessId: string,
  filters?: { supplierId?: string; status?: "unpaid" | "partially_paid" | "paid" | "void" },
) {
  const conditions = [eq(s.purchaseInvoices.businessId, businessId)];
  if (filters?.supplierId) {
    conditions.push(eq(s.purchaseInvoices.supplierId, filters.supplierId));
  }
  if (filters?.status) {
    conditions.push(eq(s.purchaseInvoices.status, filters.status));
  }

  const rows = await db
    .select({
      id: s.purchaseInvoices.id,
      businessId: s.purchaseInvoices.businessId,
      supplierId: s.purchaseInvoices.supplierId,
      supplierName: s.suppliers.name,
      purchaseOrderId: s.purchaseInvoices.purchaseOrderId,
      poNumber: s.purchaseOrders.poNumber,
      receiptId: s.purchaseInvoices.receiptId,
      invoiceNumber: s.purchaseInvoices.invoiceNumber,
      invoiceDate: s.purchaseInvoices.invoiceDate,
      dueDate: s.purchaseInvoices.dueDate,
      subtotalPaise: s.purchaseInvoices.subtotalPaise,
      taxPaise: s.purchaseInvoices.taxPaise,
      totalPaise: s.purchaseInvoices.totalPaise,
      paidPaise: s.purchaseInvoices.paidPaise,
      status: s.purchaseInvoices.status,
      attachmentPath: s.purchaseInvoices.attachmentPath,
      notes: s.purchaseInvoices.notes,
      createdAt: s.purchaseInvoices.createdAt,
    })
    .from(s.purchaseInvoices)
    .innerJoin(s.suppliers, eq(s.suppliers.id, s.purchaseInvoices.supplierId))
    .leftJoin(s.purchaseOrders, eq(s.purchaseOrders.id, s.purchaseInvoices.purchaseOrderId))
    .where(and(...conditions))
    .orderBy(desc(s.purchaseInvoices.invoiceDate), desc(s.purchaseInvoices.createdAt));

  return rows;
}

export const RecordSupplierPaymentInput = z.object({
  supplierId: z.uuid(),
  invoiceId: z.uuid().nullish(),
  amountPaise: z.number().int().positive("Payment amount must be greater than zero."),
  method: z.enum(["cash", "bank_transfer", "upi", "cheque", "other"]),
  reference: z.string().trim().max(100).nullish(),
  paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  cashSessionId: z.uuid().nullish(),
});

export async function recordSupplierPayment(
  db: Db,
  actor: Actor,
  raw: z.input<typeof RecordSupplierPaymentInput>,
) {
  if (!can(actor, "suppliers.pay") && !can(actor, "purchasing.manage")) {
    throw forbidden("You need permission to record supplier payments.");
  }
  const input = RecordSupplierPaymentInput.parse(raw);

  const [supplier] = await db
    .select({ id: s.suppliers.id, name: s.suppliers.name })
    .from(s.suppliers)
    .where(and(eq(s.suppliers.id, input.supplierId), eq(s.suppliers.businessId, actor.businessId)));
  if (!supplier) throw notFound("Supplier");

  return db.transaction(async (tx) => {
    let linkedInvoiceNumber: string | null = null;

    if (input.invoiceId) {
      const [invoice] = await tx
        .select()
        .from(s.purchaseInvoices)
        .where(and(eq(s.purchaseInvoices.id, input.invoiceId), eq(s.purchaseInvoices.businessId, actor.businessId)))
        .for("update");
      if (!invoice) throw notFound("Purchase Invoice");
      if (invoice.status === "void") throw invalid("Cannot record payment against a void invoice.");

      const unpaidBalance = invoice.totalPaise - invoice.paidPaise;
      if (input.amountPaise > unpaidBalance) {
        throw invalid(`Payment of ₹${(input.amountPaise / 100).toFixed(2)} exceeds remaining invoice balance of ₹${(unpaidBalance / 100).toFixed(2)}.`);
      }

      const newPaid = invoice.paidPaise + input.amountPaise;
      const newStatus = newPaid >= invoice.totalPaise ? "paid" : "partially_paid";
      await tx
        .update(s.purchaseInvoices)
        .set({ paidPaise: newPaid, status: newStatus })
        .where(eq(s.purchaseInvoices.id, invoice.id));

      linkedInvoiceNumber = invoice.invoiceNumber;
    }

    const [payment] = await tx
      .insert(s.supplierPayments)
      .values({
        businessId: actor.businessId,
        supplierId: input.supplierId,
        invoiceId: input.invoiceId ?? null,
        amountPaise: input.amountPaise,
        method: input.method,
        reference: input.reference ?? null,
        paidOn: input.paidOn,
        cashSessionId: input.cashSessionId ?? null,
        createdBy: actorUserId(actor),
      })
      .returning();

    await audit(tx, actor, {
      action: "supplier_payment.recorded",
      entityType: "supplier_payment",
      entityId: payment.id,
      summary: `Paid ₹${(payment.amountPaise / 100).toFixed(2)} to ${supplier.name} via ${payment.method}${linkedInvoiceNumber ? ` (Inv #${linkedInvoiceNumber})` : ""}`,
    });

    return payment;
  });
}

export async function listSupplierPayments(
  db: DbOrTx,
  businessId: string,
  filters?: { supplierId?: string; invoiceId?: string },
) {
  const conditions = [eq(s.supplierPayments.businessId, businessId)];
  if (filters?.supplierId) {
    conditions.push(eq(s.supplierPayments.supplierId, filters.supplierId));
  }
  if (filters?.invoiceId) {
    conditions.push(eq(s.supplierPayments.invoiceId, filters.invoiceId));
  }

  const rows = await db
    .select({
      id: s.supplierPayments.id,
      businessId: s.supplierPayments.businessId,
      supplierId: s.supplierPayments.supplierId,
      supplierName: s.suppliers.name,
      invoiceId: s.supplierPayments.invoiceId,
      invoiceNumber: s.purchaseInvoices.invoiceNumber,
      amountPaise: s.supplierPayments.amountPaise,
      method: s.supplierPayments.method,
      reference: s.supplierPayments.reference,
      paidOn: s.supplierPayments.paidOn,
      cashSessionId: s.supplierPayments.cashSessionId,
      createdAt: s.supplierPayments.createdAt,
    })
    .from(s.supplierPayments)
    .innerJoin(s.suppliers, eq(s.suppliers.id, s.supplierPayments.supplierId))
    .leftJoin(s.purchaseInvoices, eq(s.purchaseInvoices.id, s.supplierPayments.invoiceId))
    .where(and(...conditions))
    .orderBy(desc(s.supplierPayments.paidOn), desc(s.supplierPayments.createdAt));

  return rows;
}


/* ---------------- Purchase returns ---------------- */

export const PurchaseReturnInput = z.object({
  supplierId: z.uuid(),
  receiptId: z.uuid().nullish(),
  locationId: z.uuid(),
  ingredientId: z.uuid(),
  /** Quantity in the ingredient's base unit. */
  quantity: z.number().positive().max(10_000_000),
  creditPaise: z.number().int().min(0).max(1_000_000_00).default(0),
  reason: z.string().trim().min(3, "Give a reason").max(300),
  requestKey: z.string().min(8).max(100),
});

/** Returns stock to a supplier: removes it through the ledger (at average cost) and records the expected credit. */
export async function createPurchaseReturn(db: Db, actor: Actor, raw: z.input<typeof PurchaseReturnInput>) {
  assertCan(actor, "purchasing.manage");
  const input = PurchaseReturnInput.parse(raw);
  return db.transaction(async (tx) => {
    const [supplier] = await tx.select().from(s.suppliers).where(and(eq(s.suppliers.id, input.supplierId), eq(s.suppliers.businessId, actor.businessId)));
    if (!supplier) throw notFound("Supplier");
    const [loc] = await tx.select().from(s.inventoryLocations).where(and(eq(s.inventoryLocations.id, input.locationId), eq(s.inventoryLocations.businessId, actor.businessId)));
    if (!loc) throw notFound("Inventory location");
    if (input.receiptId) {
      const [grn] = await tx.select().from(s.goodsReceipts).where(and(eq(s.goodsReceipts.id, input.receiptId), eq(s.goodsReceipts.businessId, actor.businessId)));
      if (!grn || grn.supplierId !== input.supplierId) throw invalid("That delivery isn't from this supplier.");
    }
    const settings = await getSettings(tx, actor.businessId);
    const res = await postMovement(tx, {
      businessId: actor.businessId,
      ingredientId: input.ingredientId,
      locationId: input.locationId,
      type: "return_to_supplier",
      quantity: -input.quantity,
      sourceType: "purchase_return",
      sourceId: input.receiptId ?? undefined,
      idempotencyKey: `return:${input.requestKey}`,
      reason: `Returned to ${supplier.name}: ${input.reason}`,
      actorId: actorUserId(actor),
      allowNegative: settings.allowNegativeStock,
    });
    if (!res.applied) return { duplicate: true as const };
    const [row] = await tx
      .insert(s.purchaseReturns)
      .values({ businessId: actor.businessId, supplierId: input.supplierId, receiptId: input.receiptId ?? null, locationId: input.locationId, ingredientId: input.ingredientId, quantity: input.quantity, creditPaise: input.creditPaise, reason: input.reason, createdBy: actorUserId(actor) })
      .returning();
    await closeLotsWhenEmpty(tx, input.ingredientId);
    await audit(tx, actor, { action: "purchase.returned", entityType: "purchase_return", entityId: row.id, summary: `${input.quantity} returned to ${supplier.name}, credit ₹${(input.creditPaise / 100).toFixed(2)}` });
    return { duplicate: false as const, id: row.id };
  });
}

export async function listPurchaseReturns(db: DbOrTx, businessId: string, supplierId?: string) {
  return db
    .select({ r: s.purchaseReturns, supplier: s.suppliers.name, ingredient: s.ingredients.name, unit: s.ingredients.baseUnit })
    .from(s.purchaseReturns)
    .innerJoin(s.suppliers, eq(s.suppliers.id, s.purchaseReturns.supplierId))
    .innerJoin(s.ingredients, eq(s.ingredients.id, s.purchaseReturns.ingredientId))
    .where(and(eq(s.purchaseReturns.businessId, businessId), supplierId ? eq(s.purchaseReturns.supplierId, supplierId) : undefined))
    .orderBy(desc(s.purchaseReturns.createdAt));
}
