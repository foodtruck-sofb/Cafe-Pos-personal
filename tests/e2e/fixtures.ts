/**
 * Local-development test owner used by e2e tests and manual QA against the embedded dev database.
 * Never use these in production — production setup requires SETUP_TOKEN and your own credentials.
 */
export const TEST_OWNER = {
  businessName: "Green Fork Food Truck (local test)",
  name: "Test Owner",
  email: "owner@foodtruck.test",
  password: "local-dev-owner-pass-2026",
};
