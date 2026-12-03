import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbOrTx } from "../db/create";
import * as s from "../db/schema";
import { assertCan, type Actor } from "../actor";
import { audit } from "../audit";
import { notFound } from "../errors";

/* ---------------- Trucks ---------------- */

export const TruckInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2).max(100),
  registrationNumber: z.string().trim().max(50).nullish(),
  notes: z.string().trim().max(500).nullish(),
  isActive: z.boolean().default(true),
});

export async function listTrucks(db: DbOrTx, businessId: string) {
  return db
    .select()
    .from(s.trucks)
    .where(eq(s.trucks.businessId, businessId))
    .orderBy(asc(s.trucks.name));
}

export async function saveTruck(db: Db, actor: Actor, raw: z.input<typeof TruckInput>) {
  assertCan(actor, "locations.manage");
  const input = TruckInput.parse(raw);

  return db.transaction(async (tx) => {
    if (input.id) {
      const [existing] = await tx
        .select()
        .from(s.trucks)
        .where(and(eq(s.trucks.id, input.id), eq(s.trucks.businessId, actor.businessId)));
      if (!existing) throw notFound("Truck not found");

      const [updated] = await tx
        .update(s.trucks)
        .set({
          name: input.name,
          registrationNumber: input.registrationNumber ?? null,
          notes: input.notes ?? null,
          isActive: input.isActive,
        })
        .where(eq(s.trucks.id, input.id))
        .returning();

      await audit(tx, actor, {
        action: "truck.updated",
        entityType: "truck",
        entityId: updated.id,
        before: existing,
        after: updated,
      });
      return updated;
    }

    const [created] = await tx
      .insert(s.trucks)
      .values({
        businessId: actor.businessId,
        name: input.name,
        registrationNumber: input.registrationNumber ?? null,
        notes: input.notes ?? null,
        isActive: input.isActive,
      })
      .returning();

    await audit(tx, actor, {
      action: "truck.created",
      entityType: "truck",
      entityId: created.id,
      after: created,
    });
    return created;
  });
}

/* ---------------- Locations / Stops ---------------- */

export const LocationInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2).max(100),
  address: z.string().trim().max(255).nullish(),
  latitude: z.string().trim().max(50).nullish(),
  longitude: z.string().trim().max(50).nullish(),
  defaultFeePaise: z.number().int().nonnegative().default(0),
  notes: z.string().trim().max(500).nullish(),
  isActive: z.boolean().default(true),
});

export async function listLocations(db: DbOrTx, businessId: string) {
  return db
    .select()
    .from(s.locations)
    .where(eq(s.locations.businessId, businessId))
    .orderBy(asc(s.locations.name));
}

export async function saveLocation(db: Db, actor: Actor, raw: z.input<typeof LocationInput>) {
  assertCan(actor, "locations.manage");
  const input = LocationInput.parse(raw);

  const res = await db.transaction(async (tx) => {
    if (input.id) {
      const [existing] = await tx
        .select()
        .from(s.locations)
        .where(and(eq(s.locations.id, input.id), eq(s.locations.businessId, actor.businessId)));
      if (!existing) throw notFound("Location not found");

      const [updated] = await tx
        .update(s.locations)
        .set({
          name: input.name,
          address: input.address ?? null,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          defaultFeePaise: input.defaultFeePaise,
          notes: input.notes ?? null,
          isActive: input.isActive,
        })
        .where(eq(s.locations.id, input.id))
        .returning();

      await audit(tx, actor, {
        action: "location.updated",
        entityType: "location",
        entityId: updated.id,
        before: existing,
        after: updated,
      });
      return updated;
    }

    const [created] = await tx
      .insert(s.locations)
      .values({
        businessId: actor.businessId,
        name: input.name,
        address: input.address ?? null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        defaultFeePaise: input.defaultFeePaise,
        notes: input.notes ?? null,
        isActive: input.isActive,
      })
      .returning();

    await audit(tx, actor, {
      action: "location.created",
      entityType: "location",
      entityId: created.id,
      after: created,
    });
    return created;
  });
  const { invalidateCachePrefix } = await import("../cache");
  invalidateCachePrefix(`locations:${actor.businessId}:`);
  return res;
}

/* ---------------- Location Route Schedules ---------------- */

export const LocationScheduleInput = z.object({
  id: z.uuid().optional(),
  truckId: z.uuid(),
  locationId: z.uuid(),
  eventId: z.uuid().nullish(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  opensAt: z.string().trim().min(1).max(10),
  closesAt: z.string().trim().min(1).max(10),
  status: z.enum(["planned", "confirmed", "cancelled", "completed"]).default("planned"),
  travelKm: z.number().nonnegative().nullish(),
  notes: z.string().trim().max(500).nullish(),
});

export async function listLocationSchedules(
  db: DbOrTx,
  businessId: string,
  filter?: { fromDay?: string; toDay?: string; truckId?: string },
) {
  return db
    .select({
      id: s.locationSchedules.id,
      truckId: s.locationSchedules.truckId,
      truckName: s.trucks.name,
      locationId: s.locationSchedules.locationId,
      locationName: s.locations.name,
      locationAddress: s.locations.address,
      eventId: s.locationSchedules.eventId,
      day: s.locationSchedules.day,
      opensAt: s.locationSchedules.opensAt,
      closesAt: s.locationSchedules.closesAt,
      status: s.locationSchedules.status,
      travelKm: s.locationSchedules.travelKm,
      notes: s.locationSchedules.notes,
      createdAt: s.locationSchedules.createdAt,
    })
    .from(s.locationSchedules)
    .innerJoin(s.trucks, eq(s.trucks.id, s.locationSchedules.truckId))
    .innerJoin(s.locations, eq(s.locations.id, s.locationSchedules.locationId))
    .where(
      and(
        eq(s.locationSchedules.businessId, businessId),
        filter?.truckId ? eq(s.locationSchedules.truckId, filter.truckId) : undefined,
      ),
    )
    .orderBy(desc(s.locationSchedules.day), asc(s.locationSchedules.opensAt));
}

export async function saveLocationSchedule(db: Db, actor: Actor, raw: z.input<typeof LocationScheduleInput>) {
  assertCan(actor, "locations.manage");
  const input = LocationScheduleInput.parse(raw);

  return db.transaction(async (tx) => {
    if (input.id) {
      const [existing] = await tx
        .select()
        .from(s.locationSchedules)
        .where(and(eq(s.locationSchedules.id, input.id), eq(s.locationSchedules.businessId, actor.businessId)));
      if (!existing) throw notFound("Schedule not found");

      const [updated] = await tx
        .update(s.locationSchedules)
        .set({
          truckId: input.truckId,
          locationId: input.locationId,
          eventId: input.eventId ?? null,
          day: input.day,
          opensAt: input.opensAt,
          closesAt: input.closesAt,
          status: input.status,
          travelKm: input.travelKm ?? null,
          notes: input.notes ?? null,
        })
        .where(eq(s.locationSchedules.id, input.id))
        .returning();

      await audit(tx, actor, {
        action: "schedule.updated",
        entityType: "location_schedule",
        entityId: updated.id,
        before: existing,
        after: updated,
      });
      return updated;
    }

    const [created] = await tx
      .insert(s.locationSchedules)
      .values({
        businessId: actor.businessId,
        truckId: input.truckId,
        locationId: input.locationId,
        eventId: input.eventId ?? null,
        day: input.day,
        opensAt: input.opensAt,
        closesAt: input.closesAt,
        status: input.status,
        travelKm: input.travelKm ?? null,
        notes: input.notes ?? null,
      })
      .returning();

    await audit(tx, actor, {
      action: "schedule.created",
      entityType: "location_schedule",
      entityId: created.id,
      after: created,
    });
    return created;
  });
}

/* ---------------- Events & Catering Bookings ---------------- */

export const EventInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2).max(100),
  kind: z.enum(["public_event", "private_catering", "festival", "market"]),
  locationId: z.uuid().nullish(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  organizerName: z.string().trim().max(100).nullish(),
  organizerPhone: z.string().trim().max(50).nullish(),
  organizerEmail: z.string().trim().email().nullish(),
  participationFeePaise: z.number().int().nonnegative().default(0),
  expectedGuests: z.number().int().positive().nullish(),
  status: z.enum(["inquiry", "quoted", "confirmed", "completed", "cancelled"]).default("inquiry"),
  notes: z.string().trim().max(1000).nullish(),
  // Optional booking fields if private catering
  contractValuePaise: z.number().int().nonnegative().optional(),
  depositDuePaise: z.number().int().nonnegative().optional(),
  depositPaidPaise: z.number().int().nonnegative().optional(),
  balancePaidPaise: z.number().int().nonnegative().optional(),
  dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
});

export async function listEvents(db: DbOrTx, businessId: string) {
  const eventRows = await db
    .select({
      id: s.events.id,
      name: s.events.name,
      kind: s.events.kind,
      locationId: s.events.locationId,
      locationName: s.locations.name,
      startsAt: s.events.startsAt,
      endsAt: s.events.endsAt,
      organizerName: s.events.organizerName,
      organizerPhone: s.events.organizerPhone,
      organizerEmail: s.events.organizerEmail,
      participationFeePaise: s.events.participationFeePaise,
      expectedGuests: s.events.expectedGuests,
      status: s.events.status,
      notes: s.events.notes,
      createdAt: s.events.createdAt,
    })
    .from(s.events)
    .leftJoin(s.locations, eq(s.locations.id, s.events.locationId))
    .where(eq(s.events.businessId, businessId))
    .orderBy(desc(s.events.startsAt));

  const bookings = await db
    .select()
    .from(s.eventBookings)
    .where(eq(s.eventBookings.businessId, businessId));

  const bookingMap = new Map(bookings.map((b) => [b.eventId, b]));

  return eventRows.map((e) => ({
    ...e,
    booking: bookingMap.get(e.id) || null,
  }));
}

export async function saveEvent(db: Db, actor: Actor, raw: z.input<typeof EventInput>) {
  assertCan(actor, "locations.manage");
  const input = EventInput.parse(raw);

  return db.transaction(async (tx) => {
    let eventId = input.id;
    if (eventId) {
      const [existing] = await tx
        .select()
        .from(s.events)
        .where(and(eq(s.events.id, eventId), eq(s.events.businessId, actor.businessId)));
      if (!existing) throw notFound("Event not found");

      const [updated] = await tx
        .update(s.events)
        .set({
          name: input.name,
          kind: input.kind,
          locationId: input.locationId ?? null,
          startsAt: input.startsAt,
          endsAt: input.endsAt,
          organizerName: input.organizerName ?? null,
          organizerPhone: input.organizerPhone ?? null,
          organizerEmail: input.organizerEmail ?? null,
          participationFeePaise: input.participationFeePaise,
          expectedGuests: input.expectedGuests ?? null,
          status: input.status,
          notes: input.notes ?? null,
        })
        .where(eq(s.events.id, eventId))
        .returning();

      await audit(tx, actor, {
        action: "event.updated",
        entityType: "event",
        entityId: updated.id,
        before: existing,
        after: updated,
      });
    } else {
      const [created] = await tx
        .insert(s.events)
        .values({
          businessId: actor.businessId,
          name: input.name,
          kind: input.kind,
          locationId: input.locationId ?? null,
          startsAt: input.startsAt,
          endsAt: input.endsAt,
          organizerName: input.organizerName ?? null,
          organizerPhone: input.organizerPhone ?? null,
          organizerEmail: input.organizerEmail ?? null,
          participationFeePaise: input.participationFeePaise,
          expectedGuests: input.expectedGuests ?? null,
          status: input.status,
          notes: input.notes ?? null,
        })
        .returning();
      eventId = created.id;

      await audit(tx, actor, {
        action: "event.created",
        entityType: "event",
        entityId: created.id,
        after: created,
      });
    }

    // If private catering or contract values specified, upsert event_booking
    if (input.contractValuePaise !== undefined && eventId) {
      const [existingBooking] = await tx
        .select()
        .from(s.eventBookings)
        .where(and(eq(s.eventBookings.eventId, eventId), eq(s.eventBookings.businessId, actor.businessId)));

      if (existingBooking) {
        await tx
          .update(s.eventBookings)
          .set({
            contractValuePaise: input.contractValuePaise,
            depositDuePaise: input.depositDuePaise ?? 0,
            depositPaidPaise: input.depositPaidPaise ?? 0,
            balancePaidPaise: input.balancePaidPaise ?? 0,
            dueOn: input.dueOn ?? null,
          })
          .where(eq(s.eventBookings.id, existingBooking.id));
      } else {
        await tx.insert(s.eventBookings).values({
          businessId: actor.businessId,
          eventId,
          contractValuePaise: input.contractValuePaise,
          depositDuePaise: input.depositDuePaise ?? 0,
          depositPaidPaise: input.depositPaidPaise ?? 0,
          balancePaidPaise: input.balancePaidPaise ?? 0,
          dueOn: input.dueOn ?? null,
        });
      }
    }

    return { id: eventId };
  });
}
