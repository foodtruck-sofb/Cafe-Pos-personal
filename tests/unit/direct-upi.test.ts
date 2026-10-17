import { describe, expect, it } from "vitest";
import { buildUpiUri } from "@/lib/upi";
import { directUpiAdapter } from "@/server/services/integrations/direct-upi";

describe("Direct UPI QR generation & adapter", () => {
  it("builds an NPCI-compliant UPI deep-link URL", () => {
    const uri = buildUpiUri({
      upiId: "foodtruck@okhdfcbank",
      payeeName: "Green Fork Food Truck",
      amountPaise: 25050,
      transactionNote: "Order #1042",
      merchantCode: "5812",
    });

    expect(uri).toContain("upi://pay?");
    expect(uri).toContain("pa=foodtruck%40okhdfcbank");
    expect(uri).toContain("pn=Green+Fork+Food+Truck");
    expect(uri).toContain("am=250.50");
    expect(uri).toContain("cu=INR");
    expect(uri).toContain("tn=Order+%231042");
    expect(uri).toContain("mc=5812");
  });

  it("handles zero or omitted amount cleanly", () => {
    const uri = buildUpiUri({
      upiId: "owner@upi",
      payeeName: "Owner Name",
    });

    expect(uri).toContain("pa=owner%40upi");
    expect(uri).toContain("pn=Owner+Name");
    expect(uri).toContain("cu=INR");
    expect(uri).not.toContain("am=");
  });

  it("validates UPI VPA format in directUpiAdapter.verifyConnection", async () => {
    // Missing upiId
    const res1 = await directUpiAdapter.verifyConnection({ upiId: "", payeeName: "Owner" });
    expect(res1.ok).toBe(false);

    // Invalid UPI format (no @)
    const res2 = await directUpiAdapter.verifyConnection({ upiId: "invalid_vpa", payeeName: "Owner" });
    expect(res2.ok).toBe(false);
    expect(res2.detail).toContain("Invalid UPI ID format");

    // Missing or short payee name
    const res3 = await directUpiAdapter.verifyConnection({ upiId: "owner@okhdfcbank", payeeName: "A" });
    expect(res3.ok).toBe(false);
    expect(res3.detail).toContain("Payee Name is required");

    // Valid personal UPI ID
    const res4 = await directUpiAdapter.verifyConnection({
      upiId: "owner@okhdfcbank",
      payeeName: "Omer Food Truck",
    });
    expect(res4.ok).toBe(true);
    expect(res4.capabilities).toEqual(["payments"]);
    expect(res4.detail).toContain("owner@okhdfcbank");

    // Valid phone-based UPI ID
    const res5 = await directUpiAdapter.verifyConnection({
      upiId: "9876543210@paytm",
      payeeName: "Green Fork",
    });
    expect(res5.ok).toBe(true);
  });

  it("reports unsupported for price publishing as it is a payment gateway", async () => {
    const items = [{ batchItemId: "b1", itemId: "v1", itemType: "variant" as const, pricePaise: 10000 }];
    const res = await directUpiAdapter.publishPrices({} as never, "biz-1", items);
    expect(res[0].status).toBe("unsupported");
  });
});
