/* =========================================================================
   MODULE 4: LIVE CLASS, STUDENT ANALYTICS, DIGITAL WHITEBOARD & LEAVE/REPORTS
   ========================================================================= */
window.OpsBoardMod = {
  wbColor: "#0f172a",
  wbSize: 3,
  wbTool: "pen",
  wbHistory: [],

  /* ---------------- LIVE VIRTUAL CLASSROOM (JITSI) ---------------- */
  startLiveClass() {
    if (!TeacherApp.canWrite()) return;
    const batch = document.getElementById("lcBatch").value;
    const sub = document.getElementById("lcSub").value;
    const topic = document.getElementById("lcTopic").value.trim() || `${sub} Live Class`;
    const roomSlug = `EduSaaS_${TeacherApp.session.tenantId}_${Date.now()}`;
    const meetUrl = `https://meet.jit.si/${roomSlug}`;
    const id = "LC_" + Date.now();

    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/liveClasses/${id}`).set({
      id, batch, subject: sub, topic, meetUrl, teacher: TeacherApp.me.name,
      date: TeacherApp.today(), startedAt: TeacherApp.nowStamp(), status: "Live Now"
    }).then(() => {
      TeacherApp.toast("Live Class room created!");
      TeacherApp.openExternalUrl(meetUrl);
    });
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

/* Live Class Module */
TeacherApp.registerModule({
  id: "liveclass", title: "Live Virtual Class", shortTitle: "Live", icon: "videocam", proKey: "online_mcq", order: 9,
  render(el, app) {
    const classes = Object.values(app.data.liveClasses || {}).reverse();
    el.innerHTML = `<div class="card">
      <div class="card-header"><div class="card-title">Live Class & Virtual Classroom (Jitsi Integration)</div></div>
      <div class="toolbar">
        <select id="lcBatch">${app.getMyBatches().map(b => `<option>${app.esc(b)}</option>`).join("")}</select>
        <select id="lcSub">${app.getMySubjects().map(s => `<option>${app.esc(s)}</option>`).join("")}</select>
        <input class="input" id="lcTopic" placeholder="Today's Live Topic" style="flex:1;" />
        <button class="btn btn-primary" onclick="OpsBoardMod.startLiveClass()"><span class="material-icons-round">video_call</span> Start Live Class</button>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Topic</th><th>Batch & Subject</th><th>Started</th><th>Join Link</th></tr></thead>
        <tbody>${classes.map(c => `<tr><td><b>${app.esc(c.topic)}</b></td><td>${app.esc(c.batch)} • ${app.esc(c.subject)}</td><td>${app.esc(c.startedAt)}</td>
        <td><a class="btn btn-success btn-sm" href="${app.esc(c.meetUrl)}" target="_blank">Join Room</a></td></tr>`).join("")}</tbody>
      </table></div></div>`;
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
