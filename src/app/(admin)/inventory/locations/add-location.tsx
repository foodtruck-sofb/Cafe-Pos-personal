"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, useAction } from "@/components/ui/client";
import { Field, Input, Select } from "@/components/ui/form";
import { addLocationAction } from "../actions";

export function AddLocation() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"truck" | "storage" | "commissary">("storage");
  const { run, pending, fieldErrors } = useAction(addLocationAction, { success: "Location added.", onSuccess: () => setOpen(false) });
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="size-4" /> Add location
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="New inventory location" footer={<Button loading={pending} onClick={() => run({ name, kind })}>Add</Button>}>
        <div className="space-y-4">
          <Field label="Name" error={fieldErrors.name}>{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <Field label="Type">
            {(p) => (
              <Select {...p} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
                <option value="storage">Store room</option>
                <option value="commissary">Commissary kitchen</option>
                <option value="truck">Truck</option>
              </Select>
            )}
          </Field>
        </div>
      </Dialog>
    </>
  );
}
