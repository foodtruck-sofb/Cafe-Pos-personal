"use client";

import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/cn";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactElement;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps & ComponentPropsWithRef<"div">) {
  return (
    <div
      className={cn("flex flex-col items-center justify-center px-6 py-12 text-center text-sm text-muted ft-fade-in", className)}
    >
      {icon ? (
        <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-700 shadow-sm ft-bounce-once">
          {icon}
        </div>
      ) : null}
      <p className="mb-1 text-base font-semibold text-ink">{title}</p>
      {description ? <p className="mt-0.5 max-w-md text-xs sm:text-sm text-muted leading-relaxed">{description}</p> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
