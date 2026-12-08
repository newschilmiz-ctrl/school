/* =========================================================================
   STUDENT MODULE 1: HOME DASHBOARD, SYLLABUS PLANNER, NOTES, VIDEOS & LIBRARY
   ========================================================================= */
window.StuStudyMod = {
  studyTab: "notes",
  subFilter: "ALL",
  searchTxt: "",

  toggleChapterDone(chapKey, cur) {
    StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/learningProgress/${StudentApp.me.id}/chapters/${chapKey}`).set(!cur);
  },

  addStudyGoal() {
    const task = document.getElementById("spTask").value.trim();
    if (!task) return StudentApp.toast("Study target likhein");
    const id = "SP_" + Date.now();
    StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/studyPlans/${StudentApp.me.id}/${id}`).set({
      id, subject: document.getElementById("spSub").value, task,
      targetDate: document.getElementById("spDate").value || StudentApp.today(), done: false
    }).then(() => { document.getElementById("spTask").value = ""; StudentApp.toast("Daily goal added!"); });
  },

  toggleGoalDone(id, cur) {
    StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/studyPlans/${StudentApp.me.id}/${id}/done`).set(!cur);
  },

  toggleBookmark(matId) {
    const cur = Boolean(((StudentApp.data.bookmarks || {})[StudentApp.me.id] || {})[matId]);
    StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/bookmarks/${StudentApp.me.id}/${matId}`).set(!cur)
      .then(() => StudentApp.toast(!cur ? "Saved to My Library ★" : "Removed from Library"));
  },

  markVideoWatched(matId) {
    StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/learningProgress/${StudentApp.me.id}/videos/${matId}`).set(true)
      .then(() => StudentApp.toast("Video marked completed!"));
  }
};

/* 1. STUDENT DASHBOARD (PRD Section 2) */
StudentApp.registerModule({
  id: "home", title: "Home", titleHi: "डैशबोर्ड", shortTitle: "Home", shortHi: "होम", icon: "home", order: 1,
  render(el, app) {
    const me = app.me;
    const subjects = app.getMySubjects();
    const att = app.getMyAttendanceStats();
    const batch = me.batch || "";

    const myMaterials = Object.values(app.data.materials || {}).filter(m => m.published !== false && (m.batch === "All Batches" || m.batch === batch));
    const myHw = Object.values(app.data.homework || {}).filter(h => h.batch === batch);
    const mySubs = app.data.homeworkSubmissions || {};
    const pendingHw = myHw.filter(h => !(mySubs[h.id] && mySubs[h.id][me.id])).length;

    const myTests = Object.values(app.data.mcqTests || {}).filter(t => t.published && (t.batch === "All Batches" || t.batch === batch));
    const myResults = Object.values(app.data.results || {}).filter(r => r && r[me.id] !== undefined).length;
    const todayClasses = Object.values(app.data.timetable || {}).filter(t => t.batch === batch);
    const notices = Object.values(app.data.notifications || {}).reverse();

    const watchedCount = Object.keys(((app.data.learningProgress || {})[me.id] || {}).videos || {}).length;
    const learnPct = myMaterials.length ? Math.min(100, Math.round((watchedCount / myMaterials.length) * 100)) : 25;

    const cards = [
      { lbl: app.t("मेरी कक्षा", "My Class"), val: me.course || "Class 12th", sub: `Roll: ${me.admNo}`, ico: "school", bg: "#eff6ff", col: "#1a56db" },
      { lbl: app.t("संकाय / बैच", "Stream / Batch"), val: me.batch || "Morning", sub: "Active Enrollment", ico: "layers", bg: "#ede9fe", col: "#7c3aed" },
      { lbl: app.t("मेरे विषय", "My Subjects"), val: subjects.length, sub: subjects.slice(0, 2).join(", "), ico: "menu_book", bg: "#d1fae5", col: "#059669" },
      { lbl: app.t("उपस्थिति", "Attendance"), val: att.pct + "%", sub: `${att.present}/${att.total} Days Present`, ico: "fact_check", bg: att.pct < 75 ? "#fee2e2" : "#d1fae5", col: att.pct < 75 ? "#dc2626" : "#059669" },
      { lbl: app.t("आगामी परीक्षा", "Upcoming Exams"), val: myTests.length, sub: "Online + Model Tests", ico: "quiz", bg: "#fef3c7", col: "#d97706" },
      { lbl: app.t("बाकी होमवर्क", "Pending Homework"), val: pendingHw, sub: `Total Assigned: ${myHw.length}`, ico: "assignment", bg: "#fee2e2", col: "#dc2626" },
      { lbl: app.t("परीक्षा परिणाम", "Recent Results"), val: myResults, sub: "Published Scorecards", ico: "emoji_events", bg: "#ede9fe", col: "#7c3aed" },
      { lbl: app.t("पढ़ाई प्रगति", "Learning Progress"), val: learnPct + "%", sub: "Syllabus & Notes", ico: "trending_up", bg: "#eff6ff", col: "#1a56db" }
    ];

    el.innerHTML = `
      <div class="hero-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <div>
            <div style="font-size:11.5px;opacity:0.88;">${app.esc(app.tenantMeta.name)} • Bihar Board 24×7 Learning</div>
            <div style="font-size:19px;font-weight:800;margin:2px 0;">${app.t("स्वागत है,", "Welcome,")} ${app.esc(me.name)}</div>
            <div style="font-size:12px;opacity:0.9;">Roll No: <b>${app.esc(me.admNo)}</b> • ${app.esc(me.course)}</div>
          </div>
          <button class="btn btn-sm" style="background:rgba(255,255,255,0.2);color:#fff;" onclick="StudentApp.switchTab('profile')">
            <span class="material-icons-round">qr_code_2</span> ID Card
          </button>
        </div>
      </div>

      <!-- 8 Quick Actions (PRD Section 2) -->
      <div class="qa-grid">
        <button class="qa-btn" onclick="StuStudyMod.studyTab='notes';StudentApp.switchTab('study')"><span class="material-icons-round">description</span>${app.t("स्टडी नोट्स", "Study Notes")}</button>
        <button class="qa-btn" onclick="StuStudyMod.studyTab='videos';StudentApp.switchTab('study')"><span class="material-icons-round">play_circle</span>${app.t("वीडियो क्लास", "Video Lectures")}</button>
        <button class="qa-btn" onclick="StudentApp.switchTab('exams')"><span class="material-icons-round">quiz</span>${app.t("ऑनलाइन टेस्ट", "Online Test")}</button>
        <button class="qa-btn" onclick="StudentApp.switchTab('homework')"><span class="material-icons-round">assignment</span>${app.t("होमवर्क", "Homework")}</button>
        <button class="qa-btn" onclick="StudentApp.switchTab('doubts')"><span class="material-icons-round">help_center</span>${app.t("डाउट पूछें", "Ask Doubt")}</button>
        <button class="qa-btn" onclick="StudentApp.switchTab('results')"><span class="material-icons-round">emoji_events</span>${app.t("मेरा रिजल्ट", "My Results")}</button>
        <button class="qa-btn" onclick="StuStudyMod.studyTab='syllabus';StudentApp.switchTab('study')"><span class="material-icons-round">checklist</span>${app.t("सिलेबस प्लानर", "Syllabus")}</button>
        <button class="qa-btn" onclick="StudentApp.switchTab('timetable')"><span class="material-icons-round">schedule</span>${app.t("टाइमटेबल", "Timetable")}</button>
      </div>

      <div class="kpi-grid">
        ${cards.map(c => `<div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">${c.lbl}</span><span class="kpi-ico material-icons-round" style="background:${c.bg};color:${c.col};">${c.ico}</span></div>
          <div class="kpi-val">${c.val}</div>
          <div class="kpi-sub">${app.esc(c.sub)}</div>
        </div>`).join("")}
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header"><div class="card-title">${app.t("आज की क्लासेस", "Today's Classes")}</div></div>
          ${todayClasses.map(c => `<div style="padding:8px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;">
            <div><b>${app.esc(c.subject)}</b> — ${app.esc(c.teacher)}<div style="font-size:11px;color:var(--muted);">${app.esc(c.start)} - ${app.esc(c.end)} • Room ${app.esc(c.room || "1")}</div></div>
            <span class="badge b-green">${app.esc(c.status || "Scheduled")}</span>
          </div>`).join("") || `<div style="font-size:12.5px;color:var(--muted);">No classes scheduled today.</div>`}
        </div>

        <div class="card">
          <div class="card-header"><div class="card-title">${app.t("नवीनतम सूचनाएँ", "Latest Notices & Messages")}</div></div>
          ${notices.slice(0, 4).map(n => `<div style="padding:8px 0;border-bottom:1px solid var(--border);">
            <div style="font-weight:700;font-size:12.5px;">${app.esc(n.title)}</div>
            <div style="font-size:11.5px;color:var(--muted);">${app.esc(n.msg)}</div>
          </div>`).join("") || `<div style="font-size:12.5px;color:var(--muted);">No new notices.</div>`}
        </div>
      </div>
    `;
  }
});

/* 2. STUDY HUB: NOTES, VIDEO LECTURES, BIHAR BOARD SYLLABUS PLANNER & LIBRARY */
StudentApp.registerModule({
  id: "study", title: "Study & Syllabus", titleHi: "पढ़ाई और सिलेबस", shortTitle: "Study", shortHi: "पढ़ाई", icon: "menu_book", order: 2,
  render(el, app) {
    if (app.isFeeLocked()) {
      el.innerHTML = `<div class="card" style="text-align:center;padding:30px;">
        <span class="material-icons-round" style="font-size:40px;color:var(--danger);">lock</span>
        <h3 style="margin:8px 0;">Study Notes & Videos Locked</h3>
        <p style="font-size:13px;color:var(--muted);margin-bottom:12px;">आपकी ₹${app.getMyDueFee()} कोर्स फीस बकाया है। ऑफिस में फीस जमा करते ही सभी नोट्स और वीडियो अनलॉक हो जाएंगे।</p>
        <button class="btn btn-primary" onclick="StudentApp.switchTab('fees')">View Fee Ledger</button>
      </div>`;
      return;
    }

    const subjects = app.getMySubjects();
    const batch = app.me.batch || "";
    const allMats = Object.values(app.data.materials || {}).filter(m => m.published !== false && (m.batch === "All Batches" || m.batch === batch)).reverse();
    const bookmarks = (app.data.bookmarks || {})[app.me.id] || {};
    const watchedMap = ((app.data.learningProgress || {})[app.me.id] || {}).videos || {};

    const filteredMats = allMats.filter(m =>
      (StuStudyMod.subFilter === "ALL" || m.subject === StuStudyMod.subFilter) &&
      `${m.title} ${m.chapter || ""} ${m.subject || ""}`.toLowerCase().includes(StuStudyMod.searchTxt)
    );

    const videoMats = filteredMats.filter(m => (m.type || "").toLowerCase().includes("video") || (m.url || "").includes("youtu"));
    const noteMats = filteredMats.filter(m => !videoMats.includes(m));
    const savedMats = allMats.filter(m => bookmarks[m.id]);

    // Syllabus Chapters from Teacher Lesson Plans + Subjects
    const chapProgress = ((app.data.learningProgress || {})[app.me.id] || {}).chapters || {};
    const teacherChapters = [];
    Object.values(app.data.lessonPlans || {}).forEach(teaObj => {
      Object.values(teaObj || {}).forEach(lp => {
        if (lp.batch === batch) teacherChapters.push(lp);
      });
    });

    const studyPlans = Object.values((app.data.studyPlans || {})[app.me.id] || {}).reverse();

    el.innerHTML = `
      <div class="seg-bar">
        <button class="seg-pill ${StuStudyMod.studyTab === 'notes' ? 'active' : ''}" onclick="StuStudyMod.studyTab='notes';StudentApp.renderAll()">PDF & Notes (${noteMats.length})</button>
        <button class="seg-pill ${StuStudyMod.studyTab === 'videos' ? 'active' : ''}" onclick="StuStudyMod.studyTab='videos';StudentApp.renderAll()">Video Lectures (${videoMats.length})</button>
        <button class="seg-pill ${StuStudyMod.studyTab === 'syllabus' ? 'active' : ''}" onclick="StuStudyMod.studyTab='syllabus';StudentApp.renderAll()">Syllabus & Study Planner</button>
        <button class="seg-pill ${StuStudyMod.studyTab === 'library' ? 'active' : ''}" onclick="StuStudyMod.studyTab='library';StudentApp.renderAll()">Saved Library (${savedMats.length})</button>
      </div>

      ${StuStudyMod.studyTab === "syllabus" ? `
        <div class="grid-2">
          <div class="card">
            <div class="card-header"><div class="card-title">Bihar Board Syllabus & Chapter Tracker</div></div>
            ${teacherChapters.length ? teacherChapters.map(ch => {
              const key = `${ch.subject}_${ch.chapter}`.replace(/[^a-zA-Z0-9_]/g, "_");
              const done = Boolean(chapProgress[key]);
              return `<div style="padding:9px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;">
                <div><b>${app.esc(ch.subject)}</b>: ${app.esc(ch.chapter)}<div style="font-size:11px;color:var(--muted);">Topic: ${app.esc(ch.topic || '')} • Teacher: <span class="badge b-blue">${app.esc(ch.status)}</span></div></div>
                <button class="btn ${done ? 'btn-success' : 'btn-outline'} btn-sm" onclick="StuStudyMod.toggleChapterDone('${key}',${done})">${done ? '✓ Revised' : 'Mark Done'}</button>
              </div>`;
            }).join("") : subjects.map(sub => {
              const key = `${sub}_ch1`.replace(/[^a-zA-Z0-9_]/g, "_");
              const done = Boolean(chapProgress[key]);
              return `<div style="padding:9px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;">
                <div><b>${app.esc(sub)}</b> — Core Bihar Board Modules</div>
                <button class="btn ${done ? 'btn-success' : 'btn-outline'} btn-sm" onclick="StuStudyMod.toggleChapterDone('${key}',${done})">${done ? '✓ Completed' : 'Mark Revised'}</button>
              </div>`;
            }).join("")}
          </div>

          <div class="card">
            <div class="card-header"><div class="card-title">My Daily Study Planner</div></div>
            <div class="toolbar">
              <select id="spSub">${subjects.map(s => `<option>${app.esc(s)}</option>`).join("")}</select>
              <input class="input" id="spTask" placeholder="e.g., Revise 20 Polity MCQs" style="flex:1;" />
              <input type="date" class="input" id="spDate" value="${app.today()}" />
              <button class="btn btn-primary btn-sm" onclick="StuStudyMod.addStudyGoal()">+ Add Goal</button>
            </div>
            ${studyPlans.map(sp => `<div style="padding:8px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;">
              <div style="text-decoration:${sp.done ? 'line-through' : 'none'};color:${sp.done ? 'var(--muted)' : 'inherit'};">
                <span class="badge b-purple">${app.esc(sp.subject)}</span> <b>${app.esc(sp.task)}</b>
                <div style="font-size:10.5px;color:var(--muted);">Target: ${app.formatDMY(sp.targetDate)}</div>
              </div>
              <button class="btn ${sp.done ? 'btn-success' : 'btn-outline'} btn-sm" onclick="StuStudyMod.toggleGoalDone('${sp.id}',${sp.done})">${sp.done ? 'Done' : 'Complete'}</button>
            </div>`).join("") || `<div style="font-size:12.5px;color:var(--muted);">Set your daily study goals above.</div>`}
          </div>
        </div>
      ` : `
        <div class="card">
          <div class="toolbar">
            <select onchange="StuStudyMod.subFilter=this.value;StudentApp.renderAll()">
              <option value="ALL">All Subjects</option>
              ${subjects.map(s => `<option value="${app.esc(s)}" ${StuStudyMod.subFilter === s ? 'selected' : ''}>${app.esc(s)}</option>`).join("")}
            </select>
            <input class="input" placeholder="Search chapter or note title..." value="${app.esc(StuStudyMod.searchTxt)}"
              oninput="StuStudyMod.searchTxt=this.value.toLowerCase();StudentApp.renderAll()" style="flex:1;" />
          </div>

          <div class="table-wrap"><table>
            <thead><tr><th>Subject & Chapter</th><th>Title</th><th>Faculty</th><th>Action</th></tr></thead>
            <tbody>${(StuStudyMod.studyTab === "videos" ? videoMats : StuStudyMod.studyTab === "library" ? savedMats : noteMats).map(m => {
              const isSaved = Boolean(bookmarks[m.id]);
              const isWatched = Boolean(watchedMap[m.id]);
              return `<tr>
                <td><b>${app.esc(m.subject || 'General')}</b><div style="font-size:11px;color:var(--muted);">${app.esc(m.chapter || '')}</div></td>
                <td><b>${app.esc(m.title)}</b> <span class="badge b-blue">${app.esc(m.type || 'PDF')}</span></td>
                <td>${app.esc(m.uploadedBy || 'Faculty')}</td>
                <td>
                  <div style="display:flex;gap:5px;">
                    ${m.url ? `<a class="btn btn-primary btn-sm" href="${app.esc(m.url)}" target="_blank" onclick="StuStudyMod.markVideoWatched('${m.id}')">${StuStudyMod.studyTab === 'videos' ? (isWatched ? 'Rewatch' : 'Watch Video') : 'Open PDF'}</a>` : ""}
                    <button class="btn ${isSaved ? 'btn-warning' : 'btn-outline'} btn-sm" onclick="StuStudyMod.toggleBookmark('${m.id}')">${isSaved ? '★ Saved' : '☆ Save'}</button>
                  </div>
                </td>
              </tr>`;
            }).join("") || `<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:16px;">No materials found in this tab.</td></tr>`}</tbody>
          </table></div>
        </div>
      `}
    `;
  }
});
