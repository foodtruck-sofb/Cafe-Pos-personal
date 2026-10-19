import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { Download } from "lucide-react";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { getSettings, listChannels } from "@/server/services/business";
import { reportById } from "@/server/services/report-center";
import { rangeFromParams } from "@/server/range";
import { formatCell } from "@/server/report-format";
import { formatters } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Card, EmptyState, Notice, PageHeader } from "@/components/ui/layout";
import { LinkButton } from "@/components/ui/button";
import { FilterSelect } from "@/components/ui/client";
import { DateRangeFilter } from "@/components/date-range";

export const metadata = { title: "Report" };

export default async function ReportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePermission("reports.view");
  const { id } = await params;
  const def = reportById(id);
  if (!def) notFound();
  const sp = await searchParams;
  const settings = await getSettings(db, actor.businessId);
  const { range } = rangeFromParams(sp, settings.timezone, "month");
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const channelId = def.filters.includes("channel") ? get("channel") : undefined;
  const locationId = def.filters.includes("location") ? get("location") : undefined;
  const includeDemo = get("demo") === "1";
  const [table, channels, locations] = await Promise.all([
    def.run({ db, businessId: actor.businessId, range: range!, settings, channelId, locationId, includeDemo }),
    listChannels(db, actor.businessId),
    db.select({ id: s.locations.id, name: s.locations.name }).from(s.locations).where(and(eq(s.locations.businessId, actor.businessId))),
  ]);
  const f = formatters(settings);
  const qs = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : []))).toString();

  return (
    <div className="space-y-5">
      <PageHeader
        crumbs={[{ label: "Report library", href: "/reports/library" }, { label: def.title }]}
        title={def.title}
        description={`${def.description} · ${f.date(range!.from)} – ${f.date(range!.to)}`}
        actions={
          can(actor, "reports.export") ? (
            <LinkButton href={`/api/reports/${def.id}?${qs}`} variant="secondary">
              <Download className="size-4" /> Export CSV
            </LinkButton>
          ) : null
        }
      />
      <div className="flex flex-col gap-3">
        <DateRangeFilter defaultPreset="month" />
        <div className="flex flex-wrap gap-2">
          {def.filters.includes("channel") ? <FilterSelect param="channel" label="Channel" options={channels.map((c) => ({ value: c.id, label: c.name }))} /> : null}
          {def.filters.includes("location") ? <FilterSelect param="location" label="Location" options={locations.map((l) => ({ value: l.id, label: l.name }))} /> : null}
          <FilterSelect param="demo" label="Demo data" options={[{ value: "1", label: "Include demo records" }]} />
        </div>
      </div>
      {includeDemo ? <Notice tone="amber">Demo records are included. Don&apos;t use these figures for real decisions.</Notice> : null}
      <Card className="overflow-x-auto">
        {table.rows.length === 0 ? (
          <EmptyState title="No data for this period" description="Try a wider date range." />
        ) : (
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-line bg-canvas/60 text-xs text-muted uppercase">
                {table.columns.map((c) => (
                  <th key={c.key} scope="col" className={cn("px-4 py-2.5 whitespace-nowrap", c.type === "text" || c.type === "date" || c.type === "datetime" ? "text-left" : "text-right")}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r, i) => (
                <tr key={i} className="border-b border-line last:border-0">
                  {table.columns.map((c) => (
                    <td key={c.key} className={cn("px-4 py-2.5", c.type === "text" || c.type === "date" || c.type === "datetime" ? "text-left" : "tabular text-right", typeof r[c.key] === "number" && (r[c.key] as number) < 0 && c.type === "money" && "text-red-700")}>
                      {formatCell(c.type, r[c.key], f)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {table.totals ? (
              <tfoot>
                <tr className="border-t-2 border-line bg-canvas/40 font-semibold">
                  {table.columns.map((c) => (
                    <td key={c.key} className={cn("px-4 py-2.5", c.type === "text" || c.type === "date" || c.type === "datetime" ? "text-left" : "tabular text-right")}>
                      {c.key in table.totals! ? formatCell(c.type === "date" ? "text" : c.type, table.totals![c.key], f) : ""}
                    </td>
                  ))}
                </tr>
              </tfoot>
            ) : null}
          </table>
        )}
      </Card>
      {table.notes?.length ? (
        <ul className="space-y-1 text-xs text-muted">
          {table.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
