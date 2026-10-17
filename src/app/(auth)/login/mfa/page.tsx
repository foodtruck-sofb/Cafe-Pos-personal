import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/context";
import { MfaForm } from "../../forms";

export const metadata = { title: "Two-step verification" };

export default async function MfaPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.mfaPending) redirect("/dashboard");
  return (
    <>
      <h1 className="text-2xl font-semibold">Two-step verification</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Signed in as {session.user.email}.</p>
      <MfaForm />
    </>
  );
}
