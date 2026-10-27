import { redirect } from "next/navigation";
import { getActor } from "@/server/auth/context";
import { PageHeader } from "@/components/ui/layout";
import { StudioTabs } from "./studio-tabs";

/** Kiosk Studio shell. Editing needs kiosk.content; publishing actions also check kiosk.publish server-side. */
export default async function KioskStudioLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  if (!actor) redirect("/login");
  if (!actor.isOwner && !actor.permissions.has("kiosk.content") && !actor.permissions.has("kiosk.publish")) redirect("/forbidden?need=kiosk.content");
  return (
    <div>
      <PageHeader
        title="Kiosk Studio"
        description="Change what customers see on the self-service kiosk — screens, images, campaigns and playlists — then publish. Prices, stock and payments always come from the live business records."
      />
      <StudioTabs />
      {children}
    </div>
  );
}
