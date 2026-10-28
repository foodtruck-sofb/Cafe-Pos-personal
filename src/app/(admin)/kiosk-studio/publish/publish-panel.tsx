"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, History, RotateCcw, Send, Undo2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Badge, Card, CardBody, CardHeader, Notice } from "@/components/ui/layout";
import { useToast } from "@/components/ui/client";
import { discardDraftAction, publishAction, rollbackAction } from "../actions";
import { KioskPreviewFrame } from "../preview-frame";
import { useFmt } from "@/components/ui/format";

const SCREENS = [
  ["", "Full journey (interactive)"],
  ["welcome", "Welcome"],
  ["categories", "Categories"],
  ["cart", "Cart"],
  ["details", "Order details"],
  ["payment", "Payment"],
  ["confirmation", "Confirmation"],
  ["attract", "Attract"],
  ["failed", "Payment failed"],
  ["maintenance", "Maintenance"],
] as const;

export function PublishPanel(props: {
  dirty: boolean;
  liveVersion: number | null;
  problems: string[];
  canPublish: boolean;
  versions: { id: string; version: number; note: string | null; publishedAt: string; publishedBy: string | null }[];
}) {
  const fmt = useFmt();
  const toast = useToast();
  const router = useRouter();
  const [screen, setScreen] = useState("");
  const [orientation, setOrientation] = useState<"landscape" | "portrait">("landscape");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [frameKey, setFrameKey] = useState(0);

  const run = async (kind: string, fn: () => Promise<{ ok: boolean; error?: string }>, success: string) => {
    setBusy(kind);
    const res = await fn();
    setBusy(null);
    if (res.ok) {
      toast({ tone: "success", message: success });
      setFrameKey((k) => k + 1);
      router.refresh();
    } else toast({ tone: "error", message: res.error ?? "Failed" });
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <Card>
        <CardHeader
          title="Draft preview"
          description="The real kiosk running your draft. Orders can't be placed from the preview."
          actions={
            <div className="flex flex-wrap gap-1.5">
              <select value={screen} onChange={(e) => setScreen(e.target.value)} className="h-9 rounded-full border border-line bg-surface px-3 text-sm" aria-label="Screen to preview">
                {SCREENS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              {(["landscape", "portrait"] as const).map((o) => (
                <button key={o} type="button" onClick={() => setOrientation(o)} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", orientation === o ? "bg-ink text-white" : "text-muted ring-1 ring-line")}>{o}</button>
              ))}
            </div>
          }
        />
        <CardBody>
          <KioskPreviewFrame key={`${frameKey}-${screen}-${orientation}`} screen={screen || undefined} orientation={orientation} interactive={!screen} />
        </CardBody>
      </Card>

      <div className="space-y-4">
        <Card>
          <CardHeader title="Publish" description={props.liveVersion ? `Kiosks are showing v${props.liveVersion}.` : "Nothing published yet — kiosks show the default content."} />
          <CardBody className="space-y-4">
            {props.problems.length ? (
              <Notice tone="red" title="Fix these before publishing">
                <ul className="mt-1 space-y-1">{props.problems.map((p, i) => <li key={i} className="flex gap-1.5"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{p}</li>)}</ul>
              </Notice>
            ) : props.dirty ? (
              <Notice tone="amber">The draft has changes that aren&apos;t on the kiosks yet.</Notice>
            ) : (
              <Notice tone="green">The draft matches what&apos;s live.</Notice>
            )}
            {props.canPublish ? (
              <>
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What changed? (optional)" maxLength={200} aria-label="Publish note" />
                <div className="flex flex-wrap gap-2">
                  <Button loading={busy === "publish"} disabled={!!props.problems.length || !props.dirty} onClick={() => confirm("Publish this draft to all kiosks? They update at their next idle moment.") && run("publish", async () => {
                      const r = await publishAction({ note });
                      if (r.ok) setNote("");
                      return r;
                    }, "Published. Kiosks update within a minute when idle.")}>
                    <Send className="size-4" /> Publish to kiosks
                  </Button>
                  <Button variant="secondary" loading={busy === "discard"} disabled={!props.dirty} onClick={() => confirm("Throw away all unpublished changes?") && run("discard", () => discardDraftAction({}), "Draft reset to the live version.")}>
                    <Undo2 className="size-4" /> Discard draft
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted">You can edit the draft; someone with publish rights must publish it.</p>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Publication history" description="Roll back to restore an earlier version on all kiosks." />
          <CardBody>
            {props.versions.length === 0 ? (
              <p className="text-sm text-muted">No versions yet.</p>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {props.versions.map((v) => (
                  <li key={v.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-semibold text-ink">
                        <History className="size-4 text-muted" /> v{v.version} {v.version === props.liveVersion ? <Badge tone="green">Live</Badge> : null}
                      </p>
                      <p className="truncate text-xs text-muted">
                        {fmt.dateTime(v.publishedAt)} · {v.publishedBy ?? "—"}
                        {v.note ? ` · ${v.note}` : ""}
                      </p>
                    </div>
                    {props.canPublish && v.version !== props.liveVersion ? (
                      <Button size="sm" variant="secondary" loading={busy === v.id} onClick={() => confirm(`Roll all kiosks back to v${v.version}? The draft will be replaced with it.`) && run(v.id, () => rollbackAction({ versionId: v.id }), `Kiosks rolled back to v${v.version}.`)}>
                        <RotateCcw className="size-3.5" /> Roll back
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
