import { getActor } from "@/server/auth/context";
import { isPublicKind, resolveUpload, readUploadData } from "@/server/uploads";
import { db } from "@/server/db/client";
import { isLiveMediaPath } from "@/server/services/kiosk/media";

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", pdf: "application/pdf", mp4: "video/mp4", webm: "video/webm" };

/** Serves uploads. Menu images are public; documents (invoices, receipts) require a signed-in user of the same business. */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const resolved = resolveUpload(path);
  if (!resolved) return new Response("Not found", { status: 404 });
  // Kiosk media: public once published content references it; before that, only kiosk editors can see it.
  let publicFile = isPublicKind(resolved.kind);
  if (resolved.kind === "kiosk") {
    publicFile = await isLiveMediaPath(db, `/uploads/${resolved.key}`);
    if (!publicFile) {
      const actor = await getActor();
      if (!actor || actor.businessId !== resolved.businessId || !(actor.isOwner || actor.permissions.has("kiosk.content") || actor.permissions.has("kiosk.publish"))) {
        return new Response("Not found", { status: 404 });
      }
    }
  } else if (!publicFile) {
    const actor = await getActor();
    if (
      !actor ||
      actor.businessId !== resolved.businessId ||
      !(
        actor.isOwner ||
        actor.permissions.has("finance.view") ||
        actor.permissions.has("purchasing.manage") ||
        actor.permissions.has("suppliers.pay")
      )
    ) {
      return new Response("Not found", { status: 404 });
    }
  }
  const data = await readUploadData(resolved);
  if (!data) return new Response("Not found", { status: 404 });
  const ext = resolved.name.split(".").pop()!;
  return new Response(data as unknown as BodyInit, {
    headers: {
      "Content-Type": TYPES[ext] ?? "application/octet-stream",
      "Cache-Control": publicFile ? "public, max-age=31536000, immutable" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": ext === "pdf" ? "inline" : "inline",
    },
  });
}
