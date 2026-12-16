"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Copy, ChevronLeft, ChevronRight, Layers, Plus, Salad, Sparkles, Tag, Trash2, UtensilsCrossed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Notice } from "@/components/ui/layout";
import { Checkbox, Field, FormGrid, Input, Select, Textarea } from "@/components/ui/form";
import { ConfirmButton, useAction, useToast } from "@/components/ui/client";
import { AssetPickerField } from "@/components/admin/asset-manager";
import { parseMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import { duplicateProductAction, removeProductAction, restoreProductAction, saveProductAction, saveProductRewardPointsAction } from "../../actions";
import type { ProductFormData } from "./product-form-data";

const ALLERGENS = ["egg", "dairy", "wheat", "gluten", "nuts", "peanut", "soy", "sesame", "fish", "shellfish", "mustard", "celery"];

type TabStep = "basics" | "pricing" | "modifiers" | "photos" | "nutrition";

const TABS: { id: TabStep; label: string; icon: typeof UtensilsCrossed; step: number }[] = [
  { id: "basics", label: "Basics & Category", icon: UtensilsCrossed, step: 1 },
  { id: "pricing", label: "Sizes & Pricing", icon: Tag, step: 2 },
  { id: "modifiers", label: "Modifiers & Combos", icon: Layers, step: 3 },
  { id: "photos", label: "Photos & Merchandising", icon: Sparkles, step: 4 },
  { id: "nutrition", label: "Nutrition & Allergens", icon: Salad, step: 5 },
];

export function ProductForm({
  initial,
  categories,
  taxCategories,
  modifierGroups,
  comboCandidates,
  canManage,
}: {
  initial: ProductFormData;
  categories: { id: string; name: string }[];
  taxCategories: { id: string; name: string }[];
  modifierGroups: { id: string; name: string; summary: string }[];
  comboCandidates: { variantId: string; label: string }[];
  canManage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<TabStep>("basics");
  const [f, setF] = useState(initial);
  const set = <K extends keyof ProductFormData>(k: K, v: ProductFormData[K]) => setF((p) => ({ ...p, [k]: v }));

  const { run, pending, fieldErrors } = useAction(saveProductAction, {
    success: "Product saved successfully.",
    onSuccess: (d) => {
      const pts = Math.max(0, Number.parseInt(f.rewardPoints || "0", 10) || 0);
      void saveProductRewardPointsAction({ productId: d.id, rewardPoints: pts });
      if (!initial.id) router.replace(`/menu/products/${d.id}`);
    },
  });

  const dup = useAction(duplicateProductAction, {
    success: "Product duplicated as draft.",
    onSuccess: (d) => router.push(`/menu/products/${d.id}`),
  });

  const intOrNull = (v: string) => (v.trim() === "" ? null : Number.parseInt(v, 10));

  const submit = () => {
    const variants = f.variants.map((v) => ({
      id: v.id,
      name: v.name,
      sku: v.sku || null,
      basePricePaise: parseMoney(v.price) ?? -1,
      compareAtPricePaise: v.compareAtPrice.trim() ? (parseMoney(v.compareAtPrice) ?? -1) : null,
      isDefault: v.isDefault,
      isActive: v.isActive,
    }));

    if (!f.name.trim()) {
      setActiveTab("basics");
      return toast({ tone: "error", message: "Product name is required." });
    }

    if (variants.some((v) => v.basePricePaise < 0 || (v.compareAtPricePaise !== null && v.compareAtPricePaise < 0))) {
      setActiveTab("pricing");
      return toast({ tone: "error", message: "Enter a valid price for every size (e.g. 150 or 149.50)." });
    }

    run({
      id: f.id,
      categoryId: f.categoryId || null,
      name: f.name,
      shortDescription: f.shortDescription || null,
      description: f.description || null,
      kind: f.kind,
      imageUrl: f.imageUrl || null,
      imageUrls: f.imageUrls.filter(Boolean),
      ingredientsText: f.ingredientsText || null,
      servingText: f.servingText || null,
      proteinGrams: intOrNull(f.proteinGrams),
      calories: intOrNull(f.calories),
      nutritionVerified: f.nutritionVerified,
      allergens: f.allergens
        .split(",")
        .map((a) => a.trim().toLowerCase())
        .filter(Boolean),
      dietaryLabels: f.dietaryLabels
        .split(",")
        .map((a) => a.trim().toLowerCase())
        .filter(Boolean),
      taxCategoryId: f.taxCategoryId || null,
      prepMinutes: intOrNull(f.prepMinutes),
      isBestseller: f.isBestseller,
      isSignature: f.isSignature,
      isNewArrival: f.isNewArrival,
      seoTitle: f.seoTitle || null,
      seoDescription: f.seoDescription || null,
      status: f.status === "inactive" ? "inactive" : f.status === "active" ? "active" : undefined,
      sortOrder: intOrNull(f.sortOrder) ?? 0,
      variants,
      modifierGroupIds: f.modifierGroupIds,
      comboComponents: f.comboComponents,
    });
  };

  const disabled = !canManage;
  const currentTabIndex = TABS.findIndex((t) => t.id === activeTab);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="space-y-6"
    >
      {/* Wizard Step Navigation */}
      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-xs">
        <nav aria-label="Product form sections" className="flex overflow-x-auto divide-x divide-line">
          {TABS.map((tab, idx) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const isCompleted = idx < currentTabIndex;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex min-w-36 flex-1 items-center gap-2.5 px-4 py-3 text-left transition-colors whitespace-nowrap",
                  isActive
                    ? "bg-brand-50/80 border-b-2 border-brand-700 font-semibold text-brand-900"
                    : isCompleted
                      ? "bg-surface hover:bg-canvas text-ink"
                      : "bg-surface/50 text-muted hover:bg-canvas hover:text-ink",
                )}
              >
                <div
                  className={cn(
                    "grid size-6 place-items-center rounded-full text-xs font-bold",
                    isActive
                      ? "bg-brand-700 text-white"
                      : isCompleted
                        ? "bg-lime-100 text-lime-800"
                        : "bg-canvas text-muted",
                  )}
                >
                  {tab.step}
                </div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <Icon className="size-3.5 shrink-0 opacity-70" />
                  <p className="text-xs font-semibold leading-none">{tab.label}</p>
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      <fieldset disabled={disabled} className="space-y-6">
        {/* STEP 1: BASICS */}
        {activeTab === "basics" && (
          <Card className="animate-in fade-in duration-150">
            <CardHeader
              title="1. Basic Details &amp; Category"
              description="Identify this dish, choose its category, and specify preparation time for the kitchen."
            />
            <CardBody>
              <FormGrid>
                <Field label="Item Name" required error={fieldErrors.name} className="sm:col-span-2">
                  {(p) => (
                    <Input
                      {...p}
                      value={f.name}
                      onChange={(e) => set("name", e.target.value)}
                      placeholder="e.g. Smoky Pulled Pork Tacos"
                      required
                    />
                  )}
                </Field>
                <Field label="Category" error={fieldErrors.categoryId}>
                  {(p) => (
                    <Select {...p} value={f.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
                      <option value="">Choose a menu category…</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Item Type">
                  {(p) => (
                    <Select {...p} value={f.kind} onChange={(e) => set("kind", e.target.value as "standard" | "combo")}>
                      <option value="standard">Standard Dish (Standalone)</option>
                      <option value="combo">Combo Meal (Includes other items)</option>
                    </Select>
                  )}
                </Field>
                <Field label="Short Description (Card Subtitle)" className="sm:col-span-2">
                  {(p) => (
                    <Input
                      {...p}
                      value={f.shortDescription}
                      onChange={(e) => set("shortDescription", e.target.value)}
                      placeholder="Concise 1-line summary shown on product cards"
                      maxLength={200}
                    />
                  )}
                </Field>
                <Field label="Full Description (Customer Facing)" className="sm:col-span-2">
                  {(p) => (
                    <Textarea
                      {...p}
                      value={f.description}
                      onChange={(e) => set("description", e.target.value)}
                      placeholder="Describe flavours, cooking style, and fresh ingredients..."
                      maxLength={1000}
                      rows={3}
                    />
                  )}
                </Field>
                <Field label="Publication Status" hint="Draft products are hidden from customers until priced and published.">
                  {(p) => (
                    <Select {...p} value={f.status === "inactive" ? "inactive" : "active"} onChange={(e) => set("status", e.target.value)}>
                      <option value="active">Published (Active)</option>
                      <option value="inactive">Draft / Unpublished</option>
                    </Select>
                  )}
                </Field>
                <Field label="Estimated Prep Time (minutes)" hint="Used by kitchen KDS to time orders.">
                  {(p) => (
                    <Input
                      {...p}
                      inputMode="numeric"
                      value={f.prepMinutes}
                      onChange={(e) => set("prepMinutes", e.target.value)}
                      placeholder="e.g. 5"
                    />
                  )}
                </Field>
                <Field label="Menu Sort Order" hint="Lower numbers appear first on POS and kiosk.">
                  {(p) => (
                    <Input
                      {...p}
                      inputMode="numeric"
                      value={f.sortOrder}
                      onChange={(e) => set("sortOrder", e.target.value)}
                      placeholder="0"
                    />
                  )}
                </Field>
                <Field label="Loyalty Reward Points (Smiles Style)" hint="Points earned per qty of this item (0 = use store default).">
                  {(p) => (
                    <Input
                      {...p}
                      inputMode="numeric"
                      value={f.rewardPoints}
                      onChange={(e) => set("rewardPoints", e.target.value)}
                      placeholder="e.g. 20"
                    />
                  )}
                </Field>
                <Field label="Tax Category" hint="Leave blank to use the food truck default tax rate." className="sm:col-span-2">
                  {(p) => (
                    <Select {...p} value={f.taxCategoryId} onChange={(e) => set("taxCategoryId", e.target.value)}>
                      <option value="">Business Default Tax Rate</option>
                      {taxCategories.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              </FormGrid>
            </CardBody>
          </Card>
        )}

        {/* STEP 2: SIZES & PRICING */}
        {activeTab === "pricing" && (
          <Card className="animate-in fade-in duration-150">
            <CardHeader
              title="2. Sizes &amp; Base Prices"
              description="Base price acts as the master rate for direct POS ordering. You can configure multi-channel markups (Swiggy, Zomato, Kiosk) in Menu Pricing."
            />
            <CardBody className="space-y-4">
              {fieldErrors.variants ? <Notice tone="red">{fieldErrors.variants[0]}</Notice> : null}
              {f.variants.map((v, i) => (
                <div
                  key={v.id ?? `new-${i}`}
                  className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-canvas/30 p-3.5 sm:grid-cols-[1.3fr_1fr_1fr_1fr_auto_auto]"
                >
                  <Field label="Size / Portion Name">
                    {(p) => (
                      <Input
                        {...p}
                        value={v.name}
                        onChange={(e) =>
                          set(
                            "variants",
                            f.variants.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)),
                          )
                        }
                        placeholder="e.g. Regular, Large, 3-Pack"
                      />
                    )}
                  </Field>
                  <Field label="Base Price (₹)" required>
                    {(p) => (
                      <Input
                        {...p}
                        inputMode="decimal"
                        value={v.price}
                        onChange={(e) =>
                          set(
                            "variants",
                            f.variants.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)),
                          )
                        }
                        placeholder="e.g. 150"
                      />
                    )}
                  </Field>
                  <Field label="Compare-at / MRP (₹)" hint="Optional strikethrough">
                    {(p) => (
                      <Input
                        {...p}
                        inputMode="decimal"
                        value={v.compareAtPrice}
                        onChange={(e) =>
                          set(
                            "variants",
                            f.variants.map((x, j) => (j === i ? { ...x, compareAtPrice: e.target.value } : x)),
                          )
                        }
                        placeholder="Optional"
                      />
                    )}
                  </Field>
                  <Field label="Internal SKU (Optional)">
                    {(p) => (
                      <Input
                        {...p}
                        value={v.sku}
                        onChange={(e) =>
                          set(
                            "variants",
                            f.variants.map((x, j) => (j === i ? { ...x, sku: e.target.value } : x)),
                          )
                        }
                        placeholder="e.g. TACO-REG"
                      />
                    )}
                  </Field>
                  <div className="flex items-end pb-2">
                    <Checkbox
                      label="Default"
                      checked={v.isDefault}
                      onChange={() =>
                        set(
                          "variants",
                          f.variants.map((x, j) => ({ ...x, isDefault: j === i })),
                        )
                      }
                    />
                  </div>
                  <div className="flex items-end">
                    <Button
                      variant="ghost"
                      aria-label="Remove size"
                      disabled={f.variants.length === 1}
                      onClick={() => set("variants", f.variants.filter((_, j) => j !== i))}
                    >
                      <Trash2 className="size-4 text-muted hover:text-red-600" />
                    </Button>
                  </div>
                </div>
              ))}
              <Button
                variant="secondary"
                onClick={() =>
                  set("variants", [...f.variants, { name: "", sku: "", price: "", compareAtPrice: "", isDefault: false, isActive: true }])
                }
              >
                <Plus className="size-4" /> Add size / portion
              </Button>
            </CardBody>
          </Card>
        )}

        {/* STEP 3: MODIFIERS & COMBOS */}
        {activeTab === "modifiers" && (
          <div className="space-y-6 animate-in fade-in duration-150">
            <Card>
              <CardHeader
                title="3. Modifiers &amp; Add-ons"
                description="Select modifier groups available for this item (e.g. Extra Cheese, Sauce choices, Spice Level)."
              />
              <CardBody>
                {modifierGroups.length === 0 ? (
                  <p className="text-sm text-muted">No modifier groups created yet under Menu &rarr; Modifiers.</p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {modifierGroups.map((g) => (
                      <div key={g.id} className="rounded-xl border border-line p-3 hover:bg-canvas/50">
                        <Checkbox
                          label={g.name}
                          description={g.summary}
                          checked={f.modifierGroupIds.includes(g.id)}
                          onChange={(e) =>
                            set(
                              "modifierGroupIds",
                              e.target.checked
                                ? [...f.modifierGroupIds, g.id]
                                : f.modifierGroupIds.filter((x) => x !== g.id),
                            )
                          }
                        />
                      </div>
                    ))}
                  </div>
                )}
              </CardBody>
            </Card>

            {f.kind === "combo" ? (
              <Card>
                <CardHeader
                  title="Combo Components"
                  description="Specify the items included in this combo meal. Stock will be deducted automatically from each component recipe."
                />
                <CardBody className="space-y-3">
                  {fieldErrors.comboComponents ? <Notice tone="red">{fieldErrors.comboComponents[0]}</Notice> : null}
                  {f.comboComponents.map((c, i) => (
                    <div key={i} className="flex flex-wrap items-end gap-3 rounded-xl border border-line p-3 bg-canvas/30">
                      <Field label="Item" className="min-w-60 flex-1">
                        {(p) => (
                          <Select
                            {...p}
                            value={c.variantId}
                            onChange={(e) =>
                              set(
                                "comboComponents",
                                f.comboComponents.map((x, j) => (j === i ? { ...x, variantId: e.target.value } : x)),
                              )
                            }
                          >
                            <option value="">Choose item…</option>
                            {comboCandidates.map((o) => (
                              <option key={o.variantId} value={o.variantId}>
                                {o.label}
                              </option>
                            ))}
                          </Select>
                        )}
                      </Field>
                      <Field label="Qty">
                        {(p) => (
                          <Input
                            {...p}
                            className="w-20"
                            inputMode="numeric"
                            value={String(c.quantity)}
                            onChange={(e) =>
                              set(
                                "comboComponents",
                                f.comboComponents.map((x, j) =>
                                  j === i ? { ...x, quantity: Number(e.target.value) || 1 } : x,
                                ),
                              )
                            }
                          />
                        )}
                      </Field>
                      <Button
                        variant="ghost"
                        aria-label="Remove component"
                        onClick={() => set("comboComponents", f.comboComponents.filter((_, j) => j !== i))}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    variant="secondary"
                    onClick={() => set("comboComponents", [...f.comboComponents, { variantId: "", quantity: 1 }])}
                  >
                    <Plus className="size-4" /> Add combo component
                  </Button>
                </CardBody>
              </Card>
            ) : null}
          </div>
        )}

        {/* STEP 4: PHOTOS & MERCHANDISING */}
        {activeTab === "photos" && (
          <Card className="animate-in fade-in duration-150">
            <CardHeader
              title="4. Photos, Badges &amp; SEO"
              description="Manage primary & gallery images, merchandising badges, and search metadata."
            />
            <CardBody>
              <FormGrid>
                <div className="sm:col-span-2">
                  <AssetPickerField
                    label="Primary Product Photo"
                    category="product"
                    value={f.imageUrl}
                    onChange={(url) => set("imageUrl", url)}
                  />
                </div>
                <div className="sm:col-span-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-ink">Additional Gallery Images ({f.imageUrls.length})</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => set("imageUrls", [...f.imageUrls, ""])}
                    >
                      <Plus className="size-3.5" /> Add Gallery Image
                    </Button>
                  </div>
                  {f.imageUrls.map((url, idx) => (
                    <div key={idx} className="flex items-end gap-2">
                      <div className="flex-1">
                        <AssetPickerField
                          label={`Gallery Image ${idx + 1}`}
                          category="product"
                          value={url}
                          onChange={(next) =>
                            set(
                              "imageUrls",
                              f.imageUrls.map((u, j) => (j === idx ? next : u)),
                            )
                          }
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => set("imageUrls", f.imageUrls.filter((_, j) => j !== idx))}
                      >
                        <Trash2 className="size-4 text-red-600" />
                      </Button>
                    </div>
                  ))}
                </div>
                <div className="sm:col-span-2 flex flex-wrap gap-5 rounded-xl border border-line bg-canvas/30 p-3.5">
                  <Checkbox label="Bestseller" checked={f.isBestseller} onChange={(e) => set("isBestseller", e.target.checked)} />
                  <Checkbox label="Signature Dish" checked={f.isSignature} onChange={(e) => set("isSignature", e.target.checked)} />
                  <Checkbox label="New Arrival" checked={f.isNewArrival} onChange={(e) => set("isNewArrival", e.target.checked)} />
                </div>
                <Field label="Serving Size">
                  {(p) => (
                    <Input
                      {...p}
                      value={f.servingText}
                      onChange={(e) => set("servingText", e.target.value)}
                      placeholder="e.g. One whole chicken · Includes 2 Rumali Rotis & Garlic Sauce"
                    />
                  )}
                </Field>
                <Field label="Key Ingredients Summary">
                  {(p) => (
                    <Input
                      {...p}
                      value={f.ingredientsText}
                      onChange={(e) => set("ingredientsText", e.target.value)}
                      placeholder="e.g. Charcoal chicken, mint chutney, rumali roti"
                    />
                  )}
                </Field>
                <Field label="SEO Title">
                  {(p) => <Input {...p} value={f.seoTitle} onChange={(e) => set("seoTitle", e.target.value)} placeholder="Optional search title" />}
                </Field>
                <Field label="SEO Description">
                  {(p) => <Input {...p} value={f.seoDescription} onChange={(e) => set("seoDescription", e.target.value)} placeholder="Optional search description" />}
                </Field>
              </FormGrid>
            </CardBody>
          </Card>
        )}

        {/* STEP 5: NUTRITION & ALLERGENS */}
        {activeTab === "nutrition" && (
          <Card className="animate-in fade-in duration-150">
            <CardHeader
              title="5. Nutrition &amp; Allergen Declarations"
              description="Transparent dietary tags reassure customers and comply with food safety standards."
            />
            <CardBody>
              <FormGrid>
                <Field label="Calories (kcal)">
                  {(p) => (
                    <Input
                      {...p}
                      inputMode="numeric"
                      value={f.calories}
                      onChange={(e) => set("calories", e.target.value)}
                      placeholder="e.g. 480"
                    />
                  )}
                </Field>
                <Field label="Protein (grams)">
                  {(p) => (
                    <Input
                      {...p}
                      inputMode="numeric"
                      value={f.proteinGrams}
                      onChange={(e) => set("proteinGrams", e.target.value)}
                      placeholder="e.g. 28"
                    />
                  )}
                </Field>
                <div className="sm:col-span-2 rounded-xl border border-line bg-canvas/30 p-3.5">
                  <Checkbox
                    label="Nutrition figures are lab/recipe verified"
                    description="When unchecked, values are transparently labeled as estimates to customers."
                    checked={f.nutritionVerified}
                    onChange={(e) => set("nutritionVerified", e.target.checked)}
                  />
                </div>
                <Field
                  label="Allergens"
                  hint={`Common: ${ALLERGENS.slice(0, 5).join(", ")}`}
                  className="sm:col-span-2"
                >
                  {(p) => (
                    <Input
                      {...p}
                      value={f.allergens}
                      onChange={(e) => set("allergens", e.target.value)}
                      placeholder="e.g. dairy, gluten, nuts"
                    />
                  )}
                </Field>
                <Field
                  label="Dietary Labels"
                  hint="e.g. vegetarian, vegan, halal, high-protein, gluten-free"
                  className="sm:col-span-2"
                >
                  {(p) => (
                    <Input
                      {...p}
                      value={f.dietaryLabels}
                      onChange={(e) => set("dietaryLabels", e.target.value)}
                      placeholder="e.g. vegetarian, spicy, high-protein"
                    />
                  )}
                </Field>
              </FormGrid>
            </CardBody>
          </Card>
        )}
      </fieldset>

      {/* Persistent Step Footer & Save Bar */}
      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface/95 px-5 py-3.5 backdrop-blur-md sm:mx-0 sm:rounded-2xl sm:border shadow-lg">
        <div className="flex items-center gap-2">
          {currentTabIndex > 0 && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setActiveTab(TABS[currentTabIndex - 1].id)}
            >
              <ChevronLeft className="size-4" /> Back: {TABS[currentTabIndex - 1].label}
            </Button>
          )}

          {currentTabIndex < TABS.length - 1 && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setActiveTab(TABS[currentTabIndex + 1].id)}
            >
              Next: {TABS[currentTabIndex + 1].label} <ChevronRight className="size-4" />
            </Button>
          )}

          {initial.id ? (
            <Button
              type="button"
              variant="secondary"
              loading={dup.pending}
              onClick={() => dup.run({ productId: initial.id! })}
            >
              <Copy className="size-4" /> Duplicate
            </Button>
          ) : null}

          {initial.id && initial.status !== "archived" ? (
            <ConfirmButton
              action={removeProductAction}
              input={{ productId: initial.id }}
              label="Archive dish"
              title="Archive this dish?"
              description="Past order records are preserved. Dish is hidden from active menus."
              confirmLabel="Archive"
              success="Product archived."
              onDone={() => router.push("/menu")}
            />
          ) : null}
          {initial.id && initial.status === "archived" ? (
            <ConfirmButton
              action={restoreProductAction}
              input={{ productId: initial.id }}
              label="Restore"
              title="Restore this product?"
              confirmVariant="primary"
              confirmLabel="Restore"
              success="Restored."
            />
          ) : null}
        </div>

        <Button
          type="submit"
          size="lg"
          loading={pending}
          className="bg-brand-700 hover:bg-brand-800 font-bold px-6 shadow-md"
        >
          Save Product Changes
        </Button>
      </div>
    </form>
  );
}
