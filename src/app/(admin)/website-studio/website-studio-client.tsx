"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  ImagePlus,
  Layout,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Ticket,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import { AssetManagerPanel, AssetPickerField } from "@/components/admin/asset-manager";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { useAction, useToast } from "@/components/ui/client";
import { formatMoney } from "@/lib/money";
import {
  defaultWebsiteConfig,
  OFFLINE_TEMPLATES,
  type CustomWebsitePage,
  type HeroSlide,
  type OfflineTemplate,
  type WebsiteConfig,
  type WebsiteSection,
} from "@/lib/website-config";
import {
  activateMealPassAction,
  deleteMealPassPlanAction,
  redeemMealPassPunchAction,
  saveMealPassPlanAction,
  saveWebsiteConfigAction,
  saveWebsiteGatewayAction,
  syncAshAndFlamesAction,
} from "./actions";

type PlanRow = {
  id: string;
  name: string;
  description: string | null;
  mealsCount: number;
  pricePaise: number;
  savingsText: string | null;
  badgeText: string | null;
  isActive: boolean;
  sortOrder: number;
};

type CustomerPassRow = {
  id: string;
  customerId: string;
  customerName: string | null;
  customerPhone: string | null;
  planName: string;
  totalMeals: number;
  remainingMeals: number;
  status: string;
  createdAt: Date;
};

const SECTION_TYPES: { value: WebsiteSection["type"]; label: string }[] = [
  { value: "hero", label: "Hero Banner" },
  { value: "featured_categories", label: "Featured Categories" },
  { value: "signature_dishes", label: "Signature Dishes" },
  { value: "truck_status", label: "Location & Hours" },
  { value: "menu_highlights", label: "Menu Catalogue" },
  { value: "combos_offers", label: "Signature Combos & Offers" },
  { value: "nutrition_stats", label: "Feature Highlights" },
  { value: "testimonials", label: "Customer Testimonials" },
  { value: "referral_banner", label: "Referral Banner" },
  { value: "faq", label: "FAQ Accordion" },
  { value: "rich_text", label: "Rich Text / Story Block" },
  { value: "cta_banner", label: "Call-to-Action Banner" },
];

export type StudioMenuCategory = {
  id: string;
  name: string;
  products: { id: string; displayName: string; available: boolean }[];
};

export type GatewayStatus = {
  upiId: string;
  payeeName: string;
  merchantCode: string;
  upiConnected: boolean;
  razorpayKeyId: string;
  razorpayConnected: boolean;
};

export function WebsiteStudioClient({
  initialConfig,
  businessName,
  currency,
  locale,
  plans,
  customerPasses,
  menuCategories,
  gatewayStatus,
}: {
  initialConfig: WebsiteConfig;
  businessName: string;
  currency: string;
  locale: string;
  plans: PlanRow[];
  customerPasses: CustomerPassRow[];
  menuCategories: StudioMenuCategory[];
  gatewayStatus: GatewayStatus;
}) {
  const toast = useToast();
  const fmt = (p: number) => formatMoney(p, currency, locale);
  const [tab, setTab] = useState<"brand" | "sliders" | "assets" | "menu" | "home" | "pages" | "custom" | "passes" | "checkout" | "offline">("brand");
  const [config, setConfig] = useState<WebsiteConfig>(initialConfig);
  const [expandedSectionId, setExpandedSectionId] = useState<string | null>(initialConfig.homeSections[0]?.id ?? null);
  const [selectedCustomPageId, setSelectedCustomPageId] = useState<string | null>(initialConfig.customPages[0]?.id ?? null);

  // Meal Pass form state
  const [planName, setPlanName] = useState("");
  const [planDesc, setPlanDesc] = useState("");
  const [planMeals, setPlanMeals] = useState("5");
  const [planPriceRs, setPlanPriceRs] = useState("999");
  const [planSavings, setPlanSavings] = useState("Save ₹150");
  const [planBadge, setPlanBadge] = useState("Popular");

  // Payment gateway setup state
  const [upiId, setUpiId] = useState(gatewayStatus.upiId);
  const [payeeName, setPayeeName] = useState(gatewayStatus.payeeName);
  const [merchantCode, setMerchantCode] = useState(gatewayStatus.merchantCode);
  const [rzKeyId, setRzKeyId] = useState(gatewayStatus.razorpayKeyId);
  const [rzKeySecret, setRzKeySecret] = useState("");
  const [rzWebhookSecret, setRzWebhookSecret] = useState("");

  const { run: runSaveConfig, pending: savingConfig } = useAction(saveWebsiteConfigAction, {
    onSuccess: () => toast({ tone: "success", message: "Website changes saved & published live!" }),
  });

  const { run: runSaveGateway, pending: savingGateway } = useAction(saveWebsiteGatewayAction, {
    onSuccess: () => toast({ tone: "success", message: "Payment gateway credentials saved & live!" }),
  });

  const { run: runSavePlan, pending: savingPlan } = useAction(saveMealPassPlanAction, {
    onSuccess: () => {
      setPlanName("");
      setPlanDesc("");
      toast({ tone: "success", message: "Meal pass plan saved." });
    },
  });

  const { run: runDeletePlan } = useAction(deleteMealPassPlanAction, {
    onSuccess: () => toast({ tone: "success", message: "Meal pass plan archived." }),
  });

  const { run: runActivatePass } = useAction(activateMealPassAction, {
    onSuccess: () => toast({ tone: "success", message: "Meal pass activated!" }),
  });

  const { run: runRedeemPunch } = useAction(redeemMealPassPunchAction, {
    onSuccess: () => toast({ tone: "success", message: "1 meal punch redeemed." }),
  });

  const { run: runSyncAshFlames, pending: syncingAshFlames } = useAction(syncAshAndFlamesAction, {
    onSuccess: (res) => {
      toast({
        tone: "success",
        message: `Ash & Flames synced: ${res.categoriesUpserted} categories, ${res.productsCreated} created, ${res.productsUpdated} updated.`,
      });
      setConfig(defaultWebsiteConfig("ASH & FLAMES"));
    },
  });

  const moveHomeSection = (idx: number, dir: -1 | 1) => {
    const next = [...config.homeSections];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setConfig({ ...config, homeSections: next });
  };

  const updateHomeSection = (id: string, patch: Partial<WebsiteSection>) => {
    setConfig({
      ...config,
      homeSections: config.homeSections.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  const addHomeSection = (type: WebsiteSection["type"]) => {
    const id = `sec-${crypto.randomUUID().slice(0, 8)}`;
    const sec: WebsiteSection = {
      id,
      type,
      enabled: true,
      eyebrow: "New Section",
      title: "Section Headline",
      subtitle: "Add a short description here.",
      body: "",
      ctaLabel: "Order Now",
      ctaHref: "/onlineorders/order",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      imageUrl: "",
      bgColor: "",
      items: [],
    };
    setConfig({ ...config, homeSections: [...config.homeSections, sec] });
    setExpandedSectionId(id);
  };

  const activeCustomPage = config.customPages.find((p) => p.id === selectedCustomPageId) ?? null;

  const updateCustomPage = (pageId: string, patch: Partial<CustomWebsitePage>) => {
    setConfig({
      ...config,
      customPages: config.customPages.map((p) => (p.id === pageId ? { ...p, ...patch } : p)),
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-5 shadow-xs">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-ink">Customer Website Studio</h1>
          <p className="text-sm text-muted">
            Full CMS control over every page, section, color, navigation link, and meal pass on your customer website.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={savingConfig}
            onClick={() => {
              const nextLive = !config.offlineMode.isLive;
              const nextConfig: WebsiteConfig = {
                ...config,
                offlineMode: { ...config.offlineMode, isLive: nextLive },
              };
              setConfig(nextConfig);
              runSaveConfig(nextConfig);
            }}
            className={
              config.offlineMode.isLive
                ? "inline-flex h-10 items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-extrabold text-emerald-900 hover:bg-emerald-100"
                : "inline-flex h-10 items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 text-xs font-extrabold text-amber-900 hover:bg-amber-100"
            }
          >
            <span
              className={
                config.offlineMode.isLive
                  ? "size-2 rounded-full bg-emerald-500 animate-pulse"
                  : "size-2 rounded-full bg-amber-500"
              }
            />
            <span>{config.offlineMode.isLive ? "Website: LIVE" : "Website: UNLIVE"}</span>
          </button>
          <a
            href="/onlineorders"
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-canvas px-4 text-xs font-bold text-ink hover:bg-brand-50"
          >
            <ExternalLink className="size-3.5" /> View Live Site
          </a>
          <Button
            variant="secondary"
            size="sm"
            disabled={syncingAshFlames}
            onClick={() => runSyncAshFlames({ applyBranding: true })}
          >
            <Sparkles className="mr-1.5 size-3.5" /> {syncingAshFlames ? "Syncing…" : "Sync Ash & Flames Menu"}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setConfig(defaultWebsiteConfig(businessName));
              toast({ tone: "info", message: "Restored default template (click Save & Publish to apply)." });
            }}
          >
            <RotateCcw className="mr-1.5 size-3.5" /> Reset Defaults
          </Button>
          <Button variant="primary" size="sm" disabled={savingConfig} onClick={() => runSaveConfig(config)}>
            <Save className="mr-1.5 size-3.5" /> {savingConfig ? "Saving…" : "Save & Publish"}
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-line pb-3">
        {[
          { id: "brand", label: "Brand, Colors & Nav", icon: Palette },
          { id: "sliders", label: "Hero Sliders", icon: Sparkles },
          { id: "assets", label: "Asset Library", icon: ImagePlus },
          { id: "menu", label: "Menu Visibility", icon: UtensilsCrossed },
          { id: "home", label: "Home Sections", icon: Layout },
          { id: "pages", label: "Built-in Pages", icon: Globe },
          { id: "custom", label: "Custom Pages", icon: FileText },
          { id: "passes", label: "Meal Passes", icon: Ticket },
          { id: "checkout", label: "Checkout & Payments", icon: CreditCard },
          { id: "offline", label: "Unlive / Coming Soon", icon: EyeOff },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={
                active
                  ? "inline-flex items-center gap-2 rounded-xl bg-brand-800 px-4 py-2 text-xs font-bold text-white shadow-xs"
                  : "inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink-secondary hover:bg-canvas"
              }
            >
              <Icon className="size-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: BRAND, NAV & CONTACT */}
      {tab === "brand" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Brand & Theme" description="Logo, colors, hero image, and footer copy" />
            <CardBody className="space-y-4">
              <div className="space-y-2 rounded-xl border border-line bg-canvas/50 p-3">
                <p className="text-xs font-bold text-ink">Website Layout Template</p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                  {[
                    { id: "ash_flames" as const, name: "Ash & Flames (Charcoal)", desc: "Deep charcoal, flame orange, copper & ivory" },
                    { id: "tastehouse" as const, name: "TasteHouse (Light)", desc: "Left sidebar, pastel categories, 5-col cards" },
                    { id: "ember_grill" as const, name: "Ember & Grill", desc: "Charcoal hero, circular categories, app bottom bar" },
                    { id: "burgry_gold" as const, name: "Burgry Gold (Dark & Yellow)", desc: "Obsidian dark, gold #FFBA00 accents, 4-col menu" },
                    { id: "midnight_grill" as const, name: "Midnight Grill (Dark)", desc: "Sleek dark mode, top nav bar, bento deals" },
                  ].map((tpl) => {
                    const active = config.brand.layoutTemplate === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() =>
                          setConfig({
                            ...config,
                            brand: {
                              ...config.brand,
                              layoutTemplate: tpl.id,
                              ...(tpl.id === "ash_flames"
                                ? { primaryColor: "#F36A18", accentColor: "#B85B2A", backgroundColor: "#101010", surfaceColor: "#1B1917", textColor: "#F2E8D8" }
                                : tpl.id === "tastehouse"
                                  ? { primaryColor: "#f97316", accentColor: "#ea580c", backgroundColor: "#f9f8f6", surfaceColor: "#ffffff", textColor: "#1c1917" }
                                  : tpl.id === "ember_grill"
                                    ? { primaryColor: "#ea580c", accentColor: "#fb923c", backgroundColor: "#faf7f2", surfaceColor: "#ffffff", textColor: "#1c1917" }
                                    : tpl.id === "burgry_gold"
                                      ? { primaryColor: "#ffba00", accentColor: "#ffba00", backgroundColor: "#090909", surfaceColor: "#141414", textColor: "#ffffff" }
                                      : { primaryColor: "#ea580c", accentColor: "#f59e0b", backgroundColor: "#0c0b0a", surfaceColor: "#171412", textColor: "#fafaf9" }),
                            },
                          })
                        }
                        className={
                          active
                            ? "rounded-xl border-2 border-brand-700 bg-brand-50 p-3 text-left"
                            : "rounded-xl border border-line bg-white p-3 text-left hover:bg-canvas"
                        }
                      >
                        <p className="text-xs font-extrabold text-ink">{tpl.name}</p>
                        <p className="mt-0.5 text-[11px] text-muted">{tpl.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-ink">
                  Website Title
                  <input
                    value={config.brand.siteTitle}
                    onChange={(e) => setConfig({ ...config, brand: { ...config.brand, siteTitle: e.target.value } })}
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Tagline
                  <input
                    value={config.brand.tagline}
                    onChange={(e) => setConfig({ ...config, brand: { ...config.brand, tagline: e.target.value } })}
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
              </div>
              <div className="space-y-2 rounded-xl border border-line bg-canvas/50 p-3">
                <p className="text-xs font-bold text-ink">Quick Brand Color Presets</p>
                <div className="flex flex-wrap gap-2">
                  {[
                    { name: "Ash & Flames (Charcoal)", primary: "#F36A18", accent: "#B85B2A", bg: "#101010", surface: "#1B1917", text: "#F2E8D8" },
                    { name: "Midnight Grill (Dark Ref)", primary: "#ea580c", accent: "#f59e0b", bg: "#0c0b0a", surface: "#171412", text: "#fafaf9" },
                    { name: "Warm Terracotta (Light)", primary: "#9a3412", accent: "#ea580c", bg: "#faf5ee", surface: "#ffffff", text: "#1c1917" },
                    { name: "Crispy Red & Gold", primary: "#991b1b", accent: "#ea580c", bg: "#fdf6f0", surface: "#ffffff", text: "#18181b" },
                    { name: "Forest Green & Amber", primary: "#194432", accent: "#d97706", bg: "#f8f6f0", surface: "#ffffff", text: "#111a15" },
                    { name: "Espresso Coffee", primary: "#3b2314", accent: "#d97706", bg: "#f7f3ee", surface: "#ffffff", text: "#1f140e" },
                  ].map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() =>
                        setConfig({
                          ...config,
                          brand: {
                            ...config.brand,
                            primaryColor: preset.primary,
                            accentColor: preset.accent,
                            backgroundColor: preset.bg,
                            surfaceColor: preset.surface,
                            textColor: preset.text,
                          },
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 py-1.5 text-[11px] font-bold hover:bg-brand-50"
                    >
                      <span className="size-3 rounded-full" style={{ backgroundColor: preset.primary }} />
                      <span className="size-3 rounded-full" style={{ backgroundColor: preset.accent }} />
                      <span>{preset.name}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-ink">
                  Primary Color
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="color"
                      value={config.brand.primaryColor}
                      onChange={(e) => setConfig({ ...config, brand: { ...config.brand, primaryColor: e.target.value } })}
                      className="h-10 w-12 rounded-lg border border-line bg-white p-1"
                    />
                    <input
                      value={config.brand.primaryColor}
                      onChange={(e) => setConfig({ ...config, brand: { ...config.brand, primaryColor: e.target.value } })}
                      className="h-10 flex-1 rounded-xl border border-line bg-white px-3 font-mono text-xs"
                    />
                  </div>
                </label>
                <label className="block text-xs font-bold text-ink">
                  Accent / CTA Color
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="color"
                      value={config.brand.accentColor}
                      onChange={(e) => setConfig({ ...config, brand: { ...config.brand, accentColor: e.target.value } })}
                      className="h-10 w-12 rounded-lg border border-line bg-white p-1"
                    />
                    <input
                      value={config.brand.accentColor}
                      onChange={(e) => setConfig({ ...config, brand: { ...config.brand, accentColor: e.target.value } })}
                      className="h-10 flex-1 rounded-xl border border-line bg-white px-3 font-mono text-xs"
                    />
                  </div>
                </label>
                <label className="block text-xs font-bold text-ink">
                  Page Background Color
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="color"
                      value={config.brand.backgroundColor}
                      onChange={(e) => setConfig({ ...config, brand: { ...config.brand, backgroundColor: e.target.value } })}
                      className="h-10 w-12 rounded-lg border border-line bg-white p-1"
                    />
                    <input
                      value={config.brand.backgroundColor}
                      onChange={(e) => setConfig({ ...config, brand: { ...config.brand, backgroundColor: e.target.value } })}
                      className="h-10 flex-1 rounded-xl border border-line bg-white px-3 font-mono text-xs"
                    />
                  </div>
                </label>
                <label className="block text-xs font-bold text-ink">
                  Card Surface Color
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="color"
                      value={config.brand.surfaceColor}
                      onChange={(e) => setConfig({ ...config, brand: { ...config.brand, surfaceColor: e.target.value } })}
                      className="h-10 w-12 rounded-lg border border-line bg-white p-1"
                    />
                    <input
                      value={config.brand.surfaceColor}
                      onChange={(e) => setConfig({ ...config, brand: { ...config.brand, surfaceColor: e.target.value } })}
                      className="h-10 flex-1 rounded-xl border border-line bg-white px-3 font-mono text-xs"
                    />
                  </div>
                </label>
                <label className="block text-xs font-bold text-ink">
                  Text / Ink Color
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="color"
                      value={config.brand.textColor}
                      onChange={(e) => setConfig({ ...config, brand: { ...config.brand, textColor: e.target.value } })}
                      className="h-10 w-12 rounded-lg border border-line bg-white p-1"
                    />
                    <input
                      value={config.brand.textColor}
                      onChange={(e) => setConfig({ ...config, brand: { ...config.brand, textColor: e.target.value } })}
                      className="h-10 flex-1 rounded-xl border border-line bg-white px-3 font-mono text-xs"
                    />
                  </div>
                </label>
              </div>
              <AssetPickerField
                label="Brand Logo (Header & Footer)"
                category="brand"
                value={config.brand.logoUrl}
                onChange={(url) => setConfig({ ...config, brand: { ...config.brand, logoUrl: url } })}
              />
              <AssetPickerField
                label="Favicon Icon"
                category="brand"
                value={config.brand.faviconUrl}
                onChange={(url) => setConfig({ ...config, brand: { ...config.brand, faviconUrl: url } })}
              />
              <AssetPickerField
                label="Hero Banner Image"
                category="banner"
                value={config.brand.heroImageUrl}
                onChange={(url) => setConfig({ ...config, brand: { ...config.brand, heroImageUrl: url } })}
              />
              <label className="block text-xs font-bold text-ink">
                Footer Description
                <textarea
                  value={config.brand.footerTagline}
                  onChange={(e) => setConfig({ ...config, brand: { ...config.brand, footerTagline: e.target.value } })}
                  rows={2}
                  className="mt-1 w-full rounded-xl border border-line bg-white p-3 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-ink">
                Copyright Text
                <input
                  value={config.brand.copyrightText}
                  onChange={(e) => setConfig({ ...config, brand: { ...config.brand, copyrightText: e.target.value } })}
                  className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2 border-t border-line pt-3">
                <label className="block text-xs font-bold text-ink">
                  Storefront Greeting
                  <input
                    value={config.brand.greetingText}
                    onChange={(e) => setConfig({ ...config, brand: { ...config.brand, greetingText: e.target.value } })}
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Search Bar Placeholder
                  <input
                    value={config.brand.searchPlaceholder}
                    onChange={(e) => setConfig({ ...config, brand: { ...config.brand, searchPlaceholder: e.target.value } })}
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Popular Grid Heading
                  <input
                    value={config.brand.popularTitle}
                    onChange={(e) => setConfig({ ...config, brand: { ...config.brand, popularTitle: e.target.value } })}
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Best Selling Heading
                  <input
                    value={config.brand.bestSellingTitle}
                    onChange={(e) => setConfig({ ...config, brand: { ...config.brand, bestSellingTitle: e.target.value } })}
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
              </div>
            </CardBody>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader title="Top Announcement Bar" description="Promo banner pinned above the header" />
              <CardBody className="space-y-3">
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input
                    type="checkbox"
                    checked={config.announcementBar.enabled}
                    onChange={(e) => setConfig({ ...config, announcementBar: { ...config.announcementBar, enabled: e.target.checked } })}
                    className="size-4 accent-brand-700"
                  />
                  Show Announcement Bar
                </label>
                <input
                  value={config.announcementBar.text}
                  onChange={(e) => setConfig({ ...config, announcementBar: { ...config.announcementBar, text: e.target.value } })}
                  placeholder="Announcement text"
                  className="h-10 w-full rounded-xl border border-line bg-white px-3 text-sm"
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    value={config.announcementBar.ctaLabel}
                    onChange={(e) => setConfig({ ...config, announcementBar: { ...config.announcementBar, ctaLabel: e.target.value } })}
                    placeholder="Button label (e.g. View Passes)"
                    className="h-10 rounded-xl border border-line bg-white px-3 text-sm"
                  />
                  <input
                    value={config.announcementBar.ctaHref}
                    onChange={(e) => setConfig({ ...config, announcementBar: { ...config.announcementBar, ctaHref: e.target.value } })}
                    placeholder="Link (e.g. /offers)"
                    className="h-10 rounded-xl border border-line bg-white px-3 text-sm"
                  />
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Contact, WhatsApp & Social Links" description="Used in footer, catering CTA, and Google Review prompts" />
              <CardBody className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-ink">
                  Phone
                  <input
                    value={config.contact.phone}
                    onChange={(e) => setConfig({ ...config, contact: { ...config.contact, phone: e.target.value } })}
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  WhatsApp Number (with country code)
                  <input
                    value={config.contact.whatsappNumber}
                    onChange={(e) => setConfig({ ...config, contact: { ...config.contact, whatsappNumber: e.target.value } })}
                    placeholder="e.g. 919876543210"
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Instagram Handle
                  <input
                    value={config.contact.instagramHandle}
                    onChange={(e) => setConfig({ ...config, contact: { ...config.contact, instagramHandle: e.target.value } })}
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Instagram URL
                  <input
                    value={config.contact.instagramUrl}
                    onChange={(e) => setConfig({ ...config, contact: { ...config.contact, instagramUrl: e.target.value } })}
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Contact Email
                  <input
                    value={config.contact.email}
                    onChange={(e) => setConfig({ ...config, contact: { ...config.contact, email: e.target.value } })}
                    placeholder="orders@ashandflames.in"
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Operating Hours
                  <input
                    value={config.contact.operatingHours}
                    onChange={(e) => setConfig({ ...config, contact: { ...config.contact, operatingHours: e.target.value } })}
                    placeholder="e.g. Daily 5:00 PM – 11:30 PM"
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink sm:col-span-2">
                  Business Address
                  <input
                    value={config.contact.address}
                    onChange={(e) => setConfig({ ...config, contact: { ...config.contact, address: e.target.value } })}
                    placeholder="Full street address or landmark"
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Facebook URL
                  <input
                    value={config.contact.facebookUrl}
                    onChange={(e) => setConfig({ ...config, contact: { ...config.contact, facebookUrl: e.target.value } })}
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  YouTube URL
                  <input
                    value={config.contact.youtubeUrl}
                    onChange={(e) => setConfig({ ...config, contact: { ...config.contact, youtubeUrl: e.target.value } })}
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink sm:col-span-2">
                  Google Review URL (shown after 4★/5★ feedback)
                  <input
                    value={config.contact.googleReviewUrl}
                    onChange={(e) => setConfig({ ...config, contact: { ...config.contact, googleReviewUrl: e.target.value } })}
                    placeholder="https://g.page/r/..."
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink sm:col-span-2">
                  Google Maps URL
                  <input
                    value={config.contact.googleMapsUrl}
                    onChange={(e) => setConfig({ ...config, contact: { ...config.contact, googleMapsUrl: e.target.value } })}
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
              </CardBody>
            </Card>
          </div>

          {/* Header Navigation Editor */}
          <Card className="lg:col-span-2">
            <CardHeader
              title="Header Navigation Links"
              description="Add, rename, reorder, or hide links in the top navigation bar"
              actions={
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setConfig({
                      ...config,
                      navigation: [...config.navigation, { id: `nav-${Date.now()}`, label: "New Link", href: "/onlineorders/order", enabled: true }],
                    })
                  }
                >
                  <Plus className="mr-1 size-3.5" /> Add Nav Link
                </Button>
              }
            />
            <CardBody className="space-y-2">
              {config.navigation.map((nav, i) => (
                <div key={nav.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-canvas/50 p-2.5">
                  <input
                    value={nav.label}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        navigation: config.navigation.map((n) => (n.id === nav.id ? { ...n, label: e.target.value } : n)),
                      })
                    }
                    className="h-9 flex-1 min-w-[140px] rounded-lg border border-line bg-white px-2.5 text-sm font-semibold"
                  />
                  <input
                    value={nav.href}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        navigation: config.navigation.map((n) => (n.id === nav.id ? { ...n, href: e.target.value } : n)),
                      })
                    }
                    className="h-9 flex-1 min-w-[140px] rounded-lg border border-line bg-white px-2.5 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setConfig({
                        ...config,
                        navigation: config.navigation.map((n) => (n.id === nav.id ? { ...n, enabled: !n.enabled } : n)),
                      })
                    }
                    className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-bold"
                  >
                    {nav.enabled ? "Visible" : "Hidden"}
                  </button>
                  <button
                    type="button"
                    disabled={i === 0}
                    onClick={() => {
                      const next = [...config.navigation];
                      [next[i], next[i - 1]] = [next[i - 1], next[i]];
                      setConfig({ ...config, navigation: next });
                    }}
                    className="rounded-lg border border-line bg-white p-1.5 disabled:opacity-30"
                  >
                    <ArrowUp className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={i === config.navigation.length - 1}
                    onClick={() => {
                      const next = [...config.navigation];
                      [next[i], next[i + 1]] = [next[i + 1], next[i]];
                      setConfig({ ...config, navigation: next });
                    }}
                    className="rounded-lg border border-line bg-white p-1.5 disabled:opacity-30"
                  >
                    <ArrowDown className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfig({ ...config, navigation: config.navigation.filter((n) => n.id !== nav.id) })}
                    className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))}
            </CardBody>
          </Card>
        </div>
      ) : null}

      {/* TAB: HERO SLIDERS */}
      {tab === "sliders" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface p-4">
            <div>
              <p className="text-sm font-bold text-ink">Hero Banner Slides ({config.heroSlides.length})</p>
              <p className="text-xs text-muted">Auto-rotating carousel on /onlineorders with clickable banner &amp; button links</p>
            </div>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                const newSlide: HeroSlide = {
                  id: `slide-${crypto.randomUUID().slice(0, 8)}`,
                  enabled: true,
                  eyebrow: "NEW SPECIAL",
                  title: "Freshly Made For You",
                  subtitle: "Order online and skip the wait.",
                  ctaLabel: "Order Now",
                  ctaHref: "/onlineorders/order",
                  bannerHref: "/onlineorders/order",
                  imageUrl: "",
                  mobileImageUrl: "",
                  bgColor: config.brand.primaryColor,
                  startsAt: "",
                  endsAt: "",
                };
                setConfig({ ...config, heroSlides: [...config.heroSlides, newSlide] });
              }}
            >
              <Plus className="mr-1 size-3.5" /> Add Slide
            </Button>
          </div>

          {config.heroSlides.map((sl, idx) => (
            <Card key={sl.id}>
              <CardHeader
                title={`Slide ${idx + 1}: ${sl.title || "(Untitled)"}`}
                actions={
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setConfig({
                          ...config,
                          heroSlides: config.heroSlides.map((x) => (x.id === sl.id ? { ...x, enabled: !x.enabled } : x)),
                        })
                      }
                      className="rounded-lg border border-line px-2.5 py-1 text-xs font-bold"
                    >
                      {sl.enabled ? "Live" : "Hidden"}
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => {
                        const next = [...config.heroSlides];
                        [next[idx], next[idx - 1]] = [next[idx - 1], next[idx]];
                        setConfig({ ...config, heroSlides: next });
                      }}
                      className="rounded-lg border border-line p-1.5 disabled:opacity-30"
                    >
                      <ArrowUp className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === config.heroSlides.length - 1}
                      onClick={() => {
                        const next = [...config.heroSlides];
                        [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                        setConfig({ ...config, heroSlides: next });
                      }}
                      className="rounded-lg border border-line p-1.5 disabled:opacity-30"
                    >
                      <ArrowDown className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfig({ ...config, heroSlides: config.heroSlides.filter((x) => x.id !== sl.id) })}
                      className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                }
              />
              <CardBody className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-ink">
                  Eyebrow Badge
                  <input
                    value={sl.eyebrow}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        heroSlides: config.heroSlides.map((x) => (x.id === sl.id ? { ...x, eyebrow: e.target.value } : x)),
                      })
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Headline
                  <input
                    value={sl.title}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        heroSlides: config.heroSlides.map((x) => (x.id === sl.id ? { ...x, title: e.target.value } : x)),
                      })
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink sm:col-span-2">
                  Subtitle
                  <input
                    value={sl.subtitle}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        heroSlides: config.heroSlides.map((x) => (x.id === sl.id ? { ...x, subtitle: e.target.value } : x)),
                      })
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Button Label
                  <input
                    value={sl.ctaLabel}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        heroSlides: config.heroSlides.map((x) => (x.id === sl.id ? { ...x, ctaLabel: e.target.value } : x)),
                      })
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Button Link
                  <input
                    value={sl.ctaHref}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        heroSlides: config.heroSlides.map((x) => (x.id === sl.id ? { ...x, ctaHref: e.target.value } : x)),
                      })
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 font-mono text-xs font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Banner Click Link (clicking banner/image)
                  <input
                    value={sl.bannerHref}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        heroSlides: config.heroSlides.map((x) => (x.id === sl.id ? { ...x, bannerHref: e.target.value } : x)),
                      })
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 font-mono text-xs font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Slide Background Color
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="color"
                      value={sl.bgColor}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          heroSlides: config.heroSlides.map((x) => (x.id === sl.id ? { ...x, bgColor: e.target.value } : x)),
                        })
                      }
                      className="h-9 w-12 rounded-lg border border-line bg-white p-1"
                    />
                    <input
                      value={sl.bgColor}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          heroSlides: config.heroSlides.map((x) => (x.id === sl.id ? { ...x, bgColor: e.target.value } : x)),
                        })
                      }
                      className="h-9 flex-1 rounded-xl border border-line bg-white px-3 font-mono text-xs"
                    />
                  </div>
                </label>
                <div className="sm:col-span-2">
                  <AssetPickerField
                    label="Desktop Banner Image"
                    category="banner"
                    value={sl.imageUrl}
                    onChange={(url) =>
                      setConfig({
                        ...config,
                        heroSlides: config.heroSlides.map((x) => (x.id === sl.id ? { ...x, imageUrl: url } : x)),
                      })
                    }
                  />
                </div>
                <div className="sm:col-span-2">
                  <AssetPickerField
                    label="Mobile Banner Image (optional)"
                    category="banner"
                    value={sl.mobileImageUrl}
                    onChange={(url) =>
                      setConfig({
                        ...config,
                        heroSlides: config.heroSlides.map((x) => (x.id === sl.id ? { ...x, mobileImageUrl: url } : x)),
                      })
                    }
                  />
                </div>
                <label className="block text-xs font-bold text-ink">
                  Schedule Start (optional)
                  <input
                    type="datetime-local"
                    value={sl.startsAt}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        heroSlides: config.heroSlides.map((x) => (x.id === sl.id ? { ...x, startsAt: e.target.value } : x)),
                      })
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Schedule End (optional)
                  <input
                    type="datetime-local"
                    value={sl.endsAt}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        heroSlides: config.heroSlides.map((x) => (x.id === sl.id ? { ...x, endsAt: e.target.value } : x)),
                      })
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
                  />
                </label>
              </CardBody>
            </Card>
          ))}
        </div>
      ) : null}

      {/* TAB: ASSET LIBRARY */}
      {tab === "assets" ? (
        <Card>
          <CardHeader
            title="Central Asset Library"
            description="Upload, preview, replace, and manage images for products, categories, banners, and brand logos."
          />
          <CardBody>
            <AssetManagerPanel />
          </CardBody>
        </Card>
      ) : null}

      {/* TAB: MENU VISIBILITY */}
      {tab === "menu" ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-sm font-bold text-ink">Website Menu Visibility</p>
            <p className="text-xs text-muted">
              Choose which categories and menu items are live on your customer website (/onlineorders). Click Save &amp; Publish after toggling.
            </p>
          </div>
          {menuCategories.map((cat) => {
            const catHidden = config.menuVisibility.hiddenCategoryIds.includes(cat.id);
            return (
              <Card key={cat.id}>
                <CardHeader
                  title={cat.name}
                  description={`${cat.products.length} items`}
                  actions={
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setConfig({
                            ...config,
                            menuVisibility: {
                              ...config.menuVisibility,
                              hiddenCategoryIds: catHidden
                                ? config.menuVisibility.hiddenCategoryIds.filter((id) => id !== cat.id)
                                : [...config.menuVisibility.hiddenCategoryIds, cat.id],
                            },
                          })
                        }
                        className={
                          catHidden
                            ? "rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900"
                            : "rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900"
                        }
                      >
                        {catHidden ? "Category: Hidden" : "Category: Live"}
                      </button>
                    </div>
                  }
                />
                <CardBody className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {cat.products.map((prod) => {
                    const prodHidden = config.menuVisibility.hiddenProductIds.includes(prod.id);
                    return (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() =>
                          setConfig({
                            ...config,
                            menuVisibility: {
                              ...config.menuVisibility,
                              hiddenProductIds: prodHidden
                                ? config.menuVisibility.hiddenProductIds.filter((id) => id !== prod.id)
                                : [...config.menuVisibility.hiddenProductIds, prod.id],
                            },
                          })
                        }
                        className={
                          prodHidden
                            ? "flex items-center justify-between rounded-xl border border-line bg-canvas/60 px-3 py-2 text-left text-xs opacity-60"
                            : "flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/40 px-3 py-2 text-left text-xs"
                        }
                      >
                        <span className="truncate font-semibold text-ink">
                          {prod.displayName}
                          {!prod.available ? <span className="ml-1 text-[10px] text-amber-700">(POS Off)</span> : null}
                        </span>
                        <Badge tone={prodHidden ? "neutral" : "green"}>{prodHidden ? "Unlive" : "Live"}</Badge>
                      </button>
                    );
                  })}
                </CardBody>
              </Card>
            );
          })}
          {menuCategories.length === 0 ? (
            <Card>
              <CardBody className="py-8 text-center text-sm text-muted">
                No menu items found yet. Add products in Menu &amp; Products first.
              </CardBody>
            </Card>
          ) : null}
        </div>
      ) : null}

      {/* TAB 2: HOME PAGE SECTIONS */}
      {tab === "home" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface p-4">
            <p className="text-sm font-bold text-ink">Home Page Sections ({config.homeSections.length})</p>
            <div className="flex flex-wrap gap-1.5">
              {SECTION_TYPES.map((st) => (
                <button
                  key={st.value}
                  type="button"
                  onClick={() => addHomeSection(st.value)}
                  className="inline-flex items-center gap-1 rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs font-semibold hover:bg-brand-50"
                >
                  <Plus className="size-3" /> {st.label}
                </button>
              ))}
            </div>
          </div>

          {config.homeSections.map((sec, idx) => {
            const expanded = expandedSectionId === sec.id;
            return (
              <Card key={sec.id}>
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <button
                    type="button"
                    onClick={() => setExpandedSectionId(expanded ? null : sec.id)}
                    className="flex items-center gap-3 text-left"
                  >
                    <Badge tone={sec.enabled ? "green" : "neutral"}>{sec.type}</Badge>
                    <span className="font-display text-base font-bold text-ink">{sec.title || "(Untitled Section)"}</span>
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateHomeSection(sec.id, { enabled: !sec.enabled })}
                      className="rounded-lg border border-line px-2.5 py-1 text-xs font-bold"
                    >
                      {sec.enabled ? <Eye className="inline size-3.5 mr-1" /> : <EyeOff className="inline size-3.5 mr-1" />}
                      {sec.enabled ? "Visible" : "Hidden"}
                    </button>
                    <button type="button" disabled={idx === 0} onClick={() => moveHomeSection(idx, -1)} className="rounded-lg border border-line p-1.5 disabled:opacity-30">
                      <ArrowUp className="size-3.5" />
                    </button>
                    <button type="button" disabled={idx === config.homeSections.length - 1} onClick={() => moveHomeSection(idx, 1)} className="rounded-lg border border-line p-1.5 disabled:opacity-30">
                      <ArrowDown className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfig({ ...config, homeSections: config.homeSections.filter((s) => s.id !== sec.id) })}
                      className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>

                {expanded ? (
                  <CardBody className="space-y-4 border-t border-line">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block text-xs font-bold text-ink">
                        Eyebrow / Badge
                        <input
                          value={sec.eyebrow}
                          onChange={(e) => updateHomeSection(sec.id, { eyebrow: e.target.value })}
                          className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                        />
                      </label>
                      <label className="block text-xs font-bold text-ink">
                        Section Title
                        <input
                          value={sec.title}
                          onChange={(e) => updateHomeSection(sec.id, { title: e.target.value })}
                          className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                        />
                      </label>
                      <label className="block text-xs font-bold text-ink sm:col-span-2">
                        Subtitle
                        <input
                          value={sec.subtitle}
                          onChange={(e) => updateHomeSection(sec.id, { subtitle: e.target.value })}
                          className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                        />
                      </label>
                      <label className="block text-xs font-bold text-ink sm:col-span-2">
                        Body Text (for Rich Text / Story blocks)
                        <textarea
                          value={sec.body}
                          onChange={(e) => updateHomeSection(sec.id, { body: e.target.value })}
                          rows={3}
                          className="mt-1 w-full rounded-xl border border-line bg-white p-3 text-sm font-normal"
                        />
                      </label>
                      <label className="block text-xs font-bold text-ink">
                        Primary Button Label
                        <input
                          value={sec.ctaLabel}
                          onChange={(e) => updateHomeSection(sec.id, { ctaLabel: e.target.value })}
                          className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                        />
                      </label>
                      <label className="block text-xs font-bold text-ink">
                        Primary Button Link
                        <input
                          value={sec.ctaHref}
                          onChange={(e) => updateHomeSection(sec.id, { ctaHref: e.target.value })}
                          className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 font-mono text-xs font-normal"
                        />
                      </label>
                      <label className="block text-xs font-bold text-ink">
                        Secondary Button Label
                        <input
                          value={sec.secondaryCtaLabel}
                          onChange={(e) => updateHomeSection(sec.id, { secondaryCtaLabel: e.target.value })}
                          className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                        />
                      </label>
                      <label className="block text-xs font-bold text-ink">
                        Image URL (optional)
                        <input
                          value={sec.imageUrl}
                          onChange={(e) => updateHomeSection(sec.id, { imageUrl: e.target.value })}
                          className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                        />
                      </label>
                    </div>

                    {/* Section Items (Stats, FAQs, Testimonials, Why-Us Cards) */}
                    <div className="space-y-2 border-t border-line pt-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-muted">Section Cards / Items ({sec.items.length})</span>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            updateHomeSection(sec.id, {
                              items: [...sec.items, { id: `item-${Date.now()}`, title: "New Item", description: "", badge: "", icon: "sparkles", imageUrl: "" }],
                            })
                          }
                        >
                          <Plus className="mr-1 size-3" /> Add Item
                        </Button>
                      </div>
                      {sec.items.map((item) => (
                        <div key={item.id} className="grid gap-2 rounded-xl border border-line bg-canvas/50 p-3 sm:grid-cols-12">
                          <input
                            value={item.title}
                            onChange={(e) =>
                              updateHomeSection(sec.id, {
                                items: sec.items.map((it) => (it.id === item.id ? { ...it, title: e.target.value } : it)),
                              })
                            }
                            placeholder="Title"
                            className="h-9 rounded-lg border border-line bg-white px-2.5 text-xs font-bold sm:col-span-4"
                          />
                          <input
                            value={item.badge}
                            onChange={(e) =>
                              updateHomeSection(sec.id, {
                                items: sec.items.map((it) => (it.id === item.id ? { ...it, badge: e.target.value } : it)),
                              })
                            }
                            placeholder="Badge"
                            className="h-9 rounded-lg border border-line bg-white px-2.5 text-xs sm:col-span-2"
                          />
                          <input
                            value={item.description}
                            onChange={(e) =>
                              updateHomeSection(sec.id, {
                                items: sec.items.map((it) => (it.id === item.id ? { ...it, description: e.target.value } : it)),
                              })
                            }
                            placeholder="Description"
                            className="h-9 rounded-lg border border-line bg-white px-2.5 text-xs sm:col-span-5"
                          />
                          <button
                            type="button"
                            onClick={() => updateHomeSection(sec.id, { items: sec.items.filter((it) => it.id !== item.id) })}
                            className="grid h-9 place-items-center rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 sm:col-span-1"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </CardBody>
                ) : null}
              </Card>
            );
          })}
        </div>
      ) : null}

      {/* TAB 3: BUILT-IN PAGES */}
      {tab === "pages" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Order Page (/order)" description="Checkout features, upsells, coupons & loyalty redemption" />
            <CardBody className="space-y-3">
              <label className="block text-xs font-bold text-ink">
                Page Title
                <input
                  value={config.pages.order.title}
                  onChange={(e) => setConfig({ ...config, pages: { ...config.pages, order: { ...config.pages.order, title: e.target.value } } })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-ink">
                Subtitle
                <input
                  value={config.pages.order.subtitle}
                  onChange={(e) => setConfig({ ...config, pages: { ...config.pages, order: { ...config.pages.order, subtitle: e.target.value } } })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                />
              </label>
              <div className="grid gap-2 sm:grid-cols-2 pt-1">
                {[
                  { key: "enabled", label: "Enable Online Ordering" },
                  { key: "showCouponBox", label: "Show Promo Code Box" },
                  { key: "showComboUpsells", label: "Show 1-Tap Combo Upsells" },
                  { key: "showLoyaltyRedemption", label: "Show Loyalty Redemption" },
                  { key: "showNutritionBadges", label: "Show Protein/Calorie Badges" },
                ].map((f) => (
                  <label key={f.key} className="flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={Boolean(config.pages.order[f.key as keyof typeof config.pages.order])}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          pages: { ...config.pages, order: { ...config.pages.order, [f.key]: e.target.checked } },
                        })
                      }
                      className="size-4 accent-brand-700"
                    />
                    {f.label}
                  </label>
                ))}
              </div>
              <label className="block text-xs font-bold text-ink">
                Deal Nudge Threshold (₹)
                <input
                  type="number"
                  value={Math.round(config.pages.order.dealNudgeThresholdPaise / 100)}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      pages: {
                        ...config.pages,
                        order: { ...config.pages.order, dealNudgeThresholdPaise: Math.max(0, Number(e.target.value) || 0) * 100 },
                      },
                    })
                  }
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-ink">
                Deal Nudge Text
                <input
                  value={config.pages.order.dealNudgeText}
                  onChange={(e) => setConfig({ ...config, pages: { ...config.pages, order: { ...config.pages.order, dealNudgeText: e.target.value } } })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                />
              </label>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Find Us & Catering Page (/find-us)" description="Truck pitches, events & catering copy" />
            <CardBody className="space-y-3">
              <label className="block text-xs font-bold text-ink">
                Page Title
                <input
                  value={config.pages.locations.title}
                  onChange={(e) => setConfig({ ...config, pages: { ...config.pages, locations: { ...config.pages.locations, title: e.target.value } } })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-ink">
                Subtitle
                <input
                  value={config.pages.locations.subtitle}
                  onChange={(e) => setConfig({ ...config, pages: { ...config.pages, locations: { ...config.pages.locations, subtitle: e.target.value } } })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-ink">
                Catering Headline
                <input
                  value={config.pages.locations.cateringTitle}
                  onChange={(e) => setConfig({ ...config, pages: { ...config.pages, locations: { ...config.pages.locations, cateringTitle: e.target.value } } })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-ink">
                Catering Description
                <textarea
                  value={config.pages.locations.cateringBody}
                  onChange={(e) => setConfig({ ...config, pages: { ...config.pages, locations: { ...config.pages.locations, cateringBody: e.target.value } } })}
                  rows={2}
                  className="mt-1 w-full rounded-xl border border-line bg-white p-2.5 text-sm font-normal"
                />
              </label>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Offers & Referrals Page (/offers)" description="Coupons, Meal Passes & Referral bonus points" />
            <CardBody className="space-y-3">
              <label className="block text-xs font-bold text-ink">
                Page Title
                <input
                  value={config.pages.offers.title}
                  onChange={(e) => setConfig({ ...config, pages: { ...config.pages, offers: { ...config.pages.offers, title: e.target.value } } })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-ink">
                Referral Bonus Points (given to both referrer & friend)
                <input
                  type="number"
                  value={config.pages.offers.referralBonusPoints}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      pages: { ...config.pages, offers: { ...config.pages.offers, referralBonusPoints: Math.max(0, Number(e.target.value) || 0) } },
                    })
                  }
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-ink">
                Referral Headline
                <input
                  value={config.pages.offers.referralTitle}
                  onChange={(e) => setConfig({ ...config, pages: { ...config.pages, offers: { ...config.pages.offers, referralTitle: e.target.value } } })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                />
              </label>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Rewards & Punch Card Page (/rewards)" description="Stamp card target & reward text" />
            <CardBody className="space-y-3">
              <label className="block text-xs font-bold text-ink">
                Page Title
                <input
                  value={config.pages.rewards.title}
                  onChange={(e) => setConfig({ ...config, pages: { ...config.pages, rewards: { ...config.pages.rewards, title: e.target.value } } })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-ink">
                Punch Card Target (Orders to complete 1 card)
                <input
                  type="number"
                  min={2}
                  max={20}
                  value={config.pages.rewards.punchCardTarget}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      pages: { ...config.pages, rewards: { ...config.pages.rewards, punchCardTarget: Math.min(20, Math.max(2, Number(e.target.value) || 5)) } },
                    })
                  }
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-ink">
                Punch Card Reward Text
                <input
                  value={config.pages.rewards.punchCardRewardText}
                  onChange={(e) => setConfig({ ...config, pages: { ...config.pages, rewards: { ...config.pages.rewards, punchCardRewardText: e.target.value } } })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                />
              </label>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {/* TAB 4: CUSTOM PAGES (/p/[slug]) */}
      {tab === "custom" ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-4">
            <CardHeader
              title="Custom Pages"
              description="Create /p/slug pages"
              actions={
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const id = `page-${Date.now()}`;
                    const newPage: CustomWebsitePage = {
                      id,
                      slug: `page-${config.customPages.length + 1}`,
                      title: "New Custom Page",
                      seoDescription: "",
                      isPublished: true,
                      showInNav: true,
                      sections: [
                        {
                          id: `sec-${Date.now()}`,
                          type: "rich_text",
                          enabled: true,
                          eyebrow: "Featured",
                          title: "Page Headline",
                          subtitle: "Short intro subtitle",
                          body: "Write your page content here.",
                          ctaLabel: "Order Now",
                          ctaHref: "/onlineorders/order",
                          secondaryCtaLabel: "",
                          secondaryCtaHref: "",
                          imageUrl: "",
                          bgColor: "",
                          items: [],
                        },
                      ],
                    };
                    setConfig({ ...config, customPages: [...config.customPages, newPage] });
                    setSelectedCustomPageId(id);
                  }}
                >
                  <Plus className="mr-1 size-3.5" /> New Page
                </Button>
              }
            />
            <CardBody className="space-y-2">
              {config.customPages.map((cp) => (
                <div
                  key={cp.id}
                  className={`flex items-center justify-between rounded-xl border p-3 ${
                    selectedCustomPageId === cp.id ? "border-brand-600 bg-brand-50" : "border-line bg-surface"
                  }`}
                >
                  <button type="button" onClick={() => setSelectedCustomPageId(cp.id)} className="min-w-0 flex-1 text-left">
                    <p className="truncate text-sm font-bold text-ink">{cp.title}</p>
                    <p className="font-mono text-[11px] text-muted">/onlineorders/p/{cp.slug}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfig({ ...config, customPages: config.customPages.filter((x) => x.id !== cp.id) })}
                    className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))}
              {config.customPages.length === 0 ? <p className="text-xs text-muted">No custom pages yet.</p> : null}
            </CardBody>
          </Card>

          <Card className="lg:col-span-8">
            {activeCustomPage ? (
              <>
                <CardHeader
                  title={`Editing: ${activeCustomPage.title}`}
                  description={`/onlineorders/p/${activeCustomPage.slug}`}
                  actions={
                    <a href={`/onlineorders/p/${activeCustomPage.slug}`} target="_blank" rel="noreferrer" className="text-xs font-bold text-brand-700 hover:underline">
                      Open Page ↗
                    </a>
                  }
                />
                <CardBody className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-bold text-ink">
                      Page Title
                      <input
                        value={activeCustomPage.title}
                        onChange={(e) => updateCustomPage(activeCustomPage.id, { title: e.target.value })}
                        className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                      />
                    </label>
                    <label className="block text-xs font-bold text-ink">
                      URL Slug (lowercase, hyphens)
                      <input
                        value={activeCustomPage.slug}
                        onChange={(e) => updateCustomPage(activeCustomPage.id, { slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })}
                        className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 font-mono text-xs font-normal"
                      />
                    </label>
                    <label className="block text-xs font-bold text-ink sm:col-span-2">
                      SEO Description
                      <input
                        value={activeCustomPage.seoDescription}
                        onChange={(e) => updateCustomPage(activeCustomPage.id, { seoDescription: e.target.value })}
                        className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                      />
                    </label>
                  </div>
                  <div className="flex gap-4">
                    <label className="flex items-center gap-2 text-xs font-semibold">
                      <input
                        type="checkbox"
                        checked={activeCustomPage.isPublished}
                        onChange={(e) => updateCustomPage(activeCustomPage.id, { isPublished: e.target.checked })}
                        className="size-4 accent-brand-700"
                      />
                      Published
                    </label>
                    <label className="flex items-center gap-2 text-xs font-semibold">
                      <input
                        type="checkbox"
                        checked={activeCustomPage.showInNav}
                        onChange={(e) => updateCustomPage(activeCustomPage.id, { showInNav: e.target.checked })}
                        className="size-4 accent-brand-700"
                      />
                      Show in Top Navigation
                    </label>
                  </div>

                  <div className="space-y-3 border-t border-line pt-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-muted">Page Sections</span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          updateCustomPage(activeCustomPage.id, {
                            sections: [
                              ...activeCustomPage.sections,
                              {
                                id: `csec-${Date.now()}`,
                                type: "rich_text",
                                enabled: true,
                                eyebrow: "",
                                title: "New Section",
                                subtitle: "",
                                body: "",
                                ctaLabel: "",
                                ctaHref: "/onlineorders/order",
                                secondaryCtaLabel: "",
                                secondaryCtaHref: "",
                                imageUrl: "",
                                bgColor: "",
                                items: [],
                              },
                            ],
                          })
                        }
                      >
                        <Plus className="mr-1 size-3" /> Add Section
                      </Button>
                    </div>
                    {activeCustomPage.sections.map((cs) => (
                      <div key={cs.id} className="space-y-2 rounded-xl border border-line bg-canvas/50 p-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-brand-800">{cs.type}</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateCustomPage(activeCustomPage.id, {
                                sections: activeCustomPage.sections.filter((x) => x.id !== cs.id),
                              })
                            }
                            className="text-red-600 hover:underline text-xs"
                          >
                            Remove
                          </button>
                        </div>
                        <input
                          value={cs.title}
                          onChange={(e) =>
                            updateCustomPage(activeCustomPage.id, {
                              sections: activeCustomPage.sections.map((x) => (x.id === cs.id ? { ...x, title: e.target.value } : x)),
                            })
                          }
                          placeholder="Section Title"
                          className="h-9 w-full rounded-lg border border-line bg-white px-2.5 text-sm font-semibold"
                        />
                        <textarea
                          value={cs.body}
                          onChange={(e) =>
                            updateCustomPage(activeCustomPage.id, {
                              sections: activeCustomPage.sections.map((x) => (x.id === cs.id ? { ...x, body: e.target.value } : x)),
                            })
                          }
                          rows={3}
                          placeholder="Section content..."
                          className="w-full rounded-lg border border-line bg-white p-2.5 text-sm"
                        />
                      </div>
                    ))}
                  </div>
                </CardBody>
              </>
            ) : (
              <CardBody className="py-12 text-center text-sm text-muted">Select or create a custom page on the left.</CardBody>
            )}
          </Card>
        </div>
      ) : null}

      {/* TAB 5: MEAL PASSES */}
      {tab === "passes" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Create Meal Pass Plan" description="Prepaid bundles shown on /offers" />
            <CardBody className="space-y-3">
              <input
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="Plan Name (e.g. 5-Meal Protein Pass)"
                className="h-10 w-full rounded-xl border border-line bg-white px-3 text-sm"
              />
              <input
                value={planDesc}
                onChange={(e) => setPlanDesc(e.target.value)}
                placeholder="Description (optional)"
                className="h-10 w-full rounded-xl border border-line bg-white px-3 text-sm"
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-ink">
                  Meals Included
                  <input
                    type="number"
                    value={planMeals}
                    onChange={(e) => setPlanMeals(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Price (₹)
                  <input
                    type="number"
                    value={planPriceRs}
                    onChange={(e) => setPlanPriceRs(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <input
                  value={planSavings}
                  onChange={(e) => setPlanSavings(e.target.value)}
                  placeholder="Savings badge (e.g. Save ₹150)"
                  className="h-10 rounded-xl border border-line bg-white px-3 text-sm"
                />
                <input
                  value={planBadge}
                  onChange={(e) => setPlanBadge(e.target.value)}
                  placeholder="Tag (e.g. Best Value)"
                  className="h-10 rounded-xl border border-line bg-white px-3 text-sm"
                />
              </div>
              <Button
                variant="primary"
                disabled={savingPlan || !planName.trim()}
                onClick={() =>
                  runSavePlan({
                    name: planName.trim(),
                    description: planDesc.trim() || null,
                    mealsCount: Math.max(2, Number(planMeals) || 5),
                    pricePaise: Math.max(100, Math.round((Number(planPriceRs) || 500) * 100)),
                    savingsText: planSavings.trim() || null,
                    badgeText: planBadge.trim() || null,
                    isActive: true,
                    sortOrder: plans.length,
                  })
                }
              >
                <Sparkles className="mr-1.5 size-4" /> {savingPlan ? "Saving…" : "Add Meal Pass Plan"}
              </Button>

              <div className="mt-4 divide-y divide-line border-t border-line pt-3">
                {plans.map((p) => (
                  <div key={p.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <p className="font-bold text-ink">
                        {p.name} {!p.isActive ? <Badge tone="neutral">Archived</Badge> : null}
                      </p>
                      <p className="text-xs text-muted">
                        {p.mealsCount} meals · {fmt(p.pricePaise)}
                      </p>
                    </div>
                    {p.isActive ? (
                      <Button size="sm" variant="secondary" onClick={() => runDeletePlan({ id: p.id })}>
                        Archive
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Customer Meal Passes" description="Activate reserved passes & redeem meal punches" />
            <CardBody className="divide-y divide-line">
              {customerPasses.map((cp) => (
                <div key={cp.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div>
                    <p className="font-bold text-ink">
                      {cp.customerName || cp.customerPhone} · {cp.planName}
                    </p>
                    <p className="text-xs text-muted">
                      {cp.remainingMeals}/{cp.totalMeals} meals left ·{" "}
                      <span className="font-semibold capitalize">{cp.status.replace("_", " ")}</span>
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {cp.status === "pending_payment" ? (
                      <Button size="sm" variant="primary" onClick={() => runActivatePass({ id: cp.id })}>
                        <Check className="mr-1 size-3.5" /> Activate
                      </Button>
                    ) : null}
                    {cp.status === "active" && cp.remainingMeals > 0 ? (
                      <Button size="sm" variant="secondary" onClick={() => runRedeemPunch({ id: cp.id })}>
                        Redeem 1 Meal
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
              {customerPasses.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">No customer meal passes reserved yet.</p>
              ) : null}
            </CardBody>
          </Card>
        </div>
      ) : null}
      {/* TAB: CHECKOUT & PAYMENTS */}
      {tab === "checkout" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader
              title="Checkout Payment Methods & Form Fields"
              description="Enable or disable COD / Pay at Pickup, Direct UPI, Razorpay, and customer fields (click Save & Publish to apply)"
            />
            <CardBody className="space-y-4">
              <div className="space-y-2.5 rounded-xl border border-line bg-canvas/50 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">Payment Options on Website</p>
                <label className="flex items-center justify-between gap-2 text-sm font-semibold">
                  <span>Allow Cash / Pay at Pickup (COD)</span>
                  <input
                    type="checkbox"
                    checked={config.checkout.allowPayAtCounter}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        checkout: { ...config.checkout, allowPayAtCounter: e.target.checked },
                      })
                    }
                    className="size-4 accent-brand-700"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 text-sm font-semibold">
                  <span>Allow Direct UPI QR / App Pay</span>
                  <input
                    type="checkbox"
                    checked={config.checkout.allowDirectUpi}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        checkout: { ...config.checkout, allowDirectUpi: e.target.checked },
                      })
                    }
                    className="size-4 accent-brand-700"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 text-sm font-semibold">
                  <span>Allow Razorpay Online Gateway</span>
                  <input
                    type="checkbox"
                    checked={config.checkout.allowRazorpay}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        checkout: { ...config.checkout, allowRazorpay: e.target.checked },
                      })
                    }
                    className="size-4 accent-brand-700"
                  />
                </label>
                <label className="block pt-2 text-xs font-bold text-ink">
                  Default Selected Payment Method
                  <select
                    value={config.checkout.defaultPaymentMethod}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        checkout: { ...config.checkout, defaultPaymentMethod: e.target.value as "online" | "counter" },
                      })
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  >
                    <option value="online">Pay Online Now (Recommended)</option>
                    <option value="counter">Pay at Pickup / COD</option>
                  </select>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-ink">
                  Online Pay Label
                  <input
                    value={config.checkout.onlinePayLabel}
                    onChange={(e) =>
                      setConfig({ ...config, checkout: { ...config.checkout, onlinePayLabel: e.target.value } })
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  COD / Pickup Pay Label
                  <input
                    value={config.checkout.counterPayLabel}
                    onChange={(e) =>
                      setConfig({ ...config, checkout: { ...config.checkout, counterPayLabel: e.target.value } })
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
              </div>

              <div className="space-y-2 border-t border-line pt-3">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">Customer Fields at Checkout</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {[
                    { key: "requirePhone", label: "Require Mobile Number" },
                    { key: "collectEmail", label: "Show Email Address Field" },
                    { key: "collectBirthday", label: "Show Birthday Field" },
                    { key: "allowNotes", label: "Show Kitchen Notes" },
                    { key: "allowReferralCode", label: "Show Referral Code Box" },
                    { key: "allowCashOnDelivery", label: "Allow Cash on Delivery (COD)" },
                    { key: "enableScheduledOrders", label: "Allow Scheduled Orders" },
                    { key: "enableCutleryOption", label: "Show Cutlery / Eco Opt-in" },
                    { key: "enableCookingInstructions", label: "Show Cooking Instructions" },
                    { key: "enableTipping", label: "Show Kitchen Tip Options" },
                  ].map((f) => (
                    <label key={f.key} className="flex items-center gap-2 text-xs font-semibold">
                      <input
                        type="checkbox"
                        checked={Boolean(config.checkout[f.key as keyof typeof config.checkout])}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            checkout: { ...config.checkout, [f.key]: e.target.checked },
                          })
                        }
                        className="size-4 accent-brand-700"
                      />
                      {f.label}
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-3 border-t border-line pt-3">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">Fulfillment Modes &amp; Delivery Rules</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {[
                    { key: "enablePickup", label: "Self Pickup" },
                    { key: "enableHomeDelivery", label: "Home Delivery" },
                    { key: "enableDineIn", label: "Dine-In" },
                  ].map((m) => (
                    <label key={m.key} className="flex items-center gap-2 rounded-lg border border-line bg-canvas/40 px-3 py-2 text-xs font-semibold">
                      <input
                        type="checkbox"
                        checked={Boolean(config.checkout[m.key as keyof typeof config.checkout])}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            checkout: { ...config.checkout, [m.key]: e.target.checked },
                          })
                        }
                        className="size-4 accent-brand-700"
                      />
                      {m.label}
                    </label>
                  ))}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-bold text-ink">
                    Default Fulfillment
                    <select
                      value={config.checkout.defaultFulfillment}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          checkout: { ...config.checkout, defaultFulfillment: e.target.value as "pickup" | "delivery" | "dine_in" },
                        })
                      }
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    >
                      <option value="pickup">Self Pickup</option>
                      <option value="delivery">Home Delivery</option>
                      <option value="dine_in">Dine-In</option>
                    </select>
                  </label>
                  <label className="block text-xs font-bold text-ink">
                    COD Label (for Delivery)
                    <input
                      value={config.checkout.codLabel}
                      onChange={(e) => setConfig({ ...config, checkout: { ...config.checkout, codLabel: e.target.value } })}
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-bold text-ink">
                    Delivery Fee (₹)
                    <input
                      type="number"
                      min={0}
                      value={Math.round(config.checkout.deliveryFeePaise / 100)}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          checkout: { ...config.checkout, deliveryFeePaise: Math.max(0, Number(e.target.value) || 0) * 100 },
                        })
                      }
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-bold text-ink">
                    Free Delivery Above (₹)
                    <input
                      type="number"
                      min={0}
                      value={Math.round(config.checkout.freeDeliveryThresholdPaise / 100)}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          checkout: { ...config.checkout, freeDeliveryThresholdPaise: Math.max(0, Number(e.target.value) || 0) * 100 },
                        })
                      }
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-bold text-ink">
                    Minimum Delivery Order (₹)
                    <input
                      type="number"
                      min={0}
                      value={Math.round(config.checkout.minDeliveryOrderPaise / 100)}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          checkout: { ...config.checkout, minDeliveryOrderPaise: Math.max(0, Number(e.target.value) || 0) * 100 },
                        })
                      }
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-bold text-ink">
                    Tip Presets (₹, comma-separated)
                    <input
                      value={config.checkout.tipPresetsPaise.map((p) => Math.round(p / 100)).join(", ")}
                      onChange={(e) => {
                        const nums = e.target.value
                          .split(",")
                          .map((s) => Math.round(Number(s.trim()) || 0) * 100)
                          .filter((n) => n > 0)
                          .slice(0, 5);
                        setConfig({ ...config, checkout: { ...config.checkout, tipPresetsPaise: nums } });
                      }}
                      placeholder="20, 30, 50"
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-bold text-ink">
                    Est. Pickup Time (mins)
                    <input
                      type="number"
                      min={5}
                      value={config.checkout.estimatedPickupMinutes}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          checkout: { ...config.checkout, estimatedPickupMinutes: Math.max(5, Number(e.target.value) || 15) },
                        })
                      }
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-bold text-ink">
                    Est. Delivery Time (mins)
                    <input
                      type="number"
                      min={10}
                      value={config.checkout.estimatedDeliveryMinutes}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          checkout: { ...config.checkout, estimatedDeliveryMinutes: Math.max(10, Number(e.target.value) || 35) },
                        })
                      }
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-bold text-ink">
                    COD Fee (₹)
                    <input
                      type="number"
                      min={0}
                      value={Math.round(config.checkout.codFeePaise / 100)}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          checkout: { ...config.checkout, codFeePaise: Math.max(0, Number(e.target.value) || 0) * 100 },
                        })
                      }
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-bold text-ink">
                    COD Max Limit (₹, 0 = No limit)
                    <input
                      type="number"
                      min={0}
                      value={Math.round(config.checkout.codMaxLimitPaise / 100)}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          checkout: { ...config.checkout, codMaxLimitPaise: Math.max(0, Number(e.target.value) || 0) * 100 },
                        })
                      }
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-bold text-ink">
                    GST on Delivery Fee
                    <select
                      value={config.checkout.deliveryGstRateBps}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          checkout: { ...config.checkout, deliveryGstRateBps: Number(e.target.value) || 0 },
                        })
                      }
                      className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    >
                      <option value={0}>0%</option>
                      <option value={500}>5%</option>
                      <option value={1200}>12%</option>
                      <option value={1800}>18%</option>
                    </select>
                  </label>
                  <label className="block text-xs font-bold text-ink">
                    Leave at Door &amp; Out-of-Stock Options
                    <div className="mt-1.5 flex flex-wrap gap-3">
                      <label className="flex items-center gap-1.5 text-xs font-semibold">
                        <input
                          type="checkbox"
                          checked={config.checkout.leaveAtDoorEnabled}
                          onChange={(e) => setConfig({ ...config, checkout: { ...config.checkout, leaveAtDoorEnabled: e.target.checked } })}
                          className="size-4 accent-brand-700"
                        />
                        Leave at door
                      </label>
                      <label className="flex items-center gap-1.5 text-xs font-semibold">
                        <input
                          type="checkbox"
                          checked={config.checkout.substitutionPreferenceEnabled}
                          onChange={(e) => setConfig({ ...config, checkout: { ...config.checkout, substitutionPreferenceEnabled: e.target.checked } })}
                          className="size-4 accent-brand-700"
                        />
                        Item swap pref
                      </label>
                    </div>
                  </label>
                </div>
                <label className="block text-xs font-bold text-ink">
                  Serviceable Areas (comma-separated)
                  <input
                    value={config.checkout.serviceableAreas}
                    onChange={(e) => setConfig({ ...config, checkout: { ...config.checkout, serviceableAreas: e.target.value } })}
                    placeholder="e.g. Banjara Hills, Jubilee Hills, Madhapur"
                    className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Serviceable Pin Codes (comma-separated, leave blank for all)
                  <input
                    value={config.checkout.serviceablePincodes}
                    onChange={(e) => setConfig({ ...config, checkout: { ...config.checkout, serviceablePincodes: e.target.value } })}
                    placeholder="e.g. 500001, 500002, 500081"
                    className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
              </div>

              {/* Delivery Areas & Pincode Fees */}
              <div className="space-y-3 border-t border-line pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted">
                    Delivery Areas &amp; Pincode Fees ({config.checkout.deliveryAreas.length})
                  </p>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setConfig({
                        ...config,
                        checkout: {
                          ...config.checkout,
                          deliveryAreas: [
                            ...config.checkout.deliveryAreas,
                            { id: `area-${Date.now()}`, areaName: "New Area", pincodes: "", deliveryFeePaise: 0, freeAbovePaise: null, enabled: true },
                          ],
                        },
                      })
                    }
                  >
                    <Plus className="mr-1 size-3.5" /> Add Area
                  </Button>
                </div>
                <label className="flex items-center justify-between rounded-xl border border-line bg-canvas/40 px-3 py-2 text-xs font-semibold">
                  <span>Only deliver to listed areas / pincodes</span>
                  <input
                    type="checkbox"
                    checked={config.checkout.onlyDeliverToListedAreas}
                    onChange={(e) => setConfig({ ...config, checkout: { ...config.checkout, onlyDeliverToListedAreas: e.target.checked } })}
                    className="size-4 accent-brand-700"
                  />
                </label>
                {config.checkout.deliveryAreas.map((area) => (
                  <div key={area.id} className="space-y-2 rounded-xl border border-line bg-canvas/40 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        value={area.areaName}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            checkout: {
                              ...config.checkout,
                              deliveryAreas: config.checkout.deliveryAreas.map((x) => (x.id === area.id ? { ...x, areaName: e.target.value } : x)),
                            },
                          })
                        }
                        placeholder="Area name"
                        className="h-8 flex-1 rounded-lg border border-line bg-white px-2.5 text-xs font-bold"
                      />
                      <label className="flex items-center gap-1 text-[11px] font-semibold">
                        <input
                          type="checkbox"
                          checked={area.enabled}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              checkout: {
                                ...config.checkout,
                                deliveryAreas: config.checkout.deliveryAreas.map((x) => (x.id === area.id ? { ...x, enabled: e.target.checked } : x)),
                              },
                            })
                          }
                          className="size-3.5 accent-brand-700"
                        />
                        Active
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setConfig({
                            ...config,
                            checkout: {
                              ...config.checkout,
                              deliveryAreas: config.checkout.deliveryAreas.filter((x) => x.id !== area.id),
                            },
                          })
                        }
                        className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <input
                        value={area.pincodes}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            checkout: {
                              ...config.checkout,
                              deliveryAreas: config.checkout.deliveryAreas.map((x) => (x.id === area.id ? { ...x, pincodes: e.target.value } : x)),
                            },
                          })
                        }
                        placeholder="Pincodes (comma separated)"
                        className="h-8 rounded-lg border border-line bg-white px-2.5 text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        value={Math.round(area.deliveryFeePaise / 100)}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            checkout: {
                              ...config.checkout,
                              deliveryAreas: config.checkout.deliveryAreas.map((x) =>
                                x.id === area.id ? { ...x, deliveryFeePaise: Math.max(0, Number(e.target.value) || 0) * 100 } : x,
                              ),
                            },
                          })
                        }
                        placeholder="Delivery Fee (₹)"
                        className="h-8 rounded-lg border border-line bg-white px-2.5 text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        value={area.freeAbovePaise !== null ? Math.round(area.freeAbovePaise / 100) : ""}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            checkout: {
                              ...config.checkout,
                              deliveryAreas: config.checkout.deliveryAreas.map((x) =>
                                x.id === area.id
                                  ? { ...x, freeAbovePaise: e.target.value.trim() ? Math.max(0, Number(e.target.value) || 0) * 100 : null }
                                  : x,
                              ),
                            },
                          })
                        }
                        placeholder="Free Above (₹, optional)"
                        className="h-8 rounded-lg border border-line bg-white px-2.5 text-xs"
                      />
                    </div>
                  </div>
                ))}

                {config.checkout.pincodeRequests.length > 0 ? (
                  <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/50 p-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
                      Customer Pincode Requests ({config.checkout.pincodeRequests.length})
                    </p>
                    {config.checkout.pincodeRequests.map((req) => (
                      <div key={req.id} className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs">
                        <span>
                          <strong>{req.pincode}</strong> {req.areaName ? `· ${req.areaName}` : ""} {req.phone ? `· ${req.phone}` : ""}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setConfig({
                                ...config,
                                checkout: {
                                  ...config.checkout,
                                  deliveryAreas: [
                                    ...config.checkout.deliveryAreas,
                                    {
                                      id: `area-${Date.now()}`,
                                      areaName: req.areaName || `Area ${req.pincode}`,
                                      pincodes: req.pincode,
                                      deliveryFeePaise: config.checkout.deliveryFeePaise,
                                      freeAbovePaise: null,
                                      enabled: true,
                                    },
                                  ],
                                  pincodeRequests: config.checkout.pincodeRequests.filter((x) => x.id !== req.id),
                                },
                              })
                            }
                            className="rounded-lg bg-brand-700 px-2.5 py-1 text-[11px] font-bold text-white"
                          >
                            + Allow pincode
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfig({
                                ...config,
                                checkout: {
                                  ...config.checkout,
                                  pincodeRequests: config.checkout.pincodeRequests.filter((x) => x.id !== req.id),
                                },
                              })
                            }
                            className="rounded p-1 text-muted hover:text-red-600"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Cart Milestone Rewards */}
              <div className="space-y-3 border-t border-line pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted">
                    Cart Milestone Rewards ({config.checkout.milestones.length} tiers)
                  </p>
                  <div className="flex items-center gap-2">
                    {config.checkout.milestones.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setConfig({ ...config, checkout: { ...config.checkout, milestones: [] } })}
                        className="text-xs font-semibold text-red-600 hover:underline"
                      >
                        Clear All
                      </button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        setConfig({
                          ...config,
                          checkout: {
                            ...config.checkout,
                            milestones: [
                              ...config.checkout.milestones,
                              {
                                id: `ms-${Date.now()}`,
                                title: "New Tier",
                                thresholdPaise: 50000,
                                rewardType: "percent_discount",
                                rewardValue: 5,
                                giftName: "",
                                badgeLabel: "5% Discount",
                                rewardText: "5% OFF on ₹500+",
                              },
                            ],
                          },
                        })
                      }
                    >
                      <Plus className="mr-1 size-3.5" /> Add Tier
                    </Button>
                  </div>
                </div>
                <label className="block text-xs font-bold text-ink">
                  Reward Rule
                  <select
                    value={config.checkout.milestoneRewardRule}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        checkout: { ...config.checkout, milestoneRewardRule: e.target.value as "pick_one" | "stack_all" | "highest_only" },
                      })
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-semibold"
                  >
                    <option value="pick_one">Pick Any 1 Offer (on All Completed)</option>
                    <option value="stack_all">Stack All Completed Tiers</option>
                    <option value="highest_only">Highest Completed Tier Only</option>
                  </select>
                </label>
                {config.checkout.milestones.map((ms) => (
                  <div key={ms.id} className="space-y-2 rounded-xl border border-line bg-canvas/40 p-3">
                    <div className="grid gap-2 sm:grid-cols-4">
                      <input
                        type="number"
                        min={0}
                        value={Math.round(ms.thresholdPaise / 100)}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            checkout: {
                              ...config.checkout,
                              milestones: config.checkout.milestones.map((x) =>
                                x.id === ms.id ? { ...x, thresholdPaise: Math.max(0, Number(e.target.value) || 0) * 100 } : x,
                              ),
                            },
                          })
                        }
                        placeholder="Min ₹"
                        className="h-8 rounded-lg border border-line bg-white px-2.5 text-xs font-semibold"
                      />
                      <select
                        value={ms.rewardType}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            checkout: {
                              ...config.checkout,
                              milestones: config.checkout.milestones.map((x) =>
                                x.id === ms.id ? { ...x, rewardType: e.target.value as typeof ms.rewardType } : x,
                              ),
                            },
                          })
                        }
                        className="h-8 rounded-lg border border-line bg-white px-2 text-xs"
                      >
                        <option value="free_delivery">Free Delivery</option>
                        <option value="percent_discount">% Discount</option>
                        <option value="flat_discount">₹ Flat Discount</option>
                        <option value="free_gift">Free Gift</option>
                      </select>
                      {ms.rewardType === "free_gift" ? (
                        <input
                          value={ms.giftName}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              checkout: {
                                ...config.checkout,
                                milestones: config.checkout.milestones.map((x) => (x.id === ms.id ? { ...x, giftName: e.target.value } : x)),
                              },
                            })
                          }
                          placeholder="Gift name (e.g. Mint Chutney)"
                          className="h-8 rounded-lg border border-line bg-white px-2.5 text-xs"
                        />
                      ) : ms.rewardType === "percent_discount" || ms.rewardType === "flat_discount" ? (
                        <input
                          type="number"
                          min={0}
                          value={ms.rewardType === "flat_discount" ? Math.round(ms.rewardValue / 100) : ms.rewardValue}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            setConfig({
                              ...config,
                              checkout: {
                                ...config.checkout,
                                milestones: config.checkout.milestones.map((x) =>
                                  x.id === ms.id ? { ...x, rewardValue: ms.rewardType === "flat_discount" ? val * 100 : Math.min(100, val) } : x,
                                ),
                              },
                            });
                          }}
                          placeholder={ms.rewardType === "percent_discount" ? "% Off" : "₹ Off"}
                          className="h-8 rounded-lg border border-line bg-white px-2.5 text-xs"
                        />
                      ) : (
                        <div className="flex h-8 items-center rounded-lg border border-line bg-white/60 px-2.5 text-xs text-muted">
                          Waives delivery fee
                        </div>
                      )}
                      <div className="flex items-center gap-1">
                        <input
                          value={ms.badgeLabel || ms.title}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              checkout: {
                                ...config.checkout,
                                milestones: config.checkout.milestones.map((x) =>
                                  x.id === ms.id ? { ...x, badgeLabel: e.target.value, title: e.target.value || x.title } : x,
                                ),
                              },
                            })
                          }
                          placeholder="Badge label"
                          className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-white px-2 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setConfig({
                              ...config,
                              checkout: {
                                ...config.checkout,
                                milestones: config.checkout.milestones.filter((x) => x.id !== ms.id),
                              },
                            })
                          }
                          className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Policies & SEO Metadata */}
              <div className="space-y-3 border-t border-line pt-3">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">Policies &amp; SEO Metadata</p>
                <label className="block text-xs font-bold text-ink">
                  SEO Page Title
                  <input
                    value={config.checkout.seoPageTitle}
                    onChange={(e) => setConfig({ ...config, checkout: { ...config.checkout, seoPageTitle: e.target.value } })}
                    placeholder="ASH & FLAMES — Charcoal Grill • Fries • Wraps"
                    className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  SEO Meta Description
                  <textarea
                    rows={2}
                    value={config.checkout.seoMetaDescription}
                    onChange={(e) => setConfig({ ...config, checkout: { ...config.checkout, seoMetaDescription: e.target.value } })}
                    className="mt-1 w-full rounded-xl border border-line bg-white p-2.5 text-xs font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Delivery Policy
                  <textarea
                    rows={2}
                    value={config.checkout.deliveryPolicy}
                    onChange={(e) => setConfig({ ...config, checkout: { ...config.checkout, deliveryPolicy: e.target.value } })}
                    className="mt-1 w-full rounded-xl border border-line bg-white p-2.5 text-xs font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Return &amp; Refund Policy
                  <textarea
                    rows={2}
                    value={config.checkout.returnRefundPolicy}
                    onChange={(e) => setConfig({ ...config, checkout: { ...config.checkout, returnRefundPolicy: e.target.value } })}
                    className="mt-1 w-full rounded-xl border border-line bg-white p-2.5 text-xs font-normal"
                  />
                </label>
              </div>
            </CardBody>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader
                title="Direct UPI Gateway (Zero Fees)"
                description="Customers get a live UPI QR & GPay/PhonePe/Paytm link"
                actions={<Badge tone={gatewayStatus.upiConnected ? "green" : "neutral"}>{gatewayStatus.upiConnected ? "Connected" : "Not Set"}</Badge>}
              />
              <CardBody className="space-y-3">
                <label className="block text-xs font-bold text-ink">
                  UPI ID / VPA
                  <input
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="e.g. yourname@okhdfcbank or 9876543210@paytm"
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-bold text-ink">
                    Payee / Business Name
                    <input
                      value={payeeName}
                      onChange={(e) => setPayeeName(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-bold text-ink">
                    Merchant Code (optional)
                    <input
                      value={merchantCode}
                      onChange={(e) => setMerchantCode(e.target.value)}
                      placeholder="e.g. 5812"
                      className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    />
                  </label>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={savingGateway || !upiId.trim() || !payeeName.trim()}
                  onClick={() =>
                    runSaveGateway({
                      provider: "direct_upi",
                      credentials: {
                        upiId: upiId.trim(),
                        payeeName: payeeName.trim(),
                        ...(merchantCode.trim() ? { merchantCode: merchantCode.trim() } : {}),
                      },
                    })
                  }
                >
                  Save Direct UPI
                </Button>
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Razorpay Online Gateway"
                description="Accept UPI, Credit/Debit Cards & NetBanking at checkout"
                actions={<Badge tone={gatewayStatus.razorpayConnected ? "green" : "neutral"}>{gatewayStatus.razorpayConnected ? "Connected" : "Not Set"}</Badge>}
              />
              <CardBody className="space-y-3">
                <label className="block text-xs font-bold text-ink">
                  Razorpay Key ID
                  <input
                    value={rzKeyId}
                    onChange={(e) => setRzKeyId(e.target.value)}
                    placeholder="rzp_live_... or rzp_test_..."
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 font-mono text-xs font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Razorpay Key Secret
                  <input
                    type="password"
                    value={rzKeySecret}
                    onChange={(e) => setRzKeySecret(e.target.value)}
                    placeholder="Enter Key Secret to update"
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 font-mono text-xs font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Webhook Secret (optional)
                  <input
                    type="password"
                    value={rzWebhookSecret}
                    onChange={(e) => setRzWebhookSecret(e.target.value)}
                    placeholder="Webhook secret for /api/webhooks/razorpay"
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 font-mono text-xs font-normal"
                  />
                </label>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={savingGateway || !rzKeyId.trim() || !rzKeySecret.trim()}
                  onClick={() =>
                    runSaveGateway({
                      provider: "razorpay",
                      credentials: {
                        keyId: rzKeyId.trim(),
                        keySecret: rzKeySecret.trim(),
                        ...(rzWebhookSecret.trim() ? { webhookSecret: rzWebhookSecret.trim() } : {}),
                      },
                    })
                  }
                >
                  Save Razorpay Credentials
                </Button>
              </CardBody>
            </Card>
          </div>
        </div>
      ) : null}

      {/* TAB 6: UNLIVE / COMING SOON */}
      {tab === "offline" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader
              title="Unlive / Coming Soon Templates"
              description="Choose a ready-made template shown to customers when the website is toggled Unlive"
            />
            <CardBody className="space-y-4">
              <div className="grid gap-2.5 sm:grid-cols-2">
                {(Object.keys(OFFLINE_TEMPLATES) as OfflineTemplate[]).map((key) => {
                  const tpl = OFFLINE_TEMPLATES[key];
                  const active = config.offlineMode.template === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        setConfig({
                          ...config,
                          offlineMode: {
                            ...config.offlineMode,
                            template: key,
                            badgeText: tpl.badgeText,
                            headline: tpl.headline,
                            subtitle: tpl.subtitle,
                            reopenTimeText: tpl.reopenTimeText,
                            footerNote: tpl.footerNote,
                          },
                        })
                      }
                      className={
                        active
                          ? "rounded-xl border-2 border-brand-700 bg-brand-50 p-3.5 text-left"
                          : "rounded-xl border border-line bg-surface p-3.5 text-left hover:bg-canvas"
                      }
                    >
                      <p className="text-sm font-bold text-ink">{tpl.label}</p>
                      <p className="mt-1 line-clamp-2 text-xs text-muted">{tpl.headline}</p>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-3 border-t border-line pt-4">
                <label className="block text-xs font-bold text-ink">
                  Badge Text
                  <input
                    value={config.offlineMode.badgeText}
                    onChange={(e) =>
                      setConfig({ ...config, offlineMode: { ...config.offlineMode, badgeText: e.target.value } })
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Headline
                  <input
                    value={config.offlineMode.headline}
                    onChange={(e) =>
                      setConfig({ ...config, offlineMode: { ...config.offlineMode, headline: e.target.value } })
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Subtitle / Message
                  <textarea
                    value={config.offlineMode.subtitle}
                    onChange={(e) =>
                      setConfig({ ...config, offlineMode: { ...config.offlineMode, subtitle: e.target.value } })
                    }
                    rows={3}
                    className="mt-1 w-full rounded-xl border border-line bg-white p-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Reopen / Launch Pill Text
                  <input
                    value={config.offlineMode.reopenTimeText}
                    onChange={(e) =>
                      setConfig({ ...config, offlineMode: { ...config.offlineMode, reopenTimeText: e.target.value } })
                    }
                    placeholder="e.g. Opening Today at 6:00 PM"
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-ink">
                  Bottom Footer Note (shown to customers)
                  <input
                    value={config.offlineMode.footerNote}
                    onChange={(e) =>
                      setConfig({ ...config, offlineMode: { ...config.offlineMode, footerNote: e.target.value } })
                    }
                    placeholder="e.g. Freshly grilled daily · Stay tuned"
                    className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                  />
                </label>
                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={config.offlineMode.showSocialLinks}
                      onChange={(e) =>
                        setConfig({ ...config, offlineMode: { ...config.offlineMode, showSocialLinks: e.target.checked } })
                      }
                      className="size-4 accent-brand-700"
                    />
                    Show WhatsApp, Instagram &amp; Google Maps buttons
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={config.offlineMode.showPhoneButton}
                      onChange={(e) =>
                        setConfig({ ...config, offlineMode: { ...config.offlineMode, showPhoneButton: e.target.checked } })
                      }
                      className="size-4 accent-brand-700"
                    />
                    Show Call Us button (if phone is set)
                  </label>
                </div>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Live Preview (Unlive Screen)"
              description="What customers see at /onlineorders when toggled Unlive"
            />
            <CardBody>
              <div className="rounded-2xl bg-gradient-to-br from-brand-950 via-brand-900 to-brand-800 p-8 text-center text-white shadow-md">
                <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-300">{config.brand.siteTitle}</p>
                {config.offlineMode.badgeText ? (
                  <span className="mt-2 inline-block rounded-full bg-amber-400/20 px-3 py-0.5 text-[11px] font-bold text-amber-200">
                    {config.offlineMode.badgeText}
                  </span>
                ) : null}
                <h3 className="mt-4 font-display text-2xl font-extrabold">{config.offlineMode.headline}</h3>
                <p className="mt-2 text-xs leading-relaxed text-brand-100/90">{config.offlineMode.subtitle}</p>
                {config.offlineMode.reopenTimeText ? (
                  <span className="mt-4 inline-block rounded-xl border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-bold">
                    {config.offlineMode.reopenTimeText}
                  </span>
                ) : null}
                {config.offlineMode.footerNote ? (
                  <p className="mt-5 border-t border-white/10 pt-4 text-[11px] text-brand-200/80">
                    {config.offlineMode.footerNote}
                  </p>
                ) : null}
              </div>
            </CardBody>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
