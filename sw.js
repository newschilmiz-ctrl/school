/* You Nex Progressive Web App Service Worker */
const CACHE_NAME = "younex-pwa-v51";
const CORE_ASSETS = [
  "/",
  "/portal.html",
  "/institute.html",
  "/admission.html",
  "/results.html",
  "/student-app/",
  "/teacher-app/",
  "/style.css",
  "/landing.css",
  "/younex-auth.css",
  "/student-app/style.css",
  "/teacher-app/style.css",
  "/db-config.js",
  "/younex-loader.js",
  "/younex-pwa.js",
  "/demo-sandbox.js",
  "/modules/admission-helpers.js",
  "/modules/photo-capture-crop.js",
  "/modules/admission-confirm-letter.js",
  "/modules/attendance-utils.js",
  "/modules/live-monitor-utils.js",
  "/modules/omr-live-monitor.js",
  "/modules/omr-templates-extra.js",
  "/modules/exam-code-utils.js",
  "/modules/omr-scoring-utils.js",
  "/modules/quick-scanner.js",
  "/modules/print-viewer-utils.js",
  "/modules/print-viewer.js",
  "/modules/certificate-studio-utils.js",
  "/modules/certificate-studio.js",
  "/site.webmanifest",
  "/public/pwa-192x192.png",
  "/public/pwa-512x512.png",
  "/public/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(CORE_ASSETS.map((url) => cache.add(url)));
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Never cache Firebase RTDB / Cloudinary API writes or live streams
  if (
    url.hostname.includes("firebaseio.com") ||
    url.hostname.includes("googleapis.com") && url.pathname.includes("/v1") ||
    url.hostname.includes("cloudinary.com")
  ) {
    return;
  }

  // Cache-first for Google Fonts & static image/icon assets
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
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        }).catch(() => cached);
      })
    );
    return;
  }

  // Network-first with cache fallback for HTML, CSS, JS
  event.respondWith(
    fetch(req).then((res) => {
      if (res && res.status === 200 && url.origin === self.location.origin) {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((c) => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req).then((cached) => cached || caches.match("/")))
  );
});
