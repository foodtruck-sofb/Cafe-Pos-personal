import { redirect } from "next/navigation";
import { getActor, getSession } from "@/server/auth/context";

/** Full-screen operational surfaces (POS, kitchen). Auth required; permissions checked per page. */
export default async function OpsLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  if (!actor) {
    const session = await getSession();
    redirect(session?.mfaPending ? "/login/mfa" : "/login");
  }
  return <div className="min-h-dvh">{children}</div>;
}
