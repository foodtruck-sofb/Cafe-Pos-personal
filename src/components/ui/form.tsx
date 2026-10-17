"use client";

import type { ComponentProps, ReactNode } from "react";
import { useId } from "react";
import { cn } from "@/lib/cn";

const control =
  "w-full rounded-xl border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-muted/60 shadow-[0_1px_2px_rgba(0,0,0,0.02),inset_0_1px_1px_rgba(0,0,0,0.015)] transition-all duration-150 focus:border-brand-600 focus:outline-none focus:ring-3 focus:ring-brand-500/15 disabled:bg-canvas disabled:text-muted/70 disabled:cursor-not-allowed aria-[invalid=true]:border-rose-500 aria-[invalid=true]:focus:ring-rose-500/15";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input {...props} className={cn(control, "h-10", className)} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea rows={3} {...props} className={cn(control, "py-2.5", className)} />;
}

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <select {...props} className={cn(control, "h-10 pr-9 bg-[right_0.75rem_center] cursor-pointer", className)}>
      {children}
    </select>
  );
}

export function Checkbox({ label, description, className, ...props }: ComponentProps<"input"> & { label: ReactNode; description?: ReactNode }) {
  const id = useId();
  return (
    <label htmlFor={props.id ?? id} className={cn("flex cursor-pointer items-start gap-3 py-1 select-none", className)}>
      <input
        id={props.id ?? id}
        type="checkbox"
        {...props}
        className="mt-0.5 size-4 rounded-md border-line text-brand-700 accent-brand-700 focus:ring-2 focus:ring-brand-500/20 cursor-pointer"
      />
      <span className="text-sm">
        <span className="font-medium text-ink">{label}</span>
        {description ? <span className="block text-xs text-muted mt-0.5 leading-relaxed">{description}</span> : null}
      </span>
    </label>
  );
}

/** Label + control + hint + error, with ids wired for screen readers. */
export function Field({
  label,
  hint,
  error,
  required,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | string[];
  required?: boolean;
  className?: string;
  children: (props: { id: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) => ReactNode;
}) {
  const id = useId();
  const err = Array.isArray(error) ? error[0] : error;
  const describedBy = [hint ? `${id}-hint` : null, err ? `${id}-err` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-xs font-semibold uppercase tracking-wider text-muted">
        {label}
        {required ? <span className="text-rose-600 font-bold"> *</span> : null}
      </label>
      {children({ id, "aria-invalid": err ? true : undefined, "aria-describedby": describedBy })}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted leading-relaxed">
          {hint}
        </p>
      ) : null}
      {err ? (
        <p id={`${id}-err`} className="text-xs font-medium text-rose-600" role="alert">
          {err}
        </p>
      ) : null}
    </div>
  );
}

export function FormGrid({ children, cols = 2 }: { children: ReactNode; cols?: 1 | 2 | 3 }) {
  return (
    <div className={cn("grid gap-4 sm:gap-5", cols === 2 && "sm:grid-cols-2", cols === 3 && "sm:grid-cols-2 lg:grid-cols-3")}>
      {children}
    </div>
  );
}

