/**
 * Money rules (used everywhere):
 * - Amounts are integer paise (1/100 of the currency unit). Never floats.
 * - Rates are integer basis points (1 bps = 0.01%).
 * - Rounding is half away from zero, applied once per computed amount (per line, per tax rate).
 */

/** Integer division rounded half away from zero. b must be > 0. */
export function divRound(a: number, b: number): number {
  if (!Number.isInteger(a) || !Number.isInteger(b) || b <= 0) {
    throw new Error(`divRound expects integers and b > 0 (got ${a}, ${b})`);
  }
  const sign = a < 0 ? -1 : 1;
  const abs = Math.abs(a);
  return sign * Math.floor((2 * abs + b) / (2 * b));
}

/** amount × bps / 10000, rounded half away from zero. */
export function applyBps(amountPaise: number, bps: number): number {
  return divRound(amountPaise * bps, 10_000);
}

/** Rounds a possibly-fractional paise value (e.g. cost math) to whole paise. */
export function roundPaise(value: number): number {
  if (!Number.isFinite(value)) throw new Error("roundPaise: non-finite value");
  const sign = value < 0 ? -1 : 1;
  return sign * Math.round(Math.abs(value) + Number.EPSILON * 10);
}

const MONEY_RE = /^-?\d{1,9}(\.\d{1,2})?$/;

/** Parses user-entered "150", "150.5", "₹1,250.75" into paise. Returns null when invalid. */
export function parseMoney(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const raw = String(input).replace(/[₹,\s]/g, "").replace(/^Rs\.?/i, "");
  if (raw === "" || !MONEY_RE.test(raw)) return null;
  const negative = raw.startsWith("-");
  const [whole, frac = ""] = raw.replace("-", "").split(".");
  const paise = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return negative ? -paise : paise;
}

/** Paise → "150.00" (plain decimal, for inputs and CSV). */
export function toDecimalString(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

const formatters = new Map<string, Intl.NumberFormat>();

export function formatMoney(paise: number, currency = "INR", locale = "en-IN"): string {
  const key = `${currency}|${locale}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, { style: "currency", currency, minimumFractionDigits: 2 });
    formatters.set(key, f);
  }
  return f.format(paise / 100);
}

/** Basis points → "12.5%". */
export function formatBps(bps: number, digits = 1): string {
  return `${(bps / 100).toFixed(digits)}%`;
}

/** Splits `total` across weights proportionally; remainder goes to the largest weights first. Deterministic. */
export function allocate(total: number, weights: number[]): number[] {
  if (!Number.isInteger(total)) throw new Error("allocate: total must be an integer");
  const sum = weights.reduce((a, b) => a + b, 0);
  if (weights.length === 0) return [];
  if (sum <= 0) return weights.map((_, i) => (i === 0 ? total : 0));
  const shares = weights.map((w) => Math.floor((total * w) / sum));
  let remainder = total - shares.reduce((a, b) => a + b, 0);
  const order = weights
    .map((w, i) => ({ w, i }))
    .sort((a, b) => b.w - a.w || a.i - b.i)
    .map((x) => x.i);
  const result = [...shares];
  for (let k = 0; remainder > 0; k = (k + 1) % order.length, remainder--) result[order[k]] += 1;
  return result;
}

/** Rounds a total to the nearest rupee; returns the adjustment (may be negative). */
export function rupeeRoundingAdjustment(totalPaise: number): number {
  return divRound(totalPaise, 100) * 100 - totalPaise;
}
