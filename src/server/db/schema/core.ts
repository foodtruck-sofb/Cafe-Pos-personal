import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const id = () => uuid("id").primaryKey().defaultRandom();
export const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
export const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
export const ts = (name: string) => timestamp(name, { withTimezone: true });
export const businessRef = () =>
  uuid("business_id")
    .notNull()
    .references(() => businesses.id);

export const businesses = pgTable("businesses", {
  id: id(),
  name: text("name").notNull(),
  createdAt: createdAt(),
});

/** One row per business. Every routine operational setting lives here, editable in the UI. */
export const businessSettings = pgTable("business_settings", {
  businessId: uuid("business_id")
    .primaryKey()
    .references(() => businesses.id),
  displayName: text("display_name").notNull(),
  legalName: text("legal_name"),
  taxRegistrationNumber: text("tax_registration_number"),
  addressLine: text("address_line"),
  city: text("city"),
  state: text("state"),
  postalCode: text("postal_code"),
  phone: text("phone"),
  email: text("email"),
  logoUrl: text("logo_url"),
  brandColor: text("brand_color").notNull().default("#1d4a3a"),
  timezone: text("timezone").notNull().default("Asia/Kolkata"),
  currency: text("currency").notNull().default("INR"),
  locale: text("locale").notNull().default("en-IN"),
  pricesIncludeTax: boolean("prices_include_tax").notNull().default(true),
  defaultTaxCategoryId: uuid("default_tax_category_id"),
  orderNumberPrefix: text("order_number_prefix").notNull().default("T"),
  invoicePrefix: text("invoice_prefix").notNull().default("INV-"),
  receiptHeader: text("receipt_header"),
  receiptFooter: text("receipt_footer").default("Thank you! Visit again."),
  receiptShowTaxBreakdown: boolean("receipt_show_tax_breakdown").notNull().default(true),
  operatingHours: text("operating_hours"),
  defaultTruckId: uuid("default_truck_id"),
  defaultLocationId: uuid("default_location_id"),
  defaultPrepMinutes: integer("default_prep_minutes").notNull().default(10),
  kdsWarnMinutes: integer("kds_warn_minutes").notNull().default(10),
  kdsCriticalMinutes: integer("kds_critical_minutes").notNull().default(20),
  inventoryConsumptionPoint: text("inventory_consumption_point")
    .$type<"confirmed" | "completed">()
    .notNull()
    .default("confirmed"),
  allowNegativeStock: boolean("allow_negative_stock").notNull().default(true),
  reverseStockOnCancelBeforePrep: boolean("reverse_stock_on_cancel_before_prep")
    .notNull()
    .default(true),
  targetFoodCostBps: integer("target_food_cost_bps").notNull().default(3000),
  minMarginBps: integer("min_margin_bps").notNull().default(5000),
  laborCostSource: text("labor_cost_source")
    .$type<"expenses" | "attendance">()
    .notNull()
    .default("expenses"),
  qrSendToKitchenBeforePayment: boolean("qr_send_to_kitchen_before_payment")
    .notNull()
    .default(false),
  kioskSendToKitchenBeforePayment: boolean("kiosk_send_to_kitchen_before_payment")
    .notNull()
    .default(false),
  enabledPaymentMethods: text("enabled_payment_methods")
    .array()
    .notNull()
    .default(sql`ARRAY['cash','upi','card']::text[]`),
  roundingMode: text("rounding_mode")
    .$type<"none" | "nearest_rupee">()
    .notNull()
    .default("nearest_rupee"),
  refundPolicy: text("refund_policy"),
  cancellationPolicy: text("cancellation_policy"),
  refundApprovalThresholdPaise: integer("refund_approval_threshold_paise").notNull().default(50000),
  priceChangeApprovalBps: integer("price_change_approval_bps").notNull().default(2000),
  cashVarianceAlertPaise: integer("cash_variance_alert_paise").notNull().default(20000),
  wasteAlertPaisePerDay: integer("waste_alert_paise_per_day").notNull().default(100000),
  expiryAlertDays: integer("expiry_alert_days").notNull().default(2),
  loyaltyEnabled: boolean("loyalty_enabled").notNull().default(false),
  loyaltyPointsPer100Paise: integer("loyalty_points_per_100").notNull().default(1),
  loyaltyPointValuePaise: integer("loyalty_point_value_paise").notNull().default(100),
  dataRetentionDays: integer("data_retention_days").notNull().default(2555),
  backupReminderDays: integer("backup_reminder_days").notNull().default(7),
  setupCompletedAt: ts("setup_completed_at"),
  updatedAt: updatedAt(),
});

export const trucks = pgTable("trucks", {
  id: id(),
  businessId: businessRef(),
  name: text("name").notNull(),
  registrationNumber: text("registration_number"),
  notes: text("notes"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
});

export const locations = pgTable("locations", {
  id: id(),
  businessId: businessRef(),
  name: text("name").notNull(),
  address: text("address"),
  latitude: text("latitude"),
  longitude: text("longitude"),
  notes: text("notes"),
  defaultFeePaise: integer("default_fee_paise").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
});

export const users = pgTable(
  "users",
  {
    id: id(),
    businessId: businessRef(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    phone: text("phone"),
    passwordHash: text("password_hash"),
    status: text("status")
      .$type<"active" | "suspended" | "invited">()
      .notNull()
      .default("active"),
    isOwner: boolean("is_owner").notNull().default(false),
    emailVerifiedAt: ts("email_verified_at"),
    mfaSecret: text("mfa_secret"),
    mfaEnabledAt: ts("mfa_enabled_at"),
    pinHash: text("pin_hash"),
    lastLoginAt: ts("last_login_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("users_email_uq").on(sql`lower(${t.email})`)],
);

export const roles = pgTable(
  "roles",
  {
    id: id(),
    businessId: businessRef(),
    name: text("name").notNull(),
    description: text("description"),
    isSystem: boolean("is_system").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("roles_name_uq").on(t.businessId, t.name)],
);

export const rolePermissions = pgTable(
  "role_permissions",
  {
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permission: text("permission").notNull(),
  },
  (t) => [primaryKey({ columns: [t.roleId, t.permission] })],
);

export const userRoles = pgTable(
  "user_roles",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.roleId] })],
);

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    mfaPending: boolean("mfa_pending").notNull().default(false),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    lastSeenAt: ts("last_seen_at").notNull().defaultNow(),
    expiresAt: ts("expires_at").notNull(),
    revokedAt: ts("revoked_at"),
  },
  (t) => [uniqueIndex("sessions_token_uq").on(t.tokenHash), index("sessions_user_idx").on(t.userId)],
);

/** One-time tokens: password reset, email verification, staff invites. Stored hashed. */
export const authTokens = pgTable(
  "auth_tokens",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: text("purpose").$type<"password_reset" | "email_verify" | "invite">().notNull(),
    tokenHash: text("token_hash").notNull(),
    expiresAt: ts("expires_at").notNull(),
    usedAt: ts("used_at"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("auth_tokens_hash_uq").on(t.tokenHash)],
);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  windowStart: ts("window_start").notNull(),
  count: integer("count").notNull().default(0),
});

/** Append-only. No update/delete code path exists for this table. */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: id(),
    businessId: uuid("business_id").references(() => businesses.id),
    actorType: text("actor_type")
      .$type<"user" | "device" | "system" | "provider" | "public">()
      .notNull(),
    actorId: text("actor_id"),
    actorName: text("actor_name"),
    action: text("action").notNull(),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    summary: text("summary"),
    before: jsonb("before"),
    after: jsonb("after"),
    ip: text("ip"),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_business_time_idx").on(t.businessId, t.createdAt),
    index("audit_entity_idx").on(t.entityType, t.entityId),
  ],
);

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    businessId: businessRef(),
    type: text("type").notNull(),
    severity: text("severity").$type<"info" | "warning" | "critical">().notNull().default("info"),
    title: text("title").notNull(),
    body: text("body"),
    link: text("link"),
    dedupeKey: text("dedupe_key").notNull(),
    occurrences: integer("occurrences").notNull().default(1),
    createdAt: createdAt(),
    lastOccurredAt: ts("last_occurred_at").notNull().defaultNow(),
    readAt: ts("read_at"),
    resolvedAt: ts("resolved_at"),
    emailedAt: ts("emailed_at"),
  },
  (t) => [
    uniqueIndex("notifications_open_dedupe_uq")
      .on(t.businessId, t.dedupeKey)
      .where(sql`${t.resolvedAt} is null`),
    index("notifications_time_idx").on(t.businessId, t.createdAt),
  ],
);

export const notificationPrefs = pgTable(
  "notification_prefs",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    inApp: boolean("in_app").notNull().default(true),
    email: boolean("email").notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.userId, t.type] })],
);

/** POS terminals, kiosks, kitchen displays, printers. Kiosk/KDS authenticate with a revocable device token. */
export const devices = pgTable(
  "devices",
  {
    id: id(),
    businessId: businessRef(),
    name: text("name").notNull(),
    type: text("type").$type<"pos" | "kiosk" | "kds" | "printer">().notNull(),
    truckId: uuid("truck_id").references(() => trucks.id),
    locationId: uuid("location_id").references(() => locations.id),
    channelId: uuid("channel_id"),
    status: text("status").$type<"pending" | "active" | "disabled" | "revoked">().notNull().default("pending"),
    tokenHash: text("token_hash"),
    pairingCodeHash: text("pairing_code_hash"),
    pairingExpiresAt: ts("pairing_expires_at"),
    idleTimeoutSeconds: integer("idle_timeout_seconds").notNull().default(90),
    maxItemsPerOrder: integer("max_items_per_order").notNull().default(20),
    paymentMethods: text("payment_methods").array().notNull().default(sql`ARRAY['pay_at_counter']::text[]`),
    pickupInstructions: text("pickup_instructions"),
    welcomeMessage: text("welcome_message"),
    largeText: boolean("large_text").notNull().default(false),
    highContrast: boolean("high_contrast").notNull().default(false),
    kdsStation: text("kds_station"),
    printerConnection: text("printer_connection")
      .$type<"browser" | "network_bridge" | "none">()
      .default("browser"),
    printerAddress: text("printer_address"),
    paperWidthMm: integer("paper_width_mm").default(80),
    lastSeenAt: ts("last_seen_at"),
    lastError: text("last_error"),
    lastErrorAt: ts("last_error_at"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("devices_token_uq").on(t.tokenHash)],
);

/** Durable background job queue (polled by /api/jobs/run). */
export const jobs = pgTable(
  "jobs",
  {
    id: id(),
    businessId: uuid("business_id").references(() => businesses.id),
    type: text("type").notNull(),
    payload: jsonb("payload").notNull().default({}),
    status: text("status")
      .$type<"queued" | "running" | "succeeded" | "failed" | "dead">()
      .notNull()
      .default("queued"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    runAfter: ts("run_after").notNull().defaultNow(),
    lockedAt: ts("locked_at"),
    lastError: text("last_error"),
    dedupeKey: text("dedupe_key"),
    createdAt: createdAt(),
    finishedAt: ts("finished_at"),
  },
  (t) => [
    index("jobs_due_idx").on(t.status, t.runAfter),
    uniqueIndex("jobs_dedupe_uq").on(t.dedupeKey),
    check("jobs_attempts_ck", sql`${t.attempts} >= 0`),
  ],
);

export const backupRuns = pgTable("backup_runs", {
  id: id(),
  businessId: businessRef(),
  kind: text("kind").$type<"json_export" | "database_dump">().notNull(),
  status: text("status").$type<"succeeded" | "failed">().notNull(),
  bytes: integer("bytes"),
  tableCounts: jsonb("table_counts"),
  error: text("error"),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: createdAt(),
});
