import { requirePermission } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { getDraft, listVersions, validateForPublish } from "@/server/services/kiosk/config";
import { PublishPanel } from "./publish-panel";

export const metadata = { title: "Preview & publish kiosk" };

export default async function KioskPublishPage() {
  const actor = await requirePermission("kiosk.content");
  const draft = await getDraft(db, actor.businessId);
  const [problems, versions] = await Promise.all([validateForPublish(db, actor.businessId, draft.config), listVersions(db, actor.businessId)]);
  return (
    <PublishPanel
      dirty={draft.dirty}
      liveVersion={draft.live?.version ?? null}
      problems={problems.map((p) => p.message)}
      canPublish={actor.isOwner || actor.permissions.has("kiosk.publish")}
      versions={versions.map((v) => ({ id: v.id, version: v.version, note: v.note, publishedAt: v.publishedAt.toISOString(), publishedBy: v.publishedBy }))}
    />
  );
}
