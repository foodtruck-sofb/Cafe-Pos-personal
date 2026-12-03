import { revalidatePath } from "next/cache";
import { db } from "@/server/db/client";
import { getActor } from "@/server/auth/context";
import { enforceRateLimit } from "@/server/rate-limit";
import { uploadMedia } from "@/server/services/kiosk/media";
import { AppError, errorHeaders, httpStatus, logError } from "@/server/errors";

const MAX_REQUEST_BYTES = 26 * 1024 * 1024;

function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * Kiosk Studio upload (multipart). A route handler rather than a server action because kiosk video
 * exceeds the app-wide 4 MB server-action limit, which stays unchanged for everything else.
 */
export async function POST(req: Request) {
  // Same-origin only (the session cookie is SameSite=Lax; this closes the remaining gap).
  if (!isSameOrigin(req)) return Response.json({ error: "Bad origin" }, { status: 403 });
  const actor = await getActor();
  if (!actor) return Response.json({ error: "Your session has expired. Please sign in again." }, { status: 401 });
  if (!actor.isOwner && !actor.permissions.has("kiosk.content")) return Response.json({ error: "You don't have permission to do that." }, { status: 403 });
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX_REQUEST_BYTES) return Response.json({ error: "File is too large (max 25 MB)." }, { status: 413 });
  try {
    await enforceRateLimit(db, `kiosk-media-upload:${actor.userId ?? actor.businessId}`, 30, 60);
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return Response.json({ error: "Choose a file." }, { status: 400 });
    const name = String(form.get("name") ?? "").slice(0, 80);
    const folder = String(form.get("folder") ?? "").slice(0, 40);
    const replaceId = String(form.get("replaceId") ?? "");
    if (replaceId && !/^[0-9a-f-]{36}$/.test(replaceId)) return Response.json({ error: "Bad media id." }, { status: 400 });
    const row = await uploadMedia(db, actor, file, { name, folder: folder || null, replaceId: replaceId || undefined });
    revalidatePath("/kiosk-studio/media");
    return Response.json({ id: row.id, name: row.name });
  } catch (err) {
    if (err instanceof AppError) return Response.json({ error: err.message }, { status: httpStatus(err), headers: errorHeaders(err) });
    logError("kiosk media upload", err);
    return Response.json({ error: "Upload failed. Please try again." }, { status: 500 });
  }
}
