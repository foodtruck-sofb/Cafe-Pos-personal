"use client";

import { ExternalLink, Eye, EyeOff, Plus, Sparkles, Trash2 } from "lucide-react";
import { PAGE_TEMPLATES, type PageTemplateDefinition } from "@/lib/page-templates";
import type { CustomWebsitePage, WebsiteConfig } from "@/lib/website-config";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";

export function PageTemplatesGallery({
  config,
  setConfig,
  onSelectPage,
}: {
  config: WebsiteConfig;
  setConfig: (next: WebsiteConfig) => void;
  onSelectPage: (id: string) => void;
}) {
  function enableTemplate(tpl: PageTemplateDefinition) {
    const existing = config.customPages.find((p) => p.slug === tpl.page.slug);
    if (existing) {
      setConfig({
        ...config,
        customPages: config.customPages.map((p) =>
          p.id === existing.id ? { ...p, isPublished: true } : p,
        ),
      });
      onSelectPage(existing.id);
      return;
    }
    const created: CustomWebsitePage = {
      ...tpl.page,
      isPublished: true,
    };
    setConfig({ ...config, customPages: [...config.customPages, created] });
    onSelectPage(created.id);
  }

  function toggleTemplateLive(existing: CustomWebsitePage) {
    setConfig({
      ...config,
      customPages: config.customPages.map((p) =>
        p.id === existing.id ? { ...p, isPublished: !p.isPublished } : p,
      ),
    });
  }

  function removeTemplatePage(existing: CustomWebsitePage) {
    setConfig({
      ...config,
      customPages: config.customPages.filter((p) => p.id !== existing.id),
    });
  }

  return (
    <Card>
      <CardHeader
        title="Ready-Made Page Templates (12 Templates)"
        description="Enable, disable, edit, or delete theme-adaptive pages with 1 click. Every template automatically adapts to your active Website Layout Theme."
        actions={
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              const existingSlugs = new Set(config.customPages.map((p) => p.slug));
              const additions = PAGE_TEMPLATES.filter((t) => !existingSlugs.has(t.page.slug)).map((t) => ({
                ...t.page,
                isPublished: true,
              }));
              if (additions.length > 0) {
                setConfig({ ...config, customPages: [...config.customPages, ...additions] });
              }
            }}
          >
            <Sparkles className="mr-1 size-3.5" /> Enable All Missing
          </Button>
        }
      />
      <CardBody>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {PAGE_TEMPLATES.map((tpl) => {
            const existing = config.customPages.find((p) => p.slug === tpl.page.slug);
            return (
              <div
                key={tpl.id}
                className="flex flex-col justify-between rounded-2xl border border-line bg-canvas/40 p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-bold text-brand-900">
                      {tpl.category}
                    </span>
                    {existing ? (
                      <Badge tone={existing.isPublished ? "green" : "neutral"}>
                        {existing.isPublished ? "Live" : "Unlive"}
                      </Badge>
                    ) : (
                      <Badge tone="neutral">Template</Badge>
                    )}
                  </div>
                  <p className="mt-2 text-sm font-bold text-ink">{tpl.page.title}</p>
                  <p className="mt-0.5 font-mono text-[10px] text-muted">/onlineorders/p/{tpl.page.slug}</p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{tpl.description}</p>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5">
                  {existing ? (
                    <>
                      <Button
                        size="sm"
                        variant={existing.isPublished ? "secondary" : "primary"}
                        onClick={() => toggleTemplateLive(existing)}
                      >
                        {existing.isPublished ? <EyeOff className="mr-1 size-3" /> : <Eye className="mr-1 size-3" />}
                        {existing.isPublished ? "Unlive" : "Go Live"}
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => onSelectPage(existing.id)}>
                        Edit
                      </Button>
                      <a
                        href={`/onlineorders/p/${existing.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg p-1.5 text-muted hover:bg-white hover:text-ink"
                        title="Open page"
                      >
                        <ExternalLink className="size-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => removeTemplatePage(existing)}
                        className="ml-auto rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                        title="Delete page"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </>
                  ) : (
                    <Button size="sm" variant="primary" onClick={() => enableTemplate(tpl)}>
                      <Plus className="mr-1 size-3.5" /> Add &amp; Enable
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </CardBody>
    </Card>
  );
}
