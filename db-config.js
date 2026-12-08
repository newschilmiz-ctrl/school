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

  function compressImage(file, maxDim = 900, targetKB = 60, preserveTransparency = false) {
    return new Promise(resolve => {
      if (!file || !file.type || !file.type.startsWith("image/")) return resolve(file);
      if (preserveTransparency && file.type === "image/png") return resolve(file);
      const reader = new FileReader();
      reader.onload = e => {
        const img = new Image();
        img.onload = () => {
          let w = img.width, h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
            else { w = Math.round((w * maxDim) / h); h = maxDim; }
          }
          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          c.getContext("2d").drawImage(img, 0, 0, w, h);
          let q = 0.80;
          const step = () => {
            c.toBlob(blob => {
              if (!blob) return resolve(file);
              if (blob.size / 1024 > targetKB && q > 0.35) {
                q -= 0.12;
                step();
              } else {
                const outName = (file.name || "upload.jpg").replace(/\.\w+$/, ".jpg");
                resolve(new File([blob], outName, { type: "image/jpeg" }));
              }
            }, "image/jpeg", q);
          };
          step();
        };
        img.onerror = () => resolve(file);
        img.src = e.target.result;
      };
      reader.onerror = () => resolve(file);
      reader.readAsDataURL(file);
    });
  }

  async function uploadFile(file, opts = {}) {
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
        ? await compressImage(file, opts.maxDim || 900, opts.targetKB || 60, Boolean(opts.preserveTransparency))
        : file;

      if (loader && typeof loader.updateTask === "function") {
        loader.updateTask(18, baseLabel);
      }

      const fd = new FormData();
      fd.append("file", finalFile);
      fd.append("upload_preset", MEDIA_CONFIG.uploadPreset);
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
      return data.secure_url;
    } catch (err) {
      if (loader && typeof loader.failTask === "function") {
        loader.failTask();
      }
      throw err;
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

  global.YouNexDB = {
    firebaseConfig: FIREBASE_CONFIG,
    DB_URL,
    SAAS_ROOT,
    TENANT_ROOT,
    CLOUDINARY_CLOUD: MEDIA_CONFIG.cloudName,
    CLOUDINARY_PRESET: MEDIA_CONFIG.uploadPreset,
    init: ensureApp,
    getDB,
    getAuth,
    ref,
    saasRef,
    tenantRef,
    fetchJson,
    compressImage,
    uploadFile,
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
