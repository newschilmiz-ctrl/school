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
    liveClasses: {}, lessonPlans: {}, teacherLeaves: {}, teacherAttendance: {},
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
    const footer = isWL ? "" : `<div style="margin-top:14px;padding-top:8px;border-top:1px dashed #cbd5e1;display:flex;justify-content:space-between;align-items:center;font-size:10px;color:#64748b;font-family:'DM Sans',sans-serif;"><span>${this.esc(this.tenantMeta.name || "Institute")} · Faculty Document</span><span>Powered by <b style="color:#0f172a;">You Nex</b> · sarkarisetu.site</span></div>`;
    const hasFooter = /Powered by\s*(<[^>]+>)?\s*You Nex/i.test(String(html || ""));
    document.getElementById("printArea").innerHTML = footer && !hasFooter ? (String(html || "") + footer) : html;
    setTimeout(() => window.print(), 250);
  },

  compressImage(file, maxDim = 800, targetKB = 50) {
    return window.YouNexDB.compressImage(file, maxDim, targetKB);
  },

  async uploadFile(file, compress = true) {
    return await window.YouNexDB.uploadFile(file, { compress, maxDim: 800, targetKB: 50 });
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

  /* --- SECURE FACULTY AUTHENTICATION (MANDATORY PIN VERIFICATION) --- */
  async login() {
    const tid = (document.getElementById("tLoginTenant")?.value || "").trim().toUpperCase();
    const ident = (document.getElementById("tLoginIdentity")?.value || "").trim();
    const pinInput = (document.getElementById("tLoginPin")?.value || "").trim();
    const btn = document.getElementById("tSignInBtn");

    if (!tid || !ident || !pinInput) {
      return this.showAuthMsg("कृपया Tenant ID, Mobile/Email और Faculty Security PIN तीनों भरें।", true);
    }

    if (btn) { btn.disabled = true; btn.textContent = "Verifying..."; }
    this.showAuthMsg("Faculty प्रोफ़ाइल और Security PIN वेरिफाई हो रहा है...", false);
    if (window.YouNexLoader) window.YouNexLoader.startTask("Verifying Faculty Profile...", { initialPct: 16 });

    try {
      const coach = await this.fetchJson(`${this.SAAS_ROOT}/coachings/${tid}`);
      if (!coach) {
        if (window.YouNexLoader) window.YouNexLoader.failTask();
        return this.showAuthMsg(`Tenant ID "${tid}" नहीं मिला। सही Tenant ID डालें।`, true);
      }

      if (window.YouNexLoader) window.YouNexLoader.updateTask(46, "Checking Faculty PIN...");
      const teachers = (await this.fetchJson(`${this.TENANT_ROOT}/${tid}/teachers`)) || {};
      let found = Object.values(teachers).find(t => this.matchIdentity(t.mobile, t.email, ident));
      let isOwnerFallback = false;

      if (!found && this.matchIdentity(coach.mobile, coach.email, ident)) {
        isOwnerFallback = true;
        const tSettings = (await this.fetchJson(`${this.TENANT_ROOT}/${tid}/settings`)) || {};
        const pinCheck = window.YouNexDB.verifyPin(pinInput, tSettings.ownerPin, coach.mobile);
        if (!pinCheck.ok) {
          if (window.YouNexLoader) window.YouNexLoader.failTask();
          return this.showAuthMsg(
            pinCheck.isCustom
              ? "Owner Security PIN गलत है।"
              : "Owner Security PIN गलत है। Default PIN आपके रजिस्टर्ड मोबाइल नंबर के आखिरी 4 अंक हैं।",
            true
          );
        }
        found = {
          id: "TEA_OWNER",
          name: coach.owner || "Director",
          mobile: String(coach.mobile || ""),
          email: String(coach.email || ""),
          subjectsList: ["All Subjects"],
          subjects: "All Subjects",
          assignedBatches: [],
          status: "Active"
        };
        await this.db.ref(`${this.TENANT_ROOT}/${tid}/teachers/TEA_OWNER`).set(found);
      }

      if (!found) {
        if (window.YouNexLoader) window.YouNexLoader.failTask();
        return this.showAuthMsg(`"${ident}" इस कोचिंग (${tid}) के Teachers या Owner में रजिस्टर्ड नहीं है।`, true);
      }

      if (found.status === "Inactive") {
        if (window.YouNexLoader) window.YouNexLoader.failTask();
        return this.showAuthMsg("आपका Teacher Account Inactive है। Coaching Admin से Active करवाएं।", true);
      }

      if (!isOwnerFallback) {
        const pinCheck = window.YouNexDB.verifyPin(pinInput, found.loginPin || found.pin, found.mobile);
        if (!pinCheck.ok) {
          if (window.YouNexLoader) window.YouNexLoader.failTask();
          return this.showAuthMsg(
            pinCheck.isCustom
              ? "Faculty Security PIN गलत है। सही PIN डालें।"
              : "Faculty Security PIN गलत है। Default PIN आपके रजिस्टर्ड मोबाइल नंबर के आखिरी 4 अंक हैं।",
            true
          );
        }
      }

      // Optional Email OTP 2FA when enabled in Super Admin Settings
      const accountEmail = String(found.email || (isOwnerFallback ? coach.email : "") || "").trim().toLowerCase();
      if (window.YouNexOtp && await window.YouNexOtp.isFlowEnabled("teacherLogin") && window.YouNexOtp.isValidEmail(accountEmail)) {
        if (window.YouNexLoader) window.YouNexLoader.endTask("Email OTP Required");
        const otpRes = await window.YouNexOtp.openVerifyModal({
          email: accountEmail,
          purpose: "Teacher Login",
          title: "Verify Faculty Login OTP",
          subtitle: "2-Step Email Security active hai. Registered email par bheja gaya 6-digit OTP enter karein.",
          instituteName: coach.name || tid
        });
        if (!otpRes || !otpRes.verified) {
          return this.showAuthMsg("Email OTP verification complete nahi hui.", true);
        }
      }

      if (window.YouNexLoader) window.YouNexLoader.updateTask(74, "Syncing Faculty Workspace...");
      document.getElementById("authError").style.display = "none";
      this.tenantMeta = coach;
      this.me = { ...this.me, ...found };
      this.session = { tenantId: tid, teacherId: found.id };
      sessionStorage.setItem("edusaas_tea_mod", JSON.stringify(this.session));
      try { localStorage.setItem("younex_last_tenant", tid); } catch (_) {}
      this.boot();
    } catch (e) {
      if (window.YouNexLoader) window.YouNexLoader.failTask();
      this.showAuthMsg("Login Error: " + e.message, true);
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = `<span class="material-icons-round">login</span> Sign In to Faculty Portal`; }
    }
  },

  async _resolveTeacherAccount(tid, ident) {
    const coach = await this.fetchJson(`${this.SAAS_ROOT}/coachings/${tid}`);
    if (!coach) throw new Error(`Tenant ID "${tid}" नहीं मिला। सही Tenant ID डालें।`);
    const teachers = (await this.fetchJson(`${this.TENANT_ROOT}/${tid}/teachers`)) || {};
    const entry = Object.entries(teachers).find(([, t]) => t && this.matchIdentity(t.mobile, t.email, ident));
    if (entry) {
      const [key, t] = entry;
      if (t.status === "Inactive") throw new Error("आपका Teacher Account Inactive है। Coaching Admin से Active करवाएं।");
      return {
        coach,
        teacher: t,
        email: String(t.email || "").trim().toLowerCase(),
        accountLabel: `${t.name || "Teacher"} (${coach.name || tid})`,
        instituteName: coach.name || tid,
        savePin: async (newPin) => {
          await this.db.ref(`${this.TENANT_ROOT}/${tid}/teachers/${key}/loginPin`).set(String(newPin));
        }
      };
    }
    if (this.matchIdentity(coach.mobile, coach.email, ident)) {
      const ownerObj = {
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
        coach,
        teacher: ownerObj,
        isOwnerFallback: true,
        email: String(coach.email || "").trim().toLowerCase(),
        accountLabel: `${coach.owner || "Director"} (${coach.name || tid})`,
        instituteName: coach.name || tid,
        savePin: async (newPin) => {
          await this.db.ref(`${this.TENANT_ROOT}/${tid}/settings/ownerPin`).set(String(newPin));
        }
      };
    }
    throw new Error(`"${ident}" इस कोचिंग (${tid}) के Teachers या Owner में रजिस्टर्ड नहीं है।`);
  },

  async loginWithEmailOtp() {
    const tid = (document.getElementById("tLoginTenant")?.value || "").trim().toUpperCase();
    const ident = (document.getElementById("tLoginIdentity")?.value || "").trim();
    if (!tid || !ident) {
      return this.showAuthMsg("Email OTP Login ke liye Tenant ID aur Registered Mobile/Email dalein.", true);
    }
    if (!window.YouNexOtp || !(await window.YouNexOtp.isConfigured(true))) {
      return this.showAuthMsg("Email OTP abhi configure nahi hai. Super Admin -> Settings -> Free Email OTP me Google Apps Script URL save aur Enable karein.", true);
    }
    try {
      const acc = await this._resolveTeacherAccount(tid, ident);
      if (!window.YouNexOtp.isValidEmail(acc.email)) {
        return this.showAuthMsg("Aapke Teacher profile me valid Email registered nahi hai. Coaching Admin se email add karwayein.", true);
      }
      const otpRes = await window.YouNexOtp.openVerifyModal({
        email: acc.email,
        purpose: "Teacher Login",
        title: "Faculty Email OTP Login",
        subtitle: "Registered email par bheja gaya 6-digit OTP verify karke login karein.",
        instituteName: acc.instituteName
      });
      if (!otpRes || !otpRes.verified) return;
      if (acc.isOwnerFallback) {
        await this.db.ref(`${this.TENANT_ROOT}/${tid}/teachers/TEA_OWNER`).set(acc.teacher);
      }
      document.getElementById("authError").style.display = "none";
      this.tenantMeta = acc.coach;
      this.me = { ...this.me, ...acc.teacher };
      this.session = { tenantId: tid, teacherId: acc.teacher.id };
      sessionStorage.setItem("edusaas_tea_mod", JSON.stringify(this.session));
      try { localStorage.setItem("younex_last_tenant", tid); } catch (_) {}
      this.boot();
    } catch (e) {
      this.showAuthMsg(e.message || "Email OTP Login failed.", true);
    }
  },

  async openForgotPin() {
    if (!window.YouNexOtp) return;
    await window.YouNexOtp.openForgotPinModal({
      title: "Reset Faculty Security PIN",
      defaultTenantId: document.getElementById("tLoginTenant")?.value || "",
      defaultIdentity: document.getElementById("tLoginIdentity")?.value || "",
      identityLabel: "Registered Faculty Email or Mobile *",
      identityPlaceholder: "Teacher email or mobile",
      resolveAccount: async (tid, ident) => await this._resolveTeacherAccount(tid, ident)
    });
  },

  logout() {
    const wasDemo = Boolean(this.session && this.session.isDemo);
    this.detachListeners();
    sessionStorage.removeItem("edusaas_tea_mod");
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
      this.renderAll();
    });
    this._watch(`${this.SAAS_ROOT}/plans`, val => {
      this.saasPlans = val || {};
      this.renderAll();
    });

    // Scoped faculty subscriptions (excludes ownerPin/settings, expenses, staff PINs, enquiries)
    const facultyNodes = [
      "students", "teachers", "courses", "batches", "timetable",
      "attendance", "attendanceRequests", "materials", "homework",
      "homeworkSubmissions", "questionBanks", "exams", "fullExams", "mcqTests",
      "examAttempts", "examMonitoring", "results", "doubts",
      "liveClasses", "lessonPlans", "teacherLeaves", "teacherAttendance",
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
        this.renderAll();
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

  renderAll() {
    document.getElementById("brandInstName").textContent = this.tenantMeta.name || "Coaching Institute";
    document.getElementById("brandTeaMeta").textContent = `${this.me.name} • ${this.session.tenantId}`;
    if (this.tenantMeta.logoUrl) {
      document.getElementById("brandLogoBox").innerHTML = `<img src="${this.esc(this.tenantMeta.logoUrl)}" />`;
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
window.app = window.TeacherApp;

window.addEventListener("DOMContentLoaded", () => {
  if (window.YouNexDemo && window.YouNexDemo.isDemoRequested()) {
    TeacherApp.db = window.YouNexDemo.createMockDB();
    TeacherApp.session = { ...window.YouNexDemo.teacherSession };
    TeacherApp.boot();
    window.YouNexDemo.mountDemoBanner("Teacher App");
    return;
  }

  const inp = document.getElementById("tLoginTenant");
  if (inp && !inp.value) {
    const q = new URLSearchParams(location.search).get("t");
    let remembered = "";
    try { remembered = localStorage.getItem("younex_last_tenant") || ""; } catch (_) {}
    const prefill = (q || remembered).trim().toUpperCase();
    if (prefill) inp.value = prefill;
  }
  if (window.YouNexDB && typeof window.YouNexDB.applyWhiteLabelBranding === "function") {
    window.YouNexDB.applyWhiteLabelBranding({
      tenantInputId: "tLoginTenant",
      portalSuffix: "Teacher App",
      titleSelector: ".yn-auth-h1"
    });
  }
  const saved = sessionStorage.getItem("edusaas_tea_mod");
  if (saved) {
    TeacherApp.session = JSON.parse(saved);
    TeacherApp.boot();
  }
});
