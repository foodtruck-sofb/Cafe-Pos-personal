"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/server/db/client";
import { requestIp } from "@/server/auth/context";
import { toActionError } from "@/server/actions/safe-action";
import { submitPublicStoreReview } from "@/server/services/reviews";
import { getPrimaryBusinessId } from "@/server/services/website";

export async function submitPublicStoreReviewAction(input: {
  customerName: string;
  foodRating: number;
  deliveryRating?: number | null;
  comment: string;
  orderNumber?: string;
}) {
  try {
    const businessId = await getPrimaryBusinessId(db);
    if (!businessId) return { ok: false as const, error: "Store is not configured." };
    const ip = (await requestIp()) ?? "unknown";
    const review = await submitPublicStoreReview(db, businessId, ip, input);
    revalidatePath("/onlineorders");
    return {
      ok: true as const,
      review: {
        id: review.id,
        orderId: review.orderId,
        orderNumber: review.orderNumber,
        customerName: review.customerName,
        foodRating: review.foodRating,
        deliveryRating: review.deliveryRating,
        rating: review.rating,
        comment: review.comment,
        source: review.source,
        isVerified: review.isVerified,
        isFeatured: review.isFeatured,
        adminReply: review.adminReply,
        createdAt: review.createdAt.toISOString(),
      },
    };
  } catch (err) {
    return toActionError(err);
  }
}
