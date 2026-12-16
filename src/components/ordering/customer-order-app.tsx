"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Award, CheckCircle2, Clock, ChevronRight, MapPin, Plus, RotateCcw, Search, ShieldCheck, Sparkles, Store, Tag, Truck, Type, Utensils, Contrast, X } from "lucide-react";
import type { ChannelMenu, MenuProduct } from "@/server/services/menu";
import { evaluateMilestones, resolveDeliveryArea, type WebsiteConfig } from "@/lib/website-config";
import { calculateOrder } from "@/lib/order-calc";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import { ProductDialog, type CartLine } from "@/components/pos/product-dialog";
import { UpiQrCard, type DirectUpiDetails } from "@/components/pos/upi-qr-card";
import { ProductCard } from "@/components/ui/product-card";
import { CartRow } from "@/components/ui/cart-row";
import { EmptyState } from "@/components/ui/empty-state";
import { IngredientMascot, ConfettiBurst } from "@/components/kiosk/mascots";
import { KioskWelcomeScene } from "@/components/kiosk/welcome-scene";
import { KioskMenu } from "@/components/kiosk/kiosk-menu";
import { KioskChef, type ChefHandle } from "@/components/kiosk/chef";
import { useWebCart, type FulfillmentMode } from "@/components/site/cart-context";
import { saveActiveOrder, saveCustomerSession } from "@/lib/customer-session";

export type PlaceOrderResult =
  | { ok: true; data: { orderNumber: string; publicToken: string; status: string; totalPaise: number } }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export type PlaceOrderInput = {
  idempotencyKey: string;
  items: { variantId: string; quantity: number; modifierOptionIds: string[]; notes?: string }[];
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  customerBirthday?: string;
  marketingConsent: boolean;
  notes?: string;
  couponCode?: string;
  loyaltyPointsToRedeem?: number;
  referralCode?: string;
  fulfillment?: "pickup" | "delivery" | "dine_in";
  deliveryAddress?: string;
  deliveryLandmark?: string;
  deliveryPincode?: string;
  deliveryAreaId?: string;
  selectedMilestoneId?: string;
  paymentMethod?: "online" | "counter";
  leaveAtDoor?: boolean;
  substitutionPreference?: "call_me" | "swap_similar" | "remove";
  mapsLocationUrl?: string;
  paymentScreenshotUrl?: string;
  tipPaise?: number;
  scheduledFor?: string;
  cutleryRequested?: boolean;
};

export type CustomerLoyaltySummary = {
  firstName: string;
  pointsBalance: number;
  pointsValuePaise: number;
  loyaltyEnabled: boolean;
  referralCode: string | null;
};

export type CouponPreviewResult =
  | { ok: true; code: string; name: string; discountPaise: number }
  | { ok: false; error: string };

type Mode = "kiosk" | "qr";
type Step = "welcome" | "menu" | "review" | "done";

/**
 * Customer self-ordering for both the kiosk (touch screen, idle reset) and QR (customer's phone).
 * Prices shown are a preview; the server re-prices every order.
 *
 * Animation system:
 * - Welcome screen: staggered reveal + floating decorative elements
 * - Menu: staggered product card reveals on category change
 * - Cart: slide-up drawer with pop confirmation on add
 * - Confirmation: burst success animation + order number reveal
 * - All animations respect prefers-reduced-motion
 */
export function CustomerOrderApp({
  mode,
  menu,
  businessName,
  welcomeMessage,
  pickupInstructions,
  idleTimeoutSeconds = 90,
  payAtCounterOnly,
  sendsToKitchenBeforePayment,
  directUpi,
  placeOrder,
  onDone,
  showCouponBox = false,
  showComboUpsells = true,
  showLoyaltyRedemption = false,
  onPreviewCoupon,
  onLookupCustomer,
  onValidateReferral,
  dealNudgeThresholdPaise = 0,
  dealNudgeText,
  comboUpsellTitle = "Complete Your Meal",
  comboUpsellSubtitle = "Add a chilled drink or side in 1 tap.",
  initialReferralCode = "",
  initialCart,
  initialCategoryId,
  initialSearch = "",
  initialStep,
  initialProductId,
  collectFullCustomerDetails = false,
  checkoutConfig,
  embeddedInSite = false,
  razorpayEnabled = false,
  onRazorpayPay,
}: {
  mode: Mode;
  menu: ChannelMenu;
  businessName: string;
  welcomeMessage?: string | null;
  pickupInstructions?: string | null;
  idleTimeoutSeconds?: number;
  payAtCounterOnly: boolean;
  sendsToKitchenBeforePayment: boolean;
  directUpi?: DirectUpiDetails | null;
  placeOrder: (input: PlaceOrderInput) => Promise<PlaceOrderResult>;
  onDone?: (token: string) => void;
  showCouponBox?: boolean;
  showComboUpsells?: boolean;
  showLoyaltyRedemption?: boolean;
  onPreviewCoupon?: (code: string, subtotalPaise: number, phone?: string) => Promise<CouponPreviewResult>;
  onLookupCustomer?: (phone: string) => Promise<CustomerLoyaltySummary | null>;
  onValidateReferral?: (code: string, phone?: string) => Promise<{ valid: true; referrerName: string; bonusPoints: number } | { valid: false; error: string }>;
  dealNudgeThresholdPaise?: number;
  dealNudgeText?: string;
  comboUpsellTitle?: string;
  comboUpsellSubtitle?: string;
  initialReferralCode?: string;
  initialCart?: CartLine[];
  initialCategoryId?: string;
  initialSearch?: string;
  initialStep?: Step;
  initialProductId?: string;
  collectFullCustomerDetails?: boolean;
  checkoutConfig?: WebsiteConfig["checkout"];
  embeddedInSite?: boolean;
  razorpayEnabled?: boolean;
  onRazorpayPay?: (publicToken: string) => Promise<void>;
}) {
  const webCart = useWebCart();
  const [step, setStep] = useState<Step>(initialStep ?? (mode === "kiosk" ? "welcome" : "menu"));
  const [localCart, setLocalCart] = useState<CartLine[]>(initialCart ?? []);
  const productMetaMap = useMemo(() => {
    const map = new Map<string, { rates: MenuProduct["taxRates"]; imageUrl: string | null }>();
    for (const c of menu.categories) {
      for (const p of c.products) {
        map.set(p.id, { rates: p.taxRates, imageUrl: p.imageUrl });
      }
    }
    return map;
  }, [menu.categories]);

  const cart: CartLine[] = useMemo(() => {
    if (embeddedInSite && webCart) {
      return webCart.items.map((it) => ({
        key: it.key,
        productId: it.productId,
        variantId: it.variantId,
        name: it.name,
        variantName: it.variantName || null,
        unitPricePaise: it.unitPricePaise,
        quantity: it.quantity,
        modifierOptionIds: it.modifierOptionIds,
        modifierNames: it.modifierNames,
        notes: it.notes,
        rates: productMetaMap.get(it.productId)?.rates ?? [],
      }));
    }
    return localCart;
  }, [embeddedInSite, webCart, localCart, productMetaMap]);

  const [savedAddr] = useState<{ address: string; landmark: string; pincode: string; name: string; phone: string }>(() => {
    if (!embeddedInSite || typeof window === "undefined") return { address: "", landmark: "", pincode: "", name: "", phone: "" };
    try {
      const raw = window.localStorage.getItem("af_delivery_addr_v1");
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<{ address: string; landmark: string; pincode: string; name: string; phone: string }>;
        return {
          address: parsed.address ?? "",
          landmark: parsed.landmark ?? "",
          pincode: parsed.pincode ?? "",
          name: parsed.name ?? "",
          phone: parsed.phone ?? "",
        };
      }
    } catch {
      // ignore
    }
    return { address: "", landmark: "", pincode: "", name: "", phone: "" };
  });
  // Keys currently playing the exit animation before unmount.
  const [removingKeys, setRemovingKeys] = useState<Set<string>>(new Set());
  const [categoryId, setCategoryId] = useState(
    initialCategoryId && menu.categories.some((c) => c.id === initialCategoryId)
      ? initialCategoryId
      : menu.categories[0]?.id ?? "",
  );
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [selected, setSelected] = useState<MenuProduct | null>(() => {
    if (!initialProductId) return null;
    for (const c of menu.categories) {
      const found = c.products.find((p) => p.id === initialProductId);
      if (found) return found;
    }
    return null;
  });
  const [name, setName] = useState(savedAddr.name);
  const [phone, setPhone] = useState(savedAddr.phone);
  const [email, setEmail] = useState("");
  const [birthday, setBirthday] = useState("");
  const [fulfillment, setFulfillment] = useState<FulfillmentMode>(
    webCart?.fulfillment ?? checkoutConfig?.defaultFulfillment ?? "pickup",
  );
  const [deliveryAddress, setDeliveryAddress] = useState(savedAddr.address);
  const [deliveryLandmark, setDeliveryLandmark] = useState(savedAddr.landmark);
  const [deliveryPincode, setDeliveryPincode] = useState(webCart?.deliveryPincode || savedAddr.pincode);
  const [leaveAtDoor, setLeaveAtDoor] = useState(false);
  const [substitutionPref, setSubstitutionPref] = useState<"call_me" | "swap_similar" | "remove">("call_me");
  const [mapsLocationUrl, setMapsLocationUrl] = useState("");
  const [scheduleMode, setScheduleMode] = useState<"asap" | "later">("asap");
  const [scheduledFor, setScheduledFor] = useState("");
  const [cutleryRequested, setCutleryRequested] = useState(webCart?.cutleryRequested ?? false);
  const [tipPaise, setTipPaise] = useState(webCart?.tipPaise ?? 0);

  const hasOnlinePay = razorpayEnabled || Boolean(directUpi);
  const allowCounterPay = checkoutConfig
    ? fulfillment === "delivery"
      ? checkoutConfig.allowCashOnDelivery
      : checkoutConfig.allowPayAtCounter
    : true;
  const requirePhone = checkoutConfig ? checkoutConfig.requirePhone : collectFullCustomerDetails;
  const showEmail = checkoutConfig ? checkoutConfig.collectEmail : collectFullCustomerDetails;
  const showBirthday = checkoutConfig ? checkoutConfig.collectBirthday : collectFullCustomerDetails;
  const showNotes = checkoutConfig ? checkoutConfig.allowNotes : true;
  const showReferral = checkoutConfig ? checkoutConfig.allowReferralCode : true;

  const [paymentChoice, setPaymentChoice] = useState<"online" | "counter">(
    hasOnlinePay && (!allowCounterPay || checkoutConfig?.defaultPaymentMethod !== "counter")
      ? "online"
      : "counter",
  );
  const [consent, setConsent] = useState(collectFullCustomerDetails);
  const [notes, setNotes] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; name: string; discountPaise: number } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  const [referralCode, setReferralCode] = useState(initialReferralCode);
  const [referralStatus, setReferralStatus] = useState<string | null>(null);
  const [referralError, setReferralError] = useState<string | null>(null);
  const [checkingReferral, setCheckingReferral] = useState(false);
  const [loyaltyInfo, setLoyaltyInfo] = useState<CustomerLoyaltySummary | null>(null);
  const [redeemPoints, setRedeemPoints] = useState(false);
  const [lookingUpLoyalty, setLookingUpLoyalty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ orderNumber: string; totalPaise: number; status: string; token: string } | null>(null);
  const [large, setLarge] = useState(false);
  const [contrast, setContrast] = useState(false);
  const [orderKey, setOrderKey] = useState(() => crypto.randomUUID());
  // Brief add-to-cart confirmation burst on the touched product card.
  const [burstProductId, setBurstProductId] = useState<string | null>(null);
  // Screen-reader confirmation for adds (visual feedback is the card burst + cart count, not a toast).
  const [addedAnnouncement, setAddedAnnouncement] = useState("");
  const [confetti, setConfetti] = useState(false);
  const lastActivity = useRef(0);
  // Kiosk only: category chosen on the welcome screen, and the chef who reacts to adds / placed orders.
  const [kioskStartCat, setKioskStartCat] = useState<string | null>(null);
  const chefRef = useRef<ChefHandle>(null);
  const doneChefRef = useRef<ChefHandle>(null);
  const fmt = useCallback((p: number) => formatMoney(p, menu.currency, menu.locale), [menu.currency, menu.locale]);
  const category = menu.categories.find((c) => c.id === categoryId) ?? menu.categories[0];

  const displayedProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return category?.products ?? [];
    return menu.categories.flatMap((c) =>
      c.products.filter(
        (p) =>
          p.displayName.toLowerCase().includes(q) ||
          (p.description ?? "").toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q),
      ),
    );
  }, [category, menu.categories, searchQuery]);

  const reset = useCallback(() => {
    setLocalCart([]);
    webCart?.clearCart();
    setRemovingKeys(new Set());
    setName("");
    setPhone("");
    setEmail("");
    setBirthday("");
    setConsent(collectFullCustomerDetails);
    setNotes("");
    setCouponInput("");
    setAppliedCoupon(null);
    setCouponError(null);
    setLoyaltyInfo(null);
    setRedeemPoints(false);
    setError(null);
    setResult(null);
    setSelected(null);
    setOrderKey(crypto.randomUUID());
    setBurstProductId(null);
    setKioskStartCat(null);
    setStep(mode === "kiosk" ? "welcome" : "menu");
  }, [mode]);

  // Kiosk: clear the previous customer's cart after inactivity or after the confirmation screen.
  useEffect(() => {
    if (mode !== "kiosk") return;
    lastActivity.current = Date.now();
    const touch = () => (lastActivity.current = Date.now());
    window.addEventListener("pointerdown", touch);
    window.addEventListener("keydown", touch);
    const t = setInterval(() => {
      const idle = (Date.now() - lastActivity.current) / 1000;
      if (step === "done" && idle > 20) reset();
      else if (step !== "welcome" && step !== "done" && idle > idleTimeoutSeconds) reset();
    }, 2000);
    return () => {
      clearInterval(t);
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
    };
  }, [mode, step, idleTimeoutSeconds, reset]);

  useEffect(() => {
    if (step !== "done" || mode !== "kiosk") return;
    const t = setTimeout(() => doneChefRef.current?.cheer(), 700);
    return () => clearTimeout(t);
  }, [step, mode]);

  const loyaltyDiscountPaise = redeemPoints && loyaltyInfo?.loyaltyEnabled ? loyaltyInfo.pointsValuePaise : 0;
  const orderDiscountPaise = (appliedCoupon?.discountPaise ?? 0) + loyaltyDiscountPaise;

  const rawSubtotalPaise = cart.reduce((a, l) => a + l.unitPricePaise * l.quantity, 0);
  const msEval =
    embeddedInSite && checkoutConfig?.milestones?.length
      ? evaluateMilestones(
          rawSubtotalPaise,
          checkoutConfig.milestones,
          checkoutConfig.milestoneRewardRule ?? "stack_all",
          webCart?.selectedMilestoneId,
        )
      : { unlocked: [], applied: [], freeDelivery: false, discountPaise: 0, freeGifts: [], freeGiftProductIds: [] };

  const menuProductsById = useMemo(() => {
    const map = new Map<string, MenuProduct>();
    for (const c of menu.categories) {
      for (const p of c.products) map.set(p.id, p);
    }
    return map;
  }, [menu.categories]);

  const freeGiftItems = msEval.freeGiftProductIds
    .map((id) => menuProductsById.get(id))
    .filter((p): p is MenuProduct => Boolean(p))
    .map((p) => ({
      id: p.id,
      name: p.displayName,
      imageUrl: p.imageUrl,
      originalPricePaise: p.variants[0]?.pricePaise ?? 0,
    }));
  const freeGiftSavingsPaise = freeGiftItems.reduce((sum, g) => sum + Math.max(0, g.originalPricePaise), 0);

  const areaResolved =
    embeddedInSite && checkoutConfig
      ? resolveDeliveryArea(checkoutConfig, { areaId: webCart?.deliveryAreaId, pincode: deliveryPincode })
      : { area: null, feePaise: 0, freeAbovePaise: 0, serviceable: true };

  const deliveryFeePaise =
    embeddedInSite && fulfillment === "delivery" && checkoutConfig
      ? msEval.freeDelivery || (areaResolved.freeAbovePaise > 0 && rawSubtotalPaise >= areaResolved.freeAbovePaise)
        ? 0
        : areaResolved.feePaise
      : 0;

  const codFeePaise =
    embeddedInSite && fulfillment === "delivery" && paymentChoice === "counter" && checkoutConfig
      ? checkoutConfig.codFeePaise
      : 0;
  const activeTipPaise = embeddedInSite && checkoutConfig?.enableTipping ? tipPaise : 0;

  const msDiscountPaise = msEval.discountPaise;
  const totals = useMemo(
    () =>
      cart.length
        ? calculateOrder({
            lines: cart.map((l) => ({ key: l.key, quantity: l.quantity, unitPricePaise: l.unitPricePaise, rates: l.rates })),
            charges: [
              ...(menu.channel.packagingChargePaise
                ? [{ key: "pk", name: "Packaging", amountPaise: menu.channel.packagingChargePaise, rates: menu.chargeTaxRates }]
                : []),
              ...(deliveryFeePaise > 0
                ? [{ key: "del", name: "Home Delivery", amountPaise: deliveryFeePaise, rates: [] }]
                : []),
              ...(codFeePaise > 0 ? [{ key: "cod", name: "COD Fee", amountPaise: codFeePaise, rates: [] }] : []),
              ...(activeTipPaise > 0 ? [{ key: "tip", name: "Kitchen Tip", amountPaise: activeTipPaise, rates: [] }] : []),
            ],
            orderDiscountPaise: orderDiscountPaise + msDiscountPaise,
            pricesIncludeTax: menu.pricesIncludeTax,
            roundToRupee: menu.roundToRupee,
          })
        : null,
    [cart, menu, orderDiscountPaise, msDiscountPaise, deliveryFeePaise, codFeePaise, activeTipPaise],
  );

  const upsellSuggestions = useMemo(() => {
    if (!showComboUpsells) return [];
    const inCartProductIds = new Set(cart.map((c) => c.productId));
    const candidates: MenuProduct[] = [];
    for (const cat of menu.categories) {
      for (const p of cat.products) {
        if (!p.available || inCartProductIds.has(p.id)) continue;
        if (p.variants.length === 1 && p.modifierGroups.every((g) => g.minSelect === 0)) {
          const isAddon = /drink|side|fries|egg|salad|shake|beverage|cooler/i.test(cat.name) || /drink|fries|cola|water|shake|egg/i.test(p.displayName);
          if (isAddon) candidates.push(p);
        }
      }
    }
    if (candidates.length < 3) {
      for (const cat of menu.categories) {
        for (const p of cat.products) {
          if (!p.available || inCartProductIds.has(p.id) || candidates.some((c) => c.id === p.id)) continue;
          if (p.variants.length === 1 && p.modifierGroups.every((g) => g.minSelect === 0)) candidates.push(p);
          if (candidates.length >= 3) break;
        }
        if (candidates.length >= 3) break;
      }
    }
    return candidates.slice(0, 3);
  }, [cart, menu.categories, showComboUpsells]);
  const count = cart.reduce((a, l) => a + l.quantity, 0);

  const addLine = (line: Omit<CartLine, "key">) => {
    if (embeddedInSite && webCart) {
      webCart.addItem(
        {
          productId: line.productId,
          variantId: line.variantId,
          name: line.name,
          variantName: line.variantName ?? "",
          unitPricePaise: line.unitPricePaise,
          imageUrl: productMetaMap.get(line.productId)?.imageUrl ?? null,
          modifierOptionIds: line.modifierOptionIds,
          modifierNames: line.modifierNames,
          notes: line.notes,
        },
        line.quantity,
      );
    } else {
      setLocalCart((prev) => {
        const same = prev.find((l) => l.variantId === line.variantId && l.modifierOptionIds.join() === line.modifierOptionIds.join() && (l.notes ?? "") === (line.notes ?? ""));
        if (same) return prev.map((l) => (l === same ? { ...l, quantity: Math.min(20, l.quantity + line.quantity) } : l));
        return [...prev, { ...line, key: crypto.randomUUID() }];
      });
    }
    setBurstProductId(line.productId);
    setTimeout(() => setBurstProductId(null), 600);
    chefRef.current?.cheer(line.quantity > 1 ? `${line.quantity}× yum!` : "Yum!");
    setAddedAnnouncement(`${line.quantity}× ${line.name} added`);
  };

  const tap = (p: MenuProduct) => {
    if (!p.available) return;
    if (p.variants.every((v) => v.pricePaise <= 0)) return;
    if (p.variants.length === 1 && p.modifierGroups.length === 0) {
      const v = p.variants[0];
      if (v.pricePaise <= 0) return;
      addLine({ productId: p.id, variantId: v.id, name: p.displayName, variantName: null, unitPricePaise: v.pricePaise, modifierOptionIds: [], modifierNames: [], quantity: 1, rates: p.taxRates });
    } else setSelected(p);
  };

  const removeItem = (key: string) => {
    setRemovingKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    setTimeout(() => {
      if (embeddedInSite && webCart) webCart.removeItem(key);
      else setLocalCart((prev) => prev.filter((l) => l.key !== key));
      setRemovingKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }, 160);
  };

  const changeQty = (key: string, delta: number) => {
    if (embeddedInSite && webCart) {
      webCart.updateQuantity(key, delta);
    } else {
      setLocalCart((prev) =>
        prev.map((l) => (l.key === key ? { ...l, quantity: Math.min(20, Math.max(1, l.quantity + delta)) } : l)),
      );
    }
  };

  const submit = async () => {
    if (!totals || totals.subtotalPaise <= 0) {
      return setError("Your cart total must be greater than ₹0 before discounts.");
    }
    if (!name.trim()) return setError("Please enter a name so we can call you when it's ready.");
    if ((requirePhone || fulfillment === "delivery") && phone.trim().replace(/[^\d]/g, "").length < 7) {
      return setError("Please enter your mobile number so we can confirm your order.");
    }
    if (embeddedInSite && fulfillment === "delivery") {
      if (deliveryAddress.trim().length < 5) {
        return setError("Please enter your complete delivery address.");
      }
      if (checkoutConfig?.minDeliveryOrderPaise && totals.subtotalPaise < checkoutConfig.minDeliveryOrderPaise) {
        return setError(`Minimum order for home delivery is ${fmt(checkoutConfig.minDeliveryOrderPaise)}.`);
      }
    }
    if (embeddedInSite && scheduleMode === "later" && !scheduledFor) {
      return setError("Please select a preferred date & time for your scheduled order.");
    }

    setSubmitting(true);
    setError(null);
    try {
      if (embeddedInSite) {
        try {
          window.localStorage.setItem(
            "af_delivery_addr_v1",
            JSON.stringify({
              address: deliveryAddress,
              landmark: deliveryLandmark,
              pincode: deliveryPincode,
              name,
              phone,
            }),
          );
        } catch {
          // ignore
        }
      }
      const res = await placeOrder({
        idempotencyKey: orderKey,
        items: cart.map((l) => ({ variantId: l.variantId, quantity: l.quantity, modifierOptionIds: l.modifierOptionIds, notes: l.notes })),
        customerName: name.trim(),
        customerPhone: phone.trim() || undefined,
        customerEmail: email.trim() || undefined,
        customerBirthday: birthday.trim() || undefined,
        marketingConsent: consent,
        notes: notes.trim() || undefined,
        couponCode: appliedCoupon?.code || undefined,
        loyaltyPointsToRedeem: redeemPoints && loyaltyInfo ? loyaltyInfo.pointsBalance : undefined,
        referralCode: referralCode.trim() || undefined,
        ...(embeddedInSite
          ? {
              fulfillment,
              deliveryAddress: fulfillment === "delivery" ? deliveryAddress.trim() : undefined,
              deliveryLandmark: fulfillment === "delivery" ? deliveryLandmark.trim() || undefined : undefined,
              deliveryPincode: fulfillment === "delivery" ? deliveryPincode.trim() || undefined : undefined,
              deliveryAreaId: fulfillment === "delivery" ? webCart?.deliveryAreaId || undefined : undefined,
              selectedMilestoneId: webCart?.selectedMilestoneId || undefined,
              paymentMethod: paymentChoice,
              leaveAtDoor: fulfillment === "delivery" ? leaveAtDoor : false,
              substitutionPreference: checkoutConfig?.substitutionPreferenceEnabled ? substitutionPref : undefined,
              mapsLocationUrl: fulfillment === "delivery" ? mapsLocationUrl.trim() || undefined : undefined,
              tipPaise: activeTipPaise,
              scheduledFor: scheduleMode === "later" && scheduledFor ? new Date(scheduledFor).toISOString() : undefined,
              cutleryRequested,
            }
          : {}),
      });
      if (res.ok) {
        if (embeddedInSite) {
          saveCustomerSession({ name: name.trim(), phone: phone.trim() });
          saveActiveOrder({
            publicToken: res.data.publicToken,
            orderNumber: res.data.orderNumber,
            totalPaise: res.data.totalPaise,
          });
        }
        if (paymentChoice === "online" && razorpayEnabled && onRazorpayPay && res.data.totalPaise > 0) {
          await onRazorpayPay(res.data.publicToken);
        }
        webCart?.clearCart();
        setResult({ orderNumber: res.data.orderNumber, totalPaise: res.data.totalPaise, status: res.data.status, token: res.data.publicToken });
        setConfetti(true);
        setStep("done");
        lastActivity.current = Date.now();
        onDone?.(res.data.publicToken);
      } else setError(res.error);
    } catch {
      setError("We couldn't reach the server. Please try again, or order at the counter.");
    } finally {
      setSubmitting(false);
    }
  };

  const big = mode === "kiosk" || large;

  return (
    <div
      className={cn(
        "flex flex-col selection:bg-brand-100",
        embeddedInSite ? "min-h-[65dvh] bg-transparent" : "min-h-dvh bg-canvas",
        big && "text-lg",
        contrast && "bg-white contrast-125",
      )}
    >
      <span className="sr-only" role="status" aria-live="polite">{addedAnnouncement}</span>
      {/* Header (hidden when embedded inside SiteShell unless in review step) */}
      {!embeddedInSite || step === "review" ? (
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-brand-900/30 bg-gradient-to-r from-brand-950 via-brand-900 to-brand-950 px-4 py-3 text-white shadow-lg ft-slide-down">
        <div className="flex items-center gap-3">
          {step === "review" ? (
            <button
              onClick={() => setStep("menu")}
              aria-label="Back to menu"
              className="flex size-10 items-center justify-center rounded-xl bg-white/10 text-white ft-press transition hover:bg-white/20"
            >
              <ArrowLeft className="size-5" />
            </button>
          ) : (
            <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30 ft-press ft-float">
              <Utensils className="size-5" />
            </div>
          )}
          <div>
            <p className="min-w-0 font-bold tracking-tight text-white font-[family-name:var(--font-display)]">{businessName}</p>
            <p className="text-xs font-medium text-emerald-300/80">
              {mode === "kiosk" ? "Self-Service Ordering Kiosk" : "Direct Mobile Order"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setLarge((v) => !v)}
            aria-pressed={large}
            aria-label="Toggle large text accessibility"
            title="Larger text"
            className={cn("flex size-10 items-center justify-center rounded-xl ft-press transition hover:bg-white/10", large ? "bg-white/25 text-white" : "text-brand-200")}
          >
            <Type className="size-5" />
          </button>
          <button
            onClick={() => setContrast((v) => !v)}
            aria-pressed={contrast}
            aria-label="Toggle high contrast accessibility"
            title="High contrast"
            className={cn("flex size-10 items-center justify-center rounded-xl ft-press transition hover:bg-white/10", contrast ? "bg-white/25 text-white" : "text-brand-200")}
          >
            <Contrast className="size-5" />
          </button>
          {mode === "kiosk" && step !== "welcome" ? (
            <button
              onClick={reset}
              className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white ft-press transition hover:bg-white/20"
            >
              <RotateCcw className="size-3.5" />
              start over
            </button>
          ) : null}
        </div>
      </header>
      ) : null}

      {/* STEP 1: Welcome (kiosk) */}
      {step === "welcome" ? (
        <KioskWelcomeScene
          businessName={businessName}
          welcomeMessage={welcomeMessage}
          pickupInstructions={pickupInstructions}
          onStartOrder={(targetCategoryId) => {
            if (targetCategoryId) {
              setCategoryId(targetCategoryId);
              setKioskStartCat(targetCategoryId);
            }
            setStep("menu");
          }}
          mode={mode}
          menu={menu}
        />
      ) : null}

      {/* STEP 2: Menu */}
      {step === "menu" && mode === "kiosk" && menu.categories.length > 0 ? (
        <KioskMenu
          menu={menu}
          cart={cart}
          removingKeys={removingKeys}
          totalPaise={totals?.totalPaise ?? null}
          fmt={fmt}
          startCategoryId={kioskStartCat}
          chefRef={chefRef}
          addLine={addLine}
          customize={setSelected}
          changeQty={changeQty}
          removeItem={removeItem}
          onReview={() => setStep("review")}
        />
      ) : null}

      {step === "menu" && !(mode === "kiosk" && menu.categories.length > 0) ? (
        <>
          {menu.categories.length === 0 ? (
            <div className="flex-1 px-6 pt-12">
              <EmptyState
                icon={<Utensils className="size-12 opacity-40" />}
                title="Kitchen currently resting"
                description="Ordering is not available right now. Please order at the counter."
              />
            </div>
          ) : (
            <>
              <div className="mx-auto w-full max-w-6xl px-4 pt-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search dishes, bowls, chicken, drinks..."
                    className="h-11 w-full rounded-2xl border border-line bg-surface pr-10 pl-10 text-sm font-medium text-ink shadow-2xs focus:border-brand-500 focus:outline-none"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-muted hover:text-ink"
                    >
                      <X className="size-4" />
                    </button>
                  ) : null}
                </div>
              </div>

              <nav aria-label="Categories" className="mx-auto flex w-full max-w-6xl gap-2 overflow-x-auto px-4 py-3">
                {menu.categories.map((c) => {
                  const isActive = category?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      onClick={() => setCategoryId(c.id)}
                      aria-pressed={isActive}
                      className={cn(
                        "flex shrink-0 items-center gap-2 rounded-full px-4 font-bold ft-press transition-all active:scale-95",
                        big ? "h-14 text-lg" : "h-10 text-xs sm:text-sm",
                        isActive
                          ? "bg-brand-700 text-white shadow-sm"
                          : "border border-line bg-surface text-ink hover:bg-brand-50",
                      )}
                      style={embeddedInSite && isActive ? { backgroundColor: "var(--site-primary)" } : undefined}
                    >
                      {c.name}
                      <span className={cn("flex size-5 items-center justify-center rounded-full text-[11px] font-bold", isActive ? "bg-white/20 text-white" : "bg-canvas text-muted border border-line")}>
                        {c.products.length}
                      </span>
                    </button>
                  );
                })}
              </nav>

              <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-2 pb-44">
                {/* Decorative ingredient mascots above menu grid */}
                {mode === "kiosk" && (
                  <div className="mb-3 flex justify-center gap-2 ft-reveal">
                    <IngredientMascot type="tomato" size="sm" className="ingredient-float" style={{ animationDelay: "0ms" }} />
                    <IngredientMascot type="broccoli" size="sm" className="ingredient-wiggle" style={{ animationDelay: "400ms" }} />
                    <IngredientMascot type="cheese" size="sm" className="ingredient-float" style={{ animationDelay: "800ms" }} />
                    <IngredientMascot type="bun" size="sm" className="ingredient-wiggle" style={{ animationDelay: "1.2s" }} />
                  </div>
                )}
                <ul className={cn("grid gap-4", mode === "kiosk" ? "grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4")}>
                  {displayedProducts.map((p, index) => {
                    const price = Math.min(...p.variants.map((v) => v.pricePaise));
                    const hasOptions = p.variants.length > 1 || p.modifierGroups.length > 0;
                    const isBurst = burstProductId === p.id;
                    // Staggered reveal: delay increases with index + category version bump
                    const staggerMs = index * 60;
                    return (
                      <li key={p.id} className={cn(isBurst && "ft-confirm-burst", "ft-kiosk-card-appear")} style={{ animationDelay: `${staggerMs}ms` }}>
                        <ProductCard
                          product={p}
                          size={mode === "kiosk" ? "large" : "comfortable"}
                          hasOptions={hasOptions}
                          pricePaise={price}
                          currency={menu.currency}
                          locale={menu.locale}
                          onAdd={tap}
                          className={cn(isBurst && "ring-2 ring-brand-500/40")}
                          staggerDelayMs={staggerMs}
                        />
                      </li>
                    );
                  })}
                </ul>

                {category?.products.some((p) => !p.available) && (
                  <p className="mt-6 text-center text-xs text-muted">
                    Some items are currently unavailable. Look for the “Sold out” badge.
                  </p>
                )}
              </main>

              {/* Floating cart review bar */}
              {count > 0 ? (
                <div className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-surface/95 p-3 sm:p-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] shadow-2xl backdrop-blur-md ft-drawer-slide">
                  <div className="mx-auto max-w-3xl">
                    <button
                      onClick={() => {
                        if (embeddedInSite && webCart) webCart.openDrawer();
                        else setStep("review");
                      }}
                      className={cn(
                        "flex w-full items-center justify-between rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-900 px-4 sm:px-6 font-bold text-white shadow-xl ft-press transition-all hover:opacity-95 active:scale-98",
                        big ? "h-16 sm:h-20 text-lg sm:text-xl" : "h-14 text-sm sm:text-base",
                      )}
                    >
                      <span className="flex items-center gap-2 sm:gap-2.5">
                        <span className="flex size-8 sm:size-9 items-center justify-center rounded-xl bg-white/20 text-xs sm:text-sm font-extrabold">{count}</span>
                        <span>Review Order</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="font-extrabold text-emerald-300 tabular">{totals ? fmt(totals.totalPaise) : ""}</span>
                        <ChevronRight className="size-5" />
                      </span>
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </>
      ) : null}

      {/* STEP 3: Review */}
      {step === "review" && totals ? (
        <main className="mx-auto w-full max-w-2xl flex-1 px-3.5 sm:px-4 py-5 sm:py-6 pb-40 ft-fade-in">
          <div className="mb-6 flex items-center justify-between border-b border-line pb-4 text-xs font-semibold text-muted">
            <span className="flex items-center gap-1.5 text-emerald-700">
              <CheckCircle2 className="size-4" /> 1. Menu Selected
            </span>
            <span className="h-0.5 w-8 bg-emerald-600" />
            <span className="flex items-center gap-1.5 text-brand-900 font-bold">
              <span className="flex size-4 items-center justify-center rounded-full bg-brand-900 text-[10px] text-white">2</span>
              2. Review & Details
            </span>
            <span className="h-0.5 w-8 bg-line" />
            <span className="flex items-center gap-1.5 text-muted">
              <span className="flex size-4 items-center justify-center rounded-full bg-line text-[10px] text-muted">3</span>
              3. Confirmation
            </span>
          </div>

          <h1 className="mb-4 text-2xl font-extrabold tracking-tight text-ink font-[family-name:var(--font-display)]">Review Your Order</h1>

          {/* Deal Nudge Banner */}
          {dealNudgeThresholdPaise > 0 && totals.subtotalPaise < dealNudgeThresholdPaise && dealNudgeText ? (
            <div className="mb-4 rounded-xl border border-amber-300/70 bg-amber-50 p-3.5 text-xs text-amber-950">
              <div className="flex items-center justify-between font-bold">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="size-3.5 text-amber-600" />
                  Add {fmt(dealNudgeThresholdPaise - totals.subtotalPaise)} more
                </span>
                <span>{Math.min(100, Math.round((totals.subtotalPaise / dealNudgeThresholdPaise) * 100))}%</span>
              </div>
              <p className="mt-1 text-amber-800">{dealNudgeText}</p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-amber-200">
                <div
                  className="h-full rounded-full bg-amber-500 transition-all"
                  style={{ width: `${Math.min(100, Math.round((totals.subtotalPaise / dealNudgeThresholdPaise) * 100))}%` }}
                />
              </div>
            </div>
          ) : null}

          {/* Cart items */}
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface shadow-sm">
            {cart.map((l) => (
              <CartRow
                key={l.key}
                item={{ key: l.key, name: l.name, variantName: l.variantName, modifierNames: l.modifierNames, notes: l.notes, unitPricePaise: l.unitPricePaise, quantity: l.quantity }}
                currency={menu.currency}
                locale={menu.locale}
                removing={removingKeys.has(l.key)}
                onQuantityChange={(key, delta) => changeQty(key, delta)}
                onRemove={removeItem}
              />
            ))}
            {cart.length === 0 && (
              <li className="px-4 py-6 text-center text-sm text-muted">Your cart is empty.</li>
            )}
            {freeGiftItems.map((gift) => (
              <li key={`gift-${gift.id}`} className="flex items-center justify-between gap-3 bg-emerald-50/70 px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  {gift.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={gift.imageUrl} alt={gift.name} className="size-11 shrink-0 rounded-lg object-cover ring-1 ring-emerald-300" />
                  ) : null}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-bold text-ink">{gift.name}</span>
                      <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                        FREE GIFT
                      </span>
                    </div>
                    <p className="text-xs text-emerald-700">Unlocked Milestone Reward · Qty 1</p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  {gift.originalPricePaise > 0 ? (
                    <span className="mr-1.5 text-xs text-muted line-through">{fmt(gift.originalPricePaise)}</span>
                  ) : null}
                  <span className="text-sm font-extrabold text-emerald-700">{fmt(0)}</span>
                </div>
              </li>
            ))}
          </ul>

          {/* 1-Tap Combo Upsells */}
          {upsellSuggestions.length > 0 ? (
            <div className="mt-5 rounded-xl border border-brand-200 bg-brand-50/50 p-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-brand-800">{comboUpsellTitle}</p>
              <p className="text-xs text-muted">{comboUpsellSubtitle}</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {upsellSuggestions.map((u) => {
                  const v = u.variants[0];
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() =>
                        addLine({
                          productId: u.id,
                          variantId: v.id,
                          name: u.displayName,
                          variantName: null,
                          unitPricePaise: v.pricePaise,
                          modifierOptionIds: [],
                          modifierNames: [],
                          quantity: 1,
                          rates: u.taxRates,
                        })
                      }
                      className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2.5 text-left text-xs shadow-2xs transition hover:border-brand-400 hover:bg-brand-50 ft-press"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-ink">{u.displayName}</p>
                        <p className="font-semibold text-brand-700">{fmt(v.pricePaise)}</p>
                      </div>
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-700 text-white">
                        <Plus className="size-4" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Promo Code & Loyalty Points */}
          {(showCouponBox && onPreviewCoupon) || (showLoyaltyRedemption && onLookupCustomer) ? (
            <div className="mt-5 space-y-3 rounded-xl border border-line bg-surface p-4 shadow-sm">
              {showCouponBox && onPreviewCoupon ? (
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
                    <Tag className="size-3.5 text-brand-700" /> Promo Code
                  </p>
                  {appliedCoupon ? (
                    <div className="flex items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs">
                      <div>
                        <span className="font-mono font-bold text-emerald-900">{appliedCoupon.code}</span>
                        <span className="ml-2 text-emerald-700">({appliedCoupon.name} · -{fmt(appliedCoupon.discountPaise)})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedCoupon(null);
                          setCouponInput("");
                        }}
                        className="text-emerald-800 hover:text-red-600"
                        aria-label="Remove coupon"
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <input
                        value={couponInput}
                        onChange={(e) => {
                          setCouponInput(e.target.value.toUpperCase());
                          setCouponError(null);
                        }}
                        placeholder="Enter promo code"
                        className="h-10 flex-1 rounded-xl border border-line bg-white px-3 text-sm font-mono uppercase focus:border-brand-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={!couponInput.trim() || checkingCoupon}
                        onClick={async () => {
                          setCheckingCoupon(true);
                          setCouponError(null);
                          try {
                            const r = await onPreviewCoupon(couponInput.trim(), totals.subtotalPaise, phone.trim() || undefined);
                            if (r.ok) setAppliedCoupon({ code: r.code, name: r.name, discountPaise: r.discountPaise });
                            else setCouponError(r.error);
                          } finally {
                            setCheckingCoupon(false);
                          }
                        }}
                        className="h-10 rounded-xl bg-brand-800 px-4 text-xs font-bold text-white hover:bg-brand-900 disabled:opacity-40"
                      >
                        {checkingCoupon ? "Checking…" : "Apply"}
                      </button>
                    </div>
                  )}
                  {couponError ? <p className="mt-1 text-xs font-medium text-red-600">{couponError}</p> : null}
                </div>
              ) : null}

              {showLoyaltyRedemption && onLookupCustomer ? (
                <div className="border-t border-line/70 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
                      <Award className="size-3.5 text-amber-600" /> Loyalty Rewards
                    </p>
                    {phone.trim().length >= 7 ? (
                      <button
                        type="button"
                        disabled={lookingUpLoyalty}
                        onClick={async () => {
                          setLookingUpLoyalty(true);
                          try {
                            const info = await onLookupCustomer(phone.trim());
                            setLoyaltyInfo(info);
                          } finally {
                            setLookingUpLoyalty(false);
                          }
                        }}
                        className="text-xs font-bold text-brand-700 hover:underline"
                      >
                        {lookingUpLoyalty ? "Checking…" : loyaltyInfo ? "Refresh Points" : "Check My Points"}
                      </button>
                    ) : (
                      <span className="text-[11px] text-muted">Enter phone below to check points</span>
                    )}
                  </div>
                  {loyaltyInfo ? (
                    <div className="mt-2 flex items-center justify-between rounded-xl bg-amber-50/80 px-3 py-2 text-xs">
                      <span>
                        Hi <strong>{loyaltyInfo.firstName}</strong> · <strong>{loyaltyInfo.pointsBalance} pts</strong> ({fmt(loyaltyInfo.pointsValuePaise)})
                      </span>
                      {loyaltyInfo.loyaltyEnabled && loyaltyInfo.pointsBalance > 0 ? (
                        <label className="flex items-center gap-1.5 font-bold text-brand-900">
                          <input
                            type="checkbox"
                            checked={redeemPoints}
                            onChange={(e) => setRedeemPoints(e.target.checked)}
                            className="size-4 accent-brand-700"
                          />
                          Redeem
                        </label>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Order total summary */}
          <div className="mt-5 rounded-xl border border-line bg-surface p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-muted">Order Total Summary</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Subtotal</dt>
                <dd className="font-medium text-ink">{fmt(totals.subtotalPaise)}</dd>
              </div>
              {totals.discountPaise > 0 ? (
                <div className="flex justify-between text-emerald-700">
                  <dt>Discount{appliedCoupon ? ` (${appliedCoupon.code})` : ""}</dt>
                  <dd className="font-semibold">-{fmt(totals.discountPaise)}</dd>
                </div>
              ) : null}
              {menu.channel.packagingChargePaise > 0 ? (
                <div className="flex justify-between">
                  <dt className="text-muted">Packaging</dt>
                  <dd className="font-medium text-ink">{fmt(menu.channel.packagingChargePaise)}</dd>
                </div>
              ) : null}
              {msEval.discountPaise > 0 ? (
                <div className="flex justify-between text-emerald-700">
                  <dt>Milestone Reward</dt>
                  <dd className="font-semibold">-{fmt(msEval.discountPaise)}</dd>
                </div>
              ) : null}
              {freeGiftItems.length > 0 ? (
                <>
                  <div className="flex justify-between text-muted">
                    <dt>Free Gift{freeGiftItems.length > 1 ? `s (${freeGiftItems.length})` : `: ${freeGiftItems[0].name}`}</dt>
                    <dd className="line-through">{fmt(freeGiftSavingsPaise)}</dd>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <dt>Free Gift Savings</dt>
                    <dd className="font-semibold">-{fmt(freeGiftSavingsPaise)}</dd>
                  </div>
                </>
              ) : null}
              {embeddedInSite && fulfillment === "delivery" ? (
                <div className="flex justify-between">
                  <dt className="text-muted">
                    {msEval.freeDelivery ? "Milestone Delivery" : `Home Delivery Fee${areaResolved.area ? ` (${areaResolved.area.areaName})` : ""}`}
                  </dt>
                  <dd className={deliveryFeePaise === 0 ? "font-bold text-emerald-700" : "font-medium text-ink"}>
                    {deliveryFeePaise === 0 ? "FREE" : fmt(deliveryFeePaise)}
                  </dd>
                </div>
              ) : null}
              {codFeePaise > 0 ? (
                <div className="flex justify-between">
                  <dt className="text-muted">COD Fee</dt>
                  <dd className="font-medium text-ink">{fmt(codFeePaise)}</dd>
                </div>
              ) : null}
              {activeTipPaise > 0 ? (
                <div className="flex justify-between">
                  <dt className="text-muted">Kitchen Tip</dt>
                  <dd className="font-medium text-ink">{fmt(activeTipPaise)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between">
                <dt className="text-muted">Tax & GST{menu.pricesIncludeTax ? " (included)" : ""}</dt>
                <dd className="font-medium text-ink">{fmt(totals.taxPaise)}</dd>
              </div>
              <div className="flex justify-between border-t border-line/80 pt-3 text-xl font-black text-brand-900">
                <dt>Amount to Pay</dt>
                <dd className="tabular">{fmt(totals.totalPaise)}</dd>
              </div>
            </dl>
          </div>

          {/* Fulfillment, Delivery & Customer Details */}
          <div className="mt-5 space-y-4 rounded-xl border border-line bg-surface p-5 shadow-sm">
            {embeddedInSite && checkoutConfig && (checkoutConfig.enablePickup || checkoutConfig.enableHomeDelivery || checkoutConfig.enableDineIn) ? (
              <div className="space-y-2.5 border-b border-line/70 pb-4">
                <h2 className="text-sm font-bold uppercase tracking-wider text-muted">How Would You Like Your Order?</h2>
                <div className="grid gap-2 sm:grid-cols-3">
                  {checkoutConfig.enablePickup ? (
                    <button
                      type="button"
                      onClick={() => {
                        setFulfillment("pickup");
                        webCart?.setFulfillment("pickup");
                      }}
                      className={cn(
                        "flex items-center gap-2.5 rounded-xl border p-3 text-left text-xs transition",
                        fulfillment === "pickup" ? "border-brand-700 bg-brand-50 font-bold text-brand-950" : "border-line bg-white text-ink",
                      )}
                    >
                      <Store className="size-4 shrink-0 text-brand-700" />
                      <div>
                        <p className="font-bold">Self Pickup</p>
                        <p className="text-[11px] text-muted">~{checkoutConfig.estimatedPickupMinutes} mins</p>
                      </div>
                    </button>
                  ) : null}
                  {checkoutConfig.enableHomeDelivery ? (
                    <button
                      type="button"
                      onClick={() => {
                        setFulfillment("delivery");
                        webCart?.setFulfillment("delivery");
                      }}
                      className={cn(
                        "flex items-center gap-2.5 rounded-xl border p-3 text-left text-xs transition",
                        fulfillment === "delivery" ? "border-brand-700 bg-brand-50 font-bold text-brand-950" : "border-line bg-white text-ink",
                      )}
                    >
                      <Truck className="size-4 shrink-0 text-brand-700" />
                      <div>
                        <p className="font-bold">Home Delivery</p>
                        <p className="text-[11px] text-muted">
                          ~{checkoutConfig.estimatedDeliveryMinutes} mins ·{" "}
                          {checkoutConfig.freeDeliveryThresholdPaise > 0 && rawSubtotalPaise >= checkoutConfig.freeDeliveryThresholdPaise
                            ? "Free"
                            : fmt(checkoutConfig.deliveryFeePaise)}
                        </p>
                      </div>
                    </button>
                  ) : null}
                  {checkoutConfig.enableDineIn ? (
                    <button
                      type="button"
                      onClick={() => {
                        setFulfillment("dine_in");
                        webCart?.setFulfillment("dine_in");
                      }}
                      className={cn(
                        "flex items-center gap-2.5 rounded-xl border p-3 text-left text-xs transition",
                        fulfillment === "dine_in" ? "border-brand-700 bg-brand-50 font-bold text-brand-950" : "border-line bg-white text-ink",
                      )}
                    >
                      <Utensils className="size-4 shrink-0 text-brand-700" />
                      <div>
                        <p className="font-bold">Dine-In</p>
                        <p className="text-[11px] text-muted">Served hot</p>
                      </div>
                    </button>
                  ) : null}
                </div>

                {fulfillment === "delivery" ? (
                  <div className="mt-3 space-y-3 rounded-xl border border-brand-200 bg-brand-50/40 p-3.5">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-brand-900">
                      <MapPin className="size-3.5" /> Delivery Address
                    </p>
                    <input
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="House / Flat No., Street, Area *"
                      maxLength={300}
                      className="h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm font-medium focus:border-brand-500 focus:outline-none"
                    />
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <input
                        value={deliveryLandmark}
                        onChange={(e) => setDeliveryLandmark(e.target.value)}
                        placeholder="Landmark (optional)"
                        maxLength={120}
                        className="h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-medium focus:border-brand-500 focus:outline-none"
                      />
                      <input
                        value={deliveryPincode}
                        onChange={(e) => setDeliveryPincode(e.target.value)}
                        placeholder={
                          checkoutConfig.serviceablePincodes
                            ? `Pin code (${checkoutConfig.serviceablePincodes})`
                            : "Pin Code (optional)"
                        }
                        maxLength={20}
                        className="h-10 w-full rounded-xl border border-line bg-white px-3 text-sm font-medium focus:border-brand-500 focus:outline-none"
                      />
                    </div>
                    <input
                      value={mapsLocationUrl}
                      onChange={(e) => setMapsLocationUrl(e.target.value)}
                      placeholder="Google Maps link (optional)"
                      maxLength={300}
                      className="h-10 w-full rounded-xl border border-line bg-white px-3 text-xs font-medium focus:border-brand-500 focus:outline-none"
                    />
                    {checkoutConfig.leaveAtDoorEnabled ? (
                      <label className="flex items-center gap-2 text-xs font-semibold text-ink">
                        <input
                          type="checkbox"
                          checked={leaveAtDoor}
                          onChange={(e) => setLeaveAtDoor(e.target.checked)}
                          className="size-4 accent-brand-700"
                        />
                        Leave at door
                      </label>
                    ) : null}
                  </div>
                ) : null}

                {checkoutConfig.substitutionPreferenceEnabled ? (
                  <div className="pt-2">
                    <p className="mb-1.5 text-xs font-bold text-ink">If an item runs out</p>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { id: "call_me" as const, label: "Call me" },
                        { id: "swap_similar" as const, label: "Swap similar" },
                        { id: "remove" as const, label: "Remove" },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSubstitutionPref(opt.id)}
                          className={cn(
                            "rounded-xl border px-3 py-1.5 text-xs font-bold",
                            substitutionPref === opt.id ? "border-brand-700 bg-brand-50 text-brand-950" : "border-line bg-white text-ink",
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {checkoutConfig.enableScheduledOrders ? (
                  <div className="pt-2">
                    <p className="mb-1.5 text-xs font-bold text-ink">Order Timing</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setScheduleMode("asap")}
                        className={cn(
                          "rounded-xl border px-3 py-1.5 text-xs font-bold",
                          scheduleMode === "asap" ? "border-brand-700 bg-brand-50 text-brand-950" : "border-line bg-white text-ink",
                        )}
                      >
                        ASAP
                      </button>
                      <button
                        type="button"
                        onClick={() => setScheduleMode("later")}
                        className={cn(
                          "rounded-xl border px-3 py-1.5 text-xs font-bold",
                          scheduleMode === "later" ? "border-brand-700 bg-brand-50 text-brand-950" : "border-line bg-white text-ink",
                        )}
                      >
                        Schedule Later
                      </button>
                      {scheduleMode === "later" ? (
                        <input
                          type="datetime-local"
                          value={scheduledFor}
                          onChange={(e) => setScheduledFor(e.target.value)}
                          className="h-9 rounded-xl border border-line bg-white px-3 text-xs"
                        />
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            <h2 className="text-sm font-bold uppercase tracking-wider text-muted">
              {fulfillment === "delivery" ? "Contact Details" : "Pickup Details"}
            </h2>
            <label className="block">
              <span className="mb-1.5 block text-sm font-bold text-ink">Name for Pickup *</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="given-name"
                maxLength={60}
                placeholder="e.g. Alex"
                className={cn("w-full rounded-xl border border-line bg-white px-4 font-medium transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200", big ? "h-16 text-xl" : "h-12 text-base")}
              />
              <span className="mt-1 block text-xs text-muted">We will announce this name when your food is ready.</span>
            </label>

            {mode === "qr" ? (
              <>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-bold text-ink">
                    Mobile Number {requirePhone ? "*" : "(optional)"}
                  </span>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="e.g. 9876543210"
                    className="h-12 w-full rounded-xl border border-line bg-white px-4 font-medium transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
                  />
                  <span className="mt-1 block text-xs text-muted">
                    Used to track your order, earn loyalty points, and manage your punch card.
                  </span>
                </label>

                {(showEmail || showBirthday) ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {showEmail ? (
                      <label className="block">
                        <span className="mb-1.5 block text-xs font-bold text-ink">Email Address (optional)</span>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          autoComplete="email"
                          placeholder="you@example.com"
                          className="h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm font-medium transition focus:border-brand-500 focus:outline-none"
                        />
                      </label>
                    ) : null}
                    {showBirthday ? (
                      <label className="block">
                        <span className="mb-1.5 block text-xs font-bold text-ink">Birthday (for birthday treats)</span>
                        <input
                          type="date"
                          value={birthday}
                          onChange={(e) => setBirthday(e.target.value)}
                          className="h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm font-medium transition focus:border-brand-500 focus:outline-none"
                        />
                      </label>
                    ) : null}
                  </div>
                ) : null}

                {(phone.trim() || collectFullCustomerDetails) ? (
                  <label className="flex items-start gap-2.5 text-xs text-muted">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      className="mt-0.5 size-4 accent-brand-700"
                    />
                    <span>Keep me informed of truck updates, special offers &amp; loyalty rewards.</span>
                  </label>
                ) : null}
              </>
            ) : null}

            {mode === "qr" && (hasOnlinePay || allowCounterPay) ? (
              <div className="border-t border-line/70 pt-3">
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Payment Method</p>
                <div className={cn("grid gap-2", hasOnlinePay && allowCounterPay ? "sm:grid-cols-2" : "grid-cols-1")}>
                  {hasOnlinePay ? (
                    <button
                      type="button"
                      onClick={() => setPaymentChoice("online")}
                      className={cn(
                        "rounded-xl border p-3 text-left text-xs transition",
                        paymentChoice === "online"
                          ? "border-brand-700 bg-brand-50 font-bold text-brand-950"
                          : "border-line bg-white text-ink",
                      )}
                    >
                      <p className="font-bold">{checkoutConfig?.onlinePayLabel || "Pay Online Now"}</p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {razorpayEnabled ? "UPI, Cards, NetBanking (Razorpay)" : "Instant UPI QR / GPay / PhonePe"}
                      </p>
                    </button>
                  ) : null}
                  {allowCounterPay ? (
                    <button
                      type="button"
                      onClick={() => setPaymentChoice("counter")}
                      className={cn(
                        "rounded-xl border p-3 text-left text-xs transition",
                        paymentChoice === "counter"
                          ? "border-brand-700 bg-brand-50 font-bold text-brand-950"
                          : "border-line bg-white text-ink",
                      )}
                    >
                      <p className="font-bold">
                        {fulfillment === "delivery"
                          ? checkoutConfig?.codLabel || "Cash / UPI on Delivery"
                          : checkoutConfig?.counterPayLabel || "Pay at Pickup"}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {fulfillment === "delivery" ? "Pay when your order arrives" : "Cash or UPI at the counter"}
                      </p>
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {embeddedInSite && checkoutConfig?.enableTipping && checkoutConfig.tipPresetsPaise.length > 0 ? (
              <div className="border-t border-line/70 pt-3">
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Tip the Grill Team (Optional)</p>
                <div className="flex flex-wrap gap-2">
                  {checkoutConfig.tipPresetsPaise.map((amt) => {
                    const active = tipPaise === amt;
                    return (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          const next = active ? 0 : amt;
                          setTipPaise(next);
                          webCart?.setTipPaise(next);
                        }}
                        className={cn(
                          "rounded-xl border px-3 py-1.5 text-xs font-bold transition",
                          active ? "border-brand-700 bg-brand-50 text-brand-950" : "border-line bg-white text-ink",
                        )}
                      >
                        {fmt(amt)}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {embeddedInSite && checkoutConfig?.enableCutleryOption ? (
              <label className="flex items-center gap-2.5 text-xs font-semibold text-ink">
                <input
                  type="checkbox"
                  checked={cutleryRequested}
                  onChange={(e) => {
                    setCutleryRequested(e.target.checked);
                    webCart?.setCutleryRequested(e.target.checked);
                  }}
                  className="size-4 accent-brand-700"
                />
                <span>Include cutlery &amp; tissues with my order</span>
              </label>
            ) : null}

            {showNotes ? (
              <label className="block">
                <span className="mb-1.5 block text-sm font-bold text-ink">Kitchen Instructions (optional)</span>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={200}
                  placeholder="e.g. extra crispy, sauce on the side"
                  className={cn("w-full rounded-xl border border-line bg-white px-4 font-medium transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200", big ? "h-16 text-lg" : "h-12 text-sm")}
                />
              </label>
            ) : null}

            {mode === "qr" && showReferral ? (
              <div className="block">
                <span className="mb-1.5 block text-sm font-bold text-ink">Friend&apos;s Referral Code (optional)</span>
                <div className="flex gap-2">
                  <input
                    value={referralCode}
                    onChange={(e) => {
                      setReferralCode(e.target.value.toUpperCase());
                      setReferralStatus(null);
                      setReferralError(null);
                    }}
                    maxLength={20}
                    placeholder="e.g. AB12CD3"
                    className="h-11 flex-1 rounded-xl border border-line bg-white px-4 font-mono text-sm uppercase transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
                  />
                  {onValidateReferral ? (
                    <button
                      type="button"
                      disabled={!referralCode.trim() || checkingReferral}
                      onClick={async () => {
                        setCheckingReferral(true);
                        setReferralStatus(null);
                        setReferralError(null);
                        try {
                          const r = await onValidateReferral(referralCode.trim(), phone.trim() || undefined);
                          if (r.valid) {
                            setReferralStatus(`✓ Valid referral from ${r.referrerName}! You both earn +${r.bonusPoints} pts.`);
                          } else {
                            setReferralError(r.error);
                          }
                        } finally {
                          setCheckingReferral(false);
                        }
                      }}
                      className="h-11 rounded-xl border border-line bg-canvas px-4 text-xs font-bold text-ink hover:bg-brand-50 disabled:opacity-40"
                    >
                      {checkingReferral ? "Checking…" : "Verify"}
                    </button>
                  ) : null}
                </div>
                {referralStatus ? <p className="mt-1 text-xs font-semibold text-emerald-700">{referralStatus}</p> : null}
                {referralError ? <p className="mt-1 text-xs font-semibold text-red-600">{referralError}</p> : null}
                {!referralStatus && !referralError ? (
                  <span className="mt-1 block text-xs text-muted">Enter a friend&apos;s code + your phone number to earn bonus points together.</span>
                ) : null}
              </div>
            ) : null}
          </div>

          {error ? (
            <div role="alert" className="mt-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-red-200 text-red-900 font-bold">!</span>
              <span>{error}</span>
            </div>
          ) : null}

          {/* Sticky checkout footer */}
          <div className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-surface/95 p-3.5 sm:p-4 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] shadow-2xl backdrop-blur-md ft-drawer-slide">
            <div className="mx-auto max-w-2xl space-y-2">
              <button
                onClick={submit}
                disabled={submitting}
                className={cn(
                  "flex w-full items-center justify-center gap-2 sm:gap-3 rounded-2xl bg-gradient-to-r from-accent-500 to-accent-600 font-extrabold text-white shadow-xl shadow-accent-500/40 ft-press transition-all hover:bg-accent-600 active:scale-98 disabled:opacity-60 disabled:cursor-not-allowed",
                  big ? "h-16 sm:h-20 text-xl sm:text-2xl" : "h-14 text-base sm:text-lg",
                )}
              >
                {submitting ? (
                  <span className="flex items-center gap-2"><Spinner /> Sending to Kitchen…</span>
                ) : (
                  <>
                    <span>
                      {paymentChoice === "online" && razorpayEnabled
                        ? "Place Order & Pay Online"
                        : paymentChoice === "online" && directUpi
                          ? "Place Order & Pay via UPI"
                          : payAtCounterOnly
                            ? "Confirm & Pay at Counter"
                            : "Place Order"}
                    </span>
                    <span className="tabular text-brand-100">· {fmt(totals.totalPaise)}</span>
                  </>
                )}
              </button>
              <div className="flex items-center justify-center gap-1.5 text-center text-xs text-muted">
                <ShieldCheck className="size-3.5 text-emerald-600" />
                <span>
                  {sendsToKitchenBeforePayment
                    ? "Kitchen starts cooking immediately. Please pay at counter upon pickup."
                    : "Your order is dispatched once settled at the truck counter."}
                </span>
              </div>
            </div>
          </div>
        </main>
      ) : null}

      {/* STEP 4: Confirmation */}
      {step === "done" && result ? (
        <main className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-6 py-12 text-center ft-scale-in">
          <div className="pointer-events-none absolute -top-32 size-[560px] rounded-full bg-emerald-500/10 blur-[120px] ft-float" style={{ animationDelay: "0s" }} />
          <ConfettiBurst active={confetti} />
          <div className="relative z-10 flex max-w-md flex-col items-center gap-6">
            {mode === "kiosk" ? (
              <KioskChef ref={doneChefRef} size={150} greeting="Thank you! Cooking now" />
            ) : (
              <div className="flex size-20 items-center justify-center rounded-3xl bg-emerald-100 text-emerald-700 ring-8 ring-emerald-100 shadow-lg ft-checkout-burst">
                <CheckCircle2 className="size-12" aria-hidden />
              </div>
            )}

            <div className="space-y-1">
              <h1 className="text-2xl font-black text-ink font-[family-name:var(--font-display)]">Order Sent to Kitchen!</h1>
              <p className="text-sm font-medium text-muted">Thank you, <span className="font-bold text-ink">{name}</span></p>
            </div>

            <div className="w-full rounded-2xl border-2 border-emerald-500/30 bg-gradient-to-b from-white to-emerald-50/40 p-6 shadow-xl ft-scale-in">
              <p className="text-xs font-extrabold uppercase tracking-widest text-emerald-800">Your Pickup Order Number</p>
              <p className="mt-2 text-7xl font-black tracking-tighter text-brand-950 sm:text-8xl tabular">{result.orderNumber}</p>
              <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-emerald-600/10 px-4 py-1.5 text-xs font-bold text-emerald-800">
                <Clock className="size-3.5" /> Est. Preparation: 8–12 mins
              </div>
            </div>

            <div className="w-full space-y-2 rounded-xl border border-line bg-surface p-4 text-left text-xs text-muted">
              <p className="font-bold text-ink">Next Steps:</p>
              <p className="flex items-start gap-2">
                <span className="font-bold text-brand-800">1.</span>
                <span>{result.status === "pending_payment" ? `Please pay ${fmt(result.totalPaise)} via UPI or at the counter to finalize.` : "Order is paid and being prepared."}</span>
              </p>
              <p className="flex items-start gap-2">
                <span className="font-bold text-brand-800">2.</span>
                <span>{pickupInstructions || "Keep your order number handy. We'll announce your number at the pickup window."}</span>
              </p>
            </div>

            {directUpi && result.status === "pending_payment" ? (
              <div className="w-full text-left">
                <UpiQrCard
                  directUpi={directUpi}
                  amountPaise={result.totalPaise}
                  currency={menu.currency}
                  locale={menu.locale}
                  orderNumber={result.orderNumber}
                />
              </div>
            ) : null}

            {mode === "kiosk" ? (
              <div className="w-full space-y-3 pt-4">
                <button
                  onClick={reset}
                  className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-brand-900 px-8 text-xl font-bold text-white shadow-lg ft-press transition hover:bg-brand-950 active:scale-98"
                >
                  <RotateCcw className="size-5" />
                  <span>Start New Customer Order</span>
                </button>
                <p className="text-xs text-muted">Auto-resetting kiosk in 20 seconds…</p>
              </div>
            ) : null}
          </div>
        </main>
      ) : null}

      {selected ? (
        <ProductDialog
          product={selected}
          currency={menu.currency}
          locale={menu.locale}
          onClose={() => setSelected(null)}
          onAdd={addLine}
          large={big}
        />
      ) : null}
    </div>
  );
}

function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block animate-spin rounded-full border-2 border-current border-r-transparent", className)}
    />
  );
}
