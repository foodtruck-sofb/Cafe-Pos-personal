import { createHash } from "node:crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { resolveModifierPrice, resolveVariantPrice, type OverrideRow, type RuleRow } from "@/lib/pricing/engine";
import { getSettings, taxRatesByCategory } from "./business";
import { notFound } from "../errors";

export type MenuOption = { id: string; name: string; pricePaise: number; available: boolean };
export type MenuGroup = { id: string; name: string; minSelect: number; maxSelect: number; options: MenuOption[] };
export type MenuVariant = {
  id: string;
  name: string;
  sku: string | null;
  pricePaise: number;
  basePricePaise: number;
  compareAtPricePaise?: number | null;
  priceSource: "base" | "override" | "rule";
  priceLabel: string;
  available: boolean;
  isDefault: boolean;
};
export type MenuProduct = {
  id: string;
  categoryId: string | null;
  name: string;
  displayName: string;
  shortDescription?: string | null;
  description: string | null;
  imageUrl: string | null;
  imageUrls?: string[];
  kind: "standard" | "combo";
  allergens: string[];
  dietaryLabels: string[];
  servingText: string | null;
  calories: number | null;
  proteinGrams: number | null;
  nutritionVerified: boolean;
  prepMinutes: number | null;
  isBestseller?: boolean;
  isSignature?: boolean;
  isNewArrival?: boolean;
  kdsStation: string | null;
  taxRates: { id: string; name: string; rateBps: number }[];
  taxCategoryId: string | null;
  available: boolean;
  unavailableReason: string | null;
  variants: MenuVariant[];
  modifierGroups: MenuGroup[];
};
export type ChannelMenu = {
  channel: { id: string; code: string; name: string; kind: string; packagingChargePaise: number };
  categories: {
    id: string;
    name: string;
    menuGroup: string | null;
    description?: string | null;
    imageUrl?: string | null;
    icon?: string | null;
    isFeatured?: boolean;
    products: MenuProduct[];
  }[];
  pricesIncludeTax: boolean;
  roundToRupee: boolean;
  currency: string;
  locale: string;
  chargeTaxRates: { id: string; name: string; rateBps: number }[];
  /** Hash of everything price-relevant. Offline clients use it to detect a stale cached menu. */
  version: string;
  generatedAt: string;
};

export async function loadPricingInputs(tx: DbOrTx, businessId: string, channelId: string) {
  const [overrides, rules] = await Promise.all([
    tx.select().from(s.channelPrices).where(and(eq(s.channelPrices.businessId, businessId), eq(s.channelPrices.channelId, channelId))),
    tx.select().from(s.pricingRules).where(and(eq(s.pricingRules.businessId, businessId), eq(s.pricingRules.isActive, true))),
  ]);
  return { overrides: overrides as OverrideRow[], rules: rules as RuleRow[] };
}

/**
 * The menu as a given channel sells it right now: channel prices resolved, availability applied.
 * Used by POS, kiosk, QR and the order service (server-side pricing is authoritative).
 */
export async function loadChannelMenu(
  tx: DbOrTx,
  businessId: string,
  channelId: string,
  opts: { locationId?: string | null; eventId?: string | null; at?: Date; includeUnavailable?: boolean } = {},
): Promise<ChannelMenu> {
  const at = opts.at ?? new Date();
  const [[channel], settings, cats, prods, { overrides, rules }, taxMap] = await Promise.all([
    tx.select().from(s.salesChannels).where(and(eq(s.salesChannels.id, channelId), eq(s.salesChannels.businessId, businessId))),
    getSettings(tx, businessId),
    tx.select().from(s.categories).where(and(eq(s.categories.businessId, businessId), eq(s.categories.isActive, true))).orderBy(asc(s.categories.sortOrder), asc(s.categories.name)),
    tx.select().from(s.products).where(and(eq(s.products.businessId, businessId), eq(s.products.status, "active"))).orderBy(asc(s.products.sortOrder), asc(s.products.name)),
    loadPricingInputs(tx, businessId, channelId),
    taxRatesByCategory(tx, businessId),
  ]);
  if (!channel) throw notFound("Sales channel");
  const productIds = prods.map((p) => p.id);
  const [variants, links] = await Promise.all([
    productIds.length
      ? tx.select().from(s.productVariants).where(and(inArray(s.productVariants.productId, productIds), eq(s.productVariants.isActive, true))).orderBy(asc(s.productVariants.sortOrder))
      : Promise.resolve([]),
    productIds.length
      ? tx.select().from(s.productModifierGroups).where(inArray(s.productModifierGroups.productId, productIds)).orderBy(asc(s.productModifierGroups.sortOrder))
      : Promise.resolve([]),
  ]);
  const groupIds = [...new Set(links.map((l) => l.groupId))];
  const [groups, options] = await Promise.all([
    groupIds.length ? tx.select().from(s.modifierGroups).where(and(inArray(s.modifierGroups.id, groupIds), eq(s.modifierGroups.isActive, true))) : Promise.resolve([]),
    groupIds.length
      ? tx.select().from(s.modifierOptions).where(and(inArray(s.modifierOptions.groupId, groupIds), eq(s.modifierOptions.isActive, true))).orderBy(asc(s.modifierOptions.sortOrder))
      : Promise.resolve([]),
  ]);

  const ctx = { channelId, locationId: opts.locationId ?? null, eventId: opts.eventId ?? null, at, timeZone: settings.timezone };
  const catById = new Map(cats.map((c) => [c.id, c]));
  const defaultRates = settings.defaultTaxCategoryId ? (taxMap.get(settings.defaultTaxCategoryId) ?? []) : [];

  const optionsByGroup = new Map<string, (typeof s.modifierOptions.$inferSelect)[]>();
  for (const o of options) {
    const list = optionsByGroup.get(o.groupId);
    if (list) list.push(o);
    else optionsByGroup.set(o.groupId, [o]);
  }

  const variantsByProduct = new Map<string, (typeof s.productVariants.$inferSelect)[]>();
  for (const v of variants) {
    const list = variantsByProduct.get(v.productId);
    if (list) list.push(v);
    else variantsByProduct.set(v.productId, [v]);
  }

  const linksByProduct = new Map<string, string[]>();
  for (const l of links) {
    const list = linksByProduct.get(l.productId);
    if (list) list.push(l.groupId);
    else linksByProduct.set(l.productId, [l.groupId]);
  }

  const variantOverrideDisplayName = new Map<string, string>();
  for (const o of overrides as (OverrideRow & { displayName?: string | null })[]) {
    if (o.itemType === "variant" && o.displayName && !variantOverrideDisplayName.has(o.itemId)) {
      variantOverrideDisplayName.set(o.itemId, o.displayName);
    }
  }

  const groupMap = new Map(
    groups.map((g) => [
      g.id,
      {
        id: g.id,
        name: g.name,
        minSelect: g.minSelect,
        maxSelect: g.maxSelect,
        options: (optionsByGroup.get(g.id) ?? []).map((o) => {
          const r = resolveModifierPrice(o.id, o.pricePaise, overrides, ctx);
          return { id: o.id, name: o.name, pricePaise: r.pricePaise, available: r.available && o.isAvailable };
        }),
      } satisfies MenuGroup,
    ]),
  );

  const products: MenuProduct[] = prods
    .filter((p) => !p.categoryId || catById.has(p.categoryId))
    .map((p) => {
      const pVariants = variantsByProduct.get(p.id) ?? [];
      let overrideName: string | undefined;
      for (const v of pVariants) {
        const dn = variantOverrideDisplayName.get(v.id);
        if (dn) {
          overrideName = dn;
          break;
        }
      }
      const vs: MenuVariant[] = pVariants.map((v) => {
        const r = resolveVariantPrice({ variantId: v.id, productId: p.id, categoryId: p.categoryId, basePricePaise: v.basePricePaise }, overrides, rules, ctx);
        return {
          id: v.id,
          name: v.name,
          sku: v.sku,
          pricePaise: r.pricePaise,
          basePricePaise: v.basePricePaise,
          compareAtPricePaise: v.compareAtPricePaise,
          priceSource: r.source,
          priceLabel: r.label,
          available: r.available,
          isDefault: v.isDefault,
        };
      });
      const taxCategoryId = p.taxCategoryId ?? settings.defaultTaxCategoryId;
      const available = p.isAvailable && vs.some((v) => v.available);
      return {
        id: p.id,
        categoryId: p.categoryId,
        name: p.name,
        displayName: overrideName ?? p.name,
        shortDescription: p.shortDescription,
        description: p.description,
        imageUrl: p.imageUrl,
        imageUrls: p.imageUrls,
        kind: p.kind,
        allergens: p.allergens,
        dietaryLabels: p.dietaryLabels,
        servingText: p.servingText,
        calories: p.calories,
        proteinGrams: p.proteinGrams,
        nutritionVerified: p.nutritionVerified,
        prepMinutes: p.prepMinutes,
        isBestseller: p.isBestseller,
        isSignature: p.isSignature,
        isNewArrival: p.isNewArrival,
        kdsStation: p.categoryId ? (catById.get(p.categoryId)?.kdsStation ?? null) : null,
        taxRates: taxCategoryId ? (taxMap.get(taxCategoryId) ?? []) : [],
        taxCategoryId,
        available,
        unavailableReason: available ? null : (p.unavailableReason ?? (p.isAvailable ? "Not sold on this channel" : "Unavailable")),
        variants: vs,
        modifierGroups: (linksByProduct.get(p.id) ?? [])
          .map((gid) => groupMap.get(gid))
          .filter((g): g is MenuGroup => !!g),
      };
    })
    .filter((p) => opts.includeUnavailable || p.available);

  const categories = cats
    .map((c) => ({
      id: c.id,
      name: c.name,
      menuGroup: c.menuGroup,
      description: c.description,
      imageUrl: c.imageUrl,
      icon: c.icon,
      isFeatured: c.isFeatured,
      products: products.filter((p) => p.categoryId === c.id),
    }))
    .filter((c) => c.products.length > 0);
  const uncategorized = products.filter((p) => !p.categoryId);
  if (uncategorized.length) {
    categories.push({
      id: "uncategorized",
      name: "Other",
      menuGroup: null,
      description: null,
      imageUrl: null,
      icon: null,
      isFeatured: false,
      products: uncategorized,
    });
  }

  const fingerprint = JSON.stringify([
    settings.pricesIncludeTax,
    settings.roundingMode,
    channel.packagingChargePaise,
    categories.map((c) => c.products.map((p) => [p.id, p.available, p.taxRates.map((t) => t.rateBps), p.variants.map((v) => [v.id, v.pricePaise, v.available]), p.modifierGroups.map((g) => g.options.map((o) => [o.id, o.pricePaise, o.available]))])),
  ]);

  return {
    channel: { id: channel.id, code: channel.code, name: channel.name, kind: channel.kind, packagingChargePaise: channel.packagingChargePaise },
    categories,
    pricesIncludeTax: settings.pricesIncludeTax,
    roundToRupee: settings.roundingMode === "nearest_rupee",
    currency: settings.currency,
    locale: settings.locale,
    chargeTaxRates: defaultRates,
    version: createHash("sha256").update(fingerprint).digest("hex").slice(0, 16),
    generatedAt: at.toISOString(),
  };
}

/** Customer-facing copy of a menu: drops pricing internals (base price, rule names) and unavailable items. */
export function publicMenu(menu: ChannelMenu): ChannelMenu {
  return {
    ...menu,
    categories: menu.categories
      .map((c) => ({
        ...c,
        products: c.products
          .filter((p) => p.available)
          .map((p) => ({
            ...p,
            unavailableReason: null,
            variants: p.variants.filter((v) => v.available).map((v) => ({ ...v, basePricePaise: v.pricePaise, priceSource: "base" as const, priceLabel: "", sku: null })),
            modifierGroups: p.modifierGroups.map((g) => ({ ...g, options: g.options.filter((o) => o.available) })),
          })),
      }))
      .filter((c) => c.products.length > 0),
  };
}

export function indexMenu(menu: ChannelMenu) {
  const variants = new Map<string, { product: MenuProduct; variant: MenuVariant }>();
  for (const c of menu.categories) for (const p of c.products) for (const v of p.variants) variants.set(v.id, { product: p, variant: v });
  return variants;
}
