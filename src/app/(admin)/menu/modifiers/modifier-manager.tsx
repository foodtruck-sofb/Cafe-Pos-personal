"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, EmptyState } from "@/components/ui/layout";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { Dialog, useAction, useToast } from "@/components/ui/client";
import { formatMoney, parseMoney, toDecimalString } from "@/lib/money";
import { saveModifierGroupAction } from "../actions";

type Opt = { id?: string; name: string; price: string; isAvailable: boolean };
type Group = { id?: string; name: string; minSelect: number; maxSelect: number; options: Opt[] };
type GroupIn = { id: string; name: string; minSelect: number; maxSelect: number; options: { id: string; name: string; pricePaise: number; isAvailable: boolean }[] };

export function ModifierManager({ groups, canManage }: { groups: GroupIn[]; canManage: boolean }) {
  const toast = useToast();
  const [editing, setEditing] = useState<Group | null>(null);
  const { run, pending, fieldErrors } = useAction(saveModifierGroupAction, { success: "Saved.", onSuccess: () => setEditing(null) });
  const save = () => {
    if (!editing) return;
    const options = editing.options.map((o) => ({ id: o.id, name: o.name, pricePaise: parseMoney(o.price || "0") ?? -1, isAvailable: o.isAvailable }));
    if (options.some((o) => o.pricePaise < 0)) return toast({ tone: "error", message: "Enter valid option prices." });
    run({ id: editing.id, name: editing.name, minSelect: editing.minSelect, maxSelect: editing.maxSelect, options });
  };
  return (
    <>
      {canManage ? (
        <div className="mb-4 flex justify-end">
          <Button onClick={() => setEditing({ name: "", minSelect: 0, maxSelect: 1, options: [{ name: "", price: "0", isAvailable: true }] })}>
            <Plus className="size-4" /> Add modifier group
          </Button>
        </div>
      ) : null}
      {groups.length === 0 ? (
        <Card>
          <EmptyState title="No modifier groups" description="Create groups like “Extras” (extra cheese, extra chicken) or “Spice level”." />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {groups.map((g) => (
            <Card key={g.id}>
              <CardHeader
                title={g.name}
                description={g.minSelect > 0 ? `Required · choose ${g.minSelect}–${g.maxSelect}` : `Optional · up to ${g.maxSelect}`}
                actions={
                  canManage ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditing({ id: g.id, name: g.name, minSelect: g.minSelect, maxSelect: g.maxSelect, options: g.options.map((o) => ({ id: o.id, name: o.name, price: toDecimalString(o.pricePaise), isAvailable: o.isAvailable })) })}
                    >
                      <Pencil className="size-4" /> Edit
                    </Button>
                  ) : null
                }
              />
              <CardBody>
                <ul className="space-y-1 text-sm">
                  {g.options.map((o) => (
                    <li key={o.id} className="flex justify-between">
                      <span className={o.isAvailable ? "" : "text-muted line-through"}>{o.name}</span>
                      <span className="tabular text-muted">{o.pricePaise ? `+${formatMoney(o.pricePaise)}` : "Free"}</span>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
      <Dialog open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? "Edit modifier group" : "New modifier group"} size="lg" footer={<Button loading={pending} onClick={save}>Save</Button>}>
        {editing ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Group name" required error={fieldErrors.name} className="sm:col-span-3">
                {(p) => <Input {...p} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="e.g. Extras" />}
              </Field>
              <Field label="Minimum choices" error={fieldErrors.minSelect} hint="0 = optional">
                {(p) => <Input {...p} inputMode="numeric" value={String(editing.minSelect)} onChange={(e) => setEditing({ ...editing, minSelect: Number(e.target.value) || 0 })} />}
              </Field>
              <Field label="Maximum choices" error={fieldErrors.maxSelect}>
                {(p) => <Input {...p} inputMode="numeric" value={String(editing.maxSelect)} onChange={(e) => setEditing({ ...editing, maxSelect: Number(e.target.value) || 1 })} />}
              </Field>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-semibold">Options</p>
              {editing.options.map((o, i) => (
                <div key={o.id ?? `n${i}`} className="flex flex-wrap items-center gap-2">
                  <Input aria-label="Option name" className="min-w-40 flex-1" value={o.name} placeholder="Option name" onChange={(e) => setEditing({ ...editing, options: editing.options.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
                  <Input aria-label="Option price" className="w-28" inputMode="decimal" value={o.price} onChange={(e) => setEditing({ ...editing, options: editing.options.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)) })} />
                  <Checkbox label="Available" checked={o.isAvailable} onChange={(e) => setEditing({ ...editing, options: editing.options.map((x, j) => (j === i ? { ...x, isAvailable: e.target.checked } : x)) })} />
                  <Button variant="ghost" aria-label="Remove option" disabled={editing.options.length === 1} onClick={() => setEditing({ ...editing, options: editing.options.filter((_, j) => j !== i) })}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
              <Button variant="secondary" size="sm" onClick={() => setEditing({ ...editing, options: [...editing.options, { name: "", price: "0", isAvailable: true }] })}>
                <Plus className="size-4" /> Add option
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </>
  );
}
