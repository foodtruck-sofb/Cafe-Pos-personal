"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/server/db/client";
import { requestIp } from "@/server/auth/context";
import { toActionError } from "@/server/actions/safe-action";
import { submitCustomerOrderReview } from "@/server/services/reviews";
import {
  changeCustomerPassword,
  clearCustomerSessionCookie,
  getAuthenticatedCustomerActiveOrders,
  loginCustomerAccount,
  readAuthenticatedCustomerCookie,
  registerCustomerAccount,
  setCustomerSessionCookie,
  updateCustomerCelebrations,
  updateCustomerProfile,
} from "@/server/services/customer-auth";
import type { SpecialOccasion } from "@/server/db/schema/people";
import {
  getCustomerPortalById,
  getPrimaryBusinessId,
  joinPublicRewards,
} from "@/server/services/website";

export async function getAuthenticatedPortalAction() {
  const businessId = await getPrimaryBusinessId(db);
  if (!businessId) return { authenticated: false as const, portal: null };
  const session = await readAuthenticatedCustomerCookie(businessId);
  if (!session) return { authenticated: false as const, portal: null };

  const portal = await getCustomerPortalById(db, businessId, session.customerId);
  if (!portal) {
    await clearCustomerSessionCookie();
    return { authenticated: false as const, portal: null };
  }

  return {
    authenticated: true as const,
    name: portal.fullName,
    phone: portal.phone,
    portal,
  };
}

export async function getAuthenticatedActiveOrdersAction() {
  const businessId = await getPrimaryBusinessId(db);
  if (!businessId) return [];
  const session = await readAuthenticatedCustomerCookie(businessId);
  if (!session) return [];
  return getAuthenticatedCustomerActiveOrders(db, businessId, session.customerId);
}

export async function registerCustomerAction(input: {
  name: string;
  phone: string;
  password: string;
  email?: string;
  birthday?: string;
  anniversary?: string;
  specialOccasions?: SpecialOccasion[];
  marketingConsent?: boolean;
}) {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { ok: false as const, error: "Store is not configured." };
    const ip = (await requestIp()) ?? "unknown";
    const res = await registerCustomerAccount(db, businessId, ip, input);
    await setCustomerSessionCookie(res.customerId, businessId);
    return { ok: true as const, data: { name: res.name, phone: res.phone, portal: res.portal } };
  } catch (err) {
    return toActionError(err);
  }
}

export async function loginCustomerAction(input: { phone: string; password: string }) {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { ok: false as const, error: "Store is not configured." };
    const ip = (await requestIp()) ?? "unknown";
    const res = await loginCustomerAccount(db, businessId, ip, input);
    await setCustomerSessionCookie(res.customerId, businessId);
    return { ok: true as const, data: { name: res.name, phone: res.phone, portal: res.portal } };
  } catch (err) {
    return toActionError(err);
  }
}

export async function logoutCustomerAction() {
  await clearCustomerSessionCookie();
  return { ok: true as const };
}

export async function updateCustomerCelebrationsAction(input: {
  birthday?: string | null;
  anniversary?: string | null;
  specialOccasions?: SpecialOccasion[];
  marketingConsent?: boolean;
}) {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { ok: false as const, error: "Store is not configured." };
    const session = await readAuthenticatedCustomerCookie(businessId);
    if (!session) return { ok: false as const, error: "Please sign in to update your special days." };
    const portal = await updateCustomerCelebrations(db, businessId, session.customerId, input);
    return { ok: true as const, data: portal };
  } catch (err) {
    return toActionError(err);
  }
}

export async function updateCustomerProfileAction(input: { name: string; email?: string | null }) {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { ok: false as const, error: "Store is not configured." };
    const session = await readAuthenticatedCustomerCookie(businessId);
    if (!session) return { ok: false as const, error: "Please sign in to update your profile." };
    const portal = await updateCustomerProfile(db, businessId, session.customerId, input);
    return { ok: true as const, data: portal };
  } catch (err) {
    return toActionError(err);
  }
}

export async function changeCustomerPasswordAction(input: { currentPassword: string; newPassword: string }) {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { ok: false as const, error: "Store is not configured." };
    const session = await readAuthenticatedCustomerCookie(businessId);
    if (!session) return { ok: false as const, error: "Please sign in to change your password." };
    await changeCustomerPassword(db, businessId, session.customerId, input);
    return { ok: true as const };
  } catch (err) {
    return toActionError(err);
  }
}

export async function joinRewardsAction(input: { name: string; phone: string }) {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { ok: false as const, error: "Store is not configured." };
    const ip = await requestIp();
    const portal = await joinPublicRewards(db, businessId, ip, input);
    if (!portal) return { ok: false as const, error: "Could not create rewards profile." };
    return { ok: true as const, data: portal };
  } catch (err) {
    return toActionError(err);
  }
}

export async function submitOrderReviewAction(input: {
  orderId: string;
  foodRating: number;
  deliveryRating?: number | null;
  comment?: string;
}) {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { ok: false as const, error: "Store is not configured." };
    const session = await readAuthenticatedCustomerCookie(businessId);
    if (!session) return { ok: false as const, error: "Please sign in to submit your review." };
    const portal = await getCustomerPortalById(db, businessId, session.customerId);
    if (!portal) return { ok: false as const, error: "Account not found." };
    const ip = (await requestIp()) ?? "unknown";

    await submitCustomerOrderReview(db, businessId, ip, {
      customerId: session.customerId,
      customerName: portal.fullName,
      orderId: input.orderId,
      foodRating: input.foodRating,
      deliveryRating: input.deliveryRating,
      comment: input.comment,
    });

    revalidatePath("/onlineorders");
    revalidatePath("/onlineorders/rewards");
    const updatedPortal = await getCustomerPortalById(db, businessId, session.customerId);
    return { ok: true as const, data: updatedPortal };
  } catch (err) {
    return toActionError(err);
  }
}
