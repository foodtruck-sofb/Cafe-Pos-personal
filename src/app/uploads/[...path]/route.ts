import { getActor } from "@/server/auth/context";
import { isPublicKind, resolveUpload, readUploadData } from "@/server/uploads";

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", pdf: "application/pdf" };

/** Serves uploads. Menu images are public; documents (invoices, receipts) require a signed-in user of the same business. */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const resolved = resolveUpload(path);
  if (!resolved) return new Response("Not found", { status: 404 });
  if (!isPublicKind(resolved.kind)) {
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
      "Cache-Control": isPublicKind(resolved.kind) ? "public, max-age=31536000, immutable" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": ext === "pdf" ? "inline" : "inline",
    },
  });
}
