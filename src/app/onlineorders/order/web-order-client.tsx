"use client";

import { useRouter } from "next/navigation";
import type { ChannelMenu } from "@/server/services/menu";
import type { DirectUpiDetails } from "@/components/pos/upi-qr-card";
import type { WebsiteConfig } from "@/lib/website-config";
import { CustomerOrderApp } from "@/components/ordering/customer-order-app";
import {
  createRazorpayCheckoutAction,
  lookupCustomerLoyaltyAction,
  placeWebsiteOrderAction,
  previewCouponAction,
  validateReferralCodeAction,
  verifyRazorpayCheckoutAction,
} from "./actions";

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
  }
}

async function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (window.Razorpay) return true;
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function WebOrderClient({
  menu,
  channelId,
  businessName,
  sendsToKitchenBeforePayment,
  directUpi,
  razorpayEnabled,
  orderConfig,
  checkoutConfig,
  initialReferralCode,
  initialCategoryId,
  initialSearch,
  initialCheckout,
  initialItemId,
}: {
  menu: ChannelMenu;
  channelId: string;
  businessName: string;
  sendsToKitchenBeforePayment: boolean;
  directUpi?: DirectUpiDetails | null;
  razorpayEnabled: boolean;
  orderConfig: WebsiteConfig["pages"]["order"];
  checkoutConfig: WebsiteConfig["checkout"];
  initialReferralCode?: string;
  initialCategoryId?: string;
  initialSearch?: string;
  initialCheckout?: boolean;
  initialItemId?: string;
}) {
  const router = useRouter();

  const handleRazorpayPay = async (publicToken: string) => {
    const created = await createRazorpayCheckoutAction(publicToken);
    if (!created.ok) return;
    const loaded = await loadRazorpayScript();
    if (!loaded || !window.Razorpay) return;

    await new Promise<void>((resolve) => {
      const rz = new window.Razorpay!({
        key: created.data.keyId,
        amount: created.data.amountPaise,
        currency: created.data.currency,
        name: created.data.businessName,
        description: `Order #${created.data.orderNumber}`,
        order_id: created.data.razorpayOrderId,
        prefill: {
          name: created.data.customerName,
          contact: created.data.customerPhone,
        },
        handler: async (resp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          await verifyRazorpayCheckoutAction({
            publicToken,
            razorpayOrderId: resp.razorpay_order_id,
            razorpayPaymentId: resp.razorpay_payment_id,
            razorpaySignature: resp.razorpay_signature,
          });
          resolve();
        },
        modal: {
          ondismiss: () => resolve(),
        },
      });
      rz.open();
    });
  };

  return (
    <CustomerOrderApp
      mode="qr"
      menu={menu}
      businessName={businessName}
      payAtCounterOnly={!directUpi && !razorpayEnabled}
      sendsToKitchenBeforePayment={sendsToKitchenBeforePayment}
      directUpi={directUpi}
      razorpayEnabled={razorpayEnabled}
      onRazorpayPay={handleRazorpayPay}
      collectFullCustomerDetails
      checkoutConfig={checkoutConfig}
      embeddedInSite
      showCouponBox={orderConfig.showCouponBox}
      showComboUpsells={orderConfig.showComboUpsells}
      showLoyaltyRedemption={orderConfig.showLoyaltyRedemption}
      dealNudgeThresholdPaise={orderConfig.dealNudgeThresholdPaise}
      dealNudgeText={orderConfig.dealNudgeText}
      comboUpsellTitle={orderConfig.comboUpsellTitle}
      comboUpsellSubtitle={orderConfig.comboUpsellSubtitle}
      initialReferralCode={initialReferralCode}
      initialCategoryId={initialCategoryId}
      initialSearch={initialSearch}
      initialStep={initialCheckout ? "review" : undefined}
      initialProductId={initialItemId}
      onPreviewCoupon={(code, subtotal, phone) => previewCouponAction(channelId, code, subtotal, phone)}
      onLookupCustomer={lookupCustomerLoyaltyAction}
      onValidateReferral={validateReferralCodeAction}
      placeOrder={placeWebsiteOrderAction}
      onDone={(token) => router.push(`/o/${token}`)}
    />
  );
}
