"use client";

import { useState } from "react";
import { KeyRound, Pencil, Plus, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState, Notice } from "@/components/ui/layout";
import { Checkbox, Field, FormGrid, Input, Select, Textarea } from "@/components/ui/form";
import { ConfirmButton, Dialog, useAction } from "@/components/ui/client";
import { deviceStatusAction, pairingCodeAction, saveDeviceAction } from "./actions";

export type DeviceRow = {
  id: string;
  name: string;
  type: "pos" | "kiosk" | "kds" | "printer";
  status: string;
  truckId: string | null;
  locationId: string | null;
  channelId: string | null;
  idleTimeoutSeconds: number;
  maxItemsPerOrder: number;
  pickupInstructions: string | null;
  welcomeMessage: string | null;
  largeText: boolean;
  highContrast: boolean;
  kdsStation: string | null;
  printerConnection: "browser" | "network_bridge" | "none" | null;
  printerAddress: string | null;
  paperWidthMm: number | null;
  lastSeen: string | null;
  lastError: string | null;
  ordersToday: number;
  salesToday: string;
};

const TYPE_LABEL = { pos: "POS terminal", kiosk: "Self-service kiosk", kds: "Kitchen display", printer: "Printer" } as const;

export function DeviceManager({
  devices,
  filterType,
  trucks,
  locations,
  channels,
}: {
  devices: DeviceRow[];
  filterType?: DeviceRow["type"];
  trucks: { id: string; name: string }[];
  locations: { id: string; name: string }[];
  channels: { id: string; name: string }[];
}) {
  const [editing, setEditing] = useState<Partial<DeviceRow> | null>(null);
  const [code, setCode] = useState<{ code: string; minutes: number; name: string } | null>(null);
  const save = useAction(saveDeviceAction, { success: "Device saved.", onSuccess: () => setEditing(null) });
  const pair = useAction(pairingCodeAction, { refresh: false });
  const list = filterType ? devices.filter((d) => d.type === filterType) : devices;

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setEditing({ type: filterType ?? "kiosk", idleTimeoutSeconds: 90, maxItemsPerOrder: 20, printerConnection: "browser", paperWidthMm: 80 })}>
          <Plus className="size-4" /> Add {filterType ? TYPE_LABEL[filterType].toLowerCase() : "device"}
        </Button>
      </div>
      <Card>
        {list.length === 0 ? (
          <EmptyState
            title="No devices yet"
            description={filterType === "kiosk" ? "Add a kiosk, then open /kiosk/pair on the tablet and enter the pairing code." : "Register kiosks, kitchen displays and printers here."}
          />
        ) : (
          <ul className="divide-y divide-line">
            {list.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {d.type === "printer" ? <Printer className="size-4 text-muted" /> : null}
                    {d.name}
                    <Badge>{TYPE_LABEL[d.type]}</Badge>
                    <Badge tone={d.status === "active" ? "green" : d.status === "pending" ? "amber" : "red"}>{d.status === "pending" ? "Not paired" : d.status}</Badge>
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {d.lastSeen ? `Last seen ${d.lastSeen}` : "Never connected"}
                    {d.type === "kiosk" ? ` · today ${d.ordersToday} orders, ${d.salesToday}` : ""}
                    {d.kdsStation ? ` · station ${d.kdsStation}` : ""}
                  </p>
                  {d.lastError ? <p className="mt-0.5 text-xs text-red-600">Last error: {d.lastError}</p> : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  {d.type !== "printer" && d.status !== "revoked" ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={pair.pending}
                      onClick={async () => {
                        const r = await pair.run({ deviceId: d.id });
                        if (r.ok) setCode({ code: r.data.code, minutes: r.data.expiresInMinutes, name: d.name });
                      }}
                    >
                      <KeyRound className="size-4" /> {d.status === "active" ? "Re-pair" : "Get pairing code"}
                    </Button>
                  ) : null}
                  <Button size="sm" variant="ghost" onClick={() => setEditing(d)}>
                    <Pencil className="size-4" /> Settings
                  </Button>
                  {d.status === "active" ? (
                    <ConfirmButton action={deviceStatusAction} input={{ deviceId: d.id, status: "disabled" }} label="Disable" size="sm" variant="ghost" title={`Disable ${d.name}?`} description="The screen stops working immediately until re-enabled." confirmLabel="Disable" success="Disabled." />
                  ) : null}
                  {d.status === "disabled" ? (
                    <ConfirmButton action={deviceStatusAction} input={{ deviceId: d.id, status: "active" }} label="Enable" size="sm" variant="ghost" title={`Enable ${d.name}?`} confirmVariant="primary" confirmLabel="Enable" success="Enabled." />
                  ) : null}
                  {d.status !== "revoked" ? (
                    <ConfirmButton action={deviceStatusAction} input={{ deviceId: d.id, status: "revoked" }} label="Revoke" size="sm" variant="ghost" title={`Revoke ${d.name}?`} description="Its credentials are destroyed. It must be paired again with a new code." confirmLabel="Revoke" success="Revoked." />
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Dialog open={!!code} onClose={() => setCode(null)} title={`Pairing code for ${code?.name ?? ""}`} size="sm">
        {code ? (
          <div className="space-y-4 text-center">
            <p className="tabular text-4xl font-bold tracking-[0.3em]">{code.code}</p>
            <p className="text-sm text-muted">
              On the device, open <strong>/kiosk/pair</strong> and enter this code within {code.minutes} minutes. It works once and is not shown again.
            </p>
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? `Settings · ${editing.name}` : "New device"}
        size="lg"
        footer={
          <Button
            loading={save.pending}
            onClick={() =>
              editing &&
              save.run({
                id: editing.id,
                name: editing.name ?? "",
                type: editing.type ?? "kiosk",
                truckId: editing.truckId || null,
                locationId: editing.locationId || null,
                channelId: editing.channelId || null,
                idleTimeoutSeconds: editing.idleTimeoutSeconds ?? 90,
                maxItemsPerOrder: editing.maxItemsPerOrder ?? 20,
                paymentMethods: ["pay_at_counter"],
                pickupInstructions: editing.pickupInstructions || null,
                welcomeMessage: editing.welcomeMessage || null,
                largeText: !!editing.largeText,
                highContrast: !!editing.highContrast,
                kdsStation: editing.kdsStation || null,
                printerConnection: editing.printerConnection ?? "browser",
                printerAddress: editing.printerAddress || null,
                paperWidthMm: editing.paperWidthMm ?? 80,
              })
            }
          >
            Save
          </Button>
        }
      >
        {editing ? (
          <FormGrid>
            <Field label="Name" required error={save.fieldErrors.name}>
              {(p) => <Input {...p} value={editing.name ?? ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="e.g. Window kiosk" />}
            </Field>
            <Field label="Type">
              {(p) => (
                <Select {...p} disabled={!!editing.id} value={editing.type} onChange={(e) => setEditing({ ...editing, type: e.target.value as DeviceRow["type"] })}>
                  {Object.entries(TYPE_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Truck">
              {(p) => (
                <Select {...p} value={editing.truckId ?? ""} onChange={(e) => setEditing({ ...editing, truckId: e.target.value || null })}>
                  <option value="">Default</option>
                  {trucks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Location">
              {(p) => (
                <Select {...p} value={editing.locationId ?? ""} onChange={(e) => setEditing({ ...editing, locationId: e.target.value || null })}>
                  <option value="">Default</option>
                  {locations.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            {editing.type === "kiosk" ? (
              <>
                <Field label="Menu / price channel" hint="Kiosk uses the Kiosk channel prices by default.">
                  {(p) => (
                    <Select {...p} value={editing.channelId ?? ""} onChange={(e) => setEditing({ ...editing, channelId: e.target.value || null })}>
                      <option value="">Kiosk channel</option>
                      {channels.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Idle reset (seconds)">
                  {(p) => <Input {...p} inputMode="numeric" value={String(editing.idleTimeoutSeconds ?? 90)} onChange={(e) => setEditing({ ...editing, idleTimeoutSeconds: Number(e.target.value) || 90 })} />}
                </Field>
                <Field label="Max items per order">
                  {(p) => <Input {...p} inputMode="numeric" value={String(editing.maxItemsPerOrder ?? 20)} onChange={(e) => setEditing({ ...editing, maxItemsPerOrder: Number(e.target.value) || 20 })} />}
                </Field>
                <Field label="Welcome message">{(p) => <Input {...p} value={editing.welcomeMessage ?? ""} onChange={(e) => setEditing({ ...editing, welcomeMessage: e.target.value })} />}</Field>
                <Field label="Pickup instructions" className="sm:col-span-2">
                  {(p) => <Textarea {...p} rows={2} value={editing.pickupInstructions ?? ""} onChange={(e) => setEditing({ ...editing, pickupInstructions: e.target.value })} placeholder="Pay at the counter, then watch the screen for your number." />}
                </Field>
                <div className="sm:col-span-2">
                  <Notice tone="blue">
                    Kiosk payments: pay at counter. Online card/UPI at the kiosk needs a payment provider connected under Delivery Integrations. Order types (takeaway / dine-in) are set in Kiosk Studio → Theme &amp; behaviour.
                  </Notice>
                </div>
              </>
            ) : null}
            {editing.type === "kds" ? (
              <Field label="Station filter" hint="Show only items routed to this station (matches category station). Leave empty for all.">
                {(p) => <Input {...p} value={editing.kdsStation ?? ""} onChange={(e) => setEditing({ ...editing, kdsStation: e.target.value })} />}
              </Field>
            ) : null}
            {editing.type === "printer" ? (
              <>
                <Field label="Connection" hint="Browser printing works with any installed receipt printer driver.">
                  {(p) => (
                    <Select {...p} value={editing.printerConnection ?? "browser"} onChange={(e) => setEditing({ ...editing, printerConnection: e.target.value as "browser" })}>
                      <option value="browser">Browser print dialog</option>
                      <option value="network_bridge">Local print bridge (advanced)</option>
                      <option value="none">None</option>
                    </Select>
                  )}
                </Field>
                <Field label="Paper width (mm)">
                  {(p) => <Input {...p} inputMode="numeric" value={String(editing.paperWidthMm ?? 80)} onChange={(e) => setEditing({ ...editing, paperWidthMm: Number(e.target.value) || 80 })} />}
                </Field>
                {editing.printerConnection === "network_bridge" ? (
                  <Field label="Bridge address" className="sm:col-span-2" hint="e.g. http://192.168.1.50:9100 — requires a local print-bridge app. Browsers can't open raw printer sockets directly.">
                    {(p) => <Input {...p} value={editing.printerAddress ?? ""} onChange={(e) => setEditing({ ...editing, printerAddress: e.target.value })} />}
                  </Field>
                ) : null}
              </>
            ) : null}
            {editing.type === "kiosk" ? (
              <div className="space-y-1 sm:col-span-2">
                <Checkbox label="Large text by default" checked={!!editing.largeText} onChange={(e) => setEditing({ ...editing, largeText: e.target.checked })} />
                <Checkbox label="High contrast by default" checked={!!editing.highContrast} onChange={(e) => setEditing({ ...editing, highContrast: e.target.checked })} />
              </div>
            ) : null}
          </FormGrid>
        ) : null}
      </Dialog>
    </>
  );
}
