import { TabNav } from "@/components/ui/layout";

export function ReportsTabs({ active }: { active: "overview" | "library" }) {
  return (
    <TabNav
      tabs={[
        { href: "/reports", label: "Overview", active: active === "overview" },
        { href: "/reports/library", label: "Report library", active: active === "library" },
      ]}
    />
  );
}
