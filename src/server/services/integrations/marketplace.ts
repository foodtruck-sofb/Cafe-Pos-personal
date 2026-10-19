import type { ProviderAdapter } from "./registry";

/**
 * Provider status, checked 2026-10-19:
 *  - Zomato publishes POS Integration API docs (https://www.zomato.com/developer/integration/docs/overview/):
 *    menu management (items, prices, out-of-stock), order management (accept/reject/status) and outlet
 *    management over JSON REST, with order events delivered to webhooks that Zomato configures.
 *    Credentials/sandbox are issued only after Zomato acknowledges a POS-integration request.
 *  - Swiggy has a developer portal (https://developers.swiggy.com) that is login-gated; no public API
 *    catalog or specification is visible without partner access.
 * Aggregators (e.g. UrbanPiper, Petpooja) are the usual route for a single restaurant.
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
