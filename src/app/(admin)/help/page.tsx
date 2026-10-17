import { requireActor } from "@/server/auth/context";
import { PageHeader } from "@/components/ui/layout";
import { HelpCenter } from "./help-center";

export const metadata = {
  title: "Help & Operational Documentation | Food Truck POS",
};

export default async function HelpPage() {
  await requireActor();

  return (
    <div className="ft-reveal space-y-6">
      <PageHeader
        title="Help &amp; Operational Documentation"
        description="Standard operating procedures, POS speed shortcuts, aggregator troubleshooting, and food truck operational guides."
      />

      <HelpCenter />
    </div>
  );
}
