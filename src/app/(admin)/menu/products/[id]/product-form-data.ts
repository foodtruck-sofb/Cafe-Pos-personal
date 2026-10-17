import { toDecimalString } from "@/lib/money";

export type Variant = { id?: string; name: string; sku: string; price: string; isDefault: boolean; isActive: boolean };
export type ProductFormData = {
  id?: string;
  categoryId: string;
  name: string;
  description: string;
  kind: "standard" | "combo";
  imageUrl: string;
  ingredientsText: string;
  servingText: string;
  proteinGrams: string;
  calories: string;
  nutritionVerified: boolean;
  allergens: string;
  dietaryLabels: string;
  taxCategoryId: string;
  prepMinutes: string;
  sortOrder: string;
  variants: Variant[];
  modifierGroupIds: string[];
  comboComponents: { variantId: string; quantity: number }[];
  status?: string;
};

export function toFormData(p: {
  id: string;
  categoryId: string | null;
  name: string;
  description: string | null;
  kind: "standard" | "combo";
  imageUrl: string | null;
  ingredientsText: string | null;
  servingText: string | null;
  proteinGrams: number | null;
  calories: number | null;
  nutritionVerified: boolean;
  allergens: string[];
  dietaryLabels: string[];
  taxCategoryId: string | null;
  prepMinutes: number | null;
  sortOrder: number;
  status: string;
}, variants: { id: string; name: string; sku: string | null; basePricePaise: number; isDefault: boolean; isActive: boolean }[], modifierGroupIds: string[], comboComponents: { variantId: string; quantity: number }[]): ProductFormData {
  return {
    id: p.id,
    categoryId: p.categoryId ?? "",
    name: p.name,
    description: p.description ?? "",
    kind: p.kind,
    imageUrl: p.imageUrl ?? "",
    ingredientsText: p.ingredientsText ?? "",
    servingText: p.servingText ?? "",
    proteinGrams: p.proteinGrams?.toString() ?? "",
    calories: p.calories?.toString() ?? "",
    nutritionVerified: p.nutritionVerified,
    allergens: p.allergens.join(", "),
    dietaryLabels: p.dietaryLabels.join(", "),
    taxCategoryId: p.taxCategoryId ?? "",
    prepMinutes: p.prepMinutes?.toString() ?? "",
    sortOrder: String(p.sortOrder),
    status: p.status,
    variants: variants.filter((v) => v.isActive).map((v) => ({ id: v.id, name: v.name, sku: v.sku ?? "", price: v.basePricePaise ? toDecimalString(v.basePricePaise) : "", isDefault: v.isDefault, isActive: v.isActive })),
    modifierGroupIds,
    comboComponents,
  };
}
