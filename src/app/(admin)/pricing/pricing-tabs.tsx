import { TabNav } from "@/components/ui/layout";

export function PricingTabs({ active }: { active: "matrix" | "changes" | "rules" | "simulator" | "history" | "channels" }) {
  const t = (k: typeof active, href: string, label: string) => ({ href, label, active: active === k });
  return (
    <TabNav
      tabs={[
        t("matrix", "/pricing", "Price matrix"),
        t("changes", "/pricing/changes", "Changes & publishing"),
        t("rules", "/pricing/rules", "Pricing rules"),
        t("simulator", "/pricing/simulator", "Margin simulator"),
        t("history", "/pricing/history", "Price history"),
        t("channels", "/pricing/channels", "Channels & fees"),
      ]}
    />
  );
}
