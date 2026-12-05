import { redirect } from "next/navigation";
export default function LegacyOrderRedirect() {
  redirect("/onlineorders/order");
}
