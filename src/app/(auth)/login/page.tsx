import { redirect } from "next/navigation";
import { db } from "@/server/db/client";
import { getActor } from "@/server/auth/context";
import { hasAnyUser } from "@/server/services/setup";
import { homeFor } from "@/lib/nav";
import { LoginForm } from "../forms";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (!(await hasAnyUser(db))) redirect("/setup");
  const actor = await getActor();
  if (actor) redirect(homeFor(actor.permissions, actor.isOwner));
  return (
    <>
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Owner and staff accounts.</p>
      <LoginForm />
    </>
  );
}
