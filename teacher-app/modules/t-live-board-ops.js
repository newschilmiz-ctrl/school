/* =========================================================================
   MODULE 4: LIVE CLASS, STUDENT ANALYTICS, DIGITAL WHITEBOARD & LEAVE/REPORTS
   ========================================================================= */
window.OpsBoardMod = {
  wbColor: "#0f172a",
  wbSize: 3,
  wbTool: "pen",
  wbHistory: [],

  videoTab: "live",
  lecBatchFilter: "ALL",
  lecSubFilter: "ALL",

  /* ---------------- YOUTUBE LIVE CLASS & RECORDED LECTURES ---------------- */
  startLiveClass() {
    if (!TeacherApp.canWrite()) return;
    const batch = document.getElementById("lcBatch").value;
    const sub = document.getElementById("lcSub").value;
    const chapter = (document.getElementById("lcChapter")?.value || "").trim();
    const topic = (document.getElementById("lcTopic")?.value || "").trim() || `${sub} Live Class`;
    const platform = document.getElementById("lcPlatform")?.value || "youtube";
    const status = document.getElementById("lcStatus")?.value || "Live Now";
    const scheduleTime = (document.getElementById("lcTime")?.value || "").trim();
    const rawUrl = (document.getElementById("lcUrl")?.value || "").trim();
    const notesUrl = (document.getElementById("lcNotesUrl")?.value || "").trim();
    const notifyBatch = document.getElementById("lcNotify")?.checked !== false;

    let youtubeId = "";
    let meetUrl = "";

    if (platform === "youtube") {
      youtubeId = window.YouNexVideo ? window.YouNexVideo.extractYouTubeId(rawUrl) : "";
      if (!youtubeId) {
        return TeacherApp.toast("Valid YouTube Live URL ya 11-character Video ID paste karein (e.g., https://youtube.com/live/...)");
      }
      meetUrl = window.YouNexVideo.getWatchUrl(youtubeId);
    } else {
      if (!rawUrl || !(window.YouNexVideo && window.YouNexVideo.isSafeVideoUrl(rawUrl))) {
        return TeacherApp.toast("Valid https:// Google Meet ya Zoom link paste karein.");
      }
      meetUrl = rawUrl;
    }

    if (notesUrl && !(window.YouNexVideo && window.YouNexVideo.isSafeVideoUrl(notesUrl))) {
      return TeacherApp.toast("Notes link valid https:// URL hona chahiye.");
    }

    const id = "LC_" + Date.now();
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/liveClasses/${id}`).set({
      id,
      batch,
      subject: sub,
      chapter,
      topic,
      platform,
      youtubeId,
      meetUrl,
      notesUrl,
      teacher: TeacherApp.me.name,
      teacherId: TeacherApp.me.id,
      date: TeacherApp.today(),
      startedAt: scheduleTime || TeacherApp.nowStamp(),
      status,
      ts: Date.now()
    }).then(() => {
      if (notifyBatch) {
        const nid = "NTF_" + Date.now();
        TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/notifications/${nid}`).set({
          id: nid,
          time: TeacherApp.nowStamp(),
          ts: Date.now(),
          date: TeacherApp.today(),
          batch,
          audience: batch === "All Batches" ? "All Batches" : `Batch: ${batch}`,
          type: "Live Class",
          title: `${status === "Live Now" ? "🔴 LIVE NOW" : "📅 Live Class Scheduled"}: ${topic}`,
          msg: `${sub}${chapter ? " (" + chapter + ")" : ""} by ${TeacherApp.me.name} — Student App ke Live Classes tab me join karein.`,
          sender: TeacherApp.me.name
        });
      }
      const urlEl = document.getElementById("lcUrl");
      const topEl = document.getElementById("lcTopic");
      if (urlEl) urlEl.value = "";
      if (topEl) topEl.value = "";
      TeacherApp.log("LIVE_CLASS_STARTED", `${topic} (${platform.toUpperCase()} • ${batch})`);
      TeacherApp.toast(status === "Live Now" ? "YouTube Live Class Student App me LIVE ho gayi!" : "Live Class schedule ho gayi!");
    });
  },

  setLiveStatus(id, nextStatus) {
    if (!TeacherApp.canWrite()) return;
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/liveClasses/${id}/status`).set(nextStatus)
      .then(() => TeacherApp.toast(`Live Class status: ${nextStatus}`));
  },

  convertLiveToRecorded(liveId) {
    if (!TeacherApp.canWrite()) return;
    const lc = (TeacherApp.data.liveClasses || {})[liveId];
    if (!lc) return;
    const ytId = lc.youtubeId || (window.YouNexVideo ? window.YouNexVideo.extractYouTubeId(lc.meetUrl) : "");
    if (!ytId) {
      return TeacherApp.toast("Sirf YouTube Live classes ko 1-click me Recorded Lecture banaya ja sakta hai.");
    }
    const lecId = "LEC_" + Date.now();
    Promise.all([
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/liveClasses/${liveId}`).update({
        status: "Ended",
        savedAsRecordedId: lecId
      }),
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/recordedLectures/${lecId}`).set({
        id: lecId,
        title: lc.topic || `${lc.subject} Recorded Class`,
        subject: lc.subject || "General",
        chapter: lc.chapter || "Live Class Recordings",
        batch: lc.batch || "All Batches",
        youtubeId: ytId,
        url: window.YouNexVideo.getWatchUrl(ytId),
        notesUrl: lc.notesUrl || "",
        duration: "Live Replay",
        fromLive: true,
        teacher: lc.teacher || TeacherApp.me.name,
        date: lc.date || TeacherApp.today(),
        published: true,
        ts: Date.now()
      })
    ]).then(() => {
      TeacherApp.log("LIVE_SAVED_RECORDED", `${lc.topic} -> ${lecId}`);
      TeacherApp.toast("Live Class end ho gayi aur Recorded Lectures me save ho gayi!");
    });
  },

  deleteLiveClass(id) {
    if (!TeacherApp.canWrite()) return;
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/liveClasses/${id}`).remove()
      .then(() => TeacherApp.toast("Live Class deleted"));
  },

  addRecordedLecture() {
    if (!TeacherApp.canWrite()) return;
    const title = (document.getElementById("rlTitle")?.value || "").trim();
    const batch = document.getElementById("rlBatch")?.value || "All Batches";
    const subject = document.getElementById("rlSub")?.value || "General";
    const chapter = (document.getElementById("rlChapter")?.value || "").trim() || "Chapter 1";
    const duration = (document.getElementById("rlDuration")?.value || "").trim();
    const rawUrl = (document.getElementById("rlUrl")?.value || "").trim();
    const notesUrl = (document.getElementById("rlNotesUrl")?.value || "").trim();

    if (!title) return TeacherApp.toast("Lecture Title likhein.");
    const ytId = window.YouNexVideo ? window.YouNexVideo.extractYouTubeId(rawUrl) : "";
    if (!ytId) return TeacherApp.toast("Valid YouTube Unlisted Video URL ya Video ID paste karein.");
    if (notesUrl && !window.YouNexVideo.isSafeVideoUrl(notesUrl)) {
      return TeacherApp.toast("Notes link valid https:// URL hona chahiye.");
    }

    const id = "LEC_" + Date.now();
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/recordedLectures/${id}`).set({
      id,
      title,
      subject,
      chapter,
      batch,
      youtubeId: ytId,
      url: window.YouNexVideo.getWatchUrl(ytId),
      notesUrl,
      duration,
      fromLive: false,
      teacher: TeacherApp.me.name,
      teacherId: TeacherApp.me.id,
      date: TeacherApp.today(),
      published: true,
      ts: Date.now()
    }).then(() => {
      ["rlTitle", "rlUrl", "rlDuration", "rlNotesUrl"].forEach(fid => {
        const el = document.getElementById(fid);
        if (el) el.value = "";
      });
      TeacherApp.log("RECORDED_LECTURE_ADDED", `${title} (${subject} • ${chapter})`);
      TeacherApp.toast("YouTube Recorded Lecture Student App me publish ho gaya!");
    });
  },

  toggleLecturePublish(id, current) {
    if (!TeacherApp.canWrite()) return;
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/recordedLectures/${id}/published`).set(!current)
      .then(() => TeacherApp.toast(!current ? "Lecture Published!" : "Lecture Hidden (Draft)"));
  },

  deleteRecordedLecture(id) {
    if (!TeacherApp.canWrite()) return;
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/recordedLectures/${id}`).remove()
      .then(() => TeacherApp.toast("Recorded Lecture deleted"));
  },

  previewVideoModal(title, ytId, isLive = false) {
    if (!window.YouNexVideo || !ytId) return;
    TeacherApp.modal(title || "YouTube Video Preview", `
      ${window.YouNexVideo.buildPlayerHtml({
        videoId: ytId,
        title,
        isLive,
        autoplay: false,
        watermarkText: `${TeacherApp.me.name} • ${TeacherApp.tenantMeta.name || ""}`
      })}
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:12px;flex-wrap:wrap;">
        <span style="font-size:12px;color:var(--muted);">Students ko yeh video seedha Student App ke andar isi player me dikhega.</span>
        <button class="btn btn-outline btn-sm" onclick="TeacherApp.closeModal()">Close</button>
      </div>
    `, "760px");
  },

  /* ---------------- DIGITAL WHITEBOARD ---------------- */
  initWhiteboard() {
    const canvas = document.getElementById("whiteboardCanvas");
    if (!canvas || canvas.dataset.ready) return;
    canvas.dataset.ready = "1";
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width || 650;
    canvas.height = 380;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    this.wbHistory = [canvas.toDataURL()];

    let drawing = false, startX = 0, startY = 0;
    const getPos = e => {
      const r = canvas.getBoundingClientRect();
      const t = e.touches ? e.touches[0] : e;
      return { x: (t.clientX - r.left) * (canvas.width / r.width), y: (t.clientY - r.top) * (canvas.height / r.height) };
    };

    const start = e => {
      drawing = true;
      const p = getPos(e);
      startX = p.x; startY = p.y;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
    };
    const move = e => {
      if (!drawing) return;
      e.preventDefault();
      const p = getPos(e);
      if (this.wbTool === "pen" || this.wbTool === "eraser") {
        ctx.strokeStyle = this.wbTool === "eraser" ? "#ffffff" : this.wbColor;
        ctx.lineWidth = this.wbTool === "eraser" ? 22 : this.wbSize;
        ctx.lineCap = "round";
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
    };
    const end = e => {
      if (!drawing) return;
      drawing = false;
      this.wbHistory.push(canvas.toDataURL());
    };

    canvas.addEventListener("mousedown", start);
    canvas.addEventListener("mousemove", move);
    window.addEventListener("mouseup", end);
    canvas.addEventListener("touchstart", start, { passive: false });
    canvas.addEventListener("touchmove", move, { passive: false });
    canvas.addEventListener("touchend", end);
  },

  undoBoard() {
    const canvas = document.getElementById("whiteboardCanvas");
    if (!canvas || this.wbHistory.length <= 1) return;
    this.wbHistory.pop();
    const img = new Image();
    img.onload = () => canvas.getContext("2d").drawImage(img, 0, 0);
    img.src = this.wbHistory[this.wbHistory.length - 1];
  },

  clearBoard() {
    const canvas = document.getElementById("whiteboardCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    this.wbHistory.push(canvas.toDataURL());
  },

  async shareBoardToBatch() {
    const canvas = document.getElementById("whiteboardCanvas");
    if (!canvas) return;
    TeacherApp.toast("Exporting & sharing Whiteboard notes to Batch...");
    canvas.toBlob(async blob => {
      const file = new File([blob], `board_${Date.now()}.png`, { type: "image/png" });
      const url = await TeacherApp.uploadFile(file, true);
      const id = "MAT_" + Date.now();
      await TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/materials/${id}`).set({
        id, title: `Whiteboard Class Notes (${TeacherApp.formatDMY(TeacherApp.today())})`,
        className: "All Classes", subject: TeacherApp.getMySubjects()[0],
        type: "Whiteboard Snapshot", batch: TeacherApp.getMyBatches()[0],
        url, published: true, date: TeacherApp.today(), uploadedBy: TeacherApp.me.name
      });
      TeacherApp.toast("Whiteboard shared to Student Study Materials!");
    }, "image/png");
  },

  /* ---------------- TEACHER CHECK-IN / CHECK-OUT & LEAVE ---------------- */
  punchAttendance(type) {
    const dt = TeacherApp.today();
    const timeStr = new Date().toTimeString().slice(0, 5);
    const ref = TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/teacherAttendance/${TeacherApp.me.id}/${dt}`);
    ref.update(type === "in" ? { checkIn: timeStr, status: "Present" } : { checkOut: timeStr })
      .then(() => TeacherApp.toast(`Checked ${type.toUpperCase()} at ${timeStr}`));
  },

  applyLeave() {
    const reason = document.getElementById("lvReason").value.trim();
    if (!reason) return TeacherApp.toast("Leave reason likhein");
    const id = "LV_" + Date.now();
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/teacherLeaves/${id}`).set({
      id, teacherId: TeacherApp.me.id, teacherName: TeacherApp.me.name,
      type: document.getElementById("lvType").value,
      fromDate: document.getElementById("lvFrom").value,
      toDate: document.getElementById("lvTo").value,
      reason, status: "Pending"
    }).then(() => { document.getElementById("lvReason").value = ""; TeacherApp.toast("Leave application submitted!"); });
  },

  sendBatchAnnouncement() {
    const title = document.getElementById("anTitle").value.trim();
    const msg = document.getElementById("anMsg").value.trim();
    if (!title || !msg) return TeacherApp.toast("Title aur Message likhein");
    const id = "NTF_" + Date.now();
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/notifications/${id}`).set({
      id, time: TeacherApp.nowStamp(), audience: document.getElementById("anBatch").value,
      type: "Teacher Notice", title, msg, sender: TeacherApp.me.name
    }).then(() => { document.getElementById("anTitle").value = ""; document.getElementById("anMsg").value = ""; TeacherApp.toast("Announcement sent!"); });
  }
};

/* Live & Recorded Video Classes Module (100% Free YouTube System) */
TeacherApp.registerModule({
  id: "liveclass", title: "Live & Recorded Classes", shortTitle: "Live", icon: "live_tv", order: 9,
  render(el, app) {
    const tab = OpsBoardMod.videoTab || "live";
    const batches = app.getMyBatches();
    const subjects = app.getMySubjects();
    const classes = Object.values(app.data.liveClasses || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const lectures = Object.values(app.data.recordedLectures || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const filteredLectures = lectures.filter(l =>
      (OpsBoardMod.lecBatchFilter === "ALL" || l.batch === OpsBoardMod.lecBatchFilter) &&
      (OpsBoardMod.lecSubFilter === "ALL" || l.subject === OpsBoardMod.lecSubFilter)
    );

    el.innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
        <button class="btn ${tab === "live" ? "btn-primary" : "btn-outline"} btn-sm" onclick="OpsBoardMod.videoTab='live';TeacherApp.renderAll()">
          <span class="material-icons-round">sensors</span> YouTube Live Classes (${classes.length})
        </button>
        <button class="btn ${tab === "recorded" ? "btn-primary" : "btn-outline"} btn-sm" onclick="OpsBoardMod.videoTab='recorded';TeacherApp.renderAll()">
          <span class="material-icons-round">video_library</span> Recorded Lectures (${lectures.length})
        </button>
      </div>

      ${tab === "live" ? `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Start / Schedule YouTube Live Class (100% Free In-App Player)</div>
            <span class="badge b-green">Zero Buffering • Unlimited Students</span>
          </div>
          <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:10px 12px;font-size:12px;color:#1e3a8a;margin-bottom:12px;line-height:1.5;">
            <b>Free Setup Tip:</b> YouTube Studio / App me <b>Go Live → Unlisted</b> select karein aur share link yahan paste kar dein. Students ko video seedha <b>Student App ke andar</b> chalega, aur class khatam hone par <b>1 click me Recorded Lecture</b> ban jayega!
          </div>
          <div class="form-grid">
            <div class="form-group"><label>Platform</label>
              <select id="lcPlatform">
                <option value="youtube">YouTube Live (Unlisted — In-App Player)</option>
                <option value="meet">Google Meet / Zoom Link</option>
              </select>
            </div>
            <div class="form-group"><label>Target Batch</label>
              <select id="lcBatch">
                <option value="All Batches">All Batches</option>
                ${batches.map(b => `<option value="${app.esc(b)}">${app.esc(b)}</option>`).join("")}
              </select>
            </div>
            <div class="form-group"><label>Subject</label>
              <select id="lcSub">${subjects.map(s => `<option value="${app.esc(s)}">${app.esc(s)}</option>`).join("")}</select>
            </div>
            <div class="form-group"><label>Chapter (Optional)</label><input class="input" id="lcChapter" placeholder="e.g., Chapter 3: Optics" /></div>
            <div class="form-group"><label>Live Topic *</label><input class="input" id="lcTopic" placeholder="e.g., Complete Numericals Live Marathon" /></div>
            <div class="form-group"><label>Status</label>
              <select id="lcStatus">
                <option value="Live Now">🔴 Live Now (Instant)</option>
                <option value="Scheduled">📅 Scheduled (Upcoming)</option>
              </select>
            </div>
            <div class="form-group full"><label>YouTube Live Link / Video ID (ya Meet/Zoom URL) *</label><input class="input" id="lcUrl" placeholder="https://youtube.com/live/xxxxxxxxxxx ya https://youtu.be/..." /></div>
            <div class="form-group"><label>Scheduled Time (Optional)</label><input class="input" id="lcTime" placeholder="e.g., Today 7:00 PM" /></div>
            <div class="form-group"><label>Class Notes PDF Link (Optional)</label><input class="input" id="lcNotesUrl" placeholder="https://..." /></div>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:8px;">
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;cursor:pointer;">
              <input type="checkbox" id="lcNotify" checked style="width:auto;" /> Student App par Live Notice auto-send karein
            </label>
            <button class="btn btn-primary" onclick="OpsBoardMod.startLiveClass()"><span class="material-icons-round">sensors</span> Publish Live Class</button>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><div class="card-title">Live Classes History &amp; 1-Click Save as Recorded</div></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Topic &amp; Chapter</th><th>Batch &amp; Subject</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>${classes.map(c => {
              const ytId = c.youtubeId || (window.YouNexVideo ? window.YouNexVideo.extractYouTubeId(c.meetUrl) : "");
              const stColor = c.status === "Live Now" ? "b-red" : c.status === "Scheduled" ? "b-amber" : "b-gray";
              return `<tr>
                <td>
                  <b>${app.esc(c.topic)}</b>
                  <div style="font-size:11px;color:var(--muted);">${app.esc(c.chapter || '')}${c.chapter ? ' • ' : ''}${app.esc(c.startedAt || c.date || '')}</div>
                </td>
                <td><span class="badge b-blue">${app.esc(c.batch)}</span><div style="font-size:11.5px;margin-top:3px;">${app.esc(c.subject)}</div></td>
                <td><span class="badge ${stColor}">${app.esc(c.status || "Live Now")}</span></td>
                <td style="display:flex;gap:6px;flex-wrap:wrap;">
                  ${ytId ? `<button class="btn btn-outline btn-sm" onclick="OpsBoardMod.previewVideoModal('${app.esc(c.topic).replace(/'/g, "")}','${app.esc(ytId)}',${c.status === "Live Now"})">Preview</button>` : `<a class="btn btn-outline btn-sm" href="${app.esc(c.meetUrl)}" target="_blank" rel="noopener">Open Link</a>`}
                  ${c.status !== "Live Now" ? `<button class="btn btn-success btn-sm" onclick="OpsBoardMod.setLiveStatus('${c.id}','Live Now')">Go Live</button>` : `<button class="btn btn-warning btn-sm" onclick="OpsBoardMod.setLiveStatus('${c.id}','Ended')">End Class</button>`}
                  ${ytId && !c.savedAsRecordedId ? `<button class="btn btn-primary btn-sm" onclick="OpsBoardMod.convertLiveToRecorded('${c.id}')">Save as Recorded</button>` : (c.savedAsRecordedId ? `<span class="badge b-green">✓ Saved in Recorded</span>` : "")}
                  <button class="btn btn-danger btn-sm" onclick="OpsBoardMod.deleteLiveClass('${c.id}')">Delete</button>
                </td>
              </tr>`;
            }).join("") || `<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:16px;">Abhi koi Live Class publish nahi hui hai.</td></tr>`}</tbody>
          </table></div>
        </div>
      ` : `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Add Chapter-Wise YouTube Recorded Lecture (Unlisted Free)</div>
            <span class="badge b-blue">Auto-Synced to Student App</span>
          </div>
          <div class="form-grid">
            <div class="form-group"><label>Target Batch</label>
              <select id="rlBatch">
                <option value="All Batches">All Batches</option>
                ${batches.map(b => `<option value="${app.esc(b)}">${app.esc(b)}</option>`).join("")}
              </select>
            </div>
            <div class="form-group"><label>Subject *</label>
              <select id="rlSub">${subjects.map(s => `<option value="${app.esc(s)}">${app.esc(s)}</option>`).join("")}</select>
            </div>
            <div class="form-group"><label>Chapter Name *</label><input class="input" id="rlChapter" placeholder="e.g., Chapter 1: Real Numbers" /></div>
            <div class="form-group"><label>Lecture Title *</label><input class="input" id="rlTitle" placeholder="e.g., Lecture 1 — Basic Concepts & PYQs" /></div>
            <div class="form-group full"><label>YouTube Unlisted Video Link / ID *</label><input class="input" id="rlUrl" placeholder="https://youtu.be/xxxxxxxxxxx ya https://www.youtube.com/watch?v=..." /></div>
            <div class="form-group"><label>Duration (Optional)</label><input class="input" id="rlDuration" placeholder="e.g., 45 min" /></div>
            <div class="form-group"><label>Attached Notes PDF Link (Optional)</label><input class="input" id="rlNotesUrl" placeholder="https://..." /></div>
          </div>
          <button class="btn btn-primary" onclick="OpsBoardMod.addRecordedLecture()"><span class="material-icons-round">add_circle</span> Publish Recorded Lecture</button>
        </div>

        <div class="card">
          <div class="card-header"><div class="card-title">Published Recorded Lectures (${filteredLectures.length})</div></div>
          <div class="toolbar">
            <select onchange="OpsBoardMod.lecBatchFilter=this.value;TeacherApp.renderAll()">
              <option value="ALL">All Batches</option>
              <option value="All Batches" ${OpsBoardMod.lecBatchFilter === "All Batches" ? "selected" : ""}>Common (All Batches)</option>
              ${batches.map(b => `<option value="${app.esc(b)}" ${OpsBoardMod.lecBatchFilter === b ? "selected" : ""}>${app.esc(b)}</option>`).join("")}
            </select>
            <select onchange="OpsBoardMod.lecSubFilter=this.value;TeacherApp.renderAll()">
              <option value="ALL">All Subjects</option>
              ${subjects.map(s => `<option value="${app.esc(s)}" ${OpsBoardMod.lecSubFilter === s ? "selected" : ""}>${app.esc(s)}</option>`).join("")}
            </select>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Lecture</th><th>Subject &amp; Chapter</th><th>Batch</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>${filteredLectures.map(l => {
              const thumb = window.YouNexVideo ? window.YouNexVideo.getThumbUrl(l.youtubeId) : "";
              return `<tr>
                <td>
                  <div style="display:flex;align-items:center;gap:10px;">
                    ${thumb ? `<img src="${app.esc(thumb)}" alt="" style="width:68px;height:40px;object-fit:cover;border-radius:6px;border:1px solid var(--border);flex-shrink:0;" />` : ""}
                    <div>
                      <b>${app.esc(l.title)}</b>
                      <div style="font-size:11px;color:var(--muted);">${l.duration ? app.esc(l.duration) + ' • ' : ''}${app.formatDMY(l.date)}${l.fromLive ? ' • Live Replay' : ''}</div>
                    </div>
                  </div>
                </td>
                <td><b>${app.esc(l.subject)}</b><div style="font-size:11px;color:var(--muted);">${app.esc(l.chapter || '')}</div></td>
                <td><span class="badge b-blue">${app.esc(l.batch)}</span></td>
                <td><span class="badge ${l.published !== false ? 'b-green' : 'b-amber'}">${l.published !== false ? 'Published' : 'Hidden'}</span></td>
                <td style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="btn btn-outline btn-sm" onclick="OpsBoardMod.previewVideoModal('${app.esc(l.title).replace(/'/g, "")}','${app.esc(l.youtubeId)}',false)">Play</button>
                  <button class="btn btn-outline btn-sm" onclick="OpsBoardMod.toggleLecturePublish('${l.id}',${l.published !== false})">${l.published !== false ? 'Hide' : 'Publish'}</button>
                  <button class="btn btn-danger btn-sm" onclick="OpsBoardMod.deleteRecordedLecture('${l.id}')">Delete</button>
                </td>
              </tr>`;
            }).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:16px;">Abhi koi Recorded Lecture add nahi hua hai.</td></tr>`}</tbody>
          </table></div>
        </div>
      `}
    `;
  }
});

/* Student Performance & Smart Analytics */
TeacherApp.registerModule({
  id: "analytics", title: "Student Analytics", shortTitle: "Analytics", icon: "insights", order: 10,
  render(el, app) {
    const stus = app.getMyStudents();
    const results = app.data.results || {};
    el.innerHTML = `<div class="card">
      <div class="card-header"><div class="card-title">Student Performance & Smart Academic Insights</div></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Student</th><th>Batch</th><th>Attendance %</th><th>Exams Taken</th><th>Smart Insight</th></tr></thead>
        <tbody>${stus.map(s => {
          const attPct = TeaClassMod.getStudentAttStats(s.id).pct;
          let examCnt = 0, totalScore = 0;
          Object.values(results).forEach(rObj => { if (rObj && rObj[s.id] !== undefined) { examCnt++; totalScore += Number(rObj[s.id]); } });
          const avg = examCnt ? Math.round(totalScore / examCnt) : 0;
          const insight = attPct < 75 ? "Low Attendance Alert" : (examCnt > 0 && avg < 40) ? "Needs Extra Revision" : "On Track";
          return `<tr>
            <td><b>${app.esc(s.name)}</b> (${app.esc(s.admNo)})</td><td>${app.esc(s.batch)}</td>
            <td><b>${attPct}%</b></td><td>${examCnt} (Avg: ${avg})</td>
            <td><span class="badge ${insight === 'On Track' ? 'b-green' : 'b-red'}">${insight}</span></td>
          </tr>`;
        }).join("")}</tbody>
      </table></div></div>`;
  }
});

/* Digital Whiteboard */
TeacherApp.registerModule({
  id: "whiteboard", title: "Digital Whiteboard", shortTitle: "Board", icon: "draw", proKey: "online_mcq", order: 11,
  render(el) {
    el.innerHTML = `<div class="card">
      <div class="card-header">
        <div class="card-title">Interactive Teaching Whiteboard</div>
        <button class="btn btn-primary btn-sm" onclick="OpsBoardMod.shareBoardToBatch()">Save & Share to Batch</button>
      </div>
      <div class="wb-tools">
        <button class="btn btn-outline btn-sm" onclick="OpsBoardMod.wbTool='pen';OpsBoardMod.wbColor='#0f172a'">Black Pen</button>
        <button class="btn btn-outline btn-sm" style="color:#1a56db;" onclick="OpsBoardMod.wbTool='pen';OpsBoardMod.wbColor='#1a56db'">Blue Pen</button>
        <button class="btn btn-outline btn-sm" style="color:#dc2626;" onclick="OpsBoardMod.wbTool='pen';OpsBoardMod.wbColor='#dc2626'">Red Pen</button>
        <button class="btn btn-warning btn-sm" onclick="OpsBoardMod.wbTool='eraser'">Eraser</button>
        <button class="btn btn-outline btn-sm" onclick="OpsBoardMod.undoBoard()">Undo</button>
        <button class="btn btn-danger btn-sm" onclick="OpsBoardMod.clearBoard()">Clear</button>
      </div>
      <div class="wb-canvas-wrap"><canvas id="whiteboardCanvas"></canvas></div>
    </div>`;
    setTimeout(() => OpsBoardMod.initWhiteboard(), 50);
  }
});

/* Announcements */
TeacherApp.registerModule({
  id: "announcements", title: "Announcements", shortTitle: "Notices", icon: "campaign", order: 12,
  render(el, app) {
    el.innerHTML = `<div class="card">
      <div class="card-header"><div class="card-title">Send Batch Announcement & Reminders</div></div>
      <div class="form-grid">
        <div class="form-group"><label>Target Batch</label><select id="anBatch">${app.getMyBatches().map(b => `<option value="Batch: ${app.esc(b)}">${app.esc(b)}</option>`).join("")}</select></div>
        <div class="form-group"><label>Title *</label><input class="input" id="anTitle" placeholder="Sunday Test / Extra Class Notice" /></div>
        <div class="form-group full"><label>Message *</label><textarea id="anMsg" rows="2"></textarea></div>
      </div>
      <button class="btn btn-primary" onclick="OpsBoardMod.sendBatchAnnouncement()">Send Notice</button>
    </div>`;
  }
});

/* Teacher Attendance, Leave & Work Reports */
TeacherApp.registerModule({
  id: "leave_reports", title: "My Attendance & Leave", shortTitle: "Leave", icon: "event_available", order: 13,
  render(el, app) {
    const todayRec = ((app.data.teacherAttendance || {})[app.me.id] || {})[app.today()] || {};
    const leaves = Object.values(app.data.teacherLeaves || {}).filter(l => l.teacherId === app.me.id).reverse();

    el.innerHTML = `<div class="grid-2">
      <div class="card">
        <div class="card-header"><div class="card-title">Daily Faculty Check-In / Check-Out</div></div>
        <div style="margin-bottom:12px;font-size:13px;">
          Today (${app.formatDMY(app.today())}): <b>In: ${todayRec.checkIn || "—"}</b> | <b>Out: ${todayRec.checkOut || "—"}</b>
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-success" onclick="OpsBoardMod.punchAttendance('in')">Check-In Now</button>
          <button class="btn btn-warning" onclick="OpsBoardMod.punchAttendance('out')">Check-Out Now</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><div class="card-title">Apply for Leave</div></div>
        <div class="form-grid">
          <div class="form-group"><label>Leave Type</label><select id="lvType"><option>Casual Leave</option><option>Medical Leave</option><option>Emergency</option></select></div>
          <div class="form-group"><label>From Date</label><input type="date" class="input" id="lvFrom" value="${app.today()}" /></div>
          <div class="form-group"><label>To Date</label><input type="date" class="input" id="lvTo" value="${app.today()}" /></div>
          <div class="form-group"><label>Reason *</label><input class="input" id="lvReason" placeholder="Reason..." /></div>
        </div>
        <button class="btn btn-primary btn-sm" onclick="OpsBoardMod.applyLeave()">Submit Leave</button>
        <div style="margin-top:10px;">
          ${leaves.map(l => `<div style="font-size:12px;padding:5px 0;border-top:1px solid var(--border);display:flex;justify-content:space-between;">
            <span>${app.esc(l.type)} (${app.formatDMY(l.fromDate)})</span><span class="badge b-amber">${app.esc(l.status)}</span>
          </div>`).join("")}
        </div>
      </div>
    </div>`;
  }
});
