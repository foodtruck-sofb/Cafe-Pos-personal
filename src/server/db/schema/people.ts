import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { businessRef, createdAt, id, locations, trucks, ts, users } from "./core";

export const staffProfiles = pgTable("staff_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  jobTitle: text("job_title"),
  payType: text("pay_type").$type<"hourly" | "daily" | "monthly">().notNull().default("hourly"),
  /** Hourly or daily rate in paise; monthly salaries are tracked as expenses. */
  payRatePaise: integer("pay_rate_paise").notNull().default(0),
  overtimeAfterMinutes: integer("overtime_after_minutes"),
  overtimeMultiplierBps: integer("overtime_multiplier_bps").notNull().default(10000),
  emergencyContact: text("emergency_contact"),
  joinedOn: date("joined_on"),
  notes: text("notes"),
});

export const shiftSchedules = pgTable(
  "shift_schedules",
  {
    id: id(),
    businessId: businessRef(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    truckId: uuid("truck_id").references(() => trucks.id),
    locationId: uuid("location_id").references(() => locations.id),
    startsAt: ts("starts_at").notNull(),
    endsAt: ts("ends_at").notNull(),
    role: text("role"),
    notes: text("notes"),
    status: text("status").$type<"scheduled" | "cancelled">().notNull().default("scheduled"),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [check("shift_window_ck", sql`${t.endsAt} > ${t.startsAt}`), index("shift_user_idx").on(t.userId, t.startsAt)],
);

export const attendance = pgTable(
  "attendance",
  {
    id: id(),
    businessId: businessRef(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    shiftId: uuid("shift_id").references(() => shiftSchedules.id),
    clockInAt: ts("clock_in_at").notNull(),
    clockOutAt: ts("clock_out_at"),
    breakMinutes: integer("break_minutes").notNull().default(0),
    source: text("source").$type<"self" | "manager">().notNull().default("self"),
    status: text("status").$type<"open" | "submitted" | "approved" | "rejected">().notNull().default("open"),
    approvedBy: uuid("approved_by").references(() => users.id),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("attendance_open_uq").on(t.userId).where(sql`${t.clockOutAt} is null`),
    index("attendance_user_idx").on(t.userId, t.clockInAt),
  ],
);

export const customers = pgTable(
  "customers",
  {
    id: id(),
    businessId: businessRef(),
    name: text("name"),
    phone: text("phone"),
    email: text("email"),
    birthday: date("birthday"),
    marketingConsent: boolean("marketing_consent").notNull().default(false),
    consentAt: ts("consent_at"),
    consentSource: text("consent_source"),
    unsubscribedAt: ts("unsubscribed_at"),
    referralCode: text("referral_code"),
    referredBy: uuid("referred_by"),
    pointsBalance: integer("points_balance").notNull().default(0),
    notes: text("notes"),
    anonymizedAt: ts("anonymized_at"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("customers_phone_uq").on(t.businessId, t.phone).where(sql`${t.phone} is not null`),
    uniqueIndex("customers_referral_uq").on(t.referralCode).where(sql`${t.referralCode} is not null`),
    check("customer_points_ck", sql`${t.pointsBalance} >= 0`),
  ],
);

export const loyaltyLedger = pgTable(
  "loyalty_ledger",
  {
    id: id(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id),
    orderId: uuid("order_id"),
    points: integer("points").notNull(),
    reason: text("reason").$type<"earn" | "redeem" | "reversal" | "adjustment" | "referral">().notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    actorId: uuid("actor_id").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("loyalty_idem_uq").on(t.idempotencyKey)],
);

export const feedback = pgTable(
  "feedback",
  {
    id: id(),
    businessId: businessRef(),
    orderId: uuid("order_id"),
    customerId: uuid("customer_id").references(() => customers.id),
    rating: integer("rating").notNull(),
    comment: text("comment"),
    source: text("source").notNull().default("qr"),
    createdAt: createdAt(),
  },
  (t) => [check("feedback_rating_ck", sql`${t.rating} between 1 and 5`)],
);

export type SpecialOccasion = {
  id: string;
  occasion: string;
  date: string;
  forWhom?: string;
  note?: string;
};

export const customerAccounts = pgTable(
  "customer_accounts",
  {
    id: id(),
    businessId: businessRef(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    phone: text("phone").notNull(),
    email: text("email"),
    passwordHash: text("password_hash").notNull(),
    anniversary: date("anniversary"),
    specialOccasions: jsonb("special_occasions").$type<SpecialOccasion[]>().notNull().default([]),
    lastLoginAt: ts("last_login_at"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("customer_accounts_biz_phone_uq").on(t.businessId, t.phone),
    uniqueIndex("customer_accounts_customer_uq").on(t.customerId),
  ],
);

export type PunchRewardConfig = {
  id?: string;
  type: "free_gift" | "points" | "coupon";
  label: string;
  productId?: string;
  points?: number;
  couponCode?: string;
};

export type AwardedPunchReward = PunchRewardConfig & {
  cardNumber: number;
  awardedAt: string;
  claimed?: boolean;
};

export const customerPunchRewards = pgTable(
  "customer_punch_rewards",
  {
    id: id(),
    businessId: businessRef(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    customReward: jsonb("custom_reward").$type<PunchRewardConfig | null>().default(null),
    awardedRewards: jsonb("awarded_rewards").$type<AwardedPunchReward[]>().notNull().default([]),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("customer_punch_rewards_customer_uq").on(t.businessId, t.customerId)],
);

export const supportTickets = pgTable(
  "support_tickets",
  {
    id: id(),
    businessId: businessRef(),
    ticketNumber: text("ticket_number").notNull(),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
    orderNumber: text("order_number"),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone").notNull(),
    category: text("category").notNull().default("general_help"),
    subject: text("subject").notNull(),
    description: text("description").notNull(),
    priority: text("priority").$type<"normal" | "urgent">().notNull().default("normal"),
    status: text("status").$type<"open" | "in_progress" | "resolved" | "closed">().notNull().default("open"),
    adminReply: text("admin_reply"),
    repliedAt: ts("replied_at"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("support_tickets_biz_num_uq").on(t.businessId, t.ticketNumber),
    index("support_tickets_biz_status_idx").on(t.businessId, t.status),
  ],
);

export const customerReviews = pgTable(
  "customer_reviews",
  {
    id: id(),
    businessId: businessRef(),
    orderId: uuid("order_id"),
    orderNumber: text("order_number"),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
    customerName: text("customer_name").notNull(),
    foodRating: integer("food_rating").notNull(),
    deliveryRating: integer("delivery_rating"),
    rating: integer("rating").notNull(),
    comment: text("comment").notNull().default(""),
    source: text("source")
      .$type<"website" | "qr" | "google" | "whatsapp" | "admin">()
      .notNull()
      .default("website"),
    isVerified: boolean("is_verified").notNull().default(true),
    isPublished: boolean("is_published").notNull().default(true),
    isFeatured: boolean("is_featured").notNull().default(false),
    adminReply: text("admin_reply"),
    repliedAt: ts("replied_at"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("customer_reviews_biz_pub_idx").on(t.businessId, t.isPublished, t.createdAt),
    index("customer_reviews_biz_order_idx").on(t.businessId, t.orderId),
  ],
);

export type PushPreferences = {
  offers: boolean;
  orders: boolean;
  newDishes: boolean;
  reminders: boolean;
};

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: id(),
    businessId: businessRef(),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    deviceType: text("device_type").$type<"android" | "ios" | "desktop" | "other">().notNull().default("other"),
    prefs: jsonb("prefs")
      .$type<PushPreferences>()
      .notNull()
      .default({ offers: true, orders: true, newDishes: true, reminders: true }),
    isActive: boolean("is_active").notNull().default(true),
    failureCount: integer("failure_count").notNull().default(0),
    lastSeenAt: ts("last_seen_at").notNull().defaultNow(),
    lastPushedAt: ts("last_pushed_at"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("push_subs_biz_endpoint_uq").on(t.businessId, t.endpoint),
    index("push_subs_biz_active_idx").on(t.businessId, t.isActive),
  ],
);

export const pushTemplates = pgTable(
  "push_templates",
  {
    id: id(),
    businessId: businessRef(),
    name: text("name").notNull(),
    category: text("category").notNull().default("offers"),
    title: text("title").notNull(),
    body: text("body").notNull(),
    imageUrl: text("image_url"),
    targetUrl: text("target_url").notNull().default("/onlineorders"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("push_templates_biz_idx").on(t.businessId)],
);

export const pushCampaigns = pgTable(
  "push_campaigns",
  {
    id: id(),
    businessId: businessRef(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    imageUrl: text("image_url"),
    targetUrl: text("target_url").notNull().default("/onlineorders"),
    category: text("category").notNull().default("offers"),
    audience: text("audience")
      .$type<"all" | "registered" | "guest" | "active_recent" | "inactive">()
      .notNull()
      .default("all"),
    status: text("status")
      .$type<"draft" | "scheduled" | "sending" | "sent" | "failed">()
      .notNull()
      .default("draft"),
    scheduledAt: ts("scheduled_at"),
    sentAt: ts("sent_at"),
    totalTargets: integer("total_targets").notNull().default(0),
    sentCount: integer("sent_count").notNull().default(0),
    failedCount: integer("failed_count").notNull().default(0),
    clickCount: integer("click_count").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("push_campaigns_biz_status_idx").on(t.businessId, t.status, t.createdAt)],
);

export const pushDeliveryLogs = pgTable(
  "push_delivery_logs",
  {
    id: id(),
    businessId: businessRef(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => pushCampaigns.id, { onDelete: "cascade" }),
    subscriptionId: uuid("subscription_id").references(() => pushSubscriptions.id, { onDelete: "set null" }),
    status: text("status").$type<"sent" | "failed" | "expired">().notNull(),
    errorMessage: text("error_message"),
    clickedAt: ts("clicked_at"),
    createdAt: createdAt(),
  },
  (t) => [index("push_logs_campaign_idx").on(t.campaignId, t.status)],
);
