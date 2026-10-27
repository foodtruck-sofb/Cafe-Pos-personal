"use client";

import type { ComponentProps, ReactNode } from "react";
import { useId } from "react";
import { cn } from "@/lib/cn";

/** Shared focus treatment for text-like controls: lime border + soft ring (box-shadow, so no layout shift). */
export const controlFocus =
  "focus:border-lime-500 focus:outline-none focus:ring-3 focus:ring-lime-300/45";

/** Admin control height — matches Button size "md" so inputs, selects and buttons line up in toolbars. */
export const CONTROL_HEIGHT = "h-10";

const control = `w-full rounded-xl border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-muted/60 transition-[border-color,box-shadow,background-color] duration-150 hover:border-ink/20 ${controlFocus} disabled:bg-canvas disabled:text-muted/70 disabled:cursor-not-allowed aria-[invalid=true]:border-rose-500 aria-[invalid=true]:focus:ring-rose-500/15`;

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input {...props} className={cn(control, CONTROL_HEIGHT, className)} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea rows={3} {...props} className={cn(control, "py-2.5", className)} />;
}

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <select {...props} className={cn(control, CONTROL_HEIGHT, "pr-8 cursor-pointer", className)}>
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
        className="mt-0.5 size-4 shrink-0 cursor-pointer rounded-md border-line accent-[#151515]"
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
      <label htmlFor={id} className="block text-sm leading-5 font-medium text-ink-secondary">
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
    <div className={cn("grid grid-cols-1 gap-4 sm:gap-5", cols === 2 && "sm:grid-cols-2", cols === 3 && "sm:grid-cols-2 lg:grid-cols-3")}>
      {children}
    </div>
  );
}

