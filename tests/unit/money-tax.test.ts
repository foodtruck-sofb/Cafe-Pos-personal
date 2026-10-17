import { describe, expect, it } from "vitest";
import { allocate, applyBps, divRound, parseMoney, rupeeRoundingAdjustment, toDecimalString } from "@/lib/money";
import { computeLineTax, netOfTax } from "@/lib/tax";
import { calculateOrder } from "@/lib/order-calc";

const GST = [
  { id: "cgst", name: "CGST", rateBps: 250 },
  { id: "sgst", name: "SGST", rateBps: 250 },
];

describe("money", () => {
  it("rounds half away from zero", () => {
    expect(divRound(5, 2)).toBe(3);
    expect(divRound(-5, 2)).toBe(-3);
    expect(divRound(4, 3)).toBe(1);
    expect(applyBps(15000, 500)).toBe(750);
    expect(applyBps(999, 250)).toBe(25); // 24.975 → 25
  });

  it("parses user money input safely", () => {
    expect(parseMoney("150")).toBe(15000);
    expect(parseMoney("150.5")).toBe(15050);
    expect(parseMoney("₹1,250.75")).toBe(125075);
    expect(parseMoney("1.234")).toBeNull();
    expect(parseMoney("abc")).toBeNull();
    expect(parseMoney("")).toBeNull();
    expect(toDecimalString(15005)).toBe("150.05");
  });

  it("allocates deterministically with no lost paise", () => {
    const parts = allocate(100, [1, 1, 1]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(100);
    expect(parts).toEqual([34, 33, 33]);
    expect(allocate(10, [0, 0])).toEqual([10, 0]);
  });

  it("rounds to the nearest rupee", () => {
    expect(rupeeRoundingAdjustment(15049)).toBe(-49);
    expect(rupeeRoundingAdjustment(15050)).toBe(50);
  });
});

describe("tax", () => {
  it("computes exclusive tax per rate", () => {
    const r = computeLineTax({ key: "a", amountPaise: 10000, rates: GST }, false);
    expect(r.taxPaise).toBe(500);
    expect(r.totalPaise).toBe(10500);
  });

  it("extracts inclusive tax without losing paise", () => {
    const r = computeLineTax({ key: "a", amountPaise: 15000, rates: GST }, true);
    expect(r.taxablePaise).toBe(14286); // 15000 / 1.05 = 14285.71
    expect(r.taxPaise).toBe(714);
    expect(r.byRate.reduce((a, b) => a + b.taxPaise, 0)).toBe(714);
    expect(r.totalPaise).toBe(15000);
    expect(netOfTax(15000, 500, true)).toBe(14286);
  });
});

describe("order calculation", () => {
  it("computes inclusive-tax order with discount and rounding", () => {
    const r = calculateOrder({
      lines: [
        { key: "1", quantity: 2, unitPricePaise: 15000, rates: GST },
        { key: "2", quantity: 1, unitPricePaise: 9900, rates: GST },
      ],
      orderDiscountPaise: 2000,
      pricesIncludeTax: true,
      roundToRupee: true,
    });
    expect(r.subtotalPaise).toBe(39900);
    expect(r.discountPaise).toBe(2000);
    expect(r.lines.reduce((a, l) => a + l.lineDiscountPaise, 0)).toBe(2000);
    expect(r.totalPaise).toBe(37900);
    expect(r.taxPaise).toBe(r.taxes.reduce((a, t) => a + t.taxPaise, 0));
  });

  it("adds exclusive tax and charges", () => {
    const r = calculateOrder({
      lines: [{ key: "1", quantity: 1, unitPricePaise: 10000, rates: GST }],
      charges: [{ key: "pk", name: "Packaging", amountPaise: 1000, rates: GST }],
      pricesIncludeTax: false,
      roundToRupee: false,
    });
    expect(r.taxPaise).toBe(550);
    expect(r.totalPaise).toBe(11550);
  });

  it("caps discount at the discountable subtotal", () => {
    const r = calculateOrder({
      lines: [{ key: "1", quantity: 1, unitPricePaise: 5000, rates: [] }],
      orderDiscountPaise: 99999,
      pricesIncludeTax: true,
      roundToRupee: false,
    });
    expect(r.discountPaise).toBe(5000);
    expect(r.totalPaise).toBe(0);
  });

  it("rejects invalid quantities and prices", () => {
    expect(() =>
      calculateOrder({ lines: [{ key: "1", quantity: 0, unitPricePaise: 1, rates: [] }], pricesIncludeTax: true, roundToRupee: false }),
    ).toThrow();
    expect(() =>
      calculateOrder({ lines: [{ key: "1", quantity: 1, unitPricePaise: -1, rates: [] }], pricesIncludeTax: true, roundToRupee: false }),
    ).toThrow();
  });
});
