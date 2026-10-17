"use client";

import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/cn";

/**
 * Loading skeleton. Respects prefers-reduced-motion (animation disabled via globals.css).
 * Uses a shimmer overlay for premium loading states.
 */
export function Skeleton({
  className,
  width = "100%",
  height = "1rem",
  ...props
}: ComponentPropsWithRef<"div"> & { width?: string; height?: string; className?: string }) {
  return (
    <div
      {...props}
      className={cn("relative overflow-hidden rounded-lg bg-brand-100/40 flex-shrink-0 ft-shimmer", className)}
      style={{ width, height }}
    />
  );
}
