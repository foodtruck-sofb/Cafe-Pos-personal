"use client";

import { useState } from "react";
import { Check, Gift, MapPin, Plus, Search, Trash2 } from "lucide-react";
import type { WebsiteConfig } from "@/lib/website-config";
import { formatMoney } from "@/lib/money";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { PincodeBrowserModal } from "./pincode-browser-modal";

export type StudioProductOption = {
  id: string;
  displayName: string;
  available: boolean;
  pricePaise?: number;
  imageUrl?: string | null;
};

export type StudioCategoryOption = {
  id: string;
  name: string;
  products: StudioProductOption[];
};

export function CheckoutSettingsPanel({
  config,
  setConfig,
  menuCategories,
  currency,
  locale,
  gatewayProps,
}: {
  config: WebsiteConfig;
  setConfig: (next: WebsiteConfig) => void;
  menuCategories: StudioCategoryOption[];
  currency: string;
  locale: string;
  gatewayProps: {
    upiId: string;
    setUpiId: (v: string) => void;
    payeeName: string;
    setPayeeName: (v: string) => void;
    merchantCode: string;
    setMerchantCode: (v: string) => void;
    upiConnected: boolean;
    rzKeyId: string;
    setRzKeyId: (v: string) => void;
    rzKeySecret: string;
    setRzKeySecret: (v: string) => void;
    rzWebhookSecret: string;
    setRzWebhookSecret: (v: string) => void;
    razorpayConnected: boolean;
    youpiBaseUrl: string;
    setYoupiBaseUrl: (v: string) => void;
    youpiApiKey: string;
    setYoupiApiKey: (v: string) => void;
    youpiWebhookSecret: string;
    setYoupiWebhookSecret: (v: string) => void;
    youpiMerchantId: string;
    setYoupiMerchantId: (v: string) => void;
    youpiConnected: boolean;
    savingGateway: boolean;
    onSaveGateway: (provider: "direct_upi" | "razorpay" | "youpi") => void;
  };
}) {
  const [pincodeModalOpen, setPincodeModalOpen] = useState(false);
  const [giftPickerMilestoneId, setGiftPickerMilestoneId] = useState<string | null>(null);
  const [giftSearch, setGiftSearch] = useState("");
  const fmt = (p: number) => formatMoney(p, currency, locale);
  const ck = config.checkout;

  const allProducts = menuCategories.flatMap((c) =>
    c.products.map((p) => ({ ...p, categoryName: c.name })),
  );

  const patchCk = (patch: Partial<WebsiteConfig["checkout"]>) =>
    setConfig({ ...config, checkout: { ...ck, ...patch } });

  return (
    <div className="grid gap-6 lg:grid-cols-2 items-start">
      {/* LEFT COLUMN */}
      <div className="space-y-6">
        {/* Card 1: Fulfillment, Delivery & Charges */}
        <Card>
          <CardHeader
            title="1. Fulfillment, Delivery &amp; Charges"
            description="Control Pickup, Home Delivery, Dine-In, fees, ETAs, and order options"
          />
          <CardBody className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                { key: "enablePickup", label: "Self Pickup" },
                { key: "enableHomeDelivery", label: "Home Delivery" },
                { key: "enableDineIn", label: "Dine-In" },
              ].map((m) => (
                <label key={m.key} className="flex items-center gap-2 rounded-xl border border-line bg-canvas/50 px-3 py-2.5 text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={Boolean(ck[m.key as keyof typeof ck])}
                    onChange={(e) => patchCk({ [m.key]: e.target.checked })}
                    className="size-4 accent-brand-700"
                  />
                  {m.label}
                </label>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-bold text-ink">
                Default Fulfillment
                <select
                  value={ck.defaultFulfillment}
                  onChange={(e) => patchCk({ defaultFulfillment: e.target.value as "pickup" | "delivery" | "dine_in" })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
                >
                  <option value="pickup">Self Pickup</option>
                  <option value="delivery">Home Delivery</option>
                  <option value="dine_in">Dine-In</option>
                </select>
              </label>
              <label className="block text-xs font-bold text-ink">
                GST on Delivery Fee
                <select
                  value={ck.deliveryGstRateBps}
                  onChange={(e) => patchCk({ deliveryGstRateBps: Number(e.target.value) || 0 })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
                >
                  <option value={0}>0% (No GST)</option>
                  <option value={500}>5%</option>
                  <option value={1200}>12%</option>
                  <option value={1800}>18%</option>
                </select>
              </label>
              <label className="block text-xs font-bold text-ink">
                Default Delivery Fee (₹)
                <input
                  type="number"
                  min={0}
                  value={Math.round(ck.deliveryFeePaise / 100)}
                  onChange={(e) => patchCk({ deliveryFeePaise: Math.max(0, Number(e.target.value) || 0) * 100 })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-ink">
                Free Delivery Above (₹)
                <input
                  type="number"
                  min={0}
                  value={Math.round(ck.freeDeliveryThresholdPaise / 100)}
                  onChange={(e) => patchCk({ freeDeliveryThresholdPaise: Math.max(0, Number(e.target.value) || 0) * 100 })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-ink">
                Minimum Delivery Order (₹)
                <input
                  type="number"
                  min={0}
                  value={Math.round(ck.minDeliveryOrderPaise / 100)}
                  onChange={(e) => patchCk({ minDeliveryOrderPaise: Math.max(0, Number(e.target.value) || 0) * 100 })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-ink">
                Tip Presets (₹, comma-separated)
                <input
                  value={ck.tipPresetsPaise.map((p) => Math.round(p / 100)).join(", ")}
                  onChange={(e) => {
                    const nums = e.target.value
                      .split(",")
                      .map((s) => Math.round(Number(s.trim()) || 0) * 100)
                      .filter((n) => n > 0)
                      .slice(0, 5);
                    patchCk({ tipPresetsPaise: nums });
                  }}
                  placeholder="20, 30, 50"
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-ink">
                Est. Pickup Time (mins)
                <input
                  type="number"
                  min={5}
                  value={ck.estimatedPickupMinutes}
                  onChange={(e) => patchCk({ estimatedPickupMinutes: Math.max(5, Number(e.target.value) || 15) })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-ink">
                Est. Delivery Time (mins)
                <input
                  type="number"
                  min={10}
                  value={ck.estimatedDeliveryMinutes}
                  onChange={(e) => patchCk({ estimatedDeliveryMinutes: Math.max(10, Number(e.target.value) || 35) })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
                />
              </label>
            </div>

            <div className="grid gap-2 border-t border-line pt-3 sm:grid-cols-2">
              {[
                { key: "enableScheduledOrders", label: "Allow Scheduled Orders" },
                { key: "enableCutleryOption", label: "Cutlery / Eco Opt-in" },
                { key: "enableCookingInstructions", label: "Cooking Instructions" },
                { key: "enableTipping", label: "Kitchen Tip Options" },
                { key: "leaveAtDoorEnabled", label: "Leave at Door Toggle" },
                { key: "substitutionPreferenceEnabled", label: "Item Swap Preference" },
              ].map((f) => (
                <label key={f.key} className="flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={Boolean(ck[f.key as keyof typeof ck])}
                    onChange={(e) => patchCk({ [f.key]: e.target.checked })}
                    className="size-4 accent-brand-700"
                  />
                  {f.label}
                </label>
              ))}
            </div>
          </CardBody>
        </Card>

        {/* Card 2: Payment Methods & COD Rules */}
        <Card>
          <CardHeader
            title="2. Payment Methods &amp; COD Rules"
            description="Configure online payments, Cash on Delivery fees/limits, and customer form fields"
          />
          <CardBody className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                { key: "allowPayAtCounter", label: "Pay at Pickup (Cash/UPI)" },
                { key: "allowCashOnDelivery", label: "Cash on Delivery (COD)" },
                { key: "allowDirectUpi", label: "Direct UPI QR / App" },
                { key: "allowRazorpay", label: "Razorpay Gateway" },
                { key: "allowYoupi", label: "YouPI-PG (Verified UPI)" },
                { key: "requireUpiScreenshot", label: "Require UPI Screenshot" },
              ].map((p) => (
                <label key={p.key} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas/50 px-3 py-2 text-xs font-bold">
                  <span>{p.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(ck[p.key as keyof typeof ck])}
                    onChange={(e) => patchCk({ [p.key]: e.target.checked })}
                    className="size-4 accent-brand-700"
                  />
                </label>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-bold text-ink">
                Default Payment Method
                <select
                  value={ck.defaultPaymentMethod}
                  onChange={(e) => patchCk({ defaultPaymentMethod: e.target.value as "online" | "counter" })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
                >
                  <option value="online">Pay Online Now</option>
                  <option value="counter">Pay at Pickup / COD</option>
                </select>
              </label>
              <label className="block text-xs font-bold text-ink">
                COD Label (Delivery)
                <input
                  value={ck.codLabel}
                  onChange={(e) => patchCk({ codLabel: e.target.value })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-ink">
                COD Fee (₹)
                <input
                  type="number"
                  min={0}
                  value={Math.round(ck.codFeePaise / 100)}
                  onChange={(e) => patchCk({ codFeePaise: Math.max(0, Number(e.target.value) || 0) * 100 })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-ink">
                COD Max Limit (₹, 0 = No limit)
                <input
                  type="number"
                  min={0}
                  value={Math.round(ck.codMaxLimitPaise / 100)}
                  onChange={(e) => patchCk({ codMaxLimitPaise: Math.max(0, Number(e.target.value) || 0) * 100 })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-ink">
                Online Pay Label
                <input
                  value={ck.onlinePayLabel}
                  onChange={(e) => patchCk({ onlinePayLabel: e.target.value })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-ink">
                Pickup Pay Label
                <input
                  value={ck.counterPayLabel}
                  onChange={(e) => patchCk({ counterPayLabel: e.target.value })}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
                />
              </label>
            </div>

            <div className="grid gap-2 border-t border-line pt-3 sm:grid-cols-2">
              {[
                { key: "requirePhone", label: "Require Mobile Number" },
                { key: "collectEmail", label: "Collect Email Address" },
                { key: "collectBirthday", label: "Collect Birthday" },
                { key: "allowNotes", label: "Allow Kitchen Notes" },
                { key: "allowReferralCode", label: "Show Referral Code" },
              ].map((f) => (
                <label key={f.key} className="flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={Boolean(ck[f.key as keyof typeof ck])}
                    onChange={(e) => patchCk({ [f.key]: e.target.checked })}
                    className="size-4 accent-brand-700"
                  />
                  {f.label}
                </label>
              ))}
            </div>
          </CardBody>
        </Card>

        {/* Card 3: Payment Gateways */}
        <Card>
          <CardHeader
            title="3. Direct UPI, Razorpay &amp; YouPI-PG Gateways"
            description="Connect your live UPI VPA, Razorpay keys, or self-hosted YouPI-PG verified UPI server"
            actions={
              <div className="flex flex-wrap gap-1.5">
                <Badge tone={gatewayProps.upiConnected ? "green" : "neutral"}>
                  UPI: {gatewayProps.upiConnected ? "On" : "Off"}
                </Badge>
                <Badge tone={gatewayProps.razorpayConnected ? "green" : "neutral"}>
                  Razorpay: {gatewayProps.razorpayConnected ? "On" : "Off"}
                </Badge>
                <Badge tone={gatewayProps.youpiConnected ? "green" : "neutral"}>
                  YouPI-PG: {gatewayProps.youpiConnected ? "On" : "Off"}
                </Badge>
              </div>
            }
          />
          <CardBody className="space-y-5">
            <div className="space-y-3 rounded-xl border border-line bg-canvas/40 p-3.5">
              <p className="text-xs font-bold text-ink">Direct UPI (Zero Fees)</p>
              <div className="grid gap-2.5 sm:grid-cols-3">
                <input
                  value={gatewayProps.upiId}
                  onChange={(e) => gatewayProps.setUpiId(e.target.value)}
                  placeholder="UPI ID (e.g. name@okhdfc)"
                  className="h-9 rounded-xl border border-line bg-white px-3 text-xs sm:col-span-2"
                />
                <input
                  value={gatewayProps.merchantCode}
                  onChange={(e) => gatewayProps.setMerchantCode(e.target.value)}
                  placeholder="MCC (opt.)"
                  className="h-9 rounded-xl border border-line bg-white px-3 text-xs"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={gatewayProps.payeeName}
                  onChange={(e) => gatewayProps.setPayeeName(e.target.value)}
                  placeholder="Payee Name"
                  className="h-9 flex-1 rounded-xl border border-line bg-white px-3 text-xs"
                />
                <Button
                  size="sm"
                  variant="primary"
                  disabled={gatewayProps.savingGateway || !gatewayProps.upiId.trim() || !gatewayProps.payeeName.trim()}
                  onClick={() => gatewayProps.onSaveGateway("direct_upi")}
                >
                  Save UPI
                </Button>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-line bg-canvas/40 p-3.5">
              <p className="text-xs font-bold text-ink">Razorpay Online Gateway</p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  value={gatewayProps.rzKeyId}
                  onChange={(e) => gatewayProps.setRzKeyId(e.target.value)}
                  placeholder="Razorpay Key ID"
                  className="h-9 rounded-xl border border-line bg-white px-3 font-mono text-xs"
                />
                <input
                  type="password"
                  value={gatewayProps.rzKeySecret}
                  onChange={(e) => gatewayProps.setRzKeySecret(e.target.value)}
                  placeholder="Razorpay Key Secret"
                  className="h-9 rounded-xl border border-line bg-white px-3 font-mono text-xs"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  value={gatewayProps.rzWebhookSecret}
                  onChange={(e) => gatewayProps.setRzWebhookSecret(e.target.value)}
                  placeholder="Webhook Secret (optional)"
                  className="h-9 flex-1 rounded-xl border border-line bg-white px-3 font-mono text-xs"
                />
                <Button
                  size="sm"
                  variant="primary"
                  disabled={gatewayProps.savingGateway || !gatewayProps.rzKeyId.trim() || !gatewayProps.rzKeySecret.trim()}
                  onClick={() => gatewayProps.onSaveGateway("razorpay")}
                >
                  Save Razorpay
                </Button>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-line bg-canvas/40 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-ink">YouPI-PG Verified UPI (Zero-Fee Auto-Verify)</p>
                <span className="font-mono text-[10px] text-muted">Webhook: /api/webhooks/youpi</span>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  value={gatewayProps.youpiBaseUrl}
                  onChange={(e) => gatewayProps.setYoupiBaseUrl(e.target.value)}
                  placeholder="Server URL (e.g. https://pay.yourdomain.com)"
                  className="h-9 rounded-xl border border-line bg-white px-3 text-xs"
                />
                <input
                  value={gatewayProps.youpiMerchantId}
                  onChange={(e) => gatewayProps.setYoupiMerchantId(e.target.value)}
                  placeholder="Merchant ID (optional)"
                  className="h-9 rounded-xl border border-line bg-white px-3 font-mono text-xs"
                />
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  type="password"
                  value={gatewayProps.youpiApiKey}
                  onChange={(e) => gatewayProps.setYoupiApiKey(e.target.value)}
                  placeholder="Merchant API Key"
                  className="h-9 rounded-xl border border-line bg-white px-3 font-mono text-xs"
                />
                <input
                  type="password"
                  value={gatewayProps.youpiWebhookSecret}
                  onChange={(e) => gatewayProps.setYoupiWebhookSecret(e.target.value)}
                  placeholder="Webhook Secret (X-Gateway-Signature)"
                  className="h-9 rounded-xl border border-line bg-white px-3 font-mono text-xs"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] text-muted">
                  Verifies UPI bank credit alerts via HMAC-SHA256 webhook before confirming orders.
                </p>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={
                    gatewayProps.savingGateway ||
                    !gatewayProps.youpiBaseUrl.trim() ||
                    !gatewayProps.youpiApiKey.trim() ||
                    !gatewayProps.youpiWebhookSecret.trim()
                  }
                  onClick={() => gatewayProps.onSaveGateway("youpi")}
                >
                  Save YouPI-PG
                </Button>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* RIGHT COLUMN */}
      <div className="space-y-6">
        {/* Card 4: Delivery Areas & Pincode Fees */}
        <Card>
          <CardHeader
            title={`4. Delivery Areas & Pincode Fees (${ck.deliveryAreas.length})`}
            description="Browse pincodes by Country → State → City and set area-specific delivery fees"
            actions={
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => setPincodeModalOpen(true)}>
                  <MapPin className="mr-1 size-3.5" /> Browse Pincodes
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() =>
                    patchCk({
                      deliveryAreas: [
                        ...ck.deliveryAreas,
                        { id: `area-${Date.now()}`, areaName: "New Area", pincodes: "", deliveryFeePaise: 0, freeAbovePaise: null, enabled: true },
                      ],
                    })
                  }
                >
                  <Plus className="mr-1 size-3.5" /> Add Area
                </Button>
              </div>
            }
          />
          <CardBody className="space-y-3">
            <label className="flex items-center justify-between rounded-xl border border-line bg-canvas/50 px-3.5 py-2.5 text-xs font-bold">
              <span>Only deliver to listed areas / pincodes</span>
              <input
                type="checkbox"
                checked={ck.onlyDeliverToListedAreas}
                onChange={(e) => patchCk({ onlyDeliverToListedAreas: e.target.checked })}
                className="size-4 accent-brand-700"
              />
            </label>

            {ck.deliveryAreas.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line py-6 text-center text-xs text-muted">
                No delivery areas added yet. Click <strong>Browse Pincodes</strong> to pick by Country → State → City, or <strong>Add Area</strong>.
              </p>
            ) : (
              <div className="space-y-3">
                {ck.deliveryAreas.map((area) => (
                  <div key={area.id} className="space-y-2.5 rounded-xl border border-line bg-canvas/30 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        value={area.areaName}
                        onChange={(e) =>
                          patchCk({
                            deliveryAreas: ck.deliveryAreas.map((x) => (x.id === area.id ? { ...x, areaName: e.target.value } : x)),
                          })
                        }
                        placeholder="Area name (e.g. Banjara Hills)"
                        className="h-8 flex-1 rounded-lg border border-line bg-white px-2.5 text-xs font-bold"
                      />
                      <label className="flex items-center gap-1 text-[11px] font-semibold">
                        <input
                          type="checkbox"
                          checked={area.enabled}
                          onChange={(e) =>
                            patchCk({
                              deliveryAreas: ck.deliveryAreas.map((x) => (x.id === area.id ? { ...x, enabled: e.target.checked } : x)),
                            })
                          }
                          className="size-3.5 accent-brand-700"
                        />
                        Active
                      </label>
                      <button
                        type="button"
                        onClick={() => patchCk({ deliveryAreas: ck.deliveryAreas.filter((x) => x.id !== area.id) })}
                        className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-3">
                      <label className="block text-[11px] font-semibold text-muted">
                        Pincodes
                        <input
                          value={area.pincodes}
                          onChange={(e) =>
                            patchCk({
                              deliveryAreas: ck.deliveryAreas.map((x) => (x.id === area.id ? { ...x, pincodes: e.target.value } : x)),
                            })
                          }
                          placeholder="500034, 500033"
                          className="mt-1 h-8 w-full rounded-lg border border-line bg-white px-2.5 text-xs text-ink"
                        />
                      </label>
                      <label className="block text-[11px] font-semibold text-muted">
                        Delivery Fee (₹)
                        <input
                          type="number"
                          min={0}
                          value={Math.round(area.deliveryFeePaise / 100)}
                          onChange={(e) =>
                            patchCk({
                              deliveryAreas: ck.deliveryAreas.map((x) =>
                                x.id === area.id ? { ...x, deliveryFeePaise: Math.max(0, Number(e.target.value) || 0) * 100 } : x,
                              ),
                            })
                          }
                          className="mt-1 h-8 w-full rounded-lg border border-line bg-white px-2.5 text-xs text-ink"
                        />
                      </label>
                      <label className="block text-[11px] font-semibold text-muted">
                        Free Above (₹, opt.)
                        <input
                          type="number"
                          min={0}
                          value={area.freeAbovePaise !== null ? Math.round(area.freeAbovePaise / 100) : ""}
                          onChange={(e) =>
                            patchCk({
                              deliveryAreas: ck.deliveryAreas.map((x) =>
                                x.id === area.id
                                  ? { ...x, freeAbovePaise: e.target.value.trim() ? Math.max(0, Number(e.target.value) || 0) * 100 : null }
                                  : x,
                              ),
                            })
                          }
                          placeholder="Global"
                          className="mt-1 h-8 w-full rounded-lg border border-line bg-white px-2.5 text-xs text-ink"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {ck.pincodeRequests.length > 0 ? (
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
                  Customer Pincode Requests ({ck.pincodeRequests.length})
                </p>
                {ck.pincodeRequests.map((req) => (
                  <div key={req.id} className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs">
                    <span>
                      <strong>{req.pincode}</strong> {req.areaName ? `· ${req.areaName}` : ""} {req.phone ? `· ${req.phone}` : ""}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          patchCk({
                            deliveryAreas: [
                              ...ck.deliveryAreas,
                              {
                                id: `area-${Date.now()}`,
                                areaName: req.areaName || `Area ${req.pincode}`,
                                pincodes: req.pincode,
                                deliveryFeePaise: ck.deliveryFeePaise,
                                freeAbovePaise: null,
                                enabled: true,
                              },
                            ],
                            pincodeRequests: ck.pincodeRequests.filter((x) => x.id !== req.id),
                          })
                        }
                        className="rounded-lg bg-brand-700 px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        + Allow pincode
                      </button>
                      <button
                        type="button"
                        onClick={() => patchCk({ pincodeRequests: ck.pincodeRequests.filter((x) => x.id !== req.id) })}
                        className="rounded p-1 text-muted hover:text-red-600"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </CardBody>
        </Card>

        {/* Card 5: Cart Milestone Rewards */}
        <Card>
          <CardHeader
            title={`5. Cart Milestone Rewards (${ck.milestones.length} Tiers)`}
            description="Motivate larger orders with Free Delivery, Discounts, or Free Menu Products"
            actions={
              <div className="flex items-center gap-2">
                {ck.milestones.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => patchCk({ milestones: [] })}
                    className="text-xs font-semibold text-red-600 hover:underline"
                  >
                    Clear All
                  </button>
                ) : null}
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() =>
                    patchCk({
                      milestones: [
                        ...ck.milestones,
                        {
                          id: `ms-${Date.now()}`,
                          title: "Free Gift",
                          thresholdPaise: 50000,
                          rewardType: "free_gift",
                          rewardValue: 0,
                          giftName: "",
                          giftProductIds: [],
                          badgeLabel: "Free Gift",
                          rewardText: "",
                        },
                      ],
                    })
                  }
                >
                  <Plus className="mr-1 size-3.5" /> Add Tier
                </Button>
              </div>
            }
          />
          <CardBody className="space-y-3">
            <label className="block text-xs font-bold text-ink">
              Reward Rule
              <select
                value={ck.milestoneRewardRule}
                onChange={(e) => patchCk({ milestoneRewardRule: e.target.value as "pick_one" | "stack_all" | "highest_only" })}
                className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-semibold"
              >
                <option value="pick_one">Pick Any 1 Offer (on All Completed)</option>
                <option value="stack_all">Stack All Completed Tiers</option>
                <option value="highest_only">Highest Completed Tier Only</option>
              </select>
            </label>

            {ck.milestones.map((ms) => {
              const selectedGifts = allProducts.filter((p) => (ms.giftProductIds ?? []).includes(p.id));
              return (
                <div key={ms.id} className="space-y-2.5 rounded-xl border border-line bg-canvas/30 p-3.5">
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <label className="block text-[11px] font-semibold text-muted">
                      Cart Minimum (₹)
                      <input
                        type="number"
                        min={0}
                        value={Math.round(ms.thresholdPaise / 100)}
                        onChange={(e) =>
                          patchCk({
                            milestones: ck.milestones.map((x) =>
                              x.id === ms.id ? { ...x, thresholdPaise: Math.max(0, Number(e.target.value) || 0) * 100 } : x,
                            ),
                          })
                        }
                        className="mt-1 h-8 w-full rounded-lg border border-line bg-white px-2.5 text-xs font-bold text-ink"
                      />
                    </label>
                    <label className="block text-[11px] font-semibold text-muted">
                      Reward Type
                      <select
                        value={ms.rewardType}
                        onChange={(e) =>
                          patchCk({
                            milestones: ck.milestones.map((x) =>
                              x.id === ms.id ? { ...x, rewardType: e.target.value as typeof ms.rewardType } : x,
                            ),
                          })
                        }
                        className="mt-1 h-8 w-full rounded-lg border border-line bg-white px-2 text-xs text-ink"
                      >
                        <option value="free_delivery">Free Delivery</option>
                        <option value="percent_discount">% Discount</option>
                        <option value="flat_discount">₹ Flat Discount</option>
                        <option value="free_gift">Free Gift (Menu Product)</option>
                      </select>
                    </label>
                    <div className="flex items-end gap-1.5">
                      <label className="block flex-1 text-[11px] font-semibold text-muted">
                        Badge Label
                        <input
                          value={ms.badgeLabel || ms.title}
                          onChange={(e) =>
                            patchCk({
                              milestones: ck.milestones.map((x) =>
                                x.id === ms.id ? { ...x, badgeLabel: e.target.value, title: e.target.value || x.title } : x,
                              ),
                            })
                          }
                          placeholder="e.g. Free Gift"
                          className="mt-1 h-8 w-full rounded-lg border border-line bg-white px-2.5 text-xs text-ink"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => patchCk({ milestones: ck.milestones.filter((x) => x.id !== ms.id) })}
                        className="mb-0.5 rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  {ms.rewardType === "percent_discount" || ms.rewardType === "flat_discount" ? (
                    <label className="block text-[11px] font-semibold text-muted">
                      {ms.rewardType === "percent_discount" ? "Discount Percentage (%)" : "Flat Discount Amount (₹)"}
                      <input
                        type="number"
                        min={0}
                        value={ms.rewardType === "flat_discount" ? Math.round(ms.rewardValue / 100) : ms.rewardValue}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value) || 0);
                          patchCk({
                            milestones: ck.milestones.map((x) =>
                              x.id === ms.id ? { ...x, rewardValue: ms.rewardType === "flat_discount" ? val * 100 : Math.min(100, val) } : x,
                            ),
                          });
                        }}
                        className="mt-1 h-8 w-full rounded-lg border border-line bg-white px-2.5 text-xs text-ink"
                      />
                    </label>
                  ) : null}

                  {ms.rewardType === "free_gift" ? (
                    <div className="space-y-2 rounded-lg border border-line bg-white p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-bold text-ink">
                          <Gift className="size-3.5 text-brand-700" />
                          Selected Free Gift Products ({selectedGifts.length})
                        </span>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setGiftSearch("");
                            setGiftPickerMilestoneId(ms.id);
                          }}
                        >
                          Pick Menu Products
                        </Button>
                      </div>
                      {selectedGifts.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {selectedGifts.map((g) => (
                            <span
                              key={g.id}
                              className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900"
                            >
                              {g.displayName} {g.pricePaise ? `(${fmt(g.pricePaise)} → ₹0)` : ""}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-muted">No menu products selected yet. Click &ldquo;Pick Menu Products&rdquo; to choose 1 or more.</p>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </CardBody>
        </Card>

        {/* Card 6: Policies & SEO Metadata */}
        <Card>
          <CardHeader title="6. Policies &amp; SEO Metadata" description="Search metadata and store policies shown to customers" />
          <CardBody className="space-y-3">
            <label className="block text-xs font-bold text-ink">
              SEO Page Title
              <input
                value={ck.seoPageTitle}
                onChange={(e) => patchCk({ seoPageTitle: e.target.value })}
                placeholder="ASH & FLAMES — Charcoal Grill • Fries • Wraps"
                className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
              />
            </label>
            <label className="block text-xs font-bold text-ink">
              SEO Meta Description
              <textarea
                rows={2}
                value={ck.seoMetaDescription}
                onChange={(e) => patchCk({ seoMetaDescription: e.target.value })}
                className="mt-1 w-full rounded-xl border border-line bg-white p-2.5 text-xs font-normal"
              />
            </label>
            <label className="block text-xs font-bold text-ink">
              Delivery Policy
              <textarea
                rows={2}
                value={ck.deliveryPolicy}
                onChange={(e) => patchCk({ deliveryPolicy: e.target.value })}
                className="mt-1 w-full rounded-xl border border-line bg-white p-2.5 text-xs font-normal"
              />
            </label>
            <label className="block text-xs font-bold text-ink">
              Return &amp; Refund Policy
              <textarea
                rows={2}
                value={ck.returnRefundPolicy}
                onChange={(e) => patchCk({ returnRefundPolicy: e.target.value })}
                className="mt-1 w-full rounded-xl border border-line bg-white p-2.5 text-xs font-normal"
              />
            </label>
          </CardBody>
        </Card>
      </div>

      {/* Pincode Browser Modal (Country -> State -> City -> Pincodes) */}
      <PincodeBrowserModal
        open={pincodeModalOpen}
        onClose={() => setPincodeModalOpen(false)}
        onApply={(city, pins) => {
          patchCk({
            deliveryAreas: [
              ...ck.deliveryAreas,
              {
                id: `area-${Date.now()}`,
                areaName: city,
                pincodes: pins.join(", "),
                deliveryFeePaise: ck.deliveryFeePaise,
                freeAbovePaise: null,
                enabled: true,
              },
            ],
          });
        }}
      />

      {/* Free Gift Menu Product Picker Modal */}
      {giftPickerMilestoneId ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[80vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h3 className="text-base font-bold text-ink">Select Free Gift Product(s) from Menu</h3>
              <button
                type="button"
                onClick={() => setGiftPickerMilestoneId(null)}
                className="rounded-lg px-2 py-1 text-xs font-bold text-muted hover:bg-canvas"
              >
                Done
              </button>
            </div>
            <div className="border-b border-line px-5 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
                <input
                  value={giftSearch}
                  onChange={(e) => setGiftSearch(e.target.value)}
                  placeholder="Search menu products..."
                  className="h-9 w-full rounded-xl border border-line bg-white pl-8 pr-3 text-xs"
                />
              </div>
            </div>
            <div className="flex-1 space-y-1.5 overflow-y-auto p-5">
              {(() => {
                const ms = ck.milestones.find((m) => m.id === giftPickerMilestoneId);
                const selectedSet = new Set(ms?.giftProductIds ?? []);
                const q = giftSearch.trim().toLowerCase();
                const filtered = q
                  ? allProducts.filter((p) => `${p.displayName} ${p.categoryName}`.toLowerCase().includes(q))
                  : allProducts;
                return filtered.map((p) => {
                  const checked = selectedSet.has(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        if (!ms) return;
                        const nextIds = checked
                          ? (ms.giftProductIds ?? []).filter((id) => id !== p.id)
                          : [...(ms.giftProductIds ?? []), p.id];
                        const nextNames = allProducts
                          .filter((x) => nextIds.includes(x.id))
                          .map((x) => x.displayName)
                          .join(", ");
                        patchCk({
                          milestones: ck.milestones.map((x) =>
                            x.id === ms.id ? { ...x, giftProductIds: nextIds, giftName: nextNames } : x,
                          ),
                        });
                      }}
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                        checked ? "border-brand-700 bg-brand-50" : "border-line bg-white hover:bg-canvas"
                      }`}
                    >
                      <div>
                        <p className="font-bold text-ink">{p.displayName}</p>
                        <p className="text-[11px] text-muted">
                          {p.categoryName} {p.pricePaise ? `· ${fmt(p.pricePaise)} → FREE` : ""} {!p.available ? "· Draft/Unpublished" : ""}
                        </p>
                      </div>
                      <span
                        className={`grid size-5 shrink-0 place-items-center rounded-md border ${
                          checked ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-canvas"
                        }`}
                      >
                        {checked ? <Check className="size-3" /> : null}
                      </span>
                    </button>
                  );
                });
              })()}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
