import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "accent";
type Size = "sm" | "md" | "lg" | "xl";

const variants: Record<Variant, string> = {
  primary:
    "bg-brand-800 text-white border border-brand-900/60 hover:bg-brand-900 shadow-[0_1px_2px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.18)] active:bg-brand-950 disabled:bg-brand-300 disabled:border-transparent disabled:text-brand-100",
  secondary:
    "bg-surface text-ink border border-line hover:bg-brand-50/70 hover:border-brand-300/80 hover:text-brand-900 shadow-[0_1px_2px_rgba(0,0,0,0.03)] active:bg-brand-100/50 disabled:bg-canvas disabled:border-line disabled:text-muted",
  ghost:
    "text-ink hover:bg-brand-50/70 hover:text-brand-900 active:bg-brand-100/50 disabled:text-muted disabled:bg-transparent",
  danger:
    "bg-rose-600 text-white border border-rose-700/80 hover:bg-rose-700 shadow-[0_1px_2px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.2)] active:bg-rose-800 disabled:bg-rose-300 disabled:border-transparent",
  accent:
    "bg-accent-500 text-white border border-accent-600/80 hover:bg-accent-600 shadow-[0_1px_2px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.2)] active:bg-accent-700 disabled:bg-accent-200 disabled:border-transparent disabled:text-accent-100",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-xs gap-1.5 rounded-lg",
  md: "h-10 px-4 text-sm gap-2 rounded-xl",
  lg: "h-12 px-5 text-base gap-2.5 rounded-xl font-semibold",
  xl: "h-14 px-6 text-lg gap-3 rounded-2xl font-bold",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(
    "inline-flex items-center justify-center font-medium transition-all select-none cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ft-press ft-transition tracking-tight",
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
      {loading ? <Spinner className="size-4 shrink-0" /> : null}
      {children}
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

