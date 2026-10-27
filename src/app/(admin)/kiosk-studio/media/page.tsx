import { requirePermission } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { listMedia } from "@/server/services/kiosk/media";
import { MediaLibrary } from "./media-library";

export const metadata = { title: "Kiosk media" };

export default async function KioskMediaPage() {
  const actor = await requirePermission("kiosk.content");
  const rows = await listMedia(db, actor.businessId);
  return (
    <MediaLibrary
      items={rows.map((m) => ({
        id: m.id,
        type: m.type,
        name: m.name,
        url: m.path,
        thumb: m.thumbPath,
        width: m.width,
        height: m.height,
        folder: m.folder,
        description: m.description,
        tags: m.tags,
        sizeBytes: m.sizeBytes,
        live: !!m.liveSince,
        createdAt: m.createdAt.toISOString(),
      }))}
    />
  );
}
