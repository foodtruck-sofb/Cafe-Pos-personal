import fs from "node:fs/promises";
import { getActor } from "@/server/auth/context";
import { isPublicKind, resolveUpload } from "@/server/uploads";

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", pdf: "application/pdf" };

/** Serves uploads. Menu images are public; documents (invoices, receipts) require a signed-in user of the same business. */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const resolved = resolveUpload(path);
  if (!resolved) return new Response("Not found", { status: 404 });
  if (!isPublicKind(resolved.kind)) {
    const actor = await getActor();
    if (!actor || actor.businessId !== resolved.businessId || !(actor.isOwner || actor.permissions.has("finance.view") || actor.permissions.has("purchasing.manage"))) {
      return new Response("Not found", { status: 404 });
    }
  }
  try {
    const data = await fs.readFile(resolved.file);
    const ext = resolved.file.split(".").pop()!;
    return new Response(data, {
      headers: {
        "Content-Type": TYPES[ext] ?? "application/octet-stream",
        "Cache-Control": isPublicKind(resolved.kind) ? "public, max-age=31536000, immutable" : "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": ext === "pdf" ? "inline" : "inline",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
