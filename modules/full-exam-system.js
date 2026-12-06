/* =========================================================================
   MODULE: FULL EXAM CONTROLLER + SET-WISE PAPER + MALE/FEMALE OMR + AUTO OMR SCANNER
   File: modules/full-exam-system.js
   ========================================================================= */
window.FullExamMod = {
  // Navigation State: view = "list" | "workspace"
  view: "list",
  workspaceTab: "omr", // omr | paper | evaluate | results
  activeExamId: "",
  activeSet: "A",
  resultGenderFilter: "ALL",

  // OMR Canvas Constants (Exact 1000 x 1414 A4 Ratio)
  SHEET_WIDTH: 1000,
  SHEET_HEIGHT: 1414,

  // Built-in Optical OMR Image Upload & Auto-Scanner State
  scanState: {
    img: null,
    fileName: "",
    corners: null,       // [{x,y}, {x,y}, {x,y}, {x,y}] -> TL, TR, BR, BL in image px
    draggingIdx: -1,
    threshold: 0.36,     // Darkness ratio threshold for filled bubble
    detectedSet: "A",
    detectedAnswers: {},
    selectedStuId: "",
    warpedDataUrl: "",
    lastResult: null,
    scanning: false,
    qrScanner: null
  },

  /* =========================================================================
     HELPERS: BATCH-ONLY SUBJECTS & ELIGIBLE MALE/FEMALE SEPARATE SERIAL LIST
     ========================================================================= */
  getAllExams() {
    const map = {};
    Object.values(EduSaaS.data.fullExams || {}).forEach(e => { map[e.id] = { ...e }; });
    Object.values(EduSaaS.data.mcqTests || {}).forEach(e => {
      if (!map[e.id]) map[e.id] = { ...e, examMode: e.examMode || "CBT" };
    });
    Object.values(EduSaaS.data.exams || {}).forEach(e => {
      if (!map[e.id]) map[e.id] = { ...e, examMode: e.examMode || "OFFLINE" };
    });
    return Object.values(map).sort((a, b) =>
      String(b.createdAt || b.date || "").localeCompare(String(a.createdAt || a.date || ""))
    );
  },

  getActiveExam() {
    if (!this.activeExamId) return null;
    return this.getAllExams().find(x => x.id === this.activeExamId) || null;
  },

  /* Fetch ONLY subjects belonging to the selected Batch */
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
        const linkedCourse = courses.find(c => c.name === batchObj.course || c.id === batchObj.courseId);
        if (linkedCourse) addSubs(linkedCourse.subjects);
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

  /* Filter Active Students for Selected Batch & Subject + Separate Male/Female Serials */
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
        if (targetSub && targetSub !== "all subjects" && !list.includes(targetSub)) {
          return false;
        }
      }
      return true;
    });

    active.sort((a, b) => String(a.admNo || a.name || "").localeCompare(String(b.admNo || b.name || "")));

    const male = [];
    const female = [];
    const setLetters = ["A", "B", "C", "D"];

    active.forEach(s => {
      const g = String(s.gender || "Male").trim().toLowerCase();
      const isFemale = g === "female" || g === "f" || g === "girl" || g === "महिला" || g === "लड़की";
      if (isFemale) female.push(s);
      else male.push(s);
    });

    const maleWithSerial = male.map((s, i) => ({
      ...s,
      _genderLabel: "Male",
      _serialNum: i + 1,
      _serialCode: `M-${String(i + 1).padStart(3, "0")}`,
      _autoSet: setLetters[i % 4]
    }));

    const femaleWithSerial = female.map((s, i) => ({
      ...s,
      _genderLabel: "Female",
      _serialNum: i + 1,
      _serialCode: `F-${String(i + 1).padStart(3, "0")}`,
      _autoSet: setLetters[i % 4]
    }));

    return {
      male: maleWithSerial,
      female: femaleWithSerial,
      all: [...maleWithSerial, ...femaleWithSerial]
    };
  },

  toggleStudentGender(stuId, newGender) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students/${stuId}/gender`).set(newGender)
      .then(() => EduSaaS.toast(`Gender updated to ${newGender} & Serial re-assigned`));
  },

  /* =========================================================================
     STAGE 1: CREATE EXAM MODAL (BATCH -> DYNAMIC SUBJECT FETCH)
     ========================================================================= */
  openCreateExamModal() {
    if (!EduSaaS.canWrite()) return;
    const batches = Object.values(EduSaaS.data.batches || {});
    const firstBatch = batches[0] ? batches[0].name : "";
    const initialSubs = this.getSubjectsForBatch(firstBatch);

    EduSaaS.modal("Create Examination", `
      <div class="form-grid">
        <div class="form-group full">
          <label>Examination Name *</label>
          <input class="input" id="feName" placeholder="e.g., Bihar Board Inter Monthly OMR Test 2026" />
        </div>

        <div class="form-group">
          <label>Select Batch *</label>
          <select id="feBatch" onchange="FullExamMod.onCreateBatchChange(this.value)">
            ${batches.length
              ? batches.map(b => `<option value="${EduSaaS.esc(b.name)}">${EduSaaS.esc(b.name)}</option>`).join("")
              : `<option value="">-- Pehle Batch Banayein --</option>`}
          </select>
        </div>

        <div class="form-group">
          <label>Select Subject (Batch Data Only) *</label>
          <select id="feSubject">
            ${initialSubs.length
              ? initialSubs.map(s => `<option value="${EduSaaS.esc(s)}">${EduSaaS.esc(s)}</option>`).join("")
              : `<option value="">Is Batch me Subject nahi mila</option>`}
          </select>
        </div>

        <div class="form-group">
          <label>Set Examination Date *</label>
          <input type="date" class="input" id="feDate" value="${EduSaaS.today()}" />
        </div>

        <div class="form-group">
          <label>Duration (Minutes) *</label>
          <input type="number" class="input" id="feDur" value="60" min="5" />
        </div>

        <div class="form-group">
          <label>Total Marks *</label>
          <input type="number" class="input" id="feTotal" value="100" min="1" />
        </div>

        <div class="form-group">
          <label>Passing Marks *</label>
          <input type="number" class="input" id="fePass" value="33" min="0" />
        </div>

        <div class="form-group">
          <label>Negative Marking (per wrong)</label>
          <input type="number" step="0.05" class="input" id="feNeg" value="0" min="0" />
        </div>

        <div class="form-group">
          <label>OMR Objective Questions</label>
          <select id="feQCount">
            <option value="100" selected>100 Questions (5 × 20 OMR)</option>
            <option value="50">50 Questions</option>
          </select>
        </div>

        <div class="form-group">
          <label>Exam Shift (पाली) & Code</label>
          <div style="display:flex;gap:6px;">
            <select id="feShift" style="flex:1;"><option value="FIRST">FIRST</option><option value="SECOND">SECOND</option></select>
            <input class="input" id="feSubCode" value="320" placeholder="Code" style="width:76px;" />
          </div>
        </div>

        <div class="form-group full">
          <label>Result Published Control</label>
          <select id="feAutoPub">
            <option value="false" selected>Manual Approval (Admin verify karke Publish karega)</option>
            <option value="true">Instant Auto-Publish (Check hote hi Student App par live)</option>
          </select>
        </div>
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="FullExamMod.saveNewExam()">Create Exam & Open Control Screen →</button>
      </div>
    `);
  },

  onCreateBatchChange(batchName) {
    const subSel = document.getElementById("feSubject");
    if (!subSel) return;
    const subs = this.getSubjectsForBatch(batchName);
    subSel.innerHTML = subs.length
      ? subs.map(s => `<option value="${EduSaaS.esc(s)}">${EduSaaS.esc(s)}</option>`).join("")
      : `<option value="">Is Batch me koi Subject set nahi hai</option>`;
  },

  saveNewExam() {
    const name = document.getElementById("feName").value.trim();
    const batch = document.getElementById("feBatch").value;
    const subject = document.getElementById("feSubject").value.trim();
    if (!name) return EduSaaS.toast("Examination Name likhein");
    if (!batch) return EduSaaS.toast("Pehle ek Batch select karein");
    if (!subject) return EduSaaS.toast("Selected Batch me koi Subject nahi hai — Courses/Batches me subject add karein");

    const id = "EXM_" + Date.now();
    const autoPub = document.getElementById("feAutoPub").value === "true";
    const totalMarks = Number(document.getElementById("feTotal").value || 100);
    const passMarks = Number(document.getElementById("fePass").value || 33);

    const payload = {
      id,
      name,
      title: name,
      boardTitle: "बिहार विद्यालय परीक्षा , समिति",
      batch,
      subject,
      subjectCode: document.getElementById("feSubCode").value.trim() || "320",
      shift: document.getElementById("feShift").value || "FIRST",
      date: document.getElementById("feDate").value || EduSaaS.today(),
      durationMin: Number(document.getElementById("feDur").value || 60),
      totalMarks,
      passMarks,
      negativeMark: Number(document.getElementById("feNeg").value || 0),
      qCount: Number(document.getElementById("feQCount").value || 100),
      status: "Draft",
      published: false,
      resultPublished: autoPub,
      autoPublishResult: autoPub,
      sets: { A: [], B: [], C: [], D: [] },
      answerKeys: { A: {}, B: {}, C: {}, D: {} },
      createdAt: EduSaaS.nowStamp()
    };

    const tid = EduSaaS.session.tenantId;
    Promise.all([
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${id}`).set(payload),
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/exams/${id}`).set({
        id, name, batch, subject, date: payload.date, totalMarks, passMarks,
        resultPublished: autoPub, published: autoPub
      })
    ]).then(() => {
      EduSaaS.log("EXAM_CREATED", `${name} (${batch} - ${subject})`);
      EduSaaS.closeModal();
      this.openExamWorkspace(id, "omr");
      EduSaaS.toast("Exam Created! OMR Sheets auto-generated.");
    });
  },

  openExamWorkspace(examId, tab = "omr") {
    this.activeExamId = examId;
    this.workspaceTab = tab;
    this.view = "workspace";
    this.resetScanState();
    EduSaaS.renderAll();
  },

  resetScanState() {
    this.stopQrScannerOnly();
    this.scanState.img = null;
    this.scanState.fileName = "";
    this.scanState.corners = null;
    this.scanState.lastResult = null;
    this.scanState.warpedDataUrl = "";
    this.scanState.detectedAnswers = {};
    this.scanState.scanning = false;
  },

  backToExamList() {
    this.stopQrScannerOnly();
    this.view = "list";
    EduSaaS.renderAll();
  },

  deleteExam(examId) {
    if (!EduSaaS.canWrite()) return;
    if (!confirm("Kya aap is exam aur iska data delete karna chahte hain?")) return;
    const tid = EduSaaS.session.tenantId;
    Promise.all([
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${examId}`).remove(),
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/exams/${examId}`).remove(),
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/mcqTests/${examId}`).remove()
    ]).then(() => {
      if (this.activeExamId === examId) { this.activeExamId = ""; this.view = "list"; }
      EduSaaS.toast("Exam deleted");
    });
  },

  /* =========================================================================
     OMR CANVAS ENGINE (1000 x 1414 FULL-FIT A4 WITH SEPARATE MALE/FEMALE SERIAL)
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
        new QRCode(holder, { text: String(text), width: sizePx * 3, height: sizePx * 3, correctLevel: QRCode.CorrectLevel.M });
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

  async renderExactOmrCanvas(canvas, exam, stu, options = {}) {
    const W = this.SHEET_WIDTH;
    const H = this.SHEET_HEIGHT;
    const scale = options.scale || 2.2;
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(scale, scale);

    const filledSet = options.filledSet || "";
    const filledAnswers = options.filledAnswers || null;
    const serialCode = stu?._serialCode || options.serialCode || "M-001";
    const genderTxt = stu?._genderLabel || stu?.gender || "Male";

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, H);

    // Vertical credit text on left
    ctx.save();
    ctx.translate(95, H - 100);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = "#000000";
    ctx.font = "bold 24px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("EXAMINATION OMR SHEET MADE BY SUMIT KUMAR", 0, 0);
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
    const startY = 100, endY = H - 100;
    const stepY = (endY - startY) / 47;
    for (let i = 0; i < 48; i++) {
      const cy = startY + i * stepY;
      ctx.fillRect(leftX, cy - 4, 25, 8);
      ctx.fillRect(rightX, cy - 4, 25, 8);
    }

    // Main Title + Male/Female Separate Serial Badge
    ctx.fillStyle = "#000000";
    ctx.font = "bold 36px 'Noto Sans Devanagari', Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(exam.boardTitle || "बिहार विद्यालय परीक्षा , समिति", W / 2, 60);

    ctx.font = "bold 16px Inter, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(`SR NO: ${serialCode} (${genderTxt.toUpperCase()})`, W - 80, 92);

    // Student Details + Barcodes + Photo + QR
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

    this.drawCornerBrackets(ctx, col3X - 70, 110, 50, 140, 15);
    this.drawCornerBrackets(ctx, col3X + 130, 110, 50, 140, 15);
    ctx.save(); ctx.translate(col3X - 60, 240); ctx.rotate(-Math.PI / 2); this.drawBarcodePattern(ctx, rollNoText, 0, 0, 120, 30, false); ctx.restore();
    ctx.save(); ctx.translate(col3X + 140, 240); ctx.rotate(-Math.PI / 2); this.drawBarcodePattern(ctx, rollNoText, 0, 0, 120, 30, false); ctx.restore();

    const qrPayload = `OMR:${exam.id}|STU:${stu?.id || "BLANK"}|SR:${serialCode}|GEN:${genderTxt}`;
    const qrImg = await this.generateQrImage(qrPayload, 90);
    if (qrImg) ctx.drawImage(qrImg, col3X + 55 - 45, 270, 90, 90);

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

    // Bottom Outer Box (110..920, 510..1360)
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

    // 5 Columns x 20 Rows Objective Questions (1..100)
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

  async previewSingleOmr(stuId) {
    const exam = this.getActiveExam();
    if (!exam) return;
    const split = this.getEligibleStudentsSplit(exam);
    const stu = split.all.find(s => s.id === stuId);
    if (!stu) return;

    EduSaaS.modal(`OMR Preview — ${stu._serialCode} (${stu.name})`, `
      <div style="text-align:center;">
        <div style="border:1px solid var(--border);border-radius:8px;overflow:hidden;">
          <canvas id="feOmrPrevCanvas" style="width:100%;height:auto;display:block;"></canvas>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;flex-wrap:wrap;">
          <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Close</button>
          <button class="btn btn-success" onclick="FullExamMod.downloadSampleFilledPng('${stu.id}')">Download Filled PNG (Test)</button>
          <button class="btn btn-primary" onclick="EduSaaS.closeModal();FullExamMod.printOmrGroup('single','${stu.id}')">Print Full A4</button>
        </div>
      </div>
    `, "620px");

    setTimeout(() => {
      const c = document.getElementById("feOmrPrevCanvas");
      if (c) this.renderExactOmrCanvas(c, exam, stu);
    }, 60);
  },

  /* Download a filled OMR PNG so Admin can directly test Image Upload Scanner */
  async downloadSampleFilledPng(stuId = "") {
    const exam = this.getActiveExam();
    if (!exam) return;
    const split = this.getEligibleStudentsSplit(exam);
    const stu = split.all.find(s => s.id === stuId) || split.all[0] || { id: "STU_DEMO", name: "DEMO STUDENT", admNo: "26001", _serialCode: "M-001", _genderLabel: "Male" };
    const setCode = this.activeSet || "A";
    const keyMap = ((exam.answerKeys || {})[setCode]) || {};
    const sampleAns = {};
    const opts = ["A", "B", "C", "D"];
    const total = Object.keys(keyMap).length || 20;
    for (let i = 1; i <= total; i++) {
      sampleAns[i] = keyMap[i] || opts[i % 4];
    }

    const c = document.createElement("canvas");
    await this.renderExactOmrCanvas(c, exam, stu, { scale: 1.5, filledSet: setCode, filledAnswers: sampleAns });
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `OMR_${stu._serialCode}_SET-${setCode}.png`;
    a.click();
    EduSaaS.toast("Filled OMR PNG downloaded — ab Evaluation tab me upload karke test karein!");
  },

  async printOmrGroup(groupType = "all", singleStuId = "") {
    const exam = this.getActiveExam();
    if (!exam) return;
    const split = this.getEligibleStudentsSplit(exam);
    let targets = [];
    if (groupType === "male") targets = split.male;
    else if (groupType === "female") targets = split.female;
    else if (groupType === "single") targets = split.all.filter(s => s.id === singleStuId);
    else if (groupType === "key") {
      const keyMap = ((exam.answerKeys || {})[this.activeSet]) || {};
      targets = [{ id: "KEY", name: `MASTER ANSWER KEY (SET-${this.activeSet})`, admNo: "MASTER", _serialCode: `KEY-${this.activeSet}`, _genderLabel: "KEY", _filledSet: this.activeSet, _filledAnswers: keyMap }];
    } else {
      targets = split.all;
    }

    if (!targets.length) return EduSaaS.toast("Print karne ke liye koi active student nahi mila.");
    EduSaaS.toast(`Generating ${targets.length} Full-Fit A4 OMR Sheet(s)...`);

    const offscreen = document.createElement("canvas");
    const pages = [];
    for (let i = 0; i < targets.length; i++) {
      const stu = targets[i];
      await this.renderExactOmrCanvas(offscreen, exam, stu, {
        filledSet: stu._filledSet || "",
        filledAnswers: stu._filledAnswers || null
      });
      const dataUrl = offscreen.toDataURL("image/png");
      const isLast = i === targets.length - 1;
      pages.push(`
        <div style="width:210mm;height:296.5mm;margin:0;padding:0;overflow:hidden;background:#fff;page-break-after:${isLast ? 'auto' : 'always'};break-after:${isLast ? 'auto' : 'page'};">
          <img src="${dataUrl}" style="width:210mm;height:296.5mm;display:block;object-fit:fill;" />
        </div>
      `);
    }

    EduSaaS.printA4(`
      <style>
        @page { size: A4 portrait; margin: 0mm !important; }
        @media print {
          html, body { width:210mm !important; margin:0 !important; padding:0 !important; background:#fff !important; }
          #printArea { position:static !important; width:210mm !important; margin:0 !important; padding:0 !important; }
        }
      </style>
      ${pages.join("")}
    `);
  },

  /* =========================================================================
     TAB 2: SET-WISE QUESTION PAPER BUILDER + QUICK ANSWER KEY GRID
     ========================================================================= */
  getSetQuestions(exam, setCode) {
    if (!exam) return [];
    const raw = (exam.sets && exam.sets[setCode]) ? exam.sets[setCode] : (setCode === "A" ? exam.questions : []);
    return Array.isArray(raw) ? raw : Object.values(raw || {});
  },

  addMcqToCurrentSet() {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const qText = document.getElementById("qbQText").value.trim();
    const optA = document.getElementById("qbOptA").value.trim();
    const optB = document.getElementById("qbOptB").value.trim();
    const optC = document.getElementById("qbOptC").value.trim();
    const optD = document.getElementById("qbOptD").value.trim();
    const ans = document.getElementById("qbAns").value;
    const marks = Number(document.getElementById("qbMarks").value || 1);

    if (!qText || !optA || !optB) return EduSaaS.toast("Question text aur kam se kam Option A & B dalein");

    const setCode = this.activeSet;
    const existing = [...this.getSetQuestions(exam, setCode)];
    existing.push({ id: "Q_" + Date.now(), type: "Single MCQ", q: qText, A: optA, B: optB, C: optC, D: optD, ans, marks });

    this.saveSetAndSyncKey(exam.id, setCode, existing).then(() => {
      document.getElementById("qbQText").value = "";
      document.getElementById("qbOptA").value = "";
      document.getElementById("qbOptB").value = "";
      document.getElementById("qbOptC").value = "";
      document.getElementById("qbOptD").value = "";
      EduSaaS.toast(`Q.${existing.length} added to SET-${setCode} & Answer Key synced!`);
    });
  },

  removeQuestionFromSet(idx) {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const existing = [...this.getSetQuestions(exam, this.activeSet)];
    existing.splice(idx, 1);
    this.saveSetAndSyncKey(exam.id, this.activeSet, existing).then(() => EduSaaS.toast("Question removed"));
  },

  saveSetAndSyncKey(examId, setCode, qArray) {
    const tid = EduSaaS.session.tenantId;
    const keyMap = {};
    qArray.forEach((q, idx) => { if (q.ans) keyMap[idx + 1] = q.ans; });
    const updates = {};
    updates[`fullExams/${examId}/sets/${setCode}`] = qArray;
    updates[`fullExams/${examId}/answerKeys/${setCode}`] = keyMap;
    return EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}`).update(updates);
  },

  /* Direct Quick Answer Key Toggle (for fast OMR checking even without typing full questions) */
  toggleQuickAnswerKey(qNum, opt) {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const setCode = this.activeSet;
    const cur = (((exam.answerKeys || {})[setCode]) || {})[qNum];
    const path = `${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exam.id}/answerKeys/${setCode}/${qNum}`;
    EduSaaS.db.ref(path).set(cur === opt ? null : opt);
  },

  autoShuffleSetsFromA() {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const setA = this.getSetQuestions(exam, "A");
    if (setA.length < 2) return EduSaaS.toast("Pehle SET-A me kam se kam 2 MCQ questions add karein");

    const shuffle = (arr) => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const tid = EduSaaS.session.tenantId;
    const updates = {};
    ["B", "C", "D"].forEach(setCode => {
      const shuffled = shuffle(setA);
      const keyMap = {};
      shuffled.forEach((q, idx) => { if (q.ans) keyMap[idx + 1] = q.ans; });
      updates[`fullExams/${exam.id}/sets/${setCode}`] = shuffled;
      updates[`fullExams/${exam.id}/answerKeys/${setCode}`] = keyMap;
    });

    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}`).update(updates).then(() => {
      EduSaaS.toast("SET-B, SET-C, aur SET-D auto-shuffle + Answer Keys ready!");
    });
  },

  printSetQuestionPaper(withKey = false) {
    const exam = this.getActiveExam();
    if (!exam) return;
    const qs = this.getSetQuestions(exam, this.activeSet);
    if (!qs.length) return EduSaaS.toast(`SET-${this.activeSet} me abhi koi question nahi hai.`);

    const m = EduSaaS.tenantMeta;
    const logo = m.logoUrl ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:52px;height:52px;object-fit:cover;border-radius:8px;"/>` : "";

    EduSaaS.printA4(`
      <style>@page { size: A4 portrait; margin: 18mm 20mm; }</style>
      <div style="font-family:Inter,'Noto Sans Devanagari',sans-serif;color:#0f172a;">
        <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:12px;">
          <div style="display:flex;align-items:center;gap:10px;">
            ${logo}
            <div>
              <h1 style="font-size:19px;margin:0;text-transform:uppercase;">${EduSaaS.esc(m.name)}</h1>
              <div style="font-size:13px;font-weight:700;">${EduSaaS.esc(exam.name)} ${withKey ? '— ANSWER KEY' : ''}</div>
              <div style="font-size:11.5px;color:#475569;">Batch: ${EduSaaS.esc(exam.batch)} • Subject: ${EduSaaS.esc(exam.subject)} • Date: ${EduSaaS.formatDMY(exam.date)}</div>
            </div>
          </div>
          <div style="border:2px solid #0f172a;padding:6px 14px;border-radius:8px;text-align:center;">
            <div style="font-size:10px;font-weight:700;">QUESTION SET</div>
            <div style="font-size:20px;font-weight:800;">SET-${this.activeSet}</div>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;border-bottom:1px solid #cbd5e1;padding-bottom:6px;margin-bottom:14px;">
          <span>Time: ${exam.durationMin} Minutes</span>
          <span>Full Marks: ${exam.totalMarks} (Pass: ${exam.passMarks})</span>
          <span>Negative: -${exam.negativeMark || 0}</span>
        </div>
        ${qs.map((q, i) => `
          <div style="margin-bottom:11px;page-break-inside:avoid;">
            <div style="font-weight:700;font-size:13px;">Q${i + 1}. ${EduSaaS.esc(q.q)} <span style="float:right;font-size:11px;color:#475569;">[${q.marks || 1}M]</span></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 16px;margin-top:4px;padding-left:18px;font-size:12.5px;">
              <div>(A) ${EduSaaS.esc(q.A || '')}</div>
              <div>(B) ${EduSaaS.esc(q.B || '')}</div>
              <div>(C) ${EduSaaS.esc(q.C || '')}</div>
              <div>(D) ${EduSaaS.esc(q.D || '')}</div>
            </div>
            ${withKey ? `<div style="font-size:11.5px;color:#059669;font-weight:700;padding-left:18px;margin-top:2px;">Correct Answer: (${EduSaaS.esc(q.ans)})</div>` : ""}
          </div>
        `).join("")}
      </div>
    `);
  },

  /* =========================================================================
     TAB 3: IMAGE UPLOAD -> INSTANT AUTO-SCAN OMR ENGINE (HOMOGRAPHY + BUBBLES)
     ========================================================================= */
  handleOmrImageInput(inputEl) {
    const file = inputEl && inputEl.files ? inputEl.files[0] : null;
    if (!file) return;

    this.scanState.fileName = file.name || "OMR_Image";
    this.scanState.scanning = true;
    this.scanState.lastResult = null;
    this.scanState.warpedDataUrl = "";
    EduSaaS.toast("OMR Image uploaded! Auto-scanning bubbles...");
    EduSaaS.renderAll();

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        this.scanState.img = img;
        // 1. Auto-detect 4 black corner registration squares
        this.scanState.corners = this.autoDetectFourCorners(img);
        // 2. Immediately run optical perspective warp & bubble scan!
        this.runOpticalOmrScan(true);
        // 3. Also decode QR code from the uploaded image in background
        this.tryDecodeQrFromFile(file);
        // Reset file input so user can upload next image immediately
        try { inputEl.value = ""; } catch (_) {}
      };
      img.onerror = () => {
        this.scanState.scanning = false;
        EduSaaS.toast("Image load nahi ho saki. Valid JPG/PNG image select karein.");
        EduSaaS.renderAll();
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  },

  async tryDecodeQrFromFile(file) {
    if (typeof Html5Qrcode === "undefined") return;
    try {
      const tmpId = "omrHiddenQrFileDiv";
      let d = document.getElementById(tmpId);
      if (!d) { d = document.createElement("div"); d.id = tmpId; d.style.display = "none"; document.body.appendChild(d); }
      const qr = new Html5Qrcode(tmpId);
      const decodedText = await qr.scanFile(file, false);
      if (decodedText && decodedText.includes("STU:")) {
        const parts = {};
        decodedText.split("|").forEach(p => { const [k, v] = p.split(":"); if (k && v) parts[k] = v; });
        if (parts.STU) {
          this.scanState.selectedStuId = parts.STU;
          EduSaaS.toast(`QR Verified: Student Auto-Selected (${parts.SR || parts.STU})`);
          EduSaaS.renderAll();
          setTimeout(() => this.drawCornerCalibrationCanvas(), 40);
        }
      }
    } catch (_) {
      // Optional if QR not legible in low-res image; manual student selector remains available
    }
  },

  /* Smart 4-Corner Registration Square Detector (Works on Digital PNG + Camera Photos) */
  autoDetectFourCorners(img) {
    const maxS = 540;
    const ratio = Math.min(maxS / img.width, maxS / img.height, 1);
    const sw = Math.round(img.width * ratio);
    const sh = Math.round(img.height * ratio);

    const c = document.createElement("canvas");
    c.width = sw; c.height = sh;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0, sw, sh);
    const data = ctx.getImageData(0, 0, sw, sh).data;

    const gray = new Uint8Array(sw * sh);
    let sum = 0;
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const g = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
      gray[p] = g;
      sum += g;
    }
    const meanG = sum / Math.max(1, gray.length);
    const thresh = Math.max(60, Math.min(135, meanG * 0.52));

    // Expected square size on 1000px sheet is 40px -> ~4% of width
    const win = Math.max(10, Math.round(sw * 0.036));

    const findQuadCorner = (x0, y0, x1, y1, defX, defY) => {
      let bestScore = -1e9;
      let bestX = defX;
      let bestY = defY;

      for (let y = y0; y <= y1 - win; y += 2) {
        for (let x = x0; x <= x1 - win; x += 2) {
          let darkInside = 0, totalInside = 0;
          for (let dy = 0; dy < win; dy += 2) {
            const rOff = (y + dy) * sw;
            for (let dx = 0; dx < win; dx += 2) {
              totalInside++;
              if (gray[rOff + x + dx] < thresh) darkInside++;
            }
          }
          const insideRatio = darkInside / Math.max(1, totalInside);
          if (insideRatio < 0.72) continue;

          // Check bright white border around the square (avoids dark table background)
          const pad = Math.max(4, Math.round(win * 0.35));
          let lightRing = 0, totalRing = 0;
          const samples = [
            [x - pad, y + win / 2], [x + win + pad, y + win / 2],
            [x + win / 2, y - pad], [x + win / 2, y + win + pad]
          ];
          samples.forEach(([rx, ry]) => {
            const px = Math.round(rx), py = Math.round(ry);
            if (px >= 0 && px < sw && py >= 0 && py < sh) {
              totalRing++;
              if (gray[py * sw + px] > thresh + 35) lightRing++;
            }
          });

          const score = insideRatio * 100 + (totalRing ? (lightRing / totalRing) * 60 : 0);
          if (score > bestScore) {
            bestScore = score;
            bestX = x + win / 2;
            bestY = y + win / 2;
          }
        }
      }

      // Refine exact centroid of dark square pixels around bestX, bestY
      if (bestScore > 0) {
        const rad = Math.round(win * 0.75);
        let sxSum = 0, sySum = 0, cnt = 0;
        const minY = Math.max(0, Math.round(bestY - rad));
        const maxY = Math.min(sh - 1, Math.round(bestY + rad));
        const minX = Math.max(0, Math.round(bestX - rad));
        const maxX = Math.min(sw - 1, Math.round(bestX + rad));
        for (let y = minY; y <= maxY; y++) {
          const rOff = y * sw;
          for (let x = minX; x <= maxX; x++) {
            if (gray[rOff + x] < thresh) { sxSum += x; sySum += y; cnt++; }
          }
        }
        if (cnt > 20) {
          bestX = sxSum / cnt;
          bestY = sySum / cnt;
        }
      }

      return { x: bestX / ratio, y: bestY / ratio };
    };

    const qW = Math.round(sw * 0.28);
    const qH = Math.round(sh * 0.20);
    return [
      findQuadCorner(2, 2, qW, qH, sw * 0.05, sh * 0.035),                     // TL
      findQuadCorner(sw - qW, 2, sw - 2, qH, sw * 0.95, sh * 0.035),           // TR
      findQuadCorner(sw - qW, sh - qH, sw - 2, sh - 2, sw * 0.95, sh * 0.965), // BR
      findQuadCorner(2, sh - qH, qW, sh - 2, sw * 0.05, sh * 0.965)            // BL
    ];
  },

  /* Interactive 4-Corner Calibration Canvas (Touch + Mouse Draggable) */
  drawCornerCalibrationCanvas() {
    const canvas = document.getElementById("omrCornerCanvas");
    const img = this.scanState.img;
    const pts = this.scanState.corners;
    if (!canvas || !img || !pts) return;

    const dispW = Math.min(440, canvas.parentElement ? canvas.parentElement.clientWidth - 4 : 380);
    const dispH = Math.round(dispW * (img.height / img.width));
    canvas.width = dispW;
    canvas.height = dispH;

    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, dispW, dispH);

    const sx = dispW / img.width;
    const sy = dispH / img.height;

    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x * sx, p.y * sy);
      else ctx.lineTo(p.x * sx, p.y * sy);
    });
    ctx.closePath();
    ctx.stroke();

    const labels = ["TL", "TR", "BR", "BL"];
    pts.forEach((p, idx) => {
      const cx = p.x * sx, cy = p.y * sy;
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(16, 185, 129, 0.88)";
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 9px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(labels[idx], cx, cy + 3);
    });

    if (!canvas.dataset.bound) {
      canvas.dataset.bound = "1";
      const getPos = (ev) => {
        const rect = canvas.getBoundingClientRect();
        const clientX = ev.touches ? ev.touches[0].clientX : ev.clientX;
        const clientY = ev.touches ? ev.touches[0].clientY : ev.clientY;
        return {
          x: ((clientX - rect.left) / rect.width) * this.scanState.img.width,
          y: ((clientY - rect.top) / rect.height) * this.scanState.img.height
        };
      };
      const onDown = (ev) => {
        const pos = getPos(ev);
        const hitR = this.scanState.img.width * 0.085;
        let best = -1, bestD = hitR;
        this.scanState.corners.forEach((p, idx) => {
          const d = Math.hypot(p.x - pos.x, p.y - pos.y);
          if (d < bestD) { bestD = d; best = idx; }
        });
        if (best >= 0) { this.scanState.draggingIdx = best; ev.preventDefault(); }
      };
      const onMove = (ev) => {
        if (this.scanState.draggingIdx < 0) return;
        const pos = getPos(ev);
        this.scanState.corners[this.scanState.draggingIdx] = {
          x: Math.max(0, Math.min(this.scanState.img.width, pos.x)),
          y: Math.max(0, Math.min(this.scanState.img.height, pos.y))
        };
        this.drawCornerCalibrationCanvas();
        ev.preventDefault();
      };
      const onUp = () => { this.scanState.draggingIdx = -1; };

      canvas.addEventListener("mousedown", onDown);
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
      canvas.addEventListener("touchstart", onDown, { passive: false });
      canvas.addEventListener("touchmove", onMove, { passive: false });
      window.addEventListener("touchend", onUp);
    }
  },

  /* 8-DOF Projective Homography Solver */
  computeHomography(dstPts, srcPts) {
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const x = dstPts[i].x, y = dstPts[i].y;
      const u = srcPts[i].x, v = srcPts[i].y;
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    const n = 8;
    for (let i = 0; i < n; i++) {
      let maxRow = i;
      for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) maxRow = k;
      [A[i], A[maxRow]] = [A[maxRow], A[i]];
      [b[i], b[maxRow]] = [b[maxRow], b[i]];
      const div = A[i][i] || 1e-10;
      for (let j = i; j < n; j++) A[i][j] /= div;
      b[i] /= div;
      for (let k = 0; k < n; k++) {
        if (k === i) continue;
        const f = A[k][i];
        for (let j = i; j < n; j++) A[k][j] -= f * A[i][j];
        b[k] -= f * b[i];
      }
    }
    return [b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], 1];
  },

  /* Execute Optical Perspective Warp & Read All Set + 1..100 Question Bubbles */
  runOpticalOmrScan(autoTriggered = false) {
    const exam = this.getActiveExam();
    const img = this.scanState.img;
    const srcPts = this.scanState.corners;
    if (!exam || !img || !srcPts) return EduSaaS.toast("Pehle OMR sheet image upload karein");

    const srcC = document.createElement("canvas");
    srcC.width = img.width; srcC.height = img.height;
    const srcCtx = srcC.getContext("2d");
    srcCtx.drawImage(img, 0, 0);
    const srcData = srcCtx.getImageData(0, 0, img.width, img.height).data;

    // Exact 4 corner marker centers on 1000 x 1414 OMR Sheet
    const dstPts = [
      { x: 50, y: 50 },
      { x: 950, y: 50 },
      { x: 950, y: 1364 },
      { x: 50, y: 1364 }
    ];
    const H = this.computeHomography(dstPts, srcPts);

    const W = this.SHEET_WIDTH;
    const Ht = this.SHEET_HEIGHT;
    const warpC = document.createElement("canvas");
    warpC.width = W; warpC.height = Ht;
    const warpCtx = warpC.getContext("2d");
    const outImg = warpCtx.createImageData(W, Ht);
    const out = outImg.data;
    const grayBuf = new Uint8Array(W * Ht);

    for (let y = 0; y < Ht; y++) {
      for (let x = 0; x < W; x++) {
        const denom = H[6] * x + H[7] * y + 1;
        const sx = Math.round((H[0] * x + H[1] * y + H[2]) / denom);
        const sy = Math.round((H[3] * x + H[4] * y + H[5]) / denom);
        const oIdx = (y * W + x) * 4;
        if (sx >= 0 && sx < img.width && sy >= 0 && sy < img.height) {
          const sIdx = (sy * img.width + sx) * 4;
          const r = srcData[sIdx], g = srcData[sIdx + 1], bl = srcData[sIdx + 2];
          out[oIdx] = r; out[oIdx + 1] = g; out[oIdx + 2] = bl; out[oIdx + 3] = 255;
          grayBuf[y * W + x] = (r * 77 + g * 150 + bl * 29) >> 8;
        } else {
          out[oIdx] = 255; out[oIdx + 1] = 255; out[oIdx + 2] = 255; out[oIdx + 3] = 255;
          grayBuf[y * W + x] = 255;
        }
      }
    }
    warpCtx.putImageData(outImg, 0, 0);

    // Local adaptive darkness sampler inside each bubble
    const sampleBubbleDarkness = (cx, cy, radius) => {
      const innerR = Math.max(4, radius - 2.3);
      let bgSum = 0, bgCnt = 0;
      for (let dy = -radius - 6; dy <= radius + 6; dy += 3) {
        for (let dx = -radius - 6; dx <= radius + 6; dx += 3) {
          const d = Math.hypot(dx, dy);
          if (d >= radius + 2 && d <= radius + 6) {
            const px = Math.round(cx + dx), py = Math.round(cy + dy);
            if (px >= 0 && px < W && py >= 0 && py < Ht) { bgSum += grayBuf[py * W + px]; bgCnt++; }
          }
        }
      }
      const localBg = bgCnt ? (bgSum / bgCnt) : 230;
      const darkCut = Math.min(185, localBg * 0.70);

      let darkPx = 0, totalPx = 0;
      for (let dy = -innerR; dy <= innerR; dy++) {
        for (let dx = -innerR; dx <= innerR; dx++) {
          if (dx * dx + dy * dy <= innerR * innerR) {
            const px = Math.round(cx + dx), py = Math.round(cy + dy);
            if (px >= 0 && px < W && py >= 0 && py < Ht) {
              totalPx++;
              if (grayBuf[py * W + px] < darkCut) darkPx++;
            }
          }
        }
      }
      return totalPx ? (darkPx / totalPx) : 0;
    };

    // 1. Auto-Detect Set Code (SET-A to SET-J)
    const setLetters = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
    let bestSet = this.scanState.detectedSet || "A", bestSetDark = 0.28;
    setLetters.forEach((lt, i) => {
      const d = sampleBubbleDarkness(215, 590 + i * 60, 13);
      if (d > bestSetDark) { bestSetDark = d; bestSet = lt; }
    });
    this.scanState.detectedSet = ["A", "B", "C", "D"].includes(bestSet) ? bestSet : "A";

    const detSetIdx = setLetters.indexOf(bestSet);
    if (detSetIdx >= 0) {
      warpCtx.strokeStyle = "#2563eb"; warpCtx.lineWidth = 4;
      warpCtx.beginPath(); warpCtx.arc(215, 590 + detSetIdx * 60, 16, 0, Math.PI * 2); warpCtx.stroke();
    }

    // 2. Read Objective Questions (1..maxQ) & Highlight Every Detected Bubble
    const keyMap = ((exam.answerKeys || {})[this.scanState.detectedSet]) || {};
    const maxQ = Number(exam.qCount || 100);
    const optLetters = ["A", "B", "C", "D"];
    const detectedAnswers = {};
    const thresh = Number(this.scanState.threshold || 0.36);

    let detectedCount = 0, correct = 0, wrong = 0, unattempted = 0, doubleMarked = 0;

    for (let qNum = 1; qNum <= maxQ; qNum++) {
      const col = Math.floor((qNum - 1) / 20);
      const row = (qNum - 1) % 20;
      const bubblesStartX = 270 + col * 130 + 46;
      const cy = 580 + row * 39 + 19.5;

      const scores = optLetters.map((lt, o) => ({
        lt, cx: bubblesStartX + o * 21, dark: sampleBubbleDarkness(bubblesStartX + o * 21, cy, 10)
      }));

      const filled = scores.filter(s => s.dark >= thresh).sort((a, b) => b.dark - a.dark);
      let chosen = "";
      if (filled.length === 1) {
        chosen = filled[0].lt;
      } else if (filled.length > 1) {
        if (filled[0].dark - filled[1].dark > 0.16) chosen = filled[0].lt;
        else { chosen = "MULTI"; doubleMarked++; }
      }

      if (chosen && chosen !== "MULTI") {
        detectedAnswers[qNum] = chosen;
        detectedCount++;
      }

      const key = keyMap[qNum] || "";
      const chosenObj = scores.find(s => s.lt === chosen);
      const keyObj = scores.find(s => s.lt === key);

      if (key) {
        if (!chosen) {
          unattempted++;
          if (keyObj) {
            warpCtx.strokeStyle = "#2563eb"; warpCtx.lineWidth = 2.5;
            warpCtx.beginPath(); warpCtx.arc(keyObj.cx, cy, 11, 0, Math.PI * 2); warpCtx.stroke();
          }
        } else if (chosen === key) {
          correct++;
          if (keyObj) {
            warpCtx.strokeStyle = "#10b981"; warpCtx.lineWidth = 3.5;
            warpCtx.beginPath(); warpCtx.arc(keyObj.cx, cy, 12, 0, Math.PI * 2); warpCtx.stroke();
          }
        } else {
          wrong++;
          if (chosenObj) {
            warpCtx.strokeStyle = "#dc2626"; warpCtx.lineWidth = 3.5;
            warpCtx.beginPath(); warpCtx.arc(chosenObj.cx, cy, 12, 0, Math.PI * 2); warpCtx.stroke();
          }
          if (keyObj) {
            warpCtx.strokeStyle = "#2563eb"; warpCtx.lineWidth = 2.5;
            warpCtx.beginPath(); warpCtx.arc(keyObj.cx, cy, 11, 0, Math.PI * 2); warpCtx.stroke();
          }
        }
      } else if (chosenObj) {
        // Answer Key not set yet -> still visually circle detected bubble in purple!
        warpCtx.strokeStyle = "#7c3aed"; warpCtx.lineWidth = 3;
        warpCtx.beginPath(); warpCtx.arc(chosenObj.cx, cy, 11.5, 0, Math.PI * 2); warpCtx.stroke();
      }
    }

    const totalKeyQs = Object.keys(keyMap).length;
    const markPerQ = totalKeyQs ? (Number(exam.totalMarks || 100) / totalKeyQs) : 1;
    const neg = Number(exam.negativeMark || 0);
    const rawScore = totalKeyQs ? ((correct * markPerQ) - (wrong * neg)) : 0;
    const finalScore = Math.max(0, Math.round(rawScore * 100) / 100);

    this.scanState.scanning = false;
    this.scanState.detectedAnswers = detectedAnswers;
    this.scanState.warpedDataUrl = warpC.toDataURL("image/jpeg", 0.88);
    this.scanState.lastResult = {
      set: this.scanState.detectedSet,
      detectedCount, correct, wrong, unattempted, doubleMarked,
      totalKeyQs, finalScore
    };

    if (totalKeyQs === 0) {
      EduSaaS.toast(`Scanned ${detectedCount} bubbles (SET-${this.scanState.detectedSet})! Score ke liye Tab 2 me Answer Key set karein.`);
    } else {
      EduSaaS.toast(`${autoTriggered ? 'Auto-' : ''}Scan Done! SET-${this.scanState.detectedSet} | Score: ${finalScore}/${exam.totalMarks}`);
    }
    EduSaaS.renderAll();
    setTimeout(() => this.drawCornerCalibrationCanvas(), 40);
  },

  recalculateScannedScore() {
    const exam = this.getActiveExam();
    if (!exam) return;
    const setCode = this.scanState.detectedSet || "A";
    const keyMap = ((exam.answerKeys || {})[setCode]) || {};
    const totalKeyQs = Object.keys(keyMap).length;
    const markPerQ = totalKeyQs ? (Number(exam.totalMarks || 100) / totalKeyQs) : 1;
    const neg = Number(exam.negativeMark || 0);

    let correct = 0, wrong = 0, unattempted = 0;
    const detectedCount = Object.values(this.scanState.detectedAnswers || {}).filter(Boolean).length;

    Object.entries(keyMap).forEach(([qNum, key]) => {
      const given = this.scanState.detectedAnswers[qNum];
      if (!given) unattempted++;
      else if (given === key) correct++;
      else wrong++;
    });

    const finalScore = totalKeyQs ? Math.max(0, Math.round(((correct * markPerQ) - (wrong * neg)) * 100) / 100) : 0;
    this.scanState.lastResult = {
      set: setCode, detectedCount, correct, wrong, unattempted, doubleMarked: 0, totalKeyQs, finalScore
    };
    EduSaaS.renderAll();
    setTimeout(() => this.drawCornerCalibrationCanvas(), 40);
  },

  toggleManualScanBubble(qNum, opt) {
    this.scanState.detectedAnswers[qNum] = this.scanState.detectedAnswers[qNum] === opt ? "" : opt;
    this.recalculateScannedScore();
  },

  saveEvaluatedOmrScore() {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    const stuId = this.scanState.selectedStuId;
    if (!exam || !stuId) return EduSaaS.toast("Student select karein ya OMR QR scan karein");

    if (!this.scanState.lastResult) this.recalculateScannedScore();
    const res = this.scanState.lastResult;
    const tid = EduSaaS.session.tenantId;

    const subPayload = {
      submitted: true,
      set: res.set,
      correct: res.correct,
      wrong: res.wrong,
      unattempted: res.unattempted,
      score: res.finalScore,
      answers: this.scanState.detectedAnswers,
      evaluatedAt: EduSaaS.nowStamp()
    };

    const tasks = [
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/examAttempts/${exam.id}/${stuId}`).set(subPayload)
    ];
    if (exam.resultPublished || exam.autoPublishResult) {
      tasks.push(EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/results/${exam.id}/${stuId}`).set(res.finalScore));
    }

    Promise.all(tasks).then(() => {
      EduSaaS.log("OMR_SCANNED_SAVED", `${exam.name} | ${stuId} | Score: ${res.finalScore}`);
      EduSaaS.toast(`Saved! Score: ${res.finalScore}/${exam.totalMarks} (${exam.resultPublished ? 'Live' : 'Ready to Publish'})`);
    });
  },

  openQrCameraModal() {
    EduSaaS.modal("Scan OMR Sheet QR Code", `
      <div id="feEvalQrBox" style="width:100%;border-radius:10px;overflow:hidden;"></div>
      <div style="display:flex;justify-content:flex-end;margin-top:10px;">
        <button class="btn btn-danger btn-sm" onclick="FullExamMod.stopQrScannerOnly();EduSaaS.closeModal()">Close Camera</button>
      </div>
    `, "420px");

    setTimeout(() => {
      if (typeof Html5Qrcode === "undefined") return;
      this.scanState.qrScanner = new Html5Qrcode("feEvalQrBox");
      this.scanState.qrScanner.start({ facingMode: "environment" }, { fps: 10, qrbox: 220 }, (txt) => {
        const parts = {};
        txt.split("|").forEach(p => { const [k, v] = p.split(":"); if (k && v) parts[k] = v; });
        if (parts.STU) {
          this.scanState.selectedStuId = parts.STU;
          this.stopQrScannerOnly();
          EduSaaS.closeModal();
          EduSaaS.toast(`Loaded Student (${parts.SR || parts.STU})`);
          EduSaaS.renderAll();
        }
      }).catch(() => {});
    }, 200);
  },

  stopQrScannerOnly() {
    if (this.scanState.qrScanner) {
      this.scanState.qrScanner.stop().catch(() => {});
      this.scanState.qrScanner = null;
    }
  },

  /* =========================================================================
     TAB 4: RESULT PUBLISH CONTROL, MERIT LIST & MARKSHEET
     ========================================================================= */
  buildMeritList(exam) {
    if (!exam) return [];
    const split = this.getEligibleStudentsSplit(exam);
    const attempts = (EduSaaS.data.examAttempts || {})[exam.id] || {};
    const pubRes = (EduSaaS.data.results || {})[exam.id] || {};
    const maxM = Number(exam.totalMarks || 100);
    const passM = Number(exam.passMarks || 33);

    const rows = [];
    split.all.forEach(stu => {
      const att = attempts[stu.id];
      const pubVal = pubRes[stu.id];
      if (!att && pubVal === undefined) return;
      const score = att && att.score !== undefined ? Number(att.score) : Number(pubVal || 0);
      const pct = maxM ? Math.round((score / maxM) * 100) : 0;
      rows.push({
        stu,
        score,
        maxM,
        pct,
        passed: score >= passM,
        set: att?.set || "A",
        correct: att?.correct ?? "—",
        wrong: att?.wrong ?? "—"
      });
    });

    rows.sort((a, b) => b.score - a.score);
    let rank = 0, last = null;
    rows.forEach((r, idx) => {
      if (r.score !== last) { rank = idx + 1; last = r.score; }
      r.rank = rank;
    });
    return rows;
  },

  toggleResultPublish(publishNow) {
    if (!EduSaaS.canWrite()) return;
    const exam = this.getActiveExam();
    if (!exam) return;
    const tid = EduSaaS.session.tenantId;
    const merit = this.buildMeritList(exam);

    if (publishNow) {
      if (!merit.length) return EduSaaS.toast("Pehle Evaluation tab me kam se kam 1 student ka OMR scan/save karein");
      const scoreMap = {};
      merit.forEach(r => { scoreMap[r.stu.id] = r.score; });

      Promise.all([
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/results/${exam.id}`).set(scoreMap),
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}`).update({ resultPublished: true, status: "Published", publishedAt: EduSaaS.nowStamp() }),
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/exams/${exam.id}`).update({ resultPublished: true, published: true }),
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/notifications/NOT_${Date.now()}`).set({
          id: "NOT_" + Date.now(),
          title: `Result Published: ${exam.name}`,
          msg: `${exam.subject} (${exam.batch}) ka parinam jari ho gaya hai. Student App -> Results me apna Rank aur Marksheet dekhein.`,
          time: EduSaaS.nowStamp()
        })
      ]).then(() => {
        EduSaaS.log("RESULT_PUBLISHED", `${exam.name} (${merit.length} students)`);
        EduSaaS.toast(`Result Published! ${merit.length} students ko Student App me live dikhne laga.`);
      });
    } else {
      Promise.all([
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/fullExams/${exam.id}`).update({ resultPublished: false }),
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/exams/${exam.id}`).update({ resultPublished: false, published: false })
      ]).then(() => EduSaaS.toast("Result Unpublished (Student App se hide kar diya gaya)."));
    }
  },

  printMeritListA4() {
    const exam = this.getActiveExam();
    if (!exam) return;
    let merit = this.buildMeritList(exam);
    if (this.resultGenderFilter === "MALE") merit = merit.filter(r => r.stu._genderLabel === "Male");
    if (this.resultGenderFilter === "FEMALE") merit = merit.filter(r => r.stu._genderLabel === "Female");
    if (!merit.length) return EduSaaS.toast("Merit List khali hai.");

    const m = EduSaaS.tenantMeta;
    const logo = m.logoUrl ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:52px;height:52px;object-fit:cover;border-radius:8px;"/>` : "";
    EduSaaS.printA4(`
      <style>@page { size: A4 portrait; margin: 12mm; }</style>
      <div style="font-family:Inter,'Noto Sans Devanagari',sans-serif;color:#0f172a;">
        <div style="display:flex;align-items:center;justify-content:center;gap:12px;border-bottom:2px solid #1a56db;padding-bottom:10px;margin-bottom:14px;">
          ${logo}
          <div style="text-align:center;">
            <h1 style="font-size:20px;margin:0;text-transform:uppercase;">${EduSaaS.esc(m.name)}</h1>
            <div style="font-size:13px;font-weight:700;color:#1a56db;">MERIT LIST (${this.resultGenderFilter}) — ${EduSaaS.esc(exam.name)}</div>
            <div style="font-size:11.5px;color:#475569;">Batch: ${EduSaaS.esc(exam.batch)} • Subject: ${EduSaaS.esc(exam.subject)} • Date: ${EduSaaS.formatDMY(exam.date)}</div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="background:#0f172a;color:#fff;">
              <th style="border:1px solid #cbd5e1;padding:7px;">Rank</th>
              <th style="border:1px solid #cbd5e1;padding:7px;">OMR Sr.</th>
              <th style="border:1px solid #cbd5e1;padding:7px;">Roll No</th>
              <th style="border:1px solid #cbd5e1;padding:7px;text-align:left;">Student Name</th>
              <th style="border:1px solid #cbd5e1;padding:7px;">Set</th>
              <th style="border:1px solid #cbd5e1;padding:7px;">Score</th>
              <th style="border:1px solid #cbd5e1;padding:7px;">Result</th>
            </tr>
          </thead>
          <tbody>
            ${merit.map(r => `<tr>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;"><b>#${r.rank}</b></td>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${EduSaaS.esc(r.stu._serialCode)}</td>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${EduSaaS.esc(r.stu.admNo)}</td>
              <td style="border:1px solid #cbd5e1;padding:6px;"><b>${EduSaaS.esc(r.stu.name)}</b></td>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${EduSaaS.esc(r.set)}</td>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;"><b>${r.score} / ${r.maxM}</b> (${r.pct}%)</td>
              <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;font-weight:700;color:${r.passed ? '#059669' : '#dc2626'};">${r.passed ? 'PASS' : 'FAIL'}</td>
            </tr>`).join("")}
          </tbody>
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
    const logo = m.logoUrl ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:54px;height:54px;object-fit:cover;border-radius:8px;"/>` : "";

    EduSaaS.printA4(`
      <style>@page { size: A4 portrait; margin: 14mm; }</style>
      <div style="border:2px solid #0f172a;padding:24px;font-family:Inter,'Noto Sans Devanagari',sans-serif;">
        <div style="display:flex;align-items:center;justify-content:center;gap:14px;border-bottom:2px solid #1a56db;padding-bottom:12px;margin-bottom:16px;">
          ${logo}
          <div style="text-align:center;">
            <h1 style="font-size:21px;margin:0;text-transform:uppercase;">${EduSaaS.esc(m.name)}</h1>
            <p style="font-size:12px;color:#475569;">${EduSaaS.esc(m.city || '')} • Official OMR Examination Marksheet</p>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:13px;line-height:1.8;margin-bottom:16px;">
          <div>
            <div><b>Student Name:</b> ${EduSaaS.esc(s.name)}</div>
            <div><b>Roll / Adm No:</b> ${EduSaaS.esc(s.admNo)} • <b>OMR Sr:</b> ${EduSaaS.esc(s._serialCode)}</div>
            <div><b>Batch:</b> ${EduSaaS.esc(exam.batch)} • <b>Set:</b> SET-${EduSaaS.esc(row.set)}</div>
          </div>
          <div style="text-align:right;">
            <div><b>Exam:</b> ${EduSaaS.esc(exam.name)}</div>
            <div><b>Batch Rank:</b> <b style="color:#1a56db;">#${row.rank}</b></div>
            <div id="feSingleMsQr" style="margin-top:6px;display:inline-block;"></div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;margin-bottom:20px;">
          <tr style="background:#f1f5f9;">
            <th style="border:1px solid #cbd5e1;padding:9px;text-align:left;">Subject</th>
            <th style="border:1px solid #cbd5e1;padding:9px;">Max Marks</th>
            <th style="border:1px solid #cbd5e1;padding:9px;">Pass Marks</th>
            <th style="border:1px solid #cbd5e1;padding:9px;">Obtained</th>
            <th style="border:1px solid #cbd5e1;padding:9px;">Result</th>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:11px;"><b>${EduSaaS.esc(exam.subject)}</b></td>
            <td style="border:1px solid #cbd5e1;padding:11px;text-align:center;">${row.maxM}</td>
            <td style="border:1px solid #cbd5e1;padding:11px;text-align:center;">${exam.passMarks}</td>
            <td style="border:1px solid #cbd5e1;padding:11px;text-align:center;font-size:16px;"><b>${row.score} (${row.pct}%)</b></td>
            <td style="border:1px solid #cbd5e1;padding:11px;text-align:center;color:${row.passed ? '#059669' : '#dc2626'};"><b>${row.passed ? 'PASS' : 'FAIL'}</b></td>
          </tr>
        </table>
      </div>
    `);
    setTimeout(() => {
      const box = document.getElementById("feSingleMsQr");
      if (box && typeof QRCode !== "undefined") {
        new QRCode(box, { text: `RES:${s.admNo}|${exam.name}|${row.score}/${row.maxM}|RANK:${row.rank}`, width: 66, height: 66 });
      }
    }, 60);
  },

  shareResultWhatsApp(stuId) {
    const exam = this.getActiveExam();
    if (!exam) return;
    const row = this.buildMeritList(exam).find(r => r.stu.id === stuId);
    if (!row) return;
    const s = row.stu;
    const msg = encodeURIComponent(
      `*${EduSaaS.tenantMeta.name} — Exam Result*\nExam: ${exam.name} (${exam.subject})\nStudent: ${s.name} (Roll: ${s.admNo})\nMarks: *${row.score}/${row.maxM}* (${row.pct}%)\nRank: *#${row.rank}* | Status: *${row.passed ? 'PASS' : 'FAIL'}*`
    );
    const phone = String(s.parentMobile || s.mobile || "").replace(/\D/g, "").slice(-10);
    window.open(`https://wa.me/${phone ? "91" + phone : ""}?text=${msg}`, "_blank");
  }
};

/* =========================================================================
   REGISTER MODULE IN COACHING ADMIN
   ========================================================================= */
EduSaaS.registerModule({
  id: "fullexam",
  title: "Exam Full Control",
  shortTitle: "Exam Hub",
  icon: "assignment_turned_in",
  order: 10,

  render(el, app) {
    const allExams = FullExamMod.getAllExams();

    /* ---------- SCREEN 1: ALL EXAMS LIST ---------- */
    if (FullExamMod.view === "list" || !FullExamMod.getActiveExam()) {
      el.innerHTML = `
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Exam Full Control Center</div>
              <div style="font-size:12px;color:var(--muted);">Create Exam → Auto Male/Female OMR Sheets → Set-Wise Paper Builder → OMR Image Upload Scanner → Result Publish</div>
            </div>
            <button class="btn btn-primary" onclick="FullExamMod.openCreateExamModal()">
              <span class="material-icons-round">add_circle</span> Create Exam
            </button>
          </div>

          <div class="table-wrap"><table>
            <thead><tr><th>Examination Name</th><th>Batch & Subject</th><th>Date & Duration</th><th>Marks / Pass / Neg</th><th>Result Control</th><th>Open Control Screen</th></tr></thead>
            <tbody>${allExams.map(ex => `<tr>
              <td><b>${app.esc(ex.name || ex.title)}</b></td>
              <td>${app.esc(ex.batch)}<div style="font-size:11px;color:var(--primary);font-weight:600;">${app.esc(ex.subject)}</div></td>
              <td>${app.formatDMY(ex.date)}<div style="font-size:11px;color:var(--muted);">${ex.durationMin || 60} Min</div></td>
              <td><b>${ex.totalMarks}</b> / Pass: ${ex.passMarks || 33}<div style="font-size:10.5px;color:var(--danger);">Neg: -${ex.negativeMark || 0}</div></td>
              <td><span class="badge ${ex.resultPublished ? 'b-active' : 'b-due'}">${ex.resultPublished ? 'Published' : 'Hidden'}</span></td>
              <td>
                <div style="display:flex;gap:5px;">
                  <button class="btn btn-primary btn-sm" onclick="FullExamMod.openExamWorkspace('${ex.id}','omr')">Open Exam →</button>
                  <button class="btn btn-danger btn-sm" onclick="FullExamMod.deleteExam('${ex.id}')">✕</button>
                </div>
              </td>
            </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:24px;">Koi exam nahi bana hai. Upar <b>"+ Create Exam"</b> button dabayein.</td></tr>`}</tbody>
          </table></div>
        </div>
      `;
      return;
    }

    /* ---------- SCREEN 2: DEDICATED EXAM WORKSPACE ---------- */
    const exam = FullExamMod.getActiveExam();
    const split = FullExamMod.getEligibleStudentsSplit(exam);
    const curSetQs = FullExamMod.getSetQuestions(exam, FullExamMod.activeSet);
    const curKeyMap = ((exam.answerKeys || {})[FullExamMod.activeSet]) || {};
    const merit = FullExamMod.buildMeritList(exam);
    const filteredMerit = FullExamMod.resultGenderFilter === "MALE"
      ? merit.filter(r => r.stu._genderLabel === "Male")
      : FullExamMod.resultGenderFilter === "FEMALE"
        ? merit.filter(r => r.stu._genderLabel === "Female")
        : merit;

    const st = FullExamMod.scanState;

    el.innerHTML = `
      <!-- Top Exam Workspace Header Bar -->
      <div class="card" style="background:linear-gradient(135deg,#0f172a 0%,#1e3a8a 100%);color:#fff;border:none;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
          <div>
            <button class="btn btn-sm" style="background:rgba(255,255,255,0.16);color:#fff;margin-bottom:8px;" onclick="FullExamMod.backToExamList()">
              ← Back to All Exams
            </button>
            <div style="font-size:18px;font-weight:800;">${app.esc(exam.name)}</div>
            <div style="font-size:12px;opacity:0.88;margin-top:3px;">
              Batch: <b>${app.esc(exam.batch)}</b> • Subject: <b>${app.esc(exam.subject)}</b> • Date: <b>${app.formatDMY(exam.date)}</b> • Duration: <b>${exam.durationMin}m</b>
            </div>
            <div style="font-size:11.5px;opacity:0.85;margin-top:2px;">
              Total: <b>${exam.totalMarks}</b> | Passing: <b>${exam.passMarks}</b> | Negative: <b>-${exam.negativeMark || 0}</b> | Active Students: <b>${split.all.length}</b> (Male: ${split.male.length}, Female: ${split.female.length})
            </div>
          </div>
          <div style="text-align:right;">
            <span class="badge ${exam.resultPublished ? 'b-active' : 'b-due'}" style="font-size:12px;padding:5px 12px;">
              Result: ${exam.resultPublished ? 'PUBLISHED (LIVE)' : 'HIDDEN (DRAFT)'}
            </span>
          </div>
        </div>
      </div>

      <!-- 4 Main Sections inside Exam Workspace -->
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">
        <button class="btn ${FullExamMod.workspaceTab === 'omr' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="FullExamMod.workspaceTab='omr';app.renderAll()">1. OMR Section (Auto Male/Female)</button>
        <button class="btn ${FullExamMod.workspaceTab === 'paper' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="FullExamMod.workspaceTab='paper';app.renderAll()">2. Question Paper & Key (Set-Wise)</button>
        <button class="btn ${FullExamMod.workspaceTab === 'evaluate' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="FullExamMod.workspaceTab='evaluate';app.renderAll()">3. Evaluation & OMR Scanner</button>
        <button class="btn ${FullExamMod.workspaceTab === 'results' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="FullExamMod.workspaceTab='results';app.renderAll()">4. Result Published Control</button>
      </div>

      ${FullExamMod.workspaceTab === "omr" ? `
        <!-- ================= SECTION 1: AUTO OMR (MALE / FEMALE SEPARATE SERIAL) ================= -->
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Auto-Generated OMR Sheets (Male & Female Separate Serial No.)</div>
              <div style="font-size:12px;color:var(--muted);">Batch "${app.esc(exam.batch)}" • Subject "${app.esc(exam.subject)}" ke sabhi active students</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" onclick="FullExamMod.printOmrGroup('male')">Print Male OMR (${split.male.length})</button>
              <button class="btn btn-success btn-sm" onclick="FullExamMod.printOmrGroup('female')">Print Female OMR (${split.female.length})</button>
              <button class="btn btn-outline btn-sm" onclick="FullExamMod.printOmrGroup('all')">Print All A4 (${split.all.length})</button>
            </div>
          </div>

          <div class="grid-2">
            <div style="border:1px solid var(--border);border-radius:12px;padding:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <b style="color:var(--primary);">Male Students — Separate Serial (${split.male.length})</b>
                <span class="badge b-info">M-001 onwards</span>
              </div>
              <div class="table-wrap"><table>
                <thead><tr><th>Sr. No</th><th>Roll & Name</th><th>Action</th></tr></thead>
                <tbody>${split.male.map(s => `<tr>
                  <td><b>${s._serialCode}</b></td>
                  <td><b>${app.esc(s.name)}</b><div style="font-size:11px;color:var(--muted);">Roll: ${app.esc(s.admNo)}</div></td>
                  <td>
                    <div style="display:flex;gap:4px;">
                      <button class="btn btn-outline btn-sm" onclick="FullExamMod.previewSingleOmr('${s.id}')">OMR</button>
                      <button class="btn btn-outline btn-sm" title="Switch to Female" onclick="FullExamMod.toggleStudentGender('${s.id}','Female')">→ F</button>
                    </div>
                  </td>
                </tr>`).join("") || `<tr><td colspan="3" style="text-align:center;color:var(--muted);">No male active students</td></tr>`}</tbody>
              </table></div>
            </div>

            <div style="border:1px solid var(--border);border-radius:12px;padding:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <b style="color:var(--purple);">Female Students — Separate Serial (${split.female.length})</b>
                <span class="badge b-active">F-001 onwards</span>
              </div>
              <div class="table-wrap"><table>
                <thead><tr><th>Sr. No</th><th>Roll & Name</th><th>Action</th></tr></thead>
                <tbody>${split.female.map(s => `<tr>
                  <td><b>${s._serialCode}</b></td>
                  <td><b>${app.esc(s.name)}</b><div style="font-size:11px;color:var(--muted);">Roll: ${app.esc(s.admNo)}</div></td>
                  <td>
                    <div style="display:flex;gap:4px;">
                      <button class="btn btn-outline btn-sm" onclick="FullExamMod.previewSingleOmr('${s.id}')">OMR</button>
                      <button class="btn btn-outline btn-sm" title="Switch to Male" onclick="FullExamMod.toggleStudentGender('${s.id}','Male')">→ M</button>
                    </div>
                  </td>
                </tr>`).join("") || `<tr><td colspan="3" style="text-align:center;color:var(--muted);">No female active students</td></tr>`}</tbody>
              </table></div>
            </div>
          </div>
        </div>

      ` : FullExamMod.workspaceTab === "paper" ? `
        <!-- ================= SECTION 2: SET-WISE QUESTION PAPER BUILDER & ANSWER KEY ================= -->
        <div class="card">
          <div class="card-header">
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
              <span style="font-weight:700;font-size:13px;">Select Set:</span>
              ${["A", "B", "C", "D"].map(sc => {
                const cnt = FullExamMod.getSetQuestions(exam, sc).length;
                const keyCnt = Object.keys(((exam.answerKeys || {})[sc]) || {}).length;
                return `<button class="btn btn-sm ${FullExamMod.activeSet === sc ? 'btn-primary' : 'btn-outline'}" onclick="FullExamMod.activeSet='${sc}';app.renderAll()">SET-${sc} (${cnt}Q / ${keyCnt}K)</button>`;
              }).join("")}
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-warning btn-sm" onclick="FullExamMod.autoShuffleSetsFromA()">Auto-Generate Set B,C,D from Set-A</button>
              <button class="btn btn-outline btn-sm" onclick="FullExamMod.printSetQuestionPaper(false)">Print A4 Paper (SET-${FullExamMod.activeSet})</button>
              <button class="btn btn-success btn-sm" onclick="FullExamMod.printSetQuestionPaper(true)">Print Paper + Key</button>
              <button class="btn btn-primary btn-sm" onclick="FullExamMod.printOmrGroup('key')">Print Key OMR</button>
            </div>
          </div>

          <div style="background:#f8fafc;border:1px solid var(--border);border-radius:12px;padding:12px;margin-bottom:14px;">
            <div style="font-size:13px;font-weight:700;margin-bottom:8px;">Add MCQ Question to SET-${FullExamMod.activeSet}</div>
            <div class="form-grid">
              <div class="form-group full"><label>Question Text *</label><textarea id="qbQText" rows="2" placeholder="Prashn likhein (Hindi / English)..."></textarea></div>
              <div class="form-group"><label>Option (A) *</label><input class="input" id="qbOptA" placeholder="Option A" /></div>
              <div class="form-group"><label>Option (B) *</label><input class="input" id="qbOptB" placeholder="Option B" /></div>
              <div class="form-group"><label>Option (C)</label><input class="input" id="qbOptC" placeholder="Option C" /></div>
              <div class="form-group"><label>Option (D)</label><input class="input" id="qbOptD" placeholder="Option D" /></div>
              <div class="form-group"><label>Correct Answer Key</label>
                <select id="qbAns"><option value="A">Option (A)</option><option value="B">Option (B)</option><option value="C">Option (C)</option><option value="D">Option (D)</option></select>
              </div>
              <div class="form-group"><label>Marks</label><input type="number" class="input" id="qbMarks" value="1" /></div>
            </div>
            <button class="btn btn-primary btn-sm" onclick="FullExamMod.addMcqToCurrentSet()">+ Add Question to SET-${FullExamMod.activeSet}</button>
          </div>

          <!-- Quick Answer Key Tap Grid (For Direct OMR Checking without typing questions) -->
          <details style="margin-bottom:14px;border:1px solid var(--border);border-radius:10px;padding:10px;">
            <summary style="cursor:pointer;font-size:12.5px;font-weight:700;color:var(--primary);">
              Quick OMR Answer Key Grid — SET-${FullExamMod.activeSet} (${Object.keys(curKeyMap).length}/${exam.qCount} Set)
            </summary>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(168px,1fr));gap:6px;max-height:280px;overflow-y:auto;margin-top:10px;">
              ${Array.from({ length: Number(exam.qCount || 100) }).map((_, i) => {
                const qNum = i + 1;
                const k = curKeyMap[qNum] || "";
                return `<div style="display:flex;align-items:center;justify-content:space-between;padding:4px 7px;border:1px solid var(--border);border-radius:8px;font-size:11.5px;">
                  <b>Q.${qNum}</b>
                  <div style="display:flex;gap:3px;">
                    ${["A", "B", "C", "D"].map(opt => `<button class="btn btn-sm ${k === opt ? 'btn-primary' : 'btn-outline'}" style="padding:2px 6px;" onclick="FullExamMod.toggleQuickAnswerKey(${qNum},'${opt}')">${opt}</button>`).join("")}
                  </div>
                </div>`;
              }).join("")}
            </div>
          </details>

          <div class="table-wrap"><table>
            <thead><tr><th>Q.No</th><th>Question & 4 Options (SET-${FullExamMod.activeSet})</th><th>Key</th><th>Marks</th><th>Del</th></tr></thead>
            <tbody>${curSetQs.map((q, i) => `<tr>
              <td><b>Q.${i + 1}</b></td>
              <td style="white-space:normal;min-width:260px;">
                <b>${app.esc(q.q)}</b>
                <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">(A) ${app.esc(q.A)} &nbsp;|&nbsp; (B) ${app.esc(q.B)} &nbsp;|&nbsp; (C) ${app.esc(q.C || '')} &nbsp;|&nbsp; (D) ${app.esc(q.D || '')}</div>
              </td>
              <td><span class="badge b-active">${app.esc(q.ans)}</span></td>
              <td>${q.marks || 1}</td>
              <td><button class="btn btn-danger btn-sm" onclick="FullExamMod.removeQuestionFromSet(${i})">✕</button></td>
            </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:16px;">SET-${FullExamMod.activeSet} me abhi koi MCQ question add nahi hai.</td></tr>`}</tbody>
          </table></div>
        </div>

      ` : FullExamMod.workspaceTab === "evaluate" ? `
        <!-- ================= SECTION 3: OMR IMAGE UPLOAD & INSTANT AUTO-SCANNER ================= -->
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">OMR Sheet Image Upload & Instant Auto-Scanner</div>
              <div style="font-size:12px;color:var(--muted);">OMR Sheet ki Image upload karte hi automatic 4-corner warp, QR student match, SET detection aur score calculate ho jayega</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <!-- Primary: Gallery / File Upload (NO capture attribute!) -->
              <label class="btn btn-primary btn-sm" style="cursor:pointer;">
                <span class="material-icons-round">upload_file</span> Upload OMR Image
                <input type="file" accept="image/*" style="display:none;" onchange="FullExamMod.handleOmrImageInput(this)" />
              </label>
              <!-- Secondary: Direct Mobile Camera Capture -->
              <label class="btn btn-outline btn-sm" style="cursor:pointer;">
                <span class="material-icons-round">photo_camera</span> Camera Photo
                <input type="file" accept="image/*" capture="environment" style="display:none;" onchange="FullExamMod.handleOmrImageInput(this)" />
              </label>
              <button class="btn btn-warning btn-sm" onclick="FullExamMod.openQrCameraModal()">
                <span class="material-icons-round">qr_code_scanner</span> QR Scan
              </button>
            </div>
          </div>

          <div class="toolbar">
            <select style="flex:1;min-width:210px;" onchange="FullExamMod.scanState.selectedStuId=this.value;app.renderAll()">
              <option value="">-- Select Student (ya OMR image QR se auto-select hoga) --</option>
              ${split.all.map(s => `<option value="${s.id}" ${st.selectedStuId === s.id ? 'selected' : ''}>${s._serialCode} | ${app.esc(s.admNo)} — ${app.esc(s.name)}</option>`).join("")}
            </select>
            <select onchange="FullExamMod.scanState.detectedSet=this.value;FullExamMod.recalculateScannedScore()">
              ${["A", "B", "C", "D"].map(sc => `<option value="${sc}" ${st.detectedSet === sc ? 'selected' : ''}>Answer Key: SET-${sc}</option>`).join("")}
            </select>
            <div style="display:flex;align-items:center;gap:6px;font-size:12px;">
              <span>Bubble Darkness:</span>
              <input type="range" min="0.20" max="0.60" step="0.02" value="${st.threshold}" onchange="FullExamMod.scanState.threshold=Number(this.value);if(FullExamMod.scanState.img)FullExamMod.runOpticalOmrScan(false)" />
              <b>${Math.round(st.threshold * 100)}%</b>
            </div>
          </div>

          ${!st.img ? `
            <!-- Big Clickable Drop / Upload Zone -->
            <label style="display:block;background:#f8fafc;border:2px dashed #93c5fd;border-radius:14px;padding:28px 16px;text-align:center;cursor:pointer;margin-bottom:14px;">
              <span class="material-icons-round" style="font-size:42px;color:var(--primary);">cloud_upload</span>
              <div style="font-size:15px;font-weight:800;margin-top:6px;color:var(--text);">Yahan Click Karke OMR Sheet Image Upload Karein</div>
              <div style="font-size:12px;color:var(--muted);margin-top:4px;">JPG / PNG Gallery Image select karte hi automatic scan aur score calculate ho jayega</div>
              <input type="file" accept="image/*" style="display:none;" onchange="FullExamMod.handleOmrImageInput(this)" />
            </label>
            <div style="text-align:center;margin-bottom:10px;">
              <button class="btn btn-outline btn-sm" onclick="FullExamMod.downloadSampleFilledPng()">
                <span class="material-icons-round">download</span> Download Sample Filled OMR PNG (Test Karne Ke Liye)
              </button>
            </div>
          ` : `
            ${st.lastResult ? `
              <div class="kpi-grid" style="margin-bottom:12px;">
                <div class="kpi-card"><div class="kpi-label">Detected Set</div><div class="kpi-val">SET-${st.lastResult.set}</div><div class="kpi-sub">${st.lastResult.detectedCount} Bubbles Read</div></div>
                <div class="kpi-card"><div class="kpi-label">Correct ✓</div><div class="kpi-val" style="color:var(--success);">${st.lastResult.correct}</div><div class="kpi-sub">Key Qs: ${st.lastResult.totalKeyQs}</div></div>
                <div class="kpi-card"><div class="kpi-label">Wrong ✕</div><div class="kpi-val" style="color:var(--danger);">${st.lastResult.wrong}</div><div class="kpi-sub">Unattempted: ${st.lastResult.unattempted}</div></div>
                <div class="kpi-card"><div class="kpi-label">Calculated Score</div><div class="kpi-val" style="color:var(--primary);">${st.lastResult.finalScore} / ${exam.totalMarks}</div><div class="kpi-sub">Neg: -${exam.negativeMark || 0}</div></div>
              </div>

              ${st.lastResult.totalKeyQs === 0 ? `
                <div class="banner warn">
                  <span><b>Answer Key Khali Hai:</b> Scanner ne <b>${st.lastResult.detectedCount} bubbles</b> read kar liye hain. Score nikalne ke liye Tab 2 me SET-${st.lastResult.set} ki Answer Key set karein.</span>
                  <button class="btn btn-primary btn-sm" onclick="FullExamMod.activeSet='${st.lastResult.set}';FullExamMod.workspaceTab='paper';app.renderAll()">Set Answer Key →</button>
                </div>
              ` : ""}

              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
                <button class="btn btn-primary" style="flex:1;" onclick="FullExamMod.saveEvaluatedOmrScore()">
                  <span class="material-icons-round">save</span> Save Score to Student Record
                </button>
                <label class="btn btn-success" style="cursor:pointer;">
                  <span class="material-icons-round">upload_file</span> Upload Next OMR
                  <input type="file" accept="image/*" style="display:none;" onchange="FullExamMod.handleOmrImageInput(this)" />
                </label>
                <button class="btn btn-outline" onclick="FullExamMod.resetScanState();app.renderAll()">Clear</button>
              </div>
            ` : ""}

            <div class="grid-2">
              <!-- Right-away Auto-Scanned Visual Result -->
              <div style="border:1px solid var(--border);border-radius:12px;padding:10px;">
                <div style="font-size:12px;font-weight:700;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;">
                  <span>Auto-Scanned OMR Result Overlay</span>
                  <span class="badge b-active">${app.esc(st.fileName)}</span>
                </div>
                <div style="font-size:11px;color:var(--muted);margin-bottom:6px;">
                  <b style="color:#10b981;">Green</b>=Correct • <b style="color:#dc2626;">Red</b>=Wrong • <b style="color:#2563eb;">Blue</b>=Key • <b style="color:#7c3aed;">Purple</b>=Detected
                </div>
                ${st.warpedDataUrl ? `<img src="${st.warpedDataUrl}" style="width:100%;border-radius:8px;border:1px solid var(--border);" />` : `<div style="padding:30px;text-align:center;color:var(--muted);">Scanning...</div>`}
              </div>

              <!-- Optional 4-Corner Fine-Tune Box -->
              <div style="border:1px solid var(--border);border-radius:12px;padding:10px;text-align:center;">
                <div style="font-size:12px;font-weight:700;margin-bottom:6px;">Corner Alignment (Agar Photo Tirchi Ho To Dots Drag Karein)</div>
                <canvas id="omrCornerCanvas" style="max-width:100%;border-radius:8px;touch-action:none;cursor:crosshair;"></canvas>
                <button class="btn btn-outline btn-sm" style="width:100%;margin-top:8px;" onclick="FullExamMod.runOpticalOmrScan(false)">
                  <span class="material-icons-round">refresh</span> Re-Scan After Adjusting Corners
                </button>
              </div>
            </div>
          `}

          <!-- Detected Answers Grid (Verify or Edit Any Bubble Manually) -->
          <details style="margin-top:12px;border:1px solid var(--border);border-radius:10px;padding:10px;" ${st.lastResult ? 'open' : ''}>
            <summary style="cursor:pointer;font-size:12.5px;font-weight:700;color:var(--primary);">
              Scanned Bubbles List & Manual Override (SET-${st.detectedSet})
            </summary>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(168px,1fr));gap:6px;max-height:290px;overflow-y:auto;margin-top:10px;">
              ${Array.from({ length: Number(exam.qCount || 100) }).map((_, i) => {
                const qNum = i + 1;
                const marked = st.detectedAnswers[qNum] || "";
                const key = (((exam.answerKeys || {})[st.detectedSet]) || {})[qNum] || "";
                return `<div style="display:flex;align-items:center;justify-content:space-between;padding:4px 7px;border:1px solid var(--border);border-radius:8px;font-size:11.5px;">
                  <b>Q.${qNum}${key ? `<span style="color:var(--muted);font-weight:500;">(${key})</span>` : ""}</b>
                  <div style="display:flex;gap:3px;">
                    ${["A", "B", "C", "D"].map(opt => `<button class="btn btn-sm ${marked === opt ? (!key ? 'btn-primary' : (opt === key ? 'btn-success' : 'btn-danger')) : 'btn-outline'}" style="padding:2px 6px;" onclick="FullExamMod.toggleManualScanBubble(${qNum},'${opt}')">${opt}</button>`).join("")}
                  </div>
                </div>`;
              }).join("")}
            </div>
            <button class="btn btn-primary btn-sm" style="margin-top:10px;" onclick="FullExamMod.saveEvaluatedOmrScore()">Save Checked Score</button>
          </details>
        </div>

      ` : `
        <!-- ================= SECTION 4: RESULT PUBLISHED CONTROL ================= -->
        <div class="card">
          <div class="card-header">
            <div class="card-title">Result Published Control & Merit List</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${exam.resultPublished
                ? `<button class="btn btn-danger btn-sm" onclick="FullExamMod.toggleResultPublish(false)">Unpublish (Hide Result)</button>`
                : `<button class="btn btn-success btn-sm" onclick="FullExamMod.toggleResultPublish(true)">Publish Final Result to Student App</button>`}
              <button class="btn btn-primary btn-sm" onclick="FullExamMod.printMeritListA4()">Print A4 Merit List</button>
            </div>
          </div>

          <div class="toolbar">
            <button class="btn btn-sm ${FullExamMod.resultGenderFilter === 'ALL' ? 'btn-primary' : 'btn-outline'}" onclick="FullExamMod.resultGenderFilter='ALL';app.renderAll()">All (${merit.length})</button>
            <button class="btn btn-sm ${FullExamMod.resultGenderFilter === 'MALE' ? 'btn-primary' : 'btn-outline'}" onclick="FullExamMod.resultGenderFilter='MALE';app.renderAll()">Male Only</button>
            <button class="btn btn-sm ${FullExamMod.resultGenderFilter === 'FEMALE' ? 'btn-primary' : 'btn-outline'}" onclick="FullExamMod.resultGenderFilter='FEMALE';app.renderAll()">Female Only</button>
          </div>

          <div class="table-wrap"><table>
            <thead><tr><th>Rank</th><th>OMR Sr.</th><th>Roll & Student</th><th>Set</th><th>Score</th><th>Status</th><th>Marksheet & Share</th></tr></thead>
            <tbody>${filteredMerit.map(r => `<tr>
              <td><b style="color:var(--primary);font-size:14px;">#${r.rank}</b></td>
              <td><b>${app.esc(r.stu._serialCode)}</b></td>
              <td><b>${app.esc(r.stu.name)}</b><div style="font-size:11px;color:var(--muted);">Roll: ${app.esc(r.stu.admNo)}</div></td>
              <td>SET-${app.esc(r.set)}</td>
              <td><b>${r.score} / ${r.maxM}</b> (${r.pct}%)</td>
              <td><span class="badge ${r.passed ? 'b-active' : 'b-due'}">${r.passed ? 'PASS' : 'FAIL'}</span></td>
              <td>
                <div style="display:flex;gap:4px;">
                  <button class="btn btn-outline btn-sm" onclick="FullExamMod.printMarksheetA4('${r.stu.id}')">A4 Marksheet</button>
                  <button class="btn btn-success btn-sm" onclick="FullExamMod.shareResultWhatsApp('${r.stu.id}')">WhatsApp</button>
                </div>
              </td>
            </tr>`).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:18px;">Abhi kisi student ka OMR evaluate nahi hua hai. Section 3 (Evaluation & OMR Scanner) me image upload karke scan aur save karein.</td></tr>`}</tbody>
          </table></div>
        </div>
      `}
    `;

    if (FullExamMod.workspaceTab === "evaluate" && FullExamMod.scanState.img) {
      setTimeout(() => FullExamMod.drawCornerCalibrationCanvas(), 40);
    }
  }
});
