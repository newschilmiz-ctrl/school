/* =========================================================================
   MODULE: FULL END-TO-END EXAMINATION SYSTEM (modules/full-exam-system.js)
   Workflow: Create -> Paper/Key -> Go Live -> Monitor -> Evaluate -> Merit & Publish
   ========================================================================= */
window.FullExamMod = {
  subTab: "exams",      // exams | paper | evaluate | results
  activeExamId: "",
  activeKind: "CBT",    // CBT (mcqTests) | OFFLINE (exams)
  searchTxt: "",

  /* --- Unified List of All Exams (Online CBT + Offline Written/OMR) --- */
  getAllExams() {
    const list = [];
    Object.values(EduSaaS.data.mcqTests || {}).forEach(t => {
      const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
      const calcMax = qs.reduce((s, q) => s + Number(q.marks || 1), 0);
      list.push({
        ...t,
        _kind: "CBT",
        _node: "mcqTests",
        _title: t.title || t.name || "Untitled CBT",
        _maxMarks: Number(t.totalMarks || calcMax || 100),
        _qCount: qs.length
      });
    });
    Object.values(EduSaaS.data.exams || {}).forEach(e => {
      list.push({
        ...e,
        _kind: "OFFLINE",
        _node: "exams",
        _title: e.name || e.title || "Untitled Exam",
        _maxMarks: Number(e.totalMarks || 100),
        _qCount: Number(e.qCount || 0)
      });
    });
    return list.sort((a, b) => String(b.createdAt || b.date || "").localeCompare(String(a.createdAt || a.date || "")));
  },

  getActiveExam() {
    const all = this.getAllExams();
    if (!this.activeExamId && all[0]) {
      this.activeExamId = all[0].id;
      this.activeKind = all[0]._kind;
    }
    return all.find(x => x.id === this.activeExamId) || all[0] || null;
  },

  /* ================= STAGE 1: CREATE & CONFIGURE EXAM ================= */
  openCreateExamModal() {
    if (!EduSaaS.canWrite()) return;
    const batches = Object.values(EduSaaS.data.batches || {});
    EduSaaS.modal("Create New Examination (Stage 1)", `
      <div class="form-grid">
        <div class="form-group full"><label>Exam Title *</label><input class="input" id="feTitle" placeholder="e.g., Monthly Target Test - Physics / Bihar Board Mock 01" /></div>
        <div class="form-group"><label>Exam Mode *</label>
          <select id="feKind">
            <option value="CBT">Online CBT Exam (Student App Live)</option>
            <option value="OFFLINE">Offline Written / OMR Exam</option>
          </select>
        </div>
        <div class="form-group"><label>Target Batch *</label>
          <select id="feBatch">
            <option value="All Batches">All Batches</option>
            ${batches.map(b => `<option value="${EduSaaS.esc(b.name)}">${EduSaaS.esc(b.name)}</option>`).join("")}
          </select>
        </div>
        <div class="form-group"><label>Subject *</label><input class="input" id="feSubject" placeholder="e.g., Mathematics / Science / All Subjects" /></div>
        <div class="form-group"><label>Exam Date</label><input type="date" class="input" id="feDate" value="${EduSaaS.today()}" /></div>
        <div class="form-group"><label>Duration (Minutes)</label><input type="number" class="input" id="feDur" value="45" /></div>
        <div class="form-group"><label>Total Marks</label><input type="number" class="input" id="feTotal" value="100" /></div>
        <div class="form-group"><label>Passing Marks</label><input type="number" class="input" id="fePass" value="33" /></div>
        <div class="form-group"><label>Negative Marking (per wrong)</label><input type="number" step="0.05" class="input" id="feNeg" value="0.25" /></div>
        <div class="form-group full"><label>Result Publish Control</label>
          <select id="feAutoPub">
            <option value="false" selected>Manual Approval (Admin verify karke Publish karega)</option>
            <option value="true">Instant Auto-Publish (Submit karte hi Student ko result dikhe)</option>
          </select>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="FullExamMod.saveNewExam()">Create Exam (Draft)</button>
      </div>
    `);
  },

  saveNewExam() {
    const title = document.getElementById("feTitle").value.trim();
    const subject = document.getElementById("feSubject").value.trim();
    if (!title || !subject) return EduSaaS.toast("Exam Title aur Subject zaroori hain");

    const kind = document.getElementById("feKind").value;
    const totalMarks = Number(document.getElementById("feTotal").value || 100);
    const passMarks = Number(document.getElementById("fePass").value || 33);
    const autoPublish = document.getElementById("feAutoPub").value === "true";
    const id = (kind === "CBT" ? "CBT_" : "EXM_") + Date.now();
    const node = kind === "CBT" ? "mcqTests" : "exams";

    const payload = {
      id,
      title,
      name: title,
      examType: kind,
      batch: document.getElementById("feBatch").value,
      subject,
      date: document.getElementById("feDate").value || EduSaaS.today(),
      durationMin: Number(document.getElementById("feDur").value || 45),
      totalMarks,
      passMarks,
      negativeMark: Number(document.getElementById("feNeg").value || 0),
      mode: kind === "CBT" ? "Live CBT" : "Offline",
      status: "Draft",              // Draft -> Live -> Ended
      published: false,             // Controls Student App Exam Visibility
      resultPublished: autoPublish, // Controls Student App Result Visibility
      autoPublishResult: autoPublish,
      questions: [],
      createdAt: EduSaaS.nowStamp()
    };

    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/${node}/${id}`).set(payload).then(() => {
      this.activeExamId = id;
      this.activeKind = kind;
      this.subTab = kind === "CBT" ? "paper" : "exams";
      EduSaaS.log("EXAM_CREATED", `${title} (${kind})`);
      EduSaaS.closeModal();
      EduSaaS.toast("Exam Draft me ban gaya! Ab Questions add karein ya Go Live karein.");
    });
  },

  /* ================= STAGE 3: LIFECYCLE STATUS CONTROL ================= */
  setExamLifecycle(examId, node, newStatus) {
    if (!EduSaaS.canWrite()) return;
    const updates = { status: newStatus };
    if (newStatus === "Live") updates.published = true;
    if (newStatus === "Draft") updates.published = false;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/${node}/${examId}`).update(updates).then(() => {
      EduSaaS.log("EXAM_STATUS", `${examId} -> ${newStatus}`);
      EduSaaS.toast(`Exam Status: ${newStatus}`);
    });
  },

  deleteExam(examId, node) {
    if (!EduSaaS.canWrite()) return;
    if (!confirm("Kya aap is exam aur iske questions ko delete karna chahte hain?")) return;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/${node}/${examId}`).remove().then(() => {
      if (this.activeExamId === examId) this.activeExamId = "";
      EduSaaS.toast("Exam deleted");
    });
  },

  /* ================= STAGE 2: QUESTION PAPER BUILDER & A4 PRINT ================= */
  openAddQuestionModal(examId, node) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.modal("Add Question to Exam Paper", `
      <div class="form-grid">
        <div class="form-group"><label>Question Type</label>
          <select id="fqType" onchange="document.getElementById('fqOptsBox').style.display=(this.value==='Single MCQ'?'grid':'none')">
            <option value="Single MCQ">Single Correct MCQ (Auto-Check)</option>
            <option value="Numerical">Numerical (Auto-Check)</option>
            <option value="Short Answer">Short Answer (Manual Check)</option>
            <option value="Long Answer">Long Answer (Manual Check)</option>
          </select>
        </div>
        <div class="form-group"><label>Marks</label><input type="number" class="input" id="fqMarks" value="1" /></div>
        <div class="form-group full"><label>Question Text (Hindi / English) *</label><textarea id="fqText" rows="2" placeholder="Prashn yahan likhein..."></textarea></div>
      </div>

      <div id="fqOptsBox" class="form-grid">
        <div class="form-group"><label>Option (A)</label><input class="input" id="fqA" /></div>
        <div class="form-group"><label>Option (B)</label><input class="input" id="fqB" /></div>
        <div class="form-group"><label>Option (C)</label><input class="input" id="fqC" /></div>
        <div class="form-group"><label>Option (D)</label><input class="input" id="fqD" /></div>
      </div>

      <div class="form-group"><label>Correct Answer Key (MCQ ke liye A/B/C/D ya Numerical Value)</label>
        <input class="input" id="fqAns" placeholder="e.g., A" />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="FullExamMod.saveQuestion('${examId}','${node}')">Save Question</button>
      </div>
    `);
  },

  saveQuestion(examId, node) {
    const qText = document.getElementById("fqText").value.trim();
    if (!qText) return EduSaaS.toast("Question text likhein");
    const ex = (EduSaaS.data[node] || {})[examId];
    if (!ex) return;

    const existing = Array.isArray(ex.questions) ? [...ex.questions] : Object.values(ex.questions || {});
    const type = document.getElementById("fqType").value;
    const item = {
      id: "Q_" + Date.now(),
      type,
      q: qText,
      marks: Number(document.getElementById("fqMarks").value || 1),
      ans: document.getElementById("fqAns").value.trim().toUpperCase()
    };
    if (type === "Single MCQ") {
      item.A = document.getElementById("fqA").value.trim();
      item.B = document.getElementById("fqB").value.trim();
      item.C = document.getElementById("fqC").value.trim();
      item.D = document.getElementById("fqD").value.trim();
    }
    existing.push(item);

    const newTotal = existing.reduce((s, q) => s + Number(q.marks || 1), 0);
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/${node}/${examId}`).update({
      questions: existing,
      totalMarks: Math.max(Number(ex.totalMarks || 0), newTotal)
    }).then(() => {
      EduSaaS.closeModal();
      EduSaaS.toast(`Question #${existing.length} added!`);
    });
  },

  removeQuestion(examId, node, idx) {
    const ex = (EduSaaS.data[node] || {})[examId];
    if (!ex) return;
    const existing = Array.isArray(ex.questions) ? [...ex.questions] : Object.values(ex.questions || {});
    existing.splice(idx, 1);
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/${node}/${examId}/questions`).set(existing)
      .then(() => EduSaaS.toast("Question removed"));
  },

  printA4QuestionPaper(examId, node, withAnswerKey = false) {
    const ex = (EduSaaS.data[node] || {})[examId];
    if (!ex) return;
    const qs = Array.isArray(ex.questions) ? ex.questions : Object.values(ex.questions || {});
    if (!qs.length) return EduSaaS.toast("Print karne ke liye pehle questions add karein.");

    const m = EduSaaS.tenantMeta;
    const logo = m.logoUrl ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:52px;height:52px;object-fit:cover;border-radius:8px;"/>` : "";

    const qHtml = qs.map((q, i) => `
      <div style="margin-bottom:11px;page-break-inside:avoid;">
        <div style="font-weight:700;font-size:13px;">Q${i + 1}. ${EduSaaS.esc(q.q)} <span style="float:right;font-size:11px;color:#475569;">[${q.marks || 1} Marks]</span></div>
        ${q.type === "Single MCQ" ? `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 16px;margin-top:4px;padding-left:18px;font-size:12.5px;">
            <div>(A) ${EduSaaS.esc(q.A || '')}</div>
            <div>(B) ${EduSaaS.esc(q.B || '')}</div>
            <div>(C) ${EduSaaS.esc(q.C || '')}</div>
            <div>(D) ${EduSaaS.esc(q.D || '')}</div>
          </div>
        ` : ""}
        ${withAnswerKey && q.ans ? `<div style="font-size:11.5px;color:#059669;font-weight:700;padding-left:18px;margin-top:2px;">Answer Key: ${EduSaaS.esc(q.ans)}</div>` : ""}
      </div>
    `).join("");

    EduSaaS.printA4(`
      <style>@page { size: A4 portrait; margin: 18mm 20mm; }</style>
      <div style="font-family:Inter,'Noto Sans Devanagari',sans-serif;color:#0f172a;">
        <div style="display:flex;align-items:center;justify-content:center;gap:12px;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:12px;">
          ${logo}
          <div style="text-align:center;">
            <h1 style="font-size:20px;margin:0;text-transform:uppercase;">${EduSaaS.esc(m.name)}</h1>
            <div style="font-size:13px;font-weight:700;margin-top:2px;">${EduSaaS.esc(ex.title || ex.name)} ${withAnswerKey ? '(TEACHER ANSWER KEY)' : ''}</div>
            <div style="font-size:11.5px;color:#475569;">Subject: ${EduSaaS.esc(ex.subject)} • Batch: ${EduSaaS.esc(ex.batch)} • Date: ${EduSaaS.formatDMY(ex.date)}</div>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;border-bottom:1px solid #cbd5e1;padding-bottom:6px;margin-bottom:14px;">
          <span>Time Allowed: ${ex.durationMin || 45} Minutes</span>
          <span>Full Marks: ${ex.totalMarks || 100}</span>
          <span>Negative Marking: -${ex.negativeMark || 0}</span>
        </div>
        ${qHtml}
      </div>
    `);
  },

  /* ================= STAGE 5: AUTO & MANUAL EVALUATION ================= */
  autoReEvaluateAllCBT(examId) {
    if (!EduSaaS.canWrite()) return;
    const ex = (EduSaaS.data.mcqTests || {})[examId];
    if (!ex) return;
    const qs = Array.isArray(ex.questions) ? ex.questions : Object.values(ex.questions || {});
    const attempts = (EduSaaS.data.examAttempts || {})[examId] || {};
    const neg = Number(ex.negativeMark || 0);
    const tid = EduSaaS.session.tenantId;

    let count = 0;
    Object.entries(attempts).forEach(([stuId, att]) => {
      if (!att || !att.answers) return;
      let autoScore = 0, correct = 0, wrong = 0, maxTotal = 0;
      qs.forEach((q, idx) => {
        const m = Number(q.marks || 1);
        maxTotal += m;
        if (q.type === "Short Answer" || q.type === "Long Answer") return;
        const given = String(att.answers[idx] || "").trim().toLowerCase();
        const key = String(q.ans || "").trim().toLowerCase();
        if (!given || !key) return;
        if (given === key) { autoScore += m; correct++; }
        else { autoScore -= neg; wrong++; }
      });
      autoScore = Math.max(0, Math.round(autoScore * 100) / 100);
      const manualExtra = Number(att.manualMarks || 0) + Number(att.graceMarks || 0);
      const finalScore = Math.round((autoScore + manualExtra) * 100) / 100;

      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/examAttempts/${examId}/${stuId}`).update({
        autoScore, score: finalScore, maxTotal, correct, wrong, evaluatedAt: EduSaaS.nowStamp()
      });
      count++;
    });

    EduSaaS.toast(`Re-evaluated ${count} student submissions with latest Answer Key!`);
  },

  openManualGradeModal(examId, stuId, stuName) {
    const ex = this.getActiveExam();
    if (!ex) return;
    const att = ((EduSaaS.data.examAttempts || {})[examId] || {})[stuId] || {};
    const qs = Array.isArray(ex.questions) ? ex.questions : Object.values(ex.questions || {});
    const subjQs = qs.map((q, idx) => ({ ...q, idx })).filter(q => q.type === "Short Answer" || q.type === "Long Answer");
    const savedScore = ((EduSaaS.data.results || {})[examId] || {})[stuId] ?? att.score ?? 0;

    EduSaaS.modal(`Evaluate & Moderate — ${stuName}`, `
      ${subjQs.length ? `
        <div style="margin-bottom:12px;max-height:220px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;padding:10px;">
          <div style="font-size:12px;font-weight:700;margin-bottom:6px;">Student's Subjective Answers:</div>
          ${subjQs.map(q => `<div style="margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid var(--border);font-size:12px;">
            <b>Q${q.idx + 1} (${q.marks}M):</b> ${EduSaaS.esc(q.q)}
            <div style="background:#f8fafc;padding:6px;border-radius:6px;margin-top:4px;color:#1e293b;">${EduSaaS.esc((att.answers || {})[q.idx] || 'Not Answered')}</div>
          </div>`).join("")}
        </div>
      ` : ""}
      <div class="form-grid">
        <div class="form-group"><label>Objective / Base Score</label><input type="number" step="0.25" class="input" id="mgBase" value="${att.autoScore ?? savedScore}" /></div>
        <div class="form-group"><label>Subjective Marks</label><input type="number" step="0.25" class="input" id="mgSubj" value="${att.manualMarks || 0}" /></div>
        <div class="form-group"><label>Grace / Moderation Marks</label><input type="number" step="0.25" class="input" id="mgGrace" value="${att.graceMarks || 0}" /></div>
        <div class="form-group"><label>Teacher Remarks</label><input class="input" id="mgRem" value="${EduSaaS.esc(att.remarks || '')}" placeholder="Good / Needs revision" /></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="FullExamMod.saveStudentGrade('${examId}','${stuId}')">Save Evaluation</button>
      </div>
    `);
  },

  saveStudentGrade(examId, stuId) {
    const base = Number(document.getElementById("mgBase").value || 0);
    const subj = Number(document.getElementById("mgSubj").value || 0);
    const grace = Number(document.getElementById("mgGrace").value || 0);
    const remarks = document.getElementById("mgRem").value.trim();
    const total = Math.max(0, Math.round((base + subj + grace) * 100) / 100);
    const tid = EduSaaS.session.tenantId;

    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/examAttempts/${examId}/${stuId}`).update({
      submitted: true, autoScore: base, manualMarks: subj, graceMarks: grace,
      score: total, remarks, evaluatedAt: EduSaaS.nowStamp()
    }).then(() => {
      const ex = this.getActiveExam();
      if (ex && ex.resultPublished) {
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/results/${examId}/${stuId}`).set(total);
      }
      EduSaaS.closeModal();
      EduSaaS.toast(`Marks Saved: ${total}`);
    });
  },

  saveQuickOfflineMark(examId, stuId, val) {
    if (val === "") return;
    const num = Math.max(0, Number(val));
    const tid = EduSaaS.session.tenantId;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/examAttempts/${examId}/${stuId}`).update({
      submitted: true, autoScore: num, score: num, evaluatedAt: EduSaaS.nowStamp()
    });
    const ex = this.getActiveExam();
    if (ex && ex.resultPublished) {
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/results/${examId}/${stuId}`).set(num);
    }
  },

  /* ================= STAGE 6 & 7: MERIT LIST, PUBLISH TOGGLE & PRINTS ================= */
  buildMeritList(ex) {
    if (!ex) return [];
    const students = Object.values(EduSaaS.data.students || {}).filter(s => s.status === "Active" && (ex.batch === "All Batches" || s.batch === ex.batch));
    const attempts = (EduSaaS.data.examAttempts || {})[ex.id] || {};
    const publishedRes = (EduSaaS.data.results || {})[ex.id] || {};
    const maxM = Number(ex._maxMarks || 100);
    const passM = Number(ex.passMarks || Math.round(maxM * 0.33));

    const rows = [];
    students.forEach(s => {
      const att = attempts[s.id];
      const pubVal = publishedRes[s.id];
      if (!att && pubVal === undefined) return;
      const score = att && att.score !== undefined ? Number(att.score) : Number(pubVal || 0);
      const pct = maxM ? Math.round((score / maxM) * 100) : 0;
      rows.push({
        stu: s,
        score,
        maxM,
        pct,
        passed: score >= passM,
        correct: att?.correct ?? "—",
        wrong: att?.wrong ?? "—",
        remarks: att?.remarks || ""
      });
    });

    rows.sort((a, b) => b.score - a.score);
    let curRank = 0, lastScore = null;
    rows.forEach((r, idx) => {
      if (r.score !== lastScore) { curRank = idx + 1; lastScore = r.score; }
      r.rank = curRank;
    });
    return rows;
  },

  togglePublishResult(examId, node, publishNow) {
    if (!EduSaaS.canWrite()) return;
    const ex = this.getActiveExam();
    if (!ex) return;
    const tid = EduSaaS.session.tenantId;
    const merit = this.buildMeritList(ex);

    if (publishNow) {
      if (!merit.length) return EduSaaS.toast("Publish karne ke liye kam se kam 1 student ke marks evaluate karein.");
      const scoreMap = {};
      merit.forEach(r => { scoreMap[r.stu.id] = r.score; });

      Promise.all([
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/results/${examId}`).set(scoreMap),
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/${node}/${examId}`).update({
          resultPublished: true, status: "Ended", publishedAt: EduSaaS.nowStamp()
        }),
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/notifications/NOT_${Date.now()}`).set({
          id: "NOT_" + Date.now(),
          title: `Result Published: ${ex._title}`,
          msg: `${ex.subject} (${ex.batch}) ka parinam jari ho gaya hai. Student App -> Results me apna Rank aur Marksheet dekhein.`,
          time: EduSaaS.nowStamp()
        })
      ]).then(() => {
        EduSaaS.log("RESULT_PUBLISHED", `${ex._title} (${merit.length} students)`);
        EduSaaS.toast(`Result Published! ${merit.length} students ko Student App me dikhne laga.`);
      });
    } else {
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/${node}/${examId}`).update({ resultPublished: false }).then(() => {
        EduSaaS.toast("Result Unpublished (Student App se chhupa diya gaya).");
      });
    }
  },

  printA4MeritList(examId) {
    const ex = this.getActiveExam();
    if (!ex || ex.id !== examId) return;
    const merit = this.buildMeritList(ex);
    if (!merit.length) return EduSaaS.toast("Merit List khali hai.");

    const m = EduSaaS.tenantMeta;
    const passCount = merit.filter(r => r.passed).length;
    const logo = m.logoUrl ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:52px;height:52px;object-fit:cover;border-radius:8px;"/>` : "";

    EduSaaS.printA4(`
      <style>@page { size: A4 portrait; margin: 12mm; }</style>
      <div style="font-family:Inter,'Noto Sans Devanagari',sans-serif;color:#0f172a;">
        <div style="display:flex;align-items:center;justify-content:center;gap:12px;border-bottom:2px solid #1a56db;padding-bottom:10px;margin-bottom:14px;">
          ${logo}
          <div style="text-align:center;">
            <h1 style="font-size:20px;margin:0;text-transform:uppercase;">${EduSaaS.esc(m.name)}</h1>
            <div style="font-size:13px;font-weight:700;color:#1a56db;">OFFICIAL MERIT LIST — ${EduSaaS.esc(ex._title)}</div>
            <div style="font-size:11.5px;color:#475569;">Subject: ${EduSaaS.esc(ex.subject)} • Batch: ${EduSaaS.esc(ex.batch)} • Date: ${EduSaaS.formatDMY(ex.date)}</div>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;background:#f8fafc;border:1px solid #cbd5e1;padding:8px 12px;border-radius:8px;font-size:12px;margin-bottom:12px;">
          <span>Appeared: <b>${merit.length}</b></span>
          <span>Passed: <b style="color:#059669;">${passCount}</b></span>
          <span>Failed: <b style="color:#dc2626;">${merit.length - passCount}</b></span>
          <span>Highest: <b>${merit[0].score} / ${ex._maxMarks}</b></span>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="background:#0f172a;color:#fff;">
              <th style="border:1px solid #cbd5e1;padding:7px;">Rank</th>
              <th style="border:1px solid #cbd5e1;padding:7px;">Roll No</th>
              <th style="border:1px solid #cbd5e1;padding:7px;text-align:left;">Student Name</th>
              <th style="border:1px solid #cbd5e1;padding:7px;">Marks</th>
              <th style="border:1px solid #cbd5e1;padding:7px;">%</th>
              <th style="border:1px solid #cbd5e1;padding:7px;">Result</th>
            </tr>
          </thead>
          <tbody>
            ${merit.map(r => `<tr>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;"><b>#${r.rank}</b></td>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${EduSaaS.esc(r.stu.admNo)}</td>
              <td style="border:1px solid #cbd5e1;padding:6px;"><b>${EduSaaS.esc(r.stu.name)}</b></td>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;"><b>${r.score} / ${r.maxM}</b></td>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${r.pct}%</td>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;font-weight:700;color:${r.passed ? '#059669' : '#dc2626'};">${r.passed ? 'PASS' : 'FAIL'}</td>
            </tr>`).join("")}
          </tbody>
        </table>
      </div>
    `);
  },

  printStudentMarksheet(examId, stuId) {
    const ex = this.getActiveExam();
    if (!ex || ex.id !== examId) return;
    const row = this.buildMeritList(ex).find(r => r.stu.id === stuId);
    if (!row) return;

    const m = EduSaaS.tenantMeta;
    const s = row.stu;
    const logo = m.logoUrl ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:56px;height:56px;object-fit:cover;border-radius:8px;"/>` : "";

    EduSaaS.printA4(`
      <style>@page { size: A4 portrait; margin: 14mm; }</style>
      <div style="border:2px solid #0f172a;padding:24px;font-family:Inter,'Noto Sans Devanagari',sans-serif;">
        <div style="display:flex;align-items:center;justify-content:center;gap:14px;border-bottom:2px solid #1a56db;padding-bottom:14px;margin-bottom:18px;">
          ${logo}
          <div style="text-align:center;">
            <h1 style="font-size:22px;margin:0;text-transform:uppercase;">${EduSaaS.esc(m.name)}</h1>
            <p style="font-size:12px;color:#475569;">${EduSaaS.esc(m.city || '')} • Official Examination Scorecard</p>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;margin-bottom:18px;font-size:13px;line-height:1.8;">
          <div>
            <div><b>Student Name:</b> ${EduSaaS.esc(s.name)}</div>
            <div><b>Father's Name:</b> ${EduSaaS.esc(s.father || '—')}</div>
            <div><b>Roll / Adm No:</b> ${EduSaaS.esc(s.admNo)}</div>
            <div><b>Class & Batch:</b> ${EduSaaS.esc(s.course)} (${EduSaaS.esc(s.batch)})</div>
          </div>
          <div style="text-align:right;">
            <div><b>Exam:</b> ${EduSaaS.esc(ex._title)}</div>
            <div><b>Batch Rank:</b> <span style="color:#1a56db;font-weight:800;">#${row.rank}</span></div>
            <div id="feMsQr" style="margin-top:6px;display:inline-block;"></div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;margin-bottom:22px;">
          <tr style="background:#f1f5f9;">
            <th style="border:1px solid #cbd5e1;padding:10px;text-align:left;">Subject</th>
            <th style="border:1px solid #cbd5e1;padding:10px;">Max Marks</th>
            <th style="border:1px solid #cbd5e1;padding:10px;">Obtained</th>
            <th style="border:1px solid #cbd5e1;padding:10px;">Percentage</th>
            <th style="border:1px solid #cbd5e1;padding:10px;">Status</th>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:12px;"><b>${EduSaaS.esc(ex.subject)}</b></td>
            <td style="border:1px solid #cbd5e1;padding:12px;text-align:center;">${row.maxM}</td>
            <td style="border:1px solid #cbd5e1;padding:12px;text-align:center;font-size:16px;"><b>${row.score}</b></td>
            <td style="border:1px solid #cbd5e1;padding:12px;text-align:center;"><b>${row.pct}%</b></td>
            <td style="border:1px solid #cbd5e1;padding:12px;text-align:center;color:${row.passed ? '#059669' : '#dc2626'};"><b>${row.passed ? 'PASS' : 'FAIL'}</b></td>
          </tr>
        </table>
        ${row.remarks ? `<div style="font-size:12.5px;margin-bottom:24px;"><b>Teacher Remarks:</b> ${EduSaaS.esc(row.remarks)}</div>` : ""}
        <div style="display:flex;justify-content:space-between;margin-top:42px;font-size:12px;">
          <span>Date: ${EduSaaS.formatDMY(EduSaaS.today())}</span>
          <span>Exam Controller / Director</span>
        </div>
      </div>
    `);
    setTimeout(() => {
      const box = document.getElementById("feMsQr");
      if (box && typeof QRCode !== "undefined") {
        new QRCode(box, { text: `RES:${s.admNo}|${ex._title}|${row.score}/${row.maxM}|RANK:${row.rank}`, width: 68, height: 68 });
      }
    }, 60);
  },

  shareResultWhatsApp(examId, stuId) {
    const ex = this.getActiveExam();
    if (!ex || ex.id !== examId) return;
    const row = this.buildMeritList(ex).find(r => r.stu.id === stuId);
    if (!row) return;
    const s = row.stu;
    const msg = encodeURIComponent(
      `*${EduSaaS.tenantMeta.name} — Exam Result*\n` +
      `Exam: ${ex._title} (${ex.subject})\n` +
      `Student: ${s.name} (Roll: ${s.admNo})\n` +
      `Marks: *${row.score} / ${row.maxM}* (${row.pct}%)\n` +
      `Batch Rank: *#${row.rank}*\n` +
      `Status: *${row.passed ? 'PASS' : 'FAIL'}*`
    );
    const phone = String(s.parentMobile || s.mobile || "").replace(/\D/g, "").slice(-10);
    window.open(`https://wa.me/${phone ? "91" + phone : ""}?text=${msg}`, "_blank");
  }
};

/* Register Full Examination Controller Module in Coaching Admin */
EduSaaS.registerModule({
  id: "fullexam",
  title: "Full Exam Controller",
  shortTitle: "Exam Hub",
  icon: "assignment_turned_in",
  order: 10,

  render(el, app) {
    const allExams = FullExamMod.getAllExams();
    const curEx = FullExamMod.getActiveExam();
    const merit = curEx ? FullExamMod.buildMeritList(curEx) : [];
    const passCount = merit.filter(r => r.passed).length;
    const avgPct = merit.length ? Math.round(merit.reduce((s, r) => s + r.pct, 0) / merit.length) : 0;

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Complete Examination Lifecycle Controller</div>
            <div style="font-size:12px;color:var(--muted);">Create Exam → Paper/Key → Live Monitor → Auto/Manual Checking → Merit Rank & Publish</div>
          </div>
          <button class="btn btn-primary btn-sm" onclick="FullExamMod.openCreateExamModal()">+ Create Exam</button>
        </div>

        <!-- 4-Stage Navigation Bar -->
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">
          <button class="btn ${FullExamMod.subTab === 'exams' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="FullExamMod.subTab='exams';app.renderAll()">1. All Exams & Schedule (${allExams.length})</button>
          <button class="btn ${FullExamMod.subTab === 'paper' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="FullExamMod.subTab='paper';app.renderAll()">2. Question Paper & Key</button>
          <button class="btn ${FullExamMod.subTab === 'evaluate' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="FullExamMod.subTab='evaluate';app.renderAll()">3. Live Monitor & Evaluation</button>
          <button class="btn ${FullExamMod.subTab === 'results' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="FullExamMod.subTab='results';app.renderAll()">4. Merit List & Result Publish</button>
        </div>

        ${FullExamMod.subTab === "exams" ? `
          <div class="table-wrap"><table>
            <thead><tr><th>Exam Title & Mode</th><th>Batch & Subject</th><th>Marks / Time</th><th>Exam Stage</th><th>Result Status</th><th>Lifecycle Controls</th></tr></thead>
            <tbody>${allExams.map(ex => {
              const st = ex.status || (ex.published ? "Live" : "Draft");
              return `<tr>
                <td><b>${app.esc(ex._title)}</b> <span class="badge b-info">${ex._kind}</span><div style="font-size:11px;color:var(--muted);">${app.formatDMY(ex.date)} • ${ex._qCount} Qs</div></td>
                <td>${app.esc(ex.batch)}<div style="font-size:11px;color:var(--muted);">${app.esc(ex.subject)}</div></td>
                <td><b>${ex._maxMarks}M</b> / ${ex.durationMin || 45}m<div style="font-size:10.5px;color:var(--muted);">Neg: -${ex.negativeMark || 0}</div></td>
                <td><span class="badge ${st === 'Live' ? 'b-active' : st === 'Ended' ? 'b-due' : 'b-info'}">${st}</span></td>
                <td><span class="badge ${ex.resultPublished ? 'b-active' : 'b-due'}">${ex.resultPublished ? 'Published' : 'Hidden'}</span></td>
                <td>
                  <div style="display:flex;gap:4px;flex-wrap:wrap;">
                    ${st !== "Live" ? `<button class="btn btn-success btn-sm" onclick="FullExamMod.setExamLifecycle('${ex.id}','${ex._node}','Live')">Go Live</button>` : `<button class="btn btn-warning btn-sm" onclick="FullExamMod.setExamLifecycle('${ex.id}','${ex._node}','Ended')">End Exam</button>`}
                    <button class="btn btn-outline btn-sm" onclick="FullExamMod.activeExamId='${ex.id}';FullExamMod.subTab='paper';app.renderAll()">Paper</button>
                    <button class="btn btn-outline btn-sm" onclick="FullExamMod.activeExamId='${ex.id}';FullExamMod.subTab='evaluate';app.renderAll()">Check</button>
                    <button class="btn btn-primary btn-sm" onclick="FullExamMod.activeExamId='${ex.id}';FullExamMod.subTab='results';app.renderAll()">Merit</button>
                    <button class="btn btn-danger btn-sm" onclick="FullExamMod.deleteExam('${ex.id}','${ex._node}')">✕</button>
                  </div>
                </td>
              </tr>`;
            }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:18px;">Click "+ Create Exam" to start a new CBT or Offline Examination.</td></tr>`}</tbody>
          </table></div>

        ` : !curEx ? `<div style="color:var(--muted);font-size:13px;">Pehle ek exam create karein.</div>` : FullExamMod.subTab === "paper" ? (() => {
          const qs = Array.isArray(curEx.questions) ? curEx.questions : Object.values(curEx.questions || {});
          return `
            <div class="toolbar">
              <select onchange="FullExamMod.activeExamId=this.value;app.renderAll()">
                ${allExams.map(ex => `<option value="${ex.id}" ${ex.id === curEx.id ? 'selected' : ''}>${app.esc(ex._title)} (${ex._kind})</option>`).join("")}
              </select>
              <button class="btn btn-primary btn-sm" onclick="FullExamMod.openAddQuestionModal('${curEx.id}','${curEx._node}')">+ Add Question</button>
              <button class="btn btn-outline btn-sm" onclick="FullExamMod.printA4QuestionPaper('${curEx.id}','${curEx._node}',false)">Print A4 Question Paper</button>
              <button class="btn btn-success btn-sm" onclick="FullExamMod.printA4QuestionPaper('${curEx.id}','${curEx._node}',true)">Print Paper + Key</button>
              ${curEx._kind === "OFFLINE" ? `<button class="btn btn-warning btn-sm" onclick="app.switchTab('omrexam')">Open OMR Sheet Studio →</button>` : ""}
            </div>

            <div class="table-wrap"><table>
              <thead><tr><th>#</th><th>Type</th><th>Question & Options</th><th>Marks</th><th>Key</th><th>Del</th></tr></thead>
              <tbody>${qs.map((q, i) => `<tr>
                <td><b>${i + 1}</b></td>
                <td><span class="badge b-info">${app.esc(q.type || 'MCQ')}</span></td>
                <td style="white-space:normal;min-width:260px;">
                  <b>${app.esc(q.q)}</b>
                  ${q.A ? `<div style="font-size:11px;color:var(--muted);">A: ${app.esc(q.A)} | B: ${app.esc(q.B || '')} | C: ${app.esc(q.C || '')} | D: ${app.esc(q.D || '')}</div>` : ""}
                </td>
                <td>${q.marks || 1}</td>
                <td><span class="badge b-active">${app.esc(q.ans || 'Manual')}</span></td>
                <td><button class="btn btn-danger btn-sm" onclick="FullExamMod.removeQuestion('${curEx.id}','${curEx._node}',${i})">✕</button></td>
              </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:16px;">Is exam me abhi koi question nahi hai. "+ Add Question" dabayein.</td></tr>`}</tbody>
            </table></div>
          `;
        })() : FullExamMod.subTab === "evaluate" ? (() => {
          const stus = Object.values(app.data.students || {}).filter(s => s.status === "Active" && (curEx.batch === "All Batches" || s.batch === curEx.batch));
          const attempts = (app.data.examAttempts || {})[curEx.id] || {};
          const monitors = (app.data.examMonitoring || {})[curEx.id] || {};
          const pubRes = (app.data.results || {})[curEx.id] || {};

          return `
            <div class="toolbar">
              <select onchange="FullExamMod.activeExamId=this.value;app.renderAll()">
                ${allExams.map(ex => `<option value="${ex.id}" ${ex.id === curEx.id ? 'selected' : ''}>${app.esc(ex._title)} (${ex._kind})</option>`).join("")}
              </select>
              ${curEx._kind === "CBT" ? `<button class="btn btn-success btn-sm" onclick="FullExamMod.autoReEvaluateAllCBT('${curEx.id}')">Auto-Evaluate All MCQs</button>` : ""}
              <button class="btn btn-primary btn-sm" onclick="FullExamMod.subTab='results';app.renderAll()">Proceed to Merit List & Publish →</button>
            </div>

            <div class="table-wrap"><table>
              <thead><tr><th>Roll & Student</th><th>Live Status</th><th>Tab Warnings</th><th>Correct / Wrong</th><th>Final Score (/${curEx._maxMarks})</th><th>Action</th></tr></thead>
              <tbody>${stus.map(s => {
                const att = attempts[s.id] || {};
                const mon = monitors[s.id] || {};
                const liveSt = att.submitted ? "Submitted" : (mon.status || "Not Started");
                const scoreVal = att.score !== undefined ? att.score : (pubRes[s.id] !== undefined ? pubRes[s.id] : "");
                return `<tr>
                  <td><b>${app.esc(s.admNo)}</b> — ${app.esc(s.name)}</td>
                  <td><span class="badge ${liveSt === 'Submitted' ? 'b-active' : liveSt === 'Active' ? 'b-info' : 'b-due'}">${liveSt}</span></td>
                  <td>${mon.tabSwitches ? `<span class="badge b-due">${mon.tabSwitches} alerts</span>` : "0"}</td>
                  <td>${att.correct !== undefined ? `${att.correct} ✓ / ${att.wrong || 0} ✕` : "—"}</td>
                  <td>
                    ${curEx._kind === "OFFLINE"
                      ? `<input type="number" class="input" style="width:82px;padding:4px 7px;" value="${scoreVal}" placeholder="Marks" onchange="FullExamMod.saveQuickOfflineMark('${curEx.id}','${s.id}',this.value)" />`
                      : `<b>${scoreVal !== "" ? scoreVal : "Pending"}</b>`}
                  </td>
                  <td><button class="btn btn-outline btn-sm" onclick="FullExamMod.openManualGradeModal('${curEx.id}','${s.id}','${app.esc(s.name)}')">Grade / Grace</button></td>
                </tr>`;
              }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No active students in ${app.esc(curEx.batch)}</td></tr>`}</tbody>
            </table></div>
          `;
        })() : `
          <!-- STAGE 6 & 7: MERIT LIST, ANALYTICS & RESULT PUBLISH CONTROL -->
          <div class="toolbar">
            <select onchange="FullExamMod.activeExamId=this.value;app.renderAll()">
              ${allExams.map(ex => `<option value="${ex.id}" ${ex.id === curEx.id ? 'selected' : ''}>${app.esc(ex._title)} (${ex._kind})</option>`).join("")}
            </select>
            ${curEx.resultPublished
              ? `<button class="btn btn-danger btn-sm" onclick="FullExamMod.togglePublishResult('${curEx.id}','${curEx._node}',false)">Unpublish (Hide Result)</button>`
              : `<button class="btn btn-success btn-sm" onclick="FullExamMod.togglePublishResult('${curEx.id}','${curEx._node}',true)">Publish Final Result to Student App</button>`}
            <button class="btn btn-primary btn-sm" onclick="FullExamMod.printA4MeritList('${curEx.id}')">Print A4 Merit List</button>
          </div>

          <div class="kpi-grid">
            <div class="kpi-card"><div class="kpi-label">Appeared Students</div><div class="kpi-val">${merit.length}</div></div>
            <div class="kpi-card"><div class="kpi-label">Passed / Failed</div><div class="kpi-val" style="color:var(--success);">${passCount} / <span style="color:var(--danger);">${merit.length - passCount}</span></div></div>
            <div class="kpi-card"><div class="kpi-label">Batch Average</div><div class="kpi-val" style="color:var(--primary);">${avgPct}%</div></div>
            <div class="kpi-card"><div class="kpi-label">Visibility</div><div class="kpi-val" style="font-size:14px;color:${curEx.resultPublished ? 'var(--success)' : 'var(--warning)'};">${curEx.resultPublished ? 'LIVE ON STUDENT APP' : 'HIDDEN (DRAFT)'}</div></div>
          </div>

          <div class="table-wrap"><table>
            <thead><tr><th>Rank</th><th>Roll & Student</th><th>Score</th><th>%</th><th>Result</th><th>Marksheet & Parent Share</th></tr></thead>
            <tbody>${merit.map(r => `<tr>
              <td><b style="font-size:14px;color:var(--primary);">#${r.rank}</b></td>
              <td><b>${app.esc(r.stu.admNo)}</b> — ${app.esc(r.stu.name)}</td>
              <td><b>${r.score} / ${r.maxM}</b></td>
              <td>${r.pct}%</td>
              <td><span class="badge ${r.passed ? 'b-active' : 'b-due'}">${r.passed ? 'PASS' : 'FAIL'}</span></td>
              <td>
                <div style="display:flex;gap:5px;">
                  <button class="btn btn-outline btn-sm" onclick="FullExamMod.printStudentMarksheet('${curEx.id}','${r.stu.id}')">A4 Marksheet</button>
                  <button class="btn btn-success btn-sm" onclick="FullExamMod.shareResultWhatsApp('${curEx.id}','${r.stu.id}')">WhatsApp</button>
                </div>
              </td>
            </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:16px;">Koi evaluated marks nahi mile. Stage 3 (Live Monitor & Evaluation) me marks check karein.</td></tr>`}</tbody>
          </table></div>
        `}
      </div>
    `;
  }
});
