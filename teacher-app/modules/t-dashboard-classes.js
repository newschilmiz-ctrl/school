/* =========================================================================
   MODULE 1: DASHBOARD, PROFILE, 9TH-12TH CLASSES & ATTENDANCE + AUDIT
   ========================================================================= */
window.TeaClassMod = {
  attBatch: "",
  attSubject: "",
  attDate: TeacherApp.today(),
  attStatusFilter: "ALL",
  _attDrafts: {},
  classFilter: "ALL",

  sendAttendanceEmail(stu, batch, dateIso, status) {
    if (!stu) return;
    const cleanEmail = String(stu.email || "").trim();
    if (!cleanEmail) {
      TeacherApp.toast(`${stu.name} marked ${status} (Email skip: Student ka Email ID save nahi hai)`);
      return;
    }
    if (!window.YouNexOtp || typeof window.YouNexOtp.sendNotificationEmail !== "function") return;
    const stats = this.getStudentAttStats(stu.id);
    const tid = TeacherApp.session?.tenantId || "";
    const loginUrl = `${window.location.origin}/student-app/?tenant=${encodeURIComponent(tid)}`;
    window.YouNexOtp.sendNotificationEmail({
      email: cleanEmail,
      template: "attendance_marked",
      instituteName: TeacherApp.tenantMeta?.name || TeacherApp.session?.coachingName || "Coaching Institute",
      data: {
        studentName: stu.name,
        rollNo: stu.admNo || "",
        batch,
        date: typeof TeacherApp.formatDMY === "function" ? TeacherApp.formatDMY(dateIso) : dateIso,
        status,
        markedBy: TeacherApp.me?.name || "Teacher",
        overallPct: String(stats.pct),
        loginUrl
      }
    }).then(r => {
      if (r && r.sent) TeacherApp.toast(`${stu.name} (${status}) · Email sent to ${r.maskedEmail || cleanEmail}`);
      else TeacherApp.toast(`${stu.name} marked ${status}, par email fail: ${(r && r.error) || "Delivery error"}`);
    }).catch(err => {
      TeacherApp.toast(`${stu.name} marked ${status}, par email fail: ${(err && err.message) || "Network error"}`);
    });
  },

  _getCurrentBatch() {
    const batches = TeacherApp.getMyBatches();
    return this.attBatch || batches[0] || "";
  },

  _getDraftKey(dt = this.attDate, batch = this._getCurrentBatch()) {
    return `${dt}__${batch}`;
  },

  getWorkingAttMap(dt = this.attDate, batch = this._getCurrentBatch()) {
    const saved = (((TeacherApp.data.attendance || {})[dt] || {})[batch]) || {};
    const draft = this._attDrafts[this._getDraftKey(dt, batch)];
    return draft ? { ...saved, ...draft } : { ...saved };
  },

  hasUnsavedAttChanges(dt = this.attDate, batch = this._getCurrentBatch(), stus = null) {
    const saved = (((TeacherApp.data.attendance || {})[dt] || {})[batch]) || {};
    const draft = this._attDrafts[this._getDraftKey(dt, batch)];
    if (!draft) return false;
    const list = stus || Object.values(TeacherApp.data.students || {}).filter(s => s.batch === batch && s.status === "Active");
    return list.some(s => (draft[s.id] || "") !== (saved[s.id] || "")) ||
      Object.keys(draft).some(id => (draft[id] || "") !== (saved[id] || ""));
  },

  setAtt(stuId, status) {
    if (!TeacherApp.canWrite()) return;
    const batch = this._getCurrentBatch();
    if (!batch) return;
    const dt = this.attDate;
    const key = this._getDraftKey(dt, batch);
    if (!this._attDrafts[key]) {
      const saved = (((TeacherApp.data.attendance || {})[dt] || {})[batch]) || {};
      this._attDrafts[key] = { ...saved };
    }
    this._attDrafts[key][stuId] = status;
    TeacherApp.renderAll();
  },

  markAllPresent() {
    if (!TeacherApp.canWrite()) return;
    const batch = this._getCurrentBatch();
    if (!batch) return;
    const stus = Object.values(TeacherApp.data.students || {}).filter(s => s.batch === batch && s.status === "Active");
    if (!stus.length) return TeacherApp.toast("Iss batch me koi active student nahi hai.");
    const key = this._getDraftKey(this.attDate, batch);
    const nextDraft = { ...(this._attDrafts[key] || (((TeacherApp.data.attendance || {})[this.attDate] || {})[batch]) || {}) };
    stus.forEach(s => { nextDraft[s.id] = "Present"; });
    this._attDrafts[key] = nextDraft;
    TeacherApp.renderAll();
    TeacherApp.toast(`${stus.length} students marked Present — Save dabakar confirm karein.`);
  },

  saveDailyAttendance() {
    if (!TeacherApp.canWrite()) return;
    const batch = this._getCurrentBatch();
    if (!batch) return;
    const dt = this.attDate;
    const stus = Object.values(TeacherApp.data.students || {}).filter(s => s.batch === batch && s.status === "Active");
    if (!stus.length) return TeacherApp.toast("Iss batch me koi active student nahi hai.");
    const prevMap = (((TeacherApp.data.attendance || {})[dt] || {})[batch]) || {};
    const workingMap = this.getWorkingAttMap(dt, batch);

    const payload = {};
    stus.forEach(s => {
      if (workingMap[s.id]) payload[s.id] = workingMap[s.id];
    });
    Object.entries(workingMap).forEach(([id, st]) => {
      if (st && !payload[id]) payload[id] = st;
    });
    if (!Object.keys(payload).length) {
      return TeacherApp.toast("Pehle kam se kam ek student ki attendance mark karein.");
    }

    const editedRows = stus.filter(s => prevMap[s.id] && payload[s.id] && prevMap[s.id] !== payload[s.id]);
    if (editedRows.length > 0) {
      const previewNames = editedRows.slice(0, 3).map(s => `${TeacherApp.esc(s.name)} (${TeacherApp.esc(prevMap[s.id])} → ${TeacherApp.esc(payload[s.id])})`).join(", ");
      const moreTxt = editedRows.length > 3 ? ` +${editedRows.length - 3} more` : "";
      TeacherApp.modal("Attendance Edit Request (Audit Required)", `
        <p style="font-size:12.5px;color:var(--muted);margin-bottom:10px;">
          Pehle se saved ${editedRows.length} student(s) ki attendance badalne ke liye reason likhna anivarya hai:<br/>
          <b style="color:var(--text);">${previewNames}${moreTxt}</b>
        </p>
        <div class="form-group"><label>Correction Reason *</label><input class="input" id="attEditReason" placeholder="e.g., Late arrival / Medical leave approved" /></div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
          <button class="btn btn-outline" onclick="TeacherApp.closeModal()">Cancel</button>
          <button class="btn btn-primary" onclick="TeaClassMod.confirmBatchSaveWithAudit()">Update &amp; Save</button>
        </div>
      `, "440px");
      return;
    }

    this._commitBatchSave(batch, dt, stus, prevMap, payload, "");
  },

  confirmBatchSaveWithAudit() {
    const reason = (document.getElementById("attEditReason")?.value || "").trim();
    if (!reason) return TeacherApp.toast("Reason लिखना अनिवार्य है!");
    const batch = this._getCurrentBatch();
    const dt = this.attDate;
    const stus = Object.values(TeacherApp.data.students || {}).filter(s => s.batch === batch && s.status === "Active");
    const prevMap = (((TeacherApp.data.attendance || {})[dt] || {})[batch]) || {};
    const workingMap = this.getWorkingAttMap(dt, batch);
    const payload = {};
    stus.forEach(s => { if (workingMap[s.id]) payload[s.id] = workingMap[s.id]; });
    Object.entries(workingMap).forEach(([id, st]) => { if (st && !payload[id]) payload[id] = st; });
    TeacherApp.closeModal();
    this._commitBatchSave(batch, dt, stus, prevMap, payload, reason);
  },

  _commitBatchSave(batch, dt, stus, prevMap, payload, auditReason) {
    const key = this._getDraftKey(dt, batch);
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/attendance/${dt}/${batch}`).set(payload)
      .then(() => {
        delete this._attDrafts[key];

        if (auditReason) {
          const editedRows = stus.filter(s => prevMap[s.id] && payload[s.id] && prevMap[s.id] !== payload[s.id]);
          editedRows.forEach((s, idx) => {
            const reqId = `ATTREQ_${Date.now()}_${idx}`;
            TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/attendanceRequests/${reqId}`).set({
              id: reqId, stuId: s.id, batch, date: dt, oldStatus: prevMap[s.id], newStatus: payload[s.id],
              reason: auditReason, teacherName: TeacherApp.me.name, time: TeacherApp.nowStamp(), approvalStatus: "Logged"
            });
          });
          TeacherApp.log("ATTENDANCE_EDITED", `Updated ${editedRows.length} entries in ${batch} (${dt}). Reason: ${auditReason}`);
        } else {
          TeacherApp.log("ATTENDANCE_SUBMITTED", `Saved attendance for ${stus.length} students in ${batch} (${dt})`);
        }

        const newlyMarked = stus.filter(s => payload[s.id] && prevMap[s.id] !== payload[s.id] && payload[s.id] !== "Holiday");
        const toNotify = newlyMarked.filter(s => String(s.email || "").trim());
        const noEmailCnt = newlyMarked.length - toNotify.length;
        if (toNotify.length && window.YouNexOtp && typeof window.YouNexOtp.sendBatchNotifications === "function") {
          const instName = TeacherApp.tenantMeta?.name || TeacherApp.session?.coachingName || "Coaching Institute";
          const tid = TeacherApp.session?.tenantId || "";
          const loginUrl = `${window.location.origin}/student-app/?tenant=${encodeURIComponent(tid)}`;
          const dateLabel = typeof TeacherApp.formatDMY === "function" ? TeacherApp.formatDMY(dt) : dt;
          TeacherApp.toast(`Attendance saved! ${toNotify.length} students ko email bheja ja raha hai...`);
          window.YouNexOtp.sendBatchNotifications(toNotify.map(s => ({
            email: s.email,
            template: "attendance_marked",
            instituteName: instName,
            data: {
              studentName: s.name,
              rollNo: s.admNo || "",
              batch,
              date: dateLabel,
              status: payload[s.id],
              markedBy: TeacherApp.me?.name || "Teacher",
              overallPct: String(this.getStudentAttStats(s.id).pct),
              loginUrl
            }
          }))).then(r => {
            const parts = [`Saved · Emails Sent: ${r.sentCount}/${r.total}`];
            if (r.failedCount) parts.push(`Failed: ${r.failedCount}${r.error ? ` (${r.error})` : ""}`);
            if (noEmailCnt) parts.push(`${noEmailCnt} ka Email missing`);
            TeacherApp.toast(parts.join(" · "));
          }).catch(err => {
            TeacherApp.toast(`Attendance saved, par email fail: ${(err && err.message) || "Network error"}`);
          });
        } else if (noEmailCnt > 0) {
          TeacherApp.toast(`Attendance saved! (${noEmailCnt} students ka Email ID save nahi hai)`);
        } else {
          TeacherApp.toast("Attendance saved successfully!");
        }
        TeacherApp.renderAll();
      });
  },

  getStudentAttStats(stuId) {
    if (window.AttendanceUtils) {
      const s = window.AttendanceUtils.computeStudentOverallStats(TeacherApp.data.attendance || {}, stuId);
      return { total: s.total, present: s.attendedDays, pct: s.pct };
    }
    let total = 0, present = 0;
    Object.values(TeacherApp.data.attendance || {}).forEach(dayObj => {
      Object.values(dayObj || {}).forEach(bObj => {
        if (bObj && bObj[stuId]) {
          if (bObj[stuId] === "Holiday") return;
          if (bObj[stuId] === "Present" || bObj[stuId] === "Late" || bObj[stuId] === "Absent") total++;
          if (bObj[stuId] === "Present" || bObj[stuId] === "Late") present++;
        }
      });
    });
    const pct = total ? Math.round((present / total) * 100) : 100;
    return { total, present, pct };
  },

  exportAttendanceCSV() {
    const batch = this.attBatch || TeacherApp.getMyBatches()[0];
    const saved = ((TeacherApp.data.attendance || {})[this.attDate] || {})[batch] || {};
    const stus = Object.values(TeacherApp.data.students || {}).filter(s => s.batch === batch && s.status === "Active");
    const rows = [["Date", "Batch", "RollNo", "Name", "Status", "Overall%"], ...stus.map(s => [
      this.attDate, batch, s.admNo, s.name, saved[s.id] || "Not Marked", this.getStudentAttStats(s.id).pct + "%"
    ])];
    const csv = rows.map(r => r.map(v => `"${v}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `attendance_${batch}_${this.attDate}.csv`;
    a.click();
  }
};

/* 1. TEACHER DASHBOARD */
TeacherApp.registerModule({
  id: "dashboard", title: "Dashboard", shortTitle: "Home", icon: "dashboard", order: 1,
  render(el, app) {
    const myBatches = app.getMyBatches();
    const myStus = app.getMyStudents();
    const todayClasses = Object.values(app.data.timetable || {}).filter(t => myBatches.includes(t.batch) || t.teacher === app.me.name);
    const hwList = Object.values(app.data.homework || {}).filter(h => myBatches.includes(h.batch));
    const pendingSubs = Object.values(app.data.homeworkSubmissions || {}).filter(s => s.status === "Submitted").length;
    const exams = Object.values(app.data.exams || {}).concat(Object.values(app.data.mcqTests || {}));
    const openDoubts = Object.values(app.data.doubts || {}).filter(d => d.status !== "Solved").length;

    const todayAtt = (app.data.attendance || {})[app.today()] || {};
    let pCnt = 0, mCnt = 0;
    myBatches.forEach(b => {
      if (todayAtt[b]) Object.values(todayAtt[b]).forEach(v => { mCnt++; if (v === "Present" || v === "Late") pCnt++; });
    });

    const cards = [
      { lbl: "My Classes", val: myBatches.length, sub: "Assigned Batches", ico: "layers", bg: "#eff6ff", col: "#1a56db" },
      { lbl: "My Students", val: myStus.length, sub: "Active Enrolled", ico: "groups", bg: "#ede9fe", col: "#7c3aed" },
      { lbl: "Today's Classes", val: todayClasses.length, sub: "Scheduled Slots", ico: "schedule", bg: "#d1fae5", col: "#059669" },
      { lbl: "Attendance", val: mCnt ? `${pCnt}/${mCnt}` : "Pending", sub: "Today's Record", ico: "fact_check", bg: "#fef3c7", col: "#d97706" },
      { lbl: "Pending Homework", val: hwList.length, sub: "Active Assignments", ico: "assignment", bg: "#eff6ff", col: "#1a56db" },
      { lbl: "Upcoming Exams", val: exams.length, sub: "Online + Offline", ico: "quiz", bg: "#fee2e2", col: "#dc2626" },
      { lbl: "Pending Copies", val: pendingSubs, sub: "To Evaluate", ico: "rate_review", bg: "#fef3c7", col: "#d97706" },
      { lbl: "Student Doubts", val: openDoubts, sub: "Unresolved Inbox", ico: "help_center", bg: "#ede9fe", col: "#7c3aed" }
    ];

    el.innerHTML = `
      <div class="hero-banner">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <div>
            <div style="font-size:11.5px;opacity:0.85;">Bihar Board & Coaching Faculty Workspace</div>
            <div style="font-size:19px;font-weight:800;margin:2px 0;">नमस्ते, ${app.esc(app.me.name)}</div>
            <div style="font-size:12px;opacity:0.9;">Subjects: ${app.esc(app.getMySubjects().join(", "))}</div>
          </div>
          <button class="btn btn-sm" style="background:rgba(255,255,255,0.2);color:#fff;" onclick="TeacherApp.switchTab('whiteboard')">
            <span class="material-icons-round">draw</span> Whiteboard
          </button>
        </div>
      </div>

      <div class="qa-grid">
        <button class="qa-btn" onclick="TeacherApp.switchTab('attendance')"><span class="material-icons-round">fact_check</span>Take Attendance</button>
        <button class="qa-btn" onclick="TeacherApp.switchTab('homework')"><span class="material-icons-round">assignment</span>Create Homework</button>
        <button class="qa-btn" onclick="TeacherApp.switchTab('materials')"><span class="material-icons-round">upload_file</span>Upload Notes</button>
        <button class="qa-btn" onclick="TeacherApp.switchTab('exams')"><span class="material-icons-round">quiz</span>Online Exam</button>
        <button class="qa-btn" onclick="TeacherApp.switchTab('exams')"><span class="material-icons-round">print</span>Offline Paper</button>
        <button class="qa-btn" onclick="TeacherApp.switchTab('doubts')"><span class="material-icons-round">question_answer</span>Doubts (${openDoubts})</button>
      </div>

      <div class="kpi-grid">
        ${cards.map(c => `<div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">${c.lbl}</span><span class="kpi-ico material-icons-round" style="background:${c.bg};color:${c.col};">${c.ico}</span></div>
          <div class="kpi-val">${c.val}</div>
          <div class="kpi-sub">${c.sub}</div>
        </div>`).join("")}
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header"><div class="card-title">Today's Class Schedule</div></div>
          ${todayClasses.map(c => `<div style="padding:8px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;">
            <div><b>${app.esc(c.subject)}</b> (${app.esc(c.batch)})<div style="font-size:11px;color:var(--muted);">${app.esc(c.start)} - ${app.esc(c.end)} • Room ${app.esc(c.room || "1")}</div></div>
            <span class="badge b-green">${app.esc(c.status || "Scheduled")}</span>
          </div>`).join("") || `<div style="font-size:12.5px;color:var(--muted);">No classes scheduled today.</div>`}
        </div>
        <div class="card">
          <div class="card-header"><div class="card-title">Admin & Exam Notifications</div></div>
          ${Object.values(app.data.notifications || {}).reverse().slice(0, 4).map(n => `<div style="padding:8px 0;border-bottom:1px solid var(--border);">
            <div style="font-weight:700;font-size:12.5px;">${app.esc(n.title)}</div>
            <div style="font-size:11.5px;color:var(--muted);">${app.esc(n.msg)}</div>
          </div>`).join("") || `<div style="font-size:12.5px;color:var(--muted);">No new alerts.</div>`}
        </div>
      </div>
    `;
  }
});

/* 2. MY CLASSES (9TH-12TH SCIENCE/ARTS/COMMERCE) & TIMETABLE */
TeacherApp.registerModule({
  id: "classes", title: "Classes & Timetable", shortTitle: "Classes", icon: "school", order: 2,
  render(el, app) {
    const batches = Object.values(app.data.batches || {}).filter(b => app.getMyBatches().includes(b.name));
    const stus = app.getMyStudents();
    const streams = ["ALL", "Class 9th", "Class 10th", "Class 11th – Science", "Class 11th – Arts", "Class 11th – Commerce", "Class 12th – Science", "Class 12th – Arts", "Class 12th – Commerce"];

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title">My Assigned Classes (Bihar Board 9th–12th & Batches)</div>
          <select onchange="TeaClassMod.classFilter=this.value;TeacherApp.renderAll()">
            ${streams.map(st => `<option value="${st}" ${TeaClassMod.classFilter === st ? 'selected' : ''}>${st}</option>`).join("")}
          </select>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Batch Name</th><th>Class / Stream</th><th>Timing</th><th>Enrolled Students</th><th>Mode</th></tr></thead>
          <tbody>${batches.map(b => {
            const cnt = stus.filter(s => s.batch === b.name).length;
            return `<tr><td><b>${app.esc(b.name)}</b></td><td>${app.esc(b.course)}</td><td>${app.esc(b.timing)}</td><td><b>${cnt}</b> / ${b.capacity || 60}</td><td><span class="badge b-blue">Offline + Live</span></td></tr>`;
          }).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">Assigned Batches: ${app.esc(app.getMyBatches().join(", "))}</td></tr>`}</tbody>
        </table></div>
      </div>

      <div class="card">
        <div class="card-header"><div class="card-title">My Assigned Student Directory</div></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Roll No</th><th>Student Name</th><th>Class / Batch</th><th>Mobile</th><th>Attendance %</th></tr></thead>
          <tbody>${stus.filter(s => TeaClassMod.classFilter === "ALL" || (s.course || "").includes(TeaClassMod.classFilter)).map(s => {
            const stat = TeaClassMod.getStudentAttStats(s.id);
            return `<tr><td><b>${app.esc(s.admNo)}</b></td><td>${app.esc(s.name)}</td><td>${app.esc(s.course)} (${app.esc(s.batch)})</td><td>${app.esc(s.mobile)}</td>
            <td><span class="badge ${stat.pct < 75 ? 'b-red' : 'b-green'}">${stat.pct}%</span></td></tr>`;
          }).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">No students found</td></tr>`}</tbody>
        </table></div>
      </div>
    `;
  }
});

/* 3. ATTENDANCE MANAGEMENT */
TeacherApp.registerModule({
  id: "attendance", title: "Attendance", shortTitle: "Attend.", icon: "fact_check", order: 3,
  render(el, app) {
    const batches = app.getMyBatches();
    if (!TeaClassMod.attBatch && batches[0]) TeaClassMod.attBatch = batches[0];
    const batch = TeaClassMod.attBatch;
    const workingMap = TeaClassMod.getWorkingAttMap(TeaClassMod.attDate, batch);
    const stus = Object.values(app.data.students || {})
      .filter(s => s.batch === batch && s.status === "Active")
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
    const lowAttCount = stus.filter(s => TeaClassMod.getStudentAttStats(s.id).pct < 75).length;

    const Utils = window.AttendanceUtils;
    const summary = Utils
      ? Utils.computeDailySummary(stus, workingMap)
      : { present: 0, absent: 0, late: 0, holiday: 0, unmarked: stus.length, totalStudents: stus.length };
    const headerDate = Utils ? Utils.formatHeaderDate(TeaClassMod.attDate) : app.formatDMY(TeaClassMod.attDate);
    const hasChanges = TeaClassMod.hasUnsavedAttChanges(TeaClassMod.attDate, batch, stus);
    const activeFilter = TeaClassMod.attStatusFilter || "ALL";
    const visibleStus = activeFilter === "ALL"
      ? stus
      : stus.filter(s => (workingMap[s.id] || "") === activeFilter);

    el.innerHTML = `
      <div class="att-sheet" data-att-screen="teacher">
        <div class="att-sheet-head">
          <div class="att-head-left">
            <button type="button" class="att-back-btn" aria-label="Back to Dashboard" onclick="TeacherApp.switchTab('dashboard')">
              <span class="material-icons-round">chevron_left</span>
            </button>
            <div class="att-head-titles">
              <div class="att-title-row">
                <h2 class="att-title">Mark Attendance</h2>
                ${hasChanges ? `<span class="att-unsaved-dot" title="Unsaved changes">Unsaved</span>` : ""}
              </div>
              <div class="att-subtitle">${app.esc(batch)} &middot; ${app.esc(headerDate)}</div>
            </div>
          </div>
          <div class="att-head-acts">
            <button type="button" class="btn btn-outline btn-sm" onclick="TeaClassMod.exportAttendanceCSV()">
              <span class="material-icons-round">download</span> CSV
            </button>
          </div>
        </div>

        ${lowAttCount > 0 ? `<div class="banner danger" style="margin-bottom:10px;justify-content:flex-start;flex-wrap:nowrap;align-items:center;gap:9px;"><span class="material-icons-round" style="font-size:19px;flex-shrink:0;">warning_amber</span><div><b>Low Attendance Alert:</b> इस बैच में ${lowAttCount} छात्रों की उपस्थिति 75% से कम है।</div></div>` : ""}

        <div class="att-controls">
          <div class="att-ctrl-field">
            <span class="material-icons-round att-ctrl-ico" aria-hidden="true">groups</span>
            <select aria-label="Select Batch" onchange="TeaClassMod.attBatch=this.value;TeaClassMod.attStatusFilter='ALL';TeacherApp.renderAll()">
              ${batches.map(b => `<option value="${app.esc(b)}" ${b === batch ? 'selected' : ''}>${app.esc(b)}</option>`).join("")}
            </select>
          </div>
          <div class="att-ctrl-field">
            <span class="material-icons-round att-ctrl-ico" aria-hidden="true">menu_book</span>
            <select aria-label="Select Subject" onchange="TeaClassMod.attSubject=this.value">
              ${app.getMySubjects().map(sub => `<option value="${app.esc(sub)}" ${sub === TeaClassMod.attSubject ? 'selected' : ''}>${app.esc(sub)}</option>`).join("")}
            </select>
          </div>
          <div class="att-ctrl-field">
            <span class="material-icons-round att-ctrl-ico" aria-hidden="true">calendar_today</span>
            <input type="date" aria-label="Select Date" class="input" value="${TeaClassMod.attDate}" onchange="TeaClassMod.attDate=this.value;TeacherApp.renderAll()" />
          </div>
        </div>

        <div class="att-summary-grid" role="group" aria-label="Attendance Status Summary">
          <button type="button" class="att-kpi is-present ${activeFilter === 'Present' ? 'is-selected' : ''}" onclick="TeaClassMod.attStatusFilter=TeaClassMod.attStatusFilter==='Present'?'ALL':'Present';TeacherApp.renderAll()">
            <div class="att-kpi-val" data-att-count="present">${summary.present}</div>
            <div class="att-kpi-lbl"><span class="material-icons-round" aria-hidden="true">check_circle</span>Present</div>
          </button>
          <button type="button" class="att-kpi is-absent ${activeFilter === 'Absent' ? 'is-selected' : ''}" onclick="TeaClassMod.attStatusFilter=TeaClassMod.attStatusFilter==='Absent'?'ALL':'Absent';TeacherApp.renderAll()">
            <div class="att-kpi-val" data-att-count="absent">${summary.absent}</div>
            <div class="att-kpi-lbl"><span class="material-icons-round" aria-hidden="true">cancel</span>Absent</div>
          </button>
          <button type="button" class="att-kpi is-late ${activeFilter === 'Late' ? 'is-selected' : ''}" onclick="TeaClassMod.attStatusFilter=TeaClassMod.attStatusFilter==='Late'?'ALL':'Late';TeacherApp.renderAll()">
            <div class="att-kpi-val" data-att-count="late">${summary.late}</div>
            <div class="att-kpi-lbl"><span class="material-icons-round" aria-hidden="true">schedule</span>Late</div>
          </button>
          <button type="button" class="att-kpi is-holiday ${activeFilter === 'Holiday' ? 'is-selected' : ''}" onclick="TeaClassMod.attStatusFilter=TeaClassMod.attStatusFilter==='Holiday'?'ALL':'Holiday';TeacherApp.renderAll()">
            <div class="att-kpi-val" data-att-count="holiday">${summary.holiday}</div>
            <div class="att-kpi-lbl"><span class="material-icons-round" aria-hidden="true">event_available</span>Holiday</div>
          </button>
        </div>

        ${activeFilter !== "ALL" ? `
          <div class="att-filter-chip">
            <span>Showing <b>${app.esc(activeFilter)}</b> (${visibleStus.length})</span>
            <button type="button" class="att-chip-clear" onclick="TeaClassMod.attStatusFilter='ALL';TeacherApp.renderAll()"><span class="material-icons-round">filter_alt_off</span> Show All (${stus.length})</button>
          </div>
        ` : ""}

        <div class="att-list">
          ${visibleStus.map(s => {
            const st = workingMap[s.id] || "";
            const pct = TeaClassMod.getStudentAttStats(s.id).pct;
            const initials = Utils ? Utils.getInitials(s.name) : String(s.name || "ST").slice(0, 2).toUpperCase();
            const tone = Utils ? Utils.getAvatarTone(`${s.id || ""}_${s.admNo || ""}_${s.name || ""}`) : 0;
            const avatarHtml = s.photoUrl
              ? `<div class="att-avatar tone-${tone}"><img src="${app.esc(s.photoUrl)}" alt="" onerror="this.remove();" /></div>`
              : `<div class="att-avatar tone-${tone}">${app.esc(initials)}</div>`;

            return `
              <div class="att-stu-card" data-stu-id="${app.esc(s.id)}">
                <div class="att-stu-left">
                  ${avatarHtml}
                  <div class="att-stu-info">
                    <div class="att-stu-name">${app.esc(s.name)}</div>
                    <div class="att-stu-meta">
                      <span>Roll ${app.esc(s.admNo)}</span>
                      <span class="att-pct-txt ${pct < 75 ? 'is-low' : ''}">&middot; ${pct}%</span>
                    </div>
                  </div>
                </div>
                <div class="att-palh-group" role="group" aria-label="Attendance for ${app.esc(s.name)}">
                  <button type="button" class="att-opt-btn ${st === 'Present' ? 'is-p' : ''}" onclick="TeaClassMod.setAtt('${s.id}','Present')" title="Present">P</button>
                  <button type="button" class="att-opt-btn ${st === 'Absent' ? 'is-a' : ''}" onclick="TeaClassMod.setAtt('${s.id}','Absent')" title="Absent">A</button>
                  <button type="button" class="att-opt-btn ${st === 'Late' ? 'is-l' : ''}" onclick="TeaClassMod.setAtt('${s.id}','Late')" title="Late">L</button>
                  <button type="button" class="att-opt-btn ${st === 'Holiday' ? 'is-h' : ''}" onclick="TeaClassMod.setAtt('${s.id}','Holiday')" title="Holiday">H</button>
                </div>
              </div>
            `;
          }).join("") || `<div class="att-empty"><span class="material-icons-round" aria-hidden="true">group_off</span><span>${stus.length ? `No students marked ${app.esc(activeFilter)} yet.` : `No active students in ${app.esc(batch)}`}</span></div>`}
        </div>

        <div class="att-footer-bar">
          <button type="button" class="att-mark-all-btn" onclick="TeaClassMod.markAllPresent()"><span class="material-icons-round">done_all</span> Mark all present</button>
          <button type="button" class="att-save-btn" onclick="TeaClassMod.saveDailyAttendance()">
            <span class="material-icons-round">save</span><span>Save</span>${hasChanges ? `<span class="att-save-badge"></span>` : ""}
          </button>
        </div>
      </div>
    `;
  }
});

/* 4. TEACHER PROFILE & ROLE PERMISSIONS */
TeacherApp.registerModule({
  id: "profile", title: "Teacher Profile", shortTitle: "Profile", icon: "account_circle", order: 14,
  render(el, app) {
    const m = app.me;
    const canSalary = app.hasPerm("canViewSalary");
    el.innerHTML = `<div class="grid-2">
      <div class="card">
        <div class="card-header"><div class="card-title">Faculty Profile & Credentials</div></div>
        <div style="font-size:13px;line-height:1.9;">
          <div><b>Teacher Name:</b> ${app.esc(m.name)}</div>
          <div><b>Employee ID:</b> ${app.esc(m.id)}</div>
          <div><b>Mobile / Email:</b> ${app.esc(m.mobile)} | ${app.esc(m.email || "—")}</div>
          <div><b>Qualification:</b> ${app.esc(m.qualification || "Graduate / B.Ed")}</div>
          <div><b>Experience:</b> ${app.esc(m.experience || "3+ Years")} • <b>Joining:</b> ${app.esc(m.joiningDate || "2026")}</div>
          <div><b>Assigned Subjects:</b> ${app.esc(app.getMySubjects().join(", "))}</div>
          <div><b>Assigned Batches:</b> ${app.esc(app.getMyBatches().join(", "))}</div>
          <div><b>Salary Package:</b> ${canSalary ? `₹${m.salary || 15000}/month` : `<span class="badge b-amber">Restricted by Coaching Admin</span>`}</div>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Assigned Permissions (Admin Controlled)</div></div>
        <div style="font-size:12.5px;line-height:2;">
          <div>• View Assigned Students & Attendance: <span class="badge b-green">Allowed</span></div>
          <div>• Upload Notes & Create Homework: <span class="badge b-green">Allowed</span></div>
          <div>• Create & Conduct Online Exams: <span class="badge ${app.hasPerm('canCreateExam') ? 'b-green' : 'b-red'}">${app.hasPerm('canCreateExam') ? 'Allowed' : 'Restricted'}</span></div>
          <div>• Publish Exam Results: <span class="badge ${app.hasPerm('canPublishResult') ? 'b-green' : 'b-amber'}">${app.hasPerm('canPublishResult') ? 'Allowed' : 'Admin Approval'}</span></div>
          <div>• View Student Fees / Subscription: <span class="badge b-red">Denied</span></div>
        </div>
      </div>
    </div>`;
  }
});
