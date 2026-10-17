"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, useAction, ConfirmButton } from "@/components/ui/client";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { parseMoney, toDecimalString } from "@/lib/money";
import { TRANSITIONS, STATUS_LABEL, type OrderStatus } from "@/lib/order-status";
import { decideRefundAction, markReviewedAction, paymentAction, refundAction, transitionAction } from "../actions";

const key = () => `web-${crypto.randomUUID()}`;

export function OrderActions({
  orderId,
  status,
  outstandingPaise,
  refundablePaise,
  needsReview,
  can,
}: {
  orderId: string;
  status: OrderStatus;
  outstandingPaise: number;
  refundablePaise: number;
  needsReview: boolean;
  can: { manage: boolean; cancel: boolean; refund: boolean; pay: boolean };
}) {
  const next = TRANSITIONS[status].filter((s) => s !== "cancelled" && s !== "pending_payment");
  const { run, pending } = useAction(transitionAction, { success: "Order updated." });
  return (
    <div className="flex flex-wrap gap-2">
      {can.manage
        ? next.map((to) => (
            <Button key={to} variant={to === "completed" ? "primary" : "secondary"} loading={pending} onClick={() => run({ orderId, to: to as "confirmed" })}>
              Mark {STATUS_LABEL[to].toLowerCase()}
            </Button>
          ))
        : null}
      {can.pay && outstandingPaise > 0 && status !== "cancelled" ? <PaymentButton orderId={orderId} outstandingPaise={outstandingPaise} /> : null}
      {can.refund && refundablePaise > 0 ? <RefundButton orderId={orderId} refundablePaise={refundablePaise} /> : null}
      {can.cancel && TRANSITIONS[status].includes("cancelled") ? (
        <ConfirmButton
          action={transitionAction}
          input={{ orderId, to: "cancelled" }}
          label="Cancel order"
          title="Cancel this order?"
          description="Stock is returned only if preparation hadn't started (per your settings). Payments must be refunded separately."
          confirmLabel="Cancel order"
          variant="danger"
          requireReason
          success="Order cancelled."
        />
      ) : null}
      {needsReview && can.manage ? (
        <ConfirmButton action={markReviewedAction} input={{ orderId }} label="Mark reviewed" title="Mark as reviewed" confirmLabel="Mark reviewed" confirmVariant="primary" requireReason success="Marked as reviewed." />
      ) : null}
    </div>
  );
}

function PaymentButton({ orderId, outstandingPaise }: { orderId: string; outstandingPaise: number }) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<"cash" | "upi" | "card" | "wallet" | "other" | "marketplace">("upi");
  const [amount, setAmount] = useState(toDecimalString(outstandingPaise));
  const [reference, setReference] = useState("");
  const [idem, setIdem] = useState(key);
  const { run, pending, fieldErrors } = useAction(paymentAction, {
    success: (d) => (d.changePaise ? `Payment recorded. Change: ₹${(d.changePaise / 100).toFixed(2)}` : "Payment recorded."),
    onSuccess: () => {
      setOpen(false);
      setIdem(key());
    },
  });
  const paise = parseMoney(amount);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Record payment</Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Record payment"
        description="Use only after the money is actually received. Staff-recorded payments are marked as such."
        footer={
          <Button
            loading={pending}
            disabled={!paise || paise <= 0}
            onClick={() => paise && run({ orderId, method, amountPaise: method === "cash" ? Math.min(paise, outstandingPaise) : paise, tenderedPaise: method === "cash" ? paise : undefined, reference: reference || undefined, idempotencyKey: idem })}
          >
            Record
          </Button>
        }
      >
        <div className="space-y-4">
          <Field label="Method">
            {(p) => (
              <Select {...p} value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="wallet">Wallet</option>
                <option value="marketplace">Paid on delivery platform</option>
                <option value="other">Other</option>
              </Select>
            )}
          </Field>
          <Field label={method === "cash" ? "Cash received (₹)" : "Amount (₹)"} error={fieldErrors.amountPaise}>
            {(p) => <Input {...p} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />}
          </Field>
          <Field label="Reference (optional)">{(p) => <Input {...p} value={reference} onChange={(e) => setReference(e.target.value)} />}</Field>
        </div>
      </Dialog>
    </>
  );
}

function RefundButton({ orderId, refundablePaise }: { orderId: string; refundablePaise: number }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(toDecimalString(refundablePaise));
  const [method, setMethod] = useState<"cash" | "upi" | "card" | "wallet" | "other" | "online" | "marketplace">("upi");
  const [reason, setReason] = useState("");
  const [idem, setIdem] = useState(key);
  const { run, pending, fieldErrors } = useAction(refundAction, {
    success: (d) => (d.status === "pending_approval" ? "Refund submitted for approval." : "Refund recorded."),
    onSuccess: () => {
      setOpen(false);
      setIdem(key());
    },
  });
  const paise = parseMoney(amount);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Refund
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Issue refund"
        description={`Up to ₹${(refundablePaise / 100).toFixed(2)}. Refunds don't return ingredients to stock — record waste separately if needed.`}
        footer={
          <Button variant="danger" loading={pending} disabled={!paise || paise <= 0 || reason.trim().length < 3} onClick={() => paise && run({ orderId, amountPaise: paise, method, reason, idempotencyKey: idem })}>
            Refund ₹{paise ? (paise / 100).toFixed(2) : "0.00"}
          </Button>
        }
      >
        <div className="space-y-4">
          <Field label="Amount (₹)" error={fieldErrors.amountPaise}>
            {(p) => <Input {...p} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />}
          </Field>
          <Field label="Refund method">
            {(p) => (
              <Select {...p} value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
                <option value="cash">Cash (from open drawer)</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="online">Online gateway</option>
                <option value="marketplace">Delivery platform</option>
                <option value="other">Other</option>
              </Select>
            )}
          </Field>
          <Field label="Reason" required error={fieldErrors.reason}>
            {(p) => <Textarea {...p} value={reason} onChange={(e) => setReason(e.target.value)} />}
          </Field>
        </div>
      </Dialog>
    </>
  );
}

export function RefundDecision({ refundId }: { refundId: string }) {
  const { run, pending } = useAction(decideRefundAction, { success: "Refund decision saved." });
  return (
    <span className="flex gap-2">
      <Button size="sm" loading={pending} onClick={() => run({ refundId, approve: true })}>
        Approve
      </Button>
      <Button size="sm" variant="secondary" loading={pending} onClick={() => run({ refundId, approve: false })}>
        Reject
      </Button>
    </span>
  );
}
