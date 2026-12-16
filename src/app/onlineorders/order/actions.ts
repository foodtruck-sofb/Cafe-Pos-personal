"use server";

import { db } from "@/server/db/client";
import { requestIp } from "@/server/auth/context";
import { toActionError } from "@/server/actions/safe-action";
import {
  getPrimaryBusinessId,
  lookupCustomerPortalByPhone,
  placeWebsiteOrder,
  previewPublicCoupon,
  uploadPublicPaymentProof,
} from "@/server/services/website";
import { readAuthenticatedCustomerCookie } from "@/server/services/customer-auth";
import type { CouponPreviewResult, CustomerLoyaltySummary, PlaceOrderInput, PlaceOrderResult } from "@/components/ordering/customer-order-app";

export async function placeWebsiteOrderAction(input: PlaceOrderInput): Promise<PlaceOrderResult> {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { ok: false, error: "Store is not configured yet." };
    const ip = await requestIp();
    let authenticatedCustomerId: string | undefined;
    if ((input.loyaltyPointsToRedeem ?? 0) > 0) {
      const session = await readAuthenticatedCustomerCookie(businessId);
      if (!session) {
        return { ok: false, error: "Please sign in to your account to redeem loyalty points." };
      }
      authenticatedCustomerId = session.customerId;
    }
    const order = await placeWebsiteOrder(db, { businessId, ip, order: input, authenticatedCustomerId });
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
  checkWebsiteYoupiPaymentStatus,
  createWebsiteRazorpayPaymentOrder,
  createWebsiteYoupiPaymentSession,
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

export async function createYoupiCheckoutAction(publicToken: string) {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { ok: false as const, error: "Store is not configured." };
    const data = await createWebsiteYoupiPaymentSession(db, businessId, publicToken);
    return { ok: true as const, data };
  } catch (err) {
    return toActionError(err);
  }
}

export async function checkYoupiPaymentStatusAction(publicToken: string) {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { ok: false as const, error: "Store is not configured." };
    const data = await checkWebsiteYoupiPaymentStatus(db, businessId, publicToken);
    return { ok: true as const, data };
  } catch (err) {
    return toActionError(err);
  }
}

import { validatePublicReferralCode } from "@/server/services/website";
import { db as dbClient } from "@/server/db/client";
import * as schema from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { getWebsiteConfig } from "@/server/services/website";
import { enforceRateLimit } from "@/server/rate-limit";
import { invalidateCachePrefix } from "@/server/cache";

export async function validateReferralCodeAction(code: string, customerPhone?: string) {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { valid: false as const, error: "Store is not configured." };
    return validatePublicReferralCode(db, businessId, code, customerPhone);
  } catch {
    return { valid: false as const, error: "Could not verify referral code." };
  }
}

export async function requestPincodeAction(input: { pincode: string; areaName?: string; phone?: string }) {
  try {
    const businessId = await getPrimaryBusinessId(dbClient);
    if (!businessId) return { ok: false as const, error: "Store is not configured." };
    const ip = await requestIp();
    await enforceRateLimit(dbClient, `pincode-req:${ip ?? "unknown"}`, 5, 60 * 60, "Too many pincode requests. Try again later.");
    const pin = input.pincode.trim().slice(0, 12);
    if (!/^[A-Za-z0-9\- ]{4,12}$/.test(pin)) return { ok: false as const, error: "Enter a valid pincode." };

    const cfg = await getWebsiteConfig(dbClient, businessId);
    const existing = cfg.checkout.pincodeRequests ?? [];
    if (!existing.some((r) => r.pincode.toLowerCase() === pin.toLowerCase())) {
      const next = [
        {
          id: `pin-${Date.now()}`,
          pincode: pin,
          areaName: (input.areaName ?? "").trim().slice(0, 80),
          phone: (input.phone ?? "").trim().slice(0, 20),
          requestedAt: new Date().toISOString(),
        },
        ...existing,
      ].slice(0, 50);
      await dbClient
        .update(schema.websiteConfig)
        .set({ config: { ...cfg, checkout: { ...cfg.checkout, pincodeRequests: next } }, updatedAt: new Date() })
        .where(eq(schema.websiteConfig.businessId, businessId));
      invalidateCachePrefix("website:");
    }
    return { ok: true as const };
  } catch (err) {
    return toActionError(err);
  }
}

export async function uploadPaymentProofAction(formData: FormData) {
  try {
    const businessId = await getPrimaryBusinessId(dbClient);
    if (!businessId) return { ok: false as const, error: "Store is not configured." };
    const ip = await requestIp();
    const file = formData.get("file");
    if (!(file instanceof File)) return { ok: false as const, error: "Choose an image file." };
    const data = await uploadPublicPaymentProof(dbClient, businessId, ip, file);
    return { ok: true as const, url: data.url };
  } catch (err) {
    return toActionError(err);
  }
}
