"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { PasswordInput } from "@/components/ui/password-input";
import { Notice } from "@/components/ui/layout";
import { useAction } from "@/components/ui/client";
import { forgotPasswordAction, loginAction, mfaAction, resetPasswordAction, setupAction } from "./actions";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { run, pending, fieldErrors } = useAction(loginAction, { refresh: false, onSuccess: (d) => router.replace(d.redirect) });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        run({ email, password });
      }}
    >
      <Field label="Email" error={fieldErrors.email}>
        {(p) => <Input {...p} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />}
      </Field>
      <Field label="Password" error={fieldErrors.password}>
        {(p) => <Input {...p} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />}
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Sign in
      </Button>
      <p className="text-center text-sm">
        <Link href="/forgot-password" className="text-brand-700 hover:underline">
          Forgot password?
        </Link>
      </p>
    </form>
  );
}

export function MfaForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const { run, pending } = useAction(mfaAction, { refresh: false, onSuccess: (d) => router.replace(d.redirect) });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        run({ code });
      }}
    >
      <Field label="6-digit code from your authenticator app">
        {(p) => (
          <Input
            {...p}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            required
            autoFocus
            className="text-center text-2xl tracking-[0.5em]"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          />
        )}
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Verify
      </Button>
    </form>
  );
}

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const { run, pending, fieldErrors } = useAction(forgotPasswordAction, { refresh: false, onSuccess: () => setSent(true) });
  if (sent) {
    return (
      <Notice tone="green" title="Check your email">
        If an active account exists for {email}, a reset link has been sent. It expires in 60 minutes. If email is not configured
        for this installation, ask the owner to issue a reset link from Users &amp; Roles.
      </Notice>
    );
  }
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        run({ email });
      }}
    >
      <Field label="Email" error={fieldErrors.email}>
        {(p) => <Input {...p} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Send reset link
      </Button>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const { run, pending, fieldErrors } = useAction(resetPasswordAction, {
    refresh: false,
    success: "Password updated. Sign in with your new password.",
    onSuccess: () => router.replace("/login"),
  });
  const mismatch = confirm.length > 0 && confirm !== password;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!mismatch) run({ token, password });
      }}
    >
      <Field label="New password" hint="At least 10 characters. A passphrase is easiest to remember." error={fieldErrors.password}>
        {(p) => <Input {...p} type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />}
      </Field>
      <Field label="Confirm password" error={mismatch ? "Passwords don't match." : undefined}>
        {(p) => <Input {...p} type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending} disabled={mismatch}>
        Set password
      </Button>
    </form>
  );
}

const ZONES = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London", "America/New_York", "America/Los_Angeles", "Australia/Sydney"];

export function SetupForm({ needsToken }: { needsToken: boolean }) {
  const router = useRouter();
  const [f, setF] = useState({
    businessName: "",
    ownerName: "",
    ownerEmail: "",
    ownerPassword: "",
    timezone: "Asia/Kolkata",
    currency: "INR",
    importMenu: true,
    gstPreset: false,
    setupToken: "",
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((prev) => ({ ...prev, [k]: v }));
  const { run, pending, fieldErrors } = useAction(setupAction, { refresh: false, onSuccess: (d) => router.replace(d.redirect) });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(f);
      }}
    >
      <Field label="Business name" required error={fieldErrors.businessName}>
        {(p) => <Input {...p} required value={f.businessName} onChange={(e) => set("businessName", e.target.value)} placeholder="e.g. Green Fork Food Truck" />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" required error={fieldErrors.ownerName}>
          {(p) => <Input {...p} required autoComplete="name" value={f.ownerName} onChange={(e) => set("ownerName", e.target.value)} />}
        </Field>
        <Field label="Your email" required error={fieldErrors.ownerEmail}>
          {(p) => <Input {...p} type="email" required autoComplete="email" value={f.ownerEmail} onChange={(e) => set("ownerEmail", e.target.value)} />}
        </Field>
      </div>
      <Field label="Password" required hint="At least 10 characters." error={fieldErrors.ownerPassword}>
        {(p) => (
          <PasswordInput
            {...p}
            required
            autoComplete="new-password"
            value={f.ownerPassword}
            onValueChange={(v) => set("ownerPassword", v)}
            allowGenerate
          />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Time zone" error={fieldErrors.timezone}>
          {(p) => (
            <Select {...p} value={f.timezone} onChange={(e) => set("timezone", e.target.value)}>
              {ZONES.map((z) => (
                <option key={z}>{z}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Currency" error={fieldErrors.currency}>
          {(p) => (
            <Select {...p} value={f.currency} onChange={(e) => set("currency", e.target.value)}>
              {["INR", "USD", "EUR", "GBP", "AED", "SGD", "AUD"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <div className="rounded-lg border border-line p-3">
        <Checkbox
          label="Import our internal menu"
          description="42 items in 10 categories from Food_Truck_Final_Menu.pdf, plus core ingredients. Prices are not in the source, so items start unavailable until you set prices."
          checked={f.importMenu}
          onChange={(e) => set("importMenu", e.target.checked)}
        />
        <Checkbox
          label="Add a GST 5% preset (CGST 2.5% + SGST 2.5%)"
          description="Only a starting point. Confirm the correct rates for your registration with your accountant before trading."
          checked={f.gstPreset}
          onChange={(e) => set("gstPreset", e.target.checked)}
        />
      </div>
      {needsToken ? (
        <Field label="Setup token" required hint="The SETUP_TOKEN value configured on the server." error={fieldErrors.setupToken}>
          {(p) => <Input {...p} type="password" required value={f.setupToken} onChange={(e) => set("setupToken", e.target.value)} />}
        </Field>
      ) : null}
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Create business &amp; owner account
      </Button>
    </form>
  );
}
