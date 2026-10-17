import { describe, expect, it } from "vitest";
import {
  applyRule,
  detectRuleConflicts,
  resolveModifierPrice,
  resolveVariantPrice,
  roundPrice,
  type OverrideRow,
  type RuleRow,
} from "@/lib/pricing/engine";
import { computeContribution, suggestPriceForMargin } from "@/lib/pricing/economics";

const TZ = "Asia/Kolkata";
const v = { variantId: "v1", productId: "p1", categoryId: "c1", basePricePaise: 15000 };
// 2026-10-15 is a Thursday. 07:30 UTC = 13:00 IST.
const at = new Date("2026-10-15T07:30:00Z");
const ctx = { channelId: "swiggy", locationId: null, at, timeZone: TZ };

const rule = (over: Partial<RuleRow>): RuleRow => ({
  id: over.id ?? "r",
  name: over.name ?? "rule",
  channelId: null,
  locationId: null,
  eventId: null,
  scope: "all",
  scopeId: null,
  adjustment: "percent_markup",
  value: 2000,
  rounding: "none",
  minPricePaise: null,
  maxPricePaise: null,
  daysOfWeek: null,
  startMinute: null,
  endMinute: null,
  startsAt: null,
  endsAt: null,
  priority: 0,
  isActive: true,
  createdAt: new Date("2026-01-01"),
  ...over,
});

const override = (over: Partial<OverrideRow>): OverrideRow => ({
  id: over.id ?? "o",
  channelId: "swiggy",
  itemType: "variant",
  itemId: "v1",
  locationId: null,
  pricePaise: 19000,
  isAvailable: true,
  startsAt: null,
  endsAt: null,
  createdAt: new Date("2026-01-01"),
  ...over,
});

describe("pricing precedence", () => {
  it("falls back to base price", () => {
    const r = resolveVariantPrice(v, [], [], ctx);
    expect(r).toMatchObject({ pricePaise: 15000, source: "base", available: true });
  });

  it("explicit override beats any rule and ignores base price changes", () => {
    const r = resolveVariantPrice({ ...v, basePricePaise: 99900 }, [override({})], [rule({ channelId: "swiggy" })], ctx);
    expect(r).toMatchObject({ pricePaise: 19000, source: "override" });
  });

  it("override for another channel is ignored", () => {
    const r = resolveVariantPrice(v, [override({ channelId: "zomato" })], [], ctx);
    expect(r.source).toBe("base");
  });

  it("location-specific override beats channel-wide; scheduled beats open-ended", () => {
    const o1 = override({ id: "wide", pricePaise: 19000 });
    const o2 = override({ id: "loc", pricePaise: 20000, locationId: "L1" });
    const o3 = override({ id: "sched", pricePaise: 17000, startsAt: new Date("2026-10-01"), endsAt: new Date("2026-11-01") });
    expect(resolveVariantPrice(v, [o1, o2, o3], [], { ...ctx, locationId: "L1" }).pricePaise).toBe(20000);
    expect(resolveVariantPrice(v, [o1, o3], [], ctx).pricePaise).toBe(17000);
  });

  it("expired scheduled override no longer applies", () => {
    const o = override({ startsAt: new Date("2026-09-01"), endsAt: new Date("2026-10-01") });
    expect(resolveVariantPrice(v, [o], [], ctx).source).toBe("base");
  });

  it("availability-only override keeps rule pricing", () => {
    const o = override({ pricePaise: null, isAvailable: false });
    const r = resolveVariantPrice(v, [o], [rule({ channelId: "swiggy" })], ctx);
    expect(r).toMatchObject({ pricePaise: 18000, source: "rule", available: false });
  });

  it("more specific rule wins over priority of a broader rule", () => {
    const broad = rule({ id: "broad", priority: 99, value: 5000 });
    const specific = rule({ id: "prod", scope: "product", scopeId: "p1", value: 1000 });
    expect(resolveVariantPrice(v, [], [broad, specific], ctx).sourceId).toBe("prod");
  });

  it("priority breaks ties between equally specific rules", () => {
    const a = rule({ id: "a", priority: 1, value: 1000 });
    const b = rule({ id: "b", priority: 5, value: 3000 });
    expect(resolveVariantPrice(v, [], [a, b], ctx)).toMatchObject({ sourceId: "b", pricePaise: 19500 });
  });

  it("respects day-of-week and time windows in the business time zone", () => {
    const lunch = rule({ id: "lunch", startMinute: 12 * 60, endMinute: 15 * 60, daysOfWeek: [4], adjustment: "percent_discount", value: 1000 });
    expect(resolveVariantPrice(v, [], [lunch], ctx).pricePaise).toBe(13500);
    const dinner = rule({ id: "dinner", startMinute: 19 * 60, endMinute: 23 * 60 });
    expect(resolveVariantPrice(v, [], [dinner], ctx).source).toBe("base");
    const overnight = rule({ id: "late", startMinute: 22 * 60, endMinute: 2 * 60 });
    expect(resolveVariantPrice(v, [], [overnight], { ...ctx, at: new Date("2026-10-15T19:30:00Z") }).source).toBe("rule"); // 01:00 IST
  });

  it("inactive rules never apply", () => {
    expect(resolveVariantPrice(v, [], [rule({ isActive: false })], ctx).source).toBe("base");
  });
});

describe("rule math", () => {
  it("applies adjustments, rounding and bounds", () => {
    expect(applyRule(15000, { adjustment: "fixed_price", value: 12345, rounding: "none", minPricePaise: null, maxPricePaise: null })).toBe(12345);
    expect(applyRule(15000, { adjustment: "amount_delta", value: -20000, rounding: "none", minPricePaise: null, maxPricePaise: null })).toBe(0);
    expect(applyRule(15000, { adjustment: "percent_markup", value: 2500, rounding: "nearest_5", minPricePaise: null, maxPricePaise: null })).toBe(19000);
    expect(applyRule(15000, { adjustment: "percent_markup", value: 5000, rounding: "none", minPricePaise: null, maxPricePaise: 20000 })).toBe(20000);
    expect(applyRule(15000, { adjustment: "percent_discount", value: 5000, rounding: "none", minPricePaise: 9900, maxPricePaise: null })).toBe(9900);
  });

  it("rounds prices", () => {
    expect(roundPrice(15230, "end_9")).toBe(15900);
    expect(roundPrice(15050, "nearest_1")).toBe(15100);
    expect(roundPrice(15240, "nearest_10")).toBe(15000);
  });

  it("resolves modifier option channel prices", () => {
    const o = override({ itemType: "modifier_option", itemId: "opt", pricePaise: 3000 });
    expect(resolveModifierPrice("opt", 2000, [o], ctx).pricePaise).toBe(3000);
    expect(resolveModifierPrice("opt", 2000, [], ctx).pricePaise).toBe(2000);
  });
});

describe("rule conflicts", () => {
  it("flags equally ranked overlapping rules and ignores separable ones", () => {
    const a = rule({ id: "a", channelId: "swiggy" });
    const b = rule({ id: "b", channelId: "swiggy" });
    const c = rule({ id: "c", channelId: "swiggy", priority: 1 });
    const d = rule({ id: "d", channelId: "swiggy", daysOfWeek: [0] });
    const e = rule({ id: "e", channelId: "swiggy", daysOfWeek: [1] });
    const conflicts = detectRuleConflicts([a, b, c, d, e]);
    const pairs = conflicts.map((x) => `${x.a.id}-${x.b.id}`);
    expect(pairs).toContain("a-b");
    expect(pairs).not.toContain("a-c");
    expect(pairs).not.toContain("d-e");
  });
});

describe("contribution economics", () => {
  const channel = { commissionBps: 2500, commissionBasis: "subtotal_ex_tax" as const, fixedFeePerOrderPaise: 0, taxOnCommissionBps: 1800, paymentFeeBps: 0 };

  it("distinguishes margin from markup", () => {
    const r = computeContribution({ pricePaise: 10000, pricesIncludeTax: false, taxRateBps: 0, foodCostPaise: 3000, packagingCostPaise: 1000, channel: { ...channel, commissionBps: 0, taxOnCommissionBps: 0 } });
    expect(r.contributionPaise).toBe(6000);
    expect(r.marginBps).toBe(6000); // 60% margin
    expect(r.markupBps).toBe(15000); // 150% markup
  });

  it("computes marketplace commission with GST on commission", () => {
    const r = computeContribution({ pricePaise: 19000, pricesIncludeTax: true, taxRateBps: 500, foodCostPaise: 5000, packagingCostPaise: 1000, channel });
    expect(r.netRevenuePaise).toBe(18095);
    expect(r.commissionPaise).toBe(4524);
    expect(r.taxOnCommissionPaise).toBe(814);
    expect(r.contributionPaise).toBe(18095 - 4524 - 814 - 6000);
  });

  it("platform-funded discounts do not reduce business revenue", () => {
    const base = { pricePaise: 10000, pricesIncludeTax: false, taxRateBps: 0, foodCostPaise: 0, packagingCostPaise: 0, discountPaise: 2000, channel: { ...channel, commissionBps: 0, taxOnCommissionBps: 0 } };
    expect(computeContribution({ ...base, discountFundedBy: "platform" }).netRevenuePaise).toBe(10000);
    expect(computeContribution({ ...base, discountFundedBy: "business" }).netRevenuePaise).toBe(8000);
  });

  it("suggests a price that meets a target margin", () => {
    const p = suggestPriceForMargin({ pricesIncludeTax: false, taxRateBps: 0, foodCostPaise: 4000, packagingCostPaise: 0, channel: { ...channel, commissionBps: 0, taxOnCommissionBps: 0 } }, 6000);
    expect(p).toBe(10000);
  });
});
