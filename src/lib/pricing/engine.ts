import { applyBps } from "../money";
import { localParts } from "../time";

/**
 * PRICING PRECEDENCE (deterministic; documented in docs/PRICING.md)
 *
 * For a variant sold on channel C at location L at instant T:
 *  1. Explicit override (channel_prices) for (C, variant) active at T.
 *     Among several: location-specific beats channel-wide; scheduled (has a window) beats
 *     open-ended; then most recently created. An override with a null price only controls
 *     availability and falls through to steps 2–3 for the price.
 *  2. Otherwise the single best-matching active pricing rule, ranked by:
 *     scope specificity (variant > product > category > all), then event > location > channel
 *     specificity, then rule priority (higher wins), then oldest rule, then id.
 *     Rules never stack.
 *  3. Otherwise the master base price.
 * A rule's min/max price and rounding apply only to that rule's result.
 * Overrides are absolute: changing the base price never changes an override.
 */

export type OverrideRow = {
  id: string;
  channelId: string;
  itemType: "variant" | "modifier_option";
  itemId: string;
  locationId: string | null;
  pricePaise: number | null;
  isAvailable: boolean;
  startsAt: Date | null;
  endsAt: Date | null;
  createdAt: Date;
};

export type RuleRow = {
  id: string;
  name: string;
  channelId: string | null;
  locationId: string | null;
  eventId: string | null;
  scope: "all" | "category" | "product" | "variant";
  scopeId: string | null;
  adjustment: "fixed_price" | "amount_delta" | "percent_markup" | "percent_discount";
  value: number;
  rounding: "none" | "nearest_1" | "nearest_5" | "nearest_10" | "end_9";
  minPricePaise: number | null;
  maxPricePaise: number | null;
  daysOfWeek: number[] | null;
  startMinute: number | null;
  endMinute: number | null;
  startsAt: Date | null;
  endsAt: Date | null;
  priority: number;
  isActive: boolean;
  createdAt: Date;
};

export type PriceContext = {
  channelId: string;
  locationId: string | null;
  eventId?: string | null;
  at: Date;
  timeZone: string;
};

export type VariantRef = { variantId: string; productId: string; categoryId: string | null; basePricePaise: number };

export type ResolvedPrice = {
  pricePaise: number;
  available: boolean;
  source: "base" | "override" | "rule";
  sourceId: string | null;
  label: string;
};

function inWindow(at: Date, startsAt: Date | null, endsAt: Date | null) {
  return (!startsAt || startsAt <= at) && (!endsAt || at < endsAt);
}

export function pickOverride(
  overrides: OverrideRow[],
  itemType: OverrideRow["itemType"],
  itemId: string,
  ctx: PriceContext,
): OverrideRow | null {
  const candidates = overrides.filter(
    (o) =>
      o.channelId === ctx.channelId &&
      o.itemType === itemType &&
      o.itemId === itemId &&
      (o.locationId === null || o.locationId === ctx.locationId) &&
      inWindow(ctx.at, o.startsAt, o.endsAt),
  );
  candidates.sort((a, b) => {
    const loc = Number(b.locationId !== null) - Number(a.locationId !== null);
    if (loc) return loc;
    const sched = Number(b.startsAt !== null || b.endsAt !== null) - Number(a.startsAt !== null || a.endsAt !== null);
    if (sched) return sched;
    const time = b.createdAt.getTime() - a.createdAt.getTime();
    return time || a.id.localeCompare(b.id);
  });
  return candidates[0] ?? null;
}

function minuteInWindow(minute: number, start: number | null, end: number | null) {
  if (start === null || end === null) return true;
  if (start === end) return true;
  return start < end ? minute >= start && minute < end : minute >= start || minute < end;
}

export function ruleMatches(rule: RuleRow, v: VariantRef, ctx: PriceContext): boolean {
  if (!rule.isActive) return false;
  if (rule.channelId && rule.channelId !== ctx.channelId) return false;
  if (rule.locationId && rule.locationId !== ctx.locationId) return false;
  if (rule.eventId && rule.eventId !== (ctx.eventId ?? null)) return false;
  if (rule.scope === "category" && rule.scopeId !== v.categoryId) return false;
  if (rule.scope === "product" && rule.scopeId !== v.productId) return false;
  if (rule.scope === "variant" && rule.scopeId !== v.variantId) return false;
  if (!inWindow(ctx.at, rule.startsAt, rule.endsAt)) return false;
  if (rule.daysOfWeek?.length || rule.startMinute !== null) {
    const p = localParts(ctx.at, ctx.timeZone);
    if (rule.daysOfWeek?.length && !rule.daysOfWeek.includes(p.dow)) return false;
    if (!minuteInWindow(p.hour * 60 + p.minute, rule.startMinute, rule.endMinute)) return false;
  }
  return true;
}

const SCOPE_RANK = { variant: 3, product: 2, category: 1, all: 0 } as const;

export function ruleSpecificity(rule: Pick<RuleRow, "scope" | "eventId" | "locationId" | "channelId">): number {
  return (
    SCOPE_RANK[rule.scope] * 1000 +
    (rule.eventId ? 400 : 0) +
    (rule.locationId ? 200 : 0) +
    (rule.channelId ? 100 : 0)
  );
}

export function compareRules(a: RuleRow, b: RuleRow): number {
  return (
    ruleSpecificity(b) - ruleSpecificity(a) ||
    b.priority - a.priority ||
    a.createdAt.getTime() - b.createdAt.getTime() ||
    a.id.localeCompare(b.id)
  );
}

export function roundPrice(pricePaise: number, rounding: RuleRow["rounding"]): number {
  const step = { none: 0, nearest_1: 100, nearest_5: 500, nearest_10: 1000, end_9: 0 }[rounding];
  if (rounding === "end_9") {
    const rupees = Math.ceil(pricePaise / 100);
    return (rupees - (rupees % 10) + 9) * 100;
  }
  if (!step) return pricePaise;
  return Math.floor((pricePaise + step / 2) / step) * step;
}

export function applyRule(base: number, rule: Pick<RuleRow, "adjustment" | "value" | "rounding" | "minPricePaise" | "maxPricePaise">): number {
  let price: number;
  switch (rule.adjustment) {
    case "fixed_price":
      price = rule.value;
      break;
    case "amount_delta":
      price = base + rule.value;
      break;
    case "percent_markup":
      price = base + applyBps(base, rule.value);
      break;
    case "percent_discount":
      price = base - applyBps(base, rule.value);
      break;
  }
  price = roundPrice(Math.max(0, price), rule.rounding);
  if (rule.minPricePaise !== null && price < rule.minPricePaise) price = rule.minPricePaise;
  if (rule.maxPricePaise !== null && price > rule.maxPricePaise) price = rule.maxPricePaise;
  return Math.max(0, price);
}

export function resolveVariantPrice(
  v: VariantRef,
  overrides: OverrideRow[],
  rules: RuleRow[],
  ctx: PriceContext,
): ResolvedPrice {
  const override = pickOverride(overrides, "variant", v.variantId, ctx);
  const available = override ? override.isAvailable : true;
  if (override && override.pricePaise !== null) {
    return { pricePaise: override.pricePaise, available, source: "override", sourceId: override.id, label: "Channel price" };
  }
  const best = rules.filter((r) => ruleMatches(r, v, ctx)).sort(compareRules)[0];
  if (best) {
    return { pricePaise: applyRule(v.basePricePaise, best), available, source: "rule", sourceId: best.id, label: best.name };
  }
  return { pricePaise: v.basePricePaise, available, source: "base", sourceId: null, label: "Base price" };
}

export function resolveModifierPrice(
  optionId: string,
  basePricePaise: number,
  overrides: OverrideRow[],
  ctx: PriceContext,
): { pricePaise: number; available: boolean; source: "base" | "override" } {
  const o = pickOverride(overrides, "modifier_option", optionId, ctx);
  if (!o) return { pricePaise: basePricePaise, available: true, source: "base" };
  return { pricePaise: o.pricePaise ?? basePricePaise, available: o.isAvailable, source: o.pricePaise === null ? "base" : "override" };
}

/* ---------- conflict detection ---------- */

function rangesOverlap(aStart: Date | null, aEnd: Date | null, bStart: Date | null, bEnd: Date | null) {
  const s1 = aStart?.getTime() ?? -Infinity;
  const e1 = aEnd?.getTime() ?? Infinity;
  const s2 = bStart?.getTime() ?? -Infinity;
  const e2 = bEnd?.getTime() ?? Infinity;
  return s1 < e2 && s2 < e1;
}

function minuteSet(start: number | null, end: number | null): (m: number) => boolean {
  return (m) => minuteInWindow(m, start, end);
}

function minutesOverlap(a: RuleRow, b: RuleRow) {
  const fa = minuteSet(a.startMinute, a.endMinute);
  const fb = minuteSet(b.startMinute, b.endMinute);
  for (let m = 0; m < 1440; m += 5) if (fa(m) && fb(m)) return true;
  return false;
}

function daysOverlap(a: number[] | null, b: number[] | null) {
  if (!a?.length || !b?.length) return true;
  return a.some((d) => b.includes(d));
}

export type RuleConflict = { a: RuleRow; b: RuleRow; reason: string };

/**
 * Two active rules conflict when they can match the same item at the same moment with equal
 * specificity and equal priority — the engine then falls back to "oldest wins", which the
 * owner should resolve explicitly by changing priority or narrowing a rule.
 */
export function detectRuleConflicts(rules: RuleRow[]): RuleConflict[] {
  const active = rules.filter((r) => r.isActive);
  const conflicts: RuleConflict[] = [];
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      if (ruleSpecificity(a) !== ruleSpecificity(b) || a.priority !== b.priority) continue;
      if (a.scope !== b.scope || a.scopeId !== b.scopeId) continue;
      if (a.channelId !== b.channelId || a.locationId !== b.locationId || a.eventId !== b.eventId) continue;
      if (!rangesOverlap(a.startsAt, a.endsAt, b.startsAt, b.endsAt)) continue;
      if (!daysOverlap(a.daysOfWeek, b.daysOfWeek)) continue;
      if (!minutesOverlap(a, b)) continue;
      conflicts.push({ a, b, reason: "Same target, same priority, overlapping schedule" });
    }
  }
  return conflicts;
}
