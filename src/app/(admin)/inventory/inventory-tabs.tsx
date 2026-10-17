import { TabNav } from "@/components/ui/layout";

export function InventoryTabs({ active }: { active: "stock" | "movements" | "counts" | "expiry" | "reorder" | "locations" }) {
  const t = (key: typeof active, href: string, label: string) => ({ href, label, active: active === key });
  return (
    <TabNav
      tabs={[
        t("stock", "/inventory", "Stock levels"),
        t("movements", "/inventory/movements", "Stock ledger"),
        t("counts", "/inventory/counts", "Stocktakes"),
        t("expiry", "/inventory/expiry", "Expiry"),
        t("reorder", "/inventory/reorder", "Reorder"),
        t("locations", "/inventory/locations", "Locations"),
      ]}
    />
  );
}
