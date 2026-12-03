import type { NextRequest } from "next/server";
import { handlePartnerWebhook } from "@/server/services/integrations/partner-webhook";

export async function POST(req: NextRequest) {
  return handlePartnerWebhook(req, {
    provider: "zomato",
    label: "Zomato",
    secretEnvVar: "ZOMATO_WEBHOOK_SECRET",
    enabledEnvVar: "ZOMATO_WEBHOOK_ENABLED",
    outletKey: "res_id",
    eventTypeKeys: ["event_type", "action"],
    secretHeaders: ["x-zomato-secret", "x-webhook-secret", "x-zomato-token"],
    duplicateBody: { status: "success", message: "Duplicate event acknowledged" },
    ackBody: () => ({ status: "success", message: "Event received" }),
  });
}
