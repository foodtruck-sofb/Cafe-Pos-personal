"use client";

import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState } from "@/components/ui/layout";
import { Checkbox, Field, FormGrid, Input } from "@/components/ui/form";
import { Dialog, useAction } from "@/components/ui/client";
import { saveCategoryAction } from "../actions";

type Cat = { id?: string; name: string; menuGroup: string; description: string; sortOrder: number; kdsStation: string; isActive: boolean; products?: number };
const BLANK: Cat = { name: "", menuGroup: "", description: "", sortOrder: 0, kdsStation: "", isActive: true };

export function CategoryManager({ categories, canManage }: { categories: Cat[]; canManage: boolean }) {
  const [editing, setEditing] = useState<Cat | null>(null);
  const { run, pending, fieldErrors } = useAction(saveCategoryAction, { success: "Category saved.", onSuccess: () => setEditing(null) });
  return (
    <>
      {canManage ? (
        <div className="mb-4 flex justify-end">
          <Button onClick={() => setEditing({ ...BLANK, sortOrder: categories.length })}>
            <Plus className="size-4" /> Add category
          </Button>
        </div>
      ) : null}
      <Card>
        {categories.length === 0 ? (
          <EmptyState title="No categories yet" description="Create categories like Grill, Bowls, Drinks." />
        ) : (
          <ul className="divide-y divide-line">
            {categories.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div>
                  <p className="font-medium">
                    {c.name} {!c.isActive ? <Badge>Hidden</Badge> : null}
                  </p>
                  <p className="text-xs text-muted">
                    {[c.menuGroup && `Group: ${c.menuGroup}`, c.kdsStation && `Station: ${c.kdsStation}`, `${c.products} product(s)`, `Order ${c.sortOrder}`].filter(Boolean).join(" · ")}
                  </p>
                </div>
                {canManage ? (
                  <Button variant="ghost" size="sm" onClick={() => setEditing(c)}>
                    <Pencil className="size-4" /> Edit
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? "Edit category" : "New category"}
        footer={
          <Button
            loading={pending}
            onClick={() =>
              editing &&
              run({
                id: editing.id,
                name: editing.name,
                menuGroup: editing.menuGroup || null,
                description: editing.description || null,
                sortOrder: editing.sortOrder,
                kdsStation: editing.kdsStation || null,
                isActive: editing.isActive,
              })
            }
          >
            Save
          </Button>
        }
      >
        {editing ? (
          <FormGrid>
            <Field label="Name" required error={fieldErrors.name}>
              {(p) => <Input {...p} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />}
            </Field>
            <Field label="Menu group" hint="e.g. Healthy, General">
              {(p) => <Input {...p} value={editing.menuGroup} onChange={(e) => setEditing({ ...editing, menuGroup: e.target.value })} />}
            </Field>
            <Field label="Kitchen station" hint="Routes items to a station's kitchen display">
              {(p) => <Input {...p} value={editing.kdsStation} onChange={(e) => setEditing({ ...editing, kdsStation: e.target.value })} />}
            </Field>
            <Field label="Sort order">
              {(p) => <Input {...p} inputMode="numeric" value={String(editing.sortOrder)} onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) || 0 })} />}
            </Field>
            <div className="sm:col-span-2">
              <Checkbox label="Visible on ordering screens" checked={editing.isActive} onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })} />
            </div>
          </FormGrid>
        ) : null}
      </Dialog>
    </>
  );
}
