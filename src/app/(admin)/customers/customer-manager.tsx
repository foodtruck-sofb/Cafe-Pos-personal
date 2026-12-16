"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  Cake,
  CheckCircle2,
  Edit2,
  ExternalLink,
  Gift,
  Heart,
  History,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  Sparkles,
  Stamp,
  Star,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { ConfirmButton, Dialog, useAction, useToast } from "@/components/ui/client";
import { BulkBar, BulkButton, downloadCsv, ExportButton, ListPager, ListToolbar, SelectPageCheckbox, SelectRowCheckbox, useListView } from "@/components/ui/list-kit";
import {
  adjustCustomerPointsAction,
  anonymizeCustomerAction,
  bulkUnsubscribeAction,
  getCustomerDetailsAction,
  saveCustomerAction,
  saveCustomerPunchRewardAction,
  unsubscribeCustomerAction,
} from "./actions";
import type { AwardedPunchReward, PunchRewardConfig } from "@/server/db/schema/people";

export type CustomerRow = {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  birthday: string | null;
  marketingConsent: boolean;
  referralCode: string | null;
  pointsBalance: number;
  notes: string | null;
  createdAt: Date;
  orderCount: number;
  totalSpendPaise: number;
  lastOrderAt: Date | null;
};

export type FeedbackRow = {
  id: string;
  rating: number;
  comment: string | null;
  source: string;
  orderId: string | null;
  orderNumber: string | null;
  customerName: string | null;
  customerPhone: string | null;
  createdAt: Date;
};

export type CustomerDetail = CustomerRow & {
  hasPasswordAccount?: boolean;
  anniversary?: string | null;
  specialOccasions?: { id: string; occasion: string; date: string; forWhom?: string; note?: string }[];
  customPunchReward?: PunchRewardConfig | null;
  awardedPunchRewards?: AwardedPunchReward[];
  ledger: {
    id: string;
    points: number;
    reason: string;
    createdAt: Date;
    orderId: string | null;
  }[];
  recentOrders: {
    id: string;
    orderNumber: string;
    totalPaise: number;
    status: string;
    paymentStatus: string;
    fulfillment?: string;
    deliveryAddress?: string | null;
    createdAt: Date;
  }[];
};

export function CustomerManager({
  customers,
  feedback,
  products = [],
  coupons = [],
  canManage,
  locale,
  timeZone,
}: {
  customers: CustomerRow[];
  feedback: FeedbackRow[];
  products?: { id: string; name: string }[];
  coupons?: { code: string; name: string }[];
  canManage: boolean;
  locale: string;
  timeZone: string;
}) {
  const toast = useToast();
  // Explicit locale and zone so server and browser render identical text.
  const fmtDate = (d: Date | string) => new Date(d).toLocaleDateString(locale, { timeZone });
  const fmtDateTime = (d: Date | string) => new Date(d).toLocaleString(locale, { timeZone });
  const [activeTab, setActiveTab] = useState<"directory" | "feedback">("directory");
  const [punchMode, setPunchMode] = useState<"default" | "free_gift" | "points" | "coupon">("default");
  const [punchLabel, setPunchLabel] = useState("");
  const [punchProductId, setPunchProductId] = useState("");
  const [punchPoints, setPunchPoints] = useState("200");
  const [punchCouponCode, setPunchCouponCode] = useState("");

  const { run: runSavePunchOverride, pending: savingPunchOverride } = useAction(saveCustomerPunchRewardAction, {
    onSuccess: () => {
      toast({ tone: "success", message: "Customer punch card reward updated!" });
    },
  });

  // Customer Modal
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRow | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [birthday, setBirthday] = useState("");
  const [consent, setConsent] = useState(false);
  const [notes, setNotes] = useState("");

  // Customer Detail Drawer
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [activeCustomerDetail, setActiveCustomerDetail] = useState<CustomerDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Points Adjustment Modal
  const [pointsModalOpen, setPointsModalOpen] = useState(false);
  const [pointsDelta, setPointsDelta] = useState("");
  const [pointsReason, setPointsReason] = useState("");

  const { run: runSaveCustomer, pending: savingCustomer } = useAction(saveCustomerAction, {
    onSuccess: () => {
      setCustomerModalOpen(false);
      toast({ tone: "success", message: "Customer profile saved." });
    },
  });

  const { run: runAdjustPoints, pending: adjustingPoints } = useAction(adjustCustomerPointsAction, {
    onSuccess: (updated) => {
      setPointsModalOpen(false);
      if (activeCustomerDetail && updated) {
        setActiveCustomerDetail({
          ...activeCustomerDetail,
          pointsBalance: updated.pointsBalance,
        });
      }
      toast({ tone: "success", message: "Loyalty points updated." });
    },
  });

  const DAY = 86_400_000;
  const [now] = useState(() => Date.now());
  const daysSince = (d: Date | null) => (d ? (now - new Date(d).getTime()) / DAY : Infinity);
  const view = useListView(customers, {
    getId: (c) => c.id,
    searchText: (c) => [c.name, c.phone, c.email, c.referralCode, c.notes].filter(Boolean).join(" "),
    filters: {
      consent: (c, v) => (v === "yes" ? c.marketingConsent : !c.marketingConsent),
      activity: (c, v) =>
        v === "active30" ? daysSince(c.lastOrderAt) <= 30 : v === "lapsed30" ? c.orderCount > 0 && daysSince(c.lastOrderAt) > 30 : v === "lapsed90" ? c.orderCount > 0 && daysSince(c.lastOrderAt) > 90 : c.orderCount === 0,
      value: (c, v) => (v === "repeat" ? c.orderCount >= 2 : v === "vip" ? c.totalSpendPaise >= 500_000 : c.pointsBalance > 0),
      contact: (c, v) => (v === "phone" ? !!c.phone : v === "email" ? !!c.email : !c.phone && !c.email),
    },
    sorts: {
      created: (a, b) => +new Date(a.createdAt) - +new Date(b.createdAt),
      lastVisit: (a, b) => (a.lastOrderAt ? +new Date(a.lastOrderAt) : 0) - (b.lastOrderAt ? +new Date(b.lastOrderAt) : 0),
      spend: (a, b) => a.totalSpendPaise - b.totalSpendPaise,
      orders: (a, b) => a.orderCount - b.orderCount,
      points: (a, b) => a.pointsBalance - b.pointsBalance,
      name: (a, b) => (a.name ?? "").localeCompare(b.name ?? ""),
    },
    defaultSort: "created",
  });

  const exportCustomers = (rows: CustomerRow[]) =>
    downloadCsv(
      `customers-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Name", "Phone", "Email", "Marketing opt-in", "Orders", "Total spend (₹)", "Points", "Last visit", "Customer since", "Referral code"],
      rows.map((c) => [c.name, c.phone, c.email, c.marketingConsent ? "Yes" : "No", c.orderCount, (c.totalSpendPaise / 100).toFixed(2), c.pointsBalance, c.lastOrderAt ? new Date(c.lastOrderAt).toISOString().slice(0, 10) : "", new Date(c.createdAt).toISOString().slice(0, 10), c.referralCode]),
    );

  const { run: runBulkUnsubscribe, pending: bulkUnsubscribing } = useAction(bulkUnsubscribeAction, {
    onSuccess: (n) => {
      view.clearSelection();
      toast({ tone: "success", message: `${n ?? 0} customer(s) unsubscribed from offers.` });
    },
  });

  const openNewCustomer = () => {
    setEditingCustomer(null);
    setName("");
    setPhone("");
    setEmail("");
    setBirthday("");
    setConsent(true);
    setNotes("");
    setCustomerModalOpen(true);
  };

  const openEditCustomer = (c: CustomerRow) => {
    setEditingCustomer(c);
    setName(c.name || "");
    setPhone(c.phone || "");
    setEmail(c.email || "");
    setBirthday(c.birthday || "");
    setConsent(c.marketingConsent);
    setNotes(c.notes || "");
    setCustomerModalOpen(true);
  };

  const handleSaveCustomer = () => {
    runSaveCustomer({
      id: editingCustomer?.id,
      name: name.trim() || null,
      phone: phone.trim() || null,
      email: email.trim() || null,
      birthday: birthday || null,
      marketingConsent: consent,
      notes: notes.trim() || null,
    });
  };

  const handleOpenDetail = async (c: CustomerRow) => {
    setLoadingDetail(true);
    setDetailModalOpen(true);
    try {
      const data = await getCustomerDetailsAction(c.id);
      if (data) {
        const merged = { ...c, ...data } as CustomerDetail;
        setActiveCustomerDetail(merged);
        const cr = merged.customPunchReward;
        if (cr) {
          setPunchMode(cr.type);
          setPunchLabel(cr.label);
          setPunchProductId(cr.productId ?? "");
          setPunchPoints(String(cr.points ?? 200));
          setPunchCouponCode(cr.couponCode ?? "");
        } else {
          setPunchMode("default");
          setPunchLabel("");
          setPunchProductId("");
          setPunchPoints("200");
          setPunchCouponCode("");
        }
      }
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleOpenAdjustPoints = () => {
    setPointsDelta("");
    setPointsReason("");
    setPointsModalOpen(true);
  };

  const handleSaveAdjustPoints = () => {
    if (!activeCustomerDetail) return;
    const delta = parseInt(pointsDelta, 10);
    if (!delta || !pointsReason.trim()) return;

    runAdjustPoints({
      customerId: activeCustomerDetail.id,
      pointsDelta: delta,
      reason: pointsReason.trim(),
    });
  };

  const avgFeedbackScore = useMemo(() => {
    if (feedback.length === 0) return 0;
    const sum = feedback.reduce((acc, f) => acc + f.rating, 0);
    return (sum / feedback.length).toFixed(1);
  }, [feedback]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Customers, Loyalty & Feedback</h1>
          <p className="text-sm text-muted">
            Manage your customer database, loyalty points ledger, VIP rewards, and reviews.
          </p>
        </div>

        {canManage && activeTab === "directory" && (
          <Button size="sm" variant="primary" onClick={openNewCustomer}>
            <Plus className="h-4 w-4 mr-1.5" />
            Add Customer
          </Button>
        )}
      </div>

      {/* KPI Overview */}
      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Total Customers</p>
              <p className="text-2xl font-bold text-ink mt-0.5">{customers.length}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-lime-50 text-lime-700">
              <Users className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Marketing Opt-In</p>
              <p className="text-2xl font-bold text-ink mt-0.5">
                {customers.filter((c) => c.marketingConsent).length}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Total Points In Circulation</p>
              <p className="text-2xl font-bold text-ink mt-0.5">
                {customers.reduce((acc, c) => acc + c.pointsBalance, 0).toLocaleString(locale)}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-50 text-amber-700">
              <Award className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Avg Customer Rating</p>
              <p className="text-2xl font-bold text-ink mt-0.5 flex items-center gap-1">
                <span>{avgFeedbackScore}</span>
                <Star className="h-5 w-5 text-amber-500 fill-amber-500 inline" />
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-purple-50 text-purple-700">
              <MessageSquare className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex gap-6 overflow-x-auto border-b border-line text-sm font-medium [scrollbar-width:none]">
        <button
          onClick={() => setActiveTab("directory")}
          className={`pb-3 border-b-2 flex shrink-0 items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "directory"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Users className="h-4 w-4" />
          Customer CRM & Loyalty ({customers.length})
        </button>
        <button
          onClick={() => setActiveTab("feedback")}
          className={`pb-3 border-b-2 flex shrink-0 items-center gap-2 whitespace-nowrap transition-colors ${
            activeTab === "feedback"
              ? "border-brand-600 text-brand-700 font-semibold"
              : "border-transparent text-muted hover:text-ink"
          }`}
        >
          <Star className="h-4 w-4" />
          Feedback & Reviews ({feedback.length})
        </button>
      </div>

      {/* TAB 1: CUSTOMER DIRECTORY */}
      {activeTab === "directory" && (
        <Card>
          <CardHeader
            title="Customer Database"
            description="Filter by opt-in, activity and value to build offer lists. Export or act on many customers at once."
          />
          <ListToolbar
            view={view}
            placeholder="Search name, phone, email, notes…"
            filters={[
              { key: "consent", label: "Offers opt-in", options: [{ value: "yes", label: "Opted in" }, { value: "no", label: "Not opted in" }] },
              { key: "activity", label: "Activity", options: [{ value: "active30", label: "Visited in last 30 days" }, { value: "lapsed30", label: "No visit in 30+ days" }, { value: "lapsed90", label: "No visit in 90+ days" }, { value: "never", label: "Never ordered" }] },
              { key: "value", label: "Value", options: [{ value: "repeat", label: "Repeat (2+ orders)" }, { value: "vip", label: "Spent ₹5,000+" }, { value: "points", label: "Has loyalty points" }] },
              { key: "contact", label: "Contact", options: [{ value: "phone", label: "Has phone" }, { value: "email", label: "Has email" }, { value: "none", label: "No contact" }] },
            ]}
            sorts={[
              { key: "created", label: "Newest" },
              { key: "lastVisit", label: "Last visit" },
              { key: "spend", label: "Spend" },
              { key: "orders", label: "Orders" },
              { key: "points", label: "Points" },
              { key: "name", label: "Name" },
            ]}
          >
            <ExportButton onClick={() => exportCustomers(view.filtered)} label={view.activeFilterCount ? `Export ${view.filtered.length}` : "Export all"} />
          </ListToolbar>
          <BulkBar view={view}>
            <BulkButton onClick={() => exportCustomers(view.selectedRows)}>Export selected</BulkButton>
            {canManage ? (
              <BulkButton
                tone="danger"
                disabled={bulkUnsubscribing || !view.selectedRows.some((c) => c.marketingConsent)}
                onClick={() => {
                  const ids = view.selectedRows.filter((c) => c.marketingConsent).map((c) => c.id);
                  if (confirm(`Stop sending offers to ${ids.length} customer(s)?`)) runBulkUnsubscribe({ customerIds: ids });
                }}
              >
                Unsubscribe from offers
              </BulkButton>
            ) : null}
          </BulkBar>
          <CardBody className="p-0">
            {view.filtered.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">No customers match these filters.</div>
            ) : (
              <div className="divide-y divide-line">
                <label className="flex items-center gap-3 bg-surface-subtle px-4 py-2 text-xs font-semibold text-muted">
                  <SelectPageCheckbox view={view} /> Select this page
                </label>
                {view.visible.map((c) => (
                  <div key={c.id} className={`p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-surface-subtle transition-colors ${view.isSelected(c.id) ? "bg-lime-50/60" : ""}`}>
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <SelectRowCheckbox view={view} id={c.id} label={c.name || c.phone || "customer"} />
                      <div className="w-10 h-10 rounded-full bg-lime-100 text-lime-800 font-bold flex items-center justify-center text-sm">
                        {(c.name || c.phone || "CU").slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(c)}
                            className="text-left font-semibold text-ink hover:text-brand-700 hover:underline cursor-pointer"
                          >
                            {c.name || "Anonymous Guest"}
                          </button>
                          {c.marketingConsent && (
                            <Badge tone="green">Opted-In</Badge>
                          )}
                          {c.referralCode && (
                            <Badge tone="blue">Ref: {c.referralCode}</Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                          {c.phone && <span>📞 {c.phone}</span>}
                          {c.email && <span>✉️ {c.email}</span>}
                          {c.lastOrderAt && <span>• Last visit: {fmtDate(c.lastOrderAt)}</span>}
                        </p>
                      </div>
                    </div>

                    <div className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2 sm:w-auto sm:justify-end">
                      <div className="sm:text-right">
                        <p className="text-sm font-bold text-ink">
                          ₹{(c.totalSpendPaise / 100).toLocaleString(locale)}
                        </p>
                        <p className="text-xs text-amber-700 font-semibold flex items-center sm:justify-end gap-1">
                          <Award className="h-3.5 w-3.5 inline" />
                          <span>{c.pointsBalance} pts</span>
                          <span className="text-muted">({c.orderCount} orders)</span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => handleOpenDetail(c)}>
                          <History className="h-4 w-4 mr-1" />
                          History
                        </Button>
                        {canManage && c.marketingConsent ? (
                          <ConfirmButton action={unsubscribeCustomerAction} input={{ customerId: c.id }} label="Unsubscribe" size="sm" variant="ghost" confirmVariant="primary" title="Stop marketing to this customer?" confirmLabel="Unsubscribe" success="Unsubscribed." />
                        ) : null}
                        {canManage && (c.name || c.phone || c.email) ? (
                          <ConfirmButton
                            action={anonymizeCustomerAction}
                            input={{ customerId: c.id }}
                            label="Delete data"
                            size="sm"
                            variant="ghost"
                            title="Delete this customer's personal data?"
                            description="Name, phone, email, birthday, notes and loyalty points are removed, including from past order records. Order amounts stay for your accounts. This can't be undone."
                            confirmLabel="Delete personal data"
                            requireReason
                            success="Personal data removed."
                          />
                        ) : null}
                        {canManage && (
                          <Button size="sm" variant="ghost" onClick={() => openEditCustomer(c)}>
                            <Edit2 className="h-4 w-4 mr-1" />
                            Edit
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
          <ListPager view={view} />
        </Card>
      )}

      {/* TAB 2: FEEDBACK & RATINGS */}
      {activeTab === "feedback" && (
        <Card>
          <CardHeader
            title="Customer Feedback & Reviews"
            description="Customer ratings gathered at POS, self-order kiosk, or QR tracking screen."
          />
          <CardBody className="p-0">
            {feedback.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">No customer feedback submitted yet.</div>
            ) : (
              <div className="divide-y divide-line">
                {feedback.map((f) => (
                  <div key={f.id} className="p-4 hover:bg-surface-subtle transition-colors space-y-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="flex items-center">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`h-4 w-4 ${
                                star <= f.rating ? "text-amber-500 fill-amber-500" : "text-gray-300"
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-sm font-semibold text-ink">
                          {f.customerName || "Anonymous Customer"}
                        </span>
                        {f.orderNumber && (
                          <Badge tone="neutral">Order #{f.orderNumber}</Badge>
                        )}
                        <Badge tone="blue">{f.source.toUpperCase()}</Badge>
                      </div>
                      <span className="text-xs text-muted">
                        {fmtDateTime(f.createdAt)}
                      </span>
                    </div>
                    {f.comment && (
                      <p className="text-sm text-ink italic bg-surface-subtle p-2.5 rounded-lg border border-line">
                        &ldquo;{f.comment}&rdquo;
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* Customer Edit Modal */}
      <Dialog
        open={customerModalOpen}
        onClose={() => setCustomerModalOpen(false)}
        title={editingCustomer ? "Edit Customer Profile" : "Add Customer Profile"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCustomerModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveCustomer} disabled={savingCustomer}>
              {savingCustomer ? "Saving..." : "Save Customer"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Customer Name</label>
              <input
                type="text"
                placeholder="e.g. Ramesh Patel"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Phone Number</label>
              <input
                type="text"
                placeholder="+91 98765 43210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Email Address</label>
              <input
                type="email"
                placeholder="ramesh@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink uppercase mb-1">Birthday</label>
              <input
                type="date"
                value={birthday}
                onChange={(e) => setBirthday(e.target.value)}
                className="w-full rounded-lg border border-line px-3 py-1.5 text-xs bg-surface"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Preferences & Notes</label>
            <input
              type="text"
              placeholder="e.g. Prefers spicy, allergic to peanuts"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-ink cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="rounded border-line"
            />
            Customer opted in for promotional WhatsApp/SMS discounts
          </label>
        </div>
      </Dialog>

      {/* Customer Detail Drawer / Modal */}
      <Dialog
        open={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        title={activeCustomerDetail?.name || activeCustomerDetail?.phone || "Customer Details"}
        footer={
          <>
            {canManage && (
              <Button variant="accent" onClick={handleOpenAdjustPoints}>
                <Award className="h-4 w-4 mr-1.5" />
                Adjust Loyalty Points
              </Button>
            )}
            <Button variant="secondary" onClick={() => setDetailModalOpen(false)}>Close</Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          {loadingDetail ? (
            <div className="p-8 text-center text-sm text-muted">Loading loyalty ledger and history...</div>
          ) : activeCustomerDetail ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3 p-3 bg-surface-subtle border border-line rounded-lg">
                <div>
                  <p className="text-[11px] text-muted uppercase font-semibold">Total Spent</p>
                  <p className="text-base font-bold text-ink">
                    ₹{(activeCustomerDetail.totalSpendPaise / 100).toLocaleString(locale)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-muted uppercase font-semibold">Order Count</p>
                  <p className="text-base font-bold text-ink">{activeCustomerDetail.orderCount}</p>
                </div>
                <div>
                  <p className="text-[11px] text-muted uppercase font-semibold">Points Balance</p>
                  <p className="text-base font-bold text-amber-700">{activeCustomerDetail.pointsBalance} pts</p>
                </div>
              </div>

              {/* Complete Contact & Account Info */}
              <div className="rounded-xl border border-line bg-white p-3.5 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold uppercase tracking-wider text-muted text-[11px]">Profile &amp; Contact</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeCustomerDetail.hasPasswordAccount ? (
                      <Badge tone="green">Registered Account</Badge>
                    ) : (
                      <Badge tone="neutral">Guest Profile</Badge>
                    )}
                    {activeCustomerDetail.marketingConsent ? (
                      <Badge tone="green">Marketing Opted-In</Badge>
                    ) : (
                      <Badge tone="neutral">Not Opted-In</Badge>
                    )}
                    {activeCustomerDetail.referralCode ? (
                      <Badge tone="blue">Ref: {activeCustomerDetail.referralCode}</Badge>
                    ) : null}
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 pt-1">
                  <div className="flex items-center gap-1.5 text-ink">
                    <Phone className="size-3.5 text-muted" />
                    <span>{activeCustomerDetail.phone || "No phone"}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-ink">
                    <Mail className="size-3.5 text-muted" />
                    <span>{activeCustomerDetail.email || "No email"}</span>
                  </div>
                </div>
                {activeCustomerDetail.notes ? (
                  <p className="text-xs text-muted pt-1 border-t border-line">
                    <strong className="text-ink">Notes:</strong> {activeCustomerDetail.notes}
                  </p>
                ) : null}
              </div>

              {/* Birthday, Anniversary & Special Occasions */}
              {(activeCustomerDetail.birthday ||
                activeCustomerDetail.anniversary ||
                (activeCustomerDetail.specialOccasions?.length ?? 0) > 0) ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-2 text-xs">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-orange-800">
                    <Sparkles className="size-3.5" /> Special Days &amp; Occasions
                  </p>
                  <div className="flex flex-wrap gap-3">
                    {activeCustomerDetail.birthday ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 border border-amber-200 font-semibold text-ink">
                        <Cake className="size-3.5 text-orange-600" /> Birthday: {activeCustomerDetail.birthday}
                      </span>
                    ) : null}
                    {activeCustomerDetail.anniversary ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 border border-amber-200 font-semibold text-ink">
                        <Heart className="size-3.5 text-rose-600" /> Anniversary: {activeCustomerDetail.anniversary}
                      </span>
                    ) : null}
                  </div>
                  {activeCustomerDetail.specialOccasions && activeCustomerDetail.specialOccasions.length > 0 ? (
                    <div className="space-y-1 pt-1">
                      {activeCustomerDetail.specialOccasions.map((occ) => (
                        <div key={occ.id} className="rounded-lg bg-white px-2.5 py-1.5 border border-amber-200 flex flex-wrap justify-between gap-2">
                          <span className="font-bold text-ink">{occ.occasion}{occ.forWhom ? ` (${occ.forWhom})` : ""}</span>
                          <span className="text-muted">{occ.date}{occ.note ? ` · ${occ.note}` : ""}</span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Custom Punch Card Reward Override (Per-Customer) */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-900">
                    <Stamp className="size-3.5" /> Punch Card Reward Override
                  </span>
                  <span className="text-[11px] text-emerald-800">
                    {punchMode === "default" ? "Using Global Random Pool" : "Custom Reward Active"}
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <select
                    value={punchMode}
                    disabled={!canManage}
                    onChange={(e) => {
                      const m = e.target.value as "default" | "free_gift" | "points" | "coupon";
                      setPunchMode(m);
                      if (m === "points" && !punchLabel) setPunchLabel(`Bonus +${punchPoints} Points`);
                    }}
                    className="h-9 rounded-lg border border-line bg-white px-2.5 text-xs font-semibold"
                  >
                    <option value="default">Use Global Random Reward Pool</option>
                    <option value="free_gift">Custom Free Gift (Menu Item)</option>
                    <option value="points">Custom Bonus Points</option>
                    <option value="coupon">Custom Coupon Code</option>
                  </select>

                  {punchMode !== "default" ? (
                    <input
                      type="text"
                      value={punchLabel}
                      disabled={!canManage}
                      onChange={(e) => setPunchLabel(e.target.value)}
                      placeholder="Reward label shown to customer"
                      className="h-9 rounded-lg border border-line bg-white px-2.5 text-xs"
                    />
                  ) : null}
                </div>

                {punchMode === "free_gift" ? (
                  <select
                    value={punchProductId}
                    disabled={!canManage}
                    onChange={(e) => {
                      setPunchProductId(e.target.value);
                      const prod = products.find((p) => p.id === e.target.value);
                      if (prod) setPunchLabel(`Free ${prod.name}`);
                    }}
                    className="h-9 w-full rounded-lg border border-line bg-white px-2.5 text-xs"
                  >
                    <option value="">Select Free Gift Product…</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                ) : punchMode === "points" ? (
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    disabled={!canManage}
                    value={punchPoints}
                    onChange={(e) => {
                      setPunchPoints(e.target.value);
                      setPunchLabel(`+${e.target.value || 0} Bonus Points`);
                    }}
                    placeholder="Bonus points on completion (e.g. 500)"
                    className="h-9 w-full rounded-lg border border-line bg-white px-2.5 text-xs"
                  />
                ) : punchMode === "coupon" ? (
                  <select
                    value={punchCouponCode}
                    disabled={!canManage}
                    onChange={(e) => {
                      setPunchCouponCode(e.target.value);
                      if (e.target.value) setPunchLabel(`Coupon ${e.target.value}`);
                    }}
                    className="h-9 w-full rounded-lg border border-line bg-white px-2.5 text-xs"
                  >
                    <option value="">Select Active Coupon…</option>
                    {coupons.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                ) : null}

                {canManage ? (
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={savingPunchOverride || (punchMode !== "default" && !punchLabel.trim())}
                      onClick={() => {
                        if (!activeCustomerDetail) return;
                        runSavePunchOverride({
                          customerId: activeCustomerDetail.id,
                          customReward:
                            punchMode === "default"
                              ? null
                              : {
                                  type: punchMode,
                                  label: punchLabel.trim(),
                                  ...(punchMode === "free_gift" && punchProductId ? { productId: punchProductId } : {}),
                                  ...(punchMode === "points" ? { points: Math.max(1, Number(punchPoints) || 100) } : {}),
                                  ...(punchMode === "coupon" && punchCouponCode ? { couponCode: punchCouponCode } : {}),
                                },
                        });
                      }}
                    >
                      {savingPunchOverride ? "Saving…" : "Save Punch Card Reward"}
                    </Button>
                  </div>
                ) : null}

                {activeCustomerDetail.awardedPunchRewards && activeCustomerDetail.awardedPunchRewards.length > 0 ? (
                  <div className="border-t border-emerald-200 pt-2 space-y-1">
                    <p className="text-[11px] font-bold text-emerald-900">Unlocked Punch Card Rewards:</p>
                    {activeCustomerDetail.awardedPunchRewards.map((aw) => (
                      <div key={aw.cardNumber} className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1 border border-emerald-200">
                        <span className="font-semibold text-ink">
                          <Gift className="size-3 inline mr-1 text-orange-600" />
                          Card #{aw.cardNumber}: {aw.label}
                        </span>
                        <span className="text-[10px] text-muted">{fmtDate(aw.awardedAt)}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Loyalty Ledger */}
              <div>
                <h4 className="text-xs font-bold text-ink uppercase mb-2">Points History</h4>
                {activeCustomerDetail.ledger?.length === 0 ? (
                  <p className="text-xs text-muted">No points transactions recorded.</p>
                ) : (
                  <div className="max-h-48 overflow-y-auto divide-y divide-line border border-line rounded-lg">
                    {activeCustomerDetail.ledger?.map((tx) => (
                      <div key={tx.id} className="p-2.5 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-semibold text-ink capitalize">{tx.reason}</span>
                          <span className="text-muted ml-2">
                            {fmtDate(tx.createdAt)}
                          </span>
                        </div>
                        <span
                          className={`font-bold ${
                            tx.points >= 0 ? "text-lime-700" : "text-red-600"
                          }`}
                        >
                          {tx.points > 0 ? `+${tx.points}` : tx.points} pts
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Orders */}
              <div>
                <h4 className="text-xs font-bold text-ink uppercase mb-2">Recent Orders</h4>
                {activeCustomerDetail.recentOrders?.length === 0 ? (
                  <p className="text-xs text-muted">No recent orders found.</p>
                ) : (
                  <div className="max-h-48 overflow-y-auto divide-y divide-line border border-line rounded-lg">
                    {activeCustomerDetail.recentOrders?.map((o) => (
                      <Link
                        key={o.id}
                        href={`/orders/${o.id}`}
                        className="p-2.5 flex items-center justify-between text-xs hover:bg-canvas transition"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-brand-700 inline-flex items-center gap-1">
                            #{o.orderNumber} <ExternalLink className="size-3" />
                          </span>
                          <Badge tone="neutral">{o.status}</Badge>
                          {o.fulfillment ? (
                            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold capitalize text-stone-700">
                              {o.fulfillment.replace("_", " ")}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-ink">₹{(o.totalPaise / 100).toFixed(0)}</span>
                          <span className="text-muted ml-2">{fmtDate(o.createdAt)}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </Dialog>

      {/* Adjust Points Modal */}
      <Dialog
        open={pointsModalOpen}
        onClose={() => setPointsModalOpen(false)}
        title="Adjust Loyalty Points"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPointsModalOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              onClick={handleSaveAdjustPoints}
              disabled={adjustingPoints || !pointsDelta || !pointsReason.trim()}
            >
              {adjustingPoints ? "Updating..." : "Confirm Adjustment"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <p className="text-xs text-muted">
            Current balance: <strong>{activeCustomerDetail?.pointsBalance} points</strong>.
            Enter a positive number to award points, or a negative number to deduct.
          </p>
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Points Delta (+ / -) *</label>
            <input
              type="number"
              placeholder="e.g. 50 or -20"
              value={pointsDelta}
              onChange={(e) => setPointsDelta(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink uppercase mb-1">Audit Reason *</label>
            <input
              type="text"
              placeholder="e.g. VIP goodwill credit for delayed order"
              value={pointsReason}
              onChange={(e) => setPointsReason(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm bg-surface"
            />
          </div>
        </div>
      </Dialog>
    </div>
  );
}
