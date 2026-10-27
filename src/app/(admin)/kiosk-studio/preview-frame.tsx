"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

export const PREVIEW_SIZES = {
  landscape: { w: 1280, h: 800 },
  portrait: { w: 800, h: 1280 },
} as const;

/**
 * Real kiosk render of the draft, scaled into a device bezel. Non-interactive by default (single screen);
 * `interactive` lets an editor walk the whole customer journey (ordering stays disabled in preview).
 */
export function KioskPreviewFrame({ screen, lang, orientation, interactive = false }: { screen?: string; lang?: string; orientation: keyof typeof PREVIEW_SIZES; interactive?: boolean }) {
  const { w, h } = PREVIEW_SIZES[orientation];
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / w));
    ro.observe(el);
    return () => ro.disconnect();
  }, [w]);
  const qs = new URLSearchParams({ preview: "draft", embed: "1", ...(screen ? { screen } : {}), ...(lang ? { lang } : {}) });
  return (
    <div className="mx-auto w-full" style={{ maxWidth: orientation === "landscape" ? 760 : 400 }}>
      <div className="rounded-[1.75rem] bg-ink p-2.5 shadow-xl">
        <div ref={box} className="relative w-full overflow-hidden rounded-[1.25rem] bg-white" style={{ aspectRatio: `${w} / ${h}` }}>
          {scale ? (
            <iframe
              title="Kiosk preview"
              src={`/kiosk?${qs}`}
              className={cn("absolute top-0 left-0 origin-top-left border-0", !interactive && "pointer-events-none")}
              style={{ width: w, height: h, transform: `scale(${scale})` }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
