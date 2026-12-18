/* =========================================================================
   YOU NEX — SHARED FREE EMAIL OTP CLIENT & VERIFICATION MODAL (younex-otp.js)
   Works across Landing Signup, Coaching Admin, Teacher App, Student App,
   Online Admission Form, and Super Admin via Google Apps Script (Zero Cost).
   ========================================================================= */
(function (global) {
  "use strict";

  const DEFAULT_CONFIG = {
    enabled: false,
    scriptUrl: "",
    senderName: "You Nex",
    flows: {
      instituteSignup: true,
      adminLogin: false,
      teacherLogin: false,
      studentLogin: false,
      forgotPassword: true,
      onlineAdmission: true
    }
  };

  let _cachedCfg = null;
  let _cachedAt = 0;
  let _stylesInjected = false;

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, m => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
    }[m]));
  }

  function cleanEmailAddr(email) {
    let s = String(email || "");
    const bracketMatch = s.match(/<([^<>@\s]+@[^<>@\s]+)>/);
    if (bracketMatch && bracketMatch[1]) s = bracketMatch[1];
    if (s.includes(",") || s.includes(";")) {
      const parts = s.split(/[,;]+/);
      for (const p of parts) {
        const cand = p.replace(/[\u200B-\u200D\uFEFF\u00A0\s"'<>]+/g, "").replace(/^mailto:/i, "").replace(/\.+$/, "").toLowerCase();
        if (isRawValidEmail(cand)) return cand;
      }
    }
    return s.replace(/[\u200B-\u200D\uFEFF\u00A0\s"'<>]+/g, "").replace(/^mailto:/i, "").replace(/\.+$/, "").toLowerCase();
  }

  function isRawValidEmail(e) {
    if (!e || e.length > 160 || e.includes("..")) return false;
    return /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,24}$/i.test(e);
  }

  function isValidEmail(email) {
    return isRawValidEmail(cleanEmailAddr(email));
  }

  function extractValidEmails(raw) {
    const str = String(raw || "");
    if (!str.trim()) return [];
    const seen = new Set();
    const out = [];
    str.split(/[,;\n]+/).forEach(part => {
      const c = cleanEmailAddr(part);
      if (isRawValidEmail(c) && !seen.has(c)) {
        seen.add(c);
        out.push(c);
      }
    });
    return out;
  }

  function isValidScriptUrl(url) {
    const u = String(url || "").trim();
    if (!u) return false;
    try {
      const parsed = new URL(u);
      if (parsed.protocol !== "https:") return false;
      if (parsed.hostname !== "script.google.com") return false;
      return /^\/(?:a\/macros\/[^/]+\/|macros\/)s\/[A-Za-z0-9_-]+\/exec$/i.test(parsed.pathname);
    } catch (_) {
      return false;
    }
  }

  function maskEmail(email) {
    const e = String(email || "").trim().toLowerCase();
    const parts = e.split("@");
    if (parts.length !== 2) return e;
    const u = parts[0];
    const shown = u.length <= 2 ? u.charAt(0) + "*" : u.slice(0, 2) + "***" + u.slice(-1);
    return shown + "@" + parts[1];
  }

  function normalizeConfig(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const f = src.flows && typeof src.flows === "object" ? src.flows : {};
    const rawSender = String(src.senderName || "You Nex").trim();
    const safeSender = (!rawSender || rawSender.includes("@")) ? "You Nex" : rawSender;
    return {
      enabled: Boolean(src.enabled),
      scriptUrl: String(src.scriptUrl || "").trim(),
      senderName: safeSender,
      flows: {
        instituteSignup: f.instituteSignup !== undefined ? Boolean(f.instituteSignup) : true,
        adminLogin: f.adminLogin !== undefined ? Boolean(f.adminLogin) : false,
        teacherLogin: f.teacherLogin !== undefined ? Boolean(f.teacherLogin) : false,
        studentLogin: f.studentLogin !== undefined ? Boolean(f.studentLogin) : false,
        forgotPassword: f.forgotPassword !== undefined ? Boolean(f.forgotPassword) : true,
        onlineAdmission: f.onlineAdmission !== undefined ? Boolean(f.onlineAdmission) : true
      }
    };
  }

  const FLOW_LABELS = {
    instituteSignup: "New Institute Signup",
    onlineAdmission: "Online Admission Form & Institute Verification",
    forgotPassword: "Forgot / Reset Password",
    adminLogin: "Coaching Admin Login 2FA",
    teacherLogin: "Teacher Login 2FA",
    studentLogin: "Student Login 2FA"
  };

  function evaluateFlowStatus(cfgRaw, flowKey) {
    const cfg = normalizeConfig(cfgRaw);
    const configured = isValidScriptUrl(cfg.scriptUrl);
    const enabled = Boolean(cfg.enabled);
    const flowEnabled = Boolean(cfg.flows && cfg.flows[flowKey]);
    const active = Boolean(enabled && configured && flowEnabled);
    let reason = "ok";
    if (!configured) reason = "not_configured";
    else if (!enabled) reason = "globally_disabled";
    else if (!flowEnabled) reason = "flow_disabled";
    return { active, reason, enabled, configured, flowEnabled, flowKey: String(flowKey || ""), config: cfg };
  }

  function isFlowActive(cfgRaw, flowKey) {
    return evaluateFlowStatus(cfgRaw, flowKey).active;
  }

  function getAdmissionVerificationState(cfgRaw) {
    const st = evaluateFlowStatus(cfgRaw, "onlineAdmission");
    return {
      onlineAdmissionOtp: st.active,
      admissionFormOtp: st.active,
      instituteAdmissionOtp: st.active,
      instituteCorrectionOtp: st.active,
      reason: st.reason,
      config: st.config
    };
  }

  function getFlowDisabledMessage(flowKey, status) {
    const label = FLOW_LABELS[flowKey] || String(flowKey || "Email OTP");
    if (status && status.reason === "flow_disabled") {
      return `${label} OTP verification abhi Super Admin Settings me OFF (disabled) hai.`;
    }
    return "Email OTP abhi configure/enable nahi hai. Super Admin -> Settings -> Free Email OTP me Google Apps Script URL save aur Enable karein.";
  }

  function invalidateConfigCache() {
    _cachedCfg = null;
    _cachedAt = 0;
  }

  function setCachedConfig(raw) {
    _cachedCfg = normalizeConfig(raw);
    _cachedAt = Date.now();
    return _cachedCfg;
  }

  async function getConfig(forceRefresh = false) {
    if (!forceRefresh && _cachedCfg && (Date.now() - _cachedAt) < 4000) {
      return _cachedCfg;
    }
    try {
      let data = null;
      const dbUrl = (global.YouNexDB && global.YouNexDB.DB_URL) ? String(global.YouNexDB.DB_URL).replace(/\/+$/, "") : "https://coinapp-aba24-default-rtdb.firebaseio.com";
      const saasRoot = (global.YouNexDB && global.YouNexDB.SAAS_ROOT) ? String(global.YouNexDB.SAAS_ROOT).replace(/^\/+|\/+$/g, "") : "edusaas_v1";
      if (typeof global.fetch === "function") {
        const res = await global.fetch(`${dbUrl}/${saasRoot}/settings/emailOtp.json`, { cache: "no-store" });
        if (res.ok) data = await res.json();
      } else if (global.YouNexDB && typeof global.YouNexDB.fetchJson === "function") {
        data = await global.YouNexDB.fetchJson(`${saasRoot}/settings/emailOtp`);
      }
      _cachedCfg = normalizeConfig(data);
      _cachedAt = Date.now();
      return _cachedCfg;
    } catch (_) {
      return _cachedCfg || normalizeConfig(DEFAULT_CONFIG);
    }
  }

  async function isConfigured(forceRefresh = true) {
    const cfg = await getConfig(forceRefresh);
    return Boolean(cfg.enabled && isValidScriptUrl(cfg.scriptUrl));
  }

  async function getFlowStatus(flowKey, forceRefresh = true) {
    const cfg = await getConfig(forceRefresh);
    return evaluateFlowStatus(cfg, flowKey);
  }

  async function isFlowEnabled(flowKey, forceRefresh = true) {
    const st = await getFlowStatus(flowKey, forceRefresh);
    return st.active;
  }

  function cleanPurpose(purpose) {
    return String(purpose || "Verification").replace(/[\r\n<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 48) || "Verification";
  }

  function isCooldownError(errOrPayload) {
    if (!errOrPayload) return false;
    const sp = errOrPayload.serverPayload || errOrPayload;
    if (sp && sp.code === "COOLDOWN") return true;
    const msg = String(errOrPayload.message || errOrPayload.error || "");
    return /pratiksha karein|cooldown|wait\s+\d+\s*sec/i.test(msg);
  }

  function parseCooldownRemainingSec(errOrPayload, fallbackSec = 30) {
    const sp = errOrPayload && (errOrPayload.serverPayload || errOrPayload);
    if (sp && typeof sp.cooldownRemainingSec === "number" && sp.cooldownRemainingSec > 0) {
      return Math.max(1, Math.min(120, Math.ceil(sp.cooldownRemainingSec)));
    }
    const msg = String((errOrPayload && (errOrPayload.message || errOrPayload.error)) || "");
    const m = msg.match(/(\d+)\s*seconds?/i);
    if (m && m[1]) {
      const n = Number(m[1]);
      if (n > 0 && n <= 120) return n;
    }
    return fallbackSec;
  }

  function buildChallengeKey(email, purpose) {
    const em = cleanEmailAddr(email);
    const p = cleanPurpose(purpose).toLowerCase();
    return `yn_otp_ch_v1::${em}::${p}`;
  }

  function saveActiveChallenge(email, purpose, rec, storageObj) {
    const st = storageObj || (typeof sessionStorage !== "undefined" ? sessionStorage : null);
    if (!st || !rec || !rec.challengeId) return false;
    try {
      const key = buildChallengeKey(email, purpose);
      st.setItem(key, JSON.stringify({
        challengeId: String(rec.challengeId),
        maskedEmail: String(rec.maskedEmail || maskEmail(email)),
        scriptUrlUsed: String(rec.scriptUrlUsed || ""),
        expiresAt: Number(rec.expiresAt || (Date.now() + 280000)),
        cooldownUntil: Number(rec.cooldownUntil || (Date.now() + 30000))
      }));
      return true;
    } catch (_) {
      return false;
    }
  }

  function loadActiveChallenge(email, purpose, storageObj, nowMs) {
    const st = storageObj || (typeof sessionStorage !== "undefined" ? sessionStorage : null);
    if (!st) return null;
    try {
      const key = buildChallengeKey(email, purpose);
      const raw = st.getItem(key);
      if (!raw) return null;
      const rec = JSON.parse(raw);
      const now = typeof nowMs === "number" ? nowMs : Date.now();
      if (!rec || !rec.challengeId || !rec.expiresAt || now >= Number(rec.expiresAt)) {
        st.removeItem(key);
        return null;
      }
      return rec;
    } catch (_) {
      return null;
    }
  }

  function clearActiveChallenge(email, purpose, storageObj) {
    const st = storageObj || (typeof sessionStorage !== "undefined" ? sessionStorage : null);
    if (!st) return;
    try {
      st.removeItem(buildChallengeKey(email, purpose));
    } catch (_) {}
  }

  // Email cleaning helpers defined above (cleanEmailAddr, extractValidEmails)

  async function postToGas(scriptUrl, payload, retryCount = 1, opts = {}) {
    if (!isValidScriptUrl(scriptUrl)) {
      throw new Error("Valid Google Apps Script Web App URL configured nahi hai.");
    }
    const timeoutMs = Math.max(5000, Number(opts.timeoutMs || 22000));
    let lastErr = null;
    for (let attempt = 0; attempt <= retryCount; attempt++) {
      let res;
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        const fetchOpts = {
          method: "POST",
          mode: "cors",
          credentials: "omit",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(payload),
          redirect: "follow"
        };
        if (controller) fetchOpts.signal = controller.signal;
        res = await fetch(scriptUrl, fetchOpts);
      } catch (fetchErr) {
        const aborted = fetchErr && fetchErr.name === "AbortError";
        lastErr = new Error(
          aborted
            ? "Google Apps Script se response aane me zyada samay lag raha hai (Timeout). Apna Inbox/Spam check karein ya kuch second baad retry karein."
            : "Google Apps Script se connect nahi ho paya (Network/CORS error). Check karein: script.google.com me Deploy -> Manage deployments -> 'Who has access: Anyone' set ho."
        );
        if (!aborted && attempt < retryCount) {
          await new Promise(r => setTimeout(r, 650 * (attempt + 1)));
          continue;
        }
        throw lastErr;
      } finally {
        if (timer) clearTimeout(timer);
      }

      const text = await res.text();
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch (_) {
        lastErr = new Error("Google Apps Script ne HTML/Login page return kiya. Deploy settings me 'Execute as: Me' aur 'Who has access: Anyone' set karke New Version deploy karein.");
        if (attempt < retryCount && res.status >= 500) {
          await new Promise(r => setTimeout(r, 650 * (attempt + 1)));
          continue;
        }
        throw lastErr;
      }
      if (!parsed || !parsed.ok) {
        const err = new Error((parsed && parsed.error) || "Email request failed.");
        err.serverPayload = parsed || null;
        throw err;
      }
      return parsed;
    }
    throw lastErr || new Error("Email request failed.");
  }

  async function ping(scriptUrlOverride) {
    const cfg = await getConfig(true);
    const url = scriptUrlOverride ? String(scriptUrlOverride).trim() : cfg.scriptUrl;
    return await postToGas(url, { action: "ping" }, 1);
  }

  function resolveAbsoluteUrl(rawUrl) {
    const u = String(rawUrl || "").trim();
    if (!u) return "";
    let abs = "";
    if (/^https?:\/\//i.test(u)) {
      abs = u.slice(0, 500);
    } else if (u.startsWith("/") && typeof window !== "undefined" && window.location && /^https?:$/i.test(window.location.protocol)) {
      abs = (window.location.origin + u).slice(0, 500);
    }
    if (!abs) return "";
    // Do not embed ephemeral preview/local host links inside Gmail emails (triggers spam filter on unknown recipients)
    if (/^https?:\/\/(?:localhost|127\.0\.0\.1|[^/]+\.run\.app)(?:[:/]|$)/i.test(abs)) return "";
    return abs;
  }

  function resolveInstituteBranding(opts = {}) {
    const explicit = (opts.institute && typeof opts.institute === "object") ? opts.institute : {};
    const runtimeMeta =
      (typeof window !== "undefined" && window.EduSaaS && window.EduSaaS.tenantMeta && window.EduSaaS.tenantMeta.name ? window.EduSaaS.tenantMeta : null) ||
      (typeof window !== "undefined" && window.TeacherApp && window.TeacherApp.tenantMeta && window.TeacherApp.tenantMeta.name ? window.TeacherApp.tenantMeta : null) ||
      (typeof window !== "undefined" && window.StudentApp && window.StudentApp.tenantMeta && window.StudentApp.tenantMeta.name ? window.StudentApp.tenantMeta : null) ||
      (typeof window !== "undefined" && window.YN_INSTITUTE_META && window.YN_INSTITUTE_META.name ? window.YN_INSTITUTE_META : null) ||
      {};
    const d = (opts.data && typeof opts.data === "object") ? opts.data : {};

    const passedName = String(opts.instituteName || "").trim();
    const isGenericPassed = !passedName || passedName.toLowerCase() === "coaching institute";
    const resolvedName = String(
      explicit.name ||
      (!isGenericPassed ? passedName : "") ||
      runtimeMeta.name ||
      passedName ||
      ""
    ).trim().slice(0, 90);

    const tenantId = String(
      explicit.tenantId ||
      explicit.id ||
      d.tenantId ||
      runtimeMeta.id ||
      (typeof window !== "undefined" && window.EduSaaS?.session?.tenantId) ||
      (typeof window !== "undefined" && window.TeacherApp?.session?.tenantId) ||
      (typeof window !== "undefined" && window.StudentApp?.session?.tenantId) ||
      ""
    ).trim().slice(0, 36);

    const customDomain = String(explicit.customDomain || runtimeMeta.customDomain || "").trim();
    let websiteUrl = resolveAbsoluteUrl(explicit.websiteUrl || d.websiteUrl || "");
    if (!websiteUrl) {
      if (customDomain) {
        websiteUrl = `https://${customDomain.replace(/^https?:\/\//i, "")}`;
      } else if (tenantId && typeof window !== "undefined" && window.location && /^https?:$/i.test(window.location.protocol)) {
        websiteUrl = resolveAbsoluteUrl(`${window.location.origin}/institute?t=${encodeURIComponent(tenantId)}`);
      }
    }

    return {
      name: resolvedName,
      logoUrl: resolveAbsoluteUrl(explicit.logoUrl || runtimeMeta.logoUrl || d.logoUrl || ""),
      city: String(explicit.city || explicit.address || runtimeMeta.city || runtimeMeta.address || d.city || "").trim().slice(0, 120),
      mobile: String(explicit.mobile || explicit.helpline || runtimeMeta.mobile || d.helpline || "").trim().slice(0, 32),
      email: String(explicit.email || runtimeMeta.email || d.instituteEmail || "").trim().toLowerCase().slice(0, 120),
      owner: String(explicit.owner || explicit.director || runtimeMeta.owner || d.director || "").trim().slice(0, 80),
      tenantId,
      websiteUrl
    };
  }

  async function sendOtp(email, purpose, opts = {}) {
    const cleanEmail = cleanEmailAddr(email);
    if (!isRawValidEmail(cleanEmail)) {
      throw new Error("Kripya valid email address dalein.");
    }
    const shouldRefresh = opts.forceRefresh !== undefined ? Boolean(opts.forceRefresh) : !opts.scriptUrlOverride;
    const cfg = await getConfig(shouldRefresh);
    const url = opts.scriptUrlOverride ? String(opts.scriptUrlOverride).trim() : cfg.scriptUrl;
    if (!isValidScriptUrl(url)) {
      throw new Error("Email OTP abhi configure nahi hai. Super Admin -> Settings me Google Apps Script URL save karein.");
    }
    const normPurpose = cleanPurpose(purpose);
    const institute = resolveInstituteBranding(opts);
    // retryCount=0 prevents duplicate OTP sends & 30s cooldown lockouts on transient network/redirect errors
    const res = await postToGas(url, {
      action: "send",
      email: cleanEmail,
      purpose: normPurpose,
      brand: String(opts.brand || cfg.senderName || "You Nex").slice(0, 60),
      instituteName: institute.name,
      institute
    }, Number.isFinite(opts.retryCount) ? opts.retryCount : 0);
    return Object.assign({}, res, { scriptUrlUsed: url, purpose: normPurpose });
  }

  async function verifyOtp(email, purpose, challengeId, otp, opts = {}) {
    const cleanEmail = cleanEmailAddr(email);
    const cleanOtp = String(otp || "").replace(/\D/g, "");
    if (cleanOtp.length !== 6) {
      throw new Error("6-digit OTP enter karein.");
    }
    const shouldRefresh = opts.forceRefresh !== undefined ? Boolean(opts.forceRefresh) : !opts.scriptUrlOverride;
    const cfg = await getConfig(shouldRefresh);
    const url = opts.scriptUrlOverride ? String(opts.scriptUrlOverride).trim() : cfg.scriptUrl;
    return await postToGas(url, {
      action: "verify",
      email: cleanEmail,
      purpose: cleanPurpose(purpose),
      challengeId: String(challengeId || ""),
      otp: cleanOtp
    }, 1);
  }

  async function sendNotificationEmail(options) {
    const opts = options || {};
    const cleanEmail = cleanEmailAddr(opts.email);
    if (!isValidEmail(cleanEmail)) {
      return { sent: false, error: "Valid recipient email nahi hai" };
    }
    try {
      const cfg = await getConfig(false);
      const url = opts.scriptUrlOverride ? String(opts.scriptUrlOverride).trim() : cfg.scriptUrl;
      if (!cfg.enabled && !opts.scriptUrlOverride) {
        return { sent: false, error: "Super Admin Settings me Email service disabled hai" };
      }
      if (!isValidScriptUrl(url)) {
        return { sent: false, error: "Valid Google Apps Script URL configured nahi hai" };
      }
      const institute = resolveInstituteBranding(opts);
      const enrichedData = Object.assign({}, opts.data || {});
      if (!enrichedData.city && institute.city) enrichedData.city = institute.city;
      if (!enrichedData.helpline && institute.mobile) enrichedData.helpline = institute.mobile;
      if (!enrichedData.tenantId && institute.tenantId) enrichedData.tenantId = institute.tenantId;
      if (!enrichedData.logoUrl && institute.logoUrl) enrichedData.logoUrl = institute.logoUrl;
      if (!enrichedData.websiteUrl && institute.websiteUrl) enrichedData.websiteUrl = institute.websiteUrl;

      const res = await postToGas(url, {
        action: "notify",
        email: cleanEmail,
        template: String(opts.template || "admission_submitted"),
        brand: String(opts.brand || cfg.senderName || "You Nex").slice(0, 60),
        instituteName: institute.name,
        institute,
        data: enrichedData
      }, 1);
      return {
        sent: Boolean(res && res.ok),
        pdfAttached: Boolean(res && res.pdfAttached),
        maskedEmail: res && res.maskedEmail ? res.maskedEmail : maskEmail(cleanEmail),
        quotaRemaining: typeof res?.quotaRemaining === "number" ? res.quotaRemaining : undefined
      };
    } catch (err) {
      return {
        sent: false,
        quotaRemaining: typeof err?.serverPayload?.quotaRemaining === "number" ? err.serverPayload.quotaRemaining : undefined,
        error: (err && err.message) || "Notification failed"
      };
    }
  }

  async function sendBatchNotifications(items, opts = {}) {
    const rawList = Array.isArray(items) ? items : [];
    const validList = [];
    let skippedNoEmail = 0;
    rawList.forEach(it => {
      const addrs = it ? extractValidEmails(it.email) : [];
      if (it && addrs.length) {
        addrs.forEach(addr => {
          validList.push(Object.assign({}, it, { email: addr }));
        });
      } else {
        skippedNoEmail++;
      }
    });

    if (!validList.length) {
      return { sentCount: 0, failedCount: 0, skippedNoEmail, total: 0, skipped: true, error: skippedNoEmail ? "Kisi bhi student ka valid Email ID save nahi hai" : "" };
    }

    const cfg = await getConfig(false);
    const url = opts.scriptUrlOverride ? String(opts.scriptUrlOverride).trim() : cfg.scriptUrl;
    if ((!cfg.enabled && !opts.scriptUrlOverride) || !isValidScriptUrl(url)) {
      return { sentCount: 0, failedCount: validList.length, skippedNoEmail, total: validList.length, skipped: true, error: "Email service Super Admin Settings me configured/enabled nahi hai" };
    }

    const maxSend = Math.min(validList.length, Number(opts.limit || 100));
    const queue = validList.slice(0, maxSend);
    const chunkSize = Math.min(15, Math.max(4, Number(opts.chunkSize || 8)));
    let sentCount = 0;
    let failedCount = 0;
    let quotaRemaining;
    let quotaExhausted = false;
    let lastError = "";
    const failedList = [];
    let useLegacyFallback = false;

    const baseInstitute = resolveInstituteBranding(queue[0] || {});
    const brandName = String(opts.brand || cfg.senderName || "You Nex").slice(0, 60);

    let cursor = 0;
    while (cursor < queue.length) {
      const chunk = queue.slice(cursor, cursor + chunkSize);
      const preparedChunk = chunk.map(it => {
        const inst = resolveInstituteBranding(it);
        const enrichedData = Object.assign({}, it.data || {});
        if (!enrichedData.city && inst.city) enrichedData.city = inst.city;
        if (!enrichedData.helpline && inst.mobile) enrichedData.helpline = inst.mobile;
        if (!enrichedData.tenantId && inst.tenantId) enrichedData.tenantId = inst.tenantId;
        if (!enrichedData.logoUrl && inst.logoUrl) enrichedData.logoUrl = inst.logoUrl;
        if (!enrichedData.websiteUrl && inst.websiteUrl) enrichedData.websiteUrl = inst.websiteUrl;
        return {
          email: it.email,
          template: String(it.template || "general_notice"),
          instituteName: inst.name,
          institute: inst,
          data: enrichedData
        };
      });

      if (!useLegacyFallback) {
        try {
          // retryCount=0 prevents re-sending whole batch if Apps Script timed out mid-chunk
          const res = await postToGas(url, {
            action: "batch_notify",
            brand: brandName,
            instituteName: baseInstitute.name,
            institute: baseInstitute,
            items: preparedChunk
          }, 0);
          sentCount += Number(res.sentCount || 0);
          failedCount += Number(res.failedCount || 0);
          if (typeof res.quotaRemaining === "number") quotaRemaining = res.quotaRemaining;
          if (Array.isArray(res.failedList)) failedList.push(...res.failedList.slice(0, 25));
          if (res.quotaExhausted) {
            quotaExhausted = true;
            lastError = (res.failedList && res.failedList[0] && res.failedList[0].error) || "Gmail daily email limit (100/day) poori ho gayi hai.";
            failedCount += Math.max(0, queue.length - (cursor + chunk.length));
            break;
          }
          // If server paused early near its 22s budget, resume cleanly from remainingStartIndex
          if (res.timedOut && typeof res.remainingStartIndex === "number" && res.remainingStartIndex > 0 && res.remainingStartIndex < chunk.length) {
            cursor += res.remainingStartIndex;
          } else {
            cursor += chunk.length;
          }
          if (cursor < queue.length) {
            await new Promise(resolve => setTimeout(resolve, 400));
          }
          continue;
        } catch (err) {
          const msg = String(err && err.message ? err.message : "");
          if (/unsupported action/i.test(msg)) {
            useLegacyFallback = true;
          } else if (err && err.serverPayload && err.serverPayload.authError) {
            failedCount += (queue.length - cursor);
            lastError = msg;
            break;
          } else {
            failedCount += chunk.length;
            lastError = msg || "Batch email request failed";
            cursor += chunk.length;
            continue;
          }
        }
      }

      // Legacy v5.0 fallback (sequential paced delivery to prevent burst throttle)
      for (let i = 0; i < preparedChunk.length; i++) {
        const r = await sendNotificationEmail(Object.assign({}, preparedChunk[i], { scriptUrlOverride: opts.scriptUrlOverride }));
        if (r && r.sent) {
          sentCount++;
        } else {
          failedCount++;
          if (r && r.error) lastError = r.error;
          if (failedList.length < 25) failedList.push({ email: maskEmail(preparedChunk[i].email), error: (r && r.error) || "Failed" });
        }
        if (typeof r?.quotaRemaining === "number") quotaRemaining = r.quotaRemaining;
        if (quotaRemaining === 0) {
          quotaExhausted = true;
          lastError = "Gmail daily email limit (100/day) poori ho gayi hai.";
          failedCount += Math.max(0, preparedChunk.length - (i + 1)) + Math.max(0, queue.length - (cursor + chunk.length));
          break;
        }
        if (i + 1 < preparedChunk.length) {
          await new Promise(resolve => setTimeout(resolve, 380));
        }
      }
      cursor += chunk.length;
      if (quotaExhausted) break;
    }

    if (!lastError && failedList.length && failedList[0].error) {
      lastError = failedList[0].error;
    }
    return {
      sentCount,
      failedCount,
      skippedNoEmail,
      total: maxSend,
      skipped: false,
      quotaRemaining,
      quotaExhausted,
      failedList,
      error: lastError
    };
  }

  function injectStyles() {
    if (_stylesInjected) return;
    _stylesInjected = true;
    const style = document.createElement("style");
    style.id = "yn-otp-styles";
    style.textContent = `
      .yn-otp-backdrop {
        position: fixed; inset: 0; z-index: 99999;
        background: rgba(15, 23, 42, 0.62);
        backdrop-filter: blur(4px);
        display: flex; align-items: center; justify-content: center;
        padding: 16px;
        font-family: 'DM Sans', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
      }
      .yn-otp-box {
        width: 100%; max-width: 420px;
        background: #ffffff; color: #0f172a;
        border: 1px solid #e2e8f0; border-radius: 16px;
        padding: 24px 22px;
        box-shadow: 0 24px 50px -12px rgba(15, 23, 42, 0.35);
      }
      .yn-otp-head {
        display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
        margin-bottom: 12px;
      }
      .yn-otp-kicker {
        font-size: 11px; font-weight: 800; letter-spacing: 0.08em;
        text-transform: uppercase; color: #1d4ed8; margin-bottom: 3px;
      }
      .yn-otp-title {
        font-size: 19px; font-weight: 800; color: #0f172a; margin: 0; line-height: 1.25;
      }
      .yn-otp-close {
        width: 32px; height: 32px; border-radius: 8px;
        border: 1px solid #e2e8f0; background: #f8fafc; color: #475569;
        font-size: 18px; line-height: 1; cursor: pointer; flex-shrink: 0;
      }
      .yn-otp-close:hover { background: #e2e8f0; color: #0f172a; }
      .yn-otp-sub {
        font-size: 13.5px; color: #475569; line-height: 1.5; margin: 0 0 16px;
      }
      .yn-otp-pill {
        display: inline-block; background: #eff6ff; color: #1e40af;
        border: 1px solid #bfdbfe; border-radius: 8px;
        padding: 6px 10px; font-size: 12.5px; font-weight: 700;
        margin-bottom: 14px; word-break: break-all;
      }
      .yn-otp-label {
        display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 6px;
      }
      .yn-otp-input {
        width: 100%; box-sizing: border-box;
        height: 48px; padding: 8px 14px;
        border: 1.5px solid #cbd5e1; border-radius: 10px;
        font-size: 22px; font-weight: 800; letter-spacing: 8px; text-align: center;
        font-family: 'JetBrains Mono', ui-monospace, monospace;
        color: #0f172a; background: #ffffff; outline: none;
      }
      .yn-otp-input:focus {
        border-color: #1d4ed8; box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.16);
      }
      .yn-otp-text-input {
        width: 100%; box-sizing: border-box;
        height: 44px; padding: 8px 13px;
        border: 1.5px solid #cbd5e1; border-radius: 10px;
        font-size: 14.5px; color: #0f172a; background: #ffffff; outline: none;
        margin-bottom: 12px;
      }
      .yn-otp-text-input:focus {
        border-color: #1d4ed8; box-shadow: 0 0 0 3px rgba(29, 78, 216, 0.16);
      }
      .yn-otp-actions {
        display: flex; gap: 8px; margin-top: 14px; flex-wrap: wrap;
      }
      .yn-otp-btn {
        flex: 1; min-height: 44px; padding: 10px 16px;
        border-radius: 10px; border: 1px solid transparent;
        font-size: 14px; font-weight: 700; cursor: pointer;
        transition: background-color 0.15s ease, opacity 0.15s ease;
      }
      .yn-otp-btn:disabled { opacity: 0.6; cursor: not-allowed; }
      .yn-otp-btn-primary { background: #1d4ed8; color: #ffffff; }
      .yn-otp-btn-primary:hover:not(:disabled) { background: #1e40af; }
      .yn-otp-btn-outline { background: #ffffff; color: #334155; border-color: #cbd5e1; }
      .yn-otp-btn-outline:hover:not(:disabled) { background: #f8fafc; border-color: #94a3b8; }
      .yn-otp-msg {
        margin-top: 12px; padding: 9px 11px; border-radius: 8px;
        font-size: 12.5px; font-weight: 600; line-height: 1.4; display: none;
      }
      .yn-otp-msg.err { display: block; background: #fef2f2; border: 1px solid #fecaca; color: #b91c1c; }
      .yn-otp-msg.ok  { display: block; background: #f0fdf4; border: 1px solid #bbf7d0; color: #166534; }
      .yn-otp-msg.info { display: block; background: #eff6ff; border: 1px solid #bfdbfe; color: #1e40af; }
      .yn-otp-meta {
        margin-top: 10px; display: flex; justify-content: space-between; align-items: center;
        font-size: 12px; color: #64748b; gap: 8px; flex-wrap: wrap;
      }
      .yn-otp-link {
        background: none; border: none; padding: 0; color: #1d4ed8;
        font-size: 12.5px; font-weight: 700; cursor: pointer; text-decoration: underline;
      }
      .yn-otp-link:disabled { color: #94a3b8; text-decoration: none; cursor: not-allowed; }
    `;
    document.head.appendChild(style);
  }

  function openVerifyModal(options) {
    injectStyles();
    const opts = options || {};
    const email = cleanEmailAddr(opts.email || "");
    const purpose = cleanPurpose(opts.purpose || "Email Verification");
    const title = String(opts.title || "Verify Email via OTP");
    const subtitle = String(opts.subtitle || "Aapke email inbox (ya Spam folder) me 6-digit verification OTP bheja ja raha hai.");
    const instituteName = String(opts.instituteName || "");

    return new Promise((resolve) => {
      const backdrop = document.createElement("div");
      backdrop.className = "yn-otp-backdrop";
      backdrop.id = "ynOtpOverlay";
      backdrop.innerHTML = `
        <div class="yn-otp-box" role="dialog" aria-modal="true" aria-labelledby="ynOtpTitle">
          <div class="yn-otp-head">
            <div>
              <div class="yn-otp-kicker">EMAIL OTP SECURITY</div>
              <h3 class="yn-otp-title" id="ynOtpTitle">${esc(title)}</h3>
            </div>
            <button type="button" class="yn-otp-close" id="ynOtpCloseBtn" aria-label="Close">&times;</button>
          </div>
          <p class="yn-otp-sub">${esc(subtitle)}</p>
          <div class="yn-otp-pill">Email: ${esc(maskEmail(email))}</div>

          <label class="yn-otp-label" for="ynOtpCodeInput">Enter 6-Digit OTP *</label>
          <input id="ynOtpCodeInput" class="yn-otp-input" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="000000" />

          <div class="yn-otp-actions">
            <button type="button" class="yn-otp-btn yn-otp-btn-primary" id="ynOtpVerifyBtn" disabled>Verify OTP</button>
          </div>

          <div class="yn-otp-meta">
            <span id="ynOtpTimerText">Sending OTP...</span>
            <button type="button" class="yn-otp-link" id="ynOtpResendBtn" disabled>Resend OTP</button>
          </div>

          <div class="yn-otp-msg" id="ynOtpMsg" role="alert"></div>
        </div>
      `;
      document.body.appendChild(backdrop);

      const closeBtn = backdrop.querySelector("#ynOtpCloseBtn");
      const codeInput = backdrop.querySelector("#ynOtpCodeInput");
      const verifyBtn = backdrop.querySelector("#ynOtpVerifyBtn");
      const resendBtn = backdrop.querySelector("#ynOtpResendBtn");
      const timerText = backdrop.querySelector("#ynOtpTimerText");
      const msgEl = backdrop.querySelector("#ynOtpMsg");

      let challengeId = "";
      let activeScriptUrl = opts.scriptUrlOverride ? String(opts.scriptUrlOverride).trim() : "";
      let cooldown = 0;
      let timerHandle = null;
      let closed = false;

      function setMsg(text, kind) {
        msgEl.textContent = text || "";
        msgEl.className = text ? `yn-otp-msg ${kind || "info"}` : "yn-otp-msg";
      }

      function cleanup(result) {
        if (closed) return;
        closed = true;
        if (timerHandle) clearInterval(timerHandle);
        backdrop.remove();
        resolve(result);
      }

      function startCooldown(sec) {
        cooldown = Math.max(5, Number(sec || 30));
        resendBtn.disabled = true;
        if (timerHandle) clearInterval(timerHandle);
        const tick = () => {
          if (cooldown <= 0) {
            clearInterval(timerHandle);
            timerHandle = null;
            timerText.textContent = "OTP nahi mila? Dobara bhej sakte hain.";
            resendBtn.disabled = false;
            return;
          }
          timerText.textContent = `Valid 5 min · Resend in ${cooldown}s`;
          cooldown -= 1;
        };
        tick();
        timerHandle = setInterval(tick, 1000);
      }

      async function triggerSend() {
        verifyBtn.disabled = !challengeId;
        resendBtn.disabled = true;
        timerText.textContent = "Sending OTP...";
        setMsg("OTP bheja ja raha hai...", "info");
        try {
          const res = await sendOtp(email, purpose, {
            instituteName,
            institute: opts.institute,
            scriptUrlOverride: activeScriptUrl || opts.scriptUrlOverride,
            forceRefresh: !(activeScriptUrl || opts.scriptUrlOverride),
            retryCount: 0
          });
          if (closed) return;
          challengeId = res.challengeId;
          if (res.scriptUrlUsed) activeScriptUrl = res.scriptUrlUsed;
          const cdSec = Number(res.cooldownSec || 30);
          const expSec = Number(res.expiresInSec || 300);
          saveActiveChallenge(email, purpose, {
            challengeId,
            maskedEmail: res.maskedEmail || maskEmail(email),
            scriptUrlUsed: activeScriptUrl,
            expiresAt: Date.now() + (expSec * 1000),
            cooldownUntil: Date.now() + (cdSec * 1000)
          });
          verifyBtn.disabled = false;
          setMsg(`6-digit OTP ${res.maskedEmail || maskEmail(email)} par bhej diya gaya hai. Inbox me na dikhe to Spam / All Mail folder zaroor check karein.`, "ok");
          startCooldown(cdSec);
          codeInput.focus();
        } catch (err) {
          if (closed) return;
          if (isCooldownError(err)) {
            const leftSec = parseCooldownRemainingSec(err, 30);
            const saved = loadActiveChallenge(email, purpose);
            if (saved && saved.challengeId) {
              challengeId = saved.challengeId;
              if (saved.scriptUrlUsed) activeScriptUrl = saved.scriptUrlUsed;
              verifyBtn.disabled = false;
              setMsg(`Pichhla 6-digit OTP (${saved.maskedEmail || maskEmail(email)}) abhi valid hai — Inbox/Spam check karke OTP enter karein.`, "info");
              startCooldown(leftSec);
              codeInput.focus();
              return;
            }
            setMsg(err.message || `Kripya ${leftSec} seconds baad Resend karein.`, "err");
            startCooldown(leftSec);
            return;
          }
          setMsg(err.message || "OTP bhejne me error aaya.", "err");
          timerText.textContent = "Dobara koshish karein.";
          resendBtn.disabled = false;
        }
      }

      async function triggerVerify() {
        const otp = codeInput.value.replace(/\D/g, "");
        if (otp.length !== 6) {
          setMsg("6-digit numeric OTP enter karein.", "err");
          codeInput.focus();
          return;
        }
        if (!challengeId) {
          setMsg("Pehle OTP send hone dein.", "err");
          return;
        }
        verifyBtn.disabled = true;
        verifyBtn.textContent = "Verifying...";
        setMsg("OTP check ho raha hai...", "info");
        try {
          const res = await verifyOtp(email, purpose, challengeId, otp, {
            scriptUrlOverride: activeScriptUrl || opts.scriptUrlOverride,
            forceRefresh: !(activeScriptUrl || opts.scriptUrlOverride)
          });
          if (closed) return;
          clearActiveChallenge(email, purpose);
          setMsg("Email verified successfully!", "ok");
          setTimeout(() => {
            cleanup({
              verified: true,
              email,
              verificationToken: res.verificationToken || ""
            });
          }, 350);
        } catch (err) {
          if (closed) return;
          if (/expire ho chuka|invalid hai|cancel ho gaya/i.test(String(err && err.message || ""))) {
            clearActiveChallenge(email, purpose);
          }
          verifyBtn.disabled = false;
          verifyBtn.textContent = "Verify OTP";
          setMsg(err.message || "Galat OTP.", "err");
          codeInput.select();
        }
      }

      codeInput.addEventListener("input", () => {
        codeInput.value = codeInput.value.replace(/\D/g, "").slice(0, 6);
      });
      codeInput.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" && !verifyBtn.disabled) triggerVerify();
      });
      verifyBtn.addEventListener("click", triggerVerify);
      resendBtn.addEventListener("click", triggerSend);
      closeBtn.addEventListener("click", () => cleanup({ verified: false, cancelled: true }));
      backdrop.addEventListener("click", (ev) => {
        if (ev.target === backdrop) cleanup({ verified: false, cancelled: true });
      });

      const existing = loadActiveChallenge(email, purpose);
      if (existing && existing.challengeId && Number(existing.cooldownUntil || 0) > Date.now() && Number(existing.expiresAt || 0) > Date.now() + 10000) {
        challengeId = existing.challengeId;
        if (existing.scriptUrlUsed && !activeScriptUrl) activeScriptUrl = existing.scriptUrlUsed;
        verifyBtn.disabled = false;
        const leftSec = Math.max(5, Math.ceil((Number(existing.cooldownUntil) - Date.now()) / 1000));
        setMsg(`Pichhla 6-digit OTP (${existing.maskedEmail || maskEmail(email)}) abhi valid hai — apna Inbox/Spam check karke OTP enter karein.`, "ok");
        startCooldown(leftSec);
        setTimeout(() => { if (!closed) codeInput.focus(); }, 60);
      } else {
        triggerSend();
      }
    });
  }

  /* Two-step Forgot PIN / Reset Security PIN via Email OTP Modal */
  function openForgotPinModal(options) {
    injectStyles();
    const opts = options || {};
    const portalTitle = String(opts.title || "Reset Security PIN via Email OTP");
    const defaultTenant = String(opts.defaultTenantId || "").trim().toUpperCase();
    const defaultIdentity = String(opts.defaultIdentity || "").trim();
    const identityLabel = String(opts.identityLabel || "Registered Email Address *");
    const identityPlaceholder = String(opts.identityPlaceholder || "Enter your registered email");
    const resolveAccount = opts.resolveAccount; // async (tid, email) => { email, accountLabel, instituteName, savePin: async (newPin) => void }

    return new Promise((resolve) => {
      const backdrop = document.createElement("div");
      backdrop.className = "yn-otp-backdrop";
      backdrop.innerHTML = `
        <div class="yn-otp-box" role="dialog" aria-modal="true" aria-labelledby="ynFpTitle">
          <div class="yn-otp-head">
            <div>
              <div class="yn-otp-kicker">FORGOT PIN / RECOVERY</div>
              <h3 class="yn-otp-title" id="ynFpTitle">${esc(portalTitle)}</h3>
            </div>
            <button type="button" class="yn-otp-close" id="ynFpCloseBtn" aria-label="Close">&times;</button>
          </div>

          <div id="ynFpStep1">
            <p class="yn-otp-sub">Apna Institute Tenant ID aur registered Email dalein. Email OTP verify karne ke baad aap naya Security PIN set kar sakte hain.</p>
            <label class="yn-otp-label" for="ynFpTenant">Coaching Tenant ID *</label>
            <input id="ynFpTenant" class="yn-otp-text-input" placeholder="e.g., TEN-1001" value="${esc(defaultTenant)}" />
            <label class="yn-otp-label" for="ynFpEmail">${esc(identityLabel)}</label>
            <input id="ynFpEmail" class="yn-otp-text-input" type="text" placeholder="${esc(identityPlaceholder)}" value="${esc(defaultIdentity)}" />
            <div class="yn-otp-actions">
              <button type="button" class="yn-otp-btn yn-otp-btn-primary" id="ynFpSendBtn">Send Verification OTP</button>
            </div>
          </div>

          <div id="ynFpStep2" style="display:none;">
            <p class="yn-otp-sub" id="ynFpAccountInfo"></p>
            <label class="yn-otp-label" for="ynFpOtp">Enter 6-Digit Email OTP *</label>
            <input id="ynFpOtp" class="yn-otp-input" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="000000" style="margin-bottom:12px;" />
            <label class="yn-otp-label" for="ynFpNewPin">New Security PIN (4 to 6 digits) *</label>
            <input id="ynFpNewPin" class="yn-otp-text-input" type="password" inputmode="numeric" maxlength="6" placeholder="e.g., 4589" />
            <label class="yn-otp-label" for="ynFpConfirmPin">Confirm New Security PIN *</label>
            <input id="ynFpConfirmPin" class="yn-otp-text-input" type="password" inputmode="numeric" maxlength="6" placeholder="Re-enter new PIN" />
            <div class="yn-otp-actions">
              <button type="button" class="yn-otp-btn yn-otp-btn-primary" id="ynFpSaveBtn">Verify OTP &amp; Reset PIN</button>
            </div>
            <div class="yn-otp-meta">
              <span id="ynFpTimer">OTP valid for 5 minutes</span>
              <button type="button" class="yn-otp-link" id="ynFpResendBtn" disabled>Resend OTP</button>
            </div>
          </div>

          <div class="yn-otp-msg" id="ynFpMsg" role="alert"></div>
        </div>
      `;
      document.body.appendChild(backdrop);

      const closeBtn = backdrop.querySelector("#ynFpCloseBtn");
      const step1 = backdrop.querySelector("#ynFpStep1");
      const step2 = backdrop.querySelector("#ynFpStep2");
      const tenantInp = backdrop.querySelector("#ynFpTenant");
      const emailInp = backdrop.querySelector("#ynFpEmail");
      const sendBtn = backdrop.querySelector("#ynFpSendBtn");
      const accInfo = backdrop.querySelector("#ynFpAccountInfo");
      const otpInp = backdrop.querySelector("#ynFpOtp");
      const newPinInp = backdrop.querySelector("#ynFpNewPin");
      const confPinInp = backdrop.querySelector("#ynFpConfirmPin");
      const saveBtn = backdrop.querySelector("#ynFpSaveBtn");
      const resendBtn = backdrop.querySelector("#ynFpResendBtn");
      const timerEl = backdrop.querySelector("#ynFpTimer");
      const msgEl = backdrop.querySelector("#ynFpMsg");

      let resolvedAccount = null;
      let challengeId = "";
      let activeScriptUrl = "";
      let timerHandle = null;
      let closed = false;

      function setMsg(text, kind) {
        msgEl.textContent = text || "";
        msgEl.className = text ? `yn-otp-msg ${kind || "info"}` : "yn-otp-msg";
      }

      function cleanup(res) {
        if (closed) return;
        closed = true;
        if (timerHandle) clearInterval(timerHandle);
        backdrop.remove();
        resolve(res);
      }

      function startCooldown(sec) {
        let left = Math.max(5, Number(sec || 30));
        resendBtn.disabled = true;
        if (timerHandle) clearInterval(timerHandle);
        const tick = () => {
          if (left <= 0) {
            clearInterval(timerHandle);
            timerHandle = null;
            timerEl.textContent = "OTP nahi mila? Resend karein.";
            resendBtn.disabled = false;
            return;
          }
          timerEl.textContent = `Valid 5 min · Resend in ${left}s`;
          left -= 1;
        };
        tick();
        timerHandle = setInterval(tick, 1000);
      }

      async function sendResetOtp() {
        const tid = tenantInp.value.trim().toUpperCase();
        const emailOrIdent = emailInp.value.trim();
        if (!tid || !emailOrIdent) {
          setMsg("Tenant ID aur registered Email/Mobile dono dalein.", "err");
          return;
        }

        const flowStatus = await getFlowStatus("forgotPassword", true);
        if (!flowStatus.active) {
          setMsg(getFlowDisabledMessage("forgotPassword", flowStatus), "err");
          return;
        }

        sendBtn.disabled = true;
        sendBtn.textContent = "Checking Account...";
        setMsg("Account aur registered email verify ho raha hai...", "info");
        try {
          resolvedAccount = await resolveAccount(tid, emailOrIdent);
          if (!resolvedAccount || !isValidEmail(resolvedAccount.email)) {
            throw new Error("Is account par koi valid email registered nahi hai. Coaching Admin se email update karwayein.");
          }
          sendBtn.textContent = "Sending OTP...";
          const res = await sendOtp(resolvedAccount.email, "PIN Reset", {
            instituteName: resolvedAccount.instituteName || "",
            institute: resolvedAccount.coach || {},
            forceRefresh: true,
            retryCount: 0
          });
          if (closed) return;
          challengeId = res.challengeId;
          if (res.scriptUrlUsed) activeScriptUrl = res.scriptUrlUsed;
          step1.style.display = "none";
          step2.style.display = "block";
          accInfo.textContent = `${resolvedAccount.accountLabel || "Account"} ke email (${res.maskedEmail || maskEmail(resolvedAccount.email)}) par 6-digit OTP bhej diya gaya hai.`;
          setMsg("OTP bhej diya gaya hai. Neeche OTP aur naya PIN enter karein.", "ok");
          startCooldown(res.cooldownSec || 30);
          otpInp.focus();
        } catch (err) {
          if (closed) return;
          sendBtn.disabled = false;
          sendBtn.textContent = "Send Verification OTP";
          setMsg(err.message || "Account lookup failed.", "err");
        }
      }

      async function handleResend() {
        if (!resolvedAccount) return;
        resendBtn.disabled = true;
        setMsg("Naya OTP bheja ja raha hai...", "info");
        try {
          const res = await sendOtp(resolvedAccount.email, "PIN Reset", {
            instituteName: resolvedAccount.instituteName || "",
            institute: resolvedAccount.coach || {},
            scriptUrlOverride: activeScriptUrl || undefined,
            forceRefresh: !activeScriptUrl,
            retryCount: 0
          });
          if (closed) return;
          challengeId = res.challengeId;
          if (res.scriptUrlUsed) activeScriptUrl = res.scriptUrlUsed;
          setMsg("Naya 6-digit OTP email par bhej diya gaya hai.", "ok");
          startCooldown(res.cooldownSec || 30);
        } catch (err) {
          if (closed) return;
          if (isCooldownError(err)) {
            const left = parseCooldownRemainingSec(err, 30);
            setMsg(err.message || `Kripya ${left} seconds baad Resend karein.`, "err");
            startCooldown(left);
            return;
          }
          resendBtn.disabled = false;
          setMsg(err.message || "Resend failed.", "err");
        }
      }

      async function handleVerifyAndSave() {
        const otp = otpInp.value.replace(/\D/g, "");
        const newPin = newPinInp.value.replace(/\D/g, "");
        const confPin = confPinInp.value.replace(/\D/g, "");
        if (otp.length !== 6) {
          setMsg("6-digit OTP enter karein.", "err");
          otpInp.focus();
          return;
        }
        if (newPin.length < 4 || newPin.length > 6) {
          setMsg("Naya Security PIN 4 se 6 digits ka hona chahiye.", "err");
          newPinInp.focus();
          return;
        }
        if (newPin !== confPin) {
          setMsg("Dono PIN match nahi kar rahe hain.", "err");
          confPinInp.focus();
          return;
        }

        saveBtn.disabled = true;
        saveBtn.textContent = "Verifying & Updating...";
        setMsg("OTP verify ho raha hai...", "info");
        try {
          const verifyRes = await verifyOtp(resolvedAccount.email, "PIN Reset", challengeId, otp, {
            scriptUrlOverride: activeScriptUrl || undefined,
            forceRefresh: !activeScriptUrl
          });
          await resolvedAccount.savePin(newPin, verifyRes.verificationToken);
          if (closed) return;
          setMsg("Security PIN successfully reset ho gaya! Ab aap naye PIN se login kar sakte hain.", "ok");
          setTimeout(() => cleanup({ reset: true, tenantId: tenantInp.value.trim().toUpperCase() }), 1100);
        } catch (err) {
          if (closed) return;
          saveBtn.disabled = false;
          saveBtn.textContent = "Verify OTP & Reset PIN";
          setMsg(err.message || "PIN reset failed.", "err");
        }
      }

      otpInp.addEventListener("input", () => { otpInp.value = otpInp.value.replace(/\D/g, "").slice(0, 6); });
      newPinInp.addEventListener("input", () => { newPinInp.value = newPinInp.value.replace(/\D/g, "").slice(0, 6); });
      confPinInp.addEventListener("input", () => { confPinInp.value = confPinInp.value.replace(/\D/g, "").slice(0, 6); });
      sendBtn.addEventListener("click", sendResetOtp);
      resendBtn.addEventListener("click", handleResend);
      saveBtn.addEventListener("click", handleVerifyAndSave);
      closeBtn.addEventListener("click", () => cleanup({ reset: false, cancelled: true }));
      backdrop.addEventListener("click", (ev) => {
        if (ev.target === backdrop) cleanup({ reset: false, cancelled: true });
      });

      getFlowStatus("forgotPassword", true).then((st) => {
        if (closed) return;
        if (!st.active) {
          sendBtn.disabled = true;
          setMsg(getFlowDisabledMessage("forgotPassword", st), "err");
        }
      }).catch(() => {});
    });
  }

  /* Two-step Set / Reset Account Password via Email OTP (Zero Tenant ID required) */
  function openResetPasswordModal(options) {
    injectStyles();
    const opts = options || {};
    const portalTitle = String(opts.title || "Set / Reset Password via Email OTP");
    const defaultEmail = String(opts.defaultEmail || "").trim().toLowerCase();
    const resolveAccount = opts.resolveAccount; // async (email) => { email, accountLabel, instituteName, savePasswordHash: async (hash) => void }

    return new Promise((resolve) => {
      const backdrop = document.createElement("div");
      backdrop.className = "yn-otp-backdrop";
      backdrop.innerHTML = `
        <div class="yn-otp-box" role="dialog" aria-modal="true" aria-labelledby="ynRpTitle">
          <div class="yn-otp-head">
            <div>
              <div class="yn-otp-kicker">PASSWORD RECOVERY &amp; SETUP</div>
              <h3 class="yn-otp-title" id="ynRpTitle">${esc(portalTitle)}</h3>
            </div>
            <button type="button" class="yn-otp-close" id="ynRpCloseBtn" aria-label="Close">&times;</button>
          </div>

          <div id="ynRpStep1">
            <p class="yn-otp-sub">Apna registered Email ID dalein. Hum aapki coaching automatically detect karke 6-digit OTP bhejenge, jiske baad aap naya Password set kar sakte hain.</p>
            <label class="yn-otp-label" for="ynRpEmail">Registered Email Address *</label>
            <input id="ynRpEmail" class="yn-otp-text-input" type="email" autocomplete="email" placeholder="you@example.com" value="${esc(defaultEmail)}" />
            <div class="yn-otp-actions">
              <button type="button" class="yn-otp-btn yn-otp-btn-primary" id="ynRpSendBtn">Send Verification OTP</button>
            </div>
          </div>

          <div id="ynRpStep2" style="display:none;">
            <p class="yn-otp-sub" id="ynRpAccountInfo"></p>
            <label class="yn-otp-label" for="ynRpOtp">Enter 6-Digit Email OTP *</label>
            <input id="ynRpOtp" class="yn-otp-input" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="000000" style="margin-bottom:12px;" />
            <label class="yn-otp-label" for="ynRpNewPwd">New Password (min 6 characters) *</label>
            <input id="ynRpNewPwd" class="yn-otp-text-input" type="password" autocomplete="new-password" placeholder="Kam se kam 6 characters" />
            <label class="yn-otp-label" for="ynRpConfirmPwd">Confirm New Password *</label>
            <input id="ynRpConfirmPwd" class="yn-otp-text-input" type="password" autocomplete="new-password" placeholder="Password dobara enter karein" />
            <div class="yn-otp-actions">
              <button type="button" class="yn-otp-btn yn-otp-btn-primary" id="ynRpSaveBtn">Verify OTP &amp; Save Password</button>
            </div>
            <div class="yn-otp-meta">
              <span id="ynRpTimer">OTP valid for 5 minutes</span>
              <button type="button" class="yn-otp-link" id="ynRpResendBtn" disabled>Resend OTP</button>
            </div>
          </div>

          <div class="yn-otp-msg" id="ynRpMsg" role="alert"></div>
        </div>
      `;
      document.body.appendChild(backdrop);

      const closeBtn = backdrop.querySelector("#ynRpCloseBtn");
      const step1 = backdrop.querySelector("#ynRpStep1");
      const step2 = backdrop.querySelector("#ynRpStep2");
      const emailInp = backdrop.querySelector("#ynRpEmail");
      const sendBtn = backdrop.querySelector("#ynRpSendBtn");
      const accInfo = backdrop.querySelector("#ynRpAccountInfo");
      const otpInp = backdrop.querySelector("#ynRpOtp");
      const newPwdInp = backdrop.querySelector("#ynRpNewPwd");
      const confPwdInp = backdrop.querySelector("#ynRpConfirmPwd");
      const saveBtn = backdrop.querySelector("#ynRpSaveBtn");
      const resendBtn = backdrop.querySelector("#ynRpResendBtn");
      const timerEl = backdrop.querySelector("#ynRpTimer");
      const msgEl = backdrop.querySelector("#ynRpMsg");

      let resolvedAccount = null;
      let challengeId = "";
      let activeScriptUrl = "";
      let timerHandle = null;
      let closed = false;

      function setMsg(text, kind) {
        msgEl.textContent = text || "";
        msgEl.className = text ? `yn-otp-msg ${kind || "info"}` : "yn-otp-msg";
      }

      function cleanup(res) {
        if (closed) return;
        closed = true;
        if (timerHandle) clearInterval(timerHandle);
        backdrop.remove();
        resolve(res);
      }

      function startCooldown(sec) {
        let left = Math.max(5, Number(sec || 30));
        resendBtn.disabled = true;
        if (timerHandle) clearInterval(timerHandle);
        const tick = () => {
          if (left <= 0) {
            clearInterval(timerHandle);
            timerHandle = null;
            timerEl.textContent = "OTP nahi mila? Resend karein.";
            resendBtn.disabled = false;
            return;
          }
          timerEl.textContent = `Valid 5 min · Resend in ${left}s`;
          left -= 1;
        };
        tick();
        timerHandle = setInterval(tick, 1000);
      }

      async function sendResetOtp() {
        const email = String(emailInp.value || "").trim().toLowerCase();
        if (!isValidEmail(email)) {
          setMsg("Kripya valid registered Email ID dalein.", "err");
          return;
        }
        const flowStatus = await getFlowStatus("forgotPassword", true);
        if (!flowStatus.active) {
          setMsg(getFlowDisabledMessage("forgotPassword", flowStatus), "err");
          return;
        }

        sendBtn.disabled = true;
        sendBtn.textContent = "Checking Account...";
        setMsg("Aapki coaching aur account verify ho raha hai...", "info");
        try {
          resolvedAccount = await resolveAccount(email);
          if (!resolvedAccount) {
            sendBtn.disabled = false;
            sendBtn.textContent = "Send Verification OTP";
            setMsg("Selection cancel kar di gayi.", "info");
            return;
          }
          sendBtn.textContent = "Sending OTP...";
          const res = await sendOtp(resolvedAccount.email, "Password Reset", {
            instituteName: resolvedAccount.instituteName || "",
            institute: resolvedAccount.coach || {},
            forceRefresh: true,
            retryCount: 0
          });
          if (closed) return;
          challengeId = res.challengeId;
          if (res.scriptUrlUsed) activeScriptUrl = res.scriptUrlUsed;
          step1.style.display = "none";
          step2.style.display = "block";
          accInfo.textContent = `${resolvedAccount.accountLabel || "Account"} (${res.maskedEmail || maskEmail(resolvedAccount.email)}) par 6-digit OTP bhej diya gaya hai.`;
          setMsg("OTP bhej diya gaya hai. Neeche OTP aur naya Password enter karein.", "ok");
          startCooldown(res.cooldownSec || 30);
          otpInp.focus();
        } catch (err) {
          if (closed) return;
          sendBtn.disabled = false;
          sendBtn.textContent = "Send Verification OTP";
          setMsg(err.message || "Account lookup failed.", "err");
        }
      }

      async function handleResend() {
        if (!resolvedAccount) return;
        resendBtn.disabled = true;
        setMsg("Naya OTP bheja ja raha hai...", "info");
        try {
          const res = await sendOtp(resolvedAccount.email, "Password Reset", {
            instituteName: resolvedAccount.instituteName || "",
            institute: resolvedAccount.coach || {},
            scriptUrlOverride: activeScriptUrl || undefined,
            forceRefresh: !activeScriptUrl,
            retryCount: 0
          });
          if (closed) return;
          challengeId = res.challengeId;
          if (res.scriptUrlUsed) activeScriptUrl = res.scriptUrlUsed;
          setMsg("Naya 6-digit OTP email par bhej diya gaya hai.", "ok");
          startCooldown(res.cooldownSec || 30);
        } catch (err) {
          if (closed) return;
          if (isCooldownError(err)) {
            const left = parseCooldownRemainingSec(err, 30);
            setMsg(err.message || `Kripya ${left} seconds baad Resend karein.`, "err");
            startCooldown(left);
            return;
          }
          resendBtn.disabled = false;
          setMsg(err.message || "Resend failed.", "err");
        }
      }

      async function handleVerifyAndSave() {
        const otp = otpInp.value.replace(/\D/g, "");
        const newPwd = newPwdInp.value;
        const confPwd = confPwdInp.value;
        if (otp.length !== 6) {
          setMsg("6-digit OTP enter karein.", "err");
          otpInp.focus();
          return;
        }
        if (newPwd.length < 6) {
          setMsg("Naya Password kam se kam 6 characters ka hona chahiye.", "err");
          newPwdInp.focus();
          return;
        }
        if (newPwd !== confPwd) {
          setMsg("Dono passwords match nahi kar rahe hain.", "err");
          confPwdInp.focus();
          return;
        }

        saveBtn.disabled = true;
        saveBtn.textContent = "Verifying & Saving...";
        setMsg("OTP verify ho raha hai aur Password encrypt ho raha hai...", "info");
        try {
          const verifyRes = await verifyOtp(resolvedAccount.email, "Password Reset", challengeId, otp, {
            scriptUrlOverride: activeScriptUrl || undefined,
            forceRefresh: !activeScriptUrl
          });
          if (!global.YouNexAuth || typeof global.YouNexAuth.hashPassword !== "function") {
            throw new Error("Auth encryption module load nahi hua. Page refresh karein.");
          }
          const pwdHash = await global.YouNexAuth.hashPassword(newPwd);
          await resolvedAccount.savePasswordHash(pwdHash, verifyRes.verificationToken);
          if (closed) return;
          setMsg("Password successfully set ho gaya! Ab aap apne Email aur naye Password se login kar sakte hain.", "ok");
          setTimeout(() => cleanup({ reset: true, email: resolvedAccount.email }), 1100);
        } catch (err) {
          if (closed) return;
          saveBtn.disabled = false;
          saveBtn.textContent = "Verify OTP & Save Password";
          setMsg(err.message || "Password reset failed.", "err");
        }
      }

      otpInp.addEventListener("input", () => { otpInp.value = otpInp.value.replace(/\D/g, "").slice(0, 6); });
      emailInp.addEventListener("keydown", (ev) => { if (ev.key === "Enter") sendResetOtp(); });
      confPwdInp.addEventListener("keydown", (ev) => { if (ev.key === "Enter") handleVerifyAndSave(); });
      sendBtn.addEventListener("click", sendResetOtp);
      resendBtn.addEventListener("click", handleResend);
      saveBtn.addEventListener("click", handleVerifyAndSave);
      closeBtn.addEventListener("click", () => cleanup({ reset: false, cancelled: true }));
      backdrop.addEventListener("click", (ev) => {
        if (ev.target === backdrop) cleanup({ reset: false, cancelled: true });
      });

      getFlowStatus("forgotPassword", true).then((st) => {
        if (closed) return;
        if (!st.active) {
          sendBtn.disabled = true;
          setMsg(getFlowDisabledMessage("forgotPassword", st), "err");
        }
      }).catch(() => {});
    });
  }

  function getAppsScriptSource() {
    return [
      "/**",
      " * =========================================================================",
      " * YOU NEX — BRANDED AUTO-EMAIL, OTP & OFFICIAL PDF MAILER (APPS SCRIPT v5.5)",
      " * =========================================================================",
      " * Features:",
      " *  - Universal Deliverability Engine (Zero external image hotlinks in HTML,",
      " *    ASCII-clean RFC 5322 headers/subjects, automatic burst-limit retry,",
      " *    and automatic PDF-free fallback so emails deliver to ALL Gmail, Yahoo,",
      " *    Outlook, Rediff & custom-domain inboxes)",
      " *  - Persistent OTP Challenge Storage (CacheService + PropertiesService backup",
      " *    so valid OTPs never vanish early) + Exact Cooldown Sync",
      " *  - Spam-Proof OTP Email + Edge-to-Edge Branded Transactional Templates",
      " *  - White A4 Official Institute Letterhead PDF with Logo & Student Photo",
      " *  - Paced Server-Side Batch Delivery (batch_notify) with 22s Time-Budget",
      " *    Guard, Per-Recipient Isolation & Accurate Daily Quota Detection",
      " *",
      " * Setup / Upgrade Steps (2 Minutes, 100% Free):",
      " * 1. Go to https://script.google.com and open your You Nex project.",
      " * 2. Replace ALL code with this entire file and press Ctrl+S (Save).",
      " * 3. Click \"Deploy\" -> \"Manage deployments\" -> Edit (pencil) ->",
      " *    Execute as: \"Me\" · Who has access: \"Anyone\" ->",
      " *    Version: \"New version\" -> Click \"Deploy\" (approve permissions if asked).",
      " * =========================================================================",
      " */",
      "",
      "var APP_VERSION = \"5.5\";",
      "var OTP_TTL_SECONDS = 300;        // 5 minutes expiry",
      "var RESEND_COOLDOWN_SEC = 30;     // 30 seconds between OTP resends",
      "var MAX_SENDS_WINDOW_SEC = 900;   // 15 minutes rate-limit window",
      "var MAX_SENDS_PER_WINDOW = 10;    // Max 10 OTPs per email per 15 min",
      "var MAX_NOTIFY_PER_WINDOW = 60;   // Max 60 auto-notification emails per recipient per 15 min",
      "var MAX_BATCH_PER_CALL = 15;      // Safe recipients per server-side batch_notify call",
      "var BATCH_PACING_MS = 350;        // Delay between batch emails to avoid Gmail burst throttle",
      "var BATCH_TIME_BUDGET_MS = 22000; // Stop gracefully before Web App gateway timeout",
      "var MAX_VERIFY_ATTEMPTS = 5;      // Lock out OTP challenge after 5 wrong guesses",
      "",
      "function doGet() {",
      "  var quota = safeGetQuota();",
      "  var effEmail = safeGetEffectiveEmail();",
      "  return jsonResponse({",
      "    ok: true,",
      "    service: \"You Nex Branded Auto-Email, OTP & Official PDF Mailer\",",
      "    version: APP_VERSION,",
      "    mailAuthorized: quota >= 0,",
      "    senderEmail: effEmail ? maskEmail(effEmail) : \"\",",
      "    quotaRemaining: quota,",
      "    features: [",
      "      \"universal_deliverability\",",
      "      \"persistent_otp_fallback\",",
      "      \"cooldown_sync\",",
      "      \"burst_retry_pacing\",",
      "      \"pdf_fallback_guard\",",
      "      \"spam_proof_otp\",",
      "      \"clean_sender_guard\",",
      "      \"full_fit_brand_html\",",
      "      \"white_a4_pdf_letterhead\",",
      "      \"server_batch_notify\",",
      "      \"quota_guard\",",
      "      \"otp\",",
      "      \"attendance\",",
      "      \"corrections\",",
      "      \"fees\",",
      "      \"results\",",
      "      \"notices\",",
      "      \"teacher_alerts\",",
      "      \"test_email\"",
      "    ],",
      "    status: quota >= 0 ? \"ready\" : \"authorization_required\"",
      "  });",
      "}",
      "",
      "function doPost(e) {",
      "  try {",
      "    var raw = \"\";",
      "    if (e && e.postData && e.postData.contents) {",
      "      raw = e.postData.contents;",
      "    } else if (e && e.parameter && e.parameter.payload) {",
      "      raw = e.parameter.payload;",
      "    } else {",
      "      raw = \"{}\";",
      "    }",
      "    var data = JSON.parse(raw);",
      "    var action = String(data.action || \"\").trim().toLowerCase();",
      "",
      "    if (action === \"ping\" || action === \"diagnose\") {",
      "      var effEmail = safeGetEffectiveEmail();",
      "      var quota = safeGetQuota();",
      "      var cacheOk = testCacheHealth();",
      "      return jsonResponse({",
      "        ok: true,",
      "        status: quota >= 0 ? \"ready\" : \"authorization_required\",",
      "        version: APP_VERSION,",
      "        mailAuthorized: quota >= 0,",
      "        cacheAvailable: cacheOk,",
      "        senderEmail: effEmail ? maskEmail(effEmail) : \"\",",
      "        quotaRemaining: quota,",
      "        warning: quota < 0",
      "          ? \"MailApp permission authorize nahi hai ya 'Execute as: Me' select nahi hai. Deploy -> Manage deployments -> Edit -> Execute as: Me -> New version deploy karein.\"",
      "          : (quota === 0 ? \"Gmail daily sending limit (100/day) poori ho gayi hai. 24 ghante me reset hoga.\" : \"\")",
      "      });",
      "    }",
      "    if (action === \"send\") {",
      "      return handleSendOtp(data);",
      "    }",
      "    if (action === \"verify\") {",
      "      return handleVerifyOtp(data);",
      "    }",
      "    if (action === \"notify\") {",
      "      return handleNotifyEmail(data);",
      "    }",
      "    if (action === \"batch_notify\") {",
      "      return handleBatchNotify(data);",
      "    }",
      "    return jsonResponse({ ok: false, error: \"Unsupported action.\" });",
      "  } catch (err) {",
      "    return jsonResponse({ ok: false, error: \"Request failed: \" + String(err && err.message ? err.message : err) });",
      "  }",
      "}",
      "",
      "function safeGetEffectiveEmail() {",
      "  try {",
      "    return normalizeEmail(Session.getEffectiveUser().getEmail() || \"\");",
      "  } catch (e) {",
      "    return \"\";",
      "  }",
      "}",
      "",
      "function testCacheHealth() {",
      "  try {",
      "    var c = CacheService.getScriptCache();",
      "    if (!c) return false;",
      "    c.put(\"_yn_ping\", \"1\", 10);",
      "    return true;",
      "  } catch (e) {",
      "    return false;",
      "  }",
      "}",
      "",
      "function safeCacheGet(cache, key) {",
      "  try {",
      "    return cache ? cache.get(key) : null;",
      "  } catch (e) {",
      "    return null;",
      "  }",
      "}",
      "",
      "function safeCachePut(cache, key, val, ttlSec) {",
      "  try {",
      "    if (cache) {",
      "      cache.put(key, String(val), ttlSec);",
      "      return true;",
      "    }",
      "  } catch (e) {",
      "    // Fallback handled by caller",
      "  }",
      "  return false;",
      "}",
      "",
      "function safeCacheRemove(cache, key) {",
      "  try {",
      "    if (cache) cache.remove(key);",
      "  } catch (e) {}",
      "}",
      "",
      "function cleanupExpiredOtpProps(props) {",
      "  try {",
      "    var all = props.getProperties();",
      "    var now = Date.now();",
      "    var keys = Object.keys(all);",
      "    var cleaned = 0;",
      "    for (var i = 0; i < keys.length && cleaned < 20; i++) {",
      "      var k = keys[i];",
      "      if (k.indexOf(\"otp_ch_\") !== 0) continue;",
      "      try {",
      "        var rec = JSON.parse(all[k] || \"{}\");",
      "        if (!rec.expiresAt || now > Number(rec.expiresAt) + 60000) {",
      "          props.deleteProperty(k);",
      "          cleaned++;",
      "        }",
      "      } catch (eParse) {",
      "        props.deleteProperty(k);",
      "        cleaned++;",
      "      }",
      "    }",
      "  } catch (e) {}",
      "}",
      "",
      "function saveOtpChallenge(cache, key, recordJson, ttlSec) {",
      "  var savedCache = safeCachePut(cache, key, recordJson, ttlSec);",
      "  var savedProps = false;",
      "  try {",
      "    var props = PropertiesService.getScriptProperties();",
      "    if (props) {",
      "      props.setProperty(key, recordJson);",
      "      savedProps = true;",
      "      if (Math.random() < 0.25) cleanupExpiredOtpProps(props);",
      "    }",
      "  } catch (e) {}",
      "  return savedCache || savedProps;",
      "}",
      "",
      "function loadOtpChallenge(cache, key) {",
      "  var raw = safeCacheGet(cache, key);",
      "  if (raw) return raw;",
      "  try {",
      "    var props = PropertiesService.getScriptProperties();",
      "    return props ? props.getProperty(key) : null;",
      "  } catch (e) {",
      "    return null;",
      "  }",
      "}",
      "",
      "function removeOtpChallenge(cache, key) {",
      "  safeCacheRemove(cache, key);",
      "  try {",
      "    var props = PropertiesService.getScriptProperties();",
      "    if (props) props.deleteProperty(key);",
      "  } catch (e) {}",
      "}",
      "",
      "function classifyMailError(errMsg) {",
      "  var m = String(errMsg || \"\");",
      "  var lower = m.toLowerCase();",
      "  if (/attachment|body size|too large|size limit|email total attachments/i.test(lower)) {",
      "    return {",
      "      quotaExhausted: false,",
      "      transient: false,",
      "      attachmentError: true,",
      "      message: m",
      "    };",
      "  }",
      "  if (/for one day|daily.*limit|quota|exceeded.*maximum.*emails|limit exceeded.*mail.*day/i.test(lower)) {",
      "    return {",
      "      quotaExhausted: true,",
      "      transient: false,",
      "      message: \"Gmail daily email sending limit poori ho gayi hai (Free Gmail: ~100/day, naye account par aur kam). 24 ghante baad quota reset hoga.\"",
      "    };",
      "  }",
      "  if (/too many times in a short time|service invoked too many|try utilities\\.sleep|temporar|timed out|backend error/i.test(lower)) {",
      "    return {",
      "      quotaExhausted: false,",
      "      transient: true,",
      "      message: \"Gmail temporary burst limit aaya. Kuch second baad dobara koshish karein.\"",
      "    };",
      "  }",
      "  if (/invalid email|invalid.*address|bad.*recipient|recipient.*invalid/i.test(lower)) {",
      "    return {",
      "      quotaExhausted: false,",
      "      transient: false,",
      "      invalidEmail: true,",
      "      message: \"Recipient email address valid nahi hai: \" + m",
      "    };",
      "  }",
      "  if (/permission|authorization|not authorized|script\\.send_mail|access denied/i.test(lower)) {",
      "    return {",
      "      quotaExhausted: false,",
      "      transient: false,",
      "      authError: true,",
      "      message: \"Apps Script ko Gmail send permission nahi mili hai. script.google.com me ek baar 'testMailPermission' run karke Allow karein aur 'Execute as: Me' ke saath New Version deploy karein.\"",
      "    };",
      "  }",
      "  return {",
      "    quotaExhausted: false,",
      "    transient: false,",
      "    message: m || \"Email delivery failed\"",
      "  };",
      "}",
      "",
      "/**",
      " * Helper you can optionally run ONCE inside script.google.com editor",
      " * to force Google's OAuth permission prompt if MailApp was not authorized.",
      " */",
      "function testMailPermission() {",
      "  var q = safeGetQuota();",
      "  var em = safeGetEffectiveEmail();",
      "  Logger.log(\"You Nex Mailer v\" + APP_VERSION + \" | Sender: \" + em + \" | Remaining Daily Quota: \" + q);",
      "  return { ok: q >= 0, sender: em, quotaRemaining: q };",
      "}",
      "",
      "/**",
      " * High-deliverability sender with:",
      " *  - Clean RFC 5322 From name & ASCII-safe Subject",
      " *  - Automatic retry on Gmail burst-rate errors",
      " *  - Automatic PDF-free fallback if attachment causes send failure",
      " */",
      "function sendEmailClean(mailOptions) {",
      "  var cleanTo = normalizeEmail(mailOptions.to);",
      "  if (!isValidEmail(cleanTo)) {",
      "    return { ok: false, invalidEmail: true, error: \"Valid recipient email address nahi hai.\" };",
      "  }",
      "",
      "  var cleanOpts = {",
      "    to: cleanTo,",
      "    subject: sanitizeHeaderSubject(mailOptions.subject || \"Notification\"),",
      "    body: String(mailOptions.body || \"\"),",
      "    htmlBody: String(mailOptions.htmlBody || \"\"),",
      "    name: sanitizeSenderName(mailOptions.name || \"You Nex\")",
      "  };",
      "  var hasAttachment = Boolean(mailOptions.attachments && mailOptions.attachments.length);",
      "  if (hasAttachment) {",
      "    cleanOpts.attachments = mailOptions.attachments;",
      "  }",
      "",
      "  var maxAttempts = 3;",
      "  var lastErr = null;",
      "  var pdfFallback = false;",
      "",
      "  for (var attempt = 1; attempt <= maxAttempts; attempt++) {",
      "    try {",
      "      MailApp.sendEmail(cleanOpts);",
      "      return {",
      "        ok: true,",
      "        attempts: attempt,",
      "        pdfAttached: Boolean(cleanOpts.attachments && cleanOpts.attachments.length),",
      "        pdfFallback: pdfFallback",
      "      };",
      "    } catch (err) {",
      "      var errMsg = String(err && err.message ? err.message : err);",
      "      var info = classifyMailError(errMsg);",
      "      lastErr = info;",
      "",
      "      if (info.quotaExhausted || info.invalidEmail || info.authError) {",
      "        return {",
      "          ok: false,",
      "          quotaExhausted: Boolean(info.quotaExhausted),",
      "          invalidEmail: Boolean(info.invalidEmail),",
      "          authError: Boolean(info.authError),",
      "          error: info.message",
      "        };",
      "      }",
      "",
      "      // If PDF attachment caused failure, drop attachment and retry immediately",
      "      if (cleanOpts.attachments && (info.attachmentError || attempt === 2)) {",
      "        delete cleanOpts.attachments;",
      "        pdfFallback = true;",
      "        try { Utilities.sleep(450); } catch (eS1) {}",
      "        continue;",
      "      }",
      "",
      "      if (info.transient && attempt < maxAttempts) {",
      "        try { Utilities.sleep(1000 * attempt); } catch (eS2) {}",
      "        continue;",
      "      }",
      "",
      "      // Final fallback attempt without HTML if malformed HTML/size was rejected",
      "      if (attempt < maxAttempts) {",
      "        if (cleanOpts.attachments) {",
      "          delete cleanOpts.attachments;",
      "          pdfFallback = true;",
      "        }",
      "        try { Utilities.sleep(800); } catch (eS3) {}",
      "        continue;",
      "      }",
      "    }",
      "  }",
      "",
      "  return {",
      "    ok: false,",
      "    quotaExhausted: Boolean(lastErr && lastErr.quotaExhausted),",
      "    error: (lastErr && lastErr.message) || \"Email send nahi ho saka.\"",
      "  };",
      "}",
      "",
      "function safeGetQuota() {",
      "  try {",
      "    return Number(MailApp.getRemainingDailyQuota());",
      "  } catch (e) {",
      "    return -1;",
      "  }",
      "}",
      "",
      "function sanitizeSenderName(name) {",
      "  var raw = String(name || \"You Nex\").trim();",
      "  // Never put an email address inside RFC 5322 From Display Name (triggers anti-phishing filters)",
      "  if (!raw || raw.indexOf(\"@\") !== -1) return \"You Nex\";",
      "  var cleaned = raw",
      "    .replace(/[\\r\\n<>\",;\\\\()[\\]:|]/g, \" \")",
      "    .replace(/\\u2014|\\u2013/g, \"-\")",
      "    .replace(/\\s+/g, \" \")",
      "    .trim()",
      "    .slice(0, 64);",
      "  return cleaned || \"You Nex\";",
      "}",
      "",
      "function sanitizeHeaderSubject(subj) {",
      "  return String(subj || \"Notification\")",
      "    .replace(/[\\r\\n]+/g, \" \")",
      "    .replace(/\\u20B9/g, \"Rs. \")",
      "    .replace(/\\u2014|\\u2013/g, \"-\")",
      "    .replace(/\\s+/g, \" \")",
      "    .trim()",
      "    .slice(0, 140) || \"Notification\";",
      "}",
      "",
      "function extractInstituteBranding(data) {",
      "  var src = (data && data.institute && typeof data.institute === \"object\") ? data.institute : {};",
      "  var d = (data && data.data && typeof data.data === \"object\") ? data.data : {};",
      "  var rawBrand = sanitizeShort(data && data.brand ? data.brand : \"You Nex\", 60);",
      "  var brandFallback = (rawBrand && rawBrand.indexOf(\"@\") === -1) ? rawBrand : \"You Nex\";",
      "  var rawName = sanitizeShort(src.name || (data && data.instituteName) || \"\", 90);",
      "  if (rawName && rawName.indexOf(\"@\") !== -1) rawName = \"\";",
      "  if (!rawName || rawName.toLowerCase() === \"coaching institute\") {",
      "    rawName = sanitizeShort(src.name || \"\", 90) || rawName || brandFallback;",
      "  }",
      "  var instName = (rawName && rawName.indexOf(\"@\") === -1) ? rawName : brandFallback;",
      "  var logoUrl = sanitizeSafeUrl(src.logoUrl || d.logoUrl || \"\");",
      "  var city = sanitizeShort(src.city || src.address || d.city || \"\", 120);",
      "  var mobile = sanitizeShort(src.mobile || src.helpline || d.helpline || \"\", 32);",
      "  var instEmail = normalizeEmail(src.email || d.instituteEmail || \"\");",
      "  if (!isValidEmail(instEmail)) instEmail = \"\";",
      "  var owner = sanitizeShort(src.owner || src.director || d.director || \"\", 80);",
      "  var tenantId = sanitizeShort(src.tenantId || src.id || d.tenantId || \"\", 36);",
      "  var websiteUrl = sanitizeSafeUrl(src.websiteUrl || d.websiteUrl || \"\");",
      "",
      "  var words = instName.replace(/[^A-Za-z0-9 ]/g, \" \").trim().split(/\\s+/).filter(Boolean);",
      "  var initials = words.length >= 2",
      "    ? (words[0].charAt(0) + words[1].charAt(0)).toUpperCase()",
      "    : instName.replace(/[^A-Za-z0-9]/g, \"\").slice(0, 2).toUpperCase();",
      "  if (!initials) initials = \"IN\";",
      "",
      "  return {",
      "    name: instName,",
      "    brand: brandFallback,",
      "    logoUrl: logoUrl,",
      "    city: city,",
      "    mobile: mobile,",
      "    email: instEmail,",
      "    owner: owner,",
      "    tenantId: tenantId,",
      "    websiteUrl: websiteUrl,",
      "    initials: initials",
      "  };",
      "}",
      "",
      "function fetchImageAsDataUri(url) {",
      "  var safeUrl = sanitizeSafeUrl(url);",
      "  if (!safeUrl || safeUrl.indexOf(\"https://\") !== 0) return \"\";",
      "  if (/^https:\\/\\/(localhost|127\\.|10\\.|192\\.168\\.|169\\.254\\.|172\\.(1[6-9]|2\\d|3[01])\\.|\\[::1\\])/i.test(safeUrl)) {",
      "    return \"\";",
      "  }",
      "  try {",
      "    var cache = CacheService.getScriptCache();",
      "    var cKey = \"img_b64_\" + sha256Hex(safeUrl).slice(0, 32);",
      "    var cached = safeCacheGet(cache, cKey);",
      "    if (cached) return cached;",
      "",
      "    var resp = UrlFetchApp.fetch(safeUrl, {",
      "      muteHttpExceptions: true,",
      "      followRedirects: true",
      "    });",
      "    if (!resp || resp.getResponseCode() !== 200) return \"\";",
      "    var blob = resp.getBlob();",
      "    var ct = String(blob.getContentType() || \"\").toLowerCase().split(\";\")[0].trim();",
      "    if (ct !== \"image/png\" && ct !== \"image/jpeg\" && ct !== \"image/jpg\" && ct !== \"image/webp\" && ct !== \"image/gif\") {",
      "      return \"\";",
      "    }",
      "    var bytes = blob.getBytes();",
      "    // Cap at 350KB so inline Base64 PDF stays compact & fast to convert",
      "    if (!bytes || bytes.length === 0 || bytes.length > 350000) return \"\";",
      "    var dataUri = \"data:\" + (ct === \"image/jpg\" ? \"image/jpeg\" : ct) + \";base64,\" + Utilities.base64Encode(bytes);",
      "    if (dataUri.length < 90000) {",
      "      safeCachePut(cache, cKey, dataUri, 1800);",
      "    }",
      "    return dataUri;",
      "  } catch (e) {",
      "    return \"\";",
      "  }",
      "}",
      "",
      "/**",
      " * Clean, Full-Fit, High-Deliverability Brand Transactional Email Layout (v5.4)",
      " * Uses crisp CSS monogram header (zero external <img> hotlinks in email body",
      " * so free @gmail.com delivers reliably to ANY external Gmail/Yahoo/Outlook inbox).",
      " * Real institute logo & student passport photo remain embedded inside the A4 PDF.",
      " */",
      "function buildBrandedEmailHtml(cfg) {",
      "  var inst = cfg.inst;",
      "  var accentColor = cfg.accentColor || \"#111827\";",
      "  var statusColor = cfg.statusColor || accentColor;",
      "  var statusLabel = cfg.statusLabel || \"\";",
      "  var rightStamp = cfg.rightStamp || Utilities.formatDate(new Date(), \"Asia/Kolkata\", \"dd MMM yyyy\");",
      "  var heroValue = cfg.heroValue || \"\";",
      "  var heroSub = cfg.heroSub || \"\";",
      "  var heroIsCode = Boolean(cfg.heroIsCode);",
      "  var heroColor = cfg.heroColor || \"#111827\";",
      "  var greeting = cfg.greeting || \"\";",
      "  var intro = cfg.intro || \"\";",
      "  var rows = cfg.rows || [];",
      "  var ctaLabel = cfg.ctaLabel || \"\";",
      "  var ctaUrl = sanitizeSafeUrl(cfg.ctaUrl || \"\");",
      "  var attachmentName = cfg.attachmentName || \"\";",
      "  var footerNote = cfg.footerNote || \"\";",
      "",
      "  // Zero external image hotlinks in HTML body for maximum cross-provider inbox delivery",
      "  var brandLogoHtml =",
      "    '<td style=\"width:42px;vertical-align:middle;padding-right:10px;\">' +",
      "      '<div style=\"width:36px;height:36px;background:#111827;border-radius:8px;text-align:center;line-height:36px;font-size:13px;font-weight:700;color:#ffffff;letter-spacing:0.5px;\">' +",
      "        escapeHtml(inst.initials) +",
      "      '</div>' +",
      "    '</td>';",
      "",
      "  var headerSub = [inst.city, inst.mobile].filter(Boolean).join(\" | \");",
      "",
      "  var rowsHtml = rows.map(function (r) {",
      "    return '<tr>' +",
      "      '<td style=\"padding:10px 10px 10px 0;border-bottom:1px solid #f3f4f6;color:#6b7280;font-size:13px;font-weight:500;text-align:left;white-space:nowrap;vertical-align:top;\">' +",
      "        escapeHtml(r[0]) +",
      "      '</td>' +",
      "      '<td style=\"padding:10px 0 10px 10px;border-bottom:1px solid #f3f4f6;color:#111827;font-size:13.5px;font-weight:600;text-align:right;vertical-align:top;word-break:break-word;\">' +",
      "        escapeHtml(r[1]) +",
      "      '</td>' +",
      "    '</tr>';",
      "  }).join(\"\");",
      "",
      "  var heroSectionHtml = \"\";",
      "  if (heroValue) {",
      "    if (heroIsCode) {",
      "      heroSectionHtml =",
      "        '<div style=\"margin:18px 0 20px;padding:18px 16px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;text-align:center;\">' +",
      "          '<div style=\"font-size:32px;font-weight:700;letter-spacing:8px;color:#111827;font-variant-numeric:tabular-nums;line-height:1.2;\">' +",
      "            escapeHtml(heroValue) +",
      "          '</div>' +",
      "          (heroSub ? '<div style=\"font-size:12px;color:#6b7280;margin-top:8px;\">' + escapeHtml(heroSub) + '</div>' : '') +",
      "        '</div>';",
      "    } else {",
      "      heroSectionHtml =",
      "        '<div style=\"margin:12px 0 18px;\">' +",
      "          '<div style=\"font-size:26px;font-weight:700;color:' + heroColor + ';letter-spacing:-0.02em;line-height:1.2;font-variant-numeric:tabular-nums;\">' +",
      "            escapeHtml(heroValue) +",
      "          '</div>' +",
      "          (heroSub ? '<div style=\"font-size:13px;color:#6b7280;margin-top:5px;line-height:1.45;\">' + escapeHtml(heroSub) + '</div>' : '') +",
      "        '</div>';",
      "    }",
      "  }",
      "",
      "  var attachmentHtml = attachmentName",
      "    ? '<div style=\"margin-top:18px;padding:11px 14px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;font-size:12.5px;color:#374151;line-height:1.5;\">' +",
      "        '<strong style=\"color:#111827;\">PDF Attached:</strong> ' + escapeHtml(attachmentName) +",
      "      '</div>'",
      "    : '';",
      "",
      "  var ctaHtml = ctaUrl",
      "    ? '<div style=\"margin-top:20px;\">' +",
      "        '<a href=\"' + escapeHtml(ctaUrl) + '\" style=\"display:inline-block;background:' + accentColor + ';color:#ffffff;text-decoration:none;font-weight:600;font-size:13.5px;padding:10px 20px;border-radius:8px;\">' +",
      "          escapeHtml(ctaLabel || \"Open Portal\") +",
      "        '</a>' +",
      "      '</div>'",
      "    : '';",
      "",
      "  var footerLine1 = [inst.owner ? (\"Director: \" + inst.owner) : \"\", inst.city].filter(Boolean).join(\" | \");",
      "  var footerLine2 = [",
      "    inst.mobile ? (\"Helpline: \" + inst.mobile) : \"\",",
      "    inst.email ? inst.email : \"\",",
      "    inst.tenantId ? (\"Code: \" + inst.tenantId) : \"\"",
      "  ].filter(Boolean).join(\" | \");",
      "",
      "  return (",
      "    '<!DOCTYPE html><html><head><meta charset=\"UTF-8\" />' +",
      "    '<meta name=\"viewport\" content=\"width=device-width,initial-scale=1.0\" />' +",
      "    '<style>' +",
      "      '@media only screen and (min-width:620px){' +",
      "        '.yn-outer{background-color:#f4f5f7 !important;padding:24px 12px !important;}' +",
      "        '.yn-card{border:1px solid #e5e7eb !important;border-radius:12px !important;overflow:hidden !important;}' +",
      "        '.yn-pad{padding-left:26px !important;padding-right:26px !important;}' +",
      "      '}' +",
      "    '</style></head>' +",
      "    '<body style=\"margin:0;padding:0;background-color:#ffffff;color:#111827;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica Neue,Arial,sans-serif;-webkit-text-size-adjust:100%;\">' +",
      "      '<table role=\"presentation\" class=\"yn-outer\" style=\"width:100%;border-collapse:collapse;background-color:#ffffff;\">' +",
      "        '<tr><td align=\"center\" style=\"padding:0;\">' +",
      "          '<table role=\"presentation\" class=\"yn-card\" style=\"width:100%;max-width:600px;border-collapse:collapse;background-color:#ffffff;\">' +",
      "            '<tr><td style=\"height:3px;background:' + statusColor + ';font-size:0;line-height:0;\">&nbsp;</td></tr>' +",
      "            '<tr><td class=\"yn-pad\" style=\"padding:18px 16px 14px;border-bottom:1px solid #e5e7eb;\">' +",
      "              '<table role=\"presentation\" style=\"width:100%;border-collapse:collapse;\"><tr>' +",
      "                brandLogoHtml +",
      "                '<td style=\"vertical-align:middle;\">' +",
      "                  '<div style=\"font-size:15.5px;font-weight:700;color:#111827;line-height:1.25;\">' + escapeHtml(inst.name) + '</div>' +",
      "                  (headerSub ? '<div style=\"font-size:11.5px;color:#6b7280;margin-top:2px;line-height:1.35;\">' + escapeHtml(headerSub) + '</div>' : '') +",
      "                '</td>' +",
      "                '<td style=\"vertical-align:middle;text-align:right;white-space:nowrap;padding-left:8px;\">' +",
      "                  '<div style=\"font-size:11.5px;color:#6b7280;font-weight:500;\">' + escapeHtml(rightStamp) + '</div>' +",
      "                '</td>' +",
      "              '</tr></table>' +",
      "            '</td></tr>' +",
      "            '<tr><td class=\"yn-pad\" style=\"padding:22px 16px 24px;\">' +",
      "              (statusLabel ? (",
      "                '<div style=\"font-size:11px;font-weight:700;letter-spacing:0.07em;text-transform:uppercase;color:' + statusColor + ';margin-bottom:6px;\">' +",
      "                  escapeHtml(statusLabel) +",
      "                '</div>'",
      "              ) : '') +",
      "              heroSectionHtml +",
      "              (greeting ? '<div style=\"font-size:14.5px;font-weight:600;color:#111827;margin:0 0 6px;\">' + escapeHtml(greeting) + '</div>' : '') +",
      "              (intro ? '<p style=\"margin:0 0 18px;font-size:14px;color:#4b5563;line-height:1.6;\">' + escapeHtml(intro) + '</p>' : '') +",
      "              (rowsHtml ? (",
      "                '<table role=\"presentation\" style=\"width:100%;border-collapse:collapse;border-top:1px solid #e5e7eb;margin-top:4px;\">' +",
      "                  rowsHtml +",
      "                '</table>'",
      "              ) : '') +",
      "              attachmentHtml +",
      "              ctaHtml +",
      "              (footerNote ? '<p style=\"margin:18px 0 0;font-size:12.5px;color:#6b7280;line-height:1.55;\">' + escapeHtml(footerNote) + '</p>' : '') +",
      "            '</td></tr>' +",
      "            '<tr><td class=\"yn-pad\" style=\"padding:16px 16px 20px;background-color:#fafafa;border-top:1px solid #e5e7eb;\">' +",
      "              '<div style=\"font-size:13px;font-weight:700;color:#111827;\">' + escapeHtml(inst.name) + '</div>' +",
      "              (footerLine1 ? '<div style=\"font-size:12px;color:#6b7280;margin-top:4px;line-height:1.5;\">' + escapeHtml(footerLine1) + '</div>' : '') +",
      "              (footerLine2 ? '<div style=\"font-size:11.5px;color:#6b7280;margin-top:2px;line-height:1.5;\">' + escapeHtml(footerLine2) + '</div>' : '') +",
      "              '<div style=\"margin-top:10px;font-size:11px;color:#9ca3af;line-height:1.45;\">' +",
      "                'Official communication from ' + escapeHtml(inst.name) + '.' +",
      "              '</div>' +",
      "            '</td></tr>' +",
      "          '</table>' +",
      "        '</td></tr>' +",
      "      '</table>' +",
      "    '</body></html>'",
      "  );",
      "}",
      "",
      "function buildCleanOtpHtml(inst, otp, purpose) {",
      "  var subLine = [inst.city, inst.mobile ? (\"Helpline: \" + inst.mobile) : \"\"].filter(Boolean).join(\" | \");",
      "  return (",
      "    '<!DOCTYPE html><html><head><meta charset=\"UTF-8\" /><meta name=\"viewport\" content=\"width=device-width,initial-scale=1.0\" /></head>' +",
      "    '<body style=\"margin:0;padding:0;background:#ffffff;color:#111827;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Arial,sans-serif;\">' +",
      "      '<table role=\"presentation\" style=\"width:100%;max-width:560px;margin:0 auto;border-collapse:collapse;background:#ffffff;\">' +",
      "        '<tr><td style=\"padding:20px 16px 14px;border-bottom:1px solid #e5e7eb;\">' +",
      "          '<div style=\"font-size:16px;font-weight:700;color:#111827;\">' + escapeHtml(inst.name) + '</div>' +",
      "          (subLine ? '<div style=\"font-size:12px;color:#6b7280;margin-top:2px;\">' + escapeHtml(subLine) + '</div>' : '') +",
      "        '</td></tr>' +",
      "        '<tr><td style=\"padding:22px 16px;\">' +",
      "          '<p style=\"margin:0 0 14px;font-size:14.5px;color:#374151;line-height:1.55;\">Namaste,<br/>' + escapeHtml(purpose) + ' ke liye aapka 6-digit OTP neeche diya gaya hai:</p>' +",
      "          '<div style=\"margin:16px 0 18px;padding:16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;text-align:center;\">' +",
      "            '<div style=\"font-size:32px;font-weight:700;letter-spacing:8px;color:#111827;font-variant-numeric:tabular-nums;\">' + escapeHtml(otp) + '</div>' +",
      "            '<div style=\"font-size:12px;color:#6b7280;margin-top:6px;\">Valid for 5 minutes</div>' +",
      "          '</div>' +",
      "          '<p style=\"margin:0;font-size:13px;color:#6b7280;line-height:1.5;\">Agar aapne ye request nahi ki thi to is message ko ignore karein. Ye code kisi ke saath share na karein.</p>' +",
      "        '</td></tr>' +",
      "        '<tr><td style=\"padding:14px 16px;border-top:1px solid #f3f4f6;font-size:12px;color:#9ca3af;\">' +",
      "          escapeHtml(inst.name) + (inst.owner ? (\" | \" + escapeHtml(inst.owner)) : \"\") +",
      "        '</td></tr>' +",
      "      '</table>' +",
      "    '</body></html>'",
      "  );",
      "}",
      "",
      "function handleSendOtp(data) {",
      "  var email = normalizeEmail(data.email);",
      "  if (!isValidEmail(email)) {",
      "    return jsonResponse({ ok: false, error: \"Valid email address enter karein.\" });",
      "  }",
      "",
      "  var quota = safeGetQuota();",
      "  if (quota < 0) {",
      "    return jsonResponse({",
      "      ok: false,",
      "      authError: true,",
      "      quotaRemaining: -1,",
      "      error: \"Apps Script ko Gmail send permission nahi mili hai. script.google.com me 'Execute as: Me' ke saath New Version deploy karein.\"",
      "    });",
      "  }",
      "  if (quota === 0) {",
      "    return jsonResponse({",
      "      ok: false,",
      "      quotaExhausted: true,",
      "      quotaRemaining: 0,",
      "      error: \"Gmail daily email limit (100/day) poori ho gayi hai. 24 ghante me quota reset hoga.\"",
      "    });",
      "  }",
      "",
      "  var purpose = sanitizeShort(data.purpose || \"Verification\", 48);",
      "  var inst = extractInstituteBranding(data);",
      "",
      "  var cache = CacheService.getScriptCache();",
      "  var emailHash = sha256Hex(email);",
      "  var cooldownKey = \"otp_cd_\" + emailHash;",
      "  var cooldownRaw = safeCacheGet(cache, cooldownKey);",
      "  if (cooldownRaw) {",
      "    var cdUntil = Number(cooldownRaw);",
      "    var cdLeft = (cdUntil > Date.now())",
      "      ? Math.max(1, Math.min(RESEND_COOLDOWN_SEC, Math.ceil((cdUntil - Date.now()) / 1000)))",
      "      : RESEND_COOLDOWN_SEC;",
      "    return jsonResponse({",
      "      ok: false,",
      "      code: \"COOLDOWN\",",
      "      cooldownRemainingSec: cdLeft,",
      "      error: \"Kripya naya OTP bhejne se pehle \" + cdLeft + \" seconds pratiksha karein.\"",
      "    });",
      "  }",
      "",
      "  var rateKey = \"otp_rl_\" + emailHash;",
      "  var sentCount = Number(safeCacheGet(cache, rateKey) || 0);",
      "  if (sentCount >= MAX_SENDS_PER_WINDOW) {",
      "    return jsonResponse({ ok: false, error: \"Bahut zyada OTP requests ho gayi hain. 15 minute baad koshish karein.\" });",
      "  }",
      "",
      "  var otp = generateSixDigitOtp();",
      "  var challengeId = Utilities.getUuid().replace(/-/g, \"\");",
      "  var salt = Utilities.getUuid().replace(/-/g, \"\");",
      "  var otpHash = sha256Hex(otp + \"|\" + email + \"|\" + purpose + \"|\" + salt);",
      "",
      "  var record = {",
      "    email: email,",
      "    purpose: purpose,",
      "    salt: salt,",
      "    otpHash: otpHash,",
      "    attempts: 0,",
      "    expiresAt: Date.now() + (OTP_TTL_SECONDS * 1000)",
      "  };",
      "",
      "  var chKey = \"otp_ch_\" + challengeId;",
      "  var stored = saveOtpChallenge(cache, chKey, JSON.stringify(record), OTP_TTL_SECONDS);",
      "  if (!stored) {",
      "    return jsonResponse({ ok: false, error: \"OTP session store nahi ho saki. Dobara try karein.\" });",
      "  }",
      "",
      "  var subject = inst.name + \" OTP: \" + otp;",
      "  var plainBody =",
      "    \"Namaste,\\n\\n\" +",
      "    purpose + \" ke liye aapka 6-digit OTP hai: \" + otp + \"\\n\\n\" +",
      "    \"Ye OTP 5 minute tak valid hai. Kripya ise kisi ke saath share na karein.\\n\\n\" +",
      "    inst.name + (inst.city ? (\"\\n\" + inst.city) : \"\") + (inst.mobile ? (\"\\nHelpline: \" + inst.mobile) : \"\");",
      "",
      "  var htmlBody = buildCleanOtpHtml(inst, otp, purpose);",
      "",
      "  var sendRes = sendEmailClean({",
      "    to: email,",
      "    subject: subject,",
      "    body: plainBody,",
      "    htmlBody: htmlBody,",
      "    name: sanitizeSenderName(inst.name)",
      "  });",
      "",
      "  if (!sendRes.ok) {",
      "    removeOtpChallenge(cache, chKey);",
      "    return jsonResponse({",
      "      ok: false,",
      "      quotaExhausted: Boolean(sendRes.quotaExhausted),",
      "      authError: Boolean(sendRes.authError),",
      "      quotaRemaining: safeGetQuota(),",
      "      error: sendRes.error || \"OTP email send nahi ho saka.\"",
      "    });",
      "  }",
      "",
      "  var nextCdUntil = Date.now() + (RESEND_COOLDOWN_SEC * 1000);",
      "  safeCachePut(cache, cooldownKey, String(nextCdUntil), RESEND_COOLDOWN_SEC);",
      "  safeCachePut(cache, rateKey, String(sentCount + 1), MAX_SENDS_WINDOW_SEC);",
      "",
      "  return jsonResponse({",
      "    ok: true,",
      "    challengeId: challengeId,",
      "    maskedEmail: maskEmail(email),",
      "    expiresInSec: OTP_TTL_SECONDS,",
      "    cooldownSec: RESEND_COOLDOWN_SEC,",
      "    quotaRemaining: safeGetQuota()",
      "  });",
      "}",
      "",
      "function handleVerifyOtp(data) {",
      "  var email = normalizeEmail(data.email);",
      "  var purpose = sanitizeShort(data.purpose || \"Verification\", 48);",
      "  var challengeId = String(data.challengeId || \"\").replace(/[^a-zA-Z0-9]/g, \"\");",
      "  var otp = String(data.otp || \"\").replace(/\\D/g, \"\");",
      "",
      "  if (!challengeId || otp.length !== 6) {",
      "    return jsonResponse({ ok: false, error: \"6-digit valid OTP enter karein.\" });",
      "  }",
      "",
      "  var cache = CacheService.getScriptCache();",
      "  var key = \"otp_ch_\" + challengeId;",
      "  var raw = loadOtpChallenge(cache, key);",
      "  if (!raw) {",
      "    return jsonResponse({ ok: false, error: \"OTP expire ho chuka hai ya invalid hai. Naya OTP bhejein.\" });",
      "  }",
      "",
      "  var record = JSON.parse(raw);",
      "  if (Date.now() > Number(record.expiresAt || 0)) {",
      "    removeOtpChallenge(cache, key);",
      "    return jsonResponse({ ok: false, error: \"OTP expire ho chuka hai. Kripya Resend karein.\" });",
      "  }",
      "",
      "  if (record.email !== email || record.purpose !== purpose) {",
      "    return jsonResponse({ ok: false, error: \"OTP session mismatch. Dobara OTP request karein.\" });",
      "  }",
      "",
      "  if (Number(record.attempts || 0) >= MAX_VERIFY_ATTEMPTS) {",
      "    removeOtpChallenge(cache, key);",
      "    return jsonResponse({ ok: false, error: \"Bahut zyada galat attempts. Naya OTP bhejein.\" });",
      "  }",
      "",
      "  var expectedHash = sha256Hex(otp + \"|\" + email + \"|\" + purpose + \"|\" + record.salt);",
      "  if (!constantTimeEqual(expectedHash, record.otpHash)) {",
      "    record.attempts = Number(record.attempts || 0) + 1;",
      "    var remainingSec = Math.max(15, Math.ceil((record.expiresAt - Date.now()) / 1000));",
      "    if (record.attempts >= MAX_VERIFY_ATTEMPTS) {",
      "      removeOtpChallenge(cache, key);",
      "      return jsonResponse({ ok: false, error: \"5 galat attempts ke baad OTP cancel ho gaya. Naya OTP bhejein.\" });",
      "    }",
      "    saveOtpChallenge(cache, key, JSON.stringify(record), remainingSec);",
      "    return jsonResponse({",
      "      ok: false,",
      "      error: \"Galat OTP. \" + (MAX_VERIFY_ATTEMPTS - record.attempts) + \" attempts bache hain.\"",
      "    });",
      "  }",
      "",
      "  removeOtpChallenge(cache, key);",
      "",
      "  var token = sha256Hex(challengeId + \"|\" + email + \"|\" + Date.now() + \"|\" + Utilities.getUuid()).slice(0, 32);",
      "  return jsonResponse({",
      "    ok: true,",
      "    verified: true,",
      "    email: email,",
      "    purpose: purpose,",
      "    verificationToken: token,",
      "    verifiedAt: Date.now()",
      "  });",
      "}",
      "",
      "function pdfSafeText(str) {",
      "  return String(str || \"\").replace(/\\u20B9/g, \"Rs. \");",
      "}",
      "",
      "/**",
      " * Authentic Print-Ready White A4 Official Institute Letterhead PDF (v5.4)",
      " * Embeds registered Institute Logo & Student Passport Photo via Base64 (<=350KB each).",
      " */",
      "function buildOfficialPdfBlob(cfg) {",
      "  var inst = cfg.inst;",
      "  var docTitle = sanitizeShort(cfg.docTitle || \"OFFICIAL CONFIRMATION\", 80);",
      "  var docSub = sanitizeShort(cfg.docSub || \"Official Registered Institute Record\", 110);",
      "  var badgeText = sanitizeShort(cfg.badgeText || \"VERIFIED\", 40);",
      "  var accentColor = cfg.accentColor || \"#111827\";",
      "  var heroLabel = sanitizeShort(cfg.heroLabel || \"\", 50);",
      "  var heroValue = sanitizeShort(cfg.heroValue || \"\", 50);",
      "  var heroSub = sanitizeShort(cfg.heroSub || \"\", 90);",
      "  var rows = cfg.rows || [];",
      "  var note = sanitizeShort(cfg.note || \"\", 360);",
      "  var fileName = String(cfg.fileName || \"Document\").replace(/[^A-Za-z0-9_-]/g, \"_\").slice(0, 64) || \"Document\";",
      "  var issuedOn = Utilities.formatDate(new Date(), \"Asia/Kolkata\", \"dd-MM-yyyy, hh:mm a\");",
      "",
      "  var logoDataUri = inst.logoUrl ? fetchImageAsDataUri(inst.logoUrl) : \"\";",
      "  var photoDataUri = cfg.studentPhotoUrl ? fetchImageAsDataUri(cfg.studentPhotoUrl) : \"\";",
      "",
      "  var logoCellHtml = logoDataUri",
      "    ? '<td style=\"width:72px;vertical-align:middle;padding-right:14px;\">' +",
      "        '<img src=\"' + logoDataUri + '\" style=\"width:62px;height:62px;object-fit:contain;display:block;border:1px solid #e5e7eb;border-radius:6px;padding:3px;background:#ffffff;\" />' +",
      "      '</td>'",
      "    : '<td style=\"width:62px;vertical-align:middle;padding-right:12px;\">' +",
      "        '<div style=\"width:52px;height:52px;background:#111827;border-radius:8px;text-align:center;line-height:52px;font-size:19px;font-weight:800;color:#ffffff;letter-spacing:1px;\">' +",
      "          escapeHtml(inst.initials) +",
      "        '</div>' +",
      "      '</td>';",
      "",
      "  var instLines = [];",
      "  if (inst.city) instLines.push(inst.city);",
      "  var contactRow = [];",
      "  if (inst.mobile) contactRow.push(\"Helpline: \" + inst.mobile);",
      "  if (inst.email) contactRow.push(\"Email: \" + inst.email);",
      "  if (inst.tenantId) contactRow.push(\"Reg. Code: \" + inst.tenantId);",
      "  if (contactRow.length) instLines.push(contactRow.join(\"  |  \"));",
      "  if (inst.websiteUrl) instLines.push(\"Website: \" + inst.websiteUrl.replace(/^https?:\\/\\//i, \"\"));",
      "",
      "  var trHtml = rows.map(function (r, idx) {",
      "    var bg = (idx % 2 === 1) ? \"#fafafa\" : \"#ffffff\";",
      "    return '<tr style=\"background:' + bg + ';\">' +",
      "      '<td style=\"padding:9px 12px;border-bottom:1px solid #e5e7eb;border-right:1px solid #e5e7eb;color:#4b5563;font-size:11.5px;font-weight:700;width:36%;\">' + escapeHtml(pdfSafeText(r[0])) + '</td>' +",
      "      '<td style=\"padding:9px 12px;border-bottom:1px solid #e5e7eb;color:#111827;font-size:12px;font-weight:700;\">' + escapeHtml(pdfSafeText(r[1])) + '</td>' +",
      "    '</tr>';",
      "  }).join(\"\");",
      "",
      "  var pdfHtml =",
      "    '<!DOCTYPE html><html><head><meta charset=\"UTF-8\" />' +",
      "    '<style>' +",
      "      '@page { size: A4 portrait; margin: 12mm; }' +",
      "      'body { font-family: Arial, Helvetica, sans-serif; color: #111827; margin: 0; padding: 0; background: #ffffff; }' +",
      "    '</style></head><body>' +",
      "    '<div style=\"border:1.5px solid #111827;background:#ffffff;\">' +",
      "      '<div style=\"height:4px;background:' + accentColor + ';\"></div>' +",
      "      '<div style=\"padding:20px 24px 22px;\">' +",
      "        '<table style=\"width:100%;border-collapse:collapse;margin-bottom:12px;\"><tr>' +",
      "          logoCellHtml +",
      "          '<td style=\"vertical-align:middle;\">' +",
      "            '<div style=\"font-size:21px;font-weight:800;color:#111827;text-transform:uppercase;letter-spacing:0.4px;line-height:1.2;\">' + escapeHtml(pdfSafeText(inst.name)) + '</div>' +",
      "            instLines.map(function (ln, i) {",
      "              return '<div style=\"font-size:' + (i === 0 ? \"11.5px\" : \"10px\") + ';color:' + (i === 0 ? \"#374151\" : \"#6b7280\") + ';margin-top:3px;\">' + escapeHtml(pdfSafeText(ln)) + '</div>';",
      "            }).join(\"\") +",
      "          '</td>' +",
      "        '</tr></table>' +",
      "        '<div style=\"height:2px;background:#111827;margin-bottom:2px;\"></div>' +",
      "        '<div style=\"height:1px;background:#9ca3af;margin-bottom:16px;\"></div>' +",
      "        '<table style=\"width:100%;border-collapse:collapse;margin-bottom:14px;\">' +",
      "          '<tr>' +",
      "            '<td style=\"vertical-align:middle;\">' +",
      "              '<div style=\"font-size:15.5px;font-weight:800;color:#111827;letter-spacing:0.3px;\">' + escapeHtml(pdfSafeText(docTitle)) + '</div>' +",
      "              '<div style=\"font-size:10.5px;color:#6b7280;margin-top:2px;\">' + escapeHtml(pdfSafeText(docSub)) + ' | Issued: ' + escapeHtml(issuedOn) + '</div>' +",
      "            '</td>' +",
      "            '<td style=\"text-align:right;vertical-align:middle;\">' +",
      "              '<div style=\"display:inline-block;padding:5px 12px;border:1.5px solid ' + accentColor + ';color:' + accentColor + ';font-size:10px;font-weight:800;letter-spacing:0.8px;border-radius:4px;\">' + escapeHtml(pdfSafeText(badgeText)) + '</div>' +",
      "            '</td>' +",
      "          '</tr>' +",
      "        '</table>' +",
      "        (heroValue ? (",
      "          '<table style=\"width:100%;border-collapse:collapse;margin:10px 0 18px;\">' +",
      "            '<tr>' +",
      "              '<td style=\"background:#f9fafb;border:1px solid #d1d5db;border-left:4px solid ' + accentColor + ';padding:13px 16px;vertical-align:middle;\">' +",
      "                '<div style=\"font-size:9.5px;font-weight:700;color:#6b7280;letter-spacing:0.9px;text-transform:uppercase;\">' + escapeHtml(pdfSafeText(heroLabel)) + '</div>' +",
      "                '<div style=\"font-size:24px;font-weight:800;color:#111827;margin-top:3px;line-height:1.2;\">' + escapeHtml(pdfSafeText(heroValue)) + '</div>' +",
      "                (heroSub ? '<div style=\"font-size:11px;color:#4b5563;margin-top:4px;\">' + escapeHtml(pdfSafeText(heroSub)) + '</div>' : '') +",
      "              '</td>' +",
      "              (photoDataUri ? (",
      "                '<td style=\"width:92px;padding-left:14px;vertical-align:middle;text-align:right;\">' +",
      "                  '<div style=\"display:inline-block;border:1px solid #9ca3af;padding:3px;background:#ffffff;\">' +",
      "                    '<img src=\"' + photoDataUri + '\" style=\"width:74px;height:86px;object-fit:cover;display:block;\" />' +",
      "                  '</div>' +",
      "                '</td>'",
      "              ) : '') +",
      "            '</tr>' +",
      "          '</table>'",
      "        ) : '') +",
      "        '<table style=\"width:100%;border-collapse:collapse;border:1px solid #d1d5db;margin-top:4px;\">' + trHtml + '</table>' +",
      "        (note ? (",
      "          '<div style=\"margin-top:16px;padding:10px 12px;background:#f9fafb;border:1px solid #e5e7eb;font-size:11px;color:#374151;line-height:1.55;\">' +",
      "            '<strong>Note:</strong> ' + escapeHtml(pdfSafeText(note)) +",
      "          '</div>'",
      "        ) : '') +",
      "        '<table style=\"width:100%;border-collapse:collapse;margin-top:38px;\">' +",
      "          '<tr>' +",
      "            '<td style=\"font-size:10px;color:#6b7280;vertical-align:bottom;line-height:1.55;width:58%;\">' +",
      "              '<div style=\"font-weight:700;color:#111827;font-size:11px;\">' + escapeHtml(pdfSafeText(inst.name)) + '</div>' +",
      "              (inst.city ? '<div>' + escapeHtml(pdfSafeText(inst.city)) + '</div>' : '') +",
      "              (inst.mobile || inst.email ? '<div>' + escapeHtml(pdfSafeText([inst.mobile ? (\"Helpline: \" + inst.mobile) : \"\", inst.email ? (\"Email: \" + inst.email) : \"\"].filter(Boolean).join(\" | \"))) + '</div>' : '') +",
      "              '<div style=\"margin-top:4px;color:#9ca3af;\">Computer-generated official document | Valid without physical stamp</div>' +",
      "            '</td>' +",
      "            '<td style=\"text-align:right;vertical-align:bottom;width:42%;\">' +",
      "              '<div style=\"display:inline-block;border-top:1.2px solid #111827;padding-top:6px;min-width:175px;text-align:center;\">' +",
      "                '<div style=\"font-size:11.5px;font-weight:800;color:#111827;\">' + escapeHtml(pdfSafeText(inst.owner || \"Authorized Signatory\")) + '</div>' +",
      "                '<div style=\"font-size:10px;color:#4b5563;margin-top:2px;\">Director / Authorized Signatory</div>' +",
      "                '<div style=\"font-size:10px;color:#6b7280;margin-top:1px;\">' + escapeHtml(pdfSafeText(inst.name)) + '</div>' +",
      "              '</div>' +",
      "            '</td>' +",
      "          '</tr>' +",
      "        '</table>' +",
      "      '</div>' +",
      "    '</div>' +",
      "    '</body></html>';",
      "",
      "  return Utilities.newBlob(pdfHtml, \"text/html\", fileName + \".html\")",
      "    .getAs(\"application/pdf\")",
      "    .setName(fileName + \".pdf\");",
      "}",
      "",
      "function handleNotifyEmail(data) {",
      "  var result = deliverSingleNotification(data);",
      "  if (!result.ok) {",
      "    return jsonResponse(result);",
      "  }",
      "  return jsonResponse({",
      "    ok: true,",
      "    sent: true,",
      "    pdfAttached: Boolean(result.pdfAttached),",
      "    pdfFallback: Boolean(result.pdfFallback),",
      "    template: result.template,",
      "    maskedEmail: result.maskedEmail,",
      "    quotaRemaining: safeGetQuota()",
      "  });",
      "}",
      "",
      "function handleBatchNotify(data) {",
      "  var rawItems = Array.isArray(data && data.items) ? data.items : [];",
      "  if (!rawItems.length) {",
      "    return jsonResponse({ ok: true, sentCount: 0, failedCount: 0, failedList: [], quotaRemaining: safeGetQuota() });",
      "  }",
      "  var initialQuota = safeGetQuota();",
      "  if (initialQuota < 0) {",
      "    return jsonResponse({",
      "      ok: false,",
      "      authError: true,",
      "      quotaRemaining: -1,",
      "      error: \"Apps Script ko Gmail send permission nahi mili hai. script.google.com me 'Execute as: Me' ke saath New Version deploy karein.\"",
      "    });",
      "  }",
      "  if (initialQuota === 0) {",
      "    return jsonResponse({",
      "      ok: true,",
      "      sentCount: 0,",
      "      failedCount: rawItems.length,",
      "      failedList: [{ email: \"all\", error: \"Gmail daily email limit (100/day) poori ho gayi hai.\" }],",
      "      quotaExhausted: true,",
      "      quotaRemaining: 0",
      "    });",
      "  }",
      "",
      "  var limit = Math.min(rawItems.length, MAX_BATCH_PER_CALL);",
      "  var sentCount = 0;",
      "  var failedCount = 0;",
      "  var failedList = [];",
      "  var quotaExhausted = false;",
      "  var timedOut = false;",
      "  var processedCount = 0;",
      "  var startedAt = Date.now();",
      "",
      "  for (var i = 0; i < limit; i++) {",
      "    // Graceful time-budget check so Apps Script never hits HTTP gateway timeout",
      "    if (i > 0 && (Date.now() - startedAt) >= BATCH_TIME_BUDGET_MS) {",
      "      timedOut = true;",
      "      break;",
      "    }",
      "",
      "    var item = rawItems[i] || {};",
      "    var merged = {",
      "      email: item.email,",
      "      template: item.template || data.template || \"general_notice\",",
      "      brand: item.brand || data.brand || \"You Nex\",",
      "      instituteName: item.instituteName || data.instituteName || \"\",",
      "      institute: item.institute || data.institute || {},",
      "      data: item.data || {}",
      "    };",
      "",
      "    processedCount = i + 1;",
      "",
      "    try {",
      "      var res = deliverSingleNotification(merged);",
      "      if (res && res.ok) {",
      "        sentCount++;",
      "      } else {",
      "        failedCount++;",
      "        if (res && res.quotaExhausted) {",
      "          quotaExhausted = true;",
      "          failedList.push({ email: maskEmail(normalizeEmail(item.email || \"\")), error: res.error || \"Daily quota exhausted\" });",
      "          failedCount += (limit - 1 - i);",
      "          processedCount = limit;",
      "          break;",
      "        }",
      "        if (failedList.length < 25) {",
      "          failedList.push({ email: maskEmail(normalizeEmail(item.email || \"\")), error: (res && res.error) || \"Delivery failed\" });",
      "        }",
      "      }",
      "    } catch (itemErr) {",
      "      var errInfo = classifyMailError(itemErr && itemErr.message ? itemErr.message : itemErr);",
      "      failedCount++;",
      "      if (errInfo.quotaExhausted) {",
      "        quotaExhausted = true;",
      "        failedList.push({ email: maskEmail(normalizeEmail(item.email || \"\")), error: errInfo.message });",
      "        failedCount += (limit - 1 - i);",
      "        processedCount = limit;",
      "        break;",
      "      }",
      "      if (failedList.length < 25) {",
      "        failedList.push({ email: maskEmail(normalizeEmail(item.email || \"\")), error: errInfo.message });",
      "      }",
      "    }",
      "",
      "    // Pace sends to prevent Gmail's per-second burst throttle",
      "    if (i + 1 < limit) {",
      "      try { Utilities.sleep(BATCH_PACING_MS); } catch (eSleep) {}",
      "    }",
      "  }",
      "",
      "  return jsonResponse({",
      "    ok: true,",
      "    sentCount: sentCount,",
      "    failedCount: failedCount,",
      "    processedCount: processedCount,",
      "    remainingStartIndex: timedOut ? processedCount : -1,",
      "    timedOut: timedOut,",
      "    failedList: failedList,",
      "    quotaExhausted: quotaExhausted,",
      "    quotaRemaining: safeGetQuota()",
      "  });",
      "}",
      "",
      "function deliverSingleNotification(data) {",
      "  var email = normalizeEmail(data.email);",
      "  if (!isValidEmail(email)) {",
      "    return { ok: false, invalidEmail: true, error: \"Valid recipient email required.\" };",
      "  }",
      "",
      "  var quota = safeGetQuota();",
      "  if (quota < 0) {",
      "    return {",
      "      ok: false,",
      "      authError: true,",
      "      quotaRemaining: -1,",
      "      error: \"Apps Script ko Gmail send permission nahi mili hai. script.google.com me 'Execute as: Me' ke saath New Version deploy karein.\"",
      "    };",
      "  }",
      "  if (quota === 0) {",
      "    return {",
      "      ok: false,",
      "      quotaExhausted: true,",
      "      quotaRemaining: 0,",
      "      error: \"Gmail daily email limit (100/day) poori ho gayi hai. 24 ghante me quota reset hoga.\"",
      "    };",
      "  }",
      "",
      "  var cache = CacheService.getScriptCache();",
      "  var nRateKey = \"ntf_rl_\" + sha256Hex(email);",
      "  var nCount = Number(safeCacheGet(cache, nRateKey) || 0);",
      "  if (nCount >= MAX_NOTIFY_PER_WINDOW) {",
      "    return { ok: false, error: \"Is email par 15 minute me maximum notifications (\" + MAX_NOTIFY_PER_WINDOW + \") bheji ja chuki hain. Thodi der baad try karein.\" };",
      "  }",
      "",
      "  var template = sanitizeShort(data.template || \"admission_submitted\", 40).toLowerCase();",
      "  var inst = extractInstituteBranding(data);",
      "  var d = (data.data && typeof data.data === \"object\") ? data.data : {};",
      "",
      "  var stuName = sanitizeShort(d.studentName || \"Student\", 80);",
      "  var father = sanitizeShort(d.father || \"\", 80);",
      "  var mother = sanitizeShort(d.mother || \"\", 80);",
      "  var mobile = sanitizeShort(d.mobile || \"\", 30);",
      "  var dob = sanitizeShort(d.dob || \"\", 25);",
      "  var gender = sanitizeShort(d.gender || \"\", 20);",
      "  var address = sanitizeShort(d.address || \"\", 160);",
      "  var studentPhotoUrl = sanitizeSafeUrl(d.studentPhotoUrl || d.photoUrl || \"\");",
      "",
      "  var refNo = sanitizeShort(d.refNo || \"\", 40);",
      "  var rollNo = sanitizeShort(d.rollNo || \"\", 30);",
      "  var course = sanitizeShort(d.course || \"\", 80);",
      "  var batch = sanitizeShort(d.batch || \"\", 80);",
      "  var tenantId = sanitizeShort(d.tenantId || inst.tenantId || \"\", 36);",
      "  var corId = sanitizeShort(d.corId || \"\", 40);",
      "  var remark = sanitizeShort(d.remark || d.note || \"\", 260);",
      "  var changesText = sanitizeShort(d.changesSummary || \"\", 450);",
      "  var trackerUrl = sanitizeSafeUrl(d.trackerUrl || \"\");",
      "  var loginUrl = sanitizeSafeUrl(d.loginUrl || \"\");",
      "  var feeSummary = sanitizeShort(d.feeSummary || \"\", 140);",
      "  var dateStr = sanitizeShort(d.date || d.dueDate || \"\", 30);",
      "  var timeStr = sanitizeShort(d.time || \"\", 30);",
      "  var statusStr = sanitizeShort(d.status || \"\", 40);",
      "  var receiptId = sanitizeShort(d.receiptId || \"\", 40);",
      "  var rawPaid = d.amountPaid !== undefined && d.amountPaid !== \"\" ? d.amountPaid : (d.amount !== undefined ? d.amount : \"\");",
      "  var amountPaid = sanitizeShort(rawPaid, 40);",
      "  var paymentMode = sanitizeShort(d.paymentMode || d.mode || \"\", 30);",
      "  var rawDue = d.remainingDue !== undefined && d.remainingDue !== \"\" ? d.remainingDue : (d.dueAmount !== undefined ? d.dueAmount : \"\");",
      "  var remainingDue = sanitizeShort(rawDue, 40);",
      "  var autoDisc = Number(d.discount || 0) > 0 ? (\"Rs. \" + d.discount + (d.couponCode ? \" (\" + d.couponCode + \")\" : \"\")) : \"\";",
      "  var discountText = sanitizeShort(d.discountText || autoDisc, 80);",
      "  var examName = sanitizeShort(d.examName || \"\", 90);",
      "  var subject = sanitizeShort(d.subject || \"\", 80);",
      "  var scoreText = sanitizeShort(d.scoreText || d.score || \"\", 60);",
      "  var rankText = sanitizeShort(d.rankText || d.rank || \"\", 40);",
      "  var rawPct = d.attPct || (d.overallPct !== undefined && d.overallPct !== \"\" ? (String(d.overallPct).indexOf(\"%\") >= 0 ? d.overallPct : (d.overallPct + \"%\")) : \"\");",
      "  var attPct = sanitizeShort(rawPct, 30);",
      "  var markedBy = sanitizeShort(d.markedBy || d.signatory || \"\", 50);",
      "  var noticeTitle = sanitizeShort(d.noticeTitle || d.title || \"\", 100);",
      "  var noticeBody = sanitizeShort(d.noticeBody || d.message || \"\", 600);",
      "",
      "  var mailSubject = \"\";",
      "  var statusLabel = \"\";",
      "  var statusColor = \"#1d4ed8\";",
      "  var accentColor = \"#111827\";",
      "  var heroValue = \"\";",
      "  var heroSub = \"\";",
      "  var heroColor = \"#111827\";",
      "  var greeting = \"Hi \" + stuName + \",\";",
      "  var intro = \"\";",
      "  var rows = [];",
      "  var ctaLabel = \"\";",
      "  var ctaUrl = \"\";",
      "  var footerNote = \"\";",
      "  var pdfCfg = null;",
      "",
      "  if (template === \"admission_submitted\") {",
      "    mailSubject = \"Application Received\" + (refNo ? (\" (\" + refNo + \")\") : \"\") + \" - \" + inst.name;",
      "    statusLabel = \"APPLICATION RECEIVED\";",
      "    statusColor = \"#b45309\";",
      "    accentColor = \"#111827\";",
      "    heroValue = refNo || \"Submitted\";",
      "    heroSub = \"Pending review by \" + inst.name;",
      "    intro = \"Your online admission application has been submitted. Save this reference number to track live approval status or request corrections.\";",
      "    if (father) rows.push([\"Father's Name\", father]);",
      "    if (course) rows.push([\"Course\", course]);",
      "    if (batch) rows.push([\"Preferred Batch\", batch]);",
      "    if (feeSummary) rows.push([\"Fee Summary\", feeSummary]);",
      "    rows.push([\"Status\", \"Pending Admin Approval\"]);",
      "    ctaLabel = \"Track Application Status\";",
      "    ctaUrl = trackerUrl || inst.websiteUrl;",
      "    footerNote = \"Once approved, your Official Roll Number and Admission Confirmation PDF will be emailed automatically.\";",
      "",
      "  } else if (template === \"admission_approved\") {",
      "    mailSubject = \"Admission Confirmed\" + (rollNo ? (\" - Roll No. \" + rollNo) : \"\") + \" | \" + inst.name;",
      "    statusLabel = \"ADMISSION CONFIRMED\";",
      "    statusColor = \"#15803d\";",
      "    accentColor = \"#111827\";",
      "    heroValue = rollNo ? (\"Roll No. \" + rollNo) : \"Confirmed\";",
      "    heroSub = [course, batch].filter(Boolean).join(\" | \");",
      "    intro = \"Congratulations! Your admission to \" + inst.name + \" is confirmed. Your Admission Confirmation Letter PDF is attached below.\";",
      "    if (refNo) rows.push([\"Reference No\", refNo]);",
      "    if (father) rows.push([\"Father's Name\", father]);",
      "    if (mother) rows.push([\"Mother's Name\", mother]);",
      "    if (course) rows.push([\"Course\", course]);",
      "    if (batch) rows.push([\"Batch\", batch]);",
      "    if (feeSummary) rows.push([\"Fee Details\", feeSummary]);",
      "    if (dateStr) rows.push([\"Admission Date\", dateStr]);",
      "    if (tenantId) rows.push([\"Institute Code\", tenantId]);",
      "    ctaLabel = \"Open Student Portal\";",
      "    ctaUrl = loginUrl || trackerUrl || inst.websiteUrl;",
      "    footerNote = \"Sign in to the Student App using this email (\" + email + \") via OTP or password to view attendance, fees, and results.\";",
      "",
      "    var pdfRows = [",
      "      [\"Student Full Name\", stuName],",
      "      [\"Official Roll Number\", rollNo || \"Issued\"]",
      "    ];",
      "    if (refNo) pdfRows.push([\"Admission Reference No\", refNo]);",
      "    if (father) pdfRows.push([\"Father / Guardian Name\", father]);",
      "    if (mother) pdfRows.push([\"Mother's Name\", mother]);",
      "    if (gender || dob) pdfRows.push([\"Gender / DOB\", [gender, dob].filter(Boolean).join(\" | \")]);",
      "    if (mobile) pdfRows.push([\"Mobile Number\", mobile]);",
      "    pdfRows.push([\"Registered Email\", email]);",
      "    if (course) pdfRows.push([\"Course Enrolled\", course]);",
      "    if (batch) pdfRows.push([\"Assigned Batch\", batch]);",
      "    if (feeSummary) pdfRows.push([\"Fee Summary\", feeSummary]);",
      "    if (address) pdfRows.push([\"Address\", address]);",
      "    pdfRows.push([\"Admission Date\", dateStr || Utilities.formatDate(new Date(), \"Asia/Kolkata\", \"dd-MM-yyyy\")]);",
      "    if (tenantId) pdfRows.push([\"Institute Code\", tenantId]);",
      "",
      "    pdfCfg = {",
      "      inst: inst,",
      "      docTitle: \"ADMISSION CONFIRMATION LETTER\",",
      "      docSub: \"Official Student Enrollment & Roll Number Allotment\",",
      "      badgeText: \"CONFIRMED\",",
      "      accentColor: \"#15803d\",",
      "      heroLabel: \"OFFICIAL ROLL NUMBER\",",
      "      heroValue: \"Roll No. \" + (rollNo || refNo || \"Issued\"),",
      "      heroSub: [course, batch].filter(Boolean).join(\" | \"),",
      "      studentPhotoUrl: studentPhotoUrl,",
      "      rows: pdfRows,",
      "      note: \"Log in to the Student App with your registered email (\" + email + \") to access daily attendance, fee receipts, notices, and exam results.\",",
      "      fileName: \"Admission_Confirmation_\" + (rollNo || refNo || stuName)",
      "    };",
      "",
      "  } else if (template === \"admission_rejected\") {",
      "    mailSubject = \"Admission Update\" + (refNo ? (\" (\" + refNo + \")\") : \"\") + \" - \" + inst.name;",
      "    statusLabel = \"APPLICATION UPDATE\";",
      "    statusColor = \"#b91c1c\";",
      "    accentColor = \"#111827\";",
      "    heroValue = refNo || \"Update\";",
      "    heroSub = \"Action needed from institute office\";",
      "    intro = \"There is an update from \" + inst.name + \" regarding your admission application.\";",
      "    if (course) rows.push([\"Course\", course]);",
      "    if (remark) rows.push([\"Admin Remark\", remark]);",
      "    ctaLabel = \"Check Status\";",
      "    ctaUrl = trackerUrl || inst.websiteUrl;",
      "",
      "  } else if (template === \"correction_submitted\") {",
      "    mailSubject = \"Correction Request Logged\" + (corId ? (\" (\" + corId + \")\") : \"\") + \" - \" + inst.name;",
      "    statusLabel = \"CORRECTION UNDER REVIEW\";",
      "    statusColor = \"#1d4ed8\";",
      "    accentColor = \"#111827\";",
      "    heroValue = corId || \"Logged\";",
      "    heroSub = \"Submitted for admin verification\";",
      "    intro = \"We have received your form correction request. Track live approval status anytime using your Correction ID.\";",
      "    if (refNo) rows.push([\"Ref / Roll No\", refNo]);",
      "    if (changesText) rows.push([\"Requested Fields\", changesText]);",
      "    if (remark) rows.push([\"Reason\", remark]);",
      "    ctaLabel = \"Track Correction Status\";",
      "    ctaUrl = trackerUrl || inst.websiteUrl;",
      "",
      "  } else if (template === \"correction_approved\") {",
      "    mailSubject = \"Correction Approved\" + (corId ? (\" (\" + corId + \")\") : \"\") + \" - \" + inst.name;",
      "    statusLabel = \"RECORD UPDATED\";",
      "    statusColor = \"#15803d\";",
      "    accentColor = \"#111827\";",
      "    heroValue = corId || \"Approved\";",
      "    heroSub = \"Approved & applied to student record\";",
      "    intro = \"Your requested profile changes have been verified and updated in \" + inst.name + \"'s official records.\";",
      "    if (refNo) rows.push([\"Ref / Roll No\", refNo]);",
      "    if (changesText) rows.push([\"Updated Fields\", changesText]);",
      "    if (remark) rows.push([\"Admin Note\", remark]);",
      "    ctaLabel = \"View Updated Record\";",
      "    ctaUrl = trackerUrl || inst.websiteUrl;",
      "",
      "    pdfCfg = {",
      "      inst: inst,",
      "      docTitle: \"CORRECTION CONFIRMATION SLIP\",",
      "      docSub: \"Official Student Record Update Confirmation\",",
      "      badgeText: \"UPDATED\",",
      "      accentColor: \"#15803d\",",
      "      heroLabel: \"CORRECTION ID\",",
      "      heroValue: corId || \"Approved\",",
      "      heroSub: \"Applied on \" + (dateStr || Utilities.formatDate(new Date(), \"Asia/Kolkata\", \"dd-MM-yyyy\")),",
      "      studentPhotoUrl: studentPhotoUrl,",
      "      rows: [",
      "        [\"Student Name\", stuName],",
      "        [\"Ref / Roll No\", refNo || rollNo || \"-\"],",
      "        [\"Registered Email\", email],",
      "        [\"Updated Fields\", changesText || \"Student Profile Updated\"],",
      "        [\"Status\", \"Approved & Synced\"],",
      "        [\"Date\", dateStr || Utilities.formatDate(new Date(), \"Asia/Kolkata\", \"dd-MM-yyyy\")]",
      "      ],",
      "      note: \"Updated details are now synced across institute records, ID card, and the Student App.\",",
      "      fileName: \"Correction_Approved_\" + (corId || stuName)",
      "    };",
      "",
      "  } else if (template === \"correction_rejected\") {",
      "    mailSubject = \"Correction Update\" + (corId ? (\" (\" + corId + \")\") : \"\") + \" - \" + inst.name;",
      "    statusLabel = \"CORRECTION DECLINED\";",
      "    statusColor = \"#b91c1c\";",
      "    accentColor = \"#111827\";",
      "    heroValue = corId || \"Update\";",
      "    heroSub = \"Review remark attached below\";",
      "    intro = \"Your correction request could not be approved. Please check the admin remark below or contact the institute office.\";",
      "    if (refNo) rows.push([\"Ref / Roll No\", refNo]);",
      "    if (changesText) rows.push([\"Requested Fields\", changesText]);",
      "    if (remark) rows.push([\"Admin Remark\", remark]);",
      "    ctaLabel = \"View Status\";",
      "    ctaUrl = trackerUrl || inst.websiteUrl;",
      "",
      "  } else if (template === \"attendance_marked\") {",
      "    var attStatus = statusStr || \"Present\";",
      "    var stUp = String(attStatus).toUpperCase();",
      "    var isAbs = stUp === \"ABSENT\";",
      "    var isLate = stUp === \"LATE\";",
      "    var isLeave = stUp === \"LEAVE\";",
      "    statusColor = isAbs ? \"#dc2626\" : (isLate ? \"#b45309\" : (isLeave ? \"#1d4ed8\" : \"#15803d\"));",
      "    heroColor = statusColor;",
      "    statusLabel = \"DAILY ATTENDANCE\";",
      "    mailSubject = \"Attendance: \" + attStatus + \" - \" + stuName + \" (\" + (dateStr || \"Today\") + \") | \" + inst.name;",
      "    heroValue = attStatus;",
      "    heroSub = [dateStr || \"Today\", batch, attPct ? (\"Overall \" + attPct) : \"\"].filter(Boolean).join(\" | \");",
      "    intro = isAbs",
      "      ? (\"Attendance alert: \" + stuName + \" was marked Absent for class on \" + (dateStr || \"today\") + \".\")",
      "      : (\"Attendance for \" + stuName + \" has been recorded as \" + attStatus + \" for \" + (dateStr || \"today\") + \".\");",
      "    if (rollNo) rows.push([\"Roll No\", rollNo]);",
      "    if (batch) rows.push([\"Batch\", batch]);",
      "    if (course) rows.push([\"Course\", course]);",
      "    if (subject) rows.push([\"Subject\", subject]);",
      "    if (timeStr) rows.push([\"Time\", timeStr]);",
      "    if (attPct) rows.push([\"Overall Attendance\", attPct]);",
      "    if (markedBy) rows.push([\"Marked By\", markedBy]);",
      "    ctaLabel = \"View Attendance\";",
      "    ctaUrl = loginUrl || trackerUrl || inst.websiteUrl;",
      "    footerNote = isAbs ? \"Please inform the institute office if this absence was planned.\" : \"\";",
      "",
      "  } else if (template === \"fee_receipt\") {",
      "    var paidLabel = amountPaid || \"0\";",
      "    mailSubject = \"Fee Receipt Rs. \" + paidLabel + (receiptId ? (\" (#\" + receiptId + \")\") : \"\") + \" - \" + inst.name;",
      "    statusLabel = \"PAYMENT CONFIRMED\";",
      "    statusColor = \"#15803d\";",
      "    accentColor = \"#111827\";",
      "    heroValue = \"Rs. \" + paidLabel;",
      "    heroSub = (receiptId ? (\"Receipt #\" + receiptId) : \"Fee Payment\") + (paymentMode ? (\" | Paid via \" + paymentMode) : \"\");",
      "    intro = \"Thank you for your fee payment to \" + inst.name + \". Here is your payment summary, with the official PDF receipt attached.\";",
      "    if (rollNo) rows.push([\"Roll No\", rollNo]);",
      "    if (course) rows.push([\"Course\", course]);",
      "    if (batch) rows.push([\"Batch\", batch]);",
      "    rows.push([\"Amount Paid\", \"Rs. \" + paidLabel]);",
      "    if (paymentMode) rows.push([\"Payment Mode\", paymentMode]);",
      "    if (discountText) rows.push([\"Discount\", discountText]);",
      "    if (remainingDue !== \"\") rows.push([\"Balance Due\", \"Rs. \" + remainingDue]);",
      "    if (dateStr) rows.push([\"Payment Date\", dateStr]);",
      "    ctaLabel = \"View Fee Ledger\";",
      "    ctaUrl = loginUrl || trackerUrl || inst.websiteUrl;",
      "",
      "    pdfCfg = {",
      "      inst: inst,",
      "      docTitle: \"FEE PAYMENT RECEIPT\",",
      "      docSub: \"Official Tuition Fee Payment Acknowledgement\",",
      "      badgeText: \"PAID\",",
      "      accentColor: \"#15803d\",",
      "      heroLabel: \"AMOUNT RECEIVED\",",
      "      heroValue: \"Rs. \" + paidLabel,",
      "      heroSub: (receiptId ? (\"Receipt #\" + receiptId + \" | \") : \"\") + \"Mode: \" + (paymentMode || \"Cash\") + \" | Date: \" + (dateStr || Utilities.formatDate(new Date(), \"Asia/Kolkata\", \"dd-MM-yyyy\")),",
      "      rows: [",
      "        [\"Receipt Number\", receiptId || \"-\"],",
      "        [\"Student Full Name\", stuName],",
      "        [\"Official Roll Number\", rollNo || \"-\"],",
      "        [\"Course\", course || \"-\"],",
      "        [\"Batch\", batch || \"-\"],",
      "        [\"Payment Date\", dateStr || Utilities.formatDate(new Date(), \"Asia/Kolkata\", \"dd-MM-yyyy\")],",
      "        [\"Payment Mode\", paymentMode || \"Cash\"],",
      "        [\"Amount Received\", \"Rs. \" + paidLabel],",
      "        [\"Discount / Concession\", discountText || \"None\"],",
      "        [\"Remaining Balance Due\", \"Rs. \" + (remainingDue || \"0\")],",
      "        [\"Remarks\", remark || \"Tuition Fee Installment\"]",
      "      ],",
      "      note: \"Thank you for your payment. Keep this official receipt for future account verification.\",",
      "      fileName: \"Fee_Receipt_\" + (receiptId || stuName)",
      "    };",
      "",
      "  } else if (template === \"fee_due_reminder\") {",
      "    var dueLabel = remainingDue || \"0\";",
      "    mailSubject = \"Fee Reminder: Rs. \" + dueLabel + \" Pending - \" + inst.name;",
      "    statusLabel = \"FEE REMINDER\";",
      "    statusColor = \"#b45309\";",
      "    accentColor = \"#111827\";",
      "    heroValue = \"Rs. \" + dueLabel;",
      "    heroSub = dateStr ? (\"Pending balance | Due \" + dateStr) : \"Pending tuition fee balance\";",
      "    intro = \"This is a gentle reminder regarding your pending course fee installment at \" + inst.name + \".\";",
      "    if (rollNo) rows.push([\"Roll No\", rollNo]);",
      "    if (course) rows.push([\"Course\", course]);",
      "    if (batch) rows.push([\"Batch\", batch]);",
      "    if (dateStr) rows.push([\"Due Date\", dateStr]);",
      "    ctaLabel = \"Check Fee Status\";",
      "    ctaUrl = loginUrl || trackerUrl || inst.websiteUrl;",
      "",
      "  } else if (template === \"exam_result_published\") {",
      "    mailSubject = \"Result Declared: \" + (examName || \"Exam\") + \" - \" + inst.name;",
      "    statusLabel = \"EXAM RESULT LIVE\";",
      "    statusColor = \"#1d4ed8\";",
      "    accentColor = \"#111827\";",
      "    heroValue = scoreText || examName || \"Published\";",
      "    heroSub = [rankText ? (\"Rank \" + rankText) : \"\", examName].filter(Boolean).join(\" | \");",
      "    intro = \"Your result for \" + (examName || \"your exam\") + \" has been published by \" + inst.name + \".\";",
      "    if (rollNo) rows.push([\"Roll No\", rollNo]);",
      "    if (examName) rows.push([\"Exam\", examName]);",
      "    if (subject) rows.push([\"Subject\", subject]);",
      "    if (batch) rows.push([\"Batch\", batch]);",
      "    if (rankText) rows.push([\"Rank\", rankText]);",
      "    ctaLabel = \"View Full Scorecard\";",
      "    ctaUrl = loginUrl || trackerUrl || inst.websiteUrl;",
      "",
      "  } else if (template === \"student_updated\") {",
      "    mailSubject = \"Student Profile Updated - \" + inst.name;",
      "    statusLabel = \"PROFILE UPDATED\";",
      "    statusColor = \"#1d4ed8\";",
      "    accentColor = \"#111827\";",
      "    heroValue = batch || \"Record Updated\";",
      "    heroSub = course || \"Student details synced\";",
      "    intro = \"Your student profile at \" + inst.name + \" has been updated by Coaching Admin.\";",
      "    if (rollNo) rows.push([\"Roll No\", rollNo]);",
      "    if (course) rows.push([\"Course\", course]);",
      "    if (batch) rows.push([\"Batch\", batch]);",
      "    if (changesText) rows.push([\"Update Summary\", changesText]);",
      "    if (dateStr) rows.push([\"Date\", dateStr]);",
      "    ctaLabel = \"Open Student Portal\";",
      "    ctaUrl = loginUrl || trackerUrl || inst.websiteUrl;",
      "",
      "  } else if (template === \"general_notice\") {",
      "    mailSubject = (noticeTitle || \"Institute Notice\") + \" - \" + inst.name;",
      "    statusLabel = \"OFFICIAL NOTICE\";",
      "    statusColor = \"#111827\";",
      "    accentColor = \"#111827\";",
      "    heroValue = noticeTitle || \"Official Notice\";",
      "    heroSub = [batch, dateStr].filter(Boolean).join(\" | \");",
      "    intro = noticeBody || (\"A new official notice has been published by \" + inst.name + \".\");",
      "    if (batch) rows.push([\"Batch\", batch]);",
      "    if (dateStr) rows.push([\"Date\", dateStr]);",
      "    if (markedBy) rows.push([\"Issued By\", markedBy]);",
      "    ctaLabel = \"Open Student Portal\";",
      "    ctaUrl = loginUrl || trackerUrl || inst.websiteUrl;",
      "",
      "  } else if (template === \"teacher_welcome\") {",
      "    mailSubject = \"Faculty Account Activated - \" + inst.name;",
      "    statusLabel = \"TEACHER ACCOUNT READY\";",
      "    statusColor = \"#15803d\";",
      "    accentColor = \"#111827\";",
      "    heroValue = stuName;",
      "    heroSub = subject || \"Faculty Portal Activated\";",
      "    intro = \"Welcome to \" + inst.name + \"! Your Teacher App account is now active. Sign in using this registered email via OTP or password.\";",
      "    if (subject) rows.push([\"Subjects\", subject]);",
      "    if (batch) rows.push([\"Assigned Batches\", batch]);",
      "    if (mobile) rows.push([\"Mobile\", mobile]);",
      "    if (tenantId) rows.push([\"Institute Code\", tenantId]);",
      "    ctaLabel = \"Open Teacher App\";",
      "    ctaUrl = loginUrl || inst.websiteUrl;",
      "",
      "  } else if (template === \"teacher_attendance\") {",
      "    var tStatus = statusStr || \"Present\";",
      "    var tStUp = String(tStatus).toUpperCase();",
      "    statusColor = tStUp === \"ABSENT\" ? \"#dc2626\" : (tStUp === \"LEAVE\" ? \"#b45309\" : \"#15803d\");",
      "    heroColor = statusColor;",
      "    statusLabel = \"FACULTY ATTENDANCE\";",
      "    mailSubject = \"Teacher Attendance: \" + tStatus + \" (\" + (dateStr || \"Today\") + \") - \" + inst.name;",
      "    heroValue = tStatus;",
      "    heroSub = [dateStr || \"Today\", timeStr ? (\"Check-in \" + timeStr) : \"\"].filter(Boolean).join(\" | \");",
      "    intro = \"Your faculty attendance at \" + inst.name + \" has been recorded as \" + tStatus + \".\";",
      "    if (dateStr) rows.push([\"Date\", dateStr]);",
      "    if (timeStr) rows.push([\"Time\", timeStr]);",
      "    if (markedBy) rows.push([\"Marked By\", markedBy]);",
      "    ctaLabel = \"Open Teacher App\";",
      "    ctaUrl = loginUrl || inst.websiteUrl;",
      "",
      "  } else if (template === \"teacher_leave_decision\") {",
      "    var decStatus = statusStr || \"Approved\";",
      "    var decUp = String(decStatus).toUpperCase();",
      "    statusColor = decUp === \"REJECTED\" ? \"#b91c1c\" : \"#15803d\";",
      "    heroColor = statusColor;",
      "    statusLabel = \"LEAVE \" + decUp;",
      "    mailSubject = \"Leave Request \" + decStatus + \" - \" + inst.name;",
      "    heroValue = decStatus;",
      "    heroSub = dateStr || \"Leave application update\";",
      "    intro = \"Your leave application at \" + inst.name + \" has been \" + String(decStatus).toLowerCase() + \" by Coaching Admin.\";",
      "    if (dateStr) rows.push([\"Leave Dates\", dateStr]);",
      "    if (subject) rows.push([\"Leave Type\", subject]);",
      "    if (remark) rows.push([\"Reason / Note\", remark]);",
      "    if (markedBy) rows.push([\"Decided By\", markedBy]);",
      "    ctaLabel = \"Open Teacher App\";",
      "    ctaUrl = loginUrl || inst.websiteUrl;",
      "",
      "  } else if (template === \"test_email\") {",
      "    mailSubject = \"Live Email Delivery Test - \" + inst.name;",
      "    statusLabel = \"DELIVERY TEST PASSED\";",
      "    statusColor = \"#15803d\";",
      "    accentColor = \"#111827\";",
      "    heroValue = \"Email Connected\";",
      "    heroSub = \"Apps Script v\" + APP_VERSION + \" | Live Delivery Verified\";",
      "    intro = \"This is a live test email confirming that \" + inst.name + \"'s automated email & PDF system is delivering properly to external inboxes.\";",
      "    rows.push([\"Recipient Email\", email]);",
      "    rows.push([\"Remaining Daily Quota\", String(safeGetQuota()) + \" emails\"]);",
      "    // Keep test_email link-free so even brand-new Gmail accounts deliver cleanly to any external inbox",
      "    ctaLabel = \"\";",
      "    ctaUrl = \"\";",
      "",
      "  } else {",
      "    return { ok: false, error: \"Unknown notification template: \" + template };",
      "  }",
      "",
      "  var attachmentBlob = null;",
      "  var attachmentFileName = \"\";",
      "  if (pdfCfg) {",
      "    try {",
      "      attachmentBlob = buildOfficialPdfBlob(pdfCfg);",
      "      if (attachmentBlob) {",
      "        attachmentFileName = attachmentBlob.getName();",
      "      }",
      "    } catch (pdfErr) {",
      "      attachmentBlob = null;",
      "      attachmentFileName = \"\";",
      "    }",
      "  }",
      "",
      "  var htmlBody = buildBrandedEmailHtml({",
      "    inst: inst,",
      "    accentColor: accentColor,",
      "    statusColor: statusColor,",
      "    statusLabel: statusLabel,",
      "    rightStamp: dateStr || Utilities.formatDate(new Date(), \"Asia/Kolkata\", \"dd MMM yyyy\"),",
      "    heroValue: heroValue,",
      "    heroSub: heroSub,",
      "    heroColor: heroColor,",
      "    greeting: greeting,",
      "    intro: intro,",
      "    rows: rows,",
      "    ctaLabel: ctaLabel,",
      "    ctaUrl: ctaUrl,",
      "    attachmentName: attachmentFileName,",
      "    footerNote: footerNote",
      "  });",
      "",
      "  var plainBody =",
      "    inst.name + (inst.city ? (\" - \" + inst.city) : \"\") + \"\\n\" +",
      "    statusLabel + (heroValue ? (\": \" + heroValue) : \"\") + \"\\n\\n\" +",
      "    greeting + \"\\n\" + intro + \"\\n\\n\" +",
      "    rows.map(function (r) { return r[0] + \": \" + r[1]; }).join(\"\\n\") +",
      "    (ctaUrl ? (\"\\n\\nOpen Portal: \" + ctaUrl) : \"\") +",
      "    (footerNote ? (\"\\n\\n\" + footerNote) : \"\") +",
      "    \"\\n\\n---\\n\" + inst.name +",
      "    (inst.owner ? (\"\\nDirector: \" + inst.owner) : \"\") +",
      "    (inst.mobile ? (\"\\nHelpline: \" + inst.mobile) : \"\");",
      "",
      "  var mailOptions = {",
      "    to: email,",
      "    subject: mailSubject,",
      "    body: plainBody,",
      "    htmlBody: htmlBody,",
      "    name: sanitizeSenderName(inst.name)",
      "  };",
      "  if (attachmentBlob) {",
      "    mailOptions.attachments = [attachmentBlob];",
      "  }",
      "",
      "  var sendRes = sendEmailClean(mailOptions);",
      "  if (!sendRes.ok) {",
      "    return {",
      "      ok: false,",
      "      quotaExhausted: Boolean(sendRes.quotaExhausted),",
      "      invalidEmail: Boolean(sendRes.invalidEmail),",
      "      authError: Boolean(sendRes.authError),",
      "      error: sendRes.error || \"Delivery failed\"",
      "    };",
      "  }",
      "",
      "  safeCachePut(cache, nRateKey, String(nCount + 1), MAX_SENDS_WINDOW_SEC);",
      "",
      "  return {",
      "    ok: true,",
      "    sent: true,",
      "    pdfAttached: Boolean(sendRes.pdfAttached),",
      "    pdfFallback: Boolean(sendRes.pdfFallback),",
      "    template: template,",
      "    maskedEmail: maskEmail(email)",
      "  };",
      "}",
      "",
      "function generateSixDigitOtp() {",
      "  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + \"|\" + Date.now() + \"|\" + Math.random());",
      "  var num = ((bytes[0] & 0x7f) << 24) | ((bytes[1] & 0xff) << 16) | ((bytes[2] & 0xff) << 8) | (bytes[3] & 0xff);",
      "  var code = (Math.abs(num) % 900000) + 100000;",
      "  return String(code);",
      "}",
      "",
      "function sha256Hex(str) {",
      "  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(str), Utilities.Charset.UTF_8);",
      "  var hex = \"\";",
      "  for (var i = 0; i < digest.length; i++) {",
      "    var b = (digest[i] + 256) % 256;",
      "    hex += (b < 16 ? \"0\" : \"\") + b.toString(16);",
      "  }",
      "  return hex;",
      "}",
      "",
      "function constantTimeEqual(a, b) {",
      "  var s1 = String(a || \"\");",
      "  var s2 = String(b || \"\");",
      "  if (s1.length !== s2.length) return false;",
      "  var diff = 0;",
      "  for (var i = 0; i < s1.length; i++) {",
      "    diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);",
      "  }",
      "  return diff === 0;",
      "}",
      "",
      "function normalizeEmail(e) {",
      "  var s = String(e || \"\");",
      "  // Extract address inside angle brackets like \"Rahul <rahul@gmail.com>\"",
      "  var bracketMatch = s.match(/<([^<>@\\s]+@[^<>@\\s]+)>/);",
      "  if (bracketMatch && bracketMatch[1]) {",
      "    s = bracketMatch[1];",
      "  }",
      "  // If multiple emails separated by comma/semicolon were passed to a single-recipient API, take first valid",
      "  if (s.indexOf(\",\") !== -1 || s.indexOf(\";\") !== -1) {",
      "    var parts = s.split(/[,;]+/);",
      "    for (var i = 0; i < parts.length; i++) {",
      "      var candidate = parts[i].replace(/[\\u200B-\\u200D\\uFEFF\\u00A0\\s\"'<>]+/g, \"\").replace(/^mailto:/i, \"\").replace(/\\.+$/, \"\").toLowerCase();",
      "      if (isValidEmail(candidate)) return candidate;",
      "    }",
      "  }",
      "  return s",
      "    .replace(/[\\u200B-\\u200D\\uFEFF\\u00A0\\s\"'<>]+/g, \"\")",
      "    .replace(/^mailto:/i, \"\")",
      "    .replace(/\\.+$/, \"\")",
      "    .toLowerCase();",
      "}",
      "",
      "function isValidEmail(e) {",
      "  if (!e || e.length > 160) return false;",
      "  if (e.indexOf(\"..\") !== -1) return false;",
      "  return /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\\.[a-z]{2,24}$/i.test(e);",
      "}",
      "",
      "function sanitizeShort(val, maxLen) {",
      "  return String(val || \"\").replace(/[\\r\\n<>]/g, \" \").trim().slice(0, maxLen);",
      "}",
      "",
      "function sanitizeSafeUrl(url) {",
      "  var u = String(url || \"\").trim();",
      "  if (!/^https?:\\/\\/[^\\s<>\"]+$/i.test(u)) return \"\";",
      "  // Skip temporary preview / local host URLs in outbound Gmail emails to avoid phishing filters",
      "  if (/^https?:\\/\\/(?:localhost|127\\.0\\.0\\.1|[^/]+\\.run\\.app)(?:[:/]|$)/i.test(u)) return \"\";",
      "  return u.slice(0, 500);",
      "}",
      "",
      "function maskEmail(email) {",
      "  var parts = String(email || \"\").split(\"@\");",
      "  if (parts.length !== 2) return String(email || \"\");",
      "  var u = parts[0];",
      "  var shown = u.length <= 2 ? u.charAt(0) + \"*\" : u.slice(0, 2) + \"***\" + u.slice(-1);",
      "  return shown + \"@\" + parts[1];",
      "}",
      "",
      "function escapeHtml(str) {",
      "  return String(str || \"\")",
      "    .replace(/&/g, \"&amp;\")",
      "    .replace(/</g, \"&lt;\")",
      "    .replace(/>/g, \"&gt;\")",
      "    .replace(/\"/g, \"&quot;\")",
      "    .replace(/'/g, \"&#39;\");",
      "}",
      "",
      "function jsonResponse(obj) {",
      "  return ContentService",
      "    .createTextOutput(JSON.stringify(obj))",
      "    .setMimeType(ContentService.MimeType.JSON);",
      "}"
    ].join("\n");
  }

  const YouNexOtpApi = {
    DEFAULT_CONFIG,
    FLOW_LABELS,
    isValidEmail,
    extractValidEmails,
    isValidScriptUrl,
    maskEmail,
    cleanPurpose,
    isCooldownError,
    parseCooldownRemainingSec,
    buildChallengeKey,
    saveActiveChallenge,
    loadActiveChallenge,
    clearActiveChallenge,
    normalizeConfig,
    evaluateFlowStatus,
    isFlowActive,
    getAdmissionVerificationState,
    getFlowDisabledMessage,
    invalidateConfigCache,
    setCachedConfig,
    getConfig,
    isConfigured,
    getFlowStatus,
    isFlowEnabled,
    ping,
    sendOtp,
    verifyOtp,
    sendNotificationEmail,
    sendBatchNotifications,
    openVerifyModal,
    openForgotPinModal,
    openResetPasswordModal,
    getAppsScriptSource
  };

  global.YouNexOtp = YouNexOtpApi;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = YouNexOtpApi;
  }
})(typeof window !== "undefined" ? window : globalThis);
