import { formatMoney } from "./money";

export type Formatters = {
  money: (paise: number) => string;
  date: (d: Date | string | null | undefined) => string;
  dateTime: (d: Date | string | null | undefined) => string;
  time: (d: Date | string | null | undefined) => string;
  qty: (n: number, unit?: string) => string;
};

/** Business-locale formatters (currency, time zone) shared by server pages. */
export function formatters(settings: { currency: string; locale: string; timezone: string }): Formatters {
  const d = new Intl.DateTimeFormat(settings.locale, { dateStyle: "medium", timeZone: settings.timezone });
  const dt = new Intl.DateTimeFormat(settings.locale, { dateStyle: "medium", timeStyle: "short", timeZone: settings.timezone });
  const t = new Intl.DateTimeFormat(settings.locale, { timeStyle: "short", timeZone: settings.timezone });
  const n = new Intl.NumberFormat(settings.locale, { maximumFractionDigits: 3 });
  const toDate = (v: Date | string) => (typeof v === "string" ? new Date(v.length === 10 ? `${v}T12:00:00Z` : v) : v);
  return {
    money: (p) => formatMoney(p, settings.currency, settings.locale),
    date: (v) => (v ? d.format(toDate(v)) : "—"),
    dateTime: (v) => (v ? dt.format(toDate(v)) : "—"),
    time: (v) => (v ? t.format(toDate(v)) : "—"),
    qty: (x, unit) => `${n.format(x)}${unit ? ` ${unit}` : ""}`,
  };
}

export function humanize(s: string): string {
  return s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}
