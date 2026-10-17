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
      className={cn("flex flex-col items-center justify-center px-6 py-12 text-center text-sm text-muted", className)}
    >
      {icon ? <div className="mb-3 rounded-full bg-brand-50 p-3 text-brand-300">{icon}</div> : null}
      <h3 className="mb-1 font-semibold text-ink">{title}</h3>
      {description ? <p className="mt-0.5 text-xs leading-relaxed">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
