import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/server/db/client";
import { requireApiPermission } from "@/server/auth/context";
import { getSettings } from "@/server/services/business";
import { reportById } from "@/server/services/report-center";
import { rangeFromParams } from "@/server/range";
import { csvCell } from "@/server/report-format";
import { generateCSV } from "@/server/services/data-exchange";
import { audit } from "@/server/audit";
import { AppError, errorHeaders, httpStatus, logError } from "@/server/errors";

/** CSV export of a report. Requires reports.export; every export is audited. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireApiPermission("reports.export");
    const { id } = await params;
    const def = reportById(id);
    if (!def) return NextResponse.json({ error: "Unknown report" }, { status: 404 });
    const sp = Object.fromEntries(req.nextUrl.searchParams.entries());
    const settings = await getSettings(db, actor.businessId);
    const { range } = rangeFromParams(sp, settings.timezone, "month");
    const table = await def.run({
      db,
      businessId: actor.businessId,
      range: range!,
      settings,
      channelId: def.filters.includes("channel") ? sp.channel : undefined,
      locationId: def.filters.includes("location") ? sp.location : undefined,
      includeDemo: sp.demo === "1",
    });
    const rows = table.rows.map((r) => table.columns.map((c) => csvCell(c.type, r[c.key])));
    if (table.totals) rows.push(table.columns.map((c) => (c.key in table.totals! ? csvCell(c.type === "date" ? "text" : c.type, table.totals![c.key]) : "")));
    const csv = generateCSV(table.columns.map((c) => c.label), rows);
    await audit(db, actor, { action: "report.exported", entityType: "report", entityId: id, summary: `${def.title} ${range!.from}..${range!.to}` });
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${id}_${range!.from}_${range!.to}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof AppError) return NextResponse.json({ error: err.message }, { status: httpStatus(err), headers: errorHeaders(err) });
    logError("report.export", err);
    return NextResponse.json({ error: "Export failed" }, { status: 500 });
  }
}
