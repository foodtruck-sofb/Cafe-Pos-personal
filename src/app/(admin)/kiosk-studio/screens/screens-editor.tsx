"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { Card, CardBody, CardHeader } from "@/components/ui/layout";
import { LANGUAGES, type KioskConfig, type KioskScreens, type LanguageCode } from "@/lib/kiosk-config";
import { MediaPicker, useSaveSection } from "../studio-client";
import type { PickerMedia } from "../studio-data";
import { KioskPreviewFrame } from "../preview-frame";

type FieldDef = { key: string; label: string; kind: "text" | "long" | "media" | "toggle"; max?: number; hint?: string };

/** Editable content per screen. Behaviour (prices, payment, ordering rules) is never editable here. */
const SCREENS: Record<keyof KioskScreens, { title: string; fields: FieldDef[] }> = {
  welcome: {
    title: "1 · Welcome",
    fields: [
      { key: "headline", label: "Headline", kind: "text", max: 80 },
      { key: "subheadline", label: "Subheadline", kind: "long", max: 160 },
      { key: "ctaLabel", label: "Button label", kind: "text", max: 30 },
      { key: "backgroundMediaId", label: "Background image or video", kind: "media", hint: "At least 1024 px wide. Videos play muted and loop." },
      { key: "showFeaturedProducts", label: "Show featured products", kind: "toggle", hint: "Pick them under Menu display." },
    ],
  },
  categories: { title: "2 · Categories", fields: [{ key: "headline", label: "Headline", kind: "text", max: 80 }, { key: "subheadline", label: "Subheadline", kind: "long", max: 160 }] },
  products: { title: "3 · Products", fields: [{ key: "showDescriptions", label: "Show product descriptions", kind: "toggle" }, { key: "soldOutLabel", label: "Sold-out label", kind: "text", max: 30 }] },
  cart: { title: "5 · Cart", fields: [{ key: "headline", label: "Headline", kind: "text", max: 80 }, { key: "emptyText", label: "Empty cart text", kind: "text", max: 120 }] },
  details: { title: "6 · Order details", fields: [{ key: "headline", label: "Headline", kind: "text", max: 80 }, { key: "nameLabel", label: "Name field label", kind: "text", max: 40 }] },
  payment: { title: "7 · Payment", fields: [{ key: "headline", label: "Headline", kind: "text", max: 80 }, { key: "counterNote", label: "Pay-at-counter note", kind: "long", max: 160 }] },
  confirmation: { title: "8 · Confirmation", fields: [{ key: "headline", label: "Headline", kind: "text", max: 80 }, { key: "pickupText", label: "Pickup instructions", kind: "long", max: 200 }] },
  attract: { title: "9 · Attract mode", fields: [{ key: "ctaLabel", label: "Tap-to-order label", kind: "text", max: 30 }] },
  failed: { title: "10 · Payment failed", fields: [{ key: "headline", label: "Headline", kind: "text", max: 80 }, { key: "message", label: "Message", kind: "long", max: 200 }, { key: "supportText", label: "Help text", kind: "text", max: 120 }] },
  maintenance: { title: "11 · Maintenance", fields: [{ key: "headline", label: "Headline", kind: "text", max: 80 }, { key: "message", label: "Default message", kind: "long", max: 200 }, { key: "mediaId", label: "Illustration", kind: "media", hint: "e.g. the closed-truck artwork" }] },
};
const ORDER = ["welcome", "categories", "products", "cart", "details", "payment", "confirmation", "attract", "failed", "maintenance"] as const;

export function ScreensEditor(props: { screens: KioskScreens; translations: KioskConfig["translations"]; languages: LanguageCode[]; defaultLanguage: LanguageCode; media: PickerMedia[] }) {
  const [screen, setScreen] = useState<keyof KioskScreens>("welcome");
  const [lang, setLang] = useState<LanguageCode>(props.defaultLanguage);
  const [screens, setScreens] = useState(props.screens);
  const [translations, setTranslations] = useState(props.translations);
  const [orientation, setOrientation] = useState<"landscape" | "portrait">("landscape");
  const [previewKey, setPreviewKey] = useState(0);
  const saveScreens = useSaveSection("screens");
  const saveTranslations = useSaveSection("translations");
  const isDefault = lang === props.defaultLanguage;
  const def = SCREENS[screen];
  const current = screens[screen] as Record<string, unknown>;

  const setField = (key: string, value: unknown) => {
    if (isDefault || typeof value !== "string") setScreens((s) => ({ ...s, [screen]: { ...s[screen], [key]: value } }));
    else setTranslations((t) => ({ ...t, [lang]: { ...t[lang], [screen]: { ...t[lang]?.[screen], [key]: value } } }));
  };
  const textValue = (key: string) => (isDefault ? String(current[key] ?? "") : (translations[lang]?.[screen]?.[key] ?? ""));

  const save = async () => {
    const ok = (await saveScreens.save(screens)) && (isDefault || (await saveTranslations.save(translations)));
    if (ok) setPreviewKey((k) => k + 1);
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[220px_minmax(0,1fr)_minmax(0,1.1fr)]">
      <Card className="h-fit">
        <CardBody className="p-2">
          <ul className="space-y-1">
            {ORDER.map((k) => (
              <li key={k}>
                <button type="button" onClick={() => setScreen(k)} className={cn("w-full rounded-2xl px-3.5 py-2.5 text-left text-sm font-medium transition", screen === k ? "bg-ink text-white" : "text-ink-secondary hover:bg-canvas")}>
                  {SCREENS[k].title}
                </button>
              </li>
            ))}
          </ul>
          <p className="px-3 pt-3 pb-1 text-[11px] text-muted">Screen 4 (customize) uses each product&apos;s own sizes and add-ons.</p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title={def.title}
          description={isDefault ? "Default language text." : `${LANGUAGES[lang]} text — leave a field empty to fall back to ${LANGUAGES[props.defaultLanguage]}.`}
          actions={
            props.languages.length > 1 ? (
              <select value={lang} onChange={(e) => setLang(e.target.value as LanguageCode)} className="h-9 rounded-full border border-line bg-surface px-3 text-sm" aria-label="Language">
                {props.languages.map((l) => <option key={l} value={l}>{LANGUAGES[l]}</option>)}
              </select>
            ) : null
          }
        />
        <CardBody className="space-y-4">
          {def.fields.map((fd) =>
            fd.kind === "media" ? (
              isDefault ? <MediaPicker key={fd.key} label={fd.label} value={current[fd.key] as string | null} onChange={(id) => setField(fd.key, id)} media={props.media} /> : null
            ) : fd.kind === "toggle" ? (
              isDefault ? <Checkbox key={fd.key} label={fd.label} description={fd.hint} checked={!!current[fd.key]} onChange={(e) => setField(fd.key, e.target.checked)} /> : null
            ) : (
              <Field key={fd.key} label={fd.label} hint={fd.hint ?? `${textValue(fd.key).length}/${fd.max}`}>
                {(p) =>
                  fd.kind === "long" ? (
                    <Textarea {...p} value={textValue(fd.key)} maxLength={fd.max} onChange={(e) => setField(fd.key, e.target.value)} placeholder={isDefault ? undefined : String(current[fd.key] ?? "")} />
                  ) : (
                    <Input {...p} value={textValue(fd.key)} maxLength={fd.max} onChange={(e) => setField(fd.key, e.target.value)} placeholder={isDefault ? undefined : String(current[fd.key] ?? "")} />
                  )
                }
              </Field>
            ),
          )}
          <div className="flex justify-end">
            <Button onClick={save} loading={saveScreens.saving || saveTranslations.saving}>Save draft</Button>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Draft preview"
          description="Exactly what the kiosk renders with this draft. Ordering is disabled in preview."
          actions={
            <div className="flex gap-1.5">
              {(["landscape", "portrait"] as const).map((o) => (
                <button key={o} type="button" onClick={() => setOrientation(o)} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", orientation === o ? "bg-ink text-white" : "text-muted ring-1 ring-line")}>
                  {o}
                </button>
              ))}
              <Button size="sm" variant="ghost" onClick={() => setPreviewKey((k) => k + 1)} aria-label="Reload preview"><RefreshCw className="size-3.5" /></Button>
            </div>
          }
        />
        <CardBody>
          <KioskPreviewFrame key={`${previewKey}-${screen}-${lang}-${orientation}`} screen={screen} lang={lang} orientation={orientation} />
        </CardBody>
      </Card>
    </div>
  );
}
