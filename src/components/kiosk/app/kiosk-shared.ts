import type { CSSProperties } from "react";
import { THEME_PALETTES, screenText, type KioskConfig, type KioskScreens } from "@/lib/kiosk-config";
import type { KioskRuntime } from "@/server/services/kiosk/config";

export type Step = "attract" | "welcome" | "menu" | "cart" | "details" | "payment" | "confirmation" | "failed" | "maintenance";

/** Steps where an idle reset or a content refresh would interrupt a customer mid-payment. */
export const PROTECTED_STEPS: Step[] = ["details", "payment"];

export type Texts = <S extends keyof KioskScreens>(screen: S, field: keyof KioskScreens[S] & string) => string;

export function makeTexts(config: KioskConfig, language: string): Texts {
  return (screen, field) => screenText(config, screen, field, language);
}

export function mediaUrl(runtime: KioskRuntime, id: string | null | undefined): { url: string; type: "image" | "video" } | null {
  if (!id) return null;
  const m = runtime.media[id];
  return m ? { url: m.url, type: m.type } : null;
}

const RADIUS = { soft: ["0.75rem", "1rem", "1.25rem"], round: ["1rem", "1.5rem", "2rem"], pill: ["1.25rem", "2rem", "2.75rem"] } as const;

/** Bounded theme → CSS variables (the same tokens the kiosk components already use). */
export function themeStyle(config: KioskConfig): CSSProperties {
  const p = THEME_PALETTES[config.theme.palette];
  const [xl, xxl, xxxl] = RADIUS[config.theme.radius];
  return {
    ["--color-canvas" as string]: p.bg,
    ["--color-surface" as string]: p.surface,
    ["--color-ink" as string]: p.ink,
    ["--color-ink-secondary" as string]: "#4a5d52",
    ["--color-muted" as string]: "#5e7367",
    ["--color-brand-800" as string]: p.primary,
    ["--color-brand-700" as string]: p.primary,
    ["--color-accent-400" as string]: p.accent,
    ["--color-accent-300" as string]: p.accent,
    ["--radius-xl" as string]: xl,
    ["--radius-2xl" as string]: xxl,
    ["--radius-3xl" as string]: xxxl,
    ...(config.theme.font === "sans" ? { ["--font-display" as string]: "var(--font-sans)" } : {}),
    background: p.bg,
    color: p.ink,
  };
}
