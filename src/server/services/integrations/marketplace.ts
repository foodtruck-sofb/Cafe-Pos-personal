import type { ProviderAdapter } from "./registry";

/**
 * Swiggy and Zomato do not publish open, self-serve APIs for restaurant POS systems. Order intake,
 * menu/price/availability sync and status updates are available only to approved POS partners or
 * through authorised integration aggregators, under a commercial agreement that supplies the API
 * specification and credentials.
 *
 * This adapter therefore implements NO network calls. It reports every capability as unavailable and
 * every price publication as "manual_action_required", so the app never claims a sync that did not happen.
 * Supported today without API access: manual entry of platform orders on the POS (with the platform
 * order ID, deduplicated), price exports for the partner portal, and settlement CSV import + reconciliation.
 *
 * To connect: obtain partner/aggregator API access, then implement verifyConnection / publishPrices /
 * verifyWebhook here against the documentation you receive (see docs/INTEGRATIONS.md).
 */
function marketplaceAdapter(id: "swiggy" | "zomato", name: string): ProviderAdapter {
  return {
    id,
    name,
    kind: "marketplace",
    implementedCapabilities: [],
    requirements: [
      `An active ${name} restaurant partner account for this outlet.`,
      `Approved POS-integration access from ${name}, or an authorised integration aggregator, with its API documentation and credentials.`,
      "The commission, fee basis and GST-on-commission from your signed agreement, entered on the channel (Menu Pricing → Channels).",
    ],
    credentialFields: [
      { key: "outletId", label: `${name} outlet / restaurant ID`, secret: false },
      { key: "apiKey", label: "API key / client secret (from approved integration)", secret: true },
      { key: "webhookSecret", label: "Webhook signing secret", secret: true },
    ],
    docsNote: `No ${name} API endpoints are implemented because none were provided or verified. Saving credentials stores them encrypted but does not mark the connection live.`,
    async verifyConnection() {
      return {
        ok: false,
        detail: `${name} API verification is not implemented: no verified ${name} partner API specification is configured for this installation.`,
        capabilities: [],
      };
    },
    async publishPrices(_db, _businessId, items) {
      return items.map((i) => ({
        batchItemId: i.batchItemId,
        status: "manual_action_required" as const,
        detail: `Applied in this system. ${name} has no verified price API configured — update this price in the ${name} partner portal, then confirm here.`,
      }));
    },
  };
}

export const swiggyAdapter = marketplaceAdapter("swiggy", "Swiggy");
export const zomatoAdapter = marketplaceAdapter("zomato", "Zomato");
