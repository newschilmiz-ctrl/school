/* =========================================================================
   MODULE PACK 1: COURSES (3), BATCHES (4), TEACHERS (5) & TIMETABLE (7)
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
  teaSearch: "",
  ttBatchFilter: "ALL",

  formatTime12(val) {
    if (!val || !String(val).includes(":")) return val || "—";
    const [hRaw, mRaw] = String(val).split(":");
    const h = parseInt(hRaw, 10);
    if (Number.isNaN(h)) return val;
    const ampm = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 || 12;
    return `${String(h12).padStart(2, "0")}:${(mRaw || "00").slice(0, 2)} ${ampm}`;
  },

  getSubjectsPool() {
    const set = new Set(["Hindi", "English", "Mathematics", "Reasoning", "GK / GS", "History", "Political Science", "Geography", "Physics", "Chemistry", "Biology"]);
    Object.values(EduSaaS.data.courses || {}).forEach(c => {
      (c.subjects || "").split(",").map(x => x.trim()).filter(Boolean).forEach(s => set.add(s));
    });
    Object.values(EduSaaS.data.teachers || {}).forEach(t => {
      (t.subjectsList || (t.subjects || "").split(",")).map(x => x.trim()).filter(Boolean).forEach(s => set.add(s));
    });
    return Array.from(set);
  },

  /* ---------------- COURSES ---------------- */
  openCourseModal(editId = "") {
    if (!EduSaaS.canWrite()) return;
    const c = editId ? (EduSaaS.data.courses || {})[editId] : null;
    EduSaaS.modal(c ? "Edit Course" : "Create Course", `
      <input type="hidden" id="cmId" value="${EduSaaS.esc(editId)}" />
      <div class="form-grid">
        <div class="form-group"><label>Course Name *</label><input class="input" id="cmName" value="${EduSaaS.esc(c ? c.name : '')}" placeholder="SSC GD / Class 12th" /></div>
        <div class="form-group"><label>Duration</label><input class="input" id="cmDur" value="${EduSaaS.esc(c ? c.duration : '1 Year')}" /></div>
        <div class="form-group"><label>Course Fee (₹)</label><input type="number" class="input" id="cmFee" value="${c ? c.fee : 3500}" /></div>
        <div class="form-group"><label>Status</label>
          <select id="cmStatus">
            <option value="Active" ${!c || c.status === 'Active' ? 'selected' : ''}>Active</option>
            <option value="Inactive" ${c && c.status === 'Inactive' ? 'selected' : ''}>Inactive</option>
          </select>
        </div>
        <div class="form-group full"><label>Subjects (comma separated)</label><input class="input" id="cmSubs" value="${EduSaaS.esc(c ? c.subjects : 'Hindi, GK / GS, Mathematics, Reasoning')}" /></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="AcadMod.saveCourse()">Save Course</button>
      </div>
    `);
  },

  saveCourse() {
    if (!EduSaaS.canWrite()) return;
    const name = document.getElementById("cmName").value.trim();
    if (!name) return EduSaaS.toast("Course name zaroori hai");
    const id = document.getElementById("cmId").value || "CRS_" + Date.now();
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/courses/${id}`).set({
      id, name, duration: document.getElementById("cmDur").value.trim(),
      fee: Number(document.getElementById("cmFee").value || 0),
      subjects: document.getElementById("cmSubs").value.trim(),
      status: document.getElementById("cmStatus").value
    }).then(() => {
      EduSaaS.log("COURSE_SAVED", name);
      EduSaaS.closeModal();
      EduSaaS.toast("Course saved!");
    });
  },

  /* ---------------- BATCHES ---------------- */
  openBatchModal(editId = "") {
    if (!EduSaaS.canWrite()) return;
    const b = editId ? (EduSaaS.data.batches || {})[editId] : null;
    const courses = Object.values(EduSaaS.data.courses || {});
    const teachers = Object.values(EduSaaS.data.teachers || {});
    const branches = Object.values(EduSaaS.data.branches || {});
    EduSaaS.modal(b ? "Edit Batch" : "Create Batch", `
      <input type="hidden" id="bmId" value="${EduSaaS.esc(editId)}" />
      <div class="form-grid">
        <div class="form-group"><label>Batch Name *</label><input class="input" id="bmName" value="${EduSaaS.esc(b ? b.name : '')}" placeholder="Morning Target Batch" /></div>
        <div class="form-group"><label>Course</label><select id="bmCourse">${courses.map(c => `<option value="${EduSaaS.esc(c.name)}" ${b && b.course === c.name ? 'selected' : ''}>${EduSaaS.esc(c.name)}</option>`).join("") || '<option value="General">General</option>'}</select></div>
        <div class="form-group"><label>Timing *</label><input class="input" id="bmTime" value="${EduSaaS.esc(b ? b.timing : '07:00 AM - 09:00 AM')}" /></div>
        <div class="form-group"><label>Lead Teacher</label><select id="bmTea">${teachers.map(t => `<option value="${EduSaaS.esc(t.name)}" ${b && b.teacher === t.name ? 'selected' : ''}>${EduSaaS.esc(t.name)}</option>`).join("") || '<option value="Staff">Staff</option>'}</select></div>
        <div class="form-group"><label>Start Date</label><input type="date" class="input" id="bmStart" value="${b ? b.start : EduSaaS.today()}" /></div>
        <div class="form-group"><label>Capacity</label><input type="number" class="input" id="bmCap" value="${b ? b.capacity : 60}" /></div>
        ${branches.length ? `<div class="form-group full"><label>Branch</label><select id="bmBranch"><option value="Main Branch">Main Branch</option>${branches.map(br => `<option value="${EduSaaS.esc(br.name)}" ${b && b.branch === br.name ? 'selected' : ''}>${EduSaaS.esc(br.name)}</option>`).join("")}</select></div>` : `<input type="hidden" id="bmBranch" value="${EduSaaS.esc(b ? (b.branch || 'Main Branch') : 'Main Branch')}" />`}
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="AcadMod.saveBatch()">Save Batch</button>
      </div>
    `);
  },

  saveBatch() {
    if (!EduSaaS.canWrite()) return;
    const name = document.getElementById("bmName").value.trim();
    if (!name) return EduSaaS.toast("Batch name zaroori hai");
    const id = document.getElementById("bmId").value || "BAT_" + Date.now();
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/batches/${id}`).set({
      id, name, course: document.getElementById("bmCourse").value,
      timing: document.getElementById("bmTime").value.trim(),
      teacher: document.getElementById("bmTea").value,
      start: document.getElementById("bmStart").value,
      capacity: Number(document.getElementById("bmCap").value || 60),
      branch: document.getElementById("bmBranch")?.value || "Main Branch"
    }).then(() => {
      EduSaaS.log("BATCH_SAVED", name);
      EduSaaS.closeModal();
      EduSaaS.toast("Batch saved!");
    });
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
        <div class="form-group"><label>Teacher Name *</label><input class="input" id="tmName" value="${EduSaaS.esc(t ? t.name : '')}" placeholder="Vikash Sir" /></div>
        <div class="form-group"><label>Mobile *</label><input class="input" id="tmMobile" value="${EduSaaS.esc(t ? t.mobile : '')}" placeholder="98XXXXXXXX" /></div>
        <div class="form-group"><label>Teacher Email (Login ID) *</label><input type="email" class="input" id="tmEmail" value="${EduSaaS.esc(t ? t.email : '')}" placeholder="teacher@coaching.com" /></div>
        <div class="form-group"><label>Monthly Salary (₹)</label><input type="number" class="input" id="tmSalary" value="${t ? (t.monthlySalary || 0) : 12000}" /></div>
        <div class="form-group"><label>Status</label>
          <select id="tmStatus">
            <option value="Active" ${!t || t.status === 'Active' ? 'selected' : ''}>Active</option>
            <option value="On Leave" ${t && t.status === 'On Leave' ? 'selected' : ''}>On Leave</option>
            <option value="Inactive" ${t && t.status === 'Inactive' ? 'selected' : ''}>Inactive</option>
          </select>
        </div>
        <div class="form-group"><label>${t && t.passwordHash ? 'Reset Login Password (Blank = Keep Current)' : 'Set Login Password (Optional, min 6 chars)'}</label><input type="password" class="input" id="tmPwd" placeholder="${t && t.passwordHash ? 'Leave blank to keep existing' : 'Blank = Teacher uses Email OTP'}" autocomplete="new-password" /></div>
        <div class="form-group full">
          <label>1. Select Courses (Kis Course me padhayenge)</label>
          <div class="chip-grid">
            ${courses.map(c => `<label class="chk-chip"><input type="checkbox" class="tm-crs" value="${EduSaaS.esc(c.name)}" ${selCrs.includes(c.name) ? 'checked' : ''}/><span>${EduSaaS.esc(c.name)}</span></label>`).join("") || '<span style="font-size:12px;color:var(--muted);">Pehle Courses tab me Course banayein</span>'}
          </div>
        </div>
        <div class="form-group full">
          <label>2. Select Batches (Kis Batch me padhayenge)</label>
          <div class="chip-grid">
            ${batches.map(b => `<label class="chk-chip"><input type="checkbox" class="tm-bat" value="${EduSaaS.esc(b.name)}" ${selBts.includes(b.name) ? 'checked' : ''}/><span>${EduSaaS.esc(b.name)} (${EduSaaS.esc(b.timing)})</span></label>`).join("") || '<span style="font-size:12px;color:var(--muted);">Pehle Batches tab me Batch banayein</span>'}
          </div>
        </div>
        <div class="form-group full">
          <label>3. Select Subjects (Subject-Wise) *</label>
          <div class="chip-grid" id="tmSubGrid">
            ${subs.map(s => `<label class="chk-chip"><input type="checkbox" class="tm-sub" value="${EduSaaS.esc(s)}" ${selSubs.includes(s) ? 'checked' : ''}/><span>${EduSaaS.esc(s)}</span></label>`).join("")}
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

    EduSaaS.syncCountsToSuperAdmin();
    EduSaaS.log("TEACHER_SAVED", `${name} (${subjectsList.join(", ")})`);
    EduSaaS.closeModal();
    EduSaaS.toast("Teacher saved & synced for Email Login!");
  },

  /* ---------------- TIMETABLE ---------------- */
  openTimetableModal(editId = "") {
    if (!EduSaaS.canWrite()) return;
    const tt = editId ? (EduSaaS.data.timetable || {})[editId] : null;
    const batches = Object.values(EduSaaS.data.batches || {});
    const teachers = Object.values(EduSaaS.data.teachers || {});
    EduSaaS.modal(tt ? "Edit Class Schedule" : "Schedule Class", `
      <input type="hidden" id="ttmId" value="${EduSaaS.esc(editId)}" />
      <div class="form-grid">
        <div class="form-group"><label>Batch</label><select id="ttmBatch">${batches.map(b => `<option value="${EduSaaS.esc(b.name)}" ${tt && tt.batch === b.name ? 'selected' : ''}>${EduSaaS.esc(b.name)}</option>`).join("") || '<option value="Morning Batch">Morning Batch</option>'}</select></div>
        <div class="form-group"><label>Teacher</label><select id="ttmTea">${teachers.map(t => `<option value="${EduSaaS.esc(t.name)}" ${tt && tt.teacher === t.name ? 'selected' : ''}>${EduSaaS.esc(t.name)}</option>`).join("") || '<option value="Teacher">Teacher</option>'}</select></div>
        <div class="form-group"><label>Subject *</label><input class="input" id="ttmSub" value="${EduSaaS.esc(tt ? tt.subject : '')}" placeholder="Mathematics / Polity" /></div>
        <div class="form-group"><label>Day / Date *</label><input class="input" id="ttmDate" value="${EduSaaS.esc(tt ? tt.date : 'Mon - Sat')}" /></div>
        <div class="form-group"><label>Start Time</label><input type="time" class="input" id="ttmStart" value="${EduSaaS.esc(tt ? tt.start : '07:00')}" /></div>
        <div class="form-group"><label>End Time</label><input type="time" class="input" id="ttmEnd" value="${EduSaaS.esc(tt ? tt.end : '08:00')}" /></div>
        <div class="form-group full"><label>Room No</label><input class="input" id="ttmRoom" value="${EduSaaS.esc(tt ? tt.room : '')}" placeholder="Hall 1" /></div>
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
                <div style="font-weight:800;color:#0f172a;margin-top:2px;">${EduSaaS.esc(batchName)}</div>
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
                  <tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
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
  }
};

/* Register in Clean Logical Sequence: Courses (3) -> Batches (4) -> Teachers (5) -> [Students (6)] -> Timetable (7) */
EduSaaS.registerModule({
  id: "courses", title: "Courses & Subjects", shortTitle: "Courses", icon: "menu_book", featureKey: null, order: 3,
  render(el, app) {
    const list = Object.values(app.data.courses || {});
    el.innerHTML = `<div class="card">
      <div class="card-header"><div class="card-title">Courses & Subjects</div><button class="btn btn-primary btn-sm" onclick="AcadMod.openCourseModal()">+ Create Course</button></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Course</th><th>Duration</th><th>Fee</th><th>Subjects</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>${list.map(c => `<tr>
          <td><b>${app.esc(c.name)}</b></td><td>${app.esc(c.duration)}</td><td><b>₹${c.fee}</b></td>
          <td style="white-space:normal;">${(c.subjects || "").split(",").filter(Boolean).map(s => `<span class="mini-tag blue">${app.esc(s.trim())}</span>`).join("")}</td>
          <td><span class="badge b-${(c.status || 'active').toLowerCase()}">${app.esc(c.status || 'Active')}</span></td>
          <td><button class="btn btn-outline btn-sm" onclick="AcadMod.openCourseModal('${c.id}')">Edit</button> <button class="btn btn-danger btn-sm" onclick="AcadMod.del('courses','${c.id}')">Del</button></td>
        </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No courses yet</td></tr>`}</tbody>
      </table></div></div>`;
  }
});

EduSaaS.registerModule({
  id: "batches", title: "Batches", shortTitle: "Batches", icon: "layers", featureKey: null, order: 4,
  render(el, app) {
    const stus = Object.values(app.data.students || {});
    const list = Object.values(app.data.batches || {});
    el.innerHTML = `<div class="card">
      <div class="card-header"><div class="card-title">Batches & Timings</div><button class="btn btn-primary btn-sm" onclick="AcadMod.openBatchModal()">+ Create Batch</button></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Batch</th><th>Course</th><th>Timing</th><th>Lead Teacher</th><th>Students</th><th>Action</th></tr></thead>
        <tbody>${list.map(b => {
          const cnt = stus.filter(s => s.batch === b.name && s.status === "Active").length;
          return `<tr><td><b>${app.esc(b.name)}</b>${b.branch && b.branch !== 'Main Branch' ? `<div style="font-size:10.5px;color:var(--muted);">${app.esc(b.branch)}</div>` : ''}</td><td>${app.esc(b.course)}</td><td>${app.esc(b.timing)}</td><td>${app.esc(b.teacher)}</td><td><b>${cnt}</b> / ${b.capacity || 60}</td>
          <td><button class="btn btn-outline btn-sm" onclick="AcadMod.openBatchModal('${b.id}')">Edit</button> <button class="btn btn-danger btn-sm" onclick="AcadMod.del('batches','${b.id}')">Del</button></td></tr>`;
        }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No batches yet</td></tr>`}</tbody>
      </table></div></div>`;
  }
});

EduSaaS.registerModule({
  id: "teachers", title: "Teachers", shortTitle: "Teachers", icon: "person_pin", featureKey: null, order: 5,
  render(el, app) {
    const list = Object.values(app.data.teachers || {}).filter(t => `${t.name} ${t.mobile} ${t.subjects}`.toLowerCase().includes(AcadMod.teaSearch));
    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title">Subject-Wise Teachers & Batch Mapping</div>
          <button class="btn btn-primary btn-sm" onclick="AcadMod.openTeacherModal()">+ Add Teacher</button>
        </div>
        <div class="toolbar">
          <input class="input" placeholder="Search teacher or subject..." value="${app.esc(AcadMod.teaSearch)}" oninput="AcadMod.teaSearch=this.value.toLowerCase();EduSaaS.renderAll()" style="flex:1;" />
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Teacher</th><th>Mobile</th><th>Subjects</th><th>Batches</th><th>Salary</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${list.map(t => {
              const subs = t.subjectsList || (t.subjects || "").split(",").map(x => x.trim()).filter(Boolean);
              const bts = t.assignedBatches || (t.batches || "").split(",").map(x => x.trim()).filter(Boolean);
              return `<tr>
                <td><b>${app.esc(t.name)}</b></td><td>${app.esc(t.mobile)}</td>
                <td style="white-space:normal;">${subs.map(s => `<span class="mini-tag blue">${app.esc(s)}</span>`).join("")}</td>
                <td style="white-space:normal;">${bts.map(b => `<span class="mini-tag">${app.esc(b)}</span>`).join("") || "—"}</td>
                <td><b>₹${Number(t.monthlySalary || 0).toLocaleString("en-IN")}</b></td>
                <td><span class="badge b-${(t.status || 'active').toLowerCase() === 'active' ? 'active' : 'due'}">${app.esc(t.status || "Active")}</span></td>
                <td>
                  <button class="btn btn-outline btn-sm" onclick="AcadMod.openTeacherModal('${t.id}')">Edit</button>
                  <button class="btn btn-danger btn-sm" onclick="AcadMod.del('teachers','${t.id}')">Del</button>
                </td>
              </tr>`;
            }).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);">No teachers added</td></tr>`}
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
          <button class="btn btn-primary btn-sm" onclick="AcadMod.openTimetableModal()">+ Schedule Class</button>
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
            <button class="btn btn-danger btn-sm" onclick="AcadMod.del('timetable','${t.id}')">Del</button>
          </td>
        </tr>`).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);">No classes scheduled${selBatch !== "ALL" ? ` for ${app.esc(selBatch)}` : ""} yet.</td></tr>`}</tbody>
      </table></div>
    </div>`;
  }
});
