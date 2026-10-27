"use client";

import { useState } from "react";
import { Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { useToast } from "@/components/ui/client";
import { maintenanceAction } from "./actions";

/** Immediate kiosk pause. Blocks new kiosk orders only; existing orders and payments are untouched. */
export function MaintenanceToggle({ enabled, message, reopensAt }: { enabled: boolean; message: string; reopensAt: string | null }) {
  const toast = useToast();
  const [msg, setMsg] = useState(message);
  const [reopen, setReopen] = useState(reopensAt ? reopensAt.slice(0, 16) : "");
  const [busy, setBusy] = useState(false);

  const apply = async (on: boolean) => {
    if (on && !confirm("Pause kiosk ordering now? Customers will see the maintenance screen.")) return;
    setBusy(true);
    const res = await maintenanceAction({ enabled: on, message: msg || null, reopensAt: on && reopen ? new Date(reopen) : null });
    setBusy(false);
    if (res.ok) toast({ tone: "success", message: on ? "Kiosk ordering paused." : "Kiosk ordering resumed." });
    else toast({ tone: "error", message: res.error });
  };

  return (
    <div className="space-y-2.5">
      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
        <Wrench className="size-4" /> Maintenance mode
      </p>
      {!enabled ? (
        <>
          <Input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Message (optional)" maxLength={200} aria-label="Maintenance message" />
          <Input type="datetime-local" value={reopen} onChange={(e) => setReopen(e.target.value)} aria-label="Expected reopening time" />
          <Button variant="danger" size="sm" loading={busy} onClick={() => apply(true)}>
            Pause kiosk ordering
          </Button>
        </>
      ) : (
        <Button size="sm" loading={busy} onClick={() => apply(false)}>
          Resume kiosk ordering
        </Button>
      )}
    </div>
  );
}
