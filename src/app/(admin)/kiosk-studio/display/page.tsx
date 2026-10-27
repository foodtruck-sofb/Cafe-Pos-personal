import { requirePermission } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { getDraft } from "@/server/services/kiosk/config";
import { kioskMenuOptions, pickerMedia } from "../studio-data";
import { DisplayEditor } from "./display-editor";

export const metadata = { title: "Kiosk menu display" };

export default async function KioskDisplayPage() {
  const actor = await requirePermission("kiosk.content");
  const [draft, media, menu] = await Promise.all([getDraft(db, actor.businessId), pickerMedia(actor.businessId), kioskMenuOptions(actor.businessId)]);
  return <DisplayEditor display={draft.config.display} media={media} categories={menu.categories} products={menu.products} />;
}
