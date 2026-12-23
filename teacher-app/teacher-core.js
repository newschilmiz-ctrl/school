/* =========================================================================
   TEACHER APP MODULAR CORE ENGINE (teacher-core.js)
   Connected via centralized /db-config.js (window.YouNexDB)
   Mandatory Faculty Security PIN + Scoped Academic Listeners
   ========================================================================= */
const _db = window.YouNexDB.getDB();

window.TeacherApp = {
  db: _db,
  DB_URL: window.YouNexDB.DB_URL,
  SAAS_ROOT: window.YouNexDB.SAAS_ROOT,
  TENANT_ROOT: window.YouNexDB.TENANT_ROOT,
  CLOUDINARY_CLOUD: window.YouNexDB.CLOUDINARY_CLOUD,
  CLOUDINARY_PRESET: window.YouNexDB.CLOUDINARY_PRESET,

  session: { tenantId: "", teacherId: "" },
  tenantMeta: { id: "TEN-7060", name: "Coaching Institute", city: "", mobile: "", status: "Active", planName: "Launch", logoUrl: "" },
  saasPlans: {},
  me: {
    id: "", name: "Faculty", mobile: "", email: "", qualification: "M.Sc / B.Ed",
    experience: "3 Years", joiningDate: "2026-01-15", salary: 18000,
    subjectsList: [], assignedCourses: [], assignedBatches: [], status: "Active",
    permissions: { canCreateExam: true, canPublishResult: true, canViewSalary: false, canEditPublishedMarks: false }
  },
  data: {
    students: {}, teachers: {}, courses: {}, batches: {}, timetable: {},
    attendance: {}, attendanceRequests: {}, materials: {}, homework: {},
    homeworkSubmissions: {}, questionBanks: {}, exams: {}, fullExams: {}, mcqTests: {},
    examAttempts: {}, examMonitoring: {}, results: {}, doubts: {},
    liveClasses: {}, recordedLectures: {}, lessonPlans: {}, teacherLeaves: {}, teacherAttendance: {},
    notifications: {}, logs: {}
  },

  _modules: [],
  _listeners: [],
  activeTab: "dashboard",

  registerModule(mod) {
    this._modules.push(mod);
    this._modules.sort((a, b) => (a.order || 50) - (b.order || 50));
  },

  hasProFeature(key) {
    if (!key) return true;
    const c = this.tenantMeta;
    if (c.featureOverrides && typeof c.featureOverrides[key] === "boolean") return c.featureOverrides[key];
    if (Array.isArray(c.activeFeatures)) return c.activeFeatures.includes(key);
    const p = Object.values(this.saasPlans).find(x => x.id === c.planId || x.name === c.planName);
    if (p && p.features && typeof p.features[key] === "boolean") return p.features[key];
    return true;
  },

  hasPerm(permKey) {
    const perms = this.me.permissions || {};
    if (typeof perms[permKey] === "boolean") return perms[permKey];
    return permKey !== "canViewSalary" && permKey !== "canEditPublishedMarks";
  },

  isLocked() {
    return this.tenantMeta.status === "Expired" || this.tenantMeta.status === "Suspended";
  },

  canWrite() {
    if (this.isLocked()) {
      this.toast("Institute Subscription Expired! Contact Coaching Admin.");
      return false;
    }
    return true;
  },

  getMySubjects() {
    if (Array.isArray(this.me.subjectsList) && this.me.subjectsList.length) return this.me.subjectsList;
    const parsed = String(this.me.subjects || "").split(",").map(x => x.trim()).filter(Boolean);
    return parsed.length ? parsed : ["Mathematics", "Science", "GK / GS"];
  },

  getMyBatches() {
    const all = Object.values(this.data.batches || {}).map(b => b.name);
    let assigned = Array.isArray(this.me.assignedBatches) && this.me.assignedBatches.length
      ? [...this.me.assignedBatches]
      : String(this.me.batches || "").split(",").map(x => x.trim()).filter(Boolean);
    Object.values(this.data.batches || {}).forEach(b => {
      if (b.teacher === this.me.name && !assigned.includes(b.name)) assigned.push(b.name);
    });
    return assigned.length ? assigned : (all.length ? all : ["Morning Batch"]);
  },

  getMyStudents() {
    const myBatches = this.getMyBatches();
    return Object.values(this.data.students || {}).filter(s => s.status === "Active" && myBatches.includes(s.batch));
  },

  esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  },
  today() { return new Date().toISOString().slice(0, 10); },
  formatDMY(iso) {
    if (!iso || !String(iso).includes("-")) return iso || "";
    const [y, m, d] = String(iso).split("-");
    return `${d}-${m}-${y}`;
  },
  nowStamp() { return new Date().toISOString().slice(0, 16).replace("T", " "); },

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

  modal(title, bodyHtml, maxWidth = "580px") {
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
    const backdrop = document.getElementById("universalModal");
    if (backdrop) backdrop.classList.remove("open");
    document.body.classList.remove("modal-open");
  },

  printA4(html) {
    const isWL = window.YouNexDB && window.YouNexDB.isWhiteLabelTenant(this.tenantMeta);
    const footer = isWL ? "" : `<div style="margin-top:14px;padding-top:8px;border-top:1px dashed #cbd5e1;display:flex;justify-content:space-between;align-items:center;font-size:10px;color:#64748b;font-family:'DM Sans',sans-serif;"><span>${this.esc(this.tenantMeta.name || "Institute")} · Faculty Document</span><span>Powered by <b style="color:#0f172a;">You Nex</b> · sarkarisetu.site</span></div>`;
    const hasFooter = /Powered by\s*(<[^>]+>)?\s*You Nex/i.test(String(html || ""));
    document.getElementById("printArea").innerHTML = footer && !hasFooter ? (String(html || "") + footer) : html;
    setTimeout(() => window.print(), 250);
  },

  compressImage(file, maxDim = 1000, targetKB = 30) {
    return window.YouNexDB.compressImage(file, maxDim, targetKB);
  },

  async uploadFile(file, compress = true, opts = {}) {
    return await window.YouNexDB.uploadFile(file, {
      compress,
      maxDim: opts.maxDim || 1000,
      targetKB: opts.targetKB || 30,
      label: opts.label || "Compressing & uploading (≤30KB)..."
    });
  },

  log(action, details) {
    const id = "LOG_" + Date.now();
    this.db.ref(`${this.TENANT_ROOT}/${this.session.tenantId}/logs/${id}`).set({
      id, time: this.nowStamp(), ts: Date.now(), role: `Teacher (${this.me.name})`, action, details
    });
  },

  showAuthMsg(msg, isError = true) {
    const err = document.getElementById("authError");
    if (!err) return;
    err.textContent = msg;
    err.style.color = isError ? "#dc2626" : "#1a56db";
    err.style.background = isError ? "#fef2f2" : "#eff6ff";
    err.style.borderColor = isError ? "#fecaca" : "#bfdbfe";
    err.style.display = "block";
  },

  matchIdentity(recordMobile, recordEmail, inputIdent) {
    const cleanInput = String(inputIdent ?? "").trim().toLowerCase();
    const digitsInput = cleanInput.replace(/\D/g, "").slice(-10);
    const cleanEmail = String(recordEmail ?? "").trim().toLowerCase();
    const digitsRecord = String(recordMobile ?? "").replace(/\D/g, "").slice(-10);

    if (cleanEmail && cleanEmail === cleanInput) return true;
    if (digitsInput.length >= 8 && digitsRecord && digitsRecord === digitsInput) return true;
    return false;
  },

  async fetchJson(path) {
    return await window.YouNexDB.fetchJson(path);
  },

  /* --- SECURE FACULTY AUTHENTICATION (EMAIL + PASSWORD / EMAIL OTP, AUTO TENANT) --- */
  _loginMode: "password",

  setLoginMode(mode) {
    this._loginMode = mode === "otp" ? "otp" : "password";
    const isOtp = this._loginMode === "otp";
    const tabPwd = document.getElementById("tTabPwd");
    const tabOtp = document.getElementById("tTabOtp");
    const pwdBox = document.getElementById("tPwdBox");
    const otpBox = document.getElementById("tOtpBox");
    const swLink = document.getElementById("tSwitchModeLink");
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
    const pwdEl = document.getElementById("tLoginPassword");
    if (pwdEl && !pwdEl.value) {
      pwdEl.focus();
      return;
    }
    this.login();
  },

  async _resolveTeacherAccountByEmail(rawEmail) {
    const auth = window.YouNexAuth;
    if (!auth) throw new Error("Auth engine load nahi hua. Page reload karein.");
    const email = auth.normalizeEmail(rawEmail);
    if (!auth.isValidEmail(email)) {
      throw new Error("कृपया valid registered Faculty Email Address दर्ज करें।");
    }
    const matches = await auth.lookupEmailAccounts(email, "teacher");
    if (!matches.length) {
      throw new Error("Is Email ID par koi active Faculty account nahi mila. Coaching Admin se apna email verify karwayein.");
    }
    const chosen = await auth.pickAccountModal(matches, "Teacher");
    if (!chosen) return null;

    const tid = String(chosen.tenantId).toUpperCase();
    const coach = await this.fetchJson(`${this.SAAS_ROOT}/coachings/${tid}`);
    if (!coach) throw new Error("Coaching institute record nahi mila.");

    if (chosen.accountId === "OWNER" && auth.normalizeEmail(coach.email) === email) {
      const [tSettings, existingOwnerTea] = await Promise.all([
        this.fetchJson(`${this.TENANT_ROOT}/${tid}/settings`).catch(() => null),
        this.fetchJson(`${this.TENANT_ROOT}/${tid}/teachers/TEA_OWNER`).catch(() => null)
      ]);
      const ownerObj = existingOwnerTea || {
        id: "TEA_OWNER",
        name: coach.owner || "Director",
        mobile: String(coach.mobile || ""),
        email: String(coach.email || ""),
        subjectsList: ["All Subjects"],
        subjects: "All Subjects",
        assignedBatches: [],
        status: "Active"
      };
      return {
        tid,
        coach,
        teacher: ownerObj,
        needsOwnerSeed: !existingOwnerTea,
        isOwnerFallback: true,
        email,
        passwordHash: String((tSettings && tSettings.ownerPasswordHash) || ""),
        accountLabel: `${coach.owner || "Director"} (${coach.name || tid})`,
        instituteName: coach.name || tid,
        savePasswordHash: async (pwdHash) => {
          await this.db.ref(`${this.TENANT_ROOT}/${tid}/settings/ownerPasswordHash`).set(String(pwdHash));
        }
      };
    }

    let teacherKey = chosen.accountId;
    let teacher = null;
    if (teacherKey && teacherKey !== "OWNER") {
      teacher = await this.fetchJson(`${this.TENANT_ROOT}/${tid}/teachers/${teacherKey}`).catch(() => null);
    }
    if (!teacher || auth.normalizeEmail(teacher.email) !== email) {
      const allTeachers = (await this.fetchJson(`${this.TENANT_ROOT}/${tid}/teachers`).catch(() => null)) || {};
      const entry = Object.entries(allTeachers).find(([, t]) => t && auth.normalizeEmail(t.email) === email);
      if (entry) {
        teacherKey = entry[0];
        teacher = entry[1];
      }
    }
    if (!teacher) throw new Error("Is coaching me aapka Teacher record nahi mila.");
    if (teacher.status === "Inactive") {
      throw new Error("आपका Teacher Account Inactive है। Coaching Admin से Active करवाएं।");
    }

    return {
      tid,
      coach,
      teacher,
      isOwnerFallback: false,
      email,
      passwordHash: String(teacher.passwordHash || ""),
      accountLabel: `${teacher.name || "Teacher"} (${coach.name || tid})`,
      instituteName: coach.name || tid,
      savePasswordHash: async (pwdHash) => {
        await this.db.ref(`${this.TENANT_ROOT}/${tid}/teachers/${teacherKey}/passwordHash`).set(String(pwdHash));
      }
    };
  },

  async login() {
    const email = (document.getElementById("tLoginEmail")?.value || "").trim().toLowerCase();
    const pwdInput = document.getElementById("tLoginPassword")?.value || "";
    const btn = document.getElementById("tSignInBtn");

    if (!email || !pwdInput) {
      return this.showAuthMsg("कृपया Registered Faculty Email और Password दोनों भरें।", true);
    }

    if (btn) { btn.disabled = true; btn.textContent = "Verifying..."; }
    this.showAuthMsg("Faculty प्रोफ़ाइल वेरिफाई हो रहा है...", false);
    if (window.YouNexLoader) window.YouNexLoader.startTask("Finding Faculty Workspace...", { initialPct: 16 });

    try {
      const acc = await this._resolveTeacherAccountByEmail(email);
      if (!acc) {
        document.getElementById("authError").style.display = "none";
        if (window.YouNexLoader) window.YouNexLoader.endTask();
        return;
      }

      if (!acc.passwordHash) {
        if (window.YouNexLoader) window.YouNexLoader.failTask();
        return this.showAuthMsg("Aapke Teacher account par abhi Password set nahi hai. 'Email OTP' tab se seedha login karein ya 'Forgot / Set Password via OTP' use karein.", true);
      }

      if (window.YouNexLoader) window.YouNexLoader.updateTask(46, "Checking Faculty Password...");
      const pwdOk = await window.YouNexAuth.verifyPassword(pwdInput, acc.passwordHash);
      if (!pwdOk) {
        if (window.YouNexLoader) window.YouNexLoader.failTask();
        return this.showAuthMsg("Galat Password. Sahi password dalein ya 'Forgot / Set Password via OTP' par click karein.", true);
      }

      // Optional Email OTP 2FA when enabled in Super Admin Settings
      if (window.YouNexOtp && await window.YouNexOtp.isFlowEnabled("teacherLogin", true) && window.YouNexOtp.isValidEmail(acc.email)) {
        if (window.YouNexLoader) window.YouNexLoader.endTask("Email OTP Required");
        const otpRes = await window.YouNexOtp.openVerifyModal({
          email: acc.email,
          purpose: "Teacher Login",
          title: "Verify Faculty Login OTP",
          subtitle: "2-Step Email Security active hai. Registered email par bheja gaya 6-digit OTP enter karein.",
          instituteName: acc.instituteName,
          institute: acc.coach || {}
        });
        if (!otpRes || !otpRes.verified) {
          return this.showAuthMsg("Email OTP verification complete nahi hui.", true);
        }
      }

      if (acc.needsOwnerSeed) {
        await this.db.ref(`${this.TENANT_ROOT}/${acc.tid}/teachers/TEA_OWNER`).set(acc.teacher);
      }

      if (window.YouNexLoader) window.YouNexLoader.updateTask(74, "Syncing Faculty Workspace...");
      document.getElementById("authError").style.display = "none";
      this.tenantMeta = acc.coach;
      this.me = { ...this.me, ...acc.teacher };
      this.session = { tenantId: acc.tid, teacherId: acc.teacher.id };
      this._saveSession(this.session);
      try { localStorage.setItem("younex_last_tenant", acc.tid); } catch (_) {}
      this.boot();
    } catch (e) {
      if (window.YouNexLoader) window.YouNexLoader.failTask();
      this.showAuthMsg(e.message || "Login failed.", true);
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = `<span class="material-icons-round">login</span> Sign In to Faculty Portal`; }
    }
  },

  async loginWithEmailOtp() {
    const email = (document.getElementById("tLoginEmail")?.value || "").trim().toLowerCase();
    const btn = document.getElementById("tOtpBtn");
    if (!email) {
      return this.showAuthMsg("Email OTP Login ke liye apna Registered Faculty Email dalein.", true);
    }
    if (!window.YouNexOtp || !(await window.YouNexOtp.isConfigured(true))) {
      return this.showAuthMsg("Email OTP abhi configure nahi hai. Super Admin -> Settings -> Free Email OTP me Google Apps Script URL save aur Enable karein.", true);
    }
    if (btn) { btn.disabled = true; btn.textContent = "Checking Email..."; }
    try {
      const acc = await this._resolveTeacherAccountByEmail(email);
      if (!acc) return;
      const otpRes = await window.YouNexOtp.openVerifyModal({
        email: acc.email,
        purpose: "Teacher Login",
        title: "Faculty Email OTP Login",
        subtitle: "Registered email par bheja gaya 6-digit OTP verify karke login karein.",
        instituteName: acc.instituteName,
        institute: acc.coach || {}
      });
      if (!otpRes || !otpRes.verified) return;

      if (!acc.passwordHash && window.YouNexAuth && typeof window.YouNexAuth.promptOptionalPasswordSetup === "function") {
        await window.YouNexAuth.promptOptionalPasswordSetup({
          onSave: async (pwdHash) => await acc.savePasswordHash(pwdHash)
        });
      }

      if (acc.needsOwnerSeed) {
        await this.db.ref(`${this.TENANT_ROOT}/${acc.tid}/teachers/TEA_OWNER`).set(acc.teacher);
      }
      document.getElementById("authError").style.display = "none";
      this.tenantMeta = acc.coach;
      this.me = { ...this.me, ...acc.teacher };
      this.session = { tenantId: acc.tid, teacherId: acc.teacher.id };
      this._saveSession(this.session);
      try { localStorage.setItem("younex_last_tenant", acc.tid); } catch (_) {}
      this.boot();
    } catch (e) {
      this.showAuthMsg(e.message || "Email OTP Login failed.", true);
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = `<span class="material-icons-round">send</span> Send 6-Digit Login OTP`; }
    }
  },

  async initAuthOtpState() {
    if (!window.YouNexOtp) return;
    try {
      const twoFaOn = await window.YouNexOtp.isFlowEnabled("teacherLogin", true);
      const note = document.getElementById("t2faNote");
      if (note) note.style.display = twoFaOn ? "block" : "none";
    } catch (_) {}
  },

  async openForgotPassword() {
    if (!window.YouNexOtp) return;
    await window.YouNexOtp.openResetPasswordModal({
      title: "Reset / Set Faculty Password",
      defaultEmail: document.getElementById("tLoginEmail")?.value || "",
      resolveAccount: async (email) => await this._resolveTeacherAccountByEmail(email)
    });
  },

  async openForgotPin() {
    return await this.openForgotPassword();
  },

  _saveSession(sess) {
    try { sessionStorage.setItem("edusaas_tea_mod", JSON.stringify(sess)); } catch (_) {}
    try { if (!sess.isDemo) localStorage.setItem("younex_teacher_session_v1", JSON.stringify(sess)); } catch (_) {}
  },

  logout() {
    const wasDemo = Boolean(this.session && this.session.isDemo);
    this.detachListeners();
    try { sessionStorage.removeItem("edusaas_tea_mod"); } catch (_) {}
    try { localStorage.removeItem("younex_teacher_session_v1"); } catch (_) {}
    if (wasDemo) {
      location.href = "/";
      return;
    }
    location.reload();
  },

  detachListeners() {
    (this._listeners || []).forEach(({ ref, fn }) => {
      try { ref.off("value", fn); } catch (_) {}
    });
    this._listeners = [];
  },

  _watch(refPath, onVal) {
    const r = this.db.ref(refPath);
    const fn = snap => onVal(snap.val());
    r.on("value", fn);
    this._listeners.push({ ref: r, fn });
  },

  toggleSidebar(open) {
    document.getElementById("sidebar").classList.toggle("open", open);
    document.getElementById("overlay").classList.toggle("open", open);
  },

  switchTab(tabId) {
    this.activeTab = tabId;
    document.querySelectorAll(".nav-item").forEach(el => el.classList.toggle("active", el.dataset.tab === tabId));
    document.querySelectorAll(".bnav-item").forEach(el => el.classList.toggle("active", el.dataset.btab === tabId));
    document.querySelectorAll(".section").forEach(sec => sec.classList.toggle("active", sec.id === "sec-" + tabId));
    const mod = this._modules.find(m => m.id === tabId);
    if (mod) document.getElementById("topTitle").textContent = mod.title;
    this.toggleSidebar(false);
    this.renderAll();
  },

  boot() {
    this.detachListeners();
    document.getElementById("authScreen").style.display = "none";
    document.getElementById("appShell").style.display = "flex";

    const host = document.getElementById("dynamicSectionsHost");
    host.innerHTML = this._modules.map(m => `<section class="section ${m.id === this.activeTab ? 'active' : ''}" id="sec-${m.id}"></section>`).join("");
    this.renderAll();

    const tid = this.session.tenantId;
    const base = `${this.TENANT_ROOT}/${tid}`;

    this._watch(`${this.SAAS_ROOT}/coachings/${tid}`, val => {
      if (val) this.tenantMeta = val;
      this.scheduleRender();
    });
    this._watch(`${this.SAAS_ROOT}/plans`, val => {
      this.saasPlans = val || {};
      this.scheduleRender();
    });

    // Scoped faculty subscriptions (excludes ownerPin/settings, expenses, staff PINs, enquiries)
    const facultyNodes = [
      "students", "teachers", "courses", "batches", "timetable",
      "attendance", "attendanceRequests", "materials", "homework",
      "homeworkSubmissions", "questionBanks", "exams", "fullExams", "mcqTests",
      "examAttempts", "examMonitoring", "results", "doubts",
      "liveClasses", "recordedLectures", "lessonPlans", "teacherLeaves", "teacherAttendance",
      "notifications"
    ];

    let syncedCount = 0;
    let bootFinished = false;
    facultyNodes.forEach(node => {
      this._watch(`${base}/${node}`, val => {
        this.data[node] = val || {};
        if (node === "teachers" && this.data.teachers[this.session.teacherId]) {
          this.me = { ...this.me, ...this.data.teachers[this.session.teacherId] };
        }
        this.scheduleRender();
        if (!bootFinished) {
          syncedCount++;
          if (syncedCount >= 4) {
            bootFinished = true;
            if (window.YouNexLoader) window.YouNexLoader.endTask("Faculty Portal Ready");
          }
        }
      });
    });
  },

  _isEditingActiveSection() {
    if (this.activeTab === "whiteboard") return true;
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
        if (ae && this.activeTab !== "whiteboard" && !ae.dataset.ynBlurFlush) {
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
    }, 65);
  },

  renderAll() {
    document.getElementById("brandInstName").textContent = this.tenantMeta.name || "Coaching Institute";
    document.getElementById("brandTeaMeta").textContent = `${this.me.name} • ${this.session.tenantId}`;
    if (this.tenantMeta.logoUrl) {
      document.getElementById("brandLogoBox").innerHTML = `<img src="${this.esc(this.tenantMeta.logoUrl)}" alt="${this.esc(this.tenantMeta.name || "Logo")}" />`;
    }

    const todayRec = ((this.data.teacherAttendance || {})[this.session.teacherId] || {})[this.today()] || {};
    document.getElementById("sidebarDutyBadge").textContent = todayRec.checkIn ? `In: ${todayRec.checkIn}` : (this.me.status || "Active");

    const lock = document.getElementById("planLockBanner");
    if (this.isLocked()) {
      lock.style.display = "flex";
      lock.innerHTML = `<div><b>Institute Plan (${this.esc(this.tenantMeta.status)}):</b> नए uploads और exams अभी लॉक हैं। Coaching Admin से संपर्क करें।</div>`;
    } else {
      lock.style.display = "none";
    }

    document.getElementById("dynamicSidebarNav").innerHTML = this._modules.map(m => {
      const isPro = Boolean(m.proKey);
      return `<div class="nav-item ${m.id === this.activeTab ? 'active' : ''}" data-tab="${m.id}" onclick="TeacherApp.switchTab('${m.id}')">
        <span class="material-icons-round">${m.icon}</span>
        <span>${this.esc(m.title)}</span>
        ${isPro ? `<span class="pro-tag">PRO</span>` : ""}
      </div>`;
    }).join("");

    const quick4 = this._modules.slice(0, 4);
    document.getElementById("dynamicBottomNav").innerHTML = quick4.map(m => `
      <div class="bnav-item ${m.id === this.activeTab ? 'active' : ''}" data-btab="${m.id}" onclick="TeacherApp.switchTab('${m.id}')">
        <span class="material-icons-round">${m.icon}</span><span>${this.esc(m.shortTitle || m.title)}</span>
      </div>
    `).join("") + `<div class="bnav-item" onclick="TeacherApp.toggleSidebar(true)"><span class="material-icons-round">menu</span><span>All Tools</span></div>`;

    const activeMod = this._modules.find(m => m.id === this.activeTab);
    if (activeMod) {
      const el = document.getElementById("sec-" + activeMod.id);
      if (el && typeof activeMod.render === "function") activeMod.render(el, this);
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
  }
};
window.app = window.TeacherApp;

window.addEventListener("DOMContentLoaded", () => {
  if (window.YouNexDemo && window.YouNexDemo.isDemoRequested()) {
    TeacherApp.db = window.YouNexDemo.createMockDB();
    TeacherApp.session = { ...window.YouNexDemo.teacherSession };
    TeacherApp.boot();
    window.YouNexDemo.mountDemoBanner("Teacher App");
    return;
  }

  if (window.YouNexDB && typeof window.YouNexDB.applyWhiteLabelBranding === "function") {
    window.YouNexDB.applyWhiteLabelBranding({
      portalSuffix: "Teacher App",
      titleSelector: ".yn-auth-h1"
    });
  }
  TeacherApp.initAuthOtpState();
  const saved = sessionStorage.getItem("edusaas_tea_mod") || localStorage.getItem("younex_teacher_session_v1");
  if (saved) {
    try {
      TeacherApp.session = JSON.parse(saved);
      if (TeacherApp.session && TeacherApp.session.tenantId && TeacherApp.session.teacherId) {
        TeacherApp.boot();
      }
    } catch (_) {}
  }
});
