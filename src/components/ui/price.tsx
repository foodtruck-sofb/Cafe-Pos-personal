"use client";

import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";

export type PriceVariant = "default" | "bold" | "muted" | "accent" | "brand";

const baseStyles = "tabular-nums leading-none";

const variants: Record<PriceVariant, string> = {
  default: "text-ink",
  bold: "font-bold text-brand-900",
  muted: "text-muted font-medium",
  accent: "font-bold text-accent-600",
  brand: "font-bold text-brand-700",
};

export interface PriceProps {
  paise: number;
  currency?: string;
  locale?: string;
  variant?: PriceVariant;
  className?: string;
}

export function Price({ paise, currency = "INR", locale = "en-IN", variant = "default", className }: PriceProps) {
  const text = formatMoney(paise, currency, locale);
  return <span {...{ className: cn(baseStyles, variants[variant], className), "aria-label": text }}>{text}</span>;
}
