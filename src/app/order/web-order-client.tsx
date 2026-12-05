"use client";

import { useRouter } from "next/navigation";
import type { ChannelMenu } from "@/server/services/menu";
import type { DirectUpiDetails } from "@/components/pos/upi-qr-card";
import type { WebsiteConfig } from "@/lib/website-config";
import { CustomerOrderApp } from "@/components/ordering/customer-order-app";
import { lookupCustomerLoyaltyAction, placeWebsiteOrderAction, previewCouponAction } from "./actions";

export function WebOrderClient({
  menu,
  channelId,
  businessName,
  sendsToKitchenBeforePayment,
  directUpi,
  orderConfig,
  initialReferralCode,
}: {
  menu: ChannelMenu;
  channelId: string;
  businessName: string;
  sendsToKitchenBeforePayment: boolean;
  directUpi?: DirectUpiDetails | null;
  orderConfig: WebsiteConfig["pages"]["order"];
  initialReferralCode?: string;
}) {
  const router = useRouter();
  return (
    <CustomerOrderApp
      mode="qr"
      menu={menu}
      businessName={businessName}
      payAtCounterOnly={!directUpi}
      sendsToKitchenBeforePayment={sendsToKitchenBeforePayment}
      directUpi={directUpi}
      showCouponBox={orderConfig.showCouponBox}
      showComboUpsells={orderConfig.showComboUpsells}
      showLoyaltyRedemption={orderConfig.showLoyaltyRedemption}
      dealNudgeThresholdPaise={orderConfig.dealNudgeThresholdPaise}
      dealNudgeText={orderConfig.dealNudgeText}
      comboUpsellTitle={orderConfig.comboUpsellTitle}
      comboUpsellSubtitle={orderConfig.comboUpsellSubtitle}
      initialReferralCode={initialReferralCode}
      onPreviewCoupon={(code, subtotal, phone) => previewCouponAction(channelId, code, subtotal, phone)}
      onLookupCustomer={lookupCustomerLoyaltyAction}
      placeOrder={placeWebsiteOrderAction}
      onDone={(token) => router.push(`/o/${token}`)}
    />
  );
}
