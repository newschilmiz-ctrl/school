/* =========================================================================
   STUDENT MODULE 3: ONLINE CBT EXAM ENGINE, MCQ PRACTICE, ANALYTICS & MARKSHEET
   ========================================================================= */
window.StuExamMod = {
  activeTestId: null,
  qIndex: 0,
  answers: {},
  markedReview: {},
  secondsLeft: 0,
  timerHandle: null,
  tabSwitches: 0,

  practiceIdx: 0,
  practiceShowAns: false,
  practiceMode: "all", // all | wrong

  /* ---------------- START CBT ONLINE EXAM ---------------- */
  openInstructions(testId) {
    if (StudentApp.isFeeLocked()) return StudentApp.toast("Fee due hone ke karan Online Exam locked hai.");
    const t = (StudentApp.data.mcqTests || {})[testId];
    if (!t) return;
    if (t.status === "Ended" || t.status === "Paused") return StudentApp.toast(`Exam abhi ${t.status} hai.`);
    const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
    if (!qs.length) return StudentApp.toast("Is exam me abhi questions add nahi hue hain.");

    const existingAttempt = ((StudentApp.data.examAttempts || {})[testId] || {})[StudentApp.me.id];
    if (existingAttempt && existingAttempt.submitted) {
      return StudentApp.toast("Aap yeh exam pehle hi submit kar chuke hain! Results tab dekhein.");
    }

    StudentApp.modal(`Exam Instructions — ${t.title}`, `
      <div style="font-size:13px;line-height:1.8;background:#f8fafc;color:#0f172a;padding:12px;border-radius:10px;margin-bottom:12px;">
        <div><b>Class & Subject:</b> ${StudentApp.esc(t.className || '')} • ${StudentApp.esc(t.subject)}</div>
        <div><b>Total Questions:</b> ${qs.length} Questions</div>
        <div><b>Duration:</b> ${t.durationMin || 30} Minutes (Auto-Submit on Time Expiry)</div>
        <div><b>Negative Marking:</b> -${t.negativeMark || 0} marks per wrong answer</div>
      </div>
      <ul style="font-size:12px;color:var(--muted);padding-left:18px;margin-bottom:14px;line-height:1.6;">
        <li>Exam ke dauran har answer automatically server par save hota rahega।</li>
        <li>Tab switch ya app minimize karne par warning log hogi।</li>
        <li>Time khatam hote hi test apne-aap submit ho jayega।</li>
      </ul>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-outline" onclick="StudentApp.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="StudentApp.closeModal();StuExamMod.startExam('${testId}')">Start Online Exam Now</button>
      </div>
    `);
  },

  startExam(testId) {
    const t = (StudentApp.data.mcqTests || {})[testId];
    if (!t) return;
    const saved = ((StudentApp.data.examAttempts || {})[testId] || {})[StudentApp.me.id] || {};
    this.activeTestId = testId;
    this.qIndex = 0;
    this.answers = saved.answers || {};
    this.markedReview = saved.markedReview || {};
    this.tabSwitches = saved.tabSwitches || 0;
    this.secondsLeft = Number(t.durationMin || 30) * 60;

    // Live monitoring heartbeat for Teacher App
    StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/examMonitoring/${testId}/${StudentApp.me.id}`).set({
      status: "Active", answered: Object.keys(this.answers).length, tabSwitches: this.tabSwitches
    });

    clearInterval(this.timerHandle);
    this.timerHandle = setInterval(() => {
      this.secondsLeft--;
      const timerEl = document.getElementById("cbtLiveTimer");
      if (timerEl) {
        const m = String(Math.floor(this.secondsLeft / 60)).padStart(2, "0");
        const s = String(this.secondsLeft % 60).padStart(2, "0");
        timerEl.textContent = `${m}:${s}`;
      }
      if (this.secondsLeft <= 0) {
        this.submitExam(true);
      }
    }, 1000);

    StudentApp.renderAll();
  },

  selectOption(val) {
    this.answers[this.qIndex] = val;
    this.autoSaveAttempt();
    StudentApp.renderAll();
  },

  toggleReview() {
    this.markedReview[this.qIndex] = !this.markedReview[this.qIndex];
    StudentApp.renderAll();
  },

  clearAnswer() {
    delete this.answers[this.qIndex];
    this.autoSaveAttempt();
    StudentApp.renderAll();
  },

  autoSaveAttempt() {
    if (!this.activeTestId) return;
    const tid = StudentApp.session.tenantId;
    const sid = StudentApp.me.id;
    StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${tid}/examAttempts/${this.activeTestId}/${sid}`).update({
      answers: this.answers, markedReview: this.markedReview, tabSwitches: this.tabSwitches, updatedAt: StudentApp.nowStamp()
    });
    StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${tid}/examMonitoring/${this.activeTestId}/${sid}`).update({
      status: "Active", answered: Object.keys(this.answers).length, tabSwitches: this.tabSwitches
    });
  },

  submitExam(auto = false) {
    if (!this.activeTestId) return;
    clearInterval(this.timerHandle);
    const testId = this.activeTestId;
    const t = (StudentApp.data.mcqTests || {})[testId];
    const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
    const neg = Number(t.negativeMark || 0);

    let score = 0, maxTotal = 0, correct = 0, wrong = 0;
    const wrongUpdates = {};

    qs.forEach((q, idx) => {
      const m = Number(q.marks || 1);
      maxTotal += m;
      const given = String(this.answers[idx] || "").trim();
      const key = String(q.ans || "").trim();
      if (!given) return;
      if (given.toLowerCase() === key.toLowerCase()) {
        score += m;
        correct++;
      } else {
        score -= neg;
        wrong++;
        wrongUpdates["WQ_" + idx + "_" + Date.now()] = { ...q, myWrongAns: given };
      }
    });

    score = Math.max(0, Math.round(score * 100) / 100);
    const tid = StudentApp.session.tenantId;
    const sid = StudentApp.me.id;

    StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${tid}/examAttempts/${testId}/${sid}`).set({
      submitted: true, answers: this.answers, score, maxTotal, correct, wrong, submittedAt: StudentApp.nowStamp()
    });
    StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${tid}/results/${testId}/${sid}`).set(score);
    StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${tid}/examMonitoring/${testId}/${sid}`).update({
      status: "Submitted", answered: Object.keys(this.answers).length, tabSwitches: this.tabSwitches
    });
    if (Object.keys(wrongUpdates).length) {
      StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${tid}/wrongQuestions/${sid}`).update(wrongUpdates);
    }

    this.activeTestId = null;
    StudentApp.toast(auto ? "Time Up! Exam Auto-Submitted." : `Exam Submitted! Score: ${score}/${maxTotal}`);
    StudentApp.switchTab("results");
  },

  /* ---------------- A4 DIGITAL MARKSHEET PRINT ---------------- */
  printMarksheet(examId, isMcq = true) {
    const ex = isMcq ? (StudentApp.data.mcqTests || {})[examId] : (StudentApp.data.exams || {})[examId];
    if (!ex) return;
    const qs = isMcq ? (Array.isArray(ex.questions) ? ex.questions : Object.values(ex.questions || {})) : [];
    const maxMarks = isMcq ? qs.reduce((s, q) => s + Number(q.marks || 1), 0) : Number(ex.totalMarks || 100);
    const passMarks = Number(ex.passMarks || Math.round(maxMarks * 0.33));
    const obtained = Number(((StudentApp.data.results || {})[examId] || {})[StudentApp.me.id] ?? 0);
    const pct = maxMarks ? Math.round((obtained / maxMarks) * 100) : 0;
    const passed = obtained >= passMarks;

    const m = StudentApp.tenantMeta;
    const s = StudentApp.me;
    const logo = m.logoUrl ? `<img src="${StudentApp.esc(m.logoUrl)}" style="width:58px;height:58px;object-fit:cover;border-radius:8px;"/>` : "";

    StudentApp.printA4(`
      <div style="border:2px solid #0f172a;padding:24px;font-family:Inter,'Noto Sans Devanagari',sans-serif;">
        <div style="display:flex;align-items:center;justify-content:center;gap:14px;border-bottom:2px solid #1a56db;padding-bottom:14px;margin-bottom:18px;">
          ${logo}
          <div style="text-align:center;">
            <h1 style="font-size:22px;margin:0;text-transform:uppercase;">${StudentApp.esc(m.name)}</h1>
            <p style="font-size:12px;color:#475569;">${StudentApp.esc(m.city || '')} • Official Digital Marksheet</p>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;margin-bottom:18px;font-size:13px;line-height:1.8;">
          <div>
            <div><b>Student Name:</b> ${StudentApp.esc(s.name)}</div>
            <div><b>Father's Name:</b> ${StudentApp.esc(s.father || '—')}</div>
            <div><b>Roll / Adm No:</b> ${StudentApp.esc(s.admNo)}</div>
            <div><b>Class & Batch:</b> ${StudentApp.esc(s.course)} (${StudentApp.esc(s.batch)})</div>
          </div>
          <div style="text-align:right;">
            <div><b>Exam:</b> ${StudentApp.esc(ex.title || ex.name)}</div>
            <div><b>Percentage:</b> ${pct}%</div>
            <div id="stuMsQr" style="margin-top:6px;display:inline-block;"></div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;margin-bottom:22px;">
          <tr style="background:#f1f5f9;">
            <th style="border:1px solid #cbd5e1;padding:10px;text-align:left;">Subject</th>
            <th style="border:1px solid #cbd5e1;padding:10px;">Max Marks</th>
            <th style="border:1px solid #cbd5e1;padding:10px;">Pass Marks</th>
            <th style="border:1px solid #cbd5e1;padding:10px;">Marks Obtained</th>
            <th style="border:1px solid #cbd5e1;padding:10px;">Result</th>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:12px;"><b>${StudentApp.esc(ex.subject || 'All Subjects')}</b></td>
            <td style="border:1px solid #cbd5e1;padding:12px;text-align:center;">${maxMarks}</td>
            <td style="border:1px solid #cbd5e1;padding:12px;text-align:center;">${passMarks}</td>
            <td style="border:1px solid #cbd5e1;padding:12px;text-align:center;font-size:16px;"><b>${obtained}</b></td>
            <td style="border:1px solid #cbd5e1;padding:12px;text-align:center;color:${passed ? '#059669' : '#dc2626'};"><b>${passed ? 'PASS' : 'FAIL'}</b></td>
          </tr>
        </table>
        <div style="display:flex;justify-content:space-between;margin-top:40px;font-size:12px;">
          <span>Generated on: ${StudentApp.formatDMY(StudentApp.today())}</span>
          <span>Director / Exam Controller</span>
        </div>
      </div>
    `);
    setTimeout(() => {
      const box = document.getElementById("stuMsQr");
      if (box) new QRCode(box, { text: `MARKSHEET:${s.admNo}|${obtained}/${maxMarks}`, width: 66, height: 66 });
    }, 60);
  }
};

// Tab Switch Anti-Cheating Listener (PRD Section 9.4)
document.addEventListener("visibilitychange", () => {
  if (document.hidden && StuExamMod.activeTestId) {
    StuExamMod.tabSwitches++;
    StuExamMod.autoSaveAttempt();
    StudentApp.toast(`Warning: Tab Switch Logged (${StuExamMod.tabSwitches})`);
  }
});

/* ONLINE EXAMS & OBJECTIVE PRACTICE */
StudentApp.registerModule({
  id: "exams", title: "Online Exams & Practice", titleHi: "ऑनलाइन परीक्षा और अभ्यास", shortTitle: "Exams", shortHi: "परीक्षा", icon: "quiz", order: 3,
  render(el, app) {
    // Active CBT Exam Screen
    if (StuExamMod.activeTestId) {
      const t = (app.data.mcqTests || {})[StuExamMod.activeTestId];
      const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
      const idx = StuExamMod.qIndex;
      const q = qs[idx];
      const curAns = StuExamMod.answers[idx] || "";
      const mins = String(Math.floor(StuExamMod.secondsLeft / 60)).padStart(2, "0");
      const secs = String(StuExamMod.secondsLeft % 60).padStart(2, "0");

      el.innerHTML = `
        <div class="cbt-header">
          <div><b>${app.esc(t.title)}</b><div style="font-size:11px;opacity:0.8;">Question ${idx + 1} of ${qs.length} • Tab Warnings: ${StuExamMod.tabSwitches}</div></div>
          <div class="timer-box" id="cbtLiveTimer">${mins}:${secs}</div>
        </div>

        <div class="card">
          <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
            <span class="badge b-blue">${app.esc(q.type || 'Single MCQ')} • +${q.marks || 1} Marks</span>
            <button class="btn btn-outline btn-sm" onclick="StuExamMod.toggleReview()">${StuExamMod.markedReview[idx] ? '★ Marked for Review' : '☆ Mark for Review'}</button>
          </div>
          <div style="font-size:15px;font-weight:700;margin-bottom:14px;line-height:1.5;">Q${idx + 1}. ${app.esc(q.q)}</div>

          ${(q.type === "Short Answer" || q.type === "Long Answer" || q.type === "Fill in the Blank" || q.type === "Numerical") ? `
            <textarea class="input" rows="3" style="width:100%;" placeholder="Type your answer here..." oninput="StuExamMod.answers[${idx}]=this.value;StuExamMod.autoSaveAttempt()">${app.esc(curAns)}</textarea>
          ` : `
            ${["A", "B", "C", "D"].filter(k => q[k]).map(k => `
              <div class="opt-card ${curAns === k ? 'selected' : ''}" onclick="StuExamMod.selectOption('${k}')">
                <b style="width:24px;">(${k})</b> <span>${app.esc(q[k])}</span>
              </div>
            `).join("")}
          `}

          <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:16px;">
            <div style="display:flex;gap:6px;">
              <button class="btn btn-outline btn-sm" ${idx === 0 ? 'disabled' : ''} onclick="StuExamMod.qIndex--;app.renderAll()">Previous</button>
              <button class="btn btn-outline btn-sm" onclick="StuExamMod.clearAnswer()">Clear</button>
              <button class="btn btn-primary btn-sm" ${idx >= qs.length - 1 ? 'disabled' : ''} onclick="StuExamMod.qIndex++;app.renderAll()">Save & Next</button>
            </div>
            <button class="btn btn-success btn-sm" onclick="StuExamMod.submitExam(false)">Final Submit Exam</button>
          </div>
        </div>

        <div class="card">
          <div style="font-size:12px;font-weight:700;">Question Palette (Green = Answered, Purple = Review)</div>
          <div class="palette-grid">
            ${qs.map((_, i) => `<button class="pal-btn ${StuExamMod.answers[i] ? 'answered' : ''} ${StuExamMod.markedReview[i] ? 'review' : ''} ${i === idx ? 'current' : ''}" onclick="StuExamMod.qIndex=${i};app.renderAll()">${i + 1}</button>`).join("")}
          </div>
        </div>
      `;
      return;
    }

    // Normal Exam List + Objective Practice Bank
    const batch = app.me.batch || "";
    const tests = Object.values(app.data.mcqTests || {}).filter(t => t.published && (t.batch === "All Batches" || t.batch === batch)).reverse();
    const attempts = app.data.examAttempts || {};

    const bankAll = Object.values(app.data.questionBanks || {});
    const wrongBank = Object.values((app.data.wrongQuestions || {})[app.me.id] || {});
    const activePracticeList = StuExamMod.practiceMode === "wrong" ? wrongBank : bankAll;
    const pq = activePracticeList[StuExamMod.practiceIdx % Math.max(1, activePracticeList.length)];

    el.innerHTML = `
      <div class="card">
        <div class="card-header"><div class="card-title">Live & Scheduled Online Exams (PRO CBT)</div></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Exam Title</th><th>Subject & Mode</th><th>Duration</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>${tests.map(t => {
            const att = (attempts[t.id] || {})[app.me.id];
            return `<tr>
              <td><b>${app.esc(t.title)}</b></td><td>${app.esc(t.subject)} (${app.esc(t.mode || 'Live')})</td><td>${t.durationMin} Min</td>
              <td><span class="badge ${att && att.submitted ? 'b-green' : 'b-amber'}">${att && att.submitted ? `Submitted (${att.score})` : (t.status || 'Live')}</span></td>
              <td>${att && att.submitted
                ? `<button class="btn btn-outline btn-sm" onclick="app.switchTab('results')">View Result</button>`
                : `<button class="btn btn-primary btn-sm" onclick="StuExamMod.openInstructions('${t.id}')">Start Exam</button>`}</td>
            </tr>`;
          }).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">No online exams scheduled for ${app.esc(batch)}</td></tr>`}</tbody>
        </table></div>
      </div>

      <!-- Daily Objective Practice & Smart Wrong-Question Revision (PRD Section 11) -->
      <div class="card">
        <div class="card-header">
          <div class="card-title">Bihar Board Objective Practice & Smart Revision</div>
          <div style="display:flex;gap:6px;">
            <button class="btn ${StuExamMod.practiceMode === 'all' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="StuExamMod.practiceMode='all';StuExamMod.practiceIdx=0;StuExamMod.practiceShowAns=false;app.renderAll()">All Bank (${bankAll.length})</button>
            <button class="btn ${StuExamMod.practiceMode === 'wrong' ? 'btn-danger' : 'btn-outline'} btn-sm" onclick="StuExamMod.practiceMode='wrong';StuExamMod.practiceIdx=0;StuExamMod.practiceShowAns=false;app.renderAll()">Wrong Revision (${wrongBank.length})</button>
          </div>
        </div>
        ${pq ? `
          <div style="font-size:14px;font-weight:700;margin-bottom:10px;">Q. ${app.esc(pq.q)}</div>
          <div style="font-size:13px;line-height:1.8;margin-bottom:10px;">
            ${["A","B","C","D"].filter(k => pq[k]).map(k => `<div><b>(${k})</b> ${app.esc(pq[k])}</div>`).join("")}
          </div>
          ${StuExamMod.practiceShowAns ? `<div style="background:var(--success-bg);color:var(--success);padding:8px 12px;border-radius:8px;font-weight:700;margin-bottom:10px;">Correct Answer: ${app.esc(pq.ans)}</div>` : ""}
          <div style="display:flex;gap:8px;">
            <button class="btn btn-outline btn-sm" onclick="StuExamMod.practiceShowAns=!StuExamMod.practiceShowAns;app.renderAll()">${StuExamMod.practiceShowAns ? 'Hide Answer' : 'Show Answer'}</button>
            <button class="btn btn-primary btn-sm" onclick="StuExamMod.practiceIdx++;StuExamMod.practiceShowAns=false;app.renderAll()">Next Question →</button>
          </div>
        ` : `<div style="font-size:13px;color:var(--muted);">No practice questions available in this mode yet.</div>`}
      </div>
    `;
  }
});

/* RESULTS, DIGITAL MARKSHEET & PERFORMANCE ANALYTICS (PRD Sections 17 & 18) */
StudentApp.registerModule({
  id: "results", title: "Results & Analytics", titleHi: "परिणाम और विश्लेषण", shortTitle: "Results", shortHi: "रिजल्ट", icon: "emoji_events", order: 4,
  render(el, app) {
    const sid = app.me.id;
    const results = app.data.results || {};
    const rows = [];

    Object.entries(results).forEach(([examId, stuScores]) => {
      if (stuScores && stuScores[sid] !== undefined) {
        const mcq = (app.data.mcqTests || {})[examId];
        const off = (app.data.exams || {})[examId];
        const ex = mcq || off || { title: examId, subject: "General", totalMarks: 100 };
        const qs = mcq ? (Array.isArray(mcq.questions) ? mcq.questions : Object.values(mcq.questions || {})) : [];
        const max = mcq ? qs.reduce((s, q) => s + Number(q.marks || 1), 0) : Number(ex.totalMarks || 100);
        const obtained = Number(stuScores[sid]);

        // Calculate Batch Rank
        const allScores = Object.values(stuScores).map(Number).sort((a, b) => b - a);
        const rank = allScores.indexOf(obtained) + 1;
        rows.push({ examId, isMcq: Boolean(mcq), title: ex.title || ex.name, subject: ex.subject, obtained, max, pct: max ? Math.round((obtained / max) * 100) : 0, rank, totalPeers: allScores.length });
      }
    });

    const avgPct = rows.length ? Math.round(rows.reduce((s, r) => s + r.pct, 0) / rows.length) : 0;
    const weakSubjects = rows.filter(r => r.pct < 45).map(r => r.subject);

    el.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Exams Completed</div><div class="kpi-val">${rows.length}</div></div>
        <div class="kpi-card"><div class="kpi-label">Average Score</div><div class="kpi-val" style="color:var(--primary);">${avgPct}%</div></div>
        <div class="kpi-card"><div class="kpi-label">Smart Focus Area</div><div class="kpi-val" style="font-size:14px;color:${weakSubjects.length ? 'var(--danger)' : 'var(--success)'};">${weakSubjects.length ? weakSubjects.join(", ") : "All Subjects Strong"}</div></div>
      </div>

      <div class="card">
        <div class="card-header"><div class="card-title">Published Exam Results & A4 Marksheets</div></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Exam Name</th><th>Subject</th><th>Score</th><th>Percentage</th><th>Rank</th><th>Marksheet</th></tr></thead>
          <tbody>${rows.map(r => `<tr>
            <td><b>${app.esc(r.title)}</b></td><td>${app.esc(r.subject || 'All')}</td>
            <td><b>${r.obtained} / ${r.max}</b></td>
            <td><span class="badge ${r.pct >= 33 ? 'b-green' : 'b-red'}">${r.pct}%</span></td>
            <td><b>#${r.rank}</b> / ${r.totalPeers}</td>
            <td><button class="btn btn-primary btn-sm" onclick="StuExamMod.printMarksheet('${r.examId}',${r.isMcq})">A4 Marksheet</button></td>
          </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:16px;">No published results yet.</td></tr>`}</tbody>
        </table></div>
      </div>
    `;
  }
});
