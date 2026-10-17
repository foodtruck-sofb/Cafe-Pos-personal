import type { ProviderAdapter } from "./registry";

/**
 * Direct UPI QR (Personal or Merchant VPA) Adapter.
 * Enables food truck owners to accept UPI payments directly into their personal or business
 * bank account with ZERO payment gateway fees (0% MDR).
 * Generates an NPCI-compliant UPI deep-link QR code with exact payable amounts for Google Pay,
 * PhonePe, Paytm, CRED, BHIM, and Navi.
 */
export const directUpiAdapter: ProviderAdapter = {
  id: "direct_upi",
  name: "Direct UPI QR (Personal / Bank VPA)",
  kind: "payments",
  implementedCapabilities: ["payments"],
  requirements: [
    "A personal or business UPI ID / VPA (e.g., owner@okhdfcbank, 9876543210@paytm, or truck@ibl).",
    "Payee Name as registered with your bank (appears on customer's phone during scan).",
    "Works with 100% of Indian UPI apps (Google Pay, PhonePe, Paytm, BHIM, CRED).",
    "Zero transaction commission (0% MDR) — payments settle directly into your bank account.",
  ],
  credentialFields: [
    {
      key: "upiId",
      label: "UPI ID / Virtual Payment Address (VPA)",
      secret: false,
      help: "Your personal or merchant UPI address (e.g. yourname@okhdfcbank, 9876543210@upi, truck@sbi)",
    },
    {
      key: "payeeName",
      label: "Payee Name / Business Name",
      secret: false,
      help: "Name verified on your bank account that customers see when scanning (e.g. Green Fork Food Truck)",
    },
    {
      key: "merchantCode",
      label: "Merchant Category Code (MCC, Optional)",
      secret: false,
      help: "Optional 4-digit MCC (defaults to 5812 for Eating Places / Restaurants)",
    },
  ],
  docsNote:
    "Direct UPI QR codes are dynamically generated per-order with the exact rupee amount. Payments are deposited directly to your bank account with zero gateway commissions.",
  async verifyConnection(creds) {
    const upiId = creds.upiId?.trim();
    const payeeName = creds.payeeName?.trim();

    if (!upiId) {
      return { ok: false, detail: "UPI ID / VPA is required.", capabilities: [] };
    }

    // NPCI UPI VPA format: username@bankhandle (e.g. user@okhdfcbank, 9876543210@paytm, etc.)
    const upiRegex = /^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z0-9]+$/;
    if (!upiRegex.test(upiId)) {
      return {
        ok: false,
        detail: `Invalid UPI ID format "${upiId}". Expected format: username@bankhandle (e.g. owner@okhdfcbank or 9876543210@paytm).`,
        capabilities: [],
      };
    }

    if (!payeeName || payeeName.length < 2) {
      return {
        ok: false,
        detail: "Payee Name is required and must have at least 2 characters.",
        capabilities: [],
      };
    }

    return {
      ok: true,
      detail: `Direct UPI configured for ${payeeName} (${upiId}). Live dynamic QR codes will now be shown at POS checkout.`,
      capabilities: ["payments"],
    };
  },
  async publishPrices(_db, _b, items) {
    return items.map((i) => ({
      batchItemId: i.batchItemId,
      status: "unsupported" as const,
      detail: "Direct UPI is a payment method, not an aggregator menu channel.",
    }));
  },
};
