"use client";

import { useRouter } from "next/navigation";
import type { ChannelMenu } from "@/server/services/menu";
import type { DirectUpiDetails } from "@/components/pos/upi-qr-card";
import { CustomerOrderApp } from "@/components/ordering/customer-order-app";
import { qrOrderAction } from "./actions";

export function QrClient({
  slug,
  menu,
  businessName,
  sendsToKitchenBeforePayment,
  directUpi,
}: {
  slug: string;
  menu: ChannelMenu;
  businessName: string;
  sendsToKitchenBeforePayment: boolean;
  directUpi?: DirectUpiDetails | null;
}) {
  const router = useRouter();
  return (
    <CustomerOrderApp
      mode="qr"
      menu={menu}
      businessName={businessName}
      payAtCounterOnly
      sendsToKitchenBeforePayment={sendsToKitchenBeforePayment}
      directUpi={directUpi}
      placeOrder={(input) =>
        qrOrderAction(slug, {
          ...input,
          fulfillment: input.fulfillment === "dine_in" ? "dine_in" : "takeaway",
        })
      }
      onDone={(token) => router.push(`/o/${token}`)}
    />
  );
}
