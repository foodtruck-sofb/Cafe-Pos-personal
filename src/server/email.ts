import "server-only";
import { logError } from "./errors";

export type EmailResult = { delivered: true } | { delivered: false; reason: "not_configured" | "provider_error" };

export function emailConfigured(): boolean {
  return !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

/**
 * Sends email through Resend (https://resend.com/docs/api-reference/emails/send-email) when configured.
 * Without configuration nothing is sent and the caller is told so — never a fake success.
 */
export async function sendEmail(msg: { to: string; subject: string; text: string }): Promise<EmailResult> {
  if (!emailConfigured()) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[email:not-configured] to=${msg.to} subject="${msg.subject}"\n${msg.text}`);
    }
    return { delivered: false, reason: "not_configured" };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [msg.to], subject: msg.subject, text: msg.text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      logError("email.send", new Error(`Resend responded ${res.status}`));
      return { delivered: false, reason: "provider_error" };
    }
    return { delivered: true };
  } catch (err) {
    logError("email.send", err);
    return { delivered: false, reason: "provider_error" };
  }
}

export function appUrl(path = ""): string {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${base}${path}`;
}
