"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Dialog, useAction } from "@/components/ui/client";
import { formatMoney, parseMoney } from "@/lib/money";
import { cashMovementAction, closeSessionAction, openSessionAction } from "./actions";

const DENOMS = [50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100];

export function OpenSessionForm({ currency, locale }: { currency: string; locale: string }) {
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const { run, pending } = useAction(openSessionAction, { success: "Cash drawer opened." });
  const p = parseMoney(amount || "0");
  return (
    <Card>
      <CardHeader title="Open the cash drawer" description="Count the float (starting change) in the drawer." />
      <CardBody className="space-y-4">
        <Field label="Opening float (₹)">{(pp) => <Input {...pp} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />}</Field>
        <Field label="Notes (optional)">{(pp) => <Input {...pp} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
        <Button size="lg" loading={pending} disabled={p === null} onClick={() => p !== null && run({ openingFloatPaise: p, notes: notes || undefined })}>
          Open drawer with {formatMoney(p ?? 0, currency, locale)}
        </Button>
      </CardBody>
    </Card>
  );
}

export function CashMovementButtons({ sessionId }: { sessionId: string }) {
  const [kind, setKind] = useState<null | "pay_in" | "pay_out" | "deposit" | "withdrawal" | "expense">(null);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const { run, pending } = useAction(cashMovementAction, {
    success: "Recorded.",
    onSuccess: () => {
      setKind(null);
      setAmount("");
      setReason("");
    },
  });
  const labels = { pay_in: "Cash in", pay_out: "Cash out", deposit: "Bank deposit", withdrawal: "Cash added", expense: "Paid expense from drawer" } as const;
  const p = parseMoney(amount);
  return (
    <div className="flex flex-wrap gap-2">
      {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
        <Button key={k} variant="secondary" size="sm" onClick={() => setKind(k)}>
          {labels[k]}
        </Button>
      ))}
      <Dialog
        open={!!kind}
        onClose={() => setKind(null)}
        title={kind ? labels[kind] : ""}
        description={kind === "expense" ? "Record the expense under Finance too so it's categorised. This only adjusts the drawer." : undefined}
        footer={
          <Button loading={pending} disabled={!p || p <= 0 || reason.trim().length < 3} onClick={() => kind && p && run({ sessionId, kind, amountPaise: p, reason })}>
            Record
          </Button>
        }
      >
        <div className="space-y-4">
          <Field label="Amount (₹)">{(pp) => <Input {...pp} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>
          <Field label="Reason" required>{(pp) => <Input {...pp} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
        </div>
      </Dialog>
    </div>
  );
}

export function CloseSessionForm({
  sessionId,
  expectedPaise,
  currency,
  locale,
  staff,
}: {
  sessionId: string;
  expectedPaise: number;
  currency: string;
  locale: string;
  staff: { id: string; name: string }[];
}) {
  const [counts, setCounts] = useState<Record<number, string>>({});
  const [manual, setManual] = useState("");
  const [notes, setNotes] = useState("");
  const [handover, setHandover] = useState("");
  const [result, setResult] = useState<{ variancePaise: number; expectedPaise: number } | null>(null);
  const fmt = (p: number) => formatMoney(p, currency, locale);
  const fromDenoms = useMemo(() => DENOMS.reduce((a, d) => a + d * (Number.parseInt(counts[d] ?? "", 10) || 0), 0), [counts]);
  const counted = manual ? parseMoney(manual) : fromDenoms;
  const { run, pending } = useAction(closeSessionAction, { success: "Drawer closed.", onSuccess: (d) => setResult(d) });
  const variance = counted === null ? null : counted - expectedPaise;
  if (result) {
    return (
      <Card>
        <CardHeader title="Drawer closed" />
        <CardBody>
          <p className="text-sm">
            Expected {fmt(result.expectedPaise)} · variance <strong className={result.variancePaise === 0 ? "text-emerald-700" : "text-red-700"}>{fmt(result.variancePaise)}</strong>
          </p>
        </CardBody>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader title="Close the drawer" description="Count every note and coin, or enter the total. Variances above your alert threshold need a manager's approval." />
      <CardBody className="space-y-4">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {DENOMS.map((d) => (
            <label key={d} className="text-sm">
              <span className="text-muted">{fmt(d).replace(/\.00$/, "")}</span>
              <input
                inputMode="numeric"
                aria-label={`Count of ${d / 100}`}
                value={counts[d] ?? ""}
                onChange={(e) => setCounts({ ...counts, [d]: e.target.value.replace(/\D/g, "") })}
                className="mt-1 h-10 w-full rounded-lg border border-line px-2 text-right"
              />
            </label>
          ))}
        </div>
        <Field label="…or enter the counted total (₹)">{(p) => <Input {...p} inputMode="decimal" value={manual} onChange={(e) => setManual(e.target.value)} placeholder={fmt(fromDenoms)} />}</Field>
        <div className="flex flex-wrap gap-6 rounded-lg bg-canvas px-4 py-3 text-sm">
          <span>
            Counted <strong className="tabular">{counted === null ? "—" : fmt(counted)}</strong>
          </span>
          <span>
            Expected <strong className="tabular">{fmt(expectedPaise)}</strong>
          </span>
          <span>
            Variance <strong className={`tabular ${variance === 0 ? "text-emerald-700" : "text-red-700"}`}>{variance === null ? "—" : fmt(variance)}</strong>
          </span>
        </div>
        <Field label="Hand over to (starts a new session with this cash)" hint="Leave empty to close for the day.">
          {(p) => (
            <Select {...p} value={handover} onChange={(e) => setHandover(e.target.value)}>
              <option value="">No handover — end of day</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Notes">{(p) => <Textarea {...p} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Explain any variance" />}</Field>
        <Button
          size="lg"
          variant="primary"
          loading={pending}
          disabled={counted === null}
          onClick={() =>
            counted !== null &&
            run({
              sessionId,
              countedCashPaise: counted,
              denominations: JSON.stringify(counts),
              notes: notes || undefined,
              handOverToUserId: handover || null,
            })
          }
        >
          Close drawer
        </Button>
      </CardBody>
    </Card>
  );
}
