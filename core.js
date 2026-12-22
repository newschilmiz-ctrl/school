/* =========================================================================
   EDUSAAS / YOU NEX MODULAR CORE ENGINE (core.js)
   Connected via centralized /db-config.js (window.YouNexDB)
   ========================================================================= */
const _db = window.YouNexDB.getDB();

window.EduSaaS = {
  db: _db,
  SAAS_ROOT: window.YouNexDB.SAAS_ROOT,
  TENANT_ROOT: window.YouNexDB.TENANT_ROOT,
  CLOUDINARY_CLOUD: window.YouNexDB.CLOUDINARY_CLOUD,
  CLOUDINARY_PRESET: window.YouNexDB.CLOUDINARY_PRESET,

  session: { tenantId: "", role: "Owner Admin", identity: "", staffName: "" },
  tenantMeta: { id: "TEN-1001", name: "ABC Coaching", planId: "plan_launch", planName: "Launch Yearly", status: "Active", expiry: "2027-12-01" },
  saasPlans: {},
  saasPayments: {},
  data: {
    students: {}, teachers: {}, courses: {}, batches: {}, timetable: {},
    attendance: {}, teacherAttendance: {}, teacherLeaves: {}, feePayments: {}, feeInstallments: {}, enquiries: {}, expenses: {},
    exams: {}, fullExams: {}, mcqTests: {}, questionBank: {}, examKeys: {}, examAttempts: {}, examMonitoring: {}, results: {},
    notices: {}, notifications: {}, materials: {}, liveClasses: {}, recordedLectures: {},
    homework: {}, doubts: {}, lessonPlans: {}, holidays: {}, salaryPayments: {}, branches: {}, staff: {}, coupons: {}, settings: {}, logs: {}
  },

  _modules: [],
  _onModalClose: null,
  activeTab: "dashboard",
  sidebarToolsOpen: false,
  _lastRenderedTab: "",

  ROLE_ACCESS: {
    "Owner Admin": null,
    "Branch Manager": [
      "dashboard", "enquiries", "courses", "batches", "teachers", "students",
      "timetable", "attendance", "fees", "coupons", "fullexam", "quickscan", "questionbank", "mcq",
      "contentops", "printstudio", "expenses", "adminops"
    ],
    "Accountant": [
      "dashboard", "enquiries", "students", "fees", "coupons", "expenses", "printstudio"
    ],
    "Teacher": [
      "dashboard", "courses", "batches", "students", "timetable",
      "attendance", "fullexam", "quickscan", "questionbank", "mcq", "contentops"
    ]
  },

  /* --- 1. PLUGIN REGISTRATION API --- */
  registerModule(mod) {
    this._modules = this._modules.filter(m => m.id !== mod.id);
    this._modules.push(mod);
    this._modules.sort((a, b) => (a.order || 50) - (b.order || 50));
  },

  canAccessTab(tabId) {
    const role = this.session.role || "Owner Admin";
    const allowed = this.ROLE_ACCESS[role];
    if (!allowed) return true;
    return allowed.includes(tabId);
  },

  /* --- 2. SUBSCRIPTION & FEATURE CHECKLIST ENGINE --- */
  getStudentLimit() {
    const p = Object.values(this.saasPlans).find(x => x.id === this.tenantMeta.planId || x.name === this.tenantMeta.planName);
    return p ? Number(p.limit || 100) : 100;
  },

  hasFeature(featureKey) {
    if (!featureKey) return true;
    const c = this.tenantMeta;
    if (c.featureOverrides && typeof c.featureOverrides[featureKey] === "boolean") {
      return c.featureOverrides[featureKey];
    }
    if (Array.isArray(c.activeFeatures)) {
      return c.activeFeatures.includes(featureKey);
    }
    const p = Object.values(this.saasPlans).find(x => x.id === c.planId || x.name === c.planName);
    if (p && p.features && typeof p.features[featureKey] === "boolean") {
      return p.features[featureKey];
    }
    return ["core_admissions", "manual_attendance", "fee_whatsapp", "notice_maker"].includes(featureKey);
  },

  isLocked() {
    return this.tenantMeta.status === "Expired" || this.tenantMeta.status === "Suspended";
  },

  canWrite() {
    if (this.isLocked()) {
      this.toast("Subscription Expired/Suspended! Please request renewal.");
      return false;
    }
    return true;
  },

  /* --- 3. AUTO ROLL NUMBER GENERATOR (Per-Course Serial: 1, 2, 3...) --- */
  generateRollNo(courseName = "") {
    if (window.YouNexAdmissionHelpers && typeof window.YouNexAdmissionHelpers.generateCourseRollNo === "function") {
      return window.YouNexAdmissionHelpers.generateCourseRollNo(this.data.students || {}, courseName);
    }
    const existing = Object.values(this.data.students || {});
    const targetCourse = String(courseName || "").trim().toLowerCase();
    const scoped = targetCourse
      ? existing.filter(s => String(s.course || "").trim().toLowerCase() === targetCourse)
      : existing;
    const usedNums = new Set();
    let maxSeq = 0;
    scoped.forEach(s => {
      const raw = String(s.admNo ?? "").trim();
      if (/^\d+$/.test(raw)) {
        const n = parseInt(raw, 10);
        if (n > 0) {
          usedNums.add(n);
          if (n > maxSeq) maxSeq = n;
        }
      }
    });
    let next = maxSeq + 1;
    while (usedNums.has(next)) next++;
    return String(next);
  },

  /* --- 4. HELPERS, CSV EXPORT & CLOUDINARY ~35KB COMPRESSION --- */
  esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  },
  today() { return new Date().toISOString().slice(0, 10); },
  formatDMY(iso) {
    if (!iso || !iso.includes("-")) return iso || "";
    const [y, m, d] = iso.split("-");
    return `${d}-${m}-${y}`;
  },
  nowStamp() { return new Date().toISOString().slice(0, 16).replace("T", " "); },

  downloadCSV(filename, headers, rows) {
    const csv = [headers, ...rows]
      .map(r => r.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  },

  toast(msg, type) {
    const t = document.getElementById("toast");
    if (!t) return;
    const lower = String(msg || "").toLowerCase();
    const resolved = type || (
      /(error|fail|expired|suspended|invalid|nahi|blocked|denied|galat|cannot)/.test(lower) ? "error"
      : /(warn|due|limit|pending|lock)/.test(lower) ? "warn"
      : /(saved|success|done|updated|created|sent|deleted|added|copied|approved|published|ready|ho gaya)/.test(lower) ? "success"
      : "info"
    );
    const ico = resolved === "success" ? "check_circle" : resolved === "error" ? "error_outline" : resolved === "warn" ? "warning_amber" : "info";
    t.className = `toast toast-${resolved}`;
    t.innerHTML = `<span class="material-icons-round toast-ico">${ico}</span><span>${this.esc(msg)}</span>`;
    t.style.display = "flex";
    clearTimeout(this._tt);
    this._tt = setTimeout(() => { t.style.display = "none"; }, 3200);
  },

  modal(title, bodyHtml, maxWidth = "560px", onClose = null) {
    if (typeof this._onModalClose === "function") {
      try { this._onModalClose(); } catch (_) {}
    }
    this._onModalClose = typeof onClose === "function" ? onClose : null;
    document.getElementById("uModalTitle").textContent = title;
    document.getElementById("uModalBody").innerHTML = bodyHtml;
    document.getElementById("universalModalBox").style.maxWidth = maxWidth;
    const backdrop = document.getElementById("universalModal");
    backdrop.classList.add("open");
    document.body.classList.add("modal-open");
    if (!backdrop.dataset.boundClose) {
      backdrop.dataset.boundClose = "1";
      backdrop.addEventListener("click", (ev) => {
        if (ev.target === backdrop) this.closeModal();
      });
    }
    if (!this._modalEscHandler) {
      this._modalEscHandler = (ev) => {
        if (ev.key === "Escape" && backdrop.classList.contains("open")) {
          this.closeModal();
        }
      };
      document.addEventListener("keydown", this._modalEscHandler);
    }
  },

  closeModal() {
    if (typeof this._onModalClose === "function") {
      const cb = this._onModalClose;
      this._onModalClose = null;
      try { cb(); } catch (_) {}
    }
    const backdrop = document.getElementById("universalModal");
    if (backdrop) backdrop.classList.remove("open");
    document.body.classList.remove("modal-open");
  },

  getPrintBrandFooter() {
    if (window.YouNexDB && window.YouNexDB.isWhiteLabelTenant(this.tenantMeta)) return "";
    return `<div style="margin-top:14px;padding-top:8px;border-top:1px dashed #cbd5e1;display:flex;justify-content:space-between;align-items:center;font-size:10px;color:#64748b;font-family:'DM Sans',sans-serif;">
      <span>Verified Digital Document · ${this.esc(this.tenantMeta.name || "Institute")}</span>
      <span>Powered by <b style="color:#0f172a;">You Nex</b> · sarkarisetu.site</span>
    </div>`;
  },

  async printA4(html, docTitle = "", options = {}) {
    const rawHtml = String(html || "");
    const footer = this.getPrintBrandFooter();
    const hasFooter = /Powered by\s*(<[^>]+>)?\s*You Nex/i.test(rawHtml);
    const isFullBleedA4 = /omr-a4-page|omr-full-a4-sheet|yn-qp-sheet|yn-eco2-sheet|yn-pdf-sheet|bsb-sheet|bsb-port-rot-page/i.test(rawHtml);
    const finalHtml = footer && !hasFooter && !isFullBleedA4 ? (rawHtml + footer) : rawHtml;

    // Route all prints through the in-app Embedded A4 Print & PDF Viewer (unless directPrint bypassed)
    if (!options?.directPrint && window.YouNexPrintViewer && typeof window.YouNexPrintViewer.open === "function") {
      window.YouNexPrintViewer.open({
        html: finalHtml,
        title: docTitle || "YouNex Document",
        docType: options?.docType || "",
        onDownloadPdf: options?.onDownloadPdf || null
      });
      return;
    }

    const area = document.getElementById("printArea");
    if (!area) return;
    const isPortraitRotated = /bsb-port-rot-page|data-bsb-print="portrait-rotated"/i.test(rawHtml);
    const isLandscapeSheet = !isPortraitRotated && /data-bsb-layout="landscape"|bsb-sheet\s+is-land|bsb-ruled-sheet\s+is-land|yn-eco2-sheet|size:\s*(?:A4\s+landscape|297mm\s+210mm)/i.test(rawHtml);
    area.innerHTML = finalHtml;

    // Always set explicit @page rule in <head> so landscape & full-bleed sheets never shrink onto portrait pages
    const prevPageStyle = document.getElementById("ynPrintPageOverride");
    if (prevPageStyle) prevPageStyle.remove();
    if (this._printRestoreTimer) {
      clearTimeout(this._printRestoreTimer);
      this._printRestoreTimer = null;
    }
    const pageOverrideEl = document.createElement("style");
    pageOverrideEl.id = "ynPrintPageOverride";
    if (isLandscapeSheet) {
      pageOverrideEl.textContent = `
        @page { size: A4 landscape; margin: 0mm !important; }
        @media print {
          html, body, #printArea {
            width: 297mm !important;
            min-width: 297mm !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            overflow: visible !important;
          }
        }
      `;
    } else if (isFullBleedA4) {
      pageOverrideEl.textContent = `
        @page { size: A4 portrait; margin: 0mm !important; }
        @media print {
          html, body, #printArea {
            width: 210mm !important;
            min-width: 210mm !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            overflow: visible !important;
          }
        }
      `;
    } else {
      pageOverrideEl.textContent = `
        @page { size: A4 portrait; margin: 9mm; }
      `;
    }
    document.head.appendChild(pageOverrideEl);

    const prevTitle = document.title;
    if (docTitle) {
      document.title = String(docTitle).replace(/[^\w\s\-().]/g, "").trim() || prevTitle;
    }
    const restore = () => {
      document.title = prevTitle;
      const ov = document.getElementById("ynPrintPageOverride");
      if (ov) ov.remove();
      if (this._printRestoreTimer) {
        clearTimeout(this._printRestoreTimer);
        this._printRestoreTimer = null;
      }
      window.removeEventListener("afterprint", restore);
    };
    window.addEventListener("afterprint", restore);

    // Wait for Google Fonts (Hindi Devanagari + Display) & all HD images to decode cleanly
    try {
      if (document.fonts && document.fonts.ready) {
        await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))]);
      }
      const imgs = Array.from(area.querySelectorAll("img"));
      if (imgs.length) {
        await Promise.race([
          Promise.all(imgs.map(img => new Promise(res => {
            if (img.complete && img.naturalWidth > 0) {
              return typeof img.decode === "function" ? img.decode().then(res).catch(res) : res();
            }
            img.addEventListener("load", res, { once: true });
            img.addEventListener("error", res, { once: true });
          }))),
          new Promise(r => setTimeout(r, 2000))
        ]);
      }
    } catch (_) {}

    setTimeout(() => {
      window.print();
      // On Android Chrome window.print() returns asynchronously before spooler finishes; keep @page override alive until afterprint (with 120s safety fallback)
      this._printRestoreTimer = setTimeout(restore, 120000);
    }, 150);
  },

  compressImage(file, maxDim = 480, targetKB = 35) {
    return new Promise(resolve => {
      if (!file || !file.type.startsWith("image/")) return resolve(file);
      const r = new FileReader();
      r.onload = e => {
        const img = new Image();
        img.onload = () => {
          let w = img.width, h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
            else { w = Math.round((w * maxDim) / h); h = maxDim; }
          }
          const c = document.createElement("canvas");
          c.width = w; c.height = h;
          c.getContext("2d").drawImage(img, 0, 0, w, h);
          let q = 0.78;
          const step = () => {
            c.toBlob(blob => {
              if (!blob) return resolve(file);
              if (blob.size / 1024 > targetKB && q > 0.35) { q -= 0.12; step(); }
              else resolve(new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" }));
            }, "image/jpeg", q);
          };
          step();
        };
        img.src = e.target.result;
      };
      r.readAsDataURL(file);
    });
  },

  async uploadImage(file, compress = true) {
    return await window.YouNexDB.uploadFile(file, { compress, maxDim: 900, targetKB: 60 });
  },

  log(action, details) {
    if (!this.session.tenantId) return;
    const id = "LOG_" + Date.now();
    this.db.ref(`${this.TENANT_ROOT}/${this.session.tenantId}/logs/${id}`).set({
      id, time: this.nowStamp(), ts: Date.now(),
      role: this.session.role,
      actor: this.session.staffName || this.session.identity || this.session.role,
      action, details
    });
  },

  syncCountsToSuperAdmin() {
    const activeStu = Object.values(this.data.students || {}).filter(s => s.status === "Active").length;
    const activeTea = Object.values(this.data.teachers || {}).filter(t => t.status === "Active").length;
    this.db.ref(`${this.SAAS_ROOT}/coachings/${this.session.tenantId}`).update({
      students: activeStu, teachers: activeTea
    });
  },

  /* --- 5. AUTHENTICATION (UNIFIED EMAIL PASSWORD / OTP + AUTO TENANT DETECTION) --- */
  _loginMode: "password",

  setLoginMode(mode) {
    this._loginMode = mode === "otp" ? "otp" : "password";
    const isOtp = this._loginMode === "otp";
    const tabPwd = document.getElementById("adminTabPwd");
    const tabOtp = document.getElementById("adminTabOtp");
    const pwdBox = document.getElementById("adminPwdBox");
    const otpBox = document.getElementById("adminOtpBox");
    const swLink = document.getElementById("adminSwitchModeLink");
    const errEl = document.getElementById("authError");
    if (tabPwd) {
      tabPwd.classList.toggle("is-active", !isOtp);
      tabPwd.setAttribute("aria-selected", String(!isOtp));
    }
    if (tabOtp) {
      tabOtp.classList.toggle("is-active", isOtp);
      tabOtp.setAttribute("aria-selected", String(isOtp));
    }
    if (pwdBox) pwdBox.style.display = isOtp ? "none" : "block";
    if (otpBox) otpBox.style.display = isOtp ? "block" : "none";
    if (swLink) swLink.textContent = isOtp ? "Use Password Instead" : "Use Email OTP Instead";
    if (errEl) errEl.style.display = "none";
  },

  submitAuth() {
    if (this._loginMode === "otp") {
      this.loginWithEmailOtp();
      return;
    }
    const pwdEl = document.getElementById("loginPassword");
    if (pwdEl && !pwdEl.value) {
      pwdEl.focus();
      return;
    }
    this.login();
  },

  async _resolveAdminAccountByEmail(rawEmail) {
    const auth = window.YouNexAuth;
    if (!auth) throw new Error("Auth engine load nahi hua. Page reload karein.");
    const email = auth.normalizeEmail(rawEmail);
    if (!auth.isValidEmail(email)) {
      throw new Error("Kripya valid registered Email Address enter karein.");
    }
    const matches = await auth.lookupEmailAccounts(email, "admin");
    if (!matches.length) {
      throw new Error("Is Email ID par koi active Coaching Admin ya Staff account nahi mila. Kripya sahi email dalein ya Super Admin se email sync karwayein.");
    }
    const chosen = await auth.pickAccountModal(matches, "Coaching Admin");
    if (!chosen) return null;

    const tid = String(chosen.tenantId).toUpperCase();
    const coachSnap = await this.db.ref(`${this.SAAS_ROOT}/coachings/${tid}`).once("value");
    const c = coachSnap.val();
    if (!c) throw new Error("Coaching institute record nahi mila.");

    if (chosen.accountId === "OWNER" && auth.normalizeEmail(c.email) === email) {
      const settingsSnap = await this.db.ref(`${this.TENANT_ROOT}/${tid}/settings`).once("value");
      const tSettings = settingsSnap.val() || {};
      return {
        tid,
        isOwner: true,
        coach: c,
        email,
        role: "Owner Admin",
        staffName: c.owner || "Owner Admin",
        passwordHash: String(tSettings.ownerPasswordHash || ""),
        accountLabel: `${c.owner || "Owner Admin"} (${c.name || tid})`,
        instituteName: c.name || tid,
        savePasswordHash: async (pwdHash) => {
          await this.db.ref(`${this.TENANT_ROOT}/${tid}/settings/ownerPasswordHash`).set(String(pwdHash));
        }
      };
    }

    let staffKey = chosen.accountId;
    let st = null;
    if (staffKey && staffKey !== "OWNER") {
      const sSnap = await this.db.ref(`${this.TENANT_ROOT}/${tid}/staff/${staffKey}`).once("value");
      st = sSnap.val();
    }
    if (!st || auth.normalizeEmail(st.email) !== email) {
      const allStaffSnap = await this.db.ref(`${this.TENANT_ROOT}/${tid}/staff`).once("value");
      const staffMap = allStaffSnap.val() || {};
      const foundEntry = Object.entries(staffMap).find(([, item]) => item && auth.normalizeEmail(item.email) === email);
      if (foundEntry) {
        staffKey = foundEntry[0];
        st = foundEntry[1];
      }
    }
    if (!st) throw new Error("Is Coaching me aapka Staff account nahi mila.");
    if (st.status === "Inactive") throw new Error("Aapka Staff account abhi Inactive hai. Coaching Owner se sampark karein.");

    return {
      tid,
      isOwner: false,
      coach: c,
      email,
      role: st.role || "Branch Manager",
      staffName: st.name || st.role || "Staff",
      passwordHash: String(st.passwordHash || ""),
      accountLabel: `${st.name || "Staff"} (${st.role || "Staff"} · ${c.name || tid})`,
      instituteName: c.name || tid,
      savePasswordHash: async (pwdHash) => {
        await this.db.ref(`${this.TENANT_ROOT}/${tid}/staff/${staffKey}/passwordHash`).set(String(pwdHash));
      }
    };
  },

  async login() {
    const email = (document.getElementById("loginEmail")?.value || "").trim().toLowerCase();
    const pwdInput = document.getElementById("loginPassword")?.value || "";
    const errEl = document.getElementById("authError");
    const btn = document.getElementById("adminSignInBtn");
    errEl.style.display = "none";

    if (!email || !pwdInput) {
      errEl.textContent = "Registered Email Address aur Password dono enter karein.";
      errEl.style.display = "block";
      return;
    }

    if (btn) { btn.disabled = true; btn.textContent = "Signing in..."; }
    if (window.YouNexLoader) window.YouNexLoader.startTask("Finding your Coaching workspace...", { initialPct: 14 });
    try {
      const acc = await this._resolveAdminAccountByEmail(email);
      if (!acc) {
        if (window.YouNexLoader) window.YouNexLoader.endTask();
        return;
      }

      if (!acc.passwordHash) {
        if (window.YouNexLoader) window.YouNexLoader.failTask();
        errEl.textContent = "Is account par abhi Password set nahi hai. Pehli baar 'Email OTP' tab se login karein ya 'Forgot / Set Password via OTP' par click karein.";
        errEl.style.display = "block";
        return;
      }

      if (window.YouNexLoader) window.YouNexLoader.updateTask(44, "Verifying Password...");
      const pwdOk = await window.YouNexAuth.verifyPassword(pwdInput, acc.passwordHash);
      if (!pwdOk) {
        if (window.YouNexLoader) window.YouNexLoader.failTask();
        errEl.textContent = "Galat Password. Sahi password dalein ya 'Forgot / Set Password via OTP' use karein.";
        errEl.style.display = "block";
        return;
      }

      // Optional Email OTP 2FA when enabled in Super Admin Settings
      if (window.YouNexOtp && await window.YouNexOtp.isFlowEnabled("adminLogin", true) && window.YouNexOtp.isValidEmail(acc.email)) {
        if (window.YouNexLoader) window.YouNexLoader.endTask("Email OTP Required");
        const otpRes = await window.YouNexOtp.openVerifyModal({
          email: acc.email,
          purpose: "Admin Login",
          title: "Verify Admin Login OTP",
          subtitle: "2-Step Email Security active hai. Registered email par bheja gaya 6-digit OTP enter karein.",
          instituteName: acc.instituteName,
          institute: acc.coach || {}
        });
        if (!otpRes || !otpRes.verified) {
          errEl.textContent = "Email OTP verification complete nahi hui.";
          errEl.style.display = "block";
          return;
        }
      }

      if (window.YouNexLoader) window.YouNexLoader.updateTask(72, "Syncing Institute ERP Workspace...");
      this.session = { tenantId: acc.tid, role: acc.role, identity: acc.email, staffName: acc.staffName };
      this._saveSession(this.session);
      try { localStorage.setItem("younex_last_tenant", acc.tid); } catch (_) {}
      this.boot();
    } catch (e) {
      if (window.YouNexLoader) window.YouNexLoader.failTask();
      errEl.textContent = e.message || "Login failed. Please try again.";
      errEl.style.display = "block";
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = `<span class="material-icons-round">login</span> Sign In with Password`; }
    }
  },

  async loginWithEmailOtp() {
    const errEl = document.getElementById("authError");
    const btn = document.getElementById("adminOtpBtn");
    errEl.style.display = "none";
    const email = (document.getElementById("loginEmail")?.value || "").trim().toLowerCase();
    if (!email) {
      errEl.textContent = "Email OTP Login ke liye apna Registered Email Address enter karein.";
      errEl.style.display = "block";
      return;
    }
    if (!window.YouNexOtp || !(await window.YouNexOtp.isConfigured(true))) {
      errEl.textContent = "Email OTP abhi configure nahi hai. Super Admin -> Settings -> Free Email OTP me Google Apps Script URL save aur Enable karein.";
      errEl.style.display = "block";
      return;
    }
    if (btn) { btn.disabled = true; btn.textContent = "Checking Email..."; }
    try {
      const acc = await this._resolveAdminAccountByEmail(email);
      if (!acc) return;
      const otpRes = await window.YouNexOtp.openVerifyModal({
        email: acc.email,
        purpose: "Admin Login",
        title: "Coaching Admin Email OTP Login",
        subtitle: "Registered email par bheja gaya 6-digit OTP verify karke seedha login karein.",
        instituteName: acc.instituteName,
        institute: acc.coach || {}
      });
      if (!otpRes || !otpRes.verified) return;

      if (!acc.passwordHash && window.YouNexAuth && typeof window.YouNexAuth.promptOptionalPasswordSetup === "function") {
        await window.YouNexAuth.promptOptionalPasswordSetup({
          onSave: async (pwdHash) => await acc.savePasswordHash(pwdHash)
        });
      }

      this.session = { tenantId: acc.tid, role: acc.role, identity: acc.email, staffName: acc.staffName };
      this._saveSession(this.session);
      try { localStorage.setItem("younex_last_tenant", acc.tid); } catch (_) {}
      this.boot();
    } catch (e) {
      errEl.textContent = e.message || "Email OTP Login failed.";
      errEl.style.display = "block";
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = `<span class="material-icons-round">send</span> Send 6-Digit Login OTP`; }
    }
  },

  async initAuthOtpState() {
    if (!window.YouNexOtp) return;
    try {
      const twoFaOn = await window.YouNexOtp.isFlowEnabled("adminLogin", true);
      const note = document.getElementById("admin2faNote");
      if (note) note.style.display = twoFaOn ? "block" : "none";
    } catch (_) {}
  },

  async openForgotPassword() {
    if (!window.YouNexOtp) return;
    await window.YouNexOtp.openResetPasswordModal({
      title: "Reset / Set Coaching Admin Password",
      defaultEmail: document.getElementById("loginEmail")?.value || "",
      resolveAccount: async (email) => await this._resolveAdminAccountByEmail(email)
    });
  },

  async openForgotPin() {
    return await this.openForgotPassword();
  },

  _saveSession(sess) {
    try { sessionStorage.setItem("coach_mod_session", JSON.stringify(sess)); } catch (_) {}
    try { if (!sess.isDemo) localStorage.setItem("younex_admin_session_v1", JSON.stringify(sess)); } catch (_) {}
  },

  logout() {
    const wasDemo = Boolean(this.session && this.session.isDemo);
    try { sessionStorage.removeItem("coach_mod_session"); } catch (_) {}
    try { localStorage.removeItem("younex_admin_session_v1"); } catch (_) {}
    if (wasDemo) {
      location.href = "/";
      return;
    }
    location.reload();
  },

  toggleSidebar(open) {
    document.getElementById("sidebar").classList.toggle("open", open);
    document.getElementById("overlay").classList.toggle("open", open);
  },

  initThemeAndShell() {
    let mode = "light";
    let accent = "cobalt";
    let collapsed = false;
    try {
      mode = localStorage.getItem("yn_theme_mode") || "light";
      accent = localStorage.getItem("yn_brand_accent") || "cobalt";
      collapsed = localStorage.getItem("yn_sidebar_collapsed") === "1";
    } catch (_) {}
    this.setThemeMode(mode, true);
    this.setBrandAccent(accent, true);
    if (document.body && document.body.classList) {
      document.body.classList.toggle("sidebar-collapsed", collapsed);
      const ico = document.getElementById("sidebarCollapseIco");
      if (ico) ico.textContent = collapsed ? "chevron_right" : "chevron_left";
    }
    if (!this._uiListenersBound && typeof document !== "undefined" && document.addEventListener) {
      this._uiListenersBound = true;
      document.addEventListener("click", (ev) => {
        if (!ev.target || !ev.target.closest || !ev.target.closest(".tb-pop-wrap")) {
          document.querySelectorAll(".tb-popover.open").forEach(p => p.classList.remove("open"));
        }
        if (!ev.target || !ev.target.closest || !ev.target.closest(".row-act-wrap")) {
          document.querySelectorAll(".row-menu-pop.open").forEach(p => p.classList.remove("open"));
        }
      });
      document.addEventListener("keydown", (ev) => {
        if ((ev.ctrlKey || ev.metaKey) && String(ev.key || "").toLowerCase() === "k") {
          const shell = document.getElementById("appShell");
          if (shell && shell.style.display !== "none") {
            ev.preventDefault();
            this.openCommandPalette();
          }
        } else if (ev.key === "Escape") {
          this.closeCommandPalette();
          document.querySelectorAll(".tb-popover.open, .row-menu-pop.open").forEach(p => p.classList.remove("open"));
        }
      });
    }
  },

  setThemeMode(mode, silent = false) {
    const isDark = mode === "dark";
    if (document.documentElement && document.documentElement.classList) {
      document.documentElement.classList.toggle("dark", isDark);
    }
    try { localStorage.setItem("yn_theme_mode", isDark ? "dark" : "light"); } catch (_) {}
    const ico = document.getElementById("themeBtnIco");
    if (ico) ico.textContent = isDark ? "light_mode" : "dark_mode";
    const lBtn = document.getElementById("themeOptLight");
    const dBtn = document.getElementById("themeOptDark");
    if (lBtn) lBtn.classList.toggle("active", !isDark);
    if (dBtn) dBtn.classList.toggle("active", isDark);
    if (!silent) this.toast(isDark ? "Dark mode enabled" : "Light mode enabled");
  },

  setBrandAccent(accent, silent = false) {
    const valid = ["cobalt", "emerald", "indigo", "crimson"].includes(accent) ? accent : "cobalt";
    if (document.documentElement && document.documentElement.setAttribute) {
      document.documentElement.setAttribute("data-accent", valid);
    }
    try { localStorage.setItem("yn_brand_accent", valid); } catch (_) {}
    document.querySelectorAll(".accent-dot").forEach(el => {
      const active = el.dataset && el.dataset.acc === valid;
      el.classList.toggle("active", active);
      el.textContent = active ? "✓" : "";
    });
    if (!silent) this.toast(`Brand theme updated (${valid})`);
  },

  toggleSidebarCollapse() {
    if (!document.body || !document.body.classList) return;
    const next = !document.body.classList.contains("sidebar-collapsed");
    document.body.classList.toggle("sidebar-collapsed", next);
    try { localStorage.setItem("yn_sidebar_collapsed", next ? "1" : "0"); } catch (_) {}
    const ico = document.getElementById("sidebarCollapseIco");
    if (ico) ico.textContent = next ? "chevron_right" : "chevron_left";
  },

  togglePopover(id, ev) {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    const target = document.getElementById(id);
    const wasOpen = target && target.classList.contains("open");
    document.querySelectorAll(".tb-popover.open, .row-menu-pop.open").forEach(p => p.classList.remove("open"));
    if (target && !wasOpen) {
      if (id === "quickAddPopover") this._renderQuickAddItems();
      target.classList.add("open");
    }
  },

  toggleRowMenu(btn, ev) {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    const pop = btn && btn.nextElementSibling;
    const wasOpen = pop && pop.classList.contains("open");
    document.querySelectorAll(".row-menu-pop.open, .tb-popover.open").forEach(p => p.classList.remove("open"));
    if (pop && !wasOpen) pop.classList.add("open");
  },

  _renderQuickAddItems() {
    const host = document.getElementById("quickAddItems");
    if (!host) return;
    const actions = [
      { tab: "students", icon: "person_add", label: "New Student Admission", run: "EduSaaS.switchTab('students');setTimeout(()=>StudentsMod.openAddModal(),60)" },
      { tab: "fees", icon: "payments", label: "Collect Fee / Receipt", run: "EduSaaS.switchTab('fees');setTimeout(()=>AttFeeMod.openCollectFeeModal(),60)" },
      { tab: "fees", icon: "event_repeat", label: "Create EMI Schedule", run: "EduSaaS.switchTab('fees');setTimeout(()=>AttFeeMod.openInstallmentPlanModal(),60)" },
      { tab: "enquiries", icon: "support_agent", label: "Add Admission Enquiry", run: "EduSaaS.switchTab('enquiries');setTimeout(()=>{const e=document.getElementById('eqName');if(e)e.focus();},80)" },
      { tab: "fullexam", icon: "assignment_turned_in", label: "Create Offline / OMR Exam", run: "EduSaaS.switchTab('fullexam');setTimeout(()=>FullExamMod.openCreateExamModal(),60)" },
      { tab: "quickscan", icon: "qr_code_scanner", label: "Quick OMR Scanner (4-Digit Exam ID)", run: "QuickScannerMod.openEntry()" },
      { tab: "questionbank", icon: "library_books", label: "Add to Question Bank", run: "EduSaaS.switchTab('questionbank');setTimeout(()=>QuestionBankMod.openAddEditModal(),60)" }
    ].filter(a => this.canAccessTab(a.tab));

    host.innerHTML = actions.map(a => `
      <button type="button" class="tb-pop-item" onclick="document.querySelectorAll('.tb-popover.open').forEach(p=>p.classList.remove('open'));${a.run}">
        <span class="material-icons-round">${a.icon}</span>
        <span>${this.esc(a.label)}</span>
      </button>
    `).join("");
  },

  openCommandPalette() {
    const el = document.getElementById("commandPalette");
    if (!el) return;
    document.querySelectorAll(".tb-popover.open, .row-menu-pop.open").forEach(p => p.classList.remove("open"));
    el.classList.add("open");
    const inp = document.getElementById("cmdSearchInput");
    if (inp) { inp.value = ""; setTimeout(() => inp.focus(), 30); }
    this.renderCommandResults("");
  },

  closeCommandPalette() {
    const el = document.getElementById("commandPalette");
    if (el) el.classList.remove("open");
  },

  renderCommandResults(rawQuery = "") {
    const host = document.getElementById("cmdResultsHost");
    if (!host) return;
    const q = String(rawQuery || "").trim().toLowerCase();
    const sections = [];

    // 1. Students (360° Profile jump)
    if (this.canAccessTab("students")) {
      const stus = Object.values(this.data.students || {})
        .filter(s => !q || `${s.name || ""} ${s.admNo || ""} ${s.mobile || ""} ${s.batch || ""}`.toLowerCase().includes(q))
        .slice(0, q ? 6 : 3);
      if (stus.length) {
        sections.push({
          title: "Students (Open 360° Profile)",
          items: stus.map(s => ({
            icon: "person",
            title: s.name || "Student",
            sub: `Roll ${s.admNo || "-"} · ${s.batch || "-"} · ${s.mobile || ""}`,
            tag: "360°",
            run: `EduSaaS.closeCommandPalette();EduSaaS.switchTab('students');setTimeout(()=>StudentsMod.openStudentProfile360('${s.id}'),70)`
          }))
        });
      }
    }

    // 2. Offline & OMR Exams (Direct Studio Launch)
    if (this.canAccessTab("fullexam")) {
      const exams = Object.values(this.data.fullExams || {})
        .filter(ex => !q || `${ex.name || ex.title || ""} ${ex.batch || ""} ${ex.subject || ""}`.toLowerCase().includes(q))
        .slice(0, q ? 5 : 2);
      if (exams.length) {
        sections.push({
          title: "Offline & OMR Exams (Open Studio)",
          items: exams.map(ex => ({
            icon: "assignment_turned_in",
            title: ex.name || ex.title || "Exam",
            sub: `${ex.batch || "-"} · ${ex.subject || "-"} · ${this.formatDMY(ex.date)}`,
            tag: "Studio",
            run: `EduSaaS.closeCommandPalette();EduSaaS.switchTab('fullexam');setTimeout(()=>FullExamMod.openExamWorkspace('${ex.id}','seating'),70)`
          }))
        });
      }
    }

    // 3. Modules & Quick Commands
    const mods = this._modules
      .filter(m => this.canAccessTab(m.id))
      .filter(m => !q || `${this._getDisplayTitle(m)} ${m.id} ${this._getNavGroup(m.id)}`.toLowerCase().includes(q))
      .slice(0, q ? 8 : 5);
    if (mods.length) {
      sections.push({
        title: "Navigation & Modules",
        items: mods.map(m => ({
          icon: m.icon || "apps",
          title: this._getDisplayTitle(m),
          sub: this._getNavGroup(m.id),
          tag: "Open",
          run: `EduSaaS.closeCommandPalette();EduSaaS.switchTab('${m.id}')`
        }))
      });
    }

    host.innerHTML = sections.map(sec => `
      <div class="cmd-group-lbl">${this.esc(sec.title)}</div>
      ${sec.items.map(it => `
        <button type="button" class="cmd-item" onclick="${it.run}">
          <span class="cmd-item-ico"><span class="material-icons-round" style="font-size:17px;">${it.icon}</span></span>
          <span class="cmd-item-body">
            <div class="cmd-item-title">${this.esc(it.title)}</div>
            <div class="cmd-item-sub">${this.esc(it.sub)}</div>
          </span>
          <span class="cmd-item-tag">${this.esc(it.tag)}</span>
        </button>
      `).join("")}
    `).join("") || `<div style="text-align:center;padding:28px 14px;color:var(--muted);font-size:13px;">Koi matching student, exam ya module nahi mila.</div>`;
  },

  switchTab(tabId) {
    if (!this.canAccessTab(tabId)) {
      this.toast(`"${this.session.role}" role does not have access to this section.`);
      return;
    }
    this.activeTab = tabId;
    if (this._getNavGroup(tabId) === "Setup & Tools") {
      this.sidebarToolsOpen = true;
    }
    if (tabId !== "fullexam" && document.body && document.body.classList) {
      document.body.classList.remove("fe-studio-open");
    }
    document.querySelectorAll(".nav-item").forEach(el => el.classList.toggle("active", el.dataset.tab === tabId));
    document.querySelectorAll(".bnav-item").forEach(el => el.classList.toggle("active", el.dataset.btab === tabId));
    document.querySelectorAll(".section").forEach(sec => sec.classList.toggle("active", sec.id === "sec-" + tabId));
    const mod = this._modules.find(m => m.id === tabId);
    if (mod) {
      const tEl = document.getElementById("topTitle");
      if (tEl) tEl.textContent = this._getDisplayTitle(mod);
      const gEl = document.getElementById("topGroupLabel");
      if (gEl) gEl.textContent = this._getNavGroup(mod.id);
    }
    this.toggleSidebar(false);
    this.renderAll();
  },

  toggleSidebarTools() {
    this.sidebarToolsOpen = !this.sidebarToolsOpen;
    try { localStorage.setItem("yn_sidebar_tools_open", this.sidebarToolsOpen ? "1" : "0"); } catch (_) {}
    this.renderAll();
  },

  boot() {
    document.getElementById("authScreen").style.display = "none";
    document.getElementById("appShell").style.display = "flex";
    document.getElementById("activeRoleBadge").textContent = this.session.role;

    const visibleModules = this._modules.filter(m => this.canAccessTab(m.id));
    if (!this.canAccessTab(this.activeTab) && visibleModules[0]) {
      this.activeTab = visibleModules[0].id;
    }

    const host = document.getElementById("dynamicSectionsHost");
    host.innerHTML = visibleModules
      .map(m => `<section class="section ${m.id === this.activeTab ? 'active' : ''}" id="sec-${m.id}"></section>`)
      .join("");

    let metaReady = false;
    let initialSynced = false;
    let dirSynced = false;
    const maybeSyncDirectory = () => {
      if (dirSynced || !metaReady || !initialSynced || this.session.isDemo) return;
      dirSynced = true;
      if (window.YouNexAuth && typeof window.YouNexAuth.syncTenantDirectory === "function") {
        window.YouNexAuth.syncTenantDirectory(this.session.tenantId, this.tenantMeta, this.data).catch(() => {});
      }
    };

    this.db.ref(`${this.SAAS_ROOT}/coachings/${this.session.tenantId}`).on("value", s => {
      if (s.exists()) {
        const val = s.val();
        let nextSig = "";
        try { nextSig = JSON.stringify(val); } catch (_) { nextSig = String(Date.now()); }
        this.tenantMeta = val;
        metaReady = true;
        maybeSyncDirectory();
        if (nextSig === this._lastMetaSig) return;
        this._lastMetaSig = nextSig;
        this.scheduleRender();
      }
    });
    this.db.ref(`${this.SAAS_ROOT}/plans`).on("value", s => {
      const val = s.val() || {};
      let nextSig = "";
      try { nextSig = JSON.stringify(val); } catch (_) { nextSig = String(Date.now()); }
      if (nextSig === this._lastPlansSig) return;
      this._lastPlansSig = nextSig;
      this.saasPlans = val;
      this.scheduleRender();
    });
    this.db.ref(`${this.TENANT_ROOT}/${this.session.tenantId}`).on("value", s => {
      const rawIncoming = s.val() || {};
      const utils = window.YouNexLiveMonitorUtils;
      const cleanIncoming = (utils && typeof utils.stripEphemeralTenantKeys === "function")
        ? utils.stripEphemeralTenantKeys(rawIncoming)
        : (() => {
            const { omrLiveSessions: _liveA, liveSignaling: _liveB, ...rest } = rawIncoming;
            return rest;
          })();
      const nextData = {
        students: {}, teachers: {}, courses: {}, batches: {}, timetable: {},
        attendance: {}, teacherAttendance: {}, teacherLeaves: {}, feePayments: {}, feeInstallments: {}, enquiries: {}, expenses: {},
        exams: {}, fullExams: {}, mcqTests: {}, questionBank: {}, examKeys: {}, examAttempts: {}, examMonitoring: {}, results: {},
        notices: {}, notifications: {}, materials: {}, liveClasses: {}, recordedLectures: {},
        homework: {}, doubts: {}, lessonPlans: {}, holidays: {}, salaryPayments: {}, branches: {}, staff: {}, coupons: {}, settings: {}, logs: {},
        ...cleanIncoming
      };
      this.data = nextData;
      const nextSig = (utils && typeof utils.computeTenantDataSignature === "function")
        ? utils.computeTenantDataSignature(cleanIncoming)
        : (() => { try { return JSON.stringify(nextData); } catch (_) { return String(Date.now()); } })();

      if (!initialSynced) {
        initialSynced = true;
        this._lastTenantDataSig = nextSig;
        maybeSyncDirectory();
        if (window.YouNexLoader) window.YouNexLoader.endTask("Workspace Ready");
        this.scheduleRender();
        return;
      }
      if (nextSig === this._lastTenantDataSig) return;
      this._lastTenantDataSig = nextSig;
      this.scheduleRender();
    });
  },

  _isEditingActiveSection() {
    if (window.YouNexLiveOmr?.isOpen || window.YouNexBsebScanner?.cam?.isOpen) {
      return true;
    }
    const activeSec = document.getElementById("sec-" + this.activeTab);
    const ae = document.activeElement;
    if (!activeSec || !ae || !activeSec.contains(ae)) return false;
    const tag = (ae.tagName || "").toUpperCase();
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || ae.isContentEditable;
  },

  scheduleRender() {
    clearTimeout(this._renderTimer);
    this._renderTimer = setTimeout(() => {
      if (this._isEditingActiveSection()) {
        this._deferredRender = true;
        const ae = document.activeElement;
        if (ae && !ae.dataset.ynBlurFlush && !window.YouNexLiveOmr?.isOpen && !window.YouNexBsebScanner?.cam?.isOpen) {
          ae.dataset.ynBlurFlush = "1";
          ae.addEventListener("blur", () => {
            delete ae.dataset.ynBlurFlush;
            if (this._deferredRender) {
              this._deferredRender = false;
              this.renderAll();
            }
          }, { once: true });
        }
        return;
      }
      this._deferredRender = false;
      this.renderAll();
    }, 60);
  },

  _getNavGroup(id) {
    if (["dashboard", "enquiries", "students", "batches", "attendance"].includes(id)) return "Workspace";
    if (["fees", "fullexam", "quickscan", "mcq", "contentops", "expenses"].includes(id)) return "Finance & Exams";
    return "Setup & Tools";
  },

  _getDisplayTitle(m) {
    const map = {
      dashboard: "Dashboard",
      enquiries: "Enquiries",
      students: "Students",
      batches: "Batches",
      attendance: "Attendance",
      fees: "Fees & Receipts",
      fullexam: "Offline & OMR Exams",
      quickscan: "Quick OMR Scanner",
      mcq: "Online CBT Exams",
      contentops: "Notices & Study Ops",
      expenses: "Expenses & Payroll",
      courses: "Courses & Subjects",
      teachers: "Faculty",
      timetable: "Timetable",
      questionbank: "Question Bank",
      coupons: "Coupons & Offers",
      printstudio: "A4 Print Studio",
      adminops: "Staff & Branches",
      settings: "Settings & Plan"
    };
    return map[m.id] || m.title;
  },

  renderAll() {
    const c = this.tenantMeta;
    const brandNameEl = document.getElementById("brandCoachingName");
    const brandMetaEl = document.getElementById("brandTenantMeta");
    const brandLogoEl = document.getElementById("brandLogoBox");
    if (brandNameEl) brandNameEl.textContent = c.name || "Coaching ERP";
    if (brandMetaEl) brandMetaEl.textContent = `${c.id} · ${c.planName || "Launch"}`;
    if (c.logoUrl && brandLogoEl && brandLogoEl.dataset.logoUrl !== String(c.logoUrl)) {
      brandLogoEl.dataset.logoUrl = String(c.logoUrl);
      brandLogoEl.innerHTML = `<img src="${this.esc(c.logoUrl)}" alt="${this.esc(c.name || "Logo")}" />`;
    }

    const activeCnt = Object.values(this.data.students || {}).filter(s => s.status === "Active").length;
    const limit = this.getStudentLimit();
    const footUsage = document.getElementById("subFootUsage");
    if (footUsage) {
      footUsage.textContent = `${c.status || "Active"} · ${activeCnt}/${limit} students`;
      footUsage.className = "sidebar-foot-usage" + (this.isLocked() ? " is-danger" : activeCnt >= limit * 0.9 ? " is-warn" : "");
    }
    const legacyPill = document.getElementById("subTopPill");
    if (legacyPill) {
      legacyPill.textContent = `${c.status} · ${activeCnt}/${limit}`;
      legacyPill.className = "pill" + (this.isLocked() ? " danger" : activeCnt >= limit * 0.9 ? " warn" : "");
    }

    const lockBanner = document.getElementById("subLockBanner");
    if (lockBanner) {
      if (this.isLocked()) {
        lockBanner.style.display = "flex";
        lockBanner.innerHTML = `<div><b>Account ${this.esc(c.status)}:</b> Your plan (${this.esc(c.expiry)}) has expired or been suspended. Contact support to renew.</div>`;
      } else {
        lockBanner.style.display = "none";
      }
    }

    const visibleModules = this._modules.filter(m => this.canAccessTab(m.id));
    const activeMod = visibleModules.find(m => m.id === this.activeTab);
    if (activeMod) {
      const topTitle = document.getElementById("topTitle");
      const topGrp = document.getElementById("topGroupLabel");
      if (topTitle) topTitle.textContent = this._getDisplayTitle(activeMod);
      if (topGrp) topGrp.textContent = this._getNavGroup(activeMod.id);
    }

    const primaryGroups = ["Workspace", "Finance & Exams"];
    const renderNavItem = (m) => {
      const unlocked = this.hasFeature(m.featureKey);
      const label = this._getDisplayTitle(m);
      return `<div class="nav-item ${m.id === this.activeTab ? 'active' : ''}" data-tab="${m.id}" title="${this.esc(label)}" onclick="EduSaaS.switchTab('${m.id}')">
        <span class="material-icons-round">${m.icon}</span>
        <span class="nav-item-label">${this.esc(label)}</span>
        ${!unlocked ? `<span class="lock-tag">PRO</span>` : ""}
      </div>`;
    };

    let navHtml = primaryGroups.map(grp => {
      const items = visibleModules.filter(m => this._getNavGroup(m.id) === grp);
      if (!items.length) return "";
      return `<div class="nav-group-label">${grp}</div>` + items.map(renderNavItem).join("");
    }).join("");

    const toolsItems = visibleModules.filter(m => this._getNavGroup(m.id) === "Setup & Tools");
    if (toolsItems.length) {
      const toolsHasActive = toolsItems.some(m => m.id === this.activeTab);
      const isExpanded = this.sidebarToolsOpen || toolsHasActive;
      navHtml += `
        <button type="button" class="nav-group-toggle ${isExpanded ? 'is-open' : ''}" onclick="EduSaaS.toggleSidebarTools()" aria-expanded="${isExpanded}">
          <span>Setup &amp; Tools (${toolsItems.length})</span>
          <span class="material-icons-round">${isExpanded ? 'expand_less' : 'expand_more'}</span>
        </button>
        <div class="nav-tools-list ${isExpanded ? 'is-open' : ''}">
          ${toolsItems.map(renderNavItem).join("")}
        </div>
      `;
    }

    const navEl = document.getElementById("dynamicSidebarNav");
    if (navEl && navEl.innerHTML !== navHtml) navEl.innerHTML = navHtml;

    const quickIds = ["dashboard", "students", "attendance", "fees"];
    const quick4 = quickIds.map(id => visibleModules.find(m => m.id === id)).filter(Boolean);
    const bottomList = quick4.length >= 3 ? quick4 : visibleModules.slice(0, 4);
    const bNavEl = document.getElementById("dynamicBottomNav");
    const bottomHtml = bottomList.map(m => `
        <div class="bnav-item ${m.id === this.activeTab ? 'active' : ''}" data-btab="${m.id}" onclick="EduSaaS.switchTab('${m.id}')">
          <span class="material-icons-round">${m.icon}</span><span>${this.esc(m.shortTitle || m.title)}</span>
        </div>
      `).join("") + `<div class="bnav-item" onclick="EduSaaS.toggleSidebar(true)"><span class="material-icons-round">menu</span><span>More</span></div>`;
    if (bNavEl && bNavEl.innerHTML !== bottomHtml) bNavEl.innerHTML = bottomHtml;

    // Render ONLY the active section, preserving live video streams and scroll position on same-tab updates
    if (activeMod) {
      const el = document.getElementById("sec-" + activeMod.id);
      if (el) {
        const isTabSwitch = this._lastRenderedTab !== activeMod.id;
        const canPatchLiveMonitorInPlace = !isTabSwitch
          && activeMod.id === "fullexam"
          && window.FullExamMod
          && window.FullExamMod.view === "workspace"
          && window.FullExamMod.workspaceTab === "monitor"
          && document.getElementById("ynLiveMonitorVideo")
          && el.dataset.monExamId === String(window.FullExamMod.activeExamId || "")
          && typeof window.FullExamMod._patchMonitorChromeInPlace === "function";

        if (canPatchLiveMonitorInPlace && this.hasFeature(activeMod.featureKey)) {
          window.FullExamMod._patchMonitorChromeInPlace(el, this);
          return;
        }

        const prevWinY = isTabSwitch ? 0 : (window.scrollY || 0);
        const prevCanvas = !isTabSwitch ? el.querySelector(".fe-studio-canvas") : null;
        const prevCanvasY = prevCanvas ? prevCanvas.scrollTop : 0;

        if (!this.hasFeature(activeMod.featureKey)) {
          el.innerHTML = `
            <div class="locked-box">
              <div class="locked-ico"><span class="material-icons-round" style="font-size:28px;">lock</span></div>
              <h3 style="font-size:17px;font-weight:700;margin-bottom:6px;">${this.esc(this._getDisplayTitle(activeMod))} — Plan Upgrade Required</h3>
              <p style="font-size:13px;color:var(--muted);max-width:420px;margin:0 auto 14px;">
                This feature is not included in your current <b>${this.esc(c.planName)}</b> plan. Request an upgrade to unlock it immediately.
              </p>
              <button class="btn btn-primary" onclick="EduSaaS.requestUpgrade('${this.esc(activeMod.title)}')">Request Plan Upgrade</button>
            </div>
          `;
        } else if (typeof activeMod.render === "function") {
          activeMod.render(el, this);
        }

        if (isTabSwitch) {
          this._lastRenderedTab = activeMod.id;
          el.classList.remove("yn-tab-enter");
          void el.offsetWidth;
          el.classList.add("yn-tab-enter");
          if (window.scrollY > 0) window.scrollTo(0, 0);
        } else {
          if (prevCanvasY > 0) {
            const nextCanvas = el.querySelector(".fe-studio-canvas");
            if (nextCanvas) nextCanvas.scrollTop = prevCanvasY;
          } else if (prevWinY > 0) {
            window.scrollTo(0, prevWinY);
          }
        }
      }
    }
  },

  openExternalUrl(url) {
    if (!url || !/^https?:\/\//i.test(String(url))) return;
    const a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    a.remove();
  },

  requestUpgrade(featName) {
    const id = "TKT-" + Math.floor(100 + Math.random() * 899);
    this.db.ref(`${this.SAAS_ROOT}/tickets/${id}`).set({
      id, coachingId: this.tenantMeta.id, coachingName: this.tenantMeta.name,
      subject: `Unlock Feature: ${featName}`, priority: "High", status: "Open",
      createdAt: this.nowStamp(),
      replies: [{ sender: this.tenantMeta.owner, text: `Please unlock "${featName}" for ${this.tenantMeta.name}.`, time: this.nowStamp(), isAdmin: false }]
    }).then(() => this.toast("Upgrade request sent to Super Admin!"));
  }
};
window.app = window.EduSaaS;

window.addEventListener("DOMContentLoaded", () => {
  EduSaaS.initThemeAndShell();
  if (window.YouNexDemo && window.YouNexDemo.isDemoRequested()) {
    EduSaaS.db = window.YouNexDemo.createMockDB();
    EduSaaS.session = { ...window.YouNexDemo.adminSession };
    EduSaaS.boot();
    window.YouNexDemo.mountDemoBanner("Admin ERP");
    return;
  }

  const saved = sessionStorage.getItem("coach_mod_session") || localStorage.getItem("younex_admin_session_v1");
  if (saved) {
    try {
      EduSaaS.session = JSON.parse(saved);
      if (EduSaaS.session && EduSaaS.session.tenantId) {
        EduSaaS.boot();
        return;
      }
    } catch (_) {}
  }
  EduSaaS.initAuthOtpState();
  if (window.YouNexDB && typeof window.YouNexDB.applyWhiteLabelBranding === "function") {
    window.YouNexDB.applyWhiteLabelBranding({
      portalSuffix: "Coaching Admin ERP",
      titleSelector: ".yn-auth-h1"
    });
  }
});
