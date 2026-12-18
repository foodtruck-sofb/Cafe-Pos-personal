/* Ash & Flames Customer PWA Service Worker */
const CACHE_NAME = "af-pwa-v1";
const OFFLINE_URL = "/offline";
const PRECACHE_ASSETS = [
  OFFLINE_URL,
  "/pwa-icons/icon-192.png",
  "/pwa-icons/icon-512.png",
  "/brand/profile.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API calls, auth, admin, POS, KDS, or media streams
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/dashboard") ||
    url.pathname.startsWith("/pos") ||
    url.pathname.startsWith("/kitchen") ||
    url.pathname.startsWith("/orders") ||
    url.pathname.startsWith("/login") ||
    url.pathname.startsWith("/admin")
  ) {
    return;
  }

  // HTML navigations: Network first with offline fallback
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(async () => {
        const cached = await caches.match(OFFLINE_URL);
        return cached || new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain" } });
      }),
    );
    return;
  }

  // Static PWA assets & brand icons: Stale-while-revalidate
  if (
    url.pathname.startsWith("/pwa-icons/") ||
    url.pathname.startsWith("/brand/") ||
    url.pathname.startsWith("/_next/static/")
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        const networkFetch = fetch(req)
          .then((res) => {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      }),
    );
  }
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "ASH & FLAMES",
    body: "Fresh charcoal specials are live! Tap to order now.",
    icon: "/pwa-icons/icon-192.png",
    badge: "/pwa-icons/icon-96.png",
    image: undefined,
    url: "/onlineorders",
    campaignId: null,
    logId: null,
    tag: undefined,
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch {
    if (event.data) {
      payload.body = event.data.text();
    }
  }

  const options = {
    body: payload.body,
    icon: payload.icon || "/pwa-icons/icon-192.png",
    badge: payload.badge || "/pwa-icons/icon-96.png",
    ...(payload.image ? { image: payload.image } : {}),
    tag: payload.tag || (payload.campaignId ? `af-campaign-${payload.campaignId}` : "af-promo"),
    renotify: false,
    data: {
      url: payload.url || "/onlineorders",
      campaignId: payload.campaignId || null,
      logId: payload.logId || null,
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title || "ASH & FLAMES", options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetUrl = typeof data.url === "string" && data.url ? data.url : "/onlineorders";

  const trackClick = fetch("/api/push/click", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      campaignId: data.campaignId || null,
      logId: data.logId || null,
    }),
    keepalive: true,
  }).catch(() => undefined);

  const openOrFocus = self.clients
    .matchAll({ type: "window", includeUncontrolled: true })
    .then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client && client.url.includes(self.location.origin)) {
          if ("navigate" in client) {
            client.navigate(targetUrl).catch(() => undefined);
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    });

  event.waitUntil(Promise.all([trackClick, openOrFocus]));
});
