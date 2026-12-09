/* =========================================================================
   STUDENT MODULE 1: HOME DASHBOARD, SYLLABUS PLANNER, NOTES, VIDEOS & LIBRARY
   ========================================================================= */
window.StuStudyMod = {
  studyTab: "notes",
  subFilter: "ALL",
  chapFilter: "ALL",
  searchTxt: "",
  activeLectureId: "",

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
      .then(() => StudentApp.toast("Lecture marked completed ✓"));
  },

  toggleVideoWatched(matId, cur) {
    const next = !cur;
    const ref = StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/learningProgress/${StudentApp.me.id}/videos/${matId}`);
    (next ? ref.set(true) : ref.remove())
      .then(() => StudentApp.toast(next ? "Lecture marked completed ✓" : "Marked as unwatched"));
  },

  playLecture(lectureId) {
    this.studyTab = "videos";
    this.activeLectureId = String(lectureId || "");
    StudentApp.renderAll();
    const wrap = document.getElementById("stuRecordedTheater");
    if (wrap && typeof wrap.scrollIntoView === "function") {
      setTimeout(() => wrap.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    }
  },

  closeLecturePlayer() {
    this.activeLectureId = "";
    StudentApp.renderAll();
  },

  getUnifiedLectures(app) {
    const vid = window.YouNexVideo;
    const batch = app.me.batch || "";
    const map = new Map();

    Object.values(app.data.recordedLectures || {}).forEach(l => {
      if (!l || l.published === false) return;
      if (l.batch && l.batch !== "All Batches" && l.batch !== batch) return;
      const ytId = vid ? vid.extractYouTubeId(l.youtubeId || l.youtubeUrl || l.url || "") : "";
      if (!ytId) return;
      map.set(l.id, {
        id: l.id,
        title: l.title || "Recorded Lecture",
        subject: l.subject || "General",
        chapter: l.chapter || "General Chapter",
        batch: l.batch || "All Batches",
        youtubeId: ytId,
        youtubeUrl: l.youtubeUrl || (vid ? vid.getWatchUrl(ytId) : ""),
        duration: l.duration || "",
        notesUrl: l.notesUrl || "",
        description: l.description || "",
        teacher: l.teacher || l.uploadedBy || "Faculty",
        fromLive: Boolean(l.fromLive),
        date: l.date || "",
        ts: Number(l.ts || 0),
        source: "recorded"
      });
    });

    Object.values(app.data.materials || {}).forEach(m => {
      if (!m || m.published === false) return;
      if (m.batch && m.batch !== "All Batches" && m.batch !== batch) return;
      const ytId = vid ? vid.extractYouTubeId(m.youtubeId || m.url || "") : "";
      if (!ytId || map.has(m.id)) return;
      map.set(m.id, {
        id: m.id,
        title: m.title || "Video Lecture",
        subject: m.subject || "General",
        chapter: m.chapter || "General Chapter",
        batch: m.batch || "All Batches",
        youtubeId: ytId,
        youtubeUrl: m.url || (vid ? vid.getWatchUrl(ytId) : ""),
        duration: m.duration || "",
        notesUrl: "",
        description: "",
        teacher: m.uploadedBy || "Faculty",
        fromLive: false,
        date: m.date || "",
        ts: Number(m.ts || 0),
        source: "material"
      });
    });

    return Array.from(map.values()).sort((a, b) => Number(b.ts || 0) - Number(a.ts || 0));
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
    const myLectures = StuStudyMod.getUnifiedLectures(app);
    const liveNow = Object.values(app.data.liveClasses || {})
      .filter(c => c && (c.status || "Live Now") === "Live Now" && (!c.batch || c.batch === "All Batches" || c.batch === batch))
      .sort((a, b) => Number(b.ts || 0) - Number(a.ts || 0));

    const myHw = Object.values(app.data.homework || {}).filter(h => h.batch === batch);
    const mySubs = app.data.homeworkSubmissions || {};
    const pendingHw = myHw.filter(h => !(mySubs[h.id] && mySubs[h.id][me.id])).length;

    const myTests = Object.values(app.data.mcqTests || {}).filter(t => t.published && (t.batch === "All Batches" || t.batch === batch));
    const myResults = Object.values(app.data.results || {}).filter(r => r && r[me.id] !== undefined).length;
    const todayClasses = Object.values(app.data.timetable || {}).filter(t => t.batch === batch);
    const notices = Object.values(app.data.notifications || {}).reverse();

    const watchedCount = Object.keys(((app.data.learningProgress || {})[me.id] || {}).videos || {}).length;
    const totalLearnItems = myLectures.length || myMaterials.length;
    const learnPct = totalLearnItems ? Math.min(100, Math.round((watchedCount / totalLearnItems) * 100)) : 25;

    const cards = [
      { lbl: app.t("मेरी कक्षा", "My Class"), val: me.course || "Class 12th", sub: `Roll: ${me.admNo}`, ico: "school", bg: "#eff6ff", col: "#1a56db" },
      { lbl: app.t("संकाय / बैच", "Stream / Batch"), val: me.batch || "Morning", sub: "Active Enrollment", ico: "layers", bg: "#ede9fe", col: "#7c3aed" },
      { lbl: app.t("मेरे विषय", "My Subjects"), val: subjects.length, sub: subjects.slice(0, 2).join(", "), ico: "menu_book", bg: "#d1fae5", col: "#059669" },
      { lbl: app.t("उपस्थिति", "Attendance"), val: att.pct + "%", sub: `${att.present}/${att.total} Days Present`, ico: "fact_check", bg: att.pct < 75 ? "#fee2e2" : "#d1fae5", col: att.pct < 75 ? "#dc2626" : "#059669" },
      { lbl: app.t("आगामी परीक्षा", "Upcoming Exams"), val: myTests.length, sub: "Online + Model Tests", ico: "quiz", bg: "#fef3c7", col: "#d97706" },
      { lbl: app.t("बाकी होमवर्क", "Pending Homework"), val: pendingHw, sub: `Total Assigned: ${myHw.length}`, ico: "assignment", bg: "#fee2e2", col: "#dc2626" },
      { lbl: app.t("परीक्षा परिणाम", "Recent Results"), val: myResults, sub: "Published Scorecards", ico: "emoji_events", bg: "#ede9fe", col: "#7c3aed" },
      { lbl: app.t("पढ़ाई प्रगति", "Learning Progress"), val: learnPct + "%", sub: `${watchedCount}/${totalLearnItems || 0} Lectures`, ico: "trending_up", bg: "#eff6ff", col: "#1a56db" }
    ];

    const liveBannerHtml = liveNow.length ? `
      <div class="card" style="background:linear-gradient(135deg,#fef2f2 0%,#fff1f2 100%);border:1.5px solid #fca5a5;margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:10px;">
            <span style="width:11px;height:11px;border-radius:50%;background:#dc2626;box-shadow:0 0 0 4px rgba(220,38,38,0.2);display:inline-block;flex-shrink:0;"></span>
            <div>
              <div style="font-size:11px;font-weight:800;color:#b91c1c;letter-spacing:0.04em;text-transform:uppercase;">Live Class In Progress ${liveNow.length > 1 ? `(${liveNow.length} Active)` : ""}</div>
              <div style="font-size:14px;font-weight:800;color:#0f172a;">${app.esc(liveNow[0].topic || "Live Class")}</div>
              <div style="font-size:11.5px;color:#475569;">${app.esc(liveNow[0].subject || "")} • ${app.esc(liveNow[0].teacher || "Faculty")}</div>
            </div>
          </div>
          <button class="btn btn-danger btn-sm" onclick="if(window.StuWorkMod){StuWorkMod.activeLiveId='${app.esc(liveNow[0].id)}';}StudentApp.switchTab('liveclasses')">
            <span class="material-icons-round" style="font-size:16px;">play_circle</span> Watch Live Now
          </button>
        </div>
      </div>
    ` : "";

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

      ${liveBannerHtml}

      <!-- 8 Quick Actions (PRD Section 2) -->
      <div class="qa-grid">
        <button class="qa-btn" onclick="StuStudyMod.studyTab='notes';StudentApp.switchTab('study')"><span class="material-icons-round">description</span>${app.t("स्टडी नोट्स", "Study Notes")}</button>
        <button class="qa-btn" onclick="StuStudyMod.studyTab='videos';StudentApp.switchTab('study')"><span class="material-icons-round">play_circle</span>${app.t("वीडियो क्लास", "Video Lectures")}</button>
        <button class="qa-btn" onclick="StudentApp.switchTab('liveclasses')"><span class="material-icons-round">videocam</span>${app.t("लाइव क्लास", "Live Classes")}</button>
        <button class="qa-btn" onclick="StudentApp.switchTab('exams')"><span class="material-icons-round">quiz</span>${app.t("ऑनलाइन टेस्ट", "Online Test")}</button>
        <button class="qa-btn" onclick="StudentApp.switchTab('homework')"><span class="material-icons-round">assignment</span>${app.t("होमवर्क", "Homework")}</button>
        <button class="qa-btn" onclick="StudentApp.switchTab('doubts')"><span class="material-icons-round">help_center</span>${app.t("डाउट पूछें", "Ask Doubt")}</button>
        <button class="qa-btn" onclick="StudentApp.switchTab('results')"><span class="material-icons-round">emoji_events</span>${app.t("मेरा रिजल्ट", "My Results")}</button>
        <button class="qa-btn" onclick="StuStudyMod.studyTab='syllabus';StudentApp.switchTab('study')"><span class="material-icons-round">checklist</span>${app.t("सिलेबस प्लानर", "Syllabus")}</button>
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

/* 2. STUDY HUB: NOTES, CHAPTER-WISE RECORDED YOUTUBE LECTURES, SYLLABUS PLANNER & LIBRARY */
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

    const vid = window.YouNexVideo;
    const isSafeUrl = (u) => vid ? vid.isSafeVideoUrl(u) : /^https?:\/\//i.test(String(u || ""));
    const subjects = app.getMySubjects();
    const batch = app.me.batch || "";
    const allMats = Object.values(app.data.materials || {}).filter(m => m.published !== false && (m.batch === "All Batches" || m.batch === batch)).reverse();
    const allRecorded = StuStudyMod.getUnifiedLectures(app);
    const bookmarks = (app.data.bookmarks || {})[app.me.id] || {};
    const watchedMap = ((app.data.learningProgress || {})[app.me.id] || {}).videos || {};

    const filteredMats = allMats.filter(m =>
      (StuStudyMod.subFilter === "ALL" || m.subject === StuStudyMod.subFilter) &&
      `${m.title} ${m.chapter || ""} ${m.subject || ""}`.toLowerCase().includes(StuStudyMod.searchTxt)
    );
    const noteMats = filteredMats.filter(m => {
      const ytId = vid ? vid.extractYouTubeId(m.youtubeId || m.url || "") : "";
      return !ytId && !(m.type || "").toLowerCase().includes("video");
    });

    const videoSubjects = Array.from(new Set([...subjects, ...allRecorded.map(v => v.subject).filter(Boolean)]));
    const subFilteredVideos = allRecorded.filter(v => StuStudyMod.subFilter === "ALL" || v.subject === StuStudyMod.subFilter);
    const availableChapters = Array.from(new Set(subFilteredVideos.map(v => v.chapter || "General Chapter")));
    if (StuStudyMod.chapFilter !== "ALL" && !availableChapters.includes(StuStudyMod.chapFilter)) {
      StuStudyMod.chapFilter = "ALL";
    }
    const filteredVideos = subFilteredVideos.filter(v =>
      (StuStudyMod.chapFilter === "ALL" || (v.chapter || "General Chapter") === StuStudyMod.chapFilter) &&
      `${v.title} ${v.chapter || ""} ${v.subject || ""} ${v.teacher || ""}`.toLowerCase().includes(StuStudyMod.searchTxt)
    );

    // Unified Saved Library (Notes + Recorded Lectures)
    const savedMap = new Map();
    allRecorded.forEach(v => {
      if (bookmarks[v.id]) {
        savedMap.set(v.id, {
          id: v.id, subject: v.subject, chapter: v.chapter, title: v.title,
          type: v.fromLive ? "Live Replay" : "Video Lecture", uploadedBy: v.teacher,
          url: v.youtubeUrl, isVideo: true
        });
      }
    });
    allMats.forEach(m => {
      if (bookmarks[m.id] && !savedMap.has(m.id)) {
        const ytId = vid ? vid.extractYouTubeId(m.youtubeId || m.url || "") : "";
        savedMap.set(m.id, {
          id: m.id, subject: m.subject, chapter: m.chapter, title: m.title,
          type: m.type || "PDF", uploadedBy: m.uploadedBy || "Faculty",
          url: m.url || "", isVideo: Boolean(ytId)
        });
      }
    });
    const savedItems = Array.from(savedMap.values());

    // Syllabus Chapters from Teacher Lesson Plans + Subjects
    const chapProgress = ((app.data.learningProgress || {})[app.me.id] || {}).chapters || {};
    const teacherChapters = [];
    Object.values(app.data.lessonPlans || {}).forEach(teaObj => {
      Object.values(teaObj || {}).forEach(lp => {
        if (lp.batch === batch) teacherChapters.push(lp);
      });
    });
    const studyPlans = Object.values((app.data.studyPlans || {})[app.me.id] || {}).reverse();

    // Render Chapter-Wise Recorded YouTube Hub
    let videosHtml = "";
    if (StuStudyMod.studyTab === "videos") {
      const watchedTotal = allRecorded.filter(v => Boolean(watchedMap[v.id])).length;
      const pctDone = allRecorded.length ? Math.round((watchedTotal / allRecorded.length) * 100) : 0;
      const activeLec = StuStudyMod.activeLectureId ? allRecorded.find(v => v.id === StuStudyMod.activeLectureId) : null;
      const wmText = `${app.me.name || "Student"}${app.me.admNo ? " • Roll " + app.me.admNo : ""}${app.tenantMeta.name ? " • " + app.tenantMeta.name : ""}`;

      // Group filtered videos by Subject -> Chapter
      const grouped = new Map();
      filteredVideos.forEach(v => {
        const gKey = `${v.subject || "General"} — ${v.chapter || "General Chapter"}`;
        if (!grouped.has(gKey)) grouped.set(gKey, []);
        grouped.get(gKey).push(v);
      });

      const activeTheaterHtml = activeLec && vid ? `
        <div class="card" id="stuRecordedTheater" style="border:1.5px solid var(--primary);padding:14px;margin-bottom:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span class="badge b-purple">${app.esc(activeLec.subject)}</span>
              <span class="badge b-blue">${app.esc(activeLec.chapter)}</span>
              ${activeLec.fromLive ? `<span class="badge b-amber">Live Replay</span>` : ""}
              ${activeLec.duration ? `<span style="font-size:11.5px;color:var(--muted);font-weight:700;">⏱ ${app.esc(activeLec.duration)}</span>` : ""}
            </div>
            <button class="btn btn-outline btn-sm" onclick="StuStudyMod.closeLecturePlayer()">Close Player</button>
          </div>

          ${vid.buildPlayerHtml({
            videoId: activeLec.youtubeId,
            title: activeLec.title,
            isLive: false,
            autoplay: true,
            watermarkText: wmText
          })}

          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-top:12px;">
            <div>
              <div style="font-size:15.5px;font-weight:800;color:var(--text);">${app.esc(activeLec.title)}</div>
              <div style="font-size:12px;color:var(--muted);margin-top:2px;">Faculty: <b>${app.esc(activeLec.teacher)}</b>${activeLec.date ? ` • ${app.esc(activeLec.date)}` : ""}</div>
              ${activeLec.description ? `<div style="font-size:12.5px;color:var(--text);margin-top:6px;opacity:0.9;">${app.esc(activeLec.description)}</div>` : ""}
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn ${watchedMap[activeLec.id] ? 'btn-success' : 'btn-primary'} btn-sm" onclick="StuStudyMod.toggleVideoWatched('${app.esc(activeLec.id)}',${Boolean(watchedMap[activeLec.id])})">
                ${watchedMap[activeLec.id] ? "✓ Completed" : "Mark Completed"}
              </button>
              <button class="btn ${bookmarks[activeLec.id] ? 'btn-warning' : 'btn-outline'} btn-sm" onclick="StuStudyMod.toggleBookmark('${app.esc(activeLec.id)}')">
                ${bookmarks[activeLec.id] ? "★ Saved" : "☆ Save"}
              </button>
              ${activeLec.notesUrl && isSafeUrl(activeLec.notesUrl) ? `<a class="btn btn-outline btn-sm" href="${app.esc(activeLec.notesUrl)}" target="_blank" rel="noopener noreferrer">Class Notes</a>` : ""}
              <button class="btn btn-outline btn-sm" data-sub="${app.esc(activeLec.subject)}" data-chap="${app.esc(activeLec.chapter)}" onclick="if(window.StuWorkMod){StuWorkMod.askLiveDoubt(this.dataset.sub,this.dataset.chap);}else{StudentApp.switchTab('doubts');}">Ask Doubt</button>
            </div>
          </div>
        </div>
      ` : "";

      videosHtml = `
        ${activeTheaterHtml}

        <div class="card" style="margin-bottom:12px;padding:12px 14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
            <div style="font-size:13px;font-weight:800;">Recorded Lecture Progress (${watchedTotal}/${allRecorded.length} Completed)</div>
            <span class="badge ${pctDone >= 75 ? 'b-green' : 'b-blue'}">${pctDone}% Complete</span>
          </div>
          <div style="height:8px;background:var(--border);border-radius:99px;overflow:hidden;">
            <div style="height:100%;width:${pctDone}%;background:linear-gradient(90deg,#2563eb,#10b981);border-radius:99px;transition:width 0.3s ease;"></div>
          </div>
        </div>

        <div class="card">
          <div class="toolbar" style="flex-wrap:wrap;">
            <select onchange="StuStudyMod.subFilter=this.value;StuStudyMod.chapFilter='ALL';StudentApp.renderAll()">
              <option value="ALL">All Subjects</option>
              ${videoSubjects.map(s => `<option value="${app.esc(s)}" ${StuStudyMod.subFilter === s ? 'selected' : ''}>${app.esc(s)}</option>`).join("")}
            </select>
            <select onchange="StuStudyMod.chapFilter=this.value;StudentApp.renderAll()">
              <option value="ALL">All Chapters (${availableChapters.length})</option>
              ${availableChapters.map(ch => `<option value="${app.esc(ch)}" ${StuStudyMod.chapFilter === ch ? 'selected' : ''}>${app.esc(ch)}</option>`).join("")}
            </select>
            <input class="input" placeholder="Search lecture or chapter..." value="${app.esc(StuStudyMod.searchTxt)}"
              oninput="StuStudyMod.searchTxt=this.value.toLowerCase();StudentApp.renderAll()" style="flex:1;min-width:180px;" />
          </div>

          ${grouped.size ? Array.from(grouped.entries()).map(([groupTitle, list]) => {
            const grpDone = list.filter(v => Boolean(watchedMap[v.id])).length;
            return `
              <div style="margin-top:14px;">
                <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;background:var(--primary-soft);border-radius:8px;margin-bottom:10px;">
                  <div style="font-size:13px;font-weight:800;color:var(--primary);">${app.esc(groupTitle)}</div>
                  <div style="font-size:11.5px;font-weight:700;color:var(--muted);">${grpDone}/${list.length} Watched</div>
                </div>
                <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(235px,1fr));gap:12px;">
                  ${list.map(v => {
                    const isSaved = Boolean(bookmarks[v.id]);
                    const isWatched = Boolean(watchedMap[v.id]);
                    const isPlaying = activeLec && activeLec.id === v.id;
                    const thumb = vid ? vid.getThumbUrl(v.youtubeId) : "";
                    return `<div style="border:1.5px solid ${isPlaying ? 'var(--primary)' : isWatched ? '#86efac' : 'var(--border)'};border-radius:12px;overflow:hidden;background:var(--surface);display:flex;flex-direction:column;">
                      <div style="position:relative;aspect-ratio:16/9;background:#0f172a;cursor:pointer;overflow:hidden;" onclick="StuStudyMod.playLecture('${app.esc(v.id)}')">
                        ${thumb ? `<img src="${thumb}" alt="${app.esc(v.title)}" style="width:100%;height:100%;object-fit:cover;opacity:0.94;" loading="lazy" />` : ""}
                        <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(2,6,23,0.18);">
                          <span class="material-icons-round" style="font-size:42px;color:rgba(255,255,255,0.92);text-shadow:0 4px 12px rgba(0,0,0,0.45);">play_circle_filled</span>
                        </div>
                        ${v.fromLive ? `<span style="position:absolute;top:7px;left:7px;background:rgba(217,119,6,0.92);color:#fff;font-size:10px;font-weight:800;padding:2px 7px;border-radius:5px;">LIVE REPLAY</span>` : ""}
                        ${isWatched ? `<span style="position:absolute;top:7px;right:7px;background:rgba(5,150,105,0.94);color:#fff;font-size:10px;font-weight:800;padding:2px 7px;border-radius:5px;">✓ Watched</span>` : ""}
                        ${v.duration ? `<span style="position:absolute;bottom:7px;right:7px;background:rgba(15,23,42,0.84);color:#fff;font-size:10.5px;font-weight:700;padding:2px 6px;border-radius:5px;">${app.esc(v.duration)}</span>` : ""}
                      </div>
                      <div style="padding:10px;display:flex;flex-direction:column;gap:5px;flex:1;">
                        <div style="font-weight:800;font-size:13px;line-height:1.35;">${app.esc(v.title)}</div>
                        <div style="font-size:11.5px;color:var(--muted);">${app.esc(v.teacher)}${v.date ? ` • ${app.esc(v.date)}` : ""}</div>
                        <div style="margin-top:auto;padding-top:6px;display:flex;gap:6px;align-items:center;">
                          <button class="btn ${isPlaying ? 'btn-success' : 'btn-primary'} btn-sm" style="flex:1;" onclick="StuStudyMod.playLecture('${app.esc(v.id)}')">
                            ${isPlaying ? "Playing Now" : isWatched ? "▶ Rewatch" : "▶ Watch in App"}
                          </button>
                          <button class="btn ${isSaved ? 'btn-warning' : 'btn-outline'} btn-sm" onclick="StuStudyMod.toggleBookmark('${app.esc(v.id)}')" title="Save to Library">${isSaved ? "★" : "☆"}</button>
                        </div>
                      </div>
                    </div>`;
                  }).join("")}
                </div>
              </div>
            `;
          }).join("") : `
            <div style="text-align:center;padding:28px 16px;color:var(--muted);">
              <span class="material-icons-round" style="font-size:36px;opacity:0.45;">video_library</span>
              <div style="font-size:13.5px;font-weight:700;margin-top:6px;color:var(--text);">Koi recorded lecture nahi mila</div>
              <div style="font-size:12px;margin-top:4px;">Teacher ya Admin jaise hi YouTube recorded lecture publish karenge, yahan chapter-wise show hoga.</div>
            </div>
          `}
        </div>
      `;
    }

    el.innerHTML = `
      <div class="seg-bar">
        <button class="seg-pill ${StuStudyMod.studyTab === 'notes' ? 'active' : ''}" onclick="StuStudyMod.studyTab='notes';StudentApp.renderAll()">PDF & Notes (${noteMats.length})</button>
        <button class="seg-pill ${StuStudyMod.studyTab === 'videos' ? 'active' : ''}" onclick="StuStudyMod.studyTab='videos';StudentApp.renderAll()">Video Lectures (${allRecorded.length})</button>
        <button class="seg-pill ${StuStudyMod.studyTab === 'syllabus' ? 'active' : ''}" onclick="StuStudyMod.studyTab='syllabus';StudentApp.renderAll()">Syllabus & Study Planner</button>
        <button class="seg-pill ${StuStudyMod.studyTab === 'library' ? 'active' : ''}" onclick="StuStudyMod.studyTab='library';StudentApp.renderAll()">Saved Library (${savedItems.length})</button>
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
      ` : StuStudyMod.studyTab === "videos" ? videosHtml : `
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
            <tbody>${(StuStudyMod.studyTab === "library" ? savedItems : noteMats).map(m => {
              const isSaved = Boolean(bookmarks[m.id]);
              return `<tr>
                <td><b>${app.esc(m.subject || 'General')}</b><div style="font-size:11px;color:var(--muted);">${app.esc(m.chapter || '')}</div></td>
                <td><b>${app.esc(m.title)}</b> <span class="badge b-blue">${app.esc(m.type || 'PDF')}</span></td>
                <td>${app.esc(m.uploadedBy || 'Faculty')}</td>
                <td>
                  <div style="display:flex;gap:5px;flex-wrap:wrap;">
                    ${m.isVideo ? `<button class="btn btn-primary btn-sm" onclick="StuStudyMod.playLecture('${app.esc(m.id)}')">▶ Watch in App</button>` : (m.url && isSafeUrl(m.url) ? `<a class="btn btn-primary btn-sm" href="${app.esc(m.url)}" target="_blank" rel="noopener noreferrer">Open PDF</a>` : "")}
                    <button class="btn ${isSaved ? 'btn-warning' : 'btn-outline'} btn-sm" onclick="StuStudyMod.toggleBookmark('${app.esc(m.id)}')">${isSaved ? '★ Saved' : '☆ Save'}</button>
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
