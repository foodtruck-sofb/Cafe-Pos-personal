import { redirect } from "next/navigation";
import { db } from "@/server/db/client";
import { hasAnyUser } from "@/server/services/setup";
import { SetupForm } from "../forms";

export const metadata = { title: "Set up your business" };
export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if (await hasAnyUser(db)) redirect("/login");
  return (
    <>
      <h1 className="text-2xl font-semibold">Set up your food truck</h1>
      <p className="mt-1 mb-6 text-sm text-muted">
        Create the owner account. There are no default logins — this is the only way in, and it works only once.
      </p>
      <SetupForm needsToken={process.env.NODE_ENV === "production"} />
    </>
  );
}
