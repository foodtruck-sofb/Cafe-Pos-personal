"use client";

import { useState } from "react";
import { useAction, useToast } from "@/components/ui/client";
import { BulkBarShell, BulkButton, useTableSelection } from "@/components/ui/list-kit";
import { bulkProductsAction } from "./actions";

type Op = "available" | "unavailable" | "category" | "remove" | "restore";

export function MenuBulkBar({ categories }: { categories: { id: string; name: string }[] }) {
  const { ids, clear } = useTableSelection("menu");
  const toast = useToast();
  const [categoryId, setCategoryId] = useState("");
  const { run, pending } = useAction(bulkProductsAction, {
    onSuccess: (r) => {
      clear();
      toast({ tone: "success", message: r?.archived ? `${r.updated} product(s) updated, ${r.archived} archived because they have sales or recipes.` : `${r?.updated ?? 0} product(s) updated.` });
    },
  });
  const go = (op: Op) => run({ productIds: ids, op, categoryId: op === "category" ? categoryId : undefined });

  return (
    <BulkBarShell count={ids.length} onClear={clear}>
      <BulkButton disabled={pending} onClick={() => go("available")}>
        Mark available
      </BulkButton>
      <BulkButton disabled={pending} onClick={() => go("unavailable")}>
        Mark sold out
      </BulkButton>
      <span className="inline-flex items-center gap-1">
        <select aria-label="Move to category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="h-8 rounded-lg bg-white/10 px-2 text-white [&>option]:text-ink">
          <option value="">Move to…</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <BulkButton disabled={pending || !categoryId} onClick={() => go("category")}>
          Move
        </BulkButton>
      </span>
      <BulkButton disabled={pending} onClick={() => go("restore")}>
        Restore
      </BulkButton>
      <BulkButton
        tone="danger"
        disabled={pending}
        onClick={() => {
          if (confirm(`Remove ${ids.length} product(s)? Products with sales or recipes are archived instead of deleted.`)) go("remove");
        }}
      >
        Remove
      </BulkButton>
    </BulkBarShell>
  );
}
