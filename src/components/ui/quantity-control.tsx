"use client";

import { Minus, Plus } from "lucide-react";
import { Button } from "./button";
import { cn } from "@/lib/cn";

export interface QuantityControlProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
  label?: string;
  className?: string;
}

const sizes: Record<string, string> = {
  sm: "h-8 size-7 text-xs",
  md: "h-10 size-9 text-sm",
  lg: "h-12 size-10 text-base",
};

export function QuantityControl({
  value,
  onChange,
  min = 1,
  max = 99,
  size = "md",
  disabled = false,
  label = "Quantity",
  className,
}: QuantityControlProps) {
  const decrement = () => {
    if (value <= min) return;
    onChange(value - 1);
  };
  const increment = () => {
    if (value >= max) return;
    onChange(value + 1);
  };

  return (
    <div
      className={cn("inline-flex items-center gap-1 rounded-xl border border-line bg-surface ft-transition", className)}
      role="group"
      aria-label={label}
    >
      <Button
        variant="secondary"
        size={size}
        disabled={disabled || value <= min}
        onClick={decrement}
        aria-label={`Decrease ${label}`}
        className={cn("shrink-0 p-0", sizes[size])}
      >
        <Minus className="size-4" />
      </Button>
      <span
        className={cn("tabular-nums min-w-[1.75rem] text-center font-semibold text-ink", value >= max ? "text-brand-700" : undefined)}
        aria-live="polite"
      >
        {value}
      </span>
      <Button
        variant="secondary"
        size={size}
        disabled={disabled || value >= max}
        onClick={increment}
        aria-label={`Increase ${label}`}
        className={cn("shrink-0 p-0", sizes[size])}
      >
        <Plus className="size-4" />
      </Button>
    </div>
  );
}
