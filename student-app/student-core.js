/* =========================================================================
   STUDENT APP MODULAR CORE ENGINE (student-core.js)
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

window.StudentApp = {
  db: _db,
  DB_URL: "https://coinapp-aba24-default-rtdb.firebaseio.com",
  SAAS_ROOT: "edusaas_v1",
  TENANT_ROOT: "edusaas_tenants",
  CLOUDINARY_CLOUD: "dckmi2k1j",
  CLOUDINARY_PRESET: "rs arts",

  session: { tenantId: "", studentId: "" },
  tenantMeta: { id: "TEN-7060", name: "Coaching Institute", city: "", mobile: "", status: "Active", logoUrl: "" },
  saasPlans: {},
  me: {
    id: "", admNo: "2026-GEN-001", name: "Student", mobile: "", father: "", parentMobile: "",
    course: "Class 12th – Science", batch: "Morning Batch", admDate: "2026-04-01",
    totalFee: 3500, paidFee: 3500, status: "Active", appAccess: "Enabled", photoUrl: ""
  },
  data: {
    students: {}, teachers: {}, courses: {}, batches: {}, timetable: {},
    attendance: {}, attendanceRequests: {}, materials: {}, homework: {},
    homeworkSubmissions: {}, questionBanks: {}, exams: {}, mcqTests: {},
    examAttempts: {}, examMonitoring: {}, results: {}, doubts: {},
    liveClasses: {}, notifications: {}, feePayments: {},
    learningProgress: {}, bookmarks: {}, wrongQuestions: {}, studyPlans: {}
  },

  _modules: [],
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
    return Math.max(0, Number(this.me.totalFee || 0) - Number(this.me.paidFee || 0));
  },

  isFeeLocked() {
    // Locks paid notes/tests if Super Admin enabled fee_defaulter_lock and student has unpaid due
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
    document.getElementById("printArea").innerHTML = html;
    setTimeout(() => window.print(), 250);
  },

  compressImage(file, maxDim = 850, targetKB = 55) {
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
    const res = await fetch(`${this.DB_URL}/${path}.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  },

  /* --- STUDENT AUTHENTICATION --- */
  async login() {
    const tid = document.getElementById("sLoginTenant").value.trim().toUpperCase();
    const ident = document.getElementById("sLoginIdentity").value.trim();
    const btn = document.getElementById("sSignInBtn");

    if (!tid || !ident) {
      return this.showAuthMsg("कृपया Tenant ID और Roll No या Mobile Number दर्ज करें।", true);
    }

    if (btn) { btn.disabled = true; btn.textContent = "Verifying..."; }
    this.showAuthMsg("Firebase से छात्र प्रोफ़ाइल चेक हो रही है...", false);

    try {
      const coach = await this.fetchJson(`${this.SAAS_ROOT}/coachings/${tid}`);
      if (!coach) {
        return this.showAuthMsg(`Tenant ID "${tid}" नहीं मिला। सही Coaching ID डालें।`, true);
      }

      const students = (await this.fetchJson(`${this.TENANT_ROOT}/${tid}/students`)) || {};
      const cleanIdent = ident.toLowerCase();
      const digitsIdent = cleanIdent.replace(/\D/g, "").slice(-10);

      const found = Object.values(students).find(s => {
        const rollMatch = String(s.admNo || "").trim().toLowerCase() === cleanIdent;
        const mobDigits = String(s.mobile || "").replace(/\D/g, "").slice(-10);
        const mobMatch = digitsIdent.length >= 8 && mobDigits === digitsIdent;
        return rollMatch || mobMatch;
      });

      if (!found) {
        return this.showAuthMsg(`"${ident}" इस कोचिंग (${tid}) में रजिस्टर्ड नहीं है। Coaching Admin से Roll No पूछें।`, true);
      }
      if (found.status === "Archived" || found.status === "Inactive" || found.appAccess === "Disabled") {
        return this.showAuthMsg("आपका Student App Access अभी बंद/Inactive है। Coaching Office से संपर्क करें।", true);
      }

      document.getElementById("authError").style.display = "none";
      this.tenantMeta = coach;
      this.me = { ...this.me, ...found };
      this.session = { tenantId: tid, studentId: found.id };
      sessionStorage.setItem("edusaas_stu_mod", JSON.stringify(this.session));
      this.boot();
    } catch (e) {
      this.showAuthMsg("Login Error: " + e.message, true);
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = `<span class="material-icons-round">login</span> Login to My Classroom`; }
    }
  },

  async demoLogin() {
    this.showAuthMsg("Loading Demo Student...", false);
    try {
      const tid = "TEN-1001";
      const students = (await this.fetchJson(`${this.TENANT_ROOT}/${tid}/students`)) || {};
      let first = Object.values(students)[0];
      if (!first) {
        first = {
          id: "STU_1", admNo: "2026-GEN-001", name: "Rahul Kumar", mobile: "9123400001",
          father: "Manoj Singh", parentMobile: "9123400011", course: "Class 12th – Science",
          batch: "Morning Target Batch", admDate: "2026-04-01", totalFee: 3500, paidFee: 2000,
          status: "Active", appAccess: "Enabled", photoUrl: ""
        };
        await this.db.ref(`${this.TENANT_ROOT}/${tid}/students/STU_1`).set(first);
      }
      document.getElementById("authError").style.display = "none";
      this.me = { ...this.me, ...first };
      this.session = { tenantId: tid, studentId: first.id };
      sessionStorage.setItem("edusaas_stu_mod", JSON.stringify(this.session));
      this.boot();
    } catch (e) {
      this.showAuthMsg("Demo Login Error: " + e.message, true);
    }
  },

  logout() {
    sessionStorage.removeItem("edusaas_stu_mod");
    location.reload();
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

  boot() {
    document.getElementById("authScreen").style.display = "none";
    document.getElementById("appShell").style.display = "flex";
    if (localStorage.getItem("edusaas_stu_dark") === "1") {
      document.body.classList.add("dark-theme");
    }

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
      if (this.data.students && this.data.students[this.session.studentId]) {
        this.me = { ...this.me, ...this.data.students[this.session.studentId] };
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

    // Bottom Navigation: Home, Study, Exams, Results, Profile (PRD Section 24)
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
  }
};

window.addEventListener("DOMContentLoaded", () => {
  const saved = sessionStorage.getItem("edusaas_stu_mod");
  if (saved) {
    StudentApp.session = JSON.parse(saved);
    StudentApp.boot();
  }
});
