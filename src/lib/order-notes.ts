/**
 * Parses structured metadata (`Map: ...`, `Payment proof: ...`) out of order.notes
 * so kitchen tickets stay clean and Order Detail can render clickable Maps previews & inline proof images.
 */
export function parseOrderNotes(rawNotes?: string | null): {
  kitchenNote: string;
  mapUrl: string | null;
  paymentProofUrl: string | null;
} {
  if (!rawNotes || !rawNotes.trim()) {
    return { kitchenNote: "", mapUrl: null, paymentProofUrl: null };
  }

  let mapUrl: string | null = null;
  let paymentProofUrl: string | null = null;
  const kept: string[] = [];

  for (const part of rawNotes.split(" · ")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (/^Map:\s*/i.test(trimmed)) {
      const val = trimmed.replace(/^Map:\s*/i, "").trim();
      if (val) mapUrl = val;
    } else if (/^Payment proof:\s*/i.test(trimmed)) {
      const val = trimmed.replace(/^Payment proof:\s*/i, "").trim();
      if (val) paymentProofUrl = val;
    } else {
      kept.push(trimmed);
    }
  }

  return {
    kitchenNote: kept.join(" · "),
    mapUrl,
    paymentProofUrl,
  };
}

export function isWebsiteOrder(idempotencyKey?: string | null): boolean {
  return Boolean(idempotencyKey && idempotencyKey.startsWith("web:"));
}
