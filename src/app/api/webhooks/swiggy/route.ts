import type { NextRequest } from "next/server";
import { handlePartnerWebhook } from "@/server/services/integrations/partner-webhook";

export async function POST(req: NextRequest) {
  return handlePartnerWebhook(req, {
    provider: "swiggy",
    label: "Swiggy",
    secretEnvVar: "SWIGGY_WEBHOOK_SECRET",
    enabledEnvVar: "SWIGGY_WEBHOOK_ENABLED",
    outletKey: "outlet_id",
    eventTypeKeys: ["event_type", "status"],
    secretHeaders: ["x-swiggy-secret", "x-webhook-secret", "x-swiggy-token"],
    duplicateBody: { status: "acknowledged", duplicate: true },
    ackBody: (eventId) => ({ status: "acknowledged", eventId }),
  });
}
