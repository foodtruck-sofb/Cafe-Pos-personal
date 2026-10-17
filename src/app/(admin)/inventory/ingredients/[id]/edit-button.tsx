"use client";

import { useState } from "react";
import { PackagePlus, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IngredientDialog, StockDialog, type IngredientDraft } from "../../stock-dialogs";

export function IngredientEditButton({
  ingredient,
  locked,
  locations,
  unitsForStock,
}: {
  ingredient: IngredientDraft & { id: string };
  locked: boolean;
  locations: { id: string; name: string }[];
  unitsForStock: { name: string; factor: number }[];
}) {
  const [open, setOpen] = useState<null | "edit" | "stock">(null);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen("stock")}>
        <PackagePlus className="size-4" /> Record stock / waste
      </Button>
      <Button onClick={() => setOpen("edit")}>
        <Pencil className="size-4" /> Edit
      </Button>
      {open === "edit" ? <IngredientDialog open initial={ingredient} locked={locked} onClose={() => setOpen(null)} /> : null}
      {open === "stock" ? (
        <StockDialog
          ingredients={[{ id: ingredient.id, name: ingredient.name, baseUnit: ingredient.baseUnit, units: unitsForStock }]}
          locations={locations}
          preselect={ingredient.id}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  );
}
