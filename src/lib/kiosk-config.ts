import { z } from "zod";

/**
 * Kiosk Studio configuration. Shared by the admin editor (validation), the server (publish) and the kiosk (render).
 * Every option is bounded: presets and ids only — no CSS, HTML or script. Prices, availability and modifiers are
 * never stored here; they always come from the live menu.
 */

const text = (max: number) => z.string().trim().max(max);
const id = z.uuid();
const mediaRef = id.nullable().default(null);

export const LANGUAGES = { en: "English", hi: "हिन्दी", ta: "தமிழ்", te: "తెలుగు", kn: "ಕನ್ನಡ", ml: "മലയാളം", mr: "मराठी", bn: "বাংলা" } as const;
export type LanguageCode = keyof typeof LANGUAGES;
const lang = z.enum(Object.keys(LANGUAGES) as [LanguageCode, ...LanguageCode[]]);

export const SCREEN_KEYS = ["welcome", "categories", "products", "cart", "details", "payment", "confirmation", "failed", "maintenance", "attract"] as const;
export type ScreenKey = (typeof SCREEN_KEYS)[number];

const Screens = z.object({
  welcome: z.object({
    headline: text(80).default("Hey, hungry?"),
    subheadline: text(160).default("Fresh from the Green Fork kitchen. Order here and skip the line."),
    ctaLabel: text(30).default("Tap to order"),
    backgroundMediaId: mediaRef,
    showFeaturedProducts: z.boolean().default(true),
  }).prefault({}),
  categories: z.object({
    headline: text(80).default("What are you craving?"),
    subheadline: text(160).default(""),
  }).prefault({}),
  products: z.object({
    showDescriptions: z.boolean().default(true),
    soldOutLabel: text(30).default("Sold out"),
  }).prefault({}),
  cart: z.object({
    headline: text(80).default("Your order"),
    emptyText: text(120).default("Your cart is empty. Tap something tasty!"),
  }).prefault({}),
  details: z.object({
    headline: text(80).default("Almost there"),
    nameLabel: text(40).default("Name for pickup"),
  }).prefault({}),
  payment: z.object({
    headline: text(80).default("How would you like to pay?"),
    counterNote: text(160).default("Pay at the counter when we call your number."),
  }).prefault({}),
  confirmation: z.object({
    headline: text(80).default("Order placed!"),
    pickupText: text(200).default("Watch the screen for your number and collect at the window."),
  }).prefault({}),
  failed: z.object({
    headline: text(80).default("That didn't go through"),
    message: text(200).default("No money has been taken by this kiosk. You can try again or pay at the counter."),
    supportText: text(120).default("Need help? Ask our crew at the counter."),
  }).prefault({}),
  maintenance: z.object({
    headline: text(80).default("We'll be right back"),
    message: text(200).default("The kiosk is taking a short break. Please order at the counter."),
    mediaId: mediaRef,
  }).prefault({}),
  attract: z.object({
    ctaLabel: text(30).default("Tap to order"),
  }).prefault({}),
});
export type KioskScreens = z.infer<typeof Screens>;

const Theme = z.object({
  palette: z.enum(["green-fork", "fresh-mint", "cream-lime"]).default("green-fork"),
  radius: z.enum(["soft", "round", "pill"]).default("round"),
  buttonStyle: z.enum(["solid", "gradient"]).default("solid"),
  font: z.enum(["display", "sans"]).default("display"),
  animation: z.enum(["full", "subtle", "off"]).default("full"),
  transition: z.enum(["slide", "fade", "zoom"]).default("slide"),
  showMascot: z.boolean().default(true),
  logoMediaId: mediaRef,
});
export type KioskTheme = z.infer<typeof Theme>;

const Behavior = z.object({
  idleSeconds: z.number().int().min(30).max(600).default(90),
  attractAfterSeconds: z.number().int().min(15).max(600).default(45),
  serviceModes: z.array(z.enum(["takeaway", "dine_in"])).min(1).default(["takeaway"]),
  couponsEnabled: z.boolean().default(true),
  // Optional by default: don't require personal details we don't need (an order number is enough).
  askName: z.enum(["required", "optional"]).default("optional"),
  allowNotes: z.boolean().default(true),
  showTracking: z.boolean().default(true),
  languages: z.array(lang).min(1).default(["en"]),
  defaultLanguage: lang.default("en"),
  largeTextToggle: z.boolean().default(true),
});
export type KioskBehavior = z.infer<typeof Behavior>;

const Display = z.object({
  hiddenProductIds: z.array(id).max(500).default([]),
  featuredProductIds: z.array(id).max(12).default([]),
  featuredCategoryIds: z.array(id).max(12).default([]),
  categoryOrder: z.array(id).max(200).default([]),
  productOrder: z.record(z.string(), z.array(id).max(300)).default({}),
  productImages: z.record(z.string(), id).default({}),
  categoryImages: z.record(z.string(), id).default({}),
  categoryBadges: z.record(z.string(), text(20)).default({}),
  categoryDescriptions: z.record(z.string(), text(120)).default({}),
});
export type KioskDisplay = z.infer<typeof Display>;

export const SlideInput = z.object({
  id: text(40).min(1),
  kind: z.enum(["media", "campaign", "product", "category"]),
  mediaId: id.nullish(),
  campaignId: id.nullish(),
  productId: id.nullish(),
  categoryId: id.nullish(),
  headline: text(80).default(""),
  body: text(160).default(""),
  ctaLabel: text(30).default(""),
  durationSeconds: z.number().int().min(3).max(60).default(7),
  transition: z.enum(["slide", "fade", "zoom"]).default("fade"),
});
export type KioskSlide = z.infer<typeof SlideInput>;

const Playlist = z.object({
  slides: z.array(SlideInput).max(30).default([]),
  /** Published campaigns positioned "attract" are appended to the playlist automatically. */
  includeCampaigns: z.boolean().default(true),
});

/** Per-language overrides of screen text: { hi: { welcome: { headline: "…" } } }. */
const Translations = z.record(z.string(), z.record(z.string(), z.record(z.string(), text(200)))).default({});

export const KioskConfigSchema = z.object({
  screens: Screens.prefault({} as z.input<typeof Screens>),
  theme: Theme.prefault({}),
  behavior: Behavior.prefault({}),
  display: Display.prefault({}),
  playlist: Playlist.prefault({}),
  translations: Translations,
});
export type KioskConfig = z.infer<typeof KioskConfigSchema>;

export function defaultKioskConfig(): KioskConfig {
  return KioskConfigSchema.parse({});
}

/** Parse stored JSON leniently: unknown keys dropped, missing ones defaulted. Throws only on invalid values. */
export function parseKioskConfig(raw: unknown): KioskConfig {
  return KioskConfigSchema.parse(raw ?? {});
}

/** Screen text in the chosen language, falling back to the default text. */
export function screenText<S extends keyof KioskScreens>(config: KioskConfig, screen: S, field: keyof KioskScreens[S] & string, language: string): string {
  const override = config.translations[language]?.[screen]?.[field];
  if (override) return override;
  const v = config.screens[screen][field];
  return typeof v === "string" ? v : "";
}

/** Every media id the config points at (for publish validation, usage lookups and making files live). */
export function referencedMediaIds(config: KioskConfig): string[] {
  const ids = new Set<string>();
  const add = (v: string | null | undefined) => v && ids.add(v);
  add(config.screens.welcome.backgroundMediaId);
  add(config.screens.maintenance.mediaId);
  add(config.theme.logoMediaId);
  Object.values(config.display.productImages).forEach(add);
  Object.values(config.display.categoryImages).forEach(add);
  config.playlist.slides.forEach((s) => add(s.mediaId));
  return [...ids];
}

export const THEME_PALETTES: Record<KioskTheme["palette"], { label: string; bg: string; surface: string; ink: string; primary: string; accent: string }> = {
  "green-fork": { label: "Green Fork (default)", bg: "#f8f6f0", surface: "#ffffff", ink: "#111a15", primary: "#0c3223", accent: "#a3e635" },
  "fresh-mint": { label: "Fresh mint", bg: "#eefaf3", surface: "#ffffff", ink: "#0c3223", primary: "#0f5132", accent: "#fbbf24" },
  "cream-lime": { label: "Cream & lime", bg: "#fffbeb", surface: "#ffffff", ink: "#151515", primary: "#151515", accent: "#bef264" },
};

/** Sort items by a saved id order; items not in the order keep their original order after the ordered ones. */
export function applyOrder<T extends { id: string }>(items: T[], order: string[]): T[] {
  const rank = new Map(order.map((id, i) => [id, i]));
  return items
    .map((item, i) => ({ item, i }))
    .sort((a, b) => (rank.get(a.item.id) ?? order.length + a.i) - (rank.get(b.item.id) ?? order.length + b.i))
    .map((x) => x.item);
}
