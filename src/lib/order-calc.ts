import { allocate, rupeeRoundingAdjustment } from "./money";
import { computeLineTax, summarizeTaxes, type TaxRateInput, type TaxSummaryRow } from "./tax";

export type CalcLine = {
  key: string;
  quantity: number;
  /** Unit price including modifiers, in menu-price basis (gross if prices include tax). */
  unitPricePaise: number;
  rates: TaxRateInput[];
  /** Lines excluded from order-level discounts (e.g. already-discounted items). */
  discountable?: boolean;
};

export type CalcCharge = { key: string; name: string; amountPaise: number; rates: TaxRateInput[] };

export type CalcInput = {
  lines: CalcLine[];
  charges?: CalcCharge[];
  orderDiscountPaise?: number;
  pricesIncludeTax: boolean;
  roundToRupee: boolean;
};

export type CalcLineResult = {
  key: string;
  lineSubtotalPaise: number;
  lineDiscountPaise: number;
  taxablePaise: number;
  taxPaise: number;
  lineTotalPaise: number;
};

export type CalcResult = {
  lines: CalcLineResult[];
  charges: (CalcCharge & { taxPaise: number; totalPaise: number })[];
  subtotalPaise: number;
  discountPaise: number;
  chargesPaise: number;
  taxPaise: number;
  roundingPaise: number;
  totalPaise: number;
  taxes: TaxSummaryRow[];
};

/**
 * Order totals. One function used by POS preview, kiosk, QR and the server (authoritative).
 *  subtotal  = Σ unit price × qty (menu-price basis)
 *  discount  = order discount, capped at the discountable subtotal, allocated across lines
 *  tax       = per line on (line subtotal − line discount), plus tax on charges
 *  total     = subtotal − discount + charges (+ tax when prices exclude tax) + rounding
 */
export function calculateOrder(input: CalcInput): CalcResult {
  for (const l of input.lines) {
    if (!Number.isInteger(l.quantity) || l.quantity <= 0) throw new Error(`Invalid quantity for ${l.key}`);
    if (!Number.isInteger(l.unitPricePaise) || l.unitPricePaise < 0) throw new Error(`Invalid price for ${l.key}`);
  }
  const subtotals = input.lines.map((l) => l.unitPricePaise * l.quantity);
  const discountableWeights = input.lines.map((l, i) => (l.discountable === false ? 0 : subtotals[i]));
  const discountableTotal = discountableWeights.reduce((a, b) => a + b, 0);
  const discount = Math.min(Math.max(0, input.orderDiscountPaise ?? 0), discountableTotal);
  const lineDiscounts = discount > 0 ? allocate(discount, discountableWeights) : input.lines.map(() => 0);

  const taxed = input.lines.map((l, i) =>
    computeLineTax({ key: l.key, amountPaise: subtotals[i] - lineDiscounts[i], rates: l.rates }, input.pricesIncludeTax),
  );
  const chargeTaxes = (input.charges ?? []).map((c) =>
    computeLineTax({ key: c.key, amountPaise: c.amountPaise, rates: c.rates }, input.pricesIncludeTax),
  );

  const subtotalPaise = subtotals.reduce((a, b) => a + b, 0);
  const chargesPaise = (input.charges ?? []).reduce((a, c) => a + c.amountPaise, 0);
  const taxPaise = [...taxed, ...chargeTaxes].reduce((a, t) => a + t.taxPaise, 0);
  const preRounding = subtotalPaise - discount + chargesPaise + (input.pricesIncludeTax ? 0 : taxPaise);
  const roundingPaise = input.roundToRupee ? rupeeRoundingAdjustment(preRounding) : 0;

  return {
    lines: input.lines.map((l, i) => ({
      key: l.key,
      lineSubtotalPaise: subtotals[i],
      lineDiscountPaise: lineDiscounts[i],
      taxablePaise: taxed[i].taxablePaise,
      taxPaise: taxed[i].taxPaise,
      lineTotalPaise: taxed[i].totalPaise,
    })),
    charges: (input.charges ?? []).map((c, i) => ({ ...c, taxPaise: chargeTaxes[i].taxPaise, totalPaise: chargeTaxes[i].totalPaise })),
    subtotalPaise,
    discountPaise: discount,
    chargesPaise,
    taxPaise,
    roundingPaise,
    totalPaise: preRounding + roundingPaise,
    taxes: summarizeTaxes([...taxed, ...chargeTaxes]),
  };
}
