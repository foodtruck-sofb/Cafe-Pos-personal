"use client";

import { useState } from "react";
import { ExternalLink, Plus, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState } from "@/components/ui/layout";
import { Field, FormGrid, Input, Select } from "@/components/ui/form";
import { ConfirmButton, Dialog, useAction } from "@/components/ui/client";
import { createQrAction, revokeQrAction } from "./actions";

export type QrRow = { id: string; label: string; purpose: string; status: string; url: string; image: string | null; scans: number; orders: number; location: string | null; createdAt: string };

export function QrManager({ codes, locations, trucks }: { codes: QrRow[]; locations: { id: string; name: string }[]; trucks: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [purpose, setPurpose] = useState<"truck" | "counter" | "location" | "event" | "pickup">("truck");
  const [locationId, setLocationId] = useState("");
  const [truckId, setTruckId] = useState("");
  const { run, pending, fieldErrors } = useAction(createQrAction, { success: "QR code created.", onSuccess: () => setOpen(false) });
  const printQr = (q: QrRow) => {
    const w = window.open("", "_blank", "width=480,height=640");
    if (!w || !q.image) return;
    // Built with DOM APIs (textContent) so a label can never inject markup.
    const doc = w.document;
    doc.title = q.label;
    doc.body.style.cssText = "font-family:sans-serif;text-align:center;padding:24px";
    const h = doc.createElement("h2");
    h.textContent = "Scan to order";
    const img = doc.createElement("img");
    img.src = q.image;
    img.alt = "QR code";
    img.style.cssText = "width:320px;height:320px";
    const p = doc.createElement("p");
    p.textContent = q.label;
    doc.body.append(h, img, p);
    img.onload = () => w.print();
  };
  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setOpen(true)}>
          <Plus className="size-4" /> New QR code
        </Button>
      </div>
      {codes.length === 0 ? (
        <Card>
          <EmptyState title="No QR codes yet" description="Create a code for the truck window or a specific event. Customers scan it and order from their phone — no app or account needed." />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {codes.map((q) => (
            <Card key={q.id} className={q.status === "revoked" ? "opacity-60" : ""}>
              <div className="flex gap-4 p-4">
                {q.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={q.image} alt={`QR code for ${q.label}`} className="size-28 rounded-lg border border-line" />
                ) : null}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-medium">{q.label}</p>
                  <p className="flex flex-wrap gap-1">
                    <Badge>{q.purpose}</Badge>
                    <Badge tone={q.status === "active" ? "green" : "red"}>{q.status}</Badge>
                  </p>
                  <p className="text-xs text-muted">
                    {q.scans} scans · {q.orders} orders{q.location ? ` · ${q.location}` : ""}
                  </p>
                  <p className="truncate text-xs text-muted">{q.url}</p>
                </div>
              </div>
              {q.status === "active" ? (
                <div className="flex flex-wrap gap-2 border-t border-line px-4 py-3">
                  <Button size="sm" variant="secondary" onClick={() => printQr(q)}>
                    <Printer className="size-4" /> Print
                  </Button>
                  <a href={q.url} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-sm hover:bg-canvas">
                    <ExternalLink className="size-4" /> Test
                  </a>
                  <ConfirmButton action={revokeQrAction} input={{ id: q.id, replace: true }} label="Replace" size="sm" variant="ghost" title="Replace this QR code?" description="The old code stops working; a new code with the same settings is created. Re-print it." confirmVariant="primary" confirmLabel="Replace" success="Replaced." />
                  <ConfirmButton action={revokeQrAction} input={{ id: q.id, replace: false }} label="Revoke" size="sm" variant="ghost" title="Revoke this QR code?" description="Customers scanning it will be asked to order at the counter." confirmLabel="Revoke" success="Revoked." />
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title="New QR code" footer={<Button loading={pending} onClick={() => run({ label, purpose, locationId: locationId || null, truckId: truckId || null })}>Create</Button>}>
        <FormGrid>
          <Field label="Label" required error={fieldErrors.label} className="sm:col-span-2">
            {(p) => <Input {...p} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Truck window, Sunday market" />}
          </Field>
          <Field label="Purpose">
            {(p) => (
              <Select {...p} value={purpose} onChange={(e) => setPurpose(e.target.value as typeof purpose)}>
                <option value="truck">Truck</option>
                <option value="counter">Ordering counter</option>
                <option value="location">Location</option>
                <option value="event">Event</option>
                <option value="pickup">Pickup</option>
              </Select>
            )}
          </Field>
          <Field label="Location (for location prices & reports)">
            {(p) => (
              <Select {...p} value={locationId} onChange={(e) => setLocationId(e.target.value)}>
                <option value="">Default</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Truck">
            {(p) => (
              <Select {...p} value={truckId} onChange={(e) => setTruckId(e.target.value)}>
                <option value="">Default</option>
                {trucks.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </FormGrid>
      </Dialog>
    </>
  );
}
