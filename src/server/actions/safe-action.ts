import "server-only";
import { unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requestIp, getActor } from "../auth/context";
import type { Permission } from "../auth/permissions";
import type { UserActor } from "../actor";
import { AppError, logError } from "../errors";
import { randomSlug } from "../crypto";

export type ActionResult<T = unknown> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

type Config<S extends z.ZodType> = {
  schema: S;
  permission?: Permission | Permission[];
  /** Paths to revalidate after success. */
  revalidate?: string[];
};

export function zodFieldErrors(err: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_";
    (out[key] ??= []).push(issue.message);
  }
  return out;
}

/**
 * Wraps a server action: authenticates, authorizes (server-side), validates input with Zod,
 * maps known errors to user-safe messages and logs unknown ones with a reference id.
 */
export function action<S extends z.ZodType, R>(
  config: Config<S>,
  handler: (input: z.output<S>, actor: UserActor) => Promise<R>,
): (input: z.input<S>) => Promise<ActionResult<R>> {
  return async (raw) => {
    try {
      const actor = await getActor();
      if (!actor) return { ok: false, error: "Your session has expired. Please sign in again." };
      const perms = config.permission ? (Array.isArray(config.permission) ? config.permission : [config.permission]) : [];
      for (const p of perms) {
        if (!actor.isOwner && !actor.permissions.has(p)) return { ok: false, error: "You don't have permission to do that." };
      }
      const parsed = config.schema.safeParse(raw);
      if (!parsed.success) {
        return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: zodFieldErrors(parsed.error) };
      }
      const data = await handler(parsed.data, { ...actor, ip: actor.ip ?? (await requestIp()) });
      for (const p of config.revalidate ?? []) revalidatePath(p);
      return { ok: true, data };
    } catch (err) {
      unstable_rethrow(err);
      return toActionError(err);
    }
  };
}

export function toActionError(err: unknown): { ok: false; error: string; fieldErrors?: Record<string, string[]> } {
  if (err instanceof AppError) return { ok: false, error: err.message, fieldErrors: err.fieldErrors };
  if (err instanceof z.ZodError) return { ok: false, error: "Invalid input.", fieldErrors: zodFieldErrors(err) };
  const ref = randomSlug(8);
  logError("server_action", err, { ref });
  return { ok: false, error: `Something went wrong (ref ${ref}). The error has been logged.` };
}
