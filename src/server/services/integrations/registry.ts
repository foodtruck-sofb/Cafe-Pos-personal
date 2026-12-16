import type { Db } from "../../db/create";
import type { PublicationStatus } from "../../db/schema";
import { swiggyAdapter, zomatoAdapter } from "./marketplace";
import { razorpayAdapter } from "./razorpay";
import { youpiAdapter } from "./youpi";
import { directUpiAdapter } from "./direct-upi";
import { googleSheetsAdapter } from "./google-sheets";

export type Capability = "receive_orders" | "menu_sync" | "price_sync" | "availability_sync" | "order_status_update" | "settlement_import" | "payments" | "refunds" | "data_backup";

export type PricePublishItem = { itemId: string; itemType: "variant" | "modifier_option"; pricePaise: number; batchItemId: string };
export type PricePublishOutcome = { batchItemId: string; status: PublicationStatus; detail: string; externalReference?: string };

export type CredentialField = { key: string; label: string; secret: boolean; help?: string };

export type ProviderAdapter = {
  id: string;
  name: string;
  kind: "marketplace" | "payments" | "backup";
  /** Backup targets only: how often the automatic sync runs. */
  syncEveryMinutes?: number;
  /** What this adapter can do once credentials are configured AND verified by a live call. */
  implementedCapabilities: Capability[];
  /** Plain-language onboarding requirements shown on the integrations page. */
  requirements: string[];
  credentialFields: CredentialField[];
  docsNote: string;
  /** Calls the provider to verify credentials. Must not report success without a real successful response. */
  verifyConnection(creds: Record<string, string>): Promise<{ ok: boolean; detail: string; capabilities: Capability[] }>;
  publishPrices(db: Db, businessId: string, items: PricePublishItem[]): Promise<PricePublishOutcome[]>;
  /** Verifies an inbound webhook signature over the raw body. */
  verifyWebhook?(rawBody: string, headers: Headers, creds: Record<string, string>): boolean;
};

const ADAPTERS: Record<string, ProviderAdapter> = {
  swiggy: swiggyAdapter,
  zomato: zomatoAdapter,
  razorpay: razorpayAdapter,
  youpi: youpiAdapter,
  direct_upi: directUpiAdapter,
  google_sheets: googleSheetsAdapter,
};

const unknown: ProviderAdapter = {
  id: "unknown",
  name: "Unknown provider",
  kind: "marketplace",
  implementedCapabilities: [],
  requirements: [],
  credentialFields: [],
  docsNote: "",
  async verifyConnection() {
    return { ok: false, detail: "No adapter for this provider.", capabilities: [] };
  },
  async publishPrices(_db, _b, items) {
    return items.map((i) => ({ batchItemId: i.batchItemId, status: "unsupported" as const, detail: "No integration adapter for this channel. Update prices on the platform manually." }));
  },
};

export function providerFor(id: string): ProviderAdapter {
  return ADAPTERS[id] ?? unknown;
}

export function allProviders(): ProviderAdapter[] {
  return Object.values(ADAPTERS);
}
