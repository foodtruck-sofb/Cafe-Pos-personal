import { generateKeyPairSync } from "node:crypto";
import webpush from "web-push";
import { and, desc, eq, gte, isNotNull, isNull, lte, sql } from "drizzle-orm";
import type { Db } from "../db/create";
import * as s from "../db/schema";
import { assertCan, type Actor } from "../actor";
import { invalid, notFound } from "../errors";
import { enforceRateLimit } from "../rate-limit";
import type { PushPreferences } from "../db/schema/people";

export type PushAudience = "all" | "registered" | "guest" | "active_recent" | "inactive";

const ensuredDbs = new WeakMap<object, Promise<void>>();

export async function ensurePushTables(db: Db): Promise<void> {
  let p = ensuredDbs.get(db);
  if (!p) {
    p = (async () => {
      try {
        await db.execute(sql`
          CREATE TABLE IF NOT EXISTS "push_subscriptions" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
            "business_id" uuid NOT NULL REFERENCES "public"."businesses"("id"),
            "customer_id" uuid REFERENCES "public"."customers"("id") ON DELETE SET NULL,
            "endpoint" text NOT NULL,
            "p256dh" text NOT NULL,
            "auth" text NOT NULL,
            "user_agent" text,
            "device_type" text DEFAULT 'other' NOT NULL,
            "prefs" jsonb DEFAULT '{"offers":true,"orders":true,"newDishes":true,"reminders":true}'::jsonb NOT NULL,
            "is_active" boolean DEFAULT true NOT NULL,
            "failure_count" integer DEFAULT 0 NOT NULL,
            "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
            "last_pushed_at" timestamp with time zone,
            "created_at" timestamp with time zone DEFAULT now() NOT NULL
          )
        `);
        await db.execute(sql`
          CREATE UNIQUE INDEX IF NOT EXISTS "push_subs_biz_endpoint_uq"
          ON "push_subscriptions" ("business_id", "endpoint")
        `);
        await db.execute(sql`
          CREATE INDEX IF NOT EXISTS "push_subs_biz_active_idx"
          ON "push_subscriptions" ("business_id", "is_active")
        `);
        await db.execute(sql`
          CREATE TABLE IF NOT EXISTS "push_templates" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
            "business_id" uuid NOT NULL REFERENCES "public"."businesses"("id"),
            "name" text NOT NULL,
            "category" text DEFAULT 'offers' NOT NULL,
            "title" text NOT NULL,
            "body" text NOT NULL,
            "image_url" text,
            "target_url" text DEFAULT '/onlineorders' NOT NULL,
            "created_at" timestamp with time zone DEFAULT now() NOT NULL,
            "updated_at" timestamp with time zone DEFAULT now() NOT NULL
          )
        `);
        await db.execute(sql`
          CREATE TABLE IF NOT EXISTS "push_campaigns" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
            "business_id" uuid NOT NULL REFERENCES "public"."businesses"("id"),
            "title" text NOT NULL,
            "body" text NOT NULL,
            "image_url" text,
            "target_url" text DEFAULT '/onlineorders' NOT NULL,
            "category" text DEFAULT 'offers' NOT NULL,
            "audience" text DEFAULT 'all' NOT NULL,
            "status" text DEFAULT 'draft' NOT NULL,
            "scheduled_at" timestamp with time zone,
            "sent_at" timestamp with time zone,
            "total_targets" integer DEFAULT 0 NOT NULL,
            "sent_count" integer DEFAULT 0 NOT NULL,
            "failed_count" integer DEFAULT 0 NOT NULL,
            "click_count" integer DEFAULT 0 NOT NULL,
            "created_at" timestamp with time zone DEFAULT now() NOT NULL,
            "updated_at" timestamp with time zone DEFAULT now() NOT NULL
          )
        `);
        await db.execute(sql`
          CREATE TABLE IF NOT EXISTS "push_delivery_logs" (
            "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
            "business_id" uuid NOT NULL REFERENCES "public"."businesses"("id"),
            "campaign_id" uuid NOT NULL REFERENCES "public"."push_campaigns"("id") ON DELETE CASCADE,
            "subscription_id" uuid REFERENCES "public"."push_subscriptions"("id") ON DELETE SET NULL,
            "status" text NOT NULL,
            "error_message" text,
            "clicked_at" timestamp with time zone,
            "created_at" timestamp with time zone DEFAULT now() NOT NULL
          )
        `);
        await db.execute(sql`ALTER TABLE "push_subscriptions" ENABLE ROW LEVEL SECURITY`);
        await db.execute(sql`ALTER TABLE "push_templates" ENABLE ROW LEVEL SECURITY`);
        await db.execute(sql`ALTER TABLE "push_campaigns" ENABLE ROW LEVEL SECURITY`);
        await db.execute(sql`ALTER TABLE "push_delivery_logs" ENABLE ROW LEVEL SECURITY`);
      } catch (err) {
        ensuredDbs.delete(db);
        throw err;
      }
    })();
    ensuredDbs.set(db, p);
  }
  return p;
}

function cleanEnvVal(v: string | undefined): string {
  return (v ?? "").trim().replace(/^["']|["']$/g, "").trim();
}

export function getVapidConfig() {
  const publicKey = cleanEnvVal(process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
  const privateKey = cleanEnvVal(process.env.VAPID_PRIVATE_KEY);
  let subject = cleanEnvVal(process.env.VAPID_SUBJECT) || "mailto:support@ashflames.com";
  if (subject && !subject.startsWith("mailto:") && !subject.startsWith("https://") && !subject.startsWith("http://")) {
    subject = subject.includes("@") ? `mailto:${subject}` : `https://${subject}`;
  }
  const configured = Boolean(publicKey && privateKey);
  return { configured, publicKey: publicKey || null, privateKey: privateKey || null, subject };
}

function detectDeviceType(ua: string | null | undefined): "android" | "ios" | "desktop" | "other" {
  const s = (ua ?? "").toLowerCase();
  if (s.includes("android")) return "android";
  if (s.includes("iphone") || s.includes("ipad") || s.includes("ipod")) return "ios";
  if (s.includes("windows") || s.includes("macintosh") || s.includes("linux")) return "desktop";
  return "other";
}

export async function upsertPushSubscription(
  db: Db,
  businessId: string,
  ip: string,
  input: {
    customerId?: string | null;
    endpoint: string;
    keys: { p256dh: string; auth: string };
    userAgent?: string | null;
    prefs?: Partial<PushPreferences>;
  },
) {
  await enforceRateLimit(db, `push:sub:${ip}`, 20, 60_000);
  await ensurePushTables(db);

  const endpoint = input.endpoint.trim();
  if (!endpoint.startsWith("https://")) {
    throw invalid("Push endpoint must use HTTPS.");
  }

  const prefs: PushPreferences = {
    offers: input.prefs?.offers ?? true,
    orders: input.prefs?.orders ?? true,
    newDishes: input.prefs?.newDishes ?? true,
    reminders: input.prefs?.reminders ?? true,
  };

  const deviceType = detectDeviceType(input.userAgent);

  const [existing] = await db
    .select()
    .from(s.pushSubscriptions)
    .where(and(eq(s.pushSubscriptions.businessId, businessId), eq(s.pushSubscriptions.endpoint, endpoint)))
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(s.pushSubscriptions)
      .set({
        customerId: input.customerId ?? existing.customerId,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        userAgent: input.userAgent ?? existing.userAgent,
        deviceType,
        prefs: input.prefs ? prefs : existing.prefs,
        isActive: true,
        failureCount: 0,
        lastSeenAt: new Date(),
      })
      .where(eq(s.pushSubscriptions.id, existing.id))
      .returning();
    return updated;
  }

  const [created] = await db
    .insert(s.pushSubscriptions)
    .values({
      businessId,
      customerId: input.customerId ?? null,
      endpoint,
      p256dh: input.keys.p256dh,
      auth: input.keys.auth,
      userAgent: input.userAgent ?? null,
      deviceType,
      prefs,
      isActive: true,
    })
    .returning();

  return created;
}

export async function deactivatePushSubscription(db: Db, businessId: string, endpoint: string) {
  await ensurePushTables(db);
  await db
    .update(s.pushSubscriptions)
    .set({ isActive: false })
    .where(and(eq(s.pushSubscriptions.businessId, businessId), eq(s.pushSubscriptions.endpoint, endpoint)));
  return { ok: true };
}

export async function updatePushPreferences(
  db: Db,
  businessId: string,
  endpoint: string,
  prefs: Partial<PushPreferences>,
) {
  await ensurePushTables(db);
  const [existing] = await db
    .select()
    .from(s.pushSubscriptions)
    .where(and(eq(s.pushSubscriptions.businessId, businessId), eq(s.pushSubscriptions.endpoint, endpoint)))
    .limit(1);
  if (!existing) throw notFound("Subscription not found.");

  const merged: PushPreferences = {
    offers: prefs.offers ?? existing.prefs.offers,
    orders: prefs.orders ?? existing.prefs.orders,
    newDishes: prefs.newDishes ?? existing.prefs.newDishes,
    reminders: prefs.reminders ?? existing.prefs.reminders,
  };

  const [updated] = await db
    .update(s.pushSubscriptions)
    .set({ prefs: merged, lastSeenAt: new Date() })
    .where(eq(s.pushSubscriptions.id, existing.id))
    .returning();

  return updated;
}

const DEFAULT_PUSH_TEMPLATES = [
  {
    name: "Weekend Charcoal Special",
    category: "weekend",
    title: "🔥 Weekend Special – Get 20% OFF Today!",
    body: "Fire up your weekend with Ash & Flames charcoal tikka & loaded fries. Order fresh now!",
    targetUrl: "/onlineorders/offers",
  },
  {
    name: "New Kebab Launch",
    category: "new_menu",
    title: "🍗 New Chicken Kebab Added to Our Menu!",
    body: "Fresh off live embers — try our latest signature charcoal kebab before tonight's batch sells out.",
    targetUrl: "/onlineorders/order",
  },
  {
    name: "Special Offer Blast",
    category: "offers",
    title: "🎉 Special Offer – Order Now & Enjoy Exclusive Deals!",
    body: "Unlock combo savings + earn double loyalty points on your next online order.",
    targetUrl: "/onlineorders/offers",
  },
  {
    name: "We Miss You (Re-engagement)",
    category: "reengagement",
    title: "❤️ We Miss You! Come Back for Your Favourite Kebabs",
    body: "It's been a while! Your smoky wraps and fries are waiting — tap to reorder in 10 seconds.",
    targetUrl: "/onlineorders/rewards",
  },
  {
    name: "1-Click Order Craving",
    category: "order_reminder",
    title: "🚀 Your Favourite Food Is Just One Click Away!",
    body: "Skip the wait — order fresh charcoal grill pickup or doorstep delivery right from the app.",
    targetUrl: "/onlineorders/order",
  },
  {
    name: "Festival Feast",
    category: "festival",
    title: "✨ Festive Feast Boxes Are Live!",
    body: "Celebrate together with Ash & Flames Duo & Solo Charcoal Boxes. Limited festive pricing!",
    targetUrl: "/onlineorders",
  },
];

export async function ensureDefaultPushTemplates(db: Db, businessId: string) {
  await ensurePushTables(db);
  const existing = await db
    .select({ id: s.pushTemplates.id })
    .from(s.pushTemplates)
    .where(eq(s.pushTemplates.businessId, businessId))
    .limit(1);

  if (existing.length === 0) {
    await db.insert(s.pushTemplates).values(
      DEFAULT_PUSH_TEMPLATES.map((t) => ({
        businessId,
        name: t.name,
        category: t.category,
        title: t.title,
        body: t.body,
        targetUrl: t.targetUrl,
      })),
    );
  }
}

function categoryMatchesPrefs(category: string, prefs: PushPreferences): boolean {
  if (category === "order_update") return prefs.orders !== false;
  if (category === "new_menu") return prefs.newDishes !== false;
  if (category === "order_reminder" || category === "reengagement") return prefs.reminders !== false;
  return prefs.offers !== false;
}

async function resolveAudienceSubscriptions(
  db: Db,
  businessId: string,
  audience: PushAudience,
  category: string,
) {
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60_000);
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60_000);

  const conditions = [
    eq(s.pushSubscriptions.businessId, businessId),
    eq(s.pushSubscriptions.isActive, true),
  ];

  if (audience === "registered") {
    conditions.push(isNotNull(s.pushSubscriptions.customerId));
  } else if (audience === "guest") {
    conditions.push(isNull(s.pushSubscriptions.customerId));
  } else if (audience === "active_recent") {
    conditions.push(gte(s.pushSubscriptions.lastSeenAt, sevenDaysAgo));
  } else if (audience === "inactive") {
    conditions.push(lte(s.pushSubscriptions.lastSeenAt, fourteenDaysAgo));
  }

  const rows = await db
    .select()
    .from(s.pushSubscriptions)
    .where(and(...conditions));

  return rows.filter((r) => categoryMatchesPrefs(category, r.prefs));
}

export async function dispatchPushCampaignById(db: Db, businessId: string, campaignId: string) {
  await ensurePushTables(db);
  const vapid = getVapidConfig();
  if (!vapid.configured || !vapid.publicKey || !vapid.privateKey) {
    throw invalid("VAPID keys are not configured. Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in environment variables.");
  }

  try {
    webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  } catch (err) {
    throw invalid(
      `Invalid VAPID configuration: ${err instanceof Error ? err.message : "check VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT."}`,
    );
  }

  const [campaign] = await db
    .select()
    .from(s.pushCampaigns)
    .where(and(eq(s.pushCampaigns.id, campaignId), eq(s.pushCampaigns.businessId, businessId)))
    .limit(1);

  if (!campaign) throw notFound("Campaign not found.");

  const subs = await resolveAudienceSubscriptions(db, businessId, campaign.audience, campaign.category);

  await db
    .update(s.pushCampaigns)
    .set({ status: "sending", totalTargets: subs.length, updatedAt: new Date() })
    .where(eq(s.pushCampaigns.id, campaign.id));

  let sentCount = 0;
  let failedCount = 0;

  for (const sub of subs) {
    // Create log row first so logId can be embedded for click attribution
    const [logRow] = await db
      .insert(s.pushDeliveryLogs)
      .values({
        businessId,
        campaignId: campaign.id,
        subscriptionId: sub.id,
        status: "sent",
      })
      .returning();

    const payload = JSON.stringify({
      title: campaign.title,
      body: campaign.body,
      icon: "/pwa-icons/icon-192.png",
      badge: "/pwa-icons/icon-96.png",
      image: campaign.imageUrl || undefined,
      url: campaign.targetUrl || "/onlineorders",
      campaignId: campaign.id,
      logId: logRow.id,
    });

    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        payload,
      );
      sentCount += 1;
      await db
        .update(s.pushSubscriptions)
        .set({ lastPushedAt: new Date(), failureCount: 0 })
        .where(eq(s.pushSubscriptions.id, sub.id));
    } catch (err: unknown) {
      failedCount += 1;
      const statusCode = typeof err === "object" && err && "statusCode" in err ? Number((err as { statusCode?: number }).statusCode) : 0;
      const errMsg = err instanceof Error ? err.message : "Push delivery failed";
      const isExpired = statusCode === 404 || statusCode === 410;

      await db
        .update(s.pushDeliveryLogs)
        .set({ status: isExpired ? "expired" : "failed", errorMessage: errMsg.slice(0, 300) })
        .where(eq(s.pushDeliveryLogs.id, logRow.id));

      await db
        .update(s.pushSubscriptions)
        .set({
          isActive: isExpired ? false : sub.failureCount + 1 < 5,
          failureCount: sub.failureCount + 1,
        })
        .where(eq(s.pushSubscriptions.id, sub.id));
    }
  }

  const finalStatus = sentCount === 0 && failedCount > 0 ? "failed" : "sent";
  const [updatedCampaign] = await db
    .update(s.pushCampaigns)
    .set({
      status: finalStatus,
      sentAt: new Date(),
      sentCount,
      failedCount,
      updatedAt: new Date(),
    })
    .where(eq(s.pushCampaigns.id, campaign.id))
    .returning();

  return updatedCampaign;
}

export async function createPushCampaign(
  db: Db,
  actor: Actor,
  input: {
    title: string;
    body: string;
    imageUrl?: string | null;
    targetUrl?: string;
    category?: string;
    audience?: PushAudience;
    sendNow?: boolean;
    scheduledAt?: string | null;
  },
) {
  assertCan(actor, "promotions.manage");
  await ensurePushTables(db);

  const title = input.title.trim().slice(0, 120);
  const body = input.body.trim().slice(0, 300);
  if (title.length < 2 || body.length < 2) {
    throw invalid("Notification title and message are required.");
  }

  const scheduledDate = input.scheduledAt ? new Date(input.scheduledAt) : null;
  if (scheduledDate && Number.isNaN(scheduledDate.getTime())) {
    throw invalid("Invalid schedule date/time.");
  }

  const status = input.sendNow ? "draft" : scheduledDate ? "scheduled" : "draft";

  const [created] = await db
    .insert(s.pushCampaigns)
    .values({
      businessId: actor.businessId,
      title,
      body,
      imageUrl: input.imageUrl?.trim() || null,
      targetUrl: input.targetUrl?.trim() || "/onlineorders",
      category: input.category?.trim() || "offers",
      audience: input.audience ?? "all",
      status,
      scheduledAt: scheduledDate,
    })
    .returning();

  if (input.sendNow) {
    return dispatchPushCampaignById(db, actor.businessId, created.id);
  }

  return created;
}

export async function deletePushCampaign(db: Db, actor: Actor, campaignId: string) {
  assertCan(actor, "promotions.manage");
  await ensurePushTables(db);
  await db
    .delete(s.pushCampaigns)
    .where(and(eq(s.pushCampaigns.id, campaignId), eq(s.pushCampaigns.businessId, actor.businessId)));
  return { ok: true };
}

export async function savePushTemplate(
  db: Db,
  actor: Actor,
  input: {
    id?: string;
    name: string;
    category: string;
    title: string;
    body: string;
    imageUrl?: string | null;
    targetUrl?: string;
  },
) {
  assertCan(actor, "promotions.manage");
  await ensurePushTables(db);

  if (input.id) {
    const [updated] = await db
      .update(s.pushTemplates)
      .set({
        name: input.name.trim(),
        category: input.category.trim(),
        title: input.title.trim(),
        body: input.body.trim(),
        imageUrl: input.imageUrl?.trim() || null,
        targetUrl: input.targetUrl?.trim() || "/onlineorders",
        updatedAt: new Date(),
      })
      .where(and(eq(s.pushTemplates.id, input.id), eq(s.pushTemplates.businessId, actor.businessId)))
      .returning();
    if (!updated) throw notFound("Template not found.");
    return updated;
  }

  const [created] = await db
    .insert(s.pushTemplates)
    .values({
      businessId: actor.businessId,
      name: input.name.trim(),
      category: input.category.trim(),
      title: input.title.trim(),
      body: input.body.trim(),
      imageUrl: input.imageUrl?.trim() || null,
      targetUrl: input.targetUrl?.trim() || "/onlineorders",
    })
    .returning();
  return created;
}

export async function deletePushTemplate(db: Db, actor: Actor, templateId: string) {
  assertCan(actor, "promotions.manage");
  await ensurePushTables(db);
  await db
    .delete(s.pushTemplates)
    .where(and(eq(s.pushTemplates.id, templateId), eq(s.pushTemplates.businessId, actor.businessId)));
  return { ok: true };
}

export async function recordPushClick(db: Db, input: { campaignId?: string | null; logId?: string | null }) {
  await ensurePushTables(db);
  if (input.logId) {
    const [logRow] = await db
      .select()
      .from(s.pushDeliveryLogs)
      .where(eq(s.pushDeliveryLogs.id, input.logId))
      .limit(1);
    if (logRow && !logRow.clickedAt) {
      await db
        .update(s.pushDeliveryLogs)
        .set({ clickedAt: new Date() })
        .where(eq(s.pushDeliveryLogs.id, logRow.id));
    }
  }
  if (input.campaignId) {
    await db
      .update(s.pushCampaigns)
      .set({ clickCount: sql`${s.pushCampaigns.clickCount} + 1` })
      .where(eq(s.pushCampaigns.id, input.campaignId));
  }
  return { ok: true };
}

export async function processDuePushCampaigns(db: Db) {
  await ensurePushTables(db);
  const vapid = getVapidConfig();
  if (!vapid.configured) return 0;

  const now = new Date();
  const due = await db
    .select()
    .from(s.pushCampaigns)
    .where(and(eq(s.pushCampaigns.status, "scheduled"), lte(s.pushCampaigns.scheduledAt, now)))
    .limit(10);

  let processed = 0;
  for (const camp of due) {
    await dispatchPushCampaignById(db, camp.businessId, camp.id).catch(() => undefined);
    processed += 1;
  }
  return processed;
}

export async function sendOrderStatusPushToCustomer(
  db: Db,
  businessId: string,
  customerId: string | null | undefined,
  opts: { title: string; body: string; url: string; tag?: string },
) {
  if (!customerId) return;
  const vapid = getVapidConfig();
  if (!vapid.configured || !vapid.publicKey || !vapid.privateKey) return;
  await ensurePushTables(db);

  const subs = await db
    .select()
    .from(s.pushSubscriptions)
    .where(
      and(
        eq(s.pushSubscriptions.businessId, businessId),
        eq(s.pushSubscriptions.customerId, customerId),
        eq(s.pushSubscriptions.isActive, true),
      ),
    );

  const orderSubs = subs.filter((sub) => sub.prefs?.orders !== false);
  if (orderSubs.length === 0) return;

  try {
    webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  } catch {
    return;
  }
  const payload = JSON.stringify({
    title: opts.title,
    body: opts.body,
    icon: "/pwa-icons/icon-192.png",
    badge: "/pwa-icons/icon-96.png",
    url: opts.url,
    tag: opts.tag || "af-order-update",
  });

  await Promise.all(
    orderSubs.map((sub) =>
      webpush
        .sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload)
        .catch(async (err: unknown) => {
          const code = typeof err === "object" && err && "statusCode" in err ? Number((err as { statusCode?: number }).statusCode) : 0;
          if (code === 404 || code === 410) {
            await db.update(s.pushSubscriptions).set({ isActive: false }).where(eq(s.pushSubscriptions.id, sub.id));
          }
        }),
    ),
  );
}

export async function listAdminPushDashboard(db: Db, actor: Actor) {
  assertCan(actor, "promotions.manage");
  await ensureDefaultPushTemplates(db, actor.businessId);

  const [subs, campaigns, templates] = await Promise.all([
    db
      .select()
      .from(s.pushSubscriptions)
      .where(eq(s.pushSubscriptions.businessId, actor.businessId))
      .orderBy(desc(s.pushSubscriptions.createdAt)),
    db
      .select()
      .from(s.pushCampaigns)
      .where(eq(s.pushCampaigns.businessId, actor.businessId))
      .orderBy(desc(s.pushCampaigns.createdAt))
      .limit(50),
    db
      .select()
      .from(s.pushTemplates)
      .where(eq(s.pushTemplates.businessId, actor.businessId))
      .orderBy(desc(s.pushTemplates.createdAt)),
  ]);

  const activeSubs = subs.filter((sub) => sub.isActive);
  const vapid = getVapidConfig();

  const totalSent = campaigns.reduce((sum, c) => sum + c.sentCount, 0);
  const totalFailed = campaigns.reduce((sum, c) => sum + c.failedCount, 0);
  const totalClicks = campaigns.reduce((sum, c) => sum + c.clickCount, 0);

  return {
    vapidConfigured: vapid.configured,
    vapidPublicKey: vapid.publicKey,
    stats: {
      totalDevices: activeSubs.length,
      registeredDevices: activeSubs.filter((s) => Boolean(s.customerId)).length,
      guestDevices: activeSubs.filter((s) => !s.customerId).length,
      androidDevices: activeSubs.filter((s) => s.deviceType === "android").length,
      iosDevices: activeSubs.filter((s) => s.deviceType === "ios").length,
      desktopDevices: activeSubs.filter((s) => s.deviceType === "desktop").length,
      totalSent,
      totalFailed,
      totalClicks,
      ctrPercent: totalSent > 0 ? Math.round((totalClicks / totalSent) * 1000) / 10 : 0,
    },
    campaigns,
    templates,
  };
}

export function generateFreshVapidKeys() {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const jwk = privateKey.export({ format: "jwk" }) as { x: string; y: string; d: string };
  const pubBytes = Buffer.concat([
    Buffer.from([0x04]),
    Buffer.from(jwk.x, "base64url"),
    Buffer.from(jwk.y, "base64url"),
  ]);
  return {
    publicKey: pubBytes.toString("base64url"),
    privateKey: jwk.d,
  };
}
