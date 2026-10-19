"use client";

import { useState } from "react";
import { Monitor, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader, Notice } from "@/components/ui/layout";
import { Field, Input } from "@/components/ui/form";
import { ConfirmButton, useAction } from "@/components/ui/client";
import { beginMfaAction, changePasswordAction, confirmMfaAction, disableMfaAction, revokeOthersAction, revokeSessionAction, updateProfileAction } from "./actions";

export function ProfileCard({ name, phone, email, roles }: { name: string; phone: string | null; email: string; roles: string[] }) {
  const [n, setN] = useState(name);
  const [p, setP] = useState(phone ?? "");
  const { run, pending, fieldErrors } = useAction(updateProfileAction, { success: "Profile saved." });
  return (
    <Card>
      <CardHeader title="Profile" description={`${email} · ${roles.join(", ") || "No role"}`} />
      <CardBody className="space-y-4">
        <Field label="Name" error={fieldErrors.name}>{(x) => <Input {...x} value={n} onChange={(e) => setN(e.target.value)} />}</Field>
        <Field label="Phone">{(x) => <Input {...x} inputMode="tel" value={p} onChange={(e) => setP(e.target.value)} />}</Field>
        <Button loading={pending} onClick={() => run({ name: n, phone: p || null })}>
          Save profile
        </Button>
      </CardBody>
    </Card>
  );
}

export function PasswordCard() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const { run, pending, fieldErrors } = useAction(changePasswordAction, {
    success: "Password changed. Other devices were signed out.",
    onSuccess: () => {
      setCurrent("");
      setNext("");
      setConfirm("");
    },
  });
  const mismatch = confirm.length > 0 && confirm !== next;
  return (
    <Card>
      <CardHeader title="Password" description="Changing it signs you out everywhere else." />
      <CardBody className="space-y-4">
        <Field label="Current password" error={fieldErrors.current}>{(x) => <Input {...x} type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />}</Field>
        <Field label="New password" hint="At least 10 characters." error={fieldErrors.next}>{(x) => <Input {...x} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />}</Field>
        <Field label="Confirm new password" error={mismatch ? "Doesn't match." : undefined}>{(x) => <Input {...x} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />}</Field>
        <Button loading={pending} disabled={!current || !next || mismatch} onClick={() => run({ current, next })}>
          Change password
        </Button>
      </CardBody>
    </Card>
  );
}

export function MfaCard({ enabled }: { enabled: boolean }) {
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const begin = useAction(beginMfaAction, { refresh: false, onSuccess: setSetup });
  const confirm = useAction(confirmMfaAction, { success: "Two-step verification is on.", onSuccess: () => setSetup(null) });
  const disable = useAction(disableMfaAction, { success: "Two-step verification turned off." });
  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <ShieldCheck className="size-4" /> Two-step verification {enabled ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}
          </span>
        }
        description="A 6-digit code from an authenticator app (Google Authenticator, Authy, 1Password) is asked at every sign-in."
      />
      <CardBody className="space-y-4">
        {enabled ? (
          <>
            <Field label="Password">{(x) => <Input {...x} type="password" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
            <Field label="Current 6-digit code">{(x) => <Input {...x} inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />}</Field>
            <Button variant="danger" loading={disable.pending} disabled={!password || code.length !== 6} onClick={() => disable.run({ password, code })}>
              Turn off
            </Button>
          </>
        ) : setup ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={setup.qr} alt="Scan with your authenticator app" className="size-48 rounded-lg border border-line" />
            <p className="text-sm">
              Can&apos;t scan? Enter this key: <code className="rounded bg-canvas px-1.5 py-0.5 text-xs break-all">{setup.secret}</code>
            </p>
            <Field label="Code from the app">{(x) => <Input {...x} inputMode="numeric" maxLength={6} autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />}</Field>
            <Button loading={confirm.pending} disabled={code.length !== 6} onClick={() => confirm.run({ code })}>
              Confirm and turn on
            </Button>
          </>
        ) : (
          <Button loading={begin.pending} onClick={() => begin.run({})}>
            Set up two-step verification
          </Button>
        )}
      </CardBody>
    </Card>
  );
}

type Sess = { id: string; current: boolean; ip: string | null; userAgent: string | null; lastSeen: string; created: string };

export function SessionsCard({ sessions }: { sessions: Sess[] }) {
  const revoke = useAction(revokeSessionAction, { success: "Session signed out." });
  return (
    <Card>
      <CardHeader
        title="Where you're signed in"
        actions={sessions.length > 1 ? <ConfirmButton action={revokeOthersAction} input={{}} label="Sign out all others" size="sm" title="Sign out every other device?" confirmLabel="Sign out others" success="Other sessions signed out." /> : null}
      />
      <CardBody className="p-0">
        <ul className="divide-y divide-line text-sm">
          {sessions.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
              <span className="flex items-start gap-3">
                <Monitor className="mt-0.5 size-4 text-muted" aria-hidden />
                <span>
                  <span className="font-medium">{summarizeAgent(x.userAgent)}</span> {x.current ? <Badge tone="green">This device</Badge> : null}
                  <span className="block text-xs text-muted">
                    {x.ip ?? "Unknown IP"} · last active {x.lastSeen} · signed in {x.created}
                  </span>
                </span>
              </span>
              {!x.current ? (
                <Button size="sm" variant="ghost" loading={revoke.pending} onClick={() => revoke.run({ sessionId: x.id })}>
                  Sign out
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}

function summarizeAgent(ua: string | null) {
  if (!ua) return "Unknown device";
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return `${browser}${os ? ` on ${os}` : ""}`;
}

export function NoEmailNotice() {
  return <Notice tone="blue">Forgot your password later? If email isn&apos;t configured, the owner can issue you a one-time reset link from Users &amp; Roles.</Notice>;
}
