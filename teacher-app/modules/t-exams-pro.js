/* =========================================================================
   MODULE 3: PRO ONLINE EXAM SYSTEM, QUESTION BANK, COPY CHECK & BOARD PAPER
   ========================================================================= */
window.ExamProMod = {
  subView: "online",

  /* ---------------- ONLINE EXAM BUILDER ---------------- */
  openCreateOnlineExamModal() {
    if (!TeacherApp.canWrite() || !TeacherApp.hasPerm("canCreateExam")) {
      return TeacherApp.toast("Exam creation restricted by Admin");
    }
    TeacherApp.modal("Create Online Exam (PRO)", `
      <div class="form-grid">
        <div class="form-group full"><label>Exam Title *</label><input class="input" id="oeTitle" placeholder="Bihar Board Class 12th Model Test #1" /></div>
        <div class="form-group"><label>Class & Stream</label>
          <select id="oeClass"><option>Class 9th</option><option>Class 10th</option><option>Class 11th – Science</option><option>Class 11th – Arts</option><option>Class 12th – Science</option><option>Class 12th – Arts</option><option>Class 12th – Commerce</option></select>
        </div>
        <div class="form-group"><label>Batch</label><select id="oeBatch">${TeacherApp.getMyBatches().map(b => `<option>${TeacherApp.esc(b)}</option>`).join("")}</select></div>
        <div class="form-group"><label>Subject</label><select id="oeSub">${TeacherApp.getMySubjects().map(s => `<option>${TeacherApp.esc(s)}</option>`).join("")}</select></div>
        <div class="form-group"><label>Exam Mode</label>
          <select id="oeMode"><option>Scheduled Exam</option><option>Live Exam</option><option>Practice Test</option><option>Chapter Test</option><option>Full Mock Test</option></select>
        </div>
        <div class="form-group"><label>Duration (Minutes)</label><input type="number" class="input" id="oeDur" value="45" /></div>
        <div class="form-group"><label>Negative Marking</label><input type="number" step="0.05" class="input" id="oeNeg" value="0.25" /></div>
        <div class="form-group"><label>Passing Marks</label><input type="number" class="input" id="oePass" value="30" /></div>
        <div class="form-group"><label>Anti-Cheating Security</label><select id="oeAntiCheat"><option value="strict">Fullscreen + Tab-Switch Log + Shuffle</option><option value="standard">Shuffle Questions Only</option></select></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="TeacherApp.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="ExamProMod.saveOnlineExam()">Create Exam</button>
      </div>
    `);
  },

  saveOnlineExam() {
    const title = document.getElementById("oeTitle").value.trim();
    if (!title) return TeacherApp.toast("Exam title likhein");
    const id = "MCQ_" + Date.now();
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/mcqTests/${id}`).set({
      id, title, className: document.getElementById("oeClass").value,
      batch: document.getElementById("oeBatch").value, subject: document.getElementById("oeSub").value,
      mode: document.getElementById("oeMode").value, durationMin: Number(document.getElementById("oeDur").value || 45),
      negativeMark: Number(document.getElementById("oeNeg").value || 0), passMarks: Number(document.getElementById("oePass").value || 30),
      antiCheat: document.getElementById("oeAntiCheat").value, status: "Live", published: true,
      createdBy: TeacherApp.me.name, questions: []
    }).then(() => { TeacherApp.closeModal(); TeacherApp.toast("Online Exam created!"); });
  },

  openAddExamQuestionModal(examId) {
    const ex = (TeacherApp.data.mcqTests || {})[examId];
    if (!ex) return;
    const qs = Array.isArray(ex.questions) ? ex.questions : Object.values(ex.questions || {});
    TeacherApp.modal(`Exam Paper Builder — ${ex.title} (${qs.length} Qs)`, `
      <div class="form-grid">
        <div class="form-group"><label>Question Type</label>
          <select id="eqType"><option value="Single MCQ">Single MCQ</option><option value="Multiple Choice">Multiple Choice</option><option value="True / False">True / False</option><option value="Fill in the Blank">Fill in the Blank</option><option value="Numerical">Numerical</option><option value="Short Answer">Short Answer (Subjective)</option><option value="Long Answer">Long Answer (Subjective)</option></select>
        </div>
        <div class="form-group"><label>Difficulty</label><select id="eqDiff"><option>Easy</option><option>Medium</option><option>Hard</option></select></div>
        <div class="form-group full"><label>Question Statement *</label><textarea id="eqText" rows="2"></textarea></div>
        <div class="form-group"><label>Option A</label><input class="input" id="eqA" /></div>
        <div class="form-group"><label>Option B</label><input class="input" id="eqB" /></div>
        <div class="form-group"><label>Option C</label><input class="input" id="eqC" /></div>
        <div class="form-group"><label>Option D</label><input class="input" id="eqD" /></div>
        <div class="form-group"><label>Correct Answer / Key</label><input class="input" id="eqAns" placeholder="A / B / True / 42" /></div>
        <div class="form-group"><label>Marks</label><input type="number" class="input" id="eqMarks" value="1" /></div>
      </div>
      <div style="display:flex;justify-content:space-between;gap:8px;margin-top:10px;">
        <button class="btn btn-outline btn-sm" onclick="ExamProMod.importFromBank('${examId}')">Pull From Question Bank</button>
        <button class="btn btn-primary" onclick="ExamProMod.saveExamQuestion('${examId}')">+ Add Question</button>
      </div>
    `);
  },

  saveExamQuestion(examId) {
    const ex = (TeacherApp.data.mcqTests || {})[examId];
    const q = document.getElementById("eqText").value.trim();
    if (!q) return TeacherApp.toast("Question likhein");
    const qs = Array.isArray(ex.questions) ? [...ex.questions] : Object.values(ex.questions || {});
    const item = {
      type: document.getElementById("eqType").value, diff: document.getElementById("eqDiff").value,
      q, A: document.getElementById("eqA").value.trim(), B: document.getElementById("eqB").value.trim(),
      C: document.getElementById("eqC").value.trim(), D: document.getElementById("eqD").value.trim(),
      ans: document.getElementById("eqAns").value.trim(), marks: Number(document.getElementById("eqMarks").value || 1),
      subject: ex.subject, className: ex.className
    };
    qs.push(item);
    // Also save to reusable Question Bank
    const qbId = "QB_" + Date.now();
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/questionBanks/${qbId}`).set({ id: qbId, ...item });
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/mcqTests/${examId}/questions`).set(qs).then(() => {
      TeacherApp.toast(`Question #${qs.length} added & saved to Bank!`);
      this.openAddExamQuestionModal(examId);
    });
  },

  importFromBank(examId) {
    const ex = (TeacherApp.data.mcqTests || {})[examId];
    const bank = Object.values(TeacherApp.data.questionBanks || {}).filter(q => q.subject === ex.subject);
    if (!bank.length) return TeacherApp.toast("Question Bank me is subject ke questions nahi hain");
    const qs = Array.isArray(ex.questions) ? [...ex.questions] : Object.values(ex.questions || {});
    const merged = qs.concat(bank.slice(0, 10));
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/mcqTests/${examId}/questions`).set(merged)
      .then(() => TeacherApp.toast(`Imported ${Math.min(10, bank.length)} questions from Bank!`));
  },

  /* ---------------- LIVE MONITORING & CONTROLS ---------------- */
  openLiveMonitor(examId) {
    const ex = (TeacherApp.data.mcqTests || {})[examId];
    const stus = Object.values(TeacherApp.data.students || {}).filter(s => s.batch === ex.batch && s.status === "Active");
    const mon = (TeacherApp.data.examMonitoring || {})[examId] || {};

    TeacherApp.modal(`Live Exam Monitor — ${ex.title}`, `
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">
        <button class="btn btn-success btn-sm" onclick="ExamProMod.controlExam('${examId}','Live')">Start / Resume</button>
        <button class="btn btn-warning btn-sm" onclick="ExamProMod.controlExam('${examId}','Paused')">Pause</button>
        <button class="btn btn-outline btn-sm" onclick="ExamProMod.extendExamTime('${examId}',10)">+10 Min Extend</button>
        <button class="btn btn-danger btn-sm" onclick="ExamProMod.controlExam('${examId}','Ended')">End Exam</button>
      </div>
      <div class="table-wrap" style="max-height:290px;"><table>
        <thead><tr><th>Student</th><th>Status</th><th>Answered</th><th>Tab Switches</th></tr></thead>
        <tbody>${stus.map(s => {
          const m = mon[s.id] || { status: "Waiting", answered: 0, tabSwitches: 0 };
          return `<tr><td><b>${TeacherApp.esc(s.name)}</b></td><td><span class="badge b-blue">${m.status}</span></td><td>${m.answered || 0}</td>
          <td style="color:${(m.tabSwitches || 0) > 0 ? 'var(--danger)' : 'inherit'};font-weight:700;">${m.tabSwitches || 0}</td></tr>`;
        }).join("")}</tbody>
      </table></div>
    `);
  },

  controlExam(examId, status) {
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/mcqTests/${examId}/status`).set(status)
      .then(() => TeacherApp.toast(`Exam status: ${status}`));
  },

  extendExamTime(examId, extraMin) {
    const ex = (TeacherApp.data.mcqTests || {})[examId];
    const nextDur = Number(ex.durationMin || 30) + extraMin;
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/mcqTests/${examId}/durationMin`).set(nextDur)
      .then(() => TeacherApp.toast(`Extended by +${extraMin} minutes!`));
  },

  /* ---------------- OFFLINE BIHAR BOARD QUESTION PAPER GENERATOR ---------------- */
  printBoardQuestionPaper() {
    const m = TeacherApp.tenantMeta;
    const cls = document.getElementById("bpClass").value;
    const sub = document.getElementById("bpSub").value;
    const marks = document.getElementById("bpMarks").value;
    const dur = document.getElementById("bpDur").value;
    const content = document.getElementById("bpBody").innerHTML;

    TeacherApp.printA4(`
      <div style="border:2px solid #0f172a;padding:12mm;font-family:Inter,'Noto Sans Devanagari',sans-serif;">
        <div style="text-align:center;border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:10px;">
          <h1 style="font-size:21px;margin:0;text-transform:uppercase;">${TeacherApp.esc(m.name)}</h1>
          <div style="font-size:13px;font-weight:700;margin-top:3px;">BIHAR BOARD PATTERN MODEL / WEEKLY TEST PAPER</div>
          <div style="font-size:12px;margin-top:3px;"><b>Class:</b> ${TeacherApp.esc(cls)} | <b>Subject:</b> ${TeacherApp.esc(sub)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;border-bottom:1px solid #0f172a;padding-bottom:6px;margin-bottom:12px;">
          <span>Time: ${TeacherApp.esc(dur)}</span>
          <span>Full Marks: ${TeacherApp.esc(marks)}</span>
        </div>
        <div style="font-size:11.5px;font-style:italic;margin-bottom:12px;">
          निर्देश: परीक्षार्थी यथासंभव अपने शब्दों में ही उत्तर दें। सभी प्रश्न अनिवार्य हैं।
        </div>
        <div style="font-size:14px;line-height:1.75;white-space:pre-wrap;">${content}</div>
      </div>
    `);
  }
};

TeacherApp.registerModule({
  id: "exams", title: "Exams (Online PRO + Offline)", shortTitle: "Exams", icon: "quiz", proKey: "online_mcq", order: 8,
  render(el, app) {
    const tests = Object.values(app.data.mcqTests || {}).reverse();
    const bank = Object.values(app.data.questionBanks || {}).reverse();

    el.innerHTML = `
      <div class="seg-bar">
        <button class="seg-pill ${ExamProMod.subView === 'online' ? 'active' : ''}" onclick="ExamProMod.subView='online';app.renderAll()">Online PRO Exams (${tests.length})</button>
        <button class="seg-pill ${ExamProMod.subView === 'bank' ? 'active' : ''}" onclick="ExamProMod.subView='bank';app.renderAll()">Question Bank (${bank.length})</button>
        <button class="seg-pill ${ExamProMod.subView === 'offline' ? 'active' : ''}" onclick="ExamProMod.subView='offline';app.renderAll()">Bihar Board Paper Maker</button>
      </div>

      ${ExamProMod.subView === "online" ? `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Online Examination System (PRO)</div>
            <button class="btn btn-primary btn-sm" onclick="ExamProMod.openCreateOnlineExamModal()">+ Create Online Exam</button>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Exam Title</th><th>Class & Batch</th><th>Mode & Timer</th><th>Qs</th><th>Status</th><th>Controls</th></tr></thead>
            <tbody>${tests.map(t => {
              const qCnt = Array.isArray(t.questions) ? t.questions.length : Object.keys(t.questions || {}).length;
              return `<tr>
                <td><b>${app.esc(t.title)}</b></td><td>${app.esc(t.className || '')} (${app.esc(t.batch)})</td>
                <td>${app.esc(t.mode || 'Live')} • ${t.durationMin}m (-${t.negativeMark})</td><td><b>${qCnt}</b></td>
                <td><span class="badge b-green">${app.esc(t.status || 'Live')}</span></td>
                <td>
                  <button class="btn btn-primary btn-sm" onclick="ExamProMod.openAddExamQuestionModal('${t.id}')">+ Questions</button>
                  <button class="btn btn-warning btn-sm" onclick="ExamProMod.openLiveMonitor('${t.id}')">Live Monitor</button>
                </td>
              </tr>`;
            }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No online exams yet</td></tr>`}</tbody>
          </table></div>
        </div>
      ` : ExamProMod.subView === "bank" ? `
        <div class="card">
          <div class="card-header"><div class="card-title">Reusable Subject-Wise Question Bank</div></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Subject</th><th>Type</th><th>Difficulty</th><th>Question</th><th>Answer</th></tr></thead>
            <tbody>${bank.slice(0, 30).map(q => `<tr>
              <td><b>${app.esc(q.subject)}</b></td><td>${app.esc(q.type)}</td><td><span class="badge b-blue">${app.esc(q.diff)}</span></td>
              <td style="white-space:normal;max-width:320px;">${app.esc(q.q)}</td><td><b>${app.esc(q.ans)}</b></td>
            </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">Questions added to exams automatically save here.</td></tr>`}</tbody>
          </table></div>
        </div>
      ` : `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Bihar Board Matric / Inter Question Paper Generator</div>
            <button class="btn btn-primary btn-sm" onclick="ExamProMod.printBoardQuestionPaper()"><span class="material-icons-round">print</span> Print A4 Question Paper</button>
          </div>
          <div class="form-grid">
            <div class="form-group"><label>Class & Stream</label><select id="bpClass"><option>Class 10th (Matric)</option><option>Class 12th – Arts</option><option>Class 12th – Science</option><option>Class 12th – Commerce</option></select></div>
            <div class="form-group"><label>Subject</label><select id="bpSub">${app.getMySubjects().map(s => `<option>${app.esc(s)}</option>`).join("")}</select></div>
            <div class="form-group"><label>Full Marks</label><input class="input" id="bpMarks" value="50" /></div>
            <div class="form-group"><label>Duration</label><input class="input" id="bpDur" value="1 Hour 30 Min" /></div>
            <div class="form-group full">
              <label>Section-A (Objective) & Section-B (Subjective) Questions</label>
              <div id="bpBody" contenteditable="true" style="min-height:180px;border:1px solid var(--border);border-radius:10px;padding:12px;font-size:13.5px;line-height:1.7;"><b>खंड-अ (वस्तुनिष्ठ प्रश्न — 1 × 10 = 10 अंक)</b>
1. भारतीय संविधान के प्रारूप समिति के अध्यक्ष कौन थे?
(A) डॉ. राजेंद्र प्रसाद   (B) डॉ. भीमराव अंबेडकर   (C) पं. नेहरू   (D) सरदार पटेल

<b>खंड-ब (लघु उत्तरीय प्रश्न — 2 × 5 = 10 अंक)</b>
1. लोकतंत्र की दो प्रमुख विशेषताओं का वर्णन करें।</div>
            </div>
          </div>
        </div>
      `}
    `;
  }
});
