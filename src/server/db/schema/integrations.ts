import { boolean, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { businessRef, createdAt, id, ts, users } from "./core";
import { productVariants, salesChannels } from "./catalog";

export type ConnectionStatus =
  | "not_configured"
  | "awaiting_provider_approval"
  | "credentials_saved"
  | "connected"
  | "error"
  | "disconnected";

/** One row per provider connection. Credentials are AES-256-GCM encrypted server-side. */
export const providerConnections = pgTable(
  "provider_connections",
  {
    id: id(),
    businessId: businessRef(),
    provider: text("provider").notNull(),
    channelId: uuid("channel_id").references(() => salesChannels.id),
    status: text("status").$type<ConnectionStatus>().notNull().default("not_configured"),
    externalAccountId: text("external_account_id"),
    externalOutletId: text("external_outlet_id"),
    encryptedCredentials: text("encrypted_credentials"),
    /** Capabilities confirmed by a successful provider call — never assumed. */
    verifiedCapabilities: text("verified_capabilities").array(),
    syncOrders: boolean("sync_orders").notNull().default(true),
    syncMenu: boolean("sync_menu").notNull().default(false),
    syncAvailability: boolean("sync_availability").notNull().default(false),
    autoAcceptOrders: boolean("auto_accept_orders").notNull().default(false),
    lastVerifiedAt: ts("last_verified_at"),
    lastSyncAt: ts("last_sync_at"),
    lastOrderAt: ts("last_order_at"),
    lastWebhookAt: ts("last_webhook_at"),
    lastError: text("last_error"),
    lastErrorAt: ts("last_error_at"),
    consecutiveErrors: integer("consecutive_errors").notNull().default(0),
    updatedBy: uuid("updated_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("provider_connection_uq").on(t.businessId, t.provider)],
);

export const externalProductMappings = pgTable(
  "external_product_mappings",
  {
    id: id(),
    businessId: businessRef(),
    provider: text("provider").notNull(),
    externalItemId: text("external_item_id").notNull(),
    externalName: text("external_name"),
    variantId: uuid("variant_id").references(() => productVariants.id),
    status: text("status").$type<"mapped" | "unmapped" | "ignored">().notNull().default("unmapped"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("external_mapping_uq").on(t.businessId, t.provider, t.externalItemId)],
);

/** Every inbound webhook, stored before processing. (provider, eventId) unique ⇒ idempotent intake. */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: id(),
    businessId: uuid("business_id"),
    provider: text("provider").notNull(),
    eventId: text("event_id").notNull(),
    eventType: text("event_type"),
    signatureValid: boolean("signature_valid").notNull(),
    payload: jsonb("payload").notNull(),
    status: text("status").$type<"received" | "processed" | "ignored" | "failed" | "rejected">().notNull().default("received"),
    attempts: integer("attempts").notNull().default(0),
    error: text("error"),
    receivedAt: ts("received_at").notNull().defaultNow(),
    processedAt: ts("processed_at"),
  },
  (t) => [
    uniqueIndex("webhook_event_uq").on(t.provider, t.eventId),
    index("webhook_status_idx").on(t.status, t.receivedAt),
  ],
);

export const integrationLogs = pgTable(
  "integration_logs",
  {
    id: id(),
    businessId: businessRef(),
    provider: text("provider").notNull(),
    operation: text("operation").notNull(),
    outcome: text("outcome").$type<"success" | "failure" | "unsupported" | "skipped">().notNull(),
    detail: text("detail"),
    durationMs: integer("duration_ms"),
    createdAt: createdAt(),
  },
  (t) => [index("integration_logs_idx").on(t.businessId, t.provider, t.createdAt)],
);
