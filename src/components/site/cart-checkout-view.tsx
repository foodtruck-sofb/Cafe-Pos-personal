"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Copy,
  Crosshair,
  ExternalLink,
  Flame,
  Gift,
  Loader2,
  MapPin,
  QrCode,
  ShieldCheck,
  Smartphone,
  Store,
  Tag,
  Truck,
  Upload,
  Utensils,
  X,
} from "lucide-react";
import QRCode from "qrcode";
import { buildUpiUri } from "@/lib/upi";
import { formatMoney } from "@/lib/money";
import { clearCustomerSession, readCustomerSession, saveActiveOrder, saveCustomerSession } from "@/lib/customer-session";
import { resolveCartDrawerTheme, resolveDeliveryArea, type WebsiteConfig } from "@/lib/website-config";
import {
  getAuthenticatedPortalAction,
  loginCustomerAction,
  logoutCustomerAction,
  registerCustomerAction,
} from "@/app/onlineorders/rewards/actions";
import {
  checkYoupiPaymentStatusAction,
  createRazorpayCheckoutAction,
  createYoupiCheckoutAction,
  placeWebsiteOrderAction,
  previewCouponAction,
  requestPincodeAction,
  uploadPaymentProofAction,
  validateReferralCodeAction,
  verifyRazorpayCheckoutAction,
} from "@/app/onlineorders/order/actions";
import type { WebCartItem } from "./cart-context";
import { useWebCart } from "./cart-context";

type FreeGiftPreview = {
  id: string;
  name: string;
  pricePaise: number;
  imageUrl?: string | null;
};

type PaymentOption = "cod" | "direct_upi" | "razorpay" | "youpi";

function buildTimeSlots(): { value: string; label: string }[] {
  const slots: { value: string; label: string }[] = [{ value: "express", label: "Express (30–45 mins)" }];
  const hours = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
  for (const h of hours) {
    const start = `${h > 12 ? h - 12 : h}:00 ${h >= 12 ? "PM" : "AM"}`;
    const endH = h + 1;
    const end = `${endH > 12 ? endH - 12 : endH}:00 ${endH >= 12 ? "PM" : "AM"}`;
    slots.push({ value: `${String(h).padStart(2, "0")}:00`, label: `${start} – ${end}` });
  }
  return slots;
}

const TIME_SLOTS = buildTimeSlots();

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function tomorrowIso(): string {
  const d = new Date(Date.now() + 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function loadRazorpaySdk(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  const w = window as unknown as { Razorpay?: unknown };
  if (w.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(true), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CartCheckoutView({
  config,
  currency,
  locale,
  channelId,
  businessName,
  directUpi,
  razorpayEnabled,
  youpiEnabled = false,
  msEval,
  freeGiftItems,
  freeGiftSavingsPaise,
  appliedCoupon,
  onApplyCoupon,
  onRemoveCoupon,
  onOrderSuccess,
}: {
  config: WebsiteConfig;
  currency: string;
  locale: string;
  channelId?: string;
  businessName: string;
  directUpi: { upiId: string; payeeName: string; merchantCode?: string } | null;
  razorpayEnabled: boolean;
  youpiEnabled?: boolean;
  msEval: { freeDelivery: boolean; discountPaise: number };
  freeGiftItems: FreeGiftPreview[];
  freeGiftSavingsPaise: number;
  appliedCoupon: { code: string; name: string; discountPaise: number } | null;
  onApplyCoupon: (c: { code: string; name: string; discountPaise: number }) => void;
  onRemoveCoupon: () => void;
  onOrderSuccess: (order: { orderNumber: string; publicToken: string; totalPaise: number; status: string }) => void;
}) {
  const cart = useWebCart()!;
  const ck = config.checkout;
  const fmt = (p: number) => formatMoney(p, currency, locale);
  const theme = resolveCartDrawerTheme(config);
  const isLight = theme.isLight;

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [authUser, setAuthUser] = useState<{ name: string; phone: string } | null>(null);
  const [showInlineLogin, setShowInlineLogin] = useState(false);
  const [loginPhone, setLoginPhone] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginErr, setLoginErr] = useState<string | null>(null);
  const [createAccount, setCreateAccount] = useState(false);
  const [accountPassword, setAccountPassword] = useState("");
  const [accountBirthday, setAccountBirthday] = useState("");
  const [loyaltyInfo, setLoyaltyInfo] = useState<{ enabled: boolean; pointsBalance: number; pointsValuePaise: number } | null>(null);
  const [redeemPoints, setRedeemPoints] = useState(false);
  const [referralInput, setReferralInput] = useState("");
  const [referralStatus, setReferralStatus] = useState<{
    valid: boolean;
    bonusPoints?: number;
    referrerName?: string;
    error?: string;
  } | null>(null);
  const [checkingReferral, setCheckingReferral] = useState(false);

  useEffect(() => {
    Promise.resolve().then(async () => {
      try {
        const storedRef = window.localStorage.getItem("af_referral_code_v1");
        if (storedRef) setReferralInput(storedRef);
      } catch {
        // ignore
      }
      try {
        const res = await getAuthenticatedPortalAction();
        if (res.authenticated) {
          setAuthUser({ name: res.name, phone: res.phone });
          setName(res.name);
          setPhone(res.phone);
          if (res.portal) {
            setLoyaltyInfo({
              enabled: res.portal.loyaltyEnabled,
              pointsBalance: res.portal.pointsBalance,
              pointsValuePaise: res.portal.pointsValuePaise,
            });
          }
          saveCustomerSession({ name: res.name, phone: res.phone });
          return;
        }
      } catch {
        // ignore
      }
      const sess = readCustomerSession();
      if (sess) {
        setName((prev) => prev || sess.name);
        setPhone((prev) => prev || sess.phone);
      }
    });
  }, []);
  const [address, setAddress] = useState("");
  const [pincode, setPincode] = useState(cart.deliveryPincode || "");
  const [mapsUrl, setMapsUrl] = useState("");
  const [leaveAtDoor, setLeaveAtDoor] = useState(false);
  const [substitution, setSubstitution] = useState<"call_me" | "swap_similar" | "remove">("call_me");
  const [scheduleDay, setScheduleDay] = useState<"today" | "tomorrow">("today");
  const [scheduleDate, setScheduleDate] = useState(todayIso);
  const [timeSlot, setTimeSlot] = useState("express");

  const canCod =
    (cart.fulfillment === "delivery" && ck.allowCashOnDelivery) ||
    (cart.fulfillment !== "delivery" && ck.allowPayAtCounter);
  const canDirectUpi = ck.allowDirectUpi && Boolean(directUpi);
  const canRazorpay = ck.allowRazorpay && razorpayEnabled;
  const canYoupi = ck.allowYoupi && youpiEnabled;

  const pickDefaultPayment = (): PaymentOption => {
    if (ck.defaultPaymentMethod === "counter" && canCod) return "cod";
    if (canYoupi) return "youpi";
    if (canDirectUpi) return "direct_upi";
    if (canRazorpay) return "razorpay";
    if (canCod) return "cod";
    return "cod";
  };

  const [paymentOption, setPaymentOption] = useState<PaymentOption>(pickDefaultPayment);
  const [youpiSession, setYoupiSession] = useState<{
    order: { orderNumber: string; publicToken: string; totalPaise: number; status: string };
    paymentId: string;
    checkoutUrl: string;
    upiUri?: string;
    qrDataUrl?: string;
  } | null>(null);
  const [checkingYoupi, setCheckingYoupi] = useState(false);
  const [upiQrDataUrl, setUpiQrDataUrl] = useState<string>("");
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [proofUrl, setProofUrl] = useState("");
  const [uploadingProof, setUploadingProof] = useState(false);

  const [couponInput, setCouponInput] = useState("");
  const [couponError, setCouponError] = useState<string | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const [pinRequesting, setPinRequesting] = useState(false);
  const [pinRequestedMsg, setPinRequestedMsg] = useState<string | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<"name" | "phone" | "address" | "pincode" | "maps" | "proof" | null>(null);

  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);
  const pincodeRef = useRef<HTMLInputElement>(null);
  const mapsRef = useRef<HTMLDivElement>(null);
  const proofRef = useRef<HTMLDivElement>(null);

  function raiseError(msg: string, field: "name" | "phone" | "address" | "pincode" | "maps" | "proof" | null = null) {
    setError(msg);
    setErrorField(field);
    if (!field) return;
    requestAnimationFrame(() => {
      const target =
        field === "name"
          ? nameRef.current
          : field === "phone"
            ? phoneRef.current
            : field === "address"
              ? addressRef.current
              : field === "pincode"
                ? pincodeRef.current
                : field === "maps"
                  ? mapsRef.current
                  : proofRef.current;
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        if ("focus" in target && typeof target.focus === "function") {
          target.focus({ preventScroll: true });
        }
      }
    });
  }

  // Keep paymentOption valid if fulfillment or gateway availability changes
  useEffect(() => {
    const valid =
      (paymentOption === "cod" && canCod) ||
      (paymentOption === "direct_upi" && canDirectUpi) ||
      (paymentOption === "razorpay" && canRazorpay) ||
      (paymentOption === "youpi" && canYoupi);
    if (!valid) {
      Promise.resolve().then(() => {
        if (canYoupi) setPaymentOption("youpi");
        else if (canDirectUpi) setPaymentOption("direct_upi");
        else if (canRazorpay) setPaymentOption("razorpay");
        else if (canCod) setPaymentOption("cod");
      });
    }
  }, [paymentOption, canCod, canDirectUpi, canRazorpay, canYoupi]);

  const areaResolved = resolveDeliveryArea(ck, {
    areaId: cart.deliveryAreaId,
    pincode: pincode || cart.deliveryPincode,
  });

  const deliveryFeePaise =
    cart.fulfillment === "delivery"
      ? msEval.freeDelivery || (areaResolved.freeAbovePaise > 0 && cart.subtotalPaise >= areaResolved.freeAbovePaise)
        ? 0
        : areaResolved.feePaise
      : 0;

  const freeThreshold = areaResolved.freeAbovePaise > 0 ? areaResolved.freeAbovePaise : ck.freeDeliveryThresholdPaise;
  const remainingForFreeDelivery =
    cart.fulfillment === "delivery" && deliveryFeePaise > 0 && freeThreshold > cart.subtotalPaise
      ? freeThreshold - cart.subtotalPaise
      : 0;

  const isCod = paymentOption === "cod";
  const codFeePaise = cart.fulfillment === "delivery" && isCod ? ck.codFeePaise : 0;
  const activeTipPaise = ck.enableTipping ? cart.tipPaise : 0;
  const couponDiscountPaise = appliedCoupon?.discountPaise ?? 0;

  const payableBeforeLoyalty = Math.max(
    0,
    cart.subtotalPaise - couponDiscountPaise - msEval.discountPaise + deliveryFeePaise + codFeePaise + activeTipPaise,
  );
  const minRedeemPaise = config.pages.rewards.minLoyaltyRedeemPaise ?? 10_000;
  const pointValuePaise =
    loyaltyInfo && loyaltyInfo.pointsBalance > 0 ? loyaltyInfo.pointsValuePaise / loyaltyInfo.pointsBalance : 0;
  const canRedeemLoyalty = Boolean(
    authUser &&
      loyaltyInfo?.enabled &&
      loyaltyInfo.pointsBalance > 0 &&
      loyaltyInfo.pointsValuePaise >= minRedeemPaise &&
      pointValuePaise > 0,
  );
  const maxUsablePoints =
    canRedeemLoyalty && pointValuePaise > 0
      ? Math.min(loyaltyInfo!.pointsBalance, Math.floor(payableBeforeLoyalty / pointValuePaise))
      : 0;
  const pointsToRedeem = redeemPoints && canRedeemLoyalty ? maxUsablePoints : 0;
  const loyaltyDiscountPaise = Math.round(pointsToRedeem * pointValuePaise);

  const payableTotal = Math.max(0, payableBeforeLoyalty - loyaltyDiscountPaise);

  const upiUri = directUpi
    ? buildUpiUri({
        upiId: directUpi.upiId,
        payeeName: directUpi.payeeName || businessName,
        amountPaise: payableTotal,
        transactionNote: `${businessName} Online Order`,
        merchantCode: directUpi.merchantCode,
      })
    : "";

  useEffect(() => {
    let active = true;
    if (paymentOption === "direct_upi" && upiUri) {
      QRCode.toDataURL(upiUri, { width: 200, margin: 1 })
        .then((url) => {
          if (active) setUpiQrDataUrl(url);
        })
        .catch(() => {
          if (active) setUpiQrDataUrl("");
        });
    }
    return () => {
      active = false;
    };
  }, [paymentOption, upiUri]);

  function handleUseCurrentLocation() {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      raiseError("Geolocation is not supported by your browser. Please paste your Maps link.", "maps");
      return;
    }
    setError(null);
    setErrorField(null);
    setLocatingGps(true);

    const onSuccess = (pos: GeolocationPosition) => {
      setMapsUrl(`https://maps.google.com/?q=${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}`);
      setError(null);
      setErrorField(null);
      setLocatingGps(false);
    };

    const onFinalError = (err: GeolocationPositionError) => {
      if (err.code === 1) {
        raiseError("Location permission denied. Allow location access in your browser bar, or paste your Maps link below.", "maps");
      } else {
        raiseError("Unable to detect location automatically. Please paste your Google Maps link below.", "maps");
      }
      setLocatingGps(false);
    };

    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (err) => {
        if (err.code === 1) {
          onFinalError(err);
          return;
        }
        // Fallback to network/IP location if high-accuracy GPS times out or is unavailable on desktop
        navigator.geolocation.getCurrentPosition(onSuccess, onFinalError, {
          enableHighAccuracy: false,
          timeout: 8000,
          maximumAge: 120_000,
        });
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 30_000 },
    );
  }

  async function handleUploadProof(file: File) {
    setUploadingProof(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await uploadPaymentProofAction(fd);
      if (res.ok) {
        setProofUrl(res.url);
      } else {
        setError(res.error);
      }
    } finally {
      setUploadingProof(false);
    }
  }

  async function handleApplyCoupon() {
    if (!channelId || !couponInput.trim()) return;
    setCheckingCoupon(true);
    setCouponError(null);
    try {
      const res = await previewCouponAction(channelId, couponInput.trim().toUpperCase(), cart.subtotalPaise, phone.trim() || undefined);
      if (res.ok) {
        onApplyCoupon({ code: res.code, name: res.name, discountPaise: res.discountPaise });
        setCouponInput("");
      } else {
        setCouponError(res.error);
      }
    } finally {
      setCheckingCoupon(false);
    }
  }

  async function handleRequestPincode() {
    if (!pincode.trim()) return;
    setPinRequesting(true);
    try {
      const res = await requestPincodeAction({
        pincode: pincode.trim(),
        areaName: areaResolved.area?.areaName ?? "",
        phone: phone.trim(),
      });
      setPinRequestedMsg(res.ok ? "Pincode requested! Our team has been notified." : res.error);
    } finally {
      setPinRequesting(false);
    }
  }

  async function handleSubmitOrder() {
    setError(null);
    setErrorField(null);
    if (!name.trim()) return raiseError("Please enter your name.", "name");
    if (ck.requirePhone && phone.replace(/\D/g, "").length < 7) {
      return raiseError("Please enter a valid 10-digit mobile number.", "phone");
    }
    if (cart.fulfillment === "delivery") {
      if (address.trim().length < 5) return raiseError("Please enter your complete delivery address.", "address");
      if (!areaResolved.serviceable) return raiseError("This pincode is not in our delivery zone yet. Request it or choose Pickup.", "pincode");
    }
    if (paymentOption === "direct_upi" && ck.requireUpiScreenshot && !proofUrl) {
      return raiseError("Please attach your UPI payment screenshot before confirming.", "proof");
    }

    let scheduledFor: string | undefined;
    if (ck.enableScheduledOrders && timeSlot !== "express") {
      const candidate = new Date(`${scheduleDate}T${timeSlot}:00`);
      if (!Number.isNaN(candidate.getTime()) && candidate.getTime() > Date.now()) {
        scheduledFor = candidate.toISOString();
      }
    }

    if (createAccount && !authUser && accountPassword.length < 6) {
      raiseError("Password must be at least 6 characters to create your account.", "phone");
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey = `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const res = await placeWebsiteOrderAction({
        idempotencyKey,
        items: cart.items.map((i: WebCartItem) => ({
          variantId: i.variantId,
          quantity: i.quantity,
          modifierOptionIds: i.modifierOptionIds,
          notes: i.notes,
        })),
        customerName: name.trim(),
        customerPhone: phone.trim() || undefined,
        marketingConsent: false,
        notes: cart.cookingNote.trim() || undefined,
        couponCode: appliedCoupon?.code,
        loyaltyPointsToRedeem: pointsToRedeem > 0 ? pointsToRedeem : undefined,
        referralCode: ck.allowReferralCode && referralInput.trim() ? referralInput.trim().toUpperCase() : undefined,
        fulfillment: cart.fulfillment,
        deliveryAddress: cart.fulfillment === "delivery" ? address.trim() : undefined,
        deliveryPincode: cart.fulfillment === "delivery" ? (pincode.trim() || cart.deliveryPincode || undefined) : undefined,
        deliveryAreaId: cart.fulfillment === "delivery" ? (areaResolved.area?.id ?? (cart.deliveryAreaId || undefined)) : undefined,
        selectedMilestoneId: cart.selectedMilestoneId ?? undefined,
        paymentMethod: paymentOption === "cod" ? "counter" : "online",
        leaveAtDoor: cart.fulfillment === "delivery" && leaveAtDoor,
        substitutionPreference: ck.substitutionPreferenceEnabled ? substitution : undefined,
        mapsLocationUrl: cart.fulfillment === "delivery" && mapsUrl.trim() ? mapsUrl.trim() : undefined,
        paymentScreenshotUrl: paymentOption === "direct_upi" && proofUrl ? proofUrl : undefined,
        tipPaise: activeTipPaise,
        scheduledFor,
        cutleryRequested: cart.cutleryRequested,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      saveCustomerSession({ name: name.trim(), phone: phone.trim() });
      try {
        window.localStorage.removeItem("af_referral_code_v1");
      } catch {
        // ignore
      }
      saveActiveOrder({
        publicToken: res.data.publicToken,
        orderNumber: res.data.orderNumber,
        totalPaise: res.data.totalPaise,
      });

      if (createAccount && !authUser && accountPassword.length >= 6) {
        try {
          const reg = await registerCustomerAction({
            name: name.trim(),
            phone: phone.trim(),
            password: accountPassword,
            birthday: accountBirthday || undefined,
            marketingConsent: Boolean(accountBirthday),
          });
          if (reg.ok) {
            setAuthUser({ name: reg.data.name, phone: reg.data.phone });
            setCreateAccount(false);
            setAccountPassword("");
          }
        } catch {
          // Order already placed; don't block order completion if account already existed
        }
      }

      if (paymentOption === "youpi" && youpiEnabled) {
        const yp = await createYoupiCheckoutAction(res.data.publicToken);
        if (!yp.ok) {
          raiseError(yp.error);
          return;
        }
        setYoupiSession({
          order: res.data,
          paymentId: yp.data.paymentId,
          checkoutUrl: yp.data.checkoutUrl,
          upiUri: yp.data.upiUri,
          qrDataUrl: yp.data.qrDataUrl,
        });
        return;
      }

      if (paymentOption === "razorpay" && razorpayEnabled) {
        const sdkLoaded = await loadRazorpaySdk();
        const rz = await createRazorpayCheckoutAction(res.data.publicToken);
        if (sdkLoaded && rz.ok && typeof window !== "undefined") {
          const w = window as unknown as {
            Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
          };
          if (w.Razorpay) {
            const rzp = new w.Razorpay({
              key: rz.data.keyId,
              amount: rz.data.amountPaise,
              currency: rz.data.currency,
              name: businessName,
              description: `Order #${res.data.orderNumber}`,
              order_id: rz.data.razorpayOrderId,
              prefill: { name: name.trim(), contact: phone.trim() },
              handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
                await verifyRazorpayCheckoutAction({
                  publicToken: res.data.publicToken,
                  razorpayOrderId: resp.razorpay_order_id,
                  razorpayPaymentId: resp.razorpay_payment_id,
                  razorpaySignature: resp.razorpay_signature,
                });
                onOrderSuccess(res.data);
              },
            });
            rzp.open();
            return;
          }
        }
      }

      onOrderSuccess(res.data);
    } finally {
      setSubmitting(false);
    }
  }

  // Theme-aware classes
  const cardCls = isLight ? "rounded-2xl border border-stone-200 bg-white p-3.5 shadow-2xs" : "rounded-2xl border border-white/10 bg-[#1B1917] p-3.5";
  const labelText = isLight ? "text-stone-500" : "text-[#F2E8D8]/60";
  const fieldLabel = isLight ? "text-stone-700" : "text-[#F2E8D8]/75";
  const inputCls = isLight
    ? "border-stone-200 bg-[#f9f8f6] text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:outline-none"
    : "border-white/10 bg-[#101010] text-[#F2E8D8] placeholder:text-[#F2E8D8]/35 focus:border-[#F36A18] focus:outline-none";
  const pillIdle = isLight
    ? "border-stone-200 bg-[#f9f8f6] text-stone-700 hover:border-stone-300"
    : "border-white/10 bg-[#101010] text-[#F2E8D8]/75 hover:text-white";
  const pillActive = isLight
    ? "border-orange-500 bg-orange-50 text-orange-700"
    : "border-[#F36A18] bg-[#F36A18]/20 text-[#FF8A24]";

  if (youpiSession) {
    return (
      <div className="flex flex-1 flex-col justify-between px-5 py-6">
        <div className="space-y-4">
          {error ? (
            <div
              role="alert"
              className={`flex items-start justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                isLight ? "border-red-300 bg-red-50 text-red-800" : "border-red-500/50 bg-red-950 text-red-200"
              }`}
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-500" />
                <span>{error}</span>
              </div>
            </div>
          ) : null}

          <div className={`${cardCls} space-y-3 text-center`}>
            <div className="mx-auto grid size-12 place-items-center rounded-full bg-emerald-500/15 text-emerald-500">
              <ShieldCheck className="size-6" />
            </div>
            <div>
              <p className="text-sm font-extrabold">Complete YouPI-PG Verified Payment</p>
              <p className={`mt-1 text-xs ${labelText}`}>
                Order #{youpiSession.order.orderNumber} · {fmt(youpiSession.order.totalPaise)}
              </p>
            </div>

            {youpiSession.qrDataUrl ? (
              <div className="mx-auto w-fit rounded-xl bg-white p-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={youpiSession.qrDataUrl} alt="YouPI-PG QR" className="size-40" />
              </div>
            ) : null}

            <div className="flex flex-col gap-2 pt-1">
              {youpiSession.upiUri ? (
                <a
                  href={youpiSession.upiUri}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-extrabold shadow-sm"
                  style={{ backgroundColor: theme.primary, color: theme.primaryText }}
                >
                  <Smartphone className="size-4" /> Pay in UPI App ({fmt(youpiSession.order.totalPaise)})
                </a>
              ) : null}
              <a
                href={youpiSession.checkoutUrl}
                target="_blank"
                rel="noreferrer"
                className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold ${pillIdle}`}
              >
                <ExternalLink className="size-3.5" /> Open YouPI-PG Checkout
              </a>
            </div>
            <p className={`text-[11px] ${labelText}`}>
              Your order confirms automatically once YouPI-PG verifies the bank credit alert.
            </p>
          </div>
        </div>

        <div className="space-y-2 pt-4">
          <button
            type="button"
            disabled={checkingYoupi}
            onClick={async () => {
              setCheckingYoupi(true);
              setError(null);
              try {
                const st = await checkYoupiPaymentStatusAction(youpiSession.order.publicToken);
                if (!st.ok) {
                  setError(st.error);
                  return;
                }
                if (st.data.paid) {
                  onOrderSuccess({ ...youpiSession.order, status: st.data.status });
                } else {
                  setError("Payment not confirmed by YouPI-PG yet. Complete UPI payment and tap Verify again.");
                }
              } finally {
                setCheckingYoupi(false);
              }
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-extrabold shadow-md disabled:opacity-50"
            style={{ backgroundColor: theme.primary, color: theme.primaryText }}
          >
            {checkingYoupi ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
            {checkingYoupi ? "Checking Verification…" : "I've Paid — Verify Payment"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {/* Sticky Top Alert Notification */}
        {error ? (
          <div
            role="alert"
            className={`sticky top-0 z-20 flex items-start justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold shadow-md backdrop-blur-sm ${
              isLight ? "border-red-300 bg-red-50/95 text-red-800" : "border-red-500/50 bg-red-950/95 text-red-200"
            }`}
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-500" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setErrorField(null);
              }}
              aria-label="Dismiss alert"
              className="rounded-md p-0.5 opacity-70 hover:opacity-100"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ) : null}

        {/* Fulfillment Switcher */}
        <div className={`${cardCls} space-y-3`}>
          <p className={`text-[11px] font-bold uppercase tracking-wider ${labelText}`}>Fulfillment</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {ck.enableHomeDelivery ? (
              <button
                type="button"
                onClick={() => cart.setFulfillment("delivery")}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                  cart.fulfillment === "delivery" ? pillActive : pillIdle
                }`}
              >
                <Truck className="size-3.5" /> Home Delivery
              </button>
            ) : null}
            {ck.enablePickup ? (
              <button
                type="button"
                onClick={() => cart.setFulfillment("pickup")}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                  cart.fulfillment === "pickup" ? pillActive : pillIdle
                }`}
              >
                <Store className="size-3.5" /> Pickup at Shop
              </button>
            ) : null}
            {ck.enableDineIn ? (
              <button
                type="button"
                onClick={() => cart.setFulfillment("dine_in")}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                  cart.fulfillment === "dine_in" ? pillActive : pillIdle
                }`}
              >
                <Utensils className="size-3.5" /> Dine-In
              </button>
            ) : null}
          </div>

          {ck.enableScheduledOrders ? (
            <div className={`space-y-2 border-t pt-3 ${isLight ? "border-stone-100" : "border-white/10"}`}>
              <div className="flex items-center justify-between">
                <span className={`text-[11px] font-semibold ${fieldLabel}`}>
                  {cart.fulfillment === "delivery" ? "Delivery date & time slot" : "Pickup date & time slot"}
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setScheduleDay("today");
                      setScheduleDate(todayIso());
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                      scheduleDay === "today" ? "" : `border ${pillIdle}`
                    }`}
                    style={scheduleDay === "today" ? { backgroundColor: theme.primary, color: theme.primaryText } : undefined}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScheduleDay("tomorrow");
                      setScheduleDate(tomorrowIso());
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                      scheduleDay === "tomorrow" ? "" : `border ${pillIdle}`
                    }`}
                    style={scheduleDay === "tomorrow" ? { backgroundColor: theme.primary, color: theme.primaryText } : undefined}
                  >
                    Tomorrow
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={scheduleDate}
                  min={todayIso()}
                  onChange={(e) => setScheduleDate(e.target.value)}
                  className={`h-9 rounded-xl border px-2.5 text-xs ${inputCls}`}
                />
                <select
                  value={timeSlot}
                  onChange={(e) => setTimeSlot(e.target.value)}
                  className={`h-9 rounded-xl border px-2.5 text-xs ${inputCls}`}
                >
                  {TIME_SLOTS.map((sl) => (
                    <option key={sl.value} value={sl.value}>
                      {sl.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : null}
        </div>

        {/* YOUR DETAILS */}
        <div className={`${cardCls} space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={`text-[11px] font-bold uppercase tracking-wider ${labelText}`}>Your Details</p>
            <div className="flex items-center gap-2">
              {authUser ? (
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${isLight ? "bg-emerald-50 text-emerald-700" : "bg-emerald-500/20 text-emerald-300"}`}>
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  Signed in
                  <button
                    type="button"
                    onClick={async () => {
                      await logoutCustomerAction();
                      clearCustomerSession();
                      setAuthUser(null);
                    }}
                    className="ml-1 underline opacity-80 hover:opacity-100"
                  >
                    Sign out
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setShowInlineLogin((v) => !v);
                    setLoginErr(null);
                    setLoginPhone((prev) => prev || phone);
                  }}
                  className="text-[11px] font-bold underline"
                  style={{ color: theme.primary }}
                >
                  {showInlineLogin ? "Close sign in" : "Have an account? Sign in"}
                </button>
              )}
              {cart.fulfillment === "delivery" && areaResolved.area ? (
                <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${isLight ? "bg-emerald-50 text-emerald-700" : "bg-emerald-500/20 text-emerald-300"}`}>
                  Area: {areaResolved.area.areaName}
                </span>
              ) : null}
            </div>
          </div>

          {!authUser && showInlineLogin ? (
            <div className={`space-y-2 rounded-xl border p-2.5 ${isLight ? "border-stone-200 bg-[#f9f8f6]" : "border-white/10 bg-[#121110]"}`}>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={loginPhone}
                  onChange={(e) => setLoginPhone(e.target.value)}
                  inputMode="tel"
                  placeholder="Mobile number"
                  className={`h-8 rounded-lg border px-2.5 text-xs ${inputCls}`}
                />
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Password"
                  className={`h-8 rounded-lg border px-2.5 text-xs ${inputCls}`}
                />
              </div>
              {loginErr ? <p className="text-[11px] font-semibold text-red-500">{loginErr}</p> : null}
              <button
                type="button"
                disabled={loggingIn || loginPhone.trim().length < 7 || !loginPassword}
                onClick={async () => {
                  setLoggingIn(true);
                  setLoginErr(null);
                  try {
                    const res = await loginCustomerAction({ phone: loginPhone.trim(), password: loginPassword });
                    if (!res.ok) {
                      setLoginErr(res.error);
                      return;
                    }
                    setAuthUser({ name: res.data.name, phone: res.data.phone });
                    setName(res.data.name);
                    setPhone(res.data.phone);
                    if (res.data.portal) {
                      setLoyaltyInfo({
                        enabled: res.data.portal.loyaltyEnabled,
                        pointsBalance: res.data.portal.pointsBalance,
                        pointsValuePaise: res.data.portal.pointsValuePaise,
                      });
                    }
                    saveCustomerSession({ name: res.data.name, phone: res.data.phone });
                    setShowInlineLogin(false);
                    setLoginPassword("");
                  } finally {
                    setLoggingIn(false);
                  }
                }}
                className="h-8 w-full rounded-lg text-xs font-bold disabled:opacity-50"
                style={{ backgroundColor: theme.primary, color: theme.primaryText }}
              >
                {loggingIn ? "Signing in…" : "Sign in & Autofill"}
              </button>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2.5">
            <label className={`block text-[11px] font-semibold ${fieldLabel}`}>
              Name
              <input
                ref={nameRef}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errorField === "name") {
                    setError(null);
                    setErrorField(null);
                  }
                }}
                placeholder="Your name"
                className={`mt-1 h-9 w-full rounded-xl border px-3 text-xs ${inputCls} ${errorField === "name" ? "ring-2 ring-red-500 border-red-500" : ""}`}
              />
            </label>
            <label className={`block text-[11px] font-semibold ${fieldLabel}`}>
              Mobile (saves orders)
              <input
                ref={phoneRef}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (errorField === "phone") {
                    setError(null);
                    setErrorField(null);
                  }
                }}
                placeholder="10-digit number"
                className={`mt-1 h-9 w-full rounded-xl border px-3 text-xs ${inputCls} ${errorField === "phone" ? "ring-2 ring-red-500 border-red-500" : ""}`}
              />
            </label>
          </div>

          {!authUser ? (
            <div className="space-y-2">
              <label className={`flex items-center gap-2 text-[11px] font-medium ${fieldLabel}`}>
                <input
                  type="checkbox"
                  checked={createAccount}
                  onChange={(e) => setCreateAccount(e.target.checked)}
                  className="size-3.5 rounded accent-orange-500"
                />
                <span>Create a password to secure my account &amp; track orders</span>
              </label>
              {createAccount ? (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    name="newPassword"
                    type="password"
                    autoComplete="new-password"
                    value={accountPassword}
                    onChange={(e) => setAccountPassword(e.target.value)}
                    minLength={6}
                    placeholder="Create password (6+ chars)"
                    className={`h-9 w-full rounded-xl border px-3 text-xs ${inputCls}`}
                  />
                  <input
                    name="birthday"
                    type="date"
                    title="Birthday (optional, for birthday treats)"
                    value={accountBirthday}
                    onChange={(e) => setAccountBirthday(e.target.value)}
                    className={`h-9 w-full rounded-xl border px-3 text-xs ${inputCls}`}
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          {cart.fulfillment === "delivery" ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                <label className={`col-span-2 block text-[11px] font-semibold ${fieldLabel}`}>
                  Delivery address
                  <input
                    ref={addressRef}
                    value={address}
                    onChange={(e) => {
                      setAddress(e.target.value);
                      if (errorField === "address") {
                        setError(null);
                        setErrorField(null);
                      }
                    }}
                    placeholder="House / flat / street / landmark"
                    className={`mt-1 h-9 w-full rounded-xl border px-3 text-xs ${inputCls} ${errorField === "address" ? "ring-2 ring-red-500 border-red-500" : ""}`}
                  />
                </label>
                <label className={`block text-[11px] font-semibold ${fieldLabel}`}>
                  Pincode
                  <input
                    ref={pincodeRef}
                    value={pincode}
                    onChange={(e) => {
                      setPincode(e.target.value);
                      setPinRequestedMsg(null);
                      if (errorField === "pincode") {
                        setError(null);
                        setErrorField(null);
                      }
                    }}
                    placeholder="500001"
                    className={`mt-1 h-9 w-full rounded-xl border px-2.5 text-xs ${inputCls} ${errorField === "pincode" ? "ring-2 ring-red-500 border-red-500" : ""}`}
                  />
                </label>
              </div>

              {!areaResolved.serviceable && pincode.trim().length >= 4 ? (
                <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px] ${isLight ? "border-amber-200 bg-amber-50 text-amber-800" : "border-amber-500/30 bg-amber-500/10 text-amber-200"}`}>
                  <span>We don&apos;t deliver to {pincode} yet.</span>
                  <button
                    type="button"
                    disabled={pinRequesting}
                    onClick={handleRequestPincode}
                    className="rounded-lg bg-amber-500 px-2.5 py-1 text-[10px] font-bold text-black hover:bg-amber-400"
                  >
                    {pinRequesting ? "Requesting…" : "+ Request Pincode"}
                  </button>
                </div>
              ) : null}
              {pinRequestedMsg ? <p className="text-[11px] font-semibold text-emerald-500">{pinRequestedMsg}</p> : null}

              {/* Google Maps Location */}
              <div
                ref={mapsRef}
                className={`rounded-xl border p-2.5 space-y-2 ${isLight ? "border-stone-200 bg-[#f9f8f6]" : "border-white/10 bg-[#101010]"} ${
                  errorField === "maps" ? "ring-2 ring-red-500 border-red-500" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`flex items-center gap-1.5 text-[11px] font-semibold ${fieldLabel}`}>
                    <MapPin className="size-3.5 text-emerald-500" /> Google Maps location (optional)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={locatingGps}
                      onClick={handleUseCurrentLocation}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold ${pillIdle}`}
                    >
                      <Crosshair className="size-3" /> {locatingGps ? "Locating…" : "Use current"}
                    </button>
                    <a
                      href={mapsUrl || "https://maps.google.com"}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] font-bold hover:underline"
                      style={{ color: theme.primary }}
                    >
                      Maps <ExternalLink className="size-2.5" />
                    </a>
                  </div>
                </div>
                <input
                  value={mapsUrl}
                  onChange={(e) => setMapsUrl(e.target.value)}
                  placeholder="Paste Google Maps or Live Location link"
                  className={`h-8 w-full rounded-lg border px-2.5 text-[11px] ${inputCls}`}
                />
              </div>

              {ck.leaveAtDoorEnabled ? (
                <label className={`flex items-center justify-between gap-2 text-xs font-semibold ${fieldLabel}`}>
                  <span>Leave at door</span>
                  <input
                    type="checkbox"
                    checked={leaveAtDoor}
                    onChange={(e) => setLeaveAtDoor(e.target.checked)}
                    className="size-4 accent-orange-500"
                  />
                </label>
              ) : null}
            </>
          ) : null}

          {ck.enableCookingInstructions ? (
            <label className={`block text-[11px] font-semibold ${fieldLabel}`}>
              Note for kitchen / delivery
              <textarea
                rows={2}
                value={cart.cookingNote}
                onChange={(e) => cart.setCookingNote(e.target.value)}
                placeholder="Any special instructions..."
                className={`mt-1 w-full rounded-xl border px-3 py-2 text-xs ${inputCls}`}
              />
            </label>
          ) : null}

          {ck.enableCutleryOption ? (
            <label className={`flex items-center justify-between gap-2 text-xs font-semibold ${fieldLabel}`}>
              <span>Request cutlery &amp; tissues</span>
              <input
                type="checkbox"
                checked={cart.cutleryRequested}
                onChange={(e) => cart.setCutleryRequested(e.target.checked)}
                className="size-4 accent-orange-500"
              />
            </label>
          ) : null}
        </div>

        {/* Preferences & Payment */}
        <div className={`${cardCls} space-y-3`}>
          {ck.substitutionPreferenceEnabled ? (
            <div>
              <p className={`text-[11px] font-semibold ${fieldLabel}`}>If an item runs out</p>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {(
                  [
                    ["call_me", "Call me"],
                    ["swap_similar", "Swap similar"],
                    ["remove", "Remove"],
                  ] as const
                ).map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setSubstitution(val)}
                    className={`rounded-xl border py-2 text-[11px] font-bold transition ${
                      substitution === val ? pillActive : pillIdle
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div>
            <p className={`text-[11px] font-semibold ${fieldLabel}`}>Payment preference</p>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {canCod ? (
                <button
                  type="button"
                  onClick={() => setPaymentOption("cod")}
                  className={`rounded-xl border px-2.5 py-2.5 text-[11px] font-bold transition ${
                    paymentOption === "cod" ? pillActive : pillIdle
                  }`}
                >
                  {cart.fulfillment === "delivery" ? ck.codLabel : ck.counterPayLabel}
                </button>
              ) : null}

              {canDirectUpi ? (
                <button
                  type="button"
                  onClick={() => setPaymentOption("direct_upi")}
                  className={`rounded-xl border px-2.5 py-2.5 text-[11px] font-bold transition ${
                    paymentOption === "direct_upi" ? pillActive : pillIdle
                  }`}
                >
                  UPI now (QR / App)
                </button>
              ) : null}

              {canYoupi ? (
                <button
                  type="button"
                  onClick={() => setPaymentOption("youpi")}
                  className={`col-span-2 rounded-xl border px-2.5 py-2.5 text-[11px] font-bold transition ${
                    paymentOption === "youpi" ? pillActive : pillIdle
                  }`}
                >
                  <ShieldCheck className="mr-1 inline size-3.5 text-emerald-500" /> YouPI-PG (Auto-Verified UPI)
                </button>
              ) : null}

              {canRazorpay ? (
                <button
                  type="button"
                  onClick={() => setPaymentOption("razorpay")}
                  className={`col-span-2 rounded-xl border px-2.5 py-2.5 text-[11px] font-bold transition ${
                    paymentOption === "razorpay" ? pillActive : pillIdle
                  }`}
                >
                  <ShieldCheck className="mr-1 inline size-3.5" /> Pay Online (Card / UPI / NetBanking)
                </button>
              ) : null}
            </div>
          </div>

          {/* Direct UPI QR & Payment Proof */}
          {paymentOption === "direct_upi" && directUpi ? (
            <div className={`rounded-xl border p-3.5 space-y-3 ${isLight ? "border-emerald-200 bg-emerald-50/70" : "border-emerald-500/35 bg-emerald-950/25"}`}>
              <div className="flex items-center justify-between">
                <span className={`flex items-center gap-1.5 text-xs font-bold ${isLight ? "text-emerald-800" : "text-emerald-300"}`}>
                  <QrCode className="size-4" /> Scan &amp; pay {fmt(payableTotal)} via UPI
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(directUpi.upiId);
                    setCopiedUpi(true);
                    setTimeout(() => setCopiedUpi(false), 1800);
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold ${isLight ? "border-emerald-300 bg-white text-emerald-800" : "border-emerald-500/40 text-emerald-200"}`}
                >
                  <Copy className="size-3" /> {copiedUpi ? "Copied" : "Copy ID"}
                </button>
              </div>

              <div className="flex flex-col items-center rounded-xl bg-white p-3 text-center text-neutral-900 shadow-2xs">
                {upiQrDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={upiQrDataUrl} alt="UPI Payment QR" className="size-36" />
                ) : (
                  <div className="grid size-36 place-items-center text-xs text-neutral-400">Generating QR…</div>
                )}
                <p className="mt-1.5 text-xs font-extrabold">{directUpi.payeeName || businessName}</p>
                <p className="font-mono text-[11px] text-neutral-500">{directUpi.upiId}</p>
                <a
                  href={upiUri}
                  className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-bold text-neutral-900 hover:bg-neutral-100"
                >
                  <Smartphone className="size-3.5" /> Pay in UPI app ({fmt(payableTotal)})
                </a>
              </div>

              <div ref={proofRef} className={errorField === "proof" ? "rounded-xl p-2 ring-2 ring-red-500" : ""}>
                <p className={`text-[11px] font-bold ${isLight ? "text-emerald-900" : "text-emerald-200"}`}>
                  Attach payment screenshot {ck.requireUpiScreenshot ? "(required)" : "(optional)"}
                </p>
                <p className={`mt-0.5 text-[10px] ${isLight ? "text-emerald-700" : "text-[#F2E8D8]/60"}`}>
                  After paying, upload your successful transaction screenshot for instant verification.
                </p>
                {proofUrl ? (
                  <div className={`mt-2 flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${isLight ? "border-emerald-300 bg-white text-emerald-800" : "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"}`}>
                    <span className="flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="size-4 text-emerald-500" /> Screenshot attached
                    </span>
                    <button type="button" onClick={() => setProofUrl("")} className="hover:text-red-500">
                      <X className="size-3.5" />
                    </button>
                  </div>
                ) : (
                  <label className={`mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-3 py-2.5 text-xs font-bold ${isLight ? "border-emerald-400 bg-white text-emerald-800 hover:bg-emerald-50" : "border-emerald-500/50 bg-black/20 text-emerald-200 hover:bg-emerald-500/10"}`}>
                    {uploadingProof ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                    {uploadingProof ? "Uploading screenshot…" : "Tap to attach payment screenshot"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadProof(f);
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
          ) : null}
        </div>

        {/* Loyalty Points Redemption */}
        <div className={cardCls}>
          <div className="flex items-center justify-between gap-2">
            <p className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${labelText}`}>
              <Award className="size-3.5" style={{ color: theme.primary }} /> Redeem Loyalty Points
            </p>
            {authUser && loyaltyInfo?.enabled ? (
              <span className="text-[11px] font-bold text-amber-600">
                {loyaltyInfo.pointsBalance} pts ({fmt(loyaltyInfo.pointsValuePaise)})
              </span>
            ) : null}
          </div>

          {!authUser ? (
            <p className={`mt-1.5 text-[11px] ${labelText}`}>
              Sign in above to view &amp; redeem your loyalty points (unlocks at {fmt(minRedeemPaise)}+).
            </p>
          ) : !loyaltyInfo?.enabled ? (
            <p className={`mt-1.5 text-[11px] ${labelText}`}>Loyalty redemption is currently paused.</p>
          ) : canRedeemLoyalty && maxUsablePoints > 0 ? (
            <label
              className={`mt-2 flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-xs transition ${
                redeemPoints
                  ? isLight
                    ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                    : "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                  : isLight
                    ? "border-stone-200 bg-[#f9f8f6] text-stone-800"
                    : "border-white/10 bg-[#121110] text-[#F2E8D8]"
              }`}
            >
              <span className="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={redeemPoints}
                  onChange={(e) => setRedeemPoints(e.target.checked)}
                  className="size-4 rounded accent-emerald-600"
                />
                Use {maxUsablePoints} pts
              </span>
              <span className="font-extrabold text-emerald-600">-{fmt(Math.round(maxUsablePoints * pointValuePaise))}</span>
            </label>
          ) : (
            <div className="mt-2 space-y-1.5">
              <p className={`text-[11px] ${labelText}`}>
                {minRedeemPaise > loyaltyInfo.pointsValuePaise
                  ? `Earn ${fmt(minRedeemPaise - loyaltyInfo.pointsValuePaise)} more in points to unlock redemption (min ${fmt(minRedeemPaise)} required).`
                  : "Add items to apply your points."}
              </p>
              {minRedeemPaise > 0 ? (
                <div className={`h-1.5 w-full overflow-hidden rounded-full ${isLight ? "bg-stone-200" : "bg-white/10"}`}>
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, Math.round((loyaltyInfo.pointsValuePaise / minRedeemPaise) * 100))}%`,
                      backgroundColor: theme.primary,
                    }}
                  />
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Promo / Coupon code */}
        {channelId ? (
          <div className={cardCls}>
            <p className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${labelText}`}>
              <Tag className="size-3.5" style={{ color: theme.primary }} /> Promo / Coupon code
            </p>
            {appliedCoupon ? (
              <div className={`mt-2 flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${isLight ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"}`}>
                <span>
                  <strong className="font-mono">{appliedCoupon.code}</strong> · -{fmt(appliedCoupon.discountPaise)}
                </span>
                <button type="button" onClick={onRemoveCoupon} className="hover:text-red-500">
                  <X className="size-4" />
                </button>
              </div>
            ) : (
              <div className="mt-2 flex gap-2">
                <input
                  value={couponInput}
                  onChange={(e) => {
                    setCouponInput(e.target.value.toUpperCase());
                    setCouponError(null);
                  }}
                  placeholder="ENTER COUPON CODE"
                  className={`h-9 flex-1 rounded-xl border px-3 font-mono text-xs uppercase ${inputCls}`}
                />
                <button
                  type="button"
                  disabled={!couponInput.trim() || checkingCoupon}
                  onClick={handleApplyCoupon}
                  className="rounded-xl px-3.5 text-xs font-extrabold disabled:opacity-40"
                  style={{ backgroundColor: theme.primary, color: theme.primaryText }}
                >
                  {checkingCoupon ? "…" : "Apply"}
                </button>
              </div>
            )}
            {couponError ? <p className="mt-1.5 text-[11px] text-red-500">{couponError}</p> : null}
          </div>
        ) : null}

        {/* Friend's Referral Code */}
        {ck.allowReferralCode ? (
          <div className={cardCls}>
            <p className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${labelText}`}>
              <Gift className="size-3.5" style={{ color: theme.primary }} /> Friend&apos;s Referral Code (Optional)
            </p>
            <div className="mt-2 flex gap-2">
              <input
                value={referralInput}
                onChange={(e) => {
                  setReferralInput(e.target.value.toUpperCase());
                  setReferralStatus(null);
                }}
                placeholder="E.G. AT9S8EP"
                className={`h-9 flex-1 rounded-xl border px-3 font-mono text-xs uppercase ${inputCls}`}
              />
              <button
                type="button"
                disabled={!referralInput.trim() || checkingReferral}
                onClick={async () => {
                  setCheckingReferral(true);
                  try {
                    const res = await validateReferralCodeAction(referralInput.trim(), phone.trim() || undefined);
                    setReferralStatus(res);
                  } finally {
                    setCheckingReferral(false);
                  }
                }}
                className="rounded-xl px-3.5 text-xs font-extrabold disabled:opacity-40"
                style={{ backgroundColor: theme.primary, color: theme.primaryText }}
              >
                {checkingReferral ? "…" : "Check"}
              </button>
            </div>
            {referralStatus ? (
              <p className={`mt-1.5 text-[11px] font-semibold ${referralStatus.valid ? "text-emerald-500" : "text-red-500"}`}>
                {referralStatus.valid
                  ? `Valid code from ${referralStatus.referrerName || "your friend"}! You both earn +${referralStatus.bonusPoints ?? 0} bonus pts.`
                  : referralStatus.error || "Invalid referral code."}
              </p>
            ) : null}
          </div>
        ) : null}

        {/* Tip Presets */}
        {ck.enableTipping && ck.tipPresetsPaise.length > 0 ? (
          <div className={cardCls}>
            <p className={`text-[11px] font-bold uppercase tracking-wider ${labelText}`}>Tip the Grill Team (Optional)</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {ck.tipPresetsPaise.map((amt) => {
                const active = cart.tipPaise === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => cart.setTipPaise(active ? 0 : amt)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      active ? pillActive : pillIdle
                    }`}
                  >
                    {fmt(amt)}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Total Summary */}
        <div className={`${cardCls} space-y-1.5 text-xs`}>
          <div className={`flex justify-between ${fieldLabel}`}>
            <span>Sub Total ({cart.count} {cart.count === 1 ? "Item" : "Items"})</span>
            <span>{fmt(cart.subtotalPaise)}</span>
          </div>
          {couponDiscountPaise > 0 ? (
            <div className="flex justify-between font-semibold text-emerald-500">
              <span>Coupon ({appliedCoupon?.code})</span>
              <span>-{fmt(couponDiscountPaise)}</span>
            </div>
          ) : null}
          {msEval.discountPaise > 0 ? (
            <div className="flex justify-between font-semibold text-emerald-500">
              <span>Milestone Discount</span>
              <span>-{fmt(msEval.discountPaise)}</span>
            </div>
          ) : null}
          {loyaltyDiscountPaise > 0 ? (
            <div className="flex justify-between font-semibold text-emerald-500">
              <span>Loyalty Points (-{pointsToRedeem} pts)</span>
              <span>-{fmt(loyaltyDiscountPaise)}</span>
            </div>
          ) : null}
          {freeGiftItems.length > 0 ? (
            <>
              <div className={`flex justify-between ${labelText}`}>
                <span className="flex items-center gap-1">
                  <Gift className="size-3 text-emerald-500" />
                  Free Gift{freeGiftItems.length > 1 ? `s (${freeGiftItems.length})` : `: ${freeGiftItems[0].name}`}
                </span>
                <span className="line-through">{fmt(freeGiftSavingsPaise)}</span>
              </div>
              <div className="flex justify-between font-semibold text-emerald-500">
                <span>Free Gift Savings</span>
                <span>-{fmt(freeGiftSavingsPaise)}</span>
              </div>
            </>
          ) : null}
          {cart.fulfillment === "delivery" ? (
            <>
              <div className={`flex justify-between ${fieldLabel}`}>
                <span>{msEval.freeDelivery ? "Milestone Delivery" : `Delivery Fee${areaResolved.area ? ` (${areaResolved.area.areaName})` : ""}`}</span>
                <span className={deliveryFeePaise === 0 ? "font-bold text-emerald-500" : ""}>
                  {deliveryFeePaise === 0 ? "FREE" : fmt(deliveryFeePaise)}
                </span>
              </div>
              {remainingForFreeDelivery > 0 ? (
                <p className="text-[11px] font-medium" style={{ color: theme.primary }}>
                  Add {fmt(remainingForFreeDelivery)} more for FREE delivery
                </p>
              ) : null}
            </>
          ) : null}
          {codFeePaise > 0 ? (
            <div className={`flex justify-between ${fieldLabel}`}>
              <span>COD Fee</span>
              <span>{fmt(codFeePaise)}</span>
            </div>
          ) : null}
          {activeTipPaise > 0 ? (
            <div className={`flex justify-between ${fieldLabel}`}>
              <span>Kitchen Tip</span>
              <span>{fmt(activeTipPaise)}</span>
            </div>
          ) : null}
          <div className={`flex justify-between border-t pt-2 text-sm font-extrabold ${isLight ? "border-stone-200 text-stone-900" : "border-white/10 text-[#F2E8D8]"}`}>
            <span>Total</span>
            <span>{fmt(payableTotal)}</span>
          </div>
          <p className={`text-[10px] ${labelText}`}>Prices include GST where applicable.</p>
        </div>
      </div>

      {/* Sticky Confirm Footer */}
      <div className={`border-t p-4 ${isLight ? "border-stone-200 bg-white" : "border-white/10 bg-[#1B1917]"}`}>
        <button
          type="button"
          disabled={submitting || cart.items.length === 0}
          onClick={handleSubmitOrder}
          className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-extrabold shadow-lg transition hover:brightness-110 disabled:opacity-50"
          style={{ backgroundColor: theme.primary, color: theme.primaryText }}
        >
          {submitting ? <Loader2 className="size-4 animate-spin" /> : <Flame className="size-4" />}
          {submitting ? "Placing Order…" : `Confirm & Order · ${fmt(payableTotal)}`}
        </button>
      </div>
    </>
  );
}
