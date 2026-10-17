"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { useAction, useToast } from "@/components/ui/client";
import { formatMoney, formatBps } from "@/lib/money";
import { saveOptionIngredientsAction, saveRecipeAction } from "../actions";

type Ing = { id: string; name: string; baseUnit: string; avgCostPaise: number; kind: string; units: { name: string; factor: number }[] };
type Line = { ingredientId: string; quantity: string; unit: string; wastePct: string; isOptional: boolean; notes: string };

export function RecipeEditor({
  variantId,
  ingredients,
  initial,
  pricePaise,
  netPricePaise,
  targetFoodCostBps,
  currency,
  locale,
}: {
  variantId: string;
  ingredients: Ing[];
  initial: { yieldPortions: number; instructions: string; notes: string; lines: { ingredientId: string; quantity: number; wasteBps: number; isOptional: boolean; notes: string | null }[] } | null;
  pricePaise: number;
  netPricePaise: number;
  targetFoodCostBps: number;
  currency: string;
  locale: string;
}) {
  const toast = useToast();
  const byId = useMemo(() => new Map(ingredients.map((i) => [i.id, i])), [ingredients]);
  const [yieldPortions, setYield] = useState(String(initial?.yieldPortions ?? 1));
  const [instructions, setInstructions] = useState(initial?.instructions ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [lines, setLines] = useState<Line[]>(
    initial?.lines.map((l) => ({ ingredientId: l.ingredientId, quantity: String(l.quantity), unit: "base", wastePct: String(l.wasteBps / 100), isOptional: l.isOptional, notes: l.notes ?? "" })) ?? [],
  );
  const { run, pending } = useAction(saveRecipeAction, { success: (d) => `Saved as version ${d.version}.` });
  const fmt = (p: number) => formatMoney(Math.round(p), currency, locale);

  const factorOf = (l: Line) => (l.unit === "base" ? 1 : (byId.get(l.ingredientId)?.units.find((u) => u.name === l.unit)?.factor ?? 1));
  const yieldN = Number(yieldPortions) || 1;
  const costed = lines.map((l) => {
    const ing = byId.get(l.ingredientId);
    const qtyBase = (Number(l.quantity) || 0) * factorOf(l);
    const portion = (qtyBase * (1 + (Number(l.wastePct) || 0) / 100)) / yieldN;
    return { ...l, ing, qtyBase, portion, cost: l.isOptional || !ing ? 0 : portion * ing.avgCostPaise };
  });
  const total = costed.reduce((a, l) => a + l.cost, 0);
  const foodCostBps = netPricePaise > 0 ? Math.round((total / netPricePaise) * 10_000) : null;

  const save = () => {
    if (!lines.length) return toast({ tone: "error", message: "Add at least one ingredient." });
    if (costed.some((l) => !l.ing || !(l.qtyBase > 0))) return toast({ tone: "error", message: "Every line needs an ingredient and a quantity above zero." });
    run({
      variantId,
      yieldPortions: yieldN,
      instructions: instructions || null,
      notes: notes || null,
      lines: costed.map((l) => ({ ingredientId: l.ingredientId, quantity: Math.round(l.qtyBase * 1000) / 1000, wasteBps: Math.round((Number(l.wastePct) || 0) * 100), isOptional: l.isOptional, notes: l.notes || null })),
    });
  };

  return (
    <div className="space-y-6">
      {/* Live Cost & Margin Overview Banner */}
      <Card className="border-brand-200 bg-brand-50/30 shadow-xs">
        <CardHeader
          title="Live Portion Cost &amp; Profitability"
          description="Calculated automatically in real time from weighted-average ingredient costs and batch yield."
        />
        <CardBody>
          <dl className="tabular grid gap-4 sm:grid-cols-4">
            <Stat label="Food Cost Per Portion" value={fmt(total)} />
            <Stat label="Current Menu Base Price" value={pricePaise ? fmt(pricePaise) : "Not set"} />
            <Stat
              label="Live Food Cost %"
              value={foodCostBps === null ? "—" : formatBps(foodCostBps)}
              warn={foodCostBps !== null && foodCostBps > targetFoodCostBps}
              hint={`Target: ${formatBps(targetFoodCostBps, 0)} max`}
            />
            <Stat
              label={`Recommended Price (${formatBps(targetFoodCostBps, 0)} Target)`}
              value={total > 0 ? fmt((total / targetFoodCostBps) * 10_000) : "—"}
              hint="Pre-tax selling price"
            />
          </dl>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Recipe Ingredients &amp; Batch Yield"
          description="Enter total quantities for the batch. Yield divides the batch into single saleable customer portions."
        />
        <CardBody className="space-y-3">
          <div className="grid max-w-xs gap-2">
            <Field label="Batch Yield (Customer Portions)" hint="Set to 1 if entering quantities for a single serving.">
              {(p) => <Input {...p} inputMode="decimal" value={yieldPortions} onChange={(e) => setYield(e.target.value)} />}
            </Field>
          </div>
          {costed.map((l, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-canvas/30 p-3.5 md:grid-cols-[2fr_1fr_1fr_0.8fr_auto_auto_auto] md:items-end">
              <Field label="Ingredient" className="col-span-2 md:col-span-1">
                {(p) => (
                  <Select {...p} value={l.ingredientId} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, ingredientId: e.target.value, unit: "base" } : x)))}>
                    <option value="">Choose ingredient…</option>
                    {ingredients.map((ing) => (
                      <option key={ing.id} value={ing.id}>
                        {ing.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Quantity">{(p) => <Input {...p} inputMode="decimal" value={l.quantity} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} />}</Field>
              <Field label="Unit">
                {(p) => (
                  <Select {...p} value={l.unit} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)))}>
                    <option value="base">{l.ing?.baseUnit ?? "unit"}</option>
                    {l.ing?.units.map((u) => (
                      <option key={u.name} value={u.name}>
                        {u.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Waste %" hint="Trim / cooking loss">
                {(p) => <Input {...p} inputMode="decimal" value={l.wastePct} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, wastePct: e.target.value } : x)))} />}
              </Field>
              <div className="pb-2">
                <Checkbox label="Optional" checked={l.isOptional} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, isOptional: e.target.checked } : x)))} />
              </div>
              <p className="tabular pb-2.5 text-right text-sm">
                <span className="font-semibold text-ink">{fmt(l.cost)}</span>
                <span className="block text-xs text-muted">
                  {Math.round(l.portion * 100) / 100} {l.ing?.baseUnit}/portion{l.ing && l.ing.avgCostPaise <= 0 ? " · no cost" : ""}
                </span>
              </p>
              <div className="pb-1">
                <Button variant="ghost" aria-label="Remove line" onClick={() => setLines(lines.filter((_, j) => j !== i))}>
                  <Trash2 className="size-4 text-muted hover:text-red-600" />
                </Button>
              </div>
            </div>
          ))}
          <Button variant="secondary" onClick={() => setLines([...lines, { ingredientId: "", quantity: "", unit: "base", wastePct: "0", isOptional: false, notes: "" }])}>
            <Plus className="size-4" /> Add ingredient to recipe
          </Button>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Method & notes" description="Kitchen SOP for consistent portions." />
        <CardBody className="space-y-4">
          <Field label="Preparation instructions">{(p) => <Textarea {...p} rows={6} value={instructions} onChange={(e) => setInstructions(e.target.value)} />}</Field>
          <Field label="Notes (allergens, holding, plating)">{(p) => <Textarea {...p} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
        </CardBody>
      </Card>

      <div className="sticky bottom-0 flex justify-end rounded-xl border border-line bg-surface/95 px-4 py-3 backdrop-blur">
        <Button size="lg" loading={pending} onClick={save}>
          Save as new version
        </Button>
      </div>
    </div>
  );
}

function Stat({ label, value, warn, hint }: { label: string; value: string; warn?: boolean; hint?: string }) {
  return (
    <div>
      <dt className="text-xs tracking-wide text-muted uppercase">{label}</dt>
      <dd className={`text-xl font-semibold ${warn ? "text-red-700" : ""}`}>{value}</dd>
      {hint ? <dd className="text-xs text-muted">{hint}</dd> : null}
    </div>
  );
}

export function OptionIngredients({
  options,
  ingredients,
}: {
  options: { id: string; name: string; group: string; lines: { ingredientId: string; quantity: number }[] }[];
  ingredients: { id: string; name: string; baseUnit: string }[];
}) {
  const [state, setState] = useState(() => Object.fromEntries(options.map((o) => [o.id, o.lines.map((l) => ({ ingredientId: l.ingredientId, quantity: String(l.quantity) }))])));
  const { run, pending } = useAction(saveOptionIngredientsAction, { success: "Add-on ingredients saved." });
  if (!options.length) return null;
  return (
    <Card>
      <CardHeader title="Add-on stock usage" description="What each modifier option consumes, so add-ons deduct stock too." />
      <CardBody className="space-y-4">
        {options.map((o) => (
          <div key={o.id} className="rounded-lg border border-line p-3">
            <p className="mb-2 text-sm font-medium">
              {o.group}: {o.name}
            </p>
            {(state[o.id] ?? []).map((l, i) => (
              <div key={i} className="mb-2 flex flex-wrap items-center gap-2">
                <select
                  aria-label="Ingredient"
                  value={l.ingredientId}
                  onChange={(e) => setState({ ...state, [o.id]: state[o.id].map((x, j) => (j === i ? { ...x, ingredientId: e.target.value } : x)) })}
                  className="h-10 min-w-48 flex-1 rounded-lg border border-line px-2 text-sm"
                >
                  <option value="">Choose…</option>
                  {ingredients.map((ing) => (
                    <option key={ing.id} value={ing.id}>
                      {ing.name} ({ing.baseUnit})
                    </option>
                  ))}
                </select>
                <input
                  aria-label="Quantity"
                  inputMode="decimal"
                  value={l.quantity}
                  onChange={(e) => setState({ ...state, [o.id]: state[o.id].map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)) })}
                  className="h-10 w-24 rounded-lg border border-line px-2 text-sm"
                />
                <Button variant="ghost" aria-label="Remove" onClick={() => setState({ ...state, [o.id]: state[o.id].filter((_, j) => j !== i) })}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setState({ ...state, [o.id]: [...(state[o.id] ?? []), { ingredientId: "", quantity: "" }] })}>
                <Plus className="size-4" /> Ingredient
              </Button>
              <Button
                size="sm"
                loading={pending}
                onClick={() => run({ optionId: o.id, lines: (state[o.id] ?? []).filter((l) => l.ingredientId && Number(l.quantity) > 0).map((l) => ({ ingredientId: l.ingredientId, quantity: Number(l.quantity) })) })}
              >
                Save
              </Button>
            </div>
          </div>
        ))}
      </CardBody>
    </Card>
  );
}
