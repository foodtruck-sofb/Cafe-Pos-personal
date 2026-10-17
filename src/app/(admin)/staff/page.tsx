import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { can, actorUserId } from "@/server/actor";
import { listLocations, listTrucks } from "@/server/services/locations";
import { listAttendance, listShifts, listStaff } from "@/server/services/staff";
import { StaffManager } from "./staff-manager";

export const metadata = {
  title: "Staff, Shifts & Attendance | Food Truck Operations",
};

export default async function StaffPage() {
  const actor = await requirePermission("staff.view");
  const canManage = can(actor, "staff.manage");
  const currentUserId = actorUserId(actor) || "";

  const [staff, shifts, attendance, trucks, locations] = await Promise.all([
    listStaff(db, actor.businessId),
    listShifts(db, actor.businessId),
    listAttendance(db, actor.businessId),
    listTrucks(db, actor.businessId),
    listLocations(db, actor.businessId),
  ]);

  return (
    <div className="ft-reveal space-y-6">
      <StaffManager
        staff={staff as Parameters<typeof StaffManager>[0]["staff"]}
        shifts={shifts as Parameters<typeof StaffManager>[0]["shifts"]}
        attendance={attendance as Parameters<typeof StaffManager>[0]["attendance"]}
        trucks={trucks}
        locations={locations}
        currentUserId={currentUserId}
        canManage={canManage}
      />
    </div>
  );
}
