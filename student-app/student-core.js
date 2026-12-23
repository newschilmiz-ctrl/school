/* =========================================================================
   STUDENT APP MODULAR CORE ENGINE (student-core.js)
   Connected via centralized /db-config.js (window.YouNexDB)
   Scoped Listeners + Mandatory PIN Verification + Answer Key Sanitization
   ========================================================================= */
const _db = window.YouNexDB.getDB();

window.StudentApp = {
  db: _db,
  DB_URL: window.YouNexDB.DB_URL,
  SAAS_ROOT: window.YouNexDB.SAAS_ROOT,
  TENANT_ROOT: window.YouNexDB.TENANT_ROOT,
  CLOUDINARY_CLOUD: window.YouNexDB.CLOUDINARY_CLOUD,
  CLOUDINARY_PRESET: window.YouNexDB.CLOUDINARY_PRESET,

  session: { tenantId: "", studentId: "" },
  tenantMeta: { id: "TEN-7060", name: "Coaching Institute", city: "", mobile: "", status: "Active", logoUrl: "" },
  saasPlans: {},
  me: {
    id: "", admNo: "2026-GEN-001", name: "Student", mobile: "", father: "", parentMobile: "",
    course: "Class 12th – Science", batch: "Morning Batch", admDate: "2026-04-01",
    totalFee: 3500, paidFee: 3500, status: "Active", appAccess: "Enabled", photoUrl: ""
  },
  data: {
    courses: {}, batches: {}, timetable: {},
    attendance: {}, attendanceRequests: {}, materials: {}, homework: {},
    homeworkSubmissions: {}, exams: {}, fullExams: {}, mcqTests: {},
    examAttempts: {}, examMonitoring: {}, results: {}, doubts: {},
    liveClasses: {}, recordedLectures: {}, notifications: {}, feePayments: {},
    learningProgress: {}, bookmarks: {}, wrongQuestions: {}, studyPlans: {}
  },

  _modules: [],
  _listeners: [],
  activeTab: "home",
  lang: localStorage.getItem("edusaas_stu_lang") || "hi",

  registerModule(mod) {
    this._modules.push(mod);
    this._modules.sort((a, b) => (a.order || 50) - (b.order || 50));
  },

  t(hiText, enText) {
    return this.lang === "hi" ? hiText : enText;
  },

  toggleLanguage() {
    this.lang = this.lang === "hi" ? "en" : "hi";
    localStorage.setItem("edusaas_stu_lang", this.lang);
    this.toast(this.lang === "hi" ? "भाषा: हिन्दी" : "Language: English");
    this.renderAll();
  },

  toggleDarkTheme() {
    document.body.classList.toggle("dark-theme");
    const isDark = document.body.classList.contains("dark-theme");
    localStorage.setItem("edusaas_stu_dark", isDark ? "1" : "0");
  },

  hasInstituteFeature(key) {
    const c = this.tenantMeta;
    if (c.featureOverrides && typeof c.featureOverrides[key] === "boolean") return c.featureOverrides[key];
    if (Array.isArray(c.activeFeatures)) return c.activeFeatures.includes(key);
    const p = Object.values(this.saasPlans).find(x => x.id === c.planId || x.name === c.planName);
    if (p && p.features && typeof p.features[key] === "boolean") return p.features[key];
    return false;
  },

  getMyDueFee() {
    const net = Math.max(0, Number(this.me.totalFee || 0) - Number(this.me.discount || 0));
    return Math.max(0, net - Number(this.me.paidFee || 0));
  },

  isFeeLocked() {
    return this.hasInstituteFeature("fee_defaulter_lock") && this.getMyDueFee() > 0;
  },

  getMySubjects() {
    if (Array.isArray(this.me?.selectedSubjects) && this.me.selectedSubjects.length) {
      return this.me.selectedSubjects.map(x => String(x || "").trim()).filter(Boolean);
    }
    if (typeof this.me?.subjects === "string" && this.me.subjects.trim()) {
      const own = this.me.subjects.split(",").map(x => x.trim()).filter(Boolean);
      if (own.length) return own;
    }
    const courses = Object.values(this.data.courses || {});
    const matched = courses.find(c => c.name === this.me.course);
    if (matched && matched.subjects) {
      return matched.subjects.split(",").map(x => x.trim()).filter(Boolean);
    }
    return ["Hindi", "English", "Mathematics", "Science", "Social Science / GK"];
  },

  getMyAttendanceStats() {
    if (window.AttendanceUtils) {
      const s = window.AttendanceUtils.computeStudentOverallStats(this.data.attendance || {}, this.me.id);
      return { total: s.total, present: s.attendedDays, absent: s.absent, late: s.late, holiday: s.holiday, leave: s.leave, pct: s.pct, history: s.history };
    }
    let total = 0, present = 0, absent = 0, late = 0, holiday = 0, leave = 0;
    const history = [];
    Object.entries(this.data.attendance || {}).forEach(([dt, batchesObj]) => {
      Object.entries(batchesObj || {}).forEach(([batchName, stuMap]) => {
        if (stuMap && stuMap[this.me.id]) {
          const st = stuMap[this.me.id];
          if (st === "Present") { present++; total++; }
          else if (st === "Absent") { absent++; total++; }
          else if (st === "Late") { late++; present++; total++; }
          else if (st === "Holiday") holiday++;
          else if (st === "Leave") leave++;
          history.push({ date: dt, batch: batchName, status: st });
        }
      });
    });
    history.sort((a, b) => b.date.localeCompare(a.date));
    const pct = total ? Math.round((present / total) * 100) : 100;
    return { total, present, absent, late, holiday, leave, pct, history };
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
      /(error|fail|expired|suspended|invalid|nahi|blocked|denied|galat|band|cannot)/.test(lower) ? "error"
      : /(warn|due|limit|pending|lock)/.test(lower) ? "warn"
      : /(saved|success|done|updated|created|sent|deleted|added|copied|submitted|ready|भाषा|language)/.test(lower) ? "success"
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
    const footer = isWL ? "" : `<div style="margin-top:14px;padding-top:8px;border-top:1px dashed #cbd5e1;display:flex;justify-content:space-between;align-items:center;font-size:10px;color:#64748b;font-family:'DM Sans',sans-serif;"><span>${this.esc(this.tenantMeta.name || "Institute")} · Student Document</span><span>Powered by <b style="color:#0f172a;">You Nex</b> · sarkarisetu.site</span></div>`;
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

  showAuthMsg(msg, isError = true) {
    const err = document.getElementById("authError");
    if (!err) return;
    err.textContent = msg;
    err.style.color = isError ? "#dc2626" : "#1a56db";
    err.style.background = isError ? "#fef2f2" : "#eff6ff";
    err.style.borderColor = isError ? "#fecaca" : "#bfdbfe";
    err.style.display = "block";
  },

  async fetchJson(path) {
    return await window.YouNexDB.fetchJson(path);
  },

  /* --- STUDENT AUTHENTICATION (EMAIL + PASSWORD / EMAIL OTP, AUTO TENANT) --- */
  _loginMode: "password",

  setLoginMode(mode) {
    this._loginMode = mode === "otp" ? "otp" : "password";
    const isOtp = this._loginMode === "otp";
    const tabPwd = document.getElementById("sTabPwd");
    const tabOtp = document.getElementById("sTabOtp");
    const pwdBox = document.getElementById("sPwdBox");
    const otpBox = document.getElementById("sOtpBox");
    const swLink = document.getElementById("sSwitchModeLink");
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
    const pwdEl = document.getElementById("sLoginPassword");
    if (pwdEl && !pwdEl.value) {
      pwdEl.focus();
      return;
    }
    this.login();
  },

  async _resolveStudentAccountByEmail(rawEmail) {
    const auth = window.YouNexAuth;
    if (!auth) throw new Error("Auth engine load nahi hua. Page reload karein.");
    const email = auth.normalizeEmail(rawEmail);
    if (!auth.isValidEmail(email)) {
      throw new Error("कृपया valid registered Student Email Address दर्ज करें।");
    }
    const matches = await auth.lookupEmailAccounts(email, "student");
    if (!matches.length) {
      throw new Error("Is Email ID par koi active Student account nahi mila. Apne Coaching Office se apna registered email verify karwayein.");
    }
    const chosen = await auth.pickAccountModal(matches, "Student");
    if (!chosen) return null;

    const tid = String(chosen.tenantId).toUpperCase();
    const coach = await this.fetchJson(`${this.SAAS_ROOT}/coachings/${tid}`);
    if (!coach) throw new Error("Coaching institute record nahi mila.");
    if (coach.status === "Suspended") {
      throw new Error("यह Coaching Account अभी अस्थायी रूप से बंद है।");
    }

    let stuKey = chosen.accountId;
    let student = null;
    if (stuKey) {
      student = await this.fetchJson(`${this.TENANT_ROOT}/${tid}/students/${stuKey}`).catch(() => null);
    }
    if (!student || auth.normalizeEmail(student.email) !== email) {
      const allStudents = (await this.fetchJson(`${this.TENANT_ROOT}/${tid}/students`).catch(() => null)) || {};
      const entry = Object.entries(allStudents).find(([, s]) => s && auth.normalizeEmail(s.email) === email);
      if (entry) {
        stuKey = entry[0];
        student = entry[1];
      }
    }
    if (!student) throw new Error("Is coaching me aapka Student record nahi mila.");
    if (student.status === "Archived" || student.status === "Inactive" || student.appAccess === "Disabled") {
      throw new Error("आपका Student App Access अभी बंद/Inactive है। Coaching Office से संपर्क करें।");
    }

    return {
      tid,
      coach,
      student,
      email,
      passwordHash: String(student.passwordHash || ""),
      accountLabel: `${student.name || "Student"} (Roll ${student.admNo || "—"} · ${coach.name || tid})`,
      instituteName: coach.name || tid,
      savePasswordHash: async (pwdHash) => {
        await this.db.ref(`${this.TENANT_ROOT}/${tid}/students/${stuKey}/passwordHash`).set(String(pwdHash));
      }
    };
  },

  async login() {
    const email = (document.getElementById("sLoginEmail")?.value || "").trim().toLowerCase();
    const pwdInput = document.getElementById("sLoginPassword")?.value || "";
    const btn = document.getElementById("sSignInBtn");

    if (!email || !pwdInput) {
      return this.showAuthMsg("कृपया Registered Student Email और Password दोनों दर्ज करें।", true);
    }

    if (btn) { btn.disabled = true; btn.textContent = "Verifying..."; }
    this.showAuthMsg("छात्र प्रोफ़ाइल वेरिफाई हो रहा है...", false);
    if (window.YouNexLoader) window.YouNexLoader.startTask("Finding Your Classroom...", { initialPct: 16 });

    try {
      const acc = await this._resolveStudentAccountByEmail(email);
      if (!acc) {
        document.getElementById("authError").style.display = "none";
        if (window.YouNexLoader) window.YouNexLoader.endTask();
        return;
      }

      if (!acc.passwordHash) {
        if (window.YouNexLoader) window.YouNexLoader.failTask();
        return this.showAuthMsg("Aapke Student account par abhi Password set nahi hai. Pehli baar 'Email OTP' tab se login karein ya 'Forgot / Set Password via OTP' par click karein.", true);
      }

      if (window.YouNexLoader) window.YouNexLoader.updateTask(46, "Checking Student Password...");
      const pwdOk = await window.YouNexAuth.verifyPassword(pwdInput, acc.passwordHash);
      if (!pwdOk) {
        if (window.YouNexLoader) window.YouNexLoader.failTask();
        return this.showAuthMsg("Galat Password. Sahi password dalein ya 'Forgot / Set Password via OTP' par click karein.", true);
      }

      // Optional Email OTP 2FA when enabled in Super Admin Settings
      if (window.YouNexOtp && await window.YouNexOtp.isFlowEnabled("studentLogin", true) && window.YouNexOtp.isValidEmail(acc.email)) {
        if (window.YouNexLoader) window.YouNexLoader.endTask("Email OTP Required");
        const otpRes = await window.YouNexOtp.openVerifyModal({
          email: acc.email,
          purpose: "Student Login",
          title: "Verify Student Login OTP",
          subtitle: "2-Step Email Security active hai. Registered email par bheja gaya 6-digit OTP enter karein.",
          instituteName: acc.instituteName,
          institute: acc.coach || {}
        });
        if (!otpRes || !otpRes.verified) {
          return this.showAuthMsg("Email OTP verification complete nahi hui.", true);
        }
      }

      if (window.YouNexLoader) window.YouNexLoader.updateTask(74, "Syncing Your Classroom...");
      document.getElementById("authError").style.display = "none";
      this.tenantMeta = acc.coach;
      this.me = { ...this.me, ...acc.student };
      this.session = { tenantId: acc.tid, studentId: acc.student.id };
      this._saveSession(this.session);
      try { localStorage.setItem("younex_last_tenant", acc.tid); } catch (_) {}
      this.boot();
    } catch (e) {
      if (window.YouNexLoader) window.YouNexLoader.failTask();
      this.showAuthMsg(e.message || "Login failed.", true);
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = `<span class="material-icons-round">login</span> Login to My Classroom`; }
    }
  },

  async loginWithEmailOtp() {
    const email = (document.getElementById("sLoginEmail")?.value || "").trim().toLowerCase();
    const btn = document.getElementById("sOtpBtn");
    if (!email) {
      return this.showAuthMsg("Email OTP Login ke liye apna Registered Student Email dalein.", true);
    }
    if (!window.YouNexOtp || !(await window.YouNexOtp.isConfigured(true))) {
      return this.showAuthMsg("Email OTP abhi configure nahi hai. Super Admin -> Settings -> Free Email OTP me Google Apps Script URL save aur Enable karein.", true);
    }
    if (btn) { btn.disabled = true; btn.textContent = "Checking Email..."; }
    try {
      const acc = await this._resolveStudentAccountByEmail(email);
      if (!acc) return;
      const otpRes = await window.YouNexOtp.openVerifyModal({
        email: acc.email,
        purpose: "Student Login",
        title: "Student Email OTP Login",
        subtitle: "Registered email par bheja gaya 6-digit OTP verify karke classroom me login karein.",
        instituteName: acc.instituteName,
        institute: acc.coach || {}
      });
      if (!otpRes || !otpRes.verified) return;

      if (!acc.passwordHash && window.YouNexAuth && typeof window.YouNexAuth.promptOptionalPasswordSetup === "function") {
        await window.YouNexAuth.promptOptionalPasswordSetup({
          onSave: async (pwdHash) => await acc.savePasswordHash(pwdHash)
        });
      }

      document.getElementById("authError").style.display = "none";
      this.tenantMeta = acc.coach;
      this.me = { ...this.me, ...acc.student };
      this.session = { tenantId: acc.tid, studentId: acc.student.id };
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
      const twoFaOn = await window.YouNexOtp.isFlowEnabled("studentLogin", true);
      const note = document.getElementById("s2faNote");
      if (note) note.style.display = twoFaOn ? "block" : "none";
    } catch (_) {}
  },

  async openForgotPassword() {
    if (!window.YouNexOtp) return;
    await window.YouNexOtp.openResetPasswordModal({
      title: "Reset / Set Student Password",
      defaultEmail: document.getElementById("sLoginEmail")?.value || "",
      resolveAccount: async (email) => await this._resolveStudentAccountByEmail(email)
    });
  },

  async openForgotPin() {
    return await this.openForgotPassword();
  },

  _saveSession(sess) {
    try { sessionStorage.setItem("edusaas_stu_mod", JSON.stringify(sess)); } catch (_) {}
    try { if (!sess.isDemo) localStorage.setItem("younex_student_session_v1", JSON.stringify(sess)); } catch (_) {}
  },

  logout() {
    const wasDemo = Boolean(this.session && this.session.isDemo);
    this.detachListeners();
    try { sessionStorage.removeItem("edusaas_stu_mod"); } catch (_) {}
    try { localStorage.removeItem("younex_student_session_v1"); } catch (_) {}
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

  toggleDrawer(open) {
    document.getElementById("sidebar").classList.toggle("open", open);
    document.getElementById("overlay").classList.toggle("open", open);
  },

  switchTab(tabId) {
    this.activeTab = tabId;
    document.querySelectorAll(".nav-item").forEach(el => el.classList.toggle("active", el.dataset.tab === tabId));
    document.querySelectorAll(".bnav-item").forEach(el => el.classList.toggle("active", el.dataset.btab === tabId));
    document.querySelectorAll(".section").forEach(sec => sec.classList.toggle("active", sec.id === "sec-" + tabId));
    const mod = this._modules.find(m => m.id === tabId);
    if (mod) document.getElementById("topTitle").textContent = this.t(mod.titleHi || mod.title, mod.title);
    this.toggleDrawer(false);
    this.renderAll();
  },

  /* Sanitize FullExams so answer keys & question papers stay hidden until Admin publishes result */
  _sanitizeFullExams(rawMap) {
    const clean = {};
    Object.entries(rawMap || {}).forEach(([id, ex]) => {
      if (!ex) return;
      const isPub = ex.resultPublished === true;
      clean[id] = {
        id: ex.id || id,
        name: ex.name || ex.title || "Exam",
        title: ex.title || ex.name || "Exam",
        batch: ex.batch || "",
        subject: ex.subject || "",
        date: ex.date || "",
        durationMin: ex.durationMin || 60,
        totalMarks: ex.totalMarks || 100,
        passMarks: ex.passMarks || 33,
        negativeMark: ex.negativeMark || 0,
        qCount: ex.qCount || 100,
        resultPublished: isPub,
        publishedAt: ex.publishedAt || "",
        seatingPlan: ex.seatingPlan || {},
        examCenter: ex.examCenter || "",
        examTime: ex.examTime || "",
        answerKeys: isPub ? (ex.answerKeys || {}) : {},
        sets: isPub ? (ex.sets || {}) : {}
      };
    });
    return clean;
  },

  /* Strip correct answer keys from CBT tests until submitted AND resultPublished === true */
  _sanitizeMcqTests(rawMap) {
    const clean = {};
    Object.entries(rawMap || {}).forEach(([id, t]) => {
      if (!t) return;
      const myAtt = ((this.data.examAttempts || {})[id] || {})[this.session.studentId];
      const submitted = Boolean(myAtt && myAtt.submittedAt);
      const canSeeKeys = submitted && t.resultPublished === true;
      const rawQs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
      clean[id] = {
        ...t,
        questions: canSeeKeys
          ? rawQs
          : window.YouNexDB.sanitizeQuestionsForAttempt(rawQs),
        _questionCount: rawQs.length
      };
    });
    return clean;
  },

  boot() {
    this.detachListeners();
    document.getElementById("authScreen").style.display = "none";
    document.getElementById("appShell").style.display = "flex";
    if (localStorage.getItem("edusaas_stu_dark") === "1") {
      document.body.classList.add("dark-theme");
    }

    const host = document.getElementById("dynamicSectionsHost");
    host.innerHTML = this._modules.map(m => `<section class="section ${m.id === this.activeTab ? 'active' : ''}" id="sec-${m.id}"></section>`).join("");
    this.renderAll();

    const tid = this.session.tenantId;
    const sid = this.session.studentId;
    const base = `${this.TENANT_ROOT}/${tid}`;

    this._watch(`${this.SAAS_ROOT}/coachings/${tid}`, val => {
      if (val) this.tenantMeta = val;
      this.scheduleRender();
    });
    this._watch(`${this.SAAS_ROOT}/plans`, val => {
      this.saasPlans = val || {};
      this.scheduleRender();
    });

    let profileReady = false;
    // SCOPED STUDENT-ONLY SUBSCRIPTIONS (never downloads staff PINs, expenses, salaries, or other students' private records)
    this._watch(`${base}/students/${sid}`, val => {
      if (val) {
        if (val.status === "Archived" || val.status === "Inactive" || val.appAccess === "Disabled") {
          if (window.YouNexLoader) window.YouNexLoader.failTask();
          this.toast("Aapka Student App Access band kar diya gaya hai.", "error");
          setTimeout(() => this.logout(), 1200);
          return;
        }
        this.me = { ...this.me, ...val };
        this.scheduleRender();
      }
      if (!profileReady) {
        profileReady = true;
        if (window.YouNexLoader) window.YouNexLoader.endTask("Classroom Ready");
      }
    });

    const studentSafeNodes = [
      "courses", "batches", "timetable", "attendance", "attendanceRequests",
      "materials", "homework", "homeworkSubmissions", "exams", "examAttempts",
      "examMonitoring", "results", "doubts", "liveClasses", "recordedLectures", "notifications",
      "feePayments", "learningProgress", "bookmarks", "wrongQuestions", "studyPlans"
    ];

    studentSafeNodes.forEach(node => {
      this._watch(`${base}/${node}`, val => {
        if (node === "feePayments") {
          // Keep only logged-in student's own receipts in memory
          const mine = {};
          Object.entries(val || {}).forEach(([k, p]) => {
            if (p && (p.studentId === sid || String(p.rollNo) === String(this.me.admNo))) mine[k] = p;
          });
          this.data.feePayments = mine;
        } else {
          this.data[node] = val || {};
        }
        if (node === "examAttempts" && this._rawMcqCache) {
          this.data.mcqTests = this._sanitizeMcqTests(this._rawMcqCache);
        }
        this.scheduleRender();
      });
    });

    this._watch(`${base}/fullExams`, val => {
      this.data.fullExams = this._sanitizeFullExams(val || {});
      this.scheduleRender();
    });

    this._watch(`${base}/mcqTests`, val => {
      this._rawMcqCache = val || {};
      this.data.mcqTests = this._sanitizeMcqTests(this._rawMcqCache);
      // Notify active CBT exam engine of live status/pause/end/time-extension updates
      if (window.StuExamMod && typeof window.StuExamMod.onLiveTestUpdate === "function") {
        window.StuExamMod.onLiveTestUpdate(this.data.mcqTests);
      }
      this.scheduleRender();
    });
  },

  _isEditingActiveSection() {
    const activeSec = document.getElementById("sec-" + this.activeTab);
    const ae = document.activeElement;
    if (!activeSec || !ae || !activeSec.contains(ae)) return false;
    const tag = (ae.tagName || "").toUpperCase();
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || ae.isContentEditable;
  },

  scheduleRender() {
    clearTimeout(this._renderTimer);
    this._renderTimer = setTimeout(() => {
      // Never interrupt an active YouTube player iframe or active typing focus on background sync
      if (this._isEditingActiveSection()) {
        this._deferredRender = true;
        const ae = document.activeElement;
        if (ae && !ae.dataset.ynBlurFlush) {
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
    document.getElementById("brandStuMeta").textContent = `${this.me.name} • ${this.me.admNo}`;
    document.getElementById("sidebarBatchBadge").textContent = this.me.batch || "Student";
    if (this.tenantMeta.logoUrl) {
      document.getElementById("brandLogoBox").innerHTML = `<img src="${this.esc(this.tenantMeta.logoUrl)}" alt="${this.esc(this.tenantMeta.name || "Logo")}" />`;
    }

    const due = this.getMyDueFee();
    const lockBanner = document.getElementById("feeLockBanner");
    if (this.isFeeLocked()) {
      lockBanner.style.display = "flex";
      lockBanner.innerHTML = `<div><b>Fee Due Restriction:</b> आपकी ₹${due} कोर्स फीस बकाया होने के कारण Paid Notes और Online Tests अस्थायी रूप से लॉक हैं।</div>
        <button class="btn btn-primary btn-sm" onclick="StudentApp.switchTab('fees')">View Fee Details</button>`;
    } else {
      lockBanner.style.display = "none";
    }

    document.getElementById("dynamicSidebarNav").innerHTML = this._modules.map(m => `
      <div class="nav-item ${m.id === this.activeTab ? 'active' : ''}" data-tab="${m.id}" onclick="StudentApp.switchTab('${m.id}')">
        <span class="material-icons-round">${m.icon}</span>
        <span>${this.esc(this.t(m.titleHi || m.title, m.title))}</span>
      </div>
    `).join("");

    const bottomIds = ["home", "study", "exams", "results"];
    const drawerTabs = this._modules.map(m => m.id).filter(id => !bottomIds.includes(id));
    const moreActive = drawerTabs.includes(this.activeTab);
    document.getElementById("dynamicBottomNav").innerHTML = bottomIds.map(bid => {
      const m = this._modules.find(x => x.id === bid) || { id: bid, title: bid, icon: "circle" };
      return `<div class="bnav-item ${m.id === this.activeTab ? 'active' : ''}" data-btab="${m.id}" onclick="StudentApp.switchTab('${m.id}')">
        <span class="material-icons-round">${m.icon}</span><span>${this.esc(this.t(m.shortHi || m.shortTitle || m.title, m.shortTitle || m.title))}</span>
      </div>`;
    }).join("") + `<div class="bnav-item ${moreActive ? 'active' : ''}" onclick="StudentApp.toggleDrawer(true)"><span class="material-icons-round">menu</span><span>${this.esc(this.t("मेनू", "More"))}</span></div>`;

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
window.app = window.StudentApp;

window.addEventListener("DOMContentLoaded", () => {
  if (window.YouNexDemo && window.YouNexDemo.isDemoRequested()) {
    StudentApp.db = window.YouNexDemo.createMockDB();
    StudentApp.session = { ...window.YouNexDemo.studentSession };
    StudentApp.boot();
    window.YouNexDemo.mountDemoBanner("Student App — SSC CBT");
    return;
  }

  if (window.YouNexDB && typeof window.YouNexDB.applyWhiteLabelBranding === "function") {
    window.YouNexDB.applyWhiteLabelBranding({
      portalSuffix: "Student App",
      titleSelector: ".yn-auth-h1"
    });
  }
  StudentApp.initAuthOtpState();
  const saved = sessionStorage.getItem("edusaas_stu_mod") || localStorage.getItem("younex_student_session_v1");
  if (saved) {
    try {
      StudentApp.session = JSON.parse(saved);
      if (StudentApp.session && StudentApp.session.tenantId && StudentApp.session.studentId) {
        StudentApp.boot();
      }
    } catch (_) {}
  }
});
