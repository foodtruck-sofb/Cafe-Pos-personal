export type OrderStatus = "draft" | "pending_payment" | "confirmed" | "accepted" | "preparing" | "ready" | "completed" | "cancelled";
export type PaymentStatus = "unpaid" | "pending" | "partially_paid" | "paid" | "partially_refunded" | "refunded";

/** Allowed order (fulfilment) transitions. Payment status is tracked separately. */
export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  draft: ["pending_payment", "confirmed", "cancelled"],
  pending_payment: ["confirmed", "cancelled"],
  confirmed: ["accepted", "preparing", "ready", "completed", "cancelled"],
  accepted: ["preparing", "ready", "completed", "cancelled"],
  preparing: ["ready", "completed", "cancelled"],
  ready: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Orders that count as sales in reports (placed and not cancelled / not just a draft). */
export const RECOGNIZED_STATUSES: OrderStatus[] = ["confirmed", "accepted", "preparing", "ready", "completed"];
export const KITCHEN_STATUSES: OrderStatus[] = ["confirmed", "accepted", "preparing", "ready"];

const RANK: Record<OrderStatus, number> = {
  draft: 0,
  pending_payment: 1,
  confirmed: 2,
  accepted: 3,
  preparing: 4,
  ready: 5,
  completed: 6,
  cancelled: 7,
};

/** True if the order reached (or passed) `point` in the normal lifecycle. */
export function reached(status: OrderStatus, point: OrderStatus): boolean {
  return status !== "cancelled" && RANK[status] >= RANK[point];
}

export function derivePaymentStatus(totalPaise: number, paidPaise: number, refundedPaise: number, hasPending: boolean): PaymentStatus {
  if (refundedPaise > 0) return refundedPaise >= paidPaise ? "refunded" : "partially_refunded";
  if (totalPaise > 0 && paidPaise >= totalPaise) return "paid";
  if (totalPaise === 0 && paidPaise === 0) return "paid";
  if (paidPaise > 0) return "partially_paid";
  return hasPending ? "pending" : "unpaid";
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  draft: "Held",
  pending_payment: "Awaiting payment",
  confirmed: "New",
  accepted: "Accepted",
  preparing: "Preparing",
  ready: "Ready",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  unpaid: "Unpaid",
  pending: "Payment pending",
  partially_paid: "Part paid",
  paid: "Paid",
  partially_refunded: "Part refunded",
  refunded: "Refunded",
};
