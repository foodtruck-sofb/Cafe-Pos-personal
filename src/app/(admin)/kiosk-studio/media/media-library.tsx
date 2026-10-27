"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Film, Globe2, Lock, Search, Trash2, UploadCloud } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Badge, Card, CardBody } from "@/components/ui/layout";
import { Dialog, useToast } from "@/components/ui/client";
import { deleteMediaAction, mediaUsageAction, updateMediaAction } from "../actions";
import { MediaThumb } from "../studio-client";

type Item = {
  id: string;
  type: "image" | "video";
  name: string;
  url: string;
  thumb: string | null;
  width: number | null;
  height: number | null;
  folder: string | null;
  description: string | null;
  tags: string[];
  sizeBytes: number;
  live: boolean;
  createdAt: string;
};

const ACCEPT = "image/png,image/jpeg,image/webp,video/mp4,video/webm";
const fmtSize = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);

export function MediaLibrary({ items }: { items: Item[] }) {
  const toast = useToast();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [type, setType] = useState<"all" | "image" | "video">("all");
  const [folder, setFolder] = useState("");
  const [uploadFolder, setUploadFolder] = useState("");
  const [uploading, setUploading] = useState<string | null>(null);
  const [edit, setEdit] = useState<Item | null>(null);
  const folders = useMemo(() => [...new Set(items.map((i) => i.folder).filter(Boolean))] as string[], [items]);
  const shown = items.filter(
    (i) =>
      (type === "all" || i.type === type) &&
      (!folder || i.folder === folder) &&
      (!q.trim() || i.name.toLowerCase().includes(q.toLowerCase()) || i.tags.some((t) => t.includes(q.toLowerCase()))),
  );

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    for (const file of Array.from(files)) {
      setUploading(file.name);
      const body = new FormData();
      body.set("file", file);
      body.set("name", file.name);
      if (uploadFolder) body.set("folder", uploadFolder);
      try {
        const res = await fetch("/api/kiosk/media", { method: "POST", body });
        const json = (await res.json().catch(() => ({}))) as { error?: string; name?: string };
        if (res.ok) toast({ tone: "success", message: `Uploaded ${json.name}` });
        else toast({ tone: "error", message: `${file.name}: ${json.error ?? "Upload failed"}` });
      } catch {
        toast({ tone: "error", message: `${file.name}: network error` });
      }
    }
    setUploading(null);
    if (input.current) input.current.value = "";
    router.refresh();
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardBody className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">Upload images or video</p>
            <p className="text-xs text-muted">PNG, JPG, WebP up to 8 MB (at least 320 px) · MP4/WebM up to 25 MB. SVG isn&apos;t accepted. New files stay private until published content uses them.</p>
          </div>
          <Input className="w-40" placeholder="Folder (optional)" value={uploadFolder} onChange={(e) => setUploadFolder(e.target.value)} maxLength={40} aria-label="Upload folder" />
          <input ref={input} type="file" accept={ACCEPT} multiple className="hidden" onChange={(e) => upload(e.target.files)} />
          <Button onClick={() => input.current?.click()} loading={!!uploading}>
            <UploadCloud className="size-4" /> Upload
          </Button>
          {uploading ? <p className="w-full text-xs text-muted">Uploading {uploading}…</p> : null}
        </CardBody>
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
          <Input className="pl-10" placeholder="Search name or tag" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search media" />
        </div>
        {(["all", "image", "video"] as const).map((t) => (
          <button key={t} type="button" onClick={() => setType(t)} className={cn("rounded-full px-4 py-2 text-sm font-medium transition", type === t ? "bg-ink text-white" : "bg-surface text-muted ring-1 ring-line hover:text-ink")}>
            {t === "all" ? "All" : t === "image" ? "Images" : "Videos"}
          </button>
        ))}
        {folders.length ? (
          <select value={folder} onChange={(e) => setFolder(e.target.value)} className="h-10 rounded-full border border-line bg-surface px-4 text-sm" aria-label="Folder">
            <option value="">All folders</option>
            {folders.map((fo) => (
              <option key={fo}>{fo}</option>
            ))}
          </select>
        ) : null}
      </div>

      {shown.length === 0 ? (
        <Card>
          <CardBody className="py-14 text-center text-sm text-muted">{items.length ? "No files match." : "No media yet. Upload your Green Fork food photos, stickers and truck artwork to use them on the kiosk."}</CardBody>
        </Card>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {shown.map((m, i) => (
            <li key={m.id} className="ft-slide-up" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}>
              <button type="button" onClick={() => setEdit(m)} className="group block w-full overflow-hidden rounded-3xl bg-surface text-left ring-1 ring-line transition hover:-translate-y-1 hover:shadow-lg">
                <span className="relative block">
                  <MediaThumb media={m} className="aspect-[4/3] w-full transition-transform duration-500 group-hover:scale-105" />
                  {m.type === "video" ? <Film className="absolute top-2 left-2 size-6 rounded-full bg-black/60 p-1 text-white" /> : null}
                  <span className="absolute top-2 right-2">{m.live ? <Globe2 className="size-6 rounded-full bg-lime-300 p-1 text-ink" aria-label="Published" /> : <Lock className="size-6 rounded-full bg-white/90 p-1 text-muted" aria-label="Private" />}</span>
                </span>
                <span className="block px-3 py-2.5">
                  <span className="block truncate text-sm font-semibold text-ink">{m.name}</span>
                  <span className="block text-[11px] text-muted">
                    {m.width ? `${m.width}×${m.height} · ` : ""}
                    {fmtSize(m.sizeBytes)}
                    {m.folder ? ` · ${m.folder}` : ""}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {edit ? <EditMedia key={edit.id} item={edit} onClose={() => setEdit(null)} /> : null}
    </div>
  );
}

function EditMedia({ item, onClose }: { item: Item; onClose: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const [name, setName] = useState(item.name);
  const [description, setDescription] = useState(item.description ?? "");
  const [tags, setTags] = useState(item.tags.join(", "));
  const [folder, setFolder] = useState(item.folder ?? "");
  const [usage, setUsage] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    const res = await updateMediaAction({ id: item.id, name, description: description || null, tags: tags.split(",").map((t) => t.trim()).filter(Boolean), folder: folder || null });
    setBusy(false);
    if (res.ok) {
      toast({ tone: "success", message: "Saved." });
      router.refresh();
      onClose();
    } else toast({ tone: "error", message: res.error });
  };
  const checkUsage = async () => {
    const res = await mediaUsageAction({ id: item.id });
    if (res.ok) setUsage(res.data.map((u) => u.where));
  };
  const replaceInput = useRef<HTMLInputElement>(null);
  const replace = async (file: File | undefined) => {
    if (!file) return;
    if (item.live && !confirm("This file is on live kiosks. Replacing it updates them right away. Continue?")) return;
    setBusy(true);
    const body = new FormData();
    body.set("file", file);
    body.set("replaceId", item.id);
    const res = await fetch("/api/kiosk/media", { method: "POST", body });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (res.ok) {
      toast({ tone: "success", message: "File replaced everywhere it's used." });
      router.refresh();
      onClose();
    } else toast({ tone: "error", message: json.error ?? "Replace failed" });
  };
  const remove = async () => {
    if (!confirm(`Delete “${item.name}”? This can't be undone.`)) return;
    const res = await deleteMediaAction({ id: item.id });
    if (res.ok) {
      toast({ tone: "success", message: "Deleted." });
      router.refresh();
      onClose();
    } else toast({ tone: "error", message: res.error });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={item.name}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={remove} className="mr-auto text-rose-600">
            <Trash2 className="size-4" /> Delete
          </Button>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={busy}>Save</Button>
        </>
      }
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-3">
          {item.type === "video" ? (
            <video src={item.url} controls muted className="w-full rounded-2xl bg-black" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.url} alt="" className="w-full rounded-2xl ring-1 ring-line" />
          )}
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
            {item.live ? <Badge tone="green">Published</Badge> : <Badge tone="neutral">Private</Badge>}
            {item.width ? `${item.width}×${item.height}` : item.type} · {fmtSize(item.sizeBytes)}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={checkUsage}>Where is this used?</Button>
            <Button size="sm" variant="secondary" onClick={() => replaceInput.current?.click()} loading={busy}>Replace file</Button>
            <input ref={replaceInput} type="file" accept={ACCEPT} className="hidden" onChange={(e) => replace(e.target.files?.[0])} />
          </div>
          {usage ? (
            usage.length ? (
              <ul className="list-disc pl-5 text-sm text-ink">{usage.map((u) => <li key={u}>{u}</li>)}</ul>
            ) : (
              <p className="text-sm text-muted">Not used anywhere right now.</p>
            )
          ) : null}
        </div>
        <div className="space-y-4">
          <Field label="Name" required>{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />}</Field>
          <Field label="Description">{(p) => <Textarea {...p} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />}</Field>
          <Field label="Tags" hint="Comma separated, e.g. burger, summer">{(p) => <Input {...p} value={tags} onChange={(e) => setTags(e.target.value)} />}</Field>
          <Field label="Folder">{(p) => <Input {...p} value={folder} onChange={(e) => setFolder(e.target.value)} maxLength={40} />}</Field>
          <p className="text-xs text-muted">“Replace file” keeps this item, so every screen, campaign and slide using it shows the new file.</p>
        </div>
      </div>
    </Dialog>
  );
}
