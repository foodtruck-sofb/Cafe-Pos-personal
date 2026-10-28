import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { FormatProvider } from "@/components/ui/format";
import { getActor, getSession } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { demoDataPresent, getSettings, unreadNotificationCount } from "@/server/services/business";
import { hasAnyUser } from "@/server/services/setup";
import { logoutAction } from "../(auth)/actions";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  if (!actor) {
    if (!(await hasAnyUser(db))) redirect("/setup");
    const session = await getSession();
    redirect(session?.mfaPending ? "/login/mfa" : "/login");
  }
  const [settings, unread, demo] = await Promise.all([
    getSettings(db, actor.businessId),
    unreadNotificationCount(db, actor.businessId),
    demoDataPresent(db, actor.businessId),
  ]);
  return (
    <AppShell
      user={{ name: actor.name, email: actor.email, isOwner: actor.isOwner }}
      permissions={[...actor.permissions]}
      businessName={settings.displayName}
      unreadNotifications={unread}
      logoutAction={logoutAction}
      demoDataPresent={demo}
    >
      <FormatProvider locale={settings.locale} timeZone={settings.timezone}>
        {children}
      </FormatProvider>
    </AppShell>
  );
}
