export type LocalParts = { year: number; month: number; day: number; hour: number; minute: number; dow: number };

const partFormatters = new Map<string, Intl.DateTimeFormat>();
const DOW: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Wall-clock parts of an instant in a time zone. */
export function localParts(date: Date, timeZone: string): LocalParts {
  let f = partFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
    });
    partFormatters.set(timeZone, f);
  }
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(date)) p[part.type] = part.value;
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour) % 24,
    minute: Number(p.minute),
    dow: DOW[p.weekday] ?? 0,
  };
}

/** "YYYY-MM-DD" of the instant in the business time zone. */
export function businessDay(date: Date, timeZone: string): string {
  const p = localParts(date, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

export function minuteOfDay(date: Date, timeZone: string): number {
  const p = localParts(date, timeZone);
  return p.hour * 60 + p.minute;
}

function offsetMs(date: Date, timeZone: string): number {
  const p = localParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return asUtc - Math.floor(date.getTime() / 60_000) * 60_000;
}

/** The UTC instant of local midnight at the start of `day` ("YYYY-MM-DD") in the zone. */
export function startOfBusinessDay(day: string, timeZone: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, 0);
  const first = guess - offsetMs(new Date(guess), timeZone);
  return new Date(guess - offsetMs(new Date(first), timeZone));
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export type DateRange = { from: string; to: string };

export type RangePreset = "today" | "yesterday" | "7d" | "week" | "month" | "30d" | "year" | "custom";

/** Inclusive business-day range for a preset, relative to `now` in the business zone. */
export function presetRange(preset: RangePreset, now: Date, timeZone: string, custom?: DateRange): DateRange {
  const today = businessDay(now, timeZone);
  const p = localParts(now, timeZone);
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "yesterday":
      return { from: addDays(today, -1), to: addDays(today, -1) };
    case "7d":
      return { from: addDays(today, -6), to: today };
    case "30d":
      return { from: addDays(today, -29), to: today };
    case "week": {
      const mondayOffset = (p.dow + 6) % 7;
      return { from: addDays(today, -mondayOffset), to: today };
    }
    case "month":
      return { from: `${today.slice(0, 8)}01`, to: today };
    case "year":
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case "custom":
      if (!custom) return { from: today, to: today };
      return custom.from <= custom.to ? custom : { from: custom.to, to: custom.from };
  }
}

/** The equal-length range immediately before `range` (for period comparison). */
export function previousRange(range: DateRange): DateRange {
  const len = daysBetween(range.from, range.to) + 1;
  return { from: addDays(range.from, -len), to: addDays(range.from, -1) };
}

/** UTC bounds [start, end) covering an inclusive business-day range. */
export function rangeBounds(range: DateRange, timeZone: string): { start: Date; end: Date } {
  return { start: startOfBusinessDay(range.from, timeZone), end: startOfBusinessDay(addDays(range.to, 1), timeZone) };
}
