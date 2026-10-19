import { and, eq, inArray, sql } from "drizzle-orm";
import type { DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { audit } from "../audit";
import type { Actor } from "../actor";

// Simple RFC-compliant CSV Parser and Generator
export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (inQuotes) {
      if (char === '"') {
        if (nextChar === '"') {
          currentField += '"';
          i++; // Skip escaped quote
        } else {
          inQuotes = false;
        }
      } else {
        currentField += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ",") {
        currentRow.push(currentField.trim());
        currentField = "";
      } else if (char === "\r") {
        // Ignore carriage return
      } else if (char === "\n") {
        currentRow.push(currentField.trim());
        if (currentRow.some((f) => f.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = "";
      } else {
        currentField += char;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((f) => f.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

export function generateCSV(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const formatField = (val: string | number | null | undefined): string => {
    if (val === null || val === undefined) return '""';
    // Neutralise spreadsheet formula injection (=, +, @, tab/CR, or "-" not followed by a number).
    const raw = String(val);
    const str = typeof val === "string" && /^([=+@\t\r]|-(?![\d.]))/.test(raw) ? `'${raw}` : raw;
    if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return `"${str}"`;
  };

  const headerLine = headers.map(formatField).join(",");
  const dataLines = rows.map((row) => row.map(formatField).join(","));
  return [headerLine, ...dataLines].join("\n");
}

/* =====================================================================
 * INGREDIENTS CSV
 * ===================================================================== */

export async function exportIngredientsCSV(db: DbOrTx, businessId: string): Promise<string> {
  const items = await db
    .select()
    .from(s.ingredients)
    .where(eq(s.ingredients.businessId, businessId))
    .orderBy(s.ingredients.name);

  const headers = [
    "Name",
    "SKU",
    "Kind",
    "Base Unit",
    "Category",
    "Avg Cost (INR)",
    "Reorder Level",
    "Reorder Quantity",
  ];

  const rows = items.map((item) => [
    item.name,
    item.sku ?? "",
    item.kind,
    item.baseUnit,
    item.category ?? "",
    ((item.avgCostPaise ?? 0) / 100).toFixed(2),
    item.reorderLevel ?? "",
    item.reorderQuantity ?? "",
  ]);

  return generateCSV(headers, rows);
}

export async function importIngredientsCSV(
  db: DbOrTx,
  businessId: string,
  csvText: string,
): Promise<{ created: number; updated: number; errors: string[] }> {
  const parsed = parseCSV(csvText);
  if (parsed.length < 2) {
    return { created: 0, updated: 0, errors: ["CSV file is empty or missing headers."] };
  }

  const [headers, ...dataRows] = parsed;
  const colIndex = {
    name: headers.findIndex((h) => /^name$/i.test(h)),
    sku: headers.findIndex((h) => /^sku$/i.test(h)),
    kind: headers.findIndex((h) => /^kind$/i.test(h)),
    baseUnit: headers.findIndex((h) => /^(base\s*unit|unit)$/i.test(h)),
    category: headers.findIndex((h) => /^category$/i.test(h)),
    cost: headers.findIndex((h) => /^(avg\s*cost|cost)/i.test(h)),
    reorderLevel: headers.findIndex((h) => /^reorder\s*level$/i.test(h)),
    reorderQty: headers.findIndex((h) => /^reorder\s*quantity$/i.test(h)),
  };

  if (colIndex.name === -1 || colIndex.baseUnit === -1) {
    return {
      created: 0,
      updated: 0,
      errors: ["Missing required columns: 'Name' and 'Base Unit' are required."],
    };
  }

  let created = 0;
  let updated = 0;
  const errors: string[] = [];

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    const name = row[colIndex.name];
    if (!name) continue;

    const rawUnit = (row[colIndex.baseUnit] || "g").toLowerCase();
    const baseUnit = rawUnit === "ml" ? "ml" : rawUnit === "pc" ? "pc" : "g";
    const rawKind = colIndex.kind !== -1 ? (row[colIndex.kind] || "").toLowerCase() : "";
    const kind = rawKind === "packaging" ? "packaging" : rawKind === "supply" ? "supply" : "ingredient";
    const sku = colIndex.sku !== -1 ? row[colIndex.sku] || null : null;
    const category = colIndex.category !== -1 ? row[colIndex.category] || null : null;

    const rawCost = colIndex.cost !== -1 ? parseFloat(row[colIndex.cost]) : 0;
    const avgCostPaise = isNaN(rawCost) ? 0 : Math.round(rawCost * 100);

    const rawReorderLevel = colIndex.reorderLevel !== -1 ? parseFloat(row[colIndex.reorderLevel]) : NaN;
    const reorderLevel = isNaN(rawReorderLevel) ? null : rawReorderLevel;

    const rawReorderQty = colIndex.reorderQty !== -1 ? parseFloat(row[colIndex.reorderQty]) : NaN;
    const reorderQuantity = isNaN(rawReorderQty) ? null : rawReorderQty;

    try {
      const [existing] = await db
        .select({ id: s.ingredients.id })
        .from(s.ingredients)
        .where(
          and(
            eq(s.ingredients.businessId, businessId),
            sql`lower(${s.ingredients.name}) = lower(${name})`,
          ),
        );

      if (existing) {
        await db
          .update(s.ingredients)
          .set({
            sku: sku || undefined,
            kind,
            baseUnit,
            category: category || undefined,
            avgCostPaise: avgCostPaise > 0 ? avgCostPaise : undefined,
            reorderLevel,
            reorderQuantity,
          })
          .where(eq(s.ingredients.id, existing.id));
        updated++;
      } else {
        await db.insert(s.ingredients).values({
          businessId,
          name,
          sku,
          kind,
          baseUnit,
          category,
          avgCostPaise,
          reorderLevel,
          reorderQuantity,
        });
        created++;
      }
    } catch (err) {
      errors.push(`Row ${i + 2} (${name}): ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return { created, updated, errors };
}

/* =====================================================================
 * CATALOG / PRODUCTS CSV
 * ===================================================================== */

export async function exportCatalogCSV(db: DbOrTx, businessId: string): Promise<string> {
  const rows = await db
    .select({
      productName: s.products.name,
      categoryName: s.categories.name,
      description: s.products.description,
      dietaryLabels: s.products.dietaryLabels,
      prepMinutes: s.products.prepMinutes,
      variantName: s.productVariants.name,
      sku: s.productVariants.sku,
      basePricePaise: s.productVariants.basePricePaise,
    })
    .from(s.products)
    .leftJoin(s.categories, eq(s.products.categoryId, s.categories.id))
    .innerJoin(s.productVariants, eq(s.productVariants.productId, s.products.id))
    .where(eq(s.products.businessId, businessId))
    .orderBy(s.categories.name, s.products.name, s.productVariants.sortOrder);

  const headers = [
    "Category",
    "Product Name",
    "Description",
    "Variant Name",
    "SKU",
    "Base Price (INR)",
    "Dietary Labels",
    "Prep Minutes",
  ];

  const csvRows = rows.map((r) => [
    r.categoryName ?? "General",
    r.productName,
    r.description ?? "",
    r.variantName,
    r.sku ?? "",
    ((r.basePricePaise ?? 0) / 100).toFixed(2),
    Array.isArray(r.dietaryLabels) ? r.dietaryLabels.join("; ") : "",
    r.prepMinutes ?? "",
  ]);

  return generateCSV(headers, csvRows);
}

export async function importCatalogCSV(
  db: DbOrTx,
  businessId: string,
  csvText: string,
): Promise<{ created: number; updated: number; errors: string[] }> {
  const parsed = parseCSV(csvText);
  if (parsed.length < 2) {
    return { created: 0, updated: 0, errors: ["CSV file is empty or missing headers."] };
  }

  const [headers, ...dataRows] = parsed;
  const colIndex = {
    category: headers.findIndex((h) => /^category$/i.test(h)),
    productName: headers.findIndex((h) => /^(product\s*name|product|name)$/i.test(h)),
    description: headers.findIndex((h) => /^description$/i.test(h)),
    variantName: headers.findIndex((h) => /^(variant\s*name|variant)$/i.test(h)),
    sku: headers.findIndex((h) => /^sku$/i.test(h)),
    price: headers.findIndex((h) => /^(base\s*price|price)/i.test(h)),
    dietary: headers.findIndex((h) => /^(dietary|dietary\s*labels)$/i.test(h)),
    prep: headers.findIndex((h) => /^(prep\s*minutes|prep)$/i.test(h)),
  };

  if (colIndex.productName === -1) {
    return { created: 0, updated: 0, errors: ["Missing required column: 'Product Name'."] };
  }

  let created = 0;
  let updated = 0;
  const errors: string[] = [];

  // Cache categories
  const categories = await db
    .select({ id: s.categories.id, name: s.categories.name })
    .from(s.categories)
    .where(eq(s.categories.businessId, businessId));

  const categoryMap = new Map(categories.map((c) => [c.name.toLowerCase(), c.id]));

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    const productName = row[colIndex.productName];
    if (!productName) continue;

    const catName = colIndex.category !== -1 && row[colIndex.category] ? row[colIndex.category].trim() : "General";
    let categoryId = categoryMap.get(catName.toLowerCase());

    if (!categoryId) {
      const [newCat] = await db
        .insert(s.categories)
        .values({
          businessId,
          name: catName,
        })
        .returning({ id: s.categories.id });
      categoryId = newCat.id;
      categoryMap.set(catName.toLowerCase(), categoryId);
    }

    const description = colIndex.description !== -1 ? row[colIndex.description] || null : null;
    const variantName = colIndex.variantName !== -1 && row[colIndex.variantName] ? row[colIndex.variantName] : "Regular";
    const sku = colIndex.sku !== -1 ? row[colIndex.sku] || null : null;

    const rawPrice = colIndex.price !== -1 ? parseFloat(row[colIndex.price]) : 0;
    const basePricePaise = isNaN(rawPrice) ? 0 : Math.round(rawPrice * 100);

    const rawPrep = colIndex.prep !== -1 ? parseInt(row[colIndex.prep], 10) : NaN;
    const prepMinutes = isNaN(rawPrep) ? null : rawPrep;

    const dietaryLabels =
      colIndex.dietary !== -1 && row[colIndex.dietary]
        ? row[colIndex.dietary]
            .split(/[;,]/)
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

    try {
      // Find or create product
      let [product] = await db
        .select({ id: s.products.id })
        .from(s.products)
        .where(
          and(
            eq(s.products.businessId, businessId),
            sql`lower(${s.products.name}) = lower(${productName})`,
          ),
        );

      if (!product) {
        [product] = await db
          .insert(s.products)
          .values({
            businessId,
            categoryId,
            name: productName,
            description,
            dietaryLabels,
            prepMinutes,
          })
          .returning({ id: s.products.id });
      } else {
        await db
          .update(s.products)
          .set({
            categoryId,
            description: description || undefined,
            prepMinutes: prepMinutes || undefined,
            dietaryLabels: dietaryLabels.length > 0 ? dietaryLabels : undefined,
          })
          .where(eq(s.products.id, product.id));
      }

      // Find or create variant
      const [variant] = await db
        .select({ id: s.productVariants.id })
        .from(s.productVariants)
        .where(
          and(
            eq(s.productVariants.productId, product.id),
            sql`lower(${s.productVariants.name}) = lower(${variantName})`,
          ),
        );

      if (variant) {
        await db
          .update(s.productVariants)
          .set({
            sku: sku || undefined,
            basePricePaise,
            priceIsDemo: false,
          })
          .where(eq(s.productVariants.id, variant.id));
        updated++;
      } else {
        await db.insert(s.productVariants).values({
          productId: product.id,
          name: variantName,
          sku,
          basePricePaise,
          priceIsDemo: false,
        });
        created++;
      }
    } catch (err) {
      errors.push(`Row ${i + 2} (${productName}): ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return { created, updated, errors };
}

/* =====================================================================
 * SUPPLIERS CSV
 * ===================================================================== */

export async function exportSuppliersCSV(db: DbOrTx, businessId: string): Promise<string> {
  const items = await db
    .select()
    .from(s.suppliers)
    .where(eq(s.suppliers.businessId, businessId))
    .orderBy(s.suppliers.name);

  const headers = [
    "Supplier Name",
    "Contact Person",
    "Phone",
    "Email",
    "GSTIN",
    "Payment Terms Days",
    "Address",
  ];

  const rows = items.map((item) => [
    item.name,
    item.contactName ?? "",
    item.phone ?? "",
    item.email ?? "",
    item.taxRegistrationNumber ?? "",
    item.paymentTermsDays,
    item.address ?? "",
  ]);

  return generateCSV(headers, rows);
}

export async function importSuppliersCSV(
  db: DbOrTx,
  businessId: string,
  csvText: string,
): Promise<{ created: number; updated: number; errors: string[] }> {
  const parsed = parseCSV(csvText);
  if (parsed.length < 2) {
    return { created: 0, updated: 0, errors: ["CSV file is empty or missing headers."] };
  }

  const [headers, ...dataRows] = parsed;
  const colIndex = {
    name: headers.findIndex((h) => /^(supplier\s*name|name)$/i.test(h)),
    contact: headers.findIndex((h) => /^(contact|contact\s*person|contact\s*name)$/i.test(h)),
    phone: headers.findIndex((h) => /^phone$/i.test(h)),
    email: headers.findIndex((h) => /^email$/i.test(h)),
    gstin: headers.findIndex((h) => /^(gstin|tax|tax\s*id)$/i.test(h)),
    terms: headers.findIndex((h) => /^(payment\s*terms|terms)$/i.test(h)),
    address: headers.findIndex((h) => /^address$/i.test(h)),
  };

  if (colIndex.name === -1) {
    return { created: 0, updated: 0, errors: ["Missing required column: 'Supplier Name'."] };
  }

  let created = 0;
  let updated = 0;
  const errors: string[] = [];

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    const name = row[colIndex.name];
    if (!name) continue;

    const contactName = colIndex.contact !== -1 ? row[colIndex.contact] || null : null;
    const phone = colIndex.phone !== -1 ? row[colIndex.phone] || null : null;
    const email = colIndex.email !== -1 ? row[colIndex.email] || null : null;
    const taxRegistrationNumber = colIndex.gstin !== -1 ? row[colIndex.gstin] || null : null;
    const address = colIndex.address !== -1 ? row[colIndex.address] || null : null;
    const rawTerms = colIndex.terms !== -1 ? parseInt(row[colIndex.terms], 10) : 0;
    const paymentTermsDays = isNaN(rawTerms) ? 0 : rawTerms;

    try {
      const [existing] = await db
        .select({ id: s.suppliers.id })
        .from(s.suppliers)
        .where(
          and(
            eq(s.suppliers.businessId, businessId),
            sql`lower(${s.suppliers.name}) = lower(${name})`,
          ),
        );

      if (existing) {
        await db
          .update(s.suppliers)
          .set({
            contactName: contactName || undefined,
            phone: phone || undefined,
            email: email || undefined,
            taxRegistrationNumber: taxRegistrationNumber || undefined,
            paymentTermsDays,
            address: address || undefined,
          })
          .where(eq(s.suppliers.id, existing.id));
        updated++;
      } else {
        await db.insert(s.suppliers).values({
          businessId,
          name,
          contactName,
          phone,
          email,
          taxRegistrationNumber,
          paymentTermsDays,
          address,
        });
        created++;
      }
    } catch (err) {
      errors.push(`Row ${i + 2} (${name}): ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return { created, updated, errors };
}

/* =====================================================================
 * FULL DATABASE JSON EXPORT
 * ===================================================================== */

export async function exportAllBusinessData(db: DbOrTx, businessId: string): Promise<Record<string, unknown>> {
  const [
    businessRows,
    categoryRows,
    productRows,
    variantRows,
    ingredientRows,
    supplierRows,
    channelRows,
    ruleRows,
    promotionRows,
    truckRows,
  ] = await Promise.all([
    db.select().from(s.businesses).where(eq(s.businesses.id, businessId)),
    db.select().from(s.categories).where(eq(s.categories.businessId, businessId)),
    db.select().from(s.products).where(eq(s.products.businessId, businessId)),
    db
      .select()
      .from(s.productVariants)
      .innerJoin(s.products, eq(s.productVariants.productId, s.products.id))
      .where(eq(s.products.businessId, businessId)),
    db.select().from(s.ingredients).where(eq(s.ingredients.businessId, businessId)),
    db.select().from(s.suppliers).where(eq(s.suppliers.businessId, businessId)),
    db.select().from(s.salesChannels).where(eq(s.salesChannels.businessId, businessId)),
    db.select().from(s.pricingRules).where(eq(s.pricingRules.businessId, businessId)),
    db.select().from(s.coupons).where(eq(s.coupons.businessId, businessId)),
    db.select().from(s.trucks).where(eq(s.trucks.businessId, businessId)),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    version: "1.0",
    business: businessRows[0] ?? null,
    counts: {
      categories: categoryRows.length,
      products: productRows.length,
      variants: variantRows.length,
      ingredients: ingredientRows.length,
      suppliers: supplierRows.length,
      channels: channelRows.length,
      pricingRules: ruleRows.length,
      promotions: promotionRows.length,
      trucks: truckRows.length,
    },
    categories: categoryRows,
    products: productRows,
    variants: variantRows.map((v) => v.product_variants),
    ingredients: ingredientRows,
    suppliers: supplierRows,
    channels: channelRows,
    pricingRules: ruleRows,
    promotions: promotionRows,
    trucks: truckRows,
  };
}

/* =====================================================================
 * PURGE DEMO DATA
 * ===================================================================== */

export async function purgeDemoData(
  db: DbOrTx,
  actor: Actor,
): Promise<{ deletedOrders: number; deletedPayments: number }> {
  // Authorization safeguard: only business owners or users with settings.manage permission
  if (actor.kind !== "user" || (!actor.isOwner && !actor.permissions.has("settings.manage"))) {
    throw new Error("Unauthorized: Only business owners or authorized managers can purge demo data.");
  }

  const executePurge = async (tx: DbOrTx) => {
    // 1. Count and find orders for this business
    const ordersToDelete = await tx
      .select({ id: s.orders.id })
      .from(s.orders)
      .where(eq(s.orders.businessId, actor.businessId));

    const orderCount = ordersToDelete.length;
    const orderIds = ordersToDelete.map((o) => o.id);

    if (orderIds.length > 0) {
      // Find order item IDs
      const items = await tx
        .select({ id: s.orderItems.id })
        .from(s.orderItems)
        .where(inArray(s.orderItems.orderId, orderIds));
      const itemIds = items.map((i) => i.id);

      if (itemIds.length > 0) {
        await tx.delete(s.orderItemModifiers).where(inArray(s.orderItemModifiers.orderItemId, itemIds));
      }

      // Delete dependent order tables
      await tx.delete(s.orderTaxes).where(inArray(s.orderTaxes.orderId, orderIds));
      await tx.delete(s.orderCharges).where(inArray(s.orderCharges.orderId, orderIds));
      await tx.delete(s.orderFeeEstimates).where(inArray(s.orderFeeEstimates.orderId, orderIds));
      await tx.delete(s.orderStatusHistory).where(inArray(s.orderStatusHistory.orderId, orderIds));
      await tx.delete(s.refunds).where(inArray(s.refunds.orderId, orderIds));
      await tx.delete(s.orderItems).where(inArray(s.orderItems.orderId, orderIds));

      // Nullify order references from settlement lines
      await tx
        .update(s.settlementLines)
        .set({ orderId: null })
        .where(inArray(s.settlementLines.orderId, orderIds));

      // Delete payments and orders
      await tx.delete(s.payments).where(eq(s.payments.businessId, actor.businessId));
      await tx.delete(s.orders).where(eq(s.orders.businessId, actor.businessId));
    } else {
      await tx.delete(s.payments).where(eq(s.payments.businessId, actor.businessId));
    }

    // 2. Cash Sessions and Cash Movements
    const sessions = await tx
      .select({ id: s.cashSessions.id })
      .from(s.cashSessions)
      .where(eq(s.cashSessions.businessId, actor.businessId));
    const sessionIds = sessions.map((cs) => cs.id);
    if (sessionIds.length > 0) {
      await tx.delete(s.cashMovements).where(inArray(s.cashMovements.cashSessionId, sessionIds));
    }
    await tx.delete(s.cashSessions).where(eq(s.cashSessions.businessId, actor.businessId));

    // 3. Stock Movements, Lots, Counts, and Levels
    await tx.delete(s.stockMovements).where(eq(s.stockMovements.businessId, actor.businessId));
    await tx.delete(s.stockLots).where(eq(s.stockLots.businessId, actor.businessId));

    const counts = await tx
      .select({ id: s.stockCounts.id })
      .from(s.stockCounts)
      .where(eq(s.stockCounts.businessId, actor.businessId));
    const countIds = counts.map((c) => c.id);
    if (countIds.length > 0) {
      await tx.delete(s.stockCountLines).where(inArray(s.stockCountLines.countId, countIds));
    }
    await tx.delete(s.stockCounts).where(eq(s.stockCounts.businessId, actor.businessId));

    // Reset stock levels for this business's ingredients
    const ings = await tx
      .select({ id: s.ingredients.id })
      .from(s.ingredients)
      .where(eq(s.ingredients.businessId, actor.businessId));
    const ingIds = ings.map((i) => i.id);
    if (ingIds.length > 0) {
      await tx.delete(s.stockLevels).where(inArray(s.stockLevels.ingredientId, ingIds));
    }

    // 4. Purchasing Records: Goods Receipts, POs, Invoices, Payments, Returns
    await tx.delete(s.purchaseReturns).where(eq(s.purchaseReturns.businessId, actor.businessId));
    await tx.delete(s.supplierPayments).where(eq(s.supplierPayments.businessId, actor.businessId));
    await tx.delete(s.purchaseInvoices).where(eq(s.purchaseInvoices.businessId, actor.businessId));

    const receipts = await tx
      .select({ id: s.goodsReceipts.id })
      .from(s.goodsReceipts)
      .where(eq(s.goodsReceipts.businessId, actor.businessId));
    const receiptIds = receipts.map((r) => r.id);
    if (receiptIds.length > 0) {
      await tx.delete(s.goodsReceiptLines).where(inArray(s.goodsReceiptLines.receiptId, receiptIds));
    }
    await tx.delete(s.goodsReceipts).where(eq(s.goodsReceipts.businessId, actor.businessId));

    const pos = await tx
      .select({ id: s.purchaseOrders.id })
      .from(s.purchaseOrders)
      .where(eq(s.purchaseOrders.businessId, actor.businessId));
    const poIds = pos.map((p) => p.id);
    if (poIds.length > 0) {
      await tx.delete(s.purchaseOrderLines).where(inArray(s.purchaseOrderLines.purchaseOrderId, poIds));
    }
    await tx.delete(s.purchaseOrders).where(eq(s.purchaseOrders.businessId, actor.businessId));

    // 5. Expenses and Settlements
    await tx.delete(s.expenses).where(eq(s.expenses.businessId, actor.businessId));

    const allSettlements = await tx
      .select({ id: s.settlements.id })
      .from(s.settlements)
      .where(eq(s.settlements.businessId, actor.businessId));
    const settlementIds = allSettlements.map((st) => st.id);
    if (settlementIds.length > 0) {
      await tx.delete(s.settlementLines).where(inArray(s.settlementLines.settlementId, settlementIds));
    }
    await tx.delete(s.settlements).where(eq(s.settlements.businessId, actor.businessId));

    // 6. Webhook events and logs
    await tx.delete(s.webhookEvents).where(eq(s.webhookEvents.businessId, actor.businessId));
    await tx.delete(s.integrationLogs).where(eq(s.integrationLogs.businessId, actor.businessId));

    // 7. Reset demo price flag on product variants
    const products = await tx
      .select({ id: s.products.id })
      .from(s.products)
      .where(eq(s.products.businessId, actor.businessId));
    const productIds = products.map((p) => p.id);
    if (productIds.length > 0) {
      await tx
        .update(s.productVariants)
        .set({ priceIsDemo: false })
        .where(inArray(s.productVariants.productId, productIds));
    }

    // 8. Record audit log
    await audit(tx, actor, {
      action: "data.purge_demo",
      entityType: "business",
      entityId: actor.businessId,
      summary: `Purged demo transactions (${orderCount} orders, cash sessions, stock movements, and test logs deleted)`,
    });

    return { deletedOrders: orderCount, deletedPayments: orderCount };
  };

  if ("transaction" in db && typeof db.transaction === "function") {
    return db.transaction((tx) => executePurge(tx));
  }
  return executePurge(db);
}
