/* =========================================================================
   STUDENT MODULE 2: HOMEWORK, SUBJECTIVE WRITING, DOUBT BOX & LIVE CLASSES
   ========================================================================= */
window.StuWorkMod = {
  openSubmitHwModal(hwId) {
    const hw = (StudentApp.data.homework || {})[hwId];
    if (!hw) return;
    const prev = ((StudentApp.data.homeworkSubmissions || {})[hwId] || {})[StudentApp.me.id] || {};
    StudentApp.modal(`Submit Homework — ${hw.title}`, `
      <p style="font-size:12px;color:var(--muted);margin-bottom:10px;">
        Subject: <b>${StudentApp.esc(hw.subject)}</b> • Due Date: <b>${StudentApp.formatDMY(hw.due)}</b> • Max Marks: <b>${hw.maxMarks || 20}</b>
      </p>
      <div class="form-group"><label>Written Answer / Summary</label><textarea id="shwText" rows="3" placeholder="Apna uttar yahan likhein ya copy ki photo upload karein...">${StudentApp.esc(prev.textAnswer || '')}</textarea></div>
      <div class="form-group"><label>Upload Handwritten Answer Image / PDF (Cloudinary)</label><input type="file" id="shwFile" accept="image/*,.pdf" class="input" /></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="StudentApp.closeModal()">Cancel</button>
        <button class="btn btn-primary" id="shwBtn" onclick="StuWorkMod.submitHomework('${hwId}')">Submit Assignment</button>
      </div>
    `);
  },

  async submitHomework(hwId) {
    const txt = document.getElementById("shwText").value.trim();
    const f = document.getElementById("shwFile");
    if (!txt && (!f.files || !f.files[0])) return StudentApp.toast("Answer text likhein ya photo/PDF upload karein");

    const btn = document.getElementById("shwBtn");
    btn.disabled = true; btn.textContent = "Uploading...";
    try {
      let fileUrl = "";
      if (f.files && f.files[0]) fileUrl = await StudentApp.uploadFile(f.files[0], true);
      await StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/homeworkSubmissions/${hwId}/${StudentApp.me.id}`).set({
        studentId: StudentApp.me.id, studentName: StudentApp.me.name, admNo: StudentApp.me.admNo,
        textAnswer: txt, fileUrl, status: "Submitted", submittedAt: StudentApp.nowStamp()
      });
      StudentApp.closeModal();
      StudentApp.toast("Homework submitted to Teacher!");
    } catch (e) { StudentApp.toast("Error: " + e.message); }
    finally { btn.disabled = false; btn.textContent = "Submit Assignment"; }
  },

  async askDoubt() {
    const qText = document.getElementById("dbQText").value.trim();
    if (!qText) return StudentApp.toast("Apna doubt/prashn likhein");
    const btn = document.getElementById("dbAskBtn");
    btn.disabled = true; btn.textContent = "Sending...";
    try {
      let questionImg = "";
      const f = document.getElementById("dbQFile");
      if (f.files && f.files[0]) questionImg = await StudentApp.uploadFile(f.files[0], true);
      const id = "DBT_" + Date.now();
      await StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/doubts/${id}`).set({
        id, studentId: StudentApp.me.id, studentName: StudentApp.me.name, admNo: StudentApp.me.admNo,
        batch: StudentApp.me.batch, subject: document.getElementById("dbSub").value,
        chapter: document.getElementById("dbChap").value.trim(), questionText: qText,
        questionImg, status: "Open", createdAt: StudentApp.nowStamp()
      });
      document.getElementById("dbQText").value = "";
      document.getElementById("dbChap").value = "";
      document.getElementById("dbQFile").value = "";
      StudentApp.toast("Doubt sent to Subject Teacher!");
    } finally { btn.disabled = false; btn.textContent = "Ask Teacher"; }
  },

  reopenDoubt(id) {
    StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/doubts/${id}/status`).set("Reopened")
      .then(() => StudentApp.toast("Doubt reopened for Teacher follow-up"));
  }
};

/* Homework & Subjective Answer Writing */
StudentApp.registerModule({
  id: "homework", title: "Homework & Writing", titleHi: "होमवर्क और उत्तर लेखन", shortTitle: "Homework", icon: "assignment", order: 6,
  render(el, app) {
    const batch = app.me.batch || "";
    const hwList = Object.values(app.data.homework || {}).filter(h => h.batch === batch).reverse();
    const subs = app.data.homeworkSubmissions || {};

    el.innerHTML = `<div class="card">
      <div class="card-header"><div class="card-title">Homework & Subjective Answer Sheet Submission</div></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Subject & Title</th><th>Due Date</th><th>Worksheet</th><th>My Status & Marks</th><th>Action</th></tr></thead>
        <tbody>${hwList.map(h => {
          const mySub = (subs[h.id] || {})[app.me.id];
          const status = mySub ? mySub.status : "Pending";
          return `<tr>
            <td><b>${app.esc(h.subject)}</b>: ${app.esc(h.title)}</td>
            <td>${app.formatDMY(h.due)}</td>
            <td>${h.fileUrl ? `<a class="btn btn-outline btn-sm" href="${app.esc(h.fileUrl)}" target="_blank">View Paper</a>` : "—"}</td>
            <td>
              <span class="badge ${status === 'Checked' ? 'b-green' : status === 'Submitted' ? 'b-blue' : 'b-amber'}">${status}</span>
              ${mySub && mySub.marks !== undefined ? ` <b>(${mySub.marks}/${h.maxMarks || 20})</b>` : ""}
              ${mySub && mySub.feedback ? `<div style="font-size:11px;color:var(--muted);">Note: ${app.esc(mySub.feedback)}</div>` : ""}
            </td>
            <td><button class="btn btn-primary btn-sm" onclick="StuWorkMod.openSubmitHwModal('${h.id}')">${mySub ? 'Resubmit' : 'Upload Answer'}</button></td>
          </tr>`;
        }).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">No homework assigned yet.</td></tr>`}</tbody>
      </table></div></div>`;
  }
});

/* Doubt Solving System */
StudentApp.registerModule({
  id: "doubts", title: "Ask Doubt", titleHi: "डाउट पूछें", shortTitle: "Doubts", icon: "help_center", order: 7,
  render(el, app) {
    const myDoubts = Object.values(app.data.doubts || {}).filter(d => d.studentId === app.me.id).reverse();
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><div class="card-title">Ask a Doubt to Faculty (Text / Question Photo / PDF)</div></div>
        <div class="form-grid">
          <div class="form-group"><label>Subject</label><select id="dbSub">${app.getMySubjects().map(s => `<option>${app.esc(s)}</option>`).join("")}</select></div>
          <div class="form-group"><label>Chapter Name</label><input class="input" id="dbChap" placeholder="e.g., Trigonometry" /></div>
          <div class="form-group full"><label>Your Question / Doubt *</label><textarea id="dbQText" rows="2" placeholder="Apna prashn likhein..."></textarea></div>
          <div class="form-group full"><label>Upload Question Photo / PDF (Optional)</label><input type="file" id="dbQFile" accept="image/*,.pdf" class="input" /></div>
        </div>
        <button class="btn btn-primary" id="dbAskBtn" onclick="StuWorkMod.askDoubt()">Ask Teacher</button>
      </div>

      <div class="card">
        <div class="card-header"><div class="card-title">My Doubts & Teacher Solutions (${myDoubts.length})</div></div>
        ${myDoubts.map(d => `<div style="padding:11px 0;border-bottom:1px solid var(--border);">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span><span class="badge b-purple">${app.esc(d.subject)}</span> <b>${app.esc(d.chapter || '')}</b></span>
            <span class="badge ${d.status === 'Solved' ? 'b-green' : 'b-amber'}">${app.esc(d.status)}</span>
          </div>
          <div style="font-size:13px;margin:6px 0;"><b>Q:</b> ${app.esc(d.questionText)}</div>
          ${d.answerText ? `<div style="background:var(--primary-soft);padding:9px 11px;border-radius:9px;font-size:12.5px;margin-top:6px;">
            <b>Teacher Solution (${app.esc(d.solvedBy || 'Faculty')}):</b> ${app.esc(d.answerText)}
            ${d.answerFile ? `<div style="margin-top:5px;"><a href="${app.esc(d.answerFile)}" target="_blank" style="color:var(--primary);font-weight:700;">View Solution Image / PDF</a></div>` : ""}
          </div>` : ""}
          ${d.status === "Solved" ? `<button class="btn btn-outline btn-sm" style="margin-top:6px;" onclick="StuWorkMod.reopenDoubt('${d.id}')">Reopen Doubt</button>` : ""}
        </div>`).join("") || `<div style="font-size:13px;color:var(--muted);">No doubts asked yet.</div>`}
      </div>
    `;
  }
});

/* Live Online Classes */
StudentApp.registerModule({
  id: "liveclasses", title: "Live Classes", titleHi: "लाइव क्लास", shortTitle: "Live", icon: "videocam", order: 8,
  render(el, app) {
    const batch = app.me.batch || "";
    const classes = Object.values(app.data.liveClasses || {}).filter(c => c.batch === batch).reverse();
    el.innerHTML = `<div class="card">
      <div class="card-header"><div class="card-title">Live Interactive Online Classes</div></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Topic</th><th>Subject</th><th>Teacher</th><th>Started</th><th>Join</th></tr></thead>
        <tbody>${classes.map(c => `<tr>
          <td><b>${app.esc(c.topic)}</b></td><td>${app.esc(c.subject)}</td><td>${app.esc(c.teacher)}</td><td>${app.esc(c.startedAt)}</td>
          <td><a class="btn btn-success btn-sm" href="${app.esc(c.meetUrl)}" target="_blank">Join Live Class</a></td>
        </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">No live classes active right now.</td></tr>`}</tbody>
      </table></div></div>`;
  }
});
