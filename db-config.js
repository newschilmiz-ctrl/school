/* =========================================================================
   YOU NEX CENTRALIZED DATABASE & CONNECTION LAYER (db-config.js)
   Single source of truth for Firebase RTDB, Auth, Media Uploads & Security
   Every portal (Landing, Admin ERP, Teacher App, Student App, Super Admin,
   Admission Form, Legal Pages) connects through window.YouNexDB.
   ========================================================================= */
(function (global) {
  "use strict";

  const FIREBASE_CONFIG = {
    apiKey: "AIzaSyBBlcGbah8RGgdLayczXbHpx7bXU-LgsWM",
    authDomain: "coinapp-aba24.firebaseapp.com",
    databaseURL: "https://coinapp-aba24-default-rtdb.firebaseio.com",
    projectId: "coinapp-aba24",
    storageBucket: "coinapp-aba24.firebasestorage.app",
    messagingSenderId: "888352378463",
    appId: "1:888352378463:web:5370580834c4f9023555ea"
  };

  const DB_URL = FIREBASE_CONFIG.databaseURL;
  const SAAS_ROOT = "edusaas_v1";
  const TENANT_ROOT = "edusaas_tenants";

  const MEDIA_CONFIG = {
    cloudName: "dckmi2k1j",
    uploadPreset: "rs arts",
    maxImageMB: 6,
    maxDocMB: 12,
    allowedImageTypes: ["image/jpeg", "image/png", "image/webp", "image/gif"],
    allowedDocTypes: [
      "image/jpeg", "image/png", "image/webp", "image/gif",
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ]
  };

  let _app = null;
  let _db = null;
  let _auth = null;

  function ensureApp() {
    if (_app) return _app;
    if (typeof global.firebase === "undefined") return null;
    _app = global.firebase.apps && global.firebase.apps.length
      ? global.firebase.app()
      : global.firebase.initializeApp(FIREBASE_CONFIG);
    return _app;
  }

  function getDB() {
    if (_db) return _db;
    const app = ensureApp();
    if (!app || typeof global.firebase.database !== "function") return null;
    _db = global.firebase.database();
    return _db;
  }

  function getAuth() {
    if (_auth) return _auth;
    const app = ensureApp();
    if (!app || typeof global.firebase.auth !== "function") return null;
    _auth = global.firebase.auth();
    return _auth;
  }

  function ref(path) {
    const db = getDB();
    if (!db) throw new Error("Firebase Database SDK is not loaded.");
    return db.ref(path);
  }

  function saasRef(subpath) {
    return ref(subpath ? `${SAAS_ROOT}/${subpath}` : SAAS_ROOT);
  }

  function tenantRef(tenantId, subpath) {
    const cleanTid = String(tenantId || "").trim().toUpperCase();
    return ref(subpath ? `${TENANT_ROOT}/${cleanTid}/${subpath}` : `${TENANT_ROOT}/${cleanTid}`);
  }

  async function fetchJson(path) {
    const cleanPath = String(path || "").replace(/^\/+/, "").replace(/\.json$/, "");
    const res = await fetch(`${DB_URL}/${cleanPath}.json`);
    if (!res.ok) throw new Error(`Database request failed (HTTP ${res.status})`);
    return await res.json();
  }

  const PHOTO_TARGET_KB = 5;
  const NOTES_TARGET_KB = 30;
  const PHOTO_MAX_DIM = 220;
  const NOTES_MAX_DIM = 1000;

  function extractCloudinaryPublicId(rawUrl) {
    const s = String(rawUrl || "").trim();
    if (!s) return "";
    // Accept raw public_id directly if not a URL
    if (!/^https?:\/\//i.test(s)) {
      return /^[A-Za-z0-9_./-]{2,180}$/.test(s) && !s.includes("..") ? s : "";
    }
    try {
      const lowerRaw = s.toLowerCase();
      if (lowerRaw.includes("..") || lowerRaw.includes("%2e%2e")) return "";
      const u = new URL(s);
      const host = u.hostname.toLowerCase();
      if (host !== "res.cloudinary.com" && host !== "cloudinary.com" && !host.endsWith(".cloudinary.com")) return "";
      const marker = "/upload/";
      const idx = u.pathname.indexOf(marker);
      if (idx === -1) return "";
      let rest = u.pathname.slice(idx + marker.length);
      // Strip optional transformation segments before version or asset id
      const parts = rest.split("/").filter(Boolean);
      let startIdx = 0;
      const vIdx = parts.findIndex((p) => /^v\d+$/.test(p));
      if (vIdx >= 0) {
        startIdx = vIdx + 1;
      } else {
        while (startIdx < parts.length - 1 && /^[a-z]{1,4}_[^/]+/.test(parts[startIdx])) {
          startIdx++;
        }
      }
      const idPath = parts.slice(startIdx).join("/");
      const noExt = idPath.replace(/\.[a-z0-9]{2,5}$/i, "");
      if (!noExt) return "";
      const decoded = decodeURIComponent(noExt);
      if (!decoded || decoded.includes("..") || !/^[A-Za-z0-9_./-]{2,180}$/.test(decoded)) return "";
      return decoded;
    } catch (_) {
      return "";
    }
  }

  function compressCanvas(canvas, targetKB = PHOTO_TARGET_KB, fileName = "upload.jpg", minDim = 84) {
    return new Promise((resolve) => {
      if (!canvas || !canvas.width || !canvas.height) return resolve(null);
      const maxBytes = Math.max(1024, Number(targetKB || PHOTO_TARGET_KB) * 1024);
      const outName = String(fileName || "upload.jpg").replace(/\.\w+$/, ".jpg");
      const qualities = [0.84, 0.72, 0.60, 0.48, 0.36, 0.26, 0.18];
      let work = canvas;
      let bestBlob = null;

      const encode = (cv, q) => new Promise((res) => {
        try { cv.toBlob((b) => res(b), "image/jpeg", q); } catch (_) { res(null); }
      });

      (async () => {
        for (let pass = 0; pass < 7; pass++) {
          for (let i = 0; i < qualities.length; i++) {
            const blob = await encode(work, qualities[i]);
            if (!blob) continue;
            if (!bestBlob || blob.size < bestBlob.size) bestBlob = blob;
            if (blob.size <= maxBytes) {
              return resolve(new File([blob], outName, { type: "image/jpeg" }));
            }
          }
          const nextW = Math.round(work.width * 0.8);
          const nextH = Math.round(work.height * 0.8);
          if (Math.max(nextW, nextH) < minDim) break;
          const small = document.createElement("canvas");
          small.width = Math.max(48, nextW);
          small.height = Math.max(48, nextH);
          const sctx = small.getContext("2d");
          sctx.fillStyle = "#ffffff";
          sctx.fillRect(0, 0, small.width, small.height);
          sctx.imageSmoothingEnabled = true;
          sctx.imageSmoothingQuality = "high";
          sctx.drawImage(work, 0, 0, small.width, small.height);
          work = small;
        }
        resolve(bestBlob ? new File([bestBlob], outName, { type: "image/jpeg" }) : null);
      })();
    });
  }

  function compressImage(file, maxDim = NOTES_MAX_DIM, targetKB = NOTES_TARGET_KB, preserveTransparency = false) {
    return new Promise(resolve => {
      if (!file || !file.type || !file.type.startsWith("image/")) return resolve(file);
      if (preserveTransparency && file.type === "image/png") return resolve(file);
      const reader = new FileReader();
      reader.onload = e => {
        const img = new Image();
        img.onload = async () => {
          let w = img.width, h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) { h = Math.max(1, Math.round((h * maxDim) / w)); w = maxDim; }
            else { w = Math.max(1, Math.round((w * maxDim) / h)); h = maxDim; }
          }
          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          const ctx = c.getContext("2d");
          // Solid white backdrop prevents black artifacts on transparent PNG/WebP
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(img, 0, 0, w, h);

          const minDim = Number(targetKB) <= 8 ? 84 : 260;
          const out = await compressCanvas(c, targetKB, file.name || "upload.jpg", minDim);
          resolve(out || file);
        };
        img.onerror = () => resolve(file);
        img.src = e.target.result;
      };
      reader.onerror = () => resolve(file);
      reader.readAsDataURL(file);
    });
  }

  async function uploadFileWithMeta(file, opts = {}) {
    if (!file) throw new Error("No file selected");
    const isImage = file.type && file.type.startsWith("image/");
    const maxMB = isImage ? MEDIA_CONFIG.maxImageMB : MEDIA_CONFIG.maxDocMB;
    if (file.size > maxMB * 1024 * 1024) {
      throw new Error(`File size ${maxMB}MB se zyada hai. Chhoti file chunein.`);
    }
    const allowed = opts.imagesOnly ? MEDIA_CONFIG.allowedImageTypes : MEDIA_CONFIG.allowedDocTypes;
    if (file.type && allowed.length && !allowed.includes(file.type)) {
      throw new Error("Unsupported file format. Sirf JPG, PNG, WEBP, ya PDF upload karein.");
    }

    const loader = opts.silent ? null : global.YouNexLoader;
    const baseLabel = opts.label || (isImage ? "Uploading image..." : "Uploading file...");
    if (loader && typeof loader.startTask === "function") {
      loader.startTask(isImage && opts.compress !== false ? "Optimizing image..." : baseLabel, {
        determinate: true,
        initialPct: 8
      });
    }

    try {
      const shouldCompress = opts.compress !== false && isImage;
      const finalFile = shouldCompress
        ? await compressImage(file, opts.maxDim || NOTES_MAX_DIM, opts.targetKB || NOTES_TARGET_KB, Boolean(opts.preserveTransparency))
        : file;

      if (loader && typeof loader.updateTask === "function") {
        loader.updateTask(18, baseLabel);
      }

      const fd = new FormData();
      fd.append("file", finalFile);
      fd.append("upload_preset", MEDIA_CONFIG.uploadPreset);
      if (opts.folder) fd.append("folder", String(opts.folder).replace(/[^a-zA-Z0-9/_-]/g, ""));
      const endpoint = isImage ? "image/upload" : "auto/upload";
      const url = `https://api.cloudinary.com/v1_1/${MEDIA_CONFIG.cloudName}/${endpoint}`;

      const data = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", url, true);
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            const pct = 18 + Math.round((ev.loaded / ev.total) * 78);
            if (loader && typeof loader.updateTask === "function") {
              loader.updateTask(Math.min(96, pct), baseLabel);
            }
            if (typeof opts.onProgress === "function") {
              try { opts.onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100))); } catch (_) {}
            }
          }
        };
        xhr.onload = () => {
          let parsed = {};
          try { parsed = JSON.parse(xhr.responseText || "{}"); } catch (_) {}
          if (xhr.status >= 200 && xhr.status < 300 && parsed.secure_url) {
            resolve(parsed);
          } else {
            reject(new Error(parsed.error ? parsed.error.message : `Upload failed (HTTP ${xhr.status})`));
          }
        };
        xhr.onerror = () => reject(new Error("Network error while uploading file."));
        xhr.ontimeout = () => reject(new Error("Upload timed out. Please try again."));
        xhr.timeout = 45000;
        xhr.send(fd);
      });

      if (loader && typeof loader.endTask === "function") {
        loader.endTask("Upload Complete");
      }
      return {
        url: data.secure_url,
        publicId: data.public_id || extractCloudinaryPublicId(data.secure_url),
        sizeBytes: Number(finalFile.size || data.bytes || 0),
        sizeKB: Number((Number(finalFile.size || data.bytes || 0) / 1024).toFixed(1))
      };
    } catch (err) {
      if (loader && typeof loader.failTask === "function") {
        loader.failTask();
      }
      throw err;
    }
  }

  async function uploadFile(file, opts = {}) {
    const res = await uploadFileWithMeta(file, opts);
    return res.url;
  }

  /* Securely deletes a replaced Cloudinary image via the server-side Google Apps Script endpoint.
     API Key & Secret live exclusively in Apps Script Script Properties (never in browser code). */
  async function deleteCloudinaryAsset(publicIdOrUrl, opts = {}) {
    const publicId = extractCloudinaryPublicId(publicIdOrUrl);
    if (!publicId) return { ok: false, deleted: false, reason: "invalid_public_id" };
    if (opts.isDemo) return { ok: true, deleted: false, reason: "demo_skipped" };

    let scriptUrl = String(opts.scriptUrl || "").trim();
    if (!scriptUrl && global.YouNexOtp && typeof global.YouNexOtp.getConfig === "function") {
      try {
        const cfg = await global.YouNexOtp.getConfig(false);
        if (cfg && cfg.scriptUrl) scriptUrl = String(cfg.scriptUrl).trim();
      } catch (_) {}
    }
    if (!scriptUrl) {
      return { ok: false, deleted: false, reason: "backend_endpoint_not_configured", publicId };
    }
    if (global.YouNexOtp && typeof global.YouNexOtp.isValidScriptUrl === "function" && !global.YouNexOtp.isValidScriptUrl(scriptUrl)) {
      return { ok: false, deleted: false, reason: "invalid_backend_url", publicId };
    }

    try {
      const resp = await fetch(scriptUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "delete_cloudinary_asset",
          publicId,
          cloudName: MEDIA_CONFIG.cloudName,
          tenantId: String(opts.tenantId || "").trim().toUpperCase()
        })
      });
      const json = await resp.json().catch(() => ({}));
      return {
        ok: Boolean(json && json.ok),
        deleted: Boolean(json && json.deleted),
        publicId,
        reason: (json && (json.result || json.error || json.reason)) || (resp.ok ? "ok" : `http_${resp.status}`)
      };
    } catch (err) {
      return { ok: false, deleted: false, publicId, reason: err?.message || "network_error" };
    }
  }

  /* --- UNIFIED PIN SECURITY ENGINE ---
     Ensures every portal (Admin, Teacher, Student) enforces a Security PIN.
     If a custom PIN is saved on the profile, it is required.
     Otherwise, the last 4 digits of the registered mobile number (or fallback Roll No)
     serve as the default PIN so existing users are protected immediately without lockouts. */
  function deriveDefaultPin(mobile, fallback = "") {
    const digits = String(mobile || "").replace(/\D/g, "");
    if (digits.length >= 4) return digits.slice(-4);
    const fb = String(fallback || "").trim();
    return fb ? fb.slice(-4) : "";
  }

  function verifyPin(inputPin, customPin, mobile = "", fallback = "") {
    const entered = String(inputPin ?? "").trim();
    const custom = String(customPin ?? "").trim();
    if (custom) {
      return { ok: entered === custom, isCustom: true };
    }
    const defPin = deriveDefaultPin(mobile, fallback);
    if (!defPin) {
      return { ok: entered.length >= 4, isCustom: false };
    }
    return { ok: entered === defPin, isCustom: false };
  }

  /* Safe external link opener (avoids blocked window.open popups in iframes/WebViews) */
  function safeOpenExternal(url) {
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 100);
  }

  /* Strips answer keys & explanations from active online CBT tests before submission */
  function sanitizeQuestionsForAttempt(questions) {
    const list = Array.isArray(questions) ? questions : Object.values(questions || {});
    return list.map((q, idx) => ({
      _idx: idx,
      type: q.type || "mcq",
      section: q.section || "General",
      q: q.q || "",
      A: q.A || "",
      B: q.B || "",
      C: q.C || "",
      D: q.D || "",
      marks: Number(q.marks || 1)
    }));
  }

  /* Deterministic seeded shuffle so each student gets a consistent shuffled order */
  function seededShuffle(arr, seedStr) {
    const out = arr.slice();
    let h = 2166136261;
    const s = String(seedStr || "younex");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    for (let i = out.length - 1; i > 0; i--) {
      h = Math.imul(h ^ (h >>> 15), 2246822507);
      const j = (h >>> 0) % (i + 1);
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  /* =========================================================================
     CUSTOM DOMAIN MAPPING & WHITE-LABEL BRANDING RESOLVER
     Maps any coaching custom domain (e.g. portal.sharmacoaching.in) or
     ?domain= preview param to its Tenant ID & institute branding automatically.
     ========================================================================= */
  const CORE_PLATFORM_HOSTS = [
    "localhost", "127.0.0.1", "0.0.0.0",
    "sarkarisetu.site", "www.sarkarisetu.site",
    "admin.sarkarisetu.site", "sscgd.sarkarisetu.site"
  ];

  function sanitizeDomainKey(host) {
    return String(host || "")
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/\/.*$/, "")
      .replace(/:\d+$/, "")
      .replace(/[^a-z0-9.-]/g, "")
      .replace(/\./g, "_");
  }

  function isPlatformCoreHost(host) {
    const h = String(host || "").trim().toLowerCase().replace(/:\d+$/, "");
    if (!h) return true;
    if (CORE_PLATFORM_HOSTS.includes(h)) return true;
    if (h.endsWith(".run.app") || h.endsWith(".vercel.app") || h.endsWith(".web.app") || h.endsWith(".firebaseapp.com")) {
      return true;
    }
    return false;
  }

  function isWhiteLabelTenant(tenantMeta) {
    return Boolean(tenantMeta && tenantMeta.customDomain && tenantMeta.customDomainStatus === "Active");
  }

  let _domainPromise = null;
  function resolveCustomDomain(forceHost) {
    if (_domainPromise && !forceHost) return _domainPromise;
    const run = async () => {
      try {
        const params = new URLSearchParams(global.location.search || "");
        const previewHost = (forceHost || params.get("domain") || "").trim().toLowerCase();
        const actualHost = (global.location.hostname || "").trim().toLowerCase();
        const targetHost = previewHost || (!isPlatformCoreHost(actualHost) ? actualHost : "");
        if (!targetHost) {
          global.YouNexDomain = { matched: false, domain: "", tenantId: "", tenantMeta: null };
          return global.YouNexDomain;
        }
        const key = sanitizeDomainKey(targetHost);
        const mapping = await fetchJson(`${SAAS_ROOT}/customDomains/${key}`);
        if (!mapping || !mapping.tenantId || mapping.status === "Disabled") {
          global.YouNexDomain = { matched: false, domain: targetHost, tenantId: "", tenantMeta: null };
          return global.YouNexDomain;
        }
        const tenantMeta = await fetchJson(`${SAAS_ROOT}/coachings/${mapping.tenantId}`);
        global.YouNexDomain = {
          matched: true,
          domain: mapping.domain || targetHost,
          tenantId: mapping.tenantId,
          defaultPortal: mapping.defaultPortal || "institute",
          status: mapping.status || "Active",
          tenantMeta: tenantMeta || { id: mapping.tenantId, name: mapping.coachingName || mapping.tenantId }
        };
        return global.YouNexDomain;
      } catch (_) {
        global.YouNexDomain = { matched: false, domain: "", tenantId: "", tenantMeta: null };
        return global.YouNexDomain;
      }
    };
    const p = run();
    if (!forceHost) _domainPromise = p;
    return p;
  }

  async function applyWhiteLabelBranding(opts = {}) {
    const resolved = await resolveCustomDomain();
    if (!resolved || !resolved.matched || !resolved.tenantId) return resolved;

    const meta = resolved.tenantMeta || {};
    const tidEl = opts.tenantInputId ? document.getElementById(opts.tenantInputId) : null;
    if (tidEl) {
      tidEl.value = resolved.tenantId;
      tidEl.readOnly = true;
      tidEl.style.background = "#f1f5f9";
      tidEl.title = `Mapped automatically to ${resolved.domain}`;
    }

    if (meta.name) {
      document.title = `${meta.name} — ${opts.portalSuffix || "Portal"}`;
      document.querySelectorAll(".yn-brand-title, [data-wl-brand-name]").forEach((el) => {
        el.textContent = meta.name;
      });
      document.querySelectorAll(".yn-kicker").forEach((el) => {
        el.textContent = `${meta.name} · ${opts.portalSuffix || "Official Portal"}`;
      });
      document.querySelectorAll(".yn-auth-footer").forEach((el) => {
        el.textContent = `${meta.name}${meta.city ? " · " + meta.city : ""} — Official ${opts.portalSuffix || "Portal"}`;
      });
    }
    if (meta.logoUrl) {
      document.querySelectorAll("img.yn-brand-logo, .yn-brand-logo img, [data-wl-brand-logo]").forEach((img) => {
        img.src = meta.logoUrl;
        img.alt = meta.name || "Institute Logo";
        img.style.maxHeight = "38px";
        img.style.objectFit = "contain";
      });
    } else if (meta.name) {
      document.querySelectorAll("img.yn-brand-logo").forEach((img) => {
        img.style.display = "none";
        if (img.nextElementSibling) {
          img.nextElementSibling.textContent = meta.name;
          img.nextElementSibling.style.display = "inline";
        }
      });
    }
    return resolved;
  }

  /* =========================================================================
     YOU NEX UNIFIED EMAIL AUTH & HASHED TENANT DIRECTORY (window.YouNexAuth)
     - Zero Tenant ID required on login (auto-detects coaching via SHA-256 email hash)
     - PBKDF2-SHA256 salted password hashing (never stores plaintext passwords)
     - Multi-institute picker when one email belongs to multiple coachings
     ========================================================================= */
  function normalizeEmail(email) {
    return String(email || "").trim().toLowerCase();
  }

  function isValidEmail(email) {
    const e = normalizeEmail(email);
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 160;
  }

  function bytesToHex(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i++) {
      out += bytes[i].toString(16).padStart(2, "0");
    }
    return out;
  }

  function hexToBytes(hex) {
    const clean = String(hex || "").replace(/[^a-f0-9]/gi, "");
    const out = new Uint8Array(Math.floor(clean.length / 2));
    for (let i = 0; i < out.length; i++) {
      out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }

  function constantTimeEqualHex(a, b) {
    const sa = String(a || "");
    const sb = String(b || "");
    if (!sa || sa.length !== sb.length) return false;
    let diff = 0;
    for (let i = 0; i < sa.length; i++) {
      diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
    }
    return diff === 0;
  }

  // Deterministic pure-JS SHA-256 fallback for environments where crypto.subtle is unavailable
  function sha256FallbackHex(ascii) {
    const rightRotate = (value, amount) => (value >>> amount) | (value << (32 - amount));
    const maxWord = Math.pow(2, 32);
    const words = [];
    const utf8 = unescape(encodeURIComponent(String(ascii)));
    const bitLen = utf8.length * 8;
    const hash = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const k = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    const msg = utf8 + "\x80";
    for (let i = 0; i < msg.length; i++) {
      words[i >> 2] |= msg.charCodeAt(i) << ((3 - (i % 4)) * 8);
    }
    const totalWords = (((msg.length + 8) >> 6) + 1) * 16;
    while (words.length < totalWords - 2) words.push(0);
    words[totalWords - 2] = Math.floor(bitLen / maxWord);
    words[totalWords - 1] = bitLen >>> 0;
    const w = new Array(64);
    for (let j = 0; j < words.length; j += 16) {
      for (let i = 0; i < 16; i++) w[i] = words[j + i] | 0;
      for (let i = 16; i < 64; i++) {
        const s0 = rightRotate(w[i - 15], 7) ^ rightRotate(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rightRotate(w[i - 2], 17) ^ rightRotate(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, h] = hash;
      for (let i = 0; i < 64; i++) {
        const S1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + k[i] + w[i]) | 0;
        const S0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }
      hash[0] = (hash[0] + a) | 0; hash[1] = (hash[1] + b) | 0;
      hash[2] = (hash[2] + c) | 0; hash[3] = (hash[3] + d) | 0;
      hash[4] = (hash[4] + e) | 0; hash[5] = (hash[5] + f) | 0;
      hash[6] = (hash[6] + g) | 0; hash[7] = (hash[7] + h) | 0;
    }
    return hash.map(x => (x >>> 0).toString(16).padStart(8, "0")).join("");
  }

  async function sha256Hex(str) {
    const text = String(str || "");
    if (global.crypto && global.crypto.subtle && typeof TextEncoder !== "undefined") {
      const buf = await global.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
      return bytesToHex(new Uint8Array(buf));
    }
    return sha256FallbackHex(text);
  }

  async function hashEmail(email) {
    const clean = normalizeEmail(email);
    if (!isValidEmail(clean)) return "";
    return await sha256Hex("yn_email_v1|" + clean);
  }

  async function hashPassword(password) {
    const pwd = String(password || "");
    if (pwd.length < 6) {
      throw new Error("Password kam se kam 6 characters ka hona chahiye.");
    }
    const salt = new Uint8Array(16);
    if (global.crypto && global.crypto.getRandomValues) {
      global.crypto.getRandomValues(salt);
    } else {
      for (let i = 0; i < salt.length; i++) salt[i] = Math.floor(Math.random() * 256);
    }
    const saltHex = bytesToHex(salt);
    if (global.crypto && global.crypto.subtle && typeof TextEncoder !== "undefined") {
      const iterations = 100000;
      const keyMat = await global.crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(pwd),
        { name: "PBKDF2" },
        false,
        ["deriveBits"]
      );
      const bits = await global.crypto.subtle.deriveBits(
        { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
        keyMat,
        256
      );
      return `pbkdf2_sha256$${iterations}$${saltHex}$${bytesToHex(new Uint8Array(bits))}`;
    }
    let acc = saltHex + "|" + pwd;
    for (let i = 0; i < 1200; i++) acc = sha256FallbackHex(acc + "|" + saltHex);
    return `sha256_iter$1200$${saltHex}$${acc}`;
  }

  async function verifyPassword(password, storedHash) {
    const pwd = String(password || "");
    const raw = String(storedHash || "").trim();
    if (!pwd || !raw) return false;
    const parts = raw.split("$");
    if (parts.length !== 4) return false;
    const [scheme, iterStr, saltHex, expectedHex] = parts;
    const iterations = Number(iterStr || 0);
    if (!saltHex || !expectedHex || iterations < 100) return false;

    if (scheme === "pbkdf2_sha256" && global.crypto && global.crypto.subtle && typeof TextEncoder !== "undefined") {
      const salt = hexToBytes(saltHex);
      const keyMat = await global.crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(pwd),
        { name: "PBKDF2" },
        false,
        ["deriveBits"]
      );
      const bits = await global.crypto.subtle.deriveBits(
        { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
        keyMat,
        256
      );
      return constantTimeEqualHex(bytesToHex(new Uint8Array(bits)), expectedHex);
    }
    if (scheme === "sha256_iter") {
      let acc = saltHex + "|" + pwd;
      for (let i = 0; i < iterations; i++) acc = sha256FallbackHex(acc + "|" + saltHex);
      return constantTimeEqualHex(acc, expectedHex);
    }
    return false;
  }

  function makeEntryKey(tenantId, portal, accountId) {
    const clean = (s) => String(s || "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
    return `${clean(String(tenantId || "").toUpperCase())}__${clean(portal)}__${clean(accountId)}`;
  }

  async function registerAccount(record) {
    if (!record || !isValidEmail(record.email) || !record.tenantId || !record.portal || !record.accountId) return false;
    const db = getDB();
    if (!db) return false;
    try {
      const emailHash = await hashEmail(record.email);
      const tid = String(record.tenantId).trim().toUpperCase();
      const portal = String(record.portal).trim().toLowerCase();
      const entryKey = makeEntryKey(tid, portal, record.accountId);
      const now = Date.now();
      const entryPayload = {
        tenantId: tid,
        coachingName: String(record.coachingName || tid).trim().slice(0, 120),
        portal,
        role: String(record.role || portal).trim().slice(0, 48),
        accountId: String(record.accountId).trim().slice(0, 80),
        name: String(record.name || "").trim().slice(0, 100),
        admNo: String(record.admNo || "").trim().slice(0, 40),
        status: String(record.status || "Active").trim().slice(0, 24),
        updatedAt: now
      };
      await Promise.all([
        db.ref(`${SAAS_ROOT}/authDirectory/${emailHash}/updatedAt`).set(now),
        db.ref(`${SAAS_ROOT}/authDirectory/${emailHash}/entries/${entryKey}`).set(entryPayload)
      ]);
      return true;
    } catch (_) {
      return false;
    }
  }

  async function unregisterAccount(record) {
    if (!record || !isValidEmail(record.email) || !record.tenantId || !record.portal || !record.accountId) return false;
    const db = getDB();
    if (!db) return false;
    try {
      const emailHash = await hashEmail(record.email);
      const entryKey = makeEntryKey(record.tenantId, record.portal, record.accountId);
      await db.ref(`${SAAS_ROOT}/authDirectory/${emailHash}/entries/${entryKey}`).remove();
      return true;
    } catch (_) {
      return false;
    }
  }

  async function syncTenantDirectory(tenantId, tenantMeta, tenantData) {
    const tid = String(tenantId || "").trim().toUpperCase();
    if (!tid) return 0;
    const coachingName = (tenantMeta && tenantMeta.name) || tid;
    const jobs = [];
    if (tenantMeta && isValidEmail(tenantMeta.email)) {
      jobs.push(registerAccount({
        email: tenantMeta.email,
        tenantId: tid,
        coachingName,
        portal: "admin",
        role: "Owner Admin",
        accountId: "OWNER",
        name: tenantMeta.owner || "Owner Admin",
        status: tenantMeta.status === "Suspended" ? "Inactive" : "Active"
      }));
    }
    const staffMap = (tenantData && tenantData.staff) || {};
    Object.entries(staffMap).forEach(([k, st]) => {
      if (st && isValidEmail(st.email)) {
        jobs.push(registerAccount({
          email: st.email,
          tenantId: tid,
          coachingName,
          portal: "admin",
          role: st.role || "Branch Manager",
          accountId: st.id || k,
          name: st.name || st.role || "Staff",
          status: st.status || "Active"
        }));
      }
    });
    const teachersMap = (tenantData && tenantData.teachers) || {};
    Object.entries(teachersMap).forEach(([k, t]) => {
      if (t && isValidEmail(t.email)) {
        jobs.push(registerAccount({
          email: t.email,
          tenantId: tid,
          coachingName,
          portal: "teacher",
          role: "Teacher",
          accountId: t.id || k,
          name: t.name || "Teacher",
          status: t.status || "Active"
        }));
      }
    });
    const studentsMap = (tenantData && tenantData.students) || {};
    Object.entries(studentsMap).forEach(([k, s]) => {
      if (s && isValidEmail(s.email)) {
        const isInactive = s.status === "Archived" || s.status === "Inactive" || s.appAccess === "Disabled";
        jobs.push(registerAccount({
          email: s.email,
          tenantId: tid,
          coachingName,
          portal: "student",
          role: "Student",
          accountId: s.id || k,
          name: s.name || "Student",
          admNo: s.admNo || "",
          status: isInactive ? "Inactive" : "Active"
        }));
      }
    });
    if (!jobs.length) return 0;
    const results = await Promise.all(jobs);
    return results.filter(Boolean).length;
  }

  async function syncAllCoachingsDirectory(onProgress) {
    const db = getDB();
    if (!db) throw new Error("Firebase database not initialized.");
    const coachSnap = await db.ref(`${SAAS_ROOT}/coachings`).once("value");
    const coachings = coachSnap.val() || {};
    const list = Object.values(coachings).filter(c => c && c.id);
    let totalSynced = 0;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      const [staffSnap, teaSnap, stuSnap] = await Promise.all([
        db.ref(`${TENANT_ROOT}/${c.id}/staff`).once("value"),
        db.ref(`${TENANT_ROOT}/${c.id}/teachers`).once("value"),
        db.ref(`${TENANT_ROOT}/${c.id}/students`).once("value")
      ]);
      const count = await syncTenantDirectory(c.id, c, {
        staff: staffSnap.val() || {},
        teachers: teaSnap.val() || {},
        students: stuSnap.val() || {}
      });
      totalSynced += count;
      if (typeof onProgress === "function") {
        onProgress({ done: i + 1, total: list.length, synced: totalSynced, coachingName: c.name || c.id });
      }
    }
    return { coachings: list.length, synced: totalSynced };
  }

  async function _fallbackScanTenant(tid, cleanEmail, portal) {
    const cleanTid = String(tid || "").trim().toUpperCase();
    if (!cleanTid) return [];
    const coach = await fetchJson(`${SAAS_ROOT}/coachings/${cleanTid}`).catch(() => null);
    if (!coach) return [];
    const coachingName = coach.name || cleanTid;
    const hits = [];

    if (portal === "admin") {
      if (normalizeEmail(coach.email) === cleanEmail) {
        const rec = {
          tenantId: cleanTid, coachingName, portal: "admin", role: "Owner Admin",
          accountId: "OWNER", name: coach.owner || "Owner Admin", status: "Active"
        };
        hits.push(rec);
        registerAccount({ ...rec, email: cleanEmail }).catch(() => {});
      }
      const staff = (await fetchJson(`${TENANT_ROOT}/${cleanTid}/staff`).catch(() => null)) || {};
      Object.entries(staff).forEach(([k, st]) => {
        if (st && normalizeEmail(st.email) === cleanEmail && st.status !== "Inactive") {
          const rec = {
            tenantId: cleanTid, coachingName, portal: "admin", role: st.role || "Branch Manager",
            accountId: st.id || k, name: st.name || st.role || "Staff", status: st.status || "Active"
          };
          hits.push(rec);
          registerAccount({ ...rec, email: cleanEmail }).catch(() => {});
        }
      });
    } else if (portal === "teacher") {
      const teachers = (await fetchJson(`${TENANT_ROOT}/${cleanTid}/teachers`).catch(() => null)) || {};
      Object.entries(teachers).forEach(([k, t]) => {
        if (t && normalizeEmail(t.email) === cleanEmail && t.status !== "Inactive") {
          const rec = {
            tenantId: cleanTid, coachingName, portal: "teacher", role: "Teacher",
            accountId: t.id || k, name: t.name || "Teacher", status: t.status || "Active"
          };
          hits.push(rec);
          registerAccount({ ...rec, email: cleanEmail }).catch(() => {});
        }
      });
      if (!hits.length && normalizeEmail(coach.email) === cleanEmail) {
        const rec = {
          tenantId: cleanTid, coachingName, portal: "admin", role: "Owner Admin",
          accountId: "OWNER", name: coach.owner || "Director", status: "Active", isOwnerFallback: true
        };
        hits.push(rec);
        registerAccount({ ...rec, email: cleanEmail }).catch(() => {});
      }
    } else if (portal === "student") {
      const students = (await fetchJson(`${TENANT_ROOT}/${cleanTid}/students`).catch(() => null)) || {};
      Object.entries(students).forEach(([k, s]) => {
        if (s && normalizeEmail(s.email) === cleanEmail) {
          const isInactive = s.status === "Archived" || s.status === "Inactive" || s.appAccess === "Disabled";
          const rec = {
            tenantId: cleanTid, coachingName, portal: "student", role: "Student",
            accountId: s.id || k, name: s.name || "Student", admNo: s.admNo || "",
            status: isInactive ? "Inactive" : "Active"
          };
          hits.push(rec);
          registerAccount({ ...rec, email: cleanEmail }).catch(() => {});
        }
      });
    }
    return hits;
  }

  async function lookupEmailAccounts(email, portal) {
    const cleanEmail = normalizeEmail(email);
    if (!isValidEmail(cleanEmail)) {
      throw new Error("Kripya valid Email ID enter karein.");
    }
    const targetPortal = String(portal || "admin").trim().toLowerCase();
    const emailHash = await hashEmail(cleanEmail);
    let entriesObj = null;
    try {
      entriesObj = await fetchJson(`${SAAS_ROOT}/authDirectory/${emailHash}/entries`);
    } catch (_) {
      entriesObj = null;
    }

    const domainTid = (global.YouNexDomain && global.YouNexDomain.matched && global.YouNexDomain.tenantId)
      ? String(global.YouNexDomain.tenantId).toUpperCase()
      : "";
    const queryTid = String(new URLSearchParams(global.location.search || "").get("t") || "").trim().toUpperCase();
    let lastTid = "";
    try { lastTid = String(global.localStorage.getItem("younex_last_tenant") || "").trim().toUpperCase(); } catch (_) {}

    const allEntries = Object.values(entriesObj || {}).filter(e => e && e.tenantId && e.portal);
    let matches = allEntries.filter(e => {
      if (e.status === "Inactive" || e.status === "Archived") return false;
      if (e.portal === targetPortal) return true;
      // Allow Coaching Owner to also sign into Teacher App seamlessly
      if (targetPortal === "teacher" && e.portal === "admin" && e.accountId === "OWNER") return true;
      return false;
    });

    // Scope strictly to mapped custom domain if visiting a white-label domain
    if (domainTid) {
      const scoped = matches.filter(m => String(m.tenantId).toUpperCase() === domainTid);
      if (scoped.length) matches = scoped;
    }

    // Auto-backfill fallback for accounts that existed before authDirectory sync
    if (!matches.length) {
      const hintTids = Array.from(new Set([domainTid, queryTid, lastTid].filter(Boolean)));
      for (const tid of hintTids) {
        const scanned = await _fallbackScanTenant(tid, cleanEmail, targetPortal);
        if (scanned.length) {
          matches = scanned.filter(m => m.status !== "Inactive");
          if (matches.length) break;
        }
      }
    }

    // De-duplicate by tenantId + accountId (prefer exact portal match over owner fallback)
    const dedup = new Map();
    matches.forEach(m => {
      const key = `${String(m.tenantId).toUpperCase()}::${m.accountId}`;
      if (!dedup.has(key) || m.portal === targetPortal) {
        dedup.set(key, { ...m, tenantId: String(m.tenantId).toUpperCase() });
      }
    });
    return Array.from(dedup.values());
  }

  function _escHtml(s) {
    return String(s ?? "").replace(/[&<>"']/g, m => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
    }[m]));
  }

  function pickAccountModal(matches, portalLabel = "Coaching") {
    if (!Array.isArray(matches) || !matches.length) return Promise.resolve(null);
    if (matches.length === 1) return Promise.resolve(matches[0]);

    return new Promise((resolve) => {
      const backdrop = document.createElement("div");
      backdrop.className = "yn-picker-backdrop";
      backdrop.innerHTML = `
        <div class="yn-picker-box" role="dialog" aria-modal="true">
          <div class="yn-picker-head">
            <div>
              <div class="yn-picker-kicker">MULTIPLE INSTITUTES FOUND</div>
              <h3 class="yn-picker-title">Apni ${_escHtml(portalLabel)} Coaching Chunein</h3>
            </div>
            <button type="button" class="yn-picker-close" aria-label="Close">&times;</button>
          </div>
          <p class="yn-picker-sub">Yeh email ek se zyada coachings me registered hai. Jis institute me login karna hai uspe click karein:</p>
          <div class="yn-picker-list">
            ${matches.map((m, idx) => `
              <button type="button" class="yn-picker-item" data-idx="${idx}">
                <div class="yn-picker-name">${_escHtml(m.coachingName || m.tenantId)}</div>
                <div class="yn-picker-meta">${_escHtml(m.name || "")}${m.role ? " · " + _escHtml(m.role) : ""}${m.admNo ? " · Roll " + _escHtml(m.admNo) : ""}</div>
              </button>
            `).join("")}
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);

      const finish = (choice) => {
        backdrop.remove();
        resolve(choice);
      };
      backdrop.querySelector(".yn-picker-close").addEventListener("click", () => finish(null));
      backdrop.addEventListener("click", (ev) => {
        if (ev.target === backdrop) finish(null);
      });
      backdrop.querySelectorAll(".yn-picker-item").forEach(btn => {
        btn.addEventListener("click", () => {
          const i = Number(btn.getAttribute("data-idx"));
          finish(matches[i] || null);
        });
      });
    });
  }

  function promptOptionalPasswordSetup(opts) {
    const o = opts || {};
    return new Promise((resolve) => {
      const backdrop = document.createElement("div");
      backdrop.className = "yn-picker-backdrop";
      backdrop.innerHTML = `
        <div class="yn-picker-box" role="dialog" aria-modal="true">
          <div class="yn-picker-head">
            <div>
              <div class="yn-picker-kicker">OPTIONAL PASSWORD SETUP</div>
              <h3 class="yn-picker-title">Agli baar fast login ke liye Password set karein</h3>
            </div>
            <button type="button" class="yn-picker-close" id="ynSpSkipX" aria-label="Skip">&times;</button>
          </div>
          <p class="yn-picker-sub">Aapka OTP login successful raha! Chaahein to abhi ek strong password set kar lein, ya skip karke hamesha Email OTP se login karein.</p>
          <div style="margin-bottom:10px;">
            <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:5px;">New Password (min 6 characters)</label>
            <input id="ynSpPwd1" type="password" class="yn-input" placeholder="Kam se kam 6 characters" autocomplete="new-password" />
          </div>
          <div style="margin-bottom:12px;">
            <label style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:5px;">Confirm Password</label>
            <input id="ynSpPwd2" type="password" class="yn-input" placeholder="Password dobara dalein" autocomplete="new-password" />
          </div>
          <div id="ynSpErr" style="display:none;margin-bottom:10px;padding:8px 10px;border-radius:8px;background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;font-size:12px;font-weight:600;"></div>
          <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
            <button type="button" id="ynSpSkipBtn" style="min-height:40px;padding:8px 14px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#334155;font-weight:600;cursor:pointer;">Skip for Now</button>
            <button type="button" id="ynSpSaveBtn" style="min-height:40px;padding:8px 18px;border-radius:8px;border:1px solid #1d4ed8;background:#1d4ed8;color:#fff;font-weight:700;cursor:pointer;">Save Password</button>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);

      const errEl = backdrop.querySelector("#ynSpErr");
      const p1 = backdrop.querySelector("#ynSpPwd1");
      const p2 = backdrop.querySelector("#ynSpPwd2");
      const saveBtn = backdrop.querySelector("#ynSpSaveBtn");
      const finish = (saved) => { backdrop.remove(); resolve(saved); };

      backdrop.querySelector("#ynSpSkipX").addEventListener("click", () => finish(false));
      backdrop.querySelector("#ynSpSkipBtn").addEventListener("click", () => finish(false));
      saveBtn.addEventListener("click", async () => {
        errEl.style.display = "none";
        const v1 = p1.value;
        const v2 = p2.value;
        if (v1.length < 6) {
          errEl.textContent = "Password kam se kam 6 characters ka hona chahiye.";
          errEl.style.display = "block";
          return;
        }
        if (v1 !== v2) {
          errEl.textContent = "Dono passwords match nahi kar rahe hain.";
          errEl.style.display = "block";
          return;
        }
        saveBtn.disabled = true;
        saveBtn.textContent = "Saving...";
        try {
          const pwdHash = await hashPassword(v1);
          if (typeof o.onSave === "function") await o.onSave(pwdHash);
          finish(true);
        } catch (e) {
          saveBtn.disabled = false;
          saveBtn.textContent = "Save Password";
          errEl.textContent = e.message || "Password save failed.";
          errEl.style.display = "block";
        }
      });
    });
  }

  /* =========================================================================
     YOU NEX YOUTUBE LIVE & RECORDED LECTURE ENGINE (window.YouNexVideo)
     100% Free YouTube Unlisted Live + Chapter-Wise Recorded Player Helper
     ========================================================================= */
  function extractYouTubeId(rawInput) {
    const raw = String(rawInput || "").trim();
    if (!raw) return "";
    if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
    try {
      const normalized = /^https?:\/\//i.test(raw) ? raw : ("https://" + raw);
      const u = new URL(normalized);
      const host = u.hostname.replace(/^www\./i, "").toLowerCase();
      let vid = "";
      if (host === "youtu.be") {
        vid = u.pathname.replace(/^\/+/, "").split("/")[0];
      } else if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
        if (u.pathname === "/watch") {
          vid = u.searchParams.get("v") || "";
        } else {
          const m = u.pathname.match(/^\/(?:live|embed|shorts|v)\/([A-Za-z0-9_-]{11})/);
          if (m) vid = m[1];
        }
      }
      return /^[A-Za-z0-9_-]{11}$/.test(vid) ? vid : "";
    } catch (_) {
      const fallback = raw.match(/(?:v=|youtu\.be\/|\/live\/|\/embed\/|\/shorts\/)([A-Za-z0-9_-]{11})/);
      return fallback && /^[A-Za-z0-9_-]{11}$/.test(fallback[1]) ? fallback[1] : "";
    }
  }

  function isSafeVideoUrl(rawUrl) {
    const s = String(rawUrl || "").trim();
    if (!s) return false;
    try {
      const u = new URL(s);
      return u.protocol === "https:" || u.protocol === "http:";
    } catch (_) {
      return false;
    }
  }

  function getEmbedUrl(videoId, opts = {}) {
    const id = extractYouTubeId(videoId);
    if (!id) return "";
    const params = new URLSearchParams({
      rel: "0",
      modestbranding: "1",
      playsinline: "1"
    });
    if (opts.autoplay) params.set("autoplay", "1");
    return `https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`;
  }

  function getThumbUrl(videoId) {
    const id = extractYouTubeId(videoId);
    return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : "";
  }

  function getWatchUrl(videoId) {
    const id = extractYouTubeId(videoId);
    return id ? `https://www.youtube.com/watch?v=${id}` : "";
  }

  function buildPlayerHtml(opts = {}) {
    const id = extractYouTubeId(opts.videoId || opts.url || "");
    if (!id) {
      return `<div style="padding:28px;text-align:center;background:#0f172a;color:#cbd5e1;border-radius:12px;font-size:13px;">Valid YouTube video link available nahi hai.</div>`;
    }
    const embedUrl = getEmbedUrl(id, { autoplay: Boolean(opts.autoplay) });
    const wm = _escHtml(opts.watermarkText || "");
    const title = _escHtml(opts.title || "You Nex Video Class");
    const isLive = Boolean(opts.isLive);
    return `
      <div style="position:relative;width:100%;aspect-ratio:16/9;background:#020617;border-radius:12px;overflow:hidden;border:1px solid rgba(148,163,184,0.22);box-shadow:0 12px 30px -14px rgba(2,6,23,0.45);">
        <iframe
          src="${embedUrl}"
          title="${title}"
          style="position:absolute;inset:0;width:100%;height:100%;border:0;"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowfullscreen
          referrerpolicy="strict-origin-when-cross-origin"
        ></iframe>
        ${isLive ? `<div style="position:absolute;top:10px;left:10px;z-index:3;pointer-events:none;background:rgba(220,38,38,0.92);color:#fff;font-size:10.5px;font-weight:800;letter-spacing:0.06em;padding:3px 9px;border-radius:6px;display:inline-flex;align-items:center;gap:5px;"><span style="width:7px;height:7px;border-radius:50%;background:#fff;display:inline-block;"></span>LIVE</div>` : ""}
        ${wm ? `<div style="position:absolute;bottom:48px;right:12px;z-index:3;pointer-events:none;user-select:none;background:rgba(15,23,42,0.42);color:rgba(255,255,255,0.72);font-size:11px;font-weight:700;padding:3px 8px;border-radius:6px;letter-spacing:0.02em;">${wm}</div>` : ""}
      </div>
    `;
  }

  global.YouNexVideo = {
    extractYouTubeId,
    isSafeVideoUrl,
    getEmbedUrl,
    getThumbUrl,
    getWatchUrl,
    buildPlayerHtml
  };

  global.YouNexAuth = {
    normalizeEmail,
    isValidEmail,
    hashEmail,
    hashPassword,
    verifyPassword,
    registerAccount,
    unregisterAccount,
    lookupEmailAccounts,
    pickAccountModal,
    syncTenantDirectory,
    syncAllCoachingsDirectory,
    promptOptionalPasswordSetup
  };

  global.YouNexDB = {
    firebaseConfig: FIREBASE_CONFIG,
    DB_URL,
    SAAS_ROOT,
    TENANT_ROOT,
    CLOUDINARY_CLOUD: MEDIA_CONFIG.cloudName,
    CLOUDINARY_PRESET: MEDIA_CONFIG.uploadPreset,
    PHOTO_TARGET_KB,
    NOTES_TARGET_KB,
    PHOTO_MAX_DIM,
    NOTES_MAX_DIM,
    init: ensureApp,
    getDB,
    getAuth,
    ref,
    saasRef,
    tenantRef,
    fetchJson,
    extractCloudinaryPublicId,
    compressCanvas,
    compressImage,
    uploadFileWithMeta,
    uploadFile,
    deleteCloudinaryAsset,
    deriveDefaultPin,
    verifyPin,
    safeOpenExternal,
    sanitizeQuestionsForAttempt,
    seededShuffle,
    sanitizeDomainKey,
    resolveCustomDomain,
    applyWhiteLabelBranding,
    isWhiteLabelTenant
  };
})(window);
