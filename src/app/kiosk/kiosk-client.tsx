"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { ChannelMenu } from "@/server/services/menu";
import type { DirectUpiDetails } from "@/components/pos/upi-qr-card";
import { CustomerOrderApp } from "@/components/ordering/customer-order-app";
import { kioskOrderAction } from "./actions";

export function KioskClient(props: {
  menu: ChannelMenu;
  businessName: string;
  welcomeMessage: string | null;
  pickupInstructions: string | null;
  idleTimeoutSeconds: number;
  sendsToKitchenBeforePayment: boolean;
  directUpi?: DirectUpiDetails | null;
}) {
  const router = useRouter();
  // Refresh the menu every 5 minutes so prices and sold-out items stay current.
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 5 * 60_000);
    return () => clearInterval(t);
  }, [router]);
  return <CustomerOrderApp mode="kiosk" payAtCounterOnly placeOrder={kioskOrderAction} {...props} />;
}
