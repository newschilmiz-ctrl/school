/* =========================================================================
   TEACHER APP MODULAR CORE ENGINE (teacher-core.js) — FAST REST + RTDB AUTH
   ========================================================================= */
const firebaseConfig = {
  apiKey: "AIzaSyBBlcGbah8RGgdLayczXbHpx7bXU-LgsWM",
  authDomain: "coinapp-aba24.firebaseapp.com",
  databaseURL: "https://coinapp-aba24-default-rtdb.firebaseio.com",
  projectId: "coinapp-aba24",
  storageBucket: "coinapp-aba24.firebasestorage.app",
  messagingSenderId: "888352378463",
  appId: "1:888352378463:web:5370580834c4f9023555ea"
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}
const _db = firebase.database();

window.TeacherApp = {
  db: _db,
  DB_URL: "https://coinapp-aba24-default-rtdb.firebaseio.com",
  SAAS_ROOT: "edusaas_v1",
  TENANT_ROOT: "edusaas_tenants",
  CLOUDINARY_CLOUD: "dckmi2k1j",
  CLOUDINARY_PRESET: "rs arts",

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
    homeworkSubmissions: {}, questionBanks: {}, exams: {}, mcqTests: {},
    examAttempts: {}, examMonitoring: {}, results: {}, doubts: {},
    liveClasses: {}, lessonPlans: {}, teacherLeaves: {}, teacherAttendance: {},
    notifications: {}, logs: {}
  },

  _modules: [],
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
    document.getElementById("printArea").innerHTML = html;
    setTimeout(() => window.print(), 250);
  },

  compressImage(file, maxDim = 800, targetKB = 50) {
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

  async uploadFile(file, compress = true) {
    const finalFile = compress && file.type.startsWith("image/") ? await this.compressImage(file) : file;
    const fd = new FormData();
    fd.append("file", finalFile);
    fd.append("upload_preset", this.CLOUDINARY_PRESET);
    const res = await fetch(`https://api.cloudinary.com/v1_1/${this.CLOUDINARY_CLOUD}/auto/upload`, { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok || !data.secure_url) throw new Error(data.error ? data.error.message : "Upload failed");
    return data.secure_url;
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
    const res = await fetch(`${this.DB_URL}/${path}.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  },

  /* --- FAST REST + RTDB AUTHENTICATION --- */
  async login() {
    const tid = document.getElementById("tLoginTenant").value.trim().toUpperCase();
    const ident = document.getElementById("tLoginIdentity").value.trim();
    const btn = document.getElementById("tSignInBtn");

    if (!tid || !ident) {
      return this.showAuthMsg("कृपया Tenant ID (जैसे TEN-7060) और Mobile/Email दोनों भरें।", true);
    }

    if (btn) { btn.disabled = true; btn.textContent = "Verifying..."; }
    this.showAuthMsg("Firebase से डेटा वेरिफाई हो रहा है...", false);

    try {
      const coach = await this.fetchJson(`${this.SAAS_ROOT}/coachings/${tid}`);
      if (!coach) {
        return this.showAuthMsg(`Tenant ID "${tid}" नहीं मिला। सही Tenant ID (जैसे TEN-7060) डालें।`, true);
      }

      const teachers = (await this.fetchJson(`${this.TENANT_ROOT}/${tid}/teachers`)) || {};
      let found = Object.values(teachers).find(t => this.matchIdentity(t.mobile, t.email, ident));

      // Fallback: Allow Coaching Owner to log in directly as Faculty
      if (!found && this.matchIdentity(coach.mobile, coach.email, ident)) {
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
        return this.showAuthMsg(`"${ident}" इस कोचिंग (${tid}) के Teachers या Owner में रजिस्टर्ड नहीं है।`, true);
      }

      if (found.status === "Inactive") {
        return this.showAuthMsg("आपका Teacher Account Inactive है। Coaching Admin से Active करवाएं।", true);
      }

      document.getElementById("authError").style.display = "none";
      this.tenantMeta = coach;
      this.me = { ...this.me, ...found };
      this.session = { tenantId: tid, teacherId: found.id };
      sessionStorage.setItem("edusaas_tea_mod", JSON.stringify(this.session));
      this.boot();
    } catch (e) {
      this.showAuthMsg("Login Error: " + e.message, true);
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = `<span class="material-icons-round">login</span> Sign In to Faculty Portal`; }
    }
  },

  async demoLogin() {
    this.showAuthMsg("Loading Demo Workspace...", false);
    try {
      const tid = "TEN-1001";
      const teachers = (await this.fetchJson(`${this.TENANT_ROOT}/${tid}/teachers`)) || {};
      let first = Object.values(teachers)[0];
      if (!first) {
        first = {
          id: "TEA_1", name: "Vikash Sir", mobile: "9835099881", email: "vikash@abc.in",
          qualification: "M.Sc Mathematics, B.Ed", experience: "5 Years", joiningDate: "2026-01-10",
          subjectsList: ["Mathematics", "Reasoning", "Physics"], subjects: "Mathematics, Reasoning, Physics",
          assignedCourses: ["Class 10th", "Class 12th – Science"],
          assignedBatches: ["Morning Target Batch"], batches: "Morning Target Batch", status: "Active"
        };
        await this.db.ref(`${this.TENANT_ROOT}/${tid}/teachers/TEA_1`).set(first);
      }
      document.getElementById("authError").style.display = "none";
      this.me = { ...this.me, ...first };
      this.session = { tenantId: tid, teacherId: first.id };
      sessionStorage.setItem("edusaas_tea_mod", JSON.stringify(this.session));
      this.boot();
    } catch (e) {
      this.showAuthMsg("Demo Login Error: " + e.message, true);
    }
  },

  logout() {
    sessionStorage.removeItem("edusaas_tea_mod");
    location.reload();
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
    document.getElementById("authScreen").style.display = "none";
    document.getElementById("appShell").style.display = "flex";

    const host = document.getElementById("dynamicSectionsHost");
    host.innerHTML = this._modules.map(m => `<section class="section ${m.id === this.activeTab ? 'active' : ''}" id="sec-${m.id}"></section>`).join("");
    this.renderAll();

    this.db.ref(`${this.SAAS_ROOT}/coachings/${this.session.tenantId}`).on("value", s => {
      if (s.exists()) this.tenantMeta = s.val();
      this.renderAll();
    });
    this.db.ref(`${this.SAAS_ROOT}/plans`).on("value", s => {
      this.saasPlans = s.val() || {};
      this.renderAll();
    });
    this.db.ref(`${this.TENANT_ROOT}/${this.session.tenantId}`).on("value", s => {
      this.data = { ...this.data, ...(s.val() || {}) };
      if (this.data.teachers && this.data.teachers[this.session.teacherId]) {
        this.me = { ...this.me, ...this.data.teachers[this.session.teacherId] };
      }
      this.renderAll();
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
  }
};

window.addEventListener("DOMContentLoaded", () => {
  const saved = sessionStorage.getItem("edusaas_tea_mod");
  if (saved) {
    TeacherApp.session = JSON.parse(saved);
    TeacherApp.boot();
  }
});
