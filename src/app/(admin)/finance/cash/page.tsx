import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requirePermission } from "@/server/auth/context";
import { getSettings } from "@/server/services/business";
import { cashSummary } from "@/server/services/cash";
import { formatters } from "@/lib/format";
import { businessDay, rangeBounds } from "@/lib/time";
import { Badge, Card, CardBody, CardHeader, PageHeader, StatCard } from "@/components/ui/layout";
import { DataTable } from "@/components/ui/data-table";
import { CashMovementButtons, CloseSessionForm, OpenSessionForm } from "./cash-panels";

export const metadata = { title: "Cash & Daily Close" };

export default async function CashPage() {
  const actor = await requirePermission("cash.manage");
  const settings = await getSettings(db, actor.businessId);
  const f = formatters(settings);
  const [open] = await db.select().from(s.cashSessions).where(and(eq(s.cashSessions.businessId, actor.businessId), eq(s.cashSessions.status, "open"))).limit(1);
  const summary = open ? await cashSummary(db, open.id) : null;
  const moves = open
    ? await db.select({ m: s.cashMovements, by: s.users.name }).from(s.cashMovements).leftJoin(s.users, eq(s.users.id, s.cashMovements.actorId)).where(eq(s.cashMovements.cashSessionId, open.id)).orderBy(desc(s.cashMovements.createdAt))
    : [];
  const history = await db
    .select({ c: s.cashSessions, opener: s.users.name })
    .from(s.cashSessions)
    .leftJoin(s.users, eq(s.users.id, s.cashSessions.openedBy))
    .where(and(eq(s.cashSessions.businessId, actor.businessId), eq(s.cashSessions.status, "closed")))
    .orderBy(desc(s.cashSessions.closedAt))
    .limit(30);
  const staff = await db.select({ id: s.users.id, name: s.users.name }).from(s.users).where(and(eq(s.users.businessId, actor.businessId), eq(s.users.status, "active")));

  // Today's takings by payment method (all channels) for the daily close.
  const today = businessDay(new Date(), settings.timezone);
  const { start, end } = rangeBounds({ from: today, to: today }, settings.timezone);
  const byMethod = await db
    .select({ method: s.payments.method, total: sql<string>`sum(${s.payments.amountPaise})`, n: sql<number>`count(*)` })
    .from(s.payments)
    .where(and(eq(s.payments.businessId, actor.businessId), eq(s.payments.status, "succeeded"), sql`${s.payments.createdAt} >= ${start}`, sql`${s.payments.createdAt} < ${end}`))
    .groupBy(s.payments.method);
  const [refundsToday] = await db
    .select({ total: sql<string>`coalesce(sum(${s.refunds.amountPaise}),0)` })
    .from(s.refunds)
    .where(and(eq(s.refunds.businessId, actor.businessId), eq(s.refunds.status, "succeeded"), sql`${s.refunds.createdAt} >= ${start}`, sql`${s.refunds.createdAt} < ${end}`));

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader title="Cash & Daily Close" description="Drawer float, cash movements, counted cash and variance. Expected cash is calculated from recorded sales, refunds and movements." />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 ft-reveal">
        {byMethod.length === 0 ? <StatCard label="Takings today" value={f.money(0)} sub="No payments recorded today" /> : null}
        {byMethod.map((m) => (
          <StatCard key={m.method} label={`${m.method.toUpperCase()} today`} value={f.money(Number(m.total))} sub={`${m.n} payment(s)`} />
        ))}
        <StatCard label="Refunds today" value={f.money(Number(refundsToday.total))} />
      </div>

      {!open ? (
        <div className="max-w-lg ft-reveal">
          <OpenSessionForm currency={settings.currency} locale={settings.locale} />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2 ft-reveal">
          <Card className="ft-card-hover shadow-sm">
            <CardHeader title="Open drawer" description={`Opened ${f.dateTime(open.openedAt)}`} actions={<CashMovementButtons sessionId={open.id} />} />
            <CardBody>
              <dl className="tabular space-y-1.5 text-sm">
                <Row label="Opening float" value={f.money(summary!.openingFloatPaise)} />
                <Row label="+ Cash sales" value={f.money(summary!.cashSalesPaise)} />
                <Row label="− Cash refunds" value={f.money(summary!.cashRefundsPaise)} />
                <Row label="+ Cash in" value={f.money(summary!.payInsPaise)} />
                <Row label="− Cash out" value={f.money(summary!.payOutsPaise)} />
                <Row label="− Bank deposits" value={f.money(summary!.depositsPaise)} />
                <Row label="+ Cash added" value={f.money(summary!.withdrawalsPaise)} />
                <Row label="− Expenses paid from drawer" value={f.money(summary!.cashExpensesPaise)} />
                <Row label="− Supplier payments in cash" value={f.money(summary!.supplierCashPaymentsPaise)} />
                <div className="flex justify-between border-t border-line pt-2 text-base font-semibold">
                  <dt>Expected in drawer</dt>
                  <dd>{f.money(summary!.expectedPaise)}</dd>
                </div>
              </dl>
              {moves.length ? (
                <ul className="mt-4 divide-y divide-line border-t border-line text-sm">
                  {moves.map(({ m, by }) => (
                    <li key={m.id} className="flex justify-between py-2 hover:bg-brand-50/30 transition-colors">
                      <span>
                        {m.kind.replace("_", " ")} · {m.reason}
                        <span className="block text-xs text-muted">
                          {f.time(m.createdAt)} · {by}
                        </span>
                      </span>
                      <span className="tabular">{f.money(m.amountPaise)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </CardBody>
          </Card>
          <CloseSessionForm sessionId={open.id} expectedPaise={summary!.expectedPaise} currency={settings.currency} locale={settings.locale} staff={staff.filter((u) => u.id !== actor.userId)} />
        </div>
      )}

      <Card className="ft-card-hover shadow-sm mt-8">
        <CardHeader title="Closed sessions" />
        <DataTable
          rows={history}
          rowKey={(r) => r.c.id}
          rowHref={(r) => `/finance/cash/${r.c.id}`}
          columns={[
            { key: "closed", header: "Closed", mobile: "title", cell: (r) => f.dateTime(r.c.closedAt) },
            { key: "by", header: "Opened by", cell: (r) => r.opener ?? "—" },
            { key: "exp", header: "Expected", align: "right", cell: (r) => <span className="tabular">{f.money(r.c.expectedCashPaise ?? 0)}</span> },
            { key: "cnt", header: "Counted", align: "right", cell: (r) => <span className="tabular">{f.money(r.c.countedCashPaise ?? 0)}</span> },
            {
              key: "var",
              header: "Variance",
              align: "right",
              cell: (r) => <span className={`tabular ${(r.c.variancePaise ?? 0) === 0 ? "text-emerald-700" : "text-red-700"}`}>{f.money(r.c.variancePaise ?? 0)}</span>,
            },
            {
              key: "ok",
              header: "Approved",
              cell: (r) => (r.c.approvedBy ? <Badge tone="green">Approved</Badge> : Math.abs(r.c.variancePaise ?? 0) >= settings.cashVarianceAlertPaise ? <Badge tone="amber">Needs approval</Badge> : <Badge>—</Badge>),
            },
          ]}
        />
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
