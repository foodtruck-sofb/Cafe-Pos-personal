import { Badge } from "@/components/ui/layout";
import { PAYMENT_LABEL, STATUS_LABEL, type OrderStatus, type PaymentStatus } from "@/lib/order-status";

const orderTone: Record<OrderStatus, "neutral" | "green" | "amber" | "red" | "blue" | "violet"> = {
  draft: "neutral",
  pending_payment: "amber",
  confirmed: "blue",
  accepted: "blue",
  preparing: "violet",
  ready: "green",
  completed: "green",
  cancelled: "red",
};

const payTone: Record<PaymentStatus, "neutral" | "green" | "amber" | "red" | "blue" | "violet"> = {
  unpaid: "amber",
  pending: "amber",
  partially_paid: "amber",
  paid: "green",
  partially_refunded: "violet",
  refunded: "red",
};

export function OrderStatusBadge({ status }: { status: string }) {
  const s = status as OrderStatus;
  return <Badge tone={orderTone[s] ?? "neutral"}>{STATUS_LABEL[s] ?? status}</Badge>;
}

export function PaymentStatusBadge({ status }: { status: string }) {
  const s = status as PaymentStatus;
  return <Badge tone={payTone[s] ?? "neutral"}>{PAYMENT_LABEL[s] ?? status}</Badge>;
}

export function DemoBadge() {
  return <Badge tone="amber">Demo</Badge>;
}
