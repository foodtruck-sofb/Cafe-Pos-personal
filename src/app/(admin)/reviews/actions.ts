"use server";

import { z } from "zod";
import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import {
  createAdminReview,
  deleteAdminReview,
  updateAdminReview,
} from "@/server/services/reviews";

const sourceEnum = z.enum(["website", "qr", "google", "whatsapp", "admin"]);

export const createReviewAction = action(
  {
    schema: z.object({
      customerName: z.string().trim().min(2).max(80),
      foodRating: z.number().int().min(1).max(5),
      deliveryRating: z.number().int().min(1).max(5).nullish(),
      comment: z.string().trim().max(1000).default(""),
      orderNumber: z.string().trim().max(30).nullish(),
      source: sourceEnum.default("admin"),
      isVerified: z.boolean().default(true),
      isPublished: z.boolean().default(true),
      isFeatured: z.boolean().default(false),
      adminReply: z.string().trim().max(500).nullish(),
    }),
    permission: "customers.manage",
    revalidate: ["/reviews", "/onlineorders"],
  },
  async (input, actor) => {
    const created = await createAdminReview(db, actor, input);
    return { ok: true, id: created.id };
  },
);

export const updateReviewAction = action(
  {
    schema: z.object({
      reviewId: z.uuid(),
      customerName: z.string().trim().min(2).max(80).optional(),
      foodRating: z.number().int().min(1).max(5).optional(),
      deliveryRating: z.number().int().min(1).max(5).nullish(),
      comment: z.string().trim().max(1000).optional(),
      orderNumber: z.string().trim().max(30).nullish(),
      source: sourceEnum.optional(),
      isVerified: z.boolean().optional(),
      isPublished: z.boolean().optional(),
      isFeatured: z.boolean().optional(),
      adminReply: z.string().trim().max(500).nullish(),
    }),
    permission: "customers.manage",
    revalidate: ["/reviews", "/onlineorders"],
  },
  async (input, actor) => {
    await updateAdminReview(db, actor, input);
    return { ok: true };
  },
);

export const deleteReviewAction = action(
  {
    schema: z.object({
      reviewId: z.uuid(),
    }),
    permission: "customers.manage",
    revalidate: ["/reviews", "/onlineorders"],
  },
  async (input, actor) => {
    await deleteAdminReview(db, actor, input.reviewId);
    return { ok: true };
  },
);
