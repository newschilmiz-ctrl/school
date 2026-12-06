/* =========================================================================
   EDUSAAS MODULAR CORE ENGINE (core.js)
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

firebase.initializeApp(firebaseConfig);
const _db = firebase.database();

window.EduSaaS = {
  db: _db,
  SAAS_ROOT: "edusaas_v1",
  TENANT_ROOT: "edusaas_tenants",
  CLOUDINARY_CLOUD: "dckmi2k1j",
  CLOUDINARY_PRESET: "rs arts",

  session: { tenantId: "", role: "Owner Admin", identity: "" },
  tenantMeta: { id: "TEN-1001", name: "ABC Coaching", planId: "plan_launch", planName: "Launch Yearly", status: "Active", expiry: "2027-12-01" },
  saasPlans: {},
  saasPayments: {},
  data: {
    students: {}, teachers: {}, courses: {}, batches: {}, timetable: {},
    attendance: {}, feePayments: {}, enquiries: {}, expenses: {},
    exams: {}, mcqTests: {}, results: {}, notices: {}, materials: {},
    homework: {}, branches: {}, staff: {}, settings: {}, logs: {}
  },

  _modules: [],
  activeTab: "dashboard",

  /* --- 1. PLUGIN REGISTRATION API --- */
  registerModule(mod) {
    this._modules.push(mod);
    this._modules.sort((a, b) => (a.order || 50) - (b.order || 50));
  },

  /* --- 2. SUBSCRIPTION & FEATURE CHECKLIST ENGINE --- */
  getStudentLimit() {
    const p = Object.values(this.saasPlans).find(x => x.id === this.tenantMeta.planId || x.name === this.tenantMeta.planName);
    return p ? Number(p.limit || 100) : 100;
  },

  hasFeature(featureKey) {
    if (!featureKey) return true;
    const c = this.tenantMeta;
    // Check explicit institute override from Super Admin first
    if (c.featureOverrides && typeof c.featureOverrides[featureKey] === "boolean") {
      return c.featureOverrides[featureKey];
    }
    if (Array.isArray(c.activeFeatures)) {
      return c.activeFeatures.includes(featureKey);
    }
    // Fallback to base plan checklist
    const p = Object.values(this.saasPlans).find(x => x.id === c.planId || x.name === c.planName);
    if (p && p.features && typeof p.features[featureKey] === "boolean") {
      return p.features[featureKey];
    }
    // Core defaults enabled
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

  /* --- 3. AUTO ROLL NUMBER GENERATOR (Serial: 1, 2, 3...) --- */
  generateRollNo() {
    const existing = Object.values(this.data.students || {});
    const usedNums = new Set();
    let maxSeq = 0;
    existing.forEach(s => {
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

  /* --- 4. HELPERS & CLOUDINARY ~35KB COMPRESSION --- */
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

  toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.style.display = "block";
    clearTimeout(this._tt);
    this._tt = setTimeout(() => { t.style.display = "none"; }, 3000);
  },

  modal(title, bodyHtml, maxWidth = "560px") {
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
    const finalFile = compress ? await this.compressImage(file) : file;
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
      id, time: this.nowStamp(), ts: Date.now(), role: this.session.role, action, details
    });
  },

  syncCountsToSuperAdmin() {
    const activeStu = Object.values(this.data.students || {}).filter(s => s.status === "Active").length;
    const activeTea = Object.values(this.data.teachers || {}).filter(t => t.status === "Active").length;
    this.db.ref(`${this.SAAS_ROOT}/coachings/${this.session.tenantId}`).update({
      students: activeStu, teachers: activeTea
    });
  },

  /* --- 5. AUTHENTICATION & WORKSPACE BOOT --- */
  async login() {
    const tid = document.getElementById("loginTenantId").value.trim().toUpperCase();
    const ident = document.getElementById("loginIdentity").value.trim().toLowerCase();
    const role = document.getElementById("loginRole").value;
    const errEl = document.getElementById("authError");
    if (!tid || !ident) { errEl.textContent = "Tenant ID aur Mobile/Email zaroori hain."; errEl.style.display = "block"; return; }

    const snap = await this.db.ref(`${this.SAAS_ROOT}/coachings/${tid}`).once("value");
    const c = snap.val();
    if (!c) { errEl.textContent = `Tenant ID "${tid}" nahi mila.`; errEl.style.display = "block"; return; }
    if (!(c.mobile || "").toLowerCase().includes(ident) && (c.email || "").toLowerCase() !== ident) {
      errEl.textContent = "Mobile ya Email match nahi kar raha."; errEl.style.display = "block"; return;
    }

    this.session = { tenantId: tid, role, identity: ident };
    sessionStorage.setItem("coach_mod_session", JSON.stringify(this.session));
    this.boot();
  },

  async demoSetupAndLogin() {
    const tid = "TEN-1001";
    const snap = await this.db.ref(`${this.SAAS_ROOT}/coachings/${tid}`).once("value");
    if (!snap.exists()) {
      await this.db.ref(`${this.SAAS_ROOT}/coachings/${tid}`).set({
        id: tid, name: "ABC Coaching", owner: "Rahul Kumar", mobile: "9835011223",
        email: "abc@gmail.com", city: "Begusarai, Bihar", students: 0, teachers: 0,
        planId: "plan_launch", planName: "Launch Yearly", status: "Active",
        expiry: "2027-12-01", storageMB: 120, createdAt: this.today(), logoUrl: ""
      });
    }
    this.session = { tenantId: tid, role: "Owner Admin", identity: "9835011223" };
    sessionStorage.setItem("coach_mod_session", JSON.stringify(this.session));
    this.boot();
  },

  logout() {
    sessionStorage.removeItem("coach_mod_session");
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
    document.getElementById("activeRoleBadge").textContent = this.session.role;

    // Build dynamic sections & navigation from registered modules
    const host = document.getElementById("dynamicSectionsHost");
    host.innerHTML = this._modules.map(m => `<section class="section ${m.id === this.activeTab ? 'active' : ''}" id="sec-${m.id}"></section>`).join("");

    // Real-time listeners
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
      this.renderAll();
    });
  },

  renderAll() {
    const c = this.tenantMeta;
    document.getElementById("brandCoachingName").textContent = c.name || "Coaching ERP";
    document.getElementById("brandTenantMeta").textContent = `${c.id} • ${c.planName || "Launch"}`;
    if (c.logoUrl) {
      document.getElementById("brandLogoBox").innerHTML = `<img src="${this.esc(c.logoUrl)}" />`;
    }

    const activeCnt = Object.values(this.data.students || {}).filter(s => s.status === "Active").length;
    const limit = this.getStudentLimit();
    const pill = document.getElementById("subTopPill");
    pill.textContent = `${c.status} • ${activeCnt}/${limit}`;
    pill.className = "pill" + (this.isLocked() ? " danger" : activeCnt >= limit * 0.9 ? " warn" : "");

    const lockBanner = document.getElementById("subLockBanner");
    if (this.isLocked()) {
      lockBanner.style.display = "flex";
      lockBanner.innerHTML = `<div><b>Account ${this.esc(c.status)}:</b> Aapka plan (${this.esc(c.expiry)}) expire/suspend hai.</div>`;
    } else {
      lockBanner.style.display = "none";
    }

    // Render Sidebar & Bottom Nav with live Feature Lock badges
    document.getElementById("dynamicSidebarNav").innerHTML = this._modules.map(m => {
      const unlocked = this.hasFeature(m.featureKey);
      return `<div class="nav-item ${m.id === this.activeTab ? 'active' : ''}" data-tab="${m.id}" onclick="EduSaaS.switchTab('${m.id}')">
        <span class="material-icons-round">${m.icon}</span>
        <span>${this.esc(m.title)}</span>
        ${!unlocked ? `<span class="lock-tag">PRO</span>` : ""}
      </div>`;
    }).join("");

    const quick4 = this._modules.slice(0, 4);
    document.getElementById("dynamicBottomNav").innerHTML = quick4.map(m => `
      <div class="bnav-item ${m.id === this.activeTab ? 'active' : ''}" data-btab="${m.id}" onclick="EduSaaS.switchTab('${m.id}')">
        <span class="material-icons-round">${m.icon}</span><span>${this.esc(m.shortTitle || m.title)}</span>
      </div>
    `).join("") + `<div class="bnav-item" onclick="EduSaaS.toggleSidebar(true)"><span class="material-icons-round">menu</span><span>More</span></div>`;

    // Render each module (or show Upgrade Prompt if locked in Super Admin)
    this._modules.forEach(m => {
      const el = document.getElementById("sec-" + m.id);
      if (!el) return;
      if (!this.hasFeature(m.featureKey)) {
        el.innerHTML = `
          <div class="locked-box">
            <div class="locked-ico"><span class="material-icons-round" style="font-size:30px;">lock</span></div>
            <h3 style="font-size:17px;font-weight:800;margin-bottom:6px;">${this.esc(m.title)} — Plan Upgrade Required</h3>
            <p style="font-size:13px;color:var(--muted);max-width:420px;margin:0 auto 14px;">
              Yeh feature aapke current <b>${this.esc(c.planName)}</b> plan me शामिल nahi hai. Super Admin se plan upgrade karke ise turant unlock karein.
            </p>
            <button class="btn btn-primary" onclick="EduSaaS.requestUpgrade('${this.esc(m.title)}')">Request Plan Upgrade</button>
          </div>
        `;
      } else if (typeof m.render === "function") {
        m.render(el, this);
      }
    });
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

window.addEventListener("DOMContentLoaded", () => {
  const saved = sessionStorage.getItem("coach_mod_session");
  if (saved) {
    EduSaaS.session = JSON.parse(saved);
    EduSaaS.boot();
  }
});
