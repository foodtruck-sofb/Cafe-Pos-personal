import { requirePermission } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { getDraft } from "@/server/services/kiosk/config";
import { pickerMedia } from "../studio-data";
import { ScreensEditor } from "./screens-editor";

export const metadata = { title: "Kiosk screens" };

export default async function KioskScreensPage() {
  const actor = await requirePermission("kiosk.content");
  const [draft, media] = await Promise.all([getDraft(db, actor.businessId), pickerMedia(actor.businessId)]);
  return <ScreensEditor screens={draft.config.screens} translations={draft.config.translations} languages={draft.config.behavior.languages} defaultLanguage={draft.config.behavior.defaultLanguage} media={media} />;
}
