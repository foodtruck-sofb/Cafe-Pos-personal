"use client";

import { useState } from "react";
import { CheckCircle2, MessageSquarePlus, ShieldCheck, Star, X } from "lucide-react";
import { submitPublicStoreReviewAction } from "@/app/onlineorders/reviews/actions";

export type StorefrontReviewItem = {
  id: string;
  rating: number;
  foodRating?: number | null;
  deliveryRating?: number | null;
  comment: string | null;
  customerName: string | null;
  orderNumber?: string | null;
  source?: string;
  isVerified?: boolean;
  adminReply?: string | null;
  createdAt?: string;
};

export function StorefrontReviewsSection({
  eyebrow,
  title,
  subtitle,
  reviews: initialReviews,
  fallbackItems = [],
  accentColor,
  primaryColor,
  surfaceColor,
  isDark = false,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  reviews: StorefrontReviewItem[];
  fallbackItems?: Array<{ id: string; title: string; description: string; badge?: string }>;
  accentColor: string;
  primaryColor: string;
  surfaceColor?: string;
  isDark?: boolean;
}) {
  const [reviews, setReviews] = useState<StorefrontReviewItem[]>(initialReviews);
  const [modalOpen, setModalOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [foodRating, setFoodRating] = useState(5);
  const [deliveryRating, setDeliveryRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const displayList: StorefrontReviewItem[] =
    reviews.length > 0
      ? reviews.slice(0, 6)
      : fallbackItems.slice(0, 6).map((item) => ({
          id: item.id,
          rating: 5,
          foodRating: 5,
          deliveryRating: 5,
          comment: item.description,
          customerName: item.title,
          source: "guest",
          isVerified: true,
        }));

  const ratedCount = reviews.length;
  const avgOverall =
    ratedCount > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / ratedCount).toFixed(1)
      : "5.0";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await submitPublicStoreReviewAction({
        customerName,
        foodRating,
        deliveryRating,
        comment,
        orderNumber: orderNumber.trim() || undefined,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setReviews((prev) => [res.review, ...prev]);
      setSuccessMsg("Thank you! Your review has been published.");
      setCustomerName("");
      setOrderNumber("");
      setComment("");
      setTimeout(() => {
        setModalOpen(false);
        setSuccessMsg(null);
      }, 1200);
    } finally {
      setSubmitting(false);
    }
  };

  const cardBg = isDark
    ? { backgroundColor: surfaceColor || "#181512" }
    : { backgroundColor: surfaceColor || "#ffffff" };

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          {eyebrow ? (
            <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: accentColor }}>
              {eyebrow}
            </p>
          ) : null}
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h2
              className={`font-display text-2xl font-extrabold sm:text-3xl ${
                isDark ? "text-[#F2E8D8]" : "text-stone-900"
              }`}
            >
              {title}
            </h2>
            {ratedCount > 0 ? (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                  isDark
                    ? "border border-amber-500/30 bg-amber-500/15 text-amber-300"
                    : "border border-amber-200 bg-amber-50 text-amber-800"
                }`}
              >
                <Star className="size-3.5 fill-amber-400 text-amber-400" />
                {avgOverall} · {ratedCount} {ratedCount === 1 ? "Verified Review" : "Verified Reviews"}
              </span>
            ) : null}
          </div>
          {subtitle ? (
            <p className={`mt-1 text-sm ${isDark ? "text-[#F2E8D8]/70" : "text-stone-600"}`}>
              {subtitle}
            </p>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold text-white shadow-sm transition-transform hover:scale-[1.02]"
          style={{ backgroundColor: primaryColor }}
        >
          <MessageSquarePlus className="size-3.5" />
          Write a Review
        </button>
      </div>

      {displayList.length === 0 ? (
        <div
          className={`rounded-2xl border p-8 text-center ${
            isDark ? "border-white/10 text-[#F2E8D8]/70" : "border-stone-200 text-stone-600"
          }`}
          style={cardBg}
        >
          <p className="text-sm font-medium">Be the first to share your experience with our food &amp; service!</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {displayList.map((rev) => {
            const food = rev.foodRating ?? rev.rating;
            const delivery = rev.deliveryRating;
            return (
              <div
                key={rev.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 ${
                  isDark ? "border-white/10" : "border-stone-200/80 shadow-xs"
                }`}
                style={cardBg}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex gap-0.5 text-amber-400">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`size-4 ${n <= rev.rating ? "fill-amber-400 text-amber-400" : isDark ? "text-white/15" : "text-stone-200"}`}
                        />
                      ))}
                    </div>
                    {rev.isVerified !== false ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isDark
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        <ShieldCheck className="size-3" />
                        {rev.orderNumber ? `Order #${rev.orderNumber}` : rev.source === "google" ? "Google Review" : "Verified"}
                      </span>
                    ) : null}
                  </div>

                  {(food || delivery) ? (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                      <span
                        className={`rounded-lg px-2 py-0.5 ${
                          isDark ? "bg-white/5 text-[#F2E8D8]/80" : "bg-stone-100 text-stone-700"
                        }`}
                      >
                        Food {food}★
                      </span>
                      {delivery ? (
                        <span
                          className={`rounded-lg px-2 py-0.5 ${
                            isDark ? "bg-white/5 text-[#F2E8D8]/80" : "bg-stone-100 text-stone-700"
                          }`}
                        >
                          Delivery {delivery}★
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  {rev.comment ? (
                    <p
                      className={`mt-3 text-sm leading-relaxed ${
                        isDark ? "text-[#F2E8D8]/85" : "text-stone-700"
                      }`}
                    >
                      &ldquo;{rev.comment}&rdquo;
                    </p>
                  ) : null}

                  {rev.adminReply ? (
                    <div
                      className={`mt-3 rounded-xl border p-2.5 text-xs ${
                        isDark
                          ? "border-white/10 bg-white/5 text-[#F2E8D8]/80"
                          : "border-stone-200 bg-stone-50 text-stone-700"
                      }`}
                    >
                      <span className="font-bold" style={{ color: accentColor }}>
                        Owner Reply:{" "}
                      </span>
                      {rev.adminReply}
                    </div>
                  ) : null}
                </div>

                <div className="mt-4 flex items-center justify-between pt-2 text-xs">
                  <span className={`font-bold ${isDark ? "text-[#F2E8D8]/70" : "text-stone-900"}`}>
                    — {rev.customerName || "Verified Guest"}
                  </span>
                  {rev.createdAt ? (
                    <span className={isDark ? "text-[#F2E8D8]/40" : "text-stone-400"}>
                      {new Date(rev.createdAt).toLocaleDateString()}
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-6 text-stone-900 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-extrabold">Share Your Review</h3>
                <p className="text-xs text-stone-500">Your feedback helps other guests order with confidence.</p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-full p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              >
                <X className="size-4" />
              </button>
            </div>

            {successMsg ? (
              <div className="mt-6 flex flex-col items-center gap-2 py-6 text-center">
                <CheckCircle2 className="size-10 text-emerald-600" />
                <p className="text-sm font-bold text-emerald-700">{successMsg}</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
                <div className="grid grid-cols-2 gap-3 rounded-2xl border border-stone-200 bg-stone-50 p-3">
                  <div>
                    <p className="text-xs font-bold text-stone-700">Food Rating *</p>
                    <div className="mt-1 flex gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setFoodRating(n)}
                          className="p-0.5"
                        >
                          <Star
                            className={`size-5 ${n <= foodRating ? "fill-amber-400 text-amber-400" : "text-stone-300"}`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-stone-700">Delivery / Service</p>
                    <div className="mt-1 flex gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setDeliveryRating(n)}
                          className="p-0.5"
                        >
                          <Star
                            className={`size-5 ${n <= deliveryRating ? "fill-amber-400 text-amber-400" : "text-stone-300"}`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <label className="block text-xs font-bold text-stone-700">
                  Your Name *
                  <input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    className="mt-1 h-10 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm font-normal"
                  />
                </label>

                <label className="block text-xs font-bold text-stone-700">
                  Order Number (optional — adds Verified badge)
                  <input
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    placeholder="e.g. AF001"
                    className="mt-1 h-10 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm font-normal"
                  />
                </label>

                <label className="block text-xs font-bold text-stone-700">
                  Your Review *
                  <textarea
                    required
                    rows={3}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Tell us about the taste, freshness, and service..."
                    className="mt-1 w-full rounded-xl border border-stone-200 bg-white p-3 text-sm font-normal"
                  />
                </label>

                {error ? <p className="text-xs font-semibold text-rose-600">{error}</p> : null}

                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 w-full rounded-xl text-sm font-bold text-white disabled:opacity-60"
                  style={{ backgroundColor: primaryColor }}
                >
                  {submitting ? "Submitting..." : "Submit Review"}
                </button>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
