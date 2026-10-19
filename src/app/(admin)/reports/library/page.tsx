import Link from "next/link";
import { FileBarChart } from "lucide-react";
import { requirePermission } from "@/server/auth/context";
import { REPORTS } from "@/server/services/report-center";
import { Card, PageHeader } from "@/components/ui/layout";
import { ReportsTabs } from "../reports-tabs";

export const metadata = { title: "Report library" };

export default async function ReportLibraryPage() {
  await requirePermission("reports.view");
  const groups = [...new Set(REPORTS.map((r) => r.group))];
  return (
    <div className="space-y-6">
      <PageHeader title="Reports & Analytics" description="Every report uses the same metric definitions as the dashboard. Open a report to filter by date, channel or location and export CSV." />
      <ReportsTabs active="library" />
      {groups.map((g) => (
        <section key={g}>
          <h2 className="mb-2 text-sm font-semibold tracking-wide text-muted uppercase">{g}</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {REPORTS.filter((r) => r.group === g).map((r) => (
              <Link key={r.id} href={`/reports/library/${r.id}`} className="group">
                <Card className="h-full p-4 transition-colors group-hover:border-brand-300">
                  <p className="flex items-center gap-2 font-medium">
                    <FileBarChart className="size-4 text-brand-600" aria-hidden /> {r.title}
                  </p>
                  <p className="mt-1 text-sm text-muted">{r.description}</p>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
