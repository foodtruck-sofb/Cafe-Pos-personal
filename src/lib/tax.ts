import { applyBps, divRound } from "./money";

export type TaxRateInput = { id: string; name: string; rateBps: number };

export type LineTaxInput = {
  key: string;
  /** Line amount after discounts, in the same basis as menu prices (gross if prices include tax). */
  amountPaise: number;
  rates: TaxRateInput[];
};

export type LineTaxResult = {
  key: string;
  taxablePaise: number;
  taxPaise: number;
  /** Customer-facing line total (inclusive: = amount; exclusive: amount + tax). */
  totalPaise: number;
  byRate: { rateId: string; name: string; rateBps: number; taxPaise: number }[];
};

export type TaxSummaryRow = { rateId: string; name: string; rateBps: number; taxablePaise: number; taxPaise: number };

/**
 * Computes tax per line.
 * Exclusive prices: each rate's tax = round(amount × rate).
 * Inclusive prices: taxable = round(amount × 10000 / (10000 + Σrates)); tax = amount − taxable,
 * split across rates proportionally with the last rate absorbing the rounding remainder.
 */
export function computeLineTax(line: LineTaxInput, pricesIncludeTax: boolean): LineTaxResult {
  const rates = line.rates.filter((r) => r.rateBps > 0);
  if (line.amountPaise < 0) throw new Error("Line amount cannot be negative");
  if (rates.length === 0) {
    return { key: line.key, taxablePaise: line.amountPaise, taxPaise: 0, totalPaise: line.amountPaise, byRate: [] };
  }
  if (!pricesIncludeTax) {
    const byRate = rates.map((r) => ({
      rateId: r.id,
      name: r.name,
      rateBps: r.rateBps,
      taxPaise: applyBps(line.amountPaise, r.rateBps),
    }));
    const taxPaise = byRate.reduce((a, b) => a + b.taxPaise, 0);
    return { key: line.key, taxablePaise: line.amountPaise, taxPaise, totalPaise: line.amountPaise + taxPaise, byRate };
  }
  const totalBps = rates.reduce((a, r) => a + r.rateBps, 0);
  const taxablePaise = divRound(line.amountPaise * 10_000, 10_000 + totalBps);
  const taxPaise = line.amountPaise - taxablePaise;
  let assigned = 0;
  const byRate = rates.map((r, i) => {
    const share = i === rates.length - 1 ? taxPaise - assigned : divRound(taxPaise * r.rateBps, totalBps);
    assigned += share;
    return { rateId: r.id, name: r.name, rateBps: r.rateBps, taxPaise: share };
  });
  return { key: line.key, taxablePaise, taxPaise, totalPaise: line.amountPaise, byRate };
}

export function summarizeTaxes(lines: LineTaxResult[]): TaxSummaryRow[] {
  const map = new Map<string, TaxSummaryRow>();
  for (const line of lines) {
    for (const r of line.byRate) {
      const row = map.get(r.rateId) ?? { rateId: r.rateId, name: r.name, rateBps: r.rateBps, taxablePaise: 0, taxPaise: 0 };
      row.taxablePaise += line.taxablePaise;
      row.taxPaise += r.taxPaise;
      map.set(r.rateId, row);
    }
  }
  return [...map.values()];
}

/** Price excluding tax for a single amount (used by costing/margin math). */
export function netOfTax(amountPaise: number, totalRateBps: number, pricesIncludeTax: boolean): number {
  if (!pricesIncludeTax || totalRateBps <= 0) return amountPaise;
  return divRound(amountPaise * 10_000, 10_000 + totalRateBps);
}
