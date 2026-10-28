"use client";

import { useState } from "react";
import { Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, EmptyState } from "@/components/ui/layout";
import { Field, FormGrid, Input, Select, Textarea } from "@/components/ui/form";
import { Dialog, useAction } from "@/components/ui/client";
import { formatMoney, parseMoney } from "@/lib/money";
import { purchaseReturnAction } from "./actions";
import { useFmt } from "@/components/ui/format";

type Opt = { id: string; name: string };
export type ReturnRow = { id: string; when: string; supplier: string; ingredient: string; quantity: number; unit: string; creditPaise: number; reason: string };

export function ReturnsPanel({
  returns,
  suppliers,
  locations,
  ingredients,
  canManage,
}: {
  returns: ReturnRow[];
  suppliers: Opt[];
  locations: Opt[];
  ingredients: (Opt & { baseUnit: string })[];
  canManage: boolean;
}) {
  const fmt = useFmt();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ supplierId: suppliers[0]?.id ?? "", locationId: locations[0]?.id ?? "", ingredientId: ingredients[0]?.id ?? "", quantity: "", credit: "", reason: "" });
  const [key, setKey] = useState(() => `ret-${crypto.randomUUID()}`);
  const { run, pending, fieldErrors } = useAction(purchaseReturnAction, {
    success: "Return recorded and stock reduced.",
    onSuccess: () => {
      setOpen(false);
      setKey(`ret-${crypto.randomUUID()}`);
    },
  });
  const unit = ingredients.find((i) => i.id === f.ingredientId)?.baseUnit ?? "";
  return (
    <Card>
      <CardHeader
        title="Supplier returns"
        description="Damaged or wrong items sent back. Stock leaves through the ledger at average cost; the credit is tracked against the supplier."
        actions={
          canManage ? (
            <Button variant="secondary" onClick={() => setOpen(true)} disabled={!suppliers.length}>
              <Undo2 className="size-4" /> Return goods
            </Button>
          ) : null
        }
      />
      <CardBody className="p-0">
        {returns.length === 0 ? (
          <EmptyState title="No returns recorded" />
        ) : (
          <ul className="divide-y divide-line text-sm">
            {returns.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <span>
                  <span className="font-medium">{r.ingredient}</span> · {r.quantity} {r.unit} → {r.supplier}
                  <span className="block text-xs text-muted">
                    {fmt.dateTime(r.when)} · {r.reason}
                  </span>
                </span>
                <span className="tabular">{r.creditPaise ? `Credit ${formatMoney(r.creditPaise)}` : "No credit"}</span>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Return goods to supplier"
        footer={
          <Button
            loading={pending}
            disabled={!(Number(f.quantity) > 0) || f.reason.trim().length < 3}
            onClick={() =>
              run({ supplierId: f.supplierId, locationId: f.locationId, ingredientId: f.ingredientId, quantity: Number(f.quantity), creditPaise: parseMoney(f.credit || "0") ?? 0, reason: f.reason, requestKey: key })
            }
          >
            Record return
          </Button>
        }
      >
        <FormGrid>
          <Field label="Supplier">
            {(p) => (
              <Select {...p} value={f.supplierId} onChange={(e) => setF({ ...f, supplierId: e.target.value })}>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="From location">
            {(p) => (
              <Select {...p} value={f.locationId} onChange={(e) => setF({ ...f, locationId: e.target.value })}>
                {locations.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Item">
            {(p) => (
              <Select {...p} value={f.ingredientId} onChange={(e) => setF({ ...f, ingredientId: e.target.value })}>
                {ingredients.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={`Quantity (${unit})`} error={fieldErrors.quantity}>
            {(p) => <Input {...p} inputMode="decimal" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} />}
          </Field>
          <Field label="Expected credit (₹)">{(p) => <Input {...p} inputMode="decimal" value={f.credit} onChange={(e) => setF({ ...f, credit: e.target.value })} />}</Field>
          <Field label="Reason" required className="sm:col-span-2" error={fieldErrors.reason}>
            {(p) => <Textarea {...p} rows={2} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />}
          </Field>
        </FormGrid>
      </Dialog>
    </Card>
  );
}
