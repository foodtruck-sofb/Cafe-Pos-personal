import type { ColType, ReportRow } from "./services/report-center";
import { formatters } from "@/lib/format";
import { toDecimalString } from "@/lib/money";

/** Display formatting for a report cell. */
export function formatCell(type: ColType, v: ReportRow[string], f: ReturnType<typeof formatters>): string {
  if (v === null || v === undefined || v === "") return "—";
  switch (type) {
    case "money":
      return f.money(Number(v) || 0); // `|| 0` turns -0 into 0 so zero lines don't show "-₹0.00"
    case "pct":
      return `${(Number(v) / 100).toFixed(1)}%`;
    case "int":
      return Number(v).toLocaleString("en-IN");
    case "qty":
      return f.qty(Number(v));
    case "date":
      return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? f.date(String(v)) : String(v);
    case "datetime":
      return f.dateTime(String(v));
    default:
      return String(v);
  }
}

/** Plain values for CSV: money as decimal rupees, percentages as numbers. */
export function csvCell(type: ColType, v: ReportRow[string]): string {
  if (v === null || v === undefined) return "";
  if (type === "money") return toDecimalString(Number(v));
  if (type === "pct") return (Number(v) / 100).toFixed(2);
  return String(v);
}
