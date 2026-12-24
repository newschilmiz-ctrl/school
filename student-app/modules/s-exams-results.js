/* =========================================================================
   STUDENT APP MODULE 3: AUTHENTIC SSC / TCS iON CBT EXAM PANEL
   - Upcoming CBT Exam List → "Open Exam Panel" Waiting Room Countdown
   - Auto-opens Main SSC CBT Screen the exact second countdown reaches 00:00:00
   - 5-State SSC Question Palette (Answered, Not Answered, Not Visited,
     Marked for Review, Answered & Marked for Review) + Section Tabs
   - Auto-Submits at exact Scheduled End Time OR Duration End
   - Result stays HIDDEN after submit until Admin/Teacher clicks Publish Result
   ========================================================================= */
window.StuExamMod = {
  lobbyTestId: null,     // Waiting room / countdown / instructions screen
  activeTestId: null,    // Live SSC CBT exam screen
  receiptState: null,    // Post-submit receipt screen (when result is NOT yet published)
  qIdx: 0,
  questionOrder: [],     // original indices in display order
  answers: {},           // keyed by original question index
  marked: {},            // keyed by original question index
  visited: {},           // keyed by original question index (for red "Not Answered" state)
  secondsLeft: 0,
  timerInterval: null,
  lobbyInterval: null,
  listTicker: null,
  tabSwitches: 0,
  isPausedByTeacher: false,
  examStartedAt: 0,
  submitting: false,
  mobilePaletteOpen: false,
  instructionsAgreed: false,
  _lastKnownDurationMin: 0,
  examListFilter: "all",
  paletteFilter: "all",
  cbtDark: null,
  resFilter: "all",
  resSearch: "",
  showAllWrongs: false,
  _draftSaveTimer: null,
  fontScale: 1,
  _keyHandler: null,

  isCbtDark() {
    if (this.cbtDark !== null) return this.cbtDark;
    return document.body.classList.contains("dark-theme");
  },

  toggleCbtDark() {
    this.cbtDark = !this.isCbtDark();
    const overlay = document.querySelector(".ssc-overlay");
    if (overlay) overlay.classList.toggle("cbt-dark", this.cbtDark);
    StudentApp.renderAll();
  },

  adjustFont(delta) {
    const next = Math.min(1.26, Math.max(0.88, Math.round((this.fontScale + delta) * 100) / 100));
    this.fontScale = next;
    const overlay = document.querySelector(".ssc-overlay");
    if (overlay) {
      overlay.style.setProperty("--cbt-q-size", `${(16.5 * next).toFixed(1)}px`);
      overlay.style.setProperty("--cbt-opt-size", `${(15 * next).toFixed(1)}px`);
    }
  },

  toggleFullscreen() {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch (_) {}
  },

  bindKeyboardShortcuts() {
    this.unbindKeyboardShortcuts();
    this._keyHandler = (ev) => {
      if (!this.activeTestId || this.isPausedByTeacher || this.submitting) return;
      const modal = document.getElementById("universalModal");
      if (modal && modal.classList.contains("open")) return;
      const tag = (ev.target && ev.target.tagName) ? ev.target.tagName.toLowerCase() : "";
      if (tag === "textarea" || tag === "input" || tag === "select") return;

      const t = (StudentApp.data.mcqTests || {})[this.activeTestId];
      if (!t) return;
      const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
      const order = this.questionOrder.length === qs.length ? this.questionOrder : qs.map((_, i) => i);
      const origIdx = order[this.qIdx] ?? 0;
      const q = qs[origIdx];
      if (!q) return;

      const k = ev.key;
      if (k === "Escape" && this.mobilePaletteOpen) {
        this.mobilePaletteOpen = false;
        StudentApp.renderAll();
        return;
      }
      if (k === "ArrowLeft") {
        ev.preventDefault();
        if (this.qIdx > 0) this.goToQuestion(this.qIdx - 1);
        return;
      }
      if (k === "ArrowRight") {
        ev.preventDefault();
        if (this.qIdx < qs.length - 1) this.saveAndNext(origIdx);
        return;
      }
      if (k === "m" || k === "M") {
        ev.preventDefault();
        this.markForReviewAndNext(origIdx);
        return;
      }
      if (q.type !== "short" && q.type !== "long") {
        if (q.type === "tf") {
          if (k === "1" || k === "t" || k === "T") { ev.preventDefault(); this.selectAnswer(origIdx, "True"); }
          else if (k === "2" || k === "f" || k === "F") { ev.preventDefault(); this.selectAnswer(origIdx, "False"); }
        } else {
          const map = { "1": "A", "2": "B", "3": "C", "4": "D", a: "A", b: "B", c: "C", d: "D", A: "A", B: "B", C: "C", D: "D" };
          const opt = map[k];
          if (opt && q[opt]) {
            ev.preventDefault();
            this.selectAnswer(origIdx, opt);
          }
        }
      }
    };
    document.addEventListener("keydown", this._keyHandler);
  },

  unbindKeyboardShortcuts() {
    if (this._keyHandler) {
      document.removeEventListener("keydown", this._keyHandler);
      this._keyHandler = null;
    }
  },

  /* --- SCHEDULE & COUNTDOWN HELPERS --- */
  parseMs(val) {
    if (!val) return null;
    const ms = new Date(val).getTime();
    return isNaN(ms) ? null : ms;
  },

  getExamPhase(t) {
    const now = Date.now();
    const startMs = this.parseMs(t.startAt);
    const endMs = this.parseMs(t.endAt);
    if (t.status === "Ended") return { phase: "ended", startMs, endMs, diffMs: 0 };
    if (endMs && now >= endMs) return { phase: "ended", startMs, endMs, diffMs: 0 };
    if (startMs && now < startMs) return { phase: "upcoming", startMs, endMs, diffMs: startMs - now };
    return { phase: "live", startMs, endMs, diffMs: endMs ? Math.max(0, endMs - now) : 0 };
  },

  formatHMS(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    const pad = n => String(n).padStart(2, "0");
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  },

  formatSchedTime(isoLocal) {
    if (!isoLocal) return "Anytime";
    const d = new Date(isoLocal);
    if (isNaN(d.getTime())) return String(isoLocal).replace("T", " ");
    return d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true });
  },

  isWithinSchedule(t) {
    const info = this.getExamPhase(t);
    if (info.phase === "upcoming") return { ok: false, reason: `Starts: ${this.formatSchedTime(t.startAt)}` };
    if (info.phase === "ended") return { ok: false, reason: "Exam schedule ended" };
    return { ok: true, reason: "" };
  },

  /* --- 1. OPEN EXAM PANEL (UPCOMING WAITING ROOM COUNTDOWN OR LIVE ENTRY) --- */
  openExamPanel(testId) {
    if (StudentApp.isFeeLocked()) return StudentApp.toast("Fees baki hone ke karan Online Exam locked hai.");
    const t = (StudentApp.data.mcqTests || {})[testId];
    if (!t) return;
    if (t.published === false || t.status === "Draft") return StudentApp.toast("Yeh exam abhi draft mode me hai.");

    const existingAttempt = ((StudentApp.data.examAttempts || {})[testId] || {})[StudentApp.session.studentId];
    if (existingAttempt && existingAttempt.submittedAt) {
      return this.openSubmissionReceipt(testId);
    }

    const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
    if (!qs.length) return StudentApp.toast("Is exam me abhi koi question nahi hai.");

    const info = this.getExamPhase(t);
    if (info.phase === "ended") {
      return StudentApp.toast("Is exam ka scheduled end time samapt ho chuka hai.");
    }

    // If student already started this exam earlier (refresh resume), jump straight back into live exam
    const mon = ((StudentApp.data.examMonitoring || {})[testId] || {})[StudentApp.session.studentId];
    if (info.phase === "live" && mon && mon.startedAt && mon.status !== "Submitted") {
      return this.startExam(testId);
    }

    this.receiptState = null;
    this.lobbyTestId = testId;
    this.instructionsAgreed = false;
    this.startLobbyTicker(testId);
    StudentApp.renderAll();
  },

  closeLobby() {
    clearInterval(this.lobbyInterval);
    this.lobbyInterval = null;
    this.lobbyTestId = null;
    StudentApp.renderAll();
  },

  startLobbyTicker(testId) {
    clearInterval(this.lobbyInterval);
    this.lobbyInterval = setInterval(() => {
      if (this.lobbyTestId !== testId) {
        clearInterval(this.lobbyInterval);
        return;
      }
      const t = (StudentApp.data.mcqTests || {})[testId];
      if (!t) {
        this.closeLobby();
        return;
      }
      const info = this.getExamPhase(t);
      if (info.phase === "upcoming") {
        const sec = Math.max(0, Math.ceil((info.startMs - Date.now()) / 1000));
        const bigEl = document.getElementById("sscLobbyCountdown");
        const btnEl = document.getElementById("sscLobbyWaitBtn");
        const txt = this.formatHMS(sec);
        if (bigEl) bigEl.textContent = txt;
        if (btnEl) btnEl.textContent = `Waiting for Scheduled Start (${txt})...`;
        if (sec <= 0) {
          clearInterval(this.lobbyInterval);
          this.lobbyInterval = null;
          this.lobbyTestId = null;
          this.startExam(testId);
        }
      } else if (info.phase === "live") {
        // Countdown just crossed into live time — auto-open main SSC exam screen!
        if (info.startMs) {
          clearInterval(this.lobbyInterval);
          this.lobbyInterval = null;
          this.lobbyTestId = null;
          this.startExam(testId);
        }
      } else {
        clearInterval(this.lobbyInterval);
        this.lobbyInterval = null;
        this.lobbyTestId = null;
        StudentApp.toast("Exam schedule time end ho gaya hai.");
        StudentApp.renderAll();
      }
    }, 1000);
  },

  /* --- 2. LAUNCH / RESUME LIVE SSC CBT EXAM --- */
  async startExam(testId) {
    if (StudentApp.isFeeLocked()) return StudentApp.toast("Fees baki hone ke karan Online Exam locked hai.");
    const t = (StudentApp.data.mcqTests || {})[testId];
    if (!t) return;
    if (t.published === false || t.status === "Draft") return StudentApp.toast("Yeh exam abhi draft mode me hai.");
    if (t.status === "Ended") return StudentApp.toast("Yeh exam samapt (Ended) ho chuka hai.");
    if (t.status === "Paused") return StudentApp.toast("Teacher ne exam temporarily pause kiya hai.");

    const info = this.getExamPhase(t);
    if (info.phase === "upcoming") {
      return this.openExamPanel(testId);
    }
    if (info.phase === "ended") {
      return StudentApp.toast("Exam schedule end time samapt ho gaya hai.");
    }

    const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
    if (!qs.length) return StudentApp.toast("Is exam me abhi koi question nahi hai.");

    clearInterval(this.lobbyInterval);
    this.lobbyInterval = null;
    this.lobbyTestId = null;
    this.receiptState = null;

    const tid = StudentApp.session.tenantId;
    const sid = StudentApp.session.studentId;
    const monRef = StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${tid}/examMonitoring/${testId}/${sid}`);

    if (window.YouNexLoader) window.YouNexLoader.startTask("Opening SSC CBT Exam Panel...", { initialPct: 24 });
    let existingMon = null;
    try {
      const snap = await monRef.once("value");
      existingMon = snap.val();
    } catch (_) {}

    const now = Date.now();
    const startedAt = (existingMon && existingMon.startedAt) ? Number(existingMon.startedAt) : now;
    const durationMin = Number(t.durationMin || 60);
    const pausedMs = Number(t.pausedTotalMs || 0);
    const durationEndMs = startedAt + durationMin * 60000 + pausedMs;
    const schedEndMs = this.parseMs(t.endAt);
    const effectiveEndMs = schedEndMs ? Math.min(durationEndMs, schedEndMs) : durationEndMs;
    const remainingSec = Math.max(0, Math.floor((effectiveEndMs - now) / 1000));

    if (remainingSec <= 0) {
      if (window.YouNexLoader) window.YouNexLoader.failTask();
      this.activeTestId = testId;
      this.answers = (existingMon && existingMon.draftAnswers) ? { ...existingMon.draftAnswers } : {};
      await this.submitExam(schedEndMs && now >= schedEndMs ? "Auto-Submitted (Scheduled End Time)" : "Auto-Submitted (Time Up)");
      return;
    }

    this.activeTestId = testId;
    this.qIdx = 0;
    this.answers = (existingMon && existingMon.draftAnswers) ? { ...existingMon.draftAnswers } : {};
    this.marked = {};
    this.visited = {};
    this.mobilePaletteOpen = false;
    this.tabSwitches = Number(existingMon?.tabSwitches || 0);
    this.examStartedAt = startedAt;
    this._lastKnownDurationMin = durationMin;
    this.secondsLeft = remainingSec;
    this.isPausedByTeacher = t.status === "Paused";
    this.submitting = false;

    // Group questions cleanly by section so SSC section tabs align cleanly in order
    const naturalOrder = this._buildSectionOrder(qs, t, testId, sid);
    this.questionOrder = naturalOrder;
    if (this.questionOrder.length > 0) {
      this.visited[this.questionOrder[0]] = true;
    }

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
    this.bindKeyboardShortcuts();

    clearInterval(this.timerInterval);
    this.timerInterval = setInterval(() => {
      if (this.isPausedByTeacher || this.submitting) return;
      const curT = (StudentApp.data.mcqTests || {})[this.activeTestId];
      if (!curT) return;
      const liveDurMs = Number(curT.durationMin || this._lastKnownDurationMin || 60) * 60000 + Number(curT.pausedTotalMs || 0);
      const durEnd = this.examStartedAt + liveDurMs;
      const schEnd = this.parseMs(curT.endAt);
      const effEnd = schEnd ? Math.min(durEnd, schEnd) : durEnd;
      const nowMs = Date.now();
      this.secondsLeft = Math.max(0, Math.floor((effEnd - nowMs) / 1000));

      const el = document.getElementById("cbtTimerClock");
      if (el) el.textContent = this.formatHMS(this.secondsLeft);
      const clkWrap = document.getElementById("sscClockWrap");
      if (clkWrap) clkWrap.classList.toggle("urgent", this.secondsLeft <= 300);

      if (this.secondsLeft <= 0) {
        const reason = (schEnd && nowMs >= schEnd)
          ? "Auto-Submitted (Scheduled End Time)"
          : "Auto-Submitted (Time Up)";
        this.submitExam(reason);
      }
    }, 1000);

    if (window.YouNexLoader) window.YouNexLoader.endTask("Exam Ready");
    StudentApp.renderAll();
  },

  _buildSectionOrder(qs, t, testId, sid) {
    // Group indices by section preserving first-seen section order; shuffle within section only if strict
    const sectionOrder = [];
    const bySec = {};
    qs.forEach((q, idx) => {
      const sec = String(q.section || "General").trim() || "General";
      if (!bySec[sec]) {
        bySec[sec] = [];
        sectionOrder.push(sec);
      }
      bySec[sec].push(idx);
    });
    const out = [];
    sectionOrder.forEach(sec => {
      const list = t.antiCheat === "strict"
        ? window.YouNexDB.seededShuffle(bySec[sec], `${testId}:${sid}:${sec}`)
        : bySec[sec];
      list.forEach(i => out.push(i));
    });
    return out;
  },

  /* Real-time sync when Admin/Teacher Pauses, Resumes, Ends, or Extends Exam */
  onLiveTestUpdate(mcqTests) {
    if (!this.activeTestId || this.submitting) return;
    const t = (mcqTests || {})[this.activeTestId];
    if (!t) return;

    const newDur = Number(t.durationMin || 60);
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
      StudentApp.toast("Exam END kar diya gaya — Auto-Submitting...");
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
          StudentApp.toast(`Warning: Tab Switch #${this.tabSwitches}${isStrict ? ` / ${maxSwitches} (Auto-submit limit)` : ""} logged!`);
        }
      }
    };
    document.addEventListener("visibilitychange", this._visHandler);
  },

  /* --- SSC QUESTION NAVIGATION & 5-STATE ACTIONS --- */
  goToQuestion(displayPos) {
    if (displayPos < 0 || displayPos >= this.questionOrder.length) return;
    this.qIdx = displayPos;
    const oIdx = this.questionOrder[displayPos];
    if (oIdx !== undefined) this.visited[oIdx] = true;
    this.mobilePaletteOpen = false;
    StudentApp.renderAll();
  },

  selectAnswer(origIdx, val) {
    if (this.isPausedByTeacher) return;
    this.visited[origIdx] = true;
    this.answers[origIdx] = val;
    if (this.activeTestId) {
      StudentApp.db.ref(
        `${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/examMonitoring/${this.activeTestId}/${StudentApp.session.studentId}/draftAnswers/${origIdx}`
      ).set(val);
    }
    StudentApp.renderAll();
  },

  /* Non-destructive handler for subjective <textarea> so typing never loses focus or spams Firebase */
  updateSubjectiveAnswer(origIdx, val) {
    if (this.isPausedByTeacher) return;
    this.visited[origIdx] = true;
    this.answers[origIdx] = val;

    const st = this.getQuestionState(origIdx);
    const stateTextMap = {
      ans: "Answered",
      ansrev: "Answered & Marked",
      rev: "Marked for Review",
      notans: "Not Answered",
      notvis: "Viewing"
    };
    const stLbl = document.getElementById("sscCurStateLbl");
    if (stLbl) {
      stLbl.className = `ssc-q-state-lbl st-${st}`;
      stLbl.textContent = stateTextMap[st] || "Viewing";
    }
    const clrBtn = document.getElementById("sscClearRespBtn");
    if (clrBtn) clrBtn.disabled = !String(val || "").trim();

    if (this._draftSaveTimer) clearTimeout(this._draftSaveTimer);
    this._draftSaveTimer = setTimeout(() => {
      if (this.activeTestId) {
        StudentApp.db.ref(
          `${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/examMonitoring/${this.activeTestId}/${StudentApp.session.studentId}/draftAnswers/${origIdx}`
        ).set(val);
      }
    }, 450);
  },

  async removeWrongBookItem(wrongKey) {
    if (!wrongKey || !StudentApp.session?.studentId) return;
    await StudentApp.db.ref(
      `${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/wrongQuestions/${StudentApp.session.studentId}/${wrongKey}`
    ).remove();
    StudentApp.toast("Marked as revised & removed from Wrong Book!");
  },

  clearResponse(origIdx) {
    if (this.isPausedByTeacher) return;
    delete this.answers[origIdx];
    this.marked[origIdx] = false;
    this.visited[origIdx] = true;
    if (this.activeTestId) {
      StudentApp.db.ref(
        `${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/examMonitoring/${this.activeTestId}/${StudentApp.session.studentId}/draftAnswers/${origIdx}`
      ).remove();
    }
    StudentApp.renderAll();
  },

  saveAndNext(origIdx) {
    if (this.isPausedByTeacher) return;
    this.visited[origIdx] = true;
    // SSC rule: "Save & Next" confirms answer and clears Review flag
    this.marked[origIdx] = false;
    if (this.qIdx < this.questionOrder.length - 1) {
      this.goToQuestion(this.qIdx + 1);
    } else {
      StudentApp.renderAll();
    }
  },

  markForReviewAndNext(origIdx) {
    if (this.isPausedByTeacher) return;
    this.visited[origIdx] = true;
    this.marked[origIdx] = true;
    if (this.qIdx < this.questionOrder.length - 1) {
      this.goToQuestion(this.qIdx + 1);
    } else {
      StudentApp.renderAll();
    }
  },

  getQuestionState(origIdx) {
    const hasAns = String(this.answers[origIdx] ?? "").trim() !== "";
    const isMk = Boolean(this.marked[origIdx]);
    const isVis = Boolean(this.visited[origIdx]);
    if (hasAns && isMk) return "ansrev";
    if (isMk) return "rev";
    if (hasAns) return "ans";
    if (isVis) return "notans";
    return "notvis";
  },

  computeSectionStats(qs) {
    const order = this.questionOrder.length === qs.length ? this.questionOrder : qs.map((_, i) => i);
    const secList = [];
    const map = {};
    order.forEach((oIdx, displayPos) => {
      const q = qs[oIdx] || {};
      const sec = String(q.section || "General").trim() || "General";
      if (!map[sec]) {
        map[sec] = {
          name: sec,
          firstDisplayPos: displayPos,
          items: [],
          total: 0,
          ans: 0,
          notans: 0,
          notvis: 0,
          rev: 0,
          ansrev: 0
        };
        secList.push(map[sec]);
      }
      const st = this.getQuestionState(oIdx);
      map[sec].items.push({ oIdx, displayPos, state: st });
      map[sec].total++;
      map[sec][st]++;
    });
    return secList;
  },

  openInstructionsModal() {
    const t = (StudentApp.data.mcqTests || {})[this.activeTestId || this.lobbyTestId];
    if (!t) return;
    StudentApp.modal("SSC CBT Exam Instructions", `
      <div style="font-size:13px;line-height:1.65;color:var(--text);">
        <p style="margin-bottom:10px;"><b>${StudentApp.esc(t.title)}</b> — Duration: <b>${t.durationMin || 60} min</b> · Negative Marking: <b>-${t.negativeMark || 0}</b></p>
        <div class="ssc-legend" style="border:1px solid var(--border);border-radius:8px;margin-bottom:12px;">
          <div class="ssc-leg-item"><span class="ssc-leg-chip ssc-st-ans">1</span> Answered</div>
          <div class="ssc-leg-item"><span class="ssc-leg-chip ssc-st-notans">2</span> Not Answered</div>
          <div class="ssc-leg-item"><span class="ssc-leg-chip ssc-st-notvis">3</span> Not Visited</div>
          <div class="ssc-leg-item"><span class="ssc-leg-chip ssc-st-rev">4</span> Marked for Review</div>
          <div class="ssc-leg-item full"><span class="ssc-leg-chip ssc-st-ansrev">5</span> Answered &amp; Marked for Review (Considered for evaluation)</div>
        </div>
        <ul class="ssc-inst-list">
          <li><b>Save &amp; Next</b> button se aapka answer save hota hai aur agla prashn khulta hai.</li>
          <li><b>Mark for Review &amp; Next</b> se prashn review ke liye mark hota hai. Agar option select hai to woh evaluation me count hoga.</li>
          <li><b>Schedule End Time</b> par exam automatically submit ho jayega.</li>
          <li>Submit ke turant baad Result nahi dikhega — Admin dwara Result Publish hone par Results tab me Score aur Answer Key dikhegi.</li>
        </ul>
      </div>
    `, "540px");
  },

  /* Authentic SSC Section-Wise Summary Modal before Final Submit */
  confirmSubmitExam() {
    const t = (StudentApp.data.mcqTests || {})[this.activeTestId];
    if (!t) return;
    const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
    const secs = this.computeSectionStats(qs);

    StudentApp.modal("Exam Summary — Confirm Final Submission", `
      <div style="font-size:13px;color:var(--text);margin-bottom:12px;">
        Submit karne se pehle apne section-wise attempts check karein. Submit ke baad answers change nahi kiye ja sakenge.
      </div>
      <div class="table-wrap" style="margin-bottom:14px;"><table>
        <thead><tr><th>Section</th><th>Total</th><th>Answered</th><th>Not Ans</th><th>Review</th><th>Not Visited</th></tr></thead>
        <tbody>${secs.map(s => `<tr>
          <td><b>${StudentApp.esc(s.name)}</b></td>
          <td>${s.total}</td>
          <td style="color:var(--success);font-weight:700;">${s.ans + s.ansrev}</td>
          <td style="color:var(--danger);font-weight:700;">${s.notans}</td>
          <td style="color:var(--purple);font-weight:700;">${s.rev + s.ansrev}</td>
          <td style="color:var(--muted);">${s.notvis}</td>
        </tr>`).join("")}</tbody>
      </table></div>
      <div style="font-size:12px;color:var(--muted);background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:8px 10px;margin-bottom:14px;">
        Note: Result submit ke turant baad nahi dikhega. Coaching Admin dwara Result Publish hone par aap apna Score aur Answer Key dekh sakenge.
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-outline" onclick="StudentApp.closeModal()">No, Return to Exam</button>
        <button class="btn btn-danger" onclick="StudentApp.closeModal();StuExamMod.submitExam('Student Submitted')">Yes, Submit Exam</button>
      </div>
    `, "580px");
  },

  /* --- 3. SECURE GRADING & POST-SUBMIT (RESULT HIDDEN UNTIL PUBLISHED) --- */
  async submitExam(submitReason = "Student Submitted") {
    if (this.submitting) return;
    const testId = this.activeTestId;
    const t = (StudentApp.data.mcqTests || {})[testId];
    if (!t) return;
    this.submitting = true;
    if (window.YouNexLoader) window.YouNexLoader.startTask("Submitting Your CBT Exam...", { initialPct: 22 });

    clearInterval(this.timerInterval);
    this.timerInterval = null;
    this.unbindKeyboardShortcuts();
    if (this._visHandler) document.removeEventListener("visibilitychange", this._visHandler);
    if (document.fullscreenElement && document.exitFullscreen) {
      try { document.exitFullscreen().catch(() => {}); } catch (_) {}
    }

    const tid = StudentApp.session.tenantId;
    const sid = StudentApp.session.studentId;
    const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
    const neg = Number(t.negativeMark || 0);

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
      const m = Number(q.marks || t.defaultMarks || 1);
      totalMarks += m;
      const given = String(this.answers[idx] ?? "").trim();
      const qType = q.type || "mcq";

      if (qType === "short" || qType === "long") {
        hasSubjective = true;
        subjectiveAnswers[idx] = given;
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
          examId: testId,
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
    const attemptedCount = Object.values(this.answers).filter(v => String(v ?? "").trim() !== "").length;
    const markedCount = Object.values(this.marked).filter(Boolean).length;
    const submittedAt = StudentApp.nowStamp();

    const attempt = {
      studentId: sid,
      studentName: StudentApp.me.name,
      score: objectiveScore,
      objectiveScore,
      totalMarks,
      correct,
      wrong,
      skipped,
      attemptedCount,
      markedCount,
      totalQuestions: qs.length,
      hasSubjective,
      subjectiveAnswers,
      evaluationStatus: evalStatus,
      answers: this.answers,
      tabSwitches: this.tabSwitches,
      submitReason,
      submittedAt
    };

    const tasks = [
      StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${tid}/examAttempts/${testId}/${sid}`).set(attempt),
      StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${tid}/results/${testId}/${sid}`).set(objectiveScore),
      StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${tid}/examMonitoring/${testId}/${sid}`).update({
        status: "Submitted",
        lastSeen: submittedAt
      })
    ];

    wrongBook.forEach(w => {
      tasks.push(StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${tid}/wrongQuestions/${sid}/${w.id}`).set(w));
    });

    if (window.YouNexLoader) window.YouNexLoader.updateTask(76, "Recording Submission...");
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

    // Show clean Submission Receipt (NEVER reveals score immediately if resultPublished !== true!)
    this.receiptState = {
      testId,
      title: t.title,
      totalQuestions: qs.length,
      attempted: attemptedCount,
      unattempted: Math.max(0, qs.length - attemptedCount),
      marked: markedCount,
      submitReason,
      submittedAt,
      resultPublished: t.resultPublished === true
    };
    StudentApp.toast("Exam Submitted Successfully! Result publish hone par Results section me dikhega.");
    StudentApp.renderAll();
  },

  openSubmissionReceipt(testId) {
    const t = (StudentApp.data.mcqTests || {})[testId];
    const att = ((StudentApp.data.examAttempts || {})[testId] || {})[StudentApp.session.studentId];
    if (!t || !att) return;
    const totalQ = att.totalQuestions || t._questionCount || (Array.isArray(t.questions) ? t.questions.length : 0);
    const attempted = att.attemptedCount !== undefined
      ? att.attemptedCount
      : Object.values(att.answers || {}).filter(v => String(v ?? "").trim() !== "").length;
    this.receiptState = {
      testId,
      title: t.title,
      totalQuestions: totalQ,
      attempted,
      unattempted: Math.max(0, totalQ - attempted),
      marked: att.markedCount || 0,
      submitReason: att.submitReason || "Submitted",
      submittedAt: att.submittedAt || "—",
      resultPublished: t.resultPublished === true
    };
    StudentApp.renderAll();
  },

  closeReceipt(goToResults = false) {
    this.receiptState = null;
    if (goToResults) StudentApp.switchTab("results");
    else StudentApp.renderAll();
  },

  /* --- 4. POST-EXAM SOLUTION & ANSWER KEY REVIEW (ONLY AFTER RESULT PUBLISHED) --- */
  async openCbtSolutionReview(testId) {
    const t = (StudentApp.data.mcqTests || {})[testId];
    const att = ((StudentApp.data.examAttempts || {})[testId] || {})[StudentApp.session.studentId];
    if (!t || !att) return StudentApp.toast("Submission record not found.");
    if (t.resultPublished !== true) {
      return StudentApp.toast("Result abhi Publish nahi hua hai. Admin dwara Publish hone ke baad Answer Key khulegi.");
    }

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
        <span class="badge b-blue">Score: ${att.score} / ${att.totalMarks || "—"}</span>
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

          const cardCls = isSubj ? "sol-card is-subj" : !given ? "sol-card" : isRight ? "sol-card is-right" : "sol-card is-wrong";
          return `
            <div class="${cardCls}">
              <div class="sol-meta">${StudentApp.esc(q.section || "General")}</div>
              <div class="sol-q">Q${idx + 1}. ${StudentApp.esc(q.q)}</div>
              ${!isSubj && q.A ? `<div class="sol-opts">(A) ${StudentApp.esc(q.A)} &nbsp;|&nbsp; (B) ${StudentApp.esc(q.B || "")} ${q.C ? `&nbsp;|&nbsp; (C) ${StudentApp.esc(q.C)}` : ""} ${q.D ? `&nbsp;|&nbsp; (D) ${StudentApp.esc(q.D)}` : ""}</div>` : ""}
              <div>
                Your Answer: <b>${StudentApp.esc(given || "Not Attempted")}</b> &nbsp;|&nbsp;
                ${isSubj
                  ? `Teacher Marks: <b>${att.subjectiveGrades && att.subjectiveGrades[idx] !== undefined ? `${att.subjectiveGrades[idx]} / ${q.marks || 1}` : "Pending Check"}</b>`
                  : `Correct Answer: <b style="color:var(--success);">${StudentApp.esc(correctAns)}</b>`}
              </div>
              ${exp ? `<div class="sol-exp"><b>Solution:</b> ${StudentApp.esc(exp)}</div>` : ""}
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
    const rulesApi = window.YouNexOmrRules;
    const ev = (rulesApi && qNums.length)
      ? rulesApi.evaluateOmrAttempt({
          keyMap, answers: stuAns,
          questionRules: ex.questionRules || {},
          markPerQ: Number(ex.marksPerQ) || 1,
          negativeMark: Number(ex.negativeMark) || 0,
          attemptLimit: Number(ex.attemptLimit) || 0,
          doubleBubblePolicy: ex.doubleBubblePolicy || "zero"
        })
      : null;
    const statusMap = {};
    if (ev) ev.details.forEach(d => { statusMap[d.qKey] = d.status; });

    StudentApp.modal(`OMR Key & Solutions — ${ex.name} (SET-${setCode})`, `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
        <span class="badge b-blue">SET-${StudentApp.esc(setCode)}</span>
        <span class="badge b-green">${ev ? ev.correct : (att?.correct ?? 0)} Right</span>
        <span class="badge b-red">${ev ? ev.wrong : (att?.wrong ?? 0)} Wrong</span>
        <span class="badge b-gray">${ev ? ev.blank : (att?.unattempted ?? 0)} Blank</span>
        ${ev?.multiCount ? `<span class="badge b-amber">${ev.multiCount} Double (0M)</span>` : ""}
        ${ev?.bonusCount ? `<span class="badge b-blue">${ev.bonusCount} Bonus</span>` : ""}
        ${ev?.droppedCount ? `<span class="badge b-gray">${ev.droppedCount} Dropped</span>` : ""}
        ${ev?.ignoredAfterLimit ? `<span class="badge b-gray">${ev.ignoredAfterLimit} After Limit</span>` : ""}
      </div>
      ${rulesApi && qNums.length ? `<div style="margin-bottom:10px;">
        <button type="button" class="btn btn-primary btn-sm" onclick="StuExamMod.openCheckedOmrCopy('${StudentApp.esc(examId)}')">View Verified Checked OMR Copy</button>
      </div>` : ""}
      <div style="max-height:400px;overflow-y:auto;">
        ${qNums.length ? qNums.map((qNum, i) => {
          const given = stuAns[qNum] || "";
          const key = keyMap[qNum] || "";
          const qObj = setQs[i] || null;
          const st = statusMap[qNum] || (!given ? "blank" : (given === key ? "correct" : "wrong"));
          const cardCls = st === "correct" || st === "bonus" ? "sol-card is-right" : (st === "wrong" || st === "multi_wrong" ? "sol-card is-wrong" : "sol-card");
          const badgeLabel = st === "bonus" ? " · ★ Bonus Grace" : (st === "dropped" ? " · Dropped" : (st === "multi_zero" ? " · Double-Bubble (0M)" : (st === "ignored" ? " · Ignored (After First-" + Number(ex.attemptLimit || 0) + ")" : "")));
          return `
            <div class="${cardCls}">
              <div class="sol-q">Q.${qNum}${qObj?.q ? ` — ${StudentApp.esc(qObj.q)}` : ""}<span style="font-size:11px;color:var(--muted);">${StudentApp.esc(badgeLabel)}</span></div>
              <div style="margin-top:3px;">
                Your Bubble: <b>${StudentApp.esc(given === "MULTI" ? "Double-Bubble" : (given || "Blank"))}</b> &nbsp;|&nbsp;
                Official Key: <b style="color:var(--success);">${StudentApp.esc(key)}</b>
              </div>
              ${qObj?.exp ? `<div class="sol-exp"><b>Solution:</b> ${StudentApp.esc(qObj.exp)}</div>` : ""}
            </div>
          `;
        }).join("") : '<div style="color:var(--muted);font-size:13px;">Is OMR exam ke liye detailed answer key upload nahi hui hai.</div>'}
      </div>
    `, "640px");
  },

  openCheckedOmrCopy(examId) {
    const ex = (StudentApp.data.fullExams || {})[examId];
    const att = ((StudentApp.data.examAttempts || {})[examId] || {})[StudentApp.session.studentId];
    if (!ex || !ex.resultPublished) return StudentApp.toast("Result abhi published nahi hai.");
    if (!att) return StudentApp.toast("Is exam ki checked OMR copy available nahi hai.");
    if (!window.YouNexOmrRules) return StudentApp.toast("OMR copy module load nahi hua.");
    const setCode = att.set || "A";
    const keyMap = ((ex.answerKeys || {})[setCode]) || ((ex.answerKeys || {}).A) || {};
    if (!Object.keys(keyMap).length) return StudentApp.toast("Is exam ki answer key abhi upload nahi hui hai.");
    const ev = window.YouNexOmrRules.evaluateOmrAttempt({
      keyMap, answers: att.answers || {},
      questionRules: ex.questionRules || {},
      markPerQ: Number(ex.marksPerQ) || 1,
      negativeMark: Number(ex.negativeMark) || 0,
      attemptLimit: Number(ex.attemptLimit) || 0,
      doubleBubblePolicy: ex.doubleBubblePolicy || "zero"
    });
    const svg = window.YouNexOmrRules.buildCheckedCopySvg({
      examName: ex.name,
      studentName: StudentApp.me?.name || "Student",
      rollNo: StudentApp.me?.admNo || "",
      set: setCode,
      score: ev.finalScore,
      maxMarks: ev.omrMaxMarks,
      details: ev.details
    });
    StudentApp.modal(`Verified Checked OMR Copy — ${ex.name}`, `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;font-size:11px;">
        <span class="badge b-green">${ev.correct} Right</span>
        <span class="badge b-red">${ev.wrong} Wrong</span>
        ${ev.multiCount ? `<span class="badge b-amber">${ev.multiCount} Double (0M)</span>` : ""}
        ${ev.bonusCount ? `<span class="badge b-blue">${ev.bonusCount} Bonus</span>` : ""}
        ${ev.ignoredAfterLimit ? `<span class="badge b-gray">${ev.ignoredAfterLimit} After Limit</span>` : ""}
      </div>
      <div style="overflow-x:auto;-webkit-overflow-scrolling:touch;padding:2px;">${svg}</div>
      <div style="font-size:11px;color:var(--muted);margin-top:8px;text-align:center;">Green ✓ = Sahi · Red ✕ = Galat · Blue ○ = Sahi Answer · Amber 2× = Double-Bubble (0M)</div>
    `, "740px");
  },

  /* --- 5. VERIFIED A4 MARKSHEET --- */
  printMyMarksheet(examId, examTitle, marks, totalMarks, rank) {
    const m = StudentApp.tenantMeta;
    const s = StudentApp.me;
    const pct = totalMarks ? Math.round((marks / totalMarks) * 100) : 0;
    const grade = pct >= 85 ? "A+ (Distinction)" : pct >= 70 ? "A (First Div)" : pct >= 50 ? "B (Second Div)" : pct >= 33 ? "C (Pass)" : "Needs Effort";

    StudentApp.printA4(`
      <div style="border:2px solid #0f172a;padding:24px;font-family:Inter,'Noto Sans Devanagari',sans-serif;">
        <div style="text-align:center;border-bottom:2px solid #1a56db;padding-bottom:10px;margin-bottom:16px;">
          <h1 style="margin:0;font-size:21px;text-transform:uppercase;">${StudentApp.esc(m.name)}</h1>
          <div style="font-size:12px;color:#475569;">${StudentApp.esc(m.city || "")}</div>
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
            <td style="border:1px solid #cbd5e1;padding:10px;text-align:center;color:#1a56db;"><b>#${rank || "-"}</b></td>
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
  },

  /* Keep upcoming countdown badges alive on the Exams list screen */
  ensureListTicker(hasUpcoming) {
    clearInterval(this.listTicker);
    this.listTicker = null;
    if (!hasUpcoming || this.activeTestId || this.lobbyTestId) return;
    this.listTicker = setInterval(() => {
      const nodes = document.querySelectorAll("[data-upcoming-start]");
      if (!nodes.length) {
        clearInterval(this.listTicker);
        this.listTicker = null;
        return;
      }
      let crossed = false;
      nodes.forEach(node => {
        const startMs = Number(node.getAttribute("data-upcoming-start") || 0);
        const diff = Math.max(0, Math.ceil((startMs - Date.now()) / 1000));
        node.textContent = `Starts in ${this.formatHMS(diff)}`;
        if (diff <= 0) crossed = true;
      });
      if (crossed) {
        clearInterval(this.listTicker);
        this.listTicker = null;
        StudentApp.renderAll();
      }
    }, 1000);
  }
};

/* =========================================================================
   REGISTER TAB 5: EXAMS & AUTHENTIC SSC CBT INTERFACE
   ========================================================================= */
StudentApp.registerModule({
  id: "exams",
  title: "Exams & SSC CBT",
  titleHi: "परीक्षा एवं SSC CBT टेस्ट",
  shortTitle: "Exams",
  shortHi: "परीक्षा",
  icon: "quiz",
  order: 5,
  render(el, app) {
    /* ----- VIEW A: POST-SUBMIT OFFICIAL RECEIPT (RESULT HIDDEN UNTIL ADMIN PUBLISHES) ----- */
    if (StuExamMod.receiptState) {
      const r = StuExamMod.receiptState;
      const liveTest = (app.data.mcqTests || {})[r.testId];
      const isPub = liveTest ? liveTest.resultPublished === true : r.resultPublished;
      el.innerHTML = `
        <div class="ssc-overlay">
          <header class="ssc-topbar">
            <div class="ssc-brand-block">
              <div class="ssc-brand-mark"><span class="material-icons-round">verified</span></div>
              <div style="min-width:0;">
                <div class="ssc-brand-title">${app.esc(app.tenantMeta.name || "You Nex")}</div>
                <div class="ssc-brand-sub">SSC CBT Examination Submission Receipt</div>
              </div>
            </div>
            <div class="ssc-top-right">
              <button type="button" class="ssc-top-btn" onclick="StuExamMod.closeReceipt(false)">
                <span class="material-icons-round">arrow_back</span> Back to Exams
              </button>
            </div>
          </header>
          <div class="ssc-lobby-wrap">
            <div class="ssc-lobby-card" style="max-width:660px;">
              <div class="ssc-countdown-banner is-success">
                <div style="width:52px;height:52px;border-radius:14px;background:rgba(255,255,255,0.14);border:1px solid rgba(255,255,255,0.25);display:inline-flex;align-items:center;justify-content:center;margin-bottom:12px;">
                  <span class="material-icons-round" style="font-size:30px;color:#a7f3d0;">task_alt</span>
                </div>
                <div class="ssc-cd-label">Submission Confirmed</div>
                <div class="ssc-cd-title" style="margin-bottom:4px;">Examination Submitted Successfully</div>
                <div class="ssc-cd-note">${app.esc(r.title)} · ${app.esc(r.submitReason)}</div>
              </div>

              <div class="ssc-meta-strip">
                <div class="ssc-meta-cell"><div class="ssc-meta-k">Total Qs</div><div class="ssc-meta-v">${r.totalQuestions}</div></div>
                <div class="ssc-meta-cell"><div class="ssc-meta-k">Answered</div><div class="ssc-meta-v" style="color:#059669;">${r.attempted}</div></div>
                <div class="ssc-meta-cell"><div class="ssc-meta-k">Not Answered</div><div class="ssc-meta-v" style="color:#dc2626;">${r.unattempted}</div></div>
                <div class="ssc-meta-cell"><div class="ssc-meta-k">Marked Review</div><div class="ssc-meta-v" style="color:#7c3aed;">${r.marked}</div></div>
              </div>

              <div class="ssc-lobby-body">
                <div style="font-size:13px;color:#334155;line-height:1.75;padding-bottom:16px;border-bottom:1px solid #e2e8f0;">
                  <div><span style="color:#64748b;">Candidate:</span> <b>${app.esc(app.me.name)}</b> <span style="color:#64748b;">· Roll ${app.esc(app.me.admNo)}</span></div>
                  <div><span style="color:#64748b;">Recorded Timestamp:</span> <b style="font-family:'JetBrains Mono',monospace;font-size:12.5px;">${app.esc(r.submittedAt)}</b></div>
                </div>

                <div style="margin-top:16px;padding:13px 15px;border-radius:10px;border:1px solid ${isPub ? "#bbf7d0" : "#fde68a"};background:${isPub ? "#f0fdf4" : "#fffbeb"};color:${isPub ? "#166534" : "#92400e"};font-size:13px;line-height:1.6;font-weight:600;">
                  ${isPub
                    ? "Result publish ho chuka hai! Aap Results section me apna Score, Rank aur Answer Key dekh sakte hain."
                    : "Aapke answers surakshit record ho gaye hain. Coaching Admin dwara Result publish karne ke baad aap 'Results' tab me apna Score, Rank aur Answer Key dekh sakenge."}
                </div>

                <div class="ssc-lobby-foot">
                  <button type="button" class="ssc-btn ssc-btn-outline" onclick="StuExamMod.closeReceipt(false)">Back to Exams</button>
                  ${isPub ? `<button type="button" class="ssc-btn ssc-btn-save" onclick="StuExamMod.closeReceipt(true)">View Published Result <span class="material-icons-round">arrow_forward</span></button>` : ""}
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
      return;
    }

    /* ----- VIEW B: PRE-EXAM SSC WAITING ROOM & BRIEFING CONSOLE ----- */
    if (StuExamMod.lobbyTestId) {
      const t = (app.data.mcqTests || {})[StuExamMod.lobbyTestId];
      if (!t) { StuExamMod.closeLobby(); return; }
      const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
      const totalMarks = qs.reduce((s, q) => s + Number(q.marks || t.defaultMarks || 1), 0);
      const sections = [...new Set(qs.map(q => String(q.section || "General").trim() || "General"))];
      const info = StuExamMod.getExamPhase(t);
      const isUpcoming = info.phase === "upcoming";
      const cdSec = isUpcoming ? Math.max(0, Math.ceil((info.startMs - Date.now()) / 1000)) : 0;

      el.innerHTML = `
        <div class="ssc-overlay">
          <header class="ssc-topbar">
            <div class="ssc-brand-block">
              <div class="ssc-brand-mark"><span class="material-icons-round">assignment</span></div>
              <div style="min-width:0;">
                <div class="ssc-brand-title">${app.esc(t.title)}</div>
                <div class="ssc-brand-sub">${app.esc(app.tenantMeta.name || "Coaching Institute")} · ${app.esc(app.me.name)} (Roll ${app.esc(app.me.admNo)})</div>
              </div>
            </div>
            <div class="ssc-top-right">
              <button type="button" class="ssc-top-btn" onclick="StuExamMod.closeLobby()">
                <span class="material-icons-round">arrow_back</span> Back
              </button>
            </div>
          </header>

          <div class="ssc-lobby-wrap">
            <div class="ssc-lobby-card">
              <div class="ssc-countdown-banner">
                ${isUpcoming ? `
                  <div class="ssc-cd-label">Scheduled SSC CBT Examination · Starts In</div>
                  <div class="ssc-cd-title">${app.esc(t.title)}</div>
                  <div class="ssc-cd-digits" id="sscLobbyCountdown">${StuExamMod.formatHMS(cdSec)}</div>
                  <div class="ssc-cd-note">Countdown 00:00:00 hote hi examination console apne aap open ho jayega. Kripya is screen par bane rahein.</div>
                ` : `
                  <div class="ssc-cd-label">Examination Window Active</div>
                  <div class="ssc-cd-title">${app.esc(t.title)}</div>
                  <div class="ssc-cd-note">${t.endAt ? `Auto-Submit Schedule End Time: ${app.esc(StuExamMod.formatSchedTime(t.endAt))}` : `Total Allowed Time: ${t.durationMin || 60} Minutes`}</div>
                `}
              </div>

              <div class="ssc-meta-strip">
                <div class="ssc-meta-cell"><div class="ssc-meta-k">Total Questions</div><div class="ssc-meta-v">${qs.length}</div></div>
                <div class="ssc-meta-cell"><div class="ssc-meta-k">Maximum Marks</div><div class="ssc-meta-v">${totalMarks}</div></div>
                <div class="ssc-meta-cell"><div class="ssc-meta-k">Duration</div><div class="ssc-meta-v">${t.durationMin || 60} min</div></div>
                <div class="ssc-meta-cell"><div class="ssc-meta-k">Negative Mark</div><div class="ssc-meta-v" style="color:${Number(t.negativeMark || 0) > 0 ? "#dc2626" : "#0f172a"};">-${t.negativeMark || 0}</div></div>
              </div>

              <div class="ssc-lobby-body">
                <div class="ssc-brief-grid">
                  <div>
                    <div class="ssc-brief-h">Examination Schedule &amp; Instructions</div>
                    <div style="font-size:12.8px;color:#475569;line-height:1.65;margin-bottom:14px;padding-bottom:12px;border-bottom:1px solid #e2e8f0;">
                      <div><b>Window:</b> ${app.esc(StuExamMod.formatSchedTime(t.startAt))} — ${app.esc(StuExamMod.formatSchedTime(t.endAt))}</div>
                      ${sections.length ? `<div style="margin-top:4px;"><b>Sections (${sections.length}):</b> ${sections.map(s => app.esc(s)).join(" · ")}</div>` : ""}
                      <div style="margin-top:4px;"><b>Candidate:</b> ${app.esc(app.me.name)} · Roll ${app.esc(app.me.admNo)} · ${app.esc(app.me.batch || "")}</div>
                    </div>
                    <ul class="ssc-inst-list">
                      <li>Har question ko save karne ke liye <b>Save &amp; Next</b> button dabayein.</li>
                      <li>Keyboard shortcuts: <b>1–4</b> (Option), <b>← / →</b> (Navigate), <b>M</b> (Mark Review).</li>
                      <li>Schedule End Time ya duration poora hone par exam automatically submit ho jayega.</li>
                      <li>Submit ke turant baad Result nahi dikhega — Admin dwara publish hone par Results tab me dikhega.</li>
                    </ul>
                  </div>

                  <div>
                    <div class="ssc-brief-h">Question Palette Status Guide</div>
                    <div class="ssc-legend" style="border:1px solid #e2e8f0;border-radius:10px;padding:14px;">
                      <div class="ssc-leg-item"><span class="ssc-leg-chip ssc-st-ans">1</span> Answered</div>
                      <div class="ssc-leg-item"><span class="ssc-leg-chip ssc-st-notans">2</span> Not Answered</div>
                      <div class="ssc-leg-item"><span class="ssc-leg-chip ssc-st-notvis">3</span> Not Visited</div>
                      <div class="ssc-leg-item"><span class="ssc-leg-chip ssc-st-rev">4</span> Marked Review</div>
                      <div class="ssc-leg-item full"><span class="ssc-leg-chip ssc-st-ansrev">5</span> Answered &amp; Marked for Review (Evaluated)</div>
                    </div>
                  </div>
                </div>

                <div class="ssc-lobby-foot">
                  <button type="button" class="ssc-btn ssc-btn-outline" onclick="StuExamMod.closeLobby()">
                    <span class="material-icons-round">arrow_back</span> Back to Exams
                  </button>
                  ${isUpcoming ? `
                    <button type="button" class="ssc-btn ssc-btn-save" id="sscLobbyWaitBtn" disabled>Waiting for Scheduled Start (${StuExamMod.formatHMS(cdSec)})...</button>
                  ` : `
                    <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
                      <label class="ssc-agree-lbl">
                        <input type="checkbox" ${StuExamMod.instructionsAgreed ? "checked" : ""} onchange="StuExamMod.instructionsAgreed=this.checked;StudentApp.renderAll();" />
                        I have read all instructions
                      </label>
                      <button type="button" class="ssc-btn ssc-btn-save" ${StuExamMod.instructionsAgreed ? "" : "disabled"} onclick="StuExamMod.startExam('${t.id}')">
                        Begin Examination <span class="material-icons-round">arrow_forward</span>
                      </button>
                    </div>
                  `}
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
      return;
    }

    /* ----- VIEW C: EXECUTIVE FULL-SCREEN SSC / TCS iON CBT EXAM CONSOLE ----- */
    if (StuExamMod.activeTestId) {
      const t = (app.data.mcqTests || {})[StuExamMod.activeTestId];
      const qs = t ? (Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {})) : [];
      const order = StuExamMod.questionOrder.length === qs.length ? StuExamMod.questionOrder : qs.map((_, i) => i);
      const origIdx = order[StuExamMod.qIdx] ?? 0;
      const q = qs[origIdx];

      if (!t || !q) { StuExamMod.activeTestId = null; StuExamMod.unbindKeyboardShortcuts(); app.renderAll(); return; }

      StuExamMod.visited[origIdx] = true;
      const myAns = StuExamMod.answers[origIdx] || "";
      const curState = StuExamMod.getQuestionState(origIdx);
      const stateTextMap = {
        ans: "Answered",
        ansrev: "Answered & Marked",
        rev: "Marked for Review",
        notans: "Not Answered",
        notvis: "Viewing"
      };
      const curSecName = String(q.section || "General").trim() || "General";
      const sectionStats = StuExamMod.computeSectionStats(qs);
      const curSecObj = sectionStats.find(s => s.name === curSecName) || sectionStats[0];

      const totals = sectionStats.reduce((acc, s) => {
        acc.ans += s.ans;
        acc.notans += s.notans;
        acc.notvis += s.notvis;
        acc.rev += s.rev;
        acc.ansrev += s.ansrev;
        return acc;
      }, { ans: 0, notans: 0, notvis: 0, rev: 0, ansrev: 0 });

      const answeredTotal = totals.ans + totals.ansrev;
      const pctDone = qs.length ? Math.round((answeredTotal / qs.length) * 100) : 0;
      const initials = String(app.me.name || "S").trim().split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase();
      const safeQImg = q.img && /^https?:\/\//i.test(String(q.img).trim()) ? String(q.img).trim() : "";
      const qFontPx = (16.5 * StuExamMod.fontScale).toFixed(1);
      const optFontPx = (15 * StuExamMod.fontScale).toFixed(1);

      const isDarkCbt = StuExamMod.isCbtDark();
      const rawSecItems = curSecObj ? curSecObj.items : [];
      const filteredPalItems = rawSecItems.filter(item => {
        if (StuExamMod.paletteFilter === "unanswered") return item.state === "notans" || item.state === "notvis";
        if (StuExamMod.paletteFilter === "review") return item.state === "rev" || item.state === "ansrev";
        return true;
      });

      el.innerHTML = `
        <div class="ssc-overlay ${isDarkCbt ? "cbt-dark" : ""}" style="--cbt-q-size:${qFontPx}px;--cbt-opt-size:${optFontPx}px;">
          <!-- 1. EXECUTIVE TOP BAR -->
          <header class="ssc-topbar">
            <div class="ssc-brand-block">
              <div class="ssc-brand-mark"><span class="material-icons-round">quiz</span></div>
              <div style="min-width:0;">
                <div class="ssc-brand-title">${app.esc(t.title)}</div>
                <div class="ssc-brand-sub">${app.esc(app.tenantMeta.name || "Coaching Institute")}${t.endAt ? ` · Auto-Submit ${app.esc(StuExamMod.formatSchedTime(t.endAt))}` : ""}</div>
              </div>
            </div>
            <div class="ssc-top-right">
              <div class="ssc-clock ${StuExamMod.secondsLeft <= 300 ? "urgent" : ""}" id="sscClockWrap" title="Remaining Examination Time">
                <span class="material-icons-round">schedule</span>
                <span class="ssc-clock-lbl">Time Left</span>
                <span id="cbtTimerClock">${StuExamMod.formatHMS(StuExamMod.secondsLeft)}</span>
              </div>
              <div class="ssc-font-group ssc-hide-sm" role="group" aria-label="Adjust Reading Size">
                <button type="button" class="ssc-font-btn" title="Decrease Font Size" onclick="StuExamMod.adjustFont(-0.1)">A-</button>
                <button type="button" class="ssc-font-btn" title="Increase Font Size" onclick="StuExamMod.adjustFont(0.1)">A+</button>
              </div>
              <button type="button" class="ssc-top-btn ssc-hide-sm" title="Toggle Night / Eye-Care Mode" onclick="StuExamMod.toggleCbtDark()">
                <span class="material-icons-round">${isDarkCbt ? "light_mode" : "dark_mode"}</span>
              </button>
              <button type="button" class="ssc-top-btn ssc-hide-sm" title="Toggle Fullscreen" onclick="StuExamMod.toggleFullscreen()">
                <span class="material-icons-round">fullscreen</span>
              </button>
              <button type="button" class="ssc-top-btn ssc-hide-sm" onclick="StuExamMod.openInstructionsModal()">
                <span class="material-icons-round">info</span> Instructions
              </button>
              <button type="button" class="ssc-top-btn ssc-pal-toggle" onclick="StuExamMod.mobilePaletteOpen=!StuExamMod.mobilePaletteOpen;StudentApp.renderAll()">
                <span class="material-icons-round">grid_view</span> ${answeredTotal}/${qs.length}
              </button>
            </div>
          </header>

          <!-- SLEEK OVERALL ATTEMPT PROGRESS RAIL -->
          <div class="ssc-top-progress" aria-hidden="true">
            <div class="ssc-top-progress-fill" style="width:${pctDone}%;"></div>
          </div>

          <!-- MOBILE QUICK UTILITY STRIP (A-/A+, Night Mode, Info, Direct Submit) -->
          <div class="ssc-mob-utilbar">
            <div class="ssc-mob-util-left">
              <button type="button" class="ssc-mob-chip" onclick="StuExamMod.adjustFont(-0.1)" aria-label="Smaller Font">A-</button>
              <button type="button" class="ssc-mob-chip" onclick="StuExamMod.adjustFont(0.1)" aria-label="Larger Font">A+</button>
              <button type="button" class="ssc-mob-chip" onclick="StuExamMod.toggleCbtDark()" aria-label="Night Mode">
                <span class="material-icons-round">${isDarkCbt ? "light_mode" : "dark_mode"}</span>
              </button>
              <button type="button" class="ssc-mob-chip" onclick="StuExamMod.openInstructionsModal()">
                <span class="material-icons-round">info</span> Rules
              </button>
            </div>
            <button type="button" class="ssc-mob-chip is-submit" onclick="StuExamMod.confirmSubmitExam()">
              <span class="material-icons-round">send</span> Submit
            </button>
          </div>

          <!-- 2. SECTION TABS BAR -->
          <div class="ssc-secbar" role="tablist" aria-label="Exam Sections">
            ${sectionStats.map(sec => `
              <button type="button" role="tab" aria-selected="${sec.name === curSecName}" class="ssc-sec-tab ${sec.name === curSecName ? "active" : ""}" onclick="StuExamMod.goToQuestion(${sec.firstDisplayPos})">
                <span>${app.esc(sec.name)}</span>
                <span class="ssc-sec-cnt">${sec.ans + sec.ansrev}/${sec.total}</span>
              </button>
            `).join("")}
          </div>

          ${StuExamMod.isPausedByTeacher ? `
            <div class="ssc-pause-banner">
              <span class="material-icons-round" style="font-size:19px;">pause_circle</span>
              <span>Exam Paused by Invigilator — Kripya intezar karein. Resume hote hi timer aur sawal wapas khul jayenge.</span>
            </div>
          ` : ""}

          <!-- 3. SPLIT 2-COLUMN WORKSPACE (QUESTION STAGE + CANDIDATE PALETTE) -->
          <div class="ssc-workspace">
            <!-- LEFT QUESTION STAGE -->
            <div class="ssc-main-col" style="opacity:${StuExamMod.isPausedByTeacher ? "0.42" : "1"};pointer-events:${StuExamMod.isPausedByTeacher ? "none" : "auto"};">
              <div class="ssc-q-header">
                <div class="ssc-q-num">
                  <span>Question ${String(StuExamMod.qIdx + 1).padStart(2, "0")} <span class="ssc-q-of">of ${qs.length}</span></span>
                  <span style="color:#cbd5e1;">·</span>
                  <span id="sscCurStateLbl" class="ssc-q-state-lbl st-${curState}">${stateTextMap[curState] || "Viewing"}</span>
                </div>
                <div class="ssc-q-meta">
                  <span>${app.esc(curSecName)}</span>
                  <span style="color:#cbd5e1;">·</span>
                  <span><span class="pos">+${q.marks || t.defaultMarks || 1}</span> / <span class="neg">-${t.negativeMark || 0}</span></span>
                  ${t.antiCheat === "strict" ? `<span style="color:#cbd5e1;">·</span><span style="color:${StuExamMod.tabSwitches ? "#dc2626" : "#64748b"};">Warnings ${StuExamMod.tabSwitches}/${t.maxTabSwitches || 3}</span>` : ""}
                </div>
              </div>

              <div class="ssc-q-body">
                <div class="ssc-q-stage">
                  ${safeQImg ? `<img src="${app.esc(safeQImg)}" alt="Question illustration" class="ssc-q-img" referrerpolicy="no-referrer" />` : ""}
                  <div class="ssc-q-text">${app.esc(q.q)}</div>

                  ${q.type === "short" || q.type === "long" ? `
                    <textarea class="input" style="width:100%;font-size:var(--cbt-opt-size);line-height:1.6;padding:14px;" rows="${q.type === "long" ? 7 : 4}" placeholder="Apna answer yahan likhein..." oninput="StuExamMod.updateSubjectiveAnswer(${origIdx}, this.value)">${app.esc(myAns)}</textarea>
                  ` : q.type === "tf" ? `
                    <div class="ssc-opts-list" role="radiogroup" aria-label="Answer Options">
                      ${["True", "False"].map((opt, idx) => `
                        <button type="button" role="radio" aria-checked="${myAns === opt}" class="ssc-opt-row ${myAns === opt ? "selected" : ""}" onclick="StuExamMod.selectAnswer(${origIdx}, '${opt}')">
                          <span class="ssc-opt-radio">${idx === 0 ? "T" : "F"}</span>
                          <span class="ssc-opt-text">${opt}</span>
                          <span class="material-icons-round ssc-opt-check" aria-hidden="true">check_circle</span>
                        </button>
                      `).join("")}
                    </div>
                  ` : `
                    <div class="ssc-opts-list" role="radiogroup" aria-label="Answer Options">
                      ${["A", "B", "C", "D"].filter(k => q[k]).map(k => `
                        <button type="button" role="radio" aria-checked="${myAns === k}" class="ssc-opt-row ${myAns === k ? "selected" : ""}" onclick="StuExamMod.selectAnswer(${origIdx}, '${k}')">
                          <span class="ssc-opt-radio">${k}</span>
                          <span class="ssc-opt-text">${app.esc(q[k])}</span>
                          <span class="material-icons-round ssc-opt-check" aria-hidden="true">check_circle</span>
                        </button>
                      `).join("")}
                    </div>
                  `}

                  ${q.type !== "short" && q.type !== "long" ? `
                    <div class="ssc-kbd-hint">
                      <span><kbd>1</kbd>–<kbd>4</kbd> Select Option</span>
                      <span><kbd>←</kbd> <kbd>→</kbd> Navigate</span>
                      <span><kbd>M</kbd> Mark Review</span>
                    </div>
                  ` : ""}
                </div>
              </div>

              <!-- GROUNDED BOTTOM ACTION BAR -->
              <div class="ssc-actionbar">
                <div class="ssc-act-group">
                  <button type="button" class="ssc-btn ssc-btn-review" onclick="StuExamMod.markForReviewAndNext(${origIdx})">
                    <span class="material-icons-round">bookmark_border</span>
                    <span class="ssc-btn-lbl-full">Mark for Review &amp; Next</span>
                    <span class="ssc-btn-lbl-short">Review</span>
                  </button>
                  <button type="button" id="sscClearRespBtn" class="ssc-btn ssc-btn-outline" ${!myAns ? "disabled" : ""} onclick="StuExamMod.clearResponse(${origIdx})">
                    <span class="ssc-btn-lbl-full">Clear Response</span>
                    <span class="ssc-btn-lbl-short">Clear</span>
                  </button>
                </div>
                <div class="ssc-act-group">
                  <button type="button" class="ssc-btn ssc-btn-outline" ${StuExamMod.qIdx === 0 ? "disabled" : ""} onclick="StuExamMod.goToQuestion(${StuExamMod.qIdx - 1})">
                    <span class="material-icons-round">arrow_back</span>
                    <span class="ssc-btn-lbl-full">Previous</span>
                  </button>
                  ${StuExamMod.qIdx < qs.length - 1
                    ? `<button type="button" class="ssc-btn ssc-btn-save" onclick="StuExamMod.saveAndNext(${origIdx})">
                         <span class="ssc-btn-lbl-full">Save &amp; Next</span>
                         <span class="ssc-btn-lbl-short">Save</span>
                         <span class="material-icons-round">arrow_forward</span>
                       </button>`
                    : `<button type="button" class="ssc-btn ssc-btn-save" onclick="StuExamMod.confirmSubmitExam()">
                         <span>Review &amp; Submit</span>
                         <span class="material-icons-round">check</span>
                       </button>`}
                </div>
              </div>
            </div>

            <!-- MOBILE DRAWER SCRIM -->
            <div class="ssc-drawer-scrim ${StuExamMod.mobilePaletteOpen ? "open" : ""}" onclick="StuExamMod.mobilePaletteOpen=false;StudentApp.renderAll()"></div>

            <!-- RIGHT CANDIDATE + 5-STATE SSC QUESTION PALETTE -->
            <aside class="ssc-side-col ${StuExamMod.mobilePaletteOpen ? "open" : ""}" aria-label="Question Palette">
              <div class="ssc-cand-box">
                <div class="ssc-cand-avatar">
                  ${app.me.photoUrl ? `<img src="${app.esc(app.me.photoUrl)}" alt="Candidate" referrerpolicy="no-referrer" />` : app.esc(initials)}
                </div>
                <div style="min-width:0;flex:1;">
                  <div class="ssc-cand-name" style="font-weight:800;font-size:13.5px;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${app.esc(app.me.name)}</div>
                  <div style="font-size:11.5px;color:#64748b;margin-top:1px;">Roll <b>${app.esc(app.me.admNo)}</b> · ${app.esc(app.me.batch || "")}</div>
                </div>
                <button type="button" class="ssc-btn ssc-btn-outline ssc-pal-toggle" style="height:32px;padding:0 9px;" aria-label="Close Palette" onclick="StuExamMod.mobilePaletteOpen=false;StudentApp.renderAll()">
                  <span class="material-icons-round" style="font-size:17px;">close</span>
                </button>
              </div>

              <div class="ssc-side-prog">
                <div class="ssc-side-prog-row">
                  <span>Attempt Progress</span>
                  <span>${answeredTotal}/${qs.length} (${pctDone}%)</span>
                </div>
                <div class="ssc-side-prog-track">
                  <div class="ssc-side-prog-bar" style="width:${pctDone}%;"></div>
                </div>
              </div>

              <div class="ssc-legend">
                <div class="ssc-leg-item"><span class="ssc-leg-chip ssc-st-ans">${totals.ans}</span> Answered</div>
                <div class="ssc-leg-item"><span class="ssc-leg-chip ssc-st-notans">${totals.notans}</span> Not Answered</div>
                <div class="ssc-leg-item"><span class="ssc-leg-chip ssc-st-notvis">${totals.notvis}</span> Not Visited</div>
                <div class="ssc-leg-item"><span class="ssc-leg-chip ssc-st-rev">${totals.rev}</span> Marked Review</div>
                <div class="ssc-leg-item full"><span class="ssc-leg-chip ssc-st-ansrev">${totals.ansrev}</span> Answered &amp; Marked (Evaluated)</div>
              </div>

              <div class="ssc-pal-head">
                <span>${app.esc(curSecObj ? curSecObj.name : "Questions")}</span>
                <span>${filteredPalItems.length}/${rawSecItems.length} Qs</span>
              </div>

              <div class="ssc-pal-filters" role="group" aria-label="Filter Questions">
                <button type="button" class="ssc-pf-btn ${StuExamMod.paletteFilter === "all" ? "active" : ""}" onclick="StuExamMod.paletteFilter='all';StudentApp.renderAll()">All</button>
                <button type="button" class="ssc-pf-btn ${StuExamMod.paletteFilter === "unanswered" ? "active" : ""}" onclick="StuExamMod.paletteFilter='unanswered';StudentApp.renderAll()">Unanswered</button>
                <button type="button" class="ssc-pf-btn ${StuExamMod.paletteFilter === "review" ? "active" : ""}" onclick="StuExamMod.paletteFilter='review';StudentApp.renderAll()">Marked</button>
              </div>

              <div class="ssc-pal-scroll">
                ${filteredPalItems.length ? `
                  <div class="ssc-pal-grid">
                    ${filteredPalItems.map(item => `
                      <button type="button" class="ssc-qbtn ssc-st-${item.state} ${item.displayPos === StuExamMod.qIdx ? "ssc-current" : ""}" onclick="StuExamMod.goToQuestion(${item.displayPos})" aria-label="Question ${item.displayPos + 1}">
                        ${item.displayPos + 1}
                      </button>
                    `).join("")}
                  </div>
                ` : `<div style="padding:18px 10px;text-align:center;font-size:12px;color:#64748b;">Is filter me koi question nahi hai.</div>`}
              </div>

              <div class="ssc-side-foot">
                <button type="button" class="ssc-btn ssc-btn-submit" onclick="StuExamMod.confirmSubmitExam()">
                  <span class="material-icons-round">send</span> Submit Exam (${answeredTotal}/${qs.length})
                </button>
              </div>
            </aside>
          </div>
        </div>
      `;
      return;
    }

    /* ----- VIEW D: MODERN SSC CBT ASSESSMENTS HUB ----- */
    const tests = Object.values(app.data.mcqTests || {})
      .filter(t => t && t.published !== false && t.status !== "Draft" && (t.batch === "All Batches" || t.batch === app.me.batch))
      .reverse();
    const myAttempts = app.data.examAttempts || {};
    const locked = app.isFeeLocked();

    let hasUpcoming = false;
    const enriched = tests.map(t => {
      const qCnt = t._questionCount || (Array.isArray(t.questions) ? t.questions.length : Object.keys(t.questions || {}).length);
      const done = (myAttempts[t.id] || {})[app.me.id];
      const info = StuExamMod.getExamPhase(t);
      const mon = ((app.data.examMonitoring || {})[t.id] || {})[app.me.id];
      const inProgress = !done && mon && mon.startedAt && mon.status !== "Submitted";
      if (!done && info.phase === "upcoming") hasUpcoming = true;
      return { t, qCnt, done, info, inProgress };
    });

    StuExamMod.ensureListTicker(hasUpcoming);

    const activeList = enriched.filter(x => !x.done && x.info.phase !== "ended");
    const completedList = enriched.filter(x => Boolean(x.done) || x.info.phase === "ended");
    const visibleList = StuExamMod.examListFilter === "active"
      ? activeList
      : StuExamMod.examListFilter === "completed"
        ? completedList
        : enriched;

    const offlineExams = Object.values(app.data.fullExams || {})
      .filter(ex => ex && (ex.batch === app.me.batch || ex.batch === "All Batches"))
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));

    el.innerHTML = `
      <div class="card" style="padding:18px 20px;">
        <div class="cbt-hub-head">
          <div>
            <div class="cbt-hub-title">${app.t("ऑनलाइन SSC CBT परीक्षाएं", "SSC CBT Examinations")}</div>
            <div class="cbt-hub-sub">
              ${app.t("Exam Panel खोलें — countdown पूरा होते ही SSC CBT स्क्रीन खुलेगी और schedule end time पर auto-submit होगा।", "Open any scheduled exam panel — the CBT console launches at start time and auto-submits when the window closes.")}
            </div>
          </div>
          <div class="cbt-seg-group" role="tablist" aria-label="Filter Examinations">
            <button type="button" class="cbt-seg-btn ${StuExamMod.examListFilter === "all" ? "active" : ""}" onclick="StuExamMod.examListFilter='all';StudentApp.renderAll()">All (${enriched.length})</button>
            <button type="button" class="cbt-seg-btn ${StuExamMod.examListFilter === "active" ? "active" : ""}" onclick="StuExamMod.examListFilter='active';StudentApp.renderAll()">Live &amp; Upcoming (${activeList.length})</button>
            <button type="button" class="cbt-seg-btn ${StuExamMod.examListFilter === "completed" ? "active" : ""}" onclick="StuExamMod.examListFilter='completed';StudentApp.renderAll()">Completed (${completedList.length})</button>
          </div>
        </div>

        ${locked ? `<div class="banner warn" style="margin-bottom:14px;">फीस बकाया होने के कारण Online Exams अभी लॉक हैं।</div>` : ""}

        ${visibleList.length ? `
          <div class="cbt-exam-grid">
            ${visibleList.map(({ t, qCnt, done, info, inProgress }) => {
              const isPubResult = t.resultPublished === true;
              const isLiveNow = !done && info.phase === "live";
              const statusMarkup = done
                ? (isPubResult
                    ? `<span class="cbt-status-line published">Result Published</span>`
                    : `<span class="cbt-status-line pending">Submitted · Result Pending</span>`)
                : info.phase === "upcoming"
                  ? `<span class="cbt-status-line upcoming" data-upcoming-start="${info.startMs}">Starts in ${StuExamMod.formatHMS(Math.ceil((info.startMs - Date.now()) / 1000))}</span>`
                  : info.phase === "ended"
                    ? `<span class="cbt-status-line ended">Schedule Ended</span>`
                    : `<span class="cbt-status-line live"><span class="cbt-live-dot"></span>${inProgress ? "In Progress" : "Live Now"}</span>`;

              const footerLeft = done && isPubResult
                ? `<div class="cbt-score-readout">Score: ${done.score} / ${done.totalMarks || "—"}</div>`
                : `<div style="font-size:11.8px;color:var(--muted);">${t.antiCheat === "strict" ? "Proctored CBT" : "Standard CBT"}</div>`;

              const footerAction = done
                ? (isPubResult
                    ? `<button type="button" class="btn btn-outline btn-sm" onclick="StuExamMod.openCbtSolutionReview('${t.id}')">View Solutions</button>`
                    : `<button type="button" class="btn btn-outline btn-sm" onclick="StuExamMod.openSubmissionReceipt('${t.id}')">Submission Receipt</button>`)
                : locked
                  ? `<button type="button" class="btn btn-outline btn-sm" onclick="StudentApp.switchTab('fees')">Fee Locked</button>`
                  : info.phase === "ended"
                    ? `<span style="font-size:12px;color:var(--muted);font-weight:600;">Window Closed</span>`
                    : `<button type="button" class="btn btn-primary btn-sm" onclick="StuExamMod.openExamPanel('${t.id}')">
                         ${inProgress ? "Resume Exam" : "Open Exam Panel"} <span class="material-icons-round" style="font-size:15px;">arrow_forward</span>
                       </button>`;

              return `
                <article class="cbt-exam-card ${isLiveNow ? "is-live" : ""}">
                  <div class="cbt-card-top">
                    ${statusMarkup}
                    <span style="font-size:11.5px;color:var(--muted);font-weight:600;">${app.esc(t.batch || "All Batches")}</span>
                  </div>
                  <div class="cbt-card-title">${app.esc(t.title)}</div>
                  <div class="cbt-meta-line">
                    <span><strong>${qCnt}</strong> Qs</span>
                    <span class="cbt-meta-sep" aria-hidden="true">·</span>
                    <span><strong>${t.durationMin || 60}</strong> min</span>
                    <span class="cbt-meta-sep" aria-hidden="true">·</span>
                    <span>+${t.defaultMarks ?? 2} / -${t.negativeMark || 0} Marks</span>
                  </div>
                  <div class="cbt-sched-line">
                    <span class="material-icons-round">event</span>
                    <span>${t.startAt ? `${app.esc(StuExamMod.formatSchedTime(t.startAt))}` : "Open Anytime"}${t.endAt ? ` → ${app.esc(StuExamMod.formatSchedTime(t.endAt))}` : ""}</span>
                  </div>
                  <div class="cbt-card-foot">
                    ${footerLeft}
                    ${footerAction}
                  </div>
                </article>
              `;
            }).join("")}
          </div>
        ` : `
          <div class="cbt-empty-box">
            <span class="material-icons-round">assignment_turned_in</span>
            <div style="font-size:14px;font-weight:700;color:var(--text);">
              ${StuExamMod.examListFilter === "all" ? "अभी कोई CBT परीक्षा निर्धारित नहीं है" : "Is filter me koi CBT exam nahi hai"}
            </div>
            <div style="font-size:12.5px;margin-top:4px;">Teacher ya Admin jaise hi naya CBT exam schedule karenge, woh yahan live countdown ke saath dikhega.</div>
          </div>
        `}
      </div>

      ${offlineExams.length ? `
        <div class="card" style="padding:18px 20px;">
          <div class="cbt-hub-head" style="margin-bottom:12px;">
            <div>
              <div class="cbt-hub-title" style="font-size:16.5px;">${app.t("ऑफलाइन OMR परीक्षा शेड्यूल एवं सीट जानकारी", "Offline OMR Exam Schedule & Seating")}</div>
              <div class="cbt-hub-sub">${offlineExams.length} scheduled offline assessments for your batch</div>
            </div>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Exam &amp; Subject</th><th>Date &amp; Time</th><th>Room / Seat</th><th>Result Status</th></tr></thead>
            <tbody>${offlineExams.map(ex => {
              const mySeat = (ex.seatingPlan || {})[app.me.id];
              return `<tr>
                <td><b>${app.esc(ex.name)}</b><div style="font-size:11.5px;color:var(--muted);">${app.esc(ex.subject)} · ${ex.totalMarks} Marks</div></td>
                <td>${app.formatDMY(ex.date)}<div style="font-size:11.5px;color:var(--muted);">${app.esc(ex.examTime || "10:00 AM — 01:00 PM")}</div></td>
                <td>${mySeat ? `<b>${app.esc(mySeat.room)} · Seat #${mySeat.seatNo}</b><div style="font-size:11.5px;color:var(--muted);">Sr: ${app.esc(mySeat.serialCode)} · SET-${app.esc(mySeat.set)}</div>` : '<span style="color:var(--muted);">Pending Allocation</span>'}</td>
                <td style="font-weight:700;font-size:12px;color:${ex.resultPublished ? "#059669" : "#b45309"};">${ex.resultPublished ? "Published (See Results)" : "Scheduled"}</td>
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
   (Strictly hides CBT results until Admin/Teacher clicks Publish Result!)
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
    const pendingCbtList = [];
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

    // 2. Online CBT & Other Published Results (STRICTLY hides unpublished CBT results!)
    Object.entries(app.data.results || {}).forEach(([exId, stuMap]) => {
      if (seen.has(exId) || !stuMap || stuMap[sid] === undefined) return;
      const fullEx = (app.data.fullExams || {})[exId];
      const regEx = (app.data.exams || {})[exId];
      const mcq = (app.data.mcqTests || {})[exId];
      if (fullEx && fullEx.resultPublished !== true) return;
      if (regEx && regEx.resultPublished === false) return;

      // STRICT RULE: CBT exam result stays hidden until resultPublished === true!
      if (mcq && mcq.resultPublished !== true) {
        const att = ((app.data.examAttempts || {})[exId] || {})[sid];
        pendingCbtList.push({
          examId: exId,
          title: mcq.title || exId,
          submittedAt: att?.submittedAt || "—",
          attempted: att?.attemptedCount ?? Object.values(att?.answers || {}).filter(v => String(v ?? "").trim() !== "").length,
          totalQuestions: att?.totalQuestions || mcq._questionCount || 0
        });
        return;
      }

      const att = ((app.data.examAttempts || {})[exId] || {})[sid];
      const marks = Number(stuMap[sid] || 0);
      const total = Number(att?.totalMarks || regEx?.totalMarks || (mcq && Array.isArray(mcq.questions) ? mcq.questions.reduce((a, q) => a + Number(q.marks || mcq.defaultMarks || 1), 0) : 100) || 100);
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
        evalStatus: att?.evaluationStatus || "Published CBT"
      });
    });

    const avgPct = myResList.length ? Math.round(myResList.reduce((a, r) => a + r.pct, 0) / myResList.length) : 0;
    const bestRank = myResList.length ? Math.min(...myResList.map(r => r.rank)) : "-";

    // Only show wrong-book items for exams whose result is PUBLISHED!
    const wrongs = Object.entries((app.data.wrongQuestions || {})[sid] || {})
      .map(([k, w]) => ({ ...(w || {}), _key: k }))
      .filter(w => {
        if (!w || !w.q) return false;
        const m = w.examId ? (app.data.mcqTests || {})[w.examId] : null;
        if (m && m.resultPublished !== true) return false;
        return true;
      })
      .reverse();

    const qStr = (StuExamMod.resSearch || "").trim().toLowerCase();
    const filteredRes = myResList.filter(r => {
      if (StuExamMod.resFilter !== "all" && r.type !== StuExamMod.resFilter) return false;
      if (qStr && !String(r.title || "").toLowerCase().includes(qStr)) return false;
      return true;
    });

    const visibleWrongs = StuExamMod.showAllWrongs ? wrongs : wrongs.slice(0, 10);

    el.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Published Exams</div><div class="kpi-val">${myResList.length}</div></div>
        <div class="kpi-card"><div class="kpi-label">Average Score %</div><div class="kpi-val" style="color:var(--primary);">${avgPct}%</div></div>
        <div class="kpi-card"><div class="kpi-label">Best Class Rank</div><div class="kpi-val" style="color:var(--success);">#${bestRank}</div></div>
        <div class="kpi-card"><div class="kpi-label">Pending Results</div><div class="kpi-val" style="color:var(--warning);">${pendingCbtList.length}</div></div>
      </div>

      ${pendingCbtList.length ? `
        <div class="card">
          <div class="card-header">
            <div class="card-title">${app.t("सबमिट किए गए CBT एग्जाम (परिणाम प्रतीक्षित)", "Submitted CBT Exams — Awaiting Result Publication")}</div>
            <span class="badge b-amber">${pendingCbtList.length} Pending</span>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Exam Title</th><th>Submitted At</th><th>Attempted</th><th>Status</th></tr></thead>
            <tbody>${pendingCbtList.map(p => `<tr>
              <td><b>${app.esc(p.title)}</b></td>
              <td>${app.esc(p.submittedAt)}</td>
              <td>${p.attempted} / ${p.totalQuestions || "—"} Qs</td>
              <td><span class="badge b-amber">Result Pending (Admin Publish)</span></td>
            </tr>`).join("")}</tbody>
          </table></div>
        </div>
      ` : ""}

      <div class="card">
        <div class="card-header">
          <div class="card-title">${app.t("मेरे प्रकाशित परीक्षा परिणाम एवं मार्कशीट", "My Published Exam Results & Verified Marksheets")}</div>
          <div class="cbt-seg-group" role="tablist">
            <button type="button" class="cbt-seg-btn ${StuExamMod.resFilter === "all" ? "active" : ""}" onclick="StuExamMod.resFilter='all';StudentApp.renderAll()">All (${myResList.length})</button>
            <button type="button" class="cbt-seg-btn ${StuExamMod.resFilter === "cbt" ? "active" : ""}" onclick="StuExamMod.resFilter='cbt';StudentApp.renderAll()">CBT</button>
            <button type="button" class="cbt-seg-btn ${StuExamMod.resFilter === "omr" ? "active" : ""}" onclick="StuExamMod.resFilter='omr';StudentApp.renderAll()">OMR</button>
          </div>
        </div>
        ${myResList.length > 2 ? `
          <div class="toolbar">
            <input class="input" style="flex:1;min-width:180px;" placeholder="Exam naam search karein..." value="${app.esc(StuExamMod.resSearch)}" oninput="StuExamMod.resSearch=this.value;StudentApp.renderAll()" />
          </div>
        ` : ""}

        <div class="table-wrap res-desktop-table"><table>
          <thead><tr><th>Examination</th><th>Marks &amp; Breakdown</th><th>Percentage</th><th>Rank</th><th>Actions</th></tr></thead>
          <tbody>${filteredRes.map(r => `<tr>
            <td>
              <b>${app.esc(r.title)}</b>
              <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">
                ${r.set ? `SET-${app.esc(r.set)} · ` : ""}${app.esc(r.evalStatus)}
              </div>
            </td>
            <td>
              <b>${r.marks} / ${r.total}</b>
              ${r.correct !== undefined ? `<div style="font-size:11px;color:var(--muted);"><b style="color:var(--success);">${r.correct}✓</b> · <b style="color:var(--danger);">${r.wrong || 0}✕</b> · ${r.unattempted || 0} Skip</div>` : ""}
            </td>
            <td><span class="badge ${r.pct >= 60 ? "b-green" : r.pct >= 33 ? "b-amber" : "b-red"}">${r.pct}%</span></td>
            <td><b style="color:var(--primary);">#${r.rank}</b></td>
            <td style="display:flex;gap:5px;flex-wrap:wrap;">
              ${r.type === "cbt" ? `<button class="btn btn-outline btn-sm" onclick="StuExamMod.openCbtSolutionReview('${r.examId}')">Solutions</button>` : ""}
              ${r.type === "omr" ? `<button class="btn btn-outline btn-sm" onclick="StuExamMod.openCheckedOmrCopy('${r.examId}')">Checked Copy</button><button class="btn btn-outline btn-sm" onclick="StuExamMod.openOmrSolutionReview('${r.examId}')">OMR Key</button>` : ""}
              <button class="btn btn-primary btn-sm" onclick="StuExamMod.printMyMarksheet('${r.examId}','${app.esc(r.title).replace(/'/g, "")}',${r.marks},${r.total},${r.rank})">Marksheet</button>
            </td>
          </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:18px;">Koi published exam result nahi mila.</td></tr>`}</tbody>
        </table></div>

        <div class="res-mobile-list">
          ${filteredRes.map(r => `
            <div class="res-mob-card">
              <div class="res-mob-top">
                <div style="min-width:0;">
                  <div style="font-weight:800;font-size:13.5px;color:var(--text);">${app.esc(r.title)}</div>
                  <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">${r.set ? `SET-${app.esc(r.set)} · ` : ""}${app.esc(r.evalStatus)}</div>
                </div>
                <span class="badge ${r.pct >= 60 ? "b-green" : r.pct >= 33 ? "b-amber" : "b-red"}">${r.pct}%</span>
              </div>
              <div class="res-mob-metrics">
                <div><div class="res-mob-mk">Score</div><div class="res-mob-mv">${r.marks}/${r.total}</div></div>
                <div><div class="res-mob-mk">Class Rank</div><div class="res-mob-mv" style="color:var(--primary);">#${r.rank}</div></div>
                <div><div class="res-mob-mk">Accuracy</div><div class="res-mob-mv" style="font-size:12px;">${r.correct !== undefined ? `${r.correct}✓ ${r.wrong || 0}✕` : "—"}</div></div>
              </div>
              <div class="res-mob-actions">
                ${r.type === "cbt" ? `<button class="btn btn-outline btn-sm" onclick="StuExamMod.openCbtSolutionReview('${r.examId}')">Solutions</button>` : ""}
                ${r.type === "omr" ? `<button class="btn btn-outline btn-sm" onclick="StuExamMod.openCheckedOmrCopy('${r.examId}')">Checked Copy</button><button class="btn btn-outline btn-sm" onclick="StuExamMod.openOmrSolutionReview('${r.examId}')">OMR Key</button>` : ""}
                <button class="btn btn-primary btn-sm" onclick="StuExamMod.printMyMarksheet('${r.examId}','${app.esc(r.title).replace(/'/g, "")}',${r.marks},${r.total},${r.rank})">Marksheet</button>
              </div>
            </div>
          `).join("") || `<div style="text-align:center;color:var(--muted);padding:16px;font-size:13px;">Koi published exam result nahi mila.</div>`}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">${app.t("गलत प्रश्नों की Revision Book (Wrong Questions)", "Wrong Question Revision Notebook")} <span style="font-size:12px;color:var(--muted);font-weight:600;">(${wrongs.length})</span></div>
          ${wrongs.length > 10 ? `<button class="btn btn-outline btn-sm" onclick="StuExamMod.showAllWrongs=!StuExamMod.showAllWrongs;StudentApp.renderAll()">${StuExamMod.showAllWrongs ? "Show Less" : `Show All (${wrongs.length})`}</button>` : ""}
        </div>
        ${visibleWrongs.length ? visibleWrongs.map(w => `
          <div class="wrong-rev-item">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
              <div class="wrong-rev-q">${app.esc(w.q)}</div>
              <button class="btn btn-outline btn-sm" style="flex-shrink:0;" onclick="StuExamMod.removeWrongBookItem('${app.esc(w._key)}')">Mark Revised</button>
            </div>
            <div style="margin-top:4px;">Your Answer: <b style="color:var(--danger);">${app.esc(w.myAns)}</b> | Correct Answer: <b style="color:var(--success);">${app.esc(w.correctAns)}</b></div>
            ${w.exp ? `<div class="wrong-rev-exp"><b>Solution:</b> ${app.esc(w.exp)}</div>` : ""}
          </div>
        `).join("") : `<div style="font-size:12.5px;color:var(--muted);">बढ़िया! अभी प्रकाशित परीक्षाओं में कोई गलत प्रश्न नहीं बचा है।</div>`}
      </div>
    `;
  }
});
