"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, Copy, Pause, Pencil, Play, Plus, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormGrid, Input, Select, Textarea } from "@/components/ui/form";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Dialog, useToast } from "@/components/ui/client";
import type { CampaignState } from "@/server/services/kiosk/campaigns";
import { archiveExpiredAction, campaignStatusAction, duplicateCampaignAction, saveCampaignAction } from "../actions";
import { MediaPicker, MediaThumb } from "../studio-client";
import type { CategoryOption, MenuOption, PickerMedia } from "../studio-data";

type Campaign = {
  id: string;
  name: string;
  description: string | null;
  headline: string;
  subheadline: string | null;
  ctaLabel: string | null;
  mediaId: string | null;
  startsAt: string | null;
  endsAt: string | null;
  priority: number;
  position: "welcome" | "attract" | "menu";
  productId: string | null;
  categoryId: string | null;
  couponId: string | null;
  offerText: string | null;
  durationSeconds: number;
  state: CampaignState;
};

const STATE_TONE: Record<CampaignState, "green" | "blue" | "amber" | "neutral" | "red" | "violet"> = {
  live: "green",
  scheduled: "blue",
  draft: "neutral",
  paused: "amber",
  expired: "red",
  archived: "neutral",
};
const POSITION_LABEL = { welcome: "Welcome screen", attract: "Attract playlist", menu: "Menu banner" };

/** datetime-local value in the business time zone. */
function toLocalInput(iso: string | null, tz: string) {
  if (!iso) return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
/** datetime-local (business time zone) → instant. */
function fromLocalInput(v: string, tz: string): Date | null {
  if (!v) return null;
  const guess = new Date(`${v}:00Z`);
  const asTz = new Date(guess.toLocaleString("en-US", { timeZone: tz }));
  const asUtc = new Date(guess.toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(guess.getTime() - (asTz.getTime() - asUtc.getTime()));
}

export function CampaignManager(props: {
  campaigns: Campaign[];
  media: PickerMedia[];
  categories: CategoryOption[];
  products: MenuOption[];
  coupons: { id: string; label: string; active: boolean }[];
  timezone: string;
  canPublish: boolean;
}) {
  const toast = useToast();
  const router = useRouter();
  const [editing, setEditing] = useState<Partial<Campaign> | null>(null);
  const mediaById = new Map(props.media.map((m) => [m.id, m]));

  const status = async (c: Campaign, s: "draft" | "published" | "paused" | "archived") => {
    if (s === "archived" && !confirm(`Archive “${c.name}”?`)) return;
    const res = await campaignStatusAction({ id: c.id, status: s });
    if (res.ok) {
      toast({ tone: "success", message: s === "published" ? "Published — kiosks pick it up within a minute." : `Campaign ${s}.` });
      router.refresh();
    } else toast({ tone: "error", message: res.error });
  };
  const duplicate = async (c: Campaign) => {
    const res = await duplicateCampaignAction({ id: c.id });
    if (res.ok) router.refresh();
    else toast({ tone: "error", message: res.error });
  };
  const archiveExpired = async () => {
    const res = await archiveExpiredAction({});
    if (res.ok) {
      toast({ tone: "success", message: `${res.data} expired campaign(s) archived.` });
      router.refresh();
    } else toast({ tone: "error", message: res.error });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">
          Campaigns show only while published and inside their dates ({props.timezone}). When several overlap, higher priority wins. Offers are shown only while the linked coupon is valid on the kiosk — the coupon engine applies the actual discount.
        </p>
        <div className="flex gap-2">
          {props.canPublish ? <Button variant="secondary" onClick={archiveExpired}><Archive className="size-4" /> Archive expired</Button> : null}
          <Button onClick={() => setEditing({ position: "attract", priority: 0, durationSeconds: 8 })}>
            <Plus className="size-4" /> New campaign
          </Button>
        </div>
      </div>

      {props.campaigns.length === 0 ? (
        <Card>
          <CardBody className="py-14 text-center text-sm text-muted">No campaigns yet. Create one to promote a dish, a category or a coupon on the kiosk.</CardBody>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {props.campaigns.map((c, i) => (
            <Card key={c.id} className="overflow-hidden" style={{ animationDelay: `${i * 40}ms` }}>
              <div className="relative">
                <MediaThumb media={c.mediaId ? mediaById.get(c.mediaId) : undefined} className="aspect-video w-full" />
                <span className="absolute top-3 left-3"><Badge tone={STATE_TONE[c.state]}>{c.state}</Badge></span>
                <span className="absolute top-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white">P{c.priority}</span>
              </div>
              <CardHeader title={c.name} description={`${POSITION_LABEL[c.position]} · ${c.startsAt ? toLocalInput(c.startsAt, props.timezone).replace("T", " ") : "now"} → ${c.endsAt ? toLocalInput(c.endsAt, props.timezone).replace("T", " ") : "no end"}`} />
              <CardBody className="space-y-3">
                <p className="text-sm font-semibold text-ink">{c.headline}</p>
                {c.offerText ? <p className="text-xs text-muted">Offer: {c.offerText}</p> : null}
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="secondary" onClick={() => setEditing(c)}><Pencil className="size-3.5" /> Edit</Button>
                  <Button size="sm" variant="ghost" onClick={() => duplicate(c)}><Copy className="size-3.5" /> Duplicate</Button>
                  {props.canPublish && (c.state === "draft" || c.state === "paused") ? <Button size="sm" onClick={() => status(c, "published")}><Send className="size-3.5" /> Publish</Button> : null}
                  {props.canPublish && (c.state === "live" || c.state === "scheduled") ? <Button size="sm" variant="secondary" onClick={() => status(c, "paused")}><Pause className="size-3.5" /> Pause</Button> : null}
                  {props.canPublish && c.state === "paused" ? <Button size="sm" variant="ghost" onClick={() => status(c, "draft")}><Play className="size-3.5" /> Back to draft</Button> : null}
                  {props.canPublish && c.state !== "archived" ? <Button size="sm" variant="ghost" onClick={() => status(c, "archived")}><Archive className="size-3.5" /> Archive</Button> : null}
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      {editing ? <CampaignForm key={editing.id ?? "new"} initial={editing} {...props} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function CampaignForm({ initial, media, categories, products, coupons, timezone, onClose }: { initial: Partial<Campaign>; onClose: () => void } & Parameters<typeof CampaignManager>[0]) {
  const toast = useToast();
  const router = useRouter();
  const [v, setV] = useState<Partial<Campaign>>(initial);
  const [start, setStart] = useState(toLocalInput(initial.startsAt ?? null, timezone));
  const [end, setEnd] = useState(toLocalInput(initial.endsAt ?? null, timezone));
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Campaign>(k: K, val: Campaign[K]) => setV((p) => ({ ...p, [k]: val }));
  const live = initial.state === "live" || initial.state === "scheduled";

  const submit = async () => {
    setBusy(true);
    const res = await saveCampaignAction({
      id: v.id,
      name: v.name ?? "",
      description: v.description || null,
      headline: v.headline ?? "",
      subheadline: v.subheadline || null,
      ctaLabel: v.ctaLabel || null,
      mediaId: v.mediaId || null,
      startsAt: fromLocalInput(start, timezone),
      endsAt: fromLocalInput(end, timezone),
      priority: Number(v.priority ?? 0),
      position: v.position ?? "attract",
      productId: v.productId || null,
      categoryId: v.categoryId || null,
      couponId: v.couponId || null,
      offerText: v.offerText || null,
      durationSeconds: Number(v.durationSeconds ?? 8),
    });
    setBusy(false);
    if (res.ok) {
      toast({ tone: "success", message: live ? "Saved — live kiosks update within a minute." : "Campaign saved as draft." });
      router.refresh();
      onClose();
    } else {
      setErrors(res.fieldErrors ?? {});
      toast({ tone: "error", message: res.error });
    }
  };

  return (
    <Dialog open onClose={onClose} title={v.id ? "Edit campaign" : "New campaign"} description={live ? "This campaign is published: saving changes updates live kiosks (needs publish rights)." : "Saved as a draft. Publish it from the campaign card."} size="xl" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy}>Save</Button></>}>
      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <div className="space-y-4">
          <FormGrid>
            <Field label="Campaign name" required error={errors.name}>{(p) => <Input {...p} value={v.name ?? ""} onChange={(e) => set("name", e.target.value)} maxLength={80} />}</Field>
            <Field label="Where it shows">{(p) => <Select {...p} value={v.position} onChange={(e) => set("position", e.target.value as Campaign["position"])}>{Object.entries(POSITION_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
            <Field label="Headline" required error={errors.headline}>{(p) => <Input {...p} value={v.headline ?? ""} onChange={(e) => set("headline", e.target.value)} maxLength={80} />}</Field>
            <Field label="Subheadline">{(p) => <Input {...p} value={v.subheadline ?? ""} onChange={(e) => set("subheadline", e.target.value)} maxLength={160} />}</Field>
            <Field label="Button label" hint="e.g. Order now">{(p) => <Input {...p} value={v.ctaLabel ?? ""} onChange={(e) => set("ctaLabel", e.target.value)} maxLength={30} />}</Field>
            <Field label="Priority (0–100)" hint="Higher shows first when campaigns overlap">{(p) => <Input {...p} type="number" min={0} max={100} value={v.priority ?? 0} onChange={(e) => set("priority", Number(e.target.value))} />}</Field>
            <Field label={`Starts (${timezone})`}>{(p) => <Input {...p} type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />}</Field>
            <Field label={`Ends (${timezone})`} error={errors.endsAt}>{(p) => <Input {...p} type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />}</Field>
            <Field label="Slide duration (seconds)">{(p) => <Input {...p} type="number" min={3} max={60} value={v.durationSeconds ?? 8} onChange={(e) => set("durationSeconds", Number(e.target.value))} />}</Field>
          </FormGrid>
          <FormGrid>
            <Field label="Linked category">{(p) => <Select {...p} value={v.categoryId ?? ""} onChange={(e) => set("categoryId", e.target.value || null)}><option value="">None</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}</Field>
            <Field label="Linked product" hint="Opens the product when tapped; unavailable products can't be ordered">{(p) => <Select {...p} value={v.productId ?? ""} onChange={(e) => set("productId", e.target.value || null)}><option value="">None</option>{products.map((x) => <option key={x.id} value={x.id}>{x.name}{x.available ? "" : " (unavailable)"}</option>)}</Select>}</Field>
            <Field label="Linked coupon" hint="Required for any discount wording">{(p) => <Select {...p} value={v.couponId ?? ""} onChange={(e) => set("couponId", e.target.value || null)}><option value="">None</option>{coupons.map((c) => <option key={c.id} value={c.id}>{c.label}{c.active ? "" : " (inactive)"}</option>)}</Select>}</Field>
            <Field label="Offer text" hint="Shown only while the coupon is redeemable on the kiosk" error={errors.offerText}>{(p) => <Input {...p} value={v.offerText ?? ""} onChange={(e) => set("offerText", e.target.value)} maxLength={80} disabled={!v.couponId} />}</Field>
          </FormGrid>
          <Field label="Internal description">{(p) => <Textarea {...p} value={v.description ?? ""} onChange={(e) => set("description", e.target.value)} maxLength={300} />}</Field>
        </div>
        <div className="space-y-4">
          <MediaPicker label="Image or video" value={v.mediaId} onChange={(id) => set("mediaId", id)} media={media} />
          <div className="overflow-hidden rounded-3xl bg-[#0c3223] text-white">
            <MediaThumb media={media.find((m) => m.id === v.mediaId)} className="aspect-video w-full opacity-90" />
            <div className="space-y-1 p-4">
              <p className="text-lg leading-tight font-black">{v.headline || "Headline"}</p>
              {v.subheadline ? <p className="text-xs text-white/70">{v.subheadline}</p> : null}
              {v.offerText ? <span className="inline-block rounded-full bg-lime-300 px-2.5 py-0.5 text-xs font-bold text-ink">{v.offerText}</span> : null}
              {v.ctaLabel ? <span className="mt-2 block w-fit rounded-full bg-white px-3 py-1 text-xs font-bold text-ink">{v.ctaLabel}</span> : null}
            </div>
          </div>
          <p className="text-xs text-muted">Preview (approximate). Use Preview & publish for the real kiosk view.</p>
        </div>
      </div>
    </Dialog>
  );
}
