import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { requireActor } from "@/server/auth/context";
import { getSettings } from "@/server/services/business";
import { listMySessions } from "@/server/services/account";
import { emailConfigured } from "@/server/email";
import { formatters } from "@/lib/format";
import { PageHeader } from "@/components/ui/layout";
import { MfaCard, NoEmailNotice, PasswordCard, ProfileCard, SessionsCard } from "./account-panels";

export const metadata = { title: "Account & security" };

export default async function AccountPage() {
  const actor = await requireActor();
  const [[user], roles, sessions, settings] = await Promise.all([
    db.select().from(s.users).where(eq(s.users.id, actor.userId)),
    db.select({ name: s.roles.name }).from(s.userRoles).innerJoin(s.roles, eq(s.roles.id, s.userRoles.roleId)).where(eq(s.userRoles.userId, actor.userId)),
    listMySessions(db, actor),
    getSettings(db, actor.businessId),
  ]);
  const f = formatters(settings);
  return (
    <div className="space-y-6">
      <PageHeader title="Account & security" description="Your profile, password, two-step verification and signed-in devices." />
      {!emailConfigured() ? <NoEmailNotice /> : null}
      <div className="grid gap-6 lg:grid-cols-2">
        <ProfileCard name={user.name} phone={user.phone} email={user.email} roles={user.isOwner ? ["Owner"] : roles.map((r) => r.name)} />
        <PasswordCard />
        <MfaCard enabled={!!user.mfaEnabledAt} />
        <SessionsCard sessions={sessions.map((x) => ({ id: x.id, current: x.current, ip: x.ip, userAgent: x.userAgent, lastSeen: f.dateTime(x.lastSeenAt), created: f.dateTime(x.createdAt) }))} />
      </div>
    </div>
  );
}
