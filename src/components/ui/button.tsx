import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "accent";
type Size = "sm" | "md" | "lg" | "xl";

const variants: Record<Variant, string> = {
  primary:
    "bg-brand-800 text-white border border-brand-900/60 hover:bg-black shadow-[0_6px_16px_-8px_rgba(0,0,0,0.5)] active:bg-brand-950 disabled:bg-canvas-alt disabled:border-transparent disabled:text-muted disabled:shadow-none",
  secondary:
    "bg-surface text-ink border border-line hover:bg-lime-50 hover:border-lime-300 hover:text-brand-900 shadow-[0_1px_2px_rgba(0,0,0,0.03)] active:bg-brand-100/50 disabled:bg-canvas disabled:border-line disabled:text-muted disabled:shadow-none",
  ghost:
    "text-ink-secondary hover:bg-brand-50/60 hover:text-brand-900 active:bg-brand-100/50 disabled:text-muted disabled:bg-transparent disabled:opacity-60 disabled:shadow-none",
  danger:
    "bg-rose-600 text-white border border-rose-700/80 hover:bg-rose-700 shadow-[0_1px_2px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.2)] active:bg-rose-800 disabled:bg-rose-300 disabled:border-transparent disabled:text-rose-100 disabled:shadow-none",
  accent:
    "bg-lime-300 text-brand-800 border border-lime-400 hover:bg-lime-400 active:bg-lime-500 disabled:bg-lime-100 disabled:border-transparent disabled:text-muted disabled:shadow-none",
};

const sizes: Record<Size, string> = {
  sm: "min-h-8 px-3.5 py-1.5 text-xs gap-1.5 rounded-full",
  md: "min-h-10 px-4.5 py-2 text-sm gap-2 rounded-full",
  lg: "min-h-12 px-6 py-2.5 text-base gap-2.5 rounded-full font-semibold",
  xl: "min-h-14 px-7 py-3 text-lg gap-3 rounded-full font-bold",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(
    // Variants own their disabled colours; no blanket opacity so disabled primary stays legible.
    // The size gap is the only icon-to-label spacing: stray mr-*/ml-* on child icons are zeroed.
    "relative inline-flex items-center justify-center text-center leading-snug font-medium transition-all select-none cursor-pointer disabled:cursor-not-allowed ft-press ft-transition tracking-tight [&_svg]:shrink-0 [&>svg]:m-0",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-brand-600",
    variants[variant],
    sizes[size],
    className,
  );
}

export function Button({
  variant,
  size,
  className,
  loading,
  children,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: Size; loading?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass(variant, size, className)}
    >
      {/* Label stays in the layout (just hidden) so the button keeps its width while loading. */}
      <span className={cn("contents", loading && "invisible")}>{children}</span>
      {loading ? (
        <span className="absolute inset-0 grid place-items-center">
          <Spinner className="size-4" />
          <span className="sr-only">Loading</span>
        </span>
      ) : null}
    </button>
  );
}

export function LinkButton({
  href,
  variant,
  size,
  className,
  children,
  ...rest
}: { href: string; variant?: Variant; size?: Size; className?: string; children: ReactNode } & Omit<ComponentProps<typeof Link>, "href" | "className">) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)} {...rest}>
      {children}
    </Link>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block animate-spin rounded-full border-2 border-current border-r-transparent", className)}
    />
  );
}
