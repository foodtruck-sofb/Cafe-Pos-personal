import { applyBps, divRound } from "../money";
import { netOfTax } from "../tax";

export type ChannelEconomics = {
  commissionBps: number;
  commissionBasis: "gross_incl_tax" | "subtotal_ex_tax" | "net_after_discount_ex_tax";
  fixedFeePerOrderPaise: number;
  taxOnCommissionBps: number;
  paymentFeeBps: number;
};

export type ContributionInput = {
  pricePaise: number;
  pricesIncludeTax: boolean;
  taxRateBps: number;
  foodCostPaise: number;
  packagingCostPaise: number;
  discountPaise?: number;
  discountFundedBy?: "business" | "platform";
  channel: ChannelEconomics;
  /** Share of the per-order fixed fee attributed to this item (default: full fee, i.e. single-item order). */
  fixedFeeShareBps?: number;
};

export type ContributionResult = {
  grossPaise: number;
  discountPaise: number;
  customerPaysPaise: number;
  taxPaise: number;
  netRevenuePaise: number;
  commissionBasePaise: number;
  commissionPaise: number;
  taxOnCommissionPaise: number;
  fixedFeePaise: number;
  paymentFeePaise: number;
  foodCostPaise: number;
  packagingCostPaise: number;
  contributionPaise: number;
  /** contribution ÷ net revenue (ex tax). Margin, not markup. */
  marginBps: number | null;
  /** (net revenue − food & packaging cost) ÷ food & packaging cost. Markup, not margin. */
  markupBps: number | null;
  foodCostBps: number | null;
};

/**
 * Unit economics for one item on one channel.
 * - Net revenue = what the business keeps before costs, excluding tax.
 *   Business-funded discounts reduce it; platform-funded discounts do not.
 * - Commission basis comes from channel configuration and must match the provider agreement.
 */
export function computeContribution(input: ContributionInput): ContributionResult {
  const discount = input.discountPaise ?? 0;
  const fundedBy = input.discountFundedBy ?? "business";
  const gross = input.pricePaise;
  const customerPays = Math.max(0, gross - discount);
  const businessGross = fundedBy === "business" ? customerPays : gross;

  const netAll = netOfTax(gross, input.taxRateBps, input.pricesIncludeTax);
  const netRevenue = netOfTax(businessGross, input.taxRateBps, input.pricesIncludeTax);
  const tax = input.pricesIncludeTax
    ? customerPays - netOfTax(customerPays, input.taxRateBps, true)
    : applyBps(customerPays, input.taxRateBps);

  const c = input.channel;
  const commissionBase =
    c.commissionBasis === "gross_incl_tax"
      ? input.pricesIncludeTax
        ? customerPays
        : customerPays + tax
      : c.commissionBasis === "subtotal_ex_tax"
        ? netAll
        : netOfTax(customerPays, input.taxRateBps, input.pricesIncludeTax);
  const commission = applyBps(commissionBase, c.commissionBps);
  const taxOnCommission = applyBps(commission, c.taxOnCommissionBps);
  const fixedFee = applyBps(c.fixedFeePerOrderPaise, input.fixedFeeShareBps ?? 10_000);
  const paymentBase = input.pricesIncludeTax ? customerPays : customerPays + tax;
  const paymentFee = applyBps(paymentBase, c.paymentFeeBps);

  const cost = input.foodCostPaise + input.packagingCostPaise;
  const contribution = netRevenue - commission - taxOnCommission - fixedFee - paymentFee - cost;

  return {
    grossPaise: gross,
    discountPaise: discount,
    customerPaysPaise: customerPays,
    taxPaise: tax,
    netRevenuePaise: netRevenue,
    commissionBasePaise: commissionBase,
    commissionPaise: commission,
    taxOnCommissionPaise: taxOnCommission,
    fixedFeePaise: fixedFee,
    paymentFeePaise: paymentFee,
    foodCostPaise: input.foodCostPaise,
    packagingCostPaise: input.packagingCostPaise,
    contributionPaise: contribution,
    marginBps: netRevenue > 0 ? divRound(contribution * 10_000, netRevenue) : null,
    markupBps: cost > 0 ? divRound((netRevenue - cost) * 10_000, cost) : null,
    foodCostBps: netRevenue > 0 ? divRound(cost * 10_000, netRevenue) : null,
  };
}

export type OrderFeeInput = {
  channel: ChannelEconomics;
  /** Customer-paid total incl. tax (after discounts). */
  grossInclTaxPaise: number;
  /** Items + charges ex tax, before discounts. */
  subtotalExTaxPaise: number;
  /** Items + charges ex tax, after discounts. */
  netAfterDiscountExTaxPaise: number;
};

/** Order-level marketplace fee estimate using the channel's configured commission basis. */
export function estimateOrderFees(i: OrderFeeInput) {
  const c = i.channel;
  const base =
    c.commissionBasis === "gross_incl_tax" ? i.grossInclTaxPaise : c.commissionBasis === "subtotal_ex_tax" ? i.subtotalExTaxPaise : i.netAfterDiscountExTaxPaise;
  const commissionPaise = applyBps(base, c.commissionBps);
  const taxOnCommissionPaise = applyBps(commissionPaise, c.taxOnCommissionBps);
  const paymentFeePaise = applyBps(i.grossInclTaxPaise, c.paymentFeeBps);
  return {
    commissionBasePaise: base,
    commissionPaise,
    taxOnCommissionPaise,
    fixedFeePaise: c.fixedFeePerOrderPaise,
    paymentFeePaise,
    totalPaise: commissionPaise + taxOnCommissionPaise + c.fixedFeePerOrderPaise + paymentFeePaise,
  };
}

/**
 * Smallest price (in whole rupees) whose contribution margin meets `targetMarginBps`.
 * Solved by search because commission/fee bases differ per channel.
 */
export function suggestPriceForMargin(
  base: Omit<ContributionInput, "pricePaise">,
  targetMarginBps: number,
  maxPricePaise = 10_000_00,
): number | null {
  if (targetMarginBps >= 10_000) return null;
  for (let p = 100; p <= maxPricePaise; p += 100) {
    const r = computeContribution({ ...base, pricePaise: p });
    if (r.marginBps !== null && r.marginBps >= targetMarginBps) return p;
  }
  return null;
}
