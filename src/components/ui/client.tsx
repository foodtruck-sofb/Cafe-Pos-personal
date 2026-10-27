"use client";

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { AlertCircle, CheckCircle2, Info, Search, X } from "lucide-react";
import { Button } from "./button";
import { controlFocus } from "./form";
import { cn } from "@/lib/cn";

/* ---------------- Toasts ---------------- */

type Toast = { id: number; tone: "success" | "error" | "info"; message: string };
const ToastCtx = createContext<(t: Omit<Toast, "id">) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    // Newest three only, so a burst of toasts never builds a wall over the page.
    setToasts((prev) => [...prev, { ...t, id }].slice(-3));
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), t.tone === "error" ? 7000 : 3800);
  }, []);

  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[calc(0.75rem+env(safe-area-inset-top,0px))] z-[100] flex flex-col items-center gap-2 px-4 sm:items-end sm:pr-6">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className={cn(
              "ft-toast pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl border px-4 py-3 text-sm text-white shadow-xl backdrop-blur-md",
              t.tone === "success" && "bg-brand-900/95 border-brand-700/80 text-brand-50",
              t.tone === "error" && "bg-rose-950/95 border-rose-800/80 text-rose-50",
              t.tone === "info" && "bg-stone-900/95 border-stone-700/80 text-stone-50",
            )}
          >
            {t.tone === "success" && <CheckCircle2 className="size-4 shrink-0 text-emerald-400" />}
            {t.tone === "error" && <AlertCircle className="size-4 shrink-0 text-rose-400" />}
            {t.tone === "info" && <Info className="size-4 shrink-0 text-sky-400" />}
            <span className="flex-1 text-xs sm:text-sm font-medium leading-snug">{t.message}</span>
            <button
              aria-label="Dismiss"
              type="button"
              onClick={() => setToasts((p) => p.filter((x) => x.id !== t.id))}
              className="grid size-7 shrink-0 place-items-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white transition-colors"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

/* ---------------- Server action runner ---------------- */

export type ActionResultLike<T = unknown> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

/**
 * Runs a server action with pending state, toasts, field errors and router refresh.
 * Prevents double submission while pending.
 */
export function useAction<I, T>(
  fn: (input: I) => Promise<ActionResultLike<T>>,
  opts: { success?: string | ((data: T) => string); onSuccess?: (data: T) => void; refresh?: boolean } = {},
) {
  const toast = useToast();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const inFlight = useRef(false);

  const run = useCallback(
    (input: I) =>
      new Promise<ActionResultLike<T>>((resolve) => {
        if (inFlight.current) return;
        inFlight.current = true;
        startTransition(async () => {
          try {
            const res = await fn(input);
            if (res.ok) {
              setFieldErrors({});
              const msg = typeof opts.success === "function" ? opts.success(res.data) : opts.success;
              if (msg) toast({ tone: "success", message: msg });
              opts.onSuccess?.(res.data);
              if (opts.refresh !== false) router.refresh();
            } else {
              setFieldErrors(res.fieldErrors ?? {});
              toast({ tone: "error", message: res.error });
            }
            resolve(res);
          } catch {
            const res = { ok: false as const, error: "Network error — check your connection and try again." };
            toast({ tone: "error", message: res.error });
            resolve(res);
          } finally {
            inFlight.current = false;
          }
        });
      }),
    [fn, opts, router, toast],
  );
  return { run, pending, fieldErrors, setFieldErrors };
}

/* ---------------- Dialog ---------------- */

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      // React propagates close/cancel from a nested dialog (e.g. a picker inside a form) up the component tree;
      // only react to this dialog's own events.
      onClose={(e) => e.target === e.currentTarget && onClose()}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      className={cn(
        "m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] sm:w-[calc(100%-2rem)] overflow-hidden rounded-3xl border-0 bg-surface p-0 text-ink shadow-[0_40px_80px_-30px_rgba(0,0,0,0.5)] backdrop:bg-black/40 backdrop:backdrop-blur-sm ft-scale-in",
        size === "sm" && "max-w-sm",
        size === "md" && "max-w-lg",
        size === "lg" && "max-w-2xl",
        size === "xl" && "max-w-4xl",
      )}
    >
      {open ? (
        <div className="flex max-h-[92dvh] flex-col">
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line/80 px-4 py-4 sm:px-6 sm:py-5">
            <div className="min-w-0 pt-1">
              <h2 id={titleId} className="text-base sm:text-lg leading-snug font-bold tracking-tight text-ink break-words font-[family-name:var(--font-display)]">{title}</h2>
              {description ? <p id={descId} className="mt-1 text-xs text-muted leading-relaxed">{description}</p> : null}
            </div>
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="grid size-9 shrink-0 place-items-center rounded-full text-muted ring-1 ring-line transition-colors hover:bg-[#151515] hover:text-white hover:ring-[#151515]"
            >
              <X className="size-4.5" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">{children}</div>
          {footer ? (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line/80 bg-surface-subtle px-4 py-3 sm:px-6 sm:py-4">
              {footer}
            </div>
          ) : null}
        </div>
      ) : null}
    </dialog>
  );
}

/** A button that asks for confirmation before running a (destructive / financial) action. */
export function ConfirmButton<T>({
  action,
  input,
  label,
  title,
  description,
  confirmLabel = "Confirm",
  variant = "secondary",
  confirmVariant = "danger",
  size = "md",
  success,
  requireReason,
  className,
  onDone,
}: {
  action: (input: never) => Promise<ActionResultLike<T>>;
  input: Record<string, unknown>;
  label: ReactNode;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "accent";
  confirmVariant?: "primary" | "danger" | "accent";
  size?: "sm" | "md" | "lg";
  success?: string;
  requireReason?: boolean;
  className?: string;
  onDone?: (data: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { run, pending } = useAction(action as (i: Record<string, unknown>) => Promise<ActionResultLike<T>>, {
    success,
    onSuccess: (d) => {
      setOpen(false);
      onDone?.(d);
    },
  });

  return (
    <>
      <Button variant={variant} size={size} className={className} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        description={description}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant={confirmVariant}
              loading={pending}
              disabled={requireReason && reason.trim().length < 3}
              onClick={() => run(requireReason ? { ...input, reason } : input)}
            >
              {confirmLabel}
            </Button>
          </>
        }
      >
        {requireReason ? (
          <label className="block">
            <span className="block text-sm leading-5 font-medium text-ink-secondary">Reason <span className="font-normal text-muted">(required, recorded in the audit log)</span></span>
            <textarea
              className={cn("mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink", controlFocus)}
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        ) : (
          <p className="text-xs text-muted leading-relaxed">This action will be permanently recorded in the immutable audit log.</p>
        )}
      </Dialog>
    </>
  );
}

/* ---------------- URL-driven search & filters ---------------- */

export function SearchBox({ placeholder = "Search…", param = "q", className }: { placeholder?: string; param?: string; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [value, setValue] = useState(sp.get(param) ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const push = (v: string) => {
    const next = new URLSearchParams(sp.toString());
    if (v) next.set(param, v);
    else next.delete(param);
    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`);
  };

  return (
    <div className={cn("relative w-full sm:w-72", className)}>
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          if (timer.current) clearTimeout(timer.current);
          const v = e.target.value;
          timer.current = setTimeout(() => push(v), 250);
        }}
        className={cn("h-10 w-full rounded-full border border-line bg-surface pr-9 pl-10 text-sm text-ink placeholder:text-muted/70 transition-[border-color,box-shadow] hover:border-ink/20 [&::-webkit-search-cancel-button]:appearance-none", controlFocus)}
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            setValue("");
            push("");
          }}
          className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-canvas hover:text-ink"
          aria-label="Clear search"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

export function FilterSelect({
  param,
  label,
  options,
  className,
}: {
  param: string;
  label: string;
  options: { value: string; label: string }[];
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();

  return (
    <select
      aria-label={label}
      value={sp.get(param) ?? ""}
      onChange={(e) => {
        const next = new URLSearchParams(sp.toString());
        if (e.target.value) next.set(param, e.target.value);
        else next.delete(param);
        next.delete("page");
        router.replace(`${pathname}?${next.toString()}`);
      }}
      className={cn(
        "h-10 max-w-full min-w-0 cursor-pointer truncate rounded-full border border-line bg-surface pr-8 pl-4 text-xs sm:text-sm font-medium text-ink transition-[border-color,box-shadow] hover:border-ink/20",
        controlFocus,
        className,
      )}
    >
      <option value="">{label}: all</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function ActiveFilterChips({
  labels = {},
  excludeParams = ["sort", "dir", "page", "pageSize"],
  className,
}: {
  labels?: Record<string, string | Record<string, string>>;
  excludeParams?: string[];
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();

  const active = Array.from(sp.entries()).filter(
    ([k, v]) => !excludeParams.includes(k) && v !== "" && v !== undefined && v !== null,
  );

  if (active.length === 0) return null;

  const removeParam = (param: string) => {
    const next = new URLSearchParams(sp.toString());
    next.delete(param);
    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`);
  };

  const clearAll = () => {
    const next = new URLSearchParams(sp.toString());
    for (const [k] of active) next.delete(k);
    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`);
  };

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5 pt-1 text-xs", className)}>
      <span className="font-semibold text-muted">Active filters:</span>
      {active.map(([key, val]) => {
        let label = key;
        let displayVal = val;
        const config = labels[key];
        if (typeof config === "string") {
          label = config;
        } else if (typeof config === "object" && config[val]) {
          displayVal = config[val];
        }
        return (
          <span
            key={key}
            className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50/80 px-2.5 py-1 font-medium text-brand-900 shadow-2xs"
          >
            <span className="capitalize text-muted">{label}:</span>
            <span className="font-bold">{displayVal}</span>
            <button
              type="button"
              onClick={() => removeParam(key)}
              aria-label={`Remove filter ${label}`}
              className="-mr-1 grid size-5 place-items-center rounded-full hover:bg-brand-200 text-brand-800 transition-colors"
            >
              <X className="size-3" />
            </button>
          </span>
        );
      })}
      <button
        type="button"
        onClick={clearAll}
        className="ml-1 text-xs font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-900 cursor-pointer"
      >
        Clear all
      </button>
    </div>
  );
}


