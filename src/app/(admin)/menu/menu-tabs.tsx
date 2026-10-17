import { TabNav } from "@/components/ui/layout";

export function MenuTabs({ active }: { active: "products" | "categories" | "modifiers" }) {
  return (
    <TabNav
      tabs={[
        { href: "/menu", label: "Products", active: active === "products" },
        { href: "/menu/categories", label: "Categories", active: active === "categories" },
        { href: "/menu/modifiers", label: "Modifiers & add-ons", active: active === "modifiers" },
      ]}
    />
  );
}
