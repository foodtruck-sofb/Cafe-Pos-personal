"use server";

import { db } from "@/server/db/client";
import { requestIp } from "@/server/auth/context";
import { toActionError } from "@/server/actions/safe-action";
import {
  getPrimaryBusinessId,
  lookupCustomerPortalByPhone,
  placeWebsiteOrder,
  previewPublicCoupon,
} from "@/server/services/website";
import type { CouponPreviewResult, CustomerLoyaltySummary, PlaceOrderInput, PlaceOrderResult } from "@/components/ordering/customer-order-app";

export async function placeWebsiteOrderAction(input: PlaceOrderInput): Promise<PlaceOrderResult> {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { ok: false, error: "Store is not configured yet." };
    const ip = await requestIp();
    const order = await placeWebsiteOrder(db, { businessId, ip, order: input });
    return {
      ok: true,
      data: {
        orderNumber: order.orderNumber,
        publicToken: order.publicToken,
        status: order.status,
        totalPaise: order.totalPaise,
      },
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function previewCouponAction(
  channelId: string,
  code: string,
  subtotalPaise: number,
  customerPhone?: string,
): Promise<CouponPreviewResult> {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { ok: false, error: "Store not found." };
    const ev = await previewPublicCoupon(db, businessId, { code, channelId, subtotalPaise, customerPhone });
    return { ok: true, code: ev.code, name: ev.name, discountPaise: ev.discountPaise };
  } catch (err) {
    return toActionError(err);
  }
}

export async function lookupCustomerLoyaltyAction(phone: string): Promise<CustomerLoyaltySummary | null> {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return null;
    const res = await lookupCustomerPortalByPhone(db, businessId, phone);
    if (!res) return null;
    return {
      firstName: res.firstName,
      pointsBalance: res.pointsBalance,
      pointsValuePaise: res.pointsValuePaise,
      loyaltyEnabled: res.loyaltyEnabled,
      referralCode: res.referralCode,
    };
  } catch {
    return null;
  }
}

import {
  createWebsiteRazorpayPaymentOrder,
  verifyWebsiteRazorpayPayment,
} from "@/server/services/website";

export async function createRazorpayCheckoutAction(publicToken: string) {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { ok: false as const, error: "Store is not configured." };
    const data = await createWebsiteRazorpayPaymentOrder(db, businessId, publicToken);
    return { ok: true as const, data };
  } catch (err) {
    return toActionError(err);
  }
}

export async function verifyRazorpayCheckoutAction(input: {
  publicToken: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}) {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { ok: false as const, error: "Store is not configured." };
    const data = await verifyWebsiteRazorpayPayment(db, businessId, input);
    return { ok: true as const, data };
  } catch (err) {
    return toActionError(err);
  }
}

import { validatePublicReferralCode } from "@/server/services/website";

export async function validateReferralCodeAction(code: string, customerPhone?: string) {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { valid: false as const, error: "Store is not configured." };
    return validatePublicReferralCode(db, businessId, code, customerPhone);
  } catch {
    return { valid: false as const, error: "Could not verify referral code." };
  }
}
