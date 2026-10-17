import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { listLocations, listTrucks } from "@/server/services/locations";
import { listEvents, listLocationSchedules } from "@/server/services/locations";
import { LocationManager } from "./location-manager";

export const metadata = {
  title: "Food Trucks, Locations & Events | Food Truck Operations",
};

export default async function LocationsPage() {
  const actor = await requirePermission("locations.manage");
  const canManage = can(actor, "locations.manage");

  const [trucks, locations, schedules, events] = await Promise.all([
    listTrucks(db, actor.businessId),
    listLocations(db, actor.businessId),
    listLocationSchedules(db, actor.businessId),
    listEvents(db, actor.businessId),
  ]);

  return (
    <div className="ft-reveal space-y-6">
      <LocationManager
        trucks={trucks}
        locations={locations}
        schedules={schedules as Parameters<typeof LocationManager>[0]["schedules"]}
        events={events as Parameters<typeof LocationManager>[0]["events"]}
        canManage={canManage}
      />
    </div>
  );
}
