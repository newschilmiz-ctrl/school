/* =========================================================================
   MODULE PACK 1: CLASSPLUS-STYLE COURSES (3), BATCHES & WORKSPACE (4),
                  TEACHERS (5) & TIMETABLE (7)
   ========================================================================= */
(function () {
  const style = document.createElement("style");
  style.textContent = `
    .chip-grid { border:1px solid var(--border); border-radius:10px; padding:8px; background:#f8fafc; max-height:140px; overflow-y:auto; display:flex; flex-wrap:wrap; gap:6px; }
    .chk-chip { display:inline-flex; align-items:center; gap:5px; padding:4px 9px; border-radius:8px; border:1px solid var(--border); background:#fff; font-size:12px; cursor:pointer; }
    .chk-chip:has(input:checked) { background:var(--primary-soft); border-color:var(--primary); color:var(--primary-dark); font-weight:600; }
    .mini-tag { display:inline-block; padding:2px 7px; border-radius:6px; font-size:11px; font-weight:600; margin:1px 2px; background:#f1f5f9; color:#334155; }
    .mini-tag.blue { background:var(--primary-soft); color:var(--primary); }
    .mini-tag.purple { background:var(--purple-bg); color:var(--purple); }
  `;
  document.head.appendChild(style);
})();

window.AcadMod = {
  // Courses state
  courseSearch: "",
  courseStatusFilter: "ALL",
  courseCatFilter: "ALL",
  courseViewMode: "cards", // "cards" | "table"
  _modalCourseSubs: [],

  // Batches & Workspace state
  batchSearch: "",
  batchCourseFilter: "ALL",
  batchStatusFilter: "ALL",
  batchView: "list", // "list" | "workspace"
  activeBatchId: "",
  wsTab: "overview", // "overview" | "students" | "timetable" | "activity"
  wsStuSearch: "",

  // Teachers & Timetable state
  teaSearch: "",
  ttBatchFilter: "ALL",

  COURSE_CATEGORIES: [
    "Competitive Exam",
    "SSC / Railway / Banking",
    "Board / School (9th–12th)",
    "NEET / JEE / Foundation",
    "Defence / Police",
    "State PCS / Civil Services",
    "Computer / Skill Course",
    "General"
  ],

  COVER_THEMES: {
    indigo: "linear-gradient(135deg, #0f172a 0%, #1d4ed8 100%)",
    emerald: "linear-gradient(135deg, #064e3b 0%, #059669 100%)",
    navy: "linear-gradient(135deg, #172554 0%, #0284c7 100%)",
    amber: "linear-gradient(135deg, #7c2d12 0%, #d97706 100%)",
    slate: "linear-gradient(135deg, #1e293b 0%, #475569 100%)"
  },

  WEEK_DAYS: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],

  /* ---------------- SHARED HELPERS ---------------- */
  formatTime12(val) {
    if (!val || !String(val).includes(":")) return val || "—";
    const [hRaw, mRaw] = String(val).split(":");
    const h = parseInt(hRaw, 10);
    if (Number.isNaN(h)) return val;
    const ampm = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 || 12;
    return `${String(h12).padStart(2, "0")}:${(mRaw || "00").slice(0, 2)} ${ampm}`;
  },

  parseTime12To24(str) {
    const s = String(str || "").trim();
    const m = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
    if (!m) return "";
    let h = parseInt(m[1], 10);
    const min = m[2];
    const ap = (m[3] || "").toUpperCase();
    if (ap === "PM" && h < 12) h += 12;
    if (ap === "AM" && h === 12) h = 0;
    if (h < 0 || h > 23) return "";
    return `${String(h).padStart(2, "0")}:${min}`;
  },

  parseTimingRange(timing) {
    const parts = String(timing || "").split(/\s*[-–]\s*/);
    const start = parts[0] ? this.parseTime12To24(parts[0]) : "";
    const end = parts[1] ? this.parseTime12To24(parts[1]) : "";
    return { start: start || "07:00", end: end || "09:00" };
  },

  formatDaysLabel(days) {
    const arr = Array.isArray(days) ? days.filter(Boolean) : [];
    if (!arr.length) return "Mon – Sat";
    if (arr.length === 7) return "All Days (Mon – Sun)";
    const six = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const five = ["Mon", "Tue", "Wed", "Thu", "Fri"];
    if (arr.length === 6 && six.every(d => arr.includes(d))) return "Mon – Sat";
    if (arr.length === 5 && five.every(d => arr.includes(d))) return "Mon – Fri";
    return arr.join(", ");
  },

  generateBatchCode(name = "", course = "") {
    const src = (course || name || "BAT").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const prefix = (src.slice(0, 3) || "BAT").padEnd(3, "X");
    const yr = String(new Date().getFullYear()).slice(-2);
    const rand = String(Math.floor(10 + Math.random() * 90));
    const existingCodes = new Set(
      Object.values(EduSaaS.data.batches || {}).map(b => String(b.batchCode || "").toUpperCase())
    );
    let code = `${prefix}${yr}${rand}`;
    let tries = 0;
    while (existingCodes.has(code) && tries < 25) {
      code = `${prefix}${yr}${Math.floor(10 + Math.random() * 90)}`;
      tries++;
    }
    return code;
  },

  getBatchCodeDisplay(b) {
    if (b && b.batchCode) return String(b.batchCode).toUpperCase();
    const clean = String(b?.id || b?.name || "BAT").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    return clean.slice(-6) || "BATCH";
  },

  copyText(text, okMsg = "Copied!") {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => EduSaaS.toast(okMsg)).catch(() => {
        this._fallbackCopy(text, okMsg);
      });
    } else {
      this._fallbackCopy(text, okMsg);
    }
  },

  _fallbackCopy(text, okMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      EduSaaS.toast(okMsg);
    } catch (_) {
      EduSaaS.toast("Copy failed");
    }
    document.body.removeChild(ta);
  },

  copyBatchCode(code) {
    this.copyText(code, `Batch Code ${code} copied!`);
  },

  shareBatchAdmissionLink(batchId) {
    const b = (EduSaaS.data.batches || {})[batchId];
    if (!b) return;
    const tid = EduSaaS.session?.tenantId || "";
    const url = `${location.origin}/institute?t=${encodeURIComponent(tid)}&course=${encodeURIComponent(b.course || "")}&batch=${encodeURIComponent(b.name || "")}#admission`;
    this.copyText(url, `Admission link copied for ${b.name}!`);
  },

  getSubjectsPool() {
    const set = new Set([
      "Hindi", "English", "Mathematics", "Reasoning", "GK / GS",
      "History", "Political Science", "Geography", "Physics", "Chemistry",
      "Biology", "Economics", "Computer", "Current Affairs"
    ]);
    Object.values(EduSaaS.data.courses || {}).forEach(c => {
      const list = Array.isArray(c.subjectsList) ? c.subjectsList : String(c.subjects || "").split(",");
      list.map(x => x.trim()).filter(Boolean).forEach(s => set.add(s));
    });
    Object.values(EduSaaS.data.batches || {}).forEach(b => {
      const list = Array.isArray(b.subjectsList) ? b.subjectsList : String(b.subjects || "").split(",");
      list.map(x => x.trim()).filter(Boolean).forEach(s => set.add(s));
    });
    Object.values(EduSaaS.data.teachers || {}).forEach(t => {
      (t.subjectsList || String(t.subjects || "").split(",")).map(x => x.trim()).filter(Boolean).forEach(s => set.add(s));
    });
    return Array.from(set);
  },

  /* ---------------- NON-FOCUS-LOSING LIVE DOM FILTERS ---------------- */
  filterDomItems(containerId, itemSelector, query, emptyId) {
    const q = String(query || "").trim().toLowerCase();
    const wrap = document.getElementById(containerId);
    if (!wrap) return;
    let visible = 0;
    wrap.querySelectorAll(itemSelector).forEach(node => {
      const hay = (node.getAttribute("data-search") || "").toLowerCase();
      const show = !q || hay.includes(q);
      node.style.display = show ? "" : "none";
      if (show) visible++;
    });
    const emptyEl = emptyId ? document.getElementById(emptyId) : null;
    if (emptyEl) emptyEl.style.display = visible === 0 ? "" : "none";
  },

  onCourseSearchInput(val) {
    this.courseSearch = val;
    this.filterDomItems("cpCoursesHost", "[data-search]", val, "cpCourseEmptyFilter");
  },

  onBatchSearchInput(val) {
    this.batchSearch = val;
    this.filterDomItems("cpBatchesHost", "[data-search]", val, "cpBatchEmptyFilter");
  },

  onWsStuSearchInput(val) {
    this.wsStuSearch = val;
    this.filterDomItems("cpWsStuBody", "tr[data-search]", val, "cpWsStuEmptyFilter");
  },

  onTeacherSearchInput(val) {
    this.teaSearch = val;
    this.filterDomItems("cpTeachersBody", "tr[data-search]", val, "cpTeaEmptyFilter");
  },

  /* ---------------- ATOMIC CASCADE RENAME SYNC ---------------- */
  async cascadeCourseRename(oldName, newName) {
    if (!oldName || !newName || oldName === newName) return 0;
    const base = `${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}`;
    const updates = {};
    let count = 0;

    Object.entries(EduSaaS.data.batches || {}).forEach(([id, b]) => {
      if (b && b.course === oldName) {
        updates[`batches/${id}/course`] = newName;
        count++;
      }
    });
    Object.entries(EduSaaS.data.students || {}).forEach(([id, s]) => {
      if (s && s.course === oldName) {
        updates[`students/${id}/course`] = newName;
        count++;
      }
    });
    Object.entries(EduSaaS.data.teachers || {}).forEach(([id, t]) => {
      if (t && Array.isArray(t.assignedCourses) && t.assignedCourses.includes(oldName)) {
        updates[`teachers/${id}/assignedCourses`] = t.assignedCourses.map(c => (c === oldName ? newName : c));
        count++;
      }
    });
    Object.entries(EduSaaS.data.coupons || {}).forEach(([id, cp]) => {
      if (cp && cp.applicableCourse === oldName) {
        updates[`coupons/${id}/applicableCourse`] = newName;
        count++;
      }
    });

    if (Object.keys(updates).length) {
      await EduSaaS.db.ref(base).update(updates);
    }
    return count;
  },

  async cascadeBatchRename(oldName, newName) {
    if (!oldName || !newName || oldName === newName) return 0;
    const base = `${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}`;
    const updates = {};
    let count = 0;

    Object.entries(EduSaaS.data.students || {}).forEach(([id, s]) => {
      if (s && s.batch === oldName) {
        updates[`students/${id}/batch`] = newName;
        count++;
      }
    });
    Object.entries(EduSaaS.data.timetable || {}).forEach(([id, tt]) => {
      if (tt && tt.batch === oldName) {
        updates[`timetable/${id}/batch`] = newName;
        count++;
      }
    });
    Object.entries(EduSaaS.data.teachers || {}).forEach(([id, t]) => {
      if (!t) return;
      const arr = Array.isArray(t.assignedBatches)
        ? t.assignedBatches
        : String(t.batches || "").split(",").map(x => x.trim()).filter(Boolean);
      if (arr.includes(oldName)) {
        const next = arr.map(b => (b === oldName ? newName : b));
        updates[`teachers/${id}/assignedBatches`] = next;
        updates[`teachers/${id}/batches`] = next.join(", ");
        count++;
      }
    });
    ["exams", "fullExams", "mcqTests"].forEach(col => {
      Object.entries(EduSaaS.data[col] || {}).forEach(([id, item]) => {
        if (item && item.batch === oldName) {
          updates[`${col}/${id}/batch`] = newName;
          count++;
        }
      });
    });

    if (Object.keys(updates).length) {
      await EduSaaS.db.ref(base).update(updates);
    }
    return count;
  },

  /* ---------------- COURSES: BUILDER & CATALOG ---------------- */
  openCourseModal(editId = "") {
    if (!EduSaaS.canWrite()) return;
    const c = editId ? (EduSaaS.data.courses || {})[editId] : null;
    const initialSubs = c
      ? (Array.isArray(c.subjectsList) ? c.subjectsList : String(c.subjects || "").split(",").map(x => x.trim()).filter(Boolean))
      : ["Hindi", "GK / GS", "Mathematics", "Reasoning"];
    this._modalCourseSubs = [...new Set(initialSubs)];

    const curCat = c?.category || "Competitive Exam";
    const curTheme = c?.coverTheme || "indigo";
    const curCover = c?.coverUrl || "";
    const curMrp = c?.mrp ? Number(c.mrp) : "";
    const curFee = c ? Number(c.fee || 0) : 3500;
    const curMode = c?.feeMode || "One-Time";
    const curStatus = c?.status || "Active";
    const quickSuggestions = this.getSubjectsPool().slice(0, 12);

    EduSaaS.modal(c ? `Edit Course — ${c.name}` : "Create New Course", `
      <input type="hidden" id="cmId" value="${EduSaaS.esc(editId)}" />
      <input type="hidden" id="cmCoverUrl" value="${EduSaaS.esc(curCover)}" />
      <input type="hidden" id="cmCoverTheme" value="${EduSaaS.esc(curTheme)}" />

      <div class="form-grid">
        <div class="form-group full">
          <label>Course Cover Thumbnail (Optional — shown on Store &amp; Public Website)</label>
          <div class="cp-cover-preview" id="cmCoverPreview" style="background:${this.COVER_THEMES[curTheme] || this.COVER_THEMES.indigo};">
            ${curCover
              ? `<img src="${EduSaaS.esc(curCover)}" referrerpolicy="no-referrer" alt="Cover" />`
              : `<div style="color:#fff;text-align:center;padding:8px;"><div style="font-size:12.5px;font-weight:700;">Cover Banner Preview</div><div style="font-size:11px;opacity:0.85;">Upload image or choose a theme color below</div></div>`}
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <label class="btn btn-outline btn-sm" style="cursor:pointer;margin:0;">
              <span class="material-icons-round">image</span> Upload Cover
              <input type="file" accept="image/*" style="display:none;" onchange="AcadMod.uploadCourseCover(this)" />
            </label>
            ${curCover ? `<button type="button" class="btn btn-outline btn-sm" onclick="AcadMod.clearCourseCover()">Remove Image</button>` : `<button type="button" id="cmClearCoverBtn" class="btn btn-outline btn-sm" style="display:none;" onclick="AcadMod.clearCourseCover()">Remove Image</button>`}
            <div style="display:flex;gap:5px;align-items:center;margin-left:auto;">
              ${Object.entries(this.COVER_THEMES).map(([k, grad]) => `
                <button type="button" title="Theme: ${k}" onclick="AcadMod.pickCourseTheme('${k}')"
                  style="width:22px;height:22px;border-radius:6px;border:${curTheme === k ? '2px solid #0f172a' : '1px solid #cbd5e1'};background:${grad};cursor:pointer;"></button>
              `).join("")}
            </div>
          </div>
        </div>

        <div class="form-group">
          <label>Course Name *</label>
          <input class="input" id="cmName" value="${EduSaaS.esc(c ? c.name : "")}" placeholder="e.g. SSC GD Target 2026 / Class 12th PCM" />
        </div>
        <div class="form-group">
          <label>Category</label>
          <select id="cmCategory">
            ${this.COURSE_CATEGORIES.map(cat => `<option value="${EduSaaS.esc(cat)}" ${curCat === cat ? "selected" : ""}>${EduSaaS.esc(cat)}</option>`).join("")}
          </select>
        </div>

        <div class="form-group">
          <label>Duration / Validity *</label>
          <input class="input" id="cmDur" value="${EduSaaS.esc(c ? (c.duration || "1 Year") : "1 Year")}" placeholder="e.g. 6 Months / 1 Year" />
        </div>
        <div class="form-group">
          <label>Fee Plan</label>
          <select id="cmFeeMode">
            ${["One-Time", "Monthly", "Installment", "Free"].map(m => `<option value="${m}" ${curMode === m ? "selected" : ""}>${m}</option>`).join("")}
          </select>
        </div>

        <div class="form-group">
          <label>MRP / Original Fee (₹) <span style="color:var(--muted);font-weight:500;">(Optional)</span></label>
          <input type="number" min="0" class="input" id="cmMrp" value="${curMrp}" placeholder="e.g. 5000" oninput="AcadMod.updateCourseDiscountHint()" />
        </div>
        <div class="form-group">
          <label>Selling / Offer Fee (₹) *</label>
          <input type="number" min="0" class="input" id="cmFee" value="${curFee}" placeholder="e.g. 3500" oninput="AcadMod.updateCourseDiscountHint()" />
          <div id="cmDiscHint" style="font-size:11.5px;font-weight:700;color:var(--success);margin-top:3px;font-variant-numeric:tabular-nums;"></div>
        </div>

        <div class="form-group">
          <label>Course Status</label>
          <select id="cmStatus">
            <option value="Active" ${curStatus === "Active" ? "selected" : ""}>Active (Live for Admission)</option>
            <option value="Draft" ${curStatus === "Draft" ? "selected" : ""}>Draft (Hidden on Website)</option>
            <option value="Inactive" ${curStatus === "Inactive" ? "selected" : ""}>Inactive (Closed)</option>
          </select>
        </div>
        <div class="form-group">
          <label>Short Highlights / Tagline</label>
          <input class="input" id="cmDesc" value="${EduSaaS.esc(c?.description || "")}" placeholder="Daily Live/Offline Class, PDF Notes & Weekly OMR Tests" />
        </div>

        <div class="form-group full">
          <label>Subjects Included (${this._modalCourseSubs.length})</label>
          <div class="cp-tag-box" id="cmSubTags"></div>
          <div style="display:flex;gap:6px;margin-top:6px;">
            <input class="input" id="cmSubInput" placeholder="Subject name likhein aur Enter dabayein..." style="flex:1;" onkeydown="if(event.key==='Enter'){event.preventDefault();AcadMod.addCourseSubFromInput();}" />
            <button type="button" class="btn btn-outline btn-sm" onclick="AcadMod.addCourseSubFromInput()">+ Add Subject</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:7px;">
            ${quickSuggestions.map(sub => `
              <button type="button" class="btn btn-outline btn-sm" style="padding:3px 8px;font-size:11px;min-height:26px;" onclick="AcadMod.addCourseSubTag('${EduSaaS.esc(sub).replace(/'/g, "\\'")}')">+ ${EduSaaS.esc(sub)}</button>
            `).join("")}
          </div>
        </div>
      </div>

      ${c ? `<div style="font-size:11.5px;color:var(--muted);margin-top:4px;">Note: Course ka naam badalne par usse jude sabhi Batches aur Students automatically sync ho jayenge.</div>` : ""}

      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="AcadMod.saveCourse()">${c ? "Update Course" : "Create Course"}</button>
      </div>
    `, "660px");

    this.renderCourseSubTags();
    this.updateCourseDiscountHint();
  },

  renderCourseSubTags() {
    const box = document.getElementById("cmSubTags");
    if (!box) return;
    if (!this._modalCourseSubs.length) {
      box.innerHTML = `<span style="font-size:12px;color:var(--muted);padding:3px;">Koi subject select nahi hai — neeche se add karein.</span>`;
      return;
    }
    box.innerHTML = this._modalCourseSubs.map((sub, idx) => `
      <span class="cp-tag-item">
        <span>${EduSaaS.esc(sub)}</span>
        <button type="button" title="Remove" onclick="AcadMod.removeCourseSubTag(${idx})">&times;</button>
      </span>
    `).join("");
  },

  addCourseSubTag(raw) {
    const val = String(raw || "").trim();
    if (!val) return;
    if (!this._modalCourseSubs.some(s => s.toLowerCase() === val.toLowerCase())) {
      this._modalCourseSubs.push(val);
      this.renderCourseSubTags();
    }
  },

  addCourseSubFromInput() {
    const inp = document.getElementById("cmSubInput");
    if (!inp) return;
    const parts = inp.value.split(",").map(x => x.trim()).filter(Boolean);
    parts.forEach(p => this.addCourseSubTag(p));
    inp.value = "";
    inp.focus();
  },

  removeCourseSubTag(idx) {
    this._modalCourseSubs.splice(idx, 1);
    this.renderCourseSubTags();
  },

  updateCourseDiscountHint() {
    const el = document.getElementById("cmDiscHint");
    if (!el) return;
    const mrp = Number(document.getElementById("cmMrp")?.value || 0);
    const fee = Number(document.getElementById("cmFee")?.value || 0);
    if (mrp > fee && fee >= 0) {
      const pct = Math.round(((mrp - fee) / mrp) * 100);
      el.textContent = `${pct}% OFF (Students save ₹${(mrp - fee).toLocaleString("en-IN")})`;
    } else {
      el.textContent = "";
    }
  },

  pickCourseTheme(themeKey) {
    const inp = document.getElementById("cmCoverTheme");
    const box = document.getElementById("cmCoverPreview");
    if (inp) inp.value = themeKey;
    if (box) box.style.background = this.COVER_THEMES[themeKey] || this.COVER_THEMES.indigo;
  },

  async uploadCourseCover(inputEl) {
    const file = inputEl?.files?.[0];
    if (!file) return;
    try {
      EduSaaS.toast("Uploading cover thumbnail...");
      const url = await EduSaaS.uploadImage(file, true);
      if (!url) return EduSaaS.toast("Cover upload failed");
      const hidden = document.getElementById("cmCoverUrl");
      const box = document.getElementById("cmCoverPreview");
      const clr = document.getElementById("cmClearCoverBtn");
      if (hidden) hidden.value = url;
      if (box) box.innerHTML = `<img src="${EduSaaS.esc(url)}" referrerpolicy="no-referrer" alt="Cover" />`;
      if (clr) clr.style.display = "";
      EduSaaS.toast("Course cover uploaded!");
    } catch (e) {
      EduSaaS.toast("Cover upload error: " + (e?.message || "Try smaller image"));
    }
  },

  clearCourseCover() {
    const hidden = document.getElementById("cmCoverUrl");
    const box = document.getElementById("cmCoverPreview");
    const clr = document.getElementById("cmClearCoverBtn");
    if (hidden) hidden.value = "";
    if (clr) clr.style.display = "none";
    if (box) {
      box.innerHTML = `<div style="color:#fff;text-align:center;padding:8px;"><div style="font-size:12.5px;font-weight:700;">Cover Banner Preview</div><div style="font-size:11px;opacity:0.85;">Upload image or choose a theme color below</div></div>`;
    }
  },

  async saveCourse() {
    if (!EduSaaS.canWrite()) return;
    const editId = (document.getElementById("cmId")?.value || "").trim();
    const name = (document.getElementById("cmName")?.value || "").trim();
    const duration = (document.getElementById("cmDur")?.value || "").trim() || "1 Year";
    const category = document.getElementById("cmCategory")?.value || "General";
    const feeMode = document.getElementById("cmFeeMode")?.value || "One-Time";
    const mrp = Number(document.getElementById("cmMrp")?.value || 0);
    const fee = Number(document.getElementById("cmFee")?.value || 0);
    const status = document.getElementById("cmStatus")?.value || "Active";
    const description = (document.getElementById("cmDesc")?.value || "").trim();
    const coverUrl = (document.getElementById("cmCoverUrl")?.value || "").trim();
    const coverTheme = (document.getElementById("cmCoverTheme")?.value || "indigo").trim();

    if (!name) return EduSaaS.toast("Course Name zaroori hai");
    if (fee < 0 || mrp < 0) return EduSaaS.toast("Fee negative nahi ho sakti");
    if (mrp > 0 && mrp < fee) return EduSaaS.toast("MRP, Selling Fee se kam nahi ho sakta");

    // Duplicate name guard
    const dup = Object.values(EduSaaS.data.courses || {}).find(
      c => c.id !== editId && String(c.name || "").trim().toLowerCase() === name.toLowerCase()
    );
    if (dup) return EduSaaS.toast(`"${name}" naam ka Course pehle se maujood hai`);

    // Capture any unsubmitted text in subject input
    const pendingSub = (document.getElementById("cmSubInput")?.value || "").trim();
    if (pendingSub) {
      pendingSub.split(",").map(x => x.trim()).filter(Boolean).forEach(s => this.addCourseSubTag(s));
    }

    const existing = editId ? (EduSaaS.data.courses || {})[editId] : null;
    const id = editId || "CRS_" + Date.now();
    const subjectsList = [...this._modalCourseSubs];

    const payload = {
      ...(existing || {}),
      id,
      name,
      category,
      duration,
      fee,
      mrp: mrp > fee ? mrp : 0,
      feeMode,
      description,
      coverUrl,
      coverTheme,
      subjectsList,
      subjects: subjectsList.join(", "),
      status,
      updatedAt: EduSaaS.nowStamp()
    };
    if (!existing) payload.createdAt = EduSaaS.nowStamp();

    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/courses/${id}`).set(payload);

    let synced = 0;
    if (existing && existing.name && existing.name !== name) {
      synced = await this.cascadeCourseRename(existing.name, name);
    }

    EduSaaS.log("COURSE_SAVED", synced ? `${name} (synced ${synced} linked records)` : name);
    EduSaaS.closeModal();
    EduSaaS.toast(synced ? `Course updated & ${synced} linked records synced!` : "Course saved!");
  },

  confirmDeleteCourse(id) {
    if (!EduSaaS.canWrite()) return;
    const c = (EduSaaS.data.courses || {})[id];
    if (!c) return;
    const linkedBatches = Object.values(EduSaaS.data.batches || {}).filter(b => b.course === c.name);
    const linkedStus = Object.values(EduSaaS.data.students || {}).filter(s => s.course === c.name);
    const activeStus = linkedStus.filter(s => s.status === "Active");

    EduSaaS.modal("Delete Course — Confirm", `
      <div style="font-size:13.5px;color:var(--text);line-height:1.55;">
        Kya aap sach me course <b>${EduSaaS.esc(c.name)}</b> delete karna chahte hain?
      </div>
      ${(linkedBatches.length || linkedStus.length) ? `
        <div style="margin-top:12px;padding:11px 13px;border-radius:10px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:12.5px;line-height:1.55;">
          <b>Warning — Linked Records Found:</b>
          <div style="margin-top:4px;font-variant-numeric:tabular-nums;">
            • <b>${linkedBatches.length}</b> Batch${linkedBatches.length === 1 ? "" : "es"} is course se jude hain<br/>
            • <b>${activeStus.length}</b> Active Student${activeStus.length === 1 ? "" : "s"} (${linkedStus.length} total) is course me enrolled hain
          </div>
          <div style="margin-top:6px;color:#7f1d1d;">Suggestion: Delete karne ke bajay course status <b>Inactive</b> kar sakte hain taki purana record safe rahe.</div>
        </div>
      ` : `
        <div style="margin-top:10px;font-size:12.5px;color:var(--muted);">Is course se koi batch ya student linked nahi hai. Ise safely delete kiya ja sakta hai.</div>
      `}
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        ${(linkedBatches.length || linkedStus.length) ? `<button class="btn btn-outline" onclick="AcadMod.setCourseStatus('${id}','Inactive')">Mark Inactive Instead</button>` : ""}
        <button class="btn btn-danger" onclick="EduSaaS.closeModal();AcadMod.del('courses','${id}')">Yes, Delete Course</button>
      </div>
    `, "480px");
  },

  async setCourseStatus(id, status) {
    if (!EduSaaS.canWrite()) return;
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/courses/${id}`).update({
      status,
      updatedAt: EduSaaS.nowStamp()
    });
    EduSaaS.closeModal();
    EduSaaS.toast(`Course marked as ${status}`);
  },

  /* ---------------- BATCHES: BUILDER & WORKSPACE ---------------- */
  openBatchModal(editId = "", prefillCourse = "") {
    if (!EduSaaS.canWrite()) return;
    const b = editId ? (EduSaaS.data.batches || {})[editId] : null;
    const allCourses = Object.values(EduSaaS.data.courses || {});
    const activeCourses = allCourses.filter(c => (c.status || "Active") !== "Inactive" || (b && b.course === c.name));
    const courseOptions = activeCourses.length ? activeCourses : allCourses;
    const teachers = Object.values(EduSaaS.data.teachers || {});
    const branches = Object.values(EduSaaS.data.branches || {});

    const selectedCourse = b ? b.course : (prefillCourse || (courseOptions[0]?.name || "General"));
    const parsedTime = b
      ? { start: b.startTime || this.parseTimingRange(b.timing).start, end: b.endTime || this.parseTimingRange(b.timing).end }
      : { start: "07:00", end: "09:00" };
    const selectedDays = b && Array.isArray(b.days) && b.days.length ? b.days : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const selectedMode = b?.mode || "Offline";
    const selectedStatus = b?.status || "Running";
    const batchCode = b?.batchCode || this.generateBatchCode(b?.name || "", selectedCourse);
    const coTeachers = Array.isArray(b?.coTeachers) ? b.coTeachers : [];

    // Subjects pool + preselected batch subjects (fallback to selected course's subjects for new batch)
    const courseObj = allCourses.find(c => c.name === selectedCourse);
    const courseSubs = courseObj
      ? (Array.isArray(courseObj.subjectsList) ? courseObj.subjectsList : String(courseObj.subjects || "").split(",").map(x => x.trim()).filter(Boolean))
      : [];
    const selectedSubs = b
      ? (Array.isArray(b.subjectsList) ? b.subjectsList : String(b.subjects || "").split(",").map(x => x.trim()).filter(Boolean))
      : courseSubs;
    const subPool = Array.from(new Set([...courseSubs, ...selectedSubs, ...this.getSubjectsPool()]));

    EduSaaS.modal(b ? `Edit Batch — ${b.name}` : "Create New Batch", `
      <input type="hidden" id="bmId" value="${EduSaaS.esc(editId)}" />
      <div class="form-grid">
        <div class="form-group">
          <label>Batch Name *</label>
          <input class="input" id="bmName" value="${EduSaaS.esc(b ? b.name : "")}" placeholder="e.g. Morning Target Batch A" />
        </div>
        <div class="form-group">
          <label>Batch Code (Classplus ID) *</label>
          <div style="display:flex;gap:6px;">
            <input class="input" id="bmCode" value="${EduSaaS.esc(batchCode)}" style="font-family:ui-monospace,monospace;font-weight:700;text-transform:uppercase;flex:1;" placeholder="SSC26M" />
            <button type="button" class="btn btn-outline btn-sm" title="Generate New Code" onclick="AcadMod.regenBatchCodeInput()">
              <span class="material-icons-round">autorenew</span>
            </button>
          </div>
        </div>

        <div class="form-group">
          <label>Course *</label>
          <select id="bmCourse" onchange="AcadMod.onBatchCourseChange(this.value)">
            ${courseOptions.map(c => `<option value="${EduSaaS.esc(c.name)}" ${selectedCourse === c.name ? "selected" : ""}>${EduSaaS.esc(c.name)}${c.status && c.status !== "Active" ? ` (${c.status})` : ""}</option>`).join("") || `<option value="General">General</option>`}
          </select>
        </div>
        <div class="form-group">
          <label>Batch Mode</label>
          <select id="bmMode">
            ${["Offline", "Online", "Hybrid"].map(m => `<option value="${m}" ${selectedMode === m ? "selected" : ""}>${m}</option>`).join("")}
          </select>
        </div>

        <div class="form-group">
          <label>Start Time *</label>
          <input type="time" class="input" id="bmStartTime" value="${EduSaaS.esc(parsedTime.start)}" />
        </div>
        <div class="form-group">
          <label>End Time *</label>
          <input type="time" class="input" id="bmEndTime" value="${EduSaaS.esc(parsedTime.end)}" />
        </div>

        <div class="form-group full">
          <label>Class Days</label>
          <div class="cp-day-grid">
            ${this.WEEK_DAYS.map(d => `
              <label class="cp-day-chip">
                <input type="checkbox" class="bm-day" value="${d}" ${selectedDays.includes(d) ? "checked" : ""} />
                <span>${d}</span>
              </label>
            `).join("")}
          </div>
        </div>

        <div class="form-group">
          <label>Lead Teacher</label>
          <select id="bmTea">
            ${teachers.map(t => `<option value="${EduSaaS.esc(t.name)}" ${b && b.teacher === t.name ? "selected" : ""}>${EduSaaS.esc(t.name)}</option>`).join("") || `<option value="Staff">Staff</option>`}
          </select>
        </div>
        <div class="form-group">
          <label>Batch Status</label>
          <select id="bmStatus">
            ${["Running", "Upcoming", "Completed", "Archived"].map(st => `<option value="${st}" ${selectedStatus === st ? "selected" : ""}>${st}</option>`).join("")}
          </select>
        </div>

        <div class="form-group">
          <label>Start Date</label>
          <input type="date" class="input" id="bmStart" value="${EduSaaS.esc(b ? (b.start || EduSaaS.today()) : EduSaaS.today())}" />
        </div>
        <div class="form-group">
          <label>Seat Capacity *</label>
          <input type="number" min="1" class="input" id="bmCap" value="${b ? (b.capacity || 60) : 60}" />
        </div>

        <div class="form-group">
          <label>Classroom / Hall</label>
          <input class="input" id="bmRoom" value="${EduSaaS.esc(b?.room || "")}" placeholder="e.g. Hall 1 / Room 204" />
        </div>
        ${branches.length
          ? `<div class="form-group"><label>Branch</label><select id="bmBranch"><option value="Main Branch">Main Branch</option>${branches.map(br => `<option value="${EduSaaS.esc(br.name)}" ${b && b.branch === br.name ? "selected" : ""}>${EduSaaS.esc(br.name)}</option>`).join("")}</select></div>`
          : `<input type="hidden" id="bmBranch" value="${EduSaaS.esc(b ? (b.branch || "Main Branch") : "Main Branch")}" />`
        }

        <div class="form-group full">
          <label>Batch Subjects <span style="color:var(--muted);font-weight:500;">(Auto-syncs with Exams &amp; OMR)</span></label>
          <div class="chip-grid" id="bmSubGrid">
            ${subPool.map(sub => `
              <label class="chk-chip">
                <input type="checkbox" class="bm-sub" value="${EduSaaS.esc(sub)}" ${selectedSubs.includes(sub) ? "checked" : ""} />
                <span>${EduSaaS.esc(sub)}</span>
              </label>
            `).join("")}
          </div>
        </div>

        ${teachers.length > 1 ? `
          <div class="form-group full">
            <label>Co-Teachers / Subject Faculty (Optional)</label>
            <div class="chip-grid">
              ${teachers.map(t => `
                <label class="chk-chip">
                  <input type="checkbox" class="bm-cotea" value="${EduSaaS.esc(t.name)}" ${coTeachers.includes(t.name) ? "checked" : ""} />
                  <span>${EduSaaS.esc(t.name)}</span>
                </label>
              `).join("")}
            </div>
          </div>
        ` : ""}
      </div>

      ${b ? `<div style="font-size:11.5px;color:var(--muted);margin-top:4px;">Note: Batch ka naam badalne par usse jude sabhi Students, Timetable aur Exams automatically sync ho jayenge.</div>` : ""}

      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="AcadMod.saveBatch()">${b ? "Update Batch" : "Create Batch"}</button>
      </div>
    `, "680px");
  },

  regenBatchCodeInput() {
    const name = document.getElementById("bmName")?.value || "";
    const course = document.getElementById("bmCourse")?.value || "";
    const inp = document.getElementById("bmCode");
    if (inp) inp.value = this.generateBatchCode(name, course);
  },

  onBatchCourseChange(courseName) {
    const editId = document.getElementById("bmId")?.value || "";
    const courseObj = Object.values(EduSaaS.data.courses || {}).find(c => c.name === courseName);
    if (!courseObj) return;
    const cSubs = Array.isArray(courseObj.subjectsList)
      ? courseObj.subjectsList
      : String(courseObj.subjects || "").split(",").map(x => x.trim()).filter(Boolean);
    if (!editId) {
      document.querySelectorAll(".bm-sub").forEach(cb => {
        cb.checked = cSubs.includes(cb.value);
      });
      this.regenBatchCodeInput();
    }
  },

  async saveBatch() {
    if (!EduSaaS.canWrite()) return;
    const editId = (document.getElementById("bmId")?.value || "").trim();
    const name = (document.getElementById("bmName")?.value || "").trim();
    const rawCode = (document.getElementById("bmCode")?.value || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
    const course = document.getElementById("bmCourse")?.value || "General";
    const startTime = document.getElementById("bmStartTime")?.value || "07:00";
    const endTime = document.getElementById("bmEndTime")?.value || "09:00";
    const timing = `${this.formatTime12(startTime)} - ${this.formatTime12(endTime)}`;
    const days = Array.from(document.querySelectorAll(".bm-day:checked")).map(x => x.value);
    const mode = document.getElementById("bmMode")?.value || "Offline";
    const status = document.getElementById("bmStatus")?.value || "Running";
    const teacher = document.getElementById("bmTea")?.value || "Staff";
    const coTeachers = Array.from(document.querySelectorAll(".bm-cotea:checked")).map(x => x.value).filter(t => t !== teacher);
    const start = document.getElementById("bmStart")?.value || EduSaaS.today();
    const capacity = Math.max(1, Number(document.getElementById("bmCap")?.value || 60));
    const room = (document.getElementById("bmRoom")?.value || "").trim();
    const branch = document.getElementById("bmBranch")?.value || "Main Branch";
    const subjectsList = Array.from(document.querySelectorAll(".bm-sub:checked")).map(x => x.value);

    if (!name) return EduSaaS.toast("Batch Name zaroori hai");
    if (!days.length) return EduSaaS.toast("Kam se kam 1 Class Day select karein");
    const batchCode = rawCode || this.generateBatchCode(name, course);

    const allBatches = Object.values(EduSaaS.data.batches || {});
    const dupName = allBatches.find(b => b.id !== editId && String(b.name || "").trim().toLowerCase() === name.toLowerCase());
    if (dupName) return EduSaaS.toast(`"${name}" naam ka Batch pehle se maujood hai`);

    const dupCode = allBatches.find(b => b.id !== editId && String(b.batchCode || "").trim().toUpperCase() === batchCode);
    if (dupCode) return EduSaaS.toast(`Batch Code "${batchCode}" pehle se "${dupCode.name}" ko assigned hai`);

    const existing = editId ? (EduSaaS.data.batches || {})[editId] : null;
    const id = editId || "BAT_" + Date.now();

    const payload = {
      ...(existing || {}),
      id,
      name,
      batchCode,
      course,
      timing,
      startTime,
      endTime,
      days,
      daysLabel: this.formatDaysLabel(days),
      mode,
      status,
      teacher,
      coTeachers,
      start,
      capacity,
      room,
      branch,
      subjectsList,
      subjects: subjectsList.join(", "),
      updatedAt: EduSaaS.nowStamp()
    };
    if (!existing) payload.createdAt = EduSaaS.nowStamp();

    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/batches/${id}`).set(payload);

    let synced = 0;
    if (existing && existing.name && existing.name !== name) {
      synced = await this.cascadeBatchRename(existing.name, name);
    }

    EduSaaS.log("BATCH_SAVED", synced ? `${name} (${batchCode}) synced ${synced} records` : `${name} (${batchCode})`);
    EduSaaS.closeModal();
    EduSaaS.toast(synced ? `Batch updated & ${synced} linked records synced!` : `Batch saved (${batchCode})!`);
  },

  confirmDeleteBatch(id) {
    if (!EduSaaS.canWrite()) return;
    const b = (EduSaaS.data.batches || {})[id];
    if (!b) return;
    const stus = Object.values(EduSaaS.data.students || {}).filter(s => s.batch === b.name);
    const activeStus = stus.filter(s => s.status === "Active");
    const ttCount = Object.values(EduSaaS.data.timetable || {}).filter(t => t.batch === b.name).length;
    const examCount =
      Object.values(EduSaaS.data.exams || {}).filter(e => e.batch === b.name).length +
      Object.values(EduSaaS.data.fullExams || {}).filter(e => e.batch === b.name).length +
      Object.values(EduSaaS.data.mcqTests || {}).filter(e => e.batch === b.name).length;

    EduSaaS.modal("Delete Batch — Confirm", `
      <div style="font-size:13.5px;color:var(--text);line-height:1.55;">
        Kya aap sach me batch <b>${EduSaaS.esc(b.name)}</b> (${EduSaaS.esc(this.getBatchCodeDisplay(b))}) delete karna chahte hain?
      </div>
      ${(stus.length || ttCount || examCount) ? `
        <div style="margin-top:12px;padding:11px 13px;border-radius:10px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:12.5px;line-height:1.55;">
          <b>Warning — Linked Records Found:</b>
          <div style="margin-top:4px;font-variant-numeric:tabular-nums;">
            • <b>${activeStus.length}</b> Active Student${activeStus.length === 1 ? "" : "s"} (${stus.length} total) is batch me hain<br/>
            • <b>${ttCount}</b> Timetable class${ttCount === 1 ? "" : "es"} aur <b>${examCount}</b> Exam${examCount === 1 ? "" : "s"} linked hain
          </div>
          <div style="margin-top:6px;color:#7f1d1d;">Suggestion: Delete karne ke bajay batch status <b>Completed / Archived</b> kar sakte hain.</div>
        </div>
      ` : `
        <div style="margin-top:10px;font-size:12.5px;color:var(--muted);">Is batch me koi student ya class schedule linked nahi hai.</div>
      `}
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        ${(stus.length || ttCount || examCount) ? `<button class="btn btn-outline" onclick="AcadMod.setBatchStatus('${id}','Archived')">Archive Instead</button>` : ""}
        <button class="btn btn-danger" onclick="EduSaaS.closeModal();AcadMod.deleteBatchConfirmed('${id}')">Yes, Delete Batch</button>
      </div>
    `, "490px");
  },

  async setBatchStatus(id, status) {
    if (!EduSaaS.canWrite()) return;
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/batches/${id}`).update({
      status,
      updatedAt: EduSaaS.nowStamp()
    });
    EduSaaS.closeModal();
    EduSaaS.toast(`Batch marked as ${status}`);
  },

  deleteBatchConfirmed(id) {
    if (this.activeBatchId === id) {
      this.activeBatchId = "";
      this.batchView = "list";
    }
    this.del("batches", id);
  },

  /* ---------------- BATCH WORKSPACE NAVIGATION & ACTIONS ---------------- */
  openBatchWorkspace(batchId, tab = "overview") {
    this.activeBatchId = batchId;
    this.batchView = "workspace";
    this.wsTab = tab;
    this.wsStuSearch = "";
    EduSaaS.renderAll();
  },

  closeBatchWorkspace() {
    this.batchView = "list";
    this.activeBatchId = "";
    this.wsStuSearch = "";
    EduSaaS.renderAll();
  },

  setWsTab(tab) {
    this.wsTab = tab;
    EduSaaS.renderAll();
  },

  openEnrollExistingModal(batchId) {
    if (!EduSaaS.canWrite()) return;
    const b = (EduSaaS.data.batches || {})[batchId];
    if (!b) return;
    const others = Object.values(EduSaaS.data.students || {})
      .filter(s => s.status === "Active" && s.batch !== b.name)
      .sort((a, c) => String(a.name || "").localeCompare(String(c.name || "")));

    if (!others.length) {
      return EduSaaS.toast("Sabhi active students pehle se is batch me hain, ya naya student add karein.");
    }

    EduSaaS.modal(`Move Existing Students into ${b.name}`, `
      <div style="margin-bottom:10px;font-size:12.5px;color:var(--muted);">
        Neeche se students select karein jinhe <b>${EduSaaS.esc(b.name)}</b> (${EduSaaS.esc(b.course)}) me shift karna hai:
      </div>
      <input class="input" placeholder="Search student name or roll no..." style="margin-bottom:10px;" oninput="AcadMod.filterDomItems('cpMoveStuList','label[data-search]',this.value)" />
      <div id="cpMoveStuList" style="max-height:280px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:6px;background:#f8fafc;">
        ${others.map(s => `
          <label data-search="${EduSaaS.esc(`${s.name} ${s.admNo} ${s.batch} ${s.mobile}`)}" style="display:flex;align-items:center;gap:9px;padding:8px 10px;background:#fff;border:1px solid var(--border);border-radius:8px;cursor:pointer;font-size:12.5px;">
            <input type="checkbox" class="cp-move-stu" value="${EduSaaS.esc(s.id)}" style="width:auto;min-height:auto;" />
            <div style="flex:1;">
              <b>${EduSaaS.esc(s.name)}</b> <span style="color:var(--muted);font-variant-numeric:tabular-nums;">(Roll #${EduSaaS.esc(s.admNo || "-")})</span>
              <div style="font-size:11.5px;color:var(--muted);">Current: ${EduSaaS.esc(s.batch || "Unassigned")} · ${EduSaaS.esc(s.course || "-")}</div>
            </div>
          </label>
        `).join("")}
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="AcadMod.saveMoveStudents('${batchId}')">Move Selected Students</button>
      </div>
    `, "540px");
  },

  async saveMoveStudents(batchId) {
    if (!EduSaaS.canWrite()) return;
    const b = (EduSaaS.data.batches || {})[batchId];
    if (!b) return;
    const ids = Array.from(document.querySelectorAll(".cp-move-stu:checked")).map(x => x.value);
    if (!ids.length) return EduSaaS.toast("Kam se kam 1 student select karein");

    const base = `${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}`;
    const updates = {};
    ids.forEach(sid => {
      updates[`students/${sid}/batch`] = b.name;
      if (b.course) updates[`students/${sid}/course`] = b.course;
    });
    await EduSaaS.db.ref(base).update(updates);
    EduSaaS.log("BATCH_STUDENTS_MOVED", `${ids.length} students -> ${b.name}`);
    EduSaaS.closeModal();
    EduSaaS.toast(`${ids.length} student${ids.length === 1 ? "" : "s"} moved to ${b.name}!`);

    if (window.YouNexOtp && typeof window.YouNexOtp.sendBatchNotifications === "function") {
      const instName = EduSaaS.session?.coachingName || EduSaaS.tenantMeta?.name || "Coaching Institute";
      const loginUrl = `${window.location.origin}/student-app/?tenant=${encodeURIComponent(EduSaaS.session?.tenantId || "")}`;
      const today = EduSaaS.formatDMY(EduSaaS.today());
      const items = ids
        .map(sid => (EduSaaS.data.students || {})[sid])
        .filter(s => s && s.email)
        .map(s => ({
          email: s.email,
          template: "student_updated",
          instituteName: instName,
          data: {
            studentName: s.name,
            rollNo: s.admNo || "",
            course: b.course || s.course || "",
            batch: b.name,
            date: today,
            changesSummary: `Batch updated to ${b.name}${b.timing ? ` (${b.timing})` : ""}`,
            loginUrl
          }
        }));
      if (items.length) {
        const noEmailCnt = ids.length - items.length;
        window.YouNexOtp.sendBatchNotifications(items).then(r => {
          const parts = [`Batch Update Emails Sent: ${r.sentCount}/${r.total}`];
          if (r.failedCount) parts.push(`Failed: ${r.failedCount}${r.error ? ` (${r.error})` : ""}`);
          if (noEmailCnt) parts.push(`${noEmailCnt} ka Email missing`);
          EduSaaS.toast(parts.join(" · "));
        }).catch(() => {});
      }
    }
  },

  openTransferStudentModal(studentId) {
    if (!EduSaaS.canWrite()) return;
    const s = (EduSaaS.data.students || {})[studentId];
    if (!s) return;
    const batches = Object.values(EduSaaS.data.batches || {});
    EduSaaS.modal(`Transfer Batch — ${s.name}`, `
      <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px;">
        Current Batch: <b>${EduSaaS.esc(s.batch || "None")}</b> (${EduSaaS.esc(s.course || "-")})
      </div>
      <div class="form-group">
        <label>Select New Batch</label>
        <select id="cpTrBatch">
          ${batches.map(b => `<option value="${EduSaaS.esc(b.id)}" ${b.name === s.batch ? "selected" : ""}>${EduSaaS.esc(b.name)} — ${EduSaaS.esc(b.course)} (${EduSaaS.esc(b.timing)})</option>`).join("")}
        </select>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="AcadMod.confirmTransferStudent('${studentId}')">Transfer Student</button>
      </div>
    `, "460px");
  },

  async confirmTransferStudent(studentId) {
    if (!EduSaaS.canWrite()) return;
    const targetId = document.getElementById("cpTrBatch")?.value;
    const targetBatch = (EduSaaS.data.batches || {})[targetId];
    if (!targetBatch) return;
    const stu = (EduSaaS.data.students || {})[studentId];
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students/${studentId}`).update({
      batch: targetBatch.name,
      course: targetBatch.course || ""
    });
    EduSaaS.log("STUDENT_TRANSFERRED", `${studentId} -> ${targetBatch.name}`);
    EduSaaS.closeModal();
    EduSaaS.toast(`Student transferred to ${targetBatch.name}!`);

    if (stu && stu.email && window.YouNexOtp && typeof window.YouNexOtp.sendNotificationEmail === "function") {
      window.YouNexOtp.sendNotificationEmail({
        email: stu.email,
        template: "student_updated",
        instituteName: EduSaaS.session?.coachingName || EduSaaS.tenantMeta?.name || "Coaching Institute",
        data: {
          studentName: stu.name,
          rollNo: stu.admNo || "",
          course: targetBatch.course || stu.course || "",
          batch: targetBatch.name,
          date: EduSaaS.formatDMY(EduSaaS.today()),
          changesSummary: `Batch transferred from ${stu.batch || "Previous Batch"} to ${targetBatch.name}${targetBatch.timing ? ` (${targetBatch.timing})` : ""}`,
          loginUrl: `${window.location.origin}/student-app/?tenant=${encodeURIComponent(EduSaaS.session?.tenantId || "")}`
        }
      }).then(r => {
        if (r && r.sent) EduSaaS.toast(`Batch transfer email sent to ${r.maskedEmail || stu.email}`);
        else if (r && !r.sent) EduSaaS.toast(`Transfer email fail: ${r.error || "Delivery error"}`);
      }).catch(() => {});
    }
  },

  /* ---------------- TEACHERS ---------------- */
  openTeacherModal(editId = "") {
    if (!EduSaaS.canWrite()) return;
    const t = editId ? (EduSaaS.data.teachers || {})[editId] : null;
    const courses = Object.values(EduSaaS.data.courses || {});
    const batches = Object.values(EduSaaS.data.batches || {});
    const subs = this.getSubjectsPool();

    const selCrs = t ? (t.assignedCourses || []) : [];
    const selBts = t ? (t.assignedBatches || (t.batches || "").split(",").map(x => x.trim())) : [];
    const selSubs = t ? (t.subjectsList || (t.subjects || "").split(",").map(x => x.trim())) : [];

    EduSaaS.modal(t ? `Edit Teacher — ${t.name}` : "Add Subject-Wise Teacher", `
      <input type="hidden" id="tmId" value="${EduSaaS.esc(editId)}" />
      <div class="form-grid">
        <div class="form-group"><label>Teacher Name *</label><input class="input" id="tmName" value="${EduSaaS.esc(t ? t.name : "")}" placeholder="Vikash Sir" /></div>
        <div class="form-group"><label>Mobile *</label><input class="input" id="tmMobile" value="${EduSaaS.esc(t ? t.mobile : "")}" placeholder="98XXXXXXXX" /></div>
        <div class="form-group"><label>Teacher Email (Login ID) *</label><input type="email" class="input" id="tmEmail" value="${EduSaaS.esc(t ? t.email : "")}" placeholder="teacher@coaching.com" /></div>
        <div class="form-group"><label>Monthly Salary (₹)</label><input type="number" class="input" id="tmSalary" value="${t ? (t.monthlySalary || 0) : 12000}" /></div>
        <div class="form-group"><label>Status</label>
          <select id="tmStatus">
            <option value="Active" ${!t || t.status === "Active" ? "selected" : ""}>Active</option>
            <option value="On Leave" ${t && t.status === "On Leave" ? "selected" : ""}>On Leave</option>
            <option value="Inactive" ${t && t.status === "Inactive" ? "selected" : ""}>Inactive</option>
          </select>
        </div>
        <div class="form-group"><label>${t && t.passwordHash ? "Reset Login Password (Blank = Keep Current)" : "Set Login Password (Optional, min 6 chars)"}</label><input type="password" class="input" id="tmPwd" placeholder="${t && t.passwordHash ? "Leave blank to keep existing" : "Blank = Teacher uses Email OTP"}" autocomplete="new-password" /></div>
        <div class="form-group full">
          <label>1. Select Courses (Kis Course me padhayenge)</label>
          <div class="chip-grid">
            ${courses.map(c => `<label class="chk-chip"><input type="checkbox" class="tm-crs" value="${EduSaaS.esc(c.name)}" ${selCrs.includes(c.name) ? "checked" : ""}/><span>${EduSaaS.esc(c.name)}</span></label>`).join("") || '<span style="font-size:12px;color:var(--muted);">Pehle Courses tab me Course banayein</span>'}
          </div>
        </div>
        <div class="form-group full">
          <label>2. Select Batches (Kis Batch me padhayenge)</label>
          <div class="chip-grid">
            ${batches.map(b => `<label class="chk-chip"><input type="checkbox" class="tm-bat" value="${EduSaaS.esc(b.name)}" ${selBts.includes(b.name) ? "checked" : ""}/><span>${EduSaaS.esc(b.name)} (${EduSaaS.esc(b.timing)})</span></label>`).join("") || '<span style="font-size:12px;color:var(--muted);">Pehle Batches tab me Batch banayein</span>'}
          </div>
        </div>
        <div class="form-group full">
          <label>3. Select Subjects (Subject-Wise) *</label>
          <div class="chip-grid" id="tmSubGrid">
            ${subs.map(s => `<label class="chk-chip"><input type="checkbox" class="tm-sub" value="${EduSaaS.esc(s)}" ${selSubs.includes(s) ? "checked" : ""}/><span>${EduSaaS.esc(s)}</span></label>`).join("")}
          </div>
          <div style="display:flex;gap:6px;margin-top:6px;">
            <input class="input" id="tmNewSub" placeholder="Extra subject likhein..." style="flex:1;" />
            <button type="button" class="btn btn-outline btn-sm" onclick="AcadMod.addSubChip()">+ Add</button>
          </div>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="AcadMod.saveTeacher()">Save Teacher</button>
      </div>
    `);
  },

  addSubChip() {
    const inp = document.getElementById("tmNewSub");
    const val = inp.value.trim();
    if (!val) return;
    const lbl = document.createElement("label");
    lbl.className = "chk-chip";
    lbl.innerHTML = `<input type="checkbox" class="tm-sub" value="${EduSaaS.esc(val)}" checked/><span>${EduSaaS.esc(val)}</span>`;
    document.getElementById("tmSubGrid").appendChild(lbl);
    inp.value = "";
  },

  async saveTeacher() {
    if (!EduSaaS.canWrite()) return;
    const name = document.getElementById("tmName").value.trim();
    const mobile = document.getElementById("tmMobile").value.trim();
    const email = (document.getElementById("tmEmail").value || "").trim().toLowerCase();
    const rawPwd = document.getElementById("tmPwd")?.value || "";
    const status = document.getElementById("tmStatus").value;
    const subjectsList = Array.from(document.querySelectorAll(".tm-sub:checked")).map(x => x.value);
    const assignedCourses = Array.from(document.querySelectorAll(".tm-crs:checked")).map(x => x.value);
    const assignedBatches = Array.from(document.querySelectorAll(".tm-bat:checked")).map(x => x.value);
    if (!name || !mobile || !subjectsList.length) return EduSaaS.toast("Name, Mobile aur kam se kam 1 Subject chunein");
    if (!email || (window.YouNexAuth && !window.YouNexAuth.isValidEmail(email))) {
      return EduSaaS.toast("Teacher App login ke liye valid Email Address zaroori hai.");
    }
    if (rawPwd && rawPwd.length < 6) {
      return EduSaaS.toast("Login Password kam se kam 6 characters ka hona chahiye.");
    }

    const editId = document.getElementById("tmId").value;
    const existing = editId ? (EduSaaS.data.teachers || {})[editId] : null;
    let passwordHash = existing ? (existing.passwordHash || "") : "";
    if (rawPwd && window.YouNexAuth) {
      passwordHash = await window.YouNexAuth.hashPassword(rawPwd);
    }

    const id = editId || "TEA_" + Date.now();
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/teachers/${id}`).set({
      ...(existing || {}),
      id, name, mobile, email,
      monthlySalary: Number(document.getElementById("tmSalary").value || 0),
      status,
      passwordHash,
      subjectsList, subjects: subjectsList.join(", "),
      assignedCourses, assignedBatches, batches: assignedBatches.join(", ")
    });

    if (window.YouNexAuth) {
      if (existing && existing.email && existing.email.toLowerCase() !== email) {
        await window.YouNexAuth.unregisterAccount({
          email: existing.email,
          tenantId: EduSaaS.session.tenantId,
          portal: "teacher",
          accountId: id
        });
      }
      await window.YouNexAuth.registerAccount({
        email,
        tenantId: EduSaaS.session.tenantId,
        coachingName: EduSaaS.tenantMeta?.name || EduSaaS.session.tenantId,
        portal: "teacher",
        role: "Teacher",
        accountId: id,
        name,
        status
      });
    }

    let teaMailNote = "";
    if (!editId && email && window.YouNexOtp && typeof window.YouNexOtp.sendNotificationEmail === "function") {
      const mRes = await window.YouNexOtp.sendNotificationEmail({
        email,
        template: "teacher_welcome",
        instituteName: EduSaaS.tenantMeta?.name || EduSaaS.session?.coachingName || "",
        data: {
          studentName: name,
          subject: subjectsList.join(", "),
          batch: assignedBatches.join(", "),
          mobile,
          tenantId: EduSaaS.session?.tenantId || "",
          loginUrl: `${window.location.origin}/teacher-app/?tenant=${encodeURIComponent(EduSaaS.session?.tenantId || "")}`
        }
      });
      teaMailNote = (mRes && mRes.sent)
        ? ` • Welcome email sent to ${mRes.maskedEmail || email}`
        : ` • Email fail: ${(mRes && mRes.error) || "Error"}`;
    }

    EduSaaS.syncCountsToSuperAdmin();
    EduSaaS.log("TEACHER_SAVED", `${name} (${subjectsList.join(", ")})`);
    EduSaaS.closeModal();
    EduSaaS.toast("Teacher saved & synced for Email Login!" + teaMailNote);
  },

  confirmDeleteRecord(col, id, label) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.modal("Confirm Delete", `
      <div style="font-size:13.5px;color:var(--text);line-height:1.5;">
        Kya aap <b>${EduSaaS.esc(label)}</b> ko permanently delete karna chahte hain?
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-danger" onclick="EduSaaS.closeModal();AcadMod.del('${col}','${id}')">Yes, Delete</button>
      </div>
    `, "420px");
  },

  /* ---------------- TIMETABLE ---------------- */
  openTimetableModal(editId = "", prefillBatch = "") {
    if (!EduSaaS.canWrite()) return;
    const tt = editId ? (EduSaaS.data.timetable || {})[editId] : null;
    const batches = Object.values(EduSaaS.data.batches || {});
    const teachers = Object.values(EduSaaS.data.teachers || {});
    const chosenBatch = tt ? tt.batch : (prefillBatch || (batches[0]?.name || "Morning Batch"));
    const batchObj = batches.find(b => b.name === chosenBatch);
    const defaultDays = tt ? tt.date : (batchObj?.daysLabel || "Mon – Sat");
    const defaultRoom = tt ? tt.room : (batchObj?.room || "");
    const defaultStart = tt ? tt.start : (batchObj?.startTime || "07:00");
    const defaultEnd = tt ? tt.end : (batchObj?.endTime || "08:00");

    EduSaaS.modal(tt ? "Edit Class Schedule" : "Schedule Class", `
      <input type="hidden" id="ttmId" value="${EduSaaS.esc(editId)}" />
      <div class="form-grid">
        <div class="form-group"><label>Batch</label><select id="ttmBatch">${batches.map(b => `<option value="${EduSaaS.esc(b.name)}" ${chosenBatch === b.name ? "selected" : ""}>${EduSaaS.esc(b.name)}</option>`).join("") || '<option value="Morning Batch">Morning Batch</option>'}</select></div>
        <div class="form-group"><label>Teacher</label><select id="ttmTea">${teachers.map(t => `<option value="${EduSaaS.esc(t.name)}" ${tt && tt.teacher === t.name ? "selected" : ""}>${EduSaaS.esc(t.name)}</option>`).join("") || '<option value="Teacher">Teacher</option>'}</select></div>
        <div class="form-group"><label>Subject *</label><input class="input" id="ttmSub" value="${EduSaaS.esc(tt ? tt.subject : "")}" placeholder="Mathematics / Polity" /></div>
        <div class="form-group"><label>Day / Schedule *</label><input class="input" id="ttmDate" value="${EduSaaS.esc(defaultDays)}" /></div>
        <div class="form-group"><label>Start Time</label><input type="time" class="input" id="ttmStart" value="${EduSaaS.esc(defaultStart)}" /></div>
        <div class="form-group"><label>End Time</label><input type="time" class="input" id="ttmEnd" value="${EduSaaS.esc(defaultEnd)}" /></div>
        <div class="form-group full"><label>Room No</label><input class="input" id="ttmRoom" value="${EduSaaS.esc(defaultRoom)}" placeholder="Hall 1" /></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="AcadMod.saveTimetable()">Save Schedule</button>
      </div>
    `);
  },

  saveTimetable() {
    if (!EduSaaS.canWrite()) return;
    const subject = document.getElementById("ttmSub").value.trim();
    if (!subject) return EduSaaS.toast("Subject likhein");
    const id = document.getElementById("ttmId").value || "TT_" + Date.now();
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/timetable/${id}`).set({
      id, batch: document.getElementById("ttmBatch").value,
      teacher: document.getElementById("ttmTea").value, subject,
      date: document.getElementById("ttmDate").value,
      start: document.getElementById("ttmStart").value,
      end: document.getElementById("ttmEnd").value,
      room: document.getElementById("ttmRoom").value.trim(), status: "Scheduled"
    }).then(() => {
      EduSaaS.log("TIMETABLE_SAVED", `${subject} (${document.getElementById("ttmBatch").value})`);
      EduSaaS.closeModal();
      EduSaaS.toast("Class scheduled!");
    });
  },

  buildBatchTimetableA4Page(batchName, rows, batchMeta, m, isPreview = false) {
    const logo = m.logoUrl
      ? `<img src="${EduSaaS.esc(m.logoUrl)}" referrerpolicy="no-referrer" alt="Logo" style="width:58px;height:58px;border-radius:10px;object-fit:cover;border:1px solid #cbd5e1;background:#fff;flex-shrink:0;" />`
      : `<div style="width:58px;height:58px;border-radius:10px;background:#0f172a;color:#ffffff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:20px;flex-shrink:0;">${EduSaaS.esc((m.name || "YN").slice(0, 2).toUpperCase())}</div>`;

    const sorted = [...rows].sort((a, b) => String(a.start || "").localeCompare(String(b.start || "")));
    const metaLine = [
      m.city ? EduSaaS.esc(m.city) : "",
      m.mobile ? `Mob: ${EduSaaS.esc(m.mobile)}` : "",
      m.email ? EduSaaS.esc(m.email) : ""
    ].filter(Boolean).join(" &nbsp;·&nbsp; ");

    const minH = isPreview ? "680px" : "265mm";

    return `
      <div class="a4-page-break" style="border:1.8px solid #0f172a;padding:3mm;background:#ffffff;box-sizing:border-box;font-family:'Plus Jakarta Sans','Noto Sans Devanagari',sans-serif;color:#0f172a;">
        <div style="border:0.7px solid #cbd5e1;padding:6.5mm 8.5mm 6mm;min-height:${minH};display:flex;flex-direction:column;justify-content:space-between;box-sizing:border-box;">
          <div>
            <div style="height:3.5px;background:#0f172a;border-radius:1px;"></div>
            <div style="height:1.5px;background:#1d4ed8;margin-top:1.5px;margin-bottom:5mm;"></div>

            <div style="display:flex;align-items:center;gap:14px;padding-bottom:4.5mm;border-bottom:1.2px solid #0f172a;">
              ${logo}
              <div style="flex:1;min-width:0;text-align:center;">
                <h1 style="margin:0;font-size:21px;font-weight:800;color:#0f172a;text-transform:uppercase;letter-spacing:0.02em;line-height:1.2;">${EduSaaS.esc(m.name || "Coaching Institute")}</h1>
                ${metaLine ? `<div style="font-size:11px;color:#475569;margin-top:4px;font-variant-numeric:tabular-nums;">${metaLine}</div>` : ""}
              </div>
              <div style="text-align:right;flex-shrink:0;border:1px solid #cbd5e1;border-radius:6px;padding:5px 10px;background:#f8fafc;">
                <div style="font-size:9px;font-weight:800;color:#0f172a;letter-spacing:0.1em;">TIMETABLE</div>
                <div style="font-size:10px;font-weight:700;color:#1d4ed8;margin-top:1px;">समय-सारणी</div>
              </div>
            </div>

            <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:10px 12px;margin:5mm 0 5.5mm;font-size:11.5px;font-variant-numeric:tabular-nums;">
              <div>
                <div style="font-size:9.5px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;">Batch Name</div>
                <div style="font-weight:800;color:#0f172a;margin-top:2px;">${EduSaaS.esc(batchName)}${batchMeta?.batchCode ? ` (${EduSaaS.esc(batchMeta.batchCode)})` : ""}</div>
              </div>
              <div>
                <div style="font-size:9.5px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;">Course</div>
                <div style="font-weight:700;color:#1e293b;margin-top:2px;">${EduSaaS.esc(batchMeta?.course || "General")}</div>
              </div>
              <div>
                <div style="font-size:9.5px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;">Batch Timing</div>
                <div style="font-weight:700;color:#1e293b;margin-top:2px;">${EduSaaS.esc(batchMeta?.timing || (sorted[0] ? `${this.formatTime12(sorted[0].start)} – ${this.formatTime12(sorted[sorted.length - 1].end)}` : "As Scheduled"))}</div>
              </div>
              <div>
                <div style="font-size:9.5px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;">Issued Date</div>
                <div style="font-weight:700;color:#1e293b;margin-top:2px;">${EduSaaS.formatDMY(EduSaaS.today())}</div>
              </div>
            </div>

            <table style="width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums;">
              <thead>
                <tr style="background:#0f172a;color:#ffffff;">
                  <th style="border:1px solid #0f172a;padding:8px 7px;text-align:center;width:40px;font-size:10.5px;text-transform:uppercase;letter-spacing:0.05em;color:#ffffff;background:#0f172a;">#</th>
                  <th style="border:1px solid #0f172a;padding:8px 9px;text-align:left;width:142px;font-size:10.5px;text-transform:uppercase;letter-spacing:0.05em;color:#ffffff;background:#0f172a;">Time Slot</th>
                  <th style="border:1px solid #0f172a;padding:8px 9px;text-align:left;width:110px;font-size:10.5px;text-transform:uppercase;letter-spacing:0.05em;color:#ffffff;background:#0f172a;">Days / Schedule</th>
                  <th style="border:1px solid #0f172a;padding:8px 9px;text-align:left;font-size:10.5px;text-transform:uppercase;letter-spacing:0.05em;color:#ffffff;background:#0f172a;">Subject</th>
                  <th style="border:1px solid #0f172a;padding:8px 9px;text-align:left;font-size:10.5px;text-transform:uppercase;letter-spacing:0.05em;color:#ffffff;background:#0f172a;">Faculty / Teacher</th>
                  <th style="border:1px solid #0f172a;padding:8px 9px;text-align:center;width:82px;font-size:10.5px;text-transform:uppercase;letter-spacing:0.05em;color:#ffffff;background:#0f172a;">Room</th>
                </tr>
              </thead>
              <tbody>
                ${sorted.map((r, idx) => `
                  <tr style="background:${idx % 2 === 1 ? "#f8fafc" : "#ffffff"};">
                    <td style="border:1px solid #cbd5e1;padding:9px 7px;text-align:center;font-weight:700;color:#475569;">${idx + 1}</td>
                    <td style="border:1px solid #cbd5e1;padding:9px 9px;font-weight:800;color:#0f172a;white-space:nowrap;">${EduSaaS.esc(this.formatTime12(r.start))} – ${EduSaaS.esc(this.formatTime12(r.end))}</td>
                    <td style="border:1px solid #cbd5e1;padding:9px 9px;font-weight:600;color:#334155;">${EduSaaS.esc(r.date || "Mon - Sat")}</td>
                    <td style="border:1px solid #cbd5e1;padding:9px 9px;font-weight:800;color:#1e3a8a;">${EduSaaS.esc(r.subject)}</td>
                    <td style="border:1px solid #cbd5e1;padding:9px 9px;color:#0f172a;font-weight:600;">${EduSaaS.esc(r.teacher || "—")}</td>
                    <td style="border:1px solid #cbd5e1;padding:9px 9px;text-align:center;font-weight:700;color:#334155;">${EduSaaS.esc(r.room || "—")}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>

            <div style="margin-top:6mm;padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:11px;color:#334155;line-height:1.65;">
              <b style="color:#0f172a;">Important Instructions / आवश्यक निर्देश:</b>
              <div style="margin-top:3px;">1. सभी विद्यार्थियों को क्लास शुरू होने से 10 मिनट पहले ID Card के साथ उपस्थित होना अनिवार्य है।</div>
              <div>2. किसी भी समय परिवर्तन या अतिरिक्त टेस्ट की सूचना Student App एवं Notice Board पर दी जाएगी।</div>
            </div>
          </div>

          <div style="margin-top:8mm;">
            <div style="display:flex;justify-content:space-between;align-items:flex-end;padding-top:5mm;border-top:1px dashed #cbd5e1;">
              <div style="font-size:10.5px;color:#475569;font-variant-numeric:tabular-nums;">
                <div><b>Total Classes:</b> ${sorted.length}</div>
                ${batchMeta?.teacher ? `<div style="margin-top:2px;"><b>Lead Teacher:</b> ${EduSaaS.esc(batchMeta.teacher)}</div>` : ""}
              </div>
              <div style="text-align:center;">
                <div style="min-width:48mm;border-top:1.2px solid #0f172a;padding-top:4px;">
                  <div style="font-size:11.5px;font-weight:800;color:#0f172a;">Director / Academic Head</div>
                  <div style="font-size:10px;color:#475569;margin-top:1px;">${EduSaaS.esc(m.name || "")}</div>
                </div>
              </div>
            </div>
            <div style="margin-top:4mm;padding-top:2.5mm;border-top:0.7px solid #e2e8f0;display:flex;justify-content:space-between;font-size:9.5px;color:#64748b;font-variant-numeric:tabular-nums;">
              <span>${EduSaaS.esc(m.name || "Coaching ERP")}${m.mobile ? " · Helpline: " + EduSaaS.esc(m.mobile) : ""}</span>
              <span>Batch Timetable · ${EduSaaS.esc(batchName)}</span>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  buildTimetableSheets(targetBatch = "ALL", isPreview = false) {
    const allRows = Object.values(EduSaaS.data.timetable || {});
    const batches = Object.values(EduSaaS.data.batches || {});
    const m = EduSaaS.tenantMeta || {};

    const grouped = {};
    allRows.forEach(r => {
      const bName = (r.batch || "General Batch").trim();
      if (targetBatch !== "ALL" && bName !== targetBatch) return;
      if (!grouped[bName]) grouped[bName] = [];
      grouped[bName].push(r);
    });

    const batchNames = Object.keys(grouped).sort((a, b) => a.localeCompare(b));
    if (!batchNames.length) return { html: "", count: 0 };

    const html = batchNames.map(bName => {
      const bMeta = batches.find(b => b.name === bName) || null;
      return this.buildBatchTimetableA4Page(bName, grouped[bName], bMeta, m, isPreview);
    }).join(isPreview ? `<div style="height:16px;"></div>` : "");

    return { html, count: batchNames.length };
  },

  previewBatchTimetable(batchName = "") {
    const target = batchName || this.ttBatchFilter || "ALL";
    const { html, count } = this.buildTimetableSheets(target, true);
    if (!count) return EduSaaS.toast(target === "ALL" ? "Koi class timetable scheduled nahi hai." : `"${target}" batch me abhi koi class scheduled nahi hai.`);

    EduSaaS.modal(
      target === "ALL" ? `A4 Timetable Preview — All Batches (${count} Sheets)` : `A4 Timetable Preview — ${target}`,
      `
        <div style="background:#f1f5f9;padding:12px;border-radius:10px;overflow-x:auto;">
          <div style="max-width:700px;margin:0 auto;">${html}</div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
          <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Close</button>
          <button class="btn btn-primary" onclick="EduSaaS.closeModal();AcadMod.printBatchTimetable('${EduSaaS.esc(target).replace(/'/g, "\\'")}')">
            <span class="material-icons-round">download</span> Download / Print A4 PDF
          </button>
        </div>
      `,
      "780px"
    );
  },

  printBatchTimetable(batchName = "") {
    const target = batchName || this.ttBatchFilter || "ALL";
    const { html, count } = this.buildTimetableSheets(target, false);
    if (!count) return EduSaaS.toast(target === "ALL" ? "Koi class timetable scheduled nahi hai." : `"${target}" batch me abhi koi class scheduled nahi hai.`);
    const title = target === "ALL" ? "Timetable-All-Batches" : `Timetable-${target}`;
    EduSaaS.printA4(html, title);
  },

  del(col, id) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/${col}/${id}`).remove().then(() => {
      EduSaaS.syncCountsToSuperAdmin();
      EduSaaS.log("RECORD_DELETED", `${col}/${id}`);
      EduSaaS.toast("Deleted");
    });
  },

  /* ---------------- RENDER: BATCH WORKSPACE ---------------- */
  renderBatchWorkspace(app, b) {
    const allStus = Object.values(app.data.students || {});
    const batchStus = allStus.filter(s => s.batch === b.name);
    const activeStus = batchStus.filter(s => s.status === "Active");
    const cap = Number(b.capacity || 60);
    const fillPct = Math.min(100, Math.round((activeStus.length / Math.max(1, cap)) * 100));
    const fillCls = fillPct >= 95 ? "full" : (fillPct >= 80 ? "warn" : "");

    const ttRows = Object.values(app.data.timetable || {})
      .filter(t => t.batch === b.name)
      .sort((a, c) => String(a.start || "").localeCompare(String(c.start || "")));

    const onlineExams = [
      ...Object.values(app.data.mcqTests || {}).filter(e => e.batch === b.name || e.batch === "ALL").map(e => ({ ...e, _kind: "Online CBT" })),
      ...Object.values(app.data.exams || {}).filter(e => e.batch === b.name || e.batch === "ALL").map(e => ({ ...e, _kind: "Exam" }))
    ];
    const offlineExams = Object.values(app.data.fullExams || {})
      .filter(e => e.batch === b.name)
      .map(e => ({ ...e, _kind: "Offline OMR" }));
    const allExams = [...offlineExams, ...onlineExams];

    // Today's attendance for this batch
    const todayAtt = (app.data.attendance || {})[app.today()] || {};
    let todayPresent = 0;
    let todayMarked = 0;
    activeStus.forEach(s => {
      const st = todayAtt[s.id];
      if (st) {
        todayMarked++;
        if (st === "P" || st === "Present" || st.status === "Present" || st.status === "P") todayPresent++;
      }
    });
    const attPct = todayMarked ? `${Math.round((todayPresent / todayMarked) * 100)}%` : "Not Marked";

    const code = this.getBatchCodeDisplay(b);
    const status = b.status || "Running";
    const statusCls = "st-" + status.toLowerCase();
    const safeBatchName = app.esc(b.name).replace(/'/g, "\\'");
    const safeCourseName = app.esc(b.course || "").replace(/'/g, "\\'");
    const subs = Array.isArray(b.subjectsList) && b.subjectsList.length
      ? b.subjectsList
      : String(b.subjects || "").split(",").map(x => x.trim()).filter(Boolean);
    const faculty = [b.teacher, ...(Array.isArray(b.coTeachers) ? b.coTeachers : [])].filter(Boolean);

    let tabBody = "";

    if (this.wsTab === "overview") {
      tabBody = `
        <div class="cp-kpi-grid">
          <div class="cp-kpi">
            <span class="cp-kpi-lbl">Active Students</span>
            <span class="cp-kpi-val">${activeStus.length} / ${cap}</span>
            <span class="cp-kpi-sub">${fillPct}% seats filled · ${Math.max(0, cap - activeStus.length)} left</span>
          </div>
          <div class="cp-kpi">
            <span class="cp-kpi-lbl">Today's Attendance</span>
            <span class="cp-kpi-val">${attPct}</span>
            <span class="cp-kpi-sub">${todayMarked ? `${todayPresent} present of ${todayMarked}` : "Mark in Attendance tab"}</span>
          </div>
          <div class="cp-kpi">
            <span class="cp-kpi-lbl">Scheduled Classes</span>
            <span class="cp-kpi-val">${ttRows.length}</span>
            <span class="cp-kpi-sub">${app.esc(b.daysLabel || this.formatDaysLabel(b.days))}</span>
          </div>
          <div class="cp-kpi">
            <span class="cp-kpi-lbl">Linked Exams</span>
            <span class="cp-kpi-val">${allExams.length}</span>
            <span class="cp-kpi-sub">${offlineExams.length} Offline · ${onlineExams.length} Online</span>
          </div>
        </div>

        <div class="grid-2">
          <div class="card">
            <div class="card-header">
              <div class="card-title">Batch Details &amp; Schedule</div>
              <button class="btn btn-outline btn-sm" onclick="AcadMod.openBatchModal('${b.id}')">Edit Details</button>
            </div>
            <div class="cp-batch-specs" style="border-top:none;padding-top:0;">
              <div><div class="cp-spec-lbl">Course</div><div class="cp-spec-val">${app.esc(b.course || "General")}</div></div>
              <div><div class="cp-spec-lbl">Batch Code</div><div class="cp-spec-val">${app.esc(code)}</div></div>
              <div><div class="cp-spec-lbl">Class Timing</div><div class="cp-spec-val">${app.esc(b.timing || "—")}</div></div>
              <div><div class="cp-spec-lbl">Class Days</div><div class="cp-spec-val">${app.esc(b.daysLabel || this.formatDaysLabel(b.days))}</div></div>
              <div><div class="cp-spec-lbl">Mode &amp; Room</div><div class="cp-spec-val">${app.esc(b.mode || "Offline")}${b.room ? ` · ${app.esc(b.room)}` : ""}</div></div>
              <div><div class="cp-spec-lbl">Start Date &amp; Branch</div><div class="cp-spec-val">${b.start ? app.formatDMY(b.start) : "—"} · ${app.esc(b.branch || "Main Branch")}</div></div>
            </div>
            <div style="margin-top:10px;font-size:12.5px;">
              <div class="cp-spec-lbl">Faculty</div>
              <div style="margin-top:3px;font-weight:600;color:var(--text);">${faculty.length ? faculty.map(f => app.esc(f)).join(" · ") : "Not assigned"}</div>
            </div>
            <div style="margin-top:10px;font-size:12.5px;">
              <div class="cp-spec-lbl">Subjects</div>
              <div style="margin-top:3px;color:#334155;">${subs.length ? subs.map(s => app.esc(s)).join(" · ") : "Inherited from Course"}</div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div class="card-title">Seat Capacity &amp; Quick Actions</div>
            </div>
            <div class="cp-cap-wrap" style="margin-bottom:14px;">
              <div class="cp-cap-head">
                <span style="font-weight:700;">Seat Utilization</span>
                <span><b>${activeStus.length}</b> / ${cap} (${fillPct}%)</span>
              </div>
              <div class="cp-cap-track"><div class="cp-cap-fill ${fillCls}" style="width:${fillPct}%;"></div></div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <button class="btn btn-primary btn-sm" onclick="if(window.StudentsMod){StudentsMod.openAddModal('',{course:'${safeCourseName}',batch:'${safeBatchName}'})}">
                <span class="material-icons-round">person_add</span> Enroll New Student
              </button>
              <button class="btn btn-outline btn-sm" onclick="AcadMod.openEnrollExistingModal('${b.id}')">
                <span class="material-icons-round">group_add</span> Move Existing Student
              </button>
              <button class="btn btn-outline btn-sm" onclick="AcadMod.openTimetableModal('','${safeBatchName}')">
                <span class="material-icons-round">event</span> Schedule Class
              </button>
              <button class="btn btn-outline btn-sm" onclick="AcadMod.previewBatchTimetable('${safeBatchName}')">
                <span class="material-icons-round">print</span> A4 Timetable PDF
              </button>
              <button class="btn btn-outline btn-sm" onclick="AcadMod.shareBatchAdmissionLink('${b.id}')">
                <span class="material-icons-round">share</span> Copy Admission Link
              </button>
              <button class="btn btn-outline btn-sm" onclick="EduSaaS.switchTab('attendance')">
                <span class="material-icons-round">fact_check</span> Mark Attendance
              </button>
            </div>
          </div>
        </div>
      `;
    } else if (this.wsTab === "students") {
      tabBody = `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Batch Students (${activeStus.length} Active / ${batchStus.length} Total)</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" onclick="AcadMod.openEnrollExistingModal('${b.id}')">+ Move Existing</button>
              <button class="btn btn-primary btn-sm" onclick="if(window.StudentsMod){StudentsMod.openAddModal('',{course:'${safeCourseName}',batch:'${safeBatchName}'})}">+ Enroll New Student</button>
            </div>
          </div>
          <div class="cp-filter-bar">
            <input class="input cp-search" id="cpWsStuSearch" placeholder="Search by name, roll no or mobile..." value="${app.esc(this.wsStuSearch)}" oninput="AcadMod.onWsStuSearchInput(this.value)" />
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Roll No</th><th>Student</th><th>Mobile</th><th>Fees (Paid / Total)</th><th>Status</th><th>Action</th></tr></thead>
              <tbody id="cpWsStuBody">
                ${batchStus.map(s => {
                  const total = Math.max(0, Number(s.totalFee || 0) - Number(s.discount || 0));
                  const paid = Number(s.paidFee || 0);
                  const due = Math.max(0, total - paid);
                  const hay = `${s.admNo || ""} ${s.name || ""} ${s.mobile || ""} ${s.father || ""}`;
                  const show = !this.wsStuSearch || hay.toLowerCase().includes(this.wsStuSearch.toLowerCase());
                  return `<tr data-search="${app.esc(hay)}" style="${show ? "" : "display:none;"}">
                    <td style="font-variant-numeric:tabular-nums;font-weight:700;">#${app.esc(s.admNo || "-")}</td>
                    <td><b>${app.esc(s.name)}</b>${s.father ? `<div style="font-size:11px;color:var(--muted);">S/O ${app.esc(s.father)}</div>` : ""}</td>
                    <td style="font-variant-numeric:tabular-nums;">${app.esc(s.mobile || "—")}</td>
                    <td style="font-variant-numeric:tabular-nums;">
                      <b>₹${paid.toLocaleString("en-IN")}</b> / ₹${total.toLocaleString("en-IN")}
                      ${due > 0 ? `<div style="font-size:11px;color:var(--danger);font-weight:600;">Due: ₹${due.toLocaleString("en-IN")}</div>` : `<div style="font-size:11px;color:var(--success);font-weight:600;">Clear</div>`}
                    </td>
                    <td><span class="cp-status-txt st-${(s.status || "Active").toLowerCase()}">${app.esc(s.status || "Active")}</span></td>
                    <td style="display:flex;gap:6px;">
                      <button class="btn btn-outline btn-sm" onclick="if(window.StudentsMod){StudentsMod.openAddModal('${s.id}')}">Edit</button>
                      <button class="btn btn-outline btn-sm" onclick="AcadMod.openTransferStudentModal('${s.id}')">Transfer</button>
                    </td>
                  </tr>`;
                }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:24px;">Is batch me abhi koi student enrolled nahi hai.</td></tr>`}
                <tr id="cpWsStuEmptyFilter" style="display:none;"><td colspan="6" style="text-align:center;color:var(--muted);padding:20px;">No matching students found.</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else if (this.wsTab === "timetable") {
      tabBody = `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Batch Class Timetable (${ttRows.length})</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" onclick="AcadMod.previewBatchTimetable('${safeBatchName}')">Preview A4</button>
              <button class="btn btn-outline btn-sm" onclick="AcadMod.printBatchTimetable('${safeBatchName}')">Download A4 PDF</button>
              <button class="btn btn-primary btn-sm" onclick="AcadMod.openTimetableModal('','${safeBatchName}')">+ Schedule Class</button>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Time Slot</th><th>Days</th><th>Subject</th><th>Teacher</th><th>Room</th><th>Action</th></tr></thead>
              <tbody>
                ${ttRows.map(t => `<tr>
                  <td style="font-variant-numeric:tabular-nums;font-weight:700;">${app.esc(this.formatTime12(t.start))} – ${app.esc(this.formatTime12(t.end))}</td>
                  <td>${app.esc(t.date || "Mon – Sat")}</td>
                  <td><b>${app.esc(t.subject)}</b></td>
                  <td>${app.esc(t.teacher || "—")}</td>
                  <td>${app.esc(t.room || "—")}</td>
                  <td style="display:flex;gap:6px;">
                    <button class="btn btn-outline btn-sm" onclick="AcadMod.openTimetableModal('${t.id}')">Edit</button>
                    <button class="btn btn-danger btn-sm" onclick="AcadMod.confirmDeleteRecord('timetable','${t.id}','${app.esc(t.subject).replace(/'/g, "\\'")}')">Del</button>
                  </td>
                </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:24px;">Is batch ke liye abhi koi class schedule nahi hai.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else {
      tabBody = `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Batch Exams &amp; Tests (${allExams.length})</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" onclick="EduSaaS.switchTab('attendance')">Open Attendance</button>
              <button class="btn btn-primary btn-sm" onclick="EduSaaS.switchTab('exams')">Open Exam Center</button>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Exam / Test Title</th><th>Mode</th><th>Date</th><th>Max Marks</th><th>Status</th></tr></thead>
              <tbody>
                ${allExams.map(ex => `<tr>
                  <td><b>${app.esc(ex.title || ex.name || "Untitled Exam")}</b></td>
                  <td>${app.esc(ex._kind)}</td>
                  <td style="font-variant-numeric:tabular-nums;">${ex.date ? app.formatDMY(ex.date) : "—"}</td>
                  <td style="font-variant-numeric:tabular-nums;font-weight:700;">${Number(ex.totalMarks || ex.maxMarks || 0) || "—"}</td>
                  <td>${app.esc(ex.status || "Scheduled")}</td>
                </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:24px;">Is batch se koi exam abhi linked nahi hai.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    return `
      <div class="cp-ws-head">
        <div class="cp-ws-top">
          <div>
            <button class="btn btn-outline btn-sm" style="margin-bottom:10px;" onclick="AcadMod.closeBatchWorkspace()">
              <span class="material-icons-round">arrow_back</span> All Batches
            </button>
            <div class="cp-ws-title-row">
              <h2 class="cp-ws-title">${app.esc(b.name)}</h2>
              <button type="button" class="cp-code-btn" title="Copy Batch Code" onclick="AcadMod.copyBatchCode('${app.esc(code).replace(/'/g, "\\'")}')">
                ${app.esc(code)} <span class="material-icons-round">content_copy</span>
              </button>
              <span class="cp-status-txt ${statusCls}">${app.esc(status)}</span>
            </div>
            <div class="cp-meta-line" style="margin-top:4px;">
              ${app.esc(b.course || "General")} · ${app.esc(b.mode || "Offline")} · ${app.esc(b.timing || "Timing TBD")} · ${app.esc(b.daysLabel || this.formatDaysLabel(b.days))}
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-outline btn-sm" onclick="AcadMod.shareBatchAdmissionLink('${b.id}')">
              <span class="material-icons-round">share</span> Share Link
            </button>
            <button class="btn btn-outline btn-sm" onclick="AcadMod.openBatchModal('${b.id}')">Edit Batch</button>
            <button class="btn btn-primary btn-sm" onclick="if(window.StudentsMod){StudentsMod.openAddModal('',{course:'${safeCourseName}',batch:'${safeBatchName}'})}">+ Add Student</button>
          </div>
        </div>

        <div class="cp-ws-tabs" role="tablist">
          <button type="button" class="cp-ws-tab ${this.wsTab === "overview" ? "active" : ""}" onclick="AcadMod.setWsTab('overview')">Overview</button>
          <button type="button" class="cp-ws-tab ${this.wsTab === "students" ? "active" : ""}" onclick="AcadMod.setWsTab('students')">Students <span class="cp-ws-tab-cnt">(${activeStus.length})</span></button>
          <button type="button" class="cp-ws-tab ${this.wsTab === "timetable" ? "active" : ""}" onclick="AcadMod.setWsTab('timetable')">Timetable <span class="cp-ws-tab-cnt">(${ttRows.length})</span></button>
          <button type="button" class="cp-ws-tab ${this.wsTab === "activity" ? "active" : ""}" onclick="AcadMod.setWsTab('activity')">Exams &amp; Attendance <span class="cp-ws-tab-cnt">(${allExams.length})</span></button>
        </div>
      </div>
      ${tabBody}
    `;
  }
};

/* =========================================================================
   MODULE REGISTRATION: COURSES (3), BATCHES (4), TEACHERS (5), TIMETABLE (7)
   ========================================================================= */
EduSaaS.registerModule({
  id: "courses", title: "Courses & Subjects", shortTitle: "Courses", icon: "menu_book", featureKey: null, order: 3,
  render(el, app) {
    const allCourses = Object.values(app.data.courses || {});
    const allBatches = Object.values(app.data.batches || {});
    const allStus = Object.values(app.data.students || {});

    const activeCourses = allCourses.filter(c => (c.status || "Active") === "Active");
    const activeStudents = allStus.filter(s => s.status === "Active");
    const categories = Array.from(new Set(allCourses.map(c => c.category || "General").filter(Boolean))).sort();

    const filtered = allCourses.filter(c => {
      if (AcadMod.courseStatusFilter !== "ALL" && (c.status || "Active") !== AcadMod.courseStatusFilter) return false;
      if (AcadMod.courseCatFilter !== "ALL" && (c.category || "General") !== AcadMod.courseCatFilter) return false;
      return true;
    });

    const cardsHtml = filtered.map(c => {
      const bCount = allBatches.filter(b => b.course === c.name).length;
      const sCount = activeStudents.filter(s => s.course === c.name).length;
      const fee = Number(c.fee || 0);
      const mrp = Number(c.mrp || 0);
      const offPct = mrp > fee && fee >= 0 ? Math.round(((mrp - fee) / mrp) * 100) : 0;
      const subs = Array.isArray(c.subjectsList) && c.subjectsList.length
        ? c.subjectsList
        : String(c.subjects || "").split(",").map(x => x.trim()).filter(Boolean);
      const status = c.status || "Active";
      const stCls = "st-" + status.toLowerCase();
      const grad = AcadMod.COVER_THEMES[c.coverTheme || "indigo"] || AcadMod.COVER_THEMES.indigo;
      const hay = `${c.name || ""} ${c.category || ""} ${c.duration || ""} ${subs.join(" ")} ${c.description || ""}`;
      const show = !AcadMod.courseSearch || hay.toLowerCase().includes(AcadMod.courseSearch.toLowerCase());
      const safeCourseName = app.esc(c.name).replace(/'/g, "\\'");

      return `
        <article class="cp-course-card" data-search="${app.esc(hay)}" style="${show ? "" : "display:none;"}">
          <div class="cp-cover" style="background:${grad};">
            ${c.coverUrl ? `<img src="${app.esc(c.coverUrl)}" referrerpolicy="no-referrer" alt="${app.esc(c.name)}" onerror="this.style.display='none'" />` : ""}
            <div class="cp-cover-scrim"></div>
            <div class="cp-cover-meta">
              <span class="cp-cover-cat">${app.esc(c.category || "General")}</span>
              <span class="cp-cover-status ${stCls}">${app.esc(status)}</span>
            </div>
          </div>

          <div class="cp-course-body">
            <h3 class="cp-course-title">${app.esc(c.name)}</h3>
            <div class="cp-meta-line">
              ${app.esc(c.duration || "1 Year")} · ${bCount} Batch${bCount === 1 ? "" : "es"} · ${sCount} Student${sCount === 1 ? "" : "s"}
            </div>
            ${c.description ? `<div class="cp-course-desc">${app.esc(c.description)}</div>` : ""}
            <div class="cp-sub-list">
              <span style="color:var(--muted);font-weight:600;">Subjects:</span>
              ${subs.length ? subs.slice(0, 6).map(s => app.esc(s)).join(" · ") + (subs.length > 6 ? ` +${subs.length - 6} more` : "") : "Not added"}
            </div>
            <div class="cp-price-row">
              <span class="cp-price-now">${fee > 0 ? `₹${fee.toLocaleString("en-IN")}` : "Free"}</span>
              ${mrp > fee ? `<span class="cp-price-mrp">₹${mrp.toLocaleString("en-IN")}</span>` : ""}
              ${offPct > 0 ? `<span class="cp-price-off">${offPct}% OFF</span>` : ""}
              <span class="cp-price-mode">${app.esc(c.feeMode || "One-Time")}</span>
            </div>
          </div>

          <div class="cp-card-foot">
            <button class="btn btn-outline btn-sm" onclick="AcadMod.openBatchModal('','${safeCourseName}')">+ Add Batch</button>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-outline btn-sm" onclick="AcadMod.openCourseModal('${c.id}')">Edit</button>
              <button class="btn btn-danger btn-sm" onclick="AcadMod.confirmDeleteCourse('${c.id}')">Delete</button>
            </div>
          </div>
        </article>
      `;
    }).join("");

    const tableHtml = `
      <div class="table-wrap">
        <table>
          <thead><tr><th>Course</th><th>Category &amp; Duration</th><th>Fee / MRP</th><th>Batches &amp; Students</th><th>Status</th><th>Action</th></tr></thead>
          <tbody id="cpCoursesHost">
            ${filtered.map(c => {
              const bCount = allBatches.filter(b => b.course === c.name).length;
              const sCount = activeStudents.filter(s => s.course === c.name).length;
              const fee = Number(c.fee || 0);
              const mrp = Number(c.mrp || 0);
              const hay = `${c.name || ""} ${c.category || ""} ${c.duration || ""} ${c.subjects || ""}`;
              const show = !AcadMod.courseSearch || hay.toLowerCase().includes(AcadMod.courseSearch.toLowerCase());
              const safeCourseName = app.esc(c.name).replace(/'/g, "\\'");
              return `<tr data-search="${app.esc(hay)}" style="${show ? "" : "display:none;"}">
                <td><b>${app.esc(c.name)}</b><div style="font-size:11.5px;color:var(--muted);">${app.esc((c.subjects || "").slice(0, 70))}</div></td>
                <td>${app.esc(c.category || "General")}<div style="font-size:11.5px;color:var(--muted);">${app.esc(c.duration || "1 Year")}</div></td>
                <td style="font-variant-numeric:tabular-nums;"><b>₹${fee.toLocaleString("en-IN")}</b>${mrp > fee ? ` <span style="font-size:11px;color:var(--muted);text-decoration:line-through;">₹${mrp.toLocaleString("en-IN")}</span>` : ""}</td>
                <td style="font-variant-numeric:tabular-nums;"><b>${bCount}</b> Batches · <b>${sCount}</b> Students</td>
                <td><span class="cp-status-txt st-${(c.status || "Active").toLowerCase()}">${app.esc(c.status || "Active")}</span></td>
                <td style="display:flex;gap:6px;">
                  <button class="btn btn-outline btn-sm" onclick="AcadMod.openBatchModal('','${safeCourseName}')">+ Batch</button>
                  <button class="btn btn-outline btn-sm" onclick="AcadMod.openCourseModal('${c.id}')">Edit</button>
                  <button class="btn btn-danger btn-sm" onclick="AcadMod.confirmDeleteCourse('${c.id}')">Del</button>
                </td>
              </tr>`;
            }).join("")}
            <tr id="cpCourseEmptyFilter" style="display:none;"><td colspan="6" style="text-align:center;color:var(--muted);padding:20px;">No courses match your search.</td></tr>
          </tbody>
        </table>
      </div>
    `;

    el.innerHTML = `
      <div class="cp-kpi-grid">
        <div class="cp-kpi">
          <span class="cp-kpi-lbl">Total Courses</span>
          <span class="cp-kpi-val">${allCourses.length}</span>
          <span class="cp-kpi-sub">${activeCourses.length} live for admission</span>
        </div>
        <div class="cp-kpi">
          <span class="cp-kpi-lbl">Active Batches</span>
          <span class="cp-kpi-val">${allBatches.filter(b => (b.status || "Running") !== "Archived").length}</span>
          <span class="cp-kpi-sub">${allBatches.length} total batches</span>
        </div>
        <div class="cp-kpi">
          <span class="cp-kpi-lbl">Enrolled Students</span>
          <span class="cp-kpi-val">${activeStudents.length}</span>
          <span class="cp-kpi-sub">Active across courses</span>
        </div>
        <div class="cp-kpi">
          <span class="cp-kpi-lbl">Categories</span>
          <span class="cp-kpi-val">${categories.length}</span>
          <span class="cp-kpi-sub">Course tracks</span>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">Course Catalog &amp; Subjects</div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <div class="seg-bar">
              <button type="button" class="seg-pill ${AcadMod.courseViewMode === "cards" ? "active" : ""}" onclick="AcadMod.courseViewMode='cards';EduSaaS.renderAll()">Cards</button>
              <button type="button" class="seg-pill ${AcadMod.courseViewMode === "table" ? "active" : ""}" onclick="AcadMod.courseViewMode='table';EduSaaS.renderAll()">Table</button>
            </div>
            <button class="btn btn-primary btn-sm" onclick="AcadMod.openCourseModal()">+ Create Course</button>
          </div>
        </div>

        <div class="cp-filter-bar">
          <input class="input cp-search" id="cpCourseSearch" placeholder="Search course, category or subject..." value="${app.esc(AcadMod.courseSearch)}" oninput="AcadMod.onCourseSearchInput(this.value)" />
          <select style="min-width:155px;" onchange="AcadMod.courseCatFilter=this.value;EduSaaS.renderAll()">
            <option value="ALL" ${AcadMod.courseCatFilter === "ALL" ? "selected" : ""}>All Categories</option>
            ${categories.map(cat => `<option value="${app.esc(cat)}" ${AcadMod.courseCatFilter === cat ? "selected" : ""}>${app.esc(cat)}</option>`).join("")}
          </select>
          <select style="min-width:130px;" onchange="AcadMod.courseStatusFilter=this.value;EduSaaS.renderAll()">
            <option value="ALL" ${AcadMod.courseStatusFilter === "ALL" ? "selected" : ""}>All Status</option>
            <option value="Active" ${AcadMod.courseStatusFilter === "Active" ? "selected" : ""}>Active</option>
            <option value="Draft" ${AcadMod.courseStatusFilter === "Draft" ? "selected" : ""}>Draft</option>
            <option value="Inactive" ${AcadMod.courseStatusFilter === "Inactive" ? "selected" : ""}>Inactive</option>
          </select>
        </div>

        ${!filtered.length
          ? `<div style="text-align:center;padding:34px 16px;color:var(--muted);">
               <div style="font-weight:700;color:var(--text);margin-bottom:4px;">No courses found</div>
               <div style="font-size:12.5px;margin-bottom:12px;">Create your first Course with MRP/Offer Fee, Subjects, and Cover Banner.</div>
               <button class="btn btn-primary btn-sm" onclick="AcadMod.openCourseModal()">+ Create Course</button>
             </div>`
          : (AcadMod.courseViewMode === "table"
            ? tableHtml
            : `<div class="cp-course-grid" id="cpCoursesHost">${cardsHtml}</div>
               <div id="cpCourseEmptyFilter" style="display:none;text-align:center;padding:24px;color:var(--muted);">No courses match your search.</div>`)
        }
      </div>
    `;
  }
});

EduSaaS.registerModule({
  id: "batches", title: "Batches", shortTitle: "Batches", icon: "layers", featureKey: null, order: 4,
  render(el, app) {
    // Workspace view when a batch is opened
    if (AcadMod.batchView === "workspace" && AcadMod.activeBatchId) {
      const b = (app.data.batches || {})[AcadMod.activeBatchId];
      if (b) {
        el.innerHTML = AcadMod.renderBatchWorkspace(app, b);
        return;
      }
      AcadMod.batchView = "list";
      AcadMod.activeBatchId = "";
    }

    const stus = Object.values(app.data.students || {});
    const activeStus = stus.filter(s => s.status === "Active");
    const allBatches = Object.values(app.data.batches || {});
    const courseNames = Array.from(new Set([
      ...Object.values(app.data.courses || {}).map(c => c.name),
      ...allBatches.map(b => b.course)
    ].filter(Boolean))).sort();

    const totalSeats = allBatches.reduce((sum, b) => sum + Number(b.capacity || 60), 0);
    const runningCount = allBatches.filter(b => (b.status || "Running") === "Running").length;

    const filtered = allBatches.filter(b => {
      if (AcadMod.batchCourseFilter !== "ALL" && b.course !== AcadMod.batchCourseFilter) return false;
      if (AcadMod.batchStatusFilter !== "ALL" && (b.status || "Running") !== AcadMod.batchStatusFilter) return false;
      return true;
    });

    const cardsHtml = filtered.map(b => {
      const cnt = activeStus.filter(s => s.batch === b.name).length;
      const cap = Math.max(1, Number(b.capacity || 60));
      const pct = Math.min(100, Math.round((cnt / cap) * 100));
      const fillCls = pct >= 95 ? "full" : (pct >= 80 ? "warn" : "");
      const code = AcadMod.getBatchCodeDisplay(b);
      const status = b.status || "Running";
      const daysLbl = b.daysLabel || AcadMod.formatDaysLabel(b.days);
      const faculty = [b.teacher, ...(Array.isArray(b.coTeachers) ? b.coTeachers : [])].filter(Boolean);
      const hay = `${b.name || ""} ${code} ${b.course || ""} ${b.teacher || ""} ${b.timing || ""} ${b.branch || ""} ${b.mode || ""}`;
      const show = !AcadMod.batchSearch || hay.toLowerCase().includes(AcadMod.batchSearch.toLowerCase());

      return `
        <article class="cp-batch-card" data-search="${app.esc(hay)}" style="${show ? "" : "display:none;"}">
          <div class="cp-batch-top">
            <div style="min-width:0;">
              <h3 class="cp-batch-name" onclick="AcadMod.openBatchWorkspace('${b.id}')">${app.esc(b.name)}</h3>
              <div class="cp-meta-line" style="margin-top:2px;">
                ${app.esc(b.course || "General")} · <span class="cp-status-txt st-${status.toLowerCase()}">${app.esc(status)}</span>
              </div>
            </div>
            <button type="button" class="cp-code-btn" title="Copy Batch Code" onclick="AcadMod.copyBatchCode('${app.esc(code).replace(/'/g, "\\'")}')">
              ${app.esc(code)} <span class="material-icons-round">content_copy</span>
            </button>
          </div>

          <div class="cp-batch-specs">
            <div>
              <div class="cp-spec-lbl">Timing</div>
              <div class="cp-spec-val">${app.esc(b.timing || "—")}</div>
            </div>
            <div>
              <div class="cp-spec-lbl">Days</div>
              <div class="cp-spec-val">${app.esc(daysLbl)}</div>
            </div>
            <div>
              <div class="cp-spec-lbl">Mode &amp; Room</div>
              <div class="cp-spec-val">${app.esc(b.mode || "Offline")}${b.room ? ` · ${app.esc(b.room)}` : ""}</div>
            </div>
            <div>
              <div class="cp-spec-lbl">Faculty</div>
              <div class="cp-spec-val">${faculty.length ? app.esc(faculty.slice(0, 2).join(", ")) + (faculty.length > 2 ? ` +${faculty.length - 2}` : "") : "Staff"}</div>
            </div>
          </div>

          <div class="cp-cap-wrap">
            <div class="cp-cap-head">
              <span style="color:var(--muted);font-weight:600;">Seats Filled${b.branch && b.branch !== "Main Branch" ? ` · ${app.esc(b.branch)}` : ""}</span>
              <span><b>${cnt}</b> / ${cap} (${pct}%)</span>
            </div>
            <div class="cp-cap-track"><div class="cp-cap-fill ${fillCls}" style="width:${pct}%;"></div></div>
          </div>

          <div class="cp-batch-foot">
            <button class="btn btn-primary btn-sm" onclick="AcadMod.openBatchWorkspace('${b.id}')">Open Workspace →</button>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-outline btn-sm" title="Copy Admission Link" onclick="AcadMod.shareBatchAdmissionLink('${b.id}')">
                <span class="material-icons-round">share</span>
              </button>
              <button class="btn btn-outline btn-sm" onclick="AcadMod.openBatchModal('${b.id}')">Edit</button>
              <button class="btn btn-danger btn-sm" onclick="AcadMod.confirmDeleteBatch('${b.id}')">Del</button>
            </div>
          </div>
        </article>
      `;
    }).join("");

    el.innerHTML = `
      <div class="cp-kpi-grid">
        <div class="cp-kpi">
          <span class="cp-kpi-lbl">Total Batches</span>
          <span class="cp-kpi-val">${allBatches.length}</span>
          <span class="cp-kpi-sub">${runningCount} currently running</span>
        </div>
        <div class="cp-kpi">
          <span class="cp-kpi-lbl">Enrolled Students</span>
          <span class="cp-kpi-val">${activeStus.length}</span>
          <span class="cp-kpi-sub">Across active batches</span>
        </div>
        <div class="cp-kpi">
          <span class="cp-kpi-lbl">Total Capacity</span>
          <span class="cp-kpi-val">${totalSeats}</span>
          <span class="cp-kpi-sub">${Math.max(0, totalSeats - activeStus.length)} open seats</span>
        </div>
        <div class="cp-kpi">
          <span class="cp-kpi-lbl">Avg Occupancy</span>
          <span class="cp-kpi-val">${totalSeats ? Math.min(100, Math.round((activeStus.length / totalSeats) * 100)) : 0}%</span>
          <span class="cp-kpi-sub">Seat utilization</span>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">Batches &amp; Workspaces</div>
          <button class="btn btn-primary btn-sm" onclick="AcadMod.openBatchModal()">+ Create Batch</button>
        </div>

        <div class="cp-filter-bar">
          <input class="input cp-search" id="cpBatchSearch" placeholder="Search batch name, code, course or teacher..." value="${app.esc(AcadMod.batchSearch)}" oninput="AcadMod.onBatchSearchInput(this.value)" />
          <select style="min-width:165px;" onchange="AcadMod.batchCourseFilter=this.value;EduSaaS.renderAll()">
            <option value="ALL" ${AcadMod.batchCourseFilter === "ALL" ? "selected" : ""}>All Courses</option>
            ${courseNames.map(cn => `<option value="${app.esc(cn)}" ${AcadMod.batchCourseFilter === cn ? "selected" : ""}>${app.esc(cn)}</option>`).join("")}
          </select>
          <select style="min-width:135px;" onchange="AcadMod.batchStatusFilter=this.value;EduSaaS.renderAll()">
            <option value="ALL" ${AcadMod.batchStatusFilter === "ALL" ? "selected" : ""}>All Status</option>
            ${["Running", "Upcoming", "Completed", "Archived"].map(st => `<option value="${st}" ${AcadMod.batchStatusFilter === st ? "selected" : ""}>${st}</option>`).join("")}
          </select>
        </div>

        ${!filtered.length
          ? `<div style="text-align:center;padding:34px 16px;color:var(--muted);">
               <div style="font-weight:700;color:var(--text);margin-bottom:4px;">No batches found</div>
               <div style="font-size:12.5px;margin-bottom:12px;">Create a Batch with unique Batch Code, Class Days, Timing &amp; Capacity.</div>
               <button class="btn btn-primary btn-sm" onclick="AcadMod.openBatchModal()">+ Create Batch</button>
             </div>`
          : `<div class="cp-batch-grid" id="cpBatchesHost">${cardsHtml}</div>
             <div id="cpBatchEmptyFilter" style="display:none;text-align:center;padding:24px;color:var(--muted);">No batches match your search.</div>`
        }
      </div>
    `;
  }
});

EduSaaS.registerModule({
  id: "teachers", title: "Teachers", shortTitle: "Teachers", icon: "person_pin", featureKey: null, order: 5,
  render(el, app) {
    const list = Object.values(app.data.teachers || {});
    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title">Subject-Wise Teachers &amp; Batch Mapping</div>
          <button class="btn btn-primary btn-sm" onclick="AcadMod.openTeacherModal()">+ Add Teacher</button>
        </div>
        <div class="toolbar">
          <input class="input" id="cpTeaSearch" placeholder="Search teacher, mobile or subject..." value="${app.esc(AcadMod.teaSearch)}" oninput="AcadMod.onTeacherSearchInput(this.value)" style="flex:1;" />
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Teacher</th><th>Mobile</th><th>Subjects</th><th>Batches</th><th>Salary</th><th>Status</th><th>Action</th></tr></thead>
          <tbody id="cpTeachersBody">
            ${list.map(t => {
              const subs = t.subjectsList || (t.subjects || "").split(",").map(x => x.trim()).filter(Boolean);
              const bts = t.assignedBatches || (t.batches || "").split(",").map(x => x.trim()).filter(Boolean);
              const hay = `${t.name || ""} ${t.mobile || ""} ${subs.join(" ")} ${bts.join(" ")}`;
              const show = !AcadMod.teaSearch || hay.toLowerCase().includes(AcadMod.teaSearch.toLowerCase());
              return `<tr data-search="${app.esc(hay)}" style="${show ? "" : "display:none;"}">
                <td><b>${app.esc(t.name)}</b></td><td style="font-variant-numeric:tabular-nums;">${app.esc(t.mobile)}</td>
                <td style="white-space:normal;">${subs.map(s => `<span class="mini-tag blue">${app.esc(s)}</span>`).join("")}</td>
                <td style="white-space:normal;">${bts.map(b => `<span class="mini-tag">${app.esc(b)}</span>`).join("") || "—"}</td>
                <td style="font-variant-numeric:tabular-nums;"><b>₹${Number(t.monthlySalary || 0).toLocaleString("en-IN")}</b></td>
                <td><span class="badge b-${(t.status || "active").toLowerCase() === "active" ? "active" : "due"}">${app.esc(t.status || "Active")}</span></td>
                <td>
                  <button class="btn btn-outline btn-sm" onclick="AcadMod.openTeacherModal('${t.id}')">Edit</button>
                  <button class="btn btn-danger btn-sm" onclick="AcadMod.confirmDeleteRecord('teachers','${t.id}','${app.esc(t.name).replace(/'/g, "\\'")}')">Del</button>
                </td>
              </tr>`;
            }).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);">No teachers added</td></tr>`}
            <tr id="cpTeaEmptyFilter" style="display:none;"><td colspan="7" style="text-align:center;color:var(--muted);padding:20px;">No matching teachers found.</td></tr>
          </tbody>
        </table></div>
      </div>`;
  }
});

EduSaaS.registerModule({
  id: "timetable", title: "Timetable", shortTitle: "Schedule", icon: "schedule", featureKey: null, order: 7,
  render(el, app) {
    const allList = Object.values(app.data.timetable || {});
    const batchSet = new Set(Object.values(app.data.batches || {}).map(b => b.name).filter(Boolean));
    allList.forEach(t => { if (t.batch) batchSet.add(t.batch); });
    const batchNames = Array.from(batchSet).sort((a, b) => a.localeCompare(b));

    if (AcadMod.ttBatchFilter !== "ALL" && !batchNames.includes(AcadMod.ttBatchFilter)) {
      AcadMod.ttBatchFilter = "ALL";
    }
    const selBatch = AcadMod.ttBatchFilter;
    const filtered = allList
      .filter(t => selBatch === "ALL" || t.batch === selBatch)
      .sort((a, b) => String(a.batch || "").localeCompare(String(b.batch || "")) || String(a.start || "").localeCompare(String(b.start || "")));

    el.innerHTML = `<div class="card">
      <div class="card-header">
        <div class="card-title">Class Schedule &amp; Batch-Wise Timetable</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-outline btn-sm" onclick="AcadMod.previewBatchTimetable()">
            <span class="material-icons-round">visibility</span> Preview A4
          </button>
          <button class="btn btn-outline btn-sm" onclick="AcadMod.printBatchTimetable()">
            <span class="material-icons-round">download</span> Download A4 PDF ${selBatch === "ALL" ? "(All Batches)" : `(${app.esc(selBatch)})`}
          </button>
          <button class="btn btn-primary btn-sm" onclick="AcadMod.openTimetableModal('', '${selBatch === "ALL" ? "" : app.esc(selBatch).replace(/'/g, "\\'")}')">+ Schedule Class</button>
        </div>
      </div>

      <div class="toolbar" style="align-items:center;justify-content:space-between;">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <select style="min-width:220px;" onchange="AcadMod.ttBatchFilter=this.value;EduSaaS.renderAll()">
            <option value="ALL" ${selBatch === "ALL" ? "selected" : ""}>All Batches (${allList.length} Classes)</option>
            ${batchNames.map(bName => {
              const cnt = allList.filter(x => x.batch === bName).length;
              return `<option value="${app.esc(bName)}" ${selBatch === bName ? "selected" : ""}>${app.esc(bName)} (${cnt})</option>`;
            }).join("")}
          </select>
          <span style="font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums;">
            ${filtered.length} Class${filtered.length === 1 ? "" : "es"} · ${selBatch === "ALL" ? "Each batch downloads on its own clean A4 page" : `Ready for ${app.esc(selBatch)} A4 PDF`}
          </span>
        </div>
      </div>

      <div class="table-wrap"><table>
        <thead><tr><th>Day / Schedule</th><th>Time Slot</th><th>Batch</th><th>Subject</th><th>Teacher</th><th>Room</th><th>Action</th></tr></thead>
        <tbody>${filtered.map(t => `<tr>
          <td><b>${app.esc(t.date)}</b></td>
          <td style="font-variant-numeric:tabular-nums;font-weight:600;">${app.esc(AcadMod.formatTime12(t.start))} – ${app.esc(AcadMod.formatTime12(t.end))}</td>
          <td><b>${app.esc(t.batch)}</b></td>
          <td><b>${app.esc(t.subject)}</b></td>
          <td>${app.esc(t.teacher)}</td>
          <td>${app.esc(t.room || "—")}</td>
          <td style="display:flex;gap:6px;">
            <button class="btn btn-outline btn-sm" title="Download this Batch A4 Timetable" onclick="AcadMod.printBatchTimetable('${app.esc(t.batch).replace(/'/g, "\\'")}')">A4 PDF</button>
            <button class="btn btn-outline btn-sm" onclick="AcadMod.openTimetableModal('${t.id}')">Edit</button>
            <button class="btn btn-danger btn-sm" onclick="AcadMod.confirmDeleteRecord('timetable','${t.id}','${app.esc(t.subject).replace(/'/g, "\\'")}')">Del</button>
          </td>
        </tr>`).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);">No classes scheduled${selBatch !== "ALL" ? ` for ${app.esc(selBatch)}` : ""} yet.</td></tr>`}</tbody>
      </table></div>
    </div>`;
  }
});
