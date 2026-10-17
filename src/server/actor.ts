import type { Permission } from "./auth/permissions";
import { forbidden } from "./errors";

export type UserActor = {
  kind: "user";
  userId: string;
  businessId: string;
  name: string;
  email: string;
  isOwner: boolean;
  permissions: ReadonlySet<Permission>;
  sessionId: string;
  ip?: string | null;
};
export type DeviceActor = {
  kind: "device";
  deviceId: string;
  businessId: string;
  name: string;
  deviceType: "pos" | "kiosk" | "kds" | "printer";
};
export type PublicActor = { kind: "public"; businessId: string; ip?: string | null };
export type SystemActor = { kind: "system"; businessId: string; name?: string };
export type ProviderActor = { kind: "provider"; businessId: string; provider: string };

export type Actor = UserActor | DeviceActor | PublicActor | SystemActor | ProviderActor;

export function can(actor: Actor, permission: Permission): boolean {
  if (actor.kind === "system") return true;
  if (actor.kind !== "user") return false;
  return actor.isOwner || actor.permissions.has(permission);
}

export function assertCan(actor: Actor, ...permissions: Permission[]): asserts actor is UserActor | SystemActor {
  for (const p of permissions) if (!can(actor, p)) throw forbidden();
}

export function actorUserId(actor: Actor): string | null {
  return actor.kind === "user" ? actor.userId : null;
}

export function actorLabel(actor: Actor): { type: "user" | "device" | "system" | "provider" | "public"; id: string | null; name: string | null } {
  switch (actor.kind) {
    case "user":
      return { type: "user", id: actor.userId, name: actor.name };
    case "device":
      return { type: "device", id: actor.deviceId, name: actor.name };
    case "provider":
      return { type: "provider", id: actor.provider, name: actor.provider };
    case "public":
      return { type: "public", id: null, name: "Customer" };
    case "system":
      return { type: "system", id: null, name: actor.name ?? "System" };
  }
}
