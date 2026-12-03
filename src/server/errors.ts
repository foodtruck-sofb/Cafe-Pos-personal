/** Errors whose message is safe to show to the user. Anything else is logged and shown generically. */
export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: "validation" | "unauthorized" | "forbidden" | "not_found" | "conflict" | "rate_limited" | "unavailable" = "validation",
    public readonly fieldErrors?: Record<string, string[]>,
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const invalid = (message: string, fieldErrors?: Record<string, string[]>) => new AppError(message, "validation", fieldErrors);
export const forbidden = (message = "You don't have permission to do that.") => new AppError(message, "forbidden");
export const notFound = (what = "Record") => new AppError(`${what} not found.`, "not_found");
export const conflict = (message: string) => new AppError(message, "conflict");

export function httpStatus(err: AppError): number {
  return { validation: 400, unauthorized: 401, forbidden: 403, not_found: 404, conflict: 409, rate_limited: 429, unavailable: 503 }[err.code];
}

export function errorHeaders(err: AppError): Record<string, string> | undefined {
  if (err.code === "rate_limited" && err.retryAfterSeconds && err.retryAfterSeconds > 0) {
    return { "Retry-After": String(Math.ceil(err.retryAfterSeconds)) };
  }
  return undefined;
}

/** Postgres unique-violation detection across drivers. */
export function isUniqueViolation(err: unknown, constraint?: string): boolean {
  const e = err as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } };
  const code = e?.code ?? e?.cause?.code;
  const name = e?.constraint ?? e?.cause?.constraint;
  return code === "23505" && (!constraint || name === constraint);
}

export function logError(context: string, err: unknown, extra?: Record<string, unknown>) {
  const e = err instanceof Error ? { name: err.name, message: err.message, stack: err.stack } : { value: String(err) };
  // Structured server log; never includes request bodies or secrets.
  console.error(JSON.stringify({ level: "error", context, ...e, ...extra, at: new Date().toISOString() }));
}
