"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Star } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Badge, Card, CardBody, CardHeader, Notice } from "@/components/ui/layout";
import { applyOrder, type KioskDisplay } from "@/lib/kiosk-config";
import { MediaPicker, MediaThumb, useSaveSection } from "../studio-client";
import type { CategoryOption, MenuOption, PickerMedia } from "../studio-data";

export function DisplayEditor(props: { display: KioskDisplay; media: PickerMedia[]; categories: CategoryOption[]; products: MenuOption[] }) {
  const [d, setD] = useState<KioskDisplay>(props.display);
  const [open, setOpen] = useState<string | null>(props.categories[0]?.id ?? null);
  const { save, saving } = useSaveSection("display");
  const mediaById = useMemo(() => new Map(props.media.map((m) => [m.id, m])), [props.media]);
  const cats = applyOrder(props.categories, d.categoryOrder);

  const toggle = (key: "hiddenProductIds" | "featuredProductIds" | "featuredCategoryIds", id: string, max = Infinity) =>
    setD((p) => {
      const has = p[key].includes(id);
      if (!has && p[key].length >= max) return p;
      return { ...p, [key]: has ? p[key].filter((x) => x !== id) : [...p[key], id] };
    });
  const moveCat = (i: number, dir: -1 | 1) => {
    const ids = cats.map((c) => c.id);
    const [x] = ids.splice(i, 1);
    ids.splice(i + dir, 0, x);
    setD((p) => ({ ...p, categoryOrder: ids }));
  };
  const moveProduct = (catId: string, list: MenuOption[], i: number, dir: -1 | 1) => {
    const ids = list.map((p) => p.id);
    const [x] = ids.splice(i, 1);
    ids.splice(i + dir, 0, x);
    setD((p) => ({ ...p, productOrder: { ...p.productOrder, [catId]: ids } }));
  };
  const setRecord = (key: "categoryImages" | "productImages" | "categoryBadges" | "categoryDescriptions", id: string, value: string | null) =>
    setD((p) => {
      const next = { ...p[key] } as Record<string, string>;
      if (value) next[id] = value;
      else delete next[id];
      return { ...p, [key]: next };
    });

  return (
    <div className="space-y-4">
      <Notice tone="blue" title="Display only">
        Choose what the kiosk shows and in which order. Prices, sizes, add-ons and availability always come from Menu & Products and Multi-Channel Pricing — a hidden or sold-out item can&apos;t be ordered here even if a campaign features it.
      </Notice>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">
          {d.featuredProductIds.length}/12 featured products · {d.featuredCategoryIds.length}/12 featured categories · {d.hiddenProductIds.length} hidden
        </p>
        <Button loading={saving} onClick={() => save(d)}>Save draft</Button>
      </div>

      {cats.length === 0 ? <Card><CardBody className="py-12 text-center text-sm text-muted">No categories are sellable on the kiosk channel yet. Add kiosk prices under Multi-Channel Pricing.</CardBody></Card> : null}

      {cats.map((c, i) => {
        const list = applyOrder(props.products.filter((p) => p.categoryId === c.id), d.productOrder[c.id] ?? []);
        const featured = d.featuredCategoryIds.includes(c.id);
        return (
          <Card key={c.id}>
            <CardHeader
              title={
                <button type="button" className="flex items-center gap-3 text-left" onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id}>
                  <MediaThumb media={d.categoryImages[c.id] ? mediaById.get(d.categoryImages[c.id]) : undefined} className="size-10 rounded-xl" />
                  <span>
                    {c.name} <span className="text-xs font-normal text-muted">· {c.productCount} items</span>
                    {d.categoryBadges[c.id] ? <Badge tone="green" className="ml-2">{d.categoryBadges[c.id]}</Badge> : null}
                  </span>
                </button>
              }
              actions={
                <div className="flex items-center gap-1">
                  <Button size="sm" variant={featured ? "primary" : "ghost"} onClick={() => toggle("featuredCategoryIds", c.id, 12)} aria-pressed={featured}><Star className="size-3.5" /> Featured</Button>
                  <Button size="sm" variant="ghost" disabled={i === 0} onClick={() => moveCat(i, -1)} aria-label={`Move ${c.name} up`}><ArrowUp className="size-4" /></Button>
                  <Button size="sm" variant="ghost" disabled={i === cats.length - 1} onClick={() => moveCat(i, 1)} aria-label={`Move ${c.name} down`}><ArrowDown className="size-4" /></Button>
                </div>
              }
            />
            {open === c.id ? (
              <CardBody className="space-y-5">
                <div className="grid gap-4 md:grid-cols-3">
                  <MediaPicker label="Category image" value={d.categoryImages[c.id]} onChange={(id) => setRecord("categoryImages", c.id, id)} media={props.media} accept="image" />
                  <label className="block text-sm">
                    <span className="mb-1.5 block font-medium text-ink-secondary">Badge (e.g. New, Spicy)</span>
                    <Input value={d.categoryBadges[c.id] ?? ""} maxLength={20} onChange={(e) => setRecord("categoryBadges", c.id, e.target.value)} />
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1.5 block font-medium text-ink-secondary">Short description</span>
                    <Input value={d.categoryDescriptions[c.id] ?? ""} maxLength={120} onChange={(e) => setRecord("categoryDescriptions", c.id, e.target.value)} />
                  </label>
                </div>
                <ul className="divide-y divide-line">
                  {list.map((p, j) => {
                    const hidden = d.hiddenProductIds.includes(p.id);
                    const star = d.featuredProductIds.includes(p.id);
                    return (
                      <li key={p.id} className={cn("flex flex-wrap items-center gap-3 py-2.5", hidden && "opacity-50")}>
                        {d.productImages[p.id] ? (
                          <MediaThumb media={mediaById.get(d.productImages[p.id])} className="size-12 rounded-xl" />
                        ) : p.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.imageUrl} alt="" className="size-12 rounded-xl object-cover" />
                        ) : (
                          <MediaThumb media={undefined} className="size-12 rounded-xl" />
                        )}
                        <span className="min-w-0 flex-1 text-sm font-medium text-ink">
                          {p.name} {!p.available ? <Badge tone="red" className="ml-1">Unavailable</Badge> : null}
                        </span>
                        <div className="w-56"><MiniPicker value={d.productImages[p.id] ?? null} onChange={(id) => setRecord("productImages", p.id, id)} media={props.media} /></div>
                        <Button size="sm" variant={star ? "primary" : "ghost"} onClick={() => toggle("featuredProductIds", p.id, 12)} aria-pressed={star} aria-label="Featured"><Star className="size-3.5" /></Button>
                        <Button size="sm" variant="ghost" onClick={() => toggle("hiddenProductIds", p.id)} aria-pressed={hidden} aria-label={hidden ? "Show on kiosk" : "Hide from kiosk"}>{hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</Button>
                        <Button size="sm" variant="ghost" disabled={j === 0} onClick={() => moveProduct(c.id, list, j, -1)} aria-label="Move up"><ArrowUp className="size-4" /></Button>
                        <Button size="sm" variant="ghost" disabled={j === list.length - 1} onClick={() => moveProduct(c.id, list, j, 1)} aria-label="Move down"><ArrowDown className="size-4" /></Button>
                      </li>
                    );
                  })}
                </ul>
              </CardBody>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}

/** Compact image override picker for product rows. */
function MiniPicker({ value, onChange, media }: { value: string | null; onChange: (id: string | null) => void; media: PickerMedia[] }) {
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} className="h-9 w-full rounded-full border border-line bg-surface px-3 text-xs" aria-label="Kiosk image">
      <option value="">Menu photo</option>
      {media.filter((m) => m.type === "image").map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
    </select>
  );
}
