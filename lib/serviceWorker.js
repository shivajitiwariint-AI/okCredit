// Builds the /sw.js response. BUILD_VERSION changes on every deployment so
// browsers detect the new worker and prompt open tabs/PWAs to refresh.
export function serviceWorkerSource(buildVersion) {
  return `// Digital Khata service worker — versioned cache, explicit allowlist.
// Network-only for all authenticated/private/financial APIs.
const CACHE_VERSION = "dk-v3";
const BUILD_VERSION = ${JSON.stringify(buildVersion)};
const STATIC_CACHE = CACHE_VERSION + "-static";

const OFFLINE_URL = "/offline.html";

// Assets that are safe to cache (public, non-sensitive).
const PRECACHE = ["/manifest.json", OFFLINE_URL];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      try {
        await cache.addAll(PRECACHE);
      } catch (e) {
        // best effort; do not block install
      }
      // Activate the new version immediately so clients get fresh assets and
      // old versioned caches are removed on activate.
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith("dk-") && !k.startsWith(CACHE_VERSION))
          .map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".jpg") ||
    url.pathname.endsWith(".jpeg") ||
    url.pathname.endsWith(".svg") ||
    url.pathname.endsWith(".webp") ||
    url.pathname.endsWith(".woff") ||
    url.pathname.endsWith(".woff2") ||
    url.pathname.endsWith(".ttf") ||
    url.pathname.endsWith(".otf") ||
    url.pathname === "/manifest.json" ||
    url.pathname === "/favicon.ico" ||
    url.pathname.startsWith("/favicon-")
  );
}

function isContentHashed(url) {
  return (
    url.pathname.startsWith("/_next/static/chunks/") ||
    url.pathname.startsWith("/_next/static/css/") ||
    url.pathname.startsWith("/_next/static/media/")
  );
}

function isPublicNavigation(url) {
  return (
    url.pathname === "/login" ||
    url.pathname === "/register" ||
    url.pathname === "/reset-password"
  );
}

function isApi(url) {
  return url.pathname.startsWith("/api/");
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Only handle same-origin
  if (url.origin !== self.location.origin) return;

  // Network-only: mutations and all API routes (auth, financial, etc.)
  if (req.method !== "GET" || isApi(url)) {
    return; // let browser handle normally (network)
  }

  // Authenticated HTML / RSC responses: network only (do not cache)
  const accept = req.headers.get("accept") || "";
  const isRsc =
    req.headers.get("rsc") === "1" || accept.includes("text/x-component");
  if (isRsc) return;

  // Cache-first for content-hashed static JS/CSS/media.
  if (isContentHashed(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_CACHE);
        const cached = await cache.match(req);
        if (cached) return cached;
        const res = await fetch(req);
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      })(),
    );
    return;
  }

  // Stale-while-revalidate for other public static assets (icons, manifest,
  // fonts) so refreshed versions propagate on the next load without blocking.
  if (isStaticAsset(url)) {
    const network = fetch(req).then((res) => {
      if (res && res.ok) {
        return caches
          .open(STATIC_CACHE)
          .then((cache) => cache.put(req, res.clone()))
          .then(() => res);
      }
      return res;
    });
    event.waitUntil(network.catch(() => {}));
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_CACHE);
        const cached = await cache.match(req);
        if (cached) return cached;
        return network;
      })(),
    );
    return;
  }

  // Public navigation: network first with offline fallback
  if (req.mode === "navigate") {
    if (isPublicNavigation(url)) {
      event.respondWith(
        (async () => {
          try {
            const res = await fetch(req);
            return res;
          } catch (e) {
            const cache = await caches.open(STATIC_CACHE);
            const cached = await cache.match(OFFLINE_URL);
            return cached || new Response("Offline", { status: 503 });
          }
        })(),
      );
      return;
    }
    // Authenticated navigation: network only, offline fallback page on failure
    event.respondWith(
      (async () => {
        try {
          return await fetch(req);
        } catch (e) {
          const cache = await caches.open(STATIC_CACHE);
          const cached = await cache.match(OFFLINE_URL);
          return cached || new Response("Offline", { status: 503 });
        }
      })(),
    );
    return;
  }

  // Default: network only
});

// Update available message channel
self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});
`;
}
