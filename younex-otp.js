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
      return /^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/i.test(parsed.pathname);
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
    // Use text/plain to keep this a CORS simple request (Google Apps Script does not answer OPTIONS preflight)
    const res = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      redirect: "follow"
    });
    const text = await res.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      throw new Error("Google Apps Script se invalid response aaya. Check karein deployment 'Anyone' access par set hai.");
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

  function getAppsScriptSource() {
    return [
      "/**",
      " * YOU NEX — 100% FREE EMAIL OTP SERVER (GOOGLE APPS SCRIPT)",
      " * Deploy -> New deployment -> Web app -> Execute as: Me -> Who has access: Anyone",
      " */",
      "var OTP_TTL_SECONDS = 300;",
      "var RESEND_COOLDOWN_SEC = 45;",
      "var MAX_SENDS_WINDOW_SEC = 900;",
      "var MAX_SENDS_PER_WINDOW = 5;",
      "var MAX_VERIFY_ATTEMPTS = 5;",
      "",
      "function doGet() {",
      '  return jsonResponse({ ok: true, service: "You Nex Free Email OTP Server", status: "ready" });',
      "}",
      "",
      "function doPost(e) {",
      "  try {",
      '    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";',
      "    var data = JSON.parse(raw);",
      '    var action = String(data.action || "").trim().toLowerCase();',
      '    if (action === "ping") return jsonResponse({ ok: true, status: "ready", quotaRemaining: MailApp.getRemainingDailyQuota() });',
      '    if (action === "send") return handleSendOtp(data);',
      '    if (action === "verify") return handleVerifyOtp(data);',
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
      '  var htmlBody = \'<div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#f8fafc;border-radius:12px;"><div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:28px 24px;"><div style="font-size:12px;font-weight:700;color:#1d4ed8;text-transform:uppercase;letter-spacing:1px;">\' + escapeHtml(titleBrand) + \'</div><h2 style="margin:8px 0 6px;font-size:20px;color:#0f172a;">Email Verification OTP</h2><p style="margin:0 0 18px;font-size:14px;color:#475569;line-height:1.5;">Purpose: <strong>\' + escapeHtml(purpose) + \'</strong>. Neeche diya gaya 6-digit code enter karein:</p><div style="background:#eff6ff;border:2px dashed #93c5fd;border-radius:10px;padding:16px;text-align:center;margin:16px 0;"><div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#1e3a8a;font-family:monospace;">\' + escapeHtml(otp) + \'</div></div><p style="margin:14px 0 0;font-size:12.5px;color:#64748b;">Yeh OTP sirf <strong>5 minutes</strong> ke liye valid hai. Kisi ke saath share na karein.</p></div></div>\';',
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
    openVerifyModal,
    openForgotPinModal,
    getAppsScriptSource
  };
})(window);
