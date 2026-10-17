import { presetRange, previousRange, type DateRange, type RangePreset } from "@/lib/time";

const PRESETS: RangePreset[] = ["today", "yesterday", "7d", "week", "month", "30d", "year", "custom"];
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Reads ?range / ?from / ?to into an inclusive business-day range (or null for "all"). */
export function rangeFromParams(
  sp: Record<string, string | string[] | undefined>,
  timeZone: string,
  fallback: RangePreset | "all" = "today",
): { range: DateRange | null; preset: string; previous: DateRange | null } {
  const get = (k: string) => (Array.isArray(sp[k]) ? sp[k]?.[0] : sp[k]) as string | undefined;
  const raw = get("range") ?? fallback;
  if (raw === "all") return { range: null, preset: "all", previous: null };
  const preset = (PRESETS as string[]).includes(raw) ? (raw as RangePreset) : (fallback === "all" ? "today" : fallback);
  const from = get("from");
  const to = get("to");
  const custom = preset === "custom" && from && to && ISO.test(from) && ISO.test(to) ? { from, to } : undefined;
  const range = presetRange(custom ? "custom" : preset === "custom" ? "today" : preset, new Date(), timeZone, custom);
  return { range, preset, previous: previousRange(range) };
}
