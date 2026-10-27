import { requirePermission } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { getDraft } from "@/server/services/kiosk/config";
import { pickerMedia } from "../studio-data";
import { ThemeBehaviorEditor } from "./theme-behavior-editor";

export const metadata = { title: "Kiosk theme & behavior" };

export default async function KioskThemePage() {
  const actor = await requirePermission("kiosk.content");
  const [draft, media] = await Promise.all([getDraft(db, actor.businessId), pickerMedia(actor.businessId)]);
  return <ThemeBehaviorEditor theme={draft.config.theme} behavior={draft.config.behavior} media={media} />;
}
