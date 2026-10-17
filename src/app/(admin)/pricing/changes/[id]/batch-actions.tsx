"use client";

import { ConfirmButton } from "@/components/ui/client";
import { confirmManualAction, decideBatchAction, publishBatchAction, submitBatchAction } from "../../actions";

export function BatchActions({ batchId, status, canApprove, requiresApproval }: { batchId: string; status: string; canApprove: boolean; requiresApproval: boolean }) {
  return (
    <>
      {status === "draft" ? (
        <ConfirmButton
          action={submitBatchAction}
          input={{ batchId }}
          label={requiresApproval && !canApprove ? "Submit for approval" : "Approve"}
          variant="primary"
          confirmVariant="primary"
          title="Validate and submit?"
          description={requiresApproval ? "Contains changes above your approval threshold." : "The batch will be approved and ready to publish."}
          confirmLabel="Submit"
          success="Submitted."
        />
      ) : null}
      {status === "pending_approval" && canApprove ? (
        <>
          <ConfirmButton action={decideBatchAction} input={{ batchId, approve: false }} label="Reject" title="Reject this price change?" confirmLabel="Reject" success="Rejected." />
          <ConfirmButton action={decideBatchAction} input={{ batchId, approve: true }} label="Approve" variant="primary" confirmVariant="primary" title="Approve these prices?" confirmLabel="Approve" success="Approved." />
        </>
      ) : null}
      {status === "approved" ? (
        <ConfirmButton
          action={publishBatchAction}
          input={{ batchId }}
          label="Publish"
          variant="primary"
          confirmVariant="primary"
          title="Publish these prices?"
          description="Prices go live on POS, kiosk and QR immediately (or at the effective time). Marketplace prices are applied here and sent to the platform where a verified API exists."
          confirmLabel="Publish"
          success="Published."
        />
      ) : null}
    </>
  );
}

export function ConfirmManual({ itemId }: { itemId: string }) {
  return (
    <ConfirmButton
      action={confirmManualAction}
      input={{ itemId }}
      label="I updated it on the platform"
      size="sm"
      variant="ghost"
      confirmVariant="primary"
      title="Confirm manual update"
      description="Recorded as manually confirmed — not as API-verified."
      confirmLabel="Confirm"
      requireReason
      success="Confirmed."
      className="mt-1"
    />
  );
}
