/* =========================================================================
   MODULE: COMPLETE OMR EXAMINATION SYSTEM (MATCHING OmrViewModel.kt)
   Includes: Exam Config (Watermark Logo, Bonus/Neg Marks, Subjective),
   Bihar Board A4 OMR Print, Admit Cards, 50-per-page Desk Slips,
   Set-wise AnswerKey, QR ScanResult Evaluation & Subjective Result Publish
   ========================================================================= */
window.OmrExamMod = {
  subTab: "exams",        // exams | key | evaluate | subjective_publish
  activeExamId: "",
  activeSet: "A",
  evalStuId: "",
  evalSet: "A",
  evalAnswers: {},        // qIndex (0-based) -> 0(A), 1(B), 2(C), 3(D)
  qrScanner: null,

  /* --- 1. BARCODE SVG GENERATOR (Roll No / Registration No) --- */
  renderBarcodeSvg(codeText) {
    const str = String(codeText || "260001");
    let bars = "";
    let x = 4;
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      for (let b = 0; b < 4; b++) {
        const w = ((code >> b) & 1) ? 2.5 : 1.2;
        if (b % 2 === 0) {
          bars += `<rect x="${x}" y="2" width="${w}" height="30" fill="#0f172a"/>`;
        }
        x += w + 1.3;
      }
    }
    const totalW = Math.max(125, x + 4);
    return `<svg width="${totalW}" height="36" viewBox="0 0 ${totalW} 36" xmlns="http://www.w3.org/2000/svg">${bars}</svg>`;
  },

  /* --- 2. ROLL NO & REGISTRATION NO FORMATTER (YY + 0001 & YY + Random2 + 0001) --- */
  getStudentExamCodes(stu, idx) {
    const yy = String(new Date().getFullYear()).slice(-2);
    const seq = String(idx + 1).padStart(4, "0");
    const rollNo = stu.admNo && /^\d{6}$/.test(stu.admNo) ? stu.admNo : (stu.admNo || `${yy}${seq}`);
    const regNo = stu.regNo || `${yy}${51 + (idx % 48)}${seq}`;
    return { rollNo, regNo };
  },

  /* --- 3. CREATE / EDIT EXAM MODAL (All Fields from OmrViewModel.createExam) --- */
  openExamModal(editId = "") {
    if (!EduSaaS.canWrite()) return;
    const ex = editId ? (EduSaaS.data.omrExams || {})[editId] : null;
    const batches = Object.values(EduSaaS.data.batches || {});
    const instLogo = EduSaaS.tenantMeta.logoUrl || "";

    EduSaaS.modal(ex ? `Edit OMR Exam — ${ex.name}` : "Create OMR Examination", `
      <input type="hidden" id="omrEditId" value="${EduSaaS.esc(editId)}" />
      <div class="form-grid">
        <div class="form-group"><label>Exam Name *</label><input class="input" id="omrName" value="${EduSaaS.esc(ex ? ex.name : '')}" placeholder="Sent-Up / Monthly Test" /></div>
        <div class="form-group"><label>Subject *</label><input class="input" id="omrSubject" value="${EduSaaS.esc(ex ? ex.subject : 'GEOGRAPHY')}" /></div>
        <div class="form-group"><label>Board / OMR Header Title</label><input class="input" id="omrTitle" value="${EduSaaS.esc(ex ? ex.title : 'बिहार विद्यालय परीक्षा , समिति')}" /></div>
        <div class="form-group"><label>Target Batch *</label>
          <select id="omrBatch">${batches.map(b => `<option value="${EduSaaS.esc(b.name)}" ${ex && ex.batch === b.name ? 'selected' : ''}>${EduSaaS.esc(b.name)}</option>`).join("") || '<option value="Morning Batch">Morning Batch</option>'}</select>
        </div>
        <div class="form-group"><label>Exam Date *</label><input type="date" class="input" id="omrDate" value="${ex ? ex.date : EduSaaS.today()}" /></div>
        <div class="form-group"><label>Exam Schedule / Shift</label><input class="input" id="omrSchedule" value="${EduSaaS.esc(ex ? ex.examSchedule : 'FIRST SHIFT (09:30 AM - 12:45 PM)')}" /></div>

        <div class="form-group"><label>Template Type</label>
          <select id="omrTemplate">
            <option value="Standard" ${!ex || ex.templateType === 'Standard' ? 'selected' : ''}>Standard (100 Questions)</option>
            <option value="50-Questions" ${ex && ex.templateType === '50-Questions' ? 'selected' : ''}>50-Questions OMR</option>
          </select>
        </div>
        <div class="form-group"><label>Subject Code</label><input class="input" id="omrSubCode" value="${EduSaaS.esc(ex ? ex.subjectCode : '320')}" /></div>

        <div class="form-group"><label>Marks Per Question</label><input type="number" step="0.25" class="input" id="omrMarksPerQ" value="${ex ? ex.marksPerQuestion : 1}" /></div>
        <div class="form-group"><label>Negative Marks (per wrong)</label><input type="number" step="0.05" class="input" id="omrNegMarks" value="${ex ? ex.negativeMarks : 0}" /></div>
        <div class="form-group"><label>Pass Marks</label><input type="number" class="input" id="omrPassMarks" value="${ex ? ex.passMarks : 30}" /></div>
        <div class="form-group"><label>Bonus Marks (Grace)</label><input type="number" step="0.5" class="input" id="omrBonusMarks" value="${ex ? ex.bonusMarks : 0}" /></div>

        <!-- Watermark Logo Configuration -->
        <div class="form-group full"><label>Watermark / Header Logo URL (Auto-filled from Institute Logo)</label>
          <input class="input" id="omrLogoUrl" value="${EduSaaS.esc(ex ? ex.logoUrl : instLogo)}" placeholder="https://..." />
        </div>
        <div class="form-group"><label>Logo Position</label>
          <select id="omrLogoPos">
            <option value="Center" ${!ex || ex.logoPosition === 'Center' ? 'selected' : ''}>Center Watermark</option>
            <option value="Left" ${ex && ex.logoPosition === 'Left' ? 'selected' : ''}>Left Header</option>
            <option value="Right" ${ex && ex.logoPosition === 'Right' ? 'selected' : ''}>Right Header</option>
          </select>
        </div>
        <div class="form-group"><label>Logo Opacity (0.05 - 1.0) & Size (px)</label>
          <div style="display:flex;gap:6px;">
            <input type="number" step="0.05" min="0.05" max="1" class="input" id="omrLogoOpacity" value="${ex ? ex.logoOpacity : 0.15}" />
            <input type="number" class="input" id="omrLogoSize" value="${ex ? ex.logoSize : 160}" />
          </div>
        </div>

        <!-- Subjective & Admit Card Toggles -->
        <div class="form-group">
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input type="checkbox" id="omrHasSubj" ${ex && ex.hasSubjective ? 'checked' : ''} onchange="document.getElementById('omrSubjMaxWrap').style.display=this.checked?'block':'none'" />
            <span>Include Subjective Marks</span>
          </label>
        </div>
        <div class="form-group" id="omrSubjMaxWrap" style="display:${ex && ex.hasSubjective ? 'block' : 'none'};">
          <label>Subjective Max Marks</label>
          <input type="number" class="input" id="omrSubjMax" value="${ex ? ex.subjectiveMaxMarks : 50}" />
        </div>
        <div class="form-group full">
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input type="checkbox" id="omrGenAdmit" ${!ex || ex.generateAdmitCard !== false ? 'checked' : ''} />
            <span>Enable Admit Card & 50-per-page Hall Desk Slips Generation</span>
          </label>
        </div>
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="OmrExamMod.saveExam()">Save Exam</button>
      </div>
    `);
  },

  saveExam() {
    const name = document.getElementById("omrName").value.trim();
    const subject = document.getElementById("omrSubject").value.trim().toUpperCase();
    if (!name || !subject) return EduSaaS.toast("Exam Name aur Subject zaroori hain");

    const editId = document.getElementById("omrEditId").value;
    const id = editId || String(Date.now());
    const existing = editId ? (EduSaaS.data.omrExams || {})[editId] : null;
    const templateType = document.getElementById("omrTemplate").value;
    const numQuestions = templateType === "50-Questions" ? 50 : 100;

    const payload = {
      id,
      name,
      subject,
      subjectCode: document.getElementById("omrSubCode").value.trim() || "320",
      title: document.getElementById("omrTitle").value.trim() || "बिहार विद्यालय परीक्षा , समिति",
      batch: document.getElementById("omrBatch").value,
      date: document.getElementById("omrDate").value || EduSaaS.today(),
      examSchedule: document.getElementById("omrSchedule").value.trim(),
      templateType,
      numQuestions,
      marksPerQuestion: Number(document.getElementById("omrMarksPerQ").value || 1),
      negativeMarks: Number(document.getElementById("omrNegMarks").value || 0),
      passMarks: Number(document.getElementById("omrPassMarks").value || 30),
      bonusMarks: Number(document.getElementById("omrBonusMarks").value || 0),
      logoUrl: document.getElementById("omrLogoUrl").value.trim(),
      logoPosition: document.getElementById("omrLogoPos").value,
      logoOpacity: Number(document.getElementById("omrLogoOpacity").value || 0.15),
      logoSize: Number(document.getElementById("omrLogoSize").value || 160),
      hasSubjective: document.getElementById("omrHasSubj").checked,
      subjectiveMaxMarks: Number(document.getElementById("omrSubjMax").value || 50),
      generateAdmitCard: document.getElementById("omrGenAdmit").checked,
      isResultPublished: existing ? Boolean(existing.isResultPublished) : false,
      answerKeys: existing && existing.answerKeys ? existing.answerKeys : { A: {}, B: {}, C: {}, D: {} }
    };

    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/omrExams/${id}`).set(payload).then(() => {
      this.activeExamId = id;
      EduSaaS.log("OMR_EXAM_SAVED", `${name} (${subject})`);
      EduSaaS.closeModal();
      EduSaaS.toast("Exam saved to Firebase!");
    });
  },

  deleteExam(id) {
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/omrExams/${id}`).remove().then(() => {
      if (this.activeExamId === id) this.activeExamId = "";
      EduSaaS.toast("Exam deleted");
    });
  },

  /* --- 4. BIHAR BOARD A4 OMR SHEET HTML BUILDER (Matches 169404.png + Watermark Config) --- */
  buildOmrPageHtml(exam, stu, idx, prefillAnswersMap = null, forcedSet = "") {
    const m = EduSaaS.tenantMeta;
    const sets = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
    const chosenSet = forcedSet || sets[idx % 4];
    const { rollNo, regNo } = this.getStudentExamCodes(stu, idx);
    const omrSerial = `2026-${String(849201 + idx)}`;
    const barcodeSvg = this.renderBarcodeSvg(rollNo);
    const qCount = Number(exam.numQuestions || 100);
    const totalObjectiveMarks = Math.round(qCount * Number(exam.marksPerQuestion || 1));
    const rowsPerCol = 20;
    const numCols = Math.ceil(qCount / rowsPerCol);

    // Watermark Logo Styling from Exam Config
    const watermarkHtml = exam.logoUrl && exam.logoPosition === "Center"
      ? `<img src="${EduSaaS.esc(exam.logoUrl)}" style="position:absolute;left:50%;top:58%;transform:translate(-50%,-50%);width:${exam.logoSize || 160}px;height:${exam.logoSize || 160}px;object-fit:contain;opacity:${exam.logoOpacity || 0.15};pointer-events:none;z-index:1;" />`
      : "";
    const headerLogoHtml = exam.logoUrl && exam.logoPosition !== "Center"
      ? `<img src="${EduSaaS.esc(exam.logoUrl)}" style="width:42px;height:42px;object-fit:contain;border-radius:6px;" />`
      : "";

    const timingBars = Array.from({ length: 46 }).map(() =>
      `<div style="width:7px;height:3.2mm;background:#0f172a;margin-bottom:2.3mm;"></div>`
    ).join("");

    const setRowsHtml = sets.map(letter => {
      const isFilled = chosenSet === letter;
      return `<div style="display:flex;align-items:center;justify-content:space-between;padding:2.1mm 3mm;font-size:10px;font-weight:700;">
        <span>SET-${letter}</span>
        <span style="width:15px;height:15px;border-radius:50%;border:1.3px solid #b91c1c;display:inline-flex;align-items:center;justify-content:center;font-size:8.5px;${isFilled ? 'background:#0f172a;color:#0f172a;border-color:#0f172a;' : 'color:#b91c1c;'}">${letter}</span>
      </div>`;
    }).join("");

    let colsHtml = "";
    for (let c = 0; c < numCols; c++) {
      let qRows = "";
      for (let r = 1; r <= rowsPerCol; r++) {
        const qNum = c * rowsPerCol + r;
        if (qNum > qCount) break;
        const ansIdx = prefillAnswersMap ? prefillAnswersMap[qNum - 1] : undefined;
        const bubbles = ["A", "B", "C", "D"].map((opt, optIdx) => {
          const filled = ansIdx === optIdx;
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
      <div style="width:210mm;height:286mm;padding:4mm 3mm;background:#fff;color:#0f172a;font-family:Inter,'Noto Sans Devanagari',sans-serif;display:flex;justify-content:space-between;box-sizing:border-box;page-break-after:always;position:relative;">
        ${watermarkHtml}
        <div style="width:9px;display:flex;flex-direction:column;justify-content:space-between;padding-top:4mm;">${timingBars}</div>

        <div style="flex:1;margin:0 3mm;display:flex;flex-direction:column;justify-content:space-between;position:relative;z-index:2;">
          <div>
            <!-- Header -->
            <div style="display:flex;align-items:center;justify-content:center;gap:10px;position:relative;margin-bottom:2mm;">
              ${exam.logoPosition === "Left" ? headerLogoHtml : ""}
              <div style="text-align:center;">
                <div style="font-size:21px;font-weight:800;color:#c2410c;">${EduSaaS.esc(exam.title)}</div>
                <div style="font-size:10.5px;font-weight:700;color:#475569;">${EduSaaS.esc(m.name)} • ${EduSaaS.esc(exam.name)}</div>
              </div>
              ${exam.logoPosition === "Right" ? headerLogoHtml : ""}
              <div style="position:absolute;right:0;top:2px;font-size:10px;font-weight:800;">OMR NO: ${omrSerial}</div>
            </div>

            <!-- Student Details + Barcode + Photo + QR -->
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:2.5mm;">
              <div style="flex:1;">
                <div style="text-align:center;margin-bottom:2mm;">${barcodeSvg}</div>
                <div style="display:grid;grid-template-columns:1.15fr 1fr;gap:4px 10px;font-size:10.5px;line-height:1.65;">
                  <div><b style="color:#c2410c;">1. परीक्षार्थी का नाम:-</b> <b>${EduSaaS.esc((stu.name || '').toUpperCase())}</b></div>
                  <div><b style="color:#c2410c;">5. पंजीयन सं:-</b> <b>${EduSaaS.esc(regNo)}</b></div>
                  <div><b style="color:#c2410c;">2. रोल नं:-</b> <b>${EduSaaS.esc(rollNo)}</b></div>
                  <div><b style="color:#c2410c;">6. पाली:-</b> <b>${EduSaaS.esc(exam.examSchedule || 'FIRST')}</b></div>
                  <div><b style="color:#c2410c;">3. विषय कोड:-</b> <b>${EduSaaS.esc(exam.subjectCode || '320')}</b></div>
                  <div><b style="color:#c2410c;">7. परीक्षा की तिथि:-</b> <b>${EduSaaS.formatDMY(exam.date)}</b></div>
                  <div style="grid-column:1 / -1;"><b style="color:#c2410c;">4. विषय:-</b> <b>${EduSaaS.esc(exam.subject)}</b></div>
                </div>
              </div>

              <div style="display:flex;flex-direction:column;align-items:center;gap:4px;width:27mm;">
                <div style="width:24mm;height:27mm;border:1.5px solid #0f172a;padding:2px;display:flex;align-items:center;justify-content:center;background:#f8fafc;">
                  ${stu.photoUrl
                    ? `<img src="${EduSaaS.esc(stu.photoUrl)}" style="width:100%;height:100%;object-fit:cover;"/>`
                    : `<span style="font-size:9px;color:#64748b;font-weight:700;">&lt;&lt;photo&gt;&gt;</span>`}
                </div>
                <div class="omr-qr-slot" data-qr="EXAM:${exam.id}|STU:${stu.id}|ROLL:${rollNo}|SET:${chosenSet}"></div>
              </div>
            </div>

            <!-- Marking Method + Instruction + MARKS -->
            <div style="display:grid;grid-template-columns:1.15fr 1.6fr 0.7fr;gap:6px;margin-bottom:2.5mm;">
              <div style="border:1.2px solid #dc2626;border-radius:4px;padding:4px 6px;font-size:8.5px;">
                <div style="font-weight:800;color:#b91c1c;border-bottom:0.8px solid #fecaca;padding-bottom:2px;margin-bottom:3px;">गोला भरने का तरीका (Marking Method):</div>
                <div><span style="color:#dc2626;font-weight:700;">गलत (Wrong):</span> ⊗ &nbsp; ⊘ &nbsp; ⊙</div>
                <div><span style="color:#059669;font-weight:700;">सही (Correct):</span> Ⓐ &nbsp; Ⓑ &nbsp; ● &nbsp; Ⓓ</div>
              </div>
              <div style="border:1.2px solid #dc2626;border-radius:4px;padding:5px 8px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:9.5px;font-weight:700;color:#b91c1c;">
                निर्देश: परीक्षार्थी अपना प्रश्न पत्र सेट कोड नीचे (क्र. 10) में अवश्य भरें, अन्यथा परिणाम अमान्य हो सकता है!
              </div>
              <div style="border:1.2px solid #dc2626;border-radius:4px;display:flex;flex-direction:column;justify-content:space-between;text-align:center;">
                <div style="font-size:9.5px;font-weight:800;color:#b91c1c;border-bottom:1px solid #dc2626;padding:2px;">MARKS</div>
                <div style="font-size:15px;font-weight:800;padding:4px;">${totalObjectiveMarks}</div>
              </div>
            </div>
          </div>

          <!-- Bubble Grid -->
          <div style="border:1.5px solid #dc2626;border-radius:4px;overflow:hidden;flex:1;display:flex;flex-direction:column;">
            <div style="background:#ea580c;color:#fff;display:flex;font-size:10.5px;font-weight:800;padding:4px 8px;">
              <div style="width:34mm;">10. प्रश्न पत्र सेट कोड</div>
              <div style="flex:1;text-align:center;">वस्तुनिष्ठ प्रश्नों के उत्तर (For answering objective questions)</div>
            </div>
            <div style="display:flex;flex:1;">
              <div style="width:7mm;border-right:1px solid #dc2626;display:flex;align-items:center;justify-content:center;background:#fff7ed;">
                <div style="writing-mode:vertical-rl;transform:rotate(180deg);font-size:9px;font-weight:800;color:#c2410c;letter-spacing:1px;white-space:nowrap;">
                  EXAMINATION OMR SHEET • ${EduSaaS.esc((m.name || 'INSTITUTE').toUpperCase())}
                </div>
              </div>
              <div style="width:27mm;border-right:1.5px solid #dc2626;display:flex;flex-direction:column;justify-content:space-between;background:#fff;">
                <div>${setRowsHtml}</div>
                <div style="text-align:center;font-weight:800;font-size:10.5px;padding:4px;border-top:1px solid #fecaca;">SET: ${chosenSet}</div>
              </div>
              <div style="flex:1;display:flex;">${colsHtml}</div>
            </div>
          </div>
        </div>

        <div style="width:9px;display:flex;flex-direction:column;justify-content:space-between;padding-top:4mm;">${timingBars}</div>
      </div>
    `;
  },

  /* --- 5. PRINT ACTIONS: BATCH OMR, MASTER KEY OMR, ADMIT CARDS & 50-PER-PAGE DESK SLIPS --- */
  printBatchOmr(examId, mode = "batch") {
    const exam = (EduSaaS.data.omrExams || {})[examId];
    if (!exam) return;
    let html = "";

    if (mode === "answer_key") {
      const keyMap = ((exam.answerKeys || {})[this.activeSet]) || {};
      const master = { id: "KEY", name: `MASTER ANSWER KEY (SET-${this.activeSet})`, admNo: "KEY001", regNo: "MASTER-KEY" };
      html = this.buildOmrPageHtml(exam, master, 0, keyMap, this.activeSet);
    } else {
      const stus = Object.values(EduSaaS.data.students || {}).filter(s => s.status === "Active" && s.batch === exam.batch);
      if (!stus.length) return EduSaaS.toast(`Batch "${exam.batch}" me koi active student nahi hai.`);
      html = stus.map((s, idx) => this.buildOmrPageHtml(exam, s, idx, null, "")).join("");
    }

    EduSaaS.printA4(html);
    setTimeout(() => {
      document.querySelectorAll(".omr-qr-slot").forEach(el => new QRCode(el, { text: el.dataset.qr, width: 52, height: 52 }));
    }, 80);
  },

  printAdmitCards(examId) {
    const exam = (EduSaaS.data.omrExams || {})[examId];
    if (!exam) return;
    const m = EduSaaS.tenantMeta;
    const stus = Object.values(EduSaaS.data.students || {}).filter(s => s.status === "Active" && s.batch === exam.batch);
    if (!stus.length) return EduSaaS.toast("No active students in this batch");

    const cards = stus.map((s, idx) => {
      const { rollNo, regNo } = this.getStudentExamCodes(s, idx);
      return `<div style="border:1.5px solid #0f172a;border-radius:10px;padding:12px;margin-bottom:10mm;page-break-inside:avoid;font-family:Inter,'Noto Sans Devanagari',sans-serif;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #1a56db;padding-bottom:8px;margin-bottom:10px;">
          <div>
            <div style="font-size:17px;font-weight:800;color:#0f172a;">${EduSaaS.esc(m.name)}</div>
            <div style="font-size:11px;color:#475569;">${EduSaaS.esc(exam.title)} — <b>ADMIT CARD</b></div>
          </div>
          <div>${this.renderBarcodeSvg(rollNo)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;gap:12px;font-size:12px;line-height:1.7;">
          <div style="flex:1;">
            <div><b>Candidate Name:</b> ${EduSaaS.esc(s.name)}</div>
            <div><b>Father's Name:</b> ${EduSaaS.esc(s.father || '—')}</div>
            <div><b>Roll No:</b> <b>${EduSaaS.esc(rollNo)}</b> | <b>Reg No:</b> ${EduSaaS.esc(regNo)}</div>
            <div><b>Exam & Subject:</b> ${EduSaaS.esc(exam.name)} (${EduSaaS.esc(exam.subject)})</div>
            <div><b>Date & Shift:</b> ${EduSaaS.formatDMY(exam.date)} • ${EduSaaS.esc(exam.examSchedule || 'FIRST')}</div>
          </div>
          <div style="display:flex;flex-direction:column;align-items:center;gap:4px;">
            <img src="${EduSaaS.esc(s.photoUrl || 'https://via.placeholder.com/65?text=PHOTO')}" style="width:56px;height:64px;object-fit:cover;border:1px solid #0f172a;border-radius:6px;" />
            <div class="admit-qr-slot" data-qr="ADMIT:${exam.id}|ROLL:${rollNo}"></div>
          </div>
        </div>
      </div>`;
    }).join("");

    EduSaaS.printA4(cards);
    setTimeout(() => {
      document.querySelectorAll(".admit-qr-slot").forEach(el => new QRCode(el, { text: el.dataset.qr, width: 46, height: 46 }));
    }, 80);
  },

  printDeskSlips(examId) {
    const exam = (EduSaaS.data.omrExams || {})[examId];
    if (!exam) return;
    const stus = Object.values(EduSaaS.data.students || {}).filter(s => s.status === "Active" && s.batch === exam.batch);
    if (!stus.length) return EduSaaS.toast("No active students in this batch");

    // 50-per-page Desk Slips (5 columns × 10 rows) containing Roll Number + QR Code
    const slips = stus.map((s, idx) => {
      const { rollNo } = this.getStudentExamCodes(s, idx);
      return `<div style="border:1px dashed #475569;padding:4px;text-align:center;border-radius:4px;display:flex;flex-direction:column;align-items:center;justify-content:center;">
        <div class="desk-qr-slot" data-qr="DESK:${exam.id}|ROLL:${rollNo}"></div>
        <div style="font-size:10px;font-weight:800;margin-top:2px;">${EduSaaS.esc(rollNo)}</div>
      </div>`;
    }).join("");

    EduSaaS.printA4(`<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:3mm;font-family:Inter,sans-serif;">${slips}</div>`);
    setTimeout(() => {
      document.querySelectorAll(".desk-qr-slot").forEach(el => new QRCode(el, { text: el.dataset.qr, width: 38, height: 38 }));
    }, 80);
  },

  /* --- 6. ANSWER KEY BUILDER (0=A, 1=B, 2=C, 3=D) --- */
  toggleKeyAns(examId, setLetter, qIdx, optIdx) {
    const cur = (((EduSaaS.data.omrExams || {})[examId] || {}).answerKeys || {})[setLetter]?.[qIdx];
    const nextVal = cur === optIdx ? null : optIdx;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/omrExams/${examId}/answerKeys/${setLetter}/${qIdx}`).set(nextVal);
  },

  /* --- 7. CAMERA QR SCAN & SCANRESULT CALCULATION (Correct, Wrong, Bonus, Negative) --- */
  scanOmrOrDeskQr() {
    EduSaaS.modal("Scan OMR / Desk Slip QR Code", `
      <div id="omrScannerDiv" style="width:100%;border-radius:10px;overflow:hidden;"></div>
      <div style="display:flex;justify-content:flex-end;margin-top:10px;">
        <button class="btn btn-danger btn-sm" onclick="OmrExamMod.stopScanner()">Close Camera</button>
      </div>
    `, "420px");

    setTimeout(() => {
      if (typeof Html5Qrcode === "undefined") return;
      this.qrScanner = new Html5Qrcode("omrScannerDiv");
      this.qrScanner.start({ facingMode: "environment" }, { fps: 10, qrbox: 220 }, (txt) => {
        const parts = {};
        txt.split("|").forEach(p => { const [k, v] = p.split(":"); if (k && v) parts[k] = v; });
        if (parts.EXAM) this.activeExamId = parts.EXAM;
        if (parts.STU) this.evalStuId = parts.STU;
        else if (parts.ROLL) {
          const found = Object.values(EduSaaS.data.students || {}).find(s => s.admNo === parts.ROLL);
          if (found) this.evalStuId = found.id;
        }
        if (parts.SET) this.evalSet = parts.SET;
        this.evalAnswers = {};
        this.stopScanner();
        EduSaaS.toast(`Loaded Student OMR (Set-${this.evalSet})`);
        EduSaaS.renderAll();
      }).catch(() => {});
    }, 200);
  },

  stopScanner() {
    if (this.qrScanner) { this.qrScanner.stop().catch(() => {}); this.qrScanner = null; }
    EduSaaS.closeModal();
  },

  setEvalBubble(qIdx, optIdx) {
    this.evalAnswers[qIdx] = this.evalAnswers[qIdx] === optIdx ? undefined : optIdx;
    EduSaaS.renderAll();
  },

  saveScanResult() {
    const exam = (EduSaaS.data.omrExams || {})[this.activeExamId];
    if (!exam || !this.evalStuId) return EduSaaS.toast("Exam aur Student select karein");
    const keyMap = ((exam.answerKeys || {})[this.evalSet]) || {};
    const numQ = Number(exam.numQuestions || 100);
    const mpq = Number(exam.marksPerQuestion || 1);
    const neg = Number(exam.negativeMarks || 0);
    const bonus = Number(exam.bonusMarks || 0);

    let correctCount = 0, wrongCount = 0, unattemptedCount = 0;
    const studentAnswers = [];
    const questionStatuses = []; // 0=Unattempted, 1=Correct, 2=Wrong

    for (let i = 0; i < numQ; i++) {
      const ans = this.evalAnswers[i];
      const key = keyMap[i];
      if (ans === undefined || ans === null) {
        unattemptedCount++;
        studentAnswers.push(-1);
        questionStatuses.push(0);
      } else if (key !== undefined && key !== null && ans === key) {
        correctCount++;
        studentAnswers.push(ans);
        questionStatuses.push(1);
      } else {
        wrongCount++;
        studentAnswers.push(ans);
        questionStatuses.push(2);
      }
    }

    const rawScore = (correctCount * mpq) - (wrongCount * neg) + bonus;
    const finalScore = Math.max(0, Math.round(rawScore * 100) / 100);

    const tid = EduSaaS.session.tenantId;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/scanResults/${exam.id}/${this.evalStuId}`).set({
      examId: exam.id,
      studentId: this.evalStuId,
      paperSet: this.evalSet,
      score: finalScore,
      correctCount,
      wrongCount,
      unattemptedCount,
      totalQuestions: numQ,
      studentAnswers,
      questionStatuses,
      evaluatedAt: EduSaaS.nowStamp()
    }).then(() => {
      EduSaaS.log("OMR_SCAN_SAVED", `Saved ScanResult for ${this.evalStuId}: ${finalScore}`);
      EduSaaS.toast(`ScanResult Saved! Score: ${finalScore} (✓${correctCount} | ✕${wrongCount})`);
    });
  },

  /* --- 8. SUBJECTIVE MARKS & PUBLISH EXAM RESULTS (Syncs to Student App) --- */
  saveSubjectiveMark(examId, stuId, val) {
    const num = Number(val || 0);
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/subjectiveMarks/${examId}/${stuId}`).set({
      examId, studentId: stuId, marksObtained: num, updatedAt: EduSaaS.nowStamp()
    });
  },

  publishAllExamResults(examId) {
    const exam = (EduSaaS.data.omrExams || {})[examId];
    if (!exam) return;
    const tid = EduSaaS.session.tenantId;
    const stus = Object.values(EduSaaS.data.students || {}).filter(s => s.status === "Active" && s.batch === exam.batch);
    const scans = ((EduSaaS.data.scanResults || {})[examId]) || {};
    const subjs = ((EduSaaS.data.subjectiveMarks || {})[examId]) || {};

    const objMax = Number(exam.numQuestions || 100) * Number(exam.marksPerQuestion || 1);
    const grandMax = objMax + (exam.hasSubjective ? Number(exam.subjectiveMaxMarks || 50) : 0);

    const publishedScores = {};
    stus.forEach(s => {
      const objScore = scans[s.id] ? Number(scans[s.id].score || 0) : 0;
      const subjScore = exam.hasSubjective && subjs[s.id] ? Number(subjs[s.id].marksObtained || 0) : 0;
      if (scans[s.id] || (exam.hasSubjective && subjs[s.id])) {
        publishedScores[s.id] = Math.round((objScore + subjScore) * 100) / 100;
      }
    });

    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/omrExams/${examId}/isResultPublished`).set(true);
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/exams/${examId}`).set({
      id: examId, name: exam.name, batch: exam.batch, subject: exam.subject,
      date: exam.date, totalMarks: grandMax, passMarks: exam.passMarks, published: true
    });
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/results/${examId}`).set(publishedScores).then(() => {
      EduSaaS.log("EXAM_RESULTS_PUBLISHED", `Published results for ${exam.name}`);
      EduSaaS.toast("Results Published! Students can now view & print A4 Marksheets.");
    });
  }
};

/* Register Module in Coaching Admin */
EduSaaS.registerModule({
  id: "omrexam",
  title: "OMR Exam Controller",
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
            <div class="card-title">OMR Examination & Admit Card Controller</div>
            <div style="font-size:12px;color:var(--muted);">Bihar Board A4 OMR Sheets, Admit Cards, 50-per-page Desk Slips, Set Keys & Scan Results</div>
          </div>
          <button class="btn btn-primary btn-sm" onclick="OmrExamMod.openExamModal()">+ Create Exam</button>
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">
          <button class="btn ${OmrExamMod.subTab === 'exams' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="OmrExamMod.subTab='exams';app.renderAll()">1. Exams & A4 Prints</button>
          <button class="btn ${OmrExamMod.subTab === 'key' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="OmrExamMod.subTab='key';app.renderAll()">2. Answer Key (Set A–D)</button>
          <button class="btn ${OmrExamMod.subTab === 'evaluate' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="OmrExamMod.subTab='evaluate';app.renderAll()">3. Scan / Evaluate OMR</button>
          <button class="btn ${OmrExamMod.subTab === 'subjective_publish' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="OmrExamMod.subTab='subjective_publish';app.renderAll()">4. Subjective & Publish Result</button>
        </div>

        ${OmrExamMod.subTab === "exams" ? `
          <div class="table-wrap"><table>
            <thead><tr><th>Exam & Subject</th><th>Batch & Date</th><th>Marking Rule</th><th>Status</th><th>A4 Prints & Actions</th></tr></thead>
            <tbody>${exams.map(ex => `<tr>
              <td><b>${app.esc(ex.name)}</b><div style="font-size:11px;color:var(--muted);">${app.esc(ex.subject)} (Code: ${app.esc(ex.subjectCode || '320')})</div></td>
              <td>${app.esc(ex.batch)}<div style="font-size:11px;color:var(--muted);">${app.formatDMY(ex.date)}</div></td>
              <td>${ex.numQuestions}Q × ${ex.marksPerQuestion}M | -${ex.negativeMarks} | +${ex.bonusMarks} Bonus</td>
              <td><span class="badge ${ex.isResultPublished ? 'b-paid' : 'b-info'}">${ex.isResultPublished ? 'Published' : 'Draft'}</span></td>
              <td>
                <div style="display:flex;gap:4px;flex-wrap:wrap;">
                  <button class="btn btn-primary btn-sm" onclick="OmrExamMod.printBatchOmr('${ex.id}','batch')">OMR Sheets</button>
                  ${ex.generateAdmitCard !== false ? `<button class="btn btn-outline btn-sm" onclick="OmrExamMod.printAdmitCards('${ex.id}')">Admit Cards</button>` : ""}
                  <button class="btn btn-outline btn-sm" onclick="OmrExamMod.printDeskSlips('${ex.id}')">50 Desk Slips</button>
                  <button class="btn btn-outline btn-sm" onclick="OmrExamMod.openExamModal('${ex.id}')">Edit</button>
                  <button class="btn btn-danger btn-sm" onclick="OmrExamMod.deleteExam('${ex.id}')">Del</button>
                </div>
              </td>
            </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:18px;">Click "+ Create Exam" to set up your first OMR examination.</td></tr>`}</tbody>
          </table></div>
        ` : !curExam ? `<div style="color:var(--muted);font-size:13px;">Pehle ek OMR Exam create karein.</div>` : OmrExamMod.subTab === "key" ? `
          <div class="toolbar">
            <select onchange="OmrExamMod.activeExamId=this.value;app.renderAll()">
              ${exams.map(ex => `<option value="${ex.id}" ${ex.id === curExam.id ? 'selected' : ''}>${app.esc(ex.name)} (${app.esc(ex.subject)})</option>`).join("")}
            </select>
            <select onchange="OmrExamMod.activeSet=this.value;app.renderAll()">
              ${["A", "B", "C", "D"].map(s => `<option value="${s}" ${OmrExamMod.activeSet === s ? 'selected' : ''}>Set-${s}</option>`).join("")}
            </select>
            <button class="btn btn-success btn-sm" onclick="OmrExamMod.printBatchOmr('${curExam.id}','answer_key')">
              <span class="material-icons-round">print</span> Print Filled Answer Key OMR (Set-${OmrExamMod.activeSet})
            </button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:8px;max-height:380px;overflow-y:auto;">
            ${Array.from({ length: Number(curExam.numQuestions || 100) }).map((_, i) => {
              const curOpt = (((curExam.answerKeys || {})[OmrExamMod.activeSet]) || {})[i];
              return `<div style="display:flex;align-items:center;justify-content:space-between;padding:5px 8px;border:1px solid var(--border);border-radius:8px;font-size:12px;">
                <b>Q.${i + 1}</b>
                <div style="display:flex;gap:3px;">
                  ${["A", "B", "C", "D"].map((opt, optIdx) => `<button class="btn btn-sm ${curOpt === optIdx ? 'btn-primary' : 'btn-outline'}" style="padding:2px 7px;" onclick="OmrExamMod.toggleKeyAns('${curExam.id}','${OmrExamMod.activeSet}',${i},${optIdx})">${opt}</button>`).join("")}
                </div>
              </div>`;
            }).join("")}
          </div>
        ` : OmrExamMod.subTab === "evaluate" ? `
          <div class="toolbar">
            <button class="btn btn-warning btn-sm" onclick="OmrExamMod.scanOmrOrDeskQr()"><span class="material-icons-round">qr_code_scanner</span> Scan OMR / Desk QR</button>
            <select onchange="OmrExamMod.activeExamId=this.value;app.renderAll()">
              ${exams.map(ex => `<option value="${ex.id}" ${ex.id === curExam.id ? 'selected' : ''}>${app.esc(ex.name)}</option>`).join("")}
            </select>
            <select onchange="OmrExamMod.evalStuId=this.value;OmrExamMod.evalAnswers={};app.renderAll()">
              <option value="">-- Select Student --</option>
              ${Object.values(app.data.students || {}).filter(s => s.batch === curExam.batch && s.status === "Active").map(s =>
                `<option value="${s.id}" ${OmrExamMod.evalStuId === s.id ? 'selected' : ''}>${app.esc(s.admNo)} — ${app.esc(s.name)}</option>`
              ).join("")}
            </select>
            <select onchange="OmrExamMod.evalSet=this.value;app.renderAll()">
              ${["A", "B", "C", "D"].map(s => `<option value="${s}" ${OmrExamMod.evalSet === s ? 'selected' : ''}>Paper Set-${s}</option>`).join("")}
            </select>
            <button class="btn btn-primary btn-sm" onclick="OmrExamMod.saveScanResult()">Save ScanResult</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:8px;max-height:360px;overflow-y:auto;">
            ${Array.from({ length: Number(curExam.numQuestions || 100) }).map((_, i) => {
              const marked = OmrExamMod.evalAnswers[i];
              return `<div style="display:flex;align-items:center;justify-content:space-between;padding:5px 8px;border:1px solid var(--border);border-radius:8px;font-size:12px;">
                <b>Q.${i + 1}</b>
                <div style="display:flex;gap:3px;">
                  ${["A", "B", "C", "D"].map((opt, optIdx) => `<button class="btn btn-sm ${marked === optIdx ? 'btn-success' : 'btn-outline'}" style="padding:2px 7px;" onclick="OmrExamMod.setEvalBubble(${i},${optIdx})">${opt}</button>`).join("")}
                </div>
              </div>`;
            }).join("")}
          </div>
        ` : `
          <div class="toolbar">
            <select onchange="OmrExamMod.activeExamId=this.value;app.renderAll()">
              ${exams.map(ex => `<option value="${ex.id}" ${ex.id === curExam.id ? 'selected' : ''}>${app.esc(ex.name)} (${app.esc(ex.subject)})</option>`).join("")}
            </select>
            <button class="btn btn-success btn-sm" onclick="OmrExamMod.publishAllExamResults('${curExam.id}')">
              <span class="material-icons-round">publish</span> Publish Final Results to Student App
            </button>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Roll No</th><th>Student Name</th><th>Set</th><th>OMR Objective Score</th>${curExam.hasSubjective ? `<th>Subjective Marks (Max ${curExam.subjectiveMaxMarks})</th>` : ''}<th>Grand Total</th><th>Status</th></tr></thead>
            <tbody>${Object.values(app.data.students || {}).filter(s => s.batch === curExam.batch && s.status === "Active").map(s => {
              const scan = ((app.data.scanResults || {})[curExam.id] || {})[s.id];
              const subj = ((app.data.subjectiveMarks || {})[curExam.id] || {})[s.id];
              const objScore = scan ? Number(scan.score || 0) : 0;
              const subjScore = curExam.hasSubjective && subj ? Number(subj.marksObtained || 0) : 0;
              const grand = Math.round((objScore + subjScore) * 100) / 100;
              const pass = grand >= Number(curExam.passMarks || 30);
              return `<tr>
                <td><b>${app.esc(s.admNo)}</b></td>
                <td>${app.esc(s.name)}</td>
                <td>${scan ? `Set-${scan.paperSet}` : '—'}</td>
                <td><b>${objScore}</b> ${scan ? `(✓${scan.correctCount} / ✕${scan.wrongCount})` : '<span style="color:var(--muted);">(Pending)</span>'}</td>
                ${curExam.hasSubjective ? `<td><input type="number" class="input" style="width:85px;padding:4px 8px;" value="${subj ? subj.marksObtained : ''}" placeholder="0-${curExam.subjectiveMaxMarks}" onchange="OmrExamMod.saveSubjectiveMark('${curExam.id}','${s.id}',this.value)" /></td>` : ''}
                <td><b>${grand}</b></td>
                <td><span class="badge ${pass ? 'b-paid' : 'b-due'}">${pass ? 'PASS' : 'FAIL'}</span></td>
              </tr>`;
            }).join("")}</tbody>
          </table></div>
        `}
      </div>
    `;
  }
});
