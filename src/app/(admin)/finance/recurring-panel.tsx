"use client";

import { useState } from "react";
import { Pencil, Plus, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader, EmptyState } from "@/components/ui/layout";
import { Checkbox, Field, FormGrid, Input, Select } from "@/components/ui/form";
import { Dialog, useAction } from "@/components/ui/client";
import { formatMoney, parseMoney, toDecimalString } from "@/lib/money";
import { runRecurringNowAction, saveRecurringAction } from "./actions";

export type RecurringRow = { id: string; categoryId: string; category: string; description: string; amountPaise: number; frequency: "weekly" | "monthly" | "quarterly" | "yearly"; nextDueOn: string; vendor: string | null; isActive: boolean };

export function RecurringPanel({ rows, categories, canManage }: { rows: RecurringRow[]; categories: { id: string; name: string }[]; canManage: boolean }) {
  const [edit, setEdit] = useState<(Omit<RecurringRow, "amountPaise" | "category" | "id"> & { id?: string; amount: string }) | null>(null);
  const save = useAction(saveRecurringAction, { success: "Recurring expense saved.", onSuccess: () => setEdit(null) });
  const runNow = useAction(runRecurringNowAction, { success: (d) => (d.created ? `${d.created} expense(s) created for approval.` : "Nothing due.") });
  return (
    <Card>
      <CardHeader
        title="Recurring expenses"
        description="Rent, parking permits, subscriptions. Due items are created daily as submitted expenses that still need approval."
        actions={
          canManage ? (
            <>
              <Button variant="ghost" loading={runNow.pending} onClick={() => runNow.run({})}>
                <RefreshCw className="size-4" /> Run now
              </Button>
              <Button variant="secondary" onClick={() => setEdit({ categoryId: categories[0]?.id ?? "", description: "", amount: "", frequency: "monthly", nextDueOn: new Date().toISOString().slice(0, 10), vendor: "", isActive: true })}>
                <Plus className="size-4" /> Add
              </Button>
            </>
          ) : null
        }
      />
      <CardBody className="p-0">
        {rows.length === 0 ? (
          <EmptyState title="No recurring expenses" />
        ) : (
          <ul className="divide-y divide-line text-sm">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <span>
                  <span className="font-medium">{r.description}</span> {r.isActive ? null : <Badge>Paused</Badge>}
                  <span className="block text-xs text-muted">
                    {r.category} · {r.frequency} · next {r.nextDueOn}
                    {r.vendor ? ` · ${r.vendor}` : ""}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="tabular">{formatMoney(r.amountPaise)}</span>
                  {canManage ? (
                    <Button size="sm" variant="ghost" aria-label="Edit" onClick={() => setEdit({ ...r, vendor: r.vendor ?? "", amount: toDecimalString(r.amountPaise) })}>
                      <Pencil className="size-4" />
                    </Button>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
      <Dialog
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.id ? "Edit recurring expense" : "New recurring expense"}
        footer={
          <Button
            loading={save.pending}
            onClick={() =>
              edit &&
              save.run({ id: edit.id, categoryId: edit.categoryId, description: edit.description, amountPaise: parseMoney(edit.amount) ?? 0, frequency: edit.frequency, nextDueOn: edit.nextDueOn, vendor: edit.vendor || null, isActive: edit.isActive })
            }
          >
            Save
          </Button>
        }
      >
        {edit ? (
          <FormGrid>
            <Field label="Description" required className="sm:col-span-2" error={save.fieldErrors.description}>
              {(p) => <Input {...p} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />}
            </Field>
            <Field label="Category">
              {(p) => (
                <Select {...p} value={edit.categoryId} onChange={(e) => setEdit({ ...edit, categoryId: e.target.value })}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Amount (₹)" error={save.fieldErrors.amountPaise}>
              {(p) => <Input {...p} inputMode="decimal" value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} />}
            </Field>
            <Field label="Frequency">
              {(p) => (
                <Select {...p} value={edit.frequency} onChange={(e) => setEdit({ ...edit, frequency: e.target.value as RecurringRow["frequency"] })}>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="yearly">Yearly</option>
                </Select>
              )}
            </Field>
            <Field label="Next due">{(p) => <Input {...p} type="date" value={edit.nextDueOn} onChange={(e) => setEdit({ ...edit, nextDueOn: e.target.value })} />}</Field>
            <Field label="Vendor">{(p) => <Input {...p} value={edit.vendor ?? ""} onChange={(e) => setEdit({ ...edit, vendor: e.target.value })} />}</Field>
            <div className="flex items-end">
              <Checkbox label="Active" checked={edit.isActive} onChange={(e) => setEdit({ ...edit, isActive: e.target.checked })} />
            </div>
          </FormGrid>
        ) : null}
      </Dialog>
    </Card>
  );
}
