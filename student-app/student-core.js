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
    liveClasses: {}, notifications: {}, feePayments: {},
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
    const courses = Object.values(this.data.courses || {});
    const matched = courses.find(c => c.name === this.me.course);
    if (matched && matched.subjects) {
      return matched.subjects.split(",").map(x => x.trim()).filter(Boolean);
    }
    return ["Hindi", "English", "Mathematics", "Science", "Social Science / GK"];
  },

  getMyAttendanceStats() {
    let total = 0, present = 0, absent = 0, late = 0, leave = 0;
    const history = [];
    Object.entries(this.data.attendance || {}).forEach(([dt, batchesObj]) => {
      Object.entries(batchesObj || {}).forEach(([batchName, stuMap]) => {
        if (stuMap && stuMap[this.me.id]) {
          const st = stuMap[this.me.id];
          total++;
          if (st === "Present") present++;
          else if (st === "Absent") absent++;
          else if (st === "Late") { late++; present++; }
          else if (st === "Leave") leave++;
          history.push({ date: dt, batch: batchName, status: st });
        }
      });
    });
    history.sort((a, b) => b.date.localeCompare(a.date));
    const pct = total ? Math.round((present / total) * 100) : 100;
    return { total, present, absent, late, leave, pct, history };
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

  toast(msg) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.style.display = "block";
    clearTimeout(this._tt);
    this._tt = setTimeout(() => { t.style.display = "none"; }, 3000);
  },

  modal(title, bodyHtml, maxWidth = "580px") {
    document.getElementById("uModalTitle").textContent = title;
    document.getElementById("uModalBody").innerHTML = bodyHtml;
    document.getElementById("universalModalBox").style.maxWidth = maxWidth;
    document.getElementById("universalModal").classList.add("open");
  },

  closeModal() {
    document.getElementById("universalModal").classList.remove("open");
  },

  printA4(html) {
    const isWL = window.YouNexDB && window.YouNexDB.isWhiteLabelTenant(this.tenantMeta);
    const footer = isWL ? "" : `<div style="margin-top:14px;padding-top:8px;border-top:1px dashed #cbd5e1;display:flex;justify-content:space-between;align-items:center;font-size:10px;color:#64748b;font-family:'DM Sans',sans-serif;"><span>${this.esc(this.tenantMeta.name || "Institute")} · Student Document</span><span>Powered by <b style="color:#0f172a;">You Nex</b> · sarkarisetu.site</span></div>`;
    const hasFooter = /Powered by\s*(<[^>]+>)?\s*You Nex/i.test(String(html || ""));
    document.getElementById("printArea").innerHTML = footer && !hasFooter ? (String(html || "") + footer) : html;
    setTimeout(() => window.print(), 250);
  },

  compressImage(file, maxDim = 850, targetKB = 55) {
    return window.YouNexDB.compressImage(file, maxDim, targetKB);
  },

  async uploadFile(file, compress = true) {
    return await window.YouNexDB.uploadFile(file, { compress, maxDim: 850, targetKB: 55 });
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

  /* --- STUDENT AUTHENTICATION (MANDATORY PIN VERIFICATION) --- */
  async login() {
    const tid = (document.getElementById("sLoginTenant")?.value || "").trim().toUpperCase();
    const ident = (document.getElementById("sLoginIdentity")?.value || "").trim();
    const pinInput = (document.getElementById("sLoginPin")?.value || "").trim();
    const btn = document.getElementById("sSignInBtn");

    if (!tid || !ident || !pinInput) {
      return this.showAuthMsg("कृपया Tenant ID, Roll No/Mobile और Security PIN तीनों दर्ज करें।", true);
    }

    if (btn) { btn.disabled = true; btn.textContent = "Verifying..."; }
    this.showAuthMsg("छात्र प्रोफ़ाइल और Security PIN वेरिफाई हो रहा है...", false);
    if (window.YouNexLoader) window.YouNexLoader.startTask("Verifying Student Profile...", { initialPct: 16 });

    try {
      const coach = await this.fetchJson(`${this.SAAS_ROOT}/coachings/${tid}`);
      if (!coach) {
        if (window.YouNexLoader) window.YouNexLoader.failTask();
        return this.showAuthMsg(`Tenant ID "${tid}" नहीं मिला। सही Coaching ID डालें।`, true);
      }
      if (coach.status === "Suspended") {
        if (window.YouNexLoader) window.YouNexLoader.failTask();
        return this.showAuthMsg("यह Coaching Account अभी अस्थायी रूप से बंद है।", true);
      }

      if (window.YouNexLoader) window.YouNexLoader.updateTask(46, "Checking Student Roll No & PIN...");
      const students = (await this.fetchJson(`${this.TENANT_ROOT}/${tid}/students`)) || {};
      const cleanIdent = ident.toLowerCase();
      const digitsIdent = cleanIdent.replace(/\D/g, "").slice(-10);

      const found = Object.values(students).find(s => {
        const rollMatch = String(s.admNo || "").trim().toLowerCase() === cleanIdent;
        const mobDigits = String(s.mobile || "").replace(/\D/g, "").slice(-10);
        const mobMatch = digitsIdent.length >= 8 && mobDigits === digitsIdent;
        const emailMatch = s.email && String(s.email).trim().toLowerCase() === cleanIdent;
        return rollMatch || mobMatch || emailMatch;
      });

      if (!found) {
        if (window.YouNexLoader) window.YouNexLoader.failTask();
        return this.showAuthMsg(`"${ident}" इस कोचिंग (${tid}) में रजिस्टर्ड नहीं है। Coaching Admin से Roll No पूछें।`, true);
      }
      if (found.status === "Archived" || found.status === "Inactive" || found.appAccess === "Disabled") {
        if (window.YouNexLoader) window.YouNexLoader.failTask();
        return this.showAuthMsg("आपका Student App Access अभी बंद/Inactive है। Coaching Office से संपर्क करें।", true);
      }

      const pinCheck = window.YouNexDB.verifyPin(pinInput, found.loginPin || found.pin, found.mobile || found.parentMobile, found.admNo);
      if (!pinCheck.ok) {
        if (window.YouNexLoader) window.YouNexLoader.failTask();
        return this.showAuthMsg(
          pinCheck.isCustom
            ? "Security PIN गलत है। कृपया सही Student PIN दर्ज करें।"
            : "Security PIN गलत है। Default PIN आपके रजिस्टर्ड मोबाइल नंबर के आखिरी 4 अंक (last 4 digits) हैं।",
          true
        );
      }

      // Optional Email OTP 2FA when enabled in Super Admin Settings
      const accountEmail = String(found.email || "").trim().toLowerCase();
      if (window.YouNexOtp && await window.YouNexOtp.isFlowEnabled("studentLogin") && window.YouNexOtp.isValidEmail(accountEmail)) {
        if (window.YouNexLoader) window.YouNexLoader.endTask("Email OTP Required");
        const otpRes = await window.YouNexOtp.openVerifyModal({
          email: accountEmail,
          purpose: "Student Login",
          title: "Verify Student Login OTP",
          subtitle: "2-Step Email Security active hai. Registered email par bheja gaya 6-digit OTP enter karein.",
          instituteName: coach.name || tid
        });
        if (!otpRes || !otpRes.verified) {
          return this.showAuthMsg("Email OTP verification complete nahi hui.", true);
        }
      }

      if (window.YouNexLoader) window.YouNexLoader.updateTask(74, "Syncing Your Classroom...");
      document.getElementById("authError").style.display = "none";
      this.tenantMeta = coach;
      this.me = { ...this.me, ...found };
      this.session = { tenantId: tid, studentId: found.id };
      sessionStorage.setItem("edusaas_stu_mod", JSON.stringify(this.session));
      try { localStorage.setItem("younex_last_tenant", tid); } catch (_) {}
      this.boot();
    } catch (e) {
      if (window.YouNexLoader) window.YouNexLoader.failTask();
      this.showAuthMsg("Login Error: " + e.message, true);
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = `<span class="material-icons-round">login</span> Login to My Classroom`; }
    }
  },

  async _resolveStudentAccount(tid, ident) {
    const coach = await this.fetchJson(`${this.SAAS_ROOT}/coachings/${tid}`);
    if (!coach) throw new Error(`Tenant ID "${tid}" नहीं मिला। सही Coaching ID डालें।`);
    if (coach.status === "Suspended") throw new Error("यह Coaching Account अभी अस्थायी रूप से बंद है।");

    const students = (await this.fetchJson(`${this.TENANT_ROOT}/${tid}/students`)) || {};
    const cleanIdent = String(ident || "").trim().toLowerCase();
    const digitsIdent = cleanIdent.replace(/\D/g, "").slice(-10);

    const entry = Object.entries(students).find(([, s]) => {
      if (!s) return false;
      const rollMatch = String(s.admNo || "").trim().toLowerCase() === cleanIdent;
      const mobDigits = String(s.mobile || "").replace(/\D/g, "").slice(-10);
      const mobMatch = digitsIdent.length >= 8 && mobDigits === digitsIdent;
      const emailMatch = s.email && String(s.email).trim().toLowerCase() === cleanIdent;
      return rollMatch || mobMatch || emailMatch;
    });

    if (!entry) throw new Error(`"${ident}" इस कोचिंग (${tid}) में रजिस्टर्ड नहीं है।`);
    const [key, s] = entry;
    if (s.status === "Archived" || s.status === "Inactive" || s.appAccess === "Disabled") {
      throw new Error("आपका Student App Access अभी बंद/Inactive है। Coaching Office से संपर्क करें।");
    }
    return {
      coach,
      student: s,
      email: String(s.email || "").trim().toLowerCase(),
      accountLabel: `${s.name || "Student"} (Roll ${s.admNo || "—"})`,
      instituteName: coach.name || tid,
      savePin: async (newPin) => {
        await this.db.ref(`${this.TENANT_ROOT}/${tid}/students/${key}/loginPin`).set(String(newPin));
      }
    };
  },

  async loginWithEmailOtp() {
    const tid = (document.getElementById("sLoginTenant")?.value || "").trim().toUpperCase();
    const ident = (document.getElementById("sLoginIdentity")?.value || "").trim();
    if (!tid || !ident) {
      return this.showAuthMsg("Email OTP Login ke liye Tenant ID aur Roll No / Mobile / Email dalein.", true);
    }
    if (!window.YouNexOtp || !(await window.YouNexOtp.isConfigured(true))) {
      return this.showAuthMsg("Email OTP abhi configure nahi hai. Super Admin -> Settings -> Free Email OTP me Google Apps Script URL save aur Enable karein.", true);
    }
    try {
      const acc = await this._resolveStudentAccount(tid, ident);
      if (!window.YouNexOtp.isValidEmail(acc.email)) {
        return this.showAuthMsg("Aapke Student profile me Email registered nahi hai. Coaching Admin se apna email add karwayein.", true);
      }
      const otpRes = await window.YouNexOtp.openVerifyModal({
        email: acc.email,
        purpose: "Student Login",
        title: "Student Email OTP Login",
        subtitle: "Registered email par bheja gaya 6-digit OTP verify karke classroom me login karein.",
        instituteName: acc.instituteName
      });
      if (!otpRes || !otpRes.verified) return;
      document.getElementById("authError").style.display = "none";
      this.tenantMeta = acc.coach;
      this.me = { ...this.me, ...acc.student };
      this.session = { tenantId: tid, studentId: acc.student.id };
      sessionStorage.setItem("edusaas_stu_mod", JSON.stringify(this.session));
      try { localStorage.setItem("younex_last_tenant", tid); } catch (_) {}
      this.boot();
    } catch (e) {
      this.showAuthMsg(e.message || "Email OTP Login failed.", true);
    }
  },

  async openForgotPin() {
    if (!window.YouNexOtp) return;
    await window.YouNexOtp.openForgotPinModal({
      title: "Reset Student Security PIN",
      defaultTenantId: document.getElementById("sLoginTenant")?.value || "",
      defaultIdentity: document.getElementById("sLoginIdentity")?.value || "",
      identityLabel: "Roll No, Registered Mobile, or Email *",
      identityPlaceholder: "e.g., 1, 98XXXXXXXX, or student@gmail.com",
      resolveAccount: async (tid, ident) => await this._resolveStudentAccount(tid, ident)
    });
  },

  logout() {
    const wasDemo = Boolean(this.session && this.session.isDemo);
    this.detachListeners();
    sessionStorage.removeItem("edusaas_stu_mod");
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
      this.renderAll();
    });
    this._watch(`${this.SAAS_ROOT}/plans`, val => {
      this.saasPlans = val || {};
      this.renderAll();
    });

    let profileReady = false;
    // SCOPED STUDENT-ONLY SUBSCRIPTIONS (never downloads staff PINs, expenses, salaries, or other students' private records)
    this._watch(`${base}/students/${sid}`, val => {
      if (val) {
        if (val.status === "Archived" || val.status === "Inactive" || val.appAccess === "Disabled") {
          if (window.YouNexLoader) window.YouNexLoader.failTask();
          this.toast("Aapka Student App Access band kar diya gaya hai.");
          setTimeout(() => this.logout(), 1200);
          return;
        }
        this.me = { ...this.me, ...val };
        this.renderAll();
      }
      if (!profileReady) {
        profileReady = true;
        if (window.YouNexLoader) window.YouNexLoader.endTask("Classroom Ready");
      }
    });

    const studentSafeNodes = [
      "courses", "batches", "timetable", "attendance", "attendanceRequests",
      "materials", "homework", "homeworkSubmissions", "exams", "examAttempts",
      "examMonitoring", "results", "doubts", "liveClasses", "notifications",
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
        this.renderAll();
      });
    });

    this._watch(`${base}/fullExams`, val => {
      this.data.fullExams = this._sanitizeFullExams(val || {});
      this.renderAll();
    });

    this._watch(`${base}/mcqTests`, val => {
      this._rawMcqCache = val || {};
      this.data.mcqTests = this._sanitizeMcqTests(this._rawMcqCache);
      // Notify active CBT exam engine of live status/pause/end/time-extension updates
      if (window.StuExamMod && typeof window.StuExamMod.onLiveTestUpdate === "function") {
        window.StuExamMod.onLiveTestUpdate(this.data.mcqTests);
      }
      this.renderAll();
    });
  },

  renderAll() {
    document.getElementById("brandInstName").textContent = this.tenantMeta.name || "Coaching Institute";
    document.getElementById("brandStuMeta").textContent = `${this.me.name} • ${this.me.admNo}`;
    document.getElementById("sidebarBatchBadge").textContent = this.me.batch || "Student";
    if (this.tenantMeta.logoUrl) {
      document.getElementById("brandLogoBox").innerHTML = `<img src="${this.esc(this.tenantMeta.logoUrl)}" />`;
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

    const bottomIds = ["home", "study", "exams", "results", "profile"];
    document.getElementById("dynamicBottomNav").innerHTML = bottomIds.map(bid => {
      const m = this._modules.find(x => x.id === bid) || { id: bid, title: bid, icon: "circle" };
      return `<div class="bnav-item ${m.id === this.activeTab ? 'active' : ''}" data-btab="${m.id}" onclick="StudentApp.switchTab('${m.id}')">
        <span class="material-icons-round">${m.icon}</span><span>${this.esc(this.t(m.shortHi || m.shortTitle || m.title, m.shortTitle || m.title))}</span>
      </div>`;
    }).join("");

    this._modules.forEach(m => {
      const el = document.getElementById("sec-" + m.id);
      if (el && typeof m.render === "function") m.render(el, this);
    });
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

  const inp = document.getElementById("sLoginTenant");
  if (inp && !inp.value) {
    const q = new URLSearchParams(location.search).get("t");
    let remembered = "";
    try { remembered = localStorage.getItem("younex_last_tenant") || ""; } catch (_) {}
    const prefill = (q || remembered).trim().toUpperCase();
    if (prefill) inp.value = prefill;
  }
  if (window.YouNexDB && typeof window.YouNexDB.applyWhiteLabelBranding === "function") {
    window.YouNexDB.applyWhiteLabelBranding({
      tenantInputId: "sLoginTenant",
      portalSuffix: "Student App",
      titleSelector: ".yn-auth-h1"
    });
  }
  const saved = sessionStorage.getItem("edusaas_stu_mod");
  if (saved) {
    StudentApp.session = JSON.parse(saved);
    StudentApp.boot();
  }
});
