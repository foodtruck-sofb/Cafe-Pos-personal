"use client";

import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type BadgeTone = "neutral" | "green" | "amber" | "red" | "blue" | "violet";
export type BadgeVariant =
  | "default"
  | "brand"
  | "success"
  | "warn"
  | "error"
  | "muted"
  | "destructive";

export type BadgeSize = "sm" | "md" | "lg";

const tones: Record<BadgeTone, string> = {
  neutral: "bg-canvas-alt text-ink-secondary border-line",
  green: "bg-emerald-50 text-emerald-800 border-emerald-200/80",
  amber: "bg-amber-50 text-amber-800 border-amber-200/80",
  red: "bg-rose-50 text-rose-700 border-rose-200/80",
  blue: "bg-sky-50 text-sky-800 border-sky-200/80",
  violet: "bg-purple-50 text-purple-800 border-purple-200/80",
};

const variantToTone: Record<BadgeVariant, BadgeTone> = {
  default: "neutral",
  brand: "green",
  success: "green",
  warn: "amber",
  error: "red",
  muted: "neutral",
  destructive: "red",
};

const sizes: Record<BadgeSize, string> = {
  sm: "px-2 py-0.5 text-[10px] font-semibold leading-none",
  md: "px-2.5 py-1 text-xs font-semibold leading-none",
  lg: "px-3 py-1.5 text-sm font-semibold leading-none",
};

export type BadgeProps = ComponentPropsWithRef<"span"> & {
  variant?: BadgeVariant;
  tone?: BadgeTone;
  size?: BadgeSize;
  children?: ReactNode;
  className?: string;
};

export function Badge({
  variant,
  tone,
  size = "md",
  className,
  children,
  ...props
}: BadgeProps) {
  const activeTone = tone ?? (variant ? variantToTone[variant] : "neutral");

  return (
    <span
      {...props}
      className={cn(
        "inline-flex items-center justify-center gap-1 rounded-full border shadow-xs whitespace-nowrap tracking-wide ft-press transition-colors",
        sizes[size],
        tones[activeTone],
        className,
      )}
    >
      {children}
    </span>
  );
}
