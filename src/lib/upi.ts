/**
 * UPI deep-linking & QR code specification utilities as defined by NPCI.
 * Works seamlessly with Google Pay, PhonePe, Paytm, BHIM, CRED, Navi, and banking apps.
 */

export type UpiUriParams = {
  upiId: string;
  payeeName: string;
  amountPaise?: number;
  transactionNote?: string;
  merchantCode?: string;
};

/**
 * Builds an NPCI-compliant UPI deep-link URL (upi://pay?pa=...&pn=...&am=...&cu=INR).
 * When scanned or opened on mobile, it immediately opens the customer's UPI app with the
 * prefilled payee name, UPI VPA, exact rupee amount, and order note.
 */
export function buildUpiUri({
  upiId,
  payeeName,
  amountPaise,
  transactionNote,
  merchantCode,
}: UpiUriParams): string {
  const vpa = upiId.trim();
  const name = payeeName.trim();
  const params = new URLSearchParams();

  params.set("pa", vpa);
  params.set("pn", name);

  if (amountPaise && amountPaise > 0) {
    // NPCI requires amount in rupees with 2 decimal places, e.g. 150.00
    params.set("am", (amountPaise / 100).toFixed(2));
  }

  params.set("cu", "INR");

  if (transactionNote) {
    params.set("tn", transactionNote.slice(0, 50));
  }

  if (merchantCode) {
    params.set("mc", merchantCode.trim());
  }

  return `upi://pay?${params.toString()}`;
}
