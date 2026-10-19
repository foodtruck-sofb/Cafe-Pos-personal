"use client";

import { useMemo, useState } from "react";
import {
  Award,
  CheckCircle2,
  Edit2,
  History,
  MessageSquare,
  Plus,
  Search,
  Star,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { ConfirmButton, Dialog, useAction, useToast } from "@/components/ui/client";
import {
  adjustCustomerPointsAction,
  anonymizeCustomerAction,
  getCustomerDetailsAction,
  saveCustomerAction,
  unsubscribeCustomerAction,
} from "./actions";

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
    createdAt: Date;
  }[];
};

export function CustomerManager({
  customers,
  feedback,
  canManage,
}: {
  customers: CustomerRow[];
  feedback: FeedbackRow[];
  canManage: boolean;
}) {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<"directory" | "feedback">("directory");
  const [search, setSearch] = useState("");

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

  const filteredCustomers = useMemo(() => {
    if (!search.trim()) return customers;
    const q = search.toLowerCase();
    return customers.filter(
      (c) =>
        c.name?.toLowerCase().includes(q) ||
        c.phone?.includes(q) ||
        c.email?.toLowerCase().includes(q) ||
        c.referralCode?.toLowerCase().includes(q),
    );
  }, [customers, search]);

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
        setActiveCustomerDetail({
          ...c,
          ...data,
        } as CustomerDetail);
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
          <CardBody className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Total Customers</p>
              <p className="text-2xl font-bold text-ink mt-0.5">{customers.length}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-700">
              <Users className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="p-4 flex items-center justify-between">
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
          <CardBody className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted uppercase font-semibold">Total Points In Circulation</p>
              <p className="text-2xl font-bold text-ink mt-0.5">
                {customers.reduce((acc, c) => acc + c.pointsBalance, 0).toLocaleString()}
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-50 text-amber-700">
              <Award className="h-5 w-5" />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="p-4 flex items-center justify-between">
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
      <div className="border-b border-line flex gap-6 text-sm font-medium">
        <button
          onClick={() => setActiveTab("directory")}
          className={`pb-3 border-b-2 flex items-center gap-2 transition-colors ${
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
          className={`pb-3 border-b-2 flex items-center gap-2 transition-colors ${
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
            description="Browse customer visit history, spend, and loyalty balances."
            actions={
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
                <input
                  type="text"
                  placeholder="Search name, phone, email..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-line bg-surface focus:border-brand-500 focus:outline-none"
                />
              </div>
            }
          />
          <CardBody className="p-0">
            {filteredCustomers.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">No customers found.</div>
            ) : (
              <div className="divide-y divide-line">
                {filteredCustomers.map((c) => (
                  <div key={c.id} className="p-4 flex items-center justify-between hover:bg-surface-subtle transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-sm">
                        {(c.name || c.phone || "CU").slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-ink">{c.name || "Anonymous Guest"}</span>
                          {c.marketingConsent && (
                            <Badge tone="green">Opted-In</Badge>
                          )}
                          {c.referralCode && (
                            <Badge tone="blue">Ref: {c.referralCode}</Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted flex items-center gap-2 mt-0.5">
                          {c.phone && <span>📞 {c.phone}</span>}
                          {c.email && <span>✉️ {c.email}</span>}
                          {c.lastOrderAt && <span>• Last visit: {new Date(c.lastOrderAt).toLocaleDateString()}</span>}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-sm font-bold text-ink">
                          ₹{(c.totalSpendPaise / 100).toLocaleString()}
                        </p>
                        <p className="text-xs text-amber-700 font-semibold flex items-center justify-end gap-1">
                          <Award className="h-3.5 w-3.5 inline" />
                          <span>{c.pointsBalance} pts</span>
                          <span className="text-muted">({c.orderCount} orders)</span>
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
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
                        {new Date(f.createdAt).toLocaleString()}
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
                    ₹{(activeCustomerDetail.totalSpendPaise / 100).toLocaleString()}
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
                            {new Date(tx.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <span
                          className={`font-bold ${
                            tx.points >= 0 ? "text-emerald-700" : "text-red-600"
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
                      <div key={o.id} className="p-2.5 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-ink">#{o.orderNumber}</span>
                          <Badge tone="neutral">{o.status}</Badge>
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-ink">₹{(o.totalPaise / 100).toFixed(0)}</span>
                          <span className="text-muted ml-2">{new Date(o.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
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
