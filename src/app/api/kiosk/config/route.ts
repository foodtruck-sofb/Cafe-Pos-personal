import { db } from "@/server/db/client";
import { resolveKioskContext } from "@/server/kiosk-context";
import { kioskRuntime } from "@/server/services/kiosk/config";
import { logError } from "@/server/errors";

/** Published kiosk content for the calling kiosk (polled). Drafts only for signed-in editors (?preview=draft). */
export async function GET(req: Request) {
  const wantDraft = new URL(req.url).searchParams.get("preview") === "draft";
  const ctx = await resolveKioskContext({ wantDraft });
  if (!ctx) return Response.json({ error: "Not a kiosk" }, { status: 401 });
  try {
    const runtime = await kioskRuntime(db, ctx.businessId, ctx.channelId, { draft: ctx.draft });
    return Response.json(runtime, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    logError("kiosk config", err);
    return Response.json({ error: "Couldn't load kiosk content" }, { status: 500 });
  }
}
