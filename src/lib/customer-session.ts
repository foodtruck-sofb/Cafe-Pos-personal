export type CustomerSession = {
  name: string;
  phone: string;
};

export type ActiveTrackedOrder = {
  publicToken: string;
  orderNumber: string;
  totalPaise: number;
};

const SESSION_KEY = "af_customer_session_v1";
const ACTIVE_ORDER_KEY = "af_active_order_v1";
export const SESSION_EVENT = "af-session-change";

function emitChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(SESSION_EVENT));
  }
}

export function saveCustomerSession(session: CustomerSession) {
  if (typeof window === "undefined" || !session.phone.trim()) return;
  try {
    window.localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ name: session.name.trim(), phone: session.phone.trim() }),
    );
    emitChange();
  } catch {
    // ignore storage errors
  }
}

export function readCustomerSession(): CustomerSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CustomerSession>;
    if (typeof parsed.phone === "string" && parsed.phone.trim().length >= 7) {
      return { name: typeof parsed.name === "string" ? parsed.name : "Guest", phone: parsed.phone.trim() };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function clearCustomerSession() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SESSION_KEY);
    emitChange();
  } catch {
    // ignore
  }
}

export function saveActiveOrder(order: ActiveTrackedOrder) {
  if (typeof window === "undefined" || !order.publicToken) return;
  try {
    window.localStorage.setItem(ACTIVE_ORDER_KEY, JSON.stringify(order));
    emitChange();
  } catch {
    // ignore
  }
}

export function readActiveOrder(): ActiveTrackedOrder | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_ORDER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveTrackedOrder>;
    if (typeof parsed.publicToken === "string" && parsed.publicToken) {
      return {
        publicToken: parsed.publicToken,
        orderNumber: String(parsed.orderNumber ?? ""),
        totalPaise: Number(parsed.totalPaise ?? 0),
      };
    }
  } catch {
    // ignore
  }
  return null;
}

export function clearActiveOrder() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ACTIVE_ORDER_KEY);
    emitChange();
  } catch {
    // ignore
  }
}
