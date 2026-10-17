import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, numeric, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { businessRef, createdAt, id, locations, trucks, ts, users } from "./core";
import { salesChannels } from "./catalog";
import { customers } from "./people";

/** Where the truck will be, and when. */
export const locationSchedules = pgTable(
  "location_schedules",
  {
    id: id(),
    businessId: businessRef(),
    truckId: uuid("truck_id")
      .notNull()
      .references(() => trucks.id),
    locationId: uuid("location_id")
      .notNull()
      .references(() => locations.id),
    eventId: uuid("event_id"),
    day: date("day").notNull(),
    opensAt: text("opens_at").notNull(),
    closesAt: text("closes_at").notNull(),
    status: text("status").$type<"planned" | "confirmed" | "cancelled" | "completed">().notNull().default("planned"),
    travelKm: numeric("travel_km", { precision: 8, scale: 1, mode: "number" }),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [index("location_schedule_day_idx").on(t.businessId, t.day)],
);

export const events = pgTable("events", {
  id: id(),
  businessId: businessRef(),
  name: text("name").notNull(),
  kind: text("kind").$type<"public_event" | "private_catering" | "festival" | "market">().notNull(),
  locationId: uuid("location_id").references(() => locations.id),
  startsAt: ts("starts_at").notNull(),
  endsAt: ts("ends_at").notNull(),
  organizerName: text("organizer_name"),
  organizerPhone: text("organizer_phone"),
  organizerEmail: text("organizer_email"),
  participationFeePaise: integer("participation_fee_paise").notNull().default(0),
  expectedGuests: integer("expected_guests"),
  status: text("status")
    .$type<"inquiry" | "quoted" | "confirmed" | "completed" | "cancelled">()
    .notNull()
    .default("inquiry"),
  notes: text("notes"),
  createdAt: createdAt(),
});

/** Catering/private bookings: contract value, deposits and balance. Items are a regular order. */
export const eventBookings = pgTable("event_bookings", {
  id: id(),
  businessId: businessRef(),
  eventId: uuid("event_id")
    .notNull()
    .references(() => events.id),
  customerId: uuid("customer_id").references(() => customers.id),
  orderId: uuid("order_id"),
  contractValuePaise: integer("contract_value_paise").notNull(),
  depositDuePaise: integer("deposit_due_paise").notNull().default(0),
  depositPaidPaise: integer("deposit_paid_paise").notNull().default(0),
  balancePaidPaise: integer("balance_paid_paise").notNull().default(0),
  dueOn: date("due_on"),
  notes: text("notes"),
  createdAt: createdAt(),
});

export const qrCodes = pgTable(
  "qr_codes",
  {
    id: id(),
    businessId: businessRef(),
    /** Random public slug. Never an internal id. */
    slug: text("slug").notNull(),
    label: text("label").notNull(),
    purpose: text("purpose").$type<"truck" | "counter" | "location" | "event" | "pickup">().notNull(),
    channelId: uuid("channel_id")
      .notNull()
      .references(() => salesChannels.id),
    truckId: uuid("truck_id").references(() => trucks.id),
    locationId: uuid("location_id").references(() => locations.id),
    eventId: uuid("event_id"),
    status: text("status").$type<"active" | "revoked">().notNull().default("active"),
    replacedById: uuid("replaced_by_id"),
    scans: integer("scans").notNull().default(0),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
    revokedAt: ts("revoked_at"),
  },
  (t) => [uniqueIndex("qr_slug_uq").on(t.slug)],
);

export const checklistTemplates = pgTable("checklist_templates", {
  id: id(),
  businessId: businessRef(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  frequency: text("frequency").$type<"per_shift" | "daily" | "weekly" | "monthly" | "on_demand">().notNull(),
  responsibleRole: text("responsible_role"),
  dueTime: text("due_time"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
});

export const checklistTemplateItems = pgTable("checklist_template_items", {
  id: id(),
  templateId: uuid("template_id")
    .notNull()
    .references(() => checklistTemplates.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  kind: text("kind").$type<"check" | "temperature" | "number" | "text">().notNull().default("check"),
  minValue: numeric("min_value", { precision: 8, scale: 2, mode: "number" }),
  maxValue: numeric("max_value", { precision: 8, scale: 2, mode: "number" }),
  unit: text("unit"),
  isRequired: boolean("is_required").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const checklistRuns = pgTable(
  "checklist_runs",
  {
    id: id(),
    businessId: businessRef(),
    templateId: uuid("template_id")
      .notNull()
      .references(() => checklistTemplates.id),
    day: date("day").notNull(),
    truckId: uuid("truck_id").references(() => trucks.id),
    locationId: uuid("location_id").references(() => locations.id),
    status: text("status").$type<"in_progress" | "completed">().notNull().default("in_progress"),
    exceptionCount: integer("exception_count").notNull().default(0),
    notes: text("notes"),
    startedBy: uuid("started_by").references(() => users.id),
    completedBy: uuid("completed_by").references(() => users.id),
    createdAt: createdAt(),
    completedAt: ts("completed_at"),
  },
  (t) => [index("checklist_runs_day_idx").on(t.businessId, t.day)],
);

export const checklistResponses = pgTable(
  "checklist_responses",
  {
    id: id(),
    runId: uuid("run_id")
      .notNull()
      .references(() => checklistRuns.id, { onDelete: "cascade" }),
    itemId: uuid("item_id")
      .notNull()
      .references(() => checklistTemplateItems.id),
    checked: boolean("checked"),
    numericValue: numeric("numeric_value", { precision: 8, scale: 2, mode: "number" }),
    textValue: text("text_value"),
    isException: boolean("is_exception").notNull().default(false),
    note: text("note"),
    respondedBy: uuid("responded_by").references(() => users.id),
    respondedAt: ts("responded_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("checklist_response_uq").on(t.runId, t.itemId),
    check("checklist_numeric_ck", sql`${t.numericValue} is null or ${t.numericValue} > -100`),
  ],
);
