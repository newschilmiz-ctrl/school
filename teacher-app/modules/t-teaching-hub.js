/* =========================================================================
   MODULE 2: STUDY MATERIALS, HOMEWORK EVALUATION, DOUBTS & LESSON PLANS
   ========================================================================= */
window.TeachHubMod = {
  /* ---------------- STUDY MATERIALS ---------------- */
  openMaterialModal() {
    if (!TeacherApp.canWrite()) return;
    TeacherApp.modal("Upload Study Material (Class → Chapter → Topic)", `
      <div class="form-grid">
        <div class="form-group"><label>Class / Stream</label>
          <select id="mtClass"><option>Class 9th</option><option>Class 10th</option><option>Class 11th – Science</option><option>Class 11th – Arts</option><option>Class 12th – Science</option><option>Class 12th – Arts</option><option>Competitive</option></select>
        </div>
        <div class="form-group"><label>Subject</label><select id="mtSub">${TeacherApp.getMySubjects().map(s => `<option>${TeacherApp.esc(s)}</option>`).join("")}</select></div>
        <div class="form-group"><label>Chapter Name *</label><input class="input" id="mtChap" placeholder="Chapter 1: Real Numbers" /></div>
        <div class="form-group"><label>Topic Name</label><input class="input" id="mtTopic" placeholder="Euclid Division Lemma" /></div>
        <div class="form-group"><label>Material Category</label>
          <select id="mtCat"><option>Chapter-wise PDF Notes</option><option>Important Questions</option><option>Bihar Board Model Paper</option><option>Revision Material</option><option>Video Lecture Link</option></select>
        </div>
        <div class="form-group"><label>Assign Batch</label><select id="mtBatch"><option value="All Batches">All My Batches</option>${TeacherApp.getMyBatches().map(b => `<option>${TeacherApp.esc(b)}</option>`).join("")}</select></div>
        <div class="form-group full"><label>Material Title *</label><input class="input" id="mtTitle" placeholder="Complete Formula & VVI Questions PDF" /></div>
        <div class="form-group"><label>Upload PDF / Image Notes (Images auto ≤30KB)</label><input type="file" id="mtFile" accept=".pdf,image/*,audio/*" class="input" /></div>
        <div class="form-group"><label>OR YouTube / Drive Link</label><input class="input" id="mtUrl" placeholder="https://youtu.be/..." /></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="TeacherApp.closeModal()">Cancel</button>
        <button class="btn btn-primary" id="mtSaveBtn" onclick="TeachHubMod.saveMaterial()">Publish Material</button>
      </div>
    `);
  },

  async saveMaterial() {
    const title = document.getElementById("mtTitle").value.trim();
    if (!title) return TeacherApp.toast("Title zaroori hai");
    const btn = document.getElementById("mtSaveBtn");
    btn.disabled = true; btn.textContent = "Uploading...";
    try {
      let url = document.getElementById("mtUrl").value.trim();
      const f = document.getElementById("mtFile");
      if (f.files && f.files[0]) url = await TeacherApp.uploadFile(f.files[0], true);
      const id = "MAT_" + Date.now();
      await TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/materials/${id}`).set({
        id, title, className: document.getElementById("mtClass").value,
        subject: document.getElementById("mtSub").value, chapter: document.getElementById("mtChap").value.trim(),
        topic: document.getElementById("mtTopic").value.trim(), type: document.getElementById("mtCat").value,
        batch: document.getElementById("mtBatch").value, url, published: true, views: 0,
        uploadedBy: TeacherApp.me.name, date: TeacherApp.today()
      });
      TeacherApp.closeModal();
      TeacherApp.toast("Study Material published!");
    } catch (e) { TeacherApp.toast("Error: " + e.message); }
    finally { btn.disabled = false; btn.textContent = "Publish Material"; }
  },

  /* ---------------- HOMEWORK & COPY CHECKING ---------------- */
  openHomeworkModal() {
    if (!TeacherApp.canWrite()) return;
    TeacherApp.modal("Create Homework Assignment", `
      <div class="form-grid">
        <div class="form-group full"><label>Homework Title *</label><input class="input" id="hwTitle" placeholder="Solve Exercise 3.2 (Q1 to Q15)" /></div>
        <div class="form-group"><label>Batch</label><select id="hwBatch">${TeacherApp.getMyBatches().map(b => `<option>${TeacherApp.esc(b)}</option>`).join("")}</select></div>
        <div class="form-group"><label>Subject</label><select id="hwSub">${TeacherApp.getMySubjects().map(s => `<option>${TeacherApp.esc(s)}</option>`).join("")}</select></div>
        <div class="form-group"><label>Chapter</label><input class="input" id="hwChap" placeholder="Chapter 3" /></div>
        <div class="form-group"><label>Due Date *</label><input type="date" class="input" id="hwDue" value="${TeacherApp.today()}" /></div>
        <div class="form-group"><label>Max Marks</label><input type="number" class="input" id="hwMax" value="20" /></div>
        <div class="form-group"><label>Late Submission</label><select id="hwLate"><option value="Allow">Allow with Late Tag</option><option value="Strict">Block After Due Date</option></select></div>
        <div class="form-group full"><label>Questions / Instructions</label><textarea id="hwDesc" rows="2"></textarea></div>
        <div class="form-group full"><label>Attach Worksheet PDF / Image</label><input type="file" id="hwFile" accept=".pdf,image/*" class="input" /></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="TeacherApp.closeModal()">Cancel</button>
        <button class="btn btn-primary" id="hwSaveBtn" onclick="TeachHubMod.saveHomework()">Assign Homework</button>
      </div>
    `);
  },

  async saveHomework() {
    const title = document.getElementById("hwTitle").value.trim();
    if (!title) return TeacherApp.toast("Homework title likhein");
    const btn = document.getElementById("hwSaveBtn");
    btn.disabled = true; btn.textContent = "Saving...";
    try {
      let fileUrl = "";
      const f = document.getElementById("hwFile");
      if (f.files && f.files[0]) fileUrl = await TeacherApp.uploadFile(f.files[0], true);
      const id = "HW_" + Date.now();
      await TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/homework/${id}`).set({
        id, title, batch: document.getElementById("hwBatch").value, subject: document.getElementById("hwSub").value,
        chapter: document.getElementById("hwChap").value.trim(), due: document.getElementById("hwDue").value,
        maxMarks: Number(document.getElementById("hwMax").value || 20), latePolicy: document.getElementById("hwLate").value,
        desc: document.getElementById("hwDesc").value.trim(), fileUrl, assignedBy: TeacherApp.me.name, checkedCount: 0
      });
      TeacherApp.closeModal();
      TeacherApp.toast("Homework assigned!");
    } finally { btn.disabled = false; btn.textContent = "Assign Homework"; }
  },

  openEvaluateHwModal(hwId) {
    const hw = (TeacherApp.data.homework || {})[hwId];
    if (!hw) return;
    const stus = Object.values(TeacherApp.data.students || {}).filter(s => s.batch === hw.batch && s.status === "Active");
    const subs = (TeacherApp.data.homeworkSubmissions || {})[hwId] || {};

    TeacherApp.modal(`Check Homework — ${hw.title} (Max: ${hw.maxMarks || 20})`, `
      <div class="table-wrap" style="max-height:330px;"><table>
        <thead><tr><th>Student</th><th>Submission</th><th>Marks</th><th>Feedback & Status</th></tr></thead>
        <tbody>${stus.map(s => {
          const sub = subs[s.id] || {};
          return `<tr>
            <td><b>${TeacherApp.esc(s.name)}</b><div style="font-size:10.5px;color:var(--muted);">${TeacherApp.esc(s.admNo)}</div></td>
            <td>${sub.fileUrl ? `<a href="${TeacherApp.esc(sub.fileUrl)}" target="_blank">View Copy</a>` : (sub.textAnswer ? TeacherApp.esc(sub.textAnswer) : '<span style="color:var(--muted);">Offline / Pending</span>')}</td>
            <td><input type="number" class="input hw-mk" data-sid="${s.id}" value="${sub.marks ?? ''}" style="width:70px;padding:5px;" /></td>
            <td>
              <input class="input hw-fb" data-sid="${s.id}" value="${TeacherApp.esc(sub.feedback || '')}" placeholder="Good / Rewrite" style="width:120px;padding:5px;" />
            </td>
          </tr>`;
        }).join("")}</tbody>
      </table></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="TeacherApp.closeModal()">Close</button>
        <button class="btn btn-primary" onclick="TeachHubMod.saveHwEvaluation('${hwId}')">Save Checked Marks</button>
      </div>
    `);
  },

  saveHwEvaluation(hwId) {
    const updates = {};
    let checked = 0;
    document.querySelectorAll(".hw-mk").forEach(inp => {
      const sid = inp.dataset.sid;
      const fb = document.querySelector(`.hw-fb[data-sid="${sid}"]`).value.trim();
      if (inp.value !== "" || fb) {
        checked++;
        updates[sid] = { marks: Number(inp.value || 0), feedback: fb, status: "Checked", checkedAt: TeacherApp.nowStamp() };
      }
    });
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/homeworkSubmissions/${hwId}`).update(updates);
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/homework/${hwId}/checkedCount`).set(checked).then(() => {
      TeacherApp.closeModal();
      TeacherApp.toast("Homework evaluation saved!");
    });
  },

  /* ---------------- DOUBT SOLVING ---------------- */
  openReplyDoubtModal(doubtId) {
    const d = (TeacherApp.data.doubts || {})[doubtId];
    if (!d) return;
    TeacherApp.modal(`Solve Doubt — ${d.studentName || 'Student'}`, `
      <div style="background:#f8fafc;padding:10px;border-radius:10px;margin-bottom:10px;font-size:13px;">
        <div><b>Subject:</b> ${TeacherApp.esc(d.subject)} • <b>Chapter:</b> ${TeacherApp.esc(d.chapter || 'General')}</div>
        <div style="margin-top:5px;">${TeacherApp.esc(d.questionText)}</div>
        ${d.questionImg ? `<a href="${TeacherApp.esc(d.questionImg)}" target="_blank" style="display:inline-block;margin-top:6px;color:var(--primary);font-weight:600;">View Student Question Image/PDF</a>` : ""}
      </div>
      <div class="form-group"><label>Teacher Solution / Explanation *</label><textarea id="dbReplyTxt" rows="3">${TeacherApp.esc(d.answerText || '')}</textarea></div>
      <div class="form-group"><label>Attach Solution Image / Handwritten Note (Cloudinary)</label><input type="file" id="dbReplyFile" accept="image/*,.pdf" class="input" /></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="TeacherApp.closeModal()">Cancel</button>
        <button class="btn btn-success" id="dbSaveBtn" onclick="TeachHubMod.saveDoubtReply('${doubtId}')">Send Solution & Mark Solved</button>
      </div>
    `);
  },

  async saveDoubtReply(doubtId) {
    const ans = document.getElementById("dbReplyTxt").value.trim();
    if (!ans) return TeacherApp.toast("Solution likhein");
    const btn = document.getElementById("dbSaveBtn");
    btn.disabled = true;
    try {
      let ansUrl = "";
      const f = document.getElementById("dbReplyFile");
      if (f.files && f.files[0]) ansUrl = await TeacherApp.uploadFile(f.files[0], true);
      await TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/doubts/${doubtId}`).update({
        answerText: ans, answerFile: ansUrl, solvedBy: TeacherApp.me.name, status: "Solved", solvedAt: TeacherApp.nowStamp()
      });
      TeacherApp.closeModal();
      TeacherApp.toast("Doubt marked as Solved!");
    } finally { btn.disabled = false; }
  },

  /* ---------------- LESSON PLANNING ---------------- */
  addLessonPlan() {
    const chap = document.getElementById("lpChap").value.trim();
    const topic = document.getElementById("lpTopic").value.trim();
    if (!chap || !topic) return TeacherApp.toast("Chapter aur Topic likhein");
    const id = "LP_" + Date.now();
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/lessonPlans/${TeacherApp.me.id}/${id}`).set({
      id, subject: document.getElementById("lpSub").value, batch: document.getElementById("lpBatch").value,
      chapter: chap, topic, targetDate: document.getElementById("lpDate").value, status: "Planned"
    }).then(() => { document.getElementById("lpChap").value = ""; document.getElementById("lpTopic").value = ""; TeacherApp.toast("Lesson plan added!"); });
  },

  toggleLessonStatus(id, cur) {
    const next = cur === "Completed" ? "In Progress" : "Completed";
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/lessonPlans/${TeacherApp.me.id}/${id}/status`).set(next);
  }
};

/* Register Study Materials Module */
TeacherApp.registerModule({
  id: "materials", title: "Study Materials", shortTitle: "Notes", icon: "folder_special", order: 4,
  render(el, app) {
    const list = Object.values(app.data.materials || {}).reverse();
    el.innerHTML = `<div class="card">
      <div class="card-header"><div class="card-title">Study Materials (Class → Subject → Chapter → Topic)</div><button class="btn btn-primary btn-sm" onclick="TeachHubMod.openMaterialModal()">+ Upload Notes</button></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Class & Subject</th><th>Chapter / Topic</th><th>Title</th><th>Category</th><th>Link</th></tr></thead>
        <tbody>${list.map(m => `<tr>
          <td><b>${app.esc(m.className || 'All')}</b> • ${app.esc(m.subject || '')}</td>
          <td>${app.esc(m.chapter || '—')} <div style="font-size:11px;color:var(--muted);">${app.esc(m.topic || '')}</div></td>
          <td><b>${app.esc(m.title)}</b></td><td><span class="badge b-blue">${app.esc(m.type)}</span></td>
          <td>${m.url ? `<a class="btn btn-outline btn-sm" href="${app.esc(m.url)}" target="_blank">Open</a>` : "—"}</td>
        </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">No notes uploaded yet</td></tr>`}</tbody>
      </table></div></div>`;
  }
});

/* Register Homework Module */
TeacherApp.registerModule({
  id: "homework", title: "Homework", shortTitle: "Homework", icon: "assignment", order: 5,
  render(el, app) {
    const list = Object.values(app.data.homework || {}).reverse();
    el.innerHTML = `<div class="card">
      <div class="card-header"><div class="card-title">Homework & Copy Evaluation</div><button class="btn btn-primary btn-sm" onclick="TeachHubMod.openHomeworkModal()">+ Create Homework</button></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Title</th><th>Batch & Subject</th><th>Due Date</th><th>Checked</th><th>Actions</th></tr></thead>
        <tbody>${list.map(h => `<tr>
          <td><b>${app.esc(h.title)}</b></td><td>${app.esc(h.batch)} (${app.esc(h.subject)})</td><td>${app.formatDMY(h.due)}</td>
          <td><span class="badge b-green">${h.checkedCount || 0} Checked</span></td>
          <td><button class="btn btn-primary btn-sm" onclick="TeachHubMod.openEvaluateHwModal('${h.id}')">Check Copies</button></td>
        </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">No homework assigned</td></tr>`}</tbody>
      </table></div></div>`;
  }
});

/* Register Doubt Solving Module */
TeacherApp.registerModule({
  id: "doubts", title: "Doubt Solving", shortTitle: "Doubts", icon: "help_center", order: 6,
  render(el, app) {
    const list = Object.values(app.data.doubts || {}).reverse();
    el.innerHTML = `<div class="card">
      <div class="card-header"><div class="card-title">Student Doubts Inbox (Text / Image / PDF)</div></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Student</th><th>Subject / Chapter</th><th>Doubt</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>${list.map(d => `<tr>
          <td><b>${app.esc(d.studentName || 'Student')}</b></td><td>${app.esc(d.subject)} (${app.esc(d.chapter || '')})</td>
          <td style="white-space:normal;max-width:240px;">${app.esc(d.questionText)}</td>
          <td><span class="badge ${d.status === 'Solved' ? 'b-green' : 'b-amber'}">${app.esc(d.status || 'Open')}</span></td>
          <td><button class="btn btn-primary btn-sm" onclick="TeachHubMod.openReplyDoubtModal('${d.id}')">Reply / Solve</button></td>
        </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">No student doubts pending</td></tr>`}</tbody>
      </table></div></div>`;
  }
});

/* Register Lesson Plan & Syllabus Tracker */
TeacherApp.registerModule({
  id: "lessons", title: "Lesson Plan & Syllabus", shortTitle: "Syllabus", icon: "menu_book", order: 7,
  render(el, app) {
    const plans = Object.values((app.data.lessonPlans || {})[app.me.id] || {});
    const done = plans.filter(p => p.status === "Completed").length;
    const pct = plans.length ? Math.round((done / plans.length) * 100) : 0;

    el.innerHTML = `<div class="card">
      <div class="card-header"><div class="card-title">Syllabus Completion Tracker (${done}/${plans.length} Topics • ${pct}%)</div></div>
      <div class="prog-track" style="margin-bottom:14px;"><div class="prog-bar" style="width:${pct}%"></div></div>
      <div class="toolbar">
        <select id="lpBatch">${app.getMyBatches().map(b => `<option>${app.esc(b)}</option>`).join("")}</select>
        <select id="lpSub">${app.getMySubjects().map(s => `<option>${app.esc(s)}</option>`).join("")}</select>
        <input class="input" id="lpChap" placeholder="Chapter Name" />
        <input class="input" id="lpTopic" placeholder="Topic Name" />
        <input type="date" class="input" id="lpDate" value="${app.today()}" />
        <button class="btn btn-primary" onclick="TeachHubMod.addLessonPlan()">+ Add Topic</button>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Batch & Subject</th><th>Chapter & Topic</th><th>Target Date</th><th>Status</th><th>Toggle</th></tr></thead>
        <tbody>${plans.map(p => `<tr>
          <td><b>${app.esc(p.batch)}</b> • ${app.esc(p.subject)}</td><td>${app.esc(p.chapter)} — ${app.esc(p.topic)}</td><td>${app.formatDMY(p.targetDate)}</td>
          <td><span class="badge ${p.status === 'Completed' ? 'b-green' : 'b-amber'}">${app.esc(p.status)}</span></td>
          <td><button class="btn btn-outline btn-sm" onclick="TeachHubMod.toggleLessonStatus('${p.id}','${p.status}')">${p.status === 'Completed' ? 'Reopen' : 'Mark Completed'}</button></td>
        </tr>`).join("")}</tbody>
      </table></div></div>`;
  }
});
