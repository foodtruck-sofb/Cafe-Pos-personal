import { redirect } from "next/navigation";
import { getActor, getSession } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { getSettings } from "@/server/services/business";
import { FormatProvider } from "@/components/ui/format";

/** Full-screen operational surfaces (POS, kitchen). Auth required; permissions checked per page. */
export default async function OpsLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  if (!actor) {
    const session = await getSession();
    redirect(session?.mfaPending ? "/login/mfa" : "/login");
  }
  const settings = await getSettings(db, actor.businessId);
  return (
    <FormatProvider locale={settings.locale} timeZone={settings.timezone}>
      <div className="min-h-dvh">{children}</div>
    </FormatProvider>
  );
}
