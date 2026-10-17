"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/ui/client";
import { startCountAction } from "../actions";

export function StartCount({ locations }: { locations: { id: string; name: string }[] }) {
  const router = useRouter();
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const { run, pending } = useAction(startCountAction, { success: "Stocktake started.", onSuccess: (d) => router.push(`/inventory/counts/${d.id}`) });
  return (
    <div className="flex gap-2">
      <select aria-label="Location" value={locationId} onChange={(e) => setLocationId(e.target.value)} className="h-10 rounded-lg border border-line bg-white px-3 text-sm">
        {locations.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </select>
      <Button loading={pending} disabled={!locationId} onClick={() => run({ locationId })}>
        <ClipboardList className="size-4" /> Start stocktake
      </Button>
    </div>
  );
}
