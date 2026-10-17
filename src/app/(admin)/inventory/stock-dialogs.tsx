"use client";

import { useState } from "react";
import { ArrowLeftRight, PackagePlus, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, useAction, useToast } from "@/components/ui/client";
import { Checkbox, Field, FormGrid, Input, Select, Textarea } from "@/components/ui/form";
import { parseMoney } from "@/lib/money";
import { adjustStockAction, saveIngredientAction, transferAction } from "./actions";

type Ing = { id: string; name: string; baseUnit: string; units?: { name: string; factor: number }[] };
type Loc = { id: string; name: string };
const reqKey = () => `stock-${crypto.randomUUID()}`;

export type IngredientDraft = {
  id?: string;
  name: string;
  sku: string;
  kind: "ingredient" | "packaging" | "supply";
  baseUnit: "g" | "ml" | "pc";
  category: string;
  reorderLevel: string;
  reorderQuantity: string;
  shelfLifeDays: string;
  storageNotes: string;
  isActive: boolean;
  units: { name: string; factor: string }[];
};

export const NEW_INGREDIENT: IngredientDraft = { name: "", sku: "", kind: "ingredient", baseUnit: "g", category: "", reorderLevel: "", reorderQuantity: "", shelfLifeDays: "", storageNotes: "", isActive: true, units: [] };

export function IngredientDialog({ initial, open, onClose, locked }: { initial: IngredientDraft; open: boolean; onClose: () => void; locked?: boolean }) {
  const [f, setF] = useState(initial);
  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  const { run, pending, fieldErrors } = useAction(saveIngredientAction, { success: "Ingredient saved.", onSuccess: onClose });
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={f.id ? "Edit ingredient" : "New ingredient"}
      size="lg"
      footer={
        <Button
          loading={pending}
          onClick={() =>
            run({
              id: f.id,
              name: f.name,
              sku: f.sku || null,
              kind: f.kind,
              baseUnit: f.baseUnit,
              category: f.category || null,
              reorderLevel: num(f.reorderLevel),
              reorderQuantity: num(f.reorderQuantity),
              shelfLifeDays: num(f.shelfLifeDays),
              storageNotes: f.storageNotes || null,
              isActive: f.isActive,
              units: f.units.filter((u) => u.name.trim()).map((u) => ({ name: u.name, factor: Number(u.factor) })),
            })
          }
        >
          Save
        </Button>
      }
    >
      <FormGrid>
        <Field label="Name" required error={fieldErrors.name}>
          {(p) => <Input {...p} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}
        </Field>
        <Field label="Category" hint="e.g. Protein, Produce, Dairy">
          {(p) => <Input {...p} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />}
        </Field>
        <Field label="Type">
          {(p) => (
            <Select {...p} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as IngredientDraft["kind"] })}>
              <option value="ingredient">Ingredient (food cost)</option>
              <option value="packaging">Packaging</option>
              <option value="supply">Supply (cleaning, gas…)</option>
            </Select>
          )}
        </Field>
        <Field label="Base unit" hint={locked ? "Locked: stock movements exist." : "Stock, recipes and costs use this unit."} error={fieldErrors.baseUnit}>
          {(p) => (
            <Select {...p} disabled={locked} value={f.baseUnit} onChange={(e) => setF({ ...f, baseUnit: e.target.value as IngredientDraft["baseUnit"] })}>
              <option value="g">grams (g)</option>
              <option value="ml">millilitres (ml)</option>
              <option value="pc">pieces (pc)</option>
            </Select>
          )}
        </Field>
        <Field label={`Reorder level (${f.baseUnit})`} hint="Alert when stock falls to this level">
          {(p) => <Input {...p} inputMode="decimal" value={f.reorderLevel} onChange={(e) => setF({ ...f, reorderLevel: e.target.value })} />}
        </Field>
        <Field label={`Reorder quantity (${f.baseUnit})`}>
          {(p) => <Input {...p} inputMode="decimal" value={f.reorderQuantity} onChange={(e) => setF({ ...f, reorderQuantity: e.target.value })} />}
        </Field>
        <Field label="Shelf life (days)">{(p) => <Input {...p} inputMode="numeric" value={f.shelfLifeDays} onChange={(e) => setF({ ...f, shelfLifeDays: e.target.value })} />}</Field>
        <Field label="SKU / code">{(p) => <Input {...p} value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} />}</Field>
        <Field label="Storage notes" className="sm:col-span-2">
          {(p) => <Textarea {...p} rows={2} value={f.storageNotes} onChange={(e) => setF({ ...f, storageNotes: e.target.value })} placeholder="e.g. Keep at 0–4 °C, store raw chicken on the lowest shelf" />}
        </Field>
        <div className="space-y-2 sm:col-span-2">
          <p className="text-sm font-medium">Purchase / count units</p>
          {f.units.map((u, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input aria-label="Unit name" placeholder="e.g. kg, tray (30)" value={u.name} onChange={(e) => setF({ ...f, units: f.units.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
              <span className="text-sm text-muted">=</span>
              <Input aria-label="Factor" className="w-28" inputMode="decimal" value={u.factor} onChange={(e) => setF({ ...f, units: f.units.map((x, j) => (j === i ? { ...x, factor: e.target.value } : x)) })} />
              <span className="text-sm text-muted">{f.baseUnit}</span>
              <Button variant="ghost" aria-label="Remove unit" onClick={() => setF({ ...f, units: f.units.filter((_, j) => j !== i) })}>
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          <Button variant="secondary" size="sm" onClick={() => setF({ ...f, units: [...f.units, { name: "", factor: "" }] })}>
            <Plus className="size-4" /> Add unit
          </Button>
        </div>
        <div className="sm:col-span-2">
          <Checkbox label="Active" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} />
        </div>
      </FormGrid>
    </Dialog>
  );
}

export function StockToolbar({ ingredients, locations, canAdjust, preselect }: { ingredients: Ing[]; locations: Loc[]; canAdjust: boolean; preselect?: string }) {
  const [dialog, setDialog] = useState<null | "ingredient" | "stock" | "transfer">(null);
  if (!canAdjust) return null;
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={() => setDialog("transfer")} disabled={locations.length < 2} title={locations.length < 2 ? "Add a second inventory location first" : undefined}>
        <ArrowLeftRight className="size-4" /> Transfer
      </Button>
      <Button variant="secondary" onClick={() => setDialog("stock")}>
        <PackagePlus className="size-4" /> Record stock / waste
      </Button>
      <Button onClick={() => setDialog("ingredient")}>
        <Plus className="size-4" /> Add ingredient
      </Button>
      {dialog === "ingredient" ? <IngredientDialog open initial={NEW_INGREDIENT} onClose={() => setDialog(null)} /> : null}
      {dialog === "stock" ? <StockDialog ingredients={ingredients} locations={locations} onClose={() => setDialog(null)} preselect={preselect} /> : null}
      {dialog === "transfer" ? <TransferDialog ingredients={ingredients} locations={locations} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}

export function StockDialog({ ingredients, locations, onClose, preselect }: { ingredients: Ing[]; locations: Loc[]; onClose: () => void; preselect?: string }) {
  const toast = useToast();
  const [kind, setKind] = useState<"opening" | "waste" | "adjustment" | "expired">("waste");
  const [ingredientId, setIngredientId] = useState(preselect ?? ingredients[0]?.id ?? "");
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [qty, setQty] = useState("");
  const [unitName, setUnitName] = useState("base");
  const [direction, setDirection] = useState<"in" | "out">("out");
  const [cost, setCost] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
  const [reason, setReason] = useState("");
  const [key] = useState(reqKey);
  const ing = ingredients.find((i) => i.id === ingredientId);
  const factor = unitName === "base" ? 1 : (ing?.units?.find((u) => u.name === unitName)?.factor ?? 1);
  const { run, pending, fieldErrors } = useAction(adjustStockAction, { success: "Stock recorded.", onSuccess: onClose });
  const submit = () => {
    const q = Number(qty) * factor;
    if (!(q > 0)) return toast({ tone: "error", message: "Enter a quantity greater than zero." });
    const costPerUnit = cost ? parseMoney(cost) : null;
    if (kind === "opening" && costPerUnit === null) return toast({ tone: "error", message: "Enter the purchase cost per unit." });
    run({
      ingredientId,
      locationId,
      kind,
      quantity: q,
      direction: kind === "adjustment" ? direction : "out",
      unitCostPaise: costPerUnit !== null ? costPerUnit / factor : undefined,
      reason,
      expiresOn: expiresOn || null,
      requestKey: key,
    });
  };
  return (
    <Dialog open onClose={onClose} title="Record stock" description="Every change is written to the stock ledger with your name and reason." size="lg" footer={<Button loading={pending} onClick={submit}>Record</Button>}>
      <FormGrid>
        <Field label="What happened">
          {(p) => (
            <Select {...p} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
              <option value="waste">Waste (spoiled, dropped, over-production)</option>
              <option value="expired">Expired — written off</option>
              <option value="opening">Opening stock (with cost)</option>
              <option value="adjustment">Manual adjustment</option>
            </Select>
          )}
        </Field>
        {kind === "adjustment" ? (
          <Field label="Direction">
            {(p) => (
              <Select {...p} value={direction} onChange={(e) => setDirection(e.target.value as "in" | "out")}>
                <option value="out">Remove from stock</option>
                <option value="in">Add to stock</option>
              </Select>
            )}
          </Field>
        ) : (
          <div />
        )}
        <Field label="Ingredient" error={fieldErrors.ingredientId}>
          {(p) => (
            <Select {...p} value={ingredientId} onChange={(e) => { setIngredientId(e.target.value); setUnitName("base"); }}>
              {ingredients.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Location">
          {(p) => (
            <Select {...p} value={locationId} onChange={(e) => setLocationId(e.target.value)}>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Quantity" error={fieldErrors.quantity}>
          {(p) => <Input {...p} inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />}
        </Field>
        <Field label="Unit">
          {(p) => (
            <Select {...p} value={unitName} onChange={(e) => setUnitName(e.target.value)}>
              <option value="base">{ing?.baseUnit ?? "base unit"}</option>
              {ing?.units?.map((u) => (
                <option key={u.name} value={u.name}>
                  {u.name} (= {u.factor} {ing.baseUnit})
                </option>
              ))}
            </Select>
          )}
        </Field>
        {kind === "opening" || (kind === "adjustment" && direction === "in") ? (
          <>
            <Field label={`Cost per ${unitName === "base" ? ing?.baseUnit : unitName} (₹)`} hint={kind === "opening" ? "Required to value stock." : "Optional; defaults to current average cost."} error={fieldErrors.unitCostPaise}>
              {(p) => <Input {...p} inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} />}
            </Field>
            <Field label="Expiry date (optional)">{(p) => <Input {...p} type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} />}</Field>
          </>
        ) : null}
        <Field label="Reason" required className="sm:col-span-2" error={fieldErrors.reason}>
          {(p) => <Textarea {...p} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />}
        </Field>
      </FormGrid>
    </Dialog>
  );
}

function TransferDialog({ ingredients, locations, onClose }: { ingredients: Ing[]; locations: Loc[]; onClose: () => void }) {
  const [ingredientId, setIngredientId] = useState(ingredients[0]?.id ?? "");
  const [from, setFrom] = useState(locations[0]?.id ?? "");
  const [to, setTo] = useState(locations[1]?.id ?? "");
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("");
  const [key] = useState(reqKey);
  const { run, pending } = useAction(transferAction, { success: "Transfer recorded.", onSuccess: onClose });
  const ing = ingredients.find((i) => i.id === ingredientId);
  return (
    <Dialog open onClose={onClose} title="Transfer stock" footer={<Button loading={pending} disabled={!(Number(qty) > 0) || from === to} onClick={() => run({ ingredientId, fromLocationId: from, toLocationId: to, quantity: Number(qty), reason, requestKey: key })}>Transfer</Button>}>
      <FormGrid>
        <Field label="Ingredient" className="sm:col-span-2">
          {(p) => (
            <Select {...p} value={ingredientId} onChange={(e) => setIngredientId(e.target.value)}>
              {ingredients.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="From">
          {(p) => (
            <Select {...p} value={from} onChange={(e) => setFrom(e.target.value)}>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="To">
          {(p) => (
            <Select {...p} value={to} onChange={(e) => setTo(e.target.value)}>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={`Quantity (${ing?.baseUnit ?? ""})`}>{(p) => <Input {...p} inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />}</Field>
        <Field label="Reason">{(p) => <Input {...p} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Loading truck for the day" />}</Field>
      </FormGrid>
    </Dialog>
  );
}
