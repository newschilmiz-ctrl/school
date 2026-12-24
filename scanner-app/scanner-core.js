/* =========================================================================
   YOU NEX OMR SCANNER — STANDALONE ANDROID PWA CORE (scanner-app/scanner-core.js)
   Implements:
     1. Screen 1: Branded Splash Screen ("You Nex")
     2. Screen 2: Coaching Admin Login (Password + Email OTP + 2FA + Session Reuse)
     3. Screen 3: All Exams List (Search, #ID Quick Jump, Filters, Offline Cache)
     4. Screen 4: Focused Live OMR Scanner & Results (reuses exact FullExamMod engine)
     5. Minimal EduSaaS compatibility layer so zero scanner logic is duplicated
   ========================================================================= */
(function () {
  "use strict";

  const SESSION_LS_KEY = "younex_admin_session_v1";
  const SESSION_SS_KEY = "coach_mod_session";
  const CACHE_DATA_PREFIX = "younex_scanner_exam_cache_v1_";

  const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function escHtml(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDMY(raw) {
    if (!raw) return "—";
    const s = String(raw).trim();
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[3]} ${MONTH_SHORT[Number(iso[2]) - 1] || iso[2]} ${iso[1]}`;
    const d = new Date(s);
    if (!isNaN(d.getTime())) return `${pad2(d.getDate())} ${MONTH_SHORT[d.getMonth()]} ${d.getFullYear()}`;
    return s;
  }

  function todayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function nowStamp() {
    const d = new Date();
    return `${pad2(d.getDate())} ${MONTH_SHORT[d.getMonth()]} ${d.getFullYear()}, ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  /* ---------- MINIMAL COMPATIBLE EduSaaS SHELL FOR FullExamMod ---------- */
  const EduSaaS = {
    SAAS_ROOT: (window.YouNexDB && window.YouNexDB.SAAS_ROOT) || "saas",
    TENANT_ROOT: (window.YouNexDB && window.YouNexDB.TENANT_ROOT) || "tenants",
    db: null,
    session: null,
    tenantMeta: null,
    data: {
      settings: {},
      fullExams: {},
      examAttempts: {},
      students: {},
      batches: {},
      results: {}
    },
    _deferredRender: false,
    _renderTimer: null,
    _modules: {},
    _activeScreen: "splash",
    _listenersAttached: false,

    registerModule(modOrName, maybeMod) {
      const mod = (modOrName && typeof modOrName === "object") ? modOrName : maybeMod;
      if (!mod) return;
      const key = (typeof modOrName === "string" && modOrName) ? modOrName : (mod.id || "fullexams");
      this._modules[key] = mod;
    },

    esc: escHtml,
    formatDMY,
    today: todayIso,
    nowStamp,

    canWrite() {
      if (!this.session || !this.session.tenantId) return false;
      if (this.session.isDemo) return true;
      return Boolean(this.db);
    },

    log(action, detail) {
      try {
        if (!this.db || !this.session?.tenantId || this.session.isDemo) return;
        const tid = this.session.tenantId;
        this.db.ref(`${this.TENANT_ROOT}/${tid}/auditLogs`).push({
          action: String(action || "scan"),
          detail: String(detail || ""),
          actor: this.session.staffName || this.session.identity || "Admin",
          role: this.session.role || "Owner Admin",
          at: nowStamp(),
          ts: Date.now()
        }).catch(() => {});
      } catch (_) {}
    },

    toast(msg, type = "ok") {
      const el = document.getElementById("scToast");
      if (!el) return;
      el.textContent = String(msg || "");
      el.className = "yn-sc-toast show" + (type === "err" ? " err" : type === "warn" ? " warn" : "");
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => {
        el.classList.remove("show");
      }, 2800);
    },

    modal(title, bodyHtml, opts = {}) {
      const bg = document.getElementById("universalModal");
      const box = document.getElementById("universalModalBox");
      const t = document.getElementById("uModalTitle");
      const b = document.getElementById("uModalBody");
      if (!bg || !t || !b) return;
      if (box) {
        box.style.maxWidth = opts.maxWidth || (opts.wide ? "920px" : "600px");
        box.classList.toggle("modal-wide", Boolean(opts.wide));
      }
      t.textContent = String(title || "");
      b.innerHTML = bodyHtml || "";
      bg.classList.add("open");
    },

    closeModal() {
      const bg = document.getElementById("universalModal");
      if (bg) bg.classList.remove("open");
    },

    printA4(html) {
      const area = document.getElementById("printArea");
      if (!area) return;
      area.innerHTML = html || "";
      setTimeout(() => {
        try { window.print(); } catch (_) {}
      }, 120);
    },

    scheduleRender() {
      if (this._renderTimer) return;
      this._renderTimer = setTimeout(() => {
        this._renderTimer = null;
        this.renderAll();
      }, 60);
    },

    switchTab(tab) {
      if (tab === "quickscan" && window.ScannerApp) {
        window.ScannerApp.openExamIdModal();
        return;
      }
      if (window.ScannerApp) {
        window.ScannerApp.backToExams();
      }
    },

    renderAll() {
      if (window.ScannerApp) {
        window.ScannerApp.refreshUI();
      }
    }
  };

  window.EduSaaS = EduSaaS;
  window.app = EduSaaS;

  /* Lightweight QuickScannerMod hook so "Change Exam ID" button opens the 4-digit jump modal */
  window.QuickScannerMod = {
    openEntry() {
      if (window.ScannerApp) window.ScannerApp.openExamIdModal();
    }
  };

  /* ---------- STANDALONE 3-SCREEN SCANNER APP CONTROLLER ---------- */
  const ScannerApp = {
    screen: "splash",
    loginMode: "password",
    search: "",
    filter: "all",
    activeExamId: "",
    workspaceMode: "scanner",
    deferredInstallPrompt: null,
    isInstalled: false,
    isIOS: false,
    _splashDone: false,
    _splashTimer: null,

    init() {
      this._detectPwaEnv();
      this._registerServiceWorker();
      this._bindGlobalEvents();
      this._ensureFirebase();
      this._initOtpNote();

      const hasDemo = Boolean(window.YouNexDemo && window.YouNexDemo.isDemoRequested());
      let restoredSession = null;
      if (!hasDemo) {
        try {
          const raw = sessionStorage.getItem(SESSION_SS_KEY) || localStorage.getItem(SESSION_LS_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.tenantId) restoredSession = parsed;
          }
        } catch (_) {}
      }

      // Hold clean Splash ("You Nex") briefly before routing straight to Exams or Login
      const startTime = Date.now();
      const routeNext = async () => {
        this._splashDone = true;
        if (hasDemo) {
          EduSaaS.db = window.YouNexDemo.createMockDB();
          EduSaaS.session = { ...window.YouNexDemo.adminSession };
          await this.bootWorkspace();
          if (window.YouNexDemo.mountDemoBanner) {
            window.YouNexDemo.mountDemoBanner("OMR Scanner Demo");
          }
          return;
        }
        if (restoredSession) {
          EduSaaS.session = restoredSession;
          await this.bootWorkspace();
          return;
        }
        this.showScreen("login");
      };

      const minDelay = 1150;
      const wait = Math.max(0, minDelay - (Date.now() - startTime));
      this._splashTimer = setTimeout(routeNext, wait);
    },

    _detectPwaEnv() {
      this.isInstalled =
        (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
        window.navigator.standalone === true;
      this.isIOS = /iphone|ipad|ipod/i.test(window.navigator.userAgent || "");
      this._syncInstallUI();
    },

    _registerServiceWorker() {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.register("/scanner-app/sw.js", { scope: "/scanner-app/" }).catch(() => {});
      }
    },

    _bindGlobalEvents() {
      window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        this.deferredInstallPrompt = e;
        this._syncInstallUI();
      });
      window.addEventListener("appinstalled", () => {
        this.isInstalled = true;
        this.deferredInstallPrompt = null;
        this._syncInstallUI();
        EduSaaS.toast("You Nex Scanner installed on home screen!");
      });
      const syncNet = () => this._syncNetworkBanners();
      window.addEventListener("online", () => {
        syncNet();
        this.refreshUI();
      });
      window.addEventListener("offline", () => {
        syncNet();
        this.refreshUI();
      });
      syncNet();

      const modalBg = document.getElementById("universalModal");
      if (modalBg) {
        modalBg.addEventListener("click", (e) => {
          if (e.target === modalBg) EduSaaS.closeModal();
        });
      }
    },

    _syncInstallUI() {
      const show = !this.isInstalled && Boolean(this.deferredInstallPrompt || this.isIOS);
      const loginSlot = document.getElementById("scLoginInstallSlot");
      const loginLbl = document.getElementById("scLoginInstallLbl");
      const hdrBtn = document.getElementById("scHeaderInstallBtn");
      if (loginSlot) loginSlot.classList.toggle("show", show);
      if (loginLbl) loginLbl.textContent = this.isIOS ? "iOS Guide" : "Install App";
      if (hdrBtn) hdrBtn.style.display = show ? "inline-flex" : "none";
    },

    async triggerInstall() {
      if (this.deferredInstallPrompt) {
        try {
          await this.deferredInstallPrompt.prompt();
          const res = await this.deferredInstallPrompt.userChoice;
          if (res && res.outcome === "accepted") {
            this.isInstalled = true;
            this.deferredInstallPrompt = null;
            this._syncInstallUI();
          }
        } catch (_) {}
        return;
      }
      if (this.isIOS) {
        EduSaaS.modal(
          "Install on iPhone / iPad",
          `<div style="font-size:14px;line-height:1.65;color:#334155;">
            1. Safari toolbar me <b>Share</b> icon par tap karein.<br/>
            2. Scroll karke <b>Add to Home Screen</b> chunein.<br/>
            3. Top-right <b>Add</b> dabayein — You Nex Scanner home screen par aa jayega.
          </div>
          <div style="margin-top:16px;text-align:right;">
            <button type="button" class="btn btn-primary btn-sm" onclick="EduSaaS.closeModal()">Got it</button>
          </div>`
        );
      }
    },

    _syncNetworkBanners() {
      const offline = navigator.onLine === false;
      const b1 = document.getElementById("scNetBannerExams");
      const b2 = document.getElementById("scNetBannerScan");
      if (b1) b1.classList.toggle("show", offline);
      if (b2) b2.classList.toggle("show", offline);
    },

    _ensureFirebase() {
      if (EduSaaS.db) return EduSaaS.db;
      if (window.YouNexDB && typeof window.YouNexDB.getDatabase === "function") {
        EduSaaS.db = window.YouNexDB.getDatabase();
      } else if (window.firebase && window.firebase.apps && window.firebase.apps.length) {
        EduSaaS.db = window.firebase.database();
      }
      return EduSaaS.db;
    },

    async _initOtpNote() {
      try {
        if (window.YouNexOtp && await window.YouNexOtp.isFlowEnabled("adminLogin", true)) {
          const el = document.getElementById("sc2faNote");
          if (el) el.style.display = "block";
        }
      } catch (_) {}
    },

    showScreen(name) {
      this.screen = name;
      EduSaaS._activeScreen = name;
      document.body.classList.toggle("yn-sc-lock-dark", name === "splash");

      const map = {
        splash: "scSplashScreen",
        login: "scLoginScreen",
        exams: "scExamsScreen",
        scanner: "scScannerScreen"
      };
      Object.entries(map).forEach(([k, id]) => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle("is-active", k === name);
      });
      this._syncNetworkBanners();
    },

    /* ---------- SCREEN 2: COACHING ADMIN AUTH ---------- */
    setLoginMode(mode) {
      this.loginMode = mode === "otp" ? "otp" : "password";
      const isOtp = this.loginMode === "otp";
      const tabPwd = document.getElementById("scTabPwd");
      const tabOtp = document.getElementById("scTabOtp");
      const pwdBox = document.getElementById("scPwdBox");
      const otpBox = document.getElementById("scOtpBox");
      if (tabPwd) { tabPwd.classList.toggle("is-active", !isOtp); tabPwd.setAttribute("aria-selected", String(!isOtp)); }
      if (tabOtp) { tabOtp.classList.toggle("is-active", isOtp); tabOtp.setAttribute("aria-selected", String(isOtp)); }
      if (pwdBox) pwdBox.style.display = isOtp ? "none" : "block";
      if (otpBox) otpBox.style.display = isOtp ? "block" : "none";
      this._showAuthError("");
    },

    togglePwdVis(btn) {
      const input = document.getElementById("scLoginPassword");
      if (!input) return;
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      if (btn && btn.firstElementChild) {
        btn.firstElementChild.textContent = show ? "visibility_off" : "visibility";
      }
    },

    _showAuthError(msg) {
      const el = document.getElementById("scAuthError");
      if (!el) return;
      if (!msg) {
        el.style.display = "none";
        el.textContent = "";
      } else {
        el.textContent = msg;
        el.style.display = "block";
      }
    },

    submitLogin() {
      if (this.loginMode === "otp") this.loginWithEmailOtp();
      else this.loginWithPassword();
    },

    async _resolveAdminAccountByEmail(rawEmail) {
      const db = this._ensureFirebase();
      if (!db) throw new Error("Database connection ready nahi hai. Internet check karke reload karein.");
      const auth = window.YouNexAuth;
      if (!auth) throw new Error("Auth engine load nahi hua. Page reload karein.");
      const email = auth.normalizeEmail(rawEmail);
      if (!auth.isValidEmail(email)) {
        throw new Error("Kripya valid registered Email Address enter karein.");
      }
      const matches = await auth.lookupEmailAccounts(email, "admin");
      if (!matches.length) {
        throw new Error("Is Email ID par koi active Coaching Admin ya Staff account nahi mila.");
      }
      const chosen = await auth.pickAccountModal(matches, "Coaching Admin");
      if (!chosen) return null;

      const tid = String(chosen.tenantId).toUpperCase();
      const coachSnap = await db.ref(`${EduSaaS.SAAS_ROOT}/coachings/${tid}`).once("value");
      const c = coachSnap.val();
      if (!c) throw new Error("Coaching institute record nahi mila.");

      if (chosen.accountId === "OWNER" && auth.normalizeEmail(c.email) === email) {
        const settingsSnap = await db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/settings`).once("value");
        const tSettings = settingsSnap.val() || {};
        return {
          tid,
          isOwner: true,
          coach: c,
          email,
          role: "Owner Admin",
          staffName: c.owner || "Owner Admin",
          passwordHash: String(tSettings.ownerPasswordHash || ""),
          instituteName: c.name || tid,
          savePasswordHash: async (pwdHash) => {
            await db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/settings/ownerPasswordHash`).set(String(pwdHash));
          }
        };
      }

      let staffKey = chosen.accountId;
      let st = null;
      if (staffKey && staffKey !== "OWNER") {
        const sSnap = await db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/staff/${staffKey}`).once("value");
        st = sSnap.val();
      }
      if (!st || auth.normalizeEmail(st.email) !== email) {
        const allStaffSnap = await db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/staff`).once("value");
        const staffMap = allStaffSnap.val() || {};
        const hit = Object.entries(staffMap).find(([, item]) => item && auth.normalizeEmail(item.email) === email);
        if (hit) {
          staffKey = hit[0];
          st = hit[1];
        }
      }
      if (!st) throw new Error("Is Coaching me aapka Staff account nahi mila.");
      if (st.status === "Inactive") throw new Error("Aapka Staff account Inactive hai.");

      return {
        tid,
        isOwner: false,
        coach: c,
        email,
        role: st.role || "Branch Manager",
        staffName: st.name || st.role || "Staff",
        passwordHash: String(st.passwordHash || ""),
        instituteName: c.name || tid,
        savePasswordHash: async (pwdHash) => {
          await db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/staff/${staffKey}/passwordHash`).set(String(pwdHash));
        }
      };
    },

    async loginWithPassword() {
      const email = (document.getElementById("scLoginEmail")?.value || "").trim().toLowerCase();
      const pwd = document.getElementById("scLoginPassword")?.value || "";
      const btn = document.getElementById("scSignInBtn");
      this._showAuthError("");

      if (!email || !pwd) {
        this._showAuthError("Registered Email Address aur Password dono dalein.");
        return;
      }
      if (btn) { btn.disabled = true; btn.textContent = "Signing in..."; }
      try {
        const acc = await this._resolveAdminAccountByEmail(email);
        if (!acc) return;
        if (!acc.passwordHash) {
          this._showAuthError("Is account par Password set nahi hai. 'Email OTP' tab se login karein.");
          return;
        }
        const ok = await window.YouNexAuth.verifyPassword(pwd, acc.passwordHash);
        if (!ok) {
          this._showAuthError("Galat Password. Sahi password dalein ya 'Forgot / Set Password' use karein.");
          return;
        }
        if (window.YouNexOtp && await window.YouNexOtp.isFlowEnabled("adminLogin", true) && window.YouNexOtp.isValidEmail(acc.email)) {
          const otpRes = await window.YouNexOtp.openVerifyModal({
            email: acc.email,
            purpose: "Admin Login",
            title: "Verify Admin Login OTP",
            subtitle: "2-Step Email Security active hai. Registered email par bheja gaya 6-digit OTP enter karein.",
            instituteName: acc.instituteName,
            institute: acc.coach || {}
          });
          if (!otpRes || !otpRes.verified) {
            this._showAuthError("Email OTP verification complete nahi hui.");
            return;
          }
        }
        this._saveAndBoot(acc);
      } catch (e) {
        this._showAuthError(e.message || "Login failed. Internet check karke dobara koshish karein.");
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = `<span class="material-icons-round" style="font-size:19px;">login</span><span>Sign In to Scanner</span>`;
        }
      }
    },

    async loginWithEmailOtp() {
      const email = (document.getElementById("scLoginEmail")?.value || "").trim().toLowerCase();
      const btn = document.getElementById("scOtpBtn");
      this._showAuthError("");

      if (!email) {
        this._showAuthError("Email OTP login ke liye registered Email Address dalein.");
        return;
      }
      if (!window.YouNexOtp || !(await window.YouNexOtp.isConfigured(true))) {
        this._showAuthError("Email OTP abhi configure nahi hai. Password se login karein.");
        return;
      }
      if (btn) { btn.disabled = true; btn.textContent = "Checking email..."; }
      try {
        const acc = await this._resolveAdminAccountByEmail(email);
        if (!acc) return;
        const otpRes = await window.YouNexOtp.openVerifyModal({
          email: acc.email,
          purpose: "Admin Login",
          title: "Coaching Admin Email OTP",
          subtitle: "Registered email par bheja gaya 6-digit OTP verify karein.",
          instituteName: acc.instituteName,
          institute: acc.coach || {}
        });
        if (!otpRes || !otpRes.verified) return;
        this._saveAndBoot(acc);
      } catch (e) {
        this._showAuthError(e.message || "Email OTP login failed.");
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = `<span class="material-icons-round" style="font-size:19px;">send</span><span>Send 6-Digit Login OTP</span>`;
        }
      }
    },

    async openForgotPassword() {
      if (!window.YouNexOtp) return;
      await window.YouNexOtp.openResetPasswordModal({
        title: "Reset / Set Coaching Admin Password",
        defaultEmail: document.getElementById("scLoginEmail")?.value || "",
        resolveAccount: async (email) => await this._resolveAdminAccountByEmail(email)
      });
    },

    async _saveAndBoot(acc) {
      const sess = {
        tenantId: acc.tid,
        role: acc.role,
        identity: acc.email,
        staffName: acc.staffName
      };
      EduSaaS.session = sess;
      try { sessionStorage.setItem(SESSION_SS_KEY, JSON.stringify(sess)); } catch (_) {}
      try { localStorage.setItem(SESSION_LS_KEY, JSON.stringify(sess)); } catch (_) {}
      await this.bootWorkspace();
    },

    logout() {
      const wasDemo = Boolean(EduSaaS.session && EduSaaS.session.isDemo);
      try { sessionStorage.removeItem(SESSION_SS_KEY); } catch (_) {}
      try { localStorage.removeItem(SESSION_LS_KEY); } catch (_) {}
      if (window.YouNexLiveOmr && window.YouNexLiveOmr.isOpen) window.YouNexLiveOmr.close();
      if (window.YouNexBsebScanner && window.YouNexBsebScanner.isOpen) window.YouNexBsebScanner.closeLiveCamera?.();
      EduSaaS.session = null;
      this.activeExamId = "";
      if (wasDemo) {
        location.href = "/scanner-app/";
        return;
      }
      this.showScreen("login");
    },

    /* ---------- LOAD TENANT EXAMS / STUDENTS (WITH OFFLINE CACHE) ---------- */
    _cacheKey(tid) {
      return `${CACHE_DATA_PREFIX}${String(tid || "").toUpperCase()}`;
    },

    _saveOfflineExamCache() {
      if (!EduSaaS.session?.tenantId || EduSaaS.session.isDemo) return;
      try {
        // Store compact cache needed for offline exam opening & QR student matching
        const payload = {
          savedAt: Date.now(),
          tenantMeta: EduSaaS.tenantMeta || null,
          settings: EduSaaS.data.settings || {},
          fullExams: EduSaaS.data.fullExams || {},
          students: EduSaaS.data.students || {},
          batches: EduSaaS.data.batches || {},
          examAttempts: EduSaaS.data.examAttempts || {}
        };
        localStorage.setItem(this._cacheKey(EduSaaS.session.tenantId), JSON.stringify(payload));
      } catch (_) {}
    },

    _loadOfflineExamCache() {
      if (!EduSaaS.session?.tenantId) return false;
      try {
        const raw = localStorage.getItem(this._cacheKey(EduSaaS.session.tenantId));
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        if (!parsed) return false;
        EduSaaS.tenantMeta = parsed.tenantMeta || EduSaaS.tenantMeta;
        EduSaaS.data.settings = parsed.settings || {};
        EduSaaS.data.fullExams = parsed.fullExams || {};
        EduSaaS.data.students = parsed.students || {};
        EduSaaS.data.batches = parsed.batches || {};
        EduSaaS.data.examAttempts = parsed.examAttempts || {};
        return true;
      } catch (_) {
        return false;
      }
    },

    async bootWorkspace() {
      this._ensureFirebase();
      const tid = String(EduSaaS.session?.tenantId || "").toUpperCase();
      if (!tid) {
        this.showScreen("login");
        return;
      }

      // Immediately restore offline cache so app opens fast even without signal
      this._loadOfflineExamCache();
      this.showScreen("exams");
      this.renderHeaderMeta();
      this.renderExamList();

      // Attach live RTDB listeners (works seamlessly with demo mock DB too)
      if (EduSaaS.db && !EduSaaS._listenersAttached) {
        EduSaaS._listenersAttached = true;
        const base = `${EduSaaS.TENANT_ROOT}/${tid}`;
        const bindNode = (node, targetKey, onAfter) => {
          EduSaaS.db.ref(`${base}/${node}`).on("value", (snap) => {
            EduSaaS.data[targetKey] = snap.val() || {};
            if (onAfter) onAfter();
            this._saveOfflineExamCache();
            this.refreshUI();
          }, () => {});
        };
        EduSaaS.db.ref(`${EduSaaS.SAAS_ROOT}/coachings/${tid}`).on("value", (snap) => {
          const val = snap.val();
          if (val) {
            EduSaaS.tenantMeta = val;
            this.renderHeaderMeta();
            this._saveOfflineExamCache();
          }
        }, () => {});
        bindNode("settings", "settings", () => this.renderHeaderMeta());
        bindNode("fullExams", "fullExams");
        bindNode("examAttempts", "examAttempts");
        bindNode("students", "students");
        bindNode("batches", "batches");
        bindNode("results", "results");
      }

      await this.refreshData(true);
    },

    async refreshData(silent = false) {
      if (!EduSaaS.db || !EduSaaS.session?.tenantId) return;
      const tid = String(EduSaaS.session.tenantId).toUpperCase();
      const base = `${EduSaaS.TENANT_ROOT}/${tid}`;
      if (!silent) EduSaaS.toast("Syncing exams...");
      try {
        const [metaSnap, setSnap, exSnap, attSnap, stuSnap, batSnap] = await Promise.all([
          EduSaaS.db.ref(`${EduSaaS.SAAS_ROOT}/coachings/${tid}`).once("value"),
          EduSaaS.db.ref(`${base}/settings`).once("value"),
          EduSaaS.db.ref(`${base}/fullExams`).once("value"),
          EduSaaS.db.ref(`${base}/examAttempts`).once("value"),
          EduSaaS.db.ref(`${base}/students`).once("value"),
          EduSaaS.db.ref(`${base}/batches`).once("value")
        ]);
        if (metaSnap.val()) EduSaaS.tenantMeta = metaSnap.val();
        EduSaaS.data.settings = setSnap.val() || {};
        EduSaaS.data.fullExams = exSnap.val() || {};
        EduSaaS.data.examAttempts = attSnap.val() || {};
        EduSaaS.data.students = stuSnap.val() || {};
        EduSaaS.data.batches = batSnap.val() || {};
        this._saveOfflineExamCache();
        this.renderHeaderMeta();
        this.refreshUI();
        if (!silent) EduSaaS.toast("Exams updated");
      } catch (_) {
        if (!silent) EduSaaS.toast("Offline cache active — Internet unavailable", "warn");
      }
    },

    renderHeaderMeta() {
      const name = EduSaaS.data.settings?.instituteName || EduSaaS.tenantMeta?.name || "You Nex Scanner";
      const role = EduSaaS.session?.role || "Coaching Admin";
      const staff = EduSaaS.session?.staffName || "";
      const titleEl = document.getElementById("scInstituteName");
      const metaEl = document.getElementById("scAdminMeta");
      if (titleEl) titleEl.textContent = name;
      if (metaEl) metaEl.textContent = staff && staff !== role ? `${staff} · ${role}` : role;
    },

    /* ---------- SCREEN 3: ALL EXAMS LIST ---------- */
    getAllExams() {
      if (window.FullExamMod && typeof window.FullExamMod.getAllExams === "function") {
        return window.FullExamMod.getAllExams();
      }
      const raw = Object.values(EduSaaS.data.fullExams || {}).filter(Boolean);
      return window.YouNexExamCodeUtils
        ? window.YouNexExamCodeUtils.ensureExamCodesMap(raw).enrichedExams
        : raw;
    },

    setSearch(val) {
      this.search = String(val || "");
      this.renderExamList();
    },

    setFilter(f) {
      this.filter = f || "all";
      document.querySelectorAll(".yn-sc-filter-btn").forEach((b) => {
        b.classList.toggle("is-active", b.getAttribute("data-filter") === this.filter);
      });
      this.renderExamList();
    },

    toggleOfflineMode() {
      if (window.FullExamMod && typeof window.FullExamMod.toggleOfflineHallMode === "function") {
        window.FullExamMod.toggleOfflineHallMode();
      }
      this.refreshUI();
    },

    async syncOfflineQueue() {
      if (window.FullExamMod && typeof window.FullExamMod.syncOfflineOmrQueue === "function") {
        await window.FullExamMod.syncOfflineOmrQueue();
      }
      this.refreshUI();
    },

    _getPendingQueueCount() {
      if (window.FullExamMod && typeof window.FullExamMod.getOfflineQueue === "function") {
        return window.FullExamMod.getOfflineQueue().length;
      }
      return 0;
    },

    _syncBadges() {
      const pending = this._getPendingQueueCount();
      const b1 = document.getElementById("scExamsSyncBtn");
      const l1 = document.getElementById("scExamsSyncLbl");
      const b2 = document.getElementById("scScanSyncBtn");
      const l2 = document.getElementById("scScanSyncLbl");
      if (b1) b1.style.display = pending > 0 ? "inline-flex" : "none";
      if (l1) l1.textContent = `Sync (${pending})`;
      if (b2) b2.style.display = pending > 0 ? "inline-flex" : "none";
      if (l2) l2.textContent = `Sync (${pending})`;

      const manualOff = Boolean(window.FullExamMod && window.FullExamMod.offlineHallMode);
      const isOff = manualOff || navigator.onLine === false;
      const strip = document.getElementById("scOfflineStrip");
      const statusTxt = document.getElementById("scOfflineStatusText");
      const togBtn = document.getElementById("scOfflineToggleBtn");
      const togLbl = document.getElementById("scOfflineToggleLbl");
      if (strip) strip.classList.toggle("is-offline", isOff);
      if (statusTxt) {
        if (pending > 0) {
          statusTxt.textContent = `${pending} sheet(s) queued${isOff ? " (Offline)" : ""}`;
        } else if (isOff) {
          statusTxt.textContent = "Offline · Saves locally";
        } else {
          statusTxt.textContent = "Online · Cloud sync ready";
        }
      }
      if (togBtn) togBtn.classList.toggle("is-on", manualOff);
      if (togLbl) togLbl.textContent = manualOff ? "Offline ON" : "Offline Mode";
    },

    renderExamList() {
      this._syncBadges();
      const grid = document.getElementById("scExamGrid");
      const countSub = document.getElementById("scExamCountSub");
      if (!grid) return;

      const allExams = this.getAllExams();
      const q = this.search.trim().toLowerCase();

      const filtered = allExams.filter((ex) => {
        const keyCnt = Object.keys((ex.answerKeys && ex.answerKeys.A) || {}).length;
        const attCnt = Object.keys((EduSaaS.data.examAttempts && EduSaaS.data.examAttempts[ex.id]) || {}).length;
        const isMixed = ex.examPattern === "mixed" || ex.paperConfig?.templateId === "mixed_board";

        if (this.filter === "ready" && keyCnt === 0) return false;
        if (this.filter === "scanned" && attCnt === 0) return false;
        if (this.filter === "mixed" && !isMixed) return false;

        if (q) {
          const hay = `${ex.name || ex.title || ""} ${ex.examCode || ""} #${ex.examCode || ""} ${ex.batch || ""} ${ex.subject || ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      if (countSub) {
        countSub.textContent = allExams.length
          ? `${filtered.length} of ${allExams.length} exam(s) · Tap any exam to open camera scanner`
          : "No exams created yet — create an exam in Coaching ERP Portal first";
      }

      if (!filtered.length) {
        grid.innerHTML = `
          <div class="yn-sc-empty">
            <span class="material-icons-round">document_scanner</span>
            <div class="yn-sc-empty-title">${allExams.length ? "No matching exams" : "No Exams Found"}</div>
            <div style="font-size:13px;line-height:1.5;">
              ${allExams.length
                ? "Try clearing your search or switching filter tab above."
                : "Coaching Admin ERP me pehle ek Offline/OMR Exam banayein — wo turant yahan dikhega."}
            </div>
          </div>`;
        return;
      }

      grid.innerHTML = filtered.map((ex) => {
        const title = ex.name || ex.title || "Untitled Exam";
        const code = ex.examCode ? `#${ex.examCode}` : "";
        const keyCnt = Object.keys((ex.answerKeys && ex.answerKeys.A) || {}).length;
        const attCnt = Object.keys((EduSaaS.data.examAttempts && EduSaaS.data.examAttempts[ex.id]) || {}).length;
        const subjCnt = Object.keys(ex.subjectiveScores || {}).length;
        const isMixed = ex.examPattern === "mixed" || ex.paperConfig?.templateId === "mixed_board";
        const limit = Number(ex.attemptLimit || 0);
        const dbl = String(ex.doubleBubblePolicy || "zero") === "wrong" ? "Double: Wrong" : "Double: 0M";
        const markPerQ = Number(ex.marksPerQ) > 0 ? Number(ex.marksPerQ) : 1;

        const metaParts = [ex.batch || "All Batches", ex.subject || "General"];
        if (keyCnt > 0) metaParts.push(`${keyCnt} Qs`);
        if (ex.date) metaParts.push(formatDMY(ex.date));

        const ruleParts = [`${markPerQ}M/Q`];
        if (limit > 0) ruleParts.push(`First ${limit}`);
        ruleParts.push(dbl);
        if (isMixed) ruleParts.push("उत्तरपुस्तिका");

        const scanText = keyCnt > 0 || isMixed
          ? `${Math.max(attCnt, subjCnt)} scanned`
          : "No Answer Key yet";

        return `
          <button type="button" class="yn-sc-exam-card" onclick="ScannerApp.openExamScanner('${escHtml(ex.id)}')">
            <div class="yn-sc-exam-top">
              <div class="yn-sc-exam-name">${escHtml(title)}</div>
              ${code ? `<div class="yn-sc-exam-code">${escHtml(code)}</div>` : ""}
            </div>
            <div class="yn-sc-exam-meta">${metaParts.map(escHtml).join(" · ")}</div>
            <div class="yn-sc-exam-meta" style="color:var(--yn-text);font-weight:600;">${ruleParts.map(escHtml).join(" · ")}</div>
            <div class="yn-sc-exam-foot">
              <span class="yn-sc-exam-scans ${keyCnt === 0 && !isMixed ? "has-warn" : ""}">${escHtml(scanText)}</span>
              <span class="yn-sc-exam-cta">Open Scanner <span class="material-icons-round" style="font-size:17px;">arrow_forward</span></span>
            </div>
          </button>`;
      }).join("");
    },

    /* ---------- 4-DIGIT EXAM ID QUICK JUMP ---------- */
    openExamIdModal() {
      EduSaaS.modal(
        "Enter 4-Digit Exam ID",
        `<div style="text-align:center;font-size:13px;color:var(--yn-muted);">
          OMR sheet ya Exam Studio par likha 4-digit code dalein:
          <div class="yn-sc-code-digits">
            <input class="yn-sc-digit" id="scCode0" maxlength="1" inputmode="numeric" oninput="ScannerApp._onCodeInput(0,this)" onkeydown="ScannerApp._onCodeKey(0,event)" />
            <input class="yn-sc-digit" id="scCode1" maxlength="1" inputmode="numeric" oninput="ScannerApp._onCodeInput(1,this)" onkeydown="ScannerApp._onCodeKey(1,event)" />
            <input class="yn-sc-digit" id="scCode2" maxlength="1" inputmode="numeric" oninput="ScannerApp._onCodeInput(2,this)" onkeydown="ScannerApp._onCodeKey(2,event)" />
            <input class="yn-sc-digit" id="scCode3" maxlength="1" inputmode="numeric" oninput="ScannerApp._onCodeInput(3,this)" onkeydown="ScannerApp._onCodeKey(3,event)" />
          </div>
          <div id="scCodeErr" style="display:none;color:#991b1b;font-size:12.5px;font-weight:700;margin-top:8px;"></div>
          <div style="display:flex;gap:8px;justify-content:center;margin-top:14px;">
            <button type="button" class="btn btn-outline btn-sm" onclick="EduSaaS.closeModal()">Cancel</button>
            <button type="button" class="btn btn-primary btn-sm" onclick="ScannerApp._submitExamCode()">Open Scanner</button>
          </div>
        </div>`
      );
      setTimeout(() => document.getElementById("scCode0")?.focus(), 80);
    },

    _onCodeInput(idx, el) {
      const cleaned = String(el.value || "").replace(/\D/g, "");
      if (cleaned.length > 1) {
        cleaned.slice(0, 4).split("").forEach((ch, i) => {
          const inp = document.getElementById(`scCode${i}`);
          if (inp) inp.value = ch;
        });
        if (cleaned.length >= 4) this._submitExamCode();
        return;
      }
      el.value = cleaned;
      if (cleaned && idx < 3) {
        document.getElementById(`scCode${idx + 1}`)?.focus();
      } else if (cleaned && idx === 3) {
        this._submitExamCode();
      }
    },

    _onCodeKey(idx, e) {
      if (e.key === "Backspace" && !e.target.value && idx > 0) {
        document.getElementById(`scCode${idx - 1}`)?.focus();
      } else if (e.key === "Enter") {
        this._submitExamCode();
      }
    },

    _submitExamCode() {
      const code = [0, 1, 2, 3].map((i) => (document.getElementById(`scCode${i}`)?.value || "").replace(/\D/g, "")).join("");
      const err = document.getElementById("scCodeErr");
      if (code.length !== 4) {
        if (err) { err.textContent = "4 digits enter karein."; err.style.display = "block"; }
        return;
      }
      const match = this.getAllExams().find((x) => String(x.examCode || "") === code);
      if (!match) {
        if (err) { err.textContent = `Exam ID #${code} nahi mila.`; err.style.display = "block"; }
        return;
      }
      EduSaaS.closeModal();
      this.openExamScanner(match.id);
    },

    /* ---------- SCREEN 4: ACTIVE EXAM SCANNER ---------- */
    openExamScanner(examId) {
      const exam = this.getAllExams().find((x) => x.id === examId);
      if (!exam || !window.FullExamMod) {
        EduSaaS.toast("Exam load nahi ho saka", "err");
        return;
      }
      this.activeExamId = examId;
      this.workspaceMode = "scanner";
      this.showScreen("scanner");
      window.FullExamMod.openExamWorkspace(examId, "scanner");
    },

    setWorkspaceMode(mode) {
      this.workspaceMode = mode === "results" ? "results" : "scanner";
      if (window.FullExamMod) {
        window.FullExamMod.workspaceTab = this.workspaceMode;
      }
      this.renderActiveScanner();
    },

    backToExams() {
      if (window.YouNexLiveOmr && window.YouNexLiveOmr.isOpen) window.YouNexLiveOmr.close();
      if (window.YouNexBsebScanner && window.YouNexBsebScanner.isOpen) window.YouNexBsebScanner.closeLiveCamera?.();
      this.activeExamId = "";
      this.showScreen("exams");
      this.renderExamList();
    },

    renderActiveScanner() {
      this._syncBadges();
      const exam = this.getAllExams().find((x) => x.id === this.activeExamId);
      const titleEl = document.getElementById("scActiveExamTitle");
      const metaEl = document.getElementById("scActiveExamMeta");
      const scanBtn = document.getElementById("scModeScanBtn");
      const resBtn = document.getElementById("scModeResBtn");
      const host = document.getElementById("scScannerHost");

      if (scanBtn) scanBtn.classList.toggle("is-active", this.workspaceMode === "scanner");
      if (resBtn) resBtn.classList.toggle("is-active", this.workspaceMode === "results");

      if (!exam || !host || !window.FullExamMod) return;
      if (titleEl) titleEl.textContent = exam.name || exam.title || "OMR Scanner";
      const keyCnt = Object.keys((exam.answerKeys && exam.answerKeys.A) || {}).length;
      if (metaEl) metaEl.textContent = `${exam.examCode ? `#${exam.examCode} · ` : ""}${exam.batch || "All"} · ${keyCnt} Qs`;

      window.FullExamMod.activeExamId = exam.id;
      window.FullExamMod.view = "workspace";
      window.FullExamMod.workspaceTab = this.workspaceMode;

      const renderer = Object.values(EduSaaS._modules).find((m) => m && typeof m.render === "function");
      if (renderer) {
        renderer.render(host, EduSaaS);
      }
    },

    refreshUI() {
      this._syncBadges();
      if (this.screen === "scanner" && window.FullExamMod && window.FullExamMod.view === "list") {
        this.showScreen("exams");
        this.activeExamId = "";
        this.renderExamList();
        return;
      }
      if (this.screen === "exams") {
        this.renderExamList();
      } else if (this.screen === "scanner") {
        this.renderActiveScanner();
      }
    }
  };

  window.ScannerApp = ScannerApp;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => ScannerApp.init());
  } else {
    ScannerApp.init();
  }
})();
