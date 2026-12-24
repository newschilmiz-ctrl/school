/* You Nex OMR Scanner — Dedicated Offline Service Worker (scope: /scanner-app/) */
const SCANNER_CACHE = "younex-scanner-pwa-v1";
const SCANNER_ASSETS = [
  "/scanner-app/",
  "/scanner-app/index.html",
  "/scanner-app/scanner.css",
  "/scanner-app/scanner-core.js",
  "/scanner-app/manifest.webmanifest",
  "/style.css",
  "/db-config.js",
  "/younex-otp.js",
  "/demo-sandbox.js",
  "/modules/omr-template-engine.js",
  "/modules/omr-scanner-engine.js",
  "/modules/live-monitor-utils.js",
  "/modules/omr-live-monitor.js",
  "/modules/omr-live-camera.js",
  "/modules/bseb-booklet-scanner.js",
  "/modules/exam-code-utils.js",
  "/modules/omr-scoring-utils.js",
  "/modules/full-exam-system.js",
  "/public/pwa-192x192.png",
  "/public/pwa-512x512.png",
  "/public/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SCANNER_CACHE)
      .then((cache) => Promise.allSettled(SCANNER_ASSETS.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("younex-scanner-pwa-") && k !== SCANNER_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Never cache Firebase live streams or Cloudinary APIs
  if (
    url.hostname.includes("firebaseio.com") ||
    (url.hostname.includes("googleapis.com") && url.pathname.includes("/v1")) ||
    url.hostname.includes("cloudinary.com")
  ) {
    return;
  }

  // Cache-first for fonts & static images
  if (
    url.hostname.includes("fonts.googleapis.com") ||
    url.hostname.includes("fonts.gstatic.com") ||
    /\.(png|jpg|jpeg|svg|webp|woff2?)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(SCANNER_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }).catch(() => cached);
      })
    );
    return;
  }

  // Network-first with offline cache fallback for HTML/JS/CSS
  event.respondWith(
    fetch(req).then((res) => {
      if (res && res.status === 200 && url.origin === self.location.origin) {
        const copy = res.clone();
        caches.open(SCANNER_CACHE).then((c) => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req).then((cached) => cached || caches.match("/scanner-app/")))
  );
});
