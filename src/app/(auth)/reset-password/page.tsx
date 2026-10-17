import Link from "next/link";
import { Notice } from "@/components/ui/layout";
import { ResetForm } from "../forms";

export const metadata = { title: "Set a new password" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-semibold">Set a new password</h1>
      <p className="mt-1 mb-6 text-sm text-muted">This also signs you out on all other devices.</p>
      {token ? (
        <ResetForm token={token} />
      ) : (
        <Notice tone="red" title="Missing link token">
          Open the link from your email again, or <Link href="/forgot-password" className="underline">request a new one</Link>.
        </Notice>
      )}
    </>
  );
}
