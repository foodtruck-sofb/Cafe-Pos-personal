import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { listAdminReviews } from "@/server/services/reviews";
import { getSettings } from "@/server/services/business";
import { ReviewsManager } from "./reviews-manager";

export const metadata = {
  title: "Customer Reviews & Ratings | Food Truck Operations",
};

export default async function ReviewsPage() {
  const actor = await requirePermission("customers.view");
  const canManage = can(actor, "customers.manage");
  const [reviews, settings] = await Promise.all([
    listAdminReviews(db, actor),
    getSettings(db, actor.businessId),
  ]);

  return (
    <div className="ft-reveal space-y-6">
      <ReviewsManager
        initialReviews={reviews.map((r) => ({
          id: r.id,
          orderId: r.orderId,
          orderNumber: r.orderNumber,
          customerName: r.customerName,
          foodRating: r.foodRating,
          deliveryRating: r.deliveryRating,
          rating: r.rating,
          comment: r.comment,
          source: r.source,
          isVerified: r.isVerified,
          isPublished: r.isPublished,
          isFeatured: r.isFeatured,
          adminReply: r.adminReply,
          createdAt: r.createdAt.toISOString(),
        }))}
        canManage={canManage}
        locale={settings.locale}
        timeZone={settings.timezone}
      />
    </div>
  );
}
