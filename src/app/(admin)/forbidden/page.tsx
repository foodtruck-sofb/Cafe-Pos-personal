import { ShieldAlert } from "lucide-react";
import { Card } from "@/components/ui/layout";
import { LinkButton } from "@/components/ui/button";
import { PERMISSIONS, type Permission } from "@/server/auth/permissions";

export const metadata = { title: "No access" };

export default async function ForbiddenPage({ searchParams }: { searchParams: Promise<{ need?: string }> }) {
  const { need } = await searchParams;
  const label = need && need in PERMISSIONS ? PERMISSIONS[need as Permission] : null;
  return (
    <div className="ft-reveal flex min-h-[60vh] items-center justify-center">
      <Card className="mx-auto mt-10 max-w-lg p-8 text-center ft-scale-in">
        <ShieldAlert className="mx-auto size-10 text-amber-500" aria-hidden />
        <h1 className="mt-3 text-xl font-semibold">You don&apos;t have access to this page</h1>
        <p className="mt-2 text-sm text-muted">
          {label ? (
            <>
              It requires the permission <strong>“{label}”</strong>.{" "}
            </>
          ) : null}
          Ask the owner to update your role under Users &amp; Roles.
        </p>
        <LinkButton href="/" variant="secondary" className="mt-6">
          Go to my home screen
        </LinkButton>
      </Card>
    </div>
  );
}
