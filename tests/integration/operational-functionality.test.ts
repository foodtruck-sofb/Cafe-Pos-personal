import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { freshDb, setupBusiness } from "../helpers/db";
import type { Db } from "@/server/db/create";
import type { UserActor } from "@/server/actor";
import {
  createPurchaseInvoice,
  listPurchaseInvoices,
  recordSupplierPayment,
  listSupplierPayments,
  saveSupplier,
} from "@/server/services/purchasing";
import { sniff, getStorageDriver } from "@/server/uploads";
import { swiggyAdapter, zomatoAdapter } from "@/server/services/integrations/marketplace";
import { AppError } from "@/server/errors";

let db: Db;
let owner: UserActor;
let unauthorizedStaff: UserActor;
let supplierId: string;

beforeAll(async () => {
  db = await freshDb();
  (globalThis as unknown as { __ftDb?: Db }).__ftDb = db;
  const ctx = await setupBusiness(db, { importMenu: true });
  owner = ctx.owner;

  unauthorizedStaff = {
    kind: "user",
    userId: "staff-unauthorized",
    businessId: owner.businessId,
    name: "Staff",
    email: "staff@test.com",
    isOwner: false,
    permissions: new Set(["pos.operate", "kitchen.operate"]),
    sessionId: "sess-staff",
  };

  // Create a supplier
  const sup = await saveSupplier(db, owner, {
    name: "Apex Dairy Supplies",
    contactName: "Ramesh Sharma",
    phone: "+91 98765 43210",
    email: "orders@apexdairy.test",
    paymentTermsDays: 15,
  });
  supplierId = sup.id;
});

describe("Phase 4 Operational Functionality & Boundary Auditing", () => {
  describe("Supplier Invoices and Payment Ledger", () => {
    let invoiceId: string;

    it("creates a purchase invoice and rejects unauthorized access or duplicates", async () => {
      // 1. Unauthorized staff is rejected
      await expect(
        createPurchaseInvoice(db, unauthorizedStaff, {
          supplierId,
          invoiceNumber: "INV-2026-001",
          invoiceDate: "2026-10-15",
          subtotalPaise: 100000,
          taxPaise: 5000,
          totalPaise: 105000,
        }),
      ).rejects.toThrow("permission");

      // 2. Owner creates purchase invoice
      const invoice = await createPurchaseInvoice(db, owner, {
        supplierId,
        invoiceNumber: "INV-2026-001",
        invoiceDate: "2026-10-15",
        dueDate: "2026-10-30",
        subtotalPaise: 100000,
        taxPaise: 5000,
        totalPaise: 105000,
        notes: "Monthly butter & paneer supply",
      });

      expect(invoice.id).toBeDefined();
      expect(invoice.invoiceNumber).toBe("INV-2026-001");
      expect(invoice.status).toBe("unpaid");
      expect(invoice.paidPaise).toBe(0);
      expect(invoice.totalPaise).toBe(105000);
      invoiceId = invoice.id;

      // 3. Duplicate invoice number for the same supplier is rejected
      await expect(
        createPurchaseInvoice(db, owner, {
          supplierId,
          invoiceNumber: "INV-2026-001",
          invoiceDate: "2026-10-16",
          subtotalPaise: 50000,
          taxPaise: 2500,
          totalPaise: 52500,
        }),
      ).rejects.toThrow("already been recorded");
    });

    it("records supplier payments and updates invoice settlement status atomically", async () => {
      // 1. Partial payment (₹450.00 / 45,000 paise)
      const pay1 = await recordSupplierPayment(db, owner, {
        supplierId,
        invoiceId,
        amountPaise: 45000,
        method: "bank_transfer",
        reference: "NEFT-12345678",
        paidOn: "2026-10-16",
      });

      expect(pay1.id).toBeDefined();
      expect(pay1.amountPaise).toBe(45000);

      // Verify invoice updated to partially_paid
      const [invAfterPay1] = await listPurchaseInvoices(db, owner.businessId, { supplierId });
      expect(invAfterPay1.status).toBe("partially_paid");
      expect(invAfterPay1.paidPaise).toBe(45000);

      // 2. Overpayment attempt exceeding remaining unpaid balance is rejected
      // Remaining is 105,000 - 45,000 = 60,000 paise
      await expect(
        recordSupplierPayment(db, owner, {
          supplierId,
          invoiceId,
          amountPaise: 65000, // 5,000 over
          method: "bank_transfer",
          paidOn: "2026-10-17",
        }),
      ).rejects.toThrow("exceeds remaining invoice balance");

      // 3. Final payment settling invoice balance (₹600.00 / 60,000 paise)
      const pay2 = await recordSupplierPayment(db, owner, {
        supplierId,
        invoiceId,
        amountPaise: 60000,
        method: "upi",
        reference: "UPI/39485729104",
        paidOn: "2026-10-17",
      });

      expect(pay2.id).toBeDefined();

      // Verify invoice updated to fully paid
      const [invAfterPay2] = await listPurchaseInvoices(db, owner.businessId, { supplierId });
      expect(invAfterPay2.status).toBe("paid");
      expect(invAfterPay2.paidPaise).toBe(105000);

      // Verify payment ledger queries
      const payments = await listSupplierPayments(db, owner.businessId, { supplierId });
      expect(payments.length).toBe(2);
      expect(payments.reduce((acc, p) => acc + p.amountPaise, 0)).toBe(105000);
    });
  });

  describe("Cloud & Local Image Storage Sniffing", () => {
    it("detects magic bytes accurately and defaults to local driver when S3 is unconfigured", () => {
      // Storage driver defaults to local when S3 env vars are unset
      expect(getStorageDriver()).toBe("local");

      // PNG magic bytes: 0x89 0x50 0x4E 0x47
      const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      expect(sniff(pngBytes)).toBe("png");

      // JPEG magic bytes: 0xFF 0xD8 0xFF
      const jpgBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
      expect(sniff(jpgBytes)).toBe("jpg");

      // WebP magic bytes: RIFF....WEBP
      const webpBytes = new Uint8Array([
        0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
      ]);
      expect(sniff(webpBytes)).toBe("webp");

      // PDF magic bytes: %PDF
      const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e]);
      expect(sniff(pdfBytes)).toBe("pdf");

      // Malicious or invalid file (e.g. bash script or ELF executable disguised as image)
      const fakeBytes = new Uint8Array([0x23, 0x21, 0x2f, 0x62, 0x69, 0x6e]); // #!/bin
      expect(sniff(fakeBytes)).toBeNull();
    });
  });

  describe("Marketplace Connectivity Architecture & Honesty Boundary", () => {
    it("retains disconnected/unverified state for Swiggy and Zomato without fabricating live sync", async () => {
      // Swiggy adapter
      expect(swiggyAdapter.id).toBe("swiggy");
      expect(swiggyAdapter.implementedCapabilities).toEqual([]);

      const swiggyCheck = await swiggyAdapter.verifyConnection({ apiKey: "test" });
      expect(swiggyCheck.ok).toBe(false);
      expect(swiggyCheck.detail).toContain("no verified Swiggy partner API specification is configured");

      const swiggyPrices = await swiggyAdapter.publishPrices(db, owner.businessId, [
        { batchItemId: "item-1", itemId: "v-1", itemType: "variant", pricePaise: 12000 },
      ]);
      expect(swiggyPrices[0].status).toBe("manual_action_required");

      // Zomato adapter
      expect(zomatoAdapter.id).toBe("zomato");
      expect(zomatoAdapter.implementedCapabilities).toEqual([]);

      const zomatoCheck = await zomatoAdapter.verifyConnection({ apiKey: "test" });
      expect(zomatoCheck.ok).toBe(false);
      expect(zomatoCheck.detail).toContain("no verified Zomato partner API specification is configured");

      const zomatoPrices = await zomatoAdapter.publishPrices(db, owner.businessId, [
        { batchItemId: "item-2", itemId: "v-2", itemType: "variant", pricePaise: 17000 },
      ]);
      expect(zomatoPrices[0].status).toBe("manual_action_required");
    });
  });
});

