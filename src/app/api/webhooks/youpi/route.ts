import { NextRequest, NextResponse } from "next/server";
import { db } from "@/server/db/client";
import { handleYoupiWebhook } from "@/server/services/integrations/webhooks";
import { enforceWebhookRateLimit } from "@/server/services/integrations/webhook-rate-limit";
import { AppError, errorHeaders, httpStatus, logError } from "@/server/errors";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    if (rawBody.length > 512_000) return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    await enforceWebhookRateLimit(db, "youpi", req.headers);
    const res = await handleYoupiWebhook(db, rawBody, req.headers);
    return NextResponse.json(res.body, { status: res.status });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json({ error: err.message }, { status: httpStatus(err), headers: errorHeaders(err) });
    }
    logError("webhook.youpi.route", err);
    return NextResponse.json({ error: "YouPI-PG webhook intake failed" }, { status: 500 });
  }
}
