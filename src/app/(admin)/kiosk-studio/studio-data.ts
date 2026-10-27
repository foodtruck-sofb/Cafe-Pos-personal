import "server-only";
import { db } from "@/server/db/client";
import { getChannelByCode } from "@/server/services/business";
import { loadChannelMenu } from "@/server/services/menu";
import { listMedia } from "@/server/services/kiosk/media";

export type PickerMedia = { id: string; type: "image" | "video"; name: string; url: string; thumb: string | null; width: number | null; height: number | null; folder: string | null };
export type MenuOption = { id: string; name: string; categoryId: string | null; available: boolean; imageUrl: string | null };
export type CategoryOption = { id: string; name: string; productCount: number };

export async function pickerMedia(businessId: string): Promise<PickerMedia[]> {
  return (await listMedia(db, businessId)).map((m) => ({ id: m.id, type: m.type, name: m.name, url: m.path, thumb: m.thumbPath, width: m.width, height: m.height, folder: m.folder }));
}

/** Categories and products as the kiosk channel sees them (live prices/availability are not stored in Studio). */
export async function kioskMenuOptions(businessId: string): Promise<{ categories: CategoryOption[]; products: MenuOption[] }> {
  const channel = await getChannelByCode(db, businessId, "kiosk");
  const menu = await loadChannelMenu(db, businessId, channel.id);
  return {
    categories: menu.categories.map((c) => ({ id: c.id, name: c.name, productCount: c.products.length })),
    products: menu.categories.flatMap((c) => c.products.map((p) => ({ id: p.id, name: p.displayName, categoryId: p.categoryId, available: p.available, imageUrl: p.imageUrl }))),
  };
}
