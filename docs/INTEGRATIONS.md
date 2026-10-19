# Delivery & Payment Integrations

Status checked on 2026-10-19. Nothing in this app reports a sync, publication or connection that the provider did not confirm.

## Zomato
- Official docs: https://www.zomato.com/developer/integration/docs/overview/
- Capabilities documented by Zomato: menu management (add/modify items, prices, out-of-stock), order management (accept, reject, status updates), outlet management (hours, operational status, delivery charge). POS → Zomato is JSON REST; Zomato → POS is webhooks that Zomato configures for you.
- Access: submit a POS-integration request to Zomato; after acknowledgement you get sandbox access and credentials.
- **Implemented here:** adapter boundary (`src/server/services/integrations/marketplace.ts`), encrypted credential storage, webhook intake with idempotent event store, manual order entry with platform order ID (deduplicated), price export + "manual action required" publication status, settlement CSV import and reconciliation.
- **Not implemented:** live Zomato API calls. They need the sandbox spec and credentials; implement `verifyConnection`, `publishPrices` and `verifyWebhook` against them.

## Swiggy
- Developer portal: https://developers.swiggy.com (login-gated; no public API catalog visible).
- Access: Swiggy partner/POS-integration onboarding, or an authorised aggregator.
- Same implemented/not-implemented split as Zomato.

## Aggregators
UrbanPiper, Petpooja and similar POS aggregators already hold Swiggy/Zomato integrations. Connecting through one is usually faster for a single truck; it would be added as another adapter in `registry.ts`.

## Razorpay (payments)
- Uses Razorpay's public REST API (Basic auth key_id:key_secret, `/v1/orders`, `/v1/payments`) and HMAC-SHA256 webhook signatures (`X-Razorpay-Signature`).
- Implemented but **not tested against a live Razorpay account** — verify in test mode (`rzp_test_…` keys) first.
