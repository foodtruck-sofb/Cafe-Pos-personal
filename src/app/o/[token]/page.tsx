import { notFound } from "next/navigation";
import { db } from "@/server/db/client";
import { publicOrderStatus } from "@/server/services/public-ordering";
import { OrderTracker } from "./order-tracker";

export const metadata = { title: "Your order", robots: { index: false } };

export default async function TrackPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const status = await publicOrderStatus(db, token);
  if (!status) notFound();
  return <OrderTracker token={token} initial={status} />;
}
