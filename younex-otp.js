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

  function isValidEmail(email) {
    const e = String(email || "").trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 160;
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
    return {
      enabled: Boolean(src.enabled),
      scriptUrl: String(src.scriptUrl || "").trim(),
      senderName: String(src.senderName || "You Nex").trim() || "You Nex",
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

  async function getConfig(forceRefresh = false) {
    if (!forceRefresh && _cachedCfg && (Date.now() - _cachedAt) < 60000) {
      return _cachedCfg;
    }
    try {
      let data = null;
      if (global.YouNexDB && typeof global.YouNexDB.fetchJson === "function") {
        data = await global.YouNexDB.fetchJson(`${global.YouNexDB.SAAS_ROOT}/settings/emailOtp`);
      } else {
        const res = await fetch("https://coinapp-aba24-default-rtdb.firebaseio.com/edusaas_v1/settings/emailOtp.json");
        if (res.ok) data = await res.json();
      }
      _cachedCfg = normalizeConfig(data);
      _cachedAt = Date.now();
      return _cachedCfg;
    } catch (_) {
      return _cachedCfg || normalizeConfig(DEFAULT_CONFIG);
    }
  }

  async function isConfigured(forceRefresh = false) {
    const cfg = await getConfig(forceRefresh);
    return Boolean(cfg.enabled && isValidScriptUrl(cfg.scriptUrl));
  }

  async function isFlowEnabled(flowKey, forceRefresh = false) {
    const cfg = await getConfig(forceRefresh);
    if (!cfg.enabled || !isValidScriptUrl(cfg.scriptUrl)) return false;
    return Boolean(cfg.flows && cfg.flows[flowKey]);
  }

  async function postToGas(scriptUrl, payload) {
    if (!isValidScriptUrl(scriptUrl)) {
      throw new Error("Valid Google Apps Script Web App URL configured nahi hai.");
    }
    // Use text/plain + credentials: omit so Google Apps Script accepts POST without CORS preflight or multi-account cookie redirect issues
    let res;
    try {
      res = await fetch(scriptUrl, {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload),
        redirect: "follow"
      });
    } catch (_) {
      throw new Error(
        "Google Apps Script se connect nahi ho paya (CORS/Access error). Check karein: 1) script.google.com me Deploy -> Manage deployments -> Edit -> Version: 'New version' aur 'Who has access: Anyone' set ho; 2) Web App URL browser me kholne par {\"ok\":true,\"status\":\"ready\"} dikhna chahiye."
      );
    }
    const text = await res.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      throw new Error("Google Apps Script ne HTML/Login page return kiya. Deploy settings me 'Execute as: Me' aur 'Who has access: Anyone' set karke New Version deploy karein.");
    }
    if (!parsed || !parsed.ok) {
      throw new Error((parsed && parsed.error) || "OTP request failed.");
    }
    return parsed;
  }

  async function sendOtp(email, purpose, opts = {}) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      throw new Error("Kripya valid email address dalein.");
    }
    const cfg = await getConfig(Boolean(opts.forceRefresh));
    const url = opts.scriptUrlOverride ? String(opts.scriptUrlOverride).trim() : cfg.scriptUrl;
    if (!isValidScriptUrl(url)) {
      throw new Error("Email OTP abhi configure nahi hai. Super Admin -> Settings me Google Apps Script URL save karein.");
    }
    return await postToGas(url, {
      action: "send",
      email: cleanEmail,
      purpose: String(purpose || "Verification").slice(0, 48),
      brand: String(opts.brand || cfg.senderName || "You Nex").slice(0, 60),
      instituteName: String(opts.instituteName || "").slice(0, 80)
    });
  }

  async function verifyOtp(email, purpose, challengeId, otp, opts = {}) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanOtp = String(otp || "").replace(/\D/g, "");
    if (cleanOtp.length !== 6) {
      throw new Error("6-digit OTP enter karein.");
    }
    const cfg = await getConfig(false);
    const url = opts.scriptUrlOverride ? String(opts.scriptUrlOverride).trim() : cfg.scriptUrl;
    return await postToGas(url, {
      action: "verify",
      email: cleanEmail,
      purpose: String(purpose || "Verification").slice(0, 48),
      challengeId: String(challengeId || ""),
      otp: cleanOtp
    });
  }

  async function sendNotificationEmail(options) {
    const opts = options || {};
    const cleanEmail = String(opts.email || "").trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      return { sent: false, error: "Invalid email" };
    }
    try {
      const cfg = await getConfig(false);
      const url = opts.scriptUrlOverride ? String(opts.scriptUrlOverride).trim() : cfg.scriptUrl;
      if (!cfg.enabled || !isValidScriptUrl(url)) {
        return { sent: false, error: "Email service not configured" };
      }
      const res = await postToGas(url, {
        action: "notify",
        email: cleanEmail,
        template: String(opts.template || "admission_submitted"),
        brand: String(opts.brand || cfg.senderName || "You Nex").slice(0, 60),
        instituteName: String(opts.instituteName || "").slice(0, 90),
        data: opts.data || {}
      });
      return {
        sent: Boolean(res && res.ok),
        pdfAttached: Boolean(res && res.pdfAttached),
        maskedEmail: res && res.maskedEmail ? res.maskedEmail : maskEmail(cleanEmail)
      };
    } catch (err) {
      return { sent: false, error: (err && err.message) || "Notification failed" };
    }
  }

  async function sendBatchNotifications(items, opts = {}) {
    const list = Array.isArray(items) ? items.filter(it => it && isValidEmail(it.email)) : [];
    if (!list.length) return { sentCount: 0, total: 0, skipped: true };
    const configured = await isConfigured(false);
    if (!configured) return { sentCount: 0, total: list.length, skipped: true };

    const maxSend = Math.min(list.length, Number(opts.limit || 40));
    const delayMs = Math.max(80, Number(opts.delayMs || 160));
    let sentCount = 0;

    for (let i = 0; i < maxSend; i++) {
      const r = await sendNotificationEmail(list[i]);
      if (r && r.sent) sentCount++;
      if (i + 1 < maxSend) {
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }
    return { sentCount, total: maxSend, skipped: false };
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
    const email = String(opts.email || "").trim().toLowerCase();
    const purpose = String(opts.purpose || "Email Verification");
    const title = String(opts.title || "Verify Email via OTP");
    const subtitle = String(opts.subtitle || "Aapke email inbox (ya Spam folder) me 6-digit verification OTP bheja ja raha hai.");
    const instituteName = String(opts.instituteName || "");

    return new Promise((resolve) => {
      const backdrop = document.createElement("div");
      backdrop.className = "yn-otp-backdrop";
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
        cooldown = Math.max(10, Number(sec || 45));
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
        verifyBtn.disabled = true;
        resendBtn.disabled = true;
        setMsg("OTP bheja ja raha hai...", "info");
        try {
          const res = await sendOtp(email, purpose, {
            instituteName,
            scriptUrlOverride: opts.scriptUrlOverride
          });
          if (closed) return;
          challengeId = res.challengeId;
          verifyBtn.disabled = false;
          setMsg(`6-digit OTP ${res.maskedEmail || maskEmail(email)} par bhej diya gaya hai.`, "ok");
          startCooldown(res.cooldownSec || 45);
          codeInput.focus();
        } catch (err) {
          if (closed) return;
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
            scriptUrlOverride: opts.scriptUrlOverride
          });
          if (closed) return;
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

      triggerSend();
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
        let left = Math.max(10, Number(sec || 45));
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

        const enabled = await isFlowEnabled("forgotPassword", true);
        if (!enabled) {
          setMsg("Email OTP abhi active nahi hai. Super Admin -> Settings -> Free Email OTP me Google Apps Script URL save aur Enable karein.", "err");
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
            instituteName: resolvedAccount.instituteName || ""
          });
          if (closed) return;
          challengeId = res.challengeId;
          step1.style.display = "none";
          step2.style.display = "block";
          accInfo.textContent = `${resolvedAccount.accountLabel || "Account"} ke email (${res.maskedEmail || maskEmail(resolvedAccount.email)}) par 6-digit OTP bhej diya gaya hai.`;
          setMsg("OTP bhej diya gaya hai. Neeche OTP aur naya PIN enter karein.", "ok");
          startCooldown(res.cooldownSec || 45);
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
            instituteName: resolvedAccount.instituteName || ""
          });
          if (closed) return;
          challengeId = res.challengeId;
          setMsg("Naya 6-digit OTP email par bhej diya gaya hai.", "ok");
          startCooldown(res.cooldownSec || 45);
        } catch (err) {
          if (closed) return;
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
          const verifyRes = await verifyOtp(resolvedAccount.email, "PIN Reset", challengeId, otp);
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
        let left = Math.max(10, Number(sec || 45));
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
        const configured = await isConfigured(true);
        if (!configured) {
          setMsg("Email OTP abhi configure nahi hai. Super Admin -> Settings -> Free Email OTP me Google Apps Script URL save aur Enable karein.", "err");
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
            instituteName: resolvedAccount.instituteName || ""
          });
          if (closed) return;
          challengeId = res.challengeId;
          step1.style.display = "none";
          step2.style.display = "block";
          accInfo.textContent = `${resolvedAccount.accountLabel || "Account"} (${res.maskedEmail || maskEmail(resolvedAccount.email)}) par 6-digit OTP bhej diya gaya hai.`;
          setMsg("OTP bhej diya gaya hai. Neeche OTP aur naya Password enter karein.", "ok");
          startCooldown(res.cooldownSec || 45);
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
            instituteName: resolvedAccount.instituteName || ""
          });
          if (closed) return;
          challengeId = res.challengeId;
          setMsg("Naya 6-digit OTP email par bhej diya gaya hai.", "ok");
          startCooldown(res.cooldownSec || 45);
        } catch (err) {
          if (closed) return;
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
          const verifyRes = await verifyOtp(resolvedAccount.email, "Password Reset", challengeId, otp);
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
    });
  }

  function getAppsScriptSource() {
    return [
      "/**",
      " * YOU NEX — 100% FREE AUTO-EMAIL, OTP & OFFICIAL PDF MAILER (GOOGLE APPS SCRIPT v3.0)",
      " * Deploy -> Manage deployments -> Edit -> Version: New version",
      " * Type: Web app -> Execute as: Me -> Who has access: Anyone",
      " */",
      "var OTP_TTL_SECONDS = 300;",
      "var RESEND_COOLDOWN_SEC = 45;",
      "var MAX_SENDS_WINDOW_SEC = 900;",
      "var MAX_SENDS_PER_WINDOW = 5;",
      "var MAX_NOTIFY_PER_WINDOW = 25;",
      "var MAX_VERIFY_ATTEMPTS = 5;",
      "",
      "function doGet() {",
      '  return jsonResponse({ ok: true, service: "You Nex Free Auto-Email, OTP & PDF Mailer", version: "3.0", status: "ready" });',
      "}",
      "",
      "function doPost(e) {",
      "  try {",
      '    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";',
      "    var data = JSON.parse(raw);",
      '    var action = String(data.action || "").trim().toLowerCase();',
      '    if (action === "ping") return jsonResponse({ ok: true, status: "ready", version: "3.0", quotaRemaining: MailApp.getRemainingDailyQuota() });',
      '    if (action === "send") return handleSendOtp(data);',
      '    if (action === "verify") return handleVerifyOtp(data);',
      '    if (action === "notify") return handleNotifyEmail(data);',
      '    return jsonResponse({ ok: false, error: "Unsupported action." });',
      "  } catch (err) {",
      '    return jsonResponse({ ok: false, error: "Request failed: " + String(err && err.message ? err.message : err) });',
      "  }",
      "}",
      "",
      "function handleSendOtp(data) {",
      "  var email = normalizeEmail(data.email);",
      '  if (!isValidEmail(email)) return jsonResponse({ ok: false, error: "Valid email address enter karein." });',
      '  var purpose = sanitizeShort(data.purpose || "Verification", 48);',
      '  var brand = sanitizeShort(data.brand || "You Nex", 60);',
      '  var instituteName = sanitizeShort(data.instituteName || "", 80);',
      "  var cache = CacheService.getScriptCache();",
      "  var emailHash = sha256Hex(email);",
      '  var cooldownKey = "otp_cd_" + emailHash;',
      '  if (cache.get(cooldownKey)) return jsonResponse({ ok: false, error: "Kripya naya OTP bhejne se pehle 45 seconds pratiksha karein." });',
      '  var rateKey = "otp_rl_" + emailHash;',
      "  var sentCount = Number(cache.get(rateKey) || 0);",
      '  if (sentCount >= MAX_SENDS_PER_WINDOW) return jsonResponse({ ok: false, error: "Bahut zyada OTP requests ho gayi hain. 15 minute baad koshish karein." });',
      "  var otp = generateSixDigitOtp();",
      '  var challengeId = Utilities.getUuid().replace(/-/g, "");',
      '  var salt = Utilities.getUuid().replace(/-/g, "");',
      '  var otpHash = sha256Hex(otp + "|" + email + "|" + purpose + "|" + salt);',
      "  var record = { email: email, purpose: purpose, salt: salt, otpHash: otpHash, attempts: 0, expiresAt: Date.now() + (OTP_TTL_SECONDS * 1000) };",
      '  cache.put("otp_ch_" + challengeId, JSON.stringify(record), OTP_TTL_SECONDS);',
      '  cache.put(cooldownKey, "1", RESEND_COOLDOWN_SEC);',
      "  cache.put(rateKey, String(sentCount + 1), MAX_SENDS_WINDOW_SEC);",
      '  var titleBrand = instituteName ? (instituteName + " (" + brand + ")") : brand;',
      '  var subject = otp + " is your " + titleBrand + " Verification Code (" + purpose + ")";',
      '  var plainBody = "Namaste,\\n\\nYour 6-digit verification OTP for " + purpose + " on " + titleBrand + " is:\\n\\n" + otp + "\\n\\nValid for 5 minutes. Do not share this code.\\n\\nRegards,\\n" + titleBrand;',
      '  var htmlBody = \'<div style="font-family:Segoe UI,Arial,sans-serif;max-width:540px;margin:0 auto;padding:24px;background:#f8fafc;border-radius:12px;"><div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:28px 24px;"><div style="font-size:12px;font-weight:700;color:#1d4ed8;text-transform:uppercase;letter-spacing:1px;">\' + escapeHtml(titleBrand) + \'</div><h2 style="margin:8px 0 6px;font-size:20px;color:#0f172a;">Email Verification OTP</h2><p style="margin:0 0 18px;font-size:14px;color:#475569;line-height:1.5;">Purpose: <strong>\' + escapeHtml(purpose) + \'</strong>. Neeche diya gaya 6-digit code enter karein:</p><div style="background:#eff6ff;border:2px dashed #93c5fd;border-radius:10px;padding:16px;text-align:center;margin:16px 0;"><div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#1e3a8a;font-family:monospace;">\' + escapeHtml(otp) + \'</div></div><p style="margin:14px 0 0;font-size:12.5px;color:#64748b;">Yeh OTP sirf <strong>5 minutes</strong> ke liye valid hai. Kisi ke saath share na karein.</p></div></div>\';',
      "  MailApp.sendEmail({ to: email, subject: subject, body: plainBody, htmlBody: htmlBody, name: titleBrand });",
      "  return jsonResponse({ ok: true, challengeId: challengeId, maskedEmail: maskEmail(email), expiresInSec: OTP_TTL_SECONDS, cooldownSec: RESEND_COOLDOWN_SEC });",
      "}",
      "",
      "function handleVerifyOtp(data) {",
      "  var email = normalizeEmail(data.email);",
      '  var purpose = sanitizeShort(data.purpose || "Verification", 48);',
      '  var challengeId = String(data.challengeId || "").replace(/[^a-zA-Z0-9]/g, "");',
      '  var otp = String(data.otp || "").replace(/\\D/g, "");',
      '  if (!challengeId || otp.length !== 6) return jsonResponse({ ok: false, error: "6-digit valid OTP enter karein." });',
      "  var cache = CacheService.getScriptCache();",
      '  var key = "otp_ch_" + challengeId;',
      "  var raw = cache.get(key);",
      '  if (!raw) return jsonResponse({ ok: false, error: "OTP expire ho chuka hai ya invalid hai. Naya OTP bhejein." });',
      "  var record = JSON.parse(raw);",
      '  if (Date.now() > Number(record.expiresAt || 0)) { cache.remove(key); return jsonResponse({ ok: false, error: "OTP expire ho chuka hai. Resend karein." }); }',
      '  if (record.email !== email || record.purpose !== purpose) return jsonResponse({ ok: false, error: "OTP session mismatch. Dobara OTP request karein." });',
      '  if (Number(record.attempts || 0) >= MAX_VERIFY_ATTEMPTS) { cache.remove(key); return jsonResponse({ ok: false, error: "Bahut zyada galat attempts. Naya OTP bhejein." }); }',
      '  var expectedHash = sha256Hex(otp + "|" + email + "|" + purpose + "|" + record.salt);',
      "  if (!constantTimeEqual(expectedHash, record.otpHash)) {",
      "    record.attempts = Number(record.attempts || 0) + 1;",
      "    var remainingSec = Math.max(15, Math.ceil((record.expiresAt - Date.now()) / 1000));",
      '    if (record.attempts >= MAX_VERIFY_ATTEMPTS) { cache.remove(key); return jsonResponse({ ok: false, error: "5 galat attempts ke baad OTP cancel ho gaya. Naya OTP bhejein." }); }',
      "    cache.put(key, JSON.stringify(record), remainingSec);",
      '    return jsonResponse({ ok: false, error: "Galat OTP. " + (MAX_VERIFY_ATTEMPTS - record.attempts) + " attempts bache hain." });',
      "  }",
      "  cache.remove(key);",
      '  var token = sha256Hex(challengeId + "|" + email + "|" + Date.now() + "|" + Utilities.getUuid()).slice(0, 32);',
      "  return jsonResponse({ ok: true, verified: true, email: email, purpose: purpose, verificationToken: token, verifiedAt: Date.now() });",
      "}",
      "",
      "function buildOfficialPdfBlob(cfg) {",
      '  var docTitle = sanitizeShort(cfg.docTitle || "OFFICIAL CONFIRMATION", 80);',
      '  var inst = sanitizeShort(cfg.inst || "Coaching Institute", 90);',
      '  var instMeta = sanitizeShort(cfg.instMeta || "", 140);',
      '  var badgeText = sanitizeShort(cfg.badgeText || "VERIFIED", 40);',
      '  var accentColor = cfg.accentColor || "#1d4ed8";',
      '  var heroLabel = sanitizeShort(cfg.heroLabel || "", 50);',
      '  var heroValue = sanitizeShort(cfg.heroValue || "", 40);',
      "  var rows = cfg.rows || [];",
      '  var note = sanitizeShort(cfg.note || "", 320);',
      '  var fileName = String(cfg.fileName || "Document").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 60) || "Document";',
      '  var trHtml = rows.map(function (r, idx) { var bg = (idx % 2 === 1) ? "#f8fafc" : "#ffffff"; return \'<tr style="background:\' + bg + \';"><td style="padding:9px 12px;border:1px solid #cbd5e1;color:#475569;font-size:12px;font-weight:700;width:36%;">\' + escapeHtml(r[0]) + \'</td><td style="padding:9px 12px;border:1px solid #cbd5e1;color:#0f172a;font-size:12.5px;font-weight:700;">\' + escapeHtml(r[1]) + \'</td></tr>\'; }).join("");',
      '  var pdfHtml = \'<!DOCTYPE html><html><head><meta charset="UTF-8" /><style>@page{size:A4 portrait;margin:14mm;}body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:0;padding:0;}</style></head><body><div style="border:2px solid #0f172a;padding:18px 22px;"><div style="height:4px;background:#0f172a;margin-bottom:2px;"></div><div style="height:2px;background:\' + accentColor + \';margin-bottom:14px;"></div><table style="width:100%;border-collapse:collapse;margin-bottom:14px;border-bottom:1.5px solid #cbd5e1;"><tr><td style="vertical-align:top;padding-bottom:10px;"><div style="font-size:20px;font-weight:800;color:#0f172a;text-transform:uppercase;">\' + escapeHtml(inst) + \'</div>\' + (instMeta ? \'<div style="font-size:11px;color:#475569;margin-top:3px;">\' + escapeHtml(instMeta) + \'</div>\' : "") + \'</td><td style="vertical-align:top;text-align:right;padding-bottom:10px;"><div style="display:inline-block;padding:4px 10px;border:1.5px solid \' + accentColor + \';color:\' + accentColor + \';font-size:10px;font-weight:800;letter-spacing:0.8px;">\' + escapeHtml(badgeText) + \'</div><div style="font-size:13px;font-weight:800;color:#0f172a;margin-top:5px;">\' + escapeHtml(docTitle) + \'</div></td></tr></table>\' + (heroValue ? \'<div style="background:#f1f5f9;border:1.5px solid \' + accentColor + \';padding:12px 16px;text-align:center;margin:12px 0 16px;"><div style="font-size:10px;font-weight:700;color:#475569;letter-spacing:1px;">\' + escapeHtml(heroLabel) + \'</div><div style="font-size:26px;font-weight:800;color:#0f172a;letter-spacing:2px;margin-top:3px;font-family:Courier New,monospace;">\' + escapeHtml(heroValue) + \'</div></div>\' : "") + \'<table style="width:100%;border-collapse:collapse;margin-top:8px;">\' + trHtml + \'</table>\' + (note ? \'<div style="margin-top:14px;padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;font-size:11px;color:#334155;line-height:1.55;"><strong>Note:</strong> \' + escapeHtml(note) + \'</div>\' : "") + \'<table style="width:100%;border-collapse:collapse;margin-top:34px;"><tr><td style="font-size:10.5px;color:#64748b;vertical-align:bottom;">Computer-generated official document</td><td style="text-align:right;vertical-align:bottom;"><div style="display:inline-block;border-top:1.2px solid #0f172a;padding-top:4px;min-width:160px;text-align:center;font-size:11px;font-weight:700;color:#0f172a;">Authorized Signatory<br/><span style="font-weight:400;color:#64748b;">\' + escapeHtml(inst) + \'</span></div></td></tr></table></div></body></html>\';',
      '  return Utilities.newBlob(pdfHtml, "text/html", fileName + ".html").getAs("application/pdf").setName(fileName + ".pdf");',
      "}",
      "",
      "function handleNotifyEmail(data) {",
      "  var email = normalizeEmail(data.email);",
      '  if (!isValidEmail(email)) return jsonResponse({ ok: false, error: "Valid recipient email required." });',
      "  var cache = CacheService.getScriptCache();",
      '  var nKey = "ntf_rl_" + sha256Hex(email);',
      "  var nCnt = Number(cache.get(nKey) || 0);",
      '  if (nCnt >= MAX_NOTIFY_PER_WINDOW) return jsonResponse({ ok: false, error: "Notification rate limit reached." });',
      "  cache.put(nKey, String(nCnt + 1), MAX_SENDS_WINDOW_SEC);",
      '  var template = sanitizeShort(data.template || "admission_submitted", 40).toLowerCase();',
      '  var brand = sanitizeShort(data.brand || "You Nex", 60);',
      '  var inst = sanitizeShort(data.instituteName || brand, 90);',
      '  var d = (data.data && typeof data.data === "object") ? data.data : {};',
      '  var stuName = sanitizeShort(d.studentName || "Student", 80);',
      '  var father = sanitizeShort(d.father || "", 80);',
      '  var mother = sanitizeShort(d.mother || "", 80);',
      '  var mobile = sanitizeShort(d.mobile || "", 30);',
      '  var dob = sanitizeShort(d.dob || "", 25);',
      '  var gender = sanitizeShort(d.gender || "", 20);',
      '  var address = sanitizeShort(d.address || "", 160);',
      '  var instCity = sanitizeShort(d.city || "", 80);',
      '  var helpline = sanitizeShort(d.helpline || "", 30);',
      '  var instMeta = [instCity, helpline ? ("Helpline: " + helpline) : ""].filter(Boolean).join(" · ");',
      '  var refNo = sanitizeShort(d.refNo || "", 40);',
      '  var rollNo = sanitizeShort(d.rollNo || "", 30);',
      '  var course = sanitizeShort(d.course || "", 80);',
      '  var batch = sanitizeShort(d.batch || "", 80);',
      '  var tenantId = sanitizeShort(d.tenantId || "", 30);',
      '  var corId = sanitizeShort(d.corId || "", 40);',
      '  var remark = sanitizeShort(d.remark || d.note || "", 260);',
      '  var changesText = sanitizeShort(d.changesSummary || "", 450);',
      '  var trackerUrl = sanitizeSafeUrl(d.trackerUrl || "");',
      '  var loginUrl = sanitizeSafeUrl(d.loginUrl || "");',
      '  var feeSummary = sanitizeShort(d.feeSummary || "", 140);',
      '  var dateStr = sanitizeShort(d.date || d.dueDate || "", 30);',
      '  var timeStr = sanitizeShort(d.time || "", 30);',
      '  var statusStr = sanitizeShort(d.status || "", 40);',
      '  var receiptId = sanitizeShort(d.receiptId || "", 40);',
      '  var rawPaid = d.amountPaid !== undefined && d.amountPaid !== "" ? d.amountPaid : (d.amount !== undefined ? d.amount : "");',
      '  var amountPaid = sanitizeShort(rawPaid, 40);',
      '  var paymentMode = sanitizeShort(d.paymentMode || d.mode || "", 30);',
      '  var rawDue = d.remainingDue !== undefined && d.remainingDue !== "" ? d.remainingDue : (d.dueAmount !== undefined ? d.dueAmount : "");',
      '  var remainingDue = sanitizeShort(rawDue, 40);',
      '  var autoDisc = Number(d.discount || 0) > 0 ? ("Rs. " + d.discount + (d.couponCode ? " (" + d.couponCode + ")" : "")) : "";',
      '  var discountText = sanitizeShort(d.discountText || autoDisc, 80);',
      '  var examName = sanitizeShort(d.examName || "", 90);',
      '  var subject = sanitizeShort(d.subject || "", 80);',
      '  var scoreText = sanitizeShort(d.scoreText || d.score || "", 60);',
      '  var rankText = sanitizeShort(d.rankText || d.rank || "", 40);',
      '  var rawPct = d.attPct || (d.overallPct !== undefined && d.overallPct !== "" ? (String(d.overallPct).indexOf("%") >= 0 ? d.overallPct : (d.overallPct + "%")) : "");',
      '  var attPct = sanitizeShort(rawPct, 30);',
      '  var markedBy = sanitizeShort(d.markedBy || d.signatory || "", 50);',
      '  var noticeTitle = sanitizeShort(d.noticeTitle || d.title || "", 100);',
      '  var noticeBody = sanitizeShort(d.noticeBody || d.message || "", 600);',
      '  var mailSubject = "", heading = "", badgeText = "", badgeBg = "#eff6ff", badgeColor = "#1d4ed8", intro = "", highlightLabel = "", highlightValue = "", rows = [], ctaLabel = "", ctaUrl = "", footerNote = "Please keep this email for your official institute records.", pdfCfg = null;',
      '  if (template === "admission_submitted") {',
      '    mailSubject = "Admission Application Received — Ref: " + refNo + " | " + inst;',
      '    heading = "Online Admission Application Received"; badgeText = "PENDING INSTITUTE APPROVAL"; badgeBg = "#fffbeb"; badgeColor = "#b45309";',
      '    intro = "Namaste " + stuName + ", aapka online admission form " + inst + " me successfully receive ho gaya hai. Neeche diya gaya Reference Number sambhal kar rakhein.";',
      '    highlightLabel = "ADMISSION REFERENCE NUMBER"; highlightValue = refNo;',
      '    if (father) rows.push(["Father\'s Name", father]);',
      '    if (course) rows.push(["Course", course]);',
      '    if (batch) rows.push(["Preferred Batch", batch]);',
      '    if (feeSummary) rows.push(["Fee Summary", feeSummary]);',
      '    rows.push(["Current Status", "Pending Final Approval by Coaching Admin"]);',
      '    ctaLabel = "Track Admission Status"; ctaUrl = trackerUrl;',
      '    footerNote = "Approval ke baad aapke isi email par Admission Confirmation PDF aur Official Roll Number auto-send ho jayega.";',
      '  } else if (template === "admission_approved") {',
      '    mailSubject = "Admission Confirmed! Official Roll No: " + rollNo + " (PDF Attached) — " + inst;',
      '    heading = "Congratulations! Admission Confirmed"; badgeText = "ADMISSION APPROVED"; badgeBg = "#ecfdf5"; badgeColor = "#047857";',
      '    intro = "Namaste " + stuName + ", badhai ho! " + inst + " ne aapka admission officially confirm kar diya hai. Aapka Official Admission Confirmation Letter PDF is email ke saath attach hai.";',
      '    highlightLabel = "OFFICIAL ROLL NUMBER"; highlightValue = rollNo;',
      '    if (refNo) rows.push(["Reference Number", refNo]);',
      '    if (father) rows.push(["Father\'s Name", father]);',
      '    if (course) rows.push(["Course", course]);',
      '    if (batch) rows.push(["Assigned Batch", batch]);',
      '    if (feeSummary) rows.push(["Fee Structure", feeSummary]);',
      '    if (tenantId) rows.push(["Institute Code", tenantId]);',
      '    rows.push(["Student App Login", "Student App me seedha apne isi Email ID se OTP ya Password dwara login karein"]);',
      '    ctaLabel = "Open Student Portal"; ctaUrl = loginUrl || trackerUrl;',
      '    var pdfRows = [["Student Full Name", stuName], ["Official Roll Number", rollNo || "Issued"]];',
      '    if (refNo) pdfRows.push(["Admission Reference No", refNo]);',
      '    if (father) pdfRows.push(["Father / Guardian Name", father]);',
      '    if (mother) pdfRows.push(["Mother\'s Name", mother]);',
      '    if (gender || dob) pdfRows.push(["Gender / DOB", [gender, dob].filter(Boolean).join(" · ")]);',
      '    if (mobile) pdfRows.push(["Registered Mobile", mobile]);',
      '    pdfRows.push(["Registered Email", email]);',
      '    if (course) pdfRows.push(["Course Enrolled", course]);',
      '    if (batch) pdfRows.push(["Assigned Batch", batch]);',
      '    if (feeSummary) pdfRows.push(["Fee Details", feeSummary]);',
      '    if (address) pdfRows.push(["Address", address]);',
      '    pdfRows.push(["Admission Date", dateStr || Utilities.formatDate(new Date(), "Asia/Kolkata", "dd-MM-yyyy")]);',
      '    pdfCfg = { docTitle: "ADMISSION CONFIRMATION LETTER", inst: inst, instMeta: instMeta, badgeText: "ADMISSION CONFIRMED", accentColor: "#15803d", heroLabel: "OFFICIAL ALLOTTED ROLL NUMBER", heroValue: rollNo || refNo, rows: pdfRows, note: "Student App me login karne ke liye apna registered Email ID (" + email + ") use karein.", fileName: "Admission_Confirmation_" + (rollNo || refNo || stuName) };',
      '  } else if (template === "admission_rejected") {',
      '    mailSubject = "Admission Application Update — Ref: " + refNo + " | " + inst;',
      '    heading = "Admission Application Update"; badgeText = "ACTION NEEDED"; badgeBg = "#fef2f2"; badgeColor = "#b91c1c";',
      '    intro = "Namaste " + stuName + ", aapke online admission application (" + refNo + ") par " + inst + " office ka update aaya hai.";',
      '    highlightLabel = "REFERENCE NUMBER"; highlightValue = refNo;',
      '    if (course) rows.push(["Course", course]);',
      '    if (remark) rows.push(["Institute Remark", remark]);',
      '    ctaLabel = "Check Status / Request Correction"; ctaUrl = trackerUrl;',
      '  } else if (template === "correction_submitted") {',
      '    mailSubject = "Form Correction Request Received — " + corId + " | " + inst;',
      '    heading = "Correction Request Submitted"; badgeText = "UNDER REVIEW";',
      '    intro = "Namaste " + stuName + ", aapka form correction request " + inst + " office ko mil gaya hai. Correction ID se live status track karein.";',
      '    highlightLabel = "CORRECTION ID"; highlightValue = corId;',
      '    if (refNo) rows.push(["Application / Roll No", refNo]);',
      '    if (changesText) rows.push(["Requested Changes", changesText]);',
      '    if (remark) rows.push(["Reason", remark]);',
      '    ctaLabel = "Track Correction Status"; ctaUrl = trackerUrl;',
      '  } else if (template === "correction_approved") {',
      '    mailSubject = "Form Correction Approved & Updated — " + corId + " (PDF Attached) | " + inst;',
      '    heading = "Form Correction Approved"; badgeText = "UPDATED SUCCESSFULLY"; badgeBg = "#ecfdf5"; badgeColor = "#047857";',
      '    intro = "Namaste " + stuName + ", aapki correction request (" + corId + ") approve karke official record me update kar di gayi hai. Updated slip PDF attach hai.";',
      '    highlightLabel = "CORRECTION ID"; highlightValue = corId;',
      '    if (refNo) rows.push(["Application / Roll No", refNo]);',
      '    if (changesText) rows.push(["Updated Fields", changesText]);',
      '    ctaLabel = "View Updated Status"; ctaUrl = trackerUrl;',
      '    pdfCfg = { docTitle: "CORRECTION CONFIRMATION SLIP", inst: inst, instMeta: instMeta, badgeText: "RECORD UPDATED", accentColor: "#15803d", heroLabel: "CORRECTION REQUEST ID", heroValue: corId, rows: [["Student Name", stuName], ["Application / Roll No", refNo || rollNo || "-"], ["Registered Email", email], ["Updated Fields", changesText || "Profile Updated"], ["Status", "Approved & Synced"]], note: "Naye details official database aur Student App me update ho chuke hain.", fileName: "Correction_Approved_" + corId };',
      '  } else if (template === "correction_rejected") {',
      '    mailSubject = "Form Correction Update — " + corId + " | " + inst;',
      '    heading = "Correction Request Not Approved"; badgeText = "CORRECTION REJECTED"; badgeBg = "#fef2f2"; badgeColor = "#b91c1c";',
      '    intro = "Namaste " + stuName + ", aapki correction request (" + corId + ") par " + inst + " admin ne remark diya hai.";',
      '    highlightLabel = "CORRECTION ID"; highlightValue = corId;',
      '    if (refNo) rows.push(["Application / Roll No", refNo]);',
      '    if (changesText) rows.push(["Requested Fields", changesText]);',
      '    if (remark) rows.push(["Admin Remark", remark]);',
      '    ctaLabel = "Track Correction Status"; ctaUrl = trackerUrl;',
      '  } else if (template === "attendance_marked") {',
      '    var stUp = String(statusStr || "Present").toUpperCase();',
      '    var isAbs = stUp === "ABSENT", isLate = stUp === "LATE", isLeave = stUp === "LEAVE";',
      '    badgeBg = isAbs ? "#fef2f2" : (isLate ? "#fffbeb" : (isLeave ? "#eff6ff" : "#ecfdf5"));',
      '    badgeColor = isAbs ? "#b91c1c" : (isLate ? "#b45309" : (isLeave ? "#1d4ed8" : "#047857"));',
      '    badgeText = "ATTENDANCE: " + stUp;',
      '    mailSubject = "Attendance Alert (" + statusStr + ") — " + stuName + " | " + (dateStr || "Today") + " | " + inst;',
      '    heading = isAbs ? "Student Absent Alert" : ("Attendance Marked: " + statusStr);',
      '    intro = isAbs ? ("Namaste, " + inst + " se suchna hai ki " + stuName + " (Roll No: " + (rollNo || "-") + ") aaj (" + (dateStr || "Today") + ") class me ABSENT raha/rahi.") : ("Namaste, " + inst + " me " + stuName + " (Roll No: " + (rollNo || "-") + ") ki aaj ki attendance (" + statusStr + ") mark ho gayi hai.");',
      '    highlightLabel = "ATTENDANCE STATUS (" + (dateStr || "TODAY") + ")"; highlightValue = stUp;',
      '    if (rollNo) rows.push(["Official Roll No", rollNo]);',
      '    if (batch) rows.push(["Batch", batch]);',
      '    if (course) rows.push(["Course", course]);',
      '    if (subject) rows.push(["Subject", subject]);',
      '    if (timeStr) rows.push(["Marked Time", timeStr]);',
      '    if (attPct) rows.push(["Overall Attendance", attPct]);',
      '    if (markedBy) rows.push(["Marked By", markedBy]);',
      '    ctaLabel = "View Attendance Register"; ctaUrl = loginUrl || trackerUrl;',
      '  } else if (template === "fee_receipt") {',
      '    mailSubject = "Fee Receipt " + receiptId + " (₹" + amountPaid + ") — PDF Attached | " + inst;',
      '    heading = "Fee Payment Received"; badgeText = "PAYMENT CONFIRMED"; badgeBg = "#ecfdf5"; badgeColor = "#047857";',
      '    intro = "Namaste " + stuName + ", " + inst + " me aapki ₹" + amountPaid + " fee jama ho gayi hai. Official Fee Receipt PDF attach hai.";',
      '    highlightLabel = "OFFICIAL RECEIPT NUMBER"; highlightValue = receiptId;',
      '    if (rollNo) rows.push(["Roll Number", rollNo]);',
      '    if (course || batch) rows.push(["Course / Batch", [course, batch].filter(Boolean).join(" · ")]);',
      '    rows.push(["Amount Paid", "₹" + amountPaid]);',
      '    if (paymentMode) rows.push(["Payment Mode", paymentMode]);',
      '    if (discountText) rows.push(["Discount / Coupon", discountText]);',
      '    if (remainingDue) rows.push(["Remaining Balance Due", "₹" + remainingDue]);',
      '    if (dateStr) rows.push(["Payment Date", dateStr]);',
      '    ctaLabel = "View Fee Ledger"; ctaUrl = loginUrl || trackerUrl;',
      '    pdfCfg = { docTitle: "OFFICIAL FEE RECEIPT", inst: inst, instMeta: instMeta, badgeText: "PAID", accentColor: "#1d4ed8", heroLabel: "RECEIPT NUMBER", heroValue: receiptId, rows: [["Student Name", stuName], ["Roll Number", rollNo || "-"], ["Course & Batch", [course, batch].filter(Boolean).join(" · ") || "-"], ["Payment Date", dateStr || Utilities.formatDate(new Date(), "Asia/Kolkata", "dd-MM-yyyy")], ["Payment Mode", paymentMode || "Cash"], ["Amount Received", "Rs. " + amountPaid], ["Discount", discountText || "None"], ["Remaining Balance Due", "Rs. " + (remainingDue || "0")]], note: "Thank you for your payment! Keep this PDF receipt for records.", fileName: "Fee_Receipt_" + receiptId };',
      '  } else if (template === "fee_due_reminder") {',
      '    mailSubject = "Fee Due Reminder (₹" + remainingDue + ") — " + stuName + " | " + inst;',
      '    heading = "Fee Installment Reminder"; badgeText = "FEE REMINDER"; badgeBg = "#fffbeb"; badgeColor = "#b45309";',
      '    intro = "Namaste " + stuName + ", " + inst + " me aapki pending fee jama karne ka reminder hai.";',
      '    highlightLabel = "PENDING FEE BALANCE"; highlightValue = "₹" + remainingDue;',
      '    if (rollNo) rows.push(["Roll Number", rollNo]);',
      '    if (course || batch) rows.push(["Course / Batch", [course, batch].filter(Boolean).join(" · ")]);',
      '    if (dateStr) rows.push(["Due Date", dateStr]);',
      '    ctaLabel = "Check Fee Status"; ctaUrl = loginUrl || trackerUrl;',
      '  } else if (template === "exam_result_published") {',
      '    mailSubject = "Exam Result Published: " + examName + " | " + inst;',
      '    heading = "Exam Result Declared"; badgeText = "RESULT LIVE";',
      '    intro = "Namaste " + stuName + ", " + inst + " dwara " + examName + " ka result publish kar diya gaya hai.";',
      '    highlightLabel = scoreText ? "YOUR SCORE" : "EXAM RESULT LIVE"; highlightValue = scoreText || examName;',
      '    if (rollNo) rows.push(["Roll Number", rollNo]);',
      '    if (examName) rows.push(["Exam / Test", examName]);',
      '    if (subject) rows.push(["Subject", subject]);',
      '    if (batch) rows.push(["Batch", batch]);',
      '    if (rankText) rows.push(["Rank / Percentage", rankText]);',
      '    ctaLabel = "View Full Result"; ctaUrl = loginUrl || trackerUrl;',
      '  } else if (template === "student_updated") {',
      '    mailSubject = "Student Record Updated — " + stuName + " | " + inst;',
      '    heading = "Your Student Record Was Updated"; badgeText = "PROFILE UPDATED";',
      '    intro = "Namaste " + stuName + ", " + inst + " admin ne aapke record me update kiya hai.";',
      '    if (rollNo) rows.push(["Roll Number", rollNo]);',
      '    if (course) rows.push(["Course", course]);',
      '    if (batch) rows.push(["Batch", batch]);',
      '    if (changesText) rows.push(["Update Details", changesText]);',
      '    ctaLabel = "Open Student App"; ctaUrl = loginUrl || trackerUrl;',
      '  } else if (template === "general_notice") {',
      '    mailSubject = (noticeTitle || "Important Notice") + " | " + inst;',
      '    heading = noticeTitle || "Official Institute Notice"; badgeText = "INSTITUTE NOTICE";',
      '    intro = noticeBody || ("Namaste " + stuName + ", " + inst + " se naya official notice jari hua hai.");',
      '    if (batch) rows.push(["Target Batch", batch]);',
      '    if (dateStr) rows.push(["Notice Date", dateStr]);',
      '    if (markedBy) rows.push(["Issued By", markedBy]);',
      '    ctaLabel = "Open Student Portal"; ctaUrl = loginUrl || trackerUrl;',
      '  } else { return jsonResponse({ ok: false, error: "Unknown notification template." }); }',
      '  var rowsHtml = rows.map(function (r) { return \'<tr><td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;width:42%;">\' + escapeHtml(r[0]) + \'</td><td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:13px;font-weight:700;">\' + escapeHtml(r[1]) + \'</td></tr>\'; }).join("");',
      '  var ctaHtml = ctaUrl ? \'<div style="margin-top:20px;text-align:center;"><a href="\' + escapeHtml(ctaUrl) + \'" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:11px 22px;border-radius:8px;">\' + escapeHtml(ctaLabel || "Open Portal") + \'</a></div>\' : "";',
      '  var htmlBody = \'<div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;padding:22px;background:#f8fafc;border-radius:12px;"><div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:26px 24px;"><div style="display:inline-block;background:\' + badgeBg + \';color:\' + badgeColor + \';font-size:11px;font-weight:800;letter-spacing:0.8px;padding:4px 10px;border-radius:6px;margin-bottom:10px;">\' + escapeHtml(badgeText) + \'</div><div style="font-size:13px;font-weight:700;color:#1d4ed8;">\' + escapeHtml(inst) + \'</div><h2 style="margin:6px 0 10px;font-size:21px;color:#0f172a;">\' + escapeHtml(heading) + \'</h2><p style="margin:0 0 16px;font-size:14px;color:#334155;line-height:1.55;">\' + escapeHtml(intro) + \'</p>\' + (highlightValue ? \'<div style="background:#f1f5f9;border:2px dashed #94a3b8;border-radius:10px;padding:14px;text-align:center;margin:14px 0 18px;"><div style="font-size:11px;font-weight:700;color:#475569;letter-spacing:1px;">\' + escapeHtml(highlightLabel) + \'</div><div style="font-size:24px;font-weight:800;letter-spacing:1.5px;color:#0f172a;font-family:monospace;margin-top:4px;">\' + escapeHtml(highlightValue) + \'</div></div>\' : "") + (rowsHtml ? \'<table style="width:100%;border-collapse:collapse;margin-top:8px;">\' + rowsHtml + \'</table>\' : "") + ctaHtml + \'<p style="margin:18px 0 0;font-size:12.5px;color:#64748b;line-height:1.5;">\' + escapeHtml(footerNote) + \'</p></div></div>\';',
      '  var plainBody = inst + "\\n" + heading + "\\n\\n" + intro + "\\n\\n" + (highlightValue ? (highlightLabel + ": " + highlightValue + "\\n") : "") + rows.map(function (r) { return r[0] + ": " + r[1]; }).join("\\n") + (ctaUrl ? ("\\n\\nLink: " + ctaUrl) : "") + "\\n\\n" + footerNote;',
      '  var mailOptions = { to: email, subject: mailSubject, body: plainBody, htmlBody: htmlBody, name: inst };',
      '  var pdfAttached = false;',
      '  if (pdfCfg) { try { var blob = buildOfficialPdfBlob(pdfCfg); if (blob) { mailOptions.attachments = [blob]; pdfAttached = true; } } catch (pdfErr) {} }',
      '  MailApp.sendEmail(mailOptions);',
      '  return jsonResponse({ ok: true, sent: true, pdfAttached: pdfAttached, template: template, maskedEmail: maskEmail(email) });',
      "}",
      "",
      "function generateSixDigitOtp() {",
      '  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + "|" + Date.now() + "|" + Math.random());',
      "  var num = ((bytes[0] & 0x7f) << 24) | ((bytes[1] & 0xff) << 16) | ((bytes[2] & 0xff) << 8) | (bytes[3] & 0xff);",
      "  return String((Math.abs(num) % 900000) + 100000);",
      "}",
      "",
      "function sha256Hex(str) {",
      "  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(str), Utilities.Charset.UTF_8);",
      '  var hex = "";',
      '  for (var i = 0; i < digest.length; i++) { var b = (digest[i] + 256) % 256; hex += (b < 16 ? "0" : "") + b.toString(16); }',
      "  return hex;",
      "}",
      "",
      "function constantTimeEqual(a, b) {",
      '  var s1 = String(a || ""), s2 = String(b || "");',
      "  if (s1.length !== s2.length) return false;",
      "  var diff = 0;",
      "  for (var i = 0; i < s1.length; i++) diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);",
      "  return diff === 0;",
      "}",
      "",
      'function normalizeEmail(e) { return String(e || "").trim().toLowerCase(); }',
      "function isValidEmail(e) { return /^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(e) && e.length <= 160; }",
      'function sanitizeShort(val, maxLen) { return String(val || "").replace(/[\\r\\n<>]/g, " ").trim().slice(0, maxLen); }',
      'function sanitizeSafeUrl(url) { var u = String(url || "").trim(); return /^https?:\\/\\/[^\\s<>"]+$/i.test(u) ? u.slice(0, 400) : ""; }',
      'function maskEmail(email) { var p = email.split("@"); if (p.length !== 2) return email; var u = p[0]; return (u.length <= 2 ? u.charAt(0) + "*" : u.slice(0, 2) + "***" + u.slice(-1)) + "@" + p[1]; }',
      'function escapeHtml(str) { return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/\'/g, "&#39;"); }',
      "function jsonResponse(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }"
    ].join("\n");
  }

  global.YouNexOtp = {
    isValidEmail,
    isValidScriptUrl,
    maskEmail,
    getConfig,
    isConfigured,
    isFlowEnabled,
    sendOtp,
    verifyOtp,
    sendNotificationEmail,
    sendBatchNotifications,
    openVerifyModal,
    openForgotPinModal,
    openResetPasswordModal,
    getAppsScriptSource
  };
})(window);
