/* =========================================================================
   TEACHER APP MODULE 3: ONLINE EXAM SUITE PRO (CBT, ANTI-CHEAT, LIVE SYNC,
   DRAFT/SCHEDULE WINDOW, SEPARATE ANSWER KEYS & SUBJECTIVE COPY CHECKING)
   ========================================================================= */
window.TeaExamMod = {
  subTab: "exams", // exams | monitor | subjective | results
  activeTestId: "",

  /* --- 1. CREATE ONLINE CBT EXAM (STARTS IN DRAFT + SCHEDULE + ANTI-CHEAT) --- */
  openCreateTestModal() {
    if (!TeacherApp.canWrite()) return;
    if (!TeacherApp.hasPerm("canCreateExam")) return TeacherApp.toast("Admin ne aapko Exam create karne ki permission nahi di hai.");
    const batches = TeacherApp.getMyBatches();
    const subjects = TeacherApp.getMySubjects();

    TeacherApp.modal("Create Online Exam (Draft Mode + Anti-Cheat)", `
      <div class="form-grid">
        <div class="form-group"><label>Exam Title *</label><input class="input" id="teTitle" placeholder="Physics Weekly CBT Mock #4" /></div>
        <div class="form-group"><label>Subject</label><select id="teSub">${subjects.map(s => `<option value="${TeacherApp.esc(s)}">${TeacherApp.esc(s)}</option>`).join("")}</select></div>
        <div class="form-group"><label>Target Batch</label><select id="teBatch"><option value="All Batches">All Batches</option>${batches.map(b => `<option value="${TeacherApp.esc(b)}">${TeacherApp.esc(b)}</option>`).join("")}</select></div>
        <div class="form-group"><label>Exam Mode</label>
          <select id="teType">
            <option value="mcq">Objective MCQ / True-False</option>
            <option value="mixed">Mixed (MCQ + Subjective Manual Check)</option>
          </select>
        </div>
        <div class="form-group"><label>Duration (Minutes)</label><input type="number" class="input" id="teDur" value="30" min="5" /></div>
        <div class="form-group"><label>Negative Marking (MCQ only)</label><input type="number" step="0.25" class="input" id="teNeg" value="0.25" /></div>
        <div class="form-group"><label>Anti-Cheat Security</label>
          <select id="teAnti">
            <option value="strict">Strict (Fullscreen + Question Shuffle + Auto-Submit)</option>
            <option value="basic">Standard (Refresh-Proof Timer + Tab Log)</option>
          </select>
        </div>
        <div class="form-group"><label>Max Tab Switches (Strict)</label><input type="number" class="input" id="teMaxTab" value="3" min="1" max="10" /></div>
        <div class="form-group"><label>Schedule Start (Optional)</label><input type="datetime-local" class="input" id="teStartAt" /></div>
        <div class="form-group"><label>Schedule End (Optional)</label><input type="datetime-local" class="input" id="teEndAt" /></div>
      </div>
      <div style="font-size:11.5px;color:var(--muted);margin-top:6px;">Exam pehle <b>Draft</b> me banega. Questions add karne ke baad <b>Publish / Go Live</b> dabayein.</div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="TeacherApp.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="TeaExamMod.saveTest()">Create Draft Exam</button>
      </div>
    `);
  },

  saveTest() {
    const title = document.getElementById("teTitle").value.trim();
    if (!title) return TeacherApp.toast("Exam title likhein");
    const id = "MCQ_" + Date.now();
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/mcqTests/${id}`).set({
      id, title,
      subject: document.getElementById("teSub").value,
      batch: document.getElementById("teBatch").value,
      examType: document.getElementById("teType").value,
      durationMin: Math.max(5, Number(document.getElementById("teDur").value || 30)),
      negativeMark: Number(document.getElementById("teNeg").value || 0),
      antiCheat: document.getElementById("teAnti").value,
      maxTabSwitches: Math.max(1, Number(document.getElementById("teMaxTab")?.value || 3)),
      startAt: document.getElementById("teStartAt")?.value || "",
      endAt: document.getElementById("teEndAt")?.value || "",
      showSolutions: true,
      published: false,
      resultPublished: false,
      examPattern: "ssc",
      status: "Draft",
      createdBy: TeacherApp.me.name,
      date: TeacherApp.today(),
      questions: []
    }).then(() => {
      TeacherApp.log("Create Exam", `${title} (Draft)`);
      TeacherApp.closeModal();
      TeacherApp.toast("Draft Exam created! Ab Questions (Manual ya JSON) add karke Publish karein.");
    });
  },

  togglePublishExam(testId, currentlyPublished) {
    if (!TeacherApp.canWrite()) return;
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t) return;
    const qCnt = Array.isArray(t.questions) ? t.questions.length : Object.keys(t.questions || {}).length;
    if (!currentlyPublished && qCnt === 0) {
      return TeacherApp.toast("Kam se kam 1 question add karne ke baad hi Publish karein!");
    }
    const nextPub = !currentlyPublished;
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/mcqTests/${testId}`).update({
      published: nextPub,
      status: nextPub ? "Live" : "Draft"
    }).then(() => {
      TeacherApp.log(nextPub ? "Publish Exam" : "Unpublish Exam", t.title);
      TeacherApp.toast(nextPub ? "Exam is now LIVE for students!" : "Exam moved to Draft");
    });
  },

  toggleResultPublish(testId, currentlyPublished) {
    if (!TeacherApp.canWrite()) return;
    const nextState = !currentlyPublished;
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/mcqTests/${testId}`).update({
      resultPublished: nextState,
      resultPublishedAt: nextState ? TeacherApp.nowStamp() : ""
    }).then(() => {
      TeacherApp.log(nextState ? "Publish CBT Result" : "Hide CBT Result", testId);
      TeacherApp.toast(nextState ? "Result Published! Students ab Score aur Answer Key dekh sakte hain." : "Result hidden from students.");
    });
  },

  openJsonImportModal(testId) {
    if (!TeacherApp.canWrite()) return;
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t) return;
    TeacherApp.modal(`JSON Bulk Question Import — ${t.title}`, `
      <div style="font-size:12.5px;color:var(--muted);margin-bottom:8px;">
        JSON format me questions paste karein (<code>q</code>, <code>A</code>, <code>B</code>, <code>C</code>, <code>D</code>, <code>ans</code>, <code>section</code>, <code>marks</code>, <code>exp</code>):
      </div>
      <textarea id="teaJsonInput" class="input" rows="10" style="width:100%;font-family:'JetBrains Mono',monospace;font-size:12px;" placeholder='[{"section":"General Awareness","q":"Question?","A":"Opt 1","B":"Opt 2","C":"Opt 3","D":"Opt 4","ans":"A","marks":2}]'></textarea>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
        <button class="btn btn-outline btn-sm" onclick="TeacherApp.closeModal()">Cancel</button>
        <button class="btn btn-primary btn-sm" onclick="TeaExamMod.importJsonQuestions('${testId}')">Import Questions</button>
      </div>
    `, "640px");
  },

  async importJsonQuestions(testId) {
    if (!TeacherApp.canWrite()) return;
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t) return;
    const raw = (document.getElementById("teaJsonInput")?.value || "").trim();
    if (!raw) return TeacherApp.toast("JSON paste karein.");
    let parsed;
    try { parsed = JSON.parse(raw); } catch (e) { return TeacherApp.toast("Invalid JSON: " + e.message); }
    const arr = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.questions) ? parsed.questions : []);
    if (!arr.length) return TeacherApp.toast("JSON me valid questions array nahi mila.");

    const tid = TeacherApp.session.tenantId;
    const qs = Array.isArray(t.questions) ? [...t.questions] : Object.values(t.questions || {});
    let keyMap = {};
    try {
      const snap = await TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/examKeys/${testId}`).once("value");
      keyMap = snap.val() || {};
    } catch (_) {}

    let added = 0;
    arr.forEach(item => {
      if (!item || typeof item !== "object") return;
      const q = String(item.q ?? item.question ?? "").trim();
      const A = String(Array.isArray(item.options) ? item.options[0] : (item.A ?? item.a ?? "")).trim();
      const B = String(Array.isArray(item.options) ? item.options[1] : (item.B ?? item.b ?? "")).trim();
      const C = String(Array.isArray(item.options) ? item.options[2] : (item.C ?? item.c ?? "")).trim();
      const D = String(Array.isArray(item.options) ? item.options[3] : (item.D ?? item.d ?? "")).trim();
      if (!q || !A || !B) return;
      const marks = Math.max(0.5, Number(item.marks ?? 2));
      const section = String(item.section ?? item.subject ?? t.subject ?? "General").trim() || "General";
      const rawAns = String(item.ans ?? item.answer ?? "A").trim().toUpperCase();
      const ans = ["A", "B", "C", "D"].includes(rawAns) ? rawAns : "A";
      const exp = String(item.exp ?? item.explanation ?? "").trim();
      const idx = qs.length;
      qs.push({ type: "mcq", section, q, A, B, C, D, marks });
      keyMap[idx] = { ans, exp, type: "mcq", marks };
      added++;
    });

    if (!added) return TeacherApp.toast("Koi valid MCQ question nahi mila.");
    await Promise.all([
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/mcqTests/${testId}/questions`).set(qs),
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/examKeys/${testId}`).set(keyMap)
    ]);
    TeacherApp.closeModal();
    TeacherApp.toast(`${added} questions JSON se import ho gaye!`);
  },

  /* --- 2. QUESTION BUILDER (SEPARATE ANSWER KEYS + SOLUTIONS) --- */
  async openAddQuestionModal(testId) {
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t) return;
    const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
    let keyMap = {};
    try {
      const snap = await TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/examKeys/${testId}`).once("value");
      keyMap = snap.val() || {};
    } catch (_) {}

    TeacherApp.modal(`Questions — ${t.title} (${qs.length} Qs)`, `
      <div class="form-grid">
        <div class="form-group"><label>Question Type</label>
          <select id="tqType" onchange="document.getElementById('tqOptsWrap').style.display=(this.value==='mcq'?'grid':'none')">
            <option value="mcq">Multiple Choice (MCQ — Auto Graded)</option>
            <option value="tf">True / False (Auto Graded)</option>
            <option value="short">Short Answer (Manual Teacher Check)</option>
            <option value="long">Long Answer (Manual Teacher Check)</option>
          </select>
        </div>
        <div class="form-group"><label>Marks</label><input type="number" class="input" id="tqMarks" value="1" min="1" /></div>
        <div class="form-group full"><label>Question Text *</label><textarea id="tqText" rows="2" placeholder="Prashn likhein..."></textarea></div>
      </div>
      <div id="tqOptsWrap" class="form-grid">
        <div class="form-group"><label>Option A</label><input class="input" id="tqA" /></div>
        <div class="form-group"><label>Option B</label><input class="input" id="tqB" /></div>
        <div class="form-group"><label>Option C</label><input class="input" id="tqC" /></div>
        <div class="form-group"><label>Option D</label><input class="input" id="tqD" /></div>
      </div>
      <div class="form-grid">
        <div class="form-group"><label>Correct Answer / Model Answer *</label><input class="input" id="tqAns" placeholder="A / B / C / D / True / Model Answer" value="A" /></div>
        <div class="form-group"><label>Explanation / Solution (Optional)</label><input class="input" id="tqExp" placeholder="Shown to student after submission" /></div>
      </div>
      <button class="btn btn-primary" style="width:100%;margin:8px 0 12px;" onclick="TeaExamMod.saveQuestion('${testId}')">+ Add Question to Exam</button>
      <div style="max-height:210px;overflow-y:auto;border-top:1px solid var(--border);padding-top:8px;">
        ${qs.map((q, i) => {
          const ansVal = keyMap[i]?.ans || q.ans || "—";
          return `<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:6px;border-bottom:1px solid var(--border);font-size:12px;">
            <div>
              <b>Q${i + 1}</b> <span class="badge b-blue">${TeacherApp.esc(q.type || 'mcq')}</span>
              ${TeacherApp.esc(q.q)}
              <span class="badge b-green" style="margin-left:4px;">Ans: ${TeacherApp.esc(ansVal)}</span>
            </div>
            <button class="btn btn-danger btn-sm" onclick="TeaExamMod.deleteQuestion('${testId}', ${i})">✕</button>
          </div>`;
        }).join("") || '<div style="font-size:12px;color:var(--muted);">Abhi koi question add nahi hua hai.</div>'}
      </div>
    `, "640px");
  },

  async saveQuestion(testId) {
    if (!TeacherApp.canWrite()) return;
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t) return;
    const q = document.getElementById("tqText").value.trim();
    if (!q) return TeacherApp.toast("Question likhein");
    const type = document.getElementById("tqType").value;
    const marks = Math.max(1, Number(document.getElementById("tqMarks").value || 1));
    const ans = document.getElementById("tqAns").value.trim() || "A";
    const exp = (document.getElementById("tqExp")?.value || "").trim();

    const qs = Array.isArray(t.questions) ? [...t.questions] : Object.values(t.questions || {});
    const idx = qs.length;

    // Clean question stored on mcqTests (answer key kept in examKeys node!)
    qs.push({
      type,
      q,
      A: type === "mcq" ? document.getElementById("tqA").value.trim() : "",
      B: type === "mcq" ? document.getElementById("tqB").value.trim() : "",
      C: type === "mcq" ? document.getElementById("tqC").value.trim() : "",
      D: type === "mcq" ? document.getElementById("tqD").value.trim() : "",
      marks
    });

    const tid = TeacherApp.session.tenantId;
    await Promise.all([
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/mcqTests/${testId}/questions`).set(qs),
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/examKeys/${testId}/${idx}`).set({ ans, exp, type, marks })
    ]);
    TeacherApp.toast(`Q.${qs.length} added! (Answer Key secured)`);
    setTimeout(() => this.openAddQuestionModal(testId), 120);
  },

  async deleteQuestion(testId, idx) {
    if (!TeacherApp.canWrite()) return;
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t) return;
    const tid = TeacherApp.session.tenantId;
    const qs = Array.isArray(t.questions) ? [...t.questions] : Object.values(t.questions || {});
    const oldSnap = await TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/examKeys/${testId}`).once("value");
    const oldKeys = oldSnap.val() || {};
    const nextKeys = {};
    let kIdx = 0;
    qs.forEach((item, i) => {
      if (i === idx) return;
      nextKeys[kIdx] = oldKeys[i] || { ans: item.ans || "", exp: item.exp || "", type: item.type || "mcq", marks: Number(item.marks || 1) };
      kIdx++;
    });
    qs.splice(idx, 1);
    await Promise.all([
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/mcqTests/${testId}/questions`).set(qs),
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/examKeys/${testId}`).set(nextKeys)
    ]);
    TeacherApp.toast("Question removed");
    setTimeout(() => this.openAddQuestionModal(testId), 120);
  },

  /* --- 3. LIVE EXAM MONITOR CONTROLS (REAL-TIME SYNC TO RUNNING STUDENTS) --- */
  controlExam(testId, status) {
    if (!TeacherApp.canWrite()) return;
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t) return;
    const updates = { status };
    if (status === "Paused") {
      updates.pausedAt = Date.now();
    } else if (status === "Live" && t.pausedAt) {
      const elapsedPause = Math.max(0, Date.now() - Number(t.pausedAt));
      updates.pausedTotalMs = Number(t.pausedTotalMs || 0) + elapsedPause;
      updates.pausedAt = null;
    } else if (status === "Ended") {
      updates.endedAt = Date.now();
    }
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/mcqTests/${testId}`).update(updates).then(() => {
      TeacherApp.log("Exam Live Control", `${t.title} -> ${status}`);
      TeacherApp.toast(`Live Exam Status: ${status} (Synced to Students!)`);
    });
  },

  extendExamTime(testId, extraMin) {
    if (!TeacherApp.canWrite()) return;
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t) return;
    const nextDur = Number(t.durationMin || 30) + extraMin;
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/mcqTests/${testId}`).update({
      durationMin: nextDur,
      lastExtendedAt: Date.now()
    }).then(() => {
      TeacherApp.log("Extend Exam Time", `${t.title} +${extraMin}m`);
      TeacherApp.toast(`+${extraMin} minutes added live! New duration: ${nextDur} min`);
    });
  },

  /* --- 4. MANUAL SUBJECTIVE COPY-CHECKING ENGINE --- */
  async openSubjectiveCheckModal(testId, stuId) {
    const t = (TeacherApp.data.mcqTests || {})[testId];
    const att = ((TeacherApp.data.examAttempts || {})[testId] || {})[stuId];
    const stu = (TeacherApp.data.students || {})[stuId];
    if (!t || !att) return TeacherApp.toast("Attempt not found");

    const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
    let keyMap = {};
    try {
      const snap = await TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/examKeys/${testId}`).once("value");
      keyMap = snap.val() || {};
    } catch (_) {}

    const subjItems = [];
    qs.forEach((q, idx) => {
      if (q.type === "short" || q.type === "long") {
        subjItems.push({
          idx,
          q,
          modelAns: keyMap[idx]?.ans || q.ans || "—",
          stuAns: (att.subjectiveAnswers && att.subjectiveAnswers[idx] !== undefined)
            ? att.subjectiveAnswers[idx]
            : ((att.answers && att.answers[idx]) || ""),
          prevMarks: (att.subjectiveGrades && att.subjectiveGrades[idx] !== undefined) ? att.subjectiveGrades[idx] : ""
        });
      }
    });

    if (!subjItems.length) return TeacherApp.toast("Is exam me koi subjective question nahi hai.");

    TeacherApp.modal(`Check Subjective Copy — ${stu?.name || stuId}`, `
      <div style="font-size:12px;color:var(--muted);margin-bottom:10px;">
        Objective Auto-Score: <b>${Number(att.objectiveScore ?? att.score ?? 0)}</b> · Subjective Questions: <b>${subjItems.length}</b>
      </div>
      <div style="max-height:360px;overflow-y:auto;">
        ${subjItems.map(item => `
          <div style="border:1px solid var(--border);border-radius:10px;padding:10px;margin-bottom:10px;background:#f8fafc;">
            <div style="font-size:13px;font-weight:700;">Q${item.idx + 1}. ${TeacherApp.esc(item.q.q)} <span class="badge b-blue">Max ${item.q.marks || 1}M</span></div>
            <div style="font-size:11.5px;color:#059669;margin-top:4px;"><b>Model Answer:</b> ${TeacherApp.esc(item.modelAns)}</div>
            <div style="margin-top:6px;padding:8px;background:#fff;border:1px solid #cbd5e1;border-radius:6px;font-size:12.5px;white-space:pre-wrap;">
              <b>Student Answer:</b><br/>${TeacherApp.esc(item.stuAns || "(Not Attempted)")}
            </div>
            <div style="display:flex;align-items:center;gap:8px;margin-top:8px;">
              <label style="font-size:12px;font-weight:700;">Award Marks (0 – ${item.q.marks || 1}):</label>
              <input type="number" step="0.5" min="0" max="${item.q.marks || 1}" class="input subj-grade-inp" data-qidx="${item.idx}" value="${item.prevMarks !== "" ? item.prevMarks : 0}" style="width:90px;" />
            </div>
          </div>
        `).join("")}
      </div>
      <div class="form-group" style="margin-top:8px;">
        <label>Teacher Remarks / Feedback</label>
        <input class="input" id="subjRemarks" value="${TeacherApp.esc(att.teacherRemarks || '')}" placeholder="Well written / Revise formula..." />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="TeacherApp.closeModal()">Cancel</button>
        <button class="btn btn-success" onclick="TeaExamMod.saveSubjectiveGrades('${testId}','${stuId}')">Save &amp; Finalize Marks</button>
      </div>
    `, "640px");
  },

  async saveSubjectiveGrades(testId, stuId) {
    if (!TeacherApp.canWrite()) return;
    const att = ((TeacherApp.data.examAttempts || {})[testId] || {})[stuId];
    if (!att) return;

    const grades = {};
    let subjTotal = 0;
    document.querySelectorAll(".subj-grade-inp").forEach(inp => {
      const idx = inp.dataset.qidx;
      const val = Math.max(0, Math.min(Number(inp.max || 100), Number(inp.value || 0)));
      grades[idx] = val;
      subjTotal += val;
    });

    const objScore = Number(att.objectiveScore ?? 0);
    const finalScore = Math.round((objScore + subjTotal) * 100) / 100;
    const remarks = (document.getElementById("subjRemarks")?.value || "").trim();
    const tid = TeacherApp.session.tenantId;

    await Promise.all([
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/examAttempts/${testId}/${stuId}`).update({
        subjectiveGrades: grades,
        subjectiveScore: subjTotal,
        score: finalScore,
        teacherRemarks: remarks,
        evaluationStatus: "Evaluated",
        checkedBy: TeacherApp.me.name,
        checkedAt: TeacherApp.nowStamp()
      }),
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/results/${testId}/${stuId}`).set(finalScore)
    ]);

    TeacherApp.log("Subjective Copy Checked", `${testId} | ${stuId} -> ${finalScore}`);
    TeacherApp.closeModal();
    TeacherApp.toast(`Copy Checked! Final Score: ${finalScore}`);
  },

  /* --- 5. PRINTABLE A4 QUESTION PAPER & MARKSHEET --- */
  printQuestionPaper(testId) {
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t) return;
    const m = TeacherApp.tenantMeta;
    const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
    TeacherApp.printA4(`
      <div style="border:2px solid #0f172a;padding:24px;font-family:Inter,'Noto Sans Devanagari',sans-serif;">
        <div style="text-align:center;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px;">
          <h1 style="margin:0;font-size:21px;text-transform:uppercase;">${TeacherApp.esc(m.name)}</h1>
          <div style="font-size:14px;font-weight:700;margin-top:4px;">${TeacherApp.esc(t.title)} — ${TeacherApp.esc(t.subject || '')}</div>
          <div style="font-size:12px;color:#475569;margin-top:2px;">Batch: ${TeacherApp.esc(t.batch)} | Duration: ${t.durationMin} Min | Negative: -${t.negativeMark} | Date: ${TeacherApp.formatDMY(t.date)}</div>
        </div>
        ${qs.map((q, i) => `
          <div style="margin-bottom:12px;font-size:13px;page-break-inside:avoid;">
            <div><b>Q${i + 1}.</b> ${TeacherApp.esc(q.q)} <span style="float:right;font-size:11px;color:#64748b;">[${q.marks || 1} Marks]</span></div>
            ${q.type === "mcq" || !q.type ? `
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-top:4px;padding-left:18px;font-size:12px;">
                <div>(A) ${TeacherApp.esc(q.A || '')}</div>
                <div>(B) ${TeacherApp.esc(q.B || '')}</div>
                <div>(C) ${TeacherApp.esc(q.C || '')}</div>
                <div>(D) ${TeacherApp.esc(q.D || '')}</div>
              </div>
            ` : `<div style="margin-top:6px;border-bottom:1px dashed #94a3b8;height:28px;"></div>`}
          </div>
        `).join("")}
      </div>
    `);
  },

  printMarksheet(testId, stuId) {
    const t = (TeacherApp.data.mcqTests || {})[testId];
    const s = (TeacherApp.data.students || {})[stuId];
    const att = ((TeacherApp.data.examAttempts || {})[testId] || {})[stuId];
    if (!t || !s || !att) return;
    const m = TeacherApp.tenantMeta;
    const maxM = Number(att.totalMarks || (Array.isArray(t.questions) ? t.questions.reduce((a, q) => a + Number(q.marks || 1), 0) : 100));
    const pct = maxM ? Math.round((Number(att.score || 0) / maxM) * 100) : 0;

    TeacherApp.printA4(`
      <div style="border:2px solid #0f172a;padding:24px;font-family:Inter,'Noto Sans Devanagari',sans-serif;">
        <div style="text-align:center;border-bottom:2px solid #1a56db;padding-bottom:10px;margin-bottom:16px;">
          <h1 style="margin:0;font-size:21px;text-transform:uppercase;">${TeacherApp.esc(m.name)}</h1>
          <div style="font-size:13px;font-weight:700;color:#1a56db;margin-top:4px;">OFFICIAL EXAMINATION MARKSHEET</div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:16px;line-height:1.7;">
          <div>
            <div><b>Student:</b> ${TeacherApp.esc(s.name)}</div>
            <div><b>Roll No:</b> ${TeacherApp.esc(s.admNo)} | <b>Batch:</b> ${TeacherApp.esc(s.batch)}</div>
            <div><b>Exam:</b> ${TeacherApp.esc(t.title)} (${TeacherApp.esc(t.subject || '')})</div>
          </div>
          <div id="msQrBox"></div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;">
          <tr style="background:#f1f5f9;"><th style="border:1px solid #cbd5e1;padding:8px;">Obtained Marks</th><th style="border:1px solid #cbd5e1;padding:8px;">Total Marks</th><th style="border:1px solid #cbd5e1;padding:8px;">Percentage</th><th style="border:1px solid #cbd5e1;padding:8px;">Status</th></tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:10px;text-align:center;font-size:17px;"><b>${att.score}</b></td>
            <td style="border:1px solid #cbd5e1;padding:10px;text-align:center;">${maxM}</td>
            <td style="border:1px solid #cbd5e1;padding:10px;text-align:center;"><b>${pct}%</b></td>
            <td style="border:1px solid #cbd5e1;padding:10px;text-align:center;color:${pct >= 33 ? '#059669' : '#dc2626'};"><b>${pct >= 33 ? 'PASS' : 'NEEDS IMPROVEMENT'}</b></td>
          </tr>
        </table>
        <div style="display:flex;justify-content:space-between;margin-top:40px;font-size:12px;">
          <div>Evaluated By: <b>${TeacherApp.esc(TeacherApp.me.name)}</b></div>
          <div><b>Controller of Examinations</b></div>
        </div>
      </div>
    `);
    setTimeout(() => {
      const box = document.getElementById("msQrBox");
      if (box && typeof QRCode !== "undefined") new QRCode(box, { text: `MARKSHEET:${s.admNo}|${att.score}/${maxM}`, width: 64, height: 64 });
    }, 60);
  }
};

/* =========================================================================
   REGISTER MODULE 4: EXAM & RESULT SUITE PRO
   ========================================================================= */
TeacherApp.registerModule({
  id: "exams",
  title: "Exams & Results PRO",
  shortTitle: "Exams",
  icon: "quiz",
  proKey: "online_mcq",
  order: 4,
  render(el, app) {
    if (!app.hasProFeature("online_mcq")) {
      el.innerHTML = `<div class="card"><div class="locked-box">
        <div class="locked-ico"><span class="material-icons-round" style="font-size:30px;">lock</span></div>
        <h3 style="font-size:16px;font-weight:800;margin-bottom:6px;">Online Exam Suite — PRO Plan</h3>
        <p style="font-size:13px;color:var(--muted);">CBT Online Exams, Anti-Cheat Live Monitor aur Auto Ranker Growth/Pro plan me available hain.</p>
      </div></div>`;
      return;
    }

    const tests = Object.values(app.data.mcqTests || {}).reverse();
    if (!TeaExamMod.activeTestId && tests[0]) TeaExamMod.activeTestId = tests[0].id;
    const curTest = (app.data.mcqTests || {})[TeaExamMod.activeTestId];
    const tab = TeaExamMod.subTab;

    // Count pending subjective copies across all tests
    let pendingSubjCount = 0;
    Object.values(app.data.examAttempts || {}).forEach(stuMap => {
      Object.values(stuMap || {}).forEach(att => {
        if (att && att.evaluationStatus === "Pending Manual Check") pendingSubjCount++;
      });
    });

    let bodyHtml = "";

    if (tab === "exams") {
      bodyHtml = `
        <div class="table-wrap"><table>
          <thead><tr><th>Exam &amp; Subject</th><th>Batch</th><th>Timer / Neg</th><th>Anti-Cheat</th><th>Questions</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>${tests.map(t => {
            const qCnt = Array.isArray(t.questions) ? t.questions.length : Object.keys(t.questions || {}).length;
            const isPub = t.published !== false;
            const resPub = t.resultPublished === true;
            return `<tr>
              <td><b>${app.esc(t.title)}</b><div style="font-size:11px;color:var(--muted);">${app.esc(t.subject || "")}${t.startAt ? ` · Window: ${app.esc(t.startAt.replace("T", " "))}` : ""}</div></td>
              <td><span class="badge b-blue">${app.esc(t.batch)}</span></td>
              <td>${t.durationMin}m / -${t.negativeMark || 0}</td>
              <td><span class="badge ${t.antiCheat === "strict" ? "b-purple" : "b-gray"}">${t.antiCheat === "strict" ? "Strict" : "Standard"}</span></td>
              <td><b>${qCnt} Qs</b></td>
              <td><span class="badge ${!isPub ? "b-yellow" : t.status === "Ended" ? "b-red" : t.status === "Paused" ? "b-yellow" : "b-green"}">${!isPub ? "Draft" : (t.status || "Live")}</span></td>
              <td style="display:flex;gap:4px;flex-wrap:wrap;">
                <button class="btn btn-primary btn-sm" onclick="TeaExamMod.openAddQuestionModal('${t.id}')">+ Questions</button>
                <button class="btn btn-outline btn-sm" onclick="TeaExamMod.openJsonImportModal('${t.id}')">JSON</button>
                <button class="btn ${isPub ? "btn-outline" : "btn-success"} btn-sm" onclick="TeaExamMod.togglePublishExam('${t.id}', ${isPub})">${isPub ? "Draft" : "Publish"}</button>
                <button class="btn ${resPub ? "btn-success" : "btn-outline"} btn-sm" onclick="TeaExamMod.toggleResultPublish('${t.id}', ${resPub})">${resPub ? "Result Live" : "Publish Result"}</button>
                <button class="btn btn-outline btn-sm" onclick="TeaExamMod.printQuestionPaper('${t.id}')">A4 Paper</button>
              </td>
            </tr>`;
          }).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);">No exams created yet.</td></tr>`}</tbody>
        </table></div>
      `;
    } else if (tab === "monitor") {
      const monMap = (app.data.examMonitoring || {})[TeaExamMod.activeTestId] || {};
      const entries = Object.values(monMap);
      bodyHtml = `
        <div class="toolbar">
          <select onchange="TeaExamMod.activeTestId=this.value;TeacherApp.renderAll()">
            ${tests.map(t => `<option value="${t.id}" ${t.id === TeaExamMod.activeTestId ? 'selected' : ''}>${app.esc(t.title)} (${app.esc(t.status || (t.published ? 'Live' : 'Draft'))})</option>`).join("")}
          </select>
          ${curTest ? `
            <button class="btn btn-success btn-sm" onclick="TeaExamMod.controlExam('${curTest.id}','Live')">Resume / Live</button>
            <button class="btn btn-warning btn-sm" onclick="TeaExamMod.controlExam('${curTest.id}','Paused')">Pause Exam</button>
            <button class="btn btn-danger btn-sm" onclick="TeaExamMod.controlExam('${curTest.id}','Ended')">End Now</button>
            <button class="btn btn-outline btn-sm" onclick="TeaExamMod.extendExamTime('${curTest.id}',10)">+10 Min Extend</button>
          ` : ""}
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Student</th><th>Status</th><th>Tab Switches</th><th>Started</th><th>Last Heartbeat</th></tr></thead>
          <tbody>${entries.map(m => `<tr>
            <td><b>${app.esc(m.studentName)}</b></td>
            <td><span class="badge ${m.status === 'Submitted' ? 'b-green' : m.status === 'Paused' ? 'b-yellow' : 'b-blue'}">${app.esc(m.status)}</span></td>
            <td><span class="badge ${(m.tabSwitches || 0) >= 2 ? 'b-red' : 'b-gray'}">${m.tabSwitches || 0} Switches</span></td>
            <td>${m.startedAt ? new Date(m.startedAt).toLocaleTimeString() : '—'}</td>
            <td>${app.esc(m.lastSeen || '—')}</td>
          </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">Koi student abhi is exam me live nahi hai.</td></tr>`}</tbody>
        </table></div>
      `;
    } else if (tab === "subjective") {
      const rows = [];
      tests.forEach(t => {
        const stuMap = (app.data.examAttempts || {})[t.id] || {};
        Object.entries(stuMap).forEach(([stuId, att]) => {
          if (att && (att.hasSubjective || att.evaluationStatus === "Pending Manual Check")) {
            const stu = (app.data.students || {})[stuId] || { name: att.studentName || stuId, admNo: "—" };
            rows.push({ test: t, stuId, stu, att });
          }
        });
      });
      bodyHtml = `
        <p style="font-size:12.5px;color:var(--muted);margin-bottom:10px;">Short aur Long subjective answers ko yahan manually check karke final score publish karein (subjective par negative marking nahi lagti).</p>
        <div class="table-wrap"><table>
          <thead><tr><th>Exam</th><th>Student</th><th>Objective Score</th><th>Subjective Score</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>${rows.map(r => `<tr>
            <td><b>${app.esc(r.test.title)}</b></td>
            <td><b>${app.esc(r.stu.name)}</b> <span style="font-size:11px;color:var(--muted);">(${app.esc(r.stu.admNo)})</span></td>
            <td>${r.att.objectiveScore ?? 0}</td>
            <td><b>${r.att.subjectiveScore !== undefined ? r.att.subjectiveScore : 'Pending'}</b></td>
            <td><span class="badge ${r.att.evaluationStatus === 'Evaluated' ? 'b-green' : 'b-yellow'}">${app.esc(r.att.evaluationStatus || 'Pending')}</span></td>
            <td><button class="btn btn-primary btn-sm" onclick="TeaExamMod.openSubjectiveCheckModal('${r.test.id}','${r.stuId}')">Check Copy</button></td>
          </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">Koi subjective copy checking pending nahi hai.</td></tr>`}</tbody>
        </table></div>
      `;
    } else {
      const attMap = (app.data.examAttempts || {})[TeaExamMod.activeTestId] || {};
      const ranked = Object.entries(attMap).map(([sid, a]) => ({
        sid,
        stu: (app.data.students || {})[sid] || { name: a.studentName || sid, admNo: "-" },
        ...a
      })).sort((a, b) => Number(b.score || 0) - Number(a.score || 0));

      bodyHtml = `
        <div class="toolbar">
          <select onchange="TeaExamMod.activeTestId=this.value;TeacherApp.renderAll()">
            ${tests.map(t => `<option value="${t.id}" ${t.id === TeaExamMod.activeTestId ? 'selected' : ''}>${app.esc(t.title)}</option>`).join("")}
          </select>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Rank</th><th>Student</th><th>Score</th><th>Correct / Wrong</th><th>Eval Status</th><th>Marksheet</th></tr></thead>
          <tbody>${ranked.map((r, i) => `<tr>
            <td><b>#${i + 1}</b></td>
            <td><b>${app.esc(r.stu.name)}</b> (${app.esc(r.stu.admNo)})</td>
            <td><b>${r.score}</b> / ${r.totalMarks || '—'}</td>
            <td><span style="color:var(--success);font-weight:700;">${r.correct || 0}✓</span> / <span style="color:var(--danger);font-weight:700;">${r.wrong || 0}✕</span></td>
            <td><span class="badge ${r.evaluationStatus === 'Pending Manual Check' ? 'b-yellow' : 'b-green'}">${app.esc(r.evaluationStatus || 'Evaluated')}</span></td>
            <td style="display:flex;gap:4px;">
              ${r.hasSubjective ? `<button class="btn btn-outline btn-sm" onclick="TeaExamMod.openSubjectiveCheckModal('${TeaExamMod.activeTestId}','${r.sid}')">Check</button>` : ""}
              <button class="btn btn-primary btn-sm" onclick="TeaExamMod.printMarksheet('${TeaExamMod.activeTestId}','${r.sid}')">A4 Marksheet</button>
            </td>
          </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">Abhi kisi student ne yeh exam submit nahi kiya hai.</td></tr>`}</tbody>
        </table></div>
      `;
    }

    el.innerHTML = `<div class="card">
      <div class="card-header">
        <div class="card-title">Online Exam Suite PRO (CBT, Live Monitor &amp; Copy Checking)</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn ${tab === 'exams' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="TeaExamMod.subTab='exams';TeacherApp.renderAll()">Exams</button>
          <button class="btn ${tab === 'monitor' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="TeaExamMod.subTab='monitor';TeacherApp.renderAll()">Live Monitor</button>
          <button class="btn ${tab === 'subjective' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="TeaExamMod.subTab='subjective';TeacherApp.renderAll()">Copy Check ${pendingSubjCount ? `(${pendingSubjCount})` : ''}</button>
          <button class="btn ${tab === 'results' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="TeaExamMod.subTab='results';TeacherApp.renderAll()">Ranks &amp; Marksheets</button>
          <button class="btn btn-success btn-sm" onclick="TeaExamMod.openCreateTestModal()">+ New Exam</button>
        </div>
      </div>
      ${bodyHtml}
    </div>`;
  }
});
