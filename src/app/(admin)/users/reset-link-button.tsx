"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, useAction, useToast } from "@/components/ui/client";
import { issueResetLinkAction } from "./actions";

/** Generates a single-use reset link to hand to the staff member (no email needed). */
export function ResetLinkButton({ userId, name }: { userId: string; name: string }) {
  const toast = useToast();
  const [link, setLink] = useState<string | null>(null);
  const { run, pending } = useAction(issueResetLinkAction, { refresh: false, onSuccess: (d) => setLink(d.link) });
  return (
    <>
      <Button size="sm" variant="ghost" loading={pending} onClick={() => run({ userId })}>
        <KeyRound className="h-4 w-4 mr-1" /> Reset link
      </Button>
      <Dialog open={!!link} onClose={() => setLink(null)} title={`Password reset link for ${name}`} size="md">
        {link ? (
          <div className="space-y-3">
            <p className="text-sm text-muted">Valid for 24 hours, works once. Share it privately — anyone with the link can set this account&apos;s password.</p>
            <code className="block rounded-lg bg-canvas p-3 text-xs break-all">{link}</code>
            <Button
              variant="secondary"
              onClick={() => {
                navigator.clipboard?.writeText(link).then(
                  () => toast({ tone: "success", message: "Link copied." }),
                  () => toast({ tone: "error", message: "Couldn't copy — select and copy manually." }),
                );
              }}
            >
              Copy link
            </Button>
          </div>
        ) : null}
      </Dialog>
    </>
  );
}
