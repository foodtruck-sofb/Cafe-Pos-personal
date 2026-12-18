"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  MessageSquare,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { Dialog, useAction, useToast } from "@/components/ui/client";
import {
  createReviewAction,
  deleteReviewAction,
  updateReviewAction,
} from "./actions";

export type AdminReviewRow = {
  id: string;
  orderId: string | null;
  orderNumber: string | null;
  customerName: string;
  foodRating: number;
  deliveryRating: number | null;
  rating: number;
  comment: string;
  source: "website" | "qr" | "google" | "whatsapp" | "admin";
  isVerified: boolean;
  isPublished: boolean;
  isFeatured: boolean;
  adminReply: string | null;
  createdAt: string;
};

type FormState = {
  customerName: string;
  foodRating: number;
  deliveryRating: number | null;
  comment: string;
  orderNumber: string;
  source: AdminReviewRow["source"];
  isVerified: boolean;
  isPublished: boolean;
  isFeatured: boolean;
  adminReply: string;
};

const EMPTY_FORM: FormState = {
  customerName: "",
  foodRating: 5,
  deliveryRating: 5,
  comment: "",
  orderNumber: "",
  source: "admin",
  isVerified: true,
  isPublished: true,
  isFeatured: false,
  adminReply: "",
};

export function ReviewsManager({
  initialReviews,
  canManage,
  locale,
  timeZone,
}: {
  initialReviews: AdminReviewRow[];
  canManage: boolean;
  locale: string;
  timeZone: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const fmtDate = (d: string) => new Date(d).toLocaleString(locale, { timeZone });

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "published" | "hidden" | "featured">("all");
  const [ratingFilter, setRatingFilter] = useState<"all" | "5" | "4" | "low">("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminReviewRow | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<AdminReviewRow | null>(null);

  const { run: runCreate, pending: creating } = useAction(createReviewAction, {
    onSuccess: () => {
      toast({ tone: "success", message: "Review added successfully" });
      setModalOpen(false);
      router.refresh();
    },
  });

  const { run: runUpdate, pending: updating } = useAction(updateReviewAction, {
    onSuccess: () => {
      toast({ tone: "success", message: "Review updated" });
      setModalOpen(false);
      setEditing(null);
      router.refresh();
    },
  });

  const { run: runDelete, pending: deleting } = useAction(deleteReviewAction, {
    onSuccess: () => {
      toast({ tone: "success", message: "Review deleted" });
      setDeleteTarget(null);
      router.refresh();
    },
  });

  const reviews = initialReviews;

  const stats = useMemo(() => {
    const total = reviews.length;
    const published = reviews.filter((r) => r.isPublished).length;
    const avgFood =
      total > 0 ? (reviews.reduce((s, r) => s + r.foodRating, 0) / total).toFixed(1) : "0.0";
    const deliv = reviews.filter((r) => typeof r.deliveryRating === "number" && r.deliveryRating > 0);
    const avgDeliv =
      deliv.length > 0
        ? (deliv.reduce((s, r) => s + (r.deliveryRating ?? 0), 0) / deliv.length).toFixed(1)
        : "—";
    return { total, published, avgFood, avgDeliv };
  }, [reviews]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews.filter((r) => {
      if (statusFilter === "published" && !r.isPublished) return false;
      if (statusFilter === "hidden" && r.isPublished) return false;
      if (statusFilter === "featured" && !r.isFeatured) return false;
      if (ratingFilter === "5" && r.rating < 5) return false;
      if (ratingFilter === "4" && r.rating !== 4) return false;
      if (ratingFilter === "low" && r.rating > 3) return false;
      if (q) {
        const hay = `${r.customerName} ${r.comment} ${r.orderNumber ?? ""} ${r.source}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reviews, search, statusFilter, ratingFilter]);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (rev: AdminReviewRow) => {
    setEditing(rev);
    setForm({
      customerName: rev.customerName,
      foodRating: rev.foodRating,
      deliveryRating: rev.deliveryRating,
      comment: rev.comment,
      orderNumber: rev.orderNumber ?? "",
      source: rev.source,
      isVerified: rev.isVerified,
      isPublished: rev.isPublished,
      isFeatured: rev.isFeatured,
      adminReply: rev.adminReply ?? "",
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    if (editing) {
      await runUpdate({
        reviewId: editing.id,
        customerName: form.customerName,
        foodRating: form.foodRating,
        deliveryRating: form.deliveryRating,
        comment: form.comment,
        orderNumber: form.orderNumber.trim() || null,
        source: form.source,
        isVerified: form.isVerified,
        isPublished: form.isPublished,
        isFeatured: form.isFeatured,
        adminReply: form.adminReply.trim() || null,
      });
    } else {
      await runCreate({
        customerName: form.customerName,
        foodRating: form.foodRating,
        deliveryRating: form.deliveryRating,
        comment: form.comment,
        orderNumber: form.orderNumber.trim() || null,
        source: form.source,
        isVerified: form.isVerified,
        isPublished: form.isPublished,
        isFeatured: form.isFeatured,
        adminReply: form.adminReply.trim() || null,
      });
    }
  };

  const quickToggle = async (rev: AdminReviewRow, patch: { isPublished?: boolean; isFeatured?: boolean }) => {
    if (!canManage) return;
    await runUpdate({ reviewId: rev.id, ...patch });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-ink">Customer Reviews &amp; Ratings</h1>
          <p className="text-sm text-muted">
            Collect Food &amp; Delivery ratings, curate trust reviews shown on your website, and reply to guests.
          </p>
        </div>
        {canManage ? (
          <Button onClick={openAdd}>
            <Plus className="size-4" /> Add Review
          </Button>
        ) : null}
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardBody className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Total Reviews</p>
              <p className="mt-1 text-2xl font-extrabold text-ink">{stats.total}</p>
            </div>
            <MessageSquare className="size-6 text-brand-600" />
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Published on Website</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-700">{stats.published}</p>
            </div>
            <CheckCircle2 className="size-6 text-emerald-600" />
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Avg Food Rating</p>
              <p className="mt-1 text-2xl font-extrabold text-ink">{stats.avgFood} ★</p>
            </div>
            <Star className="size-6 fill-amber-400 text-amber-400" />
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-muted">Avg Delivery Rating</p>
              <p className="mt-1 text-2xl font-extrabold text-ink">{stats.avgDeliv} ★</p>
            </div>
            <Sparkles className="size-6 text-amber-500" />
          </CardBody>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader
          title="Manage Reviews"
          description="Filter, publish/hide, feature top reviews, reply, edit, or delete"
        />
        <CardBody className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer, review text, order #..."
                className="h-10 w-full rounded-xl border border-line bg-white pl-9 pr-3 text-sm"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(["all", "published", "hidden", "featured"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold capitalize ${
                    statusFilter === st
                      ? "bg-ink text-white"
                      : "border border-line bg-white text-muted hover:text-ink"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <select
              value={ratingFilter}
              onChange={(e) => setRatingFilter(e.target.value as typeof ratingFilter)}
              className="h-10 rounded-xl border border-line bg-white px-3 text-xs font-semibold"
            >
              <option value="all">All Ratings</option>
              <option value="5">5★ Only</option>
              <option value="4">4★ Only</option>
              <option value="low">3★ &amp; Below</option>
            </select>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line py-12 text-center text-sm text-muted">
              No reviews match your filter. Click &ldquo;Add Review&rdquo; to add one or wait for customer orders.
            </div>
          ) : (
            <div className="divide-y divide-line">
              {filtered.map((rev) => (
                <div key={rev.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-ink">{rev.customerName}</span>
                      <div className="flex items-center gap-0.5 text-amber-400">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star
                            key={n}
                            className={`size-3.5 ${n <= rev.rating ? "fill-amber-400 text-amber-400" : "text-stone-300"}`}
                          />
                        ))}
                      </div>
                      <Badge tone="neutral">Food {rev.foodRating}★</Badge>
                      {rev.deliveryRating ? <Badge tone="neutral">Delivery {rev.deliveryRating}★</Badge> : null}
                      {rev.isPublished ? (
                        <Badge tone="green">Published</Badge>
                      ) : (
                        <Badge tone="amber">Hidden</Badge>
                      )}
                      {rev.isFeatured ? <Badge tone="blue">Featured</Badge> : null}
                      {rev.isVerified ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                          <ShieldCheck className="size-3.5" />
                          {rev.orderNumber ? `#${rev.orderNumber}` : rev.source}
                        </span>
                      ) : (
                        <span className="text-[11px] text-muted capitalize">{rev.source}</span>
                      )}
                    </div>

                    {rev.comment ? (
                      <p className="text-sm text-ink/90">&ldquo;{rev.comment}&rdquo;</p>
                    ) : (
                      <p className="text-xs italic text-muted">Star rating only (no written comment)</p>
                    )}

                    {rev.adminReply ? (
                      <div className="rounded-xl border border-line bg-stone-50 px-3 py-2 text-xs text-ink">
                        <span className="font-bold text-brand-700">Admin Reply: </span>
                        {rev.adminReply}
                      </div>
                    ) : null}

                    <p className="text-[11px] text-muted">{fmtDate(rev.createdAt)}</p>
                  </div>

                  {canManage ? (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={updating}
                        onClick={() => quickToggle(rev, { isPublished: !rev.isPublished })}
                        title={rev.isPublished ? "Hide from website" : "Publish on website"}
                      >
                        {rev.isPublished ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                        {rev.isPublished ? "Hide" : "Publish"}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={updating}
                        onClick={() => quickToggle(rev, { isFeatured: !rev.isFeatured })}
                      >
                        <Sparkles className="size-3.5" />
                        {rev.isFeatured ? "Unfeature" : "Feature"}
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => openEdit(rev)}>
                        <Edit3 className="size-3.5" /> Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => setDeleteTarget(rev)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Add / Edit Modal */}
      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Customer Review" : "Add Customer Review"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-bold text-ink">
              Customer Name *
              <input
                required
                value={form.customerName}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                placeholder="e.g. Aarav M."
                className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-bold text-ink">
              Order # (optional)
              <input
                value={form.orderNumber}
                onChange={(e) => setForm({ ...form, orderNumber: e.target.value })}
                placeholder="e.g. AF001"
                className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-xs font-bold text-ink">
              Food Rating (1–5)
              <select
                value={form.foodRating}
                onChange={(e) => setForm({ ...form, foodRating: Number(e.target.value) })}
                className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>{n} Stars</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-bold text-ink">
              Delivery Rating
              <select
                value={form.deliveryRating ?? ""}
                onChange={(e) =>
                  setForm({
                    ...form,
                    deliveryRating: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
              >
                <option value="">Not rated</option>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>{n} Stars</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-bold text-ink">
              Source
              <select
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value as AdminReviewRow["source"] })}
                className="mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
              >
                <option value="admin">Admin Added</option>
                <option value="website">Website Order</option>
                <option value="google">Google Review</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="qr">QR Feedback</option>
              </select>
            </label>
          </div>

          <label className="block text-xs font-bold text-ink">
            Review Comment
            <textarea
              rows={3}
              value={form.comment}
              onChange={(e) => setForm({ ...form, comment: e.target.value })}
              placeholder="What the customer said about the food & service..."
              className="mt-1 w-full rounded-xl border border-line bg-white p-3 text-sm font-normal"
            />
          </label>

          <label className="block text-xs font-bold text-ink">
            Owner / Admin Reply (shown publicly under review)
            <textarea
              rows={2}
              value={form.adminReply}
              onChange={(e) => setForm({ ...form, adminReply: e.target.value })}
              placeholder="Thank you for dining with Ash & Flames!"
              className="mt-1 w-full rounded-xl border border-line bg-white p-3 text-sm font-normal"
            />
          </label>

          <div className="flex flex-wrap gap-4 pt-1 text-xs font-semibold text-ink">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.isPublished}
                onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
              />
              Published on Website
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.isFeatured}
                onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
              />
              Featured (Pin to Top)
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.isVerified}
                onChange={(e) => setForm({ ...form, isVerified: e.target.checked })}
              />
              Verified Badge
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating || updating}>
              {editing ? "Save Changes" : "Add Review"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Delete Confirm Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Review"
      >
        <p className="text-sm text-muted">
          Are you sure you want to permanently delete the review from{" "}
          <strong className="text-ink">{deleteTarget?.customerName}</strong>?
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={deleting}
            onClick={() => deleteTarget && runDelete({ reviewId: deleteTarget.id })}
          >
            Delete Review
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
