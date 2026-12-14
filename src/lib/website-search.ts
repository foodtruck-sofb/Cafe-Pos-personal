import type { SiteSearchCatalog } from "@/components/site/site-shell";

type MenuLike = {
  currency: string;
  locale: string;
  categories: {
    id: string;
    name: string;
    products: {
      id: string;
      displayName: string;
      description: string | null;
      imageUrl: string | null;
      proteinGrams: number | null;
      dietaryLabels: string[];
      variants: { id: string; name: string; pricePaise: number }[];
      modifierGroups?: { minSelect: number }[];
    }[];
  }[];
};

export function buildSearchCatalog(menu: MenuLike | null, currency: string, locale: string): SiteSearchCatalog | undefined {
  if (!menu) return undefined;
  return {
    currency,
    locale,
    categories: menu.categories.map((c) => ({ id: c.id, name: c.name })),
    items: menu.categories.flatMap((c) =>
      c.products.map((p) => ({
        id: p.id,
        name: p.displayName,
        categoryId: c.id,
        categoryName: c.name,
        pricePaise: p.variants[0]?.pricePaise ?? 0,
        defaultVariantId: p.variants[0]?.id,
        defaultVariantName: p.variants[0]?.name ?? "Regular",
        hasRequiredOptions:
          p.variants.length > 1 || Boolean(p.modifierGroups?.some((g) => g.minSelect > 0)),
        proteinGrams: p.proteinGrams,
        imageUrl: p.imageUrl,
        keywords: `${p.description ?? ""} ${p.dietaryLabels.join(" ")}`,
      })),
    ),
  };
}
