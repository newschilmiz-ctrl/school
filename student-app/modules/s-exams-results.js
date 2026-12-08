/* =========================================================================
   STUDENT APP MODULE 3: ONLINE CBT EXAMS (REFRESH-PROOF TIMER, REAL ANTI-CHEAT,
   LIVE PAUSE/END/EXTEND SYNC, CONFIRM SUBMIT, SUBJECTIVE SUPPORT) &
   UNIFIED RESULTS (CBT + PUBLISHED OMR BREAKDOWN & SOLUTION REVIEW)
   ========================================================================= */
window.StuExamMod = {
  activeTestId: null,
  qIdx: 0,
  questionOrder: [], // shuffled or natural original indices
  answers: {},       // keyed by original question index
  marked: {},        // keyed by original question index
  secondsLeft: 0,
  timerInterval: null,
  tabSwitches: 0,
  isPausedByTeacher: false,
  examStartedAt: 0,
  submitting: false,
  _lastKnownDurationMin: 0,

  isWithinSchedule(t) {
    const now = Date.now();
    if (t.startAt) {
      const st = new Date(t.startAt).getTime();
      if (!isNaN(st) && now < st) return { ok: false, reason: `Starts: ${t.startAt.replace("T", " ")}` };
    }
    if (t.endAt) {
      const en = new Date(t.endAt).getTime();
      if (!isNaN(en) && now > en) return { ok: false, reason: "Exam window closed" };
    }
    return { ok: true, reason: "" };
  },

  /* --- 1. START / RESUME REFRESH-PROOF CBT EXAM --- */
  async startExam(testId) {
    if (StudentApp.isFeeLocked()) return StudentApp.toast("Fees baki hone ke karan Online Exam locked hai.");
    const t = (StudentApp.data.mcqTests || {})[testId];
    if (!t) return;
    if (t.published === false || t.status === "Draft") return StudentApp.toast("Yeh exam abhi draft mode me hai.");
    if (t.status === "Ended") return StudentApp.toast("Yeh exam samapt (Ended) ho chuka hai.");
    if (t.status === "Paused") return StudentApp.toast("Teacher ne exam temporarily pause kiya hai.");

    const sched = this.isWithinSchedule(t);
    if (!sched.ok) return StudentApp.toast(sched.reason);

    const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
    if (!qs.length) return StudentApp.toast("Is exam me abhi koi question nahi hai.");

    const tid = StudentApp.session.tenantId;
    const sid = StudentApp.session.studentId;
    const monRef = StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${tid}/examMonitoring/${testId}/${sid}`);

    // Refresh-proof timer: fetch existing startedAt & draftAnswers if student reloaded page!
    let existingMon = null;
    try {
      const snap = await monRef.once("value");
      existingMon = snap.val();
    } catch (_) {}

    const now = Date.now();
    const startedAt = (existingMon && existingMon.startedAt) ? Number(existingMon.startedAt) : now;
    const durationMin = Number(t.durationMin || 30);
    const pausedMs = Number(t.pausedTotalMs || 0);
    const totalMs = durationMin * 60 * 1000 + pausedMs;
    const remainingSec = Math.max(0, Math.floor((startedAt + totalMs - now) / 1000));

    if (remainingSec <= 0) {
      StudentApp.toast("Exam time already expired — auto-submitting saved answers!");
      this.activeTestId = testId;
      this.answers = (existingMon && existingMon.draftAnswers) ? { ...existingMon.draftAnswers } : {};
      await this.submitExam("Time Expired");
      return;
    }

    this.activeTestId = testId;
    this.qIdx = 0;
    this.answers = (existingMon && existingMon.draftAnswers) ? { ...existingMon.draftAnswers } : {};
    this.marked = {};
    this.tabSwitches = Number(existingMon?.tabSwitches || 0);
    this.examStartedAt = startedAt;
    this._lastKnownDurationMin = durationMin;
    this.secondsLeft = remainingSec;
    this.isPausedByTeacher = t.status === "Paused";
    this.submitting = false;

    // Real deterministic question shuffle when antiCheat === "strict"
    const naturalOrder = qs.map((_, i) => i);
    this.questionOrder = t.antiCheat === "strict"
      ? window.YouNexDB.seededShuffle(naturalOrder, `${testId}:${sid}`)
      : naturalOrder;

    // Request Fullscreen for Strict Anti-Cheat exams
    if (t.antiCheat === "strict" && document.documentElement.requestFullscreen) {
      try { document.documentElement.requestFullscreen().catch(() => {}); } catch (_) {}
    }

    monRef.update({
      studentId: sid,
      studentName: StudentApp.me.name,
      status: "Live",
      startedAt,
      tabSwitches: this.tabSwitches,
      lastSeen: StudentApp.nowStamp()
    });

    this.bindAntiCheat(testId, t);

    clearInterval(this.timerInterval);
    this.timerInterval = setInterval(() => {
      if (this.isPausedByTeacher || this.submitting) return;
      const curT = (StudentApp.data.mcqTests || {})[this.activeTestId];
      const liveDurMs = Number(curT?.durationMin || this._lastKnownDurationMin || 30) * 60 * 1000 + Number(curT?.pausedTotalMs || 0);
      this.secondsLeft = Math.max(0, Math.floor((this.examStartedAt + liveDurMs - Date.now()) / 1000));
      const el = document.getElementById("cbtTimerClock");
      if (el) el.textContent = this.formatClock(this.secondsLeft);
      if (this.secondsLeft <= 0) {
        this.submitExam("Auto-Submitted (Time Up)");
      }
    }, 1000);

    StudentApp.renderAll();
  },

  /* Real-time sync when Teacher clicks Pause, Resume, End Now, or +10 Min Extend */
  onLiveTestUpdate(mcqTests) {
    if (!this.activeTestId || this.submitting) return;
    const t = (mcqTests || {})[this.activeTestId];
    if (!t) return;

    const newDur = Number(t.durationMin || 30);
    if (this._lastKnownDurationMin && newDur > this._lastKnownDurationMin) {
      const diff = newDur - this._lastKnownDurationMin;
      this._lastKnownDurationMin = newDur;
      StudentApp.toast(`Invigilator ne +${diff} minutes exam time badhaya hai!`);
    }

    if (t.status === "Paused" && !this.isPausedByTeacher) {
      this.isPausedByTeacher = true;
      StudentApp.toast("Invigilator ne exam PAUSE kar diya hai.");
      StudentApp.renderAll();
    } else if (t.status === "Live" && this.isPausedByTeacher) {
      this.isPausedByTeacher = false;
      StudentApp.toast("Exam RESUMED! Continue answering.");
      StudentApp.renderAll();
    } else if (t.status === "Ended") {
      StudentApp.toast("Teacher ne exam END kar diya — Auto-Submitting...");
      this.submitExam("Ended by Invigilator");
    }
  },

  bindAntiCheat(testId, t) {
    if (this._visHandler) document.removeEventListener("visibilitychange", this._visHandler);
    const maxSwitches = Number(t.maxTabSwitches || 3);
    const isStrict = t.antiCheat === "strict";

    this._visHandler = () => {
      if (document.hidden && this.activeTestId === testId && !this.isPausedByTeacher && !this.submitting) {
        this.tabSwitches++;
        StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/examMonitoring/${testId}/${StudentApp.session.studentId}`).update({
          tabSwitches: this.tabSwitches,
          lastSeen: StudentApp.nowStamp()
        });
        if (isStrict && this.tabSwitches >= maxSwitches) {
          StudentApp.toast(`Anti-Cheat: ${this.tabSwitches} tab switches — Exam Auto-Submitted!`);
          this.submitExam(`Auto-Submitted (${this.tabSwitches} Tab Switches)`);
        } else {
          StudentApp.toast(`Warning: Tab Switch #${this.tabSwitches}${isStrict ? ` / ${maxSwitches} (Auto-submit limit)` : ''} logged!`);
        }
      }
    };
    document.addEventListener("visibilitychange", this._visHandler);
  },

  formatClock(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  },

  selectAnswer(origIdx, val) {
    if (this.isPausedByTeacher) return;
    this.answers[origIdx] = val;
    // Persist draft answer immediately for refresh safety
    if (this.activeTestId) {
      StudentApp.db.ref(
        `${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/examMonitoring/${this.activeTestId}/${StudentApp.session.studentId}/draftAnswers/${origIdx}`
      ).set(val);
    }
    StudentApp.renderAll();
  },

  toggleMarkReview(origIdx) {
    this.marked[origIdx] = !this.marked[origIdx];
    StudentApp.renderAll();
  },

  /* Confirmation Modal before Final Submit (prevents accidental 1-tap submit) */
  confirmSubmitExam() {
    const t = (StudentApp.data.mcqTests || {})[this.activeTestId];
    if (!t) return;
    const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
    const total = qs.length;
    const answered = Object.values(this.answers).filter(v => String(v ?? "").trim() !== "").length;
    const unanswered = total - answered;
    const reviewed = Object.values(this.marked).filter(Boolean).length;

    StudentApp.modal("Confirm Final Submission", `
      <div style="font-size:13px;line-height:1.7;margin-bottom:12px;">
        Kya aap <b>${StudentApp.esc(t.title)}</b> ko final submit karna chahte hain? Submit ke baad answers change nahi ho sakenge.
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:14px;text-align:center;">
        <div style="padding:10px;border-radius:8px;background:#f0fdf4;border:1px solid #bbf7d0;">
          <div style="font-size:18px;font-weight:800;color:#15803d;">${answered}</div>
          <div style="font-size:11px;color:#166534;">Answered</div>
        </div>
        <div style="padding:10px;border-radius:8px;background:${unanswered ? '#fffbeb' : '#f8fafc'};border:1px solid ${unanswered ? '#fde68a' : '#e2e8f0'};">
          <div style="font-size:18px;font-weight:800;color:${unanswered ? '#b45309' : '#475569'};">${unanswered}</div>
          <div style="font-size:11px;color:#64748b;">Unanswered</div>
        </div>
        <div style="padding:10px;border-radius:8px;background:#f5f3ff;border:1px solid #ddd6fe;">
          <div style="font-size:18px;font-weight:800;color:#6d28d9;">${reviewed}</div>
          <div style="font-size:11px;color:#5b21b6;">Marked Review</div>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-outline" onclick="StudentApp.closeModal()">Continue Exam</button>
        <button class="btn btn-danger" onclick="StudentApp.closeModal();StuExamMod.submitExam('Student Submitted')">Yes, Submit Final Exam</button>
      </div>
    `, "460px");
  },

  /* --- 2. SECURE GRADING (FETCHES SEPARATE examKeys AT SUBMIT + PROPER SUBJECTIVE HANDLING) --- */
  async submitExam(submitReason = "Student Submitted") {
    if (this.submitting) return;
    const testId = this.activeTestId;
    const t = (StudentApp.data.mcqTests || {})[testId];
    if (!t) return;
    this.submitting = true;
    if (window.YouNexLoader) window.YouNexLoader.startTask("Submitting & Grading Exam...", { initialPct: 20 });

    clearInterval(this.timerInterval);
    if (this._visHandler) document.removeEventListener("visibilitychange", this._visHandler);
    if (document.fullscreenElement && document.exitFullscreen) {
      try { document.exitFullscreen().catch(() => {}); } catch (_) {}
    }

    const tid = StudentApp.session.tenantId;
    const sid = StudentApp.session.studentId;
    const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
    const neg = Number(t.negativeMark || 0);

    // Fetch official answer keys from separate examKeys node (fallback to legacy embedded q.ans)
    let keyMap = {};
    try {
      const kSnap = await StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${tid}/examKeys/${testId}`).once("value");
      keyMap = kSnap.val() || {};
    } catch (_) {}
    const rawCachedQs = (StudentApp._rawMcqCache && StudentApp._rawMcqCache[testId] && StudentApp._rawMcqCache[testId].questions) || [];

    let objectiveScore = 0, totalMarks = 0, correct = 0, wrong = 0, skipped = 0;
    let hasSubjective = false;
    const subjectiveAnswers = {};
    const wrongBook = [];

    qs.forEach((q, idx) => {
      const m = Number(q.marks || 1);
      totalMarks += m;
      const given = String(this.answers[idx] ?? "").trim();
      const qType = q.type || "mcq";

      if (qType === "short" || qType === "long") {
        hasSubjective = true;
        subjectiveAnswers[idx] = given;
        // NEVER auto-penalize subjective answers; queued for Teacher Manual Check!
        return;
      }

      const keyEntry = keyMap[idx] || {};
      const legacyQ = Array.isArray(rawCachedQs) ? rawCachedQs[idx] : (rawCachedQs[idx] || {});
      const expected = String(keyEntry.ans || legacyQ?.ans || q.ans || "").trim().toUpperCase();

      if (!given) {
        skipped++;
      } else if (given.toUpperCase() === expected) {
        objectiveScore += m;
        correct++;
      } else {
        objectiveScore -= neg;
        wrong++;
        wrongBook.push({
          id: `WQ_${testId}_${idx}`,
          examTitle: t.title,
          q: q.q,
          myAns: given,
          correctAns: expected,
          exp: keyEntry.exp || legacyQ?.exp || "",
          date: StudentApp.today()
        });
      }
    });

    objectiveScore = Math.max(0, Math.round(objectiveScore * 100) / 100);
    const evalStatus = hasSubjective ? "Pending Manual Check" : "Evaluated";

    const attempt = {
      studentId: sid,
      studentName: StudentApp.me.name,
      score: objectiveScore,
      objectiveScore,
      totalMarks,
      correct,
      wrong,
      skipped,
      hasSubjective,
      subjectiveAnswers,
      evaluationStatus: evalStatus,
      answers: this.answers,
      tabSwitches: this.tabSwitches,
      submitReason,
      submittedAt: StudentApp.nowStamp()
    };

    const tasks = [
      StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${tid}/examAttempts/${testId}/${sid}`).set(attempt),
      StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${tid}/results/${testId}/${sid}`).set(objectiveScore),
      StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${tid}/examMonitoring/${testId}/${sid}`).update({
        status: "Submitted",
        lastSeen: StudentApp.nowStamp()
      })
    ];

    wrongBook.forEach(w => {
      tasks.push(StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${tid}/wrongQuestions/${sid}/${w.id}`).set(w));
    });

    if (window.YouNexLoader) window.YouNexLoader.updateTask(76, "Saving Official Score...");
    try {
      await Promise.all(tasks);
      if (window.YouNexLoader) window.YouNexLoader.endTask("Exam Submitted");
    } catch (err) {
      if (window.YouNexLoader) window.YouNexLoader.failTask();
      this.submitting = false;
      return StudentApp.toast("Submit error: " + (err.message || "Please retry"));
    }
    this.activeTestId = null;
    this.isPausedByTeacher = false;
    this.submitting = false;
    StudentApp.toast(
      hasSubjective
        ? `Exam Submitted! Objective Score: ${objectiveScore} (Subjective Teacher Check Pending)`
        : `Exam Submitted! Final Score: ${objectiveScore} / ${totalMarks}`
    );
    StudentApp.switchTab("results");
  },

  /* --- 3. POST-EXAM SOLUTION & ANSWER KEY REVIEW (CBT + OMR) --- */
  async openCbtSolutionReview(testId) {
    const t = (StudentApp.data.mcqTests || {})[testId];
    const att = ((StudentApp.data.examAttempts || {})[testId] || {})[StudentApp.session.studentId];
    if (!t || !att) return StudentApp.toast("Submission record not found.");

    const tid = StudentApp.session.tenantId;
    let keyMap = {};
    try {
      const snap = await StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${tid}/examKeys/${testId}`).once("value");
      keyMap = snap.val() || {};
    } catch (_) {}

    const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
    const rawCachedQs = (StudentApp._rawMcqCache && StudentApp._rawMcqCache[testId] && StudentApp._rawMcqCache[testId].questions) || [];

    StudentApp.modal(`Answer Key & Solutions — ${t.title}`, `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <span class="badge b-blue">Score: ${att.score} / ${att.totalMarks || '—'}</span>
        <span class="badge b-green">${att.correct || 0} Correct</span>
        <span class="badge b-red">${att.wrong || 0} Wrong</span>
        <span class="badge b-gray">${att.skipped || 0} Skipped</span>
      </div>
      <div style="max-height:420px;overflow-y:auto;">
        ${qs.map((q, idx) => {
          const given = (att.answers && att.answers[idx]) || (att.subjectiveAnswers && att.subjectiveAnswers[idx]) || "";
          const keyEntry = keyMap[idx] || {};
          const legacyQ = Array.isArray(rawCachedQs) ? rawCachedQs[idx] : (rawCachedQs[idx] || {});
          const correctAns = keyEntry.ans || legacyQ?.ans || q.ans || "";
          const exp = keyEntry.exp || legacyQ?.exp || q.exp || "";
          const isSubj = q.type === "short" || q.type === "long";
          const isRight = !isSubj && given && String(given).toUpperCase() === String(correctAns).toUpperCase();

          return `
            <div style="border:1px solid ${isSubj ? '#cbd5e1' : !given ? '#e2e8f0' : isRight ? '#bbf7d0' : '#fecaca'};background:${isSubj ? '#f8fafc' : !given ? '#fff' : isRight ? '#f0fdf4' : '#fef2f2'};border-radius:10px;padding:10px;margin-bottom:8px;font-size:12.5px;">
              <div style="font-weight:700;margin-bottom:4px;">Q${idx + 1}. ${StudentApp.esc(q.q)}</div>
              ${!isSubj && q.A ? `<div style="font-size:11.5px;color:#475569;margin-bottom:4px;">(A) ${StudentApp.esc(q.A)} &nbsp;|&nbsp; (B) ${StudentApp.esc(q.B || '')} ${q.C ? `&nbsp;|&nbsp; (C) ${StudentApp.esc(q.C)}` : ''} ${q.D ? `&nbsp;|&nbsp; (D) ${StudentApp.esc(q.D)}` : ''}</div>` : ""}
              <div>
                Your Answer: <b>${StudentApp.esc(given || "Not Attempted")}</b> &nbsp;|&nbsp;
                ${isSubj
                  ? `Teacher Marks: <b>${att.subjectiveGrades && att.subjectiveGrades[idx] !== undefined ? `${att.subjectiveGrades[idx]} / ${q.marks || 1}` : 'Pending Check'}</b>`
                  : `Correct Answer: <b style="color:#059669;">${StudentApp.esc(correctAns)}</b>`}
              </div>
              ${exp ? `<div style="margin-top:4px;font-size:11.5px;color:#1e3a8a;"><b>Solution:</b> ${StudentApp.esc(exp)}</div>` : ""}
            </div>
          `;
        }).join("")}
      </div>
    `, "640px");
  },

  openOmrSolutionReview(examId) {
    const ex = (StudentApp.data.fullExams || {})[examId];
    const att = ((StudentApp.data.examAttempts || {})[examId] || {})[StudentApp.session.studentId];
    if (!ex || !ex.resultPublished) return StudentApp.toast("Result abhi published nahi hai.");
    const setCode = att?.set || "A";
    const keyMap = ((ex.answerKeys || {})[setCode]) || {};
    const setQs = Array.isArray((ex.sets || {})[setCode]) ? ex.sets[setCode] : Object.values(((ex.sets || {})[setCode]) || {});
    const stuAns = (att && att.answers) || {};
    const qNums = Object.keys(keyMap).sort((a, b) => Number(a) - Number(b));

    StudentApp.modal(`OMR Key & Solutions — ${ex.name} (SET-${setCode})`, `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <span class="badge b-blue">Set: SET-${StudentApp.esc(setCode)}</span>
        <span class="badge b-green">${att?.correct ?? 0} Correct</span>
        <span class="badge b-red">${att?.wrong ?? 0} Wrong</span>
        <span class="badge b-gray">${att?.unattempted ?? 0} Skipped</span>
      </div>
      <div style="max-height:420px;overflow-y:auto;">
        ${qNums.length ? qNums.map((qNum, i) => {
          const given = stuAns[qNum] || "";
          const key = keyMap[qNum] || "";
          const qObj = setQs[i] || null;
          const isRight = given && given === key;
          return `
            <div style="border:1px solid ${!given ? '#e2e8f0' : isRight ? '#bbf7d0' : '#fecaca'};background:${!given ? '#fff' : isRight ? '#f0fdf4' : '#fef2f2'};border-radius:8px;padding:8px 10px;margin-bottom:6px;font-size:12px;">
              <div style="font-weight:700;">Q.${qNum}${qObj?.q ? ` — ${StudentApp.esc(qObj.q)}` : ''}</div>
              <div style="margin-top:3px;">
                Your OMR Bubble: <b>${StudentApp.esc(given || "Blank")}</b> &nbsp;|&nbsp;
                Official Key: <b style="color:#059669;">${StudentApp.esc(key)}</b>
              </div>
              ${qObj?.exp ? `<div style="margin-top:3px;font-size:11.5px;color:#1e3a8a;"><b>Solution:</b> ${StudentApp.esc(qObj.exp)}</div>` : ""}
            </div>
          `;
        }).join("") : '<div style="color:var(--muted);font-size:13px;">Is OMR exam ke liye detailed answer key upload nahi hui hai.</div>'}
      </div>
    `, "640px");
  },

  /* --- 4. VERIFIED A4 MARKSHEET --- */
  printMyMarksheet(examId, examTitle, marks, totalMarks, rank) {
    const m = StudentApp.tenantMeta;
    const s = StudentApp.me;
    const pct = totalMarks ? Math.round((marks / totalMarks) * 100) : 0;
    const grade = pct >= 85 ? "A+ (Distinction)" : pct >= 70 ? "A (First Div)" : pct >= 50 ? "B (Second Div)" : pct >= 33 ? "C (Pass)" : "Needs Effort";

    StudentApp.printA4(`
      <div style="border:2px solid #0f172a;padding:24px;font-family:Inter,'Noto Sans Devanagari',sans-serif;">
        <div style="text-align:center;border-bottom:2px solid #1a56db;padding-bottom:10px;margin-bottom:16px;">
          <h1 style="margin:0;font-size:21px;text-transform:uppercase;">${StudentApp.esc(m.name)}</h1>
          <div style="font-size:12px;color:#475569;">${StudentApp.esc(m.city || '')}</div>
          <div style="font-size:14px;font-weight:800;color:#1a56db;margin-top:4px;">VERIFIED STUDENT MARKSHEET</div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:13px;line-height:1.8;margin-bottom:16px;">
          <div>
            <div><b>Student Name:</b> ${StudentApp.esc(s.name)}</div>
            <div><b>Roll No:</b> ${StudentApp.esc(s.admNo)} | <b>Batch:</b> ${StudentApp.esc(s.batch)}</div>
            <div><b>Examination:</b> ${StudentApp.esc(examTitle)}</div>
          </div>
          <div id="stuMsQr"></div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
          <tr style="background:#f1f5f9;">
            <th style="border:1px solid #cbd5e1;padding:8px;">Marks Obtained</th>
            <th style="border:1px solid #cbd5e1;padding:8px;">Maximum Marks</th>
            <th style="border:1px solid #cbd5e1;padding:8px;">Percentage</th>
            <th style="border:1px solid #cbd5e1;padding:8px;">Class Rank</th>
            <th style="border:1px solid #cbd5e1;padding:8px;">Grade</th>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:10px;text-align:center;font-size:17px;"><b>${marks}</b></td>
            <td style="border:1px solid #cbd5e1;padding:10px;text-align:center;">${totalMarks}</td>
            <td style="border:1px solid #cbd5e1;padding:10px;text-align:center;"><b>${pct}%</b></td>
            <td style="border:1px solid #cbd5e1;padding:10px;text-align:center;color:#1a56db;"><b>#${rank || '-'}</b></td>
            <td style="border:1px solid #cbd5e1;padding:10px;text-align:center;"><b>${grade}</b></td>
          </tr>
        </table>
        <div style="display:flex;justify-content:space-between;margin-top:40px;font-size:12px;">
          <div>Issued: <b>${StudentApp.formatDMY(StudentApp.today())}</b></div>
          <div><b>Controller of Examinations</b></div>
        </div>
      </div>
    `);
    setTimeout(() => {
      const box = document.getElementById("stuMsQr");
      if (box && typeof QRCode !== "undefined") new QRCode(box, { text: `VERIFIED:${s.admNo}|${examTitle}|${marks}/${totalMarks}|RANK:${rank}`, width: 64, height: 64 });
    }, 60);
  }
};

/* =========================================================================
   REGISTER TAB 5: EXAMS & ONLINE TEST INTERFACE
   ========================================================================= */
StudentApp.registerModule({
  id: "exams",
  title: "Exams & Tests",
  titleHi: "परीक्षा एवं मॉक टेस्ट",
  shortTitle: "Exams",
  shortHi: "परीक्षा",
  icon: "quiz",
  order: 5,
  render(el, app) {
    // ACTIVE CBT EXAM FULLSCREEN INTERFACE
    if (StuExamMod.activeTestId) {
      const t = (app.data.mcqTests || {})[StuExamMod.activeTestId];
      const qs = t ? (Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {})) : [];
      const order = StuExamMod.questionOrder.length === qs.length ? StuExamMod.questionOrder : qs.map((_, i) => i);
      const origIdx = order[StuExamMod.qIdx] ?? 0;
      const q = qs[origIdx];

      if (!t || !q) { StuExamMod.activeTestId = null; app.renderAll(); return; }

      const myAns = StuExamMod.answers[origIdx] || "";
      const isMarked = Boolean(StuExamMod.marked[origIdx]);

      el.innerHTML = `
        <div class="card">
          ${StuExamMod.isPausedByTeacher ? `
            <div class="banner warn" style="margin-bottom:12px;">
              <b>Exam Paused by Invigilator:</b> Kripya intezar karein — Teacher ke Resume karte hi timer aur sawal wapas khul jayenge.
            </div>
          ` : ""}
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding-bottom:10px;border-bottom:1px solid var(--border);margin-bottom:14px;">
            <div>
              <div style="font-weight:800;font-size:15px;">${app.esc(t.title)}</div>
              <div style="font-size:11.5px;color:var(--muted);">
                Q ${StuExamMod.qIdx + 1} / ${qs.length} • Negative: -${t.negativeMark || 0} • Tab Switches: ${StuExamMod.tabSwitches}${t.antiCheat === 'strict' ? `/${t.maxTabSwitches || 3}` : ''}
              </div>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <span class="badge b-red" style="font-size:14px;padding:6px 12px;">⏱ <span id="cbtTimerClock">${StuExamMod.formatClock(StuExamMod.secondsLeft)}</span></span>
              <button class="btn btn-danger btn-sm" onclick="StuExamMod.confirmSubmitExam()">Final Submit Exam</button>
            </div>
          </div>

          <div class="grid-2" style="grid-template-columns:2fr 1fr;opacity:${StuExamMod.isPausedByTeacher ? '0.45' : '1'};pointer-events:${StuExamMod.isPausedByTeacher ? 'none' : 'auto'};">
            <div>
              <div style="font-size:15px;font-weight:700;margin-bottom:12px;line-height:1.5;">
                Q${StuExamMod.qIdx + 1}. ${app.esc(q.q)}
                <span class="badge b-blue" style="margin-left:6px;">${q.marks || 1} Marks</span>
                ${(q.type === 'short' || q.type === 'long') ? `<span class="badge b-yellow">Manual Check</span>` : ""}
              </div>

              ${q.type === "short" || q.type === "long" ? `
                <textarea class="input" rows="${q.type === 'long' ? 6 : 3}" placeholder="Apna answer yahan likhein..." oninput="StuExamMod.selectAnswer(${origIdx}, this.value)">${app.esc(myAns)}</textarea>
              ` : q.type === "tf" ? `
                ${["True", "False"].map(opt => `
                  <div class="mcq-opt ${myAns === opt ? 'selected' : ''}" onclick="StuExamMod.selectAnswer(${origIdx}, '${opt}')"><b>${opt}</b></div>
                `).join("")}
              ` : `
                ${["A", "B", "C", "D"].filter(k => q[k]).map(k => `
                  <div class="mcq-opt ${myAns === k ? 'selected' : ''}" onclick="StuExamMod.selectAnswer(${origIdx}, '${k}')">
                    <b>(${k})</b> ${app.esc(q[k])}
                  </div>
                `).join("")}
              `}

              <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:14px;">
                <button class="btn btn-outline btn-sm" ${StuExamMod.qIdx === 0 ? 'disabled' : ''} onclick="StuExamMod.qIdx--;StudentApp.renderAll()">← Previous</button>
                <button class="btn ${isMarked ? 'btn-warning' : 'btn-outline'} btn-sm" onclick="StuExamMod.toggleMarkReview(${origIdx})">${isMarked ? '★ Marked for Review' : '☆ Mark for Review'}</button>
                ${StuExamMod.qIdx < qs.length - 1
                  ? `<button class="btn btn-primary btn-sm" onclick="StuExamMod.qIdx++;StudentApp.renderAll()">Save &amp; Next →</button>`
                  : `<button class="btn btn-success btn-sm" onclick="StuExamMod.confirmSubmitExam()">Review &amp; Submit Exam</button>`}
              </div>
            </div>

            <div style="background:var(--bg);padding:12px;border-radius:10px;border:1px solid var(--border);">
              <div style="font-size:12px;font-weight:700;margin-bottom:8px;">Question Palette</div>
              <div class="palette-grid">
                ${order.map((oIdx, displayPos) => {
                  const ans = String(StuExamMod.answers[oIdx] ?? "").trim() !== "";
                  const mk = StuExamMod.marked[oIdx];
                  const cls = displayPos === StuExamMod.qIdx ? "current" : mk ? "review" : ans ? "answered" : "";
                  return `<div class="pal-btn ${cls}" onclick="StuExamMod.qIdx=${displayPos};StudentApp.renderAll()">${displayPos + 1}</div>`;
                }).join("")}
              </div>
              <div style="font-size:11px;color:var(--muted);margin-top:10px;">
                🟢 Answered &nbsp; 🟣 Review &nbsp; ⚪ Pending
              </div>
            </div>
          </div>
        </div>
      `;
      return;
    }

    // EXAM LIST VIEW (Online CBT + Upcoming Offline OMR Schedule)
    const tests = Object.values(app.data.mcqTests || {})
      .filter(t => t && t.published !== false && t.status !== "Draft" && (t.batch === "All Batches" || t.batch === app.me.batch))
      .reverse();
    const myAttempts = app.data.examAttempts || {};
    const locked = app.isFeeLocked();

    const offlineExams = Object.values(app.data.fullExams || {})
      .filter(ex => ex && (ex.batch === app.me.batch || ex.batch === "All Batches"))
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title">${app.t("ऑनलाइन परीक्षा एवं मॉक टेस्ट (CBT)", "Online Exams & Mock Tests (CBT)")}</div>
          <span class="badge b-blue">${tests.length} Available</span>
        </div>
        ${locked ? `<div class="banner warn">फीस बकाया होने के कारण Online Exams अभी लॉक हैं।</div>` : ""}
        <div class="table-wrap"><table>
          <thead><tr><th>Exam Title</th><th>Questions</th><th>Duration / Neg</th><th>Security</th><th>Action</th></tr></thead>
          <tbody>${tests.map(t => {
            const qCnt = t._questionCount || (Array.isArray(t.questions) ? t.questions.length : Object.keys(t.questions || {}).length);
            const done = (myAttempts[t.id] || {})[app.me.id];
            const sched = StuExamMod.isWithinSchedule(t);
            const mon = ((app.data.examMonitoring || {})[t.id] || {})[app.me.id];
            const inProgress = !done && mon && mon.startedAt && mon.status !== "Submitted";
            return `<tr>
              <td>
                <b>${app.esc(t.title)}</b>
                <div style="font-size:11px;color:var(--muted);">${app.esc(t.subject || t.batch)}${t.startAt ? ` · ${app.esc(t.startAt.replace('T', ' '))}` : ''}</div>
              </td>
              <td><b>${qCnt} Qs</b></td>
              <td>${t.durationMin || 30} min / -${t.negativeMark || 0}</td>
              <td><span class="badge ${t.antiCheat === 'strict' ? 'b-purple' : 'b-gray'}">${t.antiCheat === 'strict' ? 'Strict Proctored' : 'Timed CBT'}</span></td>
              <td>
                ${done
                  ? `<div style="display:flex;gap:4px;flex-wrap:wrap;align-items:center;">
                      <span class="badge b-green">Score: ${done.score}/${done.totalMarks || '—'}</span>
                      <button class="btn btn-outline btn-sm" onclick="StuExamMod.openCbtSolutionReview('${t.id}')">Solutions</button>
                    </div>`
                  : t.status === "Ended"
                    ? `<span class="badge b-red">Ended</span>`
                    : !sched.ok
                      ? `<span class="badge b-yellow">${app.esc(sched.reason)}</span>`
                      : locked
                        ? `<span class="badge b-red">Locked</span>`
                        : `<button class="btn btn-primary btn-sm" onclick="StuExamMod.startExam('${t.id}')">${inProgress ? 'Resume Exam →' : 'Start Exam →'}</button>`}
              </td>
            </tr>`;
          }).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">अभी कोई ऑनलाइन टेस्ट उपलब्ध नहीं है।</td></tr>`}</tbody>
        </table></div>
      </div>

      ${offlineExams.length ? `
        <div class="card">
          <div class="card-header">
            <div class="card-title">${app.t("ऑफलाइन OMR परीक्षा शेड्यूल एवं सीट जानकारी", "Offline OMR Exam Schedule & Seat Info")}</div>
            <span class="badge b-purple">${offlineExams.length} Scheduled</span>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Exam &amp; Subject</th><th>Date &amp; Time</th><th>Room / Seat</th><th>Result Status</th></tr></thead>
            <tbody>${offlineExams.map(ex => {
              const mySeat = (ex.seatingPlan || {})[app.me.id];
              return `<tr>
                <td><b>${app.esc(ex.name)}</b><div style="font-size:11px;color:var(--muted);">${app.esc(ex.subject)} · ${ex.totalMarks} Marks</div></td>
                <td>${app.formatDMY(ex.date)}<div style="font-size:11px;color:var(--muted);">${app.esc(ex.examTime || '10:00 AM — 01:00 PM')}</div></td>
                <td>${mySeat ? `<b>${app.esc(mySeat.room)} · Seat #${mySeat.seatNo}</b><div style="font-size:11px;color:var(--muted);">Sr: ${app.esc(mySeat.serialCode)} · SET-${app.esc(mySeat.set)}</div>` : '<span style="color:var(--muted);">Pending Allocation</span>'}</td>
                <td><span class="badge ${ex.resultPublished ? 'b-green' : 'b-yellow'}">${ex.resultPublished ? 'Published (See Results)' : 'Scheduled / Draft'}</span></td>
              </tr>`;
            }).join("")}</tbody>
          </table></div>
        </div>
      ` : ""}
    `;
  }
});

/* =========================================================================
   REGISTER TAB 6: RESULTS, OMR BREAKDOWN, SOLUTIONS, RANK & WRONG BOOK
   ========================================================================= */
StudentApp.registerModule({
  id: "results",
  title: "Results & Performance",
  titleHi: "परिणाम एवं विश्लेषण",
  shortTitle: "Results",
  shortHi: "रिजल्ट",
  icon: "leaderboard",
  order: 6,
  render(el, app) {
    const sid = app.me.id;
    const myResList = [];
    const seen = new Set();

    // 1. Published Offline / Full OMR Exams (STRICTLY respects resultPublished === true!)
    Object.values(app.data.fullExams || {}).forEach(ex => {
      if (!ex || ex.resultPublished !== true) return;
      const pubScore = ((app.data.results || {})[ex.id] || {})[sid];
      const att = ((app.data.examAttempts || {})[ex.id] || {})[sid];
      if (pubScore === undefined && !att) return;

      seen.add(ex.id);
      const marks = pubScore !== undefined ? Number(pubScore) : Number(att?.score || 0);
      const total = Number(ex.totalMarks || 100);
      const pubMap = (app.data.results || {})[ex.id] || {};
      const scores = Object.values(pubMap).map(Number).sort((a, b) => b - a);
      const rank = scores.length ? (scores.indexOf(marks) + 1) : 1;

      myResList.push({
        examId: ex.id,
        type: "omr",
        title: `${ex.name} (${ex.subject})`,
        marks,
        total,
        pct: total ? Math.round((marks / total) * 100) : 0,
        rank: rank > 0 ? rank : 1,
        set: att?.set || "",
        correct: att?.correct,
        wrong: att?.wrong,
        unattempted: att?.unattempted,
        evalStatus: "Published OMR"
      });
    });

    // 2. Online CBT & Other Published Results (STRICTLY skips unpublished exams!)
    Object.entries(app.data.results || {}).forEach(([exId, stuMap]) => {
      if (seen.has(exId) || !stuMap || stuMap[sid] === undefined) return;
      const fullEx = (app.data.fullExams || {})[exId];
      const regEx = (app.data.exams || {})[exId];
      if (fullEx && fullEx.resultPublished !== true) return;
      if (regEx && regEx.resultPublished === false) return;

      const mcq = (app.data.mcqTests || {})[exId];
      const att = ((app.data.examAttempts || {})[exId] || {})[sid];
      const marks = Number(stuMap[sid] || 0);
      const total = Number(att?.totalMarks || regEx?.totalMarks || (mcq && Array.isArray(mcq.questions) ? mcq.questions.reduce((a, q) => a + Number(q.marks || 1), 0) : 100) || 100);
      const scores = Object.values(stuMap).map(Number).sort((a, b) => b - a);
      const rank = scores.indexOf(marks) + 1;

      myResList.push({
        examId: exId,
        type: mcq ? "cbt" : "other",
        title: mcq?.title || regEx?.name || exId,
        marks,
        total,
        pct: total ? Math.round((marks / total) * 100) : 0,
        rank: rank > 0 ? rank : 1,
        correct: att?.correct,
        wrong: att?.wrong,
        unattempted: att?.skipped,
        evalStatus: att?.evaluationStatus || "Evaluated"
      });
    });

    const avgPct = myResList.length ? Math.round(myResList.reduce((a, r) => a + r.pct, 0) / myResList.length) : 0;
    const bestRank = myResList.length ? Math.min(...myResList.map(r => r.rank)) : "-";
    const wrongs = Object.values((app.data.wrongQuestions || {})[sid] || {}).reverse();

    el.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Published Exams</div><div class="kpi-val">${myResList.length}</div></div>
        <div class="kpi-card"><div class="kpi-label">Average Score %</div><div class="kpi-val" style="color:var(--primary);">${avgPct}%</div></div>
        <div class="kpi-card"><div class="kpi-label">Best Class Rank</div><div class="kpi-val" style="color:var(--success);">#${bestRank}</div></div>
        <div class="kpi-card"><div class="kpi-label">Mistakes to Revise</div><div class="kpi-val" style="color:var(--danger);">${wrongs.length}</div></div>
      </div>

      <div class="card">
        <div class="card-header"><div class="card-title">${app.t("मेरे परीक्षा परिणाम, OMR विश्लेषण एवं मार्कशीट", "My Exam Results, Breakdown & Verified Marksheets")}</div></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Examination</th><th>Marks &amp; Breakdown</th><th>Percentage</th><th>Rank</th><th>Actions</th></tr></thead>
          <tbody>${myResList.map(r => `<tr>
            <td>
              <b>${app.esc(r.title)}</b>
              <div style="font-size:11px;color:var(--muted);">
                ${r.set ? `<span class="badge b-blue">SET-${app.esc(r.set)}</span> ` : ""}
                <span class="badge ${r.evalStatus === 'Pending Manual Check' ? 'b-yellow' : 'b-green'}">${app.esc(r.evalStatus)}</span>
              </div>
            </td>
            <td>
              <b>${r.marks} / ${r.total}</b>
              ${r.correct !== undefined ? `<div style="font-size:11px;color:var(--muted);"><b style="color:#059669;">${r.correct}✓</b> · <b style="color:#dc2626;">${r.wrong || 0}✕</b> · ${r.unattempted || 0} Skip</div>` : ""}
            </td>
            <td><span class="badge ${r.pct >= 60 ? 'b-green' : r.pct >= 33 ? 'b-yellow' : 'b-red'}">${r.pct}%</span></td>
            <td><b style="color:var(--primary);">#${r.rank}</b></td>
            <td style="display:flex;gap:4px;flex-wrap:wrap;">
              ${r.type === "cbt" ? `<button class="btn btn-outline btn-sm" onclick="StuExamMod.openCbtSolutionReview('${r.examId}')">Solutions</button>` : ""}
              ${r.type === "omr" ? `<button class="btn btn-outline btn-sm" onclick="StuExamMod.openOmrSolutionReview('${r.examId}')">OMR Key</button>` : ""}
              <button class="btn btn-primary btn-sm" onclick="StuExamMod.printMyMarksheet('${r.examId}','${app.esc(r.title).replace(/'/g, '')}',${r.marks},${r.total},${r.rank})">Marksheet</button>
            </td>
          </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">अभी तक कोई परीक्षा परिणाम प्रकाशित नहीं हुआ है।</td></tr>`}</tbody>
        </table></div>
      </div>

      <div class="card">
        <div class="card-header"><div class="card-title">${app.t("गलत प्रश्नों की Revision Book (Wrong Questions)", "Wrong Question Revision Notebook")}</div></div>
        ${wrongs.length ? wrongs.slice(0, 12).map(w => `
          <div style="padding:10px;border:1px solid #fecaca;background:#fef2f2;border-radius:10px;margin-bottom:8px;font-size:12.5px;">
            <div style="font-weight:700;color:#991b1b;">${app.esc(w.q)}</div>
            <div style="margin-top:4px;">Your Answer: <b style="color:#dc2626;">${app.esc(w.myAns)}</b> | Correct Answer: <b style="color:#059669;">${app.esc(w.correctAns)}</b></div>
            ${w.exp ? `<div style="margin-top:3px;font-size:11.5px;color:#1e3a8a;"><b>Solution:</b> ${app.esc(w.exp)}</div>` : ""}
            <div style="font-size:11px;color:#64748b;margin-top:2px;">From: ${app.esc(w.examTitle)} (${app.formatDMY(w.date)})</div>
          </div>
        `).join("") : `<div style="font-size:13px;color:var(--muted);">शाबाश! अभी कोई गलत प्रश्न रिकॉर्ड नहीं है।</div>`}
      </div>
    `;
  }
});
