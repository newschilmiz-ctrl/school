/* =========================================================================
   MODULE: BIHAR BOARD STYLE OMR SHEET EXAMINATION SYSTEM (modules/omr-exam.js)
   ========================================================================= */
window.OmrExamMod = {
  subTab: "exams",      // exams | key | evaluate
  activeExamId: "",
  activeSet: "A",
  evalStuId: "",
  evalSet: "A",
  evalResponses: {},
  qrScanner: null,

  /* --- Crisp SVG Barcode Generator (No External CDN Needed) --- */
  renderBarcodeSvg(codeText) {
    const str = String(codeText || "2026001");
    let bars = "";
    let x = 4;
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      for (let b = 0; b < 4; b++) {
        const w = ((code >> b) & 1) ? 2.6 : 1.2;
        if (b % 2 === 0) {
          bars += `<rect x="${x}" y="2" width="${w}" height="32" fill="#0f172a"/>`;
        }
        x += w + 1.3;
      }
    }
    return `<svg width="${Math.max(130, x + 4)}" height="38" viewBox="0 0 ${Math.max(130, x + 4)} 38" xmlns="http://www.w3.org/2000/svg">${bars}</svg>`;
  },

  /* --- Create New OMR Offline Exam --- */
  openCreateOmrModal() {
    if (!EduSaaS.canWrite()) return;
    const batches = Object.values(EduSaaS.data.batches || {});
    const courses = Object.values(EduSaaS.data.courses || {});
    EduSaaS.modal("Create OMR Sheet Examination", `
      <div class="form-grid">
        <div class="form-group full"><label>Exam Title *</label><input class="input" id="omrTitle" placeholder="Bihar Board Inter Sent-Up / Weekly OMR Test" /></div>
        <div class="form-group"><label>Board / Header Title</label><input class="input" id="omrBoardTitle" value="बिहार विद्यालय परीक्षा , समिति" /></div>
        <div class="form-group"><label>Batch *</label>
          <select id="omrBatch">${batches.map(b => `<option value="${EduSaaS.esc(b.name)}">${EduSaaS.esc(b.name)}</option>`).join("") || '<option value="Morning Batch">Morning Batch</option>'}</select>
        </div>
        <div class="form-group"><label>Subject *</label><input class="input" id="omrSubject" value="GEOGRAPHY" placeholder="e.g., GEOGRAPHY / PHYSICS" /></div>
        <div class="form-group"><label>Subject Code (विषय कोड)</label><input class="input" id="omrSubCode" value="320" /></div>
        <div class="form-group"><label>Exam Shift (पाली)</label>
          <select id="omrShift"><option value="FIRST">FIRST (प्रथम पाली)</option><option value="SECOND">SECOND (द्वितीय पाली)</option></select>
        </div>
        <div class="form-group"><label>Exam Date (परीक्षा की तिथि)</label><input type="date" class="input" id="omrDate" value="${EduSaaS.today()}" /></div>
        <div class="form-group"><label>Total Objective Questions</label>
          <select id="omrQCount"><option value="100" selected>100 Questions (5 Columns × 20)</option><option value="50">50 Questions</option></select>
        </div>
        <div class="form-group"><label>Total Marks (MARKS)</label><input type="number" class="input" id="omrMarks" value="100" /></div>
        <div class="form-group"><label>Negative Marking (per wrong)</label><input type="number" step="0.05" class="input" id="omrNeg" value="0" /></div>
        <div class="form-group"><label>Question Set Code Mode</label>
          <select id="omrSetMode">
            <option value="ROTATE">Auto-Rotate Sets (A, B, C, D...) per Student</option>
            <option value="BLANK">Keep Set Bubble Blank (Student Fills)</option>
            <option value="SET-A">Fixed SET-A</option>
            <option value="SET-B">Fixed SET-B</option>
            <option value="SET-C">Fixed SET-C</option>
          </select>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="OmrExamMod.saveOmrExam()">Create OMR Exam</button>
      </div>
    `);
  },

  saveOmrExam() {
    const title = document.getElementById("omrTitle").value.trim();
    const subject = document.getElementById("omrSubject").value.trim();
    if (!title || !subject) return EduSaaS.toast("Exam Title aur Subject zaroori hain");

    const id = "OMR_" + Date.now();
    const payload = {
      id,
      title,
      boardTitle: document.getElementById("omrBoardTitle").value.trim() || "बिहार विद्यालय परीक्षा , समिति",
      batch: document.getElementById("omrBatch").value,
      subject: subject.toUpperCase(),
      subjectCode: document.getElementById("omrSubCode").value.trim() || "320",
      shift: document.getElementById("omrShift").value,
      examDate: document.getElementById("omrDate").value || EduSaaS.today(),
      qCount: Number(document.getElementById("omrQCount").value || 100),
      totalMarks: Number(document.getElementById("omrMarks").value || 100),
      negativeMark: Number(document.getElementById("omrNeg").value || 0),
      setMode: document.getElementById("omrSetMode").value,
      answerKeys: { A: {}, B: {}, C: {}, D: {} }
    };

    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/omrExams/${id}`).set(payload).then(() => {
      this.activeExamId = id;
      EduSaaS.log("OMR_EXAM_CREATED", `${title} (${payload.batch})`);
      EduSaaS.closeModal();
      EduSaaS.toast("OMR Examination created!");
    });
  },

  /* --- Build Single A4 Page HTML Matching Exact Bihar Board OMR Image --- */
  buildSingleOmrPageHtml(exam, stu, idx, prefillKeyMap = null, forcedSetLetter = "") {
    const m = EduSaaS.tenantMeta;
    const sets = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
    let chosenSet = forcedSetLetter;
    if (!chosenSet) {
      if (exam.setMode === "ROTATE") chosenSet = sets[idx % 4];
      else if (exam.setMode && exam.setMode.startsWith("SET-")) chosenSet = exam.setMode.replace("SET-", "");
    }

    const omrSerial = `2026-${String(849201 + idx)}`;
    const regNo = stu.regNo || `2651${String(idx + 1).padStart(4, "0")}`;
    const rollNo = stu.admNo || String(26001 + idx);
    const barcodeSvg = this.renderBarcodeSvg(rollNo);
    const qCount = Number(exam.qCount || 100);
    const rowsPerCol = 20;
    const numCols = Math.ceil(qCount / rowsPerCol);

    // Timing marks (left and right black optical scanner bars)
    const timingBars = Array.from({ length: 46 }).map(() =>
      `<div style="width:7px;height:3.2mm;background:#0f172a;margin-bottom:2.3mm;"></div>`
    ).join("");

    // Left SET-A to SET-J vertical list
    const setRowsHtml = sets.map(letter => {
      const isFilled = chosenSet === letter;
      return `<div style="display:flex;align-items:center;justify-content:space-between;padding:2.2mm 3mm;font-size:10px;font-weight:700;">
        <span>SET-${letter}</span>
        <span style="width:15px;height:15px;border-radius:50%;border:1.3px solid #b91c1c;display:inline-flex;align-items:center;justify-content:center;font-size:8.5px;${isFilled ? 'background:#0f172a;color:#0f172a;border-color:#0f172a;' : 'color:#b91c1c;'}">${letter}</span>
      </div>`;
    }).join("");

    // 5 Columns of 20 Questions (1-20, 21-40, 41-60, 61-80, 81-100)
    let colsHtml = "";
    for (let c = 0; c < numCols; c++) {
      let qRows = "";
      for (let r = 1; r <= rowsPerCol; r++) {
        const qNum = c * rowsPerCol + r;
        if (qNum > qCount) break;
        const ansKey = prefillKeyMap ? (prefillKeyMap[qNum] || "") : "";
        const bubbles = ["A", "B", "C", "D"].map(opt => {
          const filled = ansKey === opt;
          return `<span style="width:14px;height:14px;border-radius:50%;border:1.2px solid #b91c1c;display:inline-flex;align-items:center;justify-content:center;font-size:8px;font-weight:700;${filled ? 'background:#0f172a;color:#0f172a;border-color:#0f172a;' : 'color:#b91c1c;'}">${opt}</span>`;
        }).join("");

        qRows += `<div style="display:flex;align-items:center;justify-content:space-between;padding:1.25mm 2mm;border-bottom:0.5px solid #fee2e2;">
          <span style="width:18px;font-size:9.5px;font-weight:700;color:#b91c1c;text-align:right;margin-right:3px;">${qNum}</span>
          <div style="display:flex;gap:3px;">${bubbles}</div>
        </div>`;
      }

      colsHtml += `<div style="flex:1;border-right:${c < numCols - 1 ? '1.3px solid #dc2626' : 'none'};">
        <div style="display:flex;justify-content:space-between;padding:1.5mm 2mm;background:#fff7ed;border-bottom:1.2px solid #dc2626;font-size:9px;font-weight:800;color:#b91c1c;">
          <span>No.</span><span style="letter-spacing:4px;">A B C D</span>
        </div>
        ${qRows}
      </div>`;
    }

    return `
      <div class="omr-a4-page" style="width:210mm;height:286mm;padding:4mm 3mm;background:#fff;color:#0f172a;font-family:Inter,'Noto Sans Devanagari',sans-serif;display:flex;justify-content:space-between;box-sizing:border-box;page-break-after:always;position:relative;">
        
        <!-- Left Optical Timing Track -->
        <div style="width:9px;display:flex;flex-direction:column;justify-content:space-between;padding-top:4mm;">${timingBars}</div>

        <!-- Center Main OMR Body -->
        <div style="flex:1;margin:0 3mm;display:flex;flex-direction:column;justify-content:space-between;">
          
          <!-- Top Header + OMR No -->
          <div>
            <div style="text-align:center;position:relative;margin-bottom:2mm;">
              <div style="font-size:21px;font-weight:800;color:#c2410c;letter-spacing:0.5px;">${EduSaaS.esc(exam.boardTitle)}</div>
              <div style="font-size:10.5px;font-weight:700;color:#475569;">${EduSaaS.esc(m.name)} • ${EduSaaS.esc(m.city || '')}</div>
              <div style="position:absolute;right:0;top:2px;font-size:10px;font-weight:800;color:#1e293b;">OMR NO: ${omrSerial}</div>
            </div>

            <!-- Student Details + Barcode + Corner-Bracket Photo + QR Code -->
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:2.5mm;">
              
              <!-- Left 7 Fields -->
              <div style="flex:1;">
                <div style="text-align:center;margin-bottom:2mm;">${barcodeSvg}</div>
                <div style="display:grid;grid-template-columns:1.15fr 1fr;gap:4px 10px;font-size:10.5px;line-height:1.65;">
                  <div><b style="color:#c2410c;">1. परीक्षार्थी का नाम:-</b> <b>${EduSaaS.esc((stu.name || 'STUDENT NAME').toUpperCase())}</b></div>
                  <div><b style="color:#c2410c;">5. पंजीयन सं:-</b> <b>${EduSaaS.esc(regNo)}</b></div>
                  <div><b style="color:#c2410c;">2. रोल नं:-</b> <b>${EduSaaS.esc(rollNo)}</b></div>
                  <div><b style="color:#c2410c;">6. पाली:-</b> <b>${EduSaaS.esc(exam.shift || 'FIRST')}</b></div>
                  <div><b style="color:#c2410c;">3. विषय कोड:-</b> <b>${EduSaaS.esc(exam.subjectCode || '320')}</b></div>
                  <div><b style="color:#c2410c;">7. परीक्षा की तिथि:-</b> <b>${EduSaaS.formatDMY(exam.examDate)}</b></div>
                  <div style="grid-column:1 / -1;"><b style="color:#c2410c;">4. विषय:-</b> <b>${EduSaaS.esc(exam.subject)}</b></div>
                </div>
              </div>

              <!-- Right Photo Frame & QR Code -->
              <div style="display:flex;flex-direction:column;align-items:center;gap:4px;width:27mm;">
                <div style="width:24mm;height:27mm;border:1.5px solid #0f172a;padding:2px;position:relative;display:flex;align-items:center;justify-content:center;background:#f8fafc;">
                  ${stu.photoUrl
                    ? `<img src="${EduSaaS.esc(stu.photoUrl)}" style="width:100%;height:100%;object-fit:cover;"/>`
                    : `<span style="font-size:9px;color:#64748b;font-weight:700;">&lt;&lt;photo&gt;&gt;</span>`}
                </div>
                <div class="omr-qr-slot" data-qr="OMR:${exam.id}|STU:${stu.id}|ROLL:${rollNo}|SET:${chosenSet || 'A'}"></div>
              </div>
            </div>

            <!-- 3 Middle Boxes: Marking Method | Instruction | MARKS -->
            <div style="display:grid;grid-template-columns:1.15fr 1.6fr 0.7fr;gap:6px;margin-bottom:2.5mm;">
              <div style="border:1.2px solid #dc2626;border-radius:4px;padding:4px 6px;font-size:8.5px;">
                <div style="font-weight:800;color:#b91c1c;border-bottom:0.8px solid #fecaca;padding-bottom:2px;margin-bottom:3px;">गोला भरने का तरीका (Marking Method):</div>
                <div style="display:flex;align-items:center;gap:5px;margin-bottom:2px;">
                  <span style="color:#dc2626;font-weight:700;">गलत (Wrong):</span>
                  <span style="border:1px solid #b91c1c;border-radius:50%;width:12px;height:12px;display:inline-flex;align-items:center;justify-content:center;font-size:8px;">✕</span>
                  <span style="border:1px solid #b91c1c;border-radius:50%;width:12px;height:12px;display:inline-flex;align-items:center;justify-content:center;font-size:8px;">✓</span>
                  <span style="border:1px solid #b91c1c;border-radius:50%;width:12px;height:12px;display:inline-flex;align-items:center;justify-content:center;font-size:8px;">•</span>
                </div>
                <div style="display:flex;align-items:center;gap:5px;">
                  <span style="color:#059669;font-weight:700;">सही (Correct):</span>
                  <span style="border:1px solid #b91c1c;border-radius:50%;width:12px;height:12px;display:inline-flex;align-items:center;justify-content:center;font-size:7px;color:#b91c1c;">A</span>
                  <span style="border:1px solid #b91c1c;border-radius:50%;width:12px;height:12px;display:inline-flex;align-items:center;justify-content:center;font-size:7px;color:#b91c1c;">B</span>
                  <span style="border:1px solid #0f172a;background:#0f172a;border-radius:50%;width:12px;height:12px;display:inline-block;"></span>
                  <span style="border:1px solid #b91c1c;border-radius:50%;width:12px;height:12px;display:inline-flex;align-items:center;justify-content:center;font-size:7px;color:#b91c1c;">D</span>
                </div>
              </div>

              <div style="border:1.2px solid #dc2626;border-radius:4px;padding:5px 8px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:9.5px;font-weight:700;color:#b91c1c;line-height:1.4;">
                निर्देश: परीक्षार्थी अपना प्रश्न पत्र सेट कोड नीचे (क्र. 10) में अवश्य भरें, अन्यथा परिणाम अमान्य हो सकता है!
              </div>

              <div style="border:1.2px solid #dc2626;border-radius:4px;display:flex;flex-direction:column;justify-content:space-between;text-align:center;">
                <div style="font-size:9.5px;font-weight:800;color:#b91c1c;border-bottom:1px solid #dc2626;padding:2px;">MARKS</div>
                <div style="font-size:15px;font-weight:800;padding:4px;">${exam.totalMarks || 100}</div>
              </div>
            </div>
          </div>

          <!-- Bottom Main OMR Bubble Grid -->
          <div style="border:1.5px solid #dc2626;border-radius:4px;overflow:hidden;flex:1;display:flex;flex-direction:column;">
            <!-- Orange Header Bar -->
            <div style="background:#ea580c;color:#fff;display:flex;font-size:10.5px;font-weight:800;padding:4px 8px;">
              <div style="width:34mm;">10. प्रश्न पत्र सेट कोड</div>
              <div style="flex:1;text-align:center;">वस्तुनिष्ठ प्रश्नों के उत्तर (For answering objective questions)</div>
            </div>

            <!-- Grid Columns: Left Side-Label + SET A-J + 5 Answer Columns -->
            <div style="display:flex;flex:1;">
              <!-- Vertical Institute Strip -->
              <div style="width:7mm;border-right:1px solid #dc2626;display:flex;align-items:center;justify-content:center;background:#fff7ed;">
                <div style="writing-mode:vertical-rl;transform:rotate(180deg);font-size:9px;font-weight:800;color:#c2410c;letter-spacing:1px;white-space:nowrap;">
                  EXAMINATION OMR SHEET • ${EduSaaS.esc((m.name || 'INSTITUTE').toUpperCase())}
                </div>
              </div>

              <!-- SET-A to SET-J Column -->
              <div style="width:27mm;border-right:1.5px solid #dc2626;display:flex;flex-direction:column;justify-content:space-between;background:#fff;">
                <div>${setRowsHtml}</div>
                <div style="text-align:center;font-weight:800;font-size:10.5px;padding:4px;border-top:1px solid #fecaca;">
                  SET: ${chosenSet || '___'}
                </div>
              </div>

              <!-- 5 Columns of Objective Bubbles -->
              <div style="flex:1;display:flex;">${colsHtml}</div>
            </div>
          </div>

        </div>

        <!-- Right Optical Timing Track -->
        <div style="width:9px;display:flex;flex-direction:column;justify-content:space-between;padding-top:4mm;">${timingBars}</div>
      </div>
    `;
  },

  /* --- Print Batch Pre-filled OMR Sheets or Blank Sample --- */
  printOmrSheets(examId, mode = "batch") {
    const exam = (EduSaaS.data.omrExams || {})[examId];
    if (!exam) return;

    let pagesHtml = "";
    if (mode === "answer_key") {
      const keyMap = (exam.answerKeys || {})[this.activeSet] || {};
      const dummyMaster = { id: "KEY", name: `ANSWER KEY (SET-${this.activeSet})`, admNo: "MASTER", regNo: "KEY-2026" };
      pagesHtml = this.buildSingleOmrPageHtml(exam, dummyMaster, 0, keyMap, this.activeSet);
    } else if (mode === "blank") {
      const blankStu = { id: "BLANK", name: "______________________", admNo: "________", regNo: "__________" };
      pagesHtml = this.buildSingleOmrPageHtml(exam, blankStu, 0, null, "");
    } else {
      const stus = Object.values(EduSaaS.data.students || {}).filter(s => s.status === "Active" && s.batch === exam.batch);
      if (!stus.length) return EduSaaS.toast(`Batch "${exam.batch}" me koi active student nahi hai.`);
      pagesHtml = stus.map((s, idx) => this.buildSingleOmrPageHtml(exam, s, idx, null, "")).join("");
    }

    EduSaaS.printA4(pagesHtml);
    setTimeout(() => {
      document.querySelectorAll(".omr-qr-slot").forEach(slot => {
        new QRCode(slot, { text: slot.dataset.qr, width: 52, height: 52 });
      });
    }, 80);
  },

  /* --- Save Answer Key for Set A/B/C/D --- */
  setKeyBubble(examId, setLetter, qNum, opt) {
    const path = `${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/omrExams/${examId}/answerKeys/${setLetter}/${qNum}`;
    const cur = (((EduSaaS.data.omrExams || {})[examId] || {}).answerKeys || {})[setLetter]?.[qNum];
    EduSaaS.db.ref(path).set(cur === opt ? null : opt);
  },

  /* --- Camera QR Scan for Instant Student OMR Evaluation --- */
  scanStudentOmrQr() {
    EduSaaS.modal("Scan Student OMR QR Code", `
      <div id="omrQrReader" style="width:100%;border-radius:10px;overflow:hidden;"></div>
      <div style="display:flex;justify-content:flex-end;margin-top:10px;">
        <button class="btn btn-danger btn-sm" onclick="OmrExamMod.stopOmrQr()">Close Camera</button>
      </div>
    `, "420px");

    setTimeout(() => {
      if (typeof Html5Qrcode === "undefined") return;
      this.qrScanner = new Html5Qrcode("omrQrReader");
      this.qrScanner.start({ facingMode: "environment" }, { fps: 10, qrbox: 220 }, (txt) => {
        // Expected: OMR:OMR_123|STU:STU_456|ROLL:26001|SET:C
        const parts = {};
        txt.split("|").forEach(p => { const [k, v] = p.split(":"); if (k && v) parts[k] = v; });
        if (parts.OMR) this.activeExamId = parts.OMR;
        if (parts.STU) this.evalStuId = parts.STU;
        if (parts.SET) this.evalSet = parts.SET;
        this.evalResponses = {};
        this.stopOmrQr();
        EduSaaS.toast(`Loaded OMR Sheet (Set-${this.evalSet})`);
        EduSaaS.renderAll();
      }).catch(() => {});
    }, 200);
  },

  stopOmrQr() {
    if (this.qrScanner) { this.qrScanner.stop().catch(() => {}); this.qrScanner = null; }
    EduSaaS.closeModal();
  },

  toggleStudentResp(qNum, opt) {
    this.evalResponses[qNum] = this.evalResponses[qNum] === opt ? "" : opt;
    EduSaaS.renderAll();
  },

  calculateAndPublishOmrScore() {
    const exam = (EduSaaS.data.omrExams || {})[this.activeExamId];
    if (!exam || !this.evalStuId) return EduSaaS.toast("Exam aur Student select karein");
    const keyMap = ((exam.answerKeys || {})[this.evalSet]) || {};
    const qCount = Number(exam.qCount || 100);
    const markPerQ = Number(exam.totalMarks || 100) / qCount;
    const neg = Number(exam.negativeMark || 0);

    let correct = 0, wrong = 0, score = 0;
    for (let i = 1; i <= qCount; i++) {
      const given = this.evalResponses[i];
      const key = keyMap[i];
      if (!given || !key) continue;
      if (given === key) { correct++; score += markPerQ; }
      else { wrong++; score -= neg; }
    }
    score = Math.max(0, Math.round(score * 100) / 100);

    const tid = EduSaaS.session.tenantId;
    // Save in both omrResults and shared results node (auto-syncs to Student App Marksheet!)
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/omrExams/${exam.id}/submissions/${this.evalStuId}`).set({
      set: this.evalSet, correct, wrong, score, responses: this.evalResponses, checkedAt: EduSaaS.nowStamp()
    });
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/exams/${exam.id}`).set({
      id: exam.id, name: `${exam.title} (OMR)`, batch: exam.batch, subject: exam.subject,
      date: exam.examDate, totalMarks: exam.totalMarks, passMarks: Math.round(exam.totalMarks * 0.33), published: true
    });
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/results/${exam.id}/${this.evalStuId}`).set(score).then(() => {
      EduSaaS.log("OMR_EVALUATED", `Checked OMR for ${this.evalStuId}: ${score}/${exam.totalMarks}`);
      EduSaaS.toast(`Score Published: ${score}/${exam.totalMarks} (Correct: ${correct}, Wrong: ${wrong})`);
    });
  }
};

/* Register OMR Sheet Exam System Module in Coaching Admin */
EduSaaS.registerModule({
  id: "omrexam",
  title: "OMR Sheet Exam System",
  shortTitle: "OMR Exam",
  icon: "grid_on",
  featureKey: "omr_generator",
  order: 11,

  render(el, app) {
    const exams = Object.values(app.data.omrExams || {}).reverse();
    if (!OmrExamMod.activeExamId && exams[0]) OmrExamMod.activeExamId = exams[0].id;
    const curExam = (app.data.omrExams || {})[OmrExamMod.activeExamId];

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Bihar Board Style OMR Sheet Examination System</div>
            <div style="font-size:12px;color:var(--muted);">Pre-filled Student Details + Barcode + QR Code + 100-Bubble A4 Print & Auto Evaluation</div>
          </div>
          <button class="btn btn-primary btn-sm" onclick="OmrExamMod.openCreateOmrModal()">+ Create OMR Exam</button>
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">
          <button class="btn ${OmrExamMod.subTab === 'exams' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="OmrExamMod.subTab='exams';app.renderAll()">1. OMR Exams & Batch Print</button>
          <button class="btn ${OmrExamMod.subTab === 'key' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="OmrExamMod.subTab='key';app.renderAll()">2. Set Answer Key (SET A–D)</button>
          <button class="btn ${OmrExamMod.subTab === 'evaluate' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="OmrExamMod.subTab='evaluate';app.renderAll()">3. OMR Checking & Result</button>
        </div>

        ${OmrExamMod.subTab === "exams" ? `
          <div class="table-wrap"><table>
            <thead><tr><th>Exam Title</th><th>Batch & Subject</th><th>Code / Shift</th><th>Date</th><th>Qs / Marks</th><th>Print A4 OMR Sheets</th></tr></thead>
            <tbody>${exams.map(ex => `<tr>
              <td><b>${app.esc(ex.title)}</b></td>
              <td>${app.esc(ex.batch)} • <b>${app.esc(ex.subject)}</b></td>
              <td>Code: ${app.esc(ex.subjectCode)} (${app.esc(ex.shift)})</td>
              <td>${app.formatDMY(ex.examDate)}</td>
              <td>${ex.qCount} Qs / ${ex.totalMarks} M</td>
              <td>
                <div style="display:flex;gap:4px;flex-wrap:wrap;">
                  <button class="btn btn-primary btn-sm" onclick="OmrExamMod.printOmrSheets('${ex.id}','batch')">Batch Pre-Filled A4</button>
                  <button class="btn btn-outline btn-sm" onclick="OmrExamMod.printOmrSheets('${ex.id}','blank')">Blank A4</button>
                  <button class="btn btn-success btn-sm" onclick="OmrExamMod.activeExamId='${ex.id}';OmrExamMod.subTab='key';app.renderAll()">Answer Key</button>
                </div>
              </td>
            </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:18px;">Click "+ Create OMR Exam" to generate Bihar Board style A4 OMR sheets.</td></tr>`}</tbody>
          </table></div>
        ` : !curExam ? `<div style="color:var(--muted);font-size:13px;">Pehle ek OMR Exam create karein.</div>` : OmrExamMod.subTab === "key" ? `
          <div class="toolbar">
            <select onchange="OmrExamMod.activeExamId=this.value;app.renderAll()">
              ${exams.map(ex => `<option value="${ex.id}" ${ex.id === curExam.id ? 'selected' : ''}>${app.esc(ex.title)}</option>`).join("")}
            </select>
            <select onchange="OmrExamMod.activeSet=this.value;app.renderAll()">
              ${["A", "B", "C", "D"].map(s => `<option value="${s}" ${OmrExamMod.activeSet === s ? 'selected' : ''}>Question Set-${s}</option>`).join("")}
            </select>
            <button class="btn btn-success btn-sm" onclick="OmrExamMod.printOmrSheets('${curExam.id}','answer_key')">
              <span class="material-icons-round">print</span> Print Filled Answer Key OMR (SET-${OmrExamMod.activeSet})
            </button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:8px;max-height:380px;overflow-y:auto;">
            ${Array.from({ length: Number(curExam.qCount || 100) }).map((_, i) => {
              const qNum = i + 1;
              const curAns = (((curExam.answerKeys || {})[OmrExamMod.activeSet]) || {})[qNum] || "";
              return `<div style="display:flex;align-items:center;justify-content:space-between;padding:5px 8px;border:1px solid var(--border);border-radius:8px;font-size:12px;">
                <b>Q.${qNum}</b>
                <div style="display:flex;gap:3px;">
                  ${["A", "B", "C", "D"].map(opt => `<button class="btn btn-sm ${curAns === opt ? 'btn-primary' : 'btn-outline'}" style="padding:2px 7px;" onclick="OmrExamMod.setKeyBubble('${curExam.id}','${OmrExamMod.activeSet}',${qNum},'${opt}')">${opt}</button>`).join("")}
                </div>
              </div>`;
            }).join("")}
          </div>
        ` : `
          <div class="toolbar">
            <button class="btn btn-warning btn-sm" onclick="OmrExamMod.scanStudentOmrQr()"><span class="material-icons-round">qr_code_scanner</span> Scan OMR QR</button>
            <select onchange="OmrExamMod.activeExamId=this.value;app.renderAll()">
              ${exams.map(ex => `<option value="${ex.id}" ${ex.id === curExam.id ? 'selected' : ''}>${app.esc(ex.title)}</option>`).join("")}
            </select>
            <select onchange="OmrExamMod.evalStuId=this.value;OmrExamMod.evalResponses={};app.renderAll()">
              <option value="">-- Select Student --</option>
              ${Object.values(app.data.students || {}).filter(s => s.batch === curExam.batch && s.status === "Active").map(s =>
                `<option value="${s.id}" ${OmrExamMod.evalStuId === s.id ? 'selected' : ''}>${app.esc(s.admNo)} — ${app.esc(s.name)}</option>`
              ).join("")}
            </select>
            <select onchange="OmrExamMod.evalSet=this.value;app.renderAll()">
              ${["A", "B", "C", "D"].map(s => `<option value="${s}" ${OmrExamMod.evalSet === s ? 'selected' : ''}>Set-${s}</option>`).join("")}
            </select>
            <button class="btn btn-primary btn-sm" onclick="OmrExamMod.calculateAndPublishOmrScore()">Calculate & Publish Result</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:8px;max-height:360px;overflow-y:auto;">
            ${Array.from({ length: Number(curExam.qCount || 100) }).map((_, i) => {
              const qNum = i + 1;
              const marked = OmrExamMod.evalResponses[qNum] || "";
              return `<div style="display:flex;align-items:center;justify-content:space-between;padding:5px 8px;border:1px solid var(--border);border-radius:8px;font-size:12px;">
                <b>Q.${qNum}</b>
                <div style="display:flex;gap:3px;">
                  ${["A", "B", "C", "D"].map(opt => `<button class="btn btn-sm ${marked === opt ? 'btn-success' : 'btn-outline'}" style="padding:2px 7px;" onclick="OmrExamMod.toggleStudentResp(${qNum},'${opt}')">${opt}</button>`).join("")}
                </div>
              </div>`;
            }).join("")}
          </div>
        `}
      </div>
    `;
  }
});
