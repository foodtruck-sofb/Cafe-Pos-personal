import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, numeric, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { businessRef, createdAt, id, ts, users } from "./core";
import { ingredients, inventoryLocations } from "./inventory";

const qty = (name: string) => numeric(name, { precision: 14, scale: 3, mode: "number" });

export const suppliers = pgTable("suppliers", {
  id: id(),
  businessId: businessRef(),
  name: text("name").notNull(),
  contactName: text("contact_name"),
  phone: text("phone"),
  email: text("email"),
  address: text("address"),
  taxRegistrationNumber: text("tax_registration_number"),
  paymentTermsDays: integer("payment_terms_days").notNull().default(0),
  notes: text("notes"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
});

/** What a supplier sells and at what price, in a purchase unit (e.g. 1 kg = 1000 g). */
export const supplierItems = pgTable(
  "supplier_items",
  {
    id: id(),
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id),
    ingredientId: uuid("ingredient_id")
      .notNull()
      .references(() => ingredients.id),
    supplierSku: text("supplier_sku"),
    purchaseUnit: text("purchase_unit").notNull(),
    unitFactor: qty("unit_factor").notNull(),
    pricePaise: integer("price_paise").notNull(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("supplier_item_uq").on(t.supplierId, t.ingredientId, t.purchaseUnit),
    check("supplier_item_factor_ck", sql`${t.unitFactor} > 0`),
  ],
);

export const supplierPriceHistory = pgTable("supplier_price_history", {
  id: id(),
  supplierItemId: uuid("supplier_item_id")
    .notNull()
    .references(() => supplierItems.id, { onDelete: "cascade" }),
  oldPricePaise: integer("old_price_paise"),
  newPricePaise: integer("new_price_paise").notNull(),
  source: text("source").$type<"manual" | "receipt" | "invoice" | "import">().notNull(),
  actorId: uuid("actor_id").references(() => users.id),
  createdAt: createdAt(),
});

export const purchaseOrders = pgTable(
  "purchase_orders",
  {
    id: id(),
    businessId: businessRef(),
    poNumber: text("po_number").notNull(),
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id),
    status: text("status")
      .$type<"draft" | "pending_approval" | "approved" | "sent" | "partially_received" | "received" | "closed" | "cancelled">()
      .notNull()
      .default("draft"),
    deliveryLocationId: uuid("delivery_location_id").references(() => inventoryLocations.id),
    expectedOn: date("expected_on"),
    notes: text("notes"),
    orderedTotalPaise: integer("ordered_total_paise").notNull().default(0),
    receivedTotalPaise: integer("received_total_paise").notNull().default(0),
    createdBy: uuid("created_by").references(() => users.id),
    approvedBy: uuid("approved_by").references(() => users.id),
    approvedAt: ts("approved_at"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("po_number_uq").on(t.businessId, t.poNumber)],
);

export const purchaseOrderLines = pgTable(
  "purchase_order_lines",
  {
    id: id(),
    purchaseOrderId: uuid("purchase_order_id")
      .notNull()
      .references(() => purchaseOrders.id, { onDelete: "cascade" }),
    ingredientId: uuid("ingredient_id")
      .notNull()
      .references(() => ingredients.id),
    purchaseUnit: text("purchase_unit").notNull(),
    unitFactor: qty("unit_factor").notNull(),
    quantityOrdered: qty("quantity_ordered").notNull(),
    quantityReceived: qty("quantity_received").notNull().default(0),
    unitPricePaise: integer("unit_price_paise").notNull(),
  },
  (t) => [check("po_line_qty_ck", sql`${t.quantityOrdered} > 0 and ${t.quantityReceived} >= 0`)],
);

export const goodsReceipts = pgTable("goods_receipts", {
  id: id(),
  businessId: businessRef(),
  supplierId: uuid("supplier_id")
    .notNull()
    .references(() => suppliers.id),
  purchaseOrderId: uuid("purchase_order_id").references(() => purchaseOrders.id),
  locationId: uuid("location_id")
    .notNull()
    .references(() => inventoryLocations.id),
  supplierDocumentRef: text("supplier_document_ref"),
  totalPaise: integer("total_paise").notNull().default(0),
  notes: text("notes"),
  receivedBy: uuid("received_by").references(() => users.id),
  receivedAt: ts("received_at").notNull().defaultNow(),
  /** Client-generated key so a double-submitted delivery is received once. */
  requestKey: text("request_key"),
}, (t) => [uniqueIndex("goods_receipt_request_uq").on(t.businessId, t.requestKey)]);

export const goodsReceiptLines = pgTable(
  "goods_receipt_lines",
  {
    id: id(),
    receiptId: uuid("receipt_id")
      .notNull()
      .references(() => goodsReceipts.id, { onDelete: "cascade" }),
    purchaseOrderLineId: uuid("purchase_order_line_id").references(() => purchaseOrderLines.id),
    ingredientId: uuid("ingredient_id")
      .notNull()
      .references(() => ingredients.id),
    purchaseUnit: text("purchase_unit").notNull(),
    unitFactor: qty("unit_factor").notNull(),
    quantity: qty("quantity").notNull(),
    unitPricePaise: integer("unit_price_paise").notNull(),
    lineTotalPaise: integer("line_total_paise").notNull(),
    expiresOn: date("expires_on"),
  },
  (t) => [check("grn_line_qty_ck", sql`${t.quantity} > 0`)],
);

export const purchaseInvoices = pgTable(
  "purchase_invoices",
  {
    id: id(),
    businessId: businessRef(),
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id),
    purchaseOrderId: uuid("purchase_order_id").references(() => purchaseOrders.id),
    receiptId: uuid("receipt_id").references(() => goodsReceipts.id),
    invoiceNumber: text("invoice_number").notNull(),
    invoiceDate: date("invoice_date").notNull(),
    dueDate: date("due_date"),
    subtotalPaise: integer("subtotal_paise").notNull(),
    taxPaise: integer("tax_paise").notNull().default(0),
    totalPaise: integer("total_paise").notNull(),
    paidPaise: integer("paid_paise").notNull().default(0),
    status: text("status").$type<"unpaid" | "partially_paid" | "paid" | "void">().notNull().default("unpaid"),
    attachmentPath: text("attachment_path"),
    notes: text("notes"),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("purchase_invoice_uq").on(t.supplierId, t.invoiceNumber),
    index("purchase_invoice_due_idx").on(t.businessId, t.status, t.dueDate),
  ],
);

export const supplierPayments = pgTable(
  "supplier_payments",
  {
    id: id(),
    businessId: businessRef(),
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id),
    invoiceId: uuid("invoice_id").references(() => purchaseInvoices.id),
    amountPaise: integer("amount_paise").notNull(),
    method: text("method").notNull(),
    reference: text("reference"),
    paidOn: date("paid_on").notNull(),
    cashSessionId: uuid("cash_session_id"),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [check("supplier_payment_ck", sql`${t.amountPaise} > 0`)],
);

export const purchaseReturns = pgTable("purchase_returns", {
  id: id(),
  businessId: businessRef(),
  supplierId: uuid("supplier_id")
    .notNull()
    .references(() => suppliers.id),
  receiptId: uuid("receipt_id").references(() => goodsReceipts.id),
  locationId: uuid("location_id")
    .notNull()
    .references(() => inventoryLocations.id),
  ingredientId: uuid("ingredient_id")
    .notNull()
    .references(() => ingredients.id),
  quantity: qty("quantity").notNull(),
  creditPaise: integer("credit_paise").notNull().default(0),
  reason: text("reason").notNull(),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: createdAt(),
});
