import { db } from "@/server/db/client";
import { requirePermission } from "@/server/auth/context";
import { can } from "@/server/actor";
import { listRolesWithPermissions, listUsers } from "@/server/services/users";
import { UsersManager } from "./users-manager";

export const metadata = {
  title: "Users & Roles | Food Truck Operations",
};

export default async function UsersPage() {
  const actor = await requirePermission("users.manage");
  const canManage = can(actor, "users.manage");

  const [users, roles] = await Promise.all([
    listUsers(db, actor.businessId),
    listRolesWithPermissions(db, actor.businessId),
  ]);

  return (
    <div className="ft-reveal space-y-6">
      <UsersManager
        users={users as Parameters<typeof UsersManager>[0]["users"]}
        roles={roles as Parameters<typeof UsersManager>[0]["roles"]}
        canManage={canManage}
      />
    </div>
  );
}
