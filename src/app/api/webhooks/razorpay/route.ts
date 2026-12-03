import { NextRequest, NextResponse } from "next/server";
import { db } from "@/server/db/client";
import { handleRazorpayWebhook } from "@/server/services/integrations/webhooks";
import { enforceWebhookRateLimit } from "@/server/services/integrations/webhook-rate-limit";
import { AppError, errorHeaders, httpStatus, logError } from "@/server/errors";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    if (rawBody.length > 512_000) return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    await enforceWebhookRateLimit(db, "razorpay", req.headers);
    const res = await handleRazorpayWebhook(db, rawBody, req.headers);
    return NextResponse.json(res.body, { status: res.status });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json({ error: err.message }, { status: httpStatus(err), headers: errorHeaders(err) });
    }
    logError("webhook.razorpay.route", err);
    return NextResponse.json({ error: "Webhook intake failed" }, { status: 500 });
  }
}
