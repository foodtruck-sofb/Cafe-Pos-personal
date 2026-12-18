"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ImagePlus, RefreshCw, Trash2, Upload, X } from "lucide-react";
import type { AssetCategory, MediaAssetSummary } from "@/server/services/media-assets";
import { deleteMediaAssetAction, updateMediaAssetMetaAction } from "@/app/(admin)/website-studio/actions";
import { useToast } from "@/components/ui/client";

const BUNDLED_BRAND_ASSETS: { label: string; url: string; category: AssetCategory }[] = [
  { label: "Ash & Flames Logo", url: "/brand/logo.webp", category: "brand" },
  { label: "Ash & Flames Badge", url: "/brand/badge.png", category: "brand" },
  { label: "Ash & Flames Grill Banner", url: "/brand/banner.png", category: "banner" },
  { label: "Ash & Flames Emblem", url: "/brand/profile.png", category: "brand" },
];

export function AssetManagerPanel({
  defaultCategory = "general",
  onSelect,
  selectedUrl,
}: {
  defaultCategory?: AssetCategory;
  onSelect?: (url: string, altText?: string) => void;
  selectedUrl?: string;
}) {
  const toast = useToast();
  const [assets, setAssets] = useState<MediaAssetSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [filter, setFilter] = useState<AssetCategory | "all">("all");
  const [uploadCategory, setUploadCategory] = useState<AssetCategory>(defaultCategory);
  const [altText, setAltText] = useState("");
  const [editingAltId, setEditingAltId] = useState<string | null>(null);
  const [editingAltValue, setEditingAltValue] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/media", { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json()) as { assets?: MediaAssetSummary[]; error?: string };
        if (!res.ok) throw new Error(json.error || "Failed to load assets");
        if (!cancelled) setAssets(json.assets ?? []);
      })
      .catch((err) => {
        if (!cancelled) toast({ tone: "error", message: err instanceof Error ? err.message : "Could not load assets" });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [toast]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("category", uploadCategory);
      fd.set("altText", altText);
      const res = await fetch("/api/media", { method: "POST", body: fd });
      const json = (await res.json()) as { asset?: MediaAssetSummary; error?: string };
      if (!res.ok || !json.asset) throw new Error(json.error || "Upload failed");
      setAssets((prev) => [json.asset!, ...prev]);
      setAltText("");
      toast({ tone: "success", message: "Image uploaded" });
      onSelect?.(json.asset.url, json.asset.altText);
    } catch (err) {
      toast({ tone: "error", message: err instanceof Error ? err.message : "Upload failed" });
    } finally {
      setUploading(false);
    }
  }

  async function handleReplace(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !replaceTargetId) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("replaceId", replaceTargetId);
      const res = await fetch("/api/media", { method: "POST", body: fd });
      const json = (await res.json()) as { asset?: MediaAssetSummary; error?: string };
      if (!res.ok || !json.asset) throw new Error(json.error || "Replace failed");
      setAssets((prev) => prev.map((a) => (a.id === json.asset!.id ? json.asset! : a)));
      toast({ tone: "success", message: "Image replaced" });
    } catch (err) {
      toast({ tone: "error", message: err instanceof Error ? err.message : "Replace failed" });
    } finally {
      setUploading(false);
      setReplaceTargetId(null);
    }
  }

  async function handleDelete(id: string) {
    const res = await deleteMediaAssetAction({ id });
    if (!res.ok) {
      toast({ tone: "error", message: res.error });
      return;
    }
    setAssets((prev) => prev.filter((a) => a.id !== id));
    toast({ tone: "success", message: "Asset deleted" });
  }

  async function saveAlt(id: string) {
    const res = await updateMediaAssetMetaAction({ id, altText: editingAltValue });
    if (!res.ok) {
      toast({ tone: "error", message: res.error });
      return;
    }
    setAssets((prev) => prev.map((a) => (a.id === id ? { ...a, altText: editingAltValue } : a)));
    setEditingAltId(null);
    toast({ tone: "success", message: "Alt text updated" });
  }

  const visible = filter === "all" ? assets : assets.filter((a) => a.category === filter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-canvas p-3">
        <div className="min-w-[140px]">
          <label className="mb-1 block text-[11px] font-semibold text-muted uppercase">Category</label>
          <select
            value={uploadCategory}
            onChange={(e) => setUploadCategory(e.target.value as AssetCategory)}
            className="h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-sm text-ink"
          >
            <option value="product">Product</option>
            <option value="category">Category</option>
            <option value="banner">Banner</option>
            <option value="brand">Brand / Logo</option>
            <option value="general">General</option>
          </select>
        </div>
        <div className="flex-1 min-w-[180px]">
          <label className="mb-1 block text-[11px] font-semibold text-muted uppercase">Alt Text (Optional)</label>
          <input
            value={altText}
            onChange={(e) => setAltText(e.target.value)}
            placeholder="e.g. Ash & Flames Malai Tikka"
            className="h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-sm text-ink"
          />
        </div>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm" onChange={handleUpload} className="hidden" />
        <input ref={replaceRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm" onChange={handleReplace} className="hidden" />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-700 px-3.5 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-50"
        >
          <Upload className="size-4" />
          {uploading ? "Uploading..." : "Upload Image"}
        </button>
      </div>

      {/* Bundled Brand Kit */}
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Ash & Flames Brand Kit</p>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {BUNDLED_BRAND_ASSETS.map((b) => {
            const active = selectedUrl === b.url;
            return (
              <button
                key={b.url}
                type="button"
                onClick={() => onSelect?.(b.url, b.label)}
                className={`group overflow-hidden rounded-xl border text-left transition ${
                  active ? "border-brand-700 ring-2 ring-brand-500/30" : "border-line hover:border-brand-400"
                } bg-[#101010]`}
              >
                <div className="aspect-video w-full overflow-hidden bg-[#1B1917]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={b.url} alt={b.label} className="h-full w-full object-contain p-1.5" />
                </div>
                <div className="flex items-center justify-between bg-surface px-2.5 py-1.5">
                  <span className="truncate text-xs font-medium text-ink">{b.label}</span>
                  {active && <Check className="size-3.5 shrink-0 text-brand-700" />}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter & Uploaded Assets */}
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Uploaded Assets ({visible.length})
          </p>
          <div className="flex flex-wrap gap-1">
            {(["all", "product", "category", "banner", "brand", "general"] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${
                  filter === cat ? "bg-brand-700 text-white" : "bg-canvas text-muted hover:text-ink"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="py-6 text-center text-sm text-muted">Loading assets...</p>
        ) : visible.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line py-8 text-center text-sm text-muted">
            No uploaded assets in this category yet. Upload PNG, JPG, or WebP images above.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {visible.map((asset) => {
              const active = selectedUrl === asset.url;
              return (
                <div
                  key={asset.id}
                  className={`flex flex-col overflow-hidden rounded-xl border bg-surface ${
                    active ? "border-brand-700 ring-2 ring-brand-500/30" : "border-line"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelect?.(asset.url, asset.altText || asset.filename)}
                    className="relative aspect-[4/3] w-full overflow-hidden bg-canvas text-left"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={asset.url} alt={asset.altText || asset.filename} className="h-full w-full object-cover" />
                    <span className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">
                      {asset.category}
                    </span>
                    {active && (
                      <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-brand-700 text-white">
                        <Check className="size-3" />
                      </span>
                    )}
                  </button>
                  <div className="flex flex-1 flex-col justify-between gap-1.5 p-2">
                    <div>
                      <p className="truncate text-xs font-semibold text-ink" title={asset.filename}>
                        {asset.filename}
                      </p>
                      <p className="text-[10px] text-muted">
                        {asset.width && asset.height ? `${asset.width}×${asset.height} · ` : ""}
                        {Math.round(asset.sizeBytes / 1024)} KB
                      </p>
                      {editingAltId === asset.id ? (
                        <div className="mt-1 flex gap-1">
                          <input
                            value={editingAltValue}
                            onChange={(e) => setEditingAltValue(e.target.value)}
                            className="h-6 flex-1 rounded border border-line px-1.5 text-[11px]"
                            placeholder="Alt text"
                          />
                          <button
                            type="button"
                            onClick={() => saveAlt(asset.id)}
                            className="rounded bg-brand-700 px-1.5 text-[10px] font-semibold text-white"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAltId(asset.id);
                            setEditingAltValue(asset.altText);
                          }}
                          className="mt-0.5 block w-full truncate text-left text-[11px] text-muted hover:text-ink"
                        >
                          {asset.altText ? `Alt: ${asset.altText}` : "+ Add alt text"}
                        </button>
                      )}
                    </div>
                    <div className="flex items-center justify-between border-t border-line-subtle pt-1.5">
                      {onSelect && (
                        <button
                          type="button"
                          onClick={() => onSelect(asset.url, asset.altText || asset.filename)}
                          className="text-[11px] font-semibold text-brand-700 hover:underline"
                        >
                          Select
                        </button>
                      )}
                      <div className="ml-auto flex items-center gap-1">
                        <button
                          type="button"
                          title="Replace image"
                          onClick={() => {
                            setReplaceTargetId(asset.id);
                            replaceRef.current?.click();
                          }}
                          className="rounded p-1 text-muted hover:bg-canvas hover:text-ink"
                        >
                          <RefreshCw className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete unused image"
                          onClick={() => handleDelete(asset.id)}
                          className="rounded p-1 text-muted hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function AssetPickerField({
  label,
  value,
  onChange,
  category = "general",
  placeholder = "https://... or /api/media/...",
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  category?: AssetCategory;
  placeholder?: string;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const quickRef = useRef<HTMLInputElement>(null);

  async function quickUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("category", category);
      const res = await fetch("/api/media", { method: "POST", body: fd });
      const json = (await res.json()) as { asset?: MediaAssetSummary; error?: string };
      if (!res.ok || !json.asset) throw new Error(json.error || "Upload failed");
      onChange(json.asset.url);
      toast({ tone: "success", message: "Image uploaded & selected" });
    } catch (err) {
      toast({ tone: "error", message: err instanceof Error ? err.message : "Upload failed" });
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-ink">{label}</label>
      <div className="flex flex-wrap items-center gap-2">
        {value && (
          <div className="size-9 shrink-0 overflow-hidden rounded-lg border border-line bg-canvas">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={value} alt={label} className="h-full w-full object-cover" />
          </div>
        )}
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="h-9 min-w-[180px] flex-1 rounded-lg border border-line bg-surface px-2.5 text-sm text-ink"
        />
        <input ref={quickRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm" onChange={quickUpload} className="hidden" />
        <button
          type="button"
          onClick={() => quickRef.current?.click()}
          disabled={uploading}
          className="inline-flex h-9 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-canvas"
        >
          <Upload className="size-3.5" />
          {uploading ? "..." : "Upload"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex h-9 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-canvas"
        >
          <ImagePlus className="size-3.5" />
          Library
        </button>
        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            title="Clear image"
            className="inline-flex h-9 items-center rounded-lg border border-line bg-surface px-2 text-xs text-muted hover:text-ink"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="max-h-[85vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-line bg-surface p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-ink">Select or Upload Asset</h3>
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-muted hover:bg-canvas">
                <X className="size-4" />
              </button>
            </div>
            <AssetManagerPanel
              defaultCategory={category}
              selectedUrl={value}
              onSelect={(url) => {
                onChange(url);
                setOpen(false);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
