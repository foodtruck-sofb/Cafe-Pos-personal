import "server-only";
import { cookies } from "next/headers";
import { db } from "../db/client";
import { DEVICE_COOKIE, deviceFromToken } from "../services/devices";
import { getActor } from "./context";
import type { Actor } from "../actor";
import type { Permission } from "./permissions";

export async function getDevice() {
  const token = (await cookies()).get(DEVICE_COOKIE)?.value;
  return deviceFromToken(db, token);
}

export async function setDeviceCookie(token: string) {
  (await cookies()).set(DEVICE_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export async function clearDeviceCookie() {
  (await cookies()).delete(DEVICE_COOKIE);
}

/**
 * Actor for a surface usable either by a paired device of `deviceType` or by a signed-in user
 * with `permission` (e.g. the kitchen display).
 */
export async function getDeviceOrUser(deviceType: "kds" | "kiosk", permission: Permission): Promise<Actor | null> {
  const dev = await getDevice();
  if (dev && dev.device.type === deviceType) return dev.actor;
  const user = await getActor();
  if (user && (user.isOwner || user.permissions.has(permission))) return user;
  return null;
}
