"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type WebCartItem = {
  key: string;
  productId: string;
  variantId: string;
  name: string;
  variantName: string;
  unitPricePaise: number;
  imageUrl?: string | null;
  quantity: number;
  modifierOptionIds: string[];
  modifierNames: string[];
  notes?: string;
};

export type FulfillmentMode = "pickup" | "delivery" | "dine_in";

type StoredCartState = {
  items: WebCartItem[];
  fulfillment: FulfillmentMode;
  cutleryRequested: boolean;
  cookingNote: string;
  tipPaise: number;
  deliveryAreaId: string;
  deliveryAreaName: string;
  deliveryPincode: string;
  selectedMilestoneId: string | null;
};

const STORAGE_KEY = "af_web_cart_v1";

type CartContextValue = {
  items: WebCartItem[];
  count: number;
  subtotalPaise: number;
  fulfillment: FulfillmentMode;
  setFulfillment: (f: FulfillmentMode) => void;
  cutleryRequested: boolean;
  setCutleryRequested: (v: boolean) => void;
  cookingNote: string;
  setCookingNote: (v: string) => void;
  tipPaise: number;
  setTipPaise: (v: number) => void;
  deliveryAreaId: string;
  deliveryAreaName: string;
  deliveryPincode: string;
  setDeliveryLocation: (loc: { areaId: string; areaName: string; pincode: string }) => void;
  selectedMilestoneId: string | null;
  setSelectedMilestoneId: (id: string | null) => void;
  isOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (item: Omit<WebCartItem, "key" | "quantity">, qty?: number) => void;
  updateQuantity: (key: string, delta: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
  replaceItems: (items: WebCartItem[]) => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function makeCartItemKey(variantId: string, modifierOptionIds: string[], notes?: string): string {
  const mods = [...modifierOptionIds].sort().join(",");
  return `${variantId}::${mods}::${(notes ?? "").trim()}`;
}

export function CartProvider({
  defaultFulfillment = "pickup",
  children,
}: {
  defaultFulfillment?: FulfillmentMode;
  children: React.ReactNode;
}) {
  const [items, setItems] = useState<WebCartItem[]>([]);
  const [fulfillment, setFulfillment] = useState<FulfillmentMode>(defaultFulfillment);
  const [cutleryRequested, setCutleryRequested] = useState(false);
  const [cookingNote, setCookingNote] = useState("");
  const [tipPaise, setTipPaise] = useState(0);
  const [deliveryAreaId, setDeliveryAreaId] = useState("");
  const [deliveryAreaName, setDeliveryAreaName] = useState("");
  const [deliveryPincode, setDeliveryPincode] = useState("");
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      try {
        const refParam = new URLSearchParams(window.location.search).get("ref");
        if (refParam && refParam.trim().length >= 3) {
          window.localStorage.setItem("af_referral_code_v1", refParam.trim().toUpperCase());
        }
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<StoredCartState>;
          if (Array.isArray(parsed.items)) setItems(parsed.items);
          if (parsed.fulfillment === "pickup" || parsed.fulfillment === "delivery" || parsed.fulfillment === "dine_in") {
            setFulfillment(parsed.fulfillment);
          }
          if (typeof parsed.cutleryRequested === "boolean") setCutleryRequested(parsed.cutleryRequested);
          if (typeof parsed.cookingNote === "string") setCookingNote(parsed.cookingNote);
          if (typeof parsed.tipPaise === "number" && parsed.tipPaise >= 0) setTipPaise(parsed.tipPaise);
          if (typeof parsed.deliveryAreaId === "string") setDeliveryAreaId(parsed.deliveryAreaId);
          if (typeof parsed.deliveryAreaName === "string") setDeliveryAreaName(parsed.deliveryAreaName);
          if (typeof parsed.deliveryPincode === "string") setDeliveryPincode(parsed.deliveryPincode);
          if (typeof parsed.selectedMilestoneId === "string") setSelectedMilestoneId(parsed.selectedMilestoneId);
        }
      } catch {
        // ignore storage errors
      } finally {
        if (!cancelled) setHydrated(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      const state: StoredCartState = {
        items,
        fulfillment,
        cutleryRequested,
        cookingNote,
        tipPaise,
        deliveryAreaId,
        deliveryAreaName,
        deliveryPincode,
        selectedMilestoneId,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota/private mode
    }
  }, [hydrated, items, fulfillment, cutleryRequested, cookingNote, tipPaise, deliveryAreaId, deliveryAreaName, deliveryPincode, selectedMilestoneId]);

  const setDeliveryLocation = useCallback((loc: { areaId: string; areaName: string; pincode: string }) => {
    setDeliveryAreaId(loc.areaId);
    setDeliveryAreaName(loc.areaName);
    setDeliveryPincode(loc.pincode);
  }, []);

  const openDrawer = useCallback(() => setIsOpen(true), []);
  const closeDrawer = useCallback(() => setIsOpen(false), []);

  const addItem = useCallback((item: Omit<WebCartItem, "key" | "quantity">, qty = 1) => {
    const key = makeCartItemKey(item.variantId, item.modifierOptionIds, item.notes);
    setItems((prev) => {
      const existing = prev.find((x) => x.key === key);
      if (existing) {
        return prev.map((x) => (x.key === key ? { ...x, quantity: Math.min(99, x.quantity + qty) } : x));
      }
      return [...prev, { ...item, key, quantity: Math.max(1, qty) }];
    });
  }, []);

  const updateQuantity = useCallback((key: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((x) => (x.key === key ? { ...x, quantity: x.quantity + delta } : x))
        .filter((x) => x.quantity > 0),
    );
  }, []);

  const removeItem = useCallback((key: string) => {
    setItems((prev) => prev.filter((x) => x.key !== key));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    setTipPaise(0);
    setCookingNote("");
  }, []);

  const replaceItems = useCallback((next: WebCartItem[]) => {
    setItems(next);
  }, []);

  const count = items.reduce((a, b) => a + b.quantity, 0);
  const subtotalPaise = items.reduce((a, b) => a + b.unitPricePaise * b.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        count,
        subtotalPaise,
        fulfillment,
        setFulfillment,
        cutleryRequested,
        setCutleryRequested,
        cookingNote,
        setCookingNote,
        tipPaise,
        setTipPaise,
        deliveryAreaId,
        deliveryAreaName,
        deliveryPincode,
        setDeliveryLocation,
        selectedMilestoneId,
        setSelectedMilestoneId,
        isOpen,
        openDrawer,
        closeDrawer,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
        replaceItems,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useWebCart() {
  return useContext(CartContext);
}
