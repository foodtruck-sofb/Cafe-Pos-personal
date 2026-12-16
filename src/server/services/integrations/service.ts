import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../../db/create";
import * as s from "../../db/schema";
import { assertCan, type Actor } from "../../actor";
import { audit } from "../../audit";
import { decryptSecret, encryptSecret } from "../../crypto";
import { invalid, notFound } from "../../errors";
import { allProviders, providerFor } from "./registry";

export const SaveConnectionInput = z.object({
  provider: z.string().min(1),
  channelId: z.uuid().nullish(),
  externalAccountId: z.string().trim().nullish(),
  externalOutletId: z.string().trim().nullish(),
  credentials: z.record(z.string(), z.string()),
  syncOrders: z.boolean().default(true),
  syncMenu: z.boolean().default(false),
  syncAvailability: z.boolean().default(false),
  autoAcceptOrders: z.boolean().default(false),
});

export async function listConnections(db: Db, businessId: string) {
  const rows = await db
    .select({
      id: s.providerConnections.id,
      provider: s.providerConnections.provider,
      channelId: s.providerConnections.channelId,
      channelName: s.salesChannels.name,
      status: s.providerConnections.status,
      externalAccountId: s.providerConnections.externalAccountId,
      externalOutletId: s.providerConnections.externalOutletId,
      encryptedCredentials: s.providerConnections.encryptedCredentials,
      verifiedCapabilities: s.providerConnections.verifiedCapabilities,
      syncOrders: s.providerConnections.syncOrders,
      syncMenu: s.providerConnections.syncMenu,
      syncAvailability: s.providerConnections.syncAvailability,
      autoAcceptOrders: s.providerConnections.autoAcceptOrders,
      lastVerifiedAt: s.providerConnections.lastVerifiedAt,
      lastSyncAt: s.providerConnections.lastSyncAt,
      lastOrderAt: s.providerConnections.lastOrderAt,
      lastWebhookAt: s.providerConnections.lastWebhookAt,
      lastError: s.providerConnections.lastError,
      lastErrorAt: s.providerConnections.lastErrorAt,
      consecutiveErrors: s.providerConnections.consecutiveErrors,
      createdAt: s.providerConnections.createdAt,
    })
    .from(s.providerConnections)
    .leftJoin(s.salesChannels, eq(s.salesChannels.id, s.providerConnections.channelId))
    .where(eq(s.providerConnections.businessId, businessId))
    .orderBy(s.providerConnections.provider);

  const providers = allProviders();

  return providers.map((adapter) => {
    const existing = rows.find((r) => r.provider === adapter.id);
    const publicCreds: Record<string, string> = {};
    if (existing?.encryptedCredentials) {
      try {
        const decrypted = JSON.parse(decryptSecret(existing.encryptedCredentials));
        for (const field of adapter.credentialFields) {
          if (!field.secret && decrypted[field.key]) {
            publicCreds[field.key] = String(decrypted[field.key]);
          }
        }
      } catch {
        // ignore decrypt error for public non-secret display
      }
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { encryptedCredentials: _, ...safeConn } = existing ?? {};

    return {
      adapter: {
        id: adapter.id,
        name: adapter.name,
        kind: adapter.kind,
        syncEveryMinutes: adapter.syncEveryMinutes ?? null,
        implementedCapabilities: adapter.implementedCapabilities,
        requirements: adapter.requirements,
        credentialFields: adapter.credentialFields,
        docsNote: adapter.docsNote,
      },
      connection: existing
        ? {
            ...safeConn,
            publicCredentials: publicCreds,
          }
        : null,
    };
  });
}

export async function saveConnection(
  db: Db,
  actor: Actor,
  raw: z.input<typeof SaveConnectionInput>,
) {
  assertCan(actor, "integrations.manage");
  const input = SaveConnectionInput.parse(raw);
  const adapter = providerFor(input.provider);
  if (adapter.id === "unknown") throw invalid(`Unknown provider: ${input.provider}`);

  let initialStatus: "connected" | "credentials_saved" = "credentials_saved";
  let verifiedCaps: string[] = [];
  let lastVerified: Date | null = null;

  if (input.provider === "direct_upi" || input.provider === "google_sheets") {
    const outcome = await adapter.verifyConnection(input.credentials);
    if (!outcome.ok) {
      throw invalid(outcome.detail);
    }
    initialStatus = "connected";
    verifiedCaps = outcome.capabilities;
    lastVerified = new Date();
  }

  const encrypted = encryptSecret(JSON.stringify(input.credentials));

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: s.providerConnections.id })
      .from(s.providerConnections)
      .where(
        and(
          eq(s.providerConnections.businessId, actor.businessId),
          eq(s.providerConnections.provider, input.provider),
        ),
      );

    const values = {
      channelId: input.channelId ?? null,
      externalAccountId: input.externalAccountId ?? null,
      externalOutletId: input.externalOutletId ?? null,
      encryptedCredentials: encrypted,
      syncOrders: input.syncOrders,
      syncMenu: input.syncMenu,
      syncAvailability: input.syncAvailability,
      autoAcceptOrders: input.autoAcceptOrders,
      status: initialStatus,
      verifiedCapabilities: verifiedCaps.length ? verifiedCaps : undefined,
      lastVerifiedAt: lastVerified,
      lastError: null,
      lastErrorAt: null,
      consecutiveErrors: 0,
      updatedBy: actor.kind === "user" ? actor.userId : null,
    };

    let row;
    if (existing) {
      [row] = await tx
        .update(s.providerConnections)
        .set(values)
        .where(eq(s.providerConnections.id, existing.id))
        .returning();
    } else {
      [row] = await tx
        .insert(s.providerConnections)
        .values({
          ...values,
          businessId: actor.businessId,
          provider: input.provider,
        })
        .returning();
    }

    await audit(tx, actor, {
      action: "integration.saved",
      entityType: "provider_connection",
      entityId: row.id,
      summary: `Configured credentials for ${adapter.name}`,
    });

    return row;
  });
}

export async function verifyConnection(db: Db, actor: Actor, providerId: string) {
  assertCan(actor, "integrations.manage");
  const adapter = providerFor(providerId);
  if (adapter.id === "unknown") throw invalid(`Unknown provider: ${providerId}`);

  const [conn] = await db
    .select()
    .from(s.providerConnections)
    .where(
      and(
        eq(s.providerConnections.businessId, actor.businessId),
        eq(s.providerConnections.provider, providerId),
      ),
    );

  if (!conn || !conn.encryptedCredentials) {
    throw invalid("No credentials configured for this provider. Save credentials first.");
  }

  let creds: Record<string, string> = {};
  try {
    creds = JSON.parse(decryptSecret(conn.encryptedCredentials));
  } catch {
    throw invalid("Stored credentials could not be decrypted.");
  }

  const start = Date.now();
  const outcome = await adapter.verifyConnection(creds);
  const durationMs = Date.now() - start;

  const newStatus = outcome.ok ? "connected" : "error";

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(s.providerConnections)
      .set({
        status: newStatus,
        verifiedCapabilities: outcome.capabilities,
        lastVerifiedAt: new Date(),
        lastError: outcome.ok ? null : outcome.detail,
        lastErrorAt: outcome.ok ? null : new Date(),
        consecutiveErrors: outcome.ok ? 0 : conn.consecutiveErrors + 1,
      })
      .where(eq(s.providerConnections.id, conn.id))
      .returning();

    await tx.insert(s.integrationLogs).values({
      businessId: actor.businessId,
      provider: providerId,
      operation: "verify_connection",
      outcome: outcome.ok ? "success" : "failure",
      detail: outcome.detail,
      durationMs,
    });

    await audit(tx, actor, {
      action: "integration.verified",
      entityType: "provider_connection",
      entityId: conn.id,
      summary: `${adapter.name} verification: ${outcome.ok ? "SUCCESS" : "FAILED"} (${outcome.detail})`,
    });

    return { ok: outcome.ok, detail: outcome.detail, connection: updated };
  });
}

export async function disconnectConnection(db: Db, actor: Actor, providerId: string) {
  assertCan(actor, "integrations.manage");
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(s.providerConnections)
      .set({
        status: "disconnected",
        encryptedCredentials: null,
        verifiedCapabilities: [],
        lastError: null,
      })
      .where(
        and(
          eq(s.providerConnections.businessId, actor.businessId),
          eq(s.providerConnections.provider, providerId),
        ),
      )
      .returning();

    if (!row) throw notFound("Provider connection");

    await audit(tx, actor, {
      action: "integration.disconnected",
      entityType: "provider_connection",
      entityId: row.id,
      summary: `Disconnected provider ${providerId}`,
    });

    return row;
  });
}

export const SaveMappingInput = z.object({
  id: z.uuid().optional(),
  provider: z.string().min(1),
  externalItemId: z.string().trim().min(1).max(100),
  externalName: z.string().trim().max(120).nullish(),
  variantId: z.uuid().nullish(),
  status: z.enum(["mapped", "unmapped", "ignored"]).default("unmapped"),
});

export async function listProductMappings(db: Db, businessId: string, provider?: string) {
  const query = db
    .select({
      id: s.externalProductMappings.id,
      provider: s.externalProductMappings.provider,
      externalItemId: s.externalProductMappings.externalItemId,
      externalName: s.externalProductMappings.externalName,
      variantId: s.externalProductMappings.variantId,
      variantName: s.productVariants.name,
      productName: s.products.name,
      sku: s.productVariants.sku,
      status: s.externalProductMappings.status,
      createdAt: s.externalProductMappings.createdAt,
    })
    .from(s.externalProductMappings)
    .leftJoin(s.productVariants, eq(s.productVariants.id, s.externalProductMappings.variantId))
    .leftJoin(s.products, eq(s.products.id, s.productVariants.productId))
    .where(
      provider
        ? and(
            eq(s.externalProductMappings.businessId, businessId),
            eq(s.externalProductMappings.provider, provider),
          )
        : eq(s.externalProductMappings.businessId, businessId),
    )
    .orderBy(desc(s.externalProductMappings.createdAt));

  return query;
}

export async function saveProductMapping(
  db: Db,
  actor: Actor,
  raw: z.input<typeof SaveMappingInput>,
) {
  assertCan(actor, "integrations.manage");
  const input = SaveMappingInput.parse(raw);

  return db.transaction(async (tx) => {
    const values = {
      externalName: input.externalName ?? null,
      variantId: input.variantId ?? null,
      status: input.variantId ? ("mapped" as const) : input.status,
    };

    if (input.id) {
      const [row] = await tx
        .update(s.externalProductMappings)
        .set(values)
        .where(
          and(
            eq(s.externalProductMappings.id, input.id),
            eq(s.externalProductMappings.businessId, actor.businessId),
          ),
        )
        .returning();
      if (!row) throw notFound("Mapping");
      return row;
    }

    const [row] = await tx
      .insert(s.externalProductMappings)
      .values({
        businessId: actor.businessId,
        provider: input.provider,
        externalItemId: input.externalItemId,
        ...values,
      })
      .returning();

    await audit(tx, actor, {
      action: "mapping.saved",
      entityType: "external_product_mapping",
      entityId: row.id,
      summary: `Mapped ${input.provider} item ${input.externalItemId}`,
    });

    return row;
  });
}

export async function listWebhookEvents(db: Db, businessId: string, provider?: string) {
  return db
    .select()
    .from(s.webhookEvents)
    .where(
      provider
        ? and(
            eq(s.webhookEvents.businessId, businessId),
            eq(s.webhookEvents.provider, provider),
          )
        : eq(s.webhookEvents.businessId, businessId),
    )
    .orderBy(desc(s.webhookEvents.receivedAt))
    .limit(50);
}

export async function listIntegrationLogs(db: Db, businessId: string, provider?: string) {
  return db
    .select()
    .from(s.integrationLogs)
    .where(
      provider
        ? and(
            eq(s.integrationLogs.businessId, businessId),
            eq(s.integrationLogs.provider, provider),
          )
        : eq(s.integrationLogs.businessId, businessId),
    )
    .orderBy(desc(s.integrationLogs.createdAt))
    .limit(50);
}

export type DirectUpiConfig = {
  upiId: string;
  payeeName: string;
  merchantCode?: string;
};

/**
 * Retrieves the configured and active Direct UPI VPA details for a business,
 * used to generate dynamic payment QR codes on POS and ordering screens.
 */
export async function getDirectUpiConfig(db: Db, businessId: string): Promise<DirectUpiConfig | null> {
  const [conn] = await db
    .select({
      encryptedCredentials: s.providerConnections.encryptedCredentials,
      status: s.providerConnections.status,
    })
    .from(s.providerConnections)
    .where(
      and(
        eq(s.providerConnections.businessId, businessId),
        eq(s.providerConnections.provider, "direct_upi"),
      ),
    );

  if (!conn || !conn.encryptedCredentials) return null;
  if (conn.status === "disconnected") return null;

  try {
    const creds = JSON.parse(decryptSecret(conn.encryptedCredentials));
    if (creds.upiId && creds.payeeName) {
      return {
        upiId: String(creds.upiId).trim(),
        payeeName: String(creds.payeeName).trim(),
        merchantCode: creds.merchantCode ? String(creds.merchantCode).trim() : undefined,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export type RazorpayConfig = {
  keyId: string;
  keySecret: string;
  webhookSecret?: string;
};

/** Retrieves configured Razorpay API credentials for online checkout, or null if not connected. */
export async function getRazorpayConfig(db: Db, businessId: string): Promise<RazorpayConfig | null> {
  const [conn] = await db
    .select({
      encryptedCredentials: s.providerConnections.encryptedCredentials,
      status: s.providerConnections.status,
    })
    .from(s.providerConnections)
    .where(and(eq(s.providerConnections.businessId, businessId), eq(s.providerConnections.provider, "razorpay")));

  if (!conn || !conn.encryptedCredentials || conn.status === "disconnected") return null;
  try {
    const creds = JSON.parse(decryptSecret(conn.encryptedCredentials));
    if (creds.keyId && creds.keySecret) {
      return {
        keyId: String(creds.keyId).trim(),
        keySecret: String(creds.keySecret).trim(),
        webhookSecret: creds.webhookSecret ? String(creds.webhookSecret).trim() : undefined,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export type YoupiStoredConfig = {
  baseUrl: string;
  apiKey: string;
  webhookSecret: string;
  merchantId?: string;
};

/** Retrieves configured YouPI-PG server URL & API credentials for verified UPI checkout, or null if not connected. */
export async function getYoupiConfig(db: Db, businessId: string): Promise<YoupiStoredConfig | null> {
  const [conn] = await db
    .select({
      encryptedCredentials: s.providerConnections.encryptedCredentials,
      status: s.providerConnections.status,
    })
    .from(s.providerConnections)
    .where(and(eq(s.providerConnections.businessId, businessId), eq(s.providerConnections.provider, "youpi")));

  if (!conn || !conn.encryptedCredentials || conn.status === "disconnected") return null;
  try {
    const creds = JSON.parse(decryptSecret(conn.encryptedCredentials));
    if (creds.baseUrl && creds.apiKey && creds.webhookSecret) {
      return {
        baseUrl: String(creds.baseUrl).trim().replace(/\/+$/, ""),
        apiKey: String(creds.apiKey).trim(),
        webhookSecret: String(creds.webhookSecret).trim(),
        merchantId: creds.merchantId ? String(creds.merchantId).trim() : undefined,
      };
    }
  } catch {
    return null;
  }
  return null;
}

