"use client";

import { useState } from "react";
import { Pencil, Plus, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState } from "@/components/ui/layout";
import { Checkbox, Field, FormGrid, Input } from "@/components/ui/form";
import { Dialog, useAction } from "@/components/ui/client";
import { AssetPickerField } from "@/components/admin/asset-manager";
import { deleteCategoryAction, saveCategoryAction } from "../actions";

type Cat = {
  id?: string;
  name: string;
  menuGroup: string;
  description: string;
  imageUrl: string;
  icon: string;
  isFeatured: boolean;
  seoTitle: string;
  seoDescription: string;
  sortOrder: number;
  kdsStation: string;
  isActive: boolean;
  products?: number;
};

const BLANK: Cat = {
  name: "",
  menuGroup: "",
  description: "",
  imageUrl: "",
  icon: "",
  isFeatured: false,
  seoTitle: "",
  seoDescription: "",
  sortOrder: 0,
  kdsStation: "",
  isActive: true,
};

export function CategoryManager({ categories, canManage }: { categories: Cat[]; canManage: boolean }) {
  const [editing, setEditing] = useState<Cat | null>(null);
  const { run, pending, fieldErrors } = useAction(saveCategoryAction, { success: "Category saved.", onSuccess: () => setEditing(null) });
  const del = useAction(deleteCategoryAction, { success: "Category deleted.", onSuccess: () => setEditing(null) });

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
          <EmptyState title="No categories yet" description="Create categories like Chicken Charcoal Specials, Signature Wraps, Drinks." />
        ) : (
          <ul className="divide-y divide-line">
            {categories.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div className="flex items-center gap-3">
                  {c.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.imageUrl} alt={c.name} className="size-11 rounded-lg border border-line object-cover" />
                  ) : null}
                  <div>
                    <p className="flex items-center gap-1.5 font-medium">
                      {c.name}
                      {c.isFeatured ? <Badge tone="amber"><Star className="mr-0.5 inline size-3" />Featured</Badge> : null}
                      {!c.isActive ? <Badge>Hidden</Badge> : null}
                    </p>
                    <p className="text-xs text-muted">
                      {[c.menuGroup && `Group: ${c.menuGroup}`, c.kdsStation && `Station: ${c.kdsStation}`, `${c.products} product(s)`, `Order ${c.sortOrder}`].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                </div>
                {canManage ? (
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="sm" onClick={() => setEditing(c)}>
                      <Pencil className="size-4" /> Edit
                    </Button>
                    {c.id && (c.products ?? 0) === 0 ? (
                      <Button variant="ghost" size="sm" loading={del.pending} onClick={() => del.run({ categoryId: c.id! })}>
                        <Trash2 className="size-4 text-red-600" />
                      </Button>
                    ) : null}
                  </div>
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
          <div className="flex w-full items-center justify-between gap-2">
            {editing?.id ? (
              <Button
                variant="danger"
                size="sm"
                loading={del.pending}
                onClick={() => del.run({ categoryId: editing.id! })}
              >
                Delete
              </Button>
            ) : <span />}
            <Button
              loading={pending}
              onClick={() =>
                editing &&
                run({
                  id: editing.id,
                  name: editing.name,
                  menuGroup: editing.menuGroup || null,
                  description: editing.description || null,
                  imageUrl: editing.imageUrl || null,
                  icon: editing.icon || null,
                  isFeatured: editing.isFeatured,
                  seoTitle: editing.seoTitle || null,
                  seoDescription: editing.seoDescription || null,
                  sortOrder: editing.sortOrder,
                  kdsStation: editing.kdsStation || null,
                  isActive: editing.isActive,
                })
              }
            >
              Save
            </Button>
          </div>
        }
      >
        {editing ? (
          <FormGrid>
            <Field label="Name" required error={fieldErrors.name}>
              {(p) => <Input {...p} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />}
            </Field>
            <Field label="Menu group" hint="e.g. Charcoal, Wraps, Combos">
              {(p) => <Input {...p} value={editing.menuGroup} onChange={(e) => setEditing({ ...editing, menuGroup: e.target.value })} />}
            </Field>
            <div className="sm:col-span-2">
              <Field label="Description">
                {(p) => <Input {...p} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} placeholder="Short category description shown on storefront" />}
              </Field>
            </div>
            <div className="sm:col-span-2">
              <AssetPickerField
                label="Category Image"
                category="category"
                value={editing.imageUrl}
                onChange={(url) => setEditing({ ...editing, imageUrl: url })}
              />
            </div>
            <Field label="Icon name" hint="e.g. flame, utensils, cup-soda">
              {(p) => <Input {...p} value={editing.icon} onChange={(e) => setEditing({ ...editing, icon: e.target.value })} />}
            </Field>
            <Field label="Kitchen station" hint="Routes items to a station's kitchen display">
              {(p) => <Input {...p} value={editing.kdsStation} onChange={(e) => setEditing({ ...editing, kdsStation: e.target.value })} />}
            </Field>
            <Field label="Sort order">
              {(p) => <Input {...p} inputMode="numeric" value={String(editing.sortOrder)} onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) || 0 })} />}
            </Field>
            <Field label="SEO Title">
              {(p) => <Input {...p} value={editing.seoTitle} onChange={(e) => setEditing({ ...editing, seoTitle: e.target.value })} />}
            </Field>
            <div className="sm:col-span-2">
              <Field label="SEO Description">
                {(p) => <Input {...p} value={editing.seoDescription} onChange={(e) => setEditing({ ...editing, seoDescription: e.target.value })} />}
              </Field>
            </div>
            <div className="sm:col-span-2 flex flex-wrap gap-5">
              <Checkbox label="Visible on ordering screens" checked={editing.isActive} onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })} />
              <Checkbox label="Featured category on homepage" checked={editing.isFeatured} onChange={(e) => setEditing({ ...editing, isFeatured: e.target.checked })} />
            </div>
          </FormGrid>
        ) : null}
      </Dialog>
    </>
  );
}
