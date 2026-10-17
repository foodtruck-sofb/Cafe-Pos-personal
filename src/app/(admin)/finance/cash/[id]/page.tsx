import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { getSettings } from "@/server/services/business";
import { cashSummary } from "@/server/services/cash";
import { formatters } from "@/lib/format";
import { Card, CardBody, CardHeader, DescriptionList, PageHeader } from "@/components/ui/layout";
import { ConfirmButton } from "@/components/ui/client";
import { approveVarianceAction } from "../actions";

export const metadata = { title: "Cash session" };

export default async function CashSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePermission("cash.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [row] = await db.select().from(s.cashSessions).where(and(eq(s.cashSessions.id, id), eq(s.cashSessions.businessId, actor.businessId)));
  if (!row) notFound();
  const settings = await getSettings(db, actor.businessId);
  const sum = await cashSummary(db, id);
  const users = await db.select({ id: s.users.id, name: s.users.name }).from(s.users).where(eq(s.users.businessId, actor.businessId));
  const name = (uid: string | null) => users.find((u) => u.id === uid)?.name ?? "—";
  const f = formatters(settings);
  let denoms: Record<string, string> = {};
  try {
    denoms = row.denominations ? JSON.parse(row.denominations) : {};
  } catch {
    denoms = {};
  }
  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        crumbs={[{ label: "Cash & Daily Close", href: "/finance/cash" }, { label: f.dateTime(row.openedAt) }]}
        title="Cash session"
        actions={
          row.status === "closed" && !row.approvedBy && row.variancePaise !== 0 && can(actor, "cash.approve") ? (
            <ConfirmButton action={approveVarianceAction} input={{ sessionId: id }} label="Approve variance" title="Approve this variance?" confirmVariant="primary" confirmLabel="Approve" success="Variance approved." />
          ) : null
        }
      />
      <div className="grid gap-6 lg:grid-cols-2 ft-reveal">
        <Card className="ft-card-hover shadow-sm">
          <CardHeader title="Summary" />
          <CardBody>
            <DescriptionList
              items={[
                { label: "Status", value: row.status },
                { label: "Opened", value: `${f.dateTime(row.openedAt)} by ${name(row.openedBy)}` },
                { label: "Closed", value: row.closedAt ? `${f.dateTime(row.closedAt)} by ${name(row.closedBy)}` : "—" },
                { label: "Opening float", value: f.money(row.openingFloatPaise) },
                { label: "Cash sales", value: f.money(sum.cashSalesPaise) },
                { label: "Cash refunds", value: f.money(sum.cashRefundsPaise) },
                { label: "Expected", value: f.money(row.expectedCashPaise ?? sum.expectedPaise) },
                { label: "Counted", value: row.countedCashPaise !== null ? f.money(row.countedCashPaise) : "—" },
                { label: "Variance", value: row.variancePaise !== null ? f.money(row.variancePaise) : "—" },
                { label: "Approved by", value: row.approvedBy ? name(row.approvedBy) : "—" },
                { label: "Handed over to", value: row.handedOverTo ? name(row.handedOverTo) : "—" },
                { label: "Notes", value: row.notes },
              ]}
            />
          </CardBody>
        </Card>
        <Card className="ft-card-hover shadow-sm">
          <CardHeader title="Denomination count" />
          <CardBody>
            {Object.keys(denoms).length === 0 ? (
              <p className="text-sm text-muted">Total entered directly.</p>
            ) : (
              <ul className="tabular space-y-1 text-sm">
                {Object.entries(denoms)
                  .filter(([, n]) => Number(n) > 0)
                  .map(([d, n]) => (
                    <li key={d} className="flex justify-between hover:bg-brand-50/30 rounded-lg p-1.5 transition-colors">
                      <span>
                        {f.money(Number(d))} × {n}
                      </span>
                      <span>{f.money(Number(d) * Number(n))}</span>
                    </li>
                  ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
