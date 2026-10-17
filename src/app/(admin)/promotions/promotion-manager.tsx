"use client";

import { useMemo, useState } from "react";
import {
  Edit2,
  Percent,
  Plus,
  Receipt,
  Store,
  Tag,
  Ticket,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Dialog, useAction, useToast } from "@/components/ui/client";
import { saveCouponAction } from "./actions";

export type CouponRow = {
  id: string;
  code: string;
  name: string;
  kind: "percent" | "amount";
  value: number;
  maxDiscountPaise: number | null;
  minOrderPaise: number;
  channelIds: string[] | null;
  fundedBy: "business" | "platform";
  startsAt: Date | null;
  endsAt: Date | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  timesUsed: number;
  isActive: boolean;
  isAutomatic: boolean;
  createdAt: Date;
};

export type RedemptionRow = {
  id: string;
  couponId: string;
  couponCode: string;
  couponName: string;
  orderId: string;
  orderNumber: string;
  orderTotalPaise: number;
  customerId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  discountPaise: number;
  createdAt: Date;
};

export type ChannelOption = {
  id: string;
  name: string;
};

export function PromotionManager({
  coupons,
  redemptions,
  channels,
  canManage,
}: {
  coupons: CouponRow[];
  redemptions: RedemptionRow[];
  channels: ChannelOption[];
  canManage: boolean;
}) {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<"coupons" | "redemptions">("coupons");

  // Coupon Modal
  const [couponModalOpen, setCouponModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<CouponRow | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"percent" | "amount">("percent");
  const [percentVal, setPercentVal] = useState("10"); // in % (converted to bps: 1000)
  const [amountVal, setAmountVal] = useState("50"); // in ₹ (converted to paise: 5000)
  const [maxDiscountRs, setMaxDiscountRs] = useState("");
  const [minOrderRs, setMinOrderRs] = useState("199");
  const [selectedChannels, setSelectedChannels] = useState<string[]>([]);
  const [usageLimit, setUsageLimit] = useState("");
  const [perCustLimit, setPerCustLimit] = useState("1");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [isActive, setIsActive] = useState(true);

  const { run: runSaveCoupon, pending: savingCoupon } = useAction(saveCouponAction, {
    onSuccess: () => {
      setCouponModalOpen(false);
      toast({ tone: "success", message: "Promotion coupon saved." });
    },
  });

  const openNewCoupon = () => {
    setEditingCoupon(null);
    setCode("");
    setName("");
    setKind("percent");
    setPercentVal("15");
    setAmountVal("50");
    setMaxDiscountRs("100");
    setMinOrderRs("199");
    setSelectedChannels([]);
    setUsageLimit("");
    setPerCustLimit("1");
    setStartsAt("");
    setEndsAt("");
    setIsActive(true);
    setCouponModalOpen(true);
  };

  const openEditCoupon = (c: CouponRow) => {
    setEditingCoupon(c);
    setCode(c.code);
    setName(c.name);
    setKind(c.kind);
    if (c.kind === "percent") {
      setPercentVal((c.value / 100).toString());
    } else {
      setAmountVal((c.value / 100).toString());
    }
    setMaxDiscountRs(c.maxDiscountPaise ? (c.maxDiscountPaise / 100).toString() : "");
    setMinOrderRs((c.minOrderPaise / 100).toString());
    setSelectedChannels(c.channelIds || []);
    setUsageLimit(c.usageLimit?.toString() || "");
    setPerCustLimit(c.perCustomerLimit?.toString() || "");
    setStartsAt(c.startsAt ? new Date(c.startsAt).toISOString().slice(0, 16) : "");
    setEndsAt(c.endsAt ? new Date(c.endsAt).toISOString().slice(0, 16) : "");
    setIsActive(c.isActive);
    setCouponModalOpen(true);
  };

  const handleSaveCoupon = () => {
    if (!code.trim() || !name.trim()) return;

    const value =
      kind === "percent"
        ? Math.round(parseFloat(percentVal) * 100) // bps
        : Math.round(parseFloat(amountVal) * 100); // paise

    runSaveCoupon({
      id: editingCoupon?.id,
      code: code.trim().toUpperCase(),
      name: name.trim(),
      kind,
      value,
      maxDiscountPaise: maxDiscountRs ? Math.round(parseFloat(maxDiscountRs) * 100) : null,
      minOrderPaise: Math.round((parseFloat(minOrderRs) || 0) * 100),
      channelIds: selectedChannels.length > 0 ? selectedChannels : null,
      usageLimit: usageLimit ? parseInt(usageLimit, 10) : null,
      perCustomerLimit: perCustLimit ? parseInt(perCustLimit, 10) : null,
      startsAt: startsAt ? new Date(startsAt) : null,
      endsAt: endsAt ? new Date(endsAt) : null,
      isActive,
    });
  };

  const toggleChannel = (id: string) => {
    setSelectedChannels((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id],
    );
  };

  const activeCouponCount = useMemo(() => coupons.filter((c) => c.isActive).length, [coupons]);
  const totalDiscountGivenPaise = useMemo(
    () => redemptions.reduce((acc, r) => acc + r.discountPaise, 0),
    [redemptions],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Promotions & Coupons</h1>
          <p className="text-sm text-muted">
            Create coupon codes, percentage discounts, minimum spend rules, and track customer redemptions.
          </p>
        </div>

        {canManage && (
          <Button size="sm" variant="primary" onClick={openNewCoupon}>
            <Plus className="h-4 w-4 mr-1.5" />
            Create Coupon
          </Button>
        )}
      </div>

      {/* KPI Overview */}
      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardBody className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Active Coupons</p>
              <p className="text-2xl font-bold text-ink mt-0.5">{activeCouponCount} / {coupons.length}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-700">
              <Ticket className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Total Redemptions</p>
              <p className="text-2xl font-bold text-ink mt-0.5">{redemptions.length}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-700">
              <Receipt className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Discounts Given</p>
              <p className="text-2xl font-bold text-ink mt-0.5">
                ₹{(totalDiscountGivenPaise / 100).toLocaleString()}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-50 text-amber-700">
              <Percent className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Available Channels</p>
              <p className="text-2xl font-bold text-ink mt-0.5">{channels.length}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-purple-50 text-purple-700">
              <Store className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Navigation Tabs */}
      <div className="border-b border-line flex gap-6 text-sm font-medium">
        <button
          onClick={() => setActiveTab("coupons")}
          className={`pb-3 border-b-2 flex items-center gap-2 transition-colors ${
            activeTab === "coupons"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Ticket className="h-4 w-4" />
          Discount Coupons ({coupons.length})
        </button>
        <button
          onClick={() => setActiveTab("redemptions")}
          className={`pb-3 border-b-2 flex items-center gap-2 transition-colors ${
            activeTab === "redemptions"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Receipt className="h-4 w-4" />
          Redemption History ({redemptions.length})
        </button>
      </div>

      {/* TAB 1: COUPONS LIST */}
      {activeTab === "coupons" && (
        <Card>
          <CardHeader
            title="Configured Promotion Rules"
            description="Active and scheduled discount codes for POS, Kiosk, and QR orders."
          />
          <CardBody className="p-0">
            {coupons.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">No promotional coupons created yet.</div>
            ) : (
              <div className="divide-y divide-line">
                {coupons.map((c) => {
                  const discountDisplay =
                    c.kind === "percent"
                      ? `${c.value / 100}% OFF`
                      : `₹${(c.value / 100).toFixed(0)} FLAT OFF`;

                  return (
                    <div key={c.id} className="p-4 flex items-center justify-between hover:bg-surface-subtle transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-lg bg-brand-50 text-brand-800 flex items-center justify-center font-mono font-bold text-sm">
                          <Tag className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-base text-ink tracking-wide">
                              {c.code}
                            </span>
                            <Badge tone="green">{discountDisplay}</Badge>
                            <Badge tone={c.isActive ? "green" : "neutral"}>
                              {c.isActive ? "Active" : "Disabled"}
                            </Badge>
                            {c.timesUsed > 0 && (
                              <Badge tone="blue">Used {c.timesUsed}x</Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted mt-0.5">
                            {c.name} • Min order: ₹{(c.minOrderPaise / 100).toFixed(0)}
                            {c.maxDiscountPaise && ` • Max cap: ₹${(c.maxDiscountPaise / 100).toFixed(0)}`}
                            {c.usageLimit && ` • Cap: ${c.timesUsed}/${c.usageLimit}`}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        {canManage && (
                          <Button size="sm" variant="ghost" onClick={() => openEditCoupon(c)}>
                            <Edit2 className="h-4 w-4 mr-1" />
                            Edit
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* TAB 2: REDEMPTION HISTORY */}
      {activeTab === "redemptions" && (
        <Card>
          <CardHeader
            title="Recent Order Redemptions"
            description="Audited log of which customer redeemed which discount coupon."
          />
          <CardBody className="p-0">
            {redemptions.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">No coupon redemptions recorded yet.</div>
            ) : (
              <div className="divide-y divide-line">
                {redemptions.map((r) => (
                  <div key={r.id} className="p-4 flex items-center justify-between hover:bg-surface-subtle transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-emerald-50 text-emerald-800">
                        <Receipt className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-ink">Order #{r.orderNumber}</span>
                          <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-surface border border-line">
                            {r.couponCode}
                          </span>
                          <span className="text-xs text-muted">({r.couponName})</span>
                        </div>
                        <p className="text-xs text-muted mt-0.5">
                          Customer: {r.customerName || r.customerPhone || "Guest"} •{" "}
                          {new Date(r.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="text-sm font-bold text-emerald-700">
                        -₹{(r.discountPaise / 100).toFixed(2)}
                      </p>
                      <p className="text-[11px] text-muted">
                        Total: ₹{(r.orderTotalPaise / 100).toFixed(0)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* Coupon Modal */}
      <Dialog
        open={couponModalOpen}
        onClose={() => setCouponModalOpen(false)}
        title={editingCoupon ? "Edit Discount Coupon" : "Create New Discount Coupon"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCouponModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveCoupon} disabled={savingCoupon || !code.trim() || !name.trim()}>
              {savingCoupon ? "Saving..." : "Save Coupon"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Coupon Promo Code *</label>
              <input
                type="text"
                placeholder="e.g. MONSOON20"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Campaign Name *</label>
              <input
                type="text"
                placeholder="e.g. Monsoon Special 20% Off"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Discount Type *</label>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as "percent" | "amount")}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              >
                <option value="percent">Percentage Off (%)</option>
                <option value="amount">Flat Rupee Amount (₹)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">
                {kind === "percent" ? "Percentage Value (%)" : "Flat Discount (₹)"} *
              </label>
              <input
                type="number"
                value={kind === "percent" ? percentVal : amountVal}
                onChange={(e) =>
                  kind === "percent" ? setPercentVal(e.target.value) : setAmountVal(e.target.value)
                }
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-bold text-emerald-800"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Minimum Order (₹)</label>
              <input
                type="number"
                placeholder="199"
                value={minOrderRs}
                onChange={(e) => setMinOrderRs(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Max Discount Cap (₹)</label>
              <input
                type="number"
                placeholder="100 (Optional)"
                value={maxDiscountRs}
                onChange={(e) => setMaxDiscountRs(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Total Usage Limit</label>
              <input
                type="number"
                placeholder="e.g. 500 total redemptions"
                value={usageLimit}
                onChange={(e) => setUsageLimit(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Per Customer Limit</label>
              <input
                type="number"
                placeholder="1"
                value={perCustLimit}
                onChange={(e) => setPerCustLimit(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
              />
            </div>
          </div>

          {/* Valid Channel Selection */}
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1.5">
              Eligible Ordering Channels (Leave unselected for all)
            </label>
            <div className="flex flex-wrap gap-2">
              {channels.map((ch) => {
                const selected = selectedChannels.includes(ch.id);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => toggleChannel(ch.id)}
                    className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                      selected
                        ? "bg-brand-50 border-brand-500 text-brand-800"
                        : "bg-surface border-line text-muted hover:text-ink"
                    }`}
                  >
                    {ch.name}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-line"
            />
            Coupon is currently active and can be redeemed
          </label>
        </div>
      </Dialog>
    </div>
  );
}
