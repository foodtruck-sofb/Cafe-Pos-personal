"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FormGrid, Input, Select } from "@/components/ui/form";
import { Card, CardBody, CardHeader, Notice } from "@/components/ui/layout";
import { LANGUAGES, THEME_PALETTES, type KioskBehavior, type KioskTheme, type LanguageCode } from "@/lib/kiosk-config";
import { MediaPicker, useSaveSection } from "../studio-client";
import type { PickerMedia } from "../studio-data";

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-ink-secondary">{label}</p>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={cn("rounded-full px-4 py-2 text-sm font-medium transition", value === o.value ? "bg-ink text-white" : "bg-surface text-muted ring-1 ring-line hover:text-ink")}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ThemeBehaviorEditor(props: { theme: KioskTheme; behavior: KioskBehavior; media: PickerMedia[] }) {
  const [t, setT] = useState(props.theme);
  const [b, setB] = useState(props.behavior);
  const theme = useSaveSection("theme");
  const behavior = useSaveSection("behavior");
  const setTheme = <K extends keyof KioskTheme>(k: K, v: KioskTheme[K]) => setT((p) => ({ ...p, [k]: v }));
  const setBeh = <K extends keyof KioskBehavior>(k: K, v: KioskBehavior[K]) => setB((p) => ({ ...p, [k]: v }));
  const toggleIn = <V extends string>(list: V[], v: V) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader title="Theme & branding" description="Approved presets only — the Green Fork look is the default." />
        <CardBody className="space-y-5">
          <div>
            <p className="mb-1.5 text-sm font-medium text-ink-secondary">Color palette</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {(Object.keys(THEME_PALETTES) as KioskTheme["palette"][]).map((k) => {
                const p = THEME_PALETTES[k];
                return (
                  <button key={k} type="button" onClick={() => setTheme("palette", k)} aria-pressed={t.palette === k} className={cn("rounded-2xl p-3 text-left ring-1 transition", t.palette === k ? "ring-2 ring-lime-500" : "ring-line hover:ring-ink/30")}>
                    <span className="flex gap-1">{[p.bg, p.primary, p.accent, p.ink].map((c) => <span key={c} className="size-6 rounded-full ring-1 ring-black/10" style={{ background: c }} />)}</span>
                    <span className="mt-2 block text-xs font-semibold text-ink">{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <Choice label="Corners" value={t.radius} onChange={(v) => setTheme("radius", v)} options={[{ value: "soft", label: "Soft" }, { value: "round", label: "Round" }, { value: "pill", label: "Pill" }]} />
          <Choice label="Buttons" value={t.buttonStyle} onChange={(v) => setTheme("buttonStyle", v)} options={[{ value: "solid", label: "Solid" }, { value: "gradient", label: "Gradient" }]} />
          <Choice label="Headings font" value={t.font} onChange={(v) => setTheme("font", v)} options={[{ value: "display", label: "Display" }, { value: "sans", label: "Sans" }]} />
          <Choice label="Animation" value={t.animation} onChange={(v) => setTheme("animation", v)} options={[{ value: "full", label: "Full" }, { value: "subtle", label: "Subtle" }, { value: "off", label: "Off" }]} />
          <Choice label="Screen transitions" value={t.transition} onChange={(v) => setTheme("transition", v)} options={[{ value: "slide", label: "Slide" }, { value: "fade", label: "Fade" }, { value: "zoom", label: "Zoom" }]} />
          <Checkbox label="Show the chef mascot" checked={t.showMascot} onChange={(e) => setTheme("showMascot", e.target.checked)} />
          <MediaPicker label="Logo (optional)" value={t.logoMediaId} onChange={(id) => setTheme("logoMediaId", id)} media={props.media} accept="image" />
          <p className="text-xs text-muted">Customers who set “reduce motion” on the device always get minimal animation.</p>
          <div className="flex justify-end"><Button loading={theme.saving} onClick={() => theme.save(t)}>Save theme</Button></div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Screen behavior" description="Session, ordering options and privacy." />
        <CardBody className="space-y-5">
          <FormGrid>
            <Field label="Attract mode after (seconds idle)" hint="15–600 · on the welcome screen">{(p) => <Input {...p} type="number" min={15} max={600} value={b.attractAfterSeconds} onChange={(e) => setBeh("attractAfterSeconds", Number(e.target.value))} />}</Field>
            <Field label="Reset session after (seconds idle)" hint="30–600 · never during details, payment or submission">{(p) => <Input {...p} type="number" min={30} max={600} value={b.idleSeconds} onChange={(e) => setBeh("idleSeconds", Number(e.target.value))} />}</Field>
          </FormGrid>
          <div>
            <p className="mb-1.5 text-sm font-medium text-ink-secondary">Service modes</p>
            <div className="flex gap-4">
              <Checkbox label="Takeaway" checked={b.serviceModes.includes("takeaway")} onChange={() => setBeh("serviceModes", toggleIn(b.serviceModes, "takeaway"))} />
              <Checkbox label="Dine-in" checked={b.serviceModes.includes("dine_in")} onChange={() => setBeh("serviceModes", toggleIn(b.serviceModes, "dine_in"))} />
            </div>
          </div>
          <Choice label="Customer name" value={b.askName} onChange={(v) => setBeh("askName", v)} options={[{ value: "required", label: "Required (to call the order)" }, { value: "optional", label: "Optional" }]} />
          <div className="grid gap-1 sm:grid-cols-2">
            <Checkbox label="Promo codes on the kiosk" description="Uses the existing coupon engine" checked={b.couponsEnabled} onChange={(e) => setBeh("couponsEnabled", e.target.checked)} />
            <Checkbox label="Kitchen notes" checked={b.allowNotes} onChange={(e) => setBeh("allowNotes", e.target.checked)} />
            <Checkbox label="Show order tracking QR" checked={b.showTracking} onChange={(e) => setBeh("showTracking", e.target.checked)} />
            <Checkbox label="Large-text button" checked={b.largeTextToggle} onChange={(e) => setBeh("largeTextToggle", e.target.checked)} />
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium text-ink-secondary">Languages</p>
            <div className="flex flex-wrap gap-x-4">
              {(Object.keys(LANGUAGES) as LanguageCode[]).map((l) => (
                <Checkbox key={l} label={LANGUAGES[l]} checked={b.languages.includes(l)} onChange={() => setBeh("languages", toggleIn(b.languages, l))} />
              ))}
            </div>
            <Field label="Default language" className="mt-2">{(p) => <Select {...p} value={b.defaultLanguage} onChange={(e) => setBeh("defaultLanguage", e.target.value as LanguageCode)}>{b.languages.map((l) => <option key={l} value={l}>{LANGUAGES[l]}</option>)}</Select>}</Field>
            <p className="mt-1 text-xs text-muted">Translate screen text under Screens. Menu item names come from the menu.</p>
          </div>
          <Notice tone="amber">Receipt printing on the kiosk isn&apos;t available yet (needs a kiosk printer bridge). Payment methods are set per kiosk under Devices; online card payment isn&apos;t connected.</Notice>
          <div className="flex justify-end"><Button loading={behavior.saving} onClick={() => behavior.save(b)}>Save behavior</Button></div>
        </CardBody>
      </Card>
    </div>
  );
}
