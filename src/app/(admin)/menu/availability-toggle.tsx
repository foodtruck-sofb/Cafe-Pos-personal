"use client";

import { useAction } from "@/components/ui/client";
import { cn } from "@/lib/cn";
import { availabilityAction } from "./actions";

/** One-tap "86" switch: marks an item sold out without touching its history. */
export function AvailabilityToggle({ productId, available, reason }: { productId: string; available: boolean; reason: string | null }) {
  const { run, pending } = useAction(availabilityAction, { success: available ? "Marked unavailable." : "Marked available." });
  return (
    <button
      role="switch"
      aria-checked={available}
      aria-label={available ? "Available — tap to mark sold out" : `Unavailable (${reason ?? "sold out"}) — tap to make available`}
      disabled={pending}
      onClick={() => run({ productId, isAvailable: !available, reason: available ? "Sold out" : undefined })}
      className="inline-flex items-center gap-2 text-sm"
    >
      <span className={cn("relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors", available ? "bg-brand-600" : "bg-gray-300")}>
        <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-transform", available ? "translate-x-5" : "translate-x-0.5")} />
      </span>
      {!available ? <span className="text-xs text-muted">{reason ?? "Sold out"}</span> : null}
    </button>
  );
}
