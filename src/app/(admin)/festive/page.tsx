import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { getWebsiteConfig } from "@/server/services/website";
import { FestiveManager } from "./festive-manager";

export const metadata = {
  title: "Festive & Visual Effects Manager | Food Truck Operations",
};

export default async function FestiveManagerPage() {
  const actor = await requirePermission("website.manage");
  const config = await getWebsiteConfig(db, actor.businessId);

  return (
    <div className="ft-reveal space-y-6">
      <FestiveManager initialConfig={config} />
    </div>
  );
}
