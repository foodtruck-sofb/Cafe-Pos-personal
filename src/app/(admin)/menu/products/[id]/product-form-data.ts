import { toDecimalString } from "@/lib/money";

export type Variant = {
  id?: string;
  name: string;
  sku: string;
  price: string;
  compareAtPrice: string;
  isDefault: boolean;
  isActive: boolean;
};

export type ProductFormData = {
  id?: string;
  categoryId: string;
  name: string;
  shortDescription: string;
  description: string;
  kind: "standard" | "combo";
  imageUrl: string;
  imageUrls: string[];
  ingredientsText: string;
  servingText: string;
  proteinGrams: string;
  calories: string;
  nutritionVerified: boolean;
  allergens: string;
  dietaryLabels: string;
  taxCategoryId: string;
  prepMinutes: string;
  isBestseller: boolean;
  isSignature: boolean;
  isNewArrival: boolean;
  seoTitle: string;
  seoDescription: string;
  sortOrder: string;
  rewardPoints: string;
  variants: Variant[];
  modifierGroupIds: string[];
  comboComponents: { variantId: string; quantity: number }[];
  status?: string;
};

export function toFormData(
  p: {
    id: string;
    categoryId: string | null;
    name: string;
    shortDescription?: string | null;
    description: string | null;
    kind: "standard" | "combo";
    imageUrl: string | null;
    imageUrls?: string[];
    ingredientsText: string | null;
    servingText: string | null;
    proteinGrams: number | null;
    calories: number | null;
    nutritionVerified: boolean;
    allergens: string[];
    dietaryLabels: string[];
    taxCategoryId: string | null;
    prepMinutes: number | null;
    isBestseller?: boolean;
    isSignature?: boolean;
    isNewArrival?: boolean;
    seoTitle?: string | null;
    seoDescription?: string | null;
    sortOrder: number;
    status: string;
  },
  variants: {
    id: string;
    name: string;
    sku: string | null;
    basePricePaise: number;
    compareAtPricePaise?: number | null;
    isDefault: boolean;
    isActive: boolean;
  }[],
  modifierGroupIds: string[],
  comboComponents: { variantId: string; quantity: number }[],
): ProductFormData {
  return {
    id: p.id,
    categoryId: p.categoryId ?? "",
    name: p.name,
    shortDescription: p.shortDescription ?? "",
    description: p.description ?? "",
    kind: p.kind,
    imageUrl: p.imageUrl ?? "",
    imageUrls: p.imageUrls ?? [],
    ingredientsText: p.ingredientsText ?? "",
    servingText: p.servingText ?? "",
    proteinGrams: p.proteinGrams?.toString() ?? "",
    calories: p.calories?.toString() ?? "",
    nutritionVerified: p.nutritionVerified,
    allergens: p.allergens.join(", "),
    dietaryLabels: p.dietaryLabels.join(", "),
    taxCategoryId: p.taxCategoryId ?? "",
    prepMinutes: p.prepMinutes?.toString() ?? "",
    isBestseller: p.isBestseller ?? false,
    isSignature: p.isSignature ?? false,
    isNewArrival: p.isNewArrival ?? false,
    seoTitle: p.seoTitle ?? "",
    seoDescription: p.seoDescription ?? "",
    sortOrder: String(p.sortOrder),
    rewardPoints: "0",
    status: p.status,
    variants: variants
      .filter((v) => v.isActive)
      .map((v) => ({
        id: v.id,
        name: v.name,
        sku: v.sku ?? "",
        price: v.basePricePaise ? toDecimalString(v.basePricePaise) : "",
        compareAtPrice: v.compareAtPricePaise ? toDecimalString(v.compareAtPricePaise) : "",
        isDefault: v.isDefault,
        isActive: v.isActive,
      })),
    modifierGroupIds,
    comboComponents,
  };
}
