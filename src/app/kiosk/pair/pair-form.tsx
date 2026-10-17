"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/ui/client";
import { pairAction } from "../actions";

export function PairForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const { run, pending } = useAction(pairAction, { refresh: false, success: "Paired.", onSuccess: (d) => router.replace(d.redirect) });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run({ code });
      }}
      className="space-y-4"
    >
      <label className="block">
        <span className="mb-1 block text-sm font-medium">8-digit pairing code</span>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
          inputMode="numeric"
          autoFocus
          className="h-16 w-full rounded-xl border border-line px-4 text-center text-3xl tracking-[0.4em]"
        />
      </label>
      <Button type="submit" size="xl" className="w-full" loading={pending} disabled={code.length !== 8}>
        Pair device
      </Button>
    </form>
  );
}
