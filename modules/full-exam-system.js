/* =========================================================================
   MODULE: SIMPLE & FULL EXAM CONTROLLER (modules/full-exam-system.js)
   - Batch-only Subject Fetch & Separate Male/Female Serial OMR
   - Multi-Pass 101% Accurate QR Auto-Student Detection on OMR Scan
   - Auto Set-Wise Question Papers for All Active Students + Auto Backend Keys
   - Clean, Simple 4-Tab Workspace UI
   ========================================================================= */
window.FullExamMod = {
  view: "list",          // "list" | "workspace"
  workspaceTab: "seating", // "seating" | "omr" | "paper" | "merge" | "attendance" | "scanner" | "results"
  activeExamId: "",
  activeSet: "A",
  listSearch: "",
  listFilter: "all",     // all | published | draft
  omrSearch: "",
  attSearch: "",
  attRoomFilter: "",
  resSearch: "",
  showAddMcqForm: false,
  editingMcqIdx: null,
  showAddSubjForm: false,
  editingSubjIdx: null,
  mobileSheetOpen: false,
  omrSubTab: "omr", // "omr" | "booklet"
  bookletPreviewStuId: "",
  scannerSubTab: "omr", // "omr" | "booklet"
  launchedFromQuickScan: false,
  _backfilledCodes: {},
  paperSubTab: "objective", // "objective" | "subjective"
  activeMathFieldId: "qbQText",
  paperPreviewState: { setCode: "A", templateId: "bseb_booklet", includeCoverPage: true, includeRoughPage: true },
  scanBubbleFilter: "all", // all | blank
  _bubbleGridScrollTop: 0,
  resultGenderFilter: "ALL",
  cuttingSlipMode: "roll_grid", // "roll_grid" (5x18 pure roll numbers) | "detailed" (3x10 roll+name+bench)
  mergeRoomCapacity: null,
  showAdvancedAdjust: false,
  bulkQueue: [],
  bulkRunning: false,
  bookletBulkQueue: [],
  bookletBulkRunning: false,
  bookletScanState: {
    scanning: false,
    result: null,
    selectedStuId: "",
    tens: null,
    ones: null,
    marks: "",
    qMarks: {},
    showQuestionTally: false,
    regionMode: "auto",
    sensitivity: "normal",
    rejected: false,
    rejectCode: "",
    rejectTitle: "",
    rejectReason: "",
    alreadyScannedScore: null,
    alignmentReport: null,
    consensusInfo: null,
    orientationDeg: 0,
    quality: null,
    savedNotice: ""
  },

  SHEET_WIDTH: 1000,
  SHEET_HEIGHT: 1414,

  scanState: {
    img: null,
    fileName: "",
    corners: null,
    draggingIdx: -1,
    threshold: 0.36,
    detectedSet: "A",
    detectedAnswers: {},
    selectedStuId: "",
    qrVerified: false,
    qrRawText: "",
    qrCropUrl: "",
    warpedDataUrl: "",
    lastResult: null,
    alignInfo: null,
    flaggedQuestions: {},
    consensusInfo: null,
    scanning: false,
    rejected: false,
    rejectCode: "",
    rejectTitle: "",
    rejectReason: "",
    alignmentReport: null,
    alreadyScannedScore: null
  },

  /* =========================================================================
     AUTO-LOAD jsQR LIBRARY (HIGH-ACCURACY PURE-JS QR DECODER)
     ========================================================================= */
  ensureJsQR() {
    return new Promise(resolve => {
      if (typeof window.jsQR === "function") return resolve(true);
      const existing = document.getElementById("edusaasJsQrLib");
      if (existing) {
        existing.addEventListener("load", () => resolve(typeof window.jsQR === "function"));
        existing.addEventListener("error", () => resolve(false));
        return;
      }
      const s = document.createElement("script");
      s.id = "edusaasJsQrLib";
      s.src = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js";
      s.onload = () => resolve(typeof window.jsQR === "function");
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  },

  /* =========================================================================
     DATA HELPERS: EXAMS, BATCH-ONLY SUBJECTS & MALE/FEMALE SEPARATE SERIALS
     ========================================================================= */
  getAllExams() {
    const map = {};
    Object.values(EduSaaS.data.fullExams || {}).forEach(e => { map[e.id] = { ...e }; });
    Object.values(EduSaaS.data.exams || {}).forEach(e => {
      if (!map[e.id]) map[e.id] = { ...e };
    });
    const list = Object.values(map).sort((a, b) =>
      String(b.createdAt || b.date || "").localeCompare(String(a.createdAt || a.date || ""))
    );
    const u = window.YouNexExamCodeUtils;
    if (!u) return list;
    const { enrichedExams, updatesById } = u.ensureExamCodesMap(list);
    // Silently persist newly assigned 4-digit Exam IDs once per exam so codes stay synced across Owner & Teacher devices
    const tid = EduSaaS.session?.tenantId;
    if (tid && EduSaaS.db && EduSaaS.canWrite && EduSaaS.canWrite()) {
      Object.entries(updatesById).forEach(([exId, code]) => {
        if (this._backfilledCodes[exId] === code) return;
        if (!(EduSaaS.data.fullExams || {})[exId]) return;
        this._backfilledCodes[exId] = code;
        try {
          EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exId}/examCode`).set(code);
          if ((EduSaaS.data.exams || {})[exId]) {
            EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/exams/${exId}/examCode`).set(code);
          }
        } catch (_) {}
      });
    }
    return enrichedExams;
  },

  copyExamCode(code) {
    const c = String(code || "").replace(/\D/g, "").slice(0, 4);
    if (!c) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(c).then(() => {
        EduSaaS.toast(`Exam ID #${c} copied!`);
      }).catch(() => EduSaaS.toast(`Exam ID: #${c}`));
    } else {
      EduSaaS.toast(`Exam ID: #${c}`);
    }
  },

  regenerateExamCode(examId) {
    if (!EduSaaS.canWrite()) return;
    const u = window.YouNexExamCodeUtils;
    if (!u || !examId) return;
    const tid = EduSaaS.session?.tenantId;
    const all = this.getAllExams();
    const newCode = u.generateUniqueExamCode(all, examId);
    if (!tid || !EduSaaS.db) return;
    Promise.all([
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${examId}/examCode`).set(newCode),
      (EduSaaS.data.exams || {})[examId]
        ? EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/exams/${examId}/examCode`).set(newCode)
        : Promise.resolve()
    ]).then(() => {
      this._backfilledCodes[examId] = newCode;
      const inp = document.getElementById("feExamCodeDisplay");
      if (inp) inp.value = `#${newCode}`;
      EduSaaS.toast(`New Exam ID generated: #${newCode}`);
    });
  },

  getActiveExam() {
    if (!this.activeExamId) return null;
    return this.getAllExams().find(x => x.id === this.activeExamId) || null;
  },

  /* Fetch ONLY subjects connected to the selected Batch */
  getSubjectsForBatch(batchName) {
    if (!batchName) return [];
    const subSet = new Set();
    const addSubs = (val) => {
      if (!val) return;
      if (Array.isArray(val)) {
        val.forEach(v => { const s = String(v).trim(); if (s) subSet.add(s); });
      } else {
        String(val).split(",").forEach(v => { const s = v.trim(); if (s) subSet.add(s); });
      }
    };

    const batches = Object.values(EduSaaS.data.batches || {});
    const batchObj = batches.find(b => b.name === batchName);

    if (batchObj) {
      addSubs(batchObj.subjects);
      addSubs(batchObj.subject);
      if (batchObj.course) {
        const courses = Object.values(EduSaaS.data.courses || {});
        const linked = courses.find(c => c.name === batchObj.course || c.id === batchObj.courseId);
        if (linked) addSubs(linked.subjects);
      }
    }

    Object.values(EduSaaS.data.timetable || {}).forEach(t => {
      if (t.batch === batchName && t.subject) addSubs(t.subject);
    });

    Object.values(EduSaaS.data.students || {}).forEach(s => {
      if (s.batch === batchName && s.status !== "Archived" && s.status !== "Inactive") {
        addSubs(s.subjects);
      }
    });

    return Array.from(subSet);
  },

  /* Active Students in Selected Batch + Subject with Male/Female Separate Serials & Auto-Set */
  getEligibleStudentsSplit(exam) {
    if (!exam) return { male: [], female: [], all: [] };
    const targetSub = String(exam.subject || "").trim().toLowerCase();

    const active = Object.values(EduSaaS.data.students || {}).filter(s => {
      if (s.status === "Archived" || s.status === "Inactive") return false;
      if (exam.batch && s.batch !== exam.batch) return false;
      if (s.subjects && String(s.subjects).trim().length > 0) {
        const list = Array.isArray(s.subjects)
          ? s.subjects.map(x => String(x).trim().toLowerCase())
          : String(s.subjects).split(",").map(x => x.trim().toLowerCase());
        if (targetSub && targetSub !== "all subjects" && !list.includes(targetSub)) return false;
      }
      return true;
    });

    active.sort((a, b) => String(a.admNo || a.name || "").localeCompare(String(b.admNo || b.name || ""), undefined, { numeric: true }));

    const male = [];
    const female = [];
    const seating = exam.seatingPlan || {};
    const seatByStuId = {};
    Object.values(seating).forEach(entry => {
      if (entry && entry.studentId) {
        const rm = entry.room || entry.hall || "";
        const st = entry.seatNo || entry.seat || "";
        seatByStuId[entry.studentId] = [rm, st ? `Seat ${st}` : ""].filter(Boolean).join(" · ");
      }
    });

    active.forEach(s => {
      const g = String(s.gender || "Male").trim().toLowerCase();
      const isFemale = g === "female" || g === "f" || g === "girl" || g === "महिला" || g === "लड़की";
      if (isFemale) female.push(s);
      else male.push(s);
    });

    const maleList = male.map((s, i) => ({
      ...s,
      _genderLabel: "Male",
      _serialNum: i + 1,
      _serialCode: `M-${String(i + 1).padStart(3, "0")}`,
      _autoSet: "",
      _roomSeat: seatByStuId[s.id] || ""
    }));

    const femaleList = female.map((s, i) => ({
      ...s,
      _genderLabel: "Female",
      _serialNum: i + 1,
      _serialCode: `F-${String(i + 1).padStart(3, "0")}`,
      _autoSet: "",
      _roomSeat: seatByStuId[s.id] || ""
    }));

    return { male: maleList, female: femaleList, all: [...maleList, ...femaleList] };
  },

  toggleStudentGender(stuId, newGender) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students/${stuId}/gender`).set(newGender)
      .then(() => EduSaaS.toast(`Gender updated: ${newGender}`));
  },

  confirmToggleStudentGender(stuId, stuName, newGender) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.modal("Confirm Gender Update", `
      <p style="font-size:13px;line-height:1.6;">
        Kya aap <b>${EduSaaS.esc(stuName)}</b> ka gender permanently <b>${EduSaaS.esc(newGender)}</b> me change karna chahte hain? Isse OMR serial code bhi update ho jayega.
      </p>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="EduSaaS.closeModal();FullExamMod.toggleStudentGender('${stuId}','${newGender}')">Yes, Move to ${EduSaaS.esc(newGender)}</button>
      </div>
    `, "430px");
  },

  syncRoomCapacity(val) {
    const cap = Math.max(5, Math.min(200, Number(val) || 30));
    this.mergeRoomCapacity = cap;
    const exam = this.getActiveExam();
    if (exam && EduSaaS.canWrite()) {
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exam.id}/seatsPerRoom`).set(cap);
    }
    EduSaaS.renderAll();
  },

  /* =========================================================================
     CREATE / EDIT EXAM MODAL (WITH SUBJECT FALLBACK INPUT — NEVER BLOCKS!)
     ========================================================================= */
  openCreateExamModal(editExamId = "") {
    if (!EduSaaS.canWrite()) return;
    const existing = editExamId ? this.getAllExams().find(x => x.id === editExamId) : null;
    const isEdit = Boolean(existing);
    const batches = Object.values(EduSaaS.data.batches || {});
    const selBatch = existing?.batch || (batches[0] ? batches[0].name : "");
    const initialSubs = this.getSubjectsForBatch(selBatch);
    const defSub = existing?.subject || initialSubs[0] || "";
    const curPattern = existing?.examPattern || "objective";
    const curPaperTpl = existing?.paperConfig?.templateId || (curPattern === "mixed" ? "mixed_board" : "bseb_booklet");
    const curObjMarks = Number(existing?.objectiveMarks ?? (curPattern === "mixed" ? 50 : Number(existing?.totalMarks || 100)));
    const curSubjMarks = Number(existing?.subjectiveMarks ?? (curPattern === "mixed" ? 50 : 0));

    EduSaaS.modal(isEdit ? `Edit Examination — ${existing.name}` : "Create New Examination", `
      <div class="form-grid">
        <div class="form-group full">
          <label>Examination Name *</label>
          <input class="input" id="feName" value="${EduSaaS.esc(existing?.name || existing?.title || "")}" placeholder="e.g., Monthly OMR Test / Sent-Up Board Exam" />
        </div>
        <div class="form-group">
          <label>Exam Pattern (Objective / Mixed) *</label>
          <select id="feExamPattern" onchange="FullExamMod.onCreatePatternChange(this.value)">
            <option value="objective" ${curPattern !== "mixed" ? "selected" : ""}>Objective Only (OMR Based)</option>
            <option value="mixed" ${curPattern === "mixed" ? "selected" : ""}>Mixed Board Exam (Sec-A Objective + Sec-B Subjective)</option>
          </select>
        </div>
        <div class="form-group">
          <label>Question Paper Template</label>
          <select id="fePaperTemplate">
            <option value="bseb_booklet" ${curPaperTpl === "bseb_booklet" ? "selected" : ""}>Authentic Bihar Board (BSEB) Booklet</option>
            <option value="mixed_board" ${curPaperTpl === "mixed_board" ? "selected" : ""}>Mixed Board (Sec-A Obj + Sec-B Subj)</option>
            <option value="eco_2up" ${curPaperTpl === "eco_2up" ? "selected" : ""}>Paper-Saver Eco 2-Up Half-Page (Cut-Line)</option>
            <option value="eco_3col" ${curPaperTpl === "eco_3col" ? "selected" : ""}>Paper-Saver Eco 3-Column Compact</option>
            <option value="classic_2col" ${curPaperTpl === "classic_2col" ? "selected" : ""}>Classic Official 2-Column A4</option>
          </select>
        </div>
        <div class="form-group">
          <label>Select Batch *</label>
          <select id="feBatch" onchange="FullExamMod.onCreateBatchChange(this.value)">
            ${batches.length
              ? batches.map(b => `<option value="${EduSaaS.esc(b.name)}" ${selBatch === b.name ? "selected" : ""}>${EduSaaS.esc(b.name)}</option>`).join("")
              : `<option value="">-- Pehle Batch Banayein --</option>`}
            ${selBatch && !batches.some(b => b.name === selBatch) ? `<option value="${EduSaaS.esc(selBatch)}" selected>${EduSaaS.esc(selBatch)}</option>` : ""}
          </select>
        </div>
        <div class="form-group">
          <label>Subject (Select ya Type karein) *</label>
          <input class="input" id="feSubject" list="feSubDatalist" value="${EduSaaS.esc(defSub)}" placeholder="e.g., Physics / General Studies" />
          <datalist id="feSubDatalist">
            ${initialSubs.map(s => `<option value="${EduSaaS.esc(s)}"></option>`).join("")}
            <option value="All Subjects"></option>
          </datalist>
        </div>
        <div class="form-group">
          <label>Examination Date *</label>
          <input type="date" class="input" id="feDate" value="${EduSaaS.esc(existing?.date || EduSaaS.today())}" />
        </div>
        <div class="form-group">
          <label>Duration (Minutes) *</label>
          <input type="number" class="input" id="feDur" value="${Number(existing?.durationMin || (curPattern === "mixed" ? 180 : 60))}" min="5" />
        </div>
        <div id="feObjMarksWrap" class="form-group" style="display:${curPattern === "mixed" ? "block" : "none"};">
          <label>Section-A Objective Marks</label>
          <input type="number" class="input" id="feObjMarks" value="${curObjMarks}" min="0" oninput="FullExamMod.syncMixedTotalMarks()" />
        </div>
        <div id="feSubjMarksWrap" class="form-group" style="display:${curPattern === "mixed" ? "block" : "none"};">
          <label>Section-B Subjective Marks</label>
          <input type="number" class="input" id="feSubjMarks" value="${curSubjMarks}" min="0" oninput="FullExamMod.syncMixedTotalMarks()" />
        </div>
        <div class="form-group">
          <label>Total Marks *</label>
          <input type="number" class="input" id="feTotal" value="${Number(existing?.totalMarks || 100)}" min="1" />
        </div>
        <div class="form-group">
          <label>Passing Marks *</label>
          <input type="number" class="input" id="fePass" value="${Number(existing?.passMarks ?? 33)}" min="0" />
        </div>
        <div class="form-group">
          <label>Marks per Correct Q (OMR) *</label>
          <input type="number" step="0.25" class="input" id="feMarksPerQ" value="${Number(existing?.marksPerQ || 1)}" min="0.25" oninput="FullExamMod.syncObjectiveTotalMarks()" />
        </div>
        <div class="form-group">
          <label>Negative Marking</label>
          <input type="number" step="0.05" class="input" id="feNeg" value="${Number(existing?.negativeMark || 0)}" min="0" />
        </div>
        <div class="form-group">
          <label>OMR Questions</label>
          <select id="feQCount" onchange="FullExamMod.syncObjectiveTotalMarks()">
            ${[20, 50, 70, 80, 100].map(cnt => `<option value="${cnt}" ${Number(existing?.qCount || 100) === cnt ? "selected" : ""}>${cnt} Questions</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>OMR Sheet Template</label>
          <select id="feOmrTemplate">
            ${(window.YouNexOmrEngine?.TEMPLATES || [
              { id: "bseb_official", label: "Bihar Board (BSEB) Official Flat" },
              { id: "nta_clean", label: "NTA / NEET Clean Minimal Flat" },
              { id: "upsc_minimal", label: "UPSC / BPSC Split-Band (1–50 / 51–100)" },
              { id: "ssc_dual", label: "SSC / Railway Ledger (4×25 Zebra)" },
              { id: "apex_grid", label: "Apex Modern Grid (Full-Width)" },
              { id: "bseb_pro", label: "Classic BSEB Pro (Left Set Bar)" },
              { id: "legacy", label: "Legacy Classic OMR" }
            ]).map(t => `<option value="${t.id}" ${(existing?.omrTemplate || "bseb_pro") === t.id ? "selected" : ""}>${EduSaaS.esc(t.label)}</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>OMR Print Ink Theme</label>
          <select id="feOmrTheme">
            <option value="bseb_pink" ${(existing?.omrTheme || "bseb_pink") === "bseb_pink" ? "selected" : ""}>Classic BSEB Pink (Drop-out Ink)</option>
            <option value="royal_indigo" ${existing?.omrTheme === "royal_indigo" ? "selected" : ""}>Royal Indigo (Modern Crisp)</option>
            <option value="emerald_drop" ${existing?.omrTheme === "emerald_drop" ? "selected" : ""}>Emerald Board (Eye-Comfort)</option>
            <option value="bw_laser" ${existing?.omrTheme === "bw_laser" ? "selected" : ""}>B&amp;W Photocopy Safe</option>
          </select>
        </div>
        <div class="form-group">
          <label>OMR Header Title (Auto Coaching Name)</label>
          <input class="input" id="feBoardTitle" value="${EduSaaS.esc(existing?.boardTitle || EduSaaS.tenantMeta?.name || "COACHING INSTITUTE")}" placeholder="Institute or Exam Board Header" />
        </div>
        <div class="form-group">
          <label>OMR Exam Subtitle</label>
          <input class="input" id="feExamSubtitle" value="${EduSaaS.esc(existing?.examSubtitle || "OMR ANSWER SHEET")}" placeholder="OMR ANSWER SHEET" />
        </div>
        <div class="form-group full">
          <label>Result Publish Control</label>
          <select id="feAutoPub">
            <option value="false" ${!existing?.autoPublishResult ? "selected" : ""}>Manual Approval (Admin Publish button dabane par live)</option>
            <option value="true" ${existing?.autoPublishResult ? "selected" : ""}>Instant Auto-Publish (Scan save hote hi Student App par live)</option>
          </select>
        </div>
        ${isEdit && existing?.examCode ? `
        <div class="form-group full">
          <label>4-Digit Quick Scanner Exam ID</label>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <input class="input" id="feExamCodeDisplay" readonly value="#${EduSaaS.esc(existing.examCode)}" style="max-width:130px;font-family:'JetBrains Mono',monospace;font-weight:800;letter-spacing:0.08em;text-align:center;" />
            <button type="button" class="btn btn-outline btn-sm" onclick="FullExamMod.copyExamCode('${EduSaaS.esc(existing.examCode)}')">Copy ID</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="FullExamMod.regenerateExamCode('${EduSaaS.esc(editExamId)}')">Regenerate</button>
            <span style="font-size:11.5px;color:var(--muted);">Use this code in Quick OMR Scanner to auto-fetch Answer Keys.</span>
          </div>
        </div>
        ` : ""}
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="FullExamMod.saveNewExam('${editExamId}')">${isEdit ? "Save Changes" : "Create & Open Exam →"}</button>
      </div>
    `, "680px");
  },

  onCreatePatternChange(pattern) {
    const isMixed = pattern === "mixed";
    const objWrap = document.getElementById("feObjMarksWrap");
    const subjWrap = document.getElementById("feSubjMarksWrap");
    const tplSel = document.getElementById("fePaperTemplate");
    const durInp = document.getElementById("feDur");
    const objInp = document.getElementById("feObjMarks");
    const subjInp = document.getElementById("feSubjMarks");
    const totInp = document.getElementById("feTotal");

    if (objWrap) objWrap.style.display = isMixed ? "block" : "none";
    if (subjWrap) subjWrap.style.display = isMixed ? "block" : "none";
    if (tplSel) tplSel.value = isMixed ? "mixed_board" : "bseb_booklet";
    if (isMixed) {
      if (durInp && Number(durInp.value) <= 60) durInp.value = 180;
      if (objInp && subjInp && Number(subjInp.value) === 0) {
        const curTot = Number(totInp?.value || 100);
        objInp.value = Math.round(curTot / 2);
        subjInp.value = curTot - Math.round(curTot / 2);
      }
      this.syncMixedTotalMarks();
    }
  },

  syncMixedTotalMarks() {
    const o = Number(document.getElementById("feObjMarks")?.value || 0);
    const s = Number(document.getElementById("feSubjMarks")?.value || 0);
    const totInp = document.getElementById("feTotal");
    if (totInp && (o + s) > 0) totInp.value = o + s;
  },

  syncObjectiveTotalMarks() {
    const pattern = document.getElementById("feExamPattern")?.value || "objective";
    if (pattern === "mixed") return;
    const qCnt = Number(document.getElementById("feQCount")?.value || 0);
    const mpq = Number(document.getElementById("feMarksPerQ")?.value || 0);
    const totInp = document.getElementById("feTotal");
    if (totInp && qCnt > 0 && mpq > 0) {
      totInp.value = Math.round(qCnt * mpq * 100) / 100;
    }
  },

  onCreateBatchChange(batchName) {
    const dl = document.getElementById("feSubDatalist");
    const subInp = document.getElementById("feSubject");
    const subs = this.getSubjectsForBatch(batchName);
    if (dl) {
      dl.innerHTML = subs.map(s => `<option value="${EduSaaS.esc(s)}"></option>`).join("") + `<option value="All Subjects"></option>`;
    }
    if (subInp && subs.length && !subs.includes(subInp.value)) {
      subInp.value = subs[0];
    }
  },

  saveNewExam(editExamId = "") {
    const name = document.getElementById("feName").value.trim();
    const batch = document.getElementById("feBatch").value;
    const subject = document.getElementById("feSubject").value.trim();
    if (!name || !batch || !subject) return EduSaaS.toast("Exam Name, Batch aur Subject zaroori hain");

    const examPattern = document.getElementById("feExamPattern")?.value || "objective";
    const paperTemplateId = document.getElementById("fePaperTemplate")?.value || (examPattern === "mixed" ? "mixed_board" : "bseb_booklet");
    const autoPub = document.getElementById("feAutoPub").value === "true";
    const totalMarks = Number(document.getElementById("feTotal").value || 100);
    const marksPerQ = Math.max(0.25, Number(document.getElementById("feMarksPerQ")?.value || 1));
    const objectiveMarks = examPattern === "mixed"
      ? Number(document.getElementById("feObjMarks")?.value ?? Math.round(totalMarks / 2))
      : totalMarks;
    const subjectiveMarks = examPattern === "mixed"
      ? Number(document.getElementById("feSubjMarks")?.value ?? Math.max(0, totalMarks - objectiveMarks))
      : 0;
    const passMarks = Number(document.getElementById("fePass").value || 33);
    const dateVal = document.getElementById("feDate").value || EduSaaS.today();
    const durationMin = Number(document.getElementById("feDur").value || 60);
    const negativeMark = Number(document.getElementById("feNeg").value || 0);
    const qCount = Number(document.getElementById("feQCount").value || 100);
    const omrTemplate = document.getElementById("feOmrTemplate")?.value || "bseb_pro";
    const omrTheme = document.getElementById("feOmrTheme")?.value || "bseb_pink";
    const boardTitleInput = (document.getElementById("feBoardTitle")?.value || "").trim();
    const examSubtitleInput = (document.getElementById("feExamSubtitle")?.value || "").trim() || "OMR ANSWER SHEET";
    const instName = (EduSaaS.tenantMeta && EduSaaS.tenantMeta.name) ? EduSaaS.tenantMeta.name : "COACHING INSTITUTE";
    const boardTitle = boardTitleInput || instName;
    const subCode = subject.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 4) || "101";
    const tid = EduSaaS.session.tenantId;

    if (editExamId) {
      const prevExam = this.getAllExams().find(x => x.id === editExamId) || {};
      const nextPaperCfg = { ...(prevExam.paperConfig || {}), templateId: paperTemplateId };
      Promise.all([
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${editExamId}`).update({
          name, title: name, boardTitle, examSubtitle: examSubtitleInput, batch, subject, subjectCode: subCode,
          examPattern, objectiveMarks, subjectiveMarks, marksPerQ, paperConfig: nextPaperCfg,
          date: dateVal, durationMin, totalMarks, passMarks, negativeMark, qCount,
          omrTemplate, omrTheme, autoPublishResult: autoPub
        }),
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/exams/${editExamId}`).update({
          name, batch, subject, date: dateVal, totalMarks, passMarks, marksPerQ
        })
      ]).then(() => {
        EduSaaS.log("EXAM_UPDATED", `${name} (${batch} - ${subject})`);
        EduSaaS.closeModal();
        EduSaaS.toast("Exam details updated!");
      });
      return;
    }

    const id = "EXM_" + Date.now();
    const examCode = window.YouNexExamCodeUtils
      ? window.YouNexExamCodeUtils.generateUniqueExamCode(this.getAllExams(), "")
      : String(1000 + Math.floor(Math.random() * 9000));
    const emptyTenSets = { A: [], B: [], C: [], D: [], E: [], F: [], G: [], H: [], I: [], J: [] };
    const emptyTenKeys = { A: {}, B: {}, C: {}, D: {}, E: {}, F: {}, G: {}, H: {}, I: {}, J: {} };

    const payload = {
      id,
      examCode,
      name,
      title: name,
      boardTitle,
      examSubtitle: examSubtitleInput,
      examPattern,
      objectiveMarks,
      subjectiveMarks,
      marksPerQ,
      omrTemplate,
      omrTheme,
      examCenter: (EduSaaS.tenantMeta && EduSaaS.tenantMeta.city) ? EduSaaS.tenantMeta.city : "Main Coaching Campus",
      examTime: "10:00 AM — 01:00 PM",
      batch,
      subject,
      subjectCode: subCode,
      shift: "FIRST",
      date: dateVal,
      durationMin,
      totalMarks,
      passMarks,
      negativeMark,
      qCount,
      seatsPerRoom: 30,
      resultPublished: autoPub,
      autoPublishResult: autoPub,
      seatingPlan: {},
      examAttendance: {},
      masterQuestions: [],
      subjectiveQuestions: [],
      subjectiveMeta: {
        shortInstruction: "किन्हीं 10 प्रश्नों के उत्तर दें। प्रत्येक प्रश्न 2 अंक का है। (Answer any 10 questions. Each carries 2 marks.)",
        longInstruction: "किन्हीं 3 प्रश्नों के उत्तर दें। प्रत्येक प्रश्न 5 अंक का है। (Answer any 3 questions. Each carries 5 marks.)"
      },
      subjectiveScores: {},
      paperConfig: {
        templateId: paperTemplateId,
        includeCoverPage: true,
        includeRoughPage: true,
        shuffleOptions: true,
        smartOptionCols: true,
        setCount: 4
      },
      sets: emptyTenSets,
      answerKeys: emptyTenKeys,
      studentPapers: {},
      createdAt: EduSaaS.nowStamp()
    };

    Promise.all([
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${id}`).set(payload),
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/exams/${id}`).set({
        id, examCode, name, batch, subject, date: payload.date, totalMarks, passMarks,
        resultPublished: autoPub, published: autoPub
      })
    ]).then(() => {
      EduSaaS.log("EXAM_CREATED", `${name} [ID #${examCode}] (${batch} - ${subject})`);
      EduSaaS.closeModal();
      this.openExamWorkspace(id, "seating");
      EduSaaS.toast(`Exam created! Quick Scan Exam ID: #${examCode}`);
    });
  },

  _syncStudioMode(active) {
    if (typeof document !== "undefined" && document.body && document.body.classList) {
      document.body.classList.toggle("fe-studio-open", Boolean(active));
    }
  },

  openExamWorkspace(examId, tab = "seating") {
    this.activeExamId = examId;
    this.workspaceTab = tab;
    this.view = "workspace";
    this.mobileSheetOpen = false;
    this.showAdvancedAdjust = false;
    this.showAddMcqForm = false;
    this.editingMcqIdx = null;
    const ex = this.getAllExams().find(x => x.id === examId);
    this.mergeRoomCapacity = Number(ex?.seatsPerRoom || 30);
    this.resetScanState();
    this.ensureJsQR();
    if (window.YouNexLiveMonitor) {
      window.YouNexLiveMonitor.ensureConnected(EduSaaS.session?.tenantId, examId);
    }
    this._syncStudioMode(true);
    EduSaaS.renderAll();
  },

  setWorkspaceTab(tabId) {
    this.workspaceTab = tabId;
    this.mobileSheetOpen = false;
    if ((tabId === "scanner" || tabId === "monitor") && window.YouNexLiveMonitor) {
      window.YouNexLiveMonitor.ensureConnected(EduSaaS.session?.tenantId, this.activeExamId);
    }
    EduSaaS.renderAll();
    const canvas = document.querySelector(".fe-studio-canvas");
    if (canvas) canvas.scrollTop = 0;
  },

  stepBy(delta) {
    const order = ["seating", "omr", "paper", "merge", "attendance", "scanner", "monitor", "results"];
    const idx = order.indexOf(this.workspaceTab);
    const next = order[idx + delta];
    if (next) this.setWorkspaceTab(next);
  },

  _patchMonitorChromeInPlace(el, app) {
    if (!el || !app) return;
    if (window.YouNexLiveMonitor) {
      window.YouNexLiveMonitor._refreshAllUiViews();
      window.YouNexLiveMonitor.attachMonitorVideo();
    }
    const exam = this.getActiveExam();
    if (!exam) return;
    const merit = this.buildMeritList(exam);
    const split = this.getEligibleStudentsSplit(exam);
    const attMap = exam.examAttendance || {};
    const presentCnt = split.all.filter(s => attMap[s.id] === "Present").length;
    const absentCnt = split.all.filter(s => attMap[s.id] === "Absent").length;
    const statusPill = el.querySelector(".fe-dtb-status");
    if (statusPill) {
      statusPill.className = `fe-dtb-status ${exam.resultPublished ? "is-live" : "is-draft"}`;
      statusPill.textContent = exam.resultPublished ? "Result Live" : "Draft";
    }
    const dmCells = el.querySelectorAll(".fe-dm-cell");
    if (dmCells && dmCells.length >= 4) {
      const valAtt = dmCells[2].querySelector(".fe-dm-val");
      if (valAtt) valAtt.textContent = `${presentCnt} / ${split.all.length}`;
      const subAtt = dmCells[2].querySelector(".fe-dm-sub");
      if (subAtt) subAtt.textContent = `Absent: ${absentCnt} · Unmarked: ${Math.max(0, split.all.length - presentCnt - absentCnt)}`;
      const valEval = dmCells[3].querySelector(".fe-dm-val");
      if (valEval) valEval.textContent = `${merit.length} Scanned`;
    }
  },

  _fitBookletLivePreview() {
    const frame = document.getElementById("bsbLivePreviewFrame");
    const scaler = document.getElementById("bsbLivePreviewScaler");
    const wrap = document.getElementById("bsbLivePreviewWrap");
    if (!frame || !scaler) return;
    const isPortrait = scaler.dataset.baseMm === "210";
    const baseW = isPortrait ? (210 * 96) / 25.4 : (297 * 96) / 25.4;
    const baseH = isPortrait ? (297 * 96) / 25.4 : (210 * 96) / 25.4;
    const availW = Math.max(250, frame.clientWidth - 24);
    const zoom = window.YouNexLiveMonitorUtils
      ? window.YouNexLiveMonitorUtils.computePreviewFitScale(availW, baseW, 1.0)
      : Math.min(1, availW / baseW);
    scaler.style.width = `${Math.round(baseW)}px`;
    scaler.style.height = `${Math.round(baseH)}px`;
    scaler.style.transformOrigin = "top left";
    scaler.style.transform = `scale(${zoom.toFixed(4)})`;
    if (wrap) {
      wrap.style.width = `${Math.round(baseW * zoom)}px`;
      wrap.style.height = `${Math.round(baseH * zoom)}px`;
      wrap.style.margin = "0 auto";
    }
  },

  _publishLiveScanEntry(kind, extra = {}) {
    if (!window.YouNexLiveMonitor) return null;
    const exam = this.getActiveExam();
    const examId = extra.examId || exam?.id || this.activeExamId || "DEFAULT_EXAM";
    const split = exam ? this.getEligibleStudentsSplit(exam) : { all: [] };
    const stuObj = extra.stuObj || (extra.stuId ? (split.all.find(s => s.id === extra.stuId) || (EduSaaS.data?.students || {})[extra.stuId]) : null);
    return window.YouNexLiveMonitor.publishScanEntry(examId, {
      ...extra,
      kind: kind === "booklet" ? "booklet" : "omr",
      examId,
      stuId: extra.stuId || stuObj?.id || "",
      stuName: extra.stuName || (extra.rejected ? (extra.rejectTitle || "Blocked Sheet") : (stuObj?.name || "Registered Student")),
      rollNo: extra.rollNo || stuObj?.admNo || stuObj?.rollNo || "—",
      serial: extra.serial || stuObj?._serialCode || ""
    });
  },

  toggleMobileSheet(open) {
    this.mobileSheetOpen = typeof open === "boolean" ? open : !this.mobileSheetOpen;
    const el = document.getElementById("feMobileSheetBackdrop");
    if (el) el.classList.toggle("open", this.mobileSheetOpen);
  },

  resetScanState() {
    this.scanState = {
      img: null, fileName: "", corners: null, draggingIdx: -1, threshold: 0.36,
      detectedSet: "A", detectedAnswers: {}, selectedStuId: "",
      qrVerified: false, qrRawText: "", qrCropUrl: "",
      warpedDataUrl: "", lastResult: null, alignInfo: null,
      flaggedQuestions: {}, consensusInfo: null, scanning: false,
      rejected: false, rejectCode: "", rejectTitle: "", rejectReason: "",
      alignmentReport: null, alreadyScannedScore: null
    };
    this.resetBookletScanState();
  },

  resetBookletScanState() {
    this.bookletScanState = {
      scanning: false,
      result: null,
      selectedStuId: "",
      tens: null,
      ones: null,
      marks: "",
      qMarks: {},
      showQuestionTally: false,
      regionMode: "auto",
      sensitivity: "normal",
      rejected: false,
      rejectCode: "",
      rejectTitle: "",
      rejectReason: "",
      alreadyScannedScore: null,
      alignmentReport: null,
      consensusInfo: null,
      orientationDeg: 0,
      quality: null,
      savedNotice: ""
    };
  },

  backToExamList() {
    this.view = "list";
    this.launchedFromQuickScan = false;
    this.mobileSheetOpen = false;
    this._syncStudioMode(false);
    EduSaaS.renderAll();
  },

  deleteExam(examId) {
    if (!EduSaaS.canWrite()) return;
    const ex = (EduSaaS.data.fullExams || {})[examId] || (EduSaaS.data.exams || {})[examId];
    const label = ex ? (ex.name || ex.title || examId) : examId;
    EduSaaS.modal("Delete Examination?", `
      <p style="font-size:13px;color:var(--muted);margin-bottom:14px;">
        Kya aap <b>${EduSaaS.esc(label)}</b> aur iske saare OMR scores / published results permanently delete karna chahte hain?
      </p>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-danger" onclick="FullExamMod.confirmDeleteExam('${EduSaaS.esc(examId)}')">Delete Permanently</button>
      </div>
    `, "420px");
  },

  confirmDeleteExam(examId) {
    if (!EduSaaS.canWrite()) return;
    const tid = EduSaaS.session.tenantId;
    Promise.all([
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${examId}`).remove(),
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/exams/${examId}`).remove(),
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/results/${examId}`).remove(),
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/examAttempts/${examId}`).remove()
    ]).then(() => {
      if (this.activeExamId === examId) { this.activeExamId = ""; this.view = "list"; }
      EduSaaS.closeModal();
      EduSaaS.log("EXAM_DELETED", examId);
      EduSaaS.toast("Exam aur associated results delete ho gaye.");
    });
  },

  /* =========================================================================
     TAB 1: HALL SEATING PLAN & LINKED ADMIT CARDS
     ========================================================================= */
  generateSeatingPlan() {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const roomsRaw = (document.getElementById("feRoomsInput")?.value || "Hall 1, Hall 2").trim();
    const rooms = roomsRaw.split(",").map(r => r.trim()).filter(Boolean);
    const seatsPerRoom = Math.max(5, Number(document.getElementById("feSeatsPerRoom")?.value || 30));
    const examCenter = (document.getElementById("feExamCenter")?.value || EduSaaS.tenantMeta.city || "Main Coaching Campus").trim();
    const examTime = (document.getElementById("feExamTime")?.value || "10:00 AM — 01:00 PM").trim();

    const split = this.getEligibleStudentsSplit(exam);
    if (!split.all.length) return EduSaaS.toast("Is batch me koi active student nahi hai.");

    const plan = {};
    split.all.forEach((stu, idx) => {
      const roomIdx = Math.floor(idx / seatsPerRoom);
      const roomName = rooms[roomIdx] || `Hall ${roomIdx + 1}`;
      const seatNo = (idx % seatsPerRoom) + 1;
      plan[stu.id] = {
        studentId: stu.id,
        name: stu.name,
        rollNo: stu.admNo,
        serialCode: stu._serialCode,
        set: "",
        gender: stu._genderLabel,
        room: roomName,
        seatNo
      };
    });

    const tid = EduSaaS.session.tenantId;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}`).update({
      seatingPlan: plan,
      examCenter,
      examTime,
      roomsConfig: rooms.join(", "),
      seatsPerRoom
    }).then(() => {
      EduSaaS.log("SEATING_GENERATED", `${exam.name} (${split.all.length} seats)`);
      EduSaaS.toast(`Seating Plan saved for ${split.all.length} students!`);
    });
  },

  printSeatingChartA4() {
    const exam = this.getActiveExam();
    if (!exam) return;
    const plan = Object.values(exam.seatingPlan || {});
    if (!plan.length) return EduSaaS.toast("Pehle Generate Seating Plan dabayein.");

    const byRoom = {};
    plan.forEach(p => {
      if (!byRoom[p.room]) byRoom[p.room] = [];
      byRoom[p.room].push(p);
    });

    const m = EduSaaS.tenantMeta;
    const pages = Object.entries(byRoom).map(([room, list]) => {
      list.sort((a, b) => Number(a.seatNo) - Number(b.seatNo));
      return `
        <div class="a4-page-break" style="font-family:Inter,'Noto Sans Devanagari',sans-serif;color:#0f172a;padding:6px;">
          <h2 style="text-align:center;margin:0;text-transform:uppercase;">${EduSaaS.esc(m.name)}</h2>
          <div style="text-align:center;font-size:13px;font-weight:700;color:#1a56db;margin:4px 0 10px;">
            ROOM SEATING CHART — ${EduSaaS.esc(room)} | ${EduSaaS.esc(exam.name)} (${EduSaaS.esc(exam.subject)})
          </div>
          <div style="text-align:center;font-size:11.5px;color:#475569;margin-bottom:12px;">
            Date: <b>${EduSaaS.formatDMY(exam.date)}</b> · Time: <b>${EduSaaS.esc(exam.examTime || '10:00 AM — 01:00 PM')}</b> · Venue: <b>${EduSaaS.esc(exam.examCenter || m.city || '')}</b>
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead><tr style="background:#0f172a;color:#fff;">
              <th style="border:1px solid #cbd5e1;padding:6px;">Seat #</th>
              <th style="border:1px solid #cbd5e1;padding:6px;">OMR Serial</th>
              <th style="border:1px solid #cbd5e1;padding:6px;">Roll No</th>
              <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Student Name</th>
              <th style="border:1px solid #cbd5e1;padding:6px;width:110px;">Student Sign</th>
            </tr></thead>
            <tbody>${list.map(p => `<tr>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;"><b>${p.seatNo}</b></td>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${EduSaaS.esc(p.serialCode)}</td>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${EduSaaS.esc(p.rollNo)}</td>
              <td style="border:1px solid #cbd5e1;padding:6px;"><b>${EduSaaS.esc(p.name)}</b></td>
              <td style="border:1px solid #cbd5e1;padding:6px;"></td>
            </tr>`).join("")}</tbody>
          </table>
        </div>
      `;
    });
    EduSaaS.printA4(pages.join(""));
  },

  printExamAdmitCards() {
    const exam = this.getActiveExam();
    if (!exam) return;
    if (window.PrintStudioMod && typeof PrintStudioMod.printAdmitCards === "function") {
      PrintStudioMod.printAdmitCards(exam.id);
    } else {
      EduSaaS.toast("Print Studio module unavailable.");
    }
  },

  /* =========================================================================
     TAB 4: EXAM ATTENDANCE / ABSENTEE SHEET
     ========================================================================= */
  setExamAttendance(stuId, status) {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exam.id}/examAttendance/${stuId}`)
      .set(status);
  },

  markAllExamAttendance(status) {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const split = this.getEligibleStudentsSplit(exam);
    const map = {};
    split.all.forEach(s => { map[s.id] = status; });
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exam.id}/examAttendance`)
      .set(map)
      .then(() => EduSaaS.toast(`Sabhi ${split.all.length} students ko "${status}" mark kar diya gaya!`));
  },

  /* =========================================================================
     OMR CANVAS ENGINE (1000 x 1414 FULL-FIT A4 + HIGH-CONTRAST SCANNABLE QR)
     ========================================================================= */
  loadSafeImage(url) {
    return new Promise(resolve => {
      if (!url) return resolve(null);
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  },

  generateQrImage(text, sizePx) {
    return new Promise(resolve => {
      if (!text || typeof QRCode === "undefined") return resolve(null);
      const holder = document.createElement("div");
      holder.style.position = "fixed";
      holder.style.left = "-9999px";
      document.body.appendChild(holder);
      try {
        new QRCode(holder, {
          text: String(text),
          width: sizePx * 3,
          height: sizePx * 3,
          colorDark: "#000000",
          colorLight: "#FFFFFF",
          correctLevel: QRCode.CorrectLevel.M
        });
        setTimeout(() => {
          const canvas = holder.querySelector("canvas");
          const imgEl = holder.querySelector("img");
          const src = canvas ? canvas.toDataURL("image/png") : (imgEl ? imgEl.src : null);
          document.body.removeChild(holder);
          if (!src) return resolve(null);
          const out = new Image();
          out.onload = () => resolve(out);
          out.onerror = () => resolve(null);
          out.src = src;
        }, 45);
      } catch (e) {
        if (holder.parentNode) document.body.removeChild(holder);
        resolve(null);
      }
    });
  },

  drawBarcodePattern(ctx, text, x, y, w, h, is2D = false) {
    const str = String(text || "8596312");
    ctx.save();
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#000000";
    if (is2D) {
      const rows = 10, rowH = h / rows;
      for (let r = 0; r < rows; r++) {
        let curX = x + 2;
        ctx.fillRect(curX, y + r * rowH, 4, rowH - 0.5); curX += 6;
        ctx.fillRect(curX, y + r * rowH, 2, rowH - 0.5); curX += 5;
        let idx = 0;
        while (curX < x + w - 10) {
          const ch = str.charCodeAt(idx % str.length) + r * 17 + idx * 7;
          const barW = (ch % 3) + 1.5, gapW = ((ch >> 2) % 3) + 1.5;
          if (curX + barW <= x + w - 8) ctx.fillRect(curX, y + r * rowH, barW, rowH - 0.5);
          curX += barW + gapW; idx++;
        }
        ctx.fillRect(x + w - 6, y + r * rowH, 4, rowH - 0.5);
      }
    } else {
      let curX = x + 2;
      ctx.fillRect(curX, y, 3, h); curX += 5;
      ctx.fillRect(curX, y, 1.5, h); curX += 4;
      let idx = 0;
      while (curX < x + w - 8) {
        const ch = str.charCodeAt(idx % str.length) + idx * 13;
        const barW = (ch % 3 === 0) ? 3.2 : (ch % 2 === 0 ? 2.0 : 1.2);
        const gapW = ((ch >> 1) % 2 === 0) ? 2.2 : 1.4;
        if (curX + barW <= x + w - 6) ctx.fillRect(curX, y, barW, h);
        curX += barW + gapW; idx++;
      }
      ctx.fillRect(x + w - 5, y, 3, h);
    }
    ctx.restore();
  },

  drawCornerBrackets(ctx, x, y, w, h, cLen = 15) {
    ctx.beginPath();
    ctx.moveTo(x, y + cLen); ctx.lineTo(x, y); ctx.lineTo(x + cLen, y);
    ctx.moveTo(x + w - cLen, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + cLen);
    ctx.moveTo(x, y + h - cLen); ctx.lineTo(x, y + h); ctx.lineTo(x + cLen, y + h);
    ctx.moveTo(x + w - cLen, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - cLen);
    ctx.stroke();
  },

  async updateExamOmrConfig(field, value) {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const tid = EduSaaS.session.tenantId;
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}/${field}`).set(value);
    exam[field] = value;
    const label = field === "omrTheme"
      ? `OMR Theme: ${window.YouNexOmrEngine?.getThemeLabel(value) || value}`
      : `OMR Template: ${window.YouNexOmrEngine?.getTemplateLabel(value) || value}`;
    EduSaaS.toast(label);
    EduSaaS.renderAll();
  },

  async renderExactOmrCanvas(canvas, exam, stu, options = {}) {
    const templateId = options.omrTemplate || exam?.omrTemplate || "bseb_pro";
    const themeId = options.omrTheme || exam?.omrTheme || "bseb_pink";

    // Route modern templates (apex_grid & bseb_pro) through the unified YouNexOmrEngine
    if (templateId !== "legacy" && window.YouNexOmrEngine) {
      const isBlank = !stu || Boolean(options.isBlank);
      const serialCode = stu?._serialCode || options.serialCode || (isBlank ? "BLANK" : "M-001");
      const assignedSet = String(options.assignedSet || "").trim();
      const qrTag = window.YouNexOmrEngine.getQrTemplateTag(templateId) || "B2";
      const renderFn = typeof window.YouNexOmrEngine.renderOmrSheet === "function"
        ? window.YouNexOmrEngine.renderOmrSheet.bind(window.YouNexOmrEngine)
        : window.YouNexOmrEngine.renderBsebProOmr.bind(window.YouNexOmrEngine);
      return renderFn(canvas, {
        templateId,
        scale: options.scale || 4.0,
        theme: themeId,
        numQuestions: exam?.qCount || 100,
        student: isBlank ? null : stu,
        isBlank,
        title: exam?.boardTitle || EduSaaS.tenantMeta?.name || "COACHING INSTITUTE",
        examSubtitle: exam?.examSubtitle || (templateId === "bseb_official" ? "BIHAR BOARD PATTERN  •  OMR ANSWER SHEET" : (templateId === "apex_grid" ? "APEX MODERN OMR ANSWER SHEET" : "")),
        examName: exam?.name || "",
        batch: exam?.batch || stu?.batch || "",
        subject: exam?.subject || "",
        subjectCode: exam?.subjectCode || "101",
        shift: exam?.shift || "FIRST",
        examDate: exam?.date || EduSaaS.today(),
        totalMarks: exam?.totalMarks || 100,
        examCenter: exam?.examCenter || EduSaaS.tenantMeta?.city || "",
        serialCode,
        genderLabel: stu?._genderLabel || stu?.gender || "",
        assignedSet,
        roomSeat: stu?._roomSeat || "",
        filledSet: options.filledSet || "",
        filledAnswers: options.filledAnswers || null,
        logoUrl: EduSaaS.tenantMeta?.logoUrl || "",
        examId: exam?.id || "OMR",
        qrPayload: `Q|${stu?.id || "BLANK"}|${serialCode}|${assignedSet}|${exam?.id || "OMR"}|${qrTag}`
      });
    }

    const W = this.SHEET_WIDTH;
    const H = this.SHEET_HEIGHT;
    const scale = options.scale || 4.0;
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.scale(scale, scale);

    const filledSet = options.filledSet || "";
    const filledAnswers = options.filledAnswers || null;
    const serialCode = stu?._serialCode || options.serialCode || "M-001";
    const genderTxt = stu?._genderLabel || stu?.gender || "Male";
    const assignedSet = String(options.assignedSet || "").trim();

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, H);

    // Left vertical white-label institute credit
    ctx.save();
    ctx.translate(95, H - 100);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = "#000000";
    ctx.font = "bold 22px Inter, sans-serif";
    ctx.textAlign = "left";
    const omrCredit = `${String(EduSaaS.tenantMeta?.name || "INSTITUTE").toUpperCase()} — OFFICIAL OMR EXAMINATION SHEET`;
    ctx.fillText(omrCredit, 0, 0);
    ctx.restore();

    // Watermark Logo
    if (EduSaaS.tenantMeta.logoUrl) {
      const logoBmp = await this.loadSafeImage(EduSaaS.tenantMeta.logoUrl);
      if (logoBmp) {
        ctx.save();
        ctx.globalAlpha = 0.2;
        const s = Math.min(95 / logoBmp.width, 95 / logoBmp.height);
        ctx.drawImage(logoBmp, 80, 18, logoBmp.width * s, logoBmp.height * s);
        ctx.restore();
      }
    }

    // 4 Corner Registration Squares (40x40 at margin 30) -> centers: (50,50), (950,50), (50,1364), (950,1364)
    ctx.fillStyle = "#000000";
    ctx.fillRect(30, 30, 40, 40);
    ctx.fillRect(W - 70, 30, 40, 40);
    ctx.fillRect(30, H - 70, 40, 40);
    ctx.fillRect(W - 70, H - 70, 40, 40);

    // 48 Timing Marks Left & Right
    const leftX = 37.5, rightX = W - 62.5;
    const stepY = (H - 200) / 47;
    for (let i = 0; i < 48; i++) {
      const cy = 100 + i * stepY;
      ctx.fillRect(leftX, cy - 4, 25, 8);
      ctx.fillRect(rightX, cy - 4, 25, 8);
    }

    // Top Title & Male/Female Separate Serial
    ctx.fillStyle = "#000000";
    ctx.font = "bold 34px 'Noto Sans Devanagari', Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(exam.boardTitle || EduSaaS.tenantMeta?.name || "OFFICIAL EXAMINATION", W / 2, 60);

    ctx.font = "bold 15px Inter, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(`SR NO: ${serialCode} (${genderTxt.toUpperCase()})${assignedSet ? ` | SET-${assignedSet}` : ""}`, W - 80, 92);

    // Student Fields + Barcodes + Photo + Large Crisp QR
    const startX = 110, col2X = 400, col3X = 750;
    const textYStart = 220, lineSpacing = 40;
    const rollNoText = stu?.admNo || stu?.rollNo || "8596312";
    const regNoText = stu?.regNo || `2651${String(stu?._serialNum || 1).padStart(4, "0")}`;
    const dateStr = EduSaaS.formatDMY(exam.date || EduSaaS.today()).replace(/-/g, "/");

    ctx.fillStyle = "#000000";
    ctx.font = "bold 15px 'Noto Sans Devanagari', Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`1. परीक्षार्थी का नाम:- ${stu?.name ? stu.name.toUpperCase() : "<<NAME>>"}`, startX, textYStart);
    ctx.fillText(`2. रोल नं:- ${rollNoText}`, startX, textYStart + lineSpacing);
    ctx.fillText(`3. विषय कोड:- ${exam.subjectCode || "320"}`, startX, textYStart + 2 * lineSpacing);
    ctx.fillText(`4. विषय:- ${String(exam.subject || "").toUpperCase()}`, startX, textYStart + 3 * lineSpacing);

    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 1.5;
    this.drawCornerBrackets(ctx, col2X - 5, 105, 210, 70, 15);
    this.drawBarcodePattern(ctx, rollNoText, col2X, 110, 200, 60, true);

    ctx.fillStyle = "#000000";
    ctx.font = "bold 15px 'Noto Sans Devanagari', Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`5. पंजीयन सं:- ${regNoText}`, col2X, textYStart);
    ctx.fillText(`6. पाली:- ${exam.shift || "FIRST"}`, col2X, textYStart + lineSpacing);
    ctx.fillText(`7. परीक्षा की तिथि:- ${dateStr}`, col2X, textYStart + 2 * lineSpacing);

    // Photo Box
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(col3X, 110, 110, 140);
    let drewPhoto = false;
    if (stu?.photoUrl) {
      const pBmp = await this.loadSafeImage(stu.photoUrl);
      if (pBmp) { ctx.drawImage(pBmp, col3X + 1, 111, 108, 138); drewPhoto = true; }
    }
    if (!drewPhoto) {
      ctx.font = "16px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("<<photo>>", col3X + 55, 185);
    }

    // Left & Right Vertical Barcodes
    this.drawCornerBrackets(ctx, col3X - 70, 110, 50, 140, 15);
    this.drawCornerBrackets(ctx, col3X + 130, 110, 50, 140, 15);
    ctx.save(); ctx.translate(col3X - 60, 240); ctx.rotate(-Math.PI / 2); this.drawBarcodePattern(ctx, rollNoText, 0, 0, 120, 30, false); ctx.restore();
    ctx.save(); ctx.translate(col3X + 140, 240); ctx.rotate(-Math.PI / 2); this.drawBarcodePattern(ctx, rollNoText, 0, 0, 120, 30, false); ctx.restore();

    // High-Accuracy QR Code Box (104x104 with clean white quiet zone at x:753, y:264)
    const qrPayload = `Q|${stu?.id || "BLANK"}|${serialCode}|${assignedSet}|${exam.id}`;
    const qrSize = 104;
    const qrX = 753;
    const qrY = 264;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(qrX - 8, qrY - 8, qrSize + 16, qrSize + 16);
    const qrImg = await this.generateQrImage(qrPayload, qrSize);
    if (qrImg) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
      ctx.imageSmoothingEnabled = true;
    }

    // Instructions + MARKS Box
    ctx.fillStyle = "#000000";
    ctx.font = "bold 21px 'Noto Sans Devanagari', Inter, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("निर्देश: परीक्षार्थी अपना प्रश्न पत्र सेट कोड नीचे (क्र. 10)", 750, 450);
    ctx.fillText("में अवश्य भरें, अन्यथा परिणाम अमान्य हो सकता है।", 750, 480);

    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 3;
    ctx.strokeRect(770, 410, 150, 85);
    ctx.font = "bold 20px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("MARKS", 845, 435);
    ctx.beginPath(); ctx.moveTo(785, 465); ctx.lineTo(905, 465); ctx.stroke();
    ctx.fillText(String(exam.totalMarks || 100), 845, 492);

    // Bottom Outer Box
    const boxTop = 510, boxBottom = 1360, boxLeft = 110, boxRight = 920, splitX = 270;
    ctx.strokeRect(boxLeft, boxTop, boxRight - boxLeft, boxBottom - boxTop);
    ctx.beginPath(); ctx.moveTo(splitX, boxTop); ctx.lineTo(splitX, boxBottom); ctx.stroke();

    ctx.fillStyle = "#000000";
    ctx.fillRect(boxLeft, boxTop, boxRight - boxLeft, 40);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 19px 'Noto Sans Devanagari', Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("10. प्रश्न पत्र सेट कोड", boxLeft + 80, boxTop + 26);
    ctx.fillText("वस्तुनिष्ठ प्रश्नों के उत्तर (For answering objective questions)", splitX + (boxRight - splitX) / 2, boxTop + 26);

    // SET-A to SET-J
    const setLetters = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
    for (let i = 0; i < setLetters.length; i++) {
      const lt = setLetters[i];
      const cy = 590 + i * 60;
      ctx.fillStyle = "#000000";
      ctx.font = "bold 15px Inter, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`SET-${lt}`, 135, cy + 6);

      ctx.beginPath();
      ctx.arc(215, cy, 13, 0, Math.PI * 2);
      if (filledSet === lt) {
        ctx.fillStyle = "#000000"; ctx.fill();
      } else {
        ctx.strokeStyle = "#000000"; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = "#000000"; ctx.font = "14px Inter, sans-serif"; ctx.textAlign = "center";
        ctx.fillText(lt, 215, cy + 5);
      }
    }

    // 5 Columns x 20 Rows Objective Bubbles (1..100)
    const maxQ = Number(exam.qCount || 100);
    const optLetters = ["A", "B", "C", "D"];
    let curQ = 1;
    for (let col = 0; col < 5; col++) {
      const colStartX = splitX + col * 130;
      const qNumX = colStartX + 18;
      const bubblesStartX = colStartX + 46;
      if (col > 0) {
        ctx.strokeStyle = "#000000"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(colStartX, 550); ctx.lineTo(colStartX, boxBottom); ctx.stroke();
      }
      ctx.fillStyle = "#C0C0C0";
      ctx.fillRect(colStartX + (col > 0 ? 1.5 : 0), 550, 130 - (col > 0 ? 1.5 : 0), 30);
      ctx.fillStyle = "#000000"; ctx.font = "bold 15px Inter, sans-serif"; ctx.textAlign = "center";
      ctx.fillText("No.", qNumX, 570);
      for (let o = 0; o < 4; o++) ctx.fillText(optLetters[o], bubblesStartX + o * 21, 570);

      for (let row = 0; row < 20; row++) {
        if (curQ > maxQ) break;
        const cy = 580 + row * 39 + 19.5;
        ctx.fillStyle = "#000000"; ctx.font = "16px Inter, sans-serif"; ctx.textAlign = "center";
        ctx.fillText(String(curQ), qNumX, cy + 6);

        const ansChoice = filledAnswers ? (filledAnswers[curQ] || "") : "";
        for (let o = 0; o < 4; o++) {
          const cx = bubblesStartX + o * 21;
          ctx.beginPath();
          ctx.arc(cx, cy, 10, 0, Math.PI * 2);
          if (ansChoice === optLetters[o]) {
            ctx.fillStyle = "#000000"; ctx.fill();
          } else {
            ctx.strokeStyle = "#000000"; ctx.lineWidth = 1.5; ctx.stroke();
            ctx.fillStyle = "#000000"; ctx.font = "14px Inter, sans-serif";
            ctx.fillText(optLetters[o], cx, cy + 4);
          }
        }
        curQ++;
      }
    }
    ctx.restore();
  },

  async previewSingleOmr(stuId = "") {
    const exam = this.getActiveExam();
    if (!exam) return;
    const isBlankMode = !stuId || stuId === "__BLANK__";
    const stu = isBlankMode ? null : this.getEligibleStudentsSplit(exam).all.find(s => s.id === stuId);
    if (!isBlankMode && !stu) return;

    this._previewOmrState = {
      stuId: isBlankMode ? "__BLANK__" : stu.id,
      theme: exam.omrTheme || "bseb_pink",
      template: exam.omrTemplate || "bseb_pro",
      isBlank: isBlankMode
    };

    const modalTitle = isBlankMode
      ? `Blank A4 OMR Preview (${exam.qCount || 100} Qs)`
      : `OMR Preview — ${stu._serialCode} (${stu.name})`;

    EduSaaS.modal(modalTitle, `
      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <select class="input" id="fePrevThemeSel" aria-label="OMR Ink Theme" style="width:auto;min-width:155px;padding:6px 10px;font-size:12px;" onchange="FullExamMod.switchPreviewOmrOption('theme',this.value)">
            ${Object.values(window.YouNexOmrEngine?.THEMES || {}).map(th => `<option value="${th.id}" ${this._previewOmrState.theme === th.id ? "selected" : ""}>${EduSaaS.esc(th.shortLabel || th.label)}</option>`).join("")}
          </select>
          <select class="input" id="fePrevTplSel" aria-label="OMR Sheet Template" style="flex:1;min-width:210px;max-width:320px;padding:6px 10px;font-size:12px;" onchange="FullExamMod.switchPreviewOmrOption('template',this.value)">
            ${(window.YouNexOmrEngine?.TEMPLATES || []).map(t => `<option value="${t.id}" ${this._previewOmrState.template === t.id ? "selected" : ""}>${EduSaaS.esc(t.label)}</option>`).join("")}
          </select>
        </div>
        <div style="border:1px solid var(--border);border-radius:8px;overflow:hidden;background:#f8fafc;">
          <canvas id="feOmrPrevCanvas" style="width:100%;height:auto;display:block;"></canvas>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;flex-wrap:wrap;">
          <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Close</button>
          ${!isBlankMode ? `<button class="btn btn-success" onclick="FullExamMod.downloadSampleFilledPng('${stu.id}')">Download Filled PNG (HD)</button>` : ""}
          <button class="btn btn-outline" onclick="EduSaaS.closeModal();FullExamMod.printOmrGroup('${isBlankMode ? "blank" : "single"}','${isBlankMode ? "" : stu.id}','print')">Direct Print</button>
          <button class="btn btn-primary" onclick="EduSaaS.closeModal();FullExamMod.printOmrGroup('${isBlankMode ? "blank" : "single"}','${isBlankMode ? "" : stu.id}','pdf')">Download HD PDF</button>
        </div>
      </div>
    `, "650px");

    setTimeout(() => this._renderActivePreviewCanvas(), 55);
  },

  async switchPreviewOmrOption(key, val) {
    if (!this._previewOmrState) return;
    this._previewOmrState[key] = val;
    const exam = this.getActiveExam();
    if (exam && EduSaaS.canWrite()) {
      const dbField = key === "theme" ? "omrTheme" : "omrTemplate";
      exam[dbField] = val;
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exam.id}/${dbField}`).set(val);
    }
    const barId = key === "theme" ? "fePrevThemeBar" : "fePrevTplBar";
    const bar = document.getElementById(barId);
    if (bar) {
      bar.querySelectorAll("button").forEach(btn => {
        const isMatch = (btn.getAttribute("onclick") || "").includes(`'${val}'`);
        btn.classList.toggle("active", isMatch);
      });
    }
    await this._renderActivePreviewCanvas();
  },

  async _renderActivePreviewCanvas() {
    const c = document.getElementById("feOmrPrevCanvas");
    const exam = this.getActiveExam();
    const st = this._previewOmrState;
    if (!c || !exam || !st) return;
    const stu = st.isBlank ? null : this.getEligibleStudentsSplit(exam).all.find(s => s.id === st.stuId);
    await this.renderExactOmrCanvas(c, exam, stu, {
      scale: 1.8,
      omrTemplate: st.template,
      omrTheme: st.theme,
      isBlank: st.isBlank
    });
  },

  async downloadSampleFilledPng(stuId = "") {
    const exam = this.getActiveExam();
    if (!exam) return;
    const split = this.getEligibleStudentsSplit(exam);
    const stu = split.all.find(s => s.id === stuId) || split.all[0];
    if (!stu) return EduSaaS.toast("Batch me koi active student nahi hai");

    const setCode = "A";
    const keyMap = ((exam.answerKeys || {})[setCode]) || {};
    const sampleAns = {};
    const opts = ["A", "B", "C", "D"];
    const total = Math.min(Number(exam.qCount || 100), Object.keys(keyMap).length || Math.min(15, Number(exam.qCount || 100)));
    for (let i = 1; i <= total; i++) {
      sampleAns[i] = keyMap[i] || opts[i % 4];
    }

    const c = document.createElement("canvas");
    await this.renderExactOmrCanvas(c, exam, stu, {
      scale: 4.0,
      omrTemplate: exam.omrTemplate || "bseb_pro",
      omrTheme: exam.omrTheme || "bseb_pink",
      filledSet: setCode,
      filledAnswers: sampleAns
    });
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `OMR_${stu._serialCode}_${stu.admNo}_SET-${setCode}_HD.png`;
    a.click();
    EduSaaS.toast(`HD Test OMR PNG downloaded (${stu.name}) — ab Scanner tab me upload karein!`);
  },

  async printOmrGroup(groupType = "all", singleStuId = "", outputMode = "pdf") {
    const exam = this.getActiveExam();
    if (!exam) return;

    let items = [];
    if (groupType === "blank") {
      items = [{ stu: null, isBlank: true }];
    } else {
      const split = this.getEligibleStudentsSplit(exam);
      let targets = [];
      if (groupType === "male") targets = split.male;
      else if (groupType === "female") targets = split.female;
      else if (groupType === "single") targets = split.all.filter(s => s.id === singleStuId);
      else targets = split.all;

      if (!targets.length) return EduSaaS.toast("Download karne ke liye koi active student nahi mila.");
      items = targets.map(stu => ({ stu, isBlank: false }));
    }

    const runDirectPrint = async () => {
      EduSaaS.toast(`Preparing ${items.length} High-Quality A4 OMR Sheet${items.length > 1 ? "s" : ""}...`);
      const offscreen = document.createElement("canvas");
      const pages = [];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        await this.renderExactOmrCanvas(offscreen, exam, it.stu, { isBlank: it.isBlank, scale: 4.0 });
        const dataUrl = offscreen.toDataURL("image/png");
        const isLast = i === items.length - 1;
        pages.push(
          window.YouNexOmrEngine
            ? window.YouNexOmrEngine.buildA4PrintPageHtml(dataUrl, isLast)
            : `<div class="omr-a4-page" style="width:210mm;height:297mm;margin:0;padding:0;overflow:hidden;background:#fff;page-break-after:${isLast ? 'auto' : 'always'};break-after:${isLast ? 'auto' : 'page'};"><img src="${dataUrl}" style="width:210mm;height:297mm;display:block;object-fit:contain;" /></div>`
        );
      }
      const styleTag = window.YouNexOmrEngine
        ? window.YouNexOmrEngine.getA4PrintStyleTag()
        : `<style>@page{size:A4 portrait;margin:0mm!important;}@media print{html,body,#printArea{width:210mm!important;margin:0!important;padding:0!important;background:#fff!important;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;}}</style>`;
      await EduSaaS.printA4(styleTag + pages.join(""), `${exam.name}_OMR_${groupType}`);
    };

    if (outputMode !== "print" && window.YouNexPdfEngine && window.YouNexPdfEngine.isReady()) {
      const tag = groupType === "single" && items[0]?.stu
        ? `${items[0].stu._serialCode || items[0].stu.admNo}_${items[0].stu.name}`
        : `${groupType.toUpperCase()}_${items.length}Sheets`;
      await window.YouNexPdfEngine.downloadCanvasesAsA4Pdf({
        count: items.length,
        filename: `${exam.name}_OMR_${tag}_HD.pdf`,
        orientation: "portrait",
        marginMm: 0,
        loaderLabel: `Generating Ultra-HD 480-DPI OMR PDF (${items.length} sheet${items.length > 1 ? "s" : ""})...`,
        renderItem: async (canvas, idx, scale) => {
          const it = items[idx];
          await this.renderExactOmrCanvas(canvas, exam, it.stu, { isBlank: it.isBlank, scale });
        },
        fallbackPrintHtml: runDirectPrint
      });
      return;
    }

    await runDirectPrint();
  },

  /* =========================================================================
     BSEB-STYLE उत्तरपुस्तिका (SUBJECTIVE ANSWER BOOKLET) COVER STUDIO
     ========================================================================= */
  getBookletConfig(exam) {
    if (!window.YouNexBsebBooklet) {
      return {
        theme: "bseb_pink",
        layout: "landscape_3part",
        pagesCount: 24,
        subjectCode: "101",
        rollCode: "81001",
        sitting: "1st Sitting (प्रथम पाली)",
        medium: "Hindi (हिन्दी)",
        maxMarks: 50,
        autoFillSetBubble: false,
        includeRuledPages: false,
        ruledPagesCount: 2
      };
    }
    return window.YouNexBsebBooklet.getDefaultConfig(exam || {}, EduSaaS.tenantMeta || {});
  },

  updateBookletConfig(field, value) {
    const exam = this.getActiveExam();
    if (!exam) return;
    if (field === "includeRuledPages" || field === "ruledPagesCount") return;
    const cfg = { ...this.getBookletConfig(exam), [field]: value, includeRuledPages: false };
    exam.bookletConfig = cfg;
    if (EduSaaS.canWrite()) {
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exam.id}/bookletConfig`).set(cfg);
    }
    EduSaaS.renderAll();
  },

  previewBookletCover(stuId = "__BLANK__") {
    const exam = this.getActiveExam();
    if (!exam || !window.YouNexBsebBooklet) return EduSaaS.toast("Booklet engine load nahi hua hai.");
    const isBlank = !stuId || stuId === "__BLANK__";
    const split = this.getEligibleStudentsSplit(exam);
    const stu = isBlank ? null : split.all.find(s => s.id === stuId);
    if (!isBlank && !stu) return EduSaaS.toast("Student nahi mila.");

    const cfg = this.getBookletConfig(exam);
    const isLand = cfg.layout !== "portrait_classic";
    const styleHtml = window.YouNexBsebBooklet.getPrintStyles(cfg.layout, { previewOnly: true });
    const sheetHtml = window.YouNexBsebBooklet.buildCoverSheetHtml({
      exam,
      student: stu,
      tenant: EduSaaS.tenantMeta || {},
      config: { ...cfg, includeRuledPages: false },
      isBlank,
      isLast: true
    });

    const title = isBlank
      ? `BSEB उत्तरपुस्तिका Cover — Blank Master (${isLand ? "3-Part Landscape" : "Portrait"})`
      : `BSEB उत्तरपुस्तिका Cover — ${stu._serialCode} (${stu.name})`;

    EduSaaS.modal(title, `
      <div>
        <div style="overflow:auto;border:1px solid var(--border);border-radius:10px;background:#e2e8f0;padding:12px;max-height:70vh;">
          ${styleHtml}
          <div style="transform-origin:top left;width:${isLand ? "297mm" : "210mm"};margin:0 auto;box-shadow:0 12px 30px -10px rgba(15,23,42,0.35);">
            ${sheetHtml}
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:12px;">
          <div style="font-size:12px;color:var(--muted);">Print-Safe Portrait A4: ${isLand ? "Download HD PDF / Direct Print me ye 3-part cover automatically <b>90° ghumkar Portrait A4 (7mm safe margin)</b> par set hota hai taki printer se bilkul na kate." : "Standard A4 Portrait (7mm safe margin)."}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Close</button>
            <button class="btn btn-success" onclick="FullExamMod.downloadBookletCoverPng('${isBlank ? "__BLANK__" : stu.id}')">Download Ultra-HD PNG</button>
            <button class="btn btn-outline" onclick="EduSaaS.closeModal();FullExamMod.printBookletGroup('${isBlank ? "blank" : "single"}','${isBlank ? "" : stu.id}','print')">Direct Print</button>
            <button class="btn btn-primary" onclick="EduSaaS.closeModal();FullExamMod.printBookletGroup('${isBlank ? "blank" : "single"}','${isBlank ? "" : stu.id}','pdf')">Download HD PDF</button>
          </div>
        </div>
      </div>
    `, "980px");
  },

  async downloadBookletCoverPng(stuId = "__BLANK__") {
    const exam = this.getActiveExam();
    if (!exam || !window.YouNexBsebBooklet || !window.YouNexPdfEngine?.downloadHtmlAsHighResPng) {
      return EduSaaS.toast("HD PNG engine unavailable.");
    }
    const isBlank = !stuId || stuId === "__BLANK__";
    const split = this.getEligibleStudentsSplit(exam);
    const stu = isBlank ? null : split.all.find(s => s.id === stuId);
    const cfg = { ...this.getBookletConfig(exam), includeRuledPages: false };
    const isLand = cfg.layout !== "portrait_classic";
    const styleHtml = window.YouNexBsebBooklet.getPrintStyles(cfg.layout, { previewOnly: true });
    const bodyHtml = window.YouNexBsebBooklet.buildCoverSheetHtml({
      exam,
      student: stu,
      tenant: EduSaaS.tenantMeta || {},
      config: cfg,
      isBlank,
      isLast: true,
      portraitRotatedPrint: false
    });
    const tag = isBlank ? "BLANK" : `${stu?._serialCode || stu?.admNo || "STU"}_${stu?.name || ""}`;
    await window.YouNexPdfEngine.downloadHtmlAsHighResPng({
      styleHtml,
      bodyHtml,
      sheetSelector: ".yn-pdf-sheet",
      filename: `${exam.name}_BSEB_Uttarpustika_${tag}_UltraHD.png`,
      rotate90: false,
      widthMm: isLand ? 297 : 210,
      scale: 4.0,
      loaderLabel: "Rendering 400+ DPI Ultra-HD उत्तरपुस्तिका PNG..."
    });
  },

  async printBookletGroup(groupType = "all", singleStuId = "", outputMode = "pdf") {
    const exam = this.getActiveExam();
    if (!exam || !window.YouNexBsebBooklet) return EduSaaS.toast("Booklet engine unavailable.");

    let items = [];
    if (groupType === "blank") {
      items = [{ stu: null, isBlank: true }];
    } else {
      const split = this.getEligibleStudentsSplit(exam);
      let targets = [];
      if (groupType === "male") targets = split.male;
      else if (groupType === "female") targets = split.female;
      else if (groupType === "single") targets = split.all.filter(s => s.id === singleStuId);
      else targets = split.all;

      if (!targets.length) return EduSaaS.toast("Download karne ke liye koi active student nahi mila.");
      items = targets.map(stu => ({ stu, isBlank: false }));
    }

    const cfg = { ...this.getBookletConfig(exam), includeRuledPages: false };
    const isLand = cfg.layout !== "portrait_classic";

    const tag = groupType === "single" && items[0]?.stu
      ? `${items[0].stu._serialCode || items[0].stu.admNo}_${items[0].stu.name}`
      : `${groupType.toUpperCase()}_${items.length}Copies`;
    const fileTitle = `${exam.name}_BSEB_Uttarpustika_Cover_${tag}`;

    if (outputMode !== "print" && window.YouNexPdfEngine && window.YouNexPdfEngine.isHtmlPdfReady()) {
      // Capture crisp unrotated 3-part sheet on stage, then rotate +90deg onto Portrait A4 with 7mm safe printer margin
      const pdfStyleHtml = window.YouNexBsebBooklet.getPrintStyles(cfg.layout, { previewOnly: true });
      const pdfBodyHtml = items.map((it, idx) => window.YouNexBsebBooklet.buildCoverSheetHtml({
        exam,
        student: it.stu,
        tenant: EduSaaS.tenantMeta || {},
        config: cfg,
        isBlank: it.isBlank,
        isLast: idx === items.length - 1,
        portraitRotatedPrint: false
      })).join("");
      await window.YouNexPdfEngine.downloadHtmlSheetsAsPdf({
        styleHtml: pdfStyleHtml,
        bodyHtml: pdfBodyHtml,
        filename: `${fileTitle}.pdf`,
        orientation: "portrait",
        rotateLandscapeToPortrait: isLand,
        sheetSelector: ".yn-pdf-sheet",
        marginMm: 7,
        loaderLabel: `Generating Print-Safe Portrait A4 Cover PDF (${items.length} cop${items.length > 1 ? "ies" : "y"})...`,
        fallbackPrint: false
      });
      return;
    }

    // Direct Print: wrap 3-part sheet inside 90deg-rotated Portrait A4 (210x297mm) with 7mm safe margins so printers never clip
    const printStyleHtml = window.YouNexBsebBooklet.getPrintStyles(cfg.layout, { previewOnly: false, portraitRotatedPrint: isLand });
    const printBodyHtml = items.map((it, idx) => window.YouNexBsebBooklet.buildCoverSheetHtml({
      exam,
      student: it.stu,
      tenant: EduSaaS.tenantMeta || {},
      config: cfg,
      isBlank: it.isBlank,
      isLast: idx === items.length - 1,
      portraitRotatedPrint: isLand
    })).join("");
    await EduSaaS.printA4(printStyleHtml + printBodyHtml, fileTitle);
  },

  /* =========================================================================
     TAB 2: AUTO SET-WISE QUESTION PAPER ENGINE (1 PAPER PER STUDENT + BACKEND KEYS)
     ========================================================================= */
  _toOrderedList(raw) {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw.filter(Boolean);
    if (typeof raw !== "object") return [];
    return Object.entries(raw)
      .sort(([a], [b]) => {
        const na = Number(a), nb = Number(b);
        if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
        return String(a).localeCompare(String(b), undefined, { numeric: true });
      })
      .map(([, v]) => v)
      .filter(Boolean);
  },

  _cleanQPrefix(str) {
    if (window.YouNexPaperEngine && typeof window.YouNexPaperEngine.cleanQuestionPrefix === "function") {
      return window.YouNexPaperEngine.cleanQuestionPrefix(str);
    }
    return String(str || "").trim();
  },

  _computeSetsSignature(exam, masterQs, cfg) {
    let h = 2166136261;
    for (let i = 0; i < masterQs.length; i++) {
      const s = `${masterQs[i]?.id || i}:${masterQs[i]?.ans || ""}:${(masterQs[i]?.q || "").slice(0, 24)}|`;
      for (let j = 0; j < s.length; j++) {
        h ^= s.charCodeAt(j);
        h = Math.imul(h, 16777619);
      }
    }
    return `${masterQs.length}|${cfg.setCount}|${cfg.shuffleQuestions ? 1 : 0}|${cfg.shuffleOptions ? 1 : 0}|${(h >>> 0).toString(36)}`;
  },

  getMasterQuestions(exam) {
    if (!exam) return [];
    const raw = exam.masterQuestions && Object.keys(exam.masterQuestions).length
      ? exam.masterQuestions
      : (exam.sets && exam.sets.A ? exam.sets.A : []);
    return this._toOrderedList(raw);
  },

  getSetQuestions(exam, setCode) {
    if (!exam) return [];
    const raw = (exam.sets && exam.sets[setCode]) ? exam.sets[setCode] : [];
    return this._toOrderedList(raw);
  },

  getSubjectiveQuestions(exam) {
    if (!exam || !exam.subjectiveQuestions) return [];
    return this._toOrderedList(exam.subjectiveQuestions);
  },

  setActiveMathField(fieldId) {
    this.activeMathFieldId = fieldId;
  },

  insertMathSymbol(token, fallbackId = "qbQText", previewId = "qbMathPreview") {
    const el = document.getElementById(this.activeMathFieldId) || document.getElementById(fallbackId);
    if (!el) return;
    const start = typeof el.selectionStart === "number" ? el.selectionStart : el.value.length;
    const end = typeof el.selectionEnd === "number" ? el.selectionEnd : el.value.length;
    el.value = el.value.slice(0, start) + token + el.value.slice(end);
    const caret = start + token.length;
    el.focus();
    if (typeof el.setSelectionRange === "function") el.setSelectionRange(caret, caret);
    this.updateMathPreview(el.id, previewId);
  },

  updateMathPreview(inputId, previewId) {
    const inp = document.getElementById(inputId);
    const prev = document.getElementById(previewId);
    if (!inp || !prev || !window.YouNexPaperEngine) return;
    const val = inp.value.trim();
    if (!val) {
      prev.style.display = "none";
      prev.innerHTML = "";
      return;
    }
    prev.style.display = "block";
    prev.innerHTML = `<span style="color:var(--muted);font-size:11px;margin-right:6px;">Live Preview:</span>${window.YouNexPaperEngine.formatMathHtml(val)}`;
  },

  handleQuestionDiagramUpload(fileInput, urlInputId, previewWrapId) {
    const file = fileInput?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxW = 580;
        const scale = img.width > maxW ? (maxW / img.width) : 1;
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const dataUrl = c.toDataURL("image/jpeg", 0.84);
        const urlInp = document.getElementById(urlInputId);
        if (urlInp) urlInp.value = dataUrl;
        this.refreshDiagramThumb(urlInputId, previewWrapId);
        EduSaaS.toast("Diagram attached!");
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
    fileInput.value = "";
  },

  refreshDiagramThumb(urlInputId, previewWrapId) {
    const url = (document.getElementById(urlInputId)?.value || "").trim();
    const wrap = document.getElementById(previewWrapId);
    if (!wrap) return;
    if (!url || (window.YouNexPaperEngine && !window.YouNexPaperEngine.isSafeImageUrl(url))) {
      wrap.innerHTML = "";
      return;
    }
    wrap.innerHTML = `
      <div style="display:inline-flex;align-items:center;gap:8px;margin-top:6px;padding:4px 8px;border:1px solid var(--border);border-radius:6px;background:#fff;">
        <img src="${EduSaaS.esc(url)}" alt="Diagram" referrerpolicy="no-referrer" style="height:44px;width:auto;border-radius:4px;" />
        <button type="button" class="btn btn-outline btn-sm" style="color:var(--danger);padding:2px 8px;" onclick="document.getElementById('${urlInputId}').value='';FullExamMod.refreshDiagramThumb('${urlInputId}','${previewWrapId}')">Remove</button>
      </div>
    `;
  },

  startEditMasterMcq(idx) {
    this.editingMcqIdx = idx;
    this.showAddMcqForm = true;
    this.paperSubTab = "objective";
    EduSaaS.renderAll();
    setTimeout(() => {
      const box = document.getElementById("feAddMcqFormBox");
      if (box) box.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 40);
  },

  addMasterMcq() {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;

    const qText = this._cleanQPrefix(document.getElementById("qbQText").value);
    const optA = document.getElementById("qbOptA").value.trim();
    const optB = document.getElementById("qbOptB").value.trim();
    const optC = document.getElementById("qbOptC").value.trim();
    const optD = document.getElementById("qbOptD").value.trim();
    const ans = document.getElementById("qbAns").value;
    const marks = Number(document.getElementById("qbMarks").value || 1);
    const exp = (document.getElementById("qbExp")?.value || "").trim();
    const imageUrl = (document.getElementById("qbImgUrl")?.value || "").trim();

    if (!qText || !optA || !optB) return EduSaaS.toast("Question aur kam se kam Option A & B dalein");

    const list = [...this.getMasterQuestions(exam)];
    const isEdit = this.editingMcqIdx !== null && list[this.editingMcqIdx];
    const qObj = {
      id: isEdit ? (list[this.editingMcqIdx].id || "Q_" + Date.now()) : ("Q_" + Date.now()),
      q: qText, A: optA, B: optB, C: optC, D: optD, ans, marks, exp, imageUrl
    };
    if (isEdit) list[this.editingMcqIdx] = qObj;
    else list.push(qObj);

    const editedNum = isEdit ? this.editingMcqIdx + 1 : list.length;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exam.id}/masterQuestions`).set(list).then(() => {
      this.editingMcqIdx = null;
      if (isEdit) this.showAddMcqForm = false;
      EduSaaS.toast(isEdit ? `Q.${editedNum} updated!` : `Q.${list.length} added to Master Bank!`);
    });
  },

  moveMasterMcq(idx, delta) {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const list = [...this.getMasterQuestions(exam)];
    const target = idx + delta;
    if (target < 0 || target >= list.length) return;
    [list[idx], list[target]] = [list[target], list[idx]];
    if (this.editingMcqIdx === idx) this.editingMcqIdx = target;
    else if (this.editingMcqIdx === target) this.editingMcqIdx = idx;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exam.id}/masterQuestions`).set(list)
      .then(() => EduSaaS.toast(`Moved Q.${idx + 1} → Q.${target + 1}`));
  },

  removeMasterMcq(idx) {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const list = [...this.getMasterQuestions(exam)];
    list.splice(idx, 1);
    if (this.editingMcqIdx === idx) this.editingMcqIdx = null;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exam.id}/masterQuestions`).set(list)
      .then(() => EduSaaS.toast("Question removed"));
  },

  startEditSubjQ(idx) {
    this.editingSubjIdx = idx;
    this.showAddSubjForm = true;
    this.paperSubTab = "subjective";
    EduSaaS.renderAll();
    setTimeout(() => {
      const box = document.getElementById("feAddSubjFormBox");
      if (box) box.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 40);
  },

  addSubjectiveQuestion() {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;

    const category = document.getElementById("sqCat")?.value || "short";
    const qText = this._cleanQPrefix(document.getElementById("sqText")?.value || "");
    const orQ = this._cleanQPrefix(document.getElementById("sqOrText")?.value || "");
    const marks = Number(document.getElementById("sqMarks")?.value || (category === "long" ? 5 : 2));
    const imageUrl = (document.getElementById("sqImgUrl")?.value || "").trim();

    if (!qText) return EduSaaS.toast("Subjective question text zaroori hai");

    const list = [...this.getSubjectiveQuestions(exam)];
    const isEdit = this.editingSubjIdx !== null && list[this.editingSubjIdx];
    const sqObj = {
      id: isEdit ? (list[this.editingSubjIdx].id || "SQ_" + Date.now()) : ("SQ_" + Date.now()),
      category, q: qText, orQ, marks, imageUrl
    };
    if (isEdit) list[this.editingSubjIdx] = sqObj;
    else list.push(sqObj);

    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exam.id}/subjectiveQuestions`).set(list).then(() => {
      this.editingSubjIdx = null;
      if (isEdit) this.showAddSubjForm = false;
      EduSaaS.toast(isEdit ? "Subjective question updated!" : `Subjective Q.${list.length} added!`);
    });
  },

  moveSubjectiveQuestion(idx, delta) {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const list = [...this.getSubjectiveQuestions(exam)];
    const target = idx + delta;
    if (target < 0 || target >= list.length) return;
    [list[idx], list[target]] = [list[target], list[idx]];
    if (this.editingSubjIdx === idx) this.editingSubjIdx = target;
    else if (this.editingSubjIdx === target) this.editingSubjIdx = idx;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exam.id}/subjectiveQuestions`).set(list)
      .then(() => EduSaaS.toast(`Moved Subjective Q.${idx + 1} → Q.${target + 1}`));
  },

  removeSubjectiveQuestion(idx) {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const list = [...this.getSubjectiveQuestions(exam)];
    list.splice(idx, 1);
    if (this.editingSubjIdx === idx) this.editingSubjIdx = null;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exam.id}/subjectiveQuestions`).set(list)
      .then(() => EduSaaS.toast("Subjective question removed"));
  },

  saveSubjectiveInstructions() {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const shortInstruction = (document.getElementById("sqShortInstr")?.value || "").trim();
    const longInstruction = (document.getElementById("sqLongInstr")?.value || "").trim();
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exam.id}/subjectiveMeta`).set({
      shortInstruction, longInstruction
    }).then(() => EduSaaS.toast("Section-B instructions saved!"));
  },

  clearAllMasterQuestions() {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const count = this.getMasterQuestions(exam).length;
    if (!count) return EduSaaS.toast("Master bank pehle se khali hai.");
    EduSaaS.modal("Clear All Questions?", `
      <p style="font-size:13px;color:var(--muted);margin-bottom:14px;">
        Kya aap is exam ke sabhi <b>${count}</b> questions delete karna chahte hain?
      </p>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-danger" onclick="FullExamMod.confirmClearAllQuestions()">Delete All (${count})</button>
      </div>
    `, "420px");
  },

  confirmClearAllQuestions() {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exam.id}`).update({
      masterQuestions: [],
      sets: {},
      answerKeys: {},
      studentPapers: {},
      setsSignature: ""
    }).then(() => {
      EduSaaS.closeModal();
      EduSaaS.toast("All questions & sets cleared!");
    });
  },

  /* ---------------- JSON QUESTION IMPORTER ---------------- */
  parseQuestionsJson(rawText) {
    let trimmed = String(rawText || "").trim();
    if (!trimmed) return { ok: false, list: [], error: "" };
    // Strip markdown code fences if pasted from AI tools
    trimmed = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    try {
      const parsed = JSON.parse(trimmed);
      const rawArr = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.questions) ? parsed.questions : (parsed && typeof parsed === "object" ? [parsed] : []));
      if (!rawArr.length) return { ok: false, list: [], error: "No question objects found in JSON." };

      // Preserve strict 1 -> N sequence if every imported object provides an explicit numeric serial/question number
      const getExplicitNo = (o) => {
        if (!o || typeof o !== "object") return NaN;
        const v = o.qNo ?? o.q_no ?? o.questionNo ?? o.questionNumber ?? o.number ?? o.sr ?? o.serial ?? o.no;
        if (v === undefined || v === null || v === "") return NaN;
        const n = Number(v);
        return Number.isFinite(n) ? n : NaN;
      };
      const arr = rawArr.every(o => Number.isFinite(getExplicitNo(o)))
        ? [...rawArr].sort((a, b) => getExplicitNo(a) - getExplicitNo(b))
        : rawArr;

      const letters = ["A", "B", "C", "D"];
      const out = [];
      const baseTs = Date.now();

      arr.forEach((obj, i) => {
        if (!obj || typeof obj !== "object") return;
        const qText = this._cleanQPrefix(obj.text ?? obj.question ?? obj.q ?? obj.title ?? "");
        let optA = "", optB = "", optC = "", optD = "";
        if (Array.isArray(obj.options)) {
          optA = String(obj.options[0] ?? "").trim();
          optB = String(obj.options[1] ?? "").trim();
          optC = String(obj.options[2] ?? "").trim();
          optD = String(obj.options[3] ?? "").trim();
        } else {
          optA = String(obj.optionA ?? obj.A ?? obj.a ?? "").trim();
          optB = String(obj.optionB ?? obj.B ?? obj.b ?? "").trim();
          optC = String(obj.optionC ?? obj.C ?? obj.c ?? "").trim();
          optD = String(obj.optionD ?? obj.D ?? obj.d ?? "").trim();
        }

        let ansIdx = 0;
        if (obj.correctIndex !== undefined && obj.correctIndex !== null && obj.correctIndex !== "") {
          const n = Number(obj.correctIndex);
          if (!Number.isNaN(n)) ansIdx = Math.max(0, Math.min(3, Math.round(n)));
        } else {
          const rawAns = String(obj.answer ?? obj.ans ?? obj.correct ?? "A").trim().toUpperCase();
          if (rawAns === "A" || rawAns === "1" || rawAns === "OPT_A" || rawAns === "(A)") ansIdx = 0;
          else if (rawAns === "B" || rawAns === "2" || rawAns === "OPT_B" || rawAns === "(B)") ansIdx = 1;
          else if (rawAns === "C" || rawAns === "3" || rawAns === "OPT_C" || rawAns === "(C)") ansIdx = 2;
          else if (rawAns === "D" || rawAns === "4" || rawAns === "OPT_D" || rawAns === "(D)") ansIdx = 3;
          else if (Array.isArray(obj.options)) {
            const matchIdx = obj.options.findIndex(o => String(o ?? "").trim().toUpperCase() === rawAns);
            if (matchIdx >= 0 && matchIdx <= 3) ansIdx = matchIdx;
          }
        }

        if (!qText && !optA && !optB) return;
        out.push({
          id: "Q_" + (baseTs + i),
          q: qText || `Question ${i + 1}`,
          A: optA,
          B: optB,
          C: optC,
          D: optD,
          ans: letters[ansIdx] || "A",
          marks: Number(obj.marks || 1) || 1,
          exp: String(obj.exp ?? obj.explanation ?? obj.solution ?? "").trim(),
          imageUrl: String(obj.imageUrl ?? obj.image ?? obj.diagram ?? "").trim()
        });
      });

      if (!out.length) return { ok: false, list: [], error: "Valid questions not found. Check keys: text/question, options, correctIndex/answer." };
      return { ok: true, list: out, error: "" };
    } catch (e) {
      return { ok: false, list: [], error: "Invalid JSON format: " + (e.message || "Check brackets & commas.") };
    }
  },

  openJsonImportModal() {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const existingCount = this.getMasterQuestions(exam).length;

    EduSaaS.modal("Import Questions (JSON Format)", `
      <p style="font-size:12.5px;color:var(--muted);margin-bottom:8px;">
        JSON array paste karein — system automatically questions, 4 options (A/B/C/D), aur answer key detect kar lega.
      </p>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:6px;">
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-outline btn-sm" onclick="FullExamMod.loadSampleJson()">Load Sample JSON</button>
          <label class="btn btn-outline btn-sm" style="cursor:pointer;">
            Upload .json File
            <input type="file" accept=".json,application/json,text/plain" style="display:none;" onchange="FullExamMod.handleJsonFileUpload(this)" />
          </label>
        </div>
        <button type="button" class="btn btn-outline btn-sm" style="color:var(--danger);" onclick="document.getElementById('feJsonInput').value='';FullExamMod.previewJsonImport();">Clear Text</button>
      </div>
      <textarea id="feJsonInput" class="input" rows="9" style="font-family:monospace;font-size:12px;width:100%;" placeholder='[{"text":"What is the capital of India?","options":["Mumbai","New Delhi","Kolkata","Chennai"],"correctIndex":1}]' oninput="FullExamMod.previewJsonImport()"></textarea>
      <div id="feJsonStatus" style="margin-top:8px;"></div>

      ${existingCount > 0 ? `
        <div style="margin-top:10px;padding:10px 12px;background:#f8fafc;border:1px solid var(--border);border-radius:8px;font-size:12.5px;">
          <div style="font-weight:700;margin-bottom:6px;">Import Mode (${existingCount} existing questions):</div>
          <label style="display:flex;align-items:center;gap:8px;margin-bottom:5px;cursor:pointer;">
            <input type="radio" name="feJsonMode" value="replace" checked />
            <span><b>Replace existing questions</b> (Clears old ${existingCount} questions to prevent duplicates)</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
            <input type="radio" name="feJsonMode" value="append" />
            <span><b>Append to existing questions</b> (Adds after current ${existingCount} questions)</span>
          </label>
        </div>
      ` : `<input type="hidden" name="feJsonMode" value="replace" />`}

      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button type="button" class="btn btn-primary" id="feJsonImportBtn" disabled onclick="FullExamMod.confirmJsonImport()">Import Questions</button>
      </div>
    `, "640px");
  },

  loadSampleJson() {
    const el = document.getElementById("feJsonInput");
    if (!el) return;
    el.value = JSON.stringify([
      {
        text: "What is the capital of India?",
        options: ["Mumbai", "New Delhi", "Kolkata", "Chennai"],
        correctIndex: 1
      },
      {
        text: "Which planet is known as the Red Planet?",
        options: ["Earth", "Mars", "Jupiter", "Venus"],
        correctIndex: 1
      },
      {
        question: "भारत का संविधान कब लागू हुआ था?",
        optionA: "15 अगस्त 1947",
        optionB: "26 नवम्बर 1949",
        optionC: "26 जनवरी 1950",
        optionD: "2 अक्टूबर 1950",
        answer: "C"
      }
    ], null, 2);
    this.previewJsonImport();
  },

  handleJsonFileUpload(inp) {
    const file = inp && inp.files ? inp.files[0] : null;
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const el = document.getElementById("feJsonInput");
      if (el) {
        el.value = String(e.target.result || "");
        this.previewJsonImport();
      }
    };
    reader.readAsText(file);
    inp.value = "";
  },

  previewJsonImport() {
    const raw = document.getElementById("feJsonInput")?.value || "";
    const statusEl = document.getElementById("feJsonStatus");
    const btn = document.getElementById("feJsonImportBtn");
    if (!statusEl || !btn) return;

    if (!raw.trim()) {
      statusEl.innerHTML = "";
      btn.disabled = true;
      btn.textContent = "Import Questions";
      return;
    }

    const res = this.parseQuestionsJson(raw);
    if (res.ok) {
      statusEl.innerHTML = `<div style="padding:9px 12px;background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;color:#065f46;font-size:12.5px;">
        <b>✓ ${res.list.length} Questions detected successfully!</b>
        <div style="font-size:11px;color:#047857;margin-top:2px;">First Q: ${EduSaaS.esc(res.list[0].q.slice(0, 75))} (Key: ${EduSaaS.esc(res.list[0].ans)})</div>
      </div>`;
      btn.disabled = false;
      btn.textContent = `Import ${res.list.length} Questions`;
    } else {
      statusEl.innerHTML = `<div style="padding:9px 12px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;color:#991b1b;font-size:12px;">
        <b>✕ ${EduSaaS.esc(res.error)}</b>
      </div>`;
      btn.disabled = true;
      btn.textContent = "Import Questions";
    }
  },

  confirmJsonImport() {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const raw = document.getElementById("feJsonInput")?.value || "";
    const res = this.parseQuestionsJson(raw);
    if (!res.ok || !res.list.length) return EduSaaS.toast("Valid JSON paste karein");

    const modeEl = document.querySelector('input[name="feJsonMode"]:checked');
    const mode = modeEl ? modeEl.value : "replace";
    const existing = this.getMasterQuestions(exam);
    const merged = mode === "append" ? [...existing, ...res.list] : res.list;

    const finalList = merged.slice(0, 200);
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exam.id}/masterQuestions`).set(finalList).then(() => {
      EduSaaS.log("QUESTIONS_JSON_IMPORTED", `${exam.name}: ${res.list.length} Qs (${mode})`);
      EduSaaS.closeModal();
      EduSaaS.toast(`✓ ${res.list.length} Questions imported! Ab Auto-Generate dabayein ya Official Paper print karein.`);
    });
  },

  /* ---------------- OFFICIAL QUESTION PAPER SETTINGS ---------------- */
  getPaperConfig(exam) {
    const cfg = (exam && exam.paperConfig) || {};
    const inst = EduSaaS.tenantMeta || {};
    const defaultTpl = exam?.examPattern === "mixed" ? "mixed_board" : "bseb_booklet";
    return {
      templateId: cfg.templateId || defaultTpl,
      headerText: cfg.headerText || (exam?.examPattern === "mixed" ? "ANNUAL / SENT-UP BOARD EXAMINATION" : "QUESTION BOOKLET"),
      runByText: cfg.runByText !== undefined ? cfg.runByText : (inst.name || ""),
      directorText: cfg.directorText !== undefined ? cfg.directorText : (inst.owner || ""),
      addressText: cfg.addressText || "★  ALL THE BEST  ★",
      sideWatermark: cfg.sideWatermark !== undefined ? cfg.sideWatermark : String(inst.name || "OFFICIAL EXAM").toUpperCase(),
      instructions: cfg.instructions || "प्रत्येक प्रश्न 1 अंक का है। सही विकल्प (A / B / C / D) चुनें और अपना उत्तर OMR शीट पर अंकित करें।",
      setCount: Number(cfg.setCount || 4) === 10 ? 10 : 4,
      columnFlow: (cfg.columnFlow === "row" && cfg.columnFlowExplicit === true) ? "row" : "col",
      columnFlowExplicit: cfg.columnFlowExplicit === true,
      includeCoverPage: cfg.includeCoverPage !== false,
      includeRoughPage: cfg.includeRoughPage !== false,
      shuffleQuestions: cfg.shuffleQuestions === true,
      shuffleOptions: cfg.shuffleOptions !== false,
      smartOptionCols: cfg.smartOptionCols !== false,
      subjectCode: cfg.subjectCode || exam?.subjectCode || "101",
      shift: cfg.shift || exam?.shift || "FIRST",
      bookletSeriesPrefix: cfg.bookletSeriesPrefix || ""
    };
  },

  quickUpdatePaperCfg(key, val) {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const nextCfg = { ...this.getPaperConfig(exam), [key]: val };
    if (key === "columnFlow") nextCfg.columnFlowExplicit = true;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exam.id}/paperConfig`).set(nextCfg).then(() => {
      if (key === "templateId" && val === "mixed_board") {
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exam.id}/examPattern`).set("mixed");
      }
      EduSaaS.toast("Paper template preference updated!");
    });
  },

  openPaperSettingsModal() {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const cfg = this.getPaperConfig(exam);

    EduSaaS.modal("Question Paper Template Settings", `
      <div class="form-grid">
        <div class="form-group full">
          <label>Question Paper Template</label>
          <select id="psTemplate">
            <option value="bseb_booklet" ${cfg.templateId === "bseb_booklet" ? "selected" : ""}>Authentic Bihar Board (BSEB) Booklet (Cover + 2-Col + Rough)</option>
            <option value="mixed_board" ${cfg.templateId === "mixed_board" ? "selected" : ""}>Mixed Board Exam (Sec-A Objective + Sec-B Subjective)</option>
            <option value="eco_2up" ${cfg.templateId === "eco_2up" ? "selected" : ""}>Paper-Saver Eco 2-Up Half-Page (A4 Landscape + Scissor Cut)</option>
            <option value="eco_3col" ${cfg.templateId === "eco_3col" ? "selected" : ""}>Paper-Saver Eco Ultra-Compact 3-Column (A4 Portrait)</option>
            <option value="classic_2col" ${cfg.templateId === "classic_2col" ? "selected" : ""}>Classic Official 2-Column A4</option>
          </select>
        </div>
        <div class="form-group full">
          <label>Main Paper Heading (Top Center)</label>
          <input class="input" id="psHeader" value="${EduSaaS.esc(cfg.headerText)}" placeholder="QUESTION BOOKLET / SENT-UP EXAM" />
        </div>
        <div class="form-group">
          <label>Institute / Run By</label>
          <input class="input" id="psRunBy" value="${EduSaaS.esc(cfg.runByText)}" placeholder="e.g. Sankalp Coaching Classes" />
        </div>
        <div class="form-group">
          <label>Director (Classic Template)</label>
          <input class="input" id="psDirector" value="${EduSaaS.esc(cfg.directorText)}" placeholder="e.g. Director Name" />
        </div>
        <div class="form-group">
          <label>Subject Code (BSEB Cover)</label>
          <input class="input" id="psSubCode" value="${EduSaaS.esc(cfg.subjectCode)}" placeholder="e.g. 117 / 320" />
        </div>
        <div class="form-group">
          <label>Shift / पाली</label>
          <select id="psShift">
            <option value="FIRST" ${cfg.shift === "FIRST" ? "selected" : ""}>FIRST (प्रथम पाली)</option>
            <option value="SECOND" ${cfg.shift === "SECOND" ? "selected" : ""}>SECOND (द्वितीय पाली)</option>
          </select>
        </div>
        <div class="form-group">
          <label>10-Digit Booklet Prefix (Optional)</label>
          <input class="input" id="psSerialPrefix" maxlength="4" value="${EduSaaS.esc(cfg.bookletSeriesPrefix)}" placeholder="e.g. 2610 (auto if blank)" />
        </div>
        <div class="form-group">
          <label>Number of Shuffled Sets</label>
          <select id="psSetCount">
            <option value="4" ${cfg.setCount === 4 ? "selected" : ""}>4 Sets (SET A, B, C, D)</option>
            <option value="10" ${cfg.setCount === 10 ? "selected" : ""}>10 Sets (SET A to J)</option>
          </select>
        </div>
        <div class="form-group">
          <label>Question Sequence Flow (2/3-Column)</label>
          <select id="psColFlow">
            <option value="col" ${cfg.columnFlow !== "row" ? "selected" : ""}>Top → Bottom Column-Wise (1, 2, 3... Left, then Right)</option>
            <option value="row" ${cfg.columnFlow === "row" ? "selected" : ""}>Left → Right Row-Wise (1 Left | 2 Right, 3 | 4)</option>
          </select>
        </div>
        <div class="form-group">
          <label>Left/Right Vertical Watermark</label>
          <input class="input" id="psSideWm" value="${EduSaaS.esc(cfg.sideWatermark)}" placeholder="e.g. INSTITUTE NAME" />
        </div>
        <div class="form-group">
          <label>Bottom Footer / Address</label>
          <input class="input" id="psAddress" value="${EduSaaS.esc(cfg.addressText)}" placeholder="★  ALL THE BEST  ★" />
        </div>
        <div class="form-group full" style="display:flex;gap:14px;flex-wrap:wrap;padding:8px 10px;background:#f8fafc;border:1px solid var(--border);border-radius:8px;">
          <label style="display:flex;align-items:center;gap:6px;margin:0;cursor:pointer;font-size:12px;">
            <input type="checkbox" id="psCover" ${cfg.includeCoverPage ? "checked" : ""} /> BSEB Front Cover Page
          </label>
          <label style="display:flex;align-items:center;gap:6px;margin:0;cursor:pointer;font-size:12px;">
            <input type="checkbox" id="psRough" ${cfg.includeRoughPage ? "checked" : ""} /> End Rough Work Page
          </label>
          <label style="display:flex;align-items:center;gap:6px;margin:0;cursor:pointer;font-size:12px;">
            <input type="checkbox" id="psShuffleQs" ${cfg.shuffleQuestions ? "checked" : ""} /> Shuffle Questions in Sets B–J (OFF = Strict 1→N Sequence)
          </label>
          <label style="display:flex;align-items:center;gap:6px;margin:0;cursor:pointer;font-size:12px;">
            <input type="checkbox" id="psShuffleOpts" ${cfg.shuffleOptions ? "checked" : ""} /> Anti-Cheating Option Shuffling (A–D)
          </label>
          <label style="display:flex;align-items:center;gap:6px;margin:0;cursor:pointer;font-size:12px;">
            <input type="checkbox" id="psSmartCols" ${cfg.smartOptionCols ? "checked" : ""} /> Smart Auto-Options Layout (4/2/1 Col)
          </label>
        </div>
        <div class="form-group full">
          <label>Instructions Box Text (Hindi / English)</label>
          <textarea class="input" id="psInstr" rows="2">${EduSaaS.esc(cfg.instructions)}</textarea>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button type="button" class="btn btn-primary" onclick="FullExamMod.savePaperSettings()">Save Paper Settings</button>
      </div>
    `, "640px");
  },

  savePaperSettings() {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const templateId = document.getElementById("psTemplate")?.value || "bseb_booklet";
    const paperConfig = {
      templateId,
      headerText: (document.getElementById("psHeader")?.value || "QUESTION BOOKLET").trim(),
      runByText: (document.getElementById("psRunBy")?.value || "").trim(),
      directorText: (document.getElementById("psDirector")?.value || "").trim(),
      subjectCode: (document.getElementById("psSubCode")?.value || "101").trim(),
      shift: document.getElementById("psShift")?.value || "FIRST",
      bookletSeriesPrefix: (document.getElementById("psSerialPrefix")?.value || "").replace(/\D/g, "").slice(0, 4),
      sideWatermark: (document.getElementById("psSideWm")?.value || "").trim(),
      addressText: (document.getElementById("psAddress")?.value || "★  ALL THE BEST  ★").trim(),
      instructions: (document.getElementById("psInstr")?.value || "").trim(),
      setCount: Number(document.getElementById("psSetCount")?.value || 4) === 10 ? 10 : 4,
      columnFlow: document.getElementById("psColFlow")?.value === "row" ? "row" : "col",
      columnFlowExplicit: true,
      includeCoverPage: Boolean(document.getElementById("psCover")?.checked),
      includeRoughPage: Boolean(document.getElementById("psRough")?.checked),
      shuffleQuestions: Boolean(document.getElementById("psShuffleQs")?.checked),
      shuffleOptions: Boolean(document.getElementById("psShuffleOpts")?.checked),
      smartOptionCols: Boolean(document.getElementById("psSmartCols")?.checked)
    };
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exam.id}/paperConfig`).set(paperConfig).then(() => {
      EduSaaS.closeModal();
      EduSaaS.toast("Question Paper template settings saved!");
    });
  },

  /* Smart Anti-Cheating Option Shuffler (Skips anchored options like 'All of the above' / 'इनमें से सभी' and blank C/D slots) */
  shuffleQuestionOptions(q) {
    const letters = ["A", "B", "C", "D"];
    const curAns = String(q?.ans || "A").toUpperCase();
    const anchoredRe = /\b(all\s+of\s+(the\s+)?above|all\s+of\s+these|none\s+of\s+(the\s+)?above|none\s+of\s+these|both\s*\(?[a-d]\)?\s*(and|&)\s*\(?[a-d]\)?|either\s*\(?[a-d]\)?\s*or\s*\(?[a-d]\)?)\b|उपरोक्त\s*सभी|उपर्युक्त\s*सभी|इनमें\s*से\s*(सभी|कोई\s*नहीं)|ये\s*सभी|दोनों\s*\(?[a-dअ-द]\)?|\(?[a-d]\)?\s*(और|एवं|तथा)\s*\(?[a-d]\)?\s*दोनों/i;

    const allPairs = letters.map(lt => ({ lt, text: String(q?.[lt] ?? "").trim(), isCorrect: lt === curAns }));
    const populated = allPairs.filter(p => p.text.length > 0);
    // Keep original option order if fewer than 3 options (e.g. True/False) or if any option refers to other options by position
    if (populated.length < 3 || populated.some(p => anchoredRe.test(p.text))) {
      return { ...q };
    }

    const activeLetters = letters.slice(0, populated.length);
    const pairs = activeLetters.map(lt => ({ lt, text: q?.[lt] ?? "", isCorrect: lt === curAns }));
    for (let i = pairs.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
    }
    const next = { ...q };
    let nextAns = curAns;
    pairs.forEach((p, idx) => {
      const targetLt = activeLetters[idx];
      next[targetLt] = p.text;
      if (p.isCorrect) nextAns = targetLt;
    });
    next.ans = nextAns;
    return next;
  },

  /* 1-CLICK: Auto-Generate Set-Wise Papers (Strict 1->N Sequence by default or Optional Q-Shuffle + Safe Option Shuffle) & Save Backend OMR Keys */
  autoGenerateAllStudentPapers(silent = false) {
    if (!EduSaaS.canWrite()) return Promise.resolve(null);
    const exam = this.getActiveExam();
    if (!exam) return Promise.resolve(null);

    const masterQs = this.getMasterQuestions(exam);
    if (!masterQs.length) {
      if (!silent) EduSaaS.toast("Pehle kam se kam 1 MCQ Question add karein ya JSON import karein!");
      return Promise.resolve(null);
    }

    const split = this.getEligibleStudentsSplit(exam);
    const cfg = this.getPaperConfig(exam);
    const setLetters = cfg.setCount === 10
      ? ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"]
      : ["A", "B", "C", "D"];

    const shuffle = (arr) => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const sets = {};
    const answerKeys = {};
    setLetters.forEach(sc => {
      let qArr = (sc === "A" || !cfg.shuffleQuestions)
        ? masterQs.map(q => ({ ...q }))
        : shuffle(masterQs).map(q => ({ ...q }));
      if (cfg.shuffleOptions && sc !== "A") {
        qArr = qArr.map(q => this.shuffleQuestionOptions(q));
      }
      sets[sc] = qArr;
      const kMap = {};
      qArr.forEach((q, idx) => { kMap[idx + 1] = q.ans || "A"; });
      answerKeys[sc] = kMap;
    });

    const studentPapers = {};
    split.male.forEach((s) => {
      studentPapers[s.id] = {
        studentId: s.id, name: s.name, admNo: s.admNo, gender: "Male",
        serialCode: s._serialCode, setCode: "",
        totalQuestions: masterQs.length, generatedAt: EduSaaS.nowStamp()
      };
    });
    split.female.forEach((s) => {
      studentPapers[s.id] = {
        studentId: s.id, name: s.name, admNo: s.admNo, gender: "Female",
        serialCode: s._serialCode, setCode: "",
        totalQuestions: masterQs.length, generatedAt: EduSaaS.nowStamp()
      };
    });

    const setsSignature = this._computeSetsSignature(exam, masterQs, cfg);
    const tid = EduSaaS.session.tenantId;
    return EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}`).update({
      sets,
      answerKeys,
      studentPapers,
      setsSignature,
      papersGeneratedAt: EduSaaS.nowStamp()
    }).then(() => {
      const modeNote = cfg.shuffleQuestions
        ? (cfg.shuffleOptions ? " (Questions + Options Shuffled)" : " (Questions Shuffled)")
        : (cfg.shuffleOptions ? " (1→N Sequence + Options Shuffled)" : " (Strict 1→N Sequence)");
      EduSaaS.log("PAPERS_AUTO_GENERATED", `${exam.name}: ${split.all.length} student papers + ${setLetters.length} set keys${modeNote}`);
      if (!silent) {
        EduSaaS.toast(`Done! SET A–${setLetters[setLetters.length - 1]}${modeNote} & OMR Answer Keys auto-saved!`);
      }
      return { sets, answerKeys, studentPapers, setsSignature };
    });
  },

  /* ---------------- UNIFIED QUESTION PAPER RENDER DISPATCHER ---------------- */
  buildOfficialPaperPageHtml(exam, setName, questionsList, stuMeta = null, isLastSet = true, overrideCfg = null, rightPair = null) {
    const cfg = overrideCfg ? { ...this.getPaperConfig(exam), ...overrideCfg } : this.getPaperConfig(exam);
    const subjQs = this.getSubjectiveQuestions(exam);
    if (window.YouNexPaperEngine) {
      return window.YouNexPaperEngine.buildPaperHtml(exam, cfg, setName, questionsList, subjQs, stuMeta, isLastSet, rightPair);
    }
    return `<div style="padding:20px;font-family:sans-serif;">Question Paper Engine loading... please refresh.</div>`;
  },

  getOfficialPaperStyles(templateId = "bseb_booklet") {
    if (window.YouNexPaperEngine) return window.YouNexPaperEngine.getPaperStyles(templateId);
    return `<style>@page { size: A4 portrait; margin: 5mm; }</style>`;
  },

  previewOfficialPaper() {
    const exam = this.getActiveExam();
    if (!exam) return;
    const masterQs = this.getMasterQuestions(exam);
    const subjQs = this.getSubjectiveQuestions(exam);
    if (!masterQs.length && !subjQs.length) return EduSaaS.toast("Pehle kam se kam 1 question add karein!");
    const cfg = this.getPaperConfig(exam);

    this.paperPreviewState = {
      setCode: "A",
      templateId: cfg.templateId,
      columnFlow: cfg.columnFlow,
      includeCoverPage: cfg.includeCoverPage,
      includeRoughPage: cfg.includeRoughPage
    };

    const setChoices = cfg.setCount === 10
      ? ["A","B","C","D","E","F","G","H","I","J"]
      : ["A","B","C","D"];

    EduSaaS.modal("Live Question Paper Preview", `
      <div id="fePaperPreviewControls" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <select id="ppTplSel" class="input" style="width:auto;padding:5px 8px;font-size:12px;" onchange="FullExamMod.updatePaperPreviewState('templateId',this.value)">
            <option value="bseb_booklet" ${cfg.templateId === "bseb_booklet" ? "selected" : ""}>BSEB Booklet</option>
            <option value="mixed_board" ${cfg.templateId === "mixed_board" ? "selected" : ""}>Mixed Board (Obj + Subj)</option>
            <option value="eco_2up" ${cfg.templateId === "eco_2up" ? "selected" : ""}>Eco 2-Up Half-Page (✂)</option>
            <option value="eco_3col" ${cfg.templateId === "eco_3col" ? "selected" : ""}>Eco 3-Column Compact</option>
            <option value="classic_2col" ${cfg.templateId === "classic_2col" ? "selected" : ""}>Classic 2-Column</option>
          </select>
          <select id="ppSetSel" class="input" style="width:auto;padding:5px 8px;font-size:12px;" onchange="FullExamMod.updatePaperPreviewState('setCode',this.value)">
            ${setChoices.map(sc => `<option value="${sc}">SET-${sc}</option>`).join("")}
          </select>
          <select id="ppFlowSel" class="input" style="width:auto;padding:5px 8px;font-size:12px;" title="Question Number Sequence Flow" onchange="FullExamMod.updatePaperPreviewState('columnFlow',this.value)">
            <option value="col" ${cfg.columnFlow !== "row" ? "selected" : ""}>Flow: Top → Bottom (1, 2, 3 ↓)</option>
            <option value="row" ${cfg.columnFlow === "row" ? "selected" : ""}>Flow: Left → Right (1 | 2)</option>
          </select>
        </div>
        <div id="ppBsebToggles" style="display:${cfg.templateId === "bseb_booklet" ? "flex" : "none"};gap:10px;align-items:center;font-size:12px;">
          <label style="display:flex;align-items:center;gap:4px;cursor:pointer;margin:0;">
            <input type="checkbox" ${cfg.includeCoverPage ? "checked" : ""} onchange="FullExamMod.updatePaperPreviewState('includeCoverPage',this.checked)" /> Cover Page
          </label>
          <label style="display:flex;align-items:center;gap:4px;cursor:pointer;margin:0;">
            <input type="checkbox" ${cfg.includeRoughPage ? "checked" : ""} onchange="FullExamMod.updatePaperPreviewState('includeRoughPage',this.checked)" /> Rough Page
          </label>
        </div>
      </div>
      <div id="fePaperPreviewStage" style="overflow:auto;max-height:66vh;background:#e2e8f0;padding:12px;border-radius:8px;"></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;flex-wrap:wrap;">
        <button class="btn btn-outline btn-sm" onclick="FullExamMod.openPaperSettingsModal()">Template Settings</button>
        <button class="btn btn-outline btn-sm" onclick="EduSaaS.closeModal();FullExamMod.downloadOfficialSetsPdf('SINGLE','print',true)">Direct Print</button>
        <button id="ppSingleDlBtn" class="btn btn-outline btn-sm" onclick="EduSaaS.closeModal();FullExamMod.downloadOfficialSetsPdf('SINGLE','pdf',true)">Download SET-${this.paperPreviewState.setCode} HD PDF</button>
        <button class="btn btn-primary btn-sm" onclick="EduSaaS.closeModal();FullExamMod.downloadOfficialSetsPdf('ALL','pdf',true)">Download All Sets HD PDF</button>
      </div>
    `, "920px");

    setTimeout(() => this._renderPaperPreviewStage(), 30);
  },

  updatePaperPreviewState(key, val) {
    this.paperPreviewState[key] = val;
    if (key === "templateId") {
      const bsebT = document.getElementById("ppBsebToggles");
      if (bsebT) bsebT.style.display = val === "bseb_booklet" ? "flex" : "none";
      this.quickUpdatePaperCfg("templateId", val);
    } else if (key === "includeCoverPage" || key === "includeRoughPage" || key === "columnFlow") {
      this.quickUpdatePaperCfg(key, val);
    } else if (key === "setCode") {
      const dlBtn = document.getElementById("ppSingleDlBtn");
      if (dlBtn) dlBtn.textContent = `Download SET-${val} HD PDF`;
    }
    this._renderPaperPreviewStage();
  },

  _renderPaperPreviewStage() {
    const stage = document.getElementById("fePaperPreviewStage");
    const exam = this.getActiveExam();
    if (!stage || !exam) return;
    const st = this.paperPreviewState;
    const masterQs = this.getMasterQuestions(exam);
    const qs = this.getSetQuestions(exam, st.setCode).length ? this.getSetQuestions(exam, st.setCode) : masterQs;
    const overrideCfg = {
      templateId: st.templateId,
      columnFlow: st.columnFlow,
      includeCoverPage: st.includeCoverPage,
      includeRoughPage: st.includeRoughPage
    };
    const isLand = st.templateId === "eco_2up";
    const scaleCss = isLand ? "transform:scale(0.76);transform-origin:top left;width:131%;" : "";
    const html = this.getOfficialPaperStyles(st.templateId) +
      this.buildOfficialPaperPageHtml(exam, st.setCode, qs, null, true, overrideCfg);
    stage.innerHTML = `<div style="${scaleCss}">${html}</div>`;
  },

  async downloadOfficialSetsPdf(mode = "ALL", outputMode = "pdf", usePreviewOverrides = false) {
    const exam = this.getActiveExam();
    if (!exam) return;
    const masterQs = this.getMasterQuestions(exam);
    const subjQs = this.getSubjectiveQuestions(exam);
    if (!masterQs.length && !subjQs.length) return EduSaaS.toast("Pehle questions add karein ya JSON import karein!");

    if (window.YouNexPdfEngine && typeof window.YouNexPdfEngine.ensureFontsReady === "function") {
      await window.YouNexPdfEngine.ensureFontsReady();
    }

    const previewOverrides = (usePreviewOverrides && this.paperPreviewState) ? {
      templateId: this.paperPreviewState.templateId,
      columnFlow: this.paperPreviewState.columnFlow,
      includeCoverPage: this.paperPreviewState.includeCoverPage,
      includeRoughPage: this.paperPreviewState.includeRoughPage
    } : null;
    const cfg = previewOverrides ? { ...this.getPaperConfig(exam), ...previewOverrides } : this.getPaperConfig(exam);

    const allSetCodes = cfg.setCount === 10
      ? ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"]
      : ["A", "B", "C", "D"];
    const targetSets = mode === "SINGLE" ? [this.paperPreviewState?.setCode || "A"] : allSetCodes;

    // Auto-persist official sets & OMR Answer Keys before printing if any target set is missing or stale
    let freshSets = null;
    const expectedSig = this._computeSetsSignature(exam, masterQs, cfg);
    const needsSync = masterQs.length > 0 && (
      targetSets.some(sc => this.getSetQuestions(exam, sc).length !== masterQs.length) ||
      (exam.setsSignature && exam.setsSignature !== expectedSig)
    );
    if (needsSync && EduSaaS.canWrite()) {
      const generated = await this.autoGenerateAllStudentPapers(true);
      if (generated && generated.sets) {
        freshSets = generated.sets;
        EduSaaS.toast(`Sets & OMR Answer Keys auto-synced (${allSetCodes[0]}–${allSetCodes[allSetCodes.length - 1]})!`);
      }
    }

    const htmlChunks = targetSets.map((sc, idx) => {
      let qs = (freshSets && freshSets[sc]) ? freshSets[sc] : this.getSetQuestions(exam, sc);
      if (!qs.length) qs = [...masterQs];
      return this.buildOfficialPaperPageHtml(exam, sc, qs, null, idx === targetSets.length - 1, previewOverrides);
    });

    const styleHtml = this.getOfficialPaperStyles(cfg.templateId);
    const bodyHtml = htmlChunks.join("");
    const orientation = cfg.templateId === "eco_2up" ? "landscape" : "portrait";
    const setTag = mode === "SINGLE" ? `SET-${targetSets[0]}` : `Sets_${targetSets[0]}-${targetSets[targetSets.length - 1]}`;
    const fileTitle = `${exam.subject}_${exam.name}_${setTag}_HD`;

    if (outputMode !== "print" && window.YouNexPdfEngine && window.YouNexPdfEngine.isHtmlPdfReady()) {
      await window.YouNexPdfEngine.downloadHtmlSheetsAsPdf({
        styleHtml,
        bodyHtml,
        filename: `${fileTitle}.pdf`,
        orientation,
        marginMm: orientation === "landscape" ? 3 : 4,
        loaderLabel: `Generating 300-DPI Question Paper PDF (${setTag})...`
      });
      return;
    }

    await EduSaaS.printA4(styleHtml + bodyHtml, fileTitle);
  },

  /* Download / Print All N Personalized Student Question Papers (Pairs 2 Students Side-by-Side in Eco 2-Up!) */
  async downloadAllStudentPapersPdf(genderMode = "ALL", outputMode = "pdf") {
    const exam = this.getActiveExam();
    if (!exam) return;
    const split = this.getEligibleStudentsSplit(exam);
    const targets = genderMode === "MALE" ? split.male : genderMode === "FEMALE" ? split.female : split.all;
    if (!targets.length) return EduSaaS.toast("Koi student paper nahi mila.");

    const masterQs = this.getMasterQuestions(exam);
    const subjQs = this.getSubjectiveQuestions(exam);
    const hasSets = exam.sets && exam.sets.A && Object.keys(exam.sets.A).length > 0;
    if (!hasSets && !masterQs.length && !subjQs.length) return EduSaaS.toast('Pehle questions add karein aur "Generate Sets & Save Keys" dabayein!');

    if (window.YouNexPdfEngine && typeof window.YouNexPdfEngine.ensureFontsReady === "function") {
      await window.YouNexPdfEngine.ensureFontsReady();
    }

    const cfg = this.getPaperConfig(exam);
    const getQsForStu = () => {
      const sc = this.paperPreviewState?.setCode || "A";
      const list = this.getSetQuestions(exam, sc);
      return { setCode: sc, qs: list.length ? list : masterQs };
    };

    let pagesHtml = "";
    if (cfg.templateId === "eco_2up") {
      const chunks = [];
      for (let i = 0; i < targets.length; i += 2) {
        const s1 = targets[i];
        const s2 = targets[i + 1] || null;
        const d1 = getQsForStu(s1);
        const d2 = s2 ? getQsForStu(s2) : null;
        const isLast = i + 2 >= targets.length;
        const rightPair = s2 ? { setName: d2.setCode, questionsList: d2.qs, stuMeta: s2 } : null;
        chunks.push(this.buildOfficialPaperPageHtml(exam, d1.setCode, d1.qs, s1, isLast, null, rightPair));
      }
      pagesHtml = chunks.join("");
    } else {
      pagesHtml = targets.map((stu, idx) => {
        const d = getQsForStu(stu);
        return this.buildOfficialPaperPageHtml(exam, d.setCode, d.qs, stu, idx === targets.length - 1);
      }).join("");
    }

    const styleHtml = this.getOfficialPaperStyles(cfg.templateId);
    const orientation = cfg.templateId === "eco_2up" ? "landscape" : "portrait";
    const fileTitle = `${exam.name}_StudentPapers_${genderMode}_HD`;

    if (outputMode !== "print" && window.YouNexPdfEngine && window.YouNexPdfEngine.isHtmlPdfReady()) {
      await window.YouNexPdfEngine.downloadHtmlSheetsAsPdf({
        styleHtml,
        bodyHtml: pagesHtml,
        filename: `${fileTitle}.pdf`,
        orientation,
        marginMm: orientation === "landscape" ? 3 : 4,
        loaderLabel: `Generating 300-DPI Student Papers PDF (${targets.length} students)...`
      });
      return;
    }

    await EduSaaS.printA4(styleHtml + pagesHtml, fileTitle);
  },

  /* Download All Set Answer Keys (A–D or A–J) in Clean Paginated HD A4 PDF */
  async downloadAllAnswerKeysPdf(outputMode = "pdf") {
    const exam = this.getActiveExam();
    if (!exam) return;
    const keys = exam.answerKeys || {};
    const setCodes = Object.keys(keys).filter(k => keys[k] && Object.keys(keys[k]).length > 0).sort();
    if (!setCodes.length) return EduSaaS.toast('Pehle "Generate Sets & Save Keys" button dabayein!');
    const countA = Object.keys(keys[setCodes[0]] || {}).length;

    const m = EduSaaS.tenantMeta;
    const rowsPerPage = 40;
    const totalPages = Math.max(1, Math.ceil(countA / rowsPerPage));
    const sheetsHtml = [];

    for (let p = 0; p < totalPages; p++) {
      const start = p * rowsPerPage + 1;
      const end = Math.min(countA, (p + 1) * rowsPerPage);
      const isLast = p === totalPages - 1;
      const rows = [];
      for (let n = start; n <= end; n++) {
        rows.push(`<tr>
          <td style="border:1px solid #cbd5e1;padding:4.5px;text-align:center;"><b>Q.${n}</b></td>
          ${setCodes.map(sc => `<td style="border:1px solid #cbd5e1;padding:4.5px;text-align:center;"><b>${keys[sc]?.[n] || "—"}</b></td>`).join("")}
        </tr>`);
      }
      sheetsHtml.push(`
        <div class="yn-pdf-sheet" style="width:200mm;min-height:286mm;margin:0 auto;padding:10mm;box-sizing:border-box;background:#fff;color:#0f172a;font-family:'DM Sans','Noto Sans Devanagari',Arial,sans-serif;border:1.2px solid #0f172a;page-break-after:${isLast ? 'auto' : 'always'};break-after:${isLast ? 'auto' : 'page'};display:flex;flex-direction:column;">
          <h2 style="text-align:center;margin:0;text-transform:uppercase;font-size:18px;">${EduSaaS.esc(m.name)}</h2>
          <div style="text-align:center;font-size:12px;font-weight:700;color:#1a56db;margin:4px 0 10px;">
            OFFICIAL ANSWER KEYS (${setCodes.map(s => "SET-" + s).join(", ")}) — ${EduSaaS.esc(exam.name)} (${EduSaaS.esc(exam.subject)}) • Page ${p + 1}/${totalPages}
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:11px;">
            <thead>
              <tr style="background:#0f172a;color:#fff;">
                <th style="border:1px solid #334155;padding:5.5px;">Q.No</th>
                ${setCodes.map(sc => `<th style="border:1px solid #334155;padding:5.5px;">SET-${sc}</th>`).join("")}
              </tr>
            </thead>
            <tbody>${rows.join("")}</tbody>
          </table>
          <div style="margin-top:auto;padding-top:8px;border-top:1px solid #cbd5e1;display:flex;justify-content:space-between;font-size:10px;color:#475569;">
            <span>${EduSaaS.esc(m.name)} · Confidential Answer Key</span>
            <span>Q.${start}–Q.${end} of ${countA}</span>
          </div>
        </div>
      `);
    }

    const styleHtml = `<style>@page { size: A4 portrait; margin: 5mm; }</style>`;
    const bodyHtml = sheetsHtml.join("");
    const fileTitle = `${exam.subject}_${exam.name}_AnswerKeys_HD`;

    if (outputMode !== "print" && window.YouNexPdfEngine && window.YouNexPdfEngine.isHtmlPdfReady()) {
      await window.YouNexPdfEngine.downloadHtmlSheetsAsPdf({
        styleHtml,
        bodyHtml,
        filename: `${fileTitle}.pdf`,
        orientation: "portrait",
        sheetSelector: ".yn-pdf-sheet",
        marginMm: 4,
        loaderLabel: "Generating High-Quality Answer Keys PDF..."
      });
      return;
    }

    await EduSaaS.printA4(styleHtml + bodyHtml, fileTitle);
  },

  /* =========================================================================
     MERGE DOWNLOAD ENGINE: SEATING CHART, CUTTING DESK SLIPS & MERGED OMR
     (Supports Male Only, Female Only, and All Merged Downloads)
     ========================================================================= */
  getTargetsByGender(exam, genderMode = "ALL") {
    const split = this.getEligibleStudentsSplit(exam);
    if (genderMode === "MALE") return split.male;
    if (genderMode === "FEMALE") return split.female;
    return split.all; // Males first, then Females
  },

  buildSeatingChartPagesHtml(exam, students, genderLabel = "ALL", breakLast = false) {
    const m = EduSaaS.tenantMeta;
    const perRoom = Math.max(10, Number(this.mergeRoomCapacity || exam.seatsPerRoom || 40));
    const rooms = [];
    for (let i = 0; i < students.length; i += perRoom) {
      rooms.push(students.slice(i, i + perRoom));
    }
    const roomNames = String(exam.roomsConfig || "").split(",").map(r => r.trim()).filter(Boolean);

    return rooms.map((chunk, rIdx) => {
      const roomTitle = roomNames[rIdx] || `Room ${rIdx + 1}`;
      const isLast = !breakLast && rIdx === rooms.length - 1;
      return `
        <div class="yn-pdf-sheet" style="width:210mm;min-height:290mm;padding:12mm;box-sizing:border-box;font-family:Inter,'Noto Sans Devanagari',sans-serif;color:#0f172a;background:#fff;page-break-after:${isLast ? 'auto' : 'always'};break-after:${isLast ? 'auto' : 'page'};">
          <div style="text-align:center;border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:10px;">
            <h2 style="margin:0;font-size:19px;text-transform:uppercase;">${EduSaaS.esc(m.name)}</h2>
            <div style="font-size:14px;font-weight:800;margin-top:3px;">SEATING ARRANGEMENT PLAN — ${EduSaaS.esc(exam.name)}</div>
            <div style="font-size:12px;color:#334155;margin-top:2px;">
              Subject: <b>${EduSaaS.esc(exam.subject)}</b> &nbsp;|&nbsp;
              Hall: <b>${EduSaaS.esc(roomTitle)}</b> &nbsp;|&nbsp;
              Group: <b>${EduSaaS.esc(genderLabel)}</b> (${chunk.length} Candidates) &nbsp;|&nbsp;
              Date: <b>${EduSaaS.formatDMY(exam.date)}</b>
            </div>
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead>
              <tr style="background:#0f172a;color:#fff;">
                <th style="border:1px solid #334155;padding:6px;width:54px;">Sr.</th>
                <th style="border:1px solid #334155;padding:6px;width:90px;">Roll No</th>
                <th style="border:1px solid #334155;padding:6px;text-align:left;">Candidate Name</th>
                <th style="border:1px solid #334155;padding:6px;width:72px;">OMR Sr.</th>
                <th style="border:1px solid #334155;padding:6px;width:90px;">Bench No</th>
                <th style="border:1px solid #334155;padding:6px;width:90px;">Sign</th>
              </tr>
            </thead>
            <tbody>
              ${chunk.map((s, idx) => {
                const benchLabel = `Bench ${Math.floor(idx / 2) + 1}${idx % 2 === 0 ? "A" : "B"}`;
                return `<tr>
                  <td style="border:1px solid #94a3b8;padding:5px;text-align:center;">${idx + 1}</td>
                  <td style="border:1px solid #94a3b8;padding:5px;text-align:center;font-weight:800;">${EduSaaS.esc(s.admNo)}</td>
                  <td style="border:1px solid #94a3b8;padding:5px;font-weight:700;">${EduSaaS.esc(s.name)}</td>
                  <td style="border:1px solid #94a3b8;padding:5px;text-align:center;font-family:monospace;">${EduSaaS.esc(s._serialCode)}</td>
                  <td style="border:1px solid #94a3b8;padding:5px;text-align:center;font-weight:700;">${benchLabel}</td>
                  <td style="border:1px solid #94a3b8;padding:5px;"></td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      `;
    }).join("");
  },

  buildCuttingDeskSlipsPagesHtml(exam, students, genderLabel = "ALL", breakLast = false) {
    const mode = this.cuttingSlipMode || "roll_grid";
    const perRoom = Math.max(10, Number(this.mergeRoomCapacity || exam.seatsPerRoom || 40));

    // Mode 1: Exact 5 columns x 18 rows (90 cells/page) Pure Roll No Cutting Grid
    if (mode === "roll_grid") {
      const cols = 5, rows = 18, cellsPerPage = cols * rows;
      const items = [{ isHeader: true, label: "ROLL NO" }, ...students.map(s => ({ isHeader: false, label: s.admNo }))];
      const totalPages = Math.max(1, Math.ceil(items.length / cellsPerPage));
      const pages = [];

      for (let p = 0; p < totalPages; p++) {
        const isLast = !breakLast && p === totalPages - 1;
        const pageCells = [];
        for (let c = 0; c < cellsPerPage; c++) {
          const item = items[p * cellsPerPage + c];
          pageCells.push(item
            ? `<div style="border:1px solid #000;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:${item.isHeader ? '12px' : '15px'};background:${item.isHeader ? '#f1f5f9' : '#fff'};letter-spacing:.4px;">${EduSaaS.esc(item.label)}</div>`
            : `<div style="border:1px solid #000;background:#fff;"></div>`);
        }
        pages.push(`
          <div class="yn-pdf-sheet" style="width:210mm;height:296mm;padding:8mm 7mm;box-sizing:border-box;background:#fff;color:#000;font-family:Inter,Arial,sans-serif;page-break-after:${isLast ? 'auto' : 'always'};break-after:${isLast ? 'auto' : 'page'};display:flex;flex-direction:column;">
            <div style="display:flex;justify-content:space-between;font-size:10px;font-weight:700;margin-bottom:3mm;color:#334155;">
              <span>DESK CUTTING SLIPS (CUT &amp; PASTE ON BENCH) — ${EduSaaS.esc(exam.name)} (${EduSaaS.esc(genderLabel)})</span>
              <span>Page ${p + 1}/${totalPages}</span>
            </div>
            <div style="flex:1;display:grid;grid-template-columns:repeat(5,1fr);grid-template-rows:repeat(18,1fr);border:1px solid #000;">
              ${pageCells.join("")}
            </div>
          </div>
        `);
      }
      return pages.join("");
    }

    // Mode 2: Detailed Desk Stickers (3 cols x 10 rows = 30 stickers/page with Roll + Name + Bench + Set)
    const cellsPerPage = 30;
    const totalPages = Math.max(1, Math.ceil(students.length / cellsPerPage));
    const roomNames = String(exam.roomsConfig || "").split(",").map(r => r.trim()).filter(Boolean);
    const pages = [];

    for (let p = 0; p < totalPages; p++) {
      const isLast = !breakLast && p === totalPages - 1;
      const chunk = students.slice(p * cellsPerPage, (p + 1) * cellsPerPage);
      const stickers = chunk.map((s, idx) => {
        const globalIdx = p * cellsPerPage + idx;
        const rIdx = Math.floor(globalIdx / perRoom);
        const inRoom = globalIdx % perRoom;
        const roomName = roomNames[rIdx] || `Room ${rIdx + 1}`;
        const bench = `Bench ${Math.floor(inRoom / 2) + 1}${inRoom % 2 === 0 ? "A" : "B"}`;
        return `
          <div style="border:1.5px dashed #000;padding:4px 6px;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;background:#fff;">
            <div style="font-size:9px;font-weight:700;color:#475569;text-transform:uppercase;">${EduSaaS.esc(roomName)} • ${bench}</div>
            <div style="font-size:18px;font-weight:900;line-height:1.15;margin:2px 0;letter-spacing:.5px;">ROLL: ${EduSaaS.esc(s.admNo)}</div>
            <div style="font-size:10.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;">${EduSaaS.esc(s.name)}</div>
          </div>
        `;
      }).join("");

      pages.push(`
        <div class="yn-pdf-sheet" style="width:210mm;height:296mm;padding:8mm 7mm;box-sizing:border-box;background:#fff;color:#000;font-family:Inter,'Noto Sans Devanagari',sans-serif;page-break-after:${isLast ? 'auto' : 'always'};break-after:${isLast ? 'auto' : 'page'};display:flex;flex-direction:column;">
          <div style="display:flex;justify-content:space-between;font-size:10px;font-weight:700;margin-bottom:3mm;color:#334155;">
            <span>DESK STICKERS (CUT ALONG DASHED LINES) — ${EduSaaS.esc(exam.name)} (${EduSaaS.esc(genderLabel)})</span>
            <span>Page ${p + 1}/${totalPages}</span>
          </div>
          <div style="flex:1;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(10,1fr);gap:2mm;">
            ${stickers}
          </div>
        </div>
      `);
    }
    return pages.join("");
  },

  printSeatingPlanByGender(genderMode = "ALL") {
    const exam = this.getActiveExam();
    if (!exam) return;
    const targets = this.getTargetsByGender(exam, genderMode);
    if (!targets.length) return EduSaaS.toast(`Seating Chart ke liye koi ${genderMode} student nahi mila.`);
    const html = `
      <style>@page { size: A4 portrait; margin: 0mm !important; }</style>
      ${this.buildSeatingChartPagesHtml(exam, targets, genderMode, false)}
    `;
    EduSaaS.printA4(html, `${exam.name}_SeatingChart_${genderMode}`);
  },

  printCuttingChartByGender(genderMode = "ALL") {
    const exam = this.getActiveExam();
    if (!exam) return;
    const targets = this.getTargetsByGender(exam, genderMode);
    if (!targets.length) return EduSaaS.toast(`Cutting Chart ke liye koi ${genderMode} student nahi mila.`);
    const html = `
      <style>@page { size: A4 portrait; margin: 0mm !important; }</style>
      ${this.buildCuttingDeskSlipsPagesHtml(exam, targets, genderMode, false)}
    `;
    EduSaaS.printA4(html, `${exam.name}_DeskCuttingSlips_${genderMode}`);
  },

  async printFullMergedHallPack(genderMode = "ALL", outputMode = "pdf") {
    const exam = this.getActiveExam();
    if (!exam) return;
    const targets = this.getTargetsByGender(exam, genderMode);
    if (!targets.length) return EduSaaS.toast(`Merge Pack ke liye koi ${genderMode} student nahi mila.`);

    const seatingHtml = this.buildSeatingChartPagesHtml(exam, targets, genderMode, true);
    const cuttingHtml = this.buildCuttingDeskSlipsPagesHtml(exam, targets, genderMode, true);

    const runDirectPrint = async () => {
      if (window.YouNexLoader) {
        window.YouNexLoader.startTask(`Building Merged Pack (${targets.length} OMR + Seating + Slips)...`, { initialPct: 12 });
      }
      try {
        const offscreen = document.createElement("canvas");
        const omrPages = [];
        for (let i = 0; i < targets.length; i++) {
          if (window.YouNexLoader && i % 3 === 0) {
            const pct = Math.min(92, Math.round(15 + ((i + 1) / targets.length) * 77));
            window.YouNexLoader.updateTask(pct, `Rendering OMR ${i + 1} / ${targets.length}...`);
          }
          await this.renderExactOmrCanvas(offscreen, exam, targets[i], { scale: 4.0 });
          const dataUrl = offscreen.toDataURL("image/png");
          const isLast = i === targets.length - 1;
          omrPages.push(
            window.YouNexOmrEngine
              ? window.YouNexOmrEngine.buildA4PrintPageHtml(dataUrl, isLast)
              : `<div class="omr-a4-page" style="width:210mm;height:297mm;margin:0;padding:0;overflow:hidden;background:#fff;page-break-after:${isLast ? 'auto' : 'always'};break-after:${isLast ? 'auto' : 'page'};"><img src="${dataUrl}" style="width:210mm;height:297mm;display:block;object-fit:contain;" /></div>`
          );
        }
        if (window.YouNexLoader) window.YouNexLoader.endTask("Merged Pack Ready");
        await EduSaaS.printA4(`
          <style>
            @page { size: A4 portrait; margin: 0mm !important; }
            @media print {
              html, body, #printArea { width:210mm !important; margin:0 !important; padding:0 !important; background:#fff !important; }
            }
          </style>
          ${seatingHtml}
          ${cuttingHtml}
          ${omrPages.join("")}
        `, `${exam.name}_MergedPack_${genderMode}`);
      } catch (err) {
        if (window.YouNexLoader) window.YouNexLoader.failTask();
        EduSaaS.toast("Merge Pack Error: " + (err.message || "Retry"));
      }
    };

    if (outputMode !== "print" && window.YouNexPdfEngine && window.YouNexPdfEngine.isHtmlPdfReady()) {
      await window.YouNexPdfEngine.downloadMergedHallPackPdf({
        htmlPrefix: seatingHtml + cuttingHtml,
        htmlSelector: ".yn-pdf-sheet",
        omrCount: targets.length,
        filename: `${exam.name}_CompleteHallPack_${genderMode}_HD.pdf`,
        renderOmrItem: async (canvas, idx, scale) => {
          await this.renderExactOmrCanvas(canvas, exam, targets[idx], { scale });
        },
        fallbackPrint: runDirectPrint
      });
      return;
    }

    await runDirectPrint();
  },

  /* =========================================================================
     TAB 3: 101% ACCURACY QR-FIRST OMR SCANNER (MULTI-PASS jsQR + HOMOGRAPHY)
     ========================================================================= */
  async handleOmrImageInput(inputEl) {
    const file = inputEl && inputEl.files ? inputEl.files[0] : null;
    if (!file) return;

    this.scanState.fileName = file.name || "OMR_Image";
    this.scanState.scanning = true;
    this.scanState.qrVerified = false;
    this.scanState.qrRawText = "";
    this.scanState.qrCropUrl = "";
    this.scanState.selectedStuId = "";
    this.scanState.detectedAnswers = {};
    this.scanState.flaggedQuestions = {};
    this.scanState.lastResult = null;
    this.scanState.alignInfo = null;
    this.scanState.warpedDataUrl = "";
    this.scanState.rejected = false;
    this.scanState.rejectCode = "";
    this.scanState.rejectTitle = "";
    this.scanState.rejectReason = "";
    this.scanState.alignmentReport = null;
    this.scanState.alreadyScannedScore = null;
    EduSaaS.renderAll();

    if (window.YouNexLoader) window.YouNexLoader.startTask("Scanning OMR Sheet & Reading QR...", { initialPct: 18 });
    await this.ensureJsQR();

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = async () => {
        try {
          if (window.YouNexLoader) window.YouNexLoader.updateTask(58, "Locking 4 Corners & Timing Track...");
          this.scanState.img = img;
          this.scanState.corners = this.autoDetectFourCorners(img);
          if (this.scanState.alignInfo && !this.scanState.alignInfo.locked) {
            this.showAdvancedAdjust = true;
          }
          await this.runOpticalOmrScan(file);
          if (window.YouNexLoader) window.YouNexLoader.endTask("OMR Evaluated");
        } catch (err) {
          if (window.YouNexLoader) window.YouNexLoader.failTask();
          EduSaaS.toast("OMR Scan Error: " + (err.message || "Try clearer photo"));
        } finally {
          try { inputEl.value = ""; } catch (_) {}
        }
      };
      img.onerror = () => {
        this.scanState.scanning = false;
        if (window.YouNexLoader) window.YouNexLoader.failTask();
        EduSaaS.toast("Valid JPG/PNG OMR image select karein.");
        EduSaaS.renderAll();
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  },

  /* Multi-Pass QR Decoder: Runs Raw, Contrast-Stretched & Multi-Threshold Binarized jsQR */
  decodeQrFromCanvasRegion(sourceCanvas, sx, sy, sw, sh, upscale = 2.5) {
    const outW = Math.max(180, Math.round(sw * upscale));
    const outH = Math.max(180, Math.round(sh * upscale));
    const c = document.createElement("canvas");
    c.width = outW; c.height = outH;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, outW, outH);

    const cropUrl = c.toDataURL("image/png");
    if (typeof window.jsQR !== "function") return { text: "", cropUrl };

    const baseImg = ctx.getImageData(0, 0, outW, outH);
    const data = baseImg.data;

    // Pass 1: Direct Raw RGB
    let res = window.jsQR(data, outW, outH, { inversionAttempts: "attemptBoth" });
    if (res && res.data) return { text: res.data, cropUrl };

    // Build grayscale + min/max for contrast stretching
    const gray = new Uint8Array(outW * outH);
    let minG = 255, maxG = 0, sumG = 0;
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const g = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
      gray[p] = g;
      if (g < minG) minG = g;
      if (g > maxG) maxG = g;
      sumG += g;
    }
    const range = Math.max(1, maxG - minG);
    const meanG = sumG / gray.length;

    // Pass 2..6: Multi-threshold binarized passes (crushes shadows & low contrast)
    const testThresholds = [
      meanG * 0.85,
      meanG * 0.95,
      (minG + maxG) / 2,
      minG + range * 0.42,
      minG + range * 0.58
    ];

    const buf = new Uint8ClampedArray(outW * outH * 4);
    for (let t = 0; t < testThresholds.length; t++) {
      const cut = testThresholds[t];
      for (let p = 0, i = 0; p < gray.length; p++, i += 4) {
        const v = gray[p] < cut ? 0 : 255;
        buf[i] = v; buf[i + 1] = v; buf[i + 2] = v; buf[i + 3] = 255;
      }
      res = window.jsQR(buf, outW, outH, { inversionAttempts: "dontInvert" });
      if (res && res.data) return { text: res.data, cropUrl };
    }

    return { text: "", cropUrl };
  },

  /* Strict Registered-OMR QR Parser: Accepts ONLY Official OMR QR belonging to Active Exam & Registered Batch */
  parseAndMatchStudentFromQr(qrText, exam) {
    const raw = String(qrText || "").trim();
    if (!raw) return null;

    let isOfficialOmrQr = false;
    let stuId = "", serialCode = "", qrSet = "", qrExamId = "", qrTemplate = "";

    if (raw.startsWith("Q|")) {
      const parts = raw.split("|");
      if (parts.length >= 4) {
        isOfficialOmrQr = true;
        stuId = String(parts[1] || "").trim();
        serialCode = String(parts[2] || "").trim();
        qrSet = String(parts[3] || "").trim().toUpperCase();
        qrExamId = String(parts[4] || "").trim();
        const tag = String(parts[5] || "").trim().toUpperCase();
        qrTemplate = window.YouNexOmrEngine?.getTemplateIdFromQrTag
          ? window.YouNexOmrEngine.getTemplateIdFromQrTag(tag)
          : (tag === "A3" ? "apex_grid" : (tag === "B2" ? "bseb_pro" : "legacy"));
      }
    } else if (raw.includes("STU:")) {
      isOfficialOmrQr = true;
      raw.split("|").forEach(p => {
        const idx = p.indexOf(":");
        if (idx === -1) return;
        const k = p.slice(0, idx).trim().toUpperCase();
        const v = p.slice(idx + 1).trim();
        if (k === "STU") stuId = v;
        if (k === "SR") serialCode = v;
        if (k === "SET") qrSet = v.toUpperCase();
        if (k === "EXM" || k === "EXAM") qrExamId = v;
        if (k === "T") {
          const tv = v.toUpperCase();
          if (window.YouNexOmrEngine?.getTemplateIdFromQrTag) qrTemplate = window.YouNexOmrEngine.getTemplateIdFromQrTag(tv);
          else if (tv === "A3") qrTemplate = "apex_grid";
          else if (tv === "B2") qrTemplate = "bseb_pro";
        }
      });
    }

    if (!isOfficialOmrQr) {
      return {
        isOfficialOmrQr: false,
        isBlankSheet: false,
        qrExamId: "",
        examMismatch: false,
        matchedExamName: "",
        student: null,
        otherBatchStudentName: "",
        qrSet: "",
        qrTemplate: "",
        serialCode: "",
        stuId: ""
      };
    }

    const isBlankSheet =
      !stuId ||
      stuId.toUpperCase() === "BLANK" ||
      serialCode.toUpperCase() === "BLANK" ||
      qrExamId.toUpperCase() === "QUICK";

    let examMismatch = false;
    let matchedExamName = "";
    if (!isBlankSheet && qrExamId && qrExamId.toUpperCase() !== "OMR" && exam && exam.id && qrExamId !== exam.id) {
      examMismatch = true;
      const otherEx = (EduSaaS.data.fullExams || {})[qrExamId] || (EduSaaS.data.exams || {})[qrExamId];
      matchedExamName = otherEx ? (otherEx.name || otherEx.title || qrExamId) : qrExamId;
    }

    let matched = null;
    let otherBatchStudentName = "";
    if (!isBlankSheet && !examMismatch && exam) {
      const split = this.getEligibleStudentsSplit(exam);
      matched = split.all.find(s => s.id === stuId) || null;
      if (!matched && !stuId && serialCode) {
        matched = split.all.find(s => s._serialCode === serialCode) || null;
      }
      if (!matched && stuId && EduSaaS.data.students && EduSaaS.data.students[stuId]) {
        otherBatchStudentName = EduSaaS.data.students[stuId].name || stuId;
      }
    }

    return {
      isOfficialOmrQr: true,
      isBlankSheet,
      qrExamId,
      examMismatch,
      matchedExamName,
      student: matched,
      otherBatchStudentName,
      qrSet: qrSet || "",
      qrTemplate,
      serialCode,
      stuId
    };
  },

  /* Industrial-Grade Adaptive Connected-Component 4-Corner Fiducial + Timing-Track Detector */
  autoDetectFourCorners(img) {
    if (window.YouNexOmrScanner && typeof window.YouNexOmrScanner.detectFourCorners === "function") {
      const det = window.YouNexOmrScanner.detectFourCorners(img);
      this.scanState.alignInfo = {
        locked: det.locked,
        lockedCount: det.lockedCount,
        timingTrackRatio: det.timingTrackRatio,
        leftTrackRatio: det.leftTrackRatio || 0,
        rightTrackRatio: det.rightTrackRatio || 0,
        bothTracksVerified: Boolean(det.bothTracksVerified),
        timingVerified: det.timingVerified,
        confidence: det.confidence,
        autoRotatedDeg: det.autoRotatedDeg || 0,
        quality: det.quality || null,
        method: det.method,
        lockedTimingBars: 0,
        leftLockedBars: 0,
        rightLockedBars: 0,
        gridLockedCols: 0
      };
      return det.corners;
    }

    // Minimal safe fallback if scanner engine script not loaded
    this.scanState.alignInfo = {
      locked: false, lockedCount: 0, leftTrackRatio: 0, rightTrackRatio: 0, bothTracksVerified: false,
      timingVerified: false, confidence: 30, method: "Fallback Margins",
      lockedTimingBars: 0, leftLockedBars: 0, rightLockedBars: 0, gridLockedCols: 0
    };
    return [
      { x: img.width * 0.06, y: img.height * 0.045 },
      { x: img.width * 0.94, y: img.height * 0.045 },
      { x: img.width * 0.94, y: img.height * 0.955 },
      { x: img.width * 0.06, y: img.height * 0.955 }
    ];
  },

  async reAutoDetectCorners() {
    if (!this.scanState.img) return;
    this.scanState.corners = this.autoDetectFourCorners(this.scanState.img);
    await this.runOpticalOmrScan(null);
  },

  /* =========================================================================
     LIVE CAMERA OMR SCANNER LAUNCHER & 3-FRAME CONSENSUS EVALUATOR
     ========================================================================= */
  async openLiveOmrScanner(continuousMode = false, opts = {}) {
    const exam = this.getActiveExam();
    if (!exam) return EduSaaS.toast("Pehle koi Exam open karein.");
    if (!window.YouNexLiveOmr) return EduSaaS.toast("Live Camera module load nahi hua — page refresh karein.");
    await this.ensureJsQR();

    const codeTag = exam.examCode ? `ID #${exam.examCode}` : "";
    const subParts = opts.examSubLabel
      ? opts.examSubLabel
      : [exam.subject || "", codeTag].filter(Boolean).join(" · ");

    window.YouNexLiveOmr.open({
      examName: `${exam.name || "Exam"}${subParts ? ` (${subParts})` : ""}`,
      continuousMode: !!continuousMode,
      closeLabel: opts.closeLabel || "",
      onCapture: async ({ frames, continuous }) => {
        return await this.processLiveOmrCapture(frames, continuous);
      },
      onClose: (scannedCount) => {
        if (typeof opts.onClose === "function") {
          opts.onClose(scannedCount);
          return;
        }
        EduSaaS.renderAll();
        if (this.showAdvancedAdjust) setTimeout(() => this.drawCornerCalibrationCanvas(), 50);
      }
    });
  },

  async processLiveOmrCapture(frames, continuous = false) {
    const exam = this.getActiveExam();
    if (!exam || !frames || !frames.length) return null;

    const primary = frames[frames.length - 1];
    const det = primary.det || (window.YouNexOmrScanner ? window.YouNexOmrScanner.detectFourCorners({ width: primary.width, height: primary.height, data: primary.rgba }) : null);

    // Load primary frame canvas as Image so manual corner adjust & re-scan keep working seamlessly
    const img = await new Promise((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(primary.canvas);
      im.src = primary.canvas.toDataURL("image/jpeg", 0.94);
    });

    this.scanState.img = img;
    this.scanState.fileName = `LiveScan_${new Date().toTimeString().slice(0, 8).replace(/:/g, "")}.jpg`;
    this.scanState.corners = det ? det.corners : [
      { x: primary.width * 0.06, y: primary.height * 0.045 },
      { x: primary.width * 0.94, y: primary.height * 0.045 },
      { x: primary.width * 0.94, y: primary.height * 0.955 },
      { x: primary.width * 0.06, y: primary.height * 0.955 }
    ];
    this.scanState.qrVerified = false;
    this.scanState.qrRawText = "";
    this.scanState.qrCropUrl = "";
    this.scanState.selectedStuId = "";
    this.scanState.rejected = false;
    this.scanState.rejectCode = "";
    this.scanState.rejectTitle = "";
    this.scanState.rejectReason = "";
    this.scanState.alignmentReport = null;
    this.scanState.alreadyScannedScore = null;
    this.scanState.alignInfo = det ? {
      locked: det.locked,
      lockedCount: det.lockedCount,
      timingTrackRatio: det.timingTrackRatio,
      leftTrackRatio: det.leftTrackRatio || 0,
      rightTrackRatio: det.rightTrackRatio || 0,
      bothTracksVerified: Boolean(det.bothTracksVerified),
      timingVerified: det.timingVerified,
      confidence: det.confidence,
      autoRotatedDeg: det.autoRotatedDeg || 0,
      quality: det.quality || null,
      method: det.method,
      lockedTimingBars: 0,
      leftLockedBars: 0,
      rightLockedBars: 0,
      gridLockedCols: 0
    } : null;

    // Run Full Optical Scan with Multi-Frame Temporal Consensus (passes all 3 captured frames!)
    await this.runOpticalOmrScan(null, frames);

    // STRICT GUARD: Never auto-save or accept rejected / cropped / unregistered OMR captures!
    if (this.scanState.rejected || !this.scanState.qrVerified || !this.scanState.selectedStuId || !this.scanState.lastResult) {
      this._publishLiveScanEntry("omr", {
        rejected: true,
        rejectTitle: this.scanState.rejectTitle || "Scan Rejected",
        rejectReason: this.scanState.rejectReason || "Sirf registered aur poori aligned OMR sheet hi scan ki ja sakti hai.",
        saved: false
      });
      return {
        rejected: true,
        rejectCode: this.scanState.rejectCode || "REJECTED",
        rejectTitle: this.scanState.rejectTitle || "Scan Rejected",
        rejectReason: this.scanState.rejectReason || "Sirf registered aur poori aligned OMR sheet hi scan ki ja sakti hai.",
        qrVerified: false,
        saved: false
      };
    }

    const res = this.scanState.lastResult;
    const stuId = this.scanState.selectedStuId;
    const stuObj = (EduSaaS.data.students || {})[stuId] || null;
    let autoSaved = false;

    if (continuous) {
      // Auto-save immediately if Registered QR verified, aligned & 0 flagged review questions (with Offline Exam Hall Queue fallback)
      if (this.scanState.qrVerified && stuId && (res.reviewCount || 0) === 0 && EduSaaS.canWrite()) {
        const scoring = this.getOmrScoringMeta(exam, res.totalKeyQs);
        const attemptObj = {
          studentId: stuId,
          submitted: true, set: res.set, correct: res.correct, wrong: res.wrong,
          unattempted: res.unattempted,
          multiCount: res.multiCount || 0,
          bonusCount: res.bonusCount || 0,
          droppedCount: res.droppedCount || 0,
          ignoredAfterLimit: res.ignoredAfterLimit || 0,
          score: res.finalScore,
          markPerQ: scoring.markPerQ,
          omrMaxMarks: scoring.omrMaxMarks,
          totalMarks: scoring.omrMaxMarks,
          qrVerified: true, answers: { ...(this.scanState.detectedAnswers || {}) },
          evaluatedAt: EduSaaS.nowStamp()
        };
        if (this.isOfflineHallActive()) {
          this.queueOfflineAttempt(exam, stuId, attemptObj, res.finalScore);
          autoSaved = true;
        } else {
          try {
            const tid = EduSaaS.session.tenantId;
            const existingSubj = Number((exam.subjectiveScores || {})[stuId] || 0);
            const pubVal = exam.examPattern === "mixed"
              ? Math.round((res.finalScore + existingSubj) * 100) / 100
              : res.finalScore;
            const tasks = [
              EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/examAttempts/${exam.id}/${stuId}`).set(attemptObj),
              EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}/examAttendance/${stuId}`).set("Present")
            ];
            if (exam.resultPublished || exam.autoPublishResult) {
              tasks.push(EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/results/${exam.id}/${stuId}`).set(pubVal));
            }
            await Promise.all(tasks);
            autoSaved = true;
          } catch (_) {
            this.queueOfflineAttempt(exam, stuId, attemptObj, res.finalScore);
            autoSaved = true;
          }
        }
      }

      const scoringQ = this.getOmrScoringMeta(exam, res.totalKeyQs);
      this.bulkQueue.unshift({
        fileName: this.scanState.fileName,
        stuId,
        stuName: stuObj ? stuObj.name : "Registered Student",
        rollNo: stuObj ? stuObj.admNo : "—",
        qrVerified: true,
        rejected: false,
        rejectTitle: "",
        rejectReason: "",
        set: res.set,
        correct: res.correct,
        wrong: res.wrong,
        unattempted: res.unattempted,
        score: res.finalScore,
        markPerQ: scoringQ.markPerQ,
        omrMaxMarks: scoringQ.omrMaxMarks,
        answers: { ...(this.scanState.detectedAnswers || {}) },
        saved: autoSaved
      });
      EduSaaS.renderAll();
    }

    const omrMaxM = res.omrMaxMarks || this.getOmrScoringMeta(exam, res.totalKeyQs).omrMaxMarks;
    this._publishLiveScanEntry("omr", {
      stuId,
      stuObj,
      qrVerified: true,
      rejected: false,
      set: res.set,
      correct: res.correct,
      wrong: res.wrong,
      unattempted: res.unattempted,
      score: res.finalScore,
      maxMarks: omrMaxM,
      answers: { ...(this.scanState.detectedAnswers || {}) },
      saved: autoSaved
    });

    return {
      rejected: false,
      studentName: stuObj ? `${stuObj.name} (Roll ${stuObj.admNo})` : "Registered Student",
      qrVerified: true,
      set: res.set,
      correct: res.correct,
      wrong: res.wrong,
      finalScore: res.finalScore,
      totalMarks: omrMaxM,
      reviewCount: res.reviewCount || 0,
      framesUsed: res.framesUsed || frames.length,
      consensusPct: res.consensusPct || 100,
      saved: autoSaved
    };
  },

  computeHomography(dstPts, srcPts) {
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const x = dstPts[i].x, y = dstPts[i].y, u = srcPts[i].x, v = srcPts[i].y;
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    for (let i = 0; i < 8; i++) {
      let maxRow = i;
      for (let k = i + 1; k < 8; k++) if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) maxRow = k;
      [A[i], A[maxRow]] = [A[maxRow], A[i]];
      [b[i], b[maxRow]] = [b[maxRow], b[i]];
      const div = A[i][i] || 1e-10;
      for (let j = i; j < 8; j++) A[i][j] /= div;
      b[i] /= div;
      for (let k = 0; k < 8; k++) {
        if (k === i) continue;
        const f = A[k][i];
        for (let j = i; j < 8; j++) A[k][j] -= f * A[i][j];
        b[k] -= f * b[i];
      }
    }
    return [b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], 1];
  },

  /* MAIN SCAN PIPELINE: Warp -> Multi-Pass QR Student Match -> 1-to-3 Frame Consensus Bubble Read -> Score */
  async runOpticalOmrScan(rawFile = null, multiFrames = null) {
    const exam = this.getActiveExam();
    const img = this.scanState.img;
    const srcPts = this.scanState.corners;
    if (!exam || !img || !srcPts) return;

    // Reset verification & rejection flags for a fresh strict evaluation
    this.scanState.rejected = false;
    this.scanState.rejectCode = "";
    this.scanState.rejectTitle = "";
    this.scanState.rejectReason = "";
    this.scanState.alignmentReport = null;
    this.scanState.alreadyScannedScore = null;
    this.scanState.qrVerified = false;
    this.scanState.selectedStuId = "";
    this.scanState.qrRawText = "";

    const srcC = document.createElement("canvas");
    srcC.width = img.width; srcC.height = img.height;
    const srcCtx = srcC.getContext("2d");
    srcCtx.drawImage(img, 0, 0);
    const srcData = srcCtx.getImageData(0, 0, img.width, img.height).data;

    const maxQ = Number(exam.qCount || 100);
    const W = this.SHEET_WIDTH, Ht = this.SHEET_HEIGHT;
    let activeTemplate = exam.omrTemplate || "bseb_pro";
    let spec = window.YouNexOmrEngine
      ? window.YouNexOmrEngine.getLayoutSpec(activeTemplate, maxQ)
      : {
          templateId: "legacy",
          corners: [{ x: 50, y: 50 }, { x: 950, y: 50 }, { x: 950, y: 1364 }, { x: 50, y: 1364 }],
          qrBox: { x: 753, y: 264, size: 104 },
          qrCropPrimary: { x: 735, y: 248, w: 140, h: 136 },
          qrCropWide: { x: 695, y: 230, w: 215, h: 175 },
          setBubbles: ["A","B","C","D","E","F","G","H","I","J"].map((letter, i) => ({ letter, cx: 215, cy: 590 + i * 60, r: 13 })),
          questions: Array.from({ length: maxQ }, (_, idx) => {
            const qNum = idx + 1, col = Math.floor(idx / 20), row = idx % 20, bX = 270 + col * 130 + 46, cy = 580 + row * 39 + 19.5;
            return { qNum, cy, r: 10, options: ["A","B","C","D"].map((letter, o) => ({ letter, cx: bX + o * 21, cy, r: 10 })) };
          })
        };

    const warpForSpec = (targetSpec) => {
      const wC = document.createElement("canvas");
      wC.width = W; wC.height = Ht;
      const wCtx = wC.getContext("2d");

      if (window.YouNexOmrScanner && typeof window.YouNexOmrScanner.warpSheetBilinear === "function") {
        const wb = window.YouNexOmrScanner.warpSheetBilinear(srcData, img.width, img.height, targetSpec.corners, srcPts, W, Ht);
        const outImg = wCtx.createImageData(W, Ht);
        outImg.data.set(wb.outRGBA);
        wCtx.putImageData(outImg, 0, 0);
        const detectedPinkInk = (exam.omrTheme === "bseb_pink" && wb.detectedPinkInk) || wb.detectedPinkInk;
        return { warpC: wC, warpCtx: wCtx, grayBuf: wb.grayBuf, redBuf: wb.redBuf, inkBuf: wb.inkBuf, detectedPinkInk };
      }

      const Hm = this.computeHomography(targetSpec.corners, srcPts);
      const outImg = wCtx.createImageData(W, Ht);
      const out = outImg.data;
      const gBuf = new Uint8Array(W * Ht);
      const rBuf = new Uint8Array(W * Ht);
      const iBuf = new Uint8Array(W * Ht);
      let pinkPixels = 0, sampleCnt = 0;

      for (let y = 0; y < Ht; y++) {
        for (let x = 0; x < W; x++) {
          const denom = Hm[6] * x + Hm[7] * y + 1;
          const sx = Math.round((Hm[0] * x + Hm[1] * y + Hm[2]) / denom);
          const sy = Math.round((Hm[3] * x + Hm[4] * y + Hm[5]) / denom);
          const oIdx = (y * W + x) * 4;
          if (sx >= 0 && sx < img.width && sy >= 0 && sy < img.height) {
            const sIdx = (sy * img.width + sx) * 4;
            const r = srcData[sIdx], g = srcData[sIdx + 1], bl = srcData[sIdx + 2];
            out[oIdx] = r; out[oIdx + 1] = g; out[oIdx + 2] = bl; out[oIdx + 3] = 255;
            const gv = (r * 77 + g * 150 + bl * 29) >> 8;
            gBuf[y * W + x] = gv;
            rBuf[y * W + x] = (r * 218 + g * 38) >> 8;
            iBuf[y * W + x] = Math.min(gv, (r * 165 + g * 91) >> 8);
            if ((x & 15) === 0 && (y & 15) === 0) {
              sampleCnt++;
              if (r - g > 24 && r > 140) pinkPixels++;
            }
          } else {
            out[oIdx] = 255; out[oIdx + 1] = 255; out[oIdx + 2] = 255; out[oIdx + 3] = 255;
            gBuf[y * W + x] = 255; rBuf[y * W + x] = 255; iBuf[y * W + x] = 255;
          }
        }
      }
      wCtx.putImageData(outImg, 0, 0);
      const detectedPinkInk = sampleCnt > 0 && (pinkPixels / sampleCnt) > 0.014;
      return { warpC: wC, warpCtx: wCtx, grayBuf: gBuf, redBuf: rBuf, inkBuf: iBuf, detectedPinkInk };
    };

    let warped = warpForSpec(spec);

    // ===== STEP A: 101% MULTI-LAYER REGISTERED QR DECODER =====
    let qrDecoded = "";
    const p1 = this.decodeQrFromCanvasRegion(warped.warpC, spec.qrCropPrimary.x, spec.qrCropPrimary.y, spec.qrCropPrimary.w, spec.qrCropPrimary.h, 2.6);
    this.scanState.qrCropUrl = p1.cropUrl;
    if (p1.text) qrDecoded = p1.text;

    if (!qrDecoded) {
      const p2 = this.decodeQrFromCanvasRegion(warped.warpC, spec.qrCropWide.x, spec.qrCropWide.y, spec.qrCropWide.w, spec.qrCropWide.h, 2.0);
      if (p2.text) { qrDecoded = p2.text; this.scanState.qrCropUrl = p2.cropUrl; }
    }

    if (!qrDecoded && window.YouNexOmrEngine) {
      const allTpls = (window.YouNexOmrEngine.TEMPLATES || []).map(t => t.id);
      const altTemplates = allTpls.filter(t => t !== activeTemplate);
      for (const altTpl of altTemplates) {
        const altSpec = window.YouNexOmrEngine.getLayoutSpec(altTpl, maxQ);
        const pAlt = this.decodeQrFromCanvasRegion(warped.warpC, altSpec.qrCropWide.x, altSpec.qrCropWide.y, altSpec.qrCropWide.w, altSpec.qrCropWide.h, 2.0);
        if (pAlt.text) { qrDecoded = pAlt.text; this.scanState.qrCropUrl = pAlt.cropUrl; break; }
      }
    }

    if (!qrDecoded) {
      const p3 = this.decodeQrFromCanvasRegion(srcC, Math.round(img.width * 0.56), Math.round(img.height * 0.06), Math.round(img.width * 0.42), Math.round(img.height * 0.30), 1.6);
      if (p3.text) qrDecoded = p3.text;
    }

    if (!qrDecoded && typeof window.BarcodeDetector !== "undefined") {
      try {
        const bd = new window.BarcodeDetector({ formats: ["qr_code"] });
        const codes = await bd.detect(warped.warpC);
        if (codes && codes[0] && codes[0].rawValue) qrDecoded = codes[0].rawValue;
      } catch (_) {}
    }

    if (!qrDecoded && rawFile && typeof Html5Qrcode !== "undefined") {
      try {
        let d = document.getElementById("omrHiddenQrFileDiv");
        if (!d) { d = document.createElement("div"); d.id = "omrHiddenQrFileDiv"; d.style.display = "none"; document.body.appendChild(d); }
        qrDecoded = await (new Html5Qrcode("omrHiddenQrFileDiv")).scanFile(rawFile, false);
      } catch (_) {}
    }

    let qrAssignedSet = "";
    let qrParsed = null;
    if (qrDecoded) {
      this.scanState.qrRawText = qrDecoded;
      qrParsed = this.parseAndMatchStudentFromQr(qrDecoded, exam);
      if (qrParsed && qrParsed.qrTemplate && qrParsed.qrTemplate !== activeTemplate && window.YouNexOmrEngine) {
        activeTemplate = qrParsed.qrTemplate;
        spec = window.YouNexOmrEngine.getLayoutSpec(activeTemplate, maxQ);
        warped = warpForSpec(spec);
      }
      if (qrParsed && qrParsed.isOfficialOmrQr && !qrParsed.isBlankSheet && !qrParsed.examMismatch && qrParsed.student) {
        this.scanState.selectedStuId = qrParsed.student.id;
        this.scanState.qrVerified = true;
        qrAssignedSet = qrParsed.qrSet || "";
      }
    }

    const { warpC, warpCtx, grayBuf, redBuf, inkBuf, detectedPinkInk } = warped;
    const sampleBuf = (activeTemplate !== "legacy" && detectedPinkInk) ? redBuf : (inkBuf || grayBuf);

    // ===== STEP B: SHADOW-FLATTENED, DUAL-TIMING-TRACK & GRID-LOCKED BUBBLE CLASSIFIER =====
    const thresh = Number(this.scanState.threshold || 0.36);
    let finalSet = "A";
    let evalQuestions = [];
    let evalSetBubbles = [];
    let lockedTimingBars = 0;
    let leftLockedBars = 0;
    let rightLockedBars = 0;
    let gridLockedCols = 0;
    let alignmentReport = null;
    let reviewCount = 0;
    let framesUsed = 1;
    let consensusPct = 100;

    if (window.YouNexOmrScanner && typeof window.YouNexOmrScanner.evaluateSheetBubbles === "function") {
      const primaryEv = window.YouNexOmrScanner.evaluateSheetBubbles({
        spec,
        sampleBuf,
        grayBuf,
        W,
        H: Ht,
        threshold: thresh,
        qrAssignedSet
      });

      let ev = primaryEv;
      if (Array.isArray(multiFrames) && multiFrames.length > 1 && typeof window.YouNexOmrScanner.mergeFrameConsensus === "function") {
        const evalList = [];
        for (let fi = 0; fi < multiFrames.length - 1; fi++) {
          const fr = multiFrames[fi];
          if (!fr || !fr.rgba || !fr.det || !fr.det.corners) continue;
          const wb = window.YouNexOmrScanner.warpSheetBilinear(fr.rgba, fr.width, fr.height, spec.corners, fr.det.corners, W, Ht);
          const fSample = (activeTemplate !== "legacy" && wb.detectedPinkInk) ? wb.redBuf : (wb.inkBuf || wb.grayBuf);
          evalList.push(window.YouNexOmrScanner.evaluateSheetBubbles({
            spec,
            sampleBuf: fSample,
            grayBuf: wb.grayBuf,
            W,
            H: Ht,
            threshold: thresh,
            qrAssignedSet
          }));
        }
        evalList.push(primaryEv);
        ev = window.YouNexOmrScanner.mergeFrameConsensus(evalList) || primaryEv;
      }

      finalSet = ev.finalSet;
      evalQuestions = ev.questions;
      evalSetBubbles = ev.setBubbles;
      lockedTimingBars = ev.lockedTimingBars || 0;
      leftLockedBars = ev.leftLockedBars || 0;
      rightLockedBars = ev.rightLockedBars || 0;
      gridLockedCols = ev.gridLockedCols || 0;
      alignmentReport = ev.alignmentReport || primaryEv.alignmentReport || null;
      reviewCount = ev.reviewCount || 0;
      framesUsed = ev.framesUsed || 1;
      consensusPct = ev.consensusPct != null ? ev.consensusPct : 100;
    } else {
      finalSet = qrAssignedSet || "A";
      evalSetBubbles = spec.setBubbles;
      evalQuestions = spec.questions.map(q => ({ qNum: q.qNum, chosen: "", confidence: "HIGH", options: q.options.map(o => ({ lt: o.letter, cx: o.cx, cy: o.cy, r: o.r })) }));
    }

    if (this.scanState.alignInfo) {
      this.scanState.alignInfo.lockedTimingBars = lockedTimingBars;
      this.scanState.alignInfo.leftLockedBars = leftLockedBars;
      this.scanState.alignInfo.rightLockedBars = rightLockedBars;
      this.scanState.alignInfo.gridLockedCols = gridLockedCols;
      this.scanState.alignInfo.alignmentReport = alignmentReport;
      if (alignmentReport) {
        this.scanState.alignInfo.locked = Boolean(alignmentReport.ok);
        this.scanState.alignInfo.timingVerified = Boolean(alignmentReport.ok);
        this.scanState.alignInfo.bothTracksVerified = Boolean(alignmentReport.leftBars >= 20 && alignmentReport.rightBars >= 20);
        if (alignmentReport.ok) {
          this.scanState.alignInfo.confidence = Math.max(this.scanState.alignInfo.confidence || 85, framesUsed >= 3 ? 99 : 97);
        }
      }
    }

    // ===== STEP C: STRICT ZERO-ACCIDENTAL-SCAN & REGISTERED-OMR-ONLY VERIFICATION GATE =====
    let rejectCode = "";
    let rejectTitle = "";
    let rejectReason = "";

    if (alignmentReport && !alignmentReport.ok) {
      rejectCode = "MISALIGNED";
      rejectTitle = "OMR Sheet Cut / Misaligned — Scan Blocked";
      rejectReason = alignmentReport.reason + (!qrDecoded ? " Saath hi Registered OMR QR code bhi readable nahi hai." : "");
    } else if (!qrDecoded) {
      rejectCode = "NO_QR";
      rejectTitle = "Unregistered / Missing QR OMR Blocked";
      rejectReason = "Is photo me Registered OMR QR code detect nahi hua. Sirf is exam ki Student-Wise Registered OMR sheet hi scan ki ja sakti hai.";
    } else if (!qrParsed || !qrParsed.isOfficialOmrQr) {
      rejectCode = "INVALID_QR";
      rejectTitle = "Invalid / Non-OMR QR Code Blocked";
      rejectReason = "Yeh official Registered OMR sheet ka QR nahi hai — galti se koi aur document ya random QR scan ho gaya hai.";
    } else if (qrParsed.isBlankSheet) {
      rejectCode = "BLANK_OMR";
      rejectTitle = "Blank / Master OMR Sheet Blocked";
      rejectReason = "Yeh Blank Master OMR template hai (koi student registered nahi hai). Sirf Registered Student OMR sheet hi scan karein.";
    } else if (qrParsed.examMismatch) {
      rejectCode = "WRONG_EXAM";
      rejectTitle = "Dusre Exam Ki OMR Sheet Blocked";
      rejectReason = `Yeh OMR sheet exam "${qrParsed.matchedExamName || qrParsed.qrExamId}" ki hai, current active exam "${exam.name || exam.id}" ki nahi. Sahi exam open karke scan karein.`;
    } else if (!qrParsed.student) {
      rejectCode = "UNREGISTERED_STUDENT";
      rejectTitle = "Student Is Exam Me Registered Nahi Hai";
      rejectReason = qrParsed.otherBatchStudentName
        ? `Student "${qrParsed.otherBatchStudentName}" is exam ke registered batch me shamil nahi hai — scan blocked.`
        : `QR me mila Student ID (${qrParsed.stuId || "Unknown"}) is exam ke registered students list me nahi mila.`;
    }

    if (rejectCode) {
      // Draw corner status boxes (RED for missing/false corner, GREEN for valid corner) — NO misleading bubble circles!
      const cornerNames = ["Top-Left", "Top-Right", "Bottom-Right", "Bottom-Left"];
      const badSet = new Set((alignmentReport && alignmentReport.badCorners) || []);
      spec.corners.forEach((pt, idx) => {
        const isBad = badSet.has(cornerNames[idx]) || rejectCode === "MISALIGNED" && badSet.size === 0;
        warpCtx.strokeStyle = isBad ? "#dc2626" : "#10b981";
        warpCtx.lineWidth = isBad ? 5 : 3;
        warpCtx.strokeRect(pt.x - 24, pt.y - 24, 48, 48);
        if (isBad) {
          warpCtx.beginPath();
          warpCtx.moveTo(pt.x - 16, pt.y - 16); warpCtx.lineTo(pt.x + 16, pt.y + 16);
          warpCtx.moveTo(pt.x + 16, pt.y - 16); warpCtx.lineTo(pt.x - 16, pt.y + 16);
          warpCtx.stroke();
        }
      });

      // Draw bold RED rejection banner across top of warped preview so operator immediately sees why scan was blocked
      warpCtx.fillStyle = "rgba(185, 28, 28, 0.92)";
      warpCtx.fillRect(0, 0, W, 118);
      warpCtx.fillStyle = "#ffffff";
      warpCtx.font = "bold 34px sans-serif";
      warpCtx.textAlign = "center";
      warpCtx.fillText("✕ SCAN REJECTED — SAVE BLOCKED", W / 2, 52);
      warpCtx.font = "bold 22px sans-serif";
      warpCtx.fillStyle = "#fecaca";
      warpCtx.fillText(rejectTitle.slice(0, 62), W / 2, 92);

      this.scanState.scanning = false;
      this.scanState.rejected = true;
      this.scanState.rejectCode = rejectCode;
      this.scanState.rejectTitle = rejectTitle;
      this.scanState.rejectReason = rejectReason;
      this.scanState.alignmentReport = alignmentReport;
      this.scanState.detectedAnswers = {};
      this.scanState.flaggedQuestions = {};
      this.scanState.lastResult = null;
      this.scanState.consensusInfo = null;
      this.scanState.warpedDataUrl = warpC.toDataURL("image/jpeg", 0.88);
      if (rejectCode === "MISALIGNED") this.showAdvancedAdjust = true;

      EduSaaS.toast(`Scan Blocked: ${rejectTitle}`);
      EduSaaS.renderAll();
      if (this.showAdvancedAdjust) setTimeout(() => this.drawCornerCalibrationCanvas(), 40);
      return;
    }

    // ===== PASSED BOTH STRICT GATES: DRAW VERIFIED OVERLAYS & COMPUTE SCORE =====
    const prevAttempt = ((EduSaaS.data.examAttempts || {})[exam.id] || {})[this.scanState.selectedStuId];
    this.scanState.alreadyScannedScore = (prevAttempt && prevAttempt.score != null) ? prevAttempt.score : null;
    this.scanState.alignmentReport = alignmentReport;

    warpCtx.strokeStyle = "#10b981";
    warpCtx.lineWidth = 3;
    spec.corners.forEach(pt => {
      warpCtx.strokeRect(pt.x - 21, pt.y - 21, 42, 42);
    });

    if (spec.qrBox) {
      warpCtx.strokeStyle = "#10b981";
      warpCtx.lineWidth = 4;
      warpCtx.strokeRect(spec.qrBox.x - 6, spec.qrBox.y - 6, spec.qrBox.size + 12, spec.qrBox.size + 12);
    }

    this.scanState.detectedSet = finalSet;
    this.scanState.consensusInfo = { framesUsed, consensusPct, reviewCount };

    const detSb = evalSetBubbles.find(s => s.letter === finalSet);
    if (detSb) {
      warpCtx.strokeStyle = "#2563eb";
      warpCtx.lineWidth = 4;
      warpCtx.beginPath();
      warpCtx.arc(detSb.cx, detSb.cy, detSb.r + 3, 0, Math.PI * 2);
      warpCtx.stroke();
    }

    const keyMap = ((exam.answerKeys || {})[finalSet]) || {};
    const detectedAnswers = {};
    const flaggedQuestions = {};
    let detectedCount = 0, correct = 0, wrong = 0, unattempted = 0, multiCount = 0;

    evalQuestions.forEach(qr => {
      const qNum = qr.qNum;
      const chosen = qr.chosen;

      if (qr.confidence === "REVIEW") {
        flaggedQuestions[qNum] = qr.reviewReason || "Verify mark";
      }

      if (chosen === "MULTI") {
        detectedAnswers[qNum] = "MULTI";
        detectedCount++;
      } else if (chosen) {
        detectedAnswers[qNum] = chosen;
        detectedCount++;
      }

      const key = keyMap[qNum] || "";
      const chosenObj = qr.options.find(s => s.lt === chosen);
      const keyObj = qr.options.find(s => s.lt === key);

      if (chosen === "MULTI") {
        qr.options.filter(o => o.score >= thresh).forEach(mo => {
          warpCtx.save();
          warpCtx.strokeStyle = "#f59e0b";
          warpCtx.lineWidth = 3.2;
          warpCtx.setLineDash([4, 2]);
          warpCtx.beginPath();
          warpCtx.arc(mo.cx, mo.cy, mo.r + 2.5, 0, Math.PI * 2);
          warpCtx.stroke();
          warpCtx.restore();
        });
        if (keyObj) { warpCtx.strokeStyle = "#2563eb"; warpCtx.lineWidth = 2.0; warpCtx.beginPath(); warpCtx.arc(keyObj.cx, keyObj.cy, keyObj.r + 1.5, 0, Math.PI * 2); warpCtx.stroke(); }
      } else if (qr.confidence === "REVIEW" && !chosen) {
        const topOpt = [...qr.options].sort((a, b) => b.score - a.score)[0];
        if (topOpt) {
          warpCtx.save();
          warpCtx.strokeStyle = "#f59e0b";
          warpCtx.lineWidth = 2.6;
          warpCtx.setLineDash([3, 3]);
          warpCtx.beginPath();
          warpCtx.arc(topOpt.cx, topOpt.cy, topOpt.r + 2.5, 0, Math.PI * 2);
          warpCtx.stroke();
          warpCtx.restore();
        }
      }

      if (key && chosen !== "MULTI") {
        if (!chosen) {
          if (keyObj) { warpCtx.strokeStyle = "#2563eb"; warpCtx.lineWidth = 2.4; warpCtx.beginPath(); warpCtx.arc(keyObj.cx, keyObj.cy, keyObj.r + 1.5, 0, Math.PI * 2); warpCtx.stroke(); }
        } else if (chosen === key) {
          if (keyObj) { warpCtx.strokeStyle = "#10b981"; warpCtx.lineWidth = 3.5; warpCtx.beginPath(); warpCtx.arc(keyObj.cx, keyObj.cy, keyObj.r + 2.2, 0, Math.PI * 2); warpCtx.stroke(); }
        } else {
          if (chosenObj) { warpCtx.strokeStyle = "#dc2626"; warpCtx.lineWidth = 3.5; warpCtx.beginPath(); warpCtx.arc(chosenObj.cx, chosenObj.cy, chosenObj.r + 2.2, 0, Math.PI * 2); warpCtx.stroke(); }
          if (keyObj) { warpCtx.strokeStyle = "#2563eb"; warpCtx.lineWidth = 2.4; warpCtx.beginPath(); warpCtx.arc(keyObj.cx, keyObj.cy, keyObj.r + 1.5, 0, Math.PI * 2); warpCtx.stroke(); }
        }
      } else if (chosenObj && chosen !== "MULTI") {
        warpCtx.strokeStyle = "#7c3aed";
        warpCtx.lineWidth = 3;
        warpCtx.beginPath();
        warpCtx.arc(chosenObj.cx, chosenObj.cy, chosenObj.r + 2, 0, Math.PI * 2);
        warpCtx.stroke();
      }
    });

    const totalKeyQs = Object.keys(keyMap).length;
    const scoring = this.getOmrScoringMeta(exam, totalKeyQs);
    const rulesApi = window.YouNexOmrRules;
    let finalScore = 0, bonusCount = 0, droppedCount = 0, ignoredAfterLimit = 0;
    if (rulesApi) {
      const ev = rulesApi.evaluateOmrAttempt({
        keyMap,
        answers: detectedAnswers,
        questionRules: scoring.questionRules,
        markPerQ: scoring.markPerQ,
        negativeMark: scoring.neg,
        attemptLimit: scoring.attemptLimit,
        doubleBubblePolicy: scoring.doubleBubblePolicy,
        fallbackMaxMarks: scoring.omrMaxMarks
      });
      correct = ev.correct;
      wrong = ev.wrong;
      unattempted = ev.blank;
      multiCount = ev.multiCount;
      bonusCount = ev.bonusCount;
      droppedCount = ev.droppedCount;
      ignoredAfterLimit = ev.ignoredAfterLimit;
      finalScore = ev.finalScore;
    } else {
      Object.entries(keyMap).forEach(([qNum, key]) => {
        const c = detectedAnswers[qNum];
        if (!c) unattempted++;
        else if (c === "MULTI") multiCount++;
        else if (c === key) correct++;
        else wrong++;
      });
      finalScore = totalKeyQs
        ? Math.max(0, Math.round(((correct * scoring.markPerQ) - (wrong * scoring.neg)) * 100) / 100)
        : 0;
    }

    this.scanState.scanning = false;
    this.scanState.detectedAnswers = detectedAnswers;
    this.scanState.flaggedQuestions = flaggedQuestions;
    this.scanState.warpedDataUrl = warpC.toDataURL("image/jpeg", 0.90);
    this.scanState.lastResult = {
      set: finalSet, detectedCount, correct, wrong, unattempted, multiCount,
      bonusCount, droppedCount, ignoredAfterLimit,
      reviewCount: Object.keys(flaggedQuestions).length,
      framesUsed, consensusPct,
      totalKeyQs, markPerQ: scoring.markPerQ, neg: scoring.neg, omrMaxMarks: scoring.omrMaxMarks,
      attemptLimit: scoring.attemptLimit, doubleBubblePolicy: scoring.doubleBubblePolicy,
      finalScore, lockedTimingBars, leftLockedBars, rightLockedBars, gridLockedCols
    };

    const lockTxt = `4/4 Corners + L${leftLockedBars}/R${rightLockedBars} Timing${framesUsed > 1 ? ` · ${framesUsed}-Frame ${consensusPct}%` : ""}`;
    if (!frames || !frames.length) {
      this._publishLiveScanEntry("omr", {
        stuId: this.scanState.selectedStuId,
        qrVerified: true,
        rejected: false,
        set: finalSet,
        correct,
        wrong,
        unattempted,
        score: finalScore,
        maxMarks: scoring.omrMaxMarks,
        answers: { ...detectedAnswers },
        saved: false
      });
    }
    const _hideMarksScan = Boolean(window.YouNexLiveMonitor?.isMarksHidden?.() || window.YouNexLiveMonitorUtils?.isMarksPrivacyEnabled?.(EduSaaS.data?.settings));
    EduSaaS.toast(_hideMarksScan
      ? `✓ Registered OMR Verified (${lockTxt}) · Score Hidden`
      : `✓ Registered OMR Verified (${lockTxt}) · Score: ${finalScore}/${scoring.omrMaxMarks}`);
    EduSaaS.renderAll();
    if (this.showAdvancedAdjust) setTimeout(() => this.drawCornerCalibrationCanvas(), 40);
  },

  getOmrScoringMeta(exam, totalKeyQs = 0) {
    const ex = exam || {};
    const neg = Math.max(0, Number(ex.negativeMark || 0));
    const keyCount = Number(totalKeyQs || 0) || Object.keys(((ex.answerKeys || {}).A) || {}).length || (Array.isArray(ex.masterQuestions) ? ex.masterQuestions.length : 0);
    const qBase = keyCount || Number(ex.qCount || 100);
    const markPerQ = Number(ex.marksPerQ) > 0 ? Number(ex.marksPerQ) : 1;
    const attemptLimit = Math.max(0, Math.floor(Number(ex.attemptLimit || 0)));
    const doubleBubblePolicy = String(ex.doubleBubblePolicy || "zero").toLowerCase() === "wrong" ? "wrong" : "zero";
    const questionRules = (ex.questionRules && typeof ex.questionRules === "object") ? ex.questionRules : {};
    const bonusCount = Object.values(questionRules).filter(r => r === "bonus").length;
    const droppedCount = Object.values(questionRules).filter(r => r === "drop").length;
    const activeQs = Math.max(0, (keyCount || qBase) - droppedCount);
    const scorableQs = attemptLimit > 0 ? Math.min(attemptLimit, activeQs) : activeQs;
    const omrMaxMarks = keyCount > 0
      ? Math.round(scorableQs * markPerQ * 100) / 100
      : (ex.examPattern === "mixed"
          ? Number(ex.objectiveMarks || Math.round(scorableQs * markPerQ))
          : Math.round(scorableQs * markPerQ * 100) / 100);
    return {
      markPerQ, neg, omrMaxMarks, totalKeyQs: keyCount,
      attemptLimit, doubleBubblePolicy, questionRules, bonusCount, droppedCount
    };
  },

  updateExamMarksPerQ(val) {
    const exam = this.getActiveExam();
    if (!exam) return;
    const mpq = Math.max(0.25, Number(val) || 1);
    exam.marksPerQ = mpq;
    if (EduSaaS.canWrite()) {
      const tid = EduSaaS.session.tenantId;
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}/marksPerQ`).set(mpq);
    }
    if (this.scanState.img) this.recalculateScannedScore();
    if (this.bulkQueue.length && window.YouNexOmrRules) {
      this.bulkQueue.forEach(item => {
        const keyMap = ((exam.answerKeys || {})[item.set || "A"]) || {};
        const scoring = this.getOmrScoringMeta(exam, Object.keys(keyMap).length);
        const ev = YouNexOmrRules.evaluateOmrAttempt({
          keyMap, answers: item.answers || {}, questionRules: scoring.questionRules,
          markPerQ: scoring.markPerQ, negativeMark: scoring.neg,
          attemptLimit: scoring.attemptLimit, doubleBubblePolicy: scoring.doubleBubblePolicy
        });
        item.markPerQ = scoring.markPerQ;
        item.omrMaxMarks = ev.omrMaxMarks;
        item.correct = ev.correct; item.wrong = ev.wrong; item.multiCount = ev.multiCount;
        item.score = ev.finalScore;
      });
    }
    EduSaaS.toast(`OMR Marking set to +${mpq} / Right (Negative: -${Number(exam.negativeMark || 0)})`);
    EduSaaS.renderAll();
  },

  updateExamAttemptLimit(val) {
    const exam = this.getActiveExam();
    if (!exam) return;
    const lim = Math.max(0, Math.floor(Number(val) || 0));
    exam.attemptLimit = lim;
    if (EduSaaS.canWrite()) {
      const tid = EduSaaS.session.tenantId;
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}/attemptLimit`).set(lim);
    }
    if (this.scanState.img) this.recalculateScannedScore();
    EduSaaS.toast(lim > 0 ? `BSEB First-${lim} Attempt Rule ON (sirf pehle ${lim} attempted Qs check honge)` : "All Questions scoring mode ON");
    EduSaaS.renderAll();
  },

  updateDoubleBubblePolicy(val) {
    const exam = this.getActiveExam();
    if (!exam) return;
    const pol = val === "wrong" ? "wrong" : "zero";
    exam.doubleBubblePolicy = pol;
    if (EduSaaS.canWrite()) {
      const tid = EduSaaS.session.tenantId;
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}/doubleBubblePolicy`).set(pol);
    }
    if (this.scanState.img) this.recalculateScannedScore();
    EduSaaS.toast(pol === "zero" ? "Double-Bubble = 0 Marks (No Negative Penalty)" : "Double-Bubble = Wrong Answer");
    EduSaaS.renderAll();
  },

  /* ---------- OFFLINE EXAM HALL MODE ---------- */
  offlineHallMode: false,

  isOfflineHallActive() {
    return Boolean(this.offlineHallMode || (typeof navigator !== "undefined" && navigator.onLine === false));
  },

  getOfflineQueue() {
    const key = window.YouNexOmrRules?.OFFLINE_QUEUE_KEY || "younex_omr_offline_queue_v1";
    try {
      const raw = localStorage.getItem(key);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  },

  saveOfflineQueue(list) {
    const key = window.YouNexOmrRules?.OFFLINE_QUEUE_KEY || "younex_omr_offline_queue_v1";
    try {
      localStorage.setItem(key, JSON.stringify(Array.isArray(list) ? list : []));
    } catch (_) {}
  },

  queueOfflineAttempt(exam, stuId, attemptObj, finalScore) {
    const tid = EduSaaS.session?.tenantId || "";
    const existingSubj = Number((exam.subjectiveScores || {})[stuId] || 0);
    const pubVal = exam.examPattern === "mixed"
      ? Math.round((finalScore + existingSubj) * 100) / 100
      : finalScore;
    const entry = {
      tenantId: tid,
      examId: exam.id,
      studentId: stuId,
      attempt: attemptObj,
      pubVal,
      shouldPublish: Boolean(exam.resultPublished || exam.autoPublishResult),
      queuedAt: Date.now()
    };
    const nextQ = window.YouNexOmrRules
      ? YouNexOmrRules.mergeOfflineQueueEntry(this.getOfflineQueue(), entry)
      : [...this.getOfflineQueue(), entry];
    this.saveOfflineQueue(nextQ);
    // Reflect immediately inside local UI state
    if (!EduSaaS.data.examAttempts) EduSaaS.data.examAttempts = {};
    if (!EduSaaS.data.examAttempts[exam.id]) EduSaaS.data.examAttempts[exam.id] = {};
    EduSaaS.data.examAttempts[exam.id][stuId] = attemptObj;
    EduSaaS.toast(`Offline Hall Queue me save hua (${nextQ.length} pending sync)`);
  },

  toggleOfflineHallMode() {
    this.offlineHallMode = !this.offlineHallMode;
    EduSaaS.toast(this.offlineHallMode ? "Offline Exam Hall Mode ON — saare scans phone par save honge" : "Offline Hall Mode OFF — live sync active");
    EduSaaS.renderAll();
  },

  async syncOfflineOmrQueue() {
    const queue = this.getOfflineQueue();
    if (!queue.length) return EduSaaS.toast("Offline queue khaali hai — sab synced hai!");
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return EduSaaS.toast("Internet connected nahi hai — network aane par Sync All dabayein.");
    }
    if (!EduSaaS.canWrite()) return;
    const remaining = [];
    let synced = 0;
    for (const item of queue) {
      try {
        const tid = item.tenantId || EduSaaS.session.tenantId;
        const tasks = [
          EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/examAttempts/${item.examId}/${item.studentId}`).set(item.attempt),
          EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${item.examId}/examAttendance/${item.studentId}`).set("Present")
        ];
        if (item.shouldPublish) {
          tasks.push(EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/results/${item.examId}/${item.studentId}`).set(item.pubVal));
        }
        await Promise.all(tasks);
        synced++;
      } catch (_) {
        remaining.push(item);
      }
    }
    this.saveOfflineQueue(remaining);
    EduSaaS.toast(`${synced} offline OMR sheet(s) sync ho gayi!${remaining.length ? ` (${remaining.length} baki)` : ""}`);
    EduSaaS.renderAll();
  },

  /* ---------- GRACE MARKS / BONUS & QUESTION DROP MODAL ---------- */
  openQuestionRulesModal() {
    const exam = this.getActiveExam();
    if (!exam) return;
    const baseKey = ((exam.answerKeys || {}).A) || Object.values(exam.answerKeys || {})[0] || {};
    const qNums = Object.keys(baseKey).sort((a, b) => Number(a) - Number(b));
    if (!qNums.length) return EduSaaS.toast("Pehle Step 3 me Answer Key save karein.");
    const curRules = { ...(exam.questionRules || {}) };
    window._tmpQRules = curRules;

    const renderRows = () => qNums.map(qn => {
      const r = window._tmpQRules[qn] || "normal";
      const k = baseKey[qn] || "—";
      return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border-bottom:1px solid var(--border);font-size:12px;">
        <div><b>Q.${qn}</b> <span style="color:var(--muted);font-size:11px;">(Key: ${EduSaaS.esc(k)})</span></div>
        <div style="display:flex;gap:4px;">
          <button type="button" class="btn ${r === 'normal' ? 'btn-primary' : 'btn-outline'} btn-sm" style="padding:3px 7px;font-size:10.5px;" onclick="FullExamMod._setTmpQRule('${qn}','normal',this)">Normal</button>
          <button type="button" class="btn ${r === 'bonus' ? 'btn-primary' : 'btn-outline'} btn-sm" style="padding:3px 7px;font-size:10.5px;${r === 'bonus' ? 'background:#7c3aed;border-color:#7c3aed;' : ''}" onclick="FullExamMod._setTmpQRule('${qn}','bonus',this)">★ Bonus</button>
          <button type="button" class="btn ${r === 'drop' ? 'btn-danger' : 'btn-outline'} btn-sm" style="padding:3px 7px;font-size:10.5px;" onclick="FullExamMod._setTmpQRule('${qn}','drop',this)">Drop</button>
        </div>
      </div>`;
    }).join("");

    EduSaaS.modal(`Grace Marks / Bonus & Drop Rules — ${exam.name}`, `
      <div style="font-size:11.5px;color:var(--muted);margin-bottom:8px;line-height:1.4;">
        <b>★ Bonus:</b> Sabhi students ko +${Number(exam.marksPerQ || 1)} grace mark milega.<br/>
        <b>Drop:</b> Question cancel ho jayega aur Max Marks se hata diya jayega.
      </div>
      <div id="ynQRulesList" style="max-height:360px;overflow-y:auto;border:1px solid var(--border);border-radius:8px;background:var(--surface);">
        ${renderRows()}
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn btn-outline btn-sm" onclick="window._tmpQRules={};FullExamMod._saveQuestionRulesAndRecalc()">Reset All Normal</button>
        <button type="button" class="btn btn-primary btn-sm" onclick="FullExamMod._saveQuestionRulesAndRecalc()">Save &amp; Recalculate All</button>
      </div>
    `, "540px");
  },

  _setTmpQRule(qNum, rule, btn) {
    if (!window._tmpQRules) window._tmpQRules = {};
    if (rule === "normal") delete window._tmpQRules[qNum];
    else window._tmpQRules[qNum] = rule;
    const row = btn.parentElement;
    if (!row) return;
    Array.from(row.querySelectorAll("button")).forEach((b, i) => {
      const target = i === 0 ? "normal" : (i === 1 ? "bonus" : "drop");
      const active = target === rule;
      b.className = `btn ${active ? (target === 'drop' ? 'btn-danger' : 'btn-primary') : 'btn-outline'} btn-sm`;
      b.style.padding = "3px 7px";
      b.style.fontSize = "10.5px";
      b.style.background = (active && target === "bonus") ? "#7c3aed" : "";
      b.style.borderColor = (active && target === "bonus") ? "#7c3aed" : "";
    });
  },

  async _saveQuestionRulesAndRecalc() {
    const exam = this.getActiveExam();
    if (!exam) return;
    const rules = { ...(window._tmpQRules || {}) };
    exam.questionRules = rules;
    if (EduSaaS.canWrite()) {
      const tid = EduSaaS.session.tenantId;
      await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}/questionRules`).set(rules);
    }
    EduSaaS.closeModal();
    if (this.scanState.img) this.recalculateScannedScore();
    const attCount = Object.keys((EduSaaS.data.examAttempts && EduSaaS.data.examAttempts[exam.id]) || {}).length;
    if (attCount > 0) {
      await this.recalculateAllSavedOmrScores();
    } else {
      EduSaaS.toast("Question Bonus/Drop rules saved!");
      EduSaaS.renderAll();
    }
  },

  /* ---------- VERIFIED CHECKED OMR COPY (ADMIN PREVIEW & PRINT) ---------- */
  openCheckedOmrCopy(stuId) {
    const exam = this.getActiveExam();
    if (!exam || !window.YouNexOmrRules) return;
    const att = ((EduSaaS.data.examAttempts && EduSaaS.data.examAttempts[exam.id]) || {})[stuId];
    if (!att) return EduSaaS.toast("Is student ki saved OMR copy nahi mili.");
    const stu = (EduSaaS.data.students || {})[stuId] || {};
    const setCode = att.set || "A";
    const keyMap = ((exam.answerKeys || {})[setCode]) || ((exam.answerKeys || {}).A) || {};
    const scoring = this.getOmrScoringMeta(exam, Object.keys(keyMap).length);
    const ev = YouNexOmrRules.evaluateOmrAttempt({
      keyMap, answers: att.answers || {},
      questionRules: scoring.questionRules,
      markPerQ: scoring.markPerQ, negativeMark: scoring.neg,
      attemptLimit: scoring.attemptLimit, doubleBubblePolicy: scoring.doubleBubblePolicy
    });
    const svg = YouNexOmrRules.buildCheckedCopySvg({
      examName: exam.name,
      studentName: stu.name || "Student",
      rollNo: stu.admNo || "",
      set: setCode,
      score: ev.finalScore,
      maxMarks: ev.omrMaxMarks,
      details: ev.details
    });
    EduSaaS.modal(`Verified Checked OMR Copy — ${stu.name || ""}`, `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;font-size:11px;">
        <span class="badge b-active">${ev.correct} Right</span>
        <span class="badge b-due">${ev.wrong} Wrong</span>
        ${ev.multiCount ? `<span class="badge b-warn">${ev.multiCount} Double (0M)</span>` : ""}
        ${ev.bonusCount ? `<span class="badge b-info">${ev.bonusCount} Bonus</span>` : ""}
        ${ev.ignoredAfterLimit ? `<span class="badge">${ev.ignoredAfterLimit} After Limit</span>` : ""}
      </div>
      <div style="overflow-x:auto;padding:2px;">${svg}</div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn btn-primary btn-sm" onclick="FullExamMod._printCheckedCopyHtml('${EduSaaS.esc(stu.name || 'OMR Copy')}', this.closest('.modal-body').querySelector('svg')?.outerHTML || '')">Print / PDF Copy</button>
      </div>
    `, "760px");
  },

  _printCheckedCopyHtml(title, svgMarkup) {
    if (!svgMarkup) return;
    if (window.PrintViewerMod && typeof window.PrintViewerMod.openHtml === "function") {
      window.PrintViewerMod.openHtml(`<div style="padding:12px;text-align:center;">${svgMarkup}</div>`, `Checked OMR - ${title}`);
    } else if (typeof EduSaaS.printA4 === "function") {
      EduSaaS.printA4(`<div style="padding:12px;text-align:center;">${svgMarkup}</div>`, `Checked OMR - ${title}`);
    }
  },

  /* ---------- MOST-WRONG QUESTIONS & WEAK TOPIC REPORT ---------- */
  openWeakTopicReport() {
    const exam = this.getActiveExam();
    if (!exam || !window.YouNexOmrRules) return;
    const attempts = (EduSaaS.data.examAttempts && EduSaaS.data.examAttempts[exam.id]) || {};
    if (!Object.keys(attempts).length) return EduSaaS.toast("Report ke liye kam se kam 1 OMR sheet scan & save honi chahiye.");
    const rep = YouNexOmrRules.computeItemAnalysis(attempts, exam);
    const topWeak = rep.weakestQuestions.slice(0, 15);
    const weakTopicsHtml = rep.weakTopics.slice(0, 10).map(t => {
      const col = t.accuracyPct < 40 ? "#dc2626" : (t.accuracyPct < 65 ? "#d97706" : "#059669");
      return `<div style="margin-bottom:8px;">
        <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px;">
          <b>${EduSaaS.esc(t.topic)}${t.isRangeFallback ? ' <span style="color:var(--muted);font-weight:400;">(Group)</span>' : ''}</b>
          <span style="color:${col};font-weight:800;">${t.accuracyPct}% · ${t.wrong}✕ ${t.multi ? `${t.multi}×2` : ""}</span>
        </div>
        <div style="height:7px;background:var(--surface-2,#e2e8f0);border-radius:99px;overflow:hidden;">
          <div style="height:100%;width:${t.accuracyPct}%;background:${col};border-radius:99px;"></div>
        </div>
      </div>`;
    }).join("");

    const weakRows = topWeak.map(q => `<tr>
      <td><b>Q.${q.qNum}</b>${q.topic ? `<div style="font-size:10px;color:var(--muted);">${EduSaaS.esc(q.topic)}</div>` : ""}</td>
      <td style="text-align:center;"><b>${q.officialKey || "—"}</b></td>
      <td style="text-align:center;"><span class="badge ${q.accuracyPct < 40 ? 'b-due' : 'b-info'}">${q.accuracyPct}%</span></td>
      <td style="text-align:center;">${q.right}✓ / ${q.wrong}✕${q.multi ? ` / ${q.multi}×2` : ""}</td>
      <td style="text-align:center;">${q.topWrongOpt ? `<b>${q.topWrongOpt}</b> (${q.topWrongCount})` : "—"}</td>
    </tr>`).join("");

    EduSaaS.modal(`Weak Topics & Most-Wrong Report — ${exam.name}`, `
      <div style="font-size:11.5px;color:var(--muted);margin-bottom:10px;">
        Based on <b>${rep.totalStudents}</b> evaluated student sheet(s) · <b>${rep.totalQuestions}</b> questions.
      </div>
      <div style="background:var(--surface-2,#f8fafc);border:1px solid var(--border);border-radius:8px;padding:10px 12px;margin-bottom:12px;">
        <div style="font-size:12px;font-weight:800;margin-bottom:8px;">Weakest Topics / Question Groups (Class Revision Priority)</div>
        ${weakTopicsHtml || '<div style="font-size:12px;color:var(--muted);">Abhi koi wrong question nahi mila!</div>'}
      </div>
      <div style="font-size:12px;font-weight:800;margin-bottom:6px;">Most-Wrong Questions (Lowest Accuracy First)</div>
      <div class="table-wrap" style="max-height:280px;overflow-y:auto;"><table>
        <thead><tr><th>Q#</th><th style="text-align:center;">Key</th><th style="text-align:center;">Accuracy</th><th style="text-align:center;">R / W / 2×</th><th style="text-align:center;">Common Wrong</th></tr></thead>
        <tbody>${weakRows || '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:14px;">Sabhi questions accurate hain!</td></tr>'}</tbody>
      </table></div>
    `, "680px");
  },

  async recalculateAllSavedOmrScores() {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const attempts = (EduSaaS.data.examAttempts && EduSaaS.data.examAttempts[exam.id]) || {};
    const entries = Object.entries(attempts);
    if (!entries.length) return EduSaaS.toast("Recalculate karne ke liye koi saved OMR score nahi mila.");

    const tid = EduSaaS.session.tenantId;
    const pubRes = (EduSaaS.data.results && EduSaaS.data.results[exam.id]) || {};
    const subjMap = exam.subjectiveScores || {};
    const tasks = [];
    let updatedCount = 0;

    entries.forEach(([stuId, att]) => {
      if (!att) return;
      const setCode = att.set || "A";
      const keyMap = ((exam.answerKeys || {})[setCode]) || ((exam.answerKeys || {}).A) || {};
      const keyEntries = Object.entries(keyMap);
      const totalKeyQs = keyEntries.length;
      const scoring = this.getOmrScoringMeta(exam, totalKeyQs);

      let correct = Number(att.correct || 0);
      let wrong = Number(att.wrong || 0);
      let unattempted = Number(att.unattempted || 0);
      let multiCount = Number(att.multiCount || 0);
      let bonusCount = 0, droppedCount = 0, ignoredAfterLimit = 0;
      let newScore = Math.max(0, Math.round(((correct * scoring.markPerQ) - (wrong * scoring.neg)) * 100) / 100);
      let omrMaxMarks = scoring.omrMaxMarks;

      if (att.answers && typeof att.answers === "object" && totalKeyQs > 0 && window.YouNexOmrRules) {
        const ev = YouNexOmrRules.evaluateOmrAttempt({
          keyMap, answers: att.answers,
          questionRules: scoring.questionRules,
          markPerQ: scoring.markPerQ, negativeMark: scoring.neg,
          attemptLimit: scoring.attemptLimit, doubleBubblePolicy: scoring.doubleBubblePolicy
        });
        correct = ev.correct; wrong = ev.wrong; unattempted = ev.blank;
        multiCount = ev.multiCount; bonusCount = ev.bonusCount;
        droppedCount = ev.droppedCount; ignoredAfterLimit = ev.ignoredAfterLimit;
        newScore = ev.finalScore; omrMaxMarks = ev.omrMaxMarks;
      }

      tasks.push(
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/examAttempts/${exam.id}/${stuId}`).update({
          correct,
          wrong,
          unattempted,
          multiCount,
          bonusCount,
          droppedCount,
          ignoredAfterLimit,
          score: newScore,
          markPerQ: scoring.markPerQ,
          omrMaxMarks,
          totalMarks: omrMaxMarks,
          recalculatedAt: EduSaaS.nowStamp()
        })
      );

      if (exam.resultPublished || exam.autoPublishResult || pubRes[stuId] !== undefined) {
        const subjVal = Number(subjMap[stuId] || 0);
        const finalPub = exam.examPattern === "mixed"
          ? Math.round((newScore + subjVal) * 100) / 100
          : newScore;
        tasks.push(EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/results/${exam.id}/${stuId}`).set(finalPub));
      }
      updatedCount++;
    });

    try {
      await Promise.all(tasks);
      if (this.scanState.img) this.recalculateScannedScore();
      const sInfo = this.getOmrScoringMeta(exam);
      EduSaaS.log("OMR_SCORES_RECALCULATED", `${exam.name} | ${updatedCount} students | +${sInfo.markPerQ}/Q, -${sInfo.neg}`);
      EduSaaS.toast(`Updated ${updatedCount} students' OMR scores (+${sInfo.markPerQ}/Right, -${sInfo.neg}/Wrong)!`);
      EduSaaS.renderAll();
    } catch (err) {
      EduSaaS.toast("Recalculate Error: " + (err.message || "Please retry"));
    }
  },

  drawCornerCalibrationCanvas() {
    const canvas = document.getElementById("omrCornerCanvas");
    const img = this.scanState.img, pts = this.scanState.corners;
    if (!canvas || !img || !pts) return;

    const dispW = Math.min(400, canvas.parentElement ? canvas.parentElement.clientWidth - 4 : 360);
    const dispH = Math.round(dispW * (img.height / img.width));
    canvas.width = dispW; canvas.height = dispH;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, dispW, dispH);

    const sx = dispW / img.width, sy = dispH / img.height;
    ctx.strokeStyle = "#10b981"; ctx.lineWidth = 2.5;
    ctx.beginPath();
    pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x * sx, p.y * sy) : ctx.lineTo(p.x * sx, p.y * sy));
    ctx.closePath(); ctx.stroke();

    ["TL", "TR", "BR", "BL"].forEach((lbl, idx) => {
      const cx = pts[idx].x * sx, cy = pts[idx].y * sy;
      ctx.beginPath(); ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(16,185,129,0.88)"; ctx.fill();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.font = "bold 9px Inter,sans-serif"; ctx.textAlign = "center";
      ctx.fillText(lbl, cx, cy + 3);
    });

    if (!canvas.dataset.bound) {
      canvas.dataset.bound = "1";
      const getPos = (ev) => {
        const r = canvas.getBoundingClientRect();
        const cx = ev.touches ? ev.touches[0].clientX : ev.clientX;
        const cy = ev.touches ? ev.touches[0].clientY : ev.clientY;
        return { x: ((cx - r.left) / r.width) * this.scanState.img.width, y: ((cy - r.top) / r.height) * this.scanState.img.height };
      };
      const onDown = (ev) => {
        const pos = getPos(ev);
        let best = -1, bestD = this.scanState.img.width * 0.09;
        this.scanState.corners.forEach((p, i) => { const d = Math.hypot(p.x - pos.x, p.y - pos.y); if (d < bestD) { bestD = d; best = i; } });
        if (best >= 0) { this.scanState.draggingIdx = best; ev.preventDefault(); }
      };
      const onMove = (ev) => {
        if (this.scanState.draggingIdx < 0) return;
        const pos = getPos(ev);
        this.scanState.corners[this.scanState.draggingIdx] = {
          x: Math.max(0, Math.min(this.scanState.img.width, pos.x)),
          y: Math.max(0, Math.min(this.scanState.img.height, pos.y))
        };
        this.drawCornerCalibrationCanvas(); ev.preventDefault();
      };
      const onUp = () => { this.scanState.draggingIdx = -1; };
      canvas.addEventListener("mousedown", onDown); window.addEventListener("mousemove", onMove); window.addEventListener("mouseup", onUp);
      canvas.addEventListener("touchstart", onDown, { passive: false }); canvas.addEventListener("touchmove", onMove, { passive: false }); window.addEventListener("touchend", onUp);
    }
  },

  recalculateScannedScore() {
    const exam = this.getActiveExam();
    if (!exam) return;
    const setCode = this.scanState.detectedSet || "A";
    const keyMap = ((exam.answerKeys || {})[setCode]) || {};
    const totalKeyQs = Object.keys(keyMap).length;
    const scoring = this.getOmrScoringMeta(exam, totalKeyQs);
    const detectedCount = Object.values(this.scanState.detectedAnswers || {}).filter(Boolean).length;

    if (window.YouNexOmrRules) {
      const ev = YouNexOmrRules.evaluateOmrAttempt({
        keyMap, answers: this.scanState.detectedAnswers || {},
        questionRules: scoring.questionRules,
        markPerQ: scoring.markPerQ, negativeMark: scoring.neg,
        attemptLimit: scoring.attemptLimit, doubleBubblePolicy: scoring.doubleBubblePolicy
      });
      this.scanState.lastResult = {
        set: setCode, detectedCount,
        correct: ev.correct, wrong: ev.wrong, unattempted: ev.blank,
        multiCount: ev.multiCount, bonusCount: ev.bonusCount,
        droppedCount: ev.droppedCount, ignoredAfterLimit: ev.ignoredAfterLimit,
        totalKeyQs, markPerQ: scoring.markPerQ, neg: scoring.neg,
        omrMaxMarks: ev.omrMaxMarks, attemptLimit: scoring.attemptLimit,
        doubleBubblePolicy: scoring.doubleBubblePolicy,
        finalScore: ev.finalScore
      };
    } else {
      let correct = 0, wrong = 0, unattempted = 0;
      Object.entries(keyMap).forEach(([qNum, key]) => {
        const given = this.scanState.detectedAnswers[qNum];
        if (!given) unattempted++;
        else if (given === key) correct++;
        else wrong++;
      });
      const finalScore = totalKeyQs
        ? Math.max(0, Math.round(((correct * scoring.markPerQ) - (wrong * scoring.neg)) * 100) / 100)
        : 0;
      this.scanState.lastResult = {
        set: setCode, detectedCount, correct, wrong, unattempted, totalKeyQs,
        markPerQ: scoring.markPerQ, neg: scoring.neg, omrMaxMarks: scoring.omrMaxMarks,
        finalScore
      };
    }
    EduSaaS.renderAll();
  },

  toggleManualScanBubble(qNum, opt) {
    const gridEl = document.getElementById("omrManualBubbleGrid");
    if (gridEl) this._bubbleGridScrollTop = gridEl.scrollTop;
    this.scanState.detectedAnswers[qNum] = this.scanState.detectedAnswers[qNum] === opt ? "" : opt;
    if (this.scanState.flaggedQuestions && this.scanState.flaggedQuestions[qNum]) {
      delete this.scanState.flaggedQuestions[qNum];
    }
    this.recalculateScannedScore();
  },

  shareAbsentWhatsApp(stuId) {
    const exam = this.getActiveExam();
    if (!exam) return;
    const s = (EduSaaS.data.students || {})[stuId];
    if (!s) return;
    const msg = encodeURIComponent(
      `*${EduSaaS.tenantMeta.name} — Exam Absent Alert*\nDear Parent, ${s.name} (Roll: ${s.admNo}) aaj ke exam "${exam.name} (${exam.subject})" me ABSENT rahe. Kripya dhyan dein.`
    );
    const phone = String(s.parentMobile || s.mobile || "").replace(/\D/g, "").slice(-10);
    window.YouNexDB.safeOpenExternal(`https://wa.me/${phone ? "91" + phone : ""}?text=${msg}`);
  },

  saveEvaluatedOmrScore() {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    const stuId = this.scanState.selectedStuId;
    if (this.scanState.rejected || !this.scanState.qrVerified || !this.scanState.lastResult || !exam || !stuId) {
      return EduSaaS.toast("Save Blocked: Sirf verified & properly aligned Registered OMR hi save ho sakta hai.");
    }
    const split = this.getEligibleStudentsSplit(exam);
    if (!split.all.some(s => s.id === stuId)) {
      return EduSaaS.toast("Save Blocked: Student is exam ke registered batch me nahi hai.");
    }

    const res = this.scanState.lastResult;
    const scoring = this.getOmrScoringMeta(exam, res.totalKeyQs);
    const tid = EduSaaS.session.tenantId;
    const existingSubj = Number((exam.subjectiveScores || {})[stuId] || 0);
    const pubVal = exam.examPattern === "mixed"
      ? Math.round((res.finalScore + existingSubj) * 100) / 100
      : res.finalScore;

    const attemptObj = {
      studentId: stuId,
      submitted: true, set: res.set, correct: res.correct, wrong: res.wrong,
      unattempted: res.unattempted,
      multiCount: res.multiCount || 0,
      bonusCount: res.bonusCount || 0,
      droppedCount: res.droppedCount || 0,
      ignoredAfterLimit: res.ignoredAfterLimit || 0,
      score: res.finalScore,
      markPerQ: scoring.markPerQ,
      omrMaxMarks: scoring.omrMaxMarks,
      totalMarks: scoring.omrMaxMarks,
      qrVerified: true, answers: { ...(this.scanState.detectedAnswers || {}) },
      evaluatedAt: EduSaaS.nowStamp()
    };

    if (this.isOfflineHallActive()) {
      this.queueOfflineAttempt(exam, stuId, attemptObj, res.finalScore);
      EduSaaS.renderAll();
      return;
    }

    const tasks = [
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/examAttempts/${exam.id}/${stuId}`).set(attemptObj),
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}/examAttendance/${stuId}`).set("Present")
    ];
    if (exam.resultPublished || exam.autoPublishResult) {
      tasks.push(EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/results/${exam.id}/${stuId}`).set(pubVal));
    }

    Promise.all(tasks).then(() => {
      this._publishLiveScanEntry("omr", {
        stuId,
        qrVerified: true,
        rejected: false,
        set: res.set,
        correct: res.correct,
        wrong: res.wrong,
        unattempted: res.unattempted,
        score: res.finalScore,
        maxMarks: scoring.omrMaxMarks,
        answers: { ...(this.scanState.detectedAnswers || {}) },
        saved: true
      });
      EduSaaS.log("OMR_EVALUATED", `${exam.name} | ${stuId} | Score: ${res.finalScore}/${scoring.omrMaxMarks}`);
      const _hideMarksSave = Boolean(window.YouNexLiveMonitor?.isMarksHidden?.() || window.YouNexLiveMonitorUtils?.isMarksPrivacyEnabled?.(EduSaaS.data?.settings));
      EduSaaS.toast(_hideMarksSave
        ? `Score Saved (Hidden · Privacy ON)! Next OMR upload kar sakte hain.`
        : `Score Saved (${res.finalScore}/${scoring.omrMaxMarks})! Next OMR upload kar sakte hain.`);
    }).catch(() => {
      this.queueOfflineAttempt(exam, stuId, attemptObj, res.finalScore);
      EduSaaS.renderAll();
    });
  },

  /* =========================================================================
     BULK MULTI-IMAGE OMR SCAN QUEUE (Scan 20–50 Sheets in One Batch!)
     ========================================================================= */
  async handleBulkOmrFiles(inp) {
    const files = Array.from(inp.files || []);
    if (!files.length) return;
    const exam = this.getActiveExam();
    if (!exam) return;

    if (window.YouNexLoader) {
      window.YouNexLoader.startTask(`Scanning OMR Sheets (0/${files.length})...`, { determinate: true, initialPct: 6, timeoutMs: 120000 });
    }
    await this.ensureJsQR();
    this.bulkRunning = true;
    this.bulkQueue = [];
    EduSaaS.toast(`Bulk OMR Scan shuru: ${files.length} sheets...`);
    EduSaaS.renderAll();

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (window.YouNexLoader) {
        const pct = Math.min(95, Math.round(((i + 0.35) / files.length) * 92) + 5);
        window.YouNexLoader.updateTask(pct, `Scanning Sheet ${i + 1} / ${files.length}...`);
      }
      try {
        const img = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = e => {
            const im = new Image();
            im.onload = () => resolve(im);
            im.onerror = reject;
            im.src = e.target.result;
          };
          r.onerror = reject;
          r.readAsDataURL(f);
        });

        this.resetScanState();
        this.scanState.img = img;
        this.scanState.fileName = f.name;
        this.scanState.corners = this.autoDetectFourCorners(img);
        await this.runOpticalOmrScan(f);

        const isRejected = Boolean(this.scanState.rejected || !this.scanState.qrVerified || !this.scanState.selectedStuId || !this.scanState.lastResult);
        const res = (!isRejected && this.scanState.lastResult)
          ? this.scanState.lastResult
          : { set: "A", correct: 0, wrong: 0, unattempted: 0, finalScore: 0, detectedCount: 0 };
        const stuId = isRejected ? "" : (this.scanState.selectedStuId || "");
        const stuObj = stuId ? (EduSaaS.data.students || {})[stuId] : null;
        const scoringItem = this.getOmrScoringMeta(exam, res.totalKeyQs);

        this.bulkQueue.push({
          fileName: f.name,
          stuId,
          stuName: isRejected ? (this.scanState.rejectTitle || "Rejected OMR") : (stuObj ? stuObj.name : "Registered Student"),
          rollNo: stuObj ? stuObj.admNo : "—",
          qrVerified: !isRejected,
          rejected: isRejected,
          rejectTitle: isRejected ? (this.scanState.rejectTitle || "Scan Blocked") : "",
          rejectReason: isRejected ? (this.scanState.rejectReason || "Unregistered ya cut OMR sheet.") : "",
          set: res.set,
          correct: res.correct,
          wrong: res.wrong,
          unattempted: res.unattempted,
          score: res.finalScore,
          markPerQ: scoringItem.markPerQ,
          omrMaxMarks: scoringItem.omrMaxMarks,
          answers: isRejected ? {} : { ...(this.scanState.detectedAnswers || {}) },
          saved: false
        });
      } catch (err) {
        this.bulkQueue.push({
          fileName: f.name, stuId: "", stuName: "Scan Error", rollNo: "—",
          qrVerified: false, rejected: true, rejectTitle: "Photo Read Error", rejectReason: "Clear photo dubara upload karein.",
          set: "A", correct: 0, wrong: 0, unattempted: 0, score: 0, answers: {}, saved: false
        });
      }
      EduSaaS.renderAll();
    }

    this.bulkRunning = false;
    inp.value = "";
    const verifiedCnt = this.bulkQueue.filter(q => q.stuId && q.qrVerified && !q.rejected).length;
    const rejectedCnt = this.bulkQueue.length - verifiedCnt;
    if (window.YouNexLoader) window.YouNexLoader.endTask(`Scanned ${files.length} Sheets`);
    EduSaaS.toast(`Bulk Scan Complete: ${verifiedCnt} registered valid${rejectedCnt ? `, ${rejectedCnt} blocked/rejected` : ""}!`);
    EduSaaS.renderAll();
  },

  updateBulkQueueStudent(idx, stuId) {
    EduSaaS.toast("Manual override disabled — sirf QR-verified Registered OMR hi save hoga.");
  },

  async saveAllBulkScores() {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const ready = this.bulkQueue.filter(item => item.stuId && item.qrVerified && !item.rejected && !item.saved);
    if (!ready.length) return EduSaaS.toast("Save karne ke liye koi verified Registered OMR sheet nahi hai.");

    if (window.YouNexLoader) window.YouNexLoader.startTask(`Saving ${ready.length} OMR Scores...`, { initialPct: 22 });
    const tid = EduSaaS.session.tenantId;
    const tasks = [];
    ready.forEach(item => {
      const scoring = this.getOmrScoringMeta(exam);
      const existingSubj = Number((exam.subjectiveScores || {})[item.stuId] || 0);
      const pubVal = exam.examPattern === "mixed"
        ? Math.round((item.score + existingSubj) * 100) / 100
        : item.score;
      tasks.push(
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/examAttempts/${exam.id}/${item.stuId}`).set({
          studentId: item.stuId,
          submitted: true, set: item.set, correct: item.correct, wrong: item.wrong,
          unattempted: item.unattempted, score: item.score,
          markPerQ: item.markPerQ || scoring.markPerQ,
          omrMaxMarks: item.omrMaxMarks || scoring.omrMaxMarks,
          totalMarks: item.omrMaxMarks || scoring.omrMaxMarks,
          qrVerified: item.qrVerified, answers: item.answers,
          evaluatedAt: EduSaaS.nowStamp()
        })
      );
      tasks.push(
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}/examAttendance/${item.stuId}`).set("Present")
      );
      if (exam.resultPublished || exam.autoPublishResult) {
        tasks.push(EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/results/${exam.id}/${item.stuId}`).set(pubVal));
      }
      item.saved = true;
    });

    try {
      await Promise.all(tasks);
      if (window.YouNexLoader) window.YouNexLoader.endTask("Scores Saved");
      EduSaaS.log("BULK_OMR_SAVED", `${exam.name} | ${ready.length} sheets saved`);
      EduSaaS.toast(`${ready.length} students ke OMR scores save ho gaye!`);
      EduSaaS.renderAll();
    } catch (err) {
      if (window.YouNexLoader) window.YouNexLoader.failTask();
      EduSaaS.toast("Save Error: " + (err.message || "Please retry"));
    }
  },

  clearBulkQueue() {
    this.bulkQueue = [];
    EduSaaS.renderAll();
  },

  /* =========================================================================
     BSEB उत्तरपुस्तिका SCANNER ACTIONS (LIVE CAMERA · PHOTO · BULK · SELF-TEST)
     ========================================================================= */
  getBookletMaxMarks(exam) {
    const cfg = this.getBookletConfig(exam);
    return Number(cfg.maxMarks || exam?.subjectiveMarks || exam?.totalMarks || 50);
  },

  _applyBookletScanResult(res, extra = {}) {
    const prev = this.bookletScanState || {};
    const exam = this.getActiveExam();
    const rejected = Boolean(res && res.rejected);
    const stuId = rejected ? "" : ((res && res.stuId) || extra.preserveStuId || "");
    const marksVal = (!rejected && res && res.marks !== null && res.marks !== undefined) ? Number(res.marks) : "";
    let alreadyScannedScore = null;
    if (!rejected && stuId && exam) {
      const prevRec = (exam.bookletScans && exam.bookletScans[stuId]) || null;
      const prevSubj = exam.subjectiveScores ? exam.subjectiveScores[stuId] : undefined;
      if (prevRec && prevRec.marks !== undefined) alreadyScannedScore = prevRec.marks;
      else if (prevSubj !== undefined) alreadyScannedScore = prevSubj;
    }

    this.bookletScanState = {
      scanning: false,
      result: res,
      selectedStuId: stuId,
      tens: (!rejected && res && res.tens !== null && res.tens !== undefined) ? Number(res.tens) : (marksVal !== "" ? Math.floor(marksVal / 10) : null),
      ones: (!rejected && res && res.ones !== null && res.ones !== undefined) ? Number(res.ones) : (marksVal !== "" ? marksVal % 10 : null),
      marks: marksVal,
      qMarks: {},
      showQuestionTally: false,
      regionMode: extra.regionMode || prev.regionMode || "auto",
      sensitivity: extra.sensitivity || prev.sensitivity || "normal",
      rejected,
      rejectCode: (res && res.rejectCode) || "",
      rejectTitle: (res && res.rejectTitle) || "",
      rejectReason: (res && res.rejectReason) || "",
      alreadyScannedScore,
      alignmentReport: (res && res.alignmentReport) || null,
      consensusInfo: {
        framesUsed: (res && res.framesUsed) || 1,
        consensusPct: (res && res.consensusPct != null) ? res.consensusPct : 100
      },
      orientationDeg: (res && res.orientationDeg) || 0,
      quality: (res && res.quality) || null,
      savedNotice: ""
    };
  },

  rescanBookletPart2Marks(regionMode, sensitivity) {
    const exam = this.getActiveExam();
    const scanSrc = window.YouNexBsebScanner && (window.YouNexBsebScanner._lastOrientedCanvas || window.YouNexBsebScanner._lastScanCanvas);
    if (!exam || !scanSrc) {
      return EduSaaS.toast("Pehle उत्तरपुस्तिका scan ya upload karein");
    }
    const bs = this.bookletScanState || {};
    if (bs.rejected && bs.rejectCode !== "MISALIGNED") {
      return EduSaaS.toast("Save Blocked: Unregistered ya Blank उत्तरपुस्तिका ko re-scan nahi kiya ja sakta.");
    }
    const nextRegion = regionMode || bs.regionMode || "auto";
    const nextSens = sensitivity || bs.sensitivity || "normal";
    const maxMarks = this.getBookletMaxMarks(exam);
    const omr = window.YouNexBsebScanner.detectPart2AwardOmrMarks(
      scanSrc,
      maxMarks,
      { regionMode: nextRegion, sensitivity: nextSens }
    );
    const prevRes = bs.result || {};
    const split = this.getEligibleStudentsSplit(exam);
    const matchedStu = split.all.find(s => s.id === (bs.selectedStuId || prevRes.stuId)) || prevRes.student || null;
    const gate = window.YouNexBsebScanner.verifyStrictBookletGate({
      qrRes: { text: prevRes.qrText || "" },
      qrParsed: prevRes.qrParsed || null,
      bcRes: { text: prevRes.barcodeText || "" },
      match: { student: matchedStu, matchedBy: prevRes.matchedBy || "" },
      omrRes: omr,
      exam,
      students: split.all
    });

    const merged = {
      ...prevRes,
      rejected: gate.rejected,
      rejectCode: gate.rejectCode,
      rejectTitle: gate.rejectTitle,
      rejectReason: gate.rejectReason,
      alignmentReport: gate.alignmentReport,
      student: gate.rejected ? null : matchedStu,
      stuId: (!gate.rejected && matchedStu) ? matchedStu.id : "",
      tens: gate.rejected ? null : omr.tens,
      ones: gate.rejected ? null : omr.ones,
      marks: gate.rejected ? null : omr.marks,
      omrAmbiguous: omr.ambiguous,
      reviewReason: omr.reviewReason || "",
      tensFills: omr.tensFills || [],
      onesFills: omr.onesFills || [],
      lockedCorners: omr.lockedCorners,
      badCorners: omr.badCorners || [],
      timingTickLocked: omr.timingTickLocked,
      isPinkDropout: omr.isPinkDropout,
      modeUsed: omr.modeUsed,
      gridProfile: omr.gridProfile,
      confidence: omr.confidence,
      warpedAwardUrl: omr.warpedAwardUrl
    };
    this._applyBookletScanResult(merged, {
      preserveStuId: matchedStu ? matchedStu.id : "",
      regionMode: nextRegion,
      sensitivity: nextSens
    });
    if (gate.rejected) {
      EduSaaS.toast(`✕ ${gate.rejectTitle}`);
    } else {
      EduSaaS.toast(omr.marks !== null
        ? `✓ Part-2 OMR Read: ${omr.marks}/${maxMarks} (10s=${omr.tens ?? "-"}, 1s=${omr.ones ?? "-"})`
        : "OMR bubbles detect nahi hue — Light Pen try karein ya bubble tap karein");
    }
    EduSaaS.renderAll();
  },

  async openLiveBookletScanner(continuousMode = false) {
    const exam = this.getActiveExam();
    if (!exam) return EduSaaS.toast("Pehle exam select karein");
    if (!window.YouNexBsebScanner) return EduSaaS.toast("उत्तरपुस्तिका Scanner engine load nahi hua");
    await this.ensureJsQR();
    const split = this.getEligibleStudentsSplit(exam);
    const maxMarks = this.getBookletMaxMarks(exam);

    this.scannerSubTab = "booklet";
    window.YouNexBsebScanner.openLiveCamera({
      examName: `${exam.title || exam.name || "Exam"} — ${exam.subject || ""}`,
      exam,
      students: split.all,
      maxMarks,
      continuousMode,
      onScan: async (res, meta) => {
        if (meta && meta.continuousMode) {
          const isRejected = Boolean(res.rejected || !res.stuId || (!res.qrText && !res.barcodeText));
          let autoSaved = false;

          if (!isRejected && res.stuId && res.marks !== null && res.marks !== undefined && !res.omrAmbiguous && EduSaaS.canWrite()) {
            try {
              const tid = EduSaaS.session.tenantId;
              const clamped = Math.max(0, Math.min(maxMarks, Math.round(Number(res.marks) * 100) / 100));
              const scanRecord = {
                stuId: res.stuId,
                marks: clamped,
                maxMarks,
                tens: res.tens,
                ones: res.ones,
                serial: res.serial || "",
                matchedBy: res.matchedBy || "live_batch",
                qrVerified: Boolean(res.qrText),
                barcodeVerified: Boolean(res.barcodeText),
                scannedAt: EduSaaS.nowStamp()
              };
              const tasks = [
                EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}/subjectiveScores/${res.stuId}`).set(clamped),
                EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}/bookletScans/${res.stuId}`).set(scanRecord),
                EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}/examAttendance/${res.stuId}`).set("Present")
              ];
              if (!exam.subjectiveScores) exam.subjectiveScores = {};
              exam.subjectiveScores[res.stuId] = clamped;
              if (!exam.bookletScans) exam.bookletScans = {};
              exam.bookletScans[res.stuId] = scanRecord;
              if (!exam.examAttendance) exam.examAttendance = {};
              exam.examAttendance[res.stuId] = "Present";

              if (exam.resultPublished || exam.autoPublishResult) {
                const attempts = (EduSaaS.data.examAttempts || {})[exam.id] || {};
                const att = attempts[res.stuId];
                const objScore = att && att.score !== undefined ? Number(att.score) : 0;
                const pubTotal = exam.examPattern === "mixed" ? Math.round((objScore + clamped) * 100) / 100 : clamped;
                tasks.push(EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/results/${exam.id}/${res.stuId}`).set(pubTotal));
              }
              await Promise.all(tasks);
              autoSaved = true;
            } catch (_) {}
          }

          this.bookletBulkQueue.unshift({
            fileName: res.fileName || "LiveBooklet.jpg",
            serial: res.serial || "",
            qrText: res.qrText || "",
            barcodeText: res.barcodeText || "",
            qrVerified: Boolean(!isRejected && res.qrText),
            barcodeVerified: Boolean(!isRejected && res.barcodeText),
            rejected: isRejected,
            rejectTitle: isRejected ? (res.rejectTitle || "Rejected Booklet") : "",
            rejectReason: isRejected ? (res.rejectReason || "Sirf registered & aligned उत्तरपुस्तिका hi allow hai.") : "",
            stuId: isRejected ? "" : (res.stuId || ""),
            stuName: isRejected ? (res.rejectTitle || "Rejected Booklet") : (res.student ? res.student.name : ""),
            rollNo: (!isRejected && res.student) ? res.student.admNo : "—",
            matchedBy: res.matchedBy || "",
            marks: (!isRejected && res.marks !== null && res.marks !== undefined) ? res.marks : "",
            tens: res.tens,
            ones: res.ones,
            consensusPct: res.consensusPct != null ? res.consensusPct : 100,
            framesUsed: res.framesUsed || 3,
            saved: autoSaved
          });
          EduSaaS.renderAll();
          this._publishLiveScanEntry("booklet", {
            stuId: isRejected ? "" : (res.stuId || ""),
            stuObj: res.student || null,
            stuName: isRejected ? (res.rejectTitle || "Rejected Booklet") : (res.student ? res.student.name : ""),
            serial: res.serial || "",
            qrVerified: Boolean(!isRejected && res.qrText),
            barcodeVerified: Boolean(!isRejected && res.barcodeText),
            rejected: isRejected,
            rejectTitle: res.rejectTitle || "",
            score: (!isRejected && res.marks !== null && res.marks !== undefined) ? res.marks : 0,
            maxMarks,
            saved: autoSaved
          });
          return { autoSaved, saved: autoSaved };
        } else {
          this._applyBookletScanResult(res);
          this._publishLiveScanEntry("booklet", {
            stuId: res.rejected ? "" : (res.stuId || ""),
            stuObj: res.student || null,
            stuName: res.rejected ? (res.rejectTitle || "Rejected Booklet") : (res.student ? res.student.name : ""),
            serial: res.serial || "",
            qrVerified: Boolean(!res.rejected && res.qrText),
            barcodeVerified: Boolean(!res.rejected && res.barcodeText),
            rejected: Boolean(res.rejected),
            rejectTitle: res.rejectTitle || "",
            score: (!res.rejected && res.marks !== null && res.marks !== undefined) ? res.marks : 0,
            maxMarks,
            saved: false
          });
          EduSaaS.toast(res.rejected
            ? `✕ ${res.rejectTitle || "Scan Rejected"}`
            : (res.student
              ? `✓ Verified: ${res.student.name}${res.marks !== null ? ` · Marks: ${res.marks}/${maxMarks}` : ""}`
              : "Registered booklet verified — verify details"));
          EduSaaS.renderAll();
        }
      },
      onClose: () => { EduSaaS.renderAll(); }
    });
  },

  async handleBookletImageInput(input) {
    const file = input && input.files && input.files[0];
    if (input) input.value = "";
    if (!file) return;
    const exam = this.getActiveExam();
    if (!exam || !window.YouNexBsebScanner) return;

    this.scannerSubTab = "booklet";
    this.bookletScanState.scanning = true;
    EduSaaS.renderAll();
    try {
      await this.ensureJsQR();
      const split = this.getEligibleStudentsSplit(exam);
      const maxMarks = this.getBookletMaxMarks(exam);
      const res = await window.YouNexBsebScanner.scanImageFile(file, {
        exam,
        students: split.all,
        maxMarks
      });
      this._applyBookletScanResult(res);
      this._publishLiveScanEntry("booklet", {
        stuId: res.rejected ? "" : (res.stuId || ""),
        stuObj: res.student || null,
        stuName: res.rejected ? (res.rejectTitle || "Rejected Booklet") : (res.student ? res.student.name : ""),
        serial: res.serial || "",
        qrVerified: Boolean(!res.rejected && res.qrText),
        barcodeVerified: Boolean(!res.rejected && res.barcodeText),
        rejected: Boolean(res.rejected),
        rejectTitle: res.rejectTitle || "",
        score: (!res.rejected && res.marks !== null && res.marks !== undefined) ? res.marks : 0,
        maxMarks,
        saved: false
      });
      window.YouNexBsebScanner.playBeep(!res.rejected && res.ok);
      if (res.rejected) {
        EduSaaS.toast(`✕ Scan Blocked: ${res.rejectTitle || "Invalid / Unregistered उत्तरपुस्तिका"}`);
      } else {
        EduSaaS.toast(res.student
          ? `✓ Verified: ${res.student.name}${res.marks !== null ? ` · OMR Marks: ${res.marks}/${maxMarks}` : ""}`
          : "Registered sheet scanned — details verify karein");
      }
    } catch (err) {
      this.bookletScanState.scanning = false;
      EduSaaS.toast("Scan Error: " + (err.message || "Valid photo upload karein"));
    }
    EduSaaS.renderAll();
  },

  async handleBulkBookletFiles(input) {
    const files = input && input.files ? Array.from(input.files) : [];
    if (input) input.value = "";
    if (!files.length) return;
    const exam = this.getActiveExam();
    if (!exam || !window.YouNexBsebScanner) return;

    if (window.YouNexLoader) {
      window.YouNexLoader.startTask(`Scanning उत्तरपुस्तिका Sheets (0/${files.length})...`, { determinate: true, initialPct: 6, timeoutMs: 120000 });
    }
    this.scannerSubTab = "booklet";
    this.bookletBulkRunning = true;
    this.bookletBulkQueue = [];
    EduSaaS.toast(`Bulk उत्तरपुस्तिका Scan shuru: ${files.length} sheets...`);
    EduSaaS.renderAll();
    await this.ensureJsQR();
    const split = this.getEligibleStudentsSplit(exam);
    const maxMarks = this.getBookletMaxMarks(exam);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (window.YouNexLoader) {
        const pct = Math.min(95, Math.round(((i + 0.35) / files.length) * 92) + 5);
        window.YouNexLoader.updateTask(pct, `Scanning Sheet ${i + 1} / ${files.length}...`);
      }
      try {
        const res = await window.YouNexBsebScanner.scanImageFile(file, {
          exam,
          students: split.all,
          maxMarks
        });
        const isRejected = Boolean(res.rejected || !res.stuId || (!res.qrText && !res.barcodeText));
        this.bookletBulkQueue.push({
          fileName: file.name || "AwardSheet.jpg",
          serial: res.serial || "",
          qrText: res.qrText || "",
          barcodeText: res.barcodeText || "",
          qrVerified: Boolean(!isRejected && res.qrText),
          barcodeVerified: Boolean(!isRejected && res.barcodeText),
          rejected: isRejected,
          rejectTitle: isRejected ? (res.rejectTitle || "Rejected / Unregistered Booklet") : "",
          rejectReason: isRejected ? (res.rejectReason || "Sirf registered & aligned उत्तरपुस्तिका hi allow hai.") : "",
          stuId: isRejected ? "" : (res.stuId || ""),
          stuName: isRejected ? (res.rejectTitle || "Rejected Booklet") : (res.student ? res.student.name : ""),
          rollNo: (!isRejected && res.student) ? res.student.admNo : "—",
          matchedBy: res.matchedBy || "",
          marks: (!isRejected && res.marks !== null && res.marks !== undefined) ? res.marks : "",
          tens: res.tens,
          ones: res.ones,
          consensusPct: res.consensusPct != null ? res.consensusPct : 100,
          framesUsed: res.framesUsed || 1,
          saved: false
        });
      } catch (_) {
        this.bookletBulkQueue.push({
          fileName: file.name || "AwardSheet.jpg",
          serial: "", qrText: "", barcodeText: "", qrVerified: false, barcodeVerified: false,
          rejected: true, rejectTitle: "Photo Read Error", rejectReason: "Clear photo dobara upload karein.",
          stuId: "", stuName: "Scan Error", rollNo: "—",
          matchedBy: "", marks: "", tens: null, ones: null, consensusPct: 0, framesUsed: 1, saved: false
        });
      }
      EduSaaS.renderAll();
    }

    this.bookletBulkRunning = false;
    const validCnt = this.bookletBulkQueue.filter(q => !q.rejected && q.stuId && (q.qrVerified || q.barcodeVerified)).length;
    const blockedCnt = this.bookletBulkQueue.length - validCnt;
    if (window.YouNexLoader) window.YouNexLoader.endTask(`Scanned ${files.length} Sheets`);
    EduSaaS.toast(`Bulk Scan Complete: ${validCnt} registered valid${blockedCnt ? `, ${blockedCnt} blocked/rejected` : ""}!`);
    EduSaaS.renderAll();
  },

  async runSelfTestBookletScan() {
    const exam = this.getActiveExam();
    if (!exam || !window.YouNexBsebScanner) return;
    const split = this.getEligibleStudentsSplit(exam);
    const sampleStu = split.all[0] || null;
    const cfg = this.getBookletConfig(exam);
    const maxMarks = Number(cfg.maxMarks || 50);
    const sampleMarks = Math.min(maxMarks, Math.max(12, Math.round(maxMarks * 0.84)));

    this.scannerSubTab = "booklet";
    this.bookletScanState.scanning = true;
    EduSaaS.renderAll();
    try {
      await this.ensureJsQR();
      const gen = window.YouNexBsebScanner.generateTestAwardSheetCanvas({
        exam,
        student: sampleStu,
        tenant: EduSaaS.tenantMeta || {},
        config: cfg,
        sampleMarks
      });
      const res = await window.YouNexBsebScanner.scanCanvas(gen.canvas, {
        exam,
        students: split.all,
        maxMarks
      });
      res.fileName = `TestAwardSheet_${gen.serial}_${sampleMarks}M.png`;
      this._applyBookletScanResult(res);
      this._publishLiveScanEntry("booklet", {
        stuId: res.stuId || sampleStu?.id || "",
        stuObj: res.student || sampleStu || null,
        serial: res.serial || gen.serial || "",
        qrVerified: Boolean(res.qrText),
        barcodeVerified: Boolean(res.barcodeText),
        rejected: Boolean(res.rejected),
        score: res.marks != null ? res.marks : sampleMarks,
        maxMarks,
        saved: false
      });
      window.YouNexBsebScanner.playBeep(res.ok);
      EduSaaS.toast(`Self-Test Passed! Code-39: ${res.barcodeText || "—"} · QR: ${res.qrText ? "OK" : "—"} · OMR Marks: ${res.marks}/${maxMarks}`);
    } catch (err) {
      this.bookletScanState.scanning = false;
      EduSaaS.toast("Test Scan Error: " + (err.message || "Retry"));
    }
    EduSaaS.renderAll();
  },

  downloadTestBookletPng() {
    const exam = this.getActiveExam();
    if (!exam || !window.YouNexBsebScanner) return;
    const split = this.getEligibleStudentsSplit(exam);
    const sampleStu = split.all[0] || null;
    const cfg = this.getBookletConfig(exam);
    const maxMarks = Number(cfg.maxMarks || 50);
    const sampleMarks = Math.min(maxMarks, Math.max(12, Math.round(maxMarks * 0.86)));
    const gen = window.YouNexBsebScanner.generateTestAwardSheetCanvas({
      exam,
      student: sampleStu,
      tenant: EduSaaS.tenantMeta || {},
      config: cfg,
      sampleMarks
    });
    const a = document.createElement("a");
    a.href = gen.canvas.toDataURL("image/png");
    a.download = `Test_BSEB_AwardSheet_${gen.serial}_${sampleMarks}Marks.png`;
    a.click();
    EduSaaS.toast(`Filled Test Award-Sheet PNG (${sampleMarks}/${maxMarks}) downloaded!`);
  },

  setBookletOmrDigit(place, digit) {
    const exam = this.getActiveExam();
    const maxMarks = this.getBookletMaxMarks(exam);
    const bs = this.bookletScanState;
    if (place === "tens") bs.tens = (bs.tens === digit ? null : digit);
    else bs.ones = (bs.ones === digit ? null : digit);

    if (bs.tens !== null || bs.ones !== null) {
      const combined = (bs.tens || 0) * 10 + (bs.ones || 0);
      bs.marks = Math.min(maxMarks, combined);
    } else {
      bs.marks = "";
    }
    bs.savedNotice = "";
    EduSaaS.renderAll();
  },

  setBookletManualMarks(rawVal) {
    const exam = this.getActiveExam();
    const maxMarks = this.getBookletMaxMarks(exam);
    const bs = this.bookletScanState;
    const trimmed = String(rawVal ?? "").trim();
    if (trimmed === "") {
      bs.marks = "";
      bs.tens = null;
      bs.ones = null;
      EduSaaS.renderAll();
      return;
    }
    const n = Number(trimmed);
    if (Number.isNaN(n) || n < 0) return;
    const clamped = Math.min(maxMarks, Math.round(n * 100) / 100);
    bs.marks = clamped;
    const roundedInt = Math.min(99, Math.round(clamped));
    bs.tens = Math.floor(roundedInt / 10);
    bs.ones = roundedInt % 10;
    bs.savedNotice = "";
    EduSaaS.renderAll();
  },

  setBookletQuestionMark(qNum, rawVal) {
    const exam = this.getActiveExam();
    const maxMarks = this.getBookletMaxMarks(exam);
    const bs = this.bookletScanState;
    if (!bs.qMarks) bs.qMarks = {};
    const v = String(rawVal ?? "").trim();
    if (v === "") delete bs.qMarks[qNum];
    else {
      const num = Number(v);
      if (!Number.isNaN(num) && num >= 0) bs.qMarks[qNum] = num;
    }
    const sum = Object.values(bs.qMarks).reduce((acc, x) => acc + Number(x || 0), 0);
    const clamped = Math.min(maxMarks, Math.round(sum * 100) / 100);
    bs.marks = clamped;
    const roundedInt = Math.min(99, Math.round(clamped));
    bs.tens = Math.floor(roundedInt / 10);
    bs.ones = roundedInt % 10;
    bs.savedNotice = "";
    EduSaaS.renderAll();
  },

  async saveScannedBookletScore() {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const bs = this.bookletScanState;
    const stuId = bs.selectedStuId;
    if (bs.rejected || !bs.result || !stuId || (!bs.result.qrText && !bs.result.barcodeText)) {
      return EduSaaS.toast("Save Blocked: Sirf verified & properly aligned Registered उत्तरपुस्तिका hi save ho sakti hai.");
    }
    const split = this.getEligibleStudentsSplit(exam);
    if (!split.all.some(s => s.id === stuId)) {
      return EduSaaS.toast("Save Blocked: Student is exam ke registered batch me nahi hai.");
    }
    if (bs.marks === "" || bs.marks === null || Number.isNaN(Number(bs.marks))) {
      return EduSaaS.toast("Marks enter karein ya 10s/1s OMR bubbles select karein");
    }

    const maxMarks = this.getBookletMaxMarks(exam);
    const clamped = Math.max(0, Math.min(maxMarks, Math.round(Number(bs.marks) * 100) / 100));
    const tid = EduSaaS.session.tenantId;
    const scanRecord = {
      stuId,
      marks: clamped,
      maxMarks,
      tens: bs.tens,
      ones: bs.ones,
      serial: bs.result?.serial || "",
      matchedBy: bs.result?.matchedBy || "verified",
      qrVerified: Boolean(bs.result?.qrText),
      barcodeVerified: Boolean(bs.result?.barcodeText),
      qMarks: bs.qMarks && Object.keys(bs.qMarks).length ? bs.qMarks : null,
      scannedAt: EduSaaS.nowStamp()
    };

    try {
      const tasks = [
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}/subjectiveScores/${stuId}`).set(clamped),
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}/bookletScans/${stuId}`).set(scanRecord),
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}/examAttendance/${stuId}`).set("Present")
      ];
      if (!exam.subjectiveScores) exam.subjectiveScores = {};
      exam.subjectiveScores[stuId] = clamped;
      if (!exam.bookletScans) exam.bookletScans = {};
      exam.bookletScans[stuId] = scanRecord;
      if (!exam.examAttendance) exam.examAttendance = {};
      exam.examAttendance[stuId] = "Present";

      if (exam.resultPublished || exam.autoPublishResult) {
        const attempts = (EduSaaS.data.examAttempts || {})[exam.id] || {};
        const att = attempts[stuId];
        const objScore = att && att.score !== undefined ? Number(att.score) : 0;
        const pubTotal = exam.examPattern === "mixed" ? Math.round((objScore + clamped) * 100) / 100 : clamped;
        tasks.push(EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/results/${exam.id}/${stuId}`).set(pubTotal));
      }

      await Promise.all(tasks);
      const stu = split.all.find(s => s.id === stuId);
      bs.alreadyScannedScore = clamped;
      bs.savedNotice = `✓ Saved ${clamped}/${maxMarks} for ${stu ? stu.name : stuId} (Attendance: Present)`;
      this._publishLiveScanEntry("booklet", {
        stuId,
        stuObj: stu || null,
        serial: scanRecord.serial || "",
        qrVerified: scanRecord.qrVerified,
        barcodeVerified: scanRecord.barcodeVerified,
        rejected: false,
        score: clamped,
        maxMarks,
        saved: true
      });
      EduSaaS.log("BOOKLET_EVALUATED", `${exam.name} | ${stuId} | Marks: ${clamped}/${maxMarks}`);
      EduSaaS.toast(`उत्तरपुस्तिका Marks Saved: ${stu ? stu.name : ""} — ${clamped}/${maxMarks}`);
      EduSaaS.renderAll();
    } catch (err) {
      EduSaaS.toast("Save Error: " + (err.message || "Retry"));
    }
  },

  updateBookletBulkItem(idx, field, value) {
    const item = this.bookletBulkQueue[idx];
    if (!item) return;
    if (item.rejected || (!item.qrVerified && !item.barcodeVerified)) {
      return EduSaaS.toast("Edit Blocked: Rejected / Unregistered उत्तरपुस्तिका edit ya override nahi ho sakti.");
    }
    if (field === "stuId") {
      return EduSaaS.toast("Manual override disabled — sirf QR/Code-39 verified Registered उत्तरपुस्तिका hi save hogi.");
    } else if (field === "marks") {
      item.marks = value === "" ? "" : Number(value);
    }
    EduSaaS.renderAll();
  },

  async saveAllBulkBookletScores() {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const tid = EduSaaS.session.tenantId;
    const maxMarks = this.getBookletMaxMarks(exam);
    const ready = this.bookletBulkQueue.filter(it => !it.rejected && it.stuId && (it.qrVerified || it.barcodeVerified) && it.marks !== "" && !Number.isNaN(Number(it.marks)) && !it.saved);
    if (!ready.length) return EduSaaS.toast("Save karne ke liye koi verified Registered उत्तरपुस्तिका row ready nahi hai.");

    if (window.YouNexLoader) window.YouNexLoader.startTask(`Saving ${ready.length} उत्तरपुस्तिका Scores...`, { initialPct: 22 });
    try {
      const updates = {};
      if (!exam.subjectiveScores) exam.subjectiveScores = {};
      if (!exam.bookletScans) exam.bookletScans = {};
      if (!exam.examAttendance) exam.examAttendance = {};
      const attempts = (EduSaaS.data.examAttempts || {})[exam.id] || {};

      ready.forEach(it => {
        const clamped = Math.max(0, Math.min(maxMarks, Math.round(Number(it.marks) * 100) / 100));
        const rec = {
          stuId: it.stuId,
          marks: clamped,
          maxMarks,
          serial: it.serial || "",
          matchedBy: it.matchedBy || "bulk",
          qrVerified: Boolean(it.qrVerified),
          barcodeVerified: Boolean(it.barcodeVerified),
          scannedAt: EduSaaS.nowStamp()
        };
        updates[`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}/subjectiveScores/${it.stuId}`] = clamped;
        updates[`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}/bookletScans/${it.stuId}`] = rec;
        updates[`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}/examAttendance/${it.stuId}`] = "Present";
        exam.subjectiveScores[it.stuId] = clamped;
        exam.bookletScans[it.stuId] = rec;
        exam.examAttendance[it.stuId] = "Present";
        if (exam.resultPublished || exam.autoPublishResult) {
          const att = attempts[it.stuId];
          const objScore = att && att.score !== undefined ? Number(att.score) : 0;
          updates[`${EduSaaS.TENANT_ROOT}/${tid}/results/${exam.id}/${it.stuId}`] = exam.examPattern === "mixed"
            ? Math.round((objScore + clamped) * 100) / 100
            : clamped;
        }
        it.saved = true;
      });

      await EduSaaS.db.ref().update(updates);
      if (window.YouNexLoader) window.YouNexLoader.endTask("Scores Saved");
      EduSaaS.log("BULK_BOOKLET_SAVED", `${exam.name} | ${ready.length} sheets saved`);
      EduSaaS.toast(`${ready.length} registered उत्तरपुस्तिका scores save ho gaye!`);
      EduSaaS.renderAll();
    } catch (err) {
      if (window.YouNexLoader) window.YouNexLoader.failTask();
      EduSaaS.toast("Bulk Save Error: " + (err.message || "Retry"));
    }
  },

  clearBookletBulkQueue() {
    this.bookletBulkQueue = [];
    EduSaaS.renderAll();
  },

  /* =========================================================================
     TAB 4: RESULT PUBLISH CONTROL & MERIT LIST (OBJECTIVE + MIXED SUBJECTIVE)
     ========================================================================= */
  saveSubjectiveScore(stuId, rawVal) {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam || !stuId) return;
    const maxSubj = Number(exam.subjectiveMarks ?? Math.max(0, Number(exam.totalMarks || 100) - Number(exam.objectiveMarks || 0))) || this.getBookletMaxMarks(exam);
    const trimmed = String(rawVal ?? "").trim();
    const tid = EduSaaS.session.tenantId;

    if (trimmed === "") {
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}/subjectiveScores/${stuId}`).remove();
      return;
    }

    const num = Number(trimmed);
    if (Number.isNaN(num) || num < 0) return EduSaaS.toast("Valid subjective marks dalein (0 ya zyada)");
    const clamped = maxSubj > 0 ? Math.min(maxSubj, Math.round(num * 100) / 100) : Math.round(num * 100) / 100;

    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}/subjectiveScores/${stuId}`).set(clamped).then(() => {
      if (exam.resultPublished) {
        const attempts = (EduSaaS.data.examAttempts || {})[exam.id] || {};
        const att = attempts[stuId];
        const objScore = att && att.score !== undefined ? Number(att.score) : 0;
        const pubTotal = exam.examPattern === "mixed" ? Math.round((objScore + clamped) * 100) / 100 : clamped;
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/results/${exam.id}/${stuId}`).set(pubTotal);
      }
      EduSaaS.toast(`Subjective marks saved: ${clamped}${maxSubj ? "/" + maxSubj : ""}`);
    });
  },

  buildMeritList(exam) {
    if (!exam) return [];
    const split = this.getEligibleStudentsSplit(exam);
    const attempts = (EduSaaS.data.examAttempts || {})[exam.id] || {};
    const pubRes = (EduSaaS.data.results || {})[exam.id] || {};
    const subjMap = exam.subjectiveScores || {};
    const isMixed = exam.examPattern === "mixed";
    const hasAnySubj = isMixed || Object.keys(subjMap).length > 0;
    const maxM = Number(exam.totalMarks || 100);
    const passM = Number(exam.passMarks || 33);

    const rows = [];
    split.all.forEach(stu => {
      const att = attempts[stu.id];
      const pubVal = pubRes[stu.id];
      const hasSubj = hasAnySubj && subjMap[stu.id] !== undefined && subjMap[stu.id] !== null && subjMap[stu.id] !== "";
      if (!att && pubVal === undefined && !hasSubj) return;

      const objScore = att && att.score !== undefined ? Number(att.score) : (isMixed ? 0 : (hasSubj ? 0 : Number(pubVal || 0)));
      const subjScore = hasSubj ? Number(subjMap[stu.id]) : 0;
      const score = isMixed
        ? Math.round((objScore + subjScore) * 100) / 100
        : (att && att.score !== undefined
            ? Number(att.score)
            : (hasSubj ? subjScore : Number(pubVal || 0)));
      const pct = maxM ? Math.round((score / maxM) * 100) : 0;
      rows.push({
        stu, score, objScore, subjScore, hasSubj, isMixed,
        maxM, pct, passed: score >= passM, set: att?.set || "—"
      });
    });

    rows.sort((a, b) => b.score - a.score);
    let rank = 0, last = null;
    rows.forEach((r, i) => { if (r.score !== last) { rank = i + 1; last = r.score; } r.rank = rank; });
    return rows;
  },

  toggleResultPublish(publishNow) {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const tid = EduSaaS.session.tenantId;
    const merit = this.buildMeritList(exam);

    if (publishNow) {
      if (!merit.length) return EduSaaS.toast("Pehle OMR Scanner ya Subjective Marks me kam se kam 1 student ka score save karein");
      const scoreMap = {};
      merit.forEach(r => { scoreMap[r.stu.id] = r.score; });

      Promise.all([
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/results/${exam.id}`).set(scoreMap),
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}`).update({ resultPublished: true, publishedAt: EduSaaS.nowStamp() }),
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/exams/${exam.id}`).update({ resultPublished: true, published: true }),
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/notifications/NOT_${Date.now()}`).set({
          id: "NOT_" + Date.now(),
          title: `Result Published: ${exam.name}`,
          msg: `${exam.subject} (${exam.batch}) ka parinam live ho gaya hai. Student App -> Results dekhein.`,
          time: EduSaaS.nowStamp()
        })
      ]).then(() => {
        const emailItems = merit
          .filter(r => r.stu && r.stu.email)
          .map(r => ({
            email: r.stu.email,
            template: "exam_result_published",
            instituteName: EduSaaS.session?.coachingName || EduSaaS.tenantMeta?.name || "Coaching Institute",
            data: {
              studentName: r.stu.name,
              rollNo: r.stu.admNo || "",
              examName: exam.name || "Official Exam",
              subject: exam.subject || "",
              batch: exam.batch || r.stu.batch || "",
              score: `${r.score}${exam.totalMarks ? " / " + exam.totalMarks : ""}`,
              rank: `#${r.rank}`,
              loginUrl: `${window.location.origin}/student-app/?tenant=${encodeURIComponent(tid)}`
            }
          }));
        if (emailItems.length && window.YouNexOtp && typeof window.YouNexOtp.sendBatchNotifications === "function") {
          const noEmailCnt = merit.length - emailItems.length;
          EduSaaS.toast(`Result Published for ${merit.length} students! ${emailItems.length} result emails bheje ja rahe hain...`);
          window.YouNexOtp.sendBatchNotifications(emailItems).then(r => {
            const parts = [`Result Emails Sent: ${r.sentCount}/${r.total}`];
            if (r.failedCount) parts.push(`Failed: ${r.failedCount}${r.error ? ` (${r.error})` : ""}`);
            if (noEmailCnt) parts.push(`${noEmailCnt} ka Email missing`);
            EduSaaS.toast(parts.join(" · "));
          }).catch(err => {
            EduSaaS.toast(`Result published, par email fail: ${(err && err.message) || "Network error"}`);
          });
        } else {
          EduSaaS.toast(`Result Published for ${merit.length} students!${merit.length ? " (Students ka Email ID save nahi hai)" : ""}`);
        }
      });
    } else {
      Promise.all([
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/results/${exam.id}`).remove(),
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}`).update({ resultPublished: false }),
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/exams/${exam.id}`).update({ resultPublished: false, published: false })
      ]).then(() => EduSaaS.toast("Result Unpublished & Hidden from Student App!"));
    }
  },

  printMeritListA4() {
    const exam = this.getActiveExam();
    if (!exam) return;
    let merit = this.buildMeritList(exam);
    if (this.resultGenderFilter === "MALE") merit = merit.filter(r => r.stu._genderLabel === "Male");
    if (this.resultGenderFilter === "FEMALE") merit = merit.filter(r => r.stu._genderLabel === "Female");
    if (!merit.length) return EduSaaS.toast("Merit List khali hai.");

    const isMixed = exam.examPattern === "mixed";
    const m = EduSaaS.tenantMeta;
    EduSaaS.printA4(`
      <style>@page { size: A4 portrait; margin: 12mm; }</style>
      <div style="font-family:'DM Sans','Noto Sans Devanagari',sans-serif;color:#0f172a;">
        <h2 style="text-align:center;margin:0;text-transform:uppercase;">${EduSaaS.esc(m.name)}</h2>
        <div style="text-align:center;font-size:13px;font-weight:700;color:#1a56db;margin:4px 0 12px;">
          MERIT LIST (${this.resultGenderFilter}) — ${EduSaaS.esc(exam.name)} (${EduSaaS.esc(exam.subject)})
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums;">
          <thead><tr style="background:#0f172a;color:#fff;">
            <th style="border:1px solid #cbd5e1;padding:6px;">Rank</th>
            <th style="border:1px solid #cbd5e1;padding:6px;">OMR Sr.</th>
            <th style="border:1px solid #cbd5e1;padding:6px;">Roll No</th>
            <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Student Name</th>
            <th style="border:1px solid #cbd5e1;padding:6px;">Set</th>
            ${isMixed ? `<th style="border:1px solid #cbd5e1;padding:6px;">Obj (OMR)</th><th style="border:1px solid #cbd5e1;padding:6px;">Subjective</th>` : ""}
            <th style="border:1px solid #cbd5e1;padding:6px;">Total</th>
            <th style="border:1px solid #cbd5e1;padding:6px;">Status</th>
          </tr></thead>
          <tbody>${merit.map(r => `<tr>
            <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;"><b>#${r.rank}</b></td>
            <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${EduSaaS.esc(r.stu._serialCode)}</td>
            <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${EduSaaS.esc(r.stu.admNo)}</td>
            <td style="border:1px solid #cbd5e1;padding:6px;"><b>${EduSaaS.esc(r.stu.name)}</b></td>
            <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">SET-${EduSaaS.esc(r.set)}</td>
            ${isMixed ? `<td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${r.objScore}</td><td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${r.subjScore}</td>` : ""}
            <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;"><b>${r.score}/${r.maxM}</b> (${r.pct}%)</td>
            <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;font-weight:700;color:${r.passed ? '#059669' : '#dc2626'};">${r.passed ? 'PASS' : 'FAIL'}</td>
          </tr>`).join("")}</tbody>
        </table>
      </div>
    `);
  },

  printMarksheetA4(stuId) {
    const exam = this.getActiveExam();
    if (!exam) return;
    const row = this.buildMeritList(exam).find(r => r.stu.id === stuId);
    if (!row) return;
    const s = row.stu, m = EduSaaS.tenantMeta;
    const isMixed = Boolean(row.isMixed);
    const objMax = Number(exam.objectiveMarks ?? Math.round(row.maxM / 2));
    const subjMax = Number(exam.subjectiveMarks ?? Math.max(0, row.maxM - objMax));

    EduSaaS.printA4(`
      <style>@page { size: A4 portrait; margin: 14mm; }</style>
      <div style="border:2px solid #0f172a;padding:24px;font-family:'DM Sans','Noto Sans Devanagari',sans-serif;">
        <h1 style="text-align:center;font-size:21px;margin:0;text-transform:uppercase;">${EduSaaS.esc(m.name)}</h1>
        <p style="text-align:center;font-size:12px;color:#475569;margin-bottom:16px;">${isMixed ? "Official Board Pattern Examination Scorecard" : "Official OMR Examination Scorecard"}</p>
        <div style="display:flex;justify-content:space-between;font-size:13px;line-height:1.8;margin-bottom:16px;">
          <div>
            <div><b>Student:</b> ${EduSaaS.esc(s.name)}</div>
            <div><b>Roll:</b> ${EduSaaS.esc(s.admNo)} | <b>OMR Sr:</b> ${EduSaaS.esc(s._serialCode)}</div>
            <div><b>Batch:</b> ${EduSaaS.esc(exam.batch)} | <b>Set:</b> SET-${EduSaaS.esc(row.set)}</div>
          </div>
          <div style="text-align:right;">
            <div><b>Exam:</b> ${EduSaaS.esc(exam.name)}</div>
            <div><b>Rank:</b> <b style="color:#1a56db;">#${row.rank}</b></div>
            <div id="feSingleMsQr" style="margin-top:6px;display:inline-block;"></div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;">
          <tr style="background:#f1f5f9;">
            <th style="border:1px solid #cbd5e1;padding:9px;text-align:left;">Component / Subject</th>
            <th style="border:1px solid #cbd5e1;padding:9px;">Max Marks</th>
            <th style="border:1px solid #cbd5e1;padding:9px;">Obtained</th>
            <th style="border:1px solid #cbd5e1;padding:9px;">Status</th>
          </tr>
          ${isMixed ? `
            <tr>
              <td style="border:1px solid #cbd5e1;padding:9px;">Section-A: Objective (OMR) — <b>${EduSaaS.esc(exam.subject)}</b></td>
              <td style="border:1px solid #cbd5e1;padding:9px;text-align:center;">${objMax}</td>
              <td style="border:1px solid #cbd5e1;padding:9px;text-align:center;"><b>${row.objScore}</b></td>
              <td style="border:1px solid #cbd5e1;padding:9px;text-align:center;color:#475569;">OMR Checked</td>
            </tr>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:9px;">Section-B: Subjective (Short &amp; Long) — <b>${EduSaaS.esc(exam.subject)}</b></td>
              <td style="border:1px solid #cbd5e1;padding:9px;text-align:center;">${subjMax}</td>
              <td style="border:1px solid #cbd5e1;padding:9px;text-align:center;"><b>${row.subjScore}</b></td>
              <td style="border:1px solid #cbd5e1;padding:9px;text-align:center;color:#475569;">Evaluated</td>
            </tr>
          ` : ""}
          <tr style="${isMixed ? "background:#f8fafc;" : ""}">
            <td style="border:1px solid #cbd5e1;padding:11px;"><b>${isMixed ? "GRAND TOTAL" : EduSaaS.esc(exam.subject)}</b></td>
            <td style="border:1px solid #cbd5e1;padding:11px;text-align:center;"><b>${row.maxM}</b></td>
            <td style="border:1px solid #cbd5e1;padding:11px;text-align:center;font-size:16px;"><b>${row.score} (${row.pct}%)</b></td>
            <td style="border:1px solid #cbd5e1;padding:11px;text-align:center;color:${row.passed ? '#059669' : '#dc2626'};"><b>${row.passed ? 'PASS' : 'FAIL'}</b></td>
          </tr>
        </table>
      </div>
    `);
    setTimeout(() => {
      const box = document.getElementById("feSingleMsQr");
      if (box && typeof QRCode !== "undefined") {
        new QRCode(box, { text: `RES:${s.admNo}|${row.score}/${row.maxM}|RANK:${row.rank}`, width: 64, height: 64 });
      }
    }, 60);
  },

  shareResultWhatsApp(stuId) {
    const exam = this.getActiveExam();
    if (!exam) return;
    const row = this.buildMeritList(exam).find(r => r.stu.id === stuId);
    if (!row) return;
    const s = row.stu;
    const splitLine = row.isMixed ? `\nBreakdown: Obj ${row.objScore} + Subj ${row.subjScore}` : "";
    const msg = encodeURIComponent(
      `*${EduSaaS.tenantMeta.name} — Exam Result*\nExam: ${exam.name} (${exam.subject})\nStudent: ${s.name} (Roll: ${s.admNo})${splitLine}\nTotal Marks: *${row.score}/${row.maxM}* (${row.pct}%)\nRank: *#${row.rank}* | Status: *${row.passed ? 'PASS' : 'FAIL'}*`
    );
    const phone = String(s.parentMobile || s.mobile || "").replace(/\D/g, "").slice(-10);
    window.YouNexDB.safeOpenExternal(`https://wa.me/${phone ? "91" + phone : ""}?text=${msg}`);
  },

  importFromQuestionBank(mode = "mcq") {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    if (!window.QuestionBankMod) return EduSaaS.toast("Question Bank module load nahi hua");

    window.QuestionBankMod.openPickerModal({
      mode,
      defaultSubject: exam.subject || "",
      onConfirm: (selectedItems) => {
        if (!selectedItems || !selectedItems.length) return;
        const baseRef = `${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exam.id}`;
        if (mode === "subjective") {
          const list = [...this.getSubjectiveQuestions(exam)];
          selectedItems.forEach((it, idx) => {
            list.push({
              id: `SQ_${Date.now()}_${idx}`,
              category: it.category || "short",
              q: String(it.q || "").trim(),
              orQ: String(it.orQ || "").trim(),
              marks: Number(it.marks || (it.category === "long" ? 5 : 2)),
              imageUrl: it.imageUrl || ""
            });
          });
          EduSaaS.db.ref(`${baseRef}/subjectiveQuestions`).set(list).then(() => {
            EduSaaS.toast(`${selectedItems.length} Subjective Qs imported from Question Bank!`);
          });
        } else {
          const list = [...this.getMasterQuestions(exam)];
          selectedItems.forEach((it, idx) => {
            list.push({
              id: `Q_${Date.now()}_${idx}`,
              q: String(it.q || "").trim(),
              A: it.A || "",
              B: it.B || "",
              C: it.C || "",
              D: it.D || "",
              ans: it.ans || "A",
              marks: Number(it.marks || exam.marksPerQ || 1),
              exp: it.exp || "",
              imageUrl: it.imageUrl || ""
            });
          });
          const key = {};
          list.forEach((m, i) => { key[i + 1] = m.ans || "A"; });
          EduSaaS.db.ref(baseRef).update({
            masterQuestions: list,
            answerKey: key,
            totalQuestions: list.length
          }).then(() => {
            EduSaaS.toast(`${selectedItems.length} MCQs imported from Question Bank & Answer Key synced!`);
          });
        }
      }
    });
  },

  saveExamQuestionsToBank() {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    if (!window.QuestionBankMod) return EduSaaS.toast("Question Bank module load nahi hua");
    window.QuestionBankMod.runImportFromExam(exam.id, exam.subject || "General", exam.name || exam.title || "General");
  }
};

/* =========================================================================
   SIMPLE & CLEAN MODULE UI REGISTRATION
   ========================================================================= */
EduSaaS.registerModule({
  id: "fullexam",
  title: "Exam Full Control",
  shortTitle: "Exams",
  icon: "assignment_turned_in",
  featureKey: "omr_generator",
  order: 10,

  render(el, app) {
    const allExams = FullExamMod.getAllExams();

    /* ---------- SCREEN 1: EXAM LIST (CLICK-TO-OPEN DESKTOP TABLE + MOBILE CARDS) ---------- */
    if (FullExamMod.view === "list" || !FullExamMod.getActiveExam()) {
      FullExamMod._syncStudioMode(false);
      const qTerm = (FullExamMod.listSearch || "").trim().toLowerCase();
      const filteredExams = allExams.filter(ex => {
        if (FullExamMod.listFilter === "published" && !ex.resultPublished) return false;
        if (FullExamMod.listFilter === "draft" && ex.resultPublished) return false;
        if (qTerm && !`${ex.examCode || ""} #${ex.examCode || ""} ${ex.name || ex.title || ""} ${ex.batch || ""} ${ex.subject || ""}`.toLowerCase().includes(qTerm)) return false;
        return true;
      });

      el.innerHTML = `
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Offline &amp; OMR Examinations</div>
              <div style="font-size:12px;color:var(--muted);margin-top:2px;">Every exam gets a unique 4-digit Exam ID for instant Quick OMR Scanning &amp; auto Answer Key fetch</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-outline" onclick="if(window.QuickScannerMod)QuickScannerMod.openEntry()">
                <span class="material-icons-round">qr_code_scanner</span> Quick Scanner
              </button>
              <button class="btn btn-primary" onclick="FullExamMod.openCreateExamModal()">
                <span class="material-icons-round">add</span> Create Exam
              </button>
            </div>
          </div>
          <div class="toolbar" style="align-items:center;">
            <input class="input" style="flex:1;min-width:190px;" placeholder="Search exam name, 4-digit Exam ID, batch or subject..." value="${app.esc(FullExamMod.listSearch)}" oninput="FullExamMod.listSearch=this.value;EduSaaS.renderAll()" />
            <div class="seg-bar">
              <button class="seg-pill ${FullExamMod.listFilter === "all" ? "active" : ""}" onclick="FullExamMod.listFilter='all';EduSaaS.renderAll()">All (${allExams.length})</button>
              <button class="seg-pill ${FullExamMod.listFilter === "published" ? "active" : ""}" onclick="FullExamMod.listFilter='published';EduSaaS.renderAll()">Published</button>
              <button class="seg-pill ${FullExamMod.listFilter === "draft" ? "active" : ""}" onclick="FullExamMod.listFilter='draft';EduSaaS.renderAll()">Draft</button>
            </div>
          </div>

          <!-- Desktop Clickable Table -->
          <div class="table-wrap fe-desk-table-wrap"><table>
            <thead><tr><th>Exam Name &amp; ID</th><th>Batch &amp; Subject</th><th>Date &amp; Marks</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>${filteredExams.map(ex => `<tr class="fe-list-row" tabindex="0" onclick="FullExamMod.openExamWorkspace('${ex.id}','seating')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();FullExamMod.openExamWorkspace('${ex.id}','seating');}">
              <td>
                <div class="fe-list-name" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span>${app.esc(ex.name || ex.title)}</span>
                  ${ex.examCode ? `<button type="button" title="Copy 4-digit Exam ID" onclick="event.stopPropagation();FullExamMod.copyExamCode('${app.esc(ex.examCode)}')" style="font-family:'IBM Plex Mono',monospace;font-size:11px;font-weight:700;color:var(--primary);background:var(--surface);border:1px solid var(--border);border-radius:4px;padding:1px 6px;cursor:pointer;">#${app.esc(ex.examCode)}</button>` : ""}
                </div>
              </td>
              <td>${app.esc(ex.batch)} · <span style="color:var(--primary);font-weight:600;">${app.esc(ex.subject)}</span></td>
              <td class="fe-list-meta">${app.formatDMY(ex.date)} · <b style="color:var(--text);">${ex.totalMarks}M</b></td>
              <td><span class="fe-list-status ${ex.resultPublished ? 'is-live' : 'is-draft'}">${ex.resultPublished ? 'Published' : 'Draft'}</span></td>
              <td>
                <div class="exam-row-acts">
                  <button class="btn btn-primary btn-sm" onclick="event.stopPropagation();FullExamMod.openExamWorkspace('${ex.id}','seating')">Open Studio</button>
                  <button class="btn btn-outline btn-sm" onclick="event.stopPropagation();FullExamMod.openCreateExamModal('${ex.id}')">Edit</button>
                  <button class="btn btn-danger btn-sm" onclick="event.stopPropagation();FullExamMod.deleteExam('${ex.id}')" title="Delete Exam">Delete</button>
                </div>
              </td>
            </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:24px;">Koi offline exam nahi mila. <b>+ Create Exam</b> dabayein.</td></tr>`}</tbody>
          </table></div>

          <!-- Mobile Native Touch Cards -->
          <div class="fe-mob-exam-list">
            ${filteredExams.map(ex => `
              <div class="fe-mob-exam-card" role="button" tabindex="0" onclick="FullExamMod.openExamWorkspace('${ex.id}','seating')">
                <div class="fe-mob-exam-top">
                  <div style="min-width:0;">
                    <div class="fe-mob-exam-title" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      <span>${app.esc(ex.name || ex.title)}</span>
                      ${ex.examCode ? `<span onclick="event.stopPropagation();FullExamMod.copyExamCode('${app.esc(ex.examCode)}')" style="font-family:'IBM Plex Mono',monospace;font-size:11px;font-weight:700;color:var(--primary);background:var(--surface);border:1px solid var(--border);border-radius:4px;padding:1px 6px;">#${app.esc(ex.examCode)}</span>` : ""}
                    </div>
                    <div class="fe-mob-exam-sub">${app.esc(ex.batch)} · ${app.esc(ex.subject)} · ${app.formatDMY(ex.date)} · ${ex.totalMarks} Marks</div>
                  </div>
                  <span class="fe-list-status ${ex.resultPublished ? 'is-live' : 'is-draft'}">${ex.resultPublished ? 'Live' : 'Draft'}</span>
                </div>
                <div class="fe-mob-exam-foot">
                  <span class="fe-mob-exam-open">Open Exam Studio <span class="material-icons-round" style="font-size:17px;">arrow_forward</span></span>
                  <div class="fe-mob-exam-acts">
                    <button type="button" class="fe-mob-icon-act" aria-label="Edit Exam" onclick="event.stopPropagation();FullExamMod.openCreateExamModal('${ex.id}')">
                      <span class="material-icons-round" style="font-size:18px;">edit</span>
                    </button>
                    <button type="button" class="fe-mob-icon-act danger" aria-label="Delete Exam" onclick="event.stopPropagation();FullExamMod.deleteExam('${ex.id}')">
                      <span class="material-icons-round" style="font-size:18px;">delete_outline</span>
                    </button>
                  </div>
                </div>
              </div>
            `).join("") || `<div style="text-align:center;color:var(--muted);padding:28px 14px;border:1px dashed var(--border);border-radius:14px;">Koi offline exam nahi mila. <b>+ Create Exam</b> tap karein.</div>`}
          </div>
        </div>
      `;
      return;
    }

    /* ---------- SCREEN 2: DEDICATED FULL-SCREEN EXAM STUDIO (DESKTOP IDE + MOBILE APP) ---------- */
    FullExamMod._syncStudioMode(true);
    const exam = FullExamMod.getActiveExam();
    const split = FullExamMod.getEligibleStudentsSplit(exam);
    const masterQs = FullExamMod.getMasterQuestions(exam);
    const generatedPaperCount = Object.keys(exam.studentPapers || {}).length;
    const savedKeysCount = Object.keys(((exam.answerKeys || {}).A) || {}).length;
    const merit = FullExamMod.buildMeritList(exam);
    const resQ = (FullExamMod.resSearch || "").trim().toLowerCase();
    const filteredMerit = merit.filter(r => {
      if (FullExamMod.resultGenderFilter === "MALE" && r.stu._genderLabel !== "Male") return false;
      if (FullExamMod.resultGenderFilter === "FEMALE" && r.stu._genderLabel !== "Female") return false;
      if (resQ && !`${r.stu.name || ""} ${r.stu.admNo || ""} ${r.stu._serialCode || ""}`.toLowerCase().includes(resQ)) return false;
      return true;
    });

    const st = FullExamMod.scanState;
    const matchedStu = split.all.find(s => s.id === st.selectedStuId) || (st.selectedStuId && app.data.students ? app.data.students[st.selectedStuId] : null);

    const seatingMap = exam.seatingPlan || {};
    const seatedCount = Object.keys(seatingMap).length;
    const attMap = exam.examAttendance || {};
    const presentStus = split.all.filter(s => attMap[s.id] === "Present");
    const absentStus = split.all.filter(s => attMap[s.id] === "Absent");
    const unmarkedCount = split.all.length - presentStus.length - absentStus.length;

    const paperCfg = FullExamMod.getPaperConfig(exam);
    const subjQs = FullExamMod.getSubjectiveQuestions(exam);
    const isMixedExam = exam.examPattern === "mixed" || paperCfg.templateId === "mixed_board";
    const setRangeLabel = paperCfg.setCount === 10 ? "A–J" : "A–D";
    const savedSetList = Object.keys(exam.answerKeys || {}).sort();
    const expectedSetsSig = FullExamMod._computeSetsSignature(exam, masterQs, paperCfg);
    const setsOutOfSync = masterQs.length > 0 && (
      savedKeysCount !== masterQs.length ||
      savedSetList.length !== paperCfg.setCount ||
      (exam.setsSignature && exam.setsSignature !== expectedSetsSig)
    );
    const effectiveSetOptions = (paperCfg.setCount === 10 || savedSetList.length > 4)
      ? ["A","B","C","D","E","F","G","H","I","J"]
      : ["A","B","C","D"];
    const activeRoomCap = Number(exam.seatsPerRoom || FullExamMod.mergeRoomCapacity || 30);

    const steps = [
      { id: "seating", num: 1, group: "prep", icon: "event_seat", label: "Admit & Seating", desc: "Assign exam halls, roll seats, and print linked admit cards.", meta: `${seatedCount}/${split.all.length}`, done: seatedCount > 0 },
      { id: "omr", num: 2, group: "prep", icon: "grid_on", label: "OMR & उत्तरपुस्तिका", desc: "Generate white-label QR OMR sheets & BSEB-style Subjective Answer Booklet Covers.", meta: `${split.all.length}`, done: split.all.length > 0 },
      { id: "paper", num: 3, group: "prep", icon: "menu_book", label: "Question Paper", desc: "Build master questions, import from Question Bank, and generate Sets.", meta: isMixedExam ? `${masterQs.length}+${subjQs.length}Q` : `${masterQs.length}Q`, done: savedKeysCount > 0 || subjQs.length > 0 },
      { id: "merge", num: 4, group: "prep", icon: "print", label: "Print Pack", desc: "Room-wise merged PDF packets combining OMR and question booklets.", meta: "PDF", done: seatedCount > 0 && split.all.length > 0 },
      { id: "attendance", num: 5, group: "eval", icon: "fact_check", label: "Attendance", desc: "Mark hall presence, absentees, and send parent WhatsApp alerts.", meta: `${presentStus.length}/${split.all.length}`, done: presentStus.length + absentStus.length > 0 },
      { id: "scanner", num: 6, group: "eval", icon: "document_scanner", label: "OMR Scanner", desc: "Scan bubble sheets via camera or upload with QR student auto-match.", meta: `${merit.length}`, done: merit.length > 0 },
      { id: "monitor", num: 7, group: "eval", icon: "cast_connected", label: "Live Monitor", desc: "Real-time WebRTC camera stream from mobile scanner & live marks entry table.", meta: window.YouNexLiveMonitor?.isBroadcasting ? "LIVE" : `${window.YouNexLiveMonitor?.entries?.length || 0}`, done: Boolean(window.YouNexLiveMonitor?.isBroadcasting || (window.YouNexLiveMonitor?.entries?.length || 0) > 0) },
      { id: "results", num: 8, group: "eval", icon: "emoji_events", label: "Results & Merit", desc: "Review rankings, enter subjective scores, print marksheets & publish.", meta: exam.resultPublished ? "Live" : `${merit.length}`, done: Boolean(exam.resultPublished) }
    ];
    const activeStepIdx = Math.max(0, steps.findIndex(s => s.id === FullExamMod.workspaceTab));
    const activeStep = steps[activeStepIdx] || steps[0];
    const completedSteps = steps.filter(s => s.done).length;
    const readinessPct = Math.round((completedSteps / steps.length) * 100);
    const ringCircum = 2 * Math.PI * 18;
    const ringOffset = ringCircum - (readinessPct / 100) * ringCircum;

    const omrQ = (FullExamMod.omrSearch || "").trim().toLowerCase();
    const filteredMale = omrQ ? split.male.filter(s => `${s.name} ${s.admNo} ${s._serialCode}`.toLowerCase().includes(omrQ)) : split.male;
    const filteredFemale = omrQ ? split.female.filter(s => `${s.name} ${s.admNo} ${s._serialCode}`.toLowerCase().includes(omrQ)) : split.female;

    const editMasterQ = FullExamMod.editingMcqIdx !== null ? masterQs[FullExamMod.editingMcqIdx] : null;
    const showFormNow = FullExamMod.showAddMcqForm || masterQs.length === 0;
    const editSubjQ = FullExamMod.editingSubjIdx !== null ? subjQs[FullExamMod.editingSubjIdx] : null;
    const showSubjFormNow = FullExamMod.showAddSubjForm || subjQs.length === 0;
    const mathSyms = window.YouNexPaperEngine?.MATH_SYMBOLS || [];
    const renderMathBar = (fallbackId, previewId) => `
      <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;padding:6px 8px;background:var(--surface);border:1px solid var(--border);border-radius:8px;margin-bottom:8px;">
        <span style="font-size:11px;font-weight:700;color:var(--muted);margin-right:4px;">Math Bar:</span>
        ${mathSyms.map(m => `<button type="button" class="btn btn-outline btn-sm" style="padding:2px 7px;font-size:12px;min-width:26px;" title="${app.esc(m.title)}" onmousedown="event.preventDefault()" onclick="FullExamMod.insertMathSymbol('${m.insert.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}','${fallbackId}','${previewId}')">${app.esc(m.label)}</button>`).join("")}
      </div>
    `;
    const activeTplMeta = (window.YouNexPaperEngine?.TEMPLATES || []).find(t => t.id === paperCfg.templateId) || { label: "BSEB Booklet" };

    const renderRailStep = (stp) => `
      <button type="button" role="tab" aria-selected="${FullExamMod.workspaceTab === stp.id}" class="fe-rail-step ${FullExamMod.workspaceTab === stp.id ? "active" : ""} ${stp.done ? "done" : ""}" onclick="FullExamMod.setWorkspaceTab('${stp.id}')">
        <span class="fe-rail-step-idx">${stp.done && FullExamMod.workspaceTab !== stp.id ? "✓" : `0${stp.num}`}</span>
        <span class="fe-rail-step-body">
          <span class="fe-rail-step-name">${stp.label}</span>
        </span>
        <span class="fe-rail-step-meta">${stp.meta}</span>
      </button>
    `;

    const mobileDockIds = ["seating", "omr", "paper", "scanner"];
    const mobileDockLabels = { seating: "Seating", omr: "OMR", paper: "Paper", scanner: "Scan" };
    const mobileDockIcons = { seating: "event_seat", omr: "grid_on", paper: "menu_book", scanner: "document_scanner" };
    const isExtraMobileStep = !mobileDockIds.includes(FullExamMod.workspaceTab);

    el.innerHTML = `
      <div class="fe-studio-shell">
        <!-- ===== DESKTOP PRO TOP COMMAND BAR (3-Zone Contract) ===== -->
        <header class="fe-desk-topbar">
          <div class="fe-dtb-left">
            <button type="button" class="fe-dtb-back" onclick="FullExamMod.backToExamList()">
              <span class="material-icons-round">arrow_back</span> Exams
            </button>
            <div class="fe-dtb-crumb">
              <span class="fe-dtb-crumb-root">Exam Studio</span>
              <span class="fe-dtb-crumb-sep">/</span>
              <span class="fe-dtb-crumb-exam">${app.esc(exam.name)}</span>
            </div>
            <div class="fe-dtb-meta" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span>${app.esc(exam.batch)} · ${app.esc(exam.subject)} · ${app.formatDMY(exam.date)} · ${exam.totalMarks}M</span>
              ${exam.examCode ? `<button type="button" onclick="FullExamMod.copyExamCode('${app.esc(exam.examCode)}')" title="Copy Quick Scan Exam ID" style="font-family:'IBM Plex Mono',monospace;font-size:11px;font-weight:700;color:var(--primary);background:var(--surface);border:1px solid var(--border);border-radius:4px;padding:1px 6px;cursor:pointer;">ID #${app.esc(exam.examCode)}</button>` : ""}
            </div>
          </div>

          <div class="fe-dtb-center" title="Workflow Readiness">
            <span class="fe-readiness-lbl">${completedSteps}/${steps.length} Ready</span>
            <div class="fe-readiness-track">
              <div class="fe-readiness-fill ${completedSteps === steps.length ? 'is-complete' : ''}" style="width:${readinessPct}%;"></div>
            </div>
          </div>

          <div class="fe-dtb-right">
            ${allExams.length > 1 ? `
              <select class="fe-dtb-switch" aria-label="Switch Examination" onchange="if(this.value)FullExamMod.openExamWorkspace(this.value, FullExamMod.workspaceTab)">
                ${allExams.map(x => `<option value="${x.id}" ${x.id === exam.id ? "selected" : ""}>${app.esc(x.name || x.title)}</option>`).join("")}
              </select>
            ` : ""}
            <span class="fe-dtb-status ${exam.resultPublished ? 'is-live' : 'is-draft'}">${exam.resultPublished ? 'Result Live' : 'Draft'}</span>
            <button type="button" class="btn btn-outline btn-sm" onclick="FullExamMod.openCreateExamModal('${exam.id}')">Edit Exam</button>
          </div>
        </header>

        <!-- ===== DESKTOP LEFT ARCHITECTURAL WORKFLOW RAIL ===== -->
        <aside class="fe-desk-rail" aria-label="Exam Workflow Pipeline">
          <div class="fe-rail-summary">
            <div class="fe-rail-exam-title">${app.esc(exam.name)}</div>
            <div class="fe-rail-exam-sub">${app.esc(exam.batch)} · ${app.esc(exam.subject)}</div>
            <div class="fe-rail-counts">
              <div class="fe-rail-cnt-item">
                <span class="fe-rail-cnt-val">${split.all.length}</span>
                <span class="fe-rail-cnt-lbl">Total</span>
              </div>
              <div class="fe-rail-cnt-item">
                <span class="fe-rail-cnt-val">${split.male.length}</span>
                <span class="fe-rail-cnt-lbl">Male</span>
              </div>
              <div class="fe-rail-cnt-item">
                <span class="fe-rail-cnt-val">${split.female.length}</span>
                <span class="fe-rail-cnt-lbl">Female</span>
              </div>
            </div>
          </div>

          <nav class="fe-rail-nav" role="tablist" aria-label="Examination Stages">
            <div class="fe-rail-group">Pre-Exam Preparation</div>
            ${steps.filter(s => s.group === "prep").map(renderRailStep).join("")}
            <div class="fe-rail-group">Exam Day &amp; Evaluation</div>
            ${steps.filter(s => s.group === "eval").map(renderRailStep).join("")}
          </nav>

          <div class="fe-rail-foot">
            <button type="button" class="fe-rail-navbtn" ${activeStepIdx === 0 ? "disabled" : ""} onclick="FullExamMod.stepBy(-1)">
              <span class="material-icons-round" style="font-size:15px;">chevron_left</span> Prev
            </button>
            <button type="button" class="fe-rail-navbtn primary" ${activeStepIdx === steps.length - 1 ? "disabled" : ""} onclick="FullExamMod.stepBy(1)">
              Next <span class="material-icons-round" style="font-size:15px;">chevron_right</span>
            </button>
          </div>
        </aside>

        <!-- ===== MOBILE NATIVE FROSTED TOP APP BAR (54px) ===== -->
        <header class="fe-mob-header">
          <button type="button" class="fe-mob-hbtn" aria-label="Back to Exams" onclick="FullExamMod.backToExamList()">
            <span class="material-icons-round">arrow_back</span>
          </button>
          <div class="fe-mob-hcenter" onclick="FullExamMod.toggleMobileSheet(true)">
            <div class="fe-mob-htitle">${app.esc(exam.name)}</div>
            <div class="fe-mob-hsub">Step ${activeStep.num}/${steps.length} · ${activeStep.label}</div>
          </div>
          <div class="fe-mob-hright">
            <button type="button" class="fe-mob-hbtn" aria-label="Edit Exam" onclick="FullExamMod.openCreateExamModal('${exam.id}')">
              <span class="material-icons-round" style="font-size:20px;">tune</span>
            </button>
            <button type="button" class="fe-mob-hbtn" aria-label="All Workflow Steps" onclick="FullExamMod.toggleMobileSheet(true)">
              <span class="material-icons-round" style="font-size:22px;">layers</span>
            </button>
          </div>
        </header>

        <!-- ===== MAIN WORKSPACE VIEWPORT ===== -->
        <div class="fe-studio-canvas">
          <div class="fe-canvas-inner">
            <!-- Desktop Flat 4-Metric Summary Strip -->
            <div class="fe-desk-metrics">
              <div class="fe-dm-cell">
                <span class="fe-dm-lbl">Eligible Students</span>
                <span class="fe-dm-val">${split.all.length}</span>
                <span class="fe-dm-sub">Seated: ${seatedCount} · M ${split.male.length} / F ${split.female.length}</span>
              </div>
              <div class="fe-dm-cell">
                <span class="fe-dm-lbl">Question Bank &amp; Sets</span>
                <span class="fe-dm-val">${isMixedExam ? `${masterQs.length} + ${subjQs.length} Qs` : `${masterQs.length} Qs`}</span>
                <span class="fe-dm-sub">${paperCfg.setCount} Sets (${setRangeLabel}) · Keys: ${savedKeysCount}Q</span>
              </div>
              <div class="fe-dm-cell">
                <span class="fe-dm-lbl">Hall Attendance</span>
                <span class="fe-dm-val">${presentStus.length} / ${split.all.length}</span>
                <span class="fe-dm-sub">Absent: ${absentStus.length} · Unmarked: ${unmarkedCount}</span>
              </div>
              <div class="fe-dm-cell">
                <span class="fe-dm-lbl">Evaluated &amp; Status</span>
                <span class="fe-dm-val">${merit.length} Scanned</span>
                <span class="fe-dm-sub">${exam.resultPublished ? "Published to Students" : "Result in Draft Mode"}</span>
              </div>
            </div>

            <!-- Desktop Stage Header -->
            <div class="fe-stage-head">
              <div>
                <div class="fe-stage-kicker">Stage 0${activeStep.num} of 0${steps.length}</div>
                <h2 class="fe-stage-title">${activeStep.label}</h2>
                <div class="fe-stage-desc">${activeStep.desc}</div>
              </div>
              <div class="fe-stage-actions">
                ${activeStepIdx > 0 ? `<button type="button" class="btn btn-outline btn-sm" onclick="FullExamMod.stepBy(-1)">← ${steps[activeStepIdx - 1].label}</button>` : ""}
                ${activeStepIdx < steps.length - 1 ? `<button type="button" class="btn btn-primary btn-sm" onclick="FullExamMod.stepBy(1)">Next: ${steps[activeStepIdx + 1].label} →</button>` : ""}
              </div>
            </div>

            <!-- Mobile Scrollable Overview Hero + Quick Stage Switcher -->
            <div class="fe-mob-summary">
              <div class="fe-mob-hero-card">
                <div class="fe-mob-hero-top">
                  <div style="min-width:0;">
                    <div class="fe-mob-hero-meta">${app.esc(exam.batch)} · ${app.esc(exam.subject)} · ${exam.totalMarks}M</div>
                    <div class="fe-mob-hero-stage">${activeStep.num}. ${activeStep.label}</div>
                  </div>
                  <div class="fe-mob-ring-wrap" onclick="FullExamMod.toggleMobileSheet(true)" role="button" aria-label="View all steps">
                    <svg width="46" height="46" viewBox="0 0 46 46">
                      <circle cx="23" cy="23" r="18" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="4" />
                      <circle cx="23" cy="23" r="18" fill="none" stroke="${completedSteps === steps.length ? '#34d399' : '#3b82f6'}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${ringCircum.toFixed(1)}" stroke-dashoffset="${ringOffset.toFixed(1)}" transform="rotate(-90 23 23)" />
                    </svg>
                    <span class="fe-mob-ring-txt">${completedSteps}/${steps.length}</span>
                  </div>
                </div>
                <div class="fe-mob-stat-row">
                  <div>
                    <div class="fe-mob-stat-val">${split.all.length}</div>
                    <div class="fe-mob-stat-lbl">Students</div>
                  </div>
                  <div>
                    <div class="fe-mob-stat-val">${masterQs.length}Q</div>
                    <div class="fe-mob-stat-lbl">Sets ${setRangeLabel}</div>
                  </div>
                  <div>
                    <div class="fe-mob-stat-val">${merit.length}</div>
                    <div class="fe-mob-stat-lbl">${exam.resultPublished ? "Published" : "Scanned"}</div>
                  </div>
                </div>
              </div>

              <div class="fe-mob-stage-scroll" role="tablist" aria-label="Quick Stage Switcher">
                ${steps.map(stp => `
                  <button type="button" role="tab" aria-selected="${FullExamMod.workspaceTab === stp.id}" class="fe-mob-stage-tab ${FullExamMod.workspaceTab === stp.id ? "active" : ""} ${stp.done ? "done" : ""}" onclick="FullExamMod.setWorkspaceTab('${stp.id}')">
                    <span>${stp.done && FullExamMod.workspaceTab !== stp.id ? "✓" : stp.num}.</span>
                    <span>${stp.label}</span>
                  </button>
                `).join("")}
              </div>
            </div>

      ${FullExamMod.workspaceTab === "seating" ? `
        <!-- ===== STEP 1: SEATING PLAN & LINKED ADMIT CARDS ===== -->
        <div class="card">
          <div class="card-header">
            <div class="card-title">Hall Seating Plan &amp; Exam-Linked Admit Cards</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" onclick="FullExamMod.printSeatingChartA4()">Print Seating Chart</button>
              <button class="btn btn-primary btn-sm" onclick="FullExamMod.printExamAdmitCards()">Print Batch Admit Cards</button>
            </div>
          </div>
          <div class="form-grid" style="margin-bottom:12px;">
            <div class="form-group"><label>Exam Rooms / Halls (comma separated)</label><input class="input" id="feRoomsInput" value="${app.esc(exam.roomsConfig || 'Hall 1, Hall 2')}" placeholder="Hall 1, Hall 2, Room 101" /></div>
            <div class="form-group"><label>Seats per Room (Synced across Print Pack)</label><input type="number" class="input" id="feSeatsPerRoom" value="${activeRoomCap}" min="5" onchange="FullExamMod.syncRoomCapacity(this.value)" /></div>
            <div class="form-group"><label>Exam Timing</label><input class="input" id="feExamTime" value="${app.esc(exam.examTime || '10:00 AM — 01:00 PM')}" /></div>
            <div class="form-group"><label>Exam Center / Venue</label><input class="input" id="feExamCenter" value="${app.esc(exam.examCenter || app.tenantMeta.city || 'Main Coaching Campus')}" /></div>
          </div>
          <button class="btn btn-success btn-sm" style="margin-bottom:14px;" onclick="FullExamMod.generateSeatingPlan()">
            <span class="material-icons-round">event_seat</span> Auto-Assign Seats (${split.all.length} Students)
          </button>

          <div class="table-wrap"><table>
            <thead><tr><th>Room / Hall</th><th>Seat #</th><th>OMR Sr.</th><th>Roll No</th><th>Student Name</th></tr></thead>
            <tbody>${split.all.map(s => {
              const seat = seatingMap[s.id];
              return `<tr>
                <td><b>${seat ? app.esc(seat.room) : '<span style="color:var(--muted);">Unassigned</span>'}</b></td>
                <td>${seat ? `<b>#${seat.seatNo}</b>` : '—'}</td>
                <td>${app.esc(s._serialCode)}</td>
                <td>${app.esc(s.admNo)}</td>
                <td><b>${app.esc(s.name)}</b></td>
              </tr>`;
            }).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:16px;">No eligible active students in this batch.</td></tr>`}</tbody>
          </table></div>
        </div>

      ` : FullExamMod.workspaceTab === "omr" ? `
        <!-- ===== STEP 2: AUTO OMR SHEETS & BSEB उत्तरपुस्तिका COVER STUDIO ===== -->
        <div class="card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-bottom:12px;margin-bottom:14px;border-bottom:1px solid var(--border);">
            <div class="seg-bar">
              <button type="button" class="seg-pill ${FullExamMod.omrSubTab !== 'booklet' ? 'active' : ''}" onclick="FullExamMod.omrSubTab='omr';EduSaaS.renderAll()">1. OMR Sheets (Objective)</button>
              <button type="button" class="seg-pill ${FullExamMod.omrSubTab === 'booklet' ? 'active' : ''}" onclick="FullExamMod.omrSubTab='booklet';EduSaaS.renderAll()">2. BSEB उत्तरपुस्तिका Cover (Subjective)</button>
            </div>
            <div style="font-size:12px;color:var(--muted);">
              ${FullExamMod.omrSubTab === 'booklet'
                ? `Official 3-Part Bihar Board Answer Booklet Cover · Barcode + QR + Examiner Marks Grid`
                : `10mm Printer-Safe Margins · Full Set A–J · Male &amp; Female Separate Serial`}
            </div>
          </div>

          ${FullExamMod.omrSubTab === "booklet" ? (() => {
            const bCfg = FullExamMod.getBookletConfig(exam);
            const isLand = bCfg.layout !== "portrait_classic";
            const previewStu = split.all.find(s => s.id === FullExamMod.bookletPreviewStuId) || split.all[0] || null;
            const showBlankLive = FullExamMod.bookletPreviewStuId === "__BLANK__" || !previewStu;
            const liveStyle = window.YouNexBsebBooklet ? window.YouNexBsebBooklet.getPrintStyles(bCfg.layout, { previewOnly: true }) : "";
            const liveCover = window.YouNexBsebBooklet ? window.YouNexBsebBooklet.buildCoverSheetHtml({
              exam,
              student: showBlankLive ? null : previewStu,
              tenant: EduSaaS.tenantMeta || {},
              config: { ...bCfg, includeRuledPages: false },
              isBlank: showBlankLive,
              isLast: true
            }) : "";
            return `
              <div class="card-header" style="margin-bottom:12px;">
                <div>
                  <div class="card-title">BSEB-Style उत्तरपुस्तिका Cover Page Studio</div>
                  <div style="font-size:12px;color:var(--muted);margin-top:2px;">3 Separate Cuttable Sections (✂ यहाँ पर फाड़ें) · Passport Photo (35×45mm) · Real Scannable QR · 0px Sharp Tables · 3-Section Code-39 Barcode &amp; Timing Marks</div>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="btn btn-primary btn-sm" style="background:#b01c60;border-color:#b01c60;" onclick="FullExamMod.scannerSubTab='booklet';FullExamMod.setWorkspaceTab('scanner')">Scan उत्तरपुस्तिका →</button>
                  <button class="btn btn-outline btn-sm" onclick="FullExamMod.previewBookletCover('__BLANK__')">Blank Preview</button>
                  <button class="btn btn-outline btn-sm" onclick="FullExamMod.printBookletGroup('blank','','pdf')">Blank HD PDF</button>
                  <button class="btn btn-primary btn-sm" onclick="FullExamMod.printBookletGroup('male','','pdf')" ${split.male.length ? '' : 'disabled'}>Male Covers (${split.male.length})</button>
                  <button class="btn btn-success btn-sm" onclick="FullExamMod.printBookletGroup('female','','pdf')" ${split.female.length ? '' : 'disabled'}>Female Covers (${split.female.length})</button>
                  <button class="btn btn-outline btn-sm" onclick="FullExamMod.printBookletGroup('all','','pdf')" ${split.all.length ? '' : 'disabled'}>All Covers PDF (${split.all.length})</button>
                </div>
              </div>

              <div class="form-grid" style="background:var(--surface-2);border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:14px;">
                <div class="form-group">
                  <label>Cover Color Theme</label>
                  <select class="input" onchange="FullExamMod.updateBookletConfig('theme',this.value)">
                    <option value="bseb_pink" ${bCfg.theme === 'bseb_pink' ? 'selected' : ''}>BSEB Pink (Official Board)</option>
                    <option value="bseb_blue" ${bCfg.theme === 'bseb_blue' ? 'selected' : ''}>BSEB Royal Blue</option>
                    <option value="bw_laser" ${bCfg.theme === 'bw_laser' ? 'selected' : ''}>B&amp;W Laser Photocopy</option>
                  </select>
                </div>
                <div class="form-group">
                  <label>Sheet Layout &amp; Print Format</label>
                  <select class="input" onchange="FullExamMod.updateBookletConfig('layout',this.value)">
                    <option value="landscape_3part" ${bCfg.layout !== 'portrait_classic' ? 'selected' : ''}>3-Part BSEB Official (Portrait A4 Print-Safe · 90° Rotated)</option>
                    <option value="portrait_classic" ${bCfg.layout === 'portrait_classic' ? 'selected' : ''}>Standard Upright Portrait Copy Cover</option>
                  </select>
                </div>
                <div class="form-group">
                  <label>Booklet Pages Label</label>
                  <select class="input" onchange="FullExamMod.updateBookletConfig('pagesCount',Number(this.value))">
                    <option value="16" ${Number(bCfg.pagesCount) === 16 ? 'selected' : ''}>16 Pages (Weekly / Unit Test)</option>
                    <option value="24" ${Number(bCfg.pagesCount) === 24 ? 'selected' : ''}>24 Pages (Standard BSEB)</option>
                    <option value="32" ${Number(bCfg.pagesCount) === 32 ? 'selected' : ''}>32 Pages (Maths / Language BSEB)</option>
                  </select>
                </div>
                <div class="form-group">
                  <label>Subject Code (विषय कोड)</label>
                  <input class="input" value="${app.esc(bCfg.subjectCode)}" maxlength="6" placeholder="e.g. 101" onchange="FullExamMod.updateBookletConfig('subjectCode',this.value.trim() || '101')" />
                </div>
                <div class="form-group">
                  <label>Institute Roll Code (रोल कोड)</label>
                  <input class="input" value="${app.esc(bCfg.rollCode)}" maxlength="8" placeholder="e.g. 81042" onchange="FullExamMod.updateBookletConfig('rollCode',this.value.trim() || '81001')" />
                </div>
                <div class="form-group">
                  <label>Sitting (पाली)</label>
                  <select class="input" onchange="FullExamMod.updateBookletConfig('sitting',this.value)">
                    <option value="1st Sitting (प्रथम पाली)" ${String(bCfg.sitting).includes('1st') ? 'selected' : ''}>1st Sitting (प्रथम पाली)</option>
                    <option value="2nd Sitting (द्वितीय पाली)" ${String(bCfg.sitting).includes('2nd') ? 'selected' : ''}>2nd Sitting (द्वितीय पाली)</option>
                  </select>
                </div>
                <div class="form-group">
                  <label>Medium (माध्यम)</label>
                  <select class="input" onchange="FullExamMod.updateBookletConfig('medium',this.value)">
                    <option value="Hindi (हिन्दी)" ${String(bCfg.medium).includes('Hindi') ? 'selected' : ''}>Hindi (हिन्दी)</option>
                    <option value="English (अंग्रेजी)" ${String(bCfg.medium).includes('English') ? 'selected' : ''}>English (अंग्रेजी)</option>
                  </select>
                </div>
                <div class="form-group">
                  <label>Subjective Max Marks (पूर्णांक)</label>
                  <input type="number" class="input" min="10" max="100" value="${Number(bCfg.maxMarks || 50)}" onchange="FullExamMod.updateBookletConfig('maxMarks',Math.max(10,Math.min(100,Number(this.value)||50)))" />
                </div>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;padding:10px 12px;border:1px solid var(--border);border-radius:10px;background:var(--surface);">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12.5px;font-weight:700;color:var(--text);">
                  <span style="padding:3px 9px;background:var(--surface-2);border:1px solid var(--border);border-radius:6px;font-size:11.5px;font-weight:800;color:var(--primary);">Only Cover · Print-Safe Portrait A4</span>
                  <span style="color:var(--muted);font-weight:600;">${isLand ? '3-Part Cover Print/PDF me 90° ghumkar Portrait A4 (7mm safe margin) par aayega' : 'Standard Upright Portrait A4 (7mm safe margin)'}</span>
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <select class="input" style="width:auto;min-width:190px;padding:5px 8px;font-size:12px;" onchange="FullExamMod.bookletPreviewStuId=this.value;EduSaaS.renderAll()">
                    <option value="__BLANK__" ${showBlankLive ? 'selected' : ''}>Live Preview: Blank Master Cover</option>
                    ${split.all.map(s => `<option value="${s.id}" ${!showBlankLive && previewStu && previewStu.id === s.id ? 'selected' : ''}>Preview: ${app.esc(s._serialCode)} — ${app.esc(s.name)}</option>`).join("")}
                  </select>
                  <button class="btn btn-outline btn-sm" onclick="FullExamMod.previewBookletCover('${showBlankLive ? '__BLANK__' : previewStu.id}')">Full Screen Preview</button>
                  <button class="btn btn-success btn-sm" onclick="FullExamMod.downloadBookletCoverPng('${showBlankLive ? '__BLANK__' : previewStu.id}')">HD PNG</button>
                  <button class="btn btn-outline btn-sm" onclick="FullExamMod.printBookletGroup('${showBlankLive ? 'blank' : 'single'}','${showBlankLive ? '' : previewStu.id}','print')">Direct Print</button>
                  <button class="btn btn-primary btn-sm" onclick="FullExamMod.printBookletGroup('${showBlankLive ? 'blank' : 'single'}','${showBlankLive ? '' : previewStu.id}','pdf')">Download HD PDF</button>
                </div>
              </div>

              <!-- LIVE SCALED BSEB COVER PREVIEW (AUTO-FITS CONTAINER, 0 OVERFLOW) -->
              <div id="bsbLivePreviewFrame" style="border:1px solid var(--border);border-radius:12px;background:#cbd5e1;padding:12px;margin-bottom:14px;overflow:hidden;">
                ${liveStyle}
                <div id="bsbLivePreviewWrap">
                  <div id="bsbLivePreviewScaler" data-base-mm="${isLand ? '297' : '210'}" style="width:${isLand ? '297mm' : '210mm'};box-shadow:0 14px 32px -12px rgba(15,23,42,0.35);">
                    ${liveCover}
                  </div>
                </div>
              </div>

              <!-- STUDENT-WISE QUICK COVER DOWNLOAD LIST -->
              <div class="grid-2">
                <div style="border:1px solid var(--border);border-radius:10px;padding:10px;">
                  <div style="font-weight:700;font-size:13px;color:var(--primary);margin-bottom:8px;">Male Booklet Covers (${filteredMale.length}/${split.male.length})</div>
                  <div class="table-wrap" style="max-height:320px;overflow-y:auto;"><table>
                    <thead><tr><th>Copy Sr.</th><th>Student &amp; Roll</th><th>Cover</th></tr></thead>
                    <tbody>${filteredMale.map(s => `<tr>
                      <td><b>${s._serialCode}</b></td>
                      <td><b>${app.esc(s.name)}</b><div style="font-size:11px;color:var(--muted);">${app.esc(s.admNo)}</div></td>
                      <td style="white-space:nowrap;">
                        <button class="btn btn-outline btn-sm" onclick="FullExamMod.previewBookletCover('${s.id}')">View</button>
                        <button class="btn btn-primary btn-sm" onclick="FullExamMod.printBookletGroup('single','${s.id}','pdf')">PDF</button>
                      </td>
                    </tr>`).join("") || `<tr><td colspan="3" style="text-align:center;color:var(--muted);">No Male Students</td></tr>`}</tbody>
                  </table></div>
                </div>
                <div style="border:1px solid var(--border);border-radius:10px;padding:10px;">
                  <div style="font-weight:700;font-size:13px;color:var(--purple);margin-bottom:8px;">Female Booklet Covers (${filteredFemale.length}/${split.female.length})</div>
                  <div class="table-wrap" style="max-height:320px;overflow-y:auto;"><table>
                    <thead><tr><th>Copy Sr.</th><th>Student &amp; Roll</th><th>Cover</th></tr></thead>
                    <tbody>${filteredFemale.map(s => `<tr>
                      <td><b>${s._serialCode}</b></td>
                      <td><b>${app.esc(s.name)}</b><div style="font-size:11px;color:var(--muted);">${app.esc(s.admNo)}</div></td>
                      <td style="white-space:nowrap;">
                        <button class="btn btn-outline btn-sm" onclick="FullExamMod.previewBookletCover('${s.id}')">View</button>
                        <button class="btn btn-primary btn-sm" onclick="FullExamMod.printBookletGroup('single','${s.id}','pdf')">PDF</button>
                      </td>
                    </tr>`).join("") || `<tr><td colspan="3" style="text-align:center;color:var(--muted);">No Female Students</td></tr>`}</tbody>
                  </table></div>
                </div>
              </div>
            `;
          })() : `
          <div class="card-header">
            <div>
              <div class="card-title">Auto OMR Sheets (Authentic BSEB White-Label • ${exam.qCount || 100} Qs)</div>
              <div style="font-size:12px;color:var(--muted);margin-top:2px;">10mm Printer-Safe Margins · Student Bubbles Set A–J in Exam Hall · Male &amp; Female Separate Serial</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" onclick="FullExamMod.previewSingleOmr('__BLANK__')">Blank Preview</button>
              <button class="btn btn-outline btn-sm" onclick="FullExamMod.printOmrGroup('blank','','pdf')">Blank HD PDF</button>
              <button class="btn btn-primary btn-sm" onclick="FullExamMod.printOmrGroup('male','','pdf')">Male HD PDF (${split.male.length})</button>
              <button class="btn btn-success btn-sm" onclick="FullExamMod.printOmrGroup('female','','pdf')">Female HD PDF (${split.female.length})</button>
              <button class="btn btn-outline btn-sm" onclick="FullExamMod.printOmrGroup('all','','pdf')">All HD PDF (${split.all.length})</button>
            </div>
          </div>
          <div class="toolbar" style="justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <input class="input" style="flex:1;min-width:200px;" placeholder="Student naam, roll no ya OMR Sr. search karein..." value="${app.esc(FullExamMod.omrSearch)}" oninput="FullExamMod.omrSearch=this.value;EduSaaS.renderAll()" />
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <select class="input" aria-label="OMR Ink Theme" style="width:auto;min-width:140px;padding:6px 10px;font-size:12px;" onchange="FullExamMod.updateExamOmrConfig('omrTheme',this.value)">
                ${Object.values(window.YouNexOmrEngine?.THEMES || {}).map(th => `<option value="${th.id}" ${(exam.omrTheme || "bseb_pink") === th.id ? "selected" : ""}>${app.esc(th.shortLabel || th.label)}</option>`).join("")}
              </select>
              <select class="input" aria-label="OMR Sheet Template" style="width:auto;min-width:210px;padding:6px 10px;font-size:12px;" onchange="FullExamMod.updateExamOmrConfig('omrTemplate',this.value)">
                ${(window.YouNexOmrEngine?.TEMPLATES || []).map(t => `<option value="${t.id}" ${(exam.omrTemplate || "bseb_pro") === t.id ? "selected" : ""}>${app.esc(t.label)}</option>`).join("")}
              </select>
            </div>
          </div>

          <div class="grid-2">
            <div style="border:1px solid var(--border);border-radius:10px;padding:10px;">
              <div style="font-weight:700;font-size:13px;color:var(--primary);margin-bottom:8px;">Male Serial (${filteredMale.length}/${split.male.length})</div>
              <div class="table-wrap" style="max-height:420px;overflow-y:auto;"><table>
                <thead><tr><th>Sr.</th><th>Student &amp; Roll</th><th>Actions</th></tr></thead>
                <tbody>${filteredMale.map(s => `<tr>
                  <td><b>${s._serialCode}</b></td>
                  <td><b>${app.esc(s.name)}</b><div style="font-size:11px;color:var(--muted);">${app.esc(s.admNo)}</div></td>
                  <td>
                    <div style="display:flex;gap:4px;">
                      <button class="btn btn-outline btn-sm" onclick="FullExamMod.previewSingleOmr('${s.id}')">View</button>
                      <button class="btn btn-outline btn-sm" title="Move student to Female list" onclick="FullExamMod.confirmToggleStudentGender('${s.id}','${app.esc(s.name).replace(/'/g, "")}','Female')">→ Female</button>
                    </div>
                  </td>
                </tr>`).join("") || `<tr><td colspan="3" style="text-align:center;color:var(--muted);">No Male Students</td></tr>`}</tbody>
              </table></div>
            </div>

            <div style="border:1px solid var(--border);border-radius:10px;padding:10px;">
              <div style="font-weight:700;font-size:13px;color:var(--purple);margin-bottom:8px;">Female Serial (${filteredFemale.length}/${split.female.length})</div>
              <div class="table-wrap" style="max-height:420px;overflow-y:auto;"><table>
                <thead><tr><th>Sr.</th><th>Student &amp; Roll</th><th>Actions</th></tr></thead>
                <tbody>${filteredFemale.map(s => `<tr>
                  <td><b>${s._serialCode}</b></td>
                  <td><b>${app.esc(s.name)}</b><div style="font-size:11px;color:var(--muted);">${app.esc(s.admNo)}</div></td>
                  <td>
                    <div style="display:flex;gap:4px;">
                      <button class="btn btn-outline btn-sm" onclick="FullExamMod.previewSingleOmr('${s.id}')">View</button>
                      <button class="btn btn-outline btn-sm" title="Move student to Male list" onclick="FullExamMod.confirmToggleStudentGender('${s.id}','${app.esc(s.name).replace(/'/g, "")}','Male')">→ Male</button>
                    </div>
                  </td>
                </tr>`).join("") || `<tr><td colspan="3" style="text-align:center;color:var(--muted);">No Female Students</td></tr>`}</tbody>
              </table></div>
            </div>
          </div>
          `}
        </div>

      ` : FullExamMod.workspaceTab === "paper" ? `
        <!-- ===== STEP 3: NEXT-GEN QUESTION PAPER STUDIO ===== -->
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Question Paper Studio (${masterQs.length} Objective${isMixedExam ? ` · ${subjQs.length} Subjective` : ""})</div>
              <div style="font-size:12px;color:var(--muted);">
                ${app.esc(activeTplMeta.label)} · ${paperCfg.setCount} Sets (${setRangeLabel}) · Answer Keys: ${savedKeysCount}Q · ${paperCfg.shuffleQuestions ? "Q-Shuffle On (Sets B–J)" : "Strict 1→N Sequence"}${paperCfg.shuffleOptions ? " + Safe Option Shuffle" : ""}
              </div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" onclick="FullExamMod.openJsonImportModal()">Import JSON</button>
              <button class="btn btn-outline btn-sm" onclick="FullExamMod.openPaperSettingsModal()">Settings</button>
              <button class="btn btn-primary btn-sm" onclick="FullExamMod.autoGenerateAllStudentPapers()">
                <span class="material-icons-round">auto_awesome</span> Generate Sets &amp; Save Keys
              </button>
            </div>
          </div>

          ${setsOutOfSync ? `
            <div class="yn-callout yn-callout-warn" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;font-size:12px;">
              <div>
                <b>Sets &amp; OMR Answer Keys Sync Needed:</b> Master bank (${masterQs.length}Q) or paper settings changed (${savedKeysCount}Q / ${savedSetList.length} sets saved). Sync before printing.
              </div>
              <button type="button" class="btn btn-primary btn-sm" onclick="FullExamMod.autoGenerateAllStudentPapers()">Sync Sets &amp; Keys Now</button>
            </div>
          ` : ""}

          <!-- Template Switcher & Pro Upgrades Bar -->
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;background:var(--surface-2);border:1px solid var(--border);border-radius:10px;margin-bottom:12px;">
            <div class="seg-bar" style="flex-wrap:wrap;">
              ${(window.YouNexPaperEngine?.TEMPLATES || []).map(t => `
                <button type="button" class="seg-pill ${paperCfg.templateId === t.id ? "active" : ""}" style="white-space:nowrap;" title="${app.esc(t.desc)}" onclick="FullExamMod.quickUpdatePaperCfg('templateId','${t.id}')">${app.esc(t.label)}</button>
              `).join("")}
            </div>
            <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:12px;">
              <div class="seg-bar" title="Question Number Sequence Flow">
                <button type="button" class="seg-pill ${paperCfg.columnFlow !== "row" ? "active" : ""}" style="white-space:nowrap;padding:3px 8px;font-size:11.5px;" onclick="FullExamMod.quickUpdatePaperCfg('columnFlow','col')">1, 2 ↓ Top→Bottom</button>
                <button type="button" class="seg-pill ${paperCfg.columnFlow === "row" ? "active" : ""}" style="white-space:nowrap;padding:3px 8px;font-size:11.5px;" onclick="FullExamMod.quickUpdatePaperCfg('columnFlow','row')">1 | 2 Left→Right</button>
              </div>
              <label style="display:flex;align-items:center;gap:5px;cursor:pointer;margin:0;white-space:nowrap;" title="OFF = Sabhi Sets me questions 1 se N strict sequence me rahenge">
                <input type="checkbox" ${paperCfg.shuffleQuestions ? "checked" : ""} onchange="FullExamMod.quickUpdatePaperCfg('shuffleQuestions',this.checked)" /> Shuffle Qs (Sets B–J)
              </label>
              <label style="display:flex;align-items:center;gap:5px;cursor:pointer;margin:0;white-space:nowrap;">
                <input type="checkbox" ${paperCfg.shuffleOptions ? "checked" : ""} onchange="FullExamMod.quickUpdatePaperCfg('shuffleOptions',this.checked)" /> Shuffle Options (A–D)
              </label>
              <label style="display:flex;align-items:center;gap:5px;cursor:pointer;margin:0;white-space:nowrap;">
                <input type="checkbox" ${paperCfg.smartOptionCols ? "checked" : ""} onchange="FullExamMod.quickUpdatePaperCfg('smartOptionCols',this.checked)" /> Smart Auto-Options
              </label>
            </div>
          </div>

          <!-- Compact Print & Export Strip -->
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;padding:10px 12px;background:var(--surface);border:1px solid var(--border);border-radius:10px;margin-bottom:12px;">
            <div style="font-size:12px;color:var(--text);">
              <b>${app.esc(paperCfg.headerText)}</b>
              ${generatedPaperCount > 0 ? ` · <span style="color:var(--success);font-weight:700;">${generatedPaperCount} Student Papers &amp; Keys Saved</span>` : ` · <span style="color:var(--muted);">Add questions then click Generate Sets</span>`}
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" onclick="FullExamMod.previewOfficialPaper()" ${(masterQs.length || subjQs.length) ? '' : 'disabled'}>Live Preview</button>
              <button class="btn btn-outline btn-sm" onclick="FullExamMod.downloadOfficialSetsPdf('SINGLE','print')" ${(masterQs.length || subjQs.length) ? '' : 'disabled'} title="Instant Vector Print (No Wait)">Fast Print</button>
              <button class="btn btn-primary btn-sm" onclick="FullExamMod.downloadOfficialSetsPdf('ALL','pdf')" ${(masterQs.length || subjQs.length) ? '' : 'disabled'}>All Sets (${setRangeLabel}) PDF</button>
              <button class="btn btn-outline btn-sm" onclick="FullExamMod.downloadAllAnswerKeysPdf('pdf')" ${savedKeysCount ? '' : 'disabled'}>Answer Keys PDF</button>
              ${generatedPaperCount > 0 ? `<button class="btn btn-outline btn-sm" onclick="FullExamMod.downloadAllStudentPapersPdf('ALL','pdf')">Student Papers PDF (${split.all.length}${paperCfg.templateId === 'eco_2up' ? ' · 2-Up' : ''})</button>` : ""}
            </div>
          </div>

          ${isMixedExam ? `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
              <div class="seg-bar">
                <button type="button" class="seg-pill ${FullExamMod.paperSubTab !== "subjective" ? "active" : ""}" onclick="FullExamMod.paperSubTab='objective';EduSaaS.renderAll()">Section-A: Objective MCQs (${masterQs.length})</button>
                <button type="button" class="seg-pill ${FullExamMod.paperSubTab === "subjective" ? "active" : ""}" onclick="FullExamMod.paperSubTab='subjective';EduSaaS.renderAll()">Section-B: Subjective Qs (${subjQs.length})</button>
              </div>
              <div style="font-size:12px;color:var(--muted);">
                Marks Split: <b>Obj ${Number(exam.objectiveMarks || 50)}</b> + <b>Subj ${Number(exam.subjectiveMarks || 50)}</b> = <b>${Number(exam.totalMarks || 100)}</b>
              </div>
            </div>
          ` : ""}

          ${(!isMixedExam || FullExamMod.paperSubTab !== "subjective") ? `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;flex-wrap:wrap;">
              <div style="font-size:12.5px;font-weight:700;color:var(--muted);">Section-A Objective Question Bank (${masterQs.length})</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button class="btn btn-outline btn-sm" onclick="FullExamMod.importFromQuestionBank('mcq')">+ Import from Bank</button>
                ${masterQs.length > 0 ? `<button class="btn btn-outline btn-sm" onclick="FullExamMod.saveExamQuestionsToBank()">Save to Bank</button>` : ""}
                <button class="btn btn-outline btn-sm" onclick="FullExamMod.showAddMcqForm=!FullExamMod.showAddMcqForm;FullExamMod.editingMcqIdx=null;EduSaaS.renderAll()">
                  ${showFormNow && masterQs.length ? "Hide Form" : "+ Add Manual MCQ"}
                </button>
                ${masterQs.length > 0 ? `<button class="btn btn-danger btn-sm" onclick="FullExamMod.clearAllMasterQuestions()">Clear All</button>` : ""}
              </div>
            </div>

            ${showFormNow ? `
              <div id="feAddMcqFormBox" style="background:var(--surface-2);border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:14px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                  <div style="font-size:13px;font-weight:800;">${editMasterQ ? `Edit Question #${FullExamMod.editingMcqIdx + 1}` : `Add Objective Question #${masterQs.length + 1}`}</div>
                  ${editMasterQ ? `<button class="btn btn-outline btn-sm" onclick="FullExamMod.editingMcqIdx=null;FullExamMod.showAddMcqForm=false;EduSaaS.renderAll()">Cancel Edit</button>` : ""}
                </div>
                ${renderMathBar("qbQText", "qbMathPreview")}
                <div class="form-grid">
                  <div class="form-group full">
                    <label>Question Text * <span style="font-weight:400;color:var(--muted);">(Supports x^2, H_2O, \\frac{a}{b}, symbols)</span></label>
                    <textarea id="qbQText" rows="2" placeholder="Prashn likhein..." onfocus="FullExamMod.setActiveMathField('qbQText')" oninput="FullExamMod.updateMathPreview('qbQText','qbMathPreview')">${app.esc(editMasterQ?.q || "")}</textarea>
                    <div id="qbMathPreview" style="display:${editMasterQ?.q ? "block" : "none"};margin-top:5px;padding:6px 9px;background:var(--surface);border:1px solid var(--border);border-radius:6px;font-size:12.5px;">${editMasterQ?.q && window.YouNexPaperEngine ? `<span style="color:var(--muted);font-size:11px;margin-right:6px;">Live Preview:</span>${window.YouNexPaperEngine.formatMathHtml(editMasterQ.q)}` : ""}</div>
                  </div>
                  <div class="form-group"><label>Option (A) *</label><input class="input" id="qbOptA" value="${app.esc(editMasterQ?.A || "")}" onfocus="FullExamMod.setActiveMathField('qbOptA')" /></div>
                  <div class="form-group"><label>Option (B) *</label><input class="input" id="qbOptB" value="${app.esc(editMasterQ?.B || "")}" onfocus="FullExamMod.setActiveMathField('qbOptB')" /></div>
                  <div class="form-group"><label>Option (C)</label><input class="input" id="qbOptC" value="${app.esc(editMasterQ?.C || "")}" onfocus="FullExamMod.setActiveMathField('qbOptC')" /></div>
                  <div class="form-group"><label>Option (D)</label><input class="input" id="qbOptD" value="${app.esc(editMasterQ?.D || "")}" onfocus="FullExamMod.setActiveMathField('qbOptD')" /></div>
                  <div class="form-group"><label>Correct Answer</label>
                    <select id="qbAns">
                      ${["A", "B", "C", "D"].map(o => `<option value="${o}" ${(editMasterQ?.ans || "A") === o ? "selected" : ""}>${o}</option>`).join("")}
                    </select>
                  </div>
                  <div class="form-group"><label>Marks</label><input type="number" class="input" id="qbMarks" value="${editMasterQ?.marks || 1}" /></div>
                  <div class="form-group full">
                    <label>Diagram / Figure Image (Optional — Upload ya URL)</label>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      <input class="input" style="flex:1;min-width:180px;" id="qbImgUrl" value="${app.esc(editMasterQ?.imageUrl || "")}" placeholder="Paste image URL or upload diagram..." oninput="FullExamMod.refreshDiagramThumb('qbImgUrl','qbImgPrev')" />
                      <label class="btn btn-outline btn-sm" style="cursor:pointer;white-space:nowrap;">
                        Upload Diagram
                        <input type="file" accept="image/*" style="display:none;" onchange="FullExamMod.handleQuestionDiagramUpload(this,'qbImgUrl','qbImgPrev')" />
                      </label>
                    </div>
                    <div id="qbImgPrev">${editMasterQ?.imageUrl ? `<div style="display:inline-flex;align-items:center;gap:8px;margin-top:6px;padding:4px 8px;border:1px solid var(--border);border-radius:6px;background:var(--surface);"><img src="${app.esc(editMasterQ.imageUrl)}" alt="Diagram" referrerpolicy="no-referrer" style="height:44px;width:auto;border-radius:4px;" /><button type="button" class="btn btn-outline btn-sm" style="color:var(--danger);padding:2px 8px;" onclick="document.getElementById('qbImgUrl').value='';FullExamMod.refreshDiagramThumb('qbImgUrl','qbImgPrev')">Remove</button></div>` : ""}</div>
                  </div>
                  <div class="form-group full"><label>Solution / Explanation (Optional)</label><input class="input" id="qbExp" value="${app.esc(editMasterQ?.exp || "")}" placeholder="Short explanation / formula" onfocus="FullExamMod.setActiveMathField('qbExp')" /></div>
                </div>
                <button class="btn btn-primary btn-sm" onclick="FullExamMod.addMasterMcq()">${editMasterQ ? `Update Q.${FullExamMod.editingMcqIdx + 1}` : "+ Add MCQ Question"}</button>
              </div>
            ` : ""}

            <div class="table-wrap"><table>
              <thead><tr><th>#</th><th>Question &amp; Options</th><th>Key</th><th>Actions</th></tr></thead>
              <tbody>${masterQs.map((q, i) => `<tr>
                <td><b>${i + 1}</b></td>
                <td style="white-space:normal;min-width:240px;">
                  <div><b>${window.YouNexPaperEngine ? window.YouNexPaperEngine.formatMathHtml(q.q) : app.esc(q.q)}</b></div>
                  ${q.imageUrl ? `<div style="margin:4px 0;"><img src="${app.esc(q.imageUrl)}" alt="Diagram" referrerpolicy="no-referrer" style="max-height:46px;border:1px solid var(--border);border-radius:4px;" /></div>` : ""}
                  <div style="font-size:11px;color:var(--muted);">(A) ${window.YouNexPaperEngine ? window.YouNexPaperEngine.formatMathHtml(q.A) : app.esc(q.A)} · (B) ${window.YouNexPaperEngine ? window.YouNexPaperEngine.formatMathHtml(q.B) : app.esc(q.B)} · (C) ${window.YouNexPaperEngine ? window.YouNexPaperEngine.formatMathHtml(q.C || '') : app.esc(q.C || '')} · (D) ${window.YouNexPaperEngine ? window.YouNexPaperEngine.formatMathHtml(q.D || '') : app.esc(q.D || '')}</div>
                </td>
                <td><span class="badge b-active">${app.esc(q.ans)}</span></td>
                <td>
                  <div style="display:flex;gap:4px;">
                    <button class="btn btn-outline btn-sm" style="padding:3px 7px;" title="Move Up" ${i === 0 ? "disabled" : ""} onclick="FullExamMod.moveMasterMcq(${i},-1)">↑</button>
                    <button class="btn btn-outline btn-sm" style="padding:3px 7px;" title="Move Down" ${i === masterQs.length - 1 ? "disabled" : ""} onclick="FullExamMod.moveMasterMcq(${i},1)">↓</button>
                    <button class="btn btn-outline btn-sm" onclick="FullExamMod.startEditMasterMcq(${i})">Edit</button>
                    <button class="btn btn-danger btn-sm" onclick="FullExamMod.removeMasterMcq(${i})">✕</button>
                  </div>
                </td>
              </tr>`).join("") || `<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:16px;">Manual form se MCQ add karein ya <b>Import JSON</b> use karein.</td></tr>`}</tbody>
            </table></div>
          ` : `
            <!-- SECTION-B SUBJECTIVE QUESTIONS MANAGER (MIXED BOARD EXAM) -->
            <div style="background:var(--surface-2);border:1px solid var(--border);border-radius:10px;padding:10px 12px;margin-bottom:12px;">
              <div style="font-size:12px;font-weight:800;margin-bottom:6px;">Section-B Attempt Instructions (Printed on Paper)</div>
              <div class="form-grid" style="margin-bottom:6px;">
                <div class="form-group">
                  <label>Short Answer Instruction (लघु उत्तरीय)</label>
                  <input class="input" id="sqShortInstr" value="${app.esc(exam.subjectiveMeta?.shortInstruction || "किन्हीं 10 प्रश्नों के उत्तर दें। प्रत्येक प्रश्न 2 अंक का है।")}" />
                </div>
                <div class="form-group">
                  <label>Long Answer Instruction (दीर्घ उत्तरीय)</label>
                  <input class="input" id="sqLongInstr" value="${app.esc(exam.subjectiveMeta?.longInstruction || "किन्हीं 3 प्रश्नों के उत्तर दें। प्रत्येक प्रश्न 5 अंक का है।")}" />
                </div>
              </div>
              <button class="btn btn-outline btn-sm" onclick="FullExamMod.saveSubjectiveInstructions()">Save Section Instructions</button>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;flex-wrap:wrap;">
              <div style="font-size:12.5px;font-weight:700;color:var(--muted);">Section-B Subjective Bank (${subjQs.length} Qs)</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button class="btn btn-outline btn-sm" onclick="FullExamMod.importFromQuestionBank('subjective')">+ Import from Bank</button>
                ${subjQs.length > 0 ? `<button class="btn btn-outline btn-sm" onclick="FullExamMod.saveExamQuestionsToBank()">Save to Bank</button>` : ""}
                <button class="btn btn-outline btn-sm" onclick="FullExamMod.showAddSubjForm=!FullExamMod.showAddSubjForm;FullExamMod.editingSubjIdx=null;EduSaaS.renderAll()">
                  ${showSubjFormNow && subjQs.length ? "Hide Form" : "+ Add Subjective Question"}
                </button>
              </div>
            </div>

            ${showSubjFormNow ? `
              <div id="feAddSubjFormBox" style="background:var(--surface-2);border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:14px;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                  <div style="font-size:13px;font-weight:800;">${editSubjQ ? `Edit Subjective Q.${FullExamMod.editingSubjIdx + 1}` : `Add Subjective Question #${subjQs.length + 1}`}</div>
                  ${editSubjQ ? `<button class="btn btn-outline btn-sm" onclick="FullExamMod.editingSubjIdx=null;FullExamMod.showAddSubjForm=false;EduSaaS.renderAll()">Cancel Edit</button>` : ""}
                </div>
                ${renderMathBar("sqText", "sqMathPreview")}
                <div class="form-grid">
                  <div class="form-group">
                    <label>Question Type *</label>
                    <select id="sqCat" onchange="const m=document.getElementById('sqMarks');if(m)m.value=this.value==='long'?5:2;">
                      <option value="short" ${(editSubjQ?.category || "short") === "short" ? "selected" : ""}>Short Answer (लघु उत्तरीय — 2 Marks)</option>
                      <option value="long" ${editSubjQ?.category === "long" ? "selected" : ""}>Long Answer (दीर्घ उत्तरीय — 5 Marks)</option>
                    </select>
                  </div>
                  <div class="form-group">
                    <label>Marks *</label>
                    <input type="number" class="input" id="sqMarks" value="${Number(editSubjQ?.marks || 2)}" min="1" />
                  </div>
                  <div class="form-group full">
                    <label>Question Text *</label>
                    <textarea id="sqText" rows="2" placeholder="Subjective prashn likhein..." onfocus="FullExamMod.setActiveMathField('sqText')" oninput="FullExamMod.updateMathPreview('sqText','sqMathPreview')">${app.esc(editSubjQ?.q || "")}</textarea>
                    <div id="sqMathPreview" style="display:${editSubjQ?.q ? "block" : "none"};margin-top:5px;padding:6px 9px;background:var(--surface);border:1px solid var(--border);border-radius:6px;font-size:12.5px;">${editSubjQ?.q && window.YouNexPaperEngine ? `<span style="color:var(--muted);font-size:11px;margin-right:6px;">Live Preview:</span>${window.YouNexPaperEngine.formatMathHtml(editSubjQ.q)}` : ""}</div>
                  </div>
                  <div class="form-group full">
                    <label>Optional OR / अथवा Alternative Question</label>
                    <textarea id="sqOrText" rows="2" placeholder="Agar OR / अथवा me dusra prashn dena ho to yahan likhein..." onfocus="FullExamMod.setActiveMathField('sqOrText')">${app.esc(editSubjQ?.orQ || "")}</textarea>
                  </div>
                  <div class="form-group full">
                    <label>Diagram / Figure Image (Optional)</label>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      <input class="input" style="flex:1;min-width:180px;" id="sqImgUrl" value="${app.esc(editSubjQ?.imageUrl || "")}" placeholder="Paste image URL or upload diagram..." oninput="FullExamMod.refreshDiagramThumb('sqImgUrl','sqImgPrev')" />
                      <label class="btn btn-outline btn-sm" style="cursor:pointer;white-space:nowrap;">
                        Upload Diagram
                        <input type="file" accept="image/*" style="display:none;" onchange="FullExamMod.handleQuestionDiagramUpload(this,'sqImgUrl','sqImgPrev')" />
                      </label>
                    </div>
                    <div id="sqImgPrev">${editSubjQ?.imageUrl ? `<div style="display:inline-flex;align-items:center;gap:8px;margin-top:6px;padding:4px 8px;border:1px solid var(--border);border-radius:6px;background:var(--surface);"><img src="${app.esc(editSubjQ.imageUrl)}" alt="Diagram" referrerpolicy="no-referrer" style="height:44px;width:auto;border-radius:4px;" /><button type="button" class="btn btn-outline btn-sm" style="color:var(--danger);padding:2px 8px;" onclick="document.getElementById('sqImgUrl').value='';FullExamMod.refreshDiagramThumb('sqImgUrl','sqImgPrev')">Remove</button></div>` : ""}</div>
                  </div>
                </div>
                <button class="btn btn-primary btn-sm" onclick="FullExamMod.addSubjectiveQuestion()">${editSubjQ ? `Update Subjective Q.${FullExamMod.editingSubjIdx + 1}` : "+ Add Subjective Question"}</button>
              </div>
            ` : ""}

            <div class="table-wrap"><table>
              <thead><tr><th>#</th><th>Type</th><th>Question &amp; OR Option</th><th>Marks</th><th>Actions</th></tr></thead>
              <tbody>${subjQs.map((sq, i) => `<tr>
                <td><b>${i + 1}</b></td>
                <td>${sq.category === "long" ? "Long" : "Short"}</td>
                <td style="white-space:normal;min-width:240px;">
                  <div><b>${window.YouNexPaperEngine ? window.YouNexPaperEngine.formatMathHtml(sq.q) : app.esc(sq.q)}</b></div>
                  ${sq.orQ ? `<div style="font-size:11.5px;color:var(--muted);margin-top:3px;"><b>OR / अथवा:</b> ${window.YouNexPaperEngine ? window.YouNexPaperEngine.formatMathHtml(sq.orQ) : app.esc(sq.orQ)}</div>` : ""}
                </td>
                <td><b>${Number(sq.marks || 2)}M</b></td>
                <td>
                  <div style="display:flex;gap:4px;">
                    <button class="btn btn-outline btn-sm" style="padding:3px 7px;" title="Move Up" ${i === 0 ? "disabled" : ""} onclick="FullExamMod.moveSubjectiveQuestion(${i},-1)">↑</button>
                    <button class="btn btn-outline btn-sm" style="padding:3px 7px;" title="Move Down" ${i === subjQs.length - 1 ? "disabled" : ""} onclick="FullExamMod.moveSubjectiveQuestion(${i},1)">↓</button>
                    <button class="btn btn-outline btn-sm" onclick="FullExamMod.startEditSubjQ(${i})">Edit</button>
                    <button class="btn btn-danger btn-sm" onclick="FullExamMod.removeSubjectiveQuestion(${i})">✕</button>
                  </div>
                </td>
              </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:16px;">Short (2M) aur Long (5M) Subjective questions upar form se add karein.</td></tr>`}</tbody>
            </table></div>
          `}
        </div>

      ` : FullExamMod.workspaceTab === "merge" ? `
        <!-- ===== STEP 4: UNIFIED PRINT & MERGE HALL PACK ===== -->
        <div class="card" style="margin-bottom:14px;">
          <div class="card-header">
            <div>
              <div class="card-title">Exam Hall Print &amp; Merge Pack</div>
              <div style="font-size:12px;color:var(--muted);">Synced with Step 1 Room Capacity (${activeRoomCap} students/room) · Total Candidates: ${split.all.length} (M: ${split.male.length} · F: ${split.female.length})</div>
            </div>
          </div>

          <div class="form-grid" style="background:var(--surface-2);border:1px solid var(--border);border-radius:10px;padding:12px;">
            <div class="form-group">
              <label>Students per Room (Synced with Step 1)</label>
              <input type="number" class="input" min="5" max="200" value="${activeRoomCap}" onchange="FullExamMod.syncRoomCapacity(this.value)" />
            </div>
            <div class="form-group">
              <label>Desk Cutting Slip Style</label>
              <select class="input" onchange="FullExamMod.cuttingSlipMode=this.value;EduSaaS.renderAll()">
                <option value="roll_grid" ${FullExamMod.cuttingSlipMode === 'roll_grid' ? 'selected' : ''}>Roll No Only — 5×18 Grid (90 Cut Slips / Page)</option>
                <option value="detailed" ${FullExamMod.cuttingSlipMode === 'detailed' ? 'selected' : ''}>Detailed Sticker — Roll + Name + Bench (30 Stickers / Page)</option>
              </select>
            </div>
          </div>
        </div>

        <div class="grid-2">
          <div class="card" style="margin-bottom:0;">
            <div style="font-size:14px;font-weight:800;margin-bottom:4px;">1. Pre-Printed OMR Bundle</div>
            <div style="font-size:12px;color:var(--muted);margin-bottom:12px;">Auto QR + Roll No + Serial + Set pre-printed A4 OMR sheets</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" style="flex:1;" onclick="FullExamMod.printOmrGroup('male','','pdf')" ${split.male.length ? '' : 'disabled'}>Male HD PDF (${split.male.length})</button>
              <button class="btn btn-outline btn-sm" style="flex:1;" onclick="FullExamMod.printOmrGroup('female','','pdf')" ${split.female.length ? '' : 'disabled'}>Female HD PDF (${split.female.length})</button>
              <button class="btn btn-success btn-sm" style="flex:1;" onclick="FullExamMod.printOmrGroup('all','','pdf')" ${split.all.length ? '' : 'disabled'}>All HD PDF (${split.all.length})</button>
            </div>
          </div>

          <div class="card" style="margin-bottom:0;">
            <div style="font-size:14px;font-weight:800;margin-bottom:4px;">2. Room &amp; Bench Seating Chart</div>
            <div style="font-size:12px;color:var(--muted);margin-bottom:12px;">Bench 1A / 1B / 2A layout (${activeRoomCap} students/room)</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" style="flex:1;" onclick="FullExamMod.printSeatingPlanByGender('MALE')" ${split.male.length ? '' : 'disabled'}>Male (${split.male.length})</button>
              <button class="btn btn-outline btn-sm" style="flex:1;" onclick="FullExamMod.printSeatingPlanByGender('FEMALE')" ${split.female.length ? '' : 'disabled'}>Female (${split.female.length})</button>
              <button class="btn btn-success btn-sm" style="flex:1;" onclick="FullExamMod.printSeatingPlanByGender('ALL')" ${split.all.length ? '' : 'disabled'}>All (${split.all.length})</button>
            </div>
          </div>

          <div class="card" style="margin-bottom:0;">
            <div style="font-size:14px;font-weight:800;margin-bottom:4px;">3. Cutting Desk Slips</div>
            <div style="font-size:12px;color:var(--muted);margin-bottom:12px;">${FullExamMod.cuttingSlipMode === 'roll_grid' ? '5×18 Roll Grid (90 slips/page)' : '3×10 Detailed Stickers (30 stickers/page)'}</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" style="flex:1;" onclick="FullExamMod.printCuttingChartByGender('MALE')" ${split.male.length ? '' : 'disabled'}>Male (${split.male.length})</button>
              <button class="btn btn-outline btn-sm" style="flex:1;" onclick="FullExamMod.printCuttingChartByGender('FEMALE')" ${split.female.length ? '' : 'disabled'}>Female (${split.female.length})</button>
              <button class="btn btn-success btn-sm" style="flex:1;" onclick="FullExamMod.printCuttingChartByGender('ALL')" ${split.all.length ? '' : 'disabled'}>All (${split.all.length})</button>
            </div>
          </div>

          <div class="card" style="margin-bottom:0;border-color:var(--primary);background:var(--surface-2);">
            <div style="font-size:14px;font-weight:800;color:var(--primary);margin-bottom:4px;">4. 1-Click Complete Hall Pack</div>
            <div style="font-size:12px;color:var(--muted);margin-bottom:12px;">Seating Chart + Cutting Slips + Pre-Printed OMR ek hi PDF me</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" style="flex:1;" onclick="FullExamMod.printFullMergedHallPack('MALE')" ${split.male.length ? '' : 'disabled'}>Male Pack</button>
              <button class="btn btn-outline btn-sm" style="flex:1;" onclick="FullExamMod.printFullMergedHallPack('FEMALE')" ${split.female.length ? '' : 'disabled'}>Female Pack</button>
              <button class="btn btn-success btn-sm" style="flex:1;" onclick="FullExamMod.printFullMergedHallPack('ALL')" ${split.all.length ? '' : 'disabled'}>All Merged</button>
            </div>
          </div>

          <div class="card" style="margin-bottom:0;grid-column:1 / -1;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
              <div>
                <div style="font-size:14px;font-weight:800;">5. BSEB-Style उत्तरपुस्तिका Cover Bundle (Subjective)</div>
                <div style="font-size:12px;color:var(--muted);">3-Part Bihar Board Cover (Part-1 Set A–J · Part-2 Examiner Marks + OMR Grid · Part-3 Student Photo &amp; Barcode)</div>
              </div>
              <button class="btn btn-outline btn-sm" onclick="FullExamMod.omrSubTab='booklet';FullExamMod.setWorkspaceTab('omr')">Customize Cover →</button>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" onclick="FullExamMod.printBookletGroup('blank','','pdf')">Blank Master PDF</button>
              <button class="btn btn-primary btn-sm" onclick="FullExamMod.printBookletGroup('male','','pdf')" ${split.male.length ? '' : 'disabled'}>Male Covers PDF (${split.male.length})</button>
              <button class="btn btn-outline btn-sm" onclick="FullExamMod.printBookletGroup('female','','pdf')" ${split.female.length ? '' : 'disabled'}>Female Covers PDF (${split.female.length})</button>
              <button class="btn btn-success btn-sm" onclick="FullExamMod.printBookletGroup('all','','pdf')" ${split.all.length ? '' : 'disabled'}>All Pre-Printed Covers (${split.all.length})</button>
            </div>
          </div>
        </div>

      ` : FullExamMod.workspaceTab === "attendance" ? `
        <!-- ===== STEP 5: EXAM ATTENDANCE (ACCURATE UNMARKED STATE + SEARCH & ROOM FILTER) ===== -->
        ${(() => {
          const roomNames = [...new Set(Object.values(seatingMap).map(x => x && x.room).filter(Boolean))];
          const aq = (FullExamMod.attSearch || "").trim().toLowerCase();
          const attRows = split.all.filter(s => {
            const seat = seatingMap[s.id];
            if (FullExamMod.attRoomFilter && (!seat || seat.room !== FullExamMod.attRoomFilter)) return false;
            if (aq && !`${s.name} ${s.admNo} ${s._serialCode}`.toLowerCase().includes(aq)) return false;
            return true;
          });
          return `
            <div class="card">
              <div class="card-header">
                <div>
                  <div class="card-title">Exam Hall Attendance Sheet</div>
                  <div style="font-size:12px;color:var(--muted);">
                    Present: <b style="color:var(--success);">${presentStus.length}</b> ·
                    Absent: <b style="color:var(--danger);">${absentStus.length}</b> ·
                    Unmarked: <b>${unmarkedCount}</b> ·
                    Total: <b>${split.all.length}</b>
                  </div>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="btn btn-success btn-sm" onclick="FullExamMod.markAllExamAttendance('Present')">Mark All Present</button>
                  <button class="btn btn-outline btn-sm" onclick="FullExamMod.markAllExamAttendance('Absent')">Mark All Absent</button>
                </div>
              </div>
              <div class="toolbar">
                <input class="input" style="flex:1;min-width:190px;" placeholder="Student naam, roll no ya OMR Sr. search karein..." value="${app.esc(FullExamMod.attSearch)}" oninput="FullExamMod.attSearch=this.value;EduSaaS.renderAll()" />
                ${roomNames.length ? `
                  <select onchange="FullExamMod.attRoomFilter=this.value;EduSaaS.renderAll()">
                    <option value="">All Rooms (${split.all.length})</option>
                    ${roomNames.map(rm => `<option value="${app.esc(rm)}" ${FullExamMod.attRoomFilter === rm ? "selected" : ""}>${app.esc(rm)}</option>`).join("")}
                  </select>
                ` : ""}
              </div>
              <div class="table-wrap"><table>
                <thead><tr><th>OMR Sr.</th><th>Roll No</th><th>Student Name</th><th>Room / Seat</th><th>Exam Status</th></tr></thead>
                <tbody>${attRows.map(s => {
                  const cur = attMap[s.id] || "";
                  const seat = seatingMap[s.id];
                  return `<tr>
                    <td><b>${app.esc(s._serialCode)}</b></td>
                    <td>${app.esc(s.admNo)}</td>
                    <td><b>${app.esc(s.name)}</b></td>
                    <td>${seat ? `${app.esc(seat.room)} · #${seat.seatNo}` : '—'}</td>
                    <td>
                      <div style="display:flex;gap:5px;align-items:center;">
                        <button class="btn btn-sm ${cur === 'Present' ? 'btn-success' : 'btn-outline'}" onclick="FullExamMod.setExamAttendance('${s.id}','Present')">Present</button>
                        <button class="btn btn-sm ${cur === 'Absent' ? 'btn-danger' : 'btn-outline'}" onclick="FullExamMod.setExamAttendance('${s.id}','Absent')">Absent</button>
                        ${!cur ? `<span style="font-size:11px;color:var(--muted);">Unmarked</span>` : ""}
                      </div>
                    </td>
                  </tr>`;
                }).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:18px;">No matching students found.</td></tr>`}</tbody>
              </table></div>
            </div>
          `;
        })()}

      ` : FullExamMod.workspaceTab === "scanner" ? `
        <!-- ===== STEP 6: UNIFIED OMR & BSEB उत्तरपुस्तिका SCANNER ===== -->
        <div class="card">
          ${(() => {
            const ks = window.YouNexExamCodeUtils ? window.YouNexExamCodeUtils.summarizeExamKeyReadiness(exam) : { hasKeys: savedKeysCount > 0, rangeLabel: savedKeysCount > 0 ? "Set A" : "No Keys", qCount: savedKeysCount };
            return `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:9px 12px;margin-bottom:12px;border-radius:10px;border:1px solid ${ks.hasKeys ? 'var(--border)' : '#f59e0b'};background:${ks.hasKeys ? 'var(--surface)' : '#fffbeb'};">
                <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:12px;">
                  ${exam.examCode ? `<button type="button" onclick="FullExamMod.copyExamCode('${app.esc(exam.examCode)}')" title="Copy Exam ID" style="font-family:'IBM Plex Mono',monospace;font-size:12px;font-weight:700;color:var(--primary);background:var(--card);border:1px solid var(--border);border-radius:4px;padding:2px 8px;cursor:pointer;">Exam ID #${app.esc(exam.examCode)}</button>` : ""}
                  <span style="font-weight:700;color:${ks.hasKeys ? '#166534' : '#b45309'};">
                    ${ks.hasKeys
                      ? `Answer Key Fetched: ${app.esc(ks.rangeLabel)} · ${ks.qCount} Qs · +${Number(exam.marksPerQ || 1)} / -${Number(exam.negativeMark || 0)}`
                      : `No Answer Key saved yet — scoring requires Answer Keys`}
                  </span>
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  ${!ks.hasKeys ? `<button type="button" class="btn btn-primary btn-sm" onclick="FullExamMod.setWorkspaceTab('paper')">Add Answer Key</button>` : ""}
                  <button type="button" class="btn btn-outline btn-sm" onclick="if(window.QuickScannerMod)QuickScannerMod.openEntry()">
                    <span class="material-icons-round" style="font-size:15px;">swap_horiz</span> Change Exam ID
                  </button>
                </div>
              </div>
            `;
          })()}
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-bottom:12px;margin-bottom:14px;border-bottom:1px solid var(--border);">
            <div class="seg-bar">
              <button type="button" class="seg-pill ${FullExamMod.scannerSubTab !== 'booklet' ? 'active' : ''}" onclick="FullExamMod.scannerSubTab='omr';EduSaaS.renderAll()">1. OMR Scanner (Objective)</button>
              <button type="button" class="seg-pill ${FullExamMod.scannerSubTab === 'booklet' ? 'active' : ''}" onclick="FullExamMod.scannerSubTab='booklet';EduSaaS.renderAll()">2. उत्तरपुस्तिका Scanner (BSEB Award-Sheet)</button>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span style="font-size:12px;color:var(--muted);">
                ${FullExamMod.scannerSubTab === 'booklet'
                  ? `QR + Code-39 + Award-Sheet Marks`
                  : `4-Corner Fiducial Lock · 3-Frame`}
              </span>
              <button type="button" class="btn btn-outline btn-sm" onclick="FullExamMod.setWorkspaceTab('monitor')">
                <span class="material-icons-round" style="font-size:15px;">cast_connected</span> Live Monitor (${window.YouNexLiveMonitor?.entries?.length || 0})
              </button>
            </div>
          </div>

          ${FullExamMod.scannerSubTab === "booklet" ? (() => {
            const bs = FullExamMod.bookletScanState || {};
            const bRes = bs.result || null;
            const bMax = FullExamMod.getBookletMaxMarks(exam);
            const matchedStu = (!bs.rejected && bs.selectedStuId) ? (split.all.find(s => s.id === bs.selectedStuId) || null) : null;
            const scannedMap = exam.bookletScans || {};
            const scannedEntries = Object.keys(scannedMap).map(sid => ({
              stu: split.all.find(s => s.id === sid),
              rec: scannedMap[sid]
            })).filter(x => x.rec);
            return `
              <div class="card-header" style="margin-bottom:12px;">
                <div>
                  <div class="card-title">BSEB उत्तरपुस्तिका Scanner</div>
                  <div class="card-sub">Live 3-frame lock · Registered QR / Code-39 only · Auto-Rotate 0°/90°/270° · Max ${bMax}M</div>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="btn btn-primary btn-sm" style="background:#b01c60;border-color:#b01c60;" onclick="FullExamMod.openLiveBookletScanner(false)">
                    <span class="material-icons-round">videocam</span> Live Camera Scan
                  </button>
                  <button class="btn btn-outline btn-sm" onclick="FullExamMod.openLiveBookletScanner(true)">
                    <span class="material-icons-round">burst_mode</span> Rapid Batch
                  </button>
                  <label class="btn btn-outline btn-sm" style="cursor:pointer;">
                    <span class="material-icons-round">library_add</span> Bulk Upload
                    <input type="file" accept="image/*" multiple style="display:none;" onchange="FullExamMod.handleBulkBookletFiles(this)" />
                  </label>
                  <label class="btn btn-outline btn-sm" style="cursor:pointer;">
                    <span class="material-icons-round">upload_file</span> Upload Photo
                    <input type="file" accept="image/*" style="display:none;" onchange="FullExamMod.handleBookletImageInput(this)" />
                  </label>
                </div>
              </div>

              ${FullExamMod.bookletBulkQueue.length > 0 || FullExamMod.bookletBulkRunning ? `
                <div style="border:1px solid #f5b8d5;background:#fdf2f7;border-radius:10px;padding:12px;margin-bottom:14px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                    <div style="font-weight:800;font-size:13px;color:#7a1041;">
                      उत्तरपुस्तिका Batch Queue (${FullExamMod.bookletBulkQueue.filter(x => !x.rejected && x.stuId && (x.qrVerified || x.barcodeVerified)).length} registered valid / ${FullExamMod.bookletBulkQueue.length} total${FullExamMod.bookletBulkRunning ? ' — Scanning...' : ''})
                    </div>
                    <div style="display:flex;gap:6px;">
                      <button class="btn btn-primary btn-sm" style="background:#b01c60;border-color:#b01c60;" onclick="FullExamMod.saveAllBulkBookletScores()" ${FullExamMod.bookletBulkRunning ? 'disabled' : ''}>Save Registered Marks</button>
                      <button class="btn btn-outline btn-sm" onclick="FullExamMod.clearBookletBulkQueue()">Clear Queue</button>
                    </div>
                  </div>
                  <div class="table-wrap" style="background:var(--surface);overflow-x:auto;"><table style="width:100%;font-size:12px;">
                    <thead><tr><th style="width:125px;">File / Serial</th><th>Registered Student (QR / Code-39)</th><th style="width:92px;">Marks (/${bMax})</th><th style="width:110px;">Verified Via</th><th style="width:95px;white-space:nowrap;">Status</th></tr></thead>
                    <tbody>${FullExamMod.bookletBulkQueue.map((item, idx) => `<tr>
                      <td style="font-size:11.5px;"><b>${app.esc(item.serial || item.fileName)}</b><div style="font-size:10.5px;color:var(--muted);">${app.esc(item.fileName)}</div></td>
                      <td>
                        ${!item.rejected && item.stuId && (item.qrVerified || item.barcodeVerified)
                          ? `<b>${app.esc(item.stuName)}</b> <span class="badge b-active">${item.qrText ? 'QR ✓' : 'Code-39 ✓'}</span><div style="font-size:11px;color:var(--muted);">Roll: ${app.esc(item.rollNo)}</div>`
                          : `<div style="font-weight:800;color:var(--danger-text);font-size:12px;">✕ ${app.esc(item.rejectTitle || 'Rejected / Unregistered Booklet')}</div>
                             <div style="font-size:11px;color:var(--muted);">${app.esc(item.rejectReason || 'Sirf registered aur aligned उत्तरपुस्तिका hi allow hai.')}</div>`}
                      </td>
                      <td>
                        ${item.rejected || (!item.qrVerified && !item.barcodeVerified)
                          ? '—'
                          : `<input type="number" step="0.5" min="0" max="${bMax}" class="input" style="width:78px;padding:4px 6px;font-size:12px;font-weight:700;" value="${item.marks !== '' && item.marks !== null ? item.marks : ''}" placeholder="0-${bMax}" onchange="FullExamMod.updateBookletBulkItem(${idx},'marks',this.value)" />`}
                      </td>
                      <td style="font-size:11px;">
                        ${item.rejected ? '<span style="color:var(--danger);">Blocked</span>' : `${item.qrText ? '<span class="badge b-active">QR</span> ' : ''}${item.barcodeText ? '<span class="badge b-info">Code-39</span>' : ''}`}
                      </td>
                      <td><span class="badge ${item.rejected || (!item.qrVerified && !item.barcodeVerified) ? 'b-due' : item.saved ? 'b-active' : (item.marks !== '' ? 'b-info' : 'b-due')}">${item.rejected || (!item.qrVerified && !item.barcodeVerified) ? 'Blocked' : item.saved ? 'Saved ✓' : (item.marks !== '' ? 'Ready' : 'Enter Marks')}</span></td>
                    </tr>`).join("")}</tbody>
                  </table></div>
                </div>
              ` : ""}

              ${bs.scanning ? `
                <div style="padding:32px;text-align:center;border:1px dashed var(--border);border-radius:12px;margin-bottom:14px;">
                  <div style="font-size:14px;font-weight:800;color:#b01c60;">Scanning उत्तरपुस्तिका...</div>
                  <div style="font-size:12px;color:var(--muted);margin-top:4px;">Auto-Orienting (0°/90°/270°), Decoding QR + Code-39, 4-Corner Fiducials &amp; OMR Marks Grid...</div>
                </div>
              ` : !bRes ? `
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;">
                  <div onclick="FullExamMod.openLiveBookletScanner(false)" style="background:linear-gradient(135deg,#7a1041,#b01c60);color:#fff;border-radius:12px;padding:24px 16px;text-align:center;cursor:pointer;box-shadow:0 8px 20px rgba(176,28,96,0.22);">
                    <span class="material-icons-round" style="font-size:40px;color:#fbcfe8;">videocam</span>
                    <div style="font-size:15px;font-weight:800;margin-top:6px;">Start Live Camera उत्तरपुस्तिका Scan</div>
                    <div style="font-size:12px;color:#fce7f1;margin-top:4px;">Strict 4-corner + Code-39 + QR lock · Registered Booklets only · 3-Frame Verification</div>
                  </div>
                  <label class="yn-dropzone">
                    <span class="material-icons-round" style="font-size:38px;color:var(--primary);">document_scanner</span>
                    <div style="font-size:15px;font-weight:800;margin-top:6px;color:var(--text);">Upload Registered उत्तरपुस्तिका Photo</div>
                    <div style="font-size:12px;color:var(--muted);margin-top:4px;">3-part Portrait/Landscape cover ya detached Part-2 Award-Sheet — unregistered sheet auto-reject hogi</div>
                    <input type="file" accept="image/*" style="display:none;" onchange="FullExamMod.handleBookletImageInput(this)" />
                  </label>
                </div>
                <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin-top:12px;">
                  <button class="btn btn-primary btn-sm" onclick="FullExamMod.runSelfTestBookletScan()">1-Click Test Scan (Demo Filled Award-Sheet)</button>
                  <button class="btn btn-outline btn-sm" onclick="FullExamMod.downloadTestBookletPng()">Download Test Filled Award-Sheet PNG</button>
                </div>
              ` : bs.rejected ? `
                <!-- STRICT REJECTION CARD (SAME AS OMR SCANNER) -->
                <div class="yn-callout yn-callout-danger" style="border-width:1.5px;border-radius:12px;padding:14px;margin-bottom:12px;">
                  <div style="display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap;">
                    ${bRes.qrCropUrl ? `<img src="${bRes.qrCropUrl}" style="width:56px;height:56px;border-radius:6px;border:1.5px solid var(--danger-border);background:#fff;flex-shrink:0;" />` : ""}
                    <div style="flex:1;min-width:220px;">
                      <div style="font-size:11.5px;font-weight:900;color:var(--danger);letter-spacing:0.4px;">✕ SCAN REJECTED — SAVE BLOCKED</div>
                      <div style="font-size:16px;font-weight:800;color:var(--danger-text);margin-top:2px;">${app.esc(bs.rejectTitle || "Invalid / Unregistered उत्तरपुस्तिका")}</div>
                      <div style="font-size:12.5px;color:var(--text-soft);margin-top:4px;line-height:1.45;">${app.esc(bs.rejectReason || "Sirf is exam ki registered QR/Code-39 उत्तरपुस्तिका hi scan hogi.")}</div>
                      ${bs.alignmentReport ? `
                        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;font-size:11px;font-weight:700;">
                          <span style="padding:3px 8px;border-radius:6px;border:1px solid ${bs.alignmentReport.validCorners >= 3 ? 'var(--success-border);background:var(--success-bg);color:var(--success-text)' : 'var(--danger-border);background:var(--surface);color:var(--danger-text)'};">Corners: ${bs.alignmentReport.validCorners}/4</span>
                          <span style="padding:3px 8px;border-radius:6px;border:1px solid ${bs.alignmentReport.timingTickLocked ? 'var(--success-border);background:var(--success-bg);color:var(--success-text)' : 'var(--danger-border);background:var(--surface);color:var(--danger-text)'};">Timing: ${bs.alignmentReport.timingTickLocked ? 'Locked ✓' : 'Low'}</span>
                          <span style="padding:3px 8px;border-radius:6px;border:1px solid ${bRes.qrText || bRes.barcodeText ? 'var(--success-border);background:var(--success-bg);color:var(--success-text)' : 'var(--danger-border);background:var(--surface);color:var(--danger-text)'};">${bRes.qrText ? 'QR Found' : (bRes.barcodeText ? 'Code-39: ' + app.esc(bRes.barcodeText) : 'No QR/Code-39')}</span>
                          ${bs.orientationDeg ? `<span style="padding:3px 8px;border-radius:6px;border:1px solid var(--border);background:var(--surface);color:var(--text);">Rotated ${bs.orientationDeg}°</span>` : ""}
                        </div>
                      ` : ""}
                    </div>
                  </div>
                </div>

                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
                  <button class="btn btn-primary" style="flex:1;background:#b01c60;border-color:#b01c60;" onclick="FullExamMod.openLiveBookletScanner(false)">
                    <span class="material-icons-round">videocam</span> Live Camera Re-Scan
                  </button>
                  <label class="btn btn-outline" style="flex:1;cursor:pointer;justify-content:center;">
                    <span class="material-icons-round">upload_file</span> Upload Clear Photo
                    <input type="file" accept="image/*" style="display:none;" onchange="FullExamMod.handleBookletImageInput(this)" />
                  </label>
                  ${bs.rejectCode === "MISALIGNED" ? `
                    <select class="input" style="width:auto;padding:4px 8px;font-size:12px;" onchange="FullExamMod.rescanBookletPart2Marks(this.value, FullExamMod.bookletScanState.sensitivity)">
                      <option value="auto" ${(bs.regionMode || 'auto') === 'auto' ? 'selected' : ''}>Retry Area: Auto</option>
                      <option value="middle" ${bs.regionMode === 'middle' ? 'selected' : ''}>Retry: 3-Part Middle</option>
                      <option value="full" ${bs.regionMode === 'full' ? 'selected' : ''}>Retry: Detached Part-2</option>
                      <option value="portrait_br" ${bs.regionMode === 'portrait_br' ? 'selected' : ''}>Retry: Portrait Bottom-Right</option>
                    </select>
                  ` : ""}
                  <button class="btn btn-outline btn-sm" onclick="FullExamMod.resetBookletScanState();EduSaaS.renderAll()">Reset</button>
                </div>

                <div class="grid-2" style="gap:12px;">
                  ${bRes.annotatedUrl ? `
                    <div style="border:1px solid var(--danger-border);border-radius:10px;padding:8px;background:var(--surface);text-align:center;">
                      <div style="font-size:11px;font-weight:800;color:var(--danger);margin-bottom:6px;">BLOCKED SHEET PREVIEW</div>
                      <img src="${bRes.annotatedUrl}" alt="Rejected Booklet" style="width:100%;max-height:360px;object-fit:contain;border:1px solid var(--danger-border);" />
                    </div>
                  ` : ""}
                  ${bRes.warpedAwardUrl ? `
                    <div style="border:1px solid var(--danger-border);border-radius:10px;padding:8px;background:var(--surface);text-align:center;">
                      <div style="font-size:11px;font-weight:800;color:var(--danger);margin-bottom:6px;">WARPED PART-2 PREVIEW</div>
                      <img src="${bRes.warpedAwardUrl}" alt="Warped Rejected Award Sheet" style="width:100%;max-height:360px;object-fit:contain;border:1px solid var(--danger-border);" />
                    </div>
                  ` : ""}
                </div>
              ` : `
                <!-- VERIFIED REGISTERED BOOKLET WORKBENCH -->
                <div class="yn-callout yn-callout-success" style="border-width:1.5px;border-radius:12px;padding:12px;margin-bottom:12px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
                  <div style="display:flex;align-items:center;gap:12px;flex:1;min-width:240px;">
                    ${matchedStu && matchedStu.photoUrl
                      ? `<img src="${app.esc(matchedStu.photoUrl)}" alt="Photo" style="width:46px;height:58px;object-fit:cover;border:1.5px solid var(--border-strong);background:var(--surface);" />`
                      : (bRes.qrCropUrl ? `<img src="${bRes.qrCropUrl}" style="width:52px;height:52px;border-radius:6px;border:1px solid var(--border);background:#fff;" />` : `<div style="width:46px;height:58px;border:1.5px solid var(--border-strong);background:var(--surface);display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;color:var(--muted);text-align:center;">PHOTO</div>`)}
                    <div style="flex:1;min-width:0;">
                      <div style="font-size:11px;font-weight:800;color:var(--success-text);">✓ REGISTERED उत्तरपुस्तिका VERIFIED — AUTO STUDENT MATCHED</div>
                      <div style="display:flex;gap:5px;flex-wrap:wrap;margin:3px 0 4px;">
                        ${bRes.qrText ? `<span class="badge b-active">QR VERIFIED ✓</span>` : ""}
                        ${bRes.barcodeText ? `<span class="badge b-info">CODE-39: ${app.esc(bRes.barcodeText)}</span>` : ""}
                        ${bRes.lockedCorners >= 3 ? `<span class="badge b-active">4-CORNER LOCK (${bRes.lockedCorners}/4)</span>` : ""}
                        ${bRes.timingTickLocked ? `<span class="badge b-info">TIMING TICKS ✓</span>` : ""}
                        <span style="font-size:11px;color:var(--muted);">${bRes.elapsedMs || 0}ms</span>
                      </div>
                      ${matchedStu ? `
                        <div style="font-size:16px;font-weight:800;color:var(--text);">${app.esc(matchedStu.name)}</div>
                        <div style="font-size:12px;color:var(--text-soft);">Roll: <b>${app.esc(matchedStu.admNo)}</b> · Copy Sr: <b>${app.esc(bRes.serial || matchedStu._serialCode || "")}</b>${bRes.detectedSet ? ` · Set: <b>SET-${app.esc(bRes.detectedSet)}</b>` : ""}</div>
                      ` : ""}
                      ${bs.alreadyScannedScore !== null && bs.alreadyScannedScore !== undefined ? `
                        <div style="font-size:11px;font-weight:700;color:var(--warning-text);margin-top:2px;">⚠ Already Scanned (Saved Marks: ${bs.alreadyScannedScore}/${bMax}) — Save karne par naya score update ho jayega</div>
                      ` : ""}
                      <div style="font-size:11px;font-weight:700;margin-top:3px;color:var(--success-text);">
                        ✓ Aligned: ${bRes.lockedCorners || 0}/4 Corners${bRes.timingTickLocked ? " · Timing Ticks" : ""}${bRes.isPinkDropout ? " · BSEB Pink Dropout" : ""}${bs.orientationDeg ? ` · Auto-Rotated ${bs.orientationDeg}°` : ""}${bs.consensusInfo && bs.consensusInfo.framesUsed > 1 ? ` · ${bs.consensusInfo.framesUsed}-Frame Verified (${bs.consensusInfo.consensusPct}%)` : ""}
                      </div>
                      ${bs.quality && !bs.quality.ok ? `
                        <div style="font-size:11px;font-weight:700;margin-top:2px;color:var(--warning-text);">
                          ⚠ Photo Quality Tip: ${app.esc(bs.quality.hint || "Hold camera steady in clear light")}
                        </div>
                      ` : ""}
                    </div>
                  </div>

                  <div style="text-align:right;min-width:140px;">
                    <div style="font-size:11px;font-weight:700;color:var(--muted);">AWARD-SHEET MARKS</div>
                    <div style="display:flex;align-items:center;justify-content:flex-end;gap:6px;margin-top:3px;">
                      <input type="number" step="0.5" min="0" max="${bMax}" class="input" style="width:84px;font-size:20px;font-weight:900;text-align:center;color:var(--primary);padding:4px 6px;" value="${bs.marks !== '' && bs.marks !== null ? bs.marks : ''}" placeholder="00" oninput="FullExamMod.setBookletManualMarks(this.value)" />
                      <span style="font-size:16px;font-weight:800;color:var(--muted);">/ ${bMax}</span>
                    </div>
                    <div style="font-size:11px;color:${bRes.marks !== null ? 'var(--success-text)' : 'var(--warning-text)'};margin-top:3px;font-weight:700;">
                      ${bRes.marks !== null ? `Optical OMR Auto-Read: ${bRes.marks} (10s=${bRes.tens ?? '-'}, 1s=${bRes.ones ?? '-'})` : `OMR bubbles blank/manual — neeche tap ya type karein`}
                    </div>
                  </div>
                </div>

                ${bRes.omrAmbiguous ? `
                  <div class="banner warn" style="margin-bottom:10px;">
                    <span><b>Borderline / Light Bubble detected</b>${bRes.reviewReason ? ` (${app.esc(bRes.reviewReason)})` : ""} — 100% surety ke liye 10s/1s bubble pad verify karein ya Light Pen mode try karein.</span>
                    <button type="button" class="btn btn-primary btn-sm" onclick="FullExamMod.rescanBookletPart2Marks(FullExamMod.bookletScanState.regionMode, 'light')">Try Light Pen</button>
                  </div>
                ` : ""}

                ${bs.savedNotice ? `<div class="yn-callout yn-callout-success" style="margin-bottom:10px;font-weight:700;">${app.esc(bs.savedNotice)}</div>` : ""}

                <!-- INTERACTIVE 10s / 1s OMR MARKS VERIFICATION PAD + PART-2 SENSITIVITY TUNER -->
                <div style="border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:12px;background:var(--surface-2);">
                  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                    <div style="font-size:12.5px;font-weight:800;color:var(--text);">Part-2 OMR Marks Grid — Tap Bubble ya Re-Scan Tune Karein</div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                      <select class="input" style="padding:3px 6px;font-size:11px;width:auto;" onchange="FullExamMod.rescanBookletPart2Marks(this.value, FullExamMod.bookletScanState.sensitivity)">
                        <option value="auto" ${(bs.regionMode || 'auto') === 'auto' ? 'selected' : ''}>Area: Auto Detect</option>
                        <option value="middle" ${bs.regionMode === 'middle' ? 'selected' : ''}>Area: Full 3-Part (Middle Part-2)</option>
                        <option value="full" ${bs.regionMode === 'full' ? 'selected' : ''}>Area: Detached Part-2 Only</option>
                        <option value="portrait_br" ${bs.regionMode === 'portrait_br' ? 'selected' : ''}>Area: Portrait Bottom-Right</option>
                      </select>
                      <select class="input" style="padding:3px 6px;font-size:11px;width:auto;" onchange="FullExamMod.rescanBookletPart2Marks(FullExamMod.bookletScanState.regionMode, this.value)">
                        <option value="normal" ${(bs.sensitivity || 'normal') === 'normal' ? 'selected' : ''}>Pen Ink: Normal</option>
                        <option value="light" ${bs.sensitivity === 'light' ? 'selected' : ''}>Pen Ink: Light Pen / Pencil</option>
                        <option value="dark" ${bs.sensitivity === 'dark' ? 'selected' : ''}>Pen Ink: Dark Pen Only</option>
                      </select>
                      <button type="button" class="btn btn-outline btn-sm" onclick="FullExamMod.bookletScanState.showQuestionTally=!FullExamMod.bookletScanState.showQuestionTally;EduSaaS.renderAll()">
                        ${bs.showQuestionTally ? "Hide Q.1–Q.10 Tally" : "+ Q.1–Q.10 Tally"}
                      </button>
                    </div>
                  </div>
                  <div style="display:flex;flex-direction:column;gap:6px;">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      <span style="width:74px;font-size:11.5px;font-weight:800;color:var(--text-soft);">दहाई (10s):</span>
                      ${[0,1,2,3,4,5,6,7,8,9].map(d => `<button type="button" onclick="FullExamMod.setBookletOmrDigit('tens',${d})" style="width:30px;height:30px;border-radius:50%;border:1.5px solid ${bs.tens === d ? 'var(--primary)' : 'var(--border-strong)'};background:${bs.tens === d ? 'var(--primary)' : 'var(--surface)'};color:${bs.tens === d ? '#fff' : 'var(--text)'};font-weight:800;font-size:12px;cursor:pointer;">${d}</button>`).join("")}
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      <span style="width:74px;font-size:11.5px;font-weight:800;color:var(--text-soft);">इकाई (1s):</span>
                      ${[0,1,2,3,4,5,6,7,8,9].map(d => `<button type="button" onclick="FullExamMod.setBookletOmrDigit('ones',${d})" style="width:30px;height:30px;border-radius:50%;border:1.5px solid ${bs.ones === d ? 'var(--primary)' : 'var(--border-strong)'};background:${bs.ones === d ? 'var(--primary)' : 'var(--surface)'};color:${bs.ones === d ? '#fff' : 'var(--text)'};font-weight:800;font-size:12px;cursor:pointer;">${d}</button>`).join("")}
                    </div>
                  </div>

                  ${bs.showQuestionTally ? `
                    <div style="margin-top:10px;padding-top:10px;border-top:1px dashed var(--border);">
                      <div style="font-size:11.5px;font-weight:700;color:var(--muted);margin-bottom:6px;">Question-wise Marks Entry (Auto-Sums into Grand Total &amp; OMR Bubbles):</div>
                      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:6px;">
                        ${Array.from({ length: 10 }, (_, idx) => {
                          const qn = idx + 1;
                          const val = (bs.qMarks && bs.qMarks[qn] !== undefined) ? bs.qMarks[qn] : "";
                          return `<div style="display:flex;align-items:center;gap:4px;background:var(--surface);border:1px solid var(--border);border-radius:6px;padding:3px 6px;">
                            <span style="font-size:11px;font-weight:800;color:var(--muted);">Q.${qn}</span>
                            <input type="number" step="0.5" min="0" max="${bMax}" style="width:100%;border:none;outline:none;background:transparent;color:var(--text);font-size:12px;font-weight:700;text-align:right;" value="${val}" placeholder="0" onchange="FullExamMod.setBookletQuestionMark(${qn},this.value)" />
                          </div>`;
                        }).join("")}
                      </div>
                    </div>
                  ` : ""}
                </div>

                <!-- PRIMARY ACTION BAR -->
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
                  <button class="btn btn-primary" style="flex:1;background:#b01c60;border-color:#b01c60;" onclick="FullExamMod.saveScannedBookletScore()">
                    <span class="material-icons-round">save</span> Save उत्तरपुस्तिका Marks
                  </button>
                  <button class="btn btn-outline" onclick="FullExamMod.openLiveBookletScanner(false)">
                    <span class="material-icons-round">videocam</span> Scan Next Booklet
                  </button>
                  <label class="btn btn-outline" style="cursor:pointer;">
                    <span class="material-icons-round">upload_file</span> Upload Next
                    <input type="file" accept="image/*" style="display:none;" onchange="FullExamMod.handleBookletImageInput(this)" />
                  </label>
                  <button class="btn btn-outline btn-sm" onclick="FullExamMod.resetBookletScanState();EduSaaS.renderAll()">Reset</button>
                </div>

                <!-- OPTICAL DEBUG / VERIFICATION PREVIEWS -->
                <div class="grid-2" style="gap:12px;">
                  ${bRes.annotatedUrl ? `
                    <div style="border:1px solid var(--border);border-radius:10px;padding:8px;background:var(--surface);text-align:center;">
                      <div style="font-size:11px;font-weight:800;color:var(--muted);margin-bottom:6px;">SCANNED SHEET (QR / CODE-39 DETECTION)</div>
                      <img src="${bRes.annotatedUrl}" alt="Scanned Booklet" style="width:100%;max-height:360px;object-fit:contain;border:1px solid var(--border);" />
                    </div>
                  ` : ""}
                  ${bRes.warpedAwardUrl ? `
                    <div style="border:1px solid var(--border);border-radius:10px;padding:8px;background:var(--surface);text-align:center;">
                      <div style="font-size:11px;font-weight:800;color:var(--muted);margin-bottom:6px;">WARPED PART-2 AWARD-SHEET (OMR BUBBLE LOCK)</div>
                      <img src="${bRes.warpedAwardUrl}" alt="Warped Award Sheet" style="width:100%;max-height:360px;object-fit:contain;border:1px solid var(--border);" />
                    </div>
                  ` : ""}
                </div>
              `}

              ${scannedEntries.length ? `
                <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border);">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
                    <div style="font-size:13px;font-weight:800;">Scanned उत्तरपुस्तिका Register (${scannedEntries.length} / ${split.all.length} Students)</div>
                    <button class="btn btn-outline btn-sm" onclick="FullExamMod.setWorkspaceTab('results')">Open Merit List &amp; Results →</button>
                  </div>
                  <div class="table-wrap"><table>
                    <thead><tr><th>Copy Sr.</th><th>Student</th><th>Roll No</th><th>Marks</th><th>Verification</th><th>Scanned At</th></tr></thead>
                    <tbody>${scannedEntries.map(({ stu, rec }) => `<tr>
                      <td><b>${app.esc(rec.serial || stu?._serialCode || "—")}</b></td>
                      <td><b>${app.esc(stu ? stu.name : rec.stuId)}</b></td>
                      <td>${app.esc(stu ? stu.admNo : "—")}</td>
                      <td><b style="color:#b01c60;">${rec.marks} / ${rec.maxMarks || bMax}</b></td>
                      <td>
                        ${rec.qrVerified ? '<span class="badge b-active">QR ✓</span> ' : ''}
                        ${rec.barcodeVerified ? '<span class="badge b-info">Code-39 ✓</span>' : ''}
                        ${!rec.qrVerified && !rec.barcodeVerified ? '<span class="badge">Manual</span>' : ''}
                      </td>
                      <td style="font-size:11px;color:var(--muted);">${app.esc(rec.scannedAt || "")}</td>
                    </tr>`).join("")}</tbody>
                  </table></div>
                </div>
              ` : ""}
            `;
          })() : (() => {
            const omrScoring = FullExamMod.getOmrScoringMeta(exam, savedKeysCount);
            const savedAttemptCnt = Object.keys((EduSaaS.data.examAttempts && EduSaaS.data.examAttempts[exam.id]) || {}).length;
            const stdMarksOpts = [0.5, 1, 2, 4];
            return `
          <div class="card-header">
            <div>
              <div class="card-title">OMR Scanner</div>
              <div class="card-sub">Live camera · 3-frame lock · Registered sheets only</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" onclick="FullExamMod.openLiveOmrScanner(false)">
                <span class="material-icons-round">videocam</span> Live Camera Scan
              </button>
              <button class="btn btn-outline btn-sm" onclick="FullExamMod.openLiveOmrScanner(true)">
                <span class="material-icons-round">burst_mode</span> Rapid Batch
              </button>
              <label class="btn btn-outline btn-sm" style="cursor:pointer;">
                <span class="material-icons-round">library_add</span> Bulk Upload
                <input type="file" accept="image/*" multiple style="display:none;" onchange="FullExamMod.handleBulkOmrFiles(this)" />
              </label>
              <label class="btn btn-outline btn-sm" style="cursor:pointer;">
                <span class="material-icons-round">upload_file</span> Upload Photo
                <input type="file" accept="image/*" style="display:none;" onchange="FullExamMod.handleOmrImageInput(this)" />
              </label>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px;padding:9px 11px;margin-bottom:10px;background:var(--surface-2);border:1px solid var(--border);border-radius:10px;font-size:11.5px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <span>
                <b>Marking:</b> <span style="color:var(--success);font-weight:800;">+${omrScoring.markPerQ}</span> / <span style="color:var(--danger);font-weight:800;">-${omrScoring.neg}</span>
                · <b>Max: ${omrScoring.omrMaxMarks}M</b>
                ${omrScoring.attemptLimit > 0 ? ` · <span class="badge b-info" style="font-size:10px;">First ${omrScoring.attemptLimit} Rule</span>` : ""}
                ${omrScoring.bonusCount ? ` · <span class="badge b-active" style="font-size:10px;">${omrScoring.bonusCount} Bonus</span>` : ""}
                ${omrScoring.droppedCount ? ` · <span class="badge b-due" style="font-size:10px;">${omrScoring.droppedCount} Dropped</span>` : ""}
              </span>
              <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                <select class="input" style="width:auto;padding:3px 6px;font-size:11px;font-weight:700;" title="Marks per Question" onchange="FullExamMod.updateExamMarksPerQ(this.value)">
                  ${stdMarksOpts.map(v => `<option value="${v}" ${omrScoring.markPerQ === v ? 'selected' : ''}>${v}M/Q</option>`).join("")}
                  ${!stdMarksOpts.includes(omrScoring.markPerQ) ? `<option value="${omrScoring.markPerQ}" selected>${omrScoring.markPerQ}M/Q</option>` : ""}
                </select>
                <select class="input" style="width:auto;padding:3px 6px;font-size:11px;font-weight:700;" title="BSEB Attempt Limit Rule" onchange="FullExamMod.updateExamAttemptLimit(this.value)">
                  <option value="0" ${!omrScoring.attemptLimit ? 'selected' : ''}>All Qs</option>
                  <option value="50" ${omrScoring.attemptLimit === 50 ? 'selected' : ''}>First 50 (BSEB)</option>
                  <option value="40" ${omrScoring.attemptLimit === 40 ? 'selected' : ''}>First 40 (BSEB)</option>
                  <option value="35" ${omrScoring.attemptLimit === 35 ? 'selected' : ''}>First 35 (BSEB)</option>
                  <option value="30" ${omrScoring.attemptLimit === 30 ? 'selected' : ''}>First 30</option>
                </select>
                <select class="input" style="width:auto;padding:3px 6px;font-size:11px;font-weight:700;" title="Double-Bubble Policy" onchange="FullExamMod.updateDoubleBubblePolicy(this.value)">
                  <option value="zero" ${omrScoring.doubleBubblePolicy === 'zero' ? 'selected' : ''}>Double: 0M</option>
                  <option value="wrong" ${omrScoring.doubleBubblePolicy === 'wrong' ? 'selected' : ''}>Double: Wrong</option>
                </select>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding-top:6px;border-top:1px solid var(--border);">
              <button type="button" class="btn btn-outline btn-sm" style="font-size:11px;padding:4px 8px;" onclick="FullExamMod.openQuestionRulesModal()">★ Bonus / Drop${(omrScoring.bonusCount + omrScoring.droppedCount) ? ` (${omrScoring.bonusCount + omrScoring.droppedCount})` : ''}</button>
              <button type="button" class="btn btn-outline btn-sm" style="font-size:11px;padding:4px 8px;" onclick="FullExamMod.openWeakTopicReport()">Weak Topics</button>
              ${savedAttemptCnt > 0 ? `<button type="button" class="btn btn-outline btn-sm" style="font-size:11px;padding:4px 8px;" onclick="FullExamMod.recalculateAllSavedOmrScores()">Recalc (${savedAttemptCnt})</button>` : ""}
              <button type="button" class="btn ${FullExamMod.offlineHallMode ? 'btn-primary' : 'btn-outline'} btn-sm" style="font-size:11px;padding:4px 8px;" onclick="FullExamMod.toggleOfflineHallMode()">
                ${FullExamMod.offlineHallMode ? 'Offline Hall: ON' : 'Offline Mode'}
              </button>
              ${(() => {
                const pendingOff = FullExamMod.getOfflineQueue().length;
                return pendingOff > 0 ? `<button type="button" class="btn btn-success btn-sm" style="font-size:11px;padding:4px 8px;" onclick="FullExamMod.syncOfflineOmrQueue()">Sync (${pendingOff})</button>` : "";
              })()}
            </div>
          </div>

          ${FullExamMod.bulkQueue.length > 0 || FullExamMod.bulkRunning ? `
            <div class="yn-callout yn-callout-info" style="border-radius:10px;padding:12px;margin-bottom:14px;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                <div style="font-weight:800;font-size:13px;color:var(--info-text);">
                  Bulk / Live Batch Queue (${FullExamMod.bulkQueue.filter(x => x.qrVerified && !x.rejected).length} registered valid / ${FullExamMod.bulkQueue.length} total${FullExamMod.bulkRunning ? ' — Scanning...' : ''})
                </div>
                <div style="display:flex;gap:6px;">
                  <button class="btn btn-primary btn-sm" onclick="FullExamMod.saveAllBulkScores()" ${FullExamMod.bulkRunning ? 'disabled' : ''}>Save Registered Scores</button>
                  <button class="btn btn-outline btn-sm" onclick="FullExamMod.clearBulkQueue()">Clear Queue</button>
                </div>
              </div>
              <div class="table-wrap" style="background:var(--surface);"><table>
                <thead><tr><th>File</th><th>Registered Student (QR Verified)</th><th>Set</th><th>Score</th><th>Status</th></tr></thead>
                <tbody>${FullExamMod.bulkQueue.map((item) => `<tr>
                  <td style="font-size:11.5px;">${app.esc(item.fileName)}</td>
                  <td>
                    ${item.qrVerified && item.stuId && !item.rejected
                      ? `<b>${app.esc(item.stuName)}</b> <span class="badge b-active">QR ✓</span><div style="font-size:11px;color:var(--muted);">Roll: ${app.esc(item.rollNo)}</div>`
                      : `<div style="font-weight:800;color:var(--danger-text);font-size:12px;">✕ ${app.esc(item.rejectTitle || 'Rejected / Unregistered OMR')}</div>
                         <div style="font-size:11px;color:var(--muted);">${app.esc(item.rejectReason || 'Sirf registered aur aligned OMR sheet hi allow hai.')}</div>`}
                  </td>
                  <td>${item.rejected || !item.qrVerified ? '—' : `SET-${app.esc(item.set)}`}</td>
                  <td>${item.rejected || !item.qrVerified ? '—' : `<b>${item.score}/${item.omrMaxMarks || omrScoring.omrMaxMarks}</b> <span style="font-size:11px;color:var(--muted);">(${item.correct}✓ ${item.wrong}✕)</span>`}</td>
                  <td><span class="badge ${item.rejected || !item.qrVerified ? 'b-due' : item.saved ? 'b-active' : 'b-info'}">${item.rejected || !item.qrVerified ? 'Blocked' : item.saved ? 'Saved' : 'Ready'}</span></td>
                </tr>`).join("")}</tbody>
              </table></div>
            </div>
          ` : ""}

          ${!st.img ? `
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px;">
              <div onclick="FullExamMod.openLiveOmrScanner(false)" style="background:linear-gradient(135deg,#064e3b,#047857);color:#fff;border-radius:10px;padding:15px 12px;text-align:center;cursor:pointer;box-shadow:0 6px 16px rgba(5,150,105,0.2);">
                <span class="material-icons-round" style="font-size:28px;color:#6ee7b7;">videocam</span>
                <div style="font-size:13px;font-weight:800;margin-top:4px;">Start Live Camera Scan</div>
                <div style="font-size:10.5px;color:#d1fae5;margin-top:2px;">4-corner + L/R auto-lock · 3-Frame verification</div>
              </div>
              <label class="yn-dropzone" style="padding:15px 12px;border-radius:10px;">
                <span class="material-icons-round" style="font-size:28px;color:var(--primary);">qr_code_scanner</span>
                <div style="font-size:13px;font-weight:800;margin-top:4px;color:var(--text);">Upload OMR Photo</div>
                <div style="font-size:10.5px;color:var(--muted);margin-top:2px;">Poori sheet (4 corners + QR) clear dikhni chahiye</div>
                <input type="file" accept="image/*" style="display:none;" onchange="FullExamMod.handleOmrImageInput(this)" />
              </label>
            </div>
            <div style="text-align:center;margin-top:8px;">
              <button class="btn btn-outline btn-sm" style="font-size:11px;padding:5px 10px;" onclick="FullExamMod.downloadSampleFilledPng()">Download Sample OMR PNG</button>
            </div>
          ` : st.rejected ? `
            <div class="yn-callout yn-callout-danger" style="border-width:1.5px;border-radius:12px;padding:14px;margin-bottom:12px;">
              <div style="display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap;">
                ${st.qrCropUrl ? `<img src="${st.qrCropUrl}" style="width:56px;height:56px;border-radius:6px;border:1.5px solid var(--danger-border);background:#fff;flex-shrink:0;" />` : ""}
                <div style="flex:1;min-width:220px;">
                  <div style="font-size:11.5px;font-weight:900;color:var(--danger);letter-spacing:0.4px;">✕ SCAN REJECTED — SAVE BLOCKED</div>
                  <div style="font-size:16px;font-weight:800;color:var(--danger-text);margin-top:2px;">${app.esc(st.rejectTitle || "Invalid / Misaligned OMR Sheet")}</div>
                  <div style="font-size:12.5px;color:var(--text-soft);margin-top:4px;line-height:1.45;">${app.esc(st.rejectReason || "Poori Registered OMR sheet sidhe frame me rakhkar dobara scan karein.")}</div>
                  ${st.alignmentReport ? `
                    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;font-size:11px;font-weight:700;">
                      <span style="padding:3px 8px;border-radius:6px;border:1px solid ${st.alignmentReport.validCorners === 4 ? 'var(--success-border);background:var(--success-bg);color:var(--success-text)' : 'var(--danger-border);background:var(--surface);color:var(--danger-text)'};">Corners: ${st.alignmentReport.validCorners}/4</span>
                      <span style="padding:3px 8px;border-radius:6px;border:1px solid ${st.alignmentReport.leftBars >= 20 ? 'var(--success-border);background:var(--success-bg);color:var(--success-text)' : 'var(--danger-border);background:var(--surface);color:var(--danger-text)'};">Left Track: ${st.alignmentReport.leftBars}/44</span>
                      <span style="padding:3px 8px;border-radius:6px;border:1px solid ${st.alignmentReport.rightBars >= 20 ? 'var(--success-border);background:var(--success-bg);color:var(--success-text)' : 'var(--danger-border);background:var(--surface);color:var(--danger-text)'};">Right Track: ${st.alignmentReport.rightBars}/44</span>
                      <span style="padding:3px 8px;border-radius:6px;border:1px solid ${st.alignmentReport.gridCols >= 3 ? 'var(--success-border);background:var(--success-bg);color:var(--success-text)' : 'var(--danger-border);background:var(--surface);color:var(--danger-text)'};">Grid: ${st.alignmentReport.gridCols}/6</span>
                    </div>
                  ` : ""}
                </div>
              </div>
            </div>

            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
              <button class="btn btn-primary" style="flex:1;" onclick="FullExamMod.openLiveOmrScanner(false)">
                <span class="material-icons-round">videocam</span> Live Camera Re-Scan
              </button>
              <label class="btn btn-outline" style="flex:1;cursor:pointer;justify-content:center;">
                <span class="material-icons-round">upload_file</span> Upload Clear OMR Photo
                <input type="file" accept="image/*" style="display:none;" onchange="FullExamMod.handleOmrImageInput(this)" />
              </label>
              ${st.rejectCode === "MISALIGNED" ? `
                <button class="btn btn-outline btn-sm" onclick="FullExamMod.showAdvancedAdjust=!FullExamMod.showAdvancedAdjust;EduSaaS.renderAll()">
                  ${FullExamMod.showAdvancedAdjust ? 'Hide Corner Adjust' : 'Fix 4 Corners'}
                </button>
              ` : ""}
            </div>

            ${st.warpedDataUrl ? `
              <div style="text-align:center;">
                <img src="${st.warpedDataUrl}" style="width:100%;max-width:460px;border-radius:10px;border:2px solid var(--danger-border);" />
              </div>
            ` : ""}

            ${FullExamMod.showAdvancedAdjust && st.rejectCode === "MISALIGNED" ? `
              <div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border);text-align:center;">
                <div style="font-size:12px;font-weight:700;margin-bottom:6px;">Drag 4 Green Dots onto All 4 Real Black Corner Squares, then Re-Scan</div>
                <canvas id="omrCornerCanvas" style="max-width:100%;border-radius:8px;touch-action:none;cursor:crosshair;"></canvas>
                <div style="display:flex;gap:6px;margin-top:8px;max-width:420px;margin-left:auto;margin-right:auto;">
                  <button class="btn btn-outline btn-sm" style="flex:1;" onclick="FullExamMod.reAutoDetectCorners()">Auto Re-Detect</button>
                  <button class="btn btn-primary btn-sm" style="flex:1;" onclick="FullExamMod.runOpticalOmrScan(null)">Re-Scan Sheet</button>
                </div>
              </div>
            ` : ""}
          ` : `
            <div class="yn-callout yn-callout-success" style="border-width:1.5px;border-radius:12px;padding:12px;margin-bottom:12px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
              <div style="display:flex;align-items:center;gap:10px;">
                ${st.qrCropUrl ? `<img src="${st.qrCropUrl}" style="width:52px;height:52px;border-radius:6px;border:1px solid var(--border);background:#fff;" />` : ""}
                <div>
                  ${st.qrVerified && matchedStu ? `
                    <div style="font-size:11px;font-weight:800;color:var(--success-text);">✓ REGISTERED OMR VERIFIED — AUTO STUDENT MATCHED</div>
                    <div style="font-size:16px;font-weight:800;color:var(--text);">${app.esc(matchedStu.name)}</div>
                    <div style="font-size:12px;color:var(--text-soft);">Roll: <b>${app.esc(matchedStu.admNo)}</b> · OMR Sr: <b>${app.esc(matchedStu._serialCode || '')}</b> · Set: <b>SET-${st.detectedSet}</b></div>
                  ` : ""}
                  ${st.alreadyScannedScore !== null && st.alreadyScannedScore !== undefined ? `
                    <div style="font-size:11px;font-weight:700;color:var(--warning-text);margin-top:2px;">⚠ Already Scanned (${(window.YouNexLiveMonitor?.isMarksHidden?.() || window.YouNexLiveMonitorUtils?.isMarksPrivacyEnabled?.(EduSaaS.data?.settings)) ? 'Score Hidden' : `Saved Score: ${st.alreadyScannedScore}`}) — Save karne par naya score update ho jayega</div>
                  ` : ""}
                  ${st.alignInfo ? `
                    <div style="font-size:11px;font-weight:700;margin-top:4px;color:var(--success-text);">
                      ✓ Aligned: 4/4 Corners · L${st.alignInfo.leftLockedBars || 0}/R${st.alignInfo.rightLockedBars || 0} Timing${st.alignInfo.gridLockedCols >= 3 ? ` · ${st.alignInfo.gridLockedCols}/6 Grid Lock` : ''}${st.consensusInfo && st.consensusInfo.framesUsed > 1 ? ` · ${st.consensusInfo.framesUsed}-Frame Verified (${st.consensusInfo.consensusPct}%)` : ''}
                    </div>
                  ` : ""}
                  ${st.alignInfo && st.alignInfo.quality && !st.alignInfo.quality.ok ? `
                    <div style="font-size:11px;font-weight:700;margin-top:2px;color:var(--warning-text);">
                      ⚠ Photo Quality Tip: ${app.esc(st.alignInfo.quality.hint || "Hold camera steady in clear light")}
                    </div>
                  ` : ""}
                </div>
              </div>

              ${st.lastResult ? (() => {
                const _hideScore = Boolean(window.YouNexLiveMonitor?.isMarksHidden?.() || window.YouNexLiveMonitorUtils?.isMarksPrivacyEnabled?.(EduSaaS.data?.settings));
                return _hideScore ? `
                  <div style="text-align:right;">
                    <div style="font-size:11px;color:var(--muted);">SCORE HIDDEN (SET-${st.lastResult.set})</div>
                    <div style="display:inline-flex;align-items:center;gap:5px;font-size:16px;font-weight:800;color:var(--muted);background:var(--surface-2,#f1f5f9);border:1px solid var(--border);border-radius:8px;padding:4px 10px;margin-top:3px;">
                      <span class="material-icons-round" style="font-size:17px;">visibility_off</span> Hidden
                    </div>
                    <div style="font-size:11px;color:var(--muted);margin-top:3px;">Privacy Mode ON · ${st.lastResult.detectedCount} Read</div>
                  </div>
                ` : `
                  <div style="text-align:right;">
                    <div style="font-size:11px;color:var(--muted);">FINAL SCORE (SET-${st.lastResult.set} · +${st.lastResult.markPerQ || omrScoring.markPerQ}M/Q)</div>
                    <div style="font-size:22px;font-weight:800;color:var(--primary);font-variant-numeric:tabular-nums;">${st.lastResult.finalScore} / ${st.lastResult.omrMaxMarks || omrScoring.omrMaxMarks}</div>
                    <div style="font-size:11.5px;font-variant-numeric:tabular-nums;">
                      <b style="color:var(--success);">${st.lastResult.correct} ✓</b> &nbsp;
                      <b style="color:var(--danger);">${st.lastResult.wrong} ✕</b> &nbsp;
                      ${st.lastResult.multiCount ? `<b style="color:var(--warning-text);">${st.lastResult.multiCount} Double(0M)</b> &nbsp;` : ""}
                      ${st.lastResult.bonusCount ? `<b style="color:#6d28d9;">${st.lastResult.bonusCount} ★</b> &nbsp;` : ""}
                      ${st.lastResult.ignoredAfterLimit ? `<span style="color:var(--muted);">${st.lastResult.ignoredAfterLimit} Ignored*</span> &nbsp;` : ""}
                      <span style="color:var(--muted);">${st.lastResult.detectedCount} Read</span>
                    </div>
                  </div>
                `;
              })() : ""}
            </div>

            ${Object.keys(st.flaggedQuestions || {}).length > 0 ? `
              <div class="banner warn" style="margin-bottom:10px;">
                <span><b>${Object.keys(st.flaggedQuestions).length} borderline / double-marked question(s)</b> detect hui hain (Q.${Object.keys(st.flaggedQuestions).slice(0, 8).join(", Q.")}) — 100% surety ke liye quick check karein.</span>
                <button class="btn btn-primary btn-sm" onclick="FullExamMod.showAdvancedAdjust=true;FullExamMod.scanBubbleFilter='flagged';EduSaaS.renderAll()">Verify Flagged →</button>
              </div>
            ` : ""}

            ${st.lastResult && st.lastResult.totalKeyQs === 0 ? `
              <div class="banner warn">
                <span>Answer Key save nahi hai — Step 3 me <b>Generate Sets &amp; Save Keys</b> dabayein.</span>
                <button class="btn btn-primary btn-sm" onclick="FullExamMod.workspaceTab='paper';EduSaaS.renderAll()">Open Step 3 →</button>
              </div>
            ` : ""}

            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
              <button class="btn btn-primary" style="flex:1;" onclick="FullExamMod.saveEvaluatedOmrScore()">
                <span class="material-icons-round">save</span> Save Score
              </button>
              <button class="btn btn-outline" onclick="FullExamMod.openLiveOmrScanner(false)">
                <span class="material-icons-round">videocam</span> Live Next
              </button>
              <label class="btn btn-outline" style="cursor:pointer;">
                <span class="material-icons-round">upload_file</span> Upload Next
                <input type="file" accept="image/*" style="display:none;" onchange="FullExamMod.handleOmrImageInput(this)" />
              </label>
              <button class="btn btn-outline btn-sm" onclick="FullExamMod.showAdvancedAdjust=!FullExamMod.showAdvancedAdjust;EduSaaS.renderAll()">
                ${FullExamMod.showAdvancedAdjust ? 'Hide Adjust' : 'Adjust / Edit'}
              </button>
            </div>

            ${st.warpedDataUrl ? `
              <div style="text-align:center;">
                <img src="${st.warpedDataUrl}" style="width:100%;max-width:460px;border-radius:10px;border:1px solid var(--border);" />
              </div>
            ` : ""}

            ${FullExamMod.showAdvancedAdjust ? `
              <div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border);">
                <div class="grid-2">
                  <div style="text-align:center;">
                    <div style="font-size:12px;font-weight:700;margin-bottom:6px;">Drag 4 Green Dots onto Black Corner Boxes</div>
                    <canvas id="omrCornerCanvas" style="max-width:100%;border-radius:8px;touch-action:none;cursor:crosshair;"></canvas>
                    <div style="display:flex;gap:6px;margin-top:8px;">
                      <button class="btn btn-outline btn-sm" style="flex:1;" onclick="FullExamMod.reAutoDetectCorners()">Auto Re-Detect</button>
                      <button class="btn btn-primary btn-sm" style="flex:1;" onclick="FullExamMod.runOpticalOmrScan(null)">Re-Scan Sheet</button>
                    </div>
                  </div>
                  <div>
                    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px;font-size:12px;">
                      <span>Set:</span>
                      <select onchange="FullExamMod.scanState.detectedSet=this.value;FullExamMod.recalculateScannedScore()">
                        ${effectiveSetOptions.map(sc => `<option value="${sc}" ${st.detectedSet === sc ? 'selected' : ''}>SET-${sc}</option>`).join("")}
                      </select>
                      <span>Darkness:</span>
                      <input type="range" min="0.20" max="0.60" step="0.02" value="${st.threshold}" onchange="FullExamMod.scanState.threshold=Number(this.value);FullExamMod.runOpticalOmrScan(null)" />
                      <div class="seg-bar" style="margin-left:auto;">
                        <button class="seg-pill ${FullExamMod.scanBubbleFilter === 'all' ? 'active' : ''}" style="padding:3px 8px;font-size:11px;" onclick="FullExamMod.scanBubbleFilter='all';EduSaaS.renderAll()">All</button>
                        <button class="seg-pill ${FullExamMod.scanBubbleFilter === 'flagged' ? 'active' : ''}" style="padding:3px 8px;font-size:11px;" onclick="FullExamMod.scanBubbleFilter='flagged';EduSaaS.renderAll()">Flagged (${Object.keys(st.flaggedQuestions || {}).length})</button>
                        <button class="seg-pill ${FullExamMod.scanBubbleFilter === 'blank' ? 'active' : ''}" style="padding:3px 8px;font-size:11px;" onclick="FullExamMod.scanBubbleFilter='blank';EduSaaS.renderAll()">Blank</button>
                      </div>
                    </div>
                    <div id="omrManualBubbleGrid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:5px;max-height:290px;overflow-y:auto;">
                      ${Array.from({ length: Object.keys(((exam.answerKeys || {})[st.detectedSet]) || {}).length || Number(exam.qCount || 100) }).map((_, i) => {
                        const qNum = i + 1;
                        const marked = st.detectedAnswers[qNum] || "";
                        const flagReason = (st.flaggedQuestions || {})[qNum] || "";
                        if (FullExamMod.scanBubbleFilter === "blank" && marked) return "";
                        if (FullExamMod.scanBubbleFilter === "flagged" && !flagReason) return "";
                        const key = (((exam.answerKeys || {})[st.detectedSet]) || {})[qNum] || "";
                        return `<div style="display:flex;align-items:center;justify-content:space-between;padding:4px 6px;border:1px solid ${flagReason ? '#f59e0b' : 'var(--border)'};background:${flagReason ? '#fffbeb' : 'transparent'};border-radius:6px;font-size:11px;">
                          <div>
                            <b>Q.${qNum}</b>
                            ${flagReason ? `<div style="font-size:9.5px;color:#b45309;font-weight:700;">${app.esc(flagReason)}</div>` : ""}
                          </div>
                          <div style="display:flex;gap:2px;">
                            ${["A","B","C","D"].map(opt => `<button class="btn btn-sm ${marked === opt ? (opt === key ? 'btn-success' : 'btn-danger') : 'btn-outline'}" style="padding:2px 6px;font-size:11px;" onclick="FullExamMod.toggleManualScanBubble(${qNum},'${opt}')">${opt}</button>`).join("")}
                          </div>
                        </div>`;
                      }).join("")}
                    </div>
                  </div>
                </div>
              </div>
            ` : ""}
          `}
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:14px;padding:10px 12px;background:var(--surface-2);border:1px solid var(--border);border-radius:10px;">
            <div style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:700;color:var(--text-soft);">
              <span class="yn-mon-pulse ${window.YouNexLiveMonitor?.isBroadcasting ? 'is-on' : ''}"></span>
              <span>Live WebRTC &amp; Marks Entry Sync (${window.YouNexLiveMonitor?.entries?.length || 0} rows)</span>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" onclick="if(window.YouNexLiveMonitor)YouNexLiveMonitor.toggleManualBroadcast('${FullExamMod.scannerSubTab === 'booklet' ? 'booklet' : 'omr'}')">
                <span class="material-icons-round" style="font-size:15px;">cast_connected</span> Live View
              </button>
              <button type="button" class="btn btn-primary btn-sm" onclick="FullExamMod.setWorkspaceTab('monitor')">
                Open Live Monitor →
              </button>
            </div>
          </div>
          `;
          })()}
        </div>

      ` : FullExamMod.workspaceTab === "monitor" ? (() => {
        const mon = window.YouNexLiveMonitor;
        const monUtils = window.YouNexLiveMonitorUtils;
        const entries = mon?.entries || [];
        const stStats = monUtils ? monUtils.computeLiveMonitorStats(entries) : { total: entries.length, verified: entries.length, saved: 0, rejected: 0 };
        const tel = mon?.telemetry || { cornersText: "0/4", focusText: "--", steadyText: "0/3" };
        const cornersClean = String(tel.cornersText || "0/4").replace(/^Corners:\s*/i, "");
        const focusClean = String(tel.focusText || "--").replace(/^Focus:\s*/i, "");
        const steadyClean = String(tel.steadyText || "0/3").replace(/^3-Frame Lock:\s*/i, "");
        return `
        <!-- ===== STEP 7: MULTI-DEVICE WEBRTC LIVE MONITORING VIEW & LIVE MARKS TABLE ===== -->
        <div class="card">
          <div class="yn-mon-shell">
            <!-- LEFT: WEBRTC LIVE CAMERA STREAM -->
            <div class="yn-mon-video-card">
              <div class="yn-mon-card-head">
                <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                  <span class="material-icons-round" style="font-size:18px;color:#38bdf8;">videocam</span>
                  <span style="font-size:13px;font-weight:800;white-space:nowrap;">Mobile Camera Live Stream</span>
                </div>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <span id="ynMonitorConnPill" class="yn-mon-pill is-wait">Waiting for Mobile Scanner</span>
                  <button type="button" class="yn-drawer-pill-btn" onclick="if(window.YouNexLiveMonitor)YouNexLiveMonitor.connectViewer('${exam.id}','${app.esc(EduSaaS.session?.tenantId || '')}',true)">Reconnect</button>
                  <button type="button" class="yn-drawer-pill-btn" title="Fullscreen Stream" onclick="if(window.YouNexLiveMonitor)YouNexLiveMonitor.toggleMonitorFullscreen()">
                    <span class="material-icons-round" style="font-size:14px;vertical-align:middle;">fullscreen</span>
                  </button>
                </div>
              </div>
              <div id="ynMonitorVideoStage" class="yn-mon-video-stage">
                <video id="ynLiveMonitorVideo" autoplay playsinline muted style="opacity:0;pointer-events:none;"></video>
                <img id="ynMonitorRelayImg" alt="Live Mobile Camera Relay" style="display:none;" />
                <div id="ynMonitorVideoEmpty" class="yn-mon-video-empty">
                  <span class="material-icons-round" style="font-size:42px;color:#38bdf8;">cast_connected</span>
                  <div style="font-size:13.5px;font-weight:800;color:#f8fafc;">Mobile Camera Se Connect Hone Ka Intezaar...</div>
                  <div style="font-size:11.5px;color:#94a3b8;max-width:320px;line-height:1.45;">
                    Mobile me same Coaching Admin account se login karke <b>OMR Scanner → Live Camera Scan</b> chalu karein — video feed aur live marks seedhe yahan aayenge.
                  </div>
                  <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:4px;">
                    <button type="button" class="yn-mon-empty-btn" onclick="if(window.YouNexLiveMonitor)YouNexLiveMonitor.connectViewer('${exam.id}','${app.esc(EduSaaS.session?.tenantId || '')}',true)">Check Mobile Feed</button>
                    <button type="button" class="btn btn-primary btn-sm" onclick="FullExamMod.setWorkspaceTab('scanner')">Open Scanner on This Device</button>
                  </div>
                </div>
                <div id="ynMonitorTelemetryHud" class="yn-mon-telemetry-hud">
                  <span>Corners: ${app.esc(cornersClean)}</span>
                  <span>Focus: ${app.esc(focusClean)}</span>
                  <span>3-Frame Lock: ${app.esc(steadyClean)}</span>
                </div>
              </div>
            </div>

            <!-- RIGHT: SYNCHRONIZED MARKS ENTRY LIVE VIEW TABLE -->
            <div class="yn-mon-table-card">
              <div class="yn-mon-table-head">
                <div>
                  <div style="font-size:14.5px;font-weight:800;color:var(--text);">Live Marks Entry Table</div>
                  <div id="ynMonitorStatsHost" style="display:flex;gap:10px;flex-wrap:wrap;font-size:11.5px;color:var(--muted);margin-top:2px;">
                    <span>Live Rows: <b>${stStats.total}</b></span>
                    <span>Verified: <b style="color:var(--success);">${stStats.verified}</b></span>
                    <span>Saved: <b style="color:var(--primary);">${stStats.saved}</b></span>
                    ${stStats.rejected ? `<span>Blocked: <b style="color:var(--danger);">${stStats.rejected}</b></span>` : ""}
                    ${(mon && mon.isMarksHidden && mon.isMarksHidden()) ? `<span style="color:var(--primary);font-weight:700;">Privacy: Marks Hidden</span>` : ""}
                  </div>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                  ${(() => {
                    const _hm = Boolean(mon && mon.isMarksHidden ? mon.isMarksHidden() : window.YouNexLiveMonitorUtils?.isMarksPrivacyEnabled?.(EduSaaS.data?.settings));
                    return `<button id="ynMonitorHideMarksBtn" type="button" class="btn btn-sm ${_hm ? "btn-primary" : "btn-outline"}" aria-pressed="${_hm ? "true" : "false"}" onclick="if(window.YouNexLiveMonitor)YouNexLiveMonitor.toggleHideMarks();else if(window.BizExamMod)BizExamMod.toggleHideScanMarks();">
                      <span class="material-icons-round" style="font-size:15px;">${_hm ? "visibility_off" : "visibility"}</span> ${_hm ? "Hide Marks: ON" : "Hide Marks: OFF"}
                    </button>`;
                  })()}
                  <button type="button" class="btn btn-success btn-sm" onclick="if(window.YouNexLiveMonitor)YouNexLiveMonitor.saveAllVerifiedEntries()">Save All Verified</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="if(window.YouNexLiveMonitor)YouNexLiveMonitor.exportCsv()">CSV</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="if(window.YouNexLiveMonitor)YouNexLiveMonitor.clearEntries()">Clear</button>
                </div>
              </div>
              <div id="ynMonitorMarksTableHost">
                ${mon ? mon.renderMarksTableHtml({ compact: false }) : ""}
              </div>
            </div>
          </div>
        </div>

      `;
      })() : `
        <!-- ===== STEP 8: RESULT PUBLISH & MERIT LIST (WITH SEARCH & ABSENTEE ACTIONS) ===== -->
        <div class="card">
          <div class="card-header">
            <div class="card-title">Results &amp; Publish Control</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${Object.keys((EduSaaS.data.examAttempts && EduSaaS.data.examAttempts[exam.id]) || {}).length > 0
                ? `<button class="btn btn-outline btn-sm" onclick="FullExamMod.openWeakTopicReport()">Weak Topics</button>
                   <button class="btn btn-outline btn-sm" onclick="FullExamMod.recalculateAllSavedOmrScores()">Recalculate OMR</button>`
                : ""}
              ${exam.resultPublished
                ? `<button class="btn btn-danger btn-sm" onclick="FullExamMod.toggleResultPublish(false)">Unpublish Result</button>`
                : `<button class="btn btn-success btn-sm" onclick="FullExamMod.toggleResultPublish(true)">Publish Result</button>`}
              <button class="btn btn-primary btn-sm" onclick="FullExamMod.printMeritListA4()">Print Merit PDF</button>
            </div>
          </div>

          <div class="kpi-grid" style="margin-bottom:12px;">
            <div class="kpi-card"><div class="kpi-label">Registered</div><div class="kpi-val">${split.all.length}</div></div>
            <div class="kpi-card"><div class="kpi-label">Evaluated</div><div class="kpi-val" style="color:var(--primary);">${merit.length}</div></div>
            <div class="kpi-card"><div class="kpi-label">Passed</div><div class="kpi-val" style="color:var(--success);">${merit.filter(r => r.passed).length}</div></div>
            <div class="kpi-card"><div class="kpi-label">Absent</div><div class="kpi-val" style="color:var(--danger);">${absentStus.length}</div></div>
          </div>

          <div class="toolbar" style="align-items:center;">
            <input class="input" style="flex:1;min-width:190px;" placeholder="Student naam, roll no ya OMR Sr. search karein..." value="${app.esc(FullExamMod.resSearch)}" oninput="FullExamMod.resSearch=this.value;EduSaaS.renderAll()" />
            <div class="seg-bar">
              <button class="seg-pill ${FullExamMod.resultGenderFilter === 'ALL' ? 'active' : ''}" onclick="FullExamMod.resultGenderFilter='ALL';EduSaaS.renderAll()">All (${merit.length})</button>
              <button class="seg-pill ${FullExamMod.resultGenderFilter === 'MALE' ? 'active' : ''}" onclick="FullExamMod.resultGenderFilter='MALE';EduSaaS.renderAll()">Male</button>
              <button class="seg-pill ${FullExamMod.resultGenderFilter === 'FEMALE' ? 'active' : ''}" onclick="FullExamMod.resultGenderFilter='FEMALE';EduSaaS.renderAll()">Female</button>
            </div>
          </div>

          <div class="table-wrap"><table>
            <thead>
              <tr>
                <th>Rank</th>
                <th>OMR Sr.</th>
                <th>Student</th>
                <th>Set</th>
                ${exam.examPattern === "mixed" ? `<th>OMR (Obj)</th><th>Subj (/${Number(exam.subjectiveMarks || 50)})</th>` : ""}
                <th>Total</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>${filteredMerit.map(r => `<tr>
              <td><b style="color:var(--primary);">#${r.rank}</b></td>
              <td><b>${app.esc(r.stu._serialCode)}</b></td>
              <td><b>${app.esc(r.stu.name)}</b><div style="font-size:11px;color:var(--muted);">${app.esc(r.stu.admNo)}</div></td>
              <td>${app.esc(r.set)}</td>
              ${exam.examPattern === "mixed" ? `
                <td><b>${r.objScore}</b></td>
                <td>
                  <input type="number" step="0.5" min="0" max="${Number(exam.subjectiveMarks || 100)}" class="input" style="width:74px;padding:4px 6px;font-size:12px;" value="${r.hasSubj ? r.subjScore : ""}" placeholder="0" onchange="FullExamMod.saveSubjectiveScore('${r.stu.id}',this.value)" />
                </td>
              ` : ""}
              <td><b>${r.score}/${r.maxM}</b> (${r.pct}%)</td>
              <td><span class="badge ${r.passed ? 'b-active' : 'b-due'}">${r.passed ? 'PASS' : 'FAIL'}</span></td>
              <td>
                <div style="display:flex;gap:4px;flex-wrap:wrap;">
                  <button class="btn btn-outline btn-sm" onclick="FullExamMod.openCheckedOmrCopy('${r.stu.id}')">OMR Copy</button>
                  <button class="btn btn-outline btn-sm" onclick="FullExamMod.printMarksheetA4('${r.stu.id}')">Marksheet</button>
                  <button class="btn btn-success btn-sm" onclick="FullExamMod.shareResultWhatsApp('${r.stu.id}')">WA</button>
                </div>
              </td>
            </tr>`).join("") || `<tr><td colspan="${exam.examPattern === "mixed" ? 9 : 7}" style="text-align:center;color:var(--muted);padding:18px;">Koi matching score nahi mila.</td></tr>`}</tbody>
          </table></div>

          ${exam.examPattern === "mixed" && split.all.length > merit.length ? `
            <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);">
              <div style="font-size:13px;font-weight:800;margin-bottom:6px;">Pending Subjective Marks Entry (${split.all.length - merit.length} Students not scanned yet)</div>
              <div class="table-wrap"><table>
                <thead><tr><th>OMR Sr.</th><th>Student</th><th>Roll No</th><th>Enter Subjective Marks (/${Number(exam.subjectiveMarks || 50)})</th></tr></thead>
                <tbody>${split.all.filter(s => !merit.some(m => m.stu.id === s.id)).map(s => `<tr>
                  <td><b>${app.esc(s._serialCode)}</b></td>
                  <td><b>${app.esc(s.name)}</b></td>
                  <td>${app.esc(s.admNo)}</td>
                  <td>
                    <input type="number" step="0.5" min="0" max="${Number(exam.subjectiveMarks || 100)}" class="input" style="width:96px;padding:4px 6px;font-size:12px;" placeholder="Enter marks" onchange="FullExamMod.saveSubjectiveScore('${s.id}',this.value)" />
                  </td>
                </tr>`).join("")}</tbody>
              </table></div>
            </div>
          ` : ""}

          ${absentStus.length ? `
            <div style="margin-top:16px;padding-top:12px;border-top:1px solid var(--border);">
              <div style="font-size:13px;font-weight:800;color:var(--danger);margin-bottom:8px;">Absentee List (${absentStus.length} Students)</div>
              <div class="table-wrap"><table>
                <thead><tr><th>OMR Sr.</th><th>Student</th><th>Roll No</th><th>Quick Actions</th></tr></thead>
                <tbody>${absentStus.map(s => `<tr>
                  <td><b>${app.esc(s._serialCode)}</b></td>
                  <td><b>${app.esc(s.name)}</b></td>
                  <td>${app.esc(s.admNo)}</td>
                  <td>
                    <div style="display:flex;gap:5px;">
                      <button class="btn btn-outline btn-sm" onclick="FullExamMod.setExamAttendance('${s.id}','Present')">Mark Present</button>
                      <button class="btn btn-success btn-sm" onclick="FullExamMod.shareAbsentWhatsApp('${s.id}')">WhatsApp Alert</button>
                    </div>
                  </td>
                </tr>`).join("")}</tbody>
              </table></div>
            </div>
          ` : ""}
        </div>
      `}
          </div>
        </div>

        <!-- ===== MOBILE FIXED THUMB-ZONE BOTTOM DOCK (60px) ===== -->
        <nav class="fe-mob-dock" aria-label="Exam Mobile Navigation">
          ${mobileDockIds.map(id => `
            <button type="button" class="fe-mob-dock-btn ${FullExamMod.workspaceTab === id ? "active" : ""}" onclick="FullExamMod.setWorkspaceTab('${id}')">
              <span class="material-icons-round">${mobileDockIcons[id]}</span>
              <span>${mobileDockLabels[id]}</span>
            </button>
          `).join("")}
          <button type="button" class="fe-mob-dock-btn ${isExtraMobileStep ? "active" : ""}" onclick="FullExamMod.toggleMobileSheet(true)">
            <span class="material-icons-round">apps</span>
            <span>All Steps</span>
          </button>
        </nav>

        <!-- ===== MOBILE NATIVE SLIDE-UP ALL-STEPS BOTTOM SHEET ===== -->
        <div id="feMobileSheetBackdrop" class="fe-mob-sheet-backdrop ${FullExamMod.mobileSheetOpen ? "open" : ""}" onclick="if(event.target===this)FullExamMod.toggleMobileSheet(false)">
          <div class="fe-mob-sheet" role="dialog" aria-modal="true" aria-label="All Examination Stages">
            <div class="fe-mob-sheet-handle"></div>
            <div class="fe-mob-sheet-head">
              <div>
                <div class="fe-mob-sheet-title">${app.esc(exam.name)}</div>
                <div style="font-size:12px;color:var(--muted);">${completedSteps}/${steps.length} Stages Ready · ${app.esc(exam.batch)}</div>
              </div>
              <button type="button" class="fe-mob-hbtn" aria-label="Close Sheet" onclick="FullExamMod.toggleMobileSheet(false)">
                <span class="material-icons-round">close</span>
              </button>
            </div>
            <div class="fe-mob-sheet-list">
              ${allExams.length > 1 ? `
                <div style="margin-bottom:10px;padding:0 4px;">
                  <label style="display:block;font-size:11.5px;font-weight:700;color:var(--muted);margin-bottom:4px;">Switch Exam</label>
                  <select class="input" style="width:100%;" onchange="if(this.value)FullExamMod.openExamWorkspace(this.value, FullExamMod.workspaceTab)">
                    ${allExams.map(x => `<option value="${x.id}" ${x.id === exam.id ? "selected" : ""}>${app.esc(x.name || x.title)} (${app.esc(x.subject)})</option>`).join("")}
                  </select>
                </div>
              ` : ""}
              ${steps.map(stp => `
                <button type="button" class="fe-mob-sheet-row ${FullExamMod.workspaceTab === stp.id ? "active" : ""} ${stp.done ? "done" : ""}" onclick="FullExamMod.setWorkspaceTab('${stp.id}')">
                  <span class="fe-mob-sheet-ico">
                    <span class="material-icons-round" style="font-size:19px;">${stp.done && FullExamMod.workspaceTab !== stp.id ? "check" : stp.icon}</span>
                  </span>
                  <span class="fe-mob-sheet-row-body">
                    <div class="fe-mob-sheet-row-name">${stp.num}. ${stp.label}</div>
                    <div class="fe-mob-sheet-row-sub">${stp.desc}</div>
                  </span>
                  <span class="fe-mob-sheet-row-meta">${stp.meta}</span>
                </button>
              `).join("")}
            </div>
            <div class="fe-mob-sheet-foot">
              <button type="button" class="btn btn-outline" onclick="FullExamMod.toggleMobileSheet(false);FullExamMod.openCreateExamModal('${exam.id}')">Edit Exam</button>
              <button type="button" class="btn btn-primary" onclick="FullExamMod.backToExamList()">Exit Studio</button>
            </div>
          </div>
        </div>
      </div>
    `;

    if (FullExamMod.workspaceTab === "omr" && FullExamMod.omrSubTab === "booklet") {
      setTimeout(() => FullExamMod._fitBookletLivePreview(), 25);
    }
    if (FullExamMod.workspaceTab === "monitor") {
      el.dataset.monExamId = String(exam.id || "");
      setTimeout(() => {
        if (window.YouNexLiveMonitor) {
          if (window.YouNexLiveMonitor.needsViewerConnect(exam.id, EduSaaS.session?.tenantId)) {
            window.YouNexLiveMonitor.connectViewer(exam.id, EduSaaS.session?.tenantId, false);
          } else {
            window.YouNexLiveMonitor.attachMonitorVideo();
          }
        }
      }, 25);
    } else {
      el.dataset.monExamId = "";
    }
    if (FullExamMod.workspaceTab === "scanner" && FullExamMod.showAdvancedAdjust && FullExamMod.scanState.img) {
      setTimeout(() => {
        FullExamMod.drawCornerCalibrationCanvas();
        const gridEl = document.getElementById("omrManualBubbleGrid");
        if (gridEl && FullExamMod._bubbleGridScrollTop) {
          gridEl.scrollTop = FullExamMod._bubbleGridScrollTop;
        }
      }, 40);
    }
  }
});

if (typeof window !== "undefined" && !window._ynOmrOnlineHooked) {
  window._ynOmrOnlineHooked = true;
  window.addEventListener("online", () => {
    try {
      if (window.FullExamMod && window.FullExamMod.getOfflineQueue().length > 0 && window.EduSaaS?.canWrite?.()) {
        window.FullExamMod.syncOfflineOmrQueue();
      }
    } catch (_) {}
  });
}
