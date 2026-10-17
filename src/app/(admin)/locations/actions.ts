"use server";

import { db } from "@/server/db/client";
import { action } from "@/server/actions/safe-action";
import {
  EventInput,
  LocationInput,
  LocationScheduleInput,
  saveEvent,
  saveLocation,
  saveLocationSchedule,
  saveTruck,
  TruckInput,
} from "@/server/services/locations";

export const saveTruckAction = action(
  { schema: TruckInput, permission: "locations.manage", revalidate: ["/locations"] },
  async (i, actor) => saveTruck(db, actor, i),
);

export const saveLocationAction = action(
  { schema: LocationInput, permission: "locations.manage", revalidate: ["/locations"] },
  async (i, actor) => saveLocation(db, actor, i),
);

export const saveScheduleAction = action(
  { schema: LocationScheduleInput, permission: "locations.manage", revalidate: ["/locations"] },
  async (i, actor) => saveLocationSchedule(db, actor, i),
);

export const saveEventAction = action(
  { schema: EventInput, permission: "locations.manage", revalidate: ["/locations"] },
  async (i, actor) => saveEvent(db, actor, i),
);
