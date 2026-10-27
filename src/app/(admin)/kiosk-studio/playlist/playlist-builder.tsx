"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { Card, CardBody, CardHeader } from "@/components/ui/layout";
import type { KioskConfig, KioskSlide } from "@/lib/kiosk-config";
import { MediaPicker, MediaThumb, useSaveSection } from "../studio-client";
import type { CategoryOption, MenuOption, PickerMedia } from "../studio-data";
import { KioskPreviewFrame } from "../preview-frame";

const KIND_LABEL: Record<KioskSlide["kind"], string> = { media: "Image / video", campaign: "Campaign", product: "Featured product", category: "Featured category" };

export function PlaylistBuilder(props: {
  playlist: KioskConfig["playlist"];
  idleSeconds: number;
  media: PickerMedia[];
  categories: CategoryOption[];
  products: MenuOption[];
  campaigns: { id: string; name: string; status: string }[];
}) {
  const [slides, setSlides] = useState<KioskSlide[]>(props.playlist.slides);
  const [includeCampaigns, setIncludeCampaigns] = useState(props.playlist.includeCampaigns);
  const [previewKey, setPreviewKey] = useState(0);
  const { save, saving } = useSaveSection("playlist");
  const total = slides.reduce((a, s) => a + s.durationSeconds, 0);

  const update = (i: number, patch: Partial<KioskSlide>) => setSlides((all) => all.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const move = (i: number, d: -1 | 1) =>
    setSlides((all) => {
      const next = [...all];
      const [x] = next.splice(i, 1);
      next.splice(i + d, 0, x);
      return next;
    });
  const add = (kind: KioskSlide["kind"]) =>
    setSlides((all) => [...all, { id: crypto.randomUUID().slice(0, 8), kind, headline: "", body: "", ctaLabel: "", durationSeconds: 7, transition: "fade" }]);

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <Card>
          <CardBody className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm">
              <p className="font-semibold text-ink">{slides.length} slide{slides.length === 1 ? "" : "s"} · {total}s loop</p>
              <p className="text-xs text-muted">Starts after {props.idleSeconds}s without a touch (Theme & behavior). With no slides and no campaigns, the kiosk shows the default Green Fork attract slides.</p>
            </div>
            <Checkbox label="Add live “attract” campaigns" description="Published campaigns placed in the attract playlist join the loop automatically." checked={includeCampaigns} onChange={(e) => setIncludeCampaigns(e.target.checked)} />
          </CardBody>
        </Card>

        {slides.map((s, i) => (
          <Card key={s.id} className="ft-slide-up">
            <CardHeader
              title={`${i + 1}. ${KIND_LABEL[s.kind]}`}
              actions={
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="size-4" /></Button>
                  <Button size="sm" variant="ghost" disabled={i === slides.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="size-4" /></Button>
                  <Button size="sm" variant="ghost" onClick={() => setSlides((all) => all.filter((_, j) => j !== i))} aria-label="Remove slide"><Trash2 className="size-4 text-rose-600" /></Button>
                </div>
              }
            />
            <CardBody className="grid gap-4 sm:grid-cols-2">
              {s.kind === "media" ? <MediaPicker label="Image or video" value={s.mediaId} onChange={(id) => update(i, { mediaId: id })} media={props.media} /> : null}
              {s.kind === "campaign" ? (
                <Field label="Campaign" hint="Shown only while that campaign is live">
                  {(p) => <Select {...p} value={s.campaignId ?? ""} onChange={(e) => update(i, { campaignId: e.target.value || null })}><option value="">Choose…</option>{props.campaigns.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.status})</option>)}</Select>}
                </Field>
              ) : null}
              {s.kind === "product" ? (
                <Field label="Product" hint="Skipped automatically while unavailable">
                  {(p) => <Select {...p} value={s.productId ?? ""} onChange={(e) => update(i, { productId: e.target.value || null })}><option value="">Choose…</option>{props.products.map((x) => <option key={x.id} value={x.id}>{x.name}{x.available ? "" : " (unavailable)"}</option>)}</Select>}
                </Field>
              ) : null}
              {s.kind === "category" ? (
                <Field label="Category">
                  {(p) => <Select {...p} value={s.categoryId ?? ""} onChange={(e) => update(i, { categoryId: e.target.value || null })}><option value="">Choose…</option>{props.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}
                </Field>
              ) : null}
              {s.kind !== "campaign" ? (
                <>
                  <Field label="Headline">{(p) => <Input {...p} value={s.headline} maxLength={80} onChange={(e) => update(i, { headline: e.target.value })} />}</Field>
                  <Field label="Text">{(p) => <Input {...p} value={s.body} maxLength={160} onChange={(e) => update(i, { body: e.target.value })} />}</Field>
                  <Field label="Button label">{(p) => <Input {...p} value={s.ctaLabel} maxLength={30} onChange={(e) => update(i, { ctaLabel: e.target.value })} />}</Field>
                </>
              ) : null}
              <Field label="Duration (s)">{(p) => <Input {...p} type="number" min={3} max={60} value={s.durationSeconds} onChange={(e) => update(i, { durationSeconds: Math.max(3, Math.min(60, Number(e.target.value) || 7)) })} />}</Field>
              <Field label="Transition">{(p) => <Select {...p} value={s.transition} onChange={(e) => update(i, { transition: e.target.value as KioskSlide["transition"] })}><option value="fade">Fade</option><option value="slide">Slide</option><option value="zoom">Zoom</option></Select>}</Field>
              {s.kind === "media" && s.mediaId ? <MediaThumb media={props.media.find((m) => m.id === s.mediaId)} className="aspect-video w-full rounded-2xl sm:col-span-2" /> : null}
            </CardBody>
          </Card>
        ))}

        <div className="flex flex-wrap gap-2">
          {(Object.keys(KIND_LABEL) as KioskSlide["kind"][]).map((k) => (
            <Button key={k} variant="secondary" size="sm" onClick={() => add(k)} disabled={slides.length >= 30}><Plus className="size-3.5" /> {KIND_LABEL[k]}</Button>
          ))}
          <Button className="ml-auto" loading={saving} onClick={async () => (await save({ slides, includeCampaigns })) && setPreviewKey((k) => k + 1)}>Save draft</Button>
        </div>
      </div>

      <Card className="h-fit xl:sticky xl:top-20">
        <CardHeader title="Playlist preview" description="Plays the saved draft loop." />
        <CardBody>
          <KioskPreviewFrame key={previewKey} screen="attract" orientation="landscape" />
        </CardBody>
      </Card>
    </div>
  );
}
