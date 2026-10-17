import { redirect } from "next/navigation";
import { db } from "@/server/db/client";
import { getActor } from "@/server/auth/context";
import { hasAnyUser } from "@/server/services/setup";
import { homeFor } from "@/lib/nav";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (!(await hasAnyUser(db))) redirect("/setup");
  const actor = await getActor();
  redirect(actor ? homeFor(actor.permissions, actor.isOwner) : "/login");
}
