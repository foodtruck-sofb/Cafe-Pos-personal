"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Film, ImageIcon, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Dialog, useToast } from "@/components/ui/client";
import type { PickerMedia } from "./studio-data";
import { saveSectionAction } from "./actions";
import type { KioskConfig } from "@/lib/kiosk-config";

/** Saves one draft section and refreshes server data. */
export function useSaveSection<K extends keyof KioskConfig>(section: K) {
  const toast = useToast();
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const save = async (value: KioskConfig[K]) => {
    setSaving(true);
    const res = await saveSectionAction({ section, value });
    setSaving(false);
    if (res.ok) {
      toast({ tone: "success", message: "Draft saved. Publish to put it on the kiosks." });
      router.refresh();
      return true;
    }
    toast({ tone: "error", message: res.error });
    return false;
  };
  return { save, saving };
}

export function MediaThumb({ media, className }: { media: PickerMedia | undefined; className?: string }) {
  if (!media) return <span className={cn("grid place-items-center bg-canvas-alt text-muted", className)}><ImageIcon className="size-5" /></span>;
  if (media.type === "video" && !media.thumb) return <span className={cn("grid place-items-center bg-ink text-white", className)}><Film className="size-5" /></span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={media.thumb ?? media.url} alt="" className={cn("object-cover", className)} />;
}

/** Choose a file from the media library (or none). */
export function MediaPicker({
  label,
  value,
  onChange,
  media,
  accept = "any",
}: {
  label: string;
  value: string | null | undefined;
  onChange: (id: string | null) => void;
  media: PickerMedia[];
  accept?: "image" | "video" | "any";
}) {
  const [open, setOpen] = useState(false);
  const current = media.find((m) => m.id === value);
  const choices = media.filter((m) => accept === "any" || m.type === accept);
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-ink-secondary">{label}</p>
      <div className="flex items-center gap-3">
        <MediaThumb media={current} className="size-16 shrink-0 rounded-2xl ring-1 ring-line" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-ink">{current ? current.name : value ? "Missing file" : "None"}</p>
          {current?.width ? <p className="text-xs text-muted">{current.width}×{current.height}</p> : null}
        </div>
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
          Choose
        </Button>
        {value ? (
          <button type="button" aria-label={`Clear ${label}`} onClick={() => onChange(null)} className="grid size-8 place-items-center rounded-full text-muted ring-1 ring-line hover:text-ink">
            <X className="size-4" />
          </button>
        ) : null}
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title={label} description="Upload new files under Media." size="xl">
        {choices.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">No {accept === "any" ? "" : `${accept} `}files yet. Upload them under Kiosk Studio › Media.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {choices.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(m.id);
                    setOpen(false);
                  }}
                  className={cn("group relative block w-full overflow-hidden rounded-2xl text-left ring-1 transition hover:-translate-y-0.5", m.id === value ? "ring-2 ring-lime-500" : "ring-line")}
                >
                  <MediaThumb media={m} className="aspect-video w-full" />
                  <span className="block truncate px-2.5 py-2 text-xs font-medium text-ink">{m.name}</span>
                  {m.id === value ? <Check className="absolute top-2 right-2 size-5 rounded-full bg-lime-300 p-0.5 text-ink" /> : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Dialog>
    </div>
  );
}
