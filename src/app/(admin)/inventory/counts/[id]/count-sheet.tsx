"use client";

import { useState } from "react";
import { Card } from "@/components/ui/layout";
import { ConfirmButton, useToast } from "@/components/ui/client";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import { postCountAction, saveCountLineAction } from "../../actions";

type Line = { ingredientId: string; name: string; unit: string; category: string | null; expected: number; counted: number | null; avg: number };

/** Mobile-friendly count sheet: each entry autosaves; posting computes variances server-side. */
export function CountSheet({ countId, lines, editable, currency, locale }: { countId: string; lines: Line[]; editable: boolean; currency: string; locale: string }) {
  const toast = useToast();
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(lines.map((l) => [l.ingredientId, l.counted === null ? "" : String(l.counted)])));
  const [saving, setSaving] = useState<string | null>(null);
  const save = async (ingredientId: string) => {
    const raw = values[ingredientId];
    const v = raw.trim() === "" ? null : Number(raw);
    if (v !== null && (!Number.isFinite(v) || v < 0)) return toast({ tone: "error", message: "Enter zero or a positive number." });
    setSaving(ingredientId);
    try {
      const res = await saveCountLineAction({ countId, ingredientId, countedQuantity: v });
      if (!res.ok) toast({ tone: "error", message: res.error });
    } catch {
      toast({ tone: "error", message: "Not saved — check your connection." });
    } finally {
      setSaving(null);
    }
  };
  const varianceValue = lines.reduce((a, l) => {
    const v = values[l.ingredientId];
    return v === "" ? a : a + (Number(v) - l.expected) * l.avg;
  }, 0);
  const counted = lines.filter((l) => values[l.ingredientId] !== "").length;

  return (
    <>
      <Card>
        <ul className="divide-y divide-line">
          {lines.map((l) => {
            const v = values[l.ingredientId];
            const diff = v === "" ? null : Number(v) - l.expected;
            return (
              <li key={l.ingredientId} className="grid grid-cols-[1fr_auto] items-center gap-3 px-4 py-3 sm:grid-cols-[1fr_120px_160px_120px]">
                <div>
                  <p className="font-medium">{l.name}</p>
                  <p className="text-xs text-muted">{l.category ?? "—"}</p>
                </div>
                <p className="tabular hidden text-right text-sm text-muted sm:block">
                  System: {l.expected} {l.unit}
                </p>
                <label className="flex items-center gap-2">
                  <span className="sr-only">Counted {l.name}</span>
                  <input
                    inputMode="decimal"
                    disabled={!editable}
                    value={v}
                    onChange={(e) => setValues({ ...values, [l.ingredientId]: e.target.value })}
                    onBlur={() => editable && save(l.ingredientId)}
                    placeholder="Count"
                    className={cn("h-11 w-28 rounded-lg border border-line px-3 text-right", saving === l.ingredientId && "opacity-60")}
                  />
                  <span className="text-sm text-muted">{l.unit}</span>
                </label>
                <p className={cn("tabular hidden text-right text-sm sm:block", diff === null ? "text-muted" : diff < 0 ? "text-red-700" : diff > 0 ? "text-emerald-700" : "")}>
                  {diff === null ? "—" : `${diff > 0 ? "+" : ""}${Math.round(diff * 1000) / 1000}`}
                </p>
              </li>
            );
          })}
        </ul>
      </Card>
      {editable ? (
        <div className="sticky bottom-0 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface/95 px-4 py-3 backdrop-blur">
          <p className="text-sm">
            {counted}/{lines.length} counted · estimated variance <strong className="tabular">{formatMoney(Math.round(varianceValue), currency, locale)}</strong>
          </p>
          <ConfirmButton
            action={postCountAction}
            input={{ countId }}
            label="Post stocktake"
            variant="primary"
            confirmVariant="primary"
            title="Post this stocktake?"
            description="Counted items are set to the counted quantity. The difference from live stock is recorded as a variance movement. Uncounted items are left unchanged."
            confirmLabel="Post"
            success="Stocktake posted."
          />
        </div>
      ) : null}
    </>
  );
}
