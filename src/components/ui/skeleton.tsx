"use client";

import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/cn";

/**
 * Loading skeleton. Respects prefers-reduced-motion (animation disabled via globals.css).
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
      className={cn("animate-pulse rounded-lg bg-brand-100/40 flex-shrink-0", className)}
      style={{ width, height }}
    />
  );
}
