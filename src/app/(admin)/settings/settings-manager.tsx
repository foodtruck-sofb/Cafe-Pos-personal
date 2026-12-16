"use client";

import { useState } from "react";
import {
  Award,
  Building2,
  Clock,
  Gift,
  Palette,
  Percent,
  Plus,
  Receipt,
  Save,
  Stamp,
  Trash2,
} from "lucide-react";
import type { PunchRewardItem } from "@/lib/website-config";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/layout";
import { useAction, useToast } from "@/components/ui/client";
import { saveSettingsAction } from "./actions";

export type SettingsData = {
  displayName: string;
  legalName: string | null;
  taxRegistrationNumber: string | null;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  phone: string | null;
  email: string | null;
  brandColor: string;
  timezone: string;
  currency: string;
  pricesIncludeTax: boolean;
  orderNumberPrefix: string;
  invoicePrefix: string;
  receiptHeader: string | null;
  receiptFooter: string | null;
  receiptShowTaxBreakdown: boolean;
  defaultPrepMinutes: number;
  kdsWarnMinutes: number;
  kdsCriticalMinutes: number;
  allowNegativeStock: boolean;
  roundingMode: "none" | "nearest_rupee";
  refundApprovalThresholdPaise: number;
  loyaltyEnabled: boolean;
  loyaltyPointsPer100Paise: number;
  loyaltyPointValuePaise: number;
  loyaltyShortInfo: string;
  minLoyaltyRedeemPaise: number;
  punchCardTarget: number;
  punchCardRewardText: string;
  punchCardRewardPool: PunchRewardItem[];
};

export function SettingsManager({
  settings,
  products = [],
  coupons = [],
  canManage,
}: {
  settings: SettingsData;
  products?: { id: string; name: string }[];
  coupons?: { code: string; name: string }[];
  canManage: boolean;
}) {
  const toast = useToast();

  const [displayName, setDisplayName] = useState(settings.displayName);
  const [legalName, setLegalName] = useState(settings.legalName || "");
  const [taxReg, setTaxReg] = useState(settings.taxRegistrationNumber || "");
  const [addressLine, setAddressLine] = useState(settings.addressLine || "");
  const [city, setCity] = useState(settings.city || "");
  const [state, setState] = useState(settings.state || "");
  const [postalCode, setPostalCode] = useState(settings.postalCode || "");
  const [phone, setPhone] = useState(settings.phone || "");
  const [email, setEmail] = useState(settings.email || "");
  const [brandColor, setBrandColor] = useState(settings.brandColor);
  const [timezone, setTimezone] = useState(settings.timezone);
  const [currency, setCurrency] = useState(settings.currency);

  const [pricesIncludeTax, setPricesIncludeTax] = useState(settings.pricesIncludeTax);
  const [roundingMode, setRoundingMode] = useState<"none" | "nearest_rupee">(settings.roundingMode);

  const [orderNumberPrefix, setOrderNumberPrefix] = useState(settings.orderNumberPrefix);
  const [invoicePrefix, setInvoicePrefix] = useState(settings.invoicePrefix);
  const [receiptHeader, setReceiptHeader] = useState(settings.receiptHeader || "");
  const [receiptFooter, setReceiptFooter] = useState(settings.receiptFooter || "");
  const [receiptShowTaxBreakdown, setReceiptShowTaxBreakdown] = useState(settings.receiptShowTaxBreakdown);

  const [defaultPrepMinutes, setDefaultPrepMinutes] = useState(settings.defaultPrepMinutes);
  const [kdsWarnMinutes, setKdsWarnMinutes] = useState(settings.kdsWarnMinutes);
  const [kdsCriticalMinutes, setKdsCriticalMinutes] = useState(settings.kdsCriticalMinutes);
  const [allowNegativeStock, setAllowNegativeStock] = useState(settings.allowNegativeStock);
  const [refundApprovalRs, setRefundApprovalRs] = useState(
    (settings.refundApprovalThresholdPaise / 100).toString(),
  );
  const [loyaltyEnabled, setLoyaltyEnabled] = useState(settings.loyaltyEnabled);
  const [loyaltyPointsPer100Paise, setLoyaltyPointsPer100Paise] = useState(settings.loyaltyPointsPer100Paise);
  const [loyaltyPointValuePaise, setLoyaltyPointValuePaise] = useState(settings.loyaltyPointValuePaise);
  const [loyaltyShortInfo, setLoyaltyShortInfo] = useState(settings.loyaltyShortInfo);
  const [minLoyaltyRedeemRs, setMinLoyaltyRedeemRs] = useState(String(Math.round((settings.minLoyaltyRedeemPaise ?? 10000) / 100)));
  const [punchCardTarget, setPunchCardTarget] = useState(settings.punchCardTarget);
  const [punchCardRewardText, setPunchCardRewardText] = useState(settings.punchCardRewardText);
  const [punchCardRewardPool, setPunchCardRewardPool] = useState<PunchRewardItem[]>(settings.punchCardRewardPool ?? []);

  const { run: runSave, pending: saving } = useAction(saveSettingsAction, {
    onSuccess: () => {
      toast({ tone: "success", message: "Business operational settings saved successfully." });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;

    runSave({
      displayName: displayName.trim(),
      legalName: legalName.trim() || null,
      taxRegistrationNumber: taxReg.trim() || null,
      addressLine: addressLine.trim() || null,
      city: city.trim() || null,
      state: state.trim() || null,
      postalCode: postalCode.trim() || null,
      phone: phone.trim() || null,
      email: email.trim() || null,
      brandColor,
      timezone,
      currency,
      pricesIncludeTax,
      orderNumberPrefix: orderNumberPrefix.trim() || "T",
      invoicePrefix: invoicePrefix.trim() || "INV-",
      receiptHeader: receiptHeader.trim() || null,
      receiptFooter: receiptFooter.trim() || null,
      receiptShowTaxBreakdown,
      defaultPrepMinutes: Number(defaultPrepMinutes) || 10,
      kdsWarnMinutes: Number(kdsWarnMinutes) || 10,
      kdsCriticalMinutes: Number(kdsCriticalMinutes) || 20,
      allowNegativeStock,
      roundingMode,
      refundApprovalThresholdPaise: Math.round((parseFloat(refundApprovalRs) || 0) * 100),
      loyaltyEnabled,
      loyaltyPointsPer100Paise: Math.max(0, Number(loyaltyPointsPer100Paise) || 0),
      loyaltyPointValuePaise: Math.max(1, Number(loyaltyPointValuePaise) || 1),
      loyaltyShortInfo: loyaltyShortInfo.trim(),
      minLoyaltyRedeemPaise: Math.max(0, Math.round((parseFloat(minLoyaltyRedeemRs) || 0) * 100)),
      punchCardTarget: Math.min(20, Math.max(2, Number(punchCardTarget) || 5)),
      punchCardRewardText: punchCardRewardText.trim() || "Complete your punch card to unlock a surprise reward!",
      punchCardRewardPool: punchCardRewardPool.filter((r) => r.label.trim().length > 0),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Business & Operations Settings</h1>
          <p className="text-sm text-muted">
            Configure legal identity, branding, GST tax settings, receipts, KDS thresholds, and operational rules.
          </p>
        </div>

        {canManage && (
          <Button type="submit" variant="primary" disabled={saving}>
            <Save className={`h-4 w-4 mr-1.5 ${saving ? "animate-spin" : ""}`} />
            {saving ? "Saving Changes..." : "Save Settings"}
          </Button>
        )}
      </div>

      {/* SECTION 1: PROFILE & LEGAL */}
      <Card>
        <CardHeader
          title={
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-brand-700" />
              <span>Business Profile & Legal Details</span>
            </div>
          }
          description="Your trade name, legal entity name, FSSAI / GSTIN registration, and contact information."
        />
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                Display Name (Brand / Truck Trade Name) *
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                Legal Entity Name
              </label>
              <input
                type="text"
                placeholder="e.g. Apex Street Foods Private Limited"
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                GSTIN / Tax ID / FSSAI License
              </label>
              <input
                type="text"
                placeholder="27ABCDE1234F1Z5"
                value={taxReg}
                onChange={(e) => setTaxReg(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                Primary Phone Number
              </label>
              <input
                type="text"
                placeholder="+91 98765 43210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                Contact Email Address
              </label>
              <input
                type="email"
                placeholder="billing@foodtruck.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                Registered Address
              </label>
              <input
                type="text"
                placeholder="Shop 4, Food Street, Indiranagar"
                value={addressLine}
                onChange={(e) => setAddressLine(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">City</label>
              <input
                type="text"
                placeholder="Bengaluru"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">State / Region</label>
              <input
                type="text"
                placeholder="Karnataka"
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Postal PIN Code</label>
              <input
                type="text"
                placeholder="560038"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-mono"
              />
            </div>
          </div>
        </CardBody>
      </Card>

      {/* SECTION 2: BRANDING & LOCALIZATION */}
      <Card>
        <CardHeader
          title={
            <div className="flex items-center gap-2">
              <Palette className="h-5 w-5 text-brand-700" />
              <span>Branding & Regional Localization</span>
            </div>
          }
          description="Color scheme, currency, and operational timezone."
        />
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                Primary Brand Accent Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={brandColor}
                  onChange={(e) => setBrandColor(e.target.value)}
                  className="h-9 w-12 rounded cursor-pointer border border-line p-0.5 bg-surface"
                />
                <input
                  type="text"
                  value={brandColor}
                  onChange={(e) => setBrandColor(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-line px-3 py-2 text-sm bg-surface font-mono font-bold"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Timezone</label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                <option value="Asia/Kolkata">Asia/Kolkata (IST +5:30)</option>
                <option value="Asia/Dubai">Asia/Dubai (GST +4:00)</option>
                <option value="Asia/Singapore">Asia/Singapore (SGT +8:00)</option>
                <option value="UTC">UTC (+0:00)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-semibold"
              >
                <option value="INR">Indian Rupee (₹ INR)</option>
                <option value="AED">UAE Dirham (AED)</option>
                <option value="USD">US Dollar ($ USD)</option>
              </select>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* SECTION 3: TAXES & PRICING */}
      <Card>
        <CardHeader
          title={
            <div className="flex items-center gap-2">
              <Percent className="h-5 w-5 text-brand-700" />
              <span>Tax Configuration & Billing Rounding</span>
            </div>
          }
          description="Manage GST inclusion in menu prices and bill total rounding preferences."
        />
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                Final Bill Rounding Rule
              </label>
              <select
                value={roundingMode}
                onChange={(e) => setRoundingMode(e.target.value as "none" | "nearest_rupee")}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                <option value="nearest_rupee">Round to Nearest Rupee (₹1.00)</option>
                <option value="none">Exact Paise (No Rounding)</option>
              </select>
              <p className="text-[11px] text-muted mt-1">
                Rounds the final cash or online payable amount to the nearest whole rupee.
              </p>
            </div>

            <div className="flex items-center pt-5">
              <label className="flex items-center gap-2.5 text-sm font-semibold text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={pricesIncludeTax}
                  onChange={(e) => setPricesIncludeTax(e.target.checked)}
                  className="rounded border-line h-4 w-4"
                />
                Menu prices include GST / Taxes (Inclusive Pricing)
              </label>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* SECTION 4: RECEIPT FORMATTING */}
      <Card>
        <CardHeader
          title={
            <div className="flex items-center gap-2">
              <Receipt className="h-5 w-5 text-brand-700" />
              <span>Thermal Receipt & Invoice Formatting</span>
            </div>
          }
          description="Customize the printed ticket layout, header announcement, and footer legal text."
        />
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                Order Ticket Prefix
              </label>
              <input
                type="text"
                value={orderNumberPrefix}
                onChange={(e) => setOrderNumberPrefix(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                Tax Invoice Prefix
              </label>
              <input
                type="text"
                value={invoicePrefix}
                onChange={(e) => setInvoicePrefix(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                Receipt Header Message
              </label>
              <textarea
                rows={2}
                placeholder="e.g. Fresh Hot Meals on Wheels! Connect to Guest Wi-Fi: FoodTruck123"
                value={receiptHeader}
                onChange={(e) => setReceiptHeader(e.target.value)}
                className="w-full rounded-lg border border-line p-2 text-xs bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                Receipt Footer Disclaimer
              </label>
              <textarea
                rows={2}
                placeholder="e.g. Thank you for your patronage! Follow us on Instagram @foodtruck"
                value={receiptFooter}
                onChange={(e) => setReceiptFooter(e.target.value)}
                className="w-full rounded-lg border border-line p-2 text-xs bg-surface"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={receiptShowTaxBreakdown}
              onChange={(e) => setReceiptShowTaxBreakdown(e.target.checked)}
              className="rounded border-line"
            />
            Print detailed CGST / SGST breakdown table on receipts
          </label>
        </CardBody>
      </Card>

      {/* SECTION 5: OPERATIONS & THRESHOLDS */}
      <Card>
        <CardHeader
          title={
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-brand-700" />
              <span>Kitchen Operational Limits & Manager Approvals</span>
            </div>
          }
          description="Preparation SLAs, KDS color thresholds, and refund protection limits."
        />
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                Default Target Prep Time (Minutes)
              </label>
              <input
                type="number"
                min={1}
                max={120}
                value={defaultPrepMinutes}
                onChange={(e) => setDefaultPrepMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                KDS Amber Alert SLA (Minutes)
              </label>
              <input
                type="number"
                min={1}
                max={120}
                value={kdsWarnMinutes}
                onChange={(e) => setKdsWarnMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-semibold text-amber-700"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                KDS Red Critical SLA (Minutes)
              </label>
              <input
                type="number"
                min={2}
                max={240}
                value={kdsCriticalMinutes}
                onChange={(e) => setKdsCriticalMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-semibold text-red-600"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 pt-2 border-t border-line">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                Refund Approval Threshold (₹) *
              </label>
              <input
                type="number"
                min={0}
                value={refundApprovalRs}
                onChange={(e) => setRefundApprovalRs(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-bold text-ink"
              />
              <p className="text-[11px] text-muted mt-1">
                Refunds exceeding this amount require manager PIN confirmation (`orders.refund_approve`).
              </p>
            </div>

            <div className="flex items-center pt-5">
              <label className="flex items-center gap-2 text-sm font-semibold text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowNegativeStock}
                  onChange={(e) => setAllowNegativeStock(e.target.checked)}
                  className="rounded border-line h-4 w-4"
                />
                Allow POS billing when ingredient stock reaches zero (Negative Stock Permitted)
              </label>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Loyalty & Points Value */}
      <Card>
        <CardHeader
          title="Loyalty &amp; Points Value"
          description="Set how much each loyalty point is worth at checkout (e.g., 100 points = ₹1) and the fallback earn rate."
          actions={<Award className="h-5 w-5 text-amber-600" />}
        />
        <CardBody className="space-y-4">
          <label className="flex items-center gap-2 text-sm font-semibold text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={loyaltyEnabled}
              onChange={(e) => setLoyaltyEnabled(e.target.checked)}
              className="rounded border-line h-4 w-4"
            />
            Enable Customer Loyalty Points (earning &amp; checkout redemption)
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                Point Value (Paise per 1 Point)
              </label>
              <input
                type="number"
                min={1}
                max={10000}
                value={loyaltyPointValuePaise}
                onChange={(e) => setLoyaltyPointValuePaise(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-bold text-ink"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[
                  { label: "100 pts = ₹1", paise: 1 },
                  { label: "20 pts = ₹1", paise: 5 },
                  { label: "10 pts = ₹1", paise: 10 },
                  { label: "2 pts = ₹1", paise: 50 },
                  { label: "1 pt = ₹1", paise: 100 },
                ].map((preset) => (
                  <button
                    key={preset.paise}
                    type="button"
                    onClick={() => setLoyaltyPointValuePaise(preset.paise)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border transition ${
                      loyaltyPointValuePaise === preset.paise
                        ? "bg-brand-800 text-white border-brand-800"
                        : "bg-canvas text-muted border-line hover:text-ink"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-emerald-700 font-semibold mt-1.5">
                Current rate: 100 points = ₹{((100 * loyaltyPointValuePaise) / 100).toFixed(2)} (1 pt = ₹{(loyaltyPointValuePaise / 100).toFixed(2)})
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                Default Earn Rate (Points per ₹100 Spent)
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                value={loyaltyPointsPer100Paise}
                onChange={(e) => setLoyaltyPointsPer100Paise(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-bold text-ink"
              />
              <p className="text-[11px] text-muted mt-1.5">
                Fallback rate when an item does not have custom per-item points set in Menu &amp; Products.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 pt-3 border-t border-line">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                Minimum Points Value to Redeem at Checkout (₹)
              </label>
              <input
                type="number"
                min={0}
                max={5000}
                value={minLoyaltyRedeemRs}
                onChange={(e) => setMinLoyaltyRedeemRs(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-bold text-ink"
              />
              <p className="text-[11px] text-muted mt-1">
                Customers can redeem points once their wallet reaches this ₹ value (e.g. ₹100). Set 0 for no minimum.
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                Loyalty Short Info (Storefront &amp; Cart Banner)
              </label>
              <input
                type="text"
                value={loyaltyShortInfo}
                onChange={(e) => setLoyaltyShortInfo(e.target.value)}
                placeholder="Earn reward points on every item you order! Redeem at checkout."
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
          </div>

          {/* Punch Card Settings & Random Reward Pool */}
          <div className="space-y-4 pt-4 border-t border-line">
            <div className="flex items-center gap-2">
              <Stamp className="h-4 w-4 text-emerald-700" />
              <h3 className="text-sm font-bold text-ink">Punch Card &amp; Random Surprise Reward Pool</h3>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-ink uppercase mb-1">
                  Orders Required to Complete 1 Punch Card
                </label>
                <input
                  type="number"
                  min={2}
                  max={20}
                  value={punchCardTarget}
                  onChange={(e) => setPunchCardTarget(Math.min(20, Math.max(2, Number(e.target.value) || 5)))}
                  className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-bold text-ink"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink uppercase mb-1">
                  Punch Card Reward Headline
                </label>
                <input
                  type="text"
                  value={punchCardRewardText}
                  onChange={(e) => setPunchCardRewardText(e.target.value)}
                  className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
                />
              </div>
            </div>

            <div className="rounded-xl border border-line bg-canvas/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-ink flex items-center gap-1.5">
                    <Gift className="size-3.5 text-orange-600" /> Random Punch Card Reward Pool ({punchCardRewardPool.length} configured)
                  </p>
                  <p className="text-[11px] text-muted">
                    Add 4–5 rewards (Free Gift, Bonus Points, or Coupon). When a customer completes a punch card, one reward is randomly awarded (unless a custom reward is set on their profile).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setPunchCardRewardPool((prev) => [
                      ...prev,
                      {
                        id: crypto.randomUUID(),
                        type: "points",
                        label: "Surprise +200 Bonus Points",
                        points: 200,
                      },
                    ])
                  }
                  disabled={punchCardRewardPool.length >= 10}
                  className="inline-flex items-center gap-1 rounded-lg bg-brand-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-900 disabled:opacity-40"
                >
                  <Plus className="size-3.5" /> Add Reward
                </button>
              </div>

              {punchCardRewardPool.length === 0 ? (
                <p className="text-xs text-muted py-2">
                  No random rewards added yet. Click &ldquo;Add Reward&rdquo; to set up 4–5 rewards (Free Gifts, Points, or Coupons).
                </p>
              ) : (
                <div className="space-y-2.5">
                  {punchCardRewardPool.map((item, idx) => (
                    <div key={item.id} className="grid gap-2 rounded-xl border border-line bg-white p-3 sm:grid-cols-12 items-center">
                      <div className="sm:col-span-3">
                        <select
                          value={item.type}
                          onChange={(e) => {
                            const nextType = e.target.value as PunchRewardItem["type"];
                            setPunchCardRewardPool((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, type: nextType } : x)),
                            );
                          }}
                          className="h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-xs font-semibold"
                        >
                          <option value="free_gift">Free Gift (Menu Item)</option>
                          <option value="points">Bonus Points</option>
                          <option value="coupon">Coupon Code</option>
                        </select>
                      </div>
                      <div className="sm:col-span-4">
                        <input
                          type="text"
                          value={item.label}
                          onChange={(e) =>
                            setPunchCardRewardPool((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)),
                            )
                          }
                          placeholder="Display label (e.g. Free Crispy Fries)"
                          className="h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        {item.type === "free_gift" ? (
                          <select
                            value={item.productId || ""}
                            onChange={(e) => {
                              const prod = products.find((p) => p.id === e.target.value);
                              setPunchCardRewardPool((prev) =>
                                prev.map((x, i) =>
                                  i === idx
                                    ? {
                                        ...x,
                                        productId: e.target.value || undefined,
                                        label: prod ? `Free ${prod.name}` : x.label,
                                      }
                                    : x,
                                ),
                              );
                            }}
                            className="h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-xs"
                          >
                            <option value="">Select Menu Product…</option>
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                        ) : item.type === "points" ? (
                          <input
                            type="number"
                            min={1}
                            max={100000}
                            value={item.points ?? 100}
                            onChange={(e) =>
                              setPunchCardRewardPool((prev) =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, points: Math.max(1, Number(e.target.value) || 0) } : x,
                                ),
                              )
                            }
                            placeholder="Bonus points (e.g. 200)"
                            className="h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-xs"
                          />
                        ) : (
                          <select
                            value={item.couponCode || ""}
                            onChange={(e) =>
                              setPunchCardRewardPool((prev) =>
                                prev.map((x, i) =>
                                  i === idx
                                    ? {
                                        ...x,
                                        couponCode: e.target.value || undefined,
                                        label: e.target.value ? `Coupon ${e.target.value}` : x.label,
                                      }
                                    : x,
                                ),
                              )
                            }
                            className="h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-xs"
                          >
                            <option value="">Select Active Coupon…</option>
                            {coupons.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.code} — {c.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setPunchCardRewardPool((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Remove reward"
                          className="rounded-lg p-1.5 text-muted hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </CardBody>
      </Card>
    </form>
  );
}
