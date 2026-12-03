"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { parseKioskConfig } from "@/lib/kiosk-config";
import type { KioskRuntime } from "@/server/services/kiosk/config";

const CACHE_KEY = "ft-kiosk-runtime";
const POLL_MS = 60_000;

function readCache(): KioskRuntime | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const r = JSON.parse(raw) as KioskRuntime;
    return { ...r, config: parseKioskConfig(r.config) };
  } catch {
    return null;
  }
}

/**
 * Published kiosk content, kept fresh without redeploys. New content is held back until `canApply` is true
 * (welcome/attract), so a customer mid-order never sees the screen change. The last valid content is cached
 * for network outages. Drafts (editor preview) are never cached.
 */
export function useKioskRuntime(initial: KioskRuntime, canApply: boolean, preview: boolean) {
  const [runtime, setRuntime] = useState(initial);
  const [offline, setOffline] = useState(false);
  // Re-render when new content arrives so the apply effect runs.
  const [, setArrivals] = useState(0);
  const pending = useRef<KioskRuntime | null>(null);
  const currentStamp = useRef(initial.stamp);
  useEffect(() => {
    currentStamp.current = runtime.stamp;
  }, [runtime.stamp]);

  const fetchLatest = useCallback(async () => {
    try {
      const res = await fetch(`/api/kiosk/config${preview ? "?preview=draft" : ""}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const next = (await res.json()) as KioskRuntime;
      next.config = parseKioskConfig(next.config); // reject malformed content: keep the previous valid one
      setOffline(false);
      if (!preview) {
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(next));
        } catch {
          /* storage full or blocked: caching is best-effort */
        }
      }
      pending.current = next.stamp !== currentStamp.current ? next : null;
      if (pending.current) setArrivals((n) => n + 1);
    } catch {
      setOffline(true);
    }
  }, [preview]);

  // A kiosk that booted while the server was unreachable falls back to the cached content.
  useEffect(() => {
    if (preview || initial.source !== "default") return;
    const cached = readCache();
    if (!cached || cached.source !== "live") return;
    pending.current = cached;
    const tm = setTimeout(() => setArrivals((n) => n + 1), 0);
    return () => clearTimeout(tm);
  }, [initial.source, preview]);

  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void fetchLatest();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [fetchLatest]);

  useEffect(() => {
    if (!canApply || !pending.current) return;
    const next = pending.current;
    pending.current = null;
    const t = setTimeout(() => setRuntime((cur) => (cur.stamp === next.stamp ? cur : next)), 0);
    return () => clearTimeout(t);
  });

  return { runtime, offline };
}
