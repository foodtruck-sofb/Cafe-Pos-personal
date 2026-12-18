"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, CheckCircle2, Download, Flame, Share, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

const DISMISS_INSTALL_KEY = "af_pwa_install_dismissed_at";
const DISMISS_PUSH_KEY = "af_pwa_push_dismissed_at";

export function PwaInstallAndPushManager({
  siteTitle,
  primaryColor,
}: {
  siteTitle: string;
  primaryColor: string;
}) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(true);
  const [isIos, setIsIos] = useState(false);
  const [showInstallBanner, setShowInstallBanner] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);

  const [pushSupported, setPushSupported] = useState(false);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);
  const [showPushPrompt, setShowPushPrompt] = useState(false);
  const [subscribing, setSubscribing] = useState(false);
  const [pushSuccess, setPushSuccess] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // 1. Register Service Worker safely
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then((reg) => {
          reg.addEventListener("updatefound", () => {
            const newWorker = reg.installing;
            if (newWorker) {
              newWorker.addEventListener("statechange", () => {
                if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
                  newWorker.postMessage({ type: "SKIP_WAITING" });
                }
              });
            }
          });
        })
        .catch(() => undefined);
    }

    // 2. Standalone / installed detection (deferred to avoid sync setState in effect)
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as { standalone?: boolean }).standalone);
    const ua = navigator.userAgent.toLowerCase();
    const iosDevice = /iphone|ipad|ipod/.test(ua) && !("MSStream" in window);
    const canPush = "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;

    Promise.resolve().then(() => {
      setIsInstalled(standalone);
      setIsIos(iosDevice);
      setPushSupported(canPush);
    });

    const dismissedAt = Number(localStorage.getItem(DISMISS_INSTALL_KEY) || 0);
    const recentlyDismissed = Date.now() - dismissedAt < 5 * 24 * 60 * 60_000;

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      if (!standalone && !recentlyDismissed) {
        setTimeout(() => setShowInstallBanner(true), 2500);
      }
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setShowInstallBanner(false);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    if (iosDevice && !standalone && !recentlyDismissed) {
      setTimeout(() => setShowInstallBanner(true), 3500);
    }

    // 3. Push Notification capability, auto-sync if granted, & fast opt-in prompt
    if (canPush) {
      fetch("/api/push/vapid")
        .then((r) => r.json())
        .then(async (data: { configured?: boolean; publicKey?: string | null }) => {
          if (data?.configured && data.publicKey) {
            setVapidPublicKey(data.publicKey);
            if (Notification.permission === "granted") {
              try {
                const reg = await navigator.serviceWorker.ready;
                const existing = await reg.pushManager.getSubscription();
                const sub =
                  existing ||
                  (await reg.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: urlBase64ToUint8Array(data.publicKey),
                  }));
                const json = sub.toJSON();
                if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
                  await fetch("/api/push/subscribe", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      endpoint: json.endpoint,
                      keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
                    }),
                  });
                }
              } catch {
                // ignore background sync error
              }
            } else if (Notification.permission === "default") {
              const pushDismissedAt = Number(localStorage.getItem(DISMISS_PUSH_KEY) || 0);
              const pushDismissed = Date.now() - pushDismissedAt < 3 * 24 * 60 * 60_000;
              if (!pushDismissed) {
                setTimeout(() => setShowPushPrompt(true), 2200);
              }
            }
          }
        })
        .catch(() => undefined);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setIsInstalled(true);
        setShowInstallBanner(false);
      }
      setDeferredPrompt(null);
    } else if (isIos) {
      setShowIosGuide(true);
    }
  };

  const handleDismissInstall = () => {
    localStorage.setItem(DISMISS_INSTALL_KEY, String(Date.now()));
    setShowInstallBanner(false);
  };

  const handleEnablePush = async () => {
    if (!pushSupported || !vapidPublicKey) return;
    setSubscribing(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        localStorage.setItem(DISMISS_PUSH_KEY, String(Date.now()));
        setShowPushPrompt(false);
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      const sub =
        existing ||
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        }));
      const json = sub.toJSON();
      if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
        await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            endpoint: json.endpoint,
            keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
          }),
        });
        setPushSuccess(true);
        setTimeout(() => setShowPushPrompt(false), 1800);
      }
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <>
      {/* Intelligent Install Banner (Android/Desktop native prompt OR iOS A2HS) */}
      {!isInstalled && showInstallBanner && (deferredPrompt || isIos) ? (
        <div className="fixed bottom-20 left-3 right-3 z-40 mx-auto max-w-md rounded-2xl border border-white/15 bg-[#171412]/95 p-3.5 text-white shadow-2xl backdrop-blur-md sm:bottom-5 sm:left-auto sm:right-5">
          <div className="flex items-center gap-3">
            <div
              className="grid size-11 shrink-0 place-items-center rounded-xl text-white shadow-md"
              style={{ backgroundColor: primaryColor }}
            >
              <Flame className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold tracking-tight">Install {siteTitle} App</p>
              <p className="text-[11px] text-white/75">
                {isIos
                  ? "Add to your iPhone Home Screen for fast 1-tap ordering."
                  : "Faster loading, instant reorder & live order alerts."}
              </p>
            </div>
            <button
              type="button"
              onClick={handleInstallClick}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-white shadow-xs"
              style={{ backgroundColor: primaryColor }}
            >
              <Download className="size-3.5" />
              Install
            </button>
            <button
              type="button"
              onClick={handleDismissInstall}
              aria-label="Dismiss install prompt"
              className="rounded-lg p-1 text-white/50 hover:bg-white/10 hover:text-white"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Push Notification Opt-In Prompt */}
      {showPushPrompt && vapidPublicKey ? (
        <div
          className={`fixed bottom-20 left-3 right-3 z-40 mx-auto max-w-md rounded-2xl border border-stone-200 bg-white p-4 text-stone-900 shadow-2xl sm:bottom-5 ${
            !isInstalled && showInstallBanner && (deferredPrompt || isIos)
              ? "hidden sm:block sm:left-5 sm:right-auto"
              : "sm:left-auto sm:right-5"
          }`}
        >
          {pushSuccess ? (
            <div className="flex items-center gap-2.5 text-emerald-700">
              <CheckCircle2 className="size-5 shrink-0" />
              <p className="text-xs font-bold">Notifications enabled! You&apos;ll receive exclusive offers &amp; live order updates.</p>
            </div>
          ) : (
            <div className="flex items-start gap-3">
              <div
                className="grid size-10 shrink-0 place-items-center rounded-xl text-white"
                style={{ backgroundColor: primaryColor }}
              >
                <Bell className="size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold">Get Weekend Deals &amp; Order Alerts</p>
                <p className="mt-0.5 text-[11px] text-stone-600">
                  Be first to know about fresh kebab drops, 20% OFF promos, and when your order is ready.
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={subscribing}
                    onClick={handleEnablePush}
                    className="rounded-xl px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-60"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {subscribing ? "Enabling..." : "Allow Notifications"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      localStorage.setItem(DISMISS_PUSH_KEY, String(Date.now()));
                      setShowPushPrompt(false);
                    }}
                    className="rounded-xl px-2.5 py-1.5 text-xs font-semibold text-stone-500 hover:bg-stone-100"
                  >
                    Maybe Later
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* iOS Safari Add-to-Home-Screen Instructions Modal */}
      {showIosGuide ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-xs sm:items-center">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-stone-900 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="size-5" style={{ color: primaryColor }} />
                <h3 className="font-display text-base font-extrabold">Install on iPhone / iPad</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="rounded-full p-1 text-stone-400 hover:bg-stone-100"
              >
                <X className="size-4" />
              </button>
            </div>
            <ol className="mt-4 space-y-3 text-xs text-stone-700">
              <li className="flex items-start gap-2.5">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-stone-100 font-bold">1</span>
                <span>
                  Tap the <strong className="inline-flex items-center gap-1"><Share className="size-3.5" /> Share</strong> button in Safari&apos;s bottom toolbar.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-stone-100 font-bold">2</span>
                <span>Scroll down and tap <strong>&ldquo;Add to Home Screen&rdquo;</strong>.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-stone-100 font-bold">3</span>
                <span>Tap <strong>&ldquo;Add&rdquo;</strong> — {siteTitle} will open full-screen like a native app &amp; support push alerts!</span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="mt-5 h-10 w-full rounded-xl text-xs font-bold text-white"
              style={{ backgroundColor: primaryColor }}
            >
              Got It
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function PushPreferencesCard({ primaryColor }: { primaryColor: string }) {
  const [supported, setSupported] = useState(false);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);
  const [subscribedEndpoint, setSubscribedEndpoint] = useState<string | null>(null);
  const [prefs, setPrefs] = useState({
    offers: true,
    orders: true,
    newDishes: true,
    reminders: true,
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const ok = "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
    if (!ok) return;

    fetch("/api/push/vapid")
      .then((r) => r.json())
      .then((d: { configured?: boolean; publicKey?: string | null }) => {
        setSupported(true);
        if (d.configured && d.publicKey) setVapidPublicKey(d.publicKey);
      })
      .catch(() => setSupported(true));

    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => {
        if (sub) setSubscribedEndpoint(sub.endpoint);
      })
      .catch(() => undefined);
  }, []);

  if (!supported) return null;

  const handleToggleSubscribe = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      if (subscribedEndpoint) {
        const sub = await reg.pushManager.getSubscription();
        if (sub) await sub.unsubscribe();
        await fetch("/api/push/unsubscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: subscribedEndpoint }),
        });
        setSubscribedEndpoint(null);
        setMsg("Push notifications paused on this device.");
      } else if (vapidPublicKey) {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          setMsg("Permission blocked in browser settings.");
          return;
        }
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
        const json = sub.toJSON();
        if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
          await fetch("/api/push/subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              endpoint: json.endpoint,
              keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
              prefs,
            }),
          });
          setSubscribedEndpoint(json.endpoint);
          setMsg("Subscribed! You will receive live updates & offers.");
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePrefChange = async (key: keyof typeof prefs) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    if (subscribedEndpoint) {
      await fetch("/api/push/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: subscribedEndpoint, prefs: next }),
      }).catch(() => undefined);
    }
  };

  return (
    <div className="rounded-3xl border border-line bg-white p-6 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-extrabold text-ink">App &amp; Push Notifications</h3>
          <p className="text-xs text-muted">
            Choose which alerts you want to receive on this device.
          </p>
        </div>
        <button
          type="button"
          disabled={busy || (!subscribedEndpoint && !vapidPublicKey)}
          onClick={handleToggleSubscribe}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-50`}
          style={{ backgroundColor: subscribedEndpoint ? "#475569" : primaryColor }}
        >
          {subscribedEndpoint ? <BellOff className="size-3.5" /> : <Bell className="size-3.5" />}
          {subscribedEndpoint ? "Pause Notifications" : vapidPublicKey ? "Enable Push Alerts" : "Push Not Configured"}
        </button>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {[
          { key: "orders" as const, label: "Live Order Status Updates" },
          { key: "offers" as const, label: "Weekend Deals & Promo Offers" },
          { key: "newDishes" as const, label: "New Menu Launches" },
          { key: "reminders" as const, label: "Reorder & Loyalty Reminders" },
        ].map((item) => (
          <label
            key={item.key}
            className="flex items-center justify-between rounded-xl border border-line bg-canvas/50 px-3.5 py-2.5 text-xs font-semibold text-ink"
          >
            <span>{item.label}</span>
            <input
              type="checkbox"
              checked={prefs[item.key]}
              onChange={() => handlePrefChange(item.key)}
            />
          </label>
        ))}
      </div>

      {msg ? <p className="text-xs font-semibold text-emerald-700">{msg}</p> : null}
    </div>
  );
}
