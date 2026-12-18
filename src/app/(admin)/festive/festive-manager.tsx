"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  Film,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { useAction, useToast } from "@/components/ui/client";
import { AssetPickerField } from "@/components/admin/asset-manager";
import { saveWebsiteConfigAction } from "@/app/(admin)/website-studio/actions";
import { FestiveDealsStrip } from "@/components/site/festive-deals-strip";
import {
  FESTIVE_MODE_PRESETS,
  type FestiveCampaign,
  type FestiveMode,
  type WebsiteConfig,
} from "@/lib/website-config";

const PRESET_KEYS = (Object.keys(FESTIVE_MODE_PRESETS) as FestiveMode[]).filter((k) => k !== "none");

export function FestiveManager({
  initialConfig,
}: {
  initialConfig: WebsiteConfig;
}) {
  const router = useRouter();
  const toast = useToast();

  const [config, setConfig] = useState<WebsiteConfig>(initialConfig);
  const [editingId, setEditingId] = useState<string | null>(null);

  const settings = config.festiveSettings ?? {
    globalEnabled: true,
    enableParticles: true,
    reduceAnimations: false,
    activeCampaignId: null,
    campaigns: [],
  };

  const { run: runSave, pending: saving } = useAction(saveWebsiteConfigAction, {
    onSuccess: () => {
      toast({ tone: "success", message: "Festive & Visual Effects settings saved and published!" });
      router.refresh();
    },
  });

  const updateSettings = (patch: Partial<typeof settings>) => {
    setConfig((prev) => ({
      ...prev,
      festiveSettings: {
        ...settings,
        ...patch,
      },
    }));
  };

  const createFromPreset = (mode: FestiveMode) => {
    const preset = FESTIVE_MODE_PRESETS[mode];
    const id = `fc-${mode}-${crypto.randomUUID().slice(0, 8)}`;
    const nextCamp: FestiveCampaign = {
      id,
      name: preset.label,
      theme: mode,
      status: "published",
      priority: 10,
      badgeText: preset.badgeText,
      headline: preset.headline,
      subtitle: "Limited-time charcoal platters, wraps & loaded fries.",
      mediaUrl: "",
      mediaType: "none",
      placement: "all",
      startsAt: "",
      endsAt: "",
      deals: [
        { id: `${id}-1`, title: "Signature Combos", subtitle: "Save on boxes", badge: "BEST VALUE", href: "/onlineorders/order" },
        { id: `${id}-2`, title: "Under ₹199", subtitle: "Wraps & Fries", badge: "QUICK BITE", href: "/onlineorders/order" },
        { id: `${id}-3`, title: "Use Rewards", subtitle: "Redeem points", badge: "LOYALTY", href: "/onlineorders/rewards" },
        { id: `${id}-4`, title: "Festive Offers", subtitle: "Promo codes live", badge: "DEALS", href: "/onlineorders/offers" },
      ],
    };
    updateSettings({
      campaigns: [nextCamp, ...settings.campaigns],
      activeCampaignId: settings.activeCampaignId ?? id,
    });
    setEditingId(id);
    toast({ tone: "success", message: `Added "${preset.label}" festive campaign.` });
  };

  const editingCampaign = settings.campaigns.find((c) => c.id === editingId) ?? null;

  const updateCampaign = (id: string, patch: Partial<FestiveCampaign>) => {
    updateSettings({
      campaigns: settings.campaigns.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    });
  };

  const duplicateCampaign = (c: FestiveCampaign) => {
    const copyId = `fc-copy-${crypto.randomUUID().slice(0, 8)}`;
    const copy: FestiveCampaign = {
      ...c,
      id: copyId,
      name: `${c.name} (Copy)`,
      status: "draft",
      deals: c.deals.map((d, i) => ({ ...d, id: `${copyId}-${i}` })),
    };
    updateSettings({ campaigns: [copy, ...settings.campaigns] });
    setEditingId(copyId);
  };

  const deleteCampaign = (id: string) => {
    updateSettings({
      campaigns: settings.campaigns.filter((c) => c.id !== id),
      activeCampaignId: settings.activeCampaignId === id ? null : settings.activeCampaignId,
    });
    if (editingId === id) setEditingId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-ink">Festive &amp; Visual Effects Manager</h1>
          <p className="text-sm text-muted">
            Control seasonal themes (Diwali, Eid, Christmas, Holi, New Year &amp; more), GIF/MP4 animations, and scheduled campaigns.
          </p>
        </div>
        <Button loading={saving} onClick={() => runSave(config)}>
          <Save className="size-4" /> Save &amp; Publish Changes
        </Button>
      </div>

      {/* Global Controls */}
      <Card>
        <CardHeader
          title="Global Effects & Scheduling Override"
          description="Master controls for animations, particles, and manual campaign override"
        />
        <CardBody className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex items-center justify-between rounded-2xl border border-line bg-canvas/50 p-3.5 text-xs font-bold text-ink">
              <span>Global Festive Effects Enabled</span>
              <input
                type="checkbox"
                checked={settings.globalEnabled}
                onChange={(e) => updateSettings({ globalEnabled: e.target.checked })}
              />
            </label>
            <label className="flex items-center justify-between rounded-2xl border border-line bg-canvas/50 p-3.5 text-xs font-bold text-ink">
              <span>Decorative SVG Particles (Snow/Diyas/Lanterns)</span>
              <input
                type="checkbox"
                checked={settings.enableParticles}
                onChange={(e) => updateSettings({ enableParticles: e.target.checked })}
              />
            </label>
            <label className="flex items-center justify-between rounded-2xl border border-line bg-canvas/50 p-3.5 text-xs font-bold text-ink">
              <span>Reduce Non-Essential Animations</span>
              <input
                type="checkbox"
                checked={settings.reduceAnimations}
                onChange={(e) => updateSettings({ reduceAnimations: e.target.checked })}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-white p-3.5">
            <span className="text-xs font-bold text-ink">Active Campaign Mode:</span>
            <select
              value={settings.activeCampaignId ?? ""}
              onChange={(e) => updateSettings({ activeCampaignId: e.target.value || null })}
              className="h-9 flex-1 min-w-[220px] rounded-xl border border-line bg-canvas/40 px-3 text-xs font-semibold text-ink"
            >
              <option value="">Automatic (Uses Scheduled Dates &amp; Priority / Website Studio Mode)</option>
              {settings.campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  Manual Override: {c.name} ({c.status})
                </option>
              ))}
            </select>
            {settings.activeCampaignId ? (
              <Badge tone="green">Manual Override Active</Badge>
            ) : (
              <Badge tone="blue">Auto Schedule Active</Badge>
            )}
          </div>
        </CardBody>
      </Card>

      {/* Live Preview */}
      <Card>
        <CardHeader
          title="Live Customer Storefront Preview"
          description="Exact preview of how the currently active festive banner renders across your website"
          actions={<Eye className="size-4 text-muted" />}
        />
        <CardBody className="bg-stone-100/80 rounded-b-2xl">
          <FestiveDealsStrip config={config} />
          {!settings.globalEnabled ? (
            <p className="py-4 text-center text-xs text-muted">Global festive effects are currently turned OFF.</p>
          ) : null}
        </CardBody>
      </Card>

      {/* 16+ Quick Preset Adder */}
      <Card>
        <CardHeader
          title="Indian & Global Festive Theme Presets (1-Click Create)"
          description="Click any occasion below to add a pre-styled festive campaign with matching graphics & colors"
        />
        <CardBody>
          <div className="flex flex-wrap gap-2">
            {PRESET_KEYS.map((mode) => {
              const p = FESTIVE_MODE_PRESETS[mode];
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => createFromPreset(mode)}
                  className="ft-pill-spring inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-2 text-xs font-bold text-ink hover:border-brand-600 hover:bg-brand-50"
                >
                  <Plus className="size-3.5 text-brand-700" />
                  <span>{p.emoji ? `${p.emoji} ` : ""}{p.label}</span>
                </button>
              );
            })}
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Campaigns List */}
        <Card className="lg:col-span-5">
          <CardHeader title="Festive Campaigns" description="Select a campaign to edit, schedule, or set live" />
          <CardBody className="space-y-2.5">
            {settings.campaigns.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line py-10 text-center text-xs text-muted">
                No festive campaigns created yet. Click any festival preset above to create one!
              </div>
            ) : (
              settings.campaigns.map((c) => {
                const isEditing = editingId === c.id;
                const isForced = settings.activeCampaignId === c.id;
                return (
                  <div
                    key={c.id}
                    className={`rounded-2xl border p-3.5 space-y-2 transition-colors ${
                      isEditing ? "border-brand-700 bg-brand-50/60" : "border-line bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-bold text-sm text-ink truncate">{c.name}</span>
                        <Badge tone={c.status === "published" ? "green" : "amber"}>{c.status}</Badge>
                        {isForced ? <Badge tone="blue">Pinned Live</Badge> : null}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setEditingId(c.id)}
                          className="rounded-lg p-1.5 text-ink hover:bg-canvas"
                          title="Edit"
                        >
                          <Edit3 className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => duplicateCampaign(c)}
                          className="rounded-lg p-1.5 text-ink hover:bg-canvas"
                          title="Duplicate"
                        >
                          <Copy className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCampaign(c.id)}
                          className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                          title="Delete"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-muted line-clamp-1">{c.headline}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-muted">
                      <span>Priority: {c.priority} · {c.placement}</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings({ activeCampaignId: isForced ? null : c.id })
                        }
                        className="font-bold text-brand-700 hover:underline"
                      >
                        {isForced ? "Unpin Override" : "Pin Live Now"}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </CardBody>
        </Card>

        {/* Campaign Editor */}
        <Card className="lg:col-span-7">
          <CardHeader
            title={editingCampaign ? `Edit: ${editingCampaign.name}` : "Campaign Editor"}
            description="Customize banner text, schedule dates, GIF/MP4/WebM animation, and deal tiles"
          />
          <CardBody>
            {!editingCampaign ? (
              <div className="rounded-2xl border border-dashed border-line py-14 text-center text-sm text-muted">
                <Sparkles className="mx-auto mb-2 size-6 text-brand-600" />
                Select a campaign on the left or click a festival preset above to start editing.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-bold text-ink">
                    Campaign Name
                    <input
                      value={editingCampaign.name}
                      onChange={(e) => updateCampaign(editingCampaign.id, { name: e.target.value })}
                      className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-bold text-ink">
                    Festive Visual Theme
                    <select
                      value={editingCampaign.theme}
                      onChange={(e) => updateCampaign(editingCampaign.id, { theme: e.target.value })}
                      className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    >
                      {PRESET_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {FESTIVE_MODE_PRESETS[k].emoji ? `${FESTIVE_MODE_PRESETS[k].emoji} ` : ""}
                          {FESTIVE_MODE_PRESETS[k].label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="block text-xs font-bold text-ink">
                    Status
                    <select
                      value={editingCampaign.status}
                      onChange={(e) => updateCampaign(editingCampaign.id, { status: e.target.value as "draft" | "published" })}
                      className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    >
                      <option value="published">Published</option>
                      <option value="draft">Draft</option>
                    </select>
                  </label>
                  <label className="block text-xs font-bold text-ink">
                    Priority (1–100)
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={editingCampaign.priority}
                      onChange={(e) => updateCampaign(editingCampaign.id, { priority: Number(e.target.value) || 10 })}
                      className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-bold text-ink">
                    Placement
                    <select
                      value={editingCampaign.placement}
                      onChange={(e) =>
                        updateCampaign(editingCampaign.id, {
                          placement: e.target.value as FestiveCampaign["placement"],
                        })
                      }
                      className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    >
                      <option value="all">All Storefront Areas</option>
                      <option value="banner">Festive Banner Only</option>
                      <option value="hero">Hero &amp; Banner</option>
                      <option value="floating">Floating Decorations</option>
                    </select>
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-bold text-ink">
                    Badge Text
                    <input
                      value={editingCampaign.badgeText}
                      onChange={(e) => updateCampaign(editingCampaign.id, { badgeText: e.target.value })}
                      className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-bold text-ink">
                    Headline
                    <input
                      value={editingCampaign.headline}
                      onChange={(e) => updateCampaign(editingCampaign.id, { headline: e.target.value })}
                      className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
                    />
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-bold text-ink">
                    <span className="inline-flex items-center gap-1"><Calendar className="size-3.5" /> Start Date/Time (optional)</span>
                    <input
                      type="datetime-local"
                      value={editingCampaign.startsAt}
                      onChange={(e) => updateCampaign(editingCampaign.id, { startsAt: e.target.value })}
                      className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
                    />
                  </label>
                  <label className="block text-xs font-bold text-ink">
                    <span className="inline-flex items-center gap-1"><Calendar className="size-3.5" /> End Date/Time (optional)</span>
                    <input
                      type="datetime-local"
                      value={editingCampaign.endsAt}
                      onChange={(e) => updateCampaign(editingCampaign.id, { endsAt: e.target.value })}
                      className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
                    />
                  </label>
                </div>

                {/* Animated GIF / MP4 / WebM / Banner Upload */}
                <div className="rounded-2xl border border-line bg-canvas/40 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
                      <Film className="size-4 text-brand-700" />
                      Festive Graphic / GIF / MP4 / WebM Animation
                    </span>
                    <select
                      value={editingCampaign.mediaType}
                      onChange={(e) =>
                        updateCampaign(editingCampaign.id, {
                          mediaType: e.target.value as FestiveCampaign["mediaType"],
                        })
                      }
                      className="h-8 rounded-lg border border-line bg-white px-2.5 text-xs font-semibold"
                    >
                      <option value="none">No Extra Media</option>
                      <option value="image">Static Banner (PNG/JPG/WebP)</option>
                      <option value="gif">Animated GIF</option>
                      <option value="video">Looping Video (MP4/WebM)</option>
                    </select>
                  </div>
                  <AssetPickerField
                    label="Media URL (Upload or Select from Library)"
                    value={editingCampaign.mediaUrl}
                    onChange={(url) =>
                      updateCampaign(editingCampaign.id, {
                        mediaUrl: url,
                        mediaType:
                          editingCampaign.mediaType === "none" && url
                            ? /\.(mp4|webm)(\?|$)/i.test(url)
                              ? "video"
                              : /\.gif(\?|$)/i.test(url)
                                ? "gif"
                                : "image"
                            : editingCampaign.mediaType,
                      })
                    }
                    category="banner"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button loading={saving} onClick={() => runSave(config)}>
                    <CheckCircle2 className="size-4" /> Save &amp; Publish
                  </Button>
                </div>
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
