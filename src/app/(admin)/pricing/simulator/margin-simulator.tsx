"use client";

import { useMemo, useState } from "react";
import { AlertCircle, Calculator, Percent } from "lucide-react";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { computeContribution, suggestPriceForMargin, type ChannelEconomics } from "@/lib/pricing/economics";

export type SimulatorProduct = {
  id: string;
  name: string;
  variantId: string;
  variantName: string;
  basePricePaise: number;
  foodCostPaise: number;
  packagingCostPaise: number;
  taxBps: number;
};

export type SimulatorChannel = {
  id: string;
  name: string;
  code: string;
  kind: "direct" | "marketplace" | "catering";
  commissionBps: number;
  commissionBasis: "gross_incl_tax" | "subtotal_ex_tax" | "net_after_discount_ex_tax";
  fixedFeePerOrderPaise: number;
  taxOnCommissionBps: number;
  paymentFeeBps: number;
  packagingChargePaise: number;
};

export function MarginSimulator({
  products,
  channels,
  defaultTaxBps,
  pricesIncludeTax,
  minMarginBps,
}: {
  products: SimulatorProduct[];
  channels: SimulatorChannel[];
  defaultTaxBps: number;
  pricesIncludeTax: boolean;
  minMarginBps: number;
}) {
  const [selectedVariantId, setSelectedVariantId] = useState<string>(products[0]?.variantId || "custom");

  // Editable simulation variables
  const selectedProduct = useMemo(
    () => products.find((p) => p.variantId === selectedVariantId),
    [products, selectedVariantId],
  );

  const [simBasePrice, setSimBasePrice] = useState<number>(
    selectedProduct ? selectedProduct.basePricePaise / 100 : 250,
  );
  const [simFoodCost, setSimFoodCost] = useState<number>(
    selectedProduct ? selectedProduct.foodCostPaise / 100 : 65,
  );
  const [simPackagingCost, setSimPackagingCost] = useState<number>(
    selectedProduct ? selectedProduct.packagingCostPaise / 100 : 12,
  );
  const [simTaxRate, setSimTaxRate] = useState<number>(
    selectedProduct ? selectedProduct.taxBps / 100 : defaultTaxBps / 100,
  );
  const [targetMargin, setTargetMargin] = useState<number>(50); // 50%
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [discountFundedBy, setDiscountFundedBy] = useState<"business" | "platform">("business");

  // When changing product preset:
  const handleProductChange = (variantId: string) => {
    setSelectedVariantId(variantId);
    const prod = products.find((p) => p.variantId === variantId);
    if (prod) {
      setSimBasePrice(prod.basePricePaise / 100);
      setSimFoodCost(prod.foodCostPaise / 100);
      setSimPackagingCost(prod.packagingCostPaise / 100);
      setSimTaxRate(prod.taxBps / 100);
    }
  };

  // Compute unit economics for all channels
  const channelResults = useMemo(() => {
    const basePaise = Math.round(simBasePrice * 100);
    const foodPaise = Math.round(simFoodCost * 100);
    const pkgPaise = Math.round(simPackagingCost * 100);
    const taxBps = Math.round(simTaxRate * 100);

    return channels.map((c) => {
      // Channel specific adjustment
      const isMarketplace = c.kind === "marketplace";
      // Simulated marketplace markup if not explicitly set
      const effectivePricePaise = isMarketplace ? Math.round(basePaise * 1.25) : basePaise;

      const discountPaise = discountPercent > 0 ? Math.round((effectivePricePaise * discountPercent) / 100) : 0;

      const econInput = {
        pricePaise: effectivePricePaise,
        pricesIncludeTax,
        taxRateBps: taxBps,
        foodCostPaise: foodPaise,
        packagingCostPaise: pkgPaise,
        discountPaise,
        discountFundedBy,
        channel: c as ChannelEconomics,
      };

      const result = computeContribution(econInput);

      // Target price calculation
      const suggestedPrice = suggestPriceForMargin(
        {
          pricesIncludeTax,
          taxRateBps: taxBps,
          foodCostPaise: foodPaise,
          packagingCostPaise: pkgPaise,
          discountPaise,
          discountFundedBy,
          channel: c as ChannelEconomics,
        },
        targetMargin * 100,
      );

      const marginBps = result.marginBps ?? 0;
      const isBelowMin = marginBps < minMarginBps;

      return {
        channel: c,
        effectivePricePaise,
        result,
        suggestedPricePaise: suggestedPrice,
        isBelowMin,
      };
    });
  }, [
    simBasePrice,
    simFoodCost,
    simPackagingCost,
    simTaxRate,
    discountPercent,
    discountFundedBy,
    channels,
    pricesIncludeTax,
    targetMargin,
    minMarginBps,
  ]);

  return (
    <div className="space-y-6">
      {/* Top Configuration & Sliders */}
      <Card>
        <CardHeader
          title={
            <div className="flex items-center gap-2">
              <Calculator className="size-5 text-brand-700" />
              <span>Multi-Channel Unit Economics Simulator</span>
            </div>
          }
          description="Simulate real gross profit, platform commissions (Swiggy/Zomato), packaging, and GST before publishing price changes."
        />
        <CardBody className="space-y-5">
          {/* Preset Picker */}
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1.5">
              Load Menu Item Preset
            </label>
            <select
              value={selectedVariantId}
              onChange={(e) => handleProductChange(e.target.value)}
              className="w-full max-w-md rounded-lg border border-line px-3 py-2 text-sm focus:border-brand-500 focus:outline-none bg-surface"
            >
              <option value="custom">Custom Parameters (Scratchpad)</option>
              {products.map((p) => (
                <option key={p.variantId} value={p.variantId}>
                  {p.name} ({p.variantName}) — Base: ₹{(p.basePricePaise / 100).toFixed(0)} | Cost: ₹
                  {((p.foodCostPaise + p.packagingCostPaise) / 100).toFixed(0)}
                </option>
              ))}
            </select>
          </div>

          {/* Interactive Simulation Controls */}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4 pt-2 border-t border-line">
            {/* Base Price */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-semibold text-ink uppercase">Base Price (₹)</span>
                <span className="font-bold text-brand-800">₹{simBasePrice.toFixed(0)}</span>
              </div>
              <input
                type="number"
                min="10"
                max="5000"
                step="5"
                value={simBasePrice}
                onChange={(e) => setSimBasePrice(parseFloat(e.target.value) || 0)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-sm font-medium focus:border-brand-500 focus:outline-none"
              />
              <input
                type="range"
                min="20"
                max="1000"
                step="10"
                value={simBasePrice}
                onChange={(e) => setSimBasePrice(parseFloat(e.target.value) || 0)}
                className="w-full mt-2 accent-brand-700"
              />
            </div>

            {/* Food Cost (COGS) */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-semibold text-ink uppercase">Food Cost / Recipe (₹)</span>
                <span className="font-bold text-amber-800">₹{simFoodCost.toFixed(0)}</span>
              </div>
              <input
                type="number"
                min="0"
                max="1000"
                step="1"
                value={simFoodCost}
                onChange={(e) => setSimFoodCost(parseFloat(e.target.value) || 0)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-sm font-medium focus:border-brand-500 focus:outline-none"
              />
              <input
                type="range"
                min="5"
                max="400"
                step="5"
                value={simFoodCost}
                onChange={(e) => setSimFoodCost(parseFloat(e.target.value) || 0)}
                className="w-full mt-2 accent-amber-700"
              />
            </div>

            {/* Packaging Cost */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-semibold text-ink uppercase">Packaging Cost (₹)</span>
                <span className="font-bold text-ink">₹{simPackagingCost.toFixed(0)}</span>
              </div>
              <input
                type="number"
                min="0"
                max="200"
                step="1"
                value={simPackagingCost}
                onChange={(e) => setSimPackagingCost(parseFloat(e.target.value) || 0)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-sm font-medium focus:border-brand-500 focus:outline-none"
              />
              <input
                type="range"
                min="0"
                max="60"
                step="1"
                value={simPackagingCost}
                onChange={(e) => setSimPackagingCost(parseFloat(e.target.value) || 0)}
                className="w-full mt-2 accent-ink"
              />
            </div>

            {/* Target Margin % */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-semibold text-ink uppercase">Target Net Margin (%)</span>
                <span className="font-bold text-lime-800">{targetMargin}%</span>
              </div>
              <input
                type="number"
                min="10"
                max="90"
                step="5"
                value={targetMargin}
                onChange={(e) => setTargetMargin(parseFloat(e.target.value) || 0)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-sm font-medium focus:border-brand-500 focus:outline-none"
              />
              <input
                type="range"
                min="20"
                max="80"
                step="5"
                value={targetMargin}
                onChange={(e) => setTargetMargin(parseFloat(e.target.value) || 0)}
                className="w-full mt-2 accent-lime-700"
              />
            </div>
          </div>

          {/* Promotion / Discount Simulation */}
          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-line bg-canvas/40 px-4 py-3 text-sm">
            <span className="text-xs font-semibold uppercase text-ink flex items-center gap-1.5">
              <Percent className="size-3.5 text-brand-700" />
              Simulate Promotional Discount:
            </span>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                max="70"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(parseFloat(e.target.value) || 0)}
                className="w-20 rounded-md border border-line px-2 py-1 text-sm bg-surface"
              />
              <span className="text-muted">%</span>
            </div>
            <div className="flex min-w-0 max-w-full items-center gap-2">
              <span className="shrink-0 text-xs text-muted">Funded by:</span>
              <select
                value={discountFundedBy}
                onChange={(e) => setDiscountFundedBy(e.target.value as "business" | "platform")}
                className="min-w-0 max-w-full truncate rounded-md border border-line px-2 py-1 text-xs bg-surface"
              >
                <option value="business">Business (Merchant pays)</option>
                <option value="platform">Platform (Zomato/Swiggy subsidised)</option>
              </select>
            </div>
            <div className="text-xs text-muted ml-auto">
              Total Prime Cost: <strong className="text-ink">₹{(simFoodCost + simPackagingCost).toFixed(0)}</strong> (
              {simBasePrice > 0
                ? (((simFoodCost + simPackagingCost) / simBasePrice) * 100).toFixed(1)
                : 0}
              % of base)
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Channel Comparison Cards */}
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {channelResults.map(({ channel, effectivePricePaise, result, suggestedPricePaise, isBelowMin }) => {
          const marginPercent = result.marginBps !== null ? (result.marginBps / 100).toFixed(1) : "0";
          const inPocket = result.contributionPaise / 100;
          const grossPrice = effectivePricePaise / 100;

          return (
            <Card
              key={channel.id}
              className={`transition-all ${
                isBelowMin
                  ? "border-amber-400 bg-amber-50/20"
                  : "border-line hover:border-brand-500"
              }`}
            >
              <CardHeader
                title={
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-ink">{channel.name}</span>
                    <Badge tone={channel.kind === "marketplace" ? "amber" : "blue"}>
                      {channel.kind}
                    </Badge>
                  </div>
                }
                description={
                  channel.commissionBps > 0
                    ? `Commission: ${(channel.commissionBps / 100).toFixed(1)}% (+18% GST)`
                    : "Direct sales (0% commission)"
                }
              />
              <CardBody className="space-y-4">
                {/* Highlights Banner */}
                <div className="rounded-xl border border-line bg-canvas p-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-muted">Effective Menu Price:</span>
                    <span className="text-base font-bold text-ink">₹{grossPrice.toFixed(0)}</span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-xs text-muted">Net Payout (In-Pocket):</span>
                    <span
                      className={`text-lg font-extrabold tabular ${
                        inPocket >= 0 ? "text-lime-700" : "text-red-600"
                      }`}
                    >
                      ₹{inPocket.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between mt-1 pt-1 border-t border-line/60">
                    <span className="text-xs font-medium text-ink">Contribution Margin:</span>
                    <span
                      className={`text-sm font-bold tabular ${
                        isBelowMin ? "text-amber-700" : "text-lime-700"
                      }`}
                    >
                      {marginPercent}%
                    </span>
                  </div>
                </div>

                {/* Min Margin Warning */}
                {isBelowMin && (
                  <div className="flex items-center gap-2 rounded-lg bg-amber-100/70 px-3 py-2 text-xs text-amber-900 font-medium">
                    <AlertCircle className="size-4 shrink-0 text-amber-700" />
                    <span>Below target threshold ({(minMarginBps / 100).toFixed(0)}%). Consider raising menu price.</span>
                  </div>
                )}

                {/* Detailed Breakdown */}
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-muted">
                    <span>Customer Pays:</span>
                    <span className="tabular font-medium text-ink">
                      ₹{(result.customerPaysPaise / 100).toFixed(2)}
                    </span>
                  </div>
                  {result.discountPaise > 0 && (
                    <div className="flex justify-between text-amber-800">
                      <span>Discount ({discountPercent}%):</span>
                      <span className="tabular font-medium">-₹{(result.discountPaise / 100).toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-muted">
                    <span>GST Output Tax ({simTaxRate}%):</span>
                    <span className="tabular font-medium text-ink">
                      -₹{(result.taxPaise / 100).toFixed(2)}
                    </span>
                  </div>
                  {result.commissionPaise > 0 && (
                    <div className="flex justify-between text-red-700">
                      <span>Platform Commission:</span>
                      <span className="tabular font-medium">-₹{(result.commissionPaise / 100).toFixed(2)}</span>
                    </div>
                  )}
                  {result.taxOnCommissionPaise > 0 && (
                    <div className="flex justify-between text-red-700">
                      <span>GST on Commission (18%):</span>
                      <span className="tabular font-medium">-₹{(result.taxOnCommissionPaise / 100).toFixed(2)}</span>
                    </div>
                  )}
                  {result.paymentFeePaise > 0 && (
                    <div className="flex justify-between text-muted">
                      <span>Payment Gateway Fee (2%):</span>
                      <span className="tabular font-medium">-₹{(result.paymentFeePaise / 100).toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-muted">
                    <span>Recipe Food Cost (COGS):</span>
                    <span className="tabular font-medium text-ink">
                      -₹{(result.foodCostPaise / 100).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-muted">
                    <span>Packaging Cost:</span>
                    <span className="tabular font-medium text-ink">
                      -₹{(result.packagingCostPaise / 100).toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Suggested Price to hit target */}
                {suggestedPricePaise !== null && (
                  <div className="pt-2 border-t border-line text-xs flex items-center justify-between">
                    <span className="text-muted">Suggested price for {targetMargin}% margin:</span>
                    <span className="font-bold text-brand-800 tabular">
                      ₹{(suggestedPricePaise / 100).toFixed(0)}
                    </span>
                  </div>
                )}
              </CardBody>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
