const PLACEHOLDER_CRON = "food-truck-cron-secret-change-in-production";

/** Problems that make a production start unsafe. Empty list = good to go. */
export function productionEnvProblems(env: Record<string, string | undefined> = process.env): string[] {
  const problems: string[] = [];
  const key = env.APP_ENCRYPTION_KEY ?? "";
  const keyBytes = /^[0-9a-f]{64}$/i.test(key) ? 32 : Buffer.from(key, "base64").length;
  if (keyBytes !== 32) problems.push("APP_ENCRYPTION_KEY must be set to 32 bytes (openssl rand -hex 32).");
  const cron = env.CRON_SECRET ?? "";
  if (cron.length < 24 || cron === PLACEHOLDER_CRON) problems.push("CRON_SECRET must be a random value of at least 24 characters, not the example one.");
  if (!/^https:\/\//.test(env.APP_URL ?? "")) problems.push("APP_URL must be the public https:// address (QR codes, links, webhooks).");
  if ((env.SETUP_TOKEN ?? "").length < 16) problems.push("SETUP_TOKEN must be set (16+ characters) so nobody else can claim the instance.");
  return problems;
}
