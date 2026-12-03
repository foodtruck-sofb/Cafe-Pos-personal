"use client";

import type { ComponentProps } from "react";
import { useEffect, useState } from "react";
import { Check, Copy, Eye, EyeOff, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";
import { generateStrongPassword } from "@/lib/password";
import { Button } from "./button";
import { Input } from "./form";

export function PasswordInput({
  value,
  onValueChange,
  onChange,
  allowGenerate = false,
  className,
  ...props
}: Omit<ComponentProps<"input">, "type" | "value"> & {
  value: string;
  onValueChange?: (value: string) => void;
  allowGenerate?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  const hasValue = value.length > 0;

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    if (!hasValue) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      // Clipboard API may be unavailable in insecure contexts.
    }
  }

  function handleGenerate() {
    const next = generateStrongPassword();
    onValueChange?.(next);
    setVisible(true);
    setCopied(false);
  }

  return (
    <div className="flex items-center gap-2">
      <div className="relative flex-1">
        <Input
          {...props}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => {
            onChange?.(e);
            onValueChange?.(e.target.value);
          }}
          className={cn(hasValue ? "pr-18" : "pr-10", visible && "font-mono", className)}
        />
        <div className="absolute inset-y-0 right-1.5 flex items-center gap-0.5">
          {hasValue ? (
            <button
              type="button"
              onClick={handleCopy}
              aria-label={copied ? "Copied password" : "Copy password"}
              title={copied ? "Copied!" : "Copy password"}
              className="grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-canvas-alt hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-500 cursor-pointer"
            >
              {copied ? <Check className="size-3.5 text-brand-600" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Hide password" : "Show password"}
            title={visible ? "Hide password" : "Show password"}
            className="grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-canvas-alt hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-500 cursor-pointer"
          >
            {visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
          </button>
        </div>
      </div>
      {allowGenerate ? (
        <Button type="button" variant="secondary" size="md" onClick={handleGenerate} className="shrink-0">
          <Sparkles className="size-3.5" aria-hidden />
          Generate
        </Button>
      ) : null}
    </div>
  );
}
