/* =========================================================================
   MODULE PACK 3: A4 PRINT STUDIO (ID CARDS, ADMIT CARDS, REPORT CARDS,
                  CERTIFICATES & BRANDED MARKETING POSTER MAKER)
   ========================================================================= */
window.PrintStudioMod = {
  subTab: "center", // center | idcards | admit | report | certificates | poster
  idBatch: "ALL",
  idStudent: "ALL",
  idTheme: "navy",
  idSession: `${new Date().getFullYear()}-${String(new Date().getFullYear() + 1).slice(-2)}`,
  admitBatch: "ALL",
  admitExamId: "",
  centerDocType: "omr", // omr | qpaper | answerkey | idcards | admit | receipt | notice
  centerExamId: "",
  centerOmrTpl: "bseb_matric",
  centerOmrQs: 100,
  centerBatch: "ALL",
  centerPaperLayout: "1up", // 1up | 2up_copy | 2up_seq
  centerDuplexMode: "off", // off | long | short
  centerDuplexPass: "all", // all | odd | even_rev
  centerRotate90: true, // true => 90° rotated inside A4 Portrait (उत्तरपुस्तिका booklet style)
  centerLastSummary: null,
  _mountedViewerState: null,

  ID_THEMES: {
    navy: { name: "Classic Navy", primary: "#0f172a", accent: "#d97706", accentText: "#1e3a8a", soft: "#eff6ff" },
    royal: { name: "Royal Academic Blue", primary: "#1e3a8a", accent: "#0284c7", accentText: "#1d4ed8", soft: "#eff6ff" },
    emerald: { name: "Forest Emerald", primary: "#064e3b", accent: "#d97706", accentText: "#047857", soft: "#ecfdf5" },
    crimson: { name: "Oxford Crimson", primary: "#7f1d1d", accent: "#b45309", accentText: "#991b1b", soft: "#fef2f2" }
  },

  buildPortraitIdCard(s, m, themeKey = "navy", sessionText = "", qrClass = "id-qr-slot") {
    const th = this.ID_THEMES[themeKey] || this.ID_THEMES.navy;
    const sess = sessionText || this.idSession;
    const initial = EduSaaS.esc((s.name || "S").trim().split(/\s+/).slice(0, 2).map(w => w[0] || "").join("").toUpperCase() || "S");
    const logo = m.logoUrl
      ? `<img src="${EduSaaS.esc(m.logoUrl)}" referrerpolicy="no-referrer" alt="Logo" style="width:7.5mm;height:7.5mm;border-radius:1.8mm;object-fit:cover;background:#fff;padding:0.5mm;flex-shrink:0;" />`
      : `<div style="width:7.5mm;height:7.5mm;border-radius:1.8mm;background:rgba(255,255,255,0.16);border:0.6px solid rgba(255,255,255,0.35);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:8.5px;flex-shrink:0;">${EduSaaS.esc((m.name || "YN").slice(0, 2).toUpperCase())}</div>`;

    const photoBlock = s.photoUrl
      ? `<img src="${EduSaaS.esc(s.photoUrl)}" referrerpolicy="no-referrer" alt="${EduSaaS.esc(s.name)}" style="width:100%;height:100%;object-fit:cover;display:block;" />`
      : `<div style="width:100%;height:100%;background:${th.soft};color:${th.primary};display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;letter-spacing:0.03em;">${initial}</div>`;

    const rows = [
      ["Batch", s.batch || "—"],
      ["Course", s.course || "—"],
      ...(s.father ? [["Father", s.father]] : []),
      ["Mobile", s.mobile || "—"]
    ];

    return `
      <div style="width:58mm;height:88mm;border:0.9px solid #cbd5e1;border-radius:3.5mm;overflow:hidden;background:#ffffff;display:flex;flex-direction:column;justify-content:space-between;box-sizing:border-box;font-family:'Plus Jakarta Sans','Noto Sans Devanagari',sans-serif;page-break-inside:avoid;break-inside:avoid;box-shadow:0 1px 3px rgba(15,23,42,0.06);">
        <div>
          <div style="background:${th.primary};color:#ffffff;padding:2.3mm 2.8mm 6.2mm;border-bottom:2px solid ${th.accent};position:relative;">
            <div style="width:9mm;height:1.2mm;border-radius:2mm;background:rgba(255,255,255,0.28);margin:0 auto 2mm;"></div>
            <div style="display:flex;align-items:center;gap:2mm;">
              ${logo}
              <div style="min-width:0;flex:1;text-align:left;">
                <div style="font-size:8.6px;font-weight:800;letter-spacing:0.02em;text-transform:uppercase;line-height:1.18;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;">${EduSaaS.esc(m.name || "Coaching Institute")}</div>
                ${m.city ? `<div style="font-size:6.3px;color:rgba(255,255,255,0.78);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:0.4mm;">${EduSaaS.esc(m.city)}</div>` : ""}
              </div>
            </div>
          </div>

          <div style="width:19.5mm;height:22.5mm;margin:-4.8mm auto 1.6mm;border-radius:2.4mm;border:2px solid #ffffff;box-shadow:0 2px 6px rgba(15,23,42,0.18);overflow:hidden;background:#f8fafc;position:relative;z-index:2;">
            ${photoBlock}
          </div>

          <div style="text-align:center;padding:0 2.8mm;">
            <div style="font-size:10px;font-weight:800;color:#0f172a;text-transform:uppercase;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${EduSaaS.esc(s.name)}</div>
            <div style="font-size:7px;font-weight:700;color:${th.accentText};letter-spacing:0.07em;margin-top:0.6mm;font-variant-numeric:tabular-nums;">STUDENT ID · ROLL #${EduSaaS.esc(s.admNo)}</div>
          </div>

          <div style="margin:2mm 2.8mm 0;padding:1.8mm 2.2mm;background:#f8fafc;border:0.7px solid #e2e8f0;border-radius:2mm;font-size:7.3px;line-height:1.48;font-variant-numeric:tabular-nums;">
            ${rows.map(([k, v], idx) => `
              <div style="display:flex;justify-content:space-between;align-items:baseline;gap:2mm;${idx < rows.length - 1 ? 'border-bottom:0.5px dashed #e2e8f0;padding-bottom:0.6mm;margin-bottom:0.6mm;' : ''}">
                <span style="color:#64748b;font-weight:600;flex-shrink:0;">${k}</span>
                <span style="color:#0f172a;font-weight:700;text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${EduSaaS.esc(v)}</span>
              </div>
            `).join("")}
          </div>
        </div>

        <div>
          <div style="display:flex;align-items:flex-end;justify-content:space-between;padding:1.2mm 2.8mm 1.8mm;gap:2mm;">
            <div class="${qrClass}" data-qr="STU:${EduSaaS.esc(s.id)}|ROLL:${EduSaaS.esc(s.admNo)}" style="width:11.8mm;height:11.8mm;padding:0.8mm;background:#ffffff;border:0.6px solid #cbd5e1;border-radius:1.4mm;display:flex;align-items:center;justify-content:center;flex-shrink:0;"></div>
            <div style="flex:1;text-align:right;">
              <div style="font-size:6.2px;color:#64748b;margin-bottom:4.2mm;font-variant-numeric:tabular-nums;">Valid: ${EduSaaS.esc(sess)}</div>
              <div style="border-top:0.7px solid #334155;padding-top:0.7mm;font-size:6.4px;font-weight:700;color:#0f172a;display:inline-block;min-width:24mm;text-align:center;">Director Signature</div>
            </div>
          </div>
          <div style="background:${th.primary};color:#ffffff;text-align:center;font-size:6.3px;font-weight:700;letter-spacing:0.06em;padding:1.3mm 2mm;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums;">
            ${m.mobile ? `HELPLINE: ${EduSaaS.esc(m.mobile)}` : "IDENTITY CARD"} · ${EduSaaS.esc(sess)}
          </div>
        </div>
      </div>
    `;
  },

  printBatchIdCards() {
    if (!EduSaaS.hasFeature("id_card_studio")) {
      return EduSaaS.toast("A4 Student ID Cards Basic/Growth/Pro Plan me available hai!");
    }
    const m = EduSaaS.tenantMeta;
    let stus = Object.values(EduSaaS.data.students || {})
      .filter(s => s.status === "Active" && (this.idBatch === "ALL" || s.batch === this.idBatch))
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
    if (this.idStudent !== "ALL") {
      stus = stus.filter(s => s.id === this.idStudent);
    }
    if (!stus.length) return EduSaaS.toast("Koi active student nahi mila");

    const sessionVal = (document.getElementById("idSessionInput")?.value || this.idSession).trim() || this.idSession;
    this.idSession = sessionVal;

    // Paginate cleanly: 9 Portrait CR80 cards (3x3) per A4 sheet
    const pagesHtml = [];
    for (let i = 0; i < stus.length; i += 9) {
      const chunk = stus.slice(i, i + 9);
      pagesHtml.push(`
        <div class="a4-page-break" style="display:grid;grid-template-columns:repeat(3,58mm);justify-content:center;gap:5.5mm;padding:2mm 0;box-sizing:border-box;">
          ${chunk.map(s => this.buildPortraitIdCard(s, m, this.idTheme, sessionVal, "id-qr-slot")).join("")}
        </div>
      `);
    }

    const label = this.idStudent !== "ALL"
      ? `ID-Card-${stus[0].name}`
      : `ID-Cards-${this.idBatch === "ALL" ? "All-Batches" : this.idBatch}`;

    EduSaaS.printA4(pagesHtml.join(""), label);
  },

  buildBatchIdCardsHtml(batchName = "ALL", studentId = "ALL") {
    const m = EduSaaS.tenantMeta;
    let stus = Object.values(EduSaaS.data.students || {})
      .filter(s => s.status === "Active" && (batchName === "ALL" || s.batch === batchName))
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
    if (studentId !== "ALL") stus = stus.filter(s => s.id === studentId);
    if (!stus.length) {
      stus = [{
        id: "DEMO", admNo: "1", name: "Sample Student", batch: batchName === "ALL" ? "Morning Batch" : batchName,
        course: Object.values(EduSaaS.data.courses || {})[0]?.name || "Foundation Course", father: "Guardian Name", mobile: m.mobile || "9876543210"
      }];
    }
    const pagesHtml = [];
    for (let i = 0; i < stus.length; i += 9) {
      const chunk = stus.slice(i, i + 9);
      pagesHtml.push(`
        <div class="a4-page-break" style="display:grid;grid-template-columns:repeat(3,58mm);justify-content:center;gap:5.5mm;padding:6mm 0;box-sizing:border-box;">
          ${chunk.map(s => this.buildPortraitIdCard(s, m, this.idTheme, this.idSession, "id-qr-slot")).join("")}
        </div>
      `);
    }
    return {
      html: pagesHtml.join(""),
      title: `ID-Cards-${batchName === "ALL" ? "All-Batches" : batchName}`,
      docType: "ID Cards"
    };
  },

  buildAdmitCardsHtml(batchName = "ALL", examId = "") {
    const m = EduSaaS.tenantMeta;
    const ex = examId ? ((EduSaaS.data.fullExams || {})[examId] || (EduSaaS.data.exams || {})[examId]) : null;
    const targetBatch = ex?.batch || batchName || "ALL";
    let stus = Object.values(EduSaaS.data.students || {})
      .filter(s => s.status === "Active" && (targetBatch === "ALL" || s.batch === targetBatch))
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
    if (!stus.length) {
      stus = [{ id: "DEMO", admNo: "1", name: "Sample Student", father: "Guardian Name", batch: targetBatch === "ALL" ? "Morning Batch" : targetBatch, course: "Foundation Course" }];
    }
    const examTitle = ex ? (ex.name || ex.title) : "Monthly OMR Assessment Test";
    const examDate = ex ? (ex.date || EduSaaS.today()) : EduSaaS.today();
    const examTime = ex?.examTime || "10:00 AM — 01:00 PM";
    const center = ex?.examCenter || m.city || "Main Coaching Campus";
    const logo = m.logoUrl ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:40px;height:40px;border-radius:6px;object-fit:cover;border:1px solid #e2dfd6;"/>` : "";
    const pages = [];
    for (let i = 0; i < stus.length; i += 3) {
      const cards = stus.slice(i, i + 3).map(s => `
        <div style="border:1.5px solid #18181b;border-radius:6px;padding:12px 14px;margin-bottom:12px;page-break-inside:avoid;font-family:'IBM Plex Sans','Noto Sans Devanagari',sans-serif;background:#fff;">
          <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1.5px solid #0f5c52;padding-bottom:7px;margin-bottom:9px;">
            <div style="display:flex;align-items:center;gap:9px;">${logo}<div><div style="font-size:14px;font-weight:700;text-transform:uppercase;color:#18181b;">${EduSaaS.esc(m.name || "Coaching Institute")}</div><div style="font-size:10.5px;color:#66655f;">${EduSaaS.esc(center)}</div></div></div>
            <div style="text-align:right;"><div style="background:#18181b;color:#fff;padding:2px 8px;border-radius:4px;font-size:10px;font-weight:700;display:inline-block;">ADMIT CARD</div><div style="font-size:10.5px;font-weight:700;color:#0f5c52;margin-top:2px;">Roll #${EduSaaS.esc(s.admNo)}</div></div>
          </div>
          <div style="display:flex;gap:12px;align-items:center;justify-content:space-between;">
            <div style="font-size:11.5px;line-height:1.65;color:#18181b;">
              <div><b>Exam:</b> ${EduSaaS.esc(examTitle)}</div>
              <div><b>Student:</b> ${EduSaaS.esc(s.name)}${s.father ? ` · <b>Father:</b> ${EduSaaS.esc(s.father)}` : ""}</div>
              <div><b>Batch:</b> ${EduSaaS.esc(s.batch || "—")} · <b>Date:</b> ${EduSaaS.formatDMY(examDate)} (${EduSaaS.esc(examTime)})</div>
            </div>
            <div class="admit-qr-slot" data-qr="ADMIT:${EduSaaS.esc(s.id)}|ROLL:${EduSaaS.esc(s.admNo)}" style="width:48px;height:48px;flex-shrink:0;border:1px solid #e2dfd6;padding:3px;border-radius:4px;"></div>
          </div>
        </div>
      `).join("");
      pages.push(`<div class="a4-page-break" style="padding:8mm 10mm;box-sizing:border-box;">${cards}</div>`);
    }
    return {
      html: pages.join(""),
      title: `Admit-Cards-${examTitle}`,
      docType: "Admit Cards"
    };
  },

  buildAnswerKeyHtml(examId = "") {
    const m = EduSaaS.tenantMeta || {};
    const ex = examId ? ((EduSaaS.data.fullExams || {})[examId] || null) : null;
    const totalQs = Math.min(200, Math.max(10, Number(ex?.numQuestions || ex?.qCount || (Array.isArray(ex?.questions) && ex.questions.length) || 50)));
    const examTitle = ex?.name || "Academic Evaluation Test";
    const subject = ex?.subject || "General Studies & Science";
    const dateText = ex?.date ? EduSaaS.formatDMY(ex.date) : EduSaaS.formatDMY(EduSaaS.today());
    const letters = ["A", "B", "C", "D"];
    const keyMap = ex?.answerKey || ex?.keys || {};
    const items = [];
    for (let i = 1; i <= totalQs; i++) {
      let ans = "";
      if (keyMap[i]) ans = String(keyMap[i]).toUpperCase();
      else if (Array.isArray(ex?.questions) && ex.questions[i - 1]?.ans) ans = String(ex.questions[i - 1].ans).toUpperCase();
      else if (Array.isArray(ex?.questions) && ex.questions[i - 1]?.answer) ans = String(ex.questions[i - 1].answer).toUpperCase();
      else ans = letters[(i - 1) % 4];
      items.push({ no: i, ans });
    }
    const cols = 4;
    const perCol = Math.ceil(items.length / cols);
    const colHtml = [];
    for (let c = 0; c < cols; c++) {
      const slice = items.slice(c * perCol, (c + 1) * perCol);
      if (!slice.length) continue;
      colHtml.push(`
        <table style="width:100%;border-collapse:collapse;font-size:11px;font-variant-numeric:tabular-nums;">
          <thead>
            <tr style="background:#18181b;color:#ffffff;">
              <th style="padding:5px 6px;border:1px solid #18181b;text-align:center;width:44%;">Q. No.</th>
              <th style="padding:5px 6px;border:1px solid #18181b;text-align:center;">Answer</th>
            </tr>
          </thead>
          <tbody>
            ${slice.map((row, idx) => `
              <tr style="background:${idx % 2 === 1 ? '#f8f7f3' : '#ffffff'};">
                <td style="padding:4px 6px;border:1px solid #cbd5e1;text-align:center;font-weight:700;">${String(row.no).padStart(3, "0")}</td>
                <td style="padding:4px 6px;border:1px solid #cbd5e1;text-align:center;font-weight:800;color:#0f5c52;">(${EduSaaS.esc(row.ans)})</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      `);
    }
    const isSample = !ex;
    return {
      html: `
        <div class="a4-page-break" style="padding:12mm 14mm;font-family:'IBM Plex Sans','Noto Sans Devanagari',sans-serif;color:#18181b;background:#ffffff;box-sizing:border-box;">
          <div style="border:2px solid #18181b;padding:12px 14px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:12px;">
            <div>
              <div style="font-size:18px;font-weight:800;text-transform:uppercase;letter-spacing:0.01em;">${EduSaaS.esc(m.name || "Coaching Institute")}</div>
              <div style="font-size:11.5px;color:#475569;margin-top:2px;">${EduSaaS.esc(examTitle)} · ${EduSaaS.esc(subject)}${isSample ? " · (Sample Pattern)" : ""}</div>
            </div>
            <div style="text-align:right;flex-shrink:0;">
              <div style="display:inline-block;background:#18181b;color:#ffffff;padding:4px 12px;font-size:11px;font-weight:800;letter-spacing:0.06em;">OFFICIAL ANSWER KEY</div>
              <div style="font-size:11px;font-weight:700;color:#334155;margin-top:4px;font-variant-numeric:tabular-nums;">SET A · ${totalQs} Qs · ${EduSaaS.esc(dateText)}</div>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(${colHtml.length},minmax(0,1fr));gap:10px;align-items:start;">
            ${colHtml.join("")}
          </div>
          <div style="margin-top:18px;padding-top:8px;border-top:1px dashed #94a3b8;display:flex;justify-content:space-between;font-size:10.5px;color:#475569;">
            <span>Note: Report any discrepancy to the Controller of Examinations within 24 hours.</span>
            <span style="font-weight:700;color:#18181b;">Controller of Exams</span>
          </div>
        </div>
      `,
      title: `${examTitle} - Answer Key (Set A)`,
      docType: "Answer Key"
    };
  },

  buildFeeReceiptSampleHtml() {
    const m = EduSaaS.tenantMeta || {};
    const fees = Object.values(EduSaaS.data.fees || {}).sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
    const latestFee = fees[0] || null;
    const stu = latestFee
      ? (EduSaaS.data.students || {})[latestFee.studentId]
      : Object.values(EduSaaS.data.students || {})[0];
    const stuName = stu?.name || "Aarav Sharma";
    const rollNo = stu?.admNo || "101";
    const batchName = stu?.batch || "Morning Batch";
    const courseName = stu?.course || "Foundation Course";
    const receiptNo = latestFee?.receiptNo || latestFee?.id || "RCP-2026-001";
    const payDate = latestFee?.date ? EduSaaS.formatDMY(latestFee.date) : EduSaaS.formatDMY(EduSaaS.today());
    const amount = Number(latestFee?.amount || 2500);
    const mode = latestFee?.mode || "UPI / Online";
    const note = latestFee?.note || "Monthly Tuition Fee Installment";
    const netFee = Math.max(0, Number(stu?.totalFee || 12000) - Number(stu?.discount || 0));
    const paidFee = Number(stu?.paidFee || amount);
    const dueFee = Math.max(0, netFee - paidFee);
    const isSample = !latestFee;

    return {
      html: `
        <div class="a4-page-break" style="padding:14mm 15mm;font-family:'IBM Plex Sans','Noto Sans Devanagari',sans-serif;color:#18181b;background:#ffffff;box-sizing:border-box;">
          <div style="border:2px solid #18181b;padding:18px 20px;background:#ffffff;">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f5c52;padding-bottom:12px;margin-bottom:14px;">
              <div>
                <div style="font-size:20px;font-weight:800;text-transform:uppercase;color:#18181b;">${EduSaaS.esc(m.name || "Coaching Institute")}</div>
                <div style="font-size:11.5px;color:#475569;margin-top:2px;">${EduSaaS.esc(m.city || "Main Campus")}${m.mobile ? " · Mob: " + EduSaaS.esc(m.mobile) : ""}</div>
              </div>
              <div style="text-align:right;">
                <div style="background:#0f5c52;color:#ffffff;padding:4px 12px;font-size:11px;font-weight:800;letter-spacing:0.06em;display:inline-block;">FEE RECEIPT${isSample ? " (SAMPLE)" : ""}</div>
                <div style="font-size:11px;font-weight:700;margin-top:5px;font-family:'IBM Plex Mono',monospace;">No: ${EduSaaS.esc(receiptNo)}</div>
                <div style="font-size:11px;color:#475569;margin-top:2px;">Date: ${EduSaaS.esc(payDate)}</div>
              </div>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px 18px;font-size:12px;background:#f8f7f3;border:1px solid #d6d3c8;padding:12px 14px;margin-bottom:14px;">
              <div><b>Student Name:</b> ${EduSaaS.esc(stuName)}</div>
              <div><b>Roll / Adm No:</b> #${EduSaaS.esc(rollNo)}</div>
              <div><b>Batch:</b> ${EduSaaS.esc(batchName)}</div>
              <div><b>Course:</b> ${EduSaaS.esc(courseName)}</div>
            </div>

            <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:14px;font-variant-numeric:tabular-nums;">
              <thead>
                <tr style="background:#18181b;color:#ffffff;">
                  <th style="padding:8px 10px;border:1px solid #18181b;text-align:left;">Particulars / Description</th>
                  <th style="padding:8px 10px;border:1px solid #18181b;text-align:center;width:120px;">Mode</th>
                  <th style="padding:8px 10px;border:1px solid #18181b;text-align:right;width:130px;">Amount (₹)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style="padding:10px;border:1px solid #cbd5e1;">${EduSaaS.esc(note)}</td>
                  <td style="padding:10px;border:1px solid #cbd5e1;text-align:center;">${EduSaaS.esc(mode)}</td>
                  <td style="padding:10px;border:1px solid #cbd5e1;text-align:right;font-weight:800;">₹${amount.toLocaleString("en-IN")}</td>
                </tr>
                <tr style="background:#f8f7f3;">
                  <td colspan="2" style="padding:9px 10px;border:1px solid #cbd5e1;text-align:right;font-weight:800;">Total Received</td>
                  <td style="padding:9px 10px;border:1px solid #cbd5e1;text-align:right;font-weight:900;color:#0f5c52;font-size:14px;">₹${amount.toLocaleString("en-IN")}</td>
                </tr>
              </tbody>
            </table>

            <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;border:1px dashed #94a3b8;padding:9px 12px;margin-bottom:28px;font-variant-numeric:tabular-nums;">
              <span>Total Net Fee: <b>₹${netFee.toLocaleString("en-IN")}</b></span>
              <span>Total Paid: <b style="color:#0f5c52;">₹${paidFee.toLocaleString("en-IN")}</b></span>
              <span>Balance Due: <b style="color:${dueFee > 0 ? '#b91c1c' : '#0f5c52'};">₹${dueFee.toLocaleString("en-IN")}</b></span>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:34px;font-size:11.5px;">
              <span style="color:#64748b;">This is a computer-generated fee receipt.</span>
              <span style="border-top:1px solid #18181b;padding-top:5px;min-width:150px;text-align:center;font-weight:700;">Authorized Signatory</span>
            </div>
          </div>
        </div>
      `,
      title: `Fee-Receipt-${receiptNo}`,
      docType: "Fee Receipt"
    };
  },

  buildNoticeSheetHtml() {
    const m = EduSaaS.tenantMeta;
    const today = EduSaaS.formatDMY ? EduSaaS.formatDMY(EduSaaS.today()) : EduSaaS.today();
    return {
      html: `
        <div class="a4-page-break" style="padding:14mm 16mm;font-family:'IBM Plex Sans','Noto Sans Devanagari',sans-serif;color:#18181b;">
          <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #0f5c52;padding-bottom:10px;margin-bottom:16px;">
            <div>
              <div style="font-size:20px;font-weight:700;text-transform:uppercase;">${EduSaaS.esc(m.name || "Coaching Institute")}</div>
              <div style="font-size:12px;color:#66655f;">${EduSaaS.esc(m.city || "")}${m.mobile ? " · Mob: " + EduSaaS.esc(m.mobile) : ""}</div>
            </div>
            <div style="text-align:right;font-family:'IBM Plex Mono',monospace;font-size:11px;color:#66655f;">
              <div style="font-weight:700;color:#0f5c52;font-size:12px;">OFFICIAL NOTICE</div>
              <div>Date: ${EduSaaS.esc(today)}</div>
            </div>
          </div>
          <h2 style="font-size:16px;font-weight:700;margin:0 0 12px;text-align:center;text-transform:uppercase;">Important Announcement — Upcoming Weekly Test</h2>
          <p style="font-size:13px;line-height:1.8;margin:0 0 14px;">All students are informed that the next offline OMR Assessment Test will be conducted as per the scheduled batch timing. Students must carry their Portrait ID Card, Admit Card, and a blue/black ballpoint pen.</p>
          <ul style="font-size:13px;line-height:1.9;padding-left:20px;margin:0 0 28px;">
            <li>Reporting time: 15 minutes before the exam starts.</li>
            <li>Use dark black/blue ballpoint pen only to fill OMR bubbles.</li>
            <li>Results will be published digitally with rank list.</li>
          </ul>
          <div style="display:flex;justify-content:flex-end;margin-top:44px;">
            <div style="text-align:center;border-top:1px solid #18181b;padding-top:6px;min-width:160px;font-size:12px;font-weight:700;">Director / Controller of Exams</div>
          </div>
        </div>
      `,
      title: `Official-Notice-${today}`,
      docType: "Notice"
    };
  },

  getCenterSummaryText(summary) {
    if (!summary) return "";
    const src = summary.sourcePages || 1;
    const isCopy = summary.layoutMode === "2up_copy";
    const isSeq = summary.layoutMode === "2up_seq";
    const isDuplex = summary.duplexMode !== "off";
    const isRot90 = Boolean(summary.rotateToPortrait90);
    const orientTxt = isRot90 ? "90° A4 Portrait" : (summary.orientation === "landscape" ? "A4 Landscape" : "A4 Portrait");

    let headline = `${summary.physicalPapers} Physical Sheet${summary.physicalPapers === 1 ? "" : "s"} (${orientTxt})`;
    let detail = "";
    if (isCopy && isDuplex) {
      detail = `${src} src page${src === 1 ? "" : "s"} → 2 identical copies/side, printed double-sided`;
    } else if (isCopy) {
      detail = `${src} src page${src === 1 ? "" : "s"} → 2 identical copies side-by-side (Cut straight down center)`;
    } else if (isSeq && isDuplex) {
      detail = `${src} src page${src === 1 ? "" : "s"} → ${summary.logicalSheets} 2-in-1 side${summary.logicalSheets === 1 ? "" : "s"} → ${summary.physicalPapers} double-sided sheet${summary.physicalPapers === 1 ? "" : "s"}`;
    } else if (isSeq) {
      detail = `${src} src page${src === 1 ? "" : "s"} → ${summary.logicalSheets} sheet${summary.logicalSheets === 1 ? "" : "s"} (2 pages per side)`;
    } else if (isDuplex) {
      detail = `${src} src page${src === 1 ? "" : "s"} → ${summary.physicalPapers} double-sided sheet${summary.physicalPapers === 1 ? "" : "s"}${summary.hasBlankBack ? " (+1 blank back)" : ""}`;
    } else {
      detail = `${src} src page${src === 1 ? "" : "s"} → standard 1 page per sheet`;
    }

    const rotNote = isRot90 ? "Output: 90° rotated like उत्तरपुस्तिका (no edge cut)" : "";
    const physicalOrient = isRot90 ? "portrait" : summary.orientation;
    const flipNote = isDuplex
      ? (summary.duplexMode === "long"
        ? (physicalOrient === "landscape" ? "Flip: Long-Edge (Calendar / Top flip)" : "Flip: Long-Edge (Book / Side flip)")
        : (physicalOrient === "landscape" ? "Flip: Short-Edge (Book / Side flip)" : "Flip: Short-Edge (Notepad / Top flip)"))
      : "";

    const saveHtml = summary.paperSavedPct > 0
      ? `<span class="pc-save-tag">Approx. ${summary.paperSavedPct}% paper saved</span>`
      : "";

    return `<strong>${EduSaaS.esc(headline)}</strong><div>${EduSaaS.esc(detail)}</div>${rotNote ? `<div style="margin-top:2px;font-weight:600;">${EduSaaS.esc(rotNote)}</div>` : ""}${flipNote ? `<div style="margin-top:2px;opacity:0.9;">${EduSaaS.esc(flipNote)}</div>` : ""}${saveHtml}`;
  },

  syncCenterImpositionUi(summary) {
    this.centerLastSummary = summary || null;
    const layoutSel = document.getElementById("pcPaperLayoutSel");
    if (layoutSel) layoutSel.value = this.centerPaperLayout;
    const rotWrap = document.getElementById("pcRot90Wrap");
    if (rotWrap) rotWrap.style.display = (this.centerDocType === "qpaper" && this.centerPaperLayout !== "1up") ? "" : "none";
    const rotSel = document.getElementById("pcRot90Sel");
    if (rotSel) rotSel.value = this.centerRotate90 ? "rot90" : "land";
    const duplexSel = document.getElementById("pcDuplexModeSel");
    if (duplexSel) duplexSel.value = this.centerDuplexMode;
    const passWrap = document.getElementById("pcDuplexPassWrap");
    if (passWrap) passWrap.style.display = this.centerDuplexMode !== "off" ? "" : "none";
    const passSel = document.getElementById("pcDuplexPassSel");
    if (passSel) passSel.value = this.centerDuplexPass;
    const sumEl = document.getElementById("pcImpositionSummary");
    if (sumEl && summary) {
      sumEl.innerHTML = this.getCenterSummaryText(summary);
      sumEl.style.display = "";
    }
  },

  applyCenterImposition({ layoutMode, duplexMode, duplexPass, rotateToPortrait90 } = {}) {
    if (typeof layoutMode === "string") this.centerPaperLayout = layoutMode;
    if (typeof duplexMode === "string") {
      this.centerDuplexMode = duplexMode;
      if (duplexMode === "off") this.centerDuplexPass = "all";
    }
    if (typeof duplexPass === "string") this.centerDuplexPass = duplexPass;
    if (typeof rotateToPortrait90 === "boolean") this.centerRotate90 = rotateToPortrait90;

    const st = this._mountedViewerState;
    if (st && window.YouNexPrintViewer && document.getElementById("pcViewerHost")?.contains(st.hostEl.firstElementChild || st.hostEl)) {
      if (!st.isNativeTwoUp) st.layoutMode = window.YouNexPrintViewerUtils.normalizeLayoutMode(this.centerPaperLayout);
      st.duplexMode = window.YouNexPrintViewerUtils.normalizeDuplexMode(this.centerDuplexMode);
      st.duplexPass = st.duplexMode === "off" ? "all" : window.YouNexPrintViewerUtils.normalizeDuplexPass(this.centerDuplexPass);
      st.rotateToPortrait90 = Boolean(this.centerRotate90);
      st.currentPage = 1;
      window.YouNexPrintViewer.rerenderKeepingShell(st, false);
      this.syncCenterImpositionUi(st.summary);
      return;
    }
    this.refreshPrintCenter();
  },

  buildViewerOpts(base) {
    const isQp = this.centerDocType === "qpaper";
    return {
      ...base,
      compact: true,
      hideImpositionControls: true,
      layoutMode: isQp ? this.centerPaperLayout : "1up",
      duplexMode: this.centerDuplexMode,
      duplexPass: this.centerDuplexMode === "off" ? "all" : this.centerDuplexPass,
      rotateToPortrait90: Boolean(this.centerRotate90),
      zoomMode: (isQp && this.centerPaperLayout !== "1up") ? "fit-page" : "fit-width",
      onOptionsChange: ({ layoutMode, duplexMode, duplexPass, rotateToPortrait90, summary }) => {
        if (this.centerDocType === "qpaper") this.centerPaperLayout = layoutMode;
        this.centerDuplexMode = duplexMode;
        this.centerDuplexPass = duplexPass;
        if (typeof rotateToPortrait90 === "boolean") this.centerRotate90 = rotateToPortrait90;
        this.syncCenterImpositionUi(summary);
      }
    };
  },

  async refreshPrintCenter() {
    const host = document.getElementById("pcViewerHost");
    if (!host || !window.YouNexPrintViewer) return;
    const type = this.centerDocType || "omr";
    const m = EduSaaS.tenantMeta || {};

    if (type === "omr") {
      if (!window.YouNexOmrEngine || typeof window.YouNexOmrEngine.renderOmrSheet !== "function") {
        host.innerHTML = `<div style="padding:28px;background:#2b2b27;color:#f4f3ef;border-radius:8px;text-align:center;">OMR Template Engine loading...</div>`;
        return;
      }
      const ex = this.centerExamId ? ((EduSaaS.data.fullExams || {})[this.centerExamId] || null) : null;
      const qCount = Number(ex?.numQuestions || ex?.qCount || ex?.totalQs || this.centerOmrQs || 50);
      const canvas = document.createElement("canvas");
      const opts = {
        templateId: this.centerOmrTpl || ex?.omrTemplate || "bseb_matric",
        theme: (this.centerOmrTpl === "bseb_matric" || this.centerOmrTpl === "board_press") ? "bw_laser" : (ex?.omrTheme || "royal_indigo"),
        isBlank: true,
        title: m.name || "COACHING INSTITUTE",
        pressTitle: ex?.name || m.name || "ACADEMIC EVALUATION TEST",
        examName: ex?.name || "Academic Evaluation Test",
        subject: ex?.subject || "General Assessment",
        subjectCode: ex?.examCode || "320",
        batch: ex?.batch || "",
        examDate: ex?.date ? EduSaaS.formatDMY(ex.date) : EduSaaS.formatDMY(EduSaaS.today()),
        numQuestions: qCount,
        qCount: qCount,
        totalMarks: Number(ex?.totalMarks || qCount),
        scale: 3.0
      };
      host.innerHTML = `<div style="padding:40px;background:#2c2c2a;color:#c8c5bc;border-radius:8px;text-align:center;font-size:13px;">Rendering crisp 300+ DPI A4 OMR preview...</div>`;
      try {
        await window.YouNexOmrEngine.renderOmrSheet(canvas, opts);
        const dataUrl = canvas.toDataURL("image/png");
        const omrHtml = `<div class="omr-a4-page" style="width:210mm;height:297mm;background:#ffffff;margin:0;padding:0;overflow:hidden;"><img src="${dataUrl}" alt="A4 OMR Sheet" style="width:210mm;height:297mm;display:block;object-fit:contain;" /></div>`;
        this._mountedViewerState = window.YouNexPrintViewer.mount(host, this.buildViewerOpts({
          html: omrHtml,
          title: `${opts.examName} - OMR (${qCount}Q)`,
          docType: "OMR Sheet"
        }));
        this.syncCenterImpositionUi(this._mountedViewerState?.summary);
      } catch (err) {
        host.innerHTML = `<div style="padding:28px;background:#2b2b27;color:#fca5a5;border-radius:8px;text-align:center;">OMR preview error: ${EduSaaS.esc(err?.message || "Failed")}</div>`;
      }
      return;
    }

    if (type === "qpaper") {
      if (!window.YouNexPaperEngine || typeof window.YouNexPaperEngine.buildPaperHtml !== "function") {
        host.innerHTML = `<div style="padding:28px;background:#2b2b27;color:#f4f3ef;border-radius:8px;text-align:center;">Question Paper Engine loading...</div>`;
        return;
      }
      const ex = this.centerExamId ? ((EduSaaS.data.fullExams || {})[this.centerExamId] || null) : null;
      const sampleQs = Array.isArray(ex?.questions) && ex.questions.length > 0
        ? ex.questions
        : [
            { q: "Which layer of the Earth's atmosphere contains the ozone shield?", a: "Troposphere", b: "Stratosphere", c: "Mesosphere", d: "Thermosphere" },
            { q: "The Tropic of Cancer passes through how many Indian states?", a: "6 States", b: "7 States", c: "8 States", d: "9 States" },
            { q: "Which river is known as the 'Dakshin Ganga'?", a: "Krishna", b: "Kaveri", c: "Godavari", d: "Mahanadi" },
            { q: "Which soil is most suitable for cotton cultivation in India?", a: "Alluvial Soil", b: "Black Regur Soil", c: "Laterite Soil", d: "Red Soil" },
            { q: "What is the standard Meridian of India?", a: "82°30' E", b: "75°30' E", c: "90°00' E", d: "68°30' E" },
            { q: "Which mountain range separates Europe from Asia?", a: "Alps", b: "Andes", c: "Ural Mountains", d: "Rockies" },
            { q: "The highest peak of the Eastern Ghats is:", a: "Anamudi", b: "Jindhagada", c: "Doda Betta", d: "Mahendragiri" },
            { q: "Which plateau is known as the 'Storehouse of Minerals'?", a: "Deccan Plateau", b: "Malwa Plateau", c: "Chota Nagpur", d: "Ladakh" },
            { q: "Monsoon winds in India are caused mainly by:", a: "Ocean currents", b: "Seasonal wind reversal", c: "Earthquakes", d: "Tides" },
            { q: "Which strait separates India from Sri Lanka?", a: "Malacca Strait", b: "Palk Strait", c: "Hormuz Strait", d: "Bering Strait" },
            { q: "Jim Corbett National Park is located in which state?", a: "Assam", b: "Uttarakhand", c: "Gujarat", d: "Rajasthan" },
            { q: "Which is the largest freshwater lake in India?", a: "Chilika Lake", b: "Wular Lake", c: "Sambhar Lake", d: "Pulicat Lake" },
            { q: "Which city is known as the 'Manchester of India'?", a: "Surat", b: "Mumbai", c: "Ahmedabad", d: "Kanpur" },
            { q: "The Sundarbans delta is formed by which rivers?", a: "Ganga and Brahmaputra", b: "Indus and Ravi", c: "Krishna and Kaveri", d: "Narmada and Tapi" },
            { q: "Which state has the longest coastline in India?", a: "Maharashtra", b: "Tamil Nadu", c: "Andhra Pradesh", d: "Gujarat" },
            { q: "Which planet is known as the 'Morning Star'?", a: "Mars", b: "Venus", c: "Jupiter", d: "Mercury" },
            { q: "Kaziranga National Park is famous for which animal?", a: "Asiatic Lion", b: "One-horned Rhino", c: "Snow Leopard", d: "Bengal Tiger" },
            { q: "Which is the highest dam in India?", a: "Bhakra Nangal", b: "Hirakud Dam", c: "Tehri Dam", d: "Sardar Sarovar" },
            { q: "The Green Revolution in India was mainly associated with:", a: "Milk", b: "Wheat & Rice", c: "Fish", d: "Oilseeds" },
            { q: "Which river flows through a rift valley in India?", a: "Ganga", b: "Yamuna", c: "Narmada", d: "Brahmaputra" },
            { q: "What is the capital of Mizoram?", a: "Shillong", b: "Imphal", c: "Kohima", d: "Aizawl" },
            { q: "Which pass connects Srinagar to Leh?", a: "Nathu La", b: "Zoji La", c: "Rohtang Pass", d: "Bhor Ghat" },
            { q: "Which mineral is known as 'Black Gold'?", a: "Iron", b: "Copper", c: "Coal", d: "Mica" },
            { q: "Luni river drains into which region?", a: "Bay of Bengal", b: "Arabian Sea", c: "Rann of Kutch", d: "Chilika Lake" },
            { q: "Which Indian state receives the highest annual rainfall?", a: "Kerala", b: "Meghalaya", c: "Assam", d: "Goa" },
            { q: "The headquarters of the Survey of India is located in:", a: "New Delhi", b: "Dehradun", c: "Kolkata", d: "Pune" },
            { q: "Which crop is known as a 'Kharif' crop?", a: "Wheat", b: "Mustard", c: "Paddy (Rice)", d: "Barley" },
            { q: "Which ocean is the smallest among the five major oceans?", a: "Indian Ocean", b: "Arctic Ocean", c: "Atlantic Ocean", d: "Southern Ocean" },
            { q: "Chipko Movement was started primarily to protect:", a: "Rivers", b: "Forests", c: "Wetlands", d: "Glaciers" },
            { q: "Which line divides India almost into two equal halves?", a: "Equator", b: "Tropic of Capricorn", c: "Tropic of Cancer", d: "Arctic Circle" },
            { q: "Which gas makes up the largest proportion of Earth's atmosphere?", a: "Oxygen", b: "Nitrogen", c: "Carbon Dioxide", d: "Argon" },
            { q: "The instrument used to measure atmospheric pressure is:", a: "Thermometer", b: "Barometer", c: "Hygrometer", d: "Anemometer" },
            { q: "Which Indian river is called the 'Sorrow of Bihar'?", a: "Ganga", b: "Gandak", c: "Kosi", d: "Son" },
            { q: "Sundar Pichai leads which global technology company?", a: "Microsoft", b: "Google / Alphabet", c: "Meta", d: "Apple" },
            { q: "The largest desert in the world (hot desert) is:", a: "Thar Desert", b: "Gobi Desert", c: "Sahara Desert", d: "Kalahari Desert" },
            { q: "Which latitude is known as the Arctic Circle?", a: "23.5° N", b: "66.5° N", c: "66.5° S", d: "23.5° S" },
            { q: "Gir National Park in Gujarat is the only natural home of:", a: "Bengal Tiger", b: "Asiatic Lion", c: "Indian Leopard", d: "Clouded Leopard" },
            { q: "Which type of soil covers the largest area in India?", a: "Black Soil", b: "Alluvial Soil", c: "Laterite Soil", d: "Mountain Soil" },
            { q: "Which is the longest railway platform region in India?", a: "Mumbai", b: "Hubballi", c: "Chennai", d: "Jaipur" },
            { q: "What is the SI unit of electrical resistance?", a: "Volt", b: "Ampere", c: "Ohm", d: "Watt" }
          ];
      const examObj = ex || {
        name: "Academic Evaluation Test",
        subject: "General Studies & Geography",
        totalMarks: sampleQs.length,
        durationMin: 60,
        date: EduSaaS.today()
      };
      const cfg = {
        templateId: "classic_2col",
        headerText: "QUESTION PAPER",
        instructions: "Each question carries 1 mark. Choose the correct option (A / B / C / D) and darken your answer on the OMR sheet.",
        addressText: "★ ALL THE BEST ★",
        sideWatermark: m.name || "OFFICIAL EXAM PAPER",
        smartOptionCols: true,
        columnFlow: "col"
      };
      const styleHtml = window.YouNexPaperEngine.getPaperStyles("classic_2col");
      const bodyHtml = window.YouNexPaperEngine.buildPaperHtml(examObj, cfg, "A", sampleQs, [], null, true);
      this._mountedViewerState = window.YouNexPrintViewer.mount(host, this.buildViewerOpts({
        html: styleHtml + bodyHtml,
        title: `${examObj.name} - Question Paper (Set A)`,
        docType: "Question Paper"
      }));
      this.syncCenterImpositionUi(this._mountedViewerState?.summary);
      return;
    }

    if (type === "idcards") {
      const doc = this.buildBatchIdCardsHtml(this.centerBatch || "ALL", "ALL");
      this._mountedViewerState = window.YouNexPrintViewer.mount(host, this.buildViewerOpts(doc));
      this.syncCenterImpositionUi(this._mountedViewerState?.summary);
      return;
    }

    if (type === "admit") {
      const doc = this.buildAdmitCardsHtml(this.centerBatch || "ALL", this.centerExamId || "");
      this._mountedViewerState = window.YouNexPrintViewer.mount(host, this.buildViewerOpts(doc));
      this.syncCenterImpositionUi(this._mountedViewerState?.summary);
      return;
    }

    if (type === "answerkey") {
      const doc = this.buildAnswerKeyHtml(this.centerExamId || "");
      this._mountedViewerState = window.YouNexPrintViewer.mount(host, this.buildViewerOpts(doc));
      this.syncCenterImpositionUi(this._mountedViewerState?.summary);
      return;
    }

    if (type === "receipt") {
      const doc = this.buildFeeReceiptSampleHtml();
      this._mountedViewerState = window.YouNexPrintViewer.mount(host, this.buildViewerOpts(doc));
      this.syncCenterImpositionUi(this._mountedViewerState?.summary);
      return;
    }

    const doc = this.buildNoticeSheetHtml();
    this._mountedViewerState = window.YouNexPrintViewer.mount(host, this.buildViewerOpts(doc));
    this.syncCenterImpositionUi(this._mountedViewerState?.summary);
  },

  onAdmitExamChange(examId) {
    this.admitExamId = examId || "";
    const ex = (EduSaaS.data.fullExams || {})[examId] || (EduSaaS.data.exams || {})[examId];
    if (ex && ex.batch) this.admitBatch = ex.batch;
    EduSaaS.renderAll();
  },

  printAdmitCards(overrideExamId = "") {
    const m = EduSaaS.tenantMeta;
    const linkedId = overrideExamId || this.admitExamId || "";
    const linkedExam = linkedId ? ((EduSaaS.data.fullExams || {})[linkedId] || (EduSaaS.data.exams || {})[linkedId]) : null;
    const examTitle = linkedExam
      ? (linkedExam.name || linkedExam.title)
      : (document.getElementById("acExamTitle")?.value || "Monthly OMR Assessment Test").trim();
    const examDate = linkedExam
      ? (linkedExam.date || EduSaaS.today())
      : (document.getElementById("acExamDate")?.value || EduSaaS.today());
    const examTime = (document.getElementById("acExamTime")?.value || linkedExam?.examTime || "10:00 AM — 01:00 PM").trim();
    const center = (document.getElementById("acCenter")?.value || linkedExam?.examCenter || m.city || "Main Coaching Campus").trim();
    const targetBatch = linkedExam?.batch || this.admitBatch;

    let stus = [];
    if (linkedExam && window.FullExamMod && typeof FullExamMod.getEligibleStudentsSplit === "function") {
      stus = FullExamMod.getEligibleStudentsSplit(linkedExam).all;
    } else {
      stus = Object.values(EduSaaS.data.students || {})
        .filter(s => s.status === "Active" && (targetBatch === "ALL" || s.batch === targetBatch))
        .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
    }
    if (!stus.length) return EduSaaS.toast("Koi active student nahi mila");

    const seating = (linkedExam && linkedExam.seatingPlan) || {};
    const logo = m.logoUrl ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:44px;height:44px;border-radius:8px;object-fit:cover;border:1px solid #cbd5e1;"/>` : "";
    const qrMaker = window.YouNexBsebBooklet?.generateRealQrDataUri
      ? (p) => window.YouNexBsebBooklet.generateRealQrDataUri(p)
      : () => "";

    const ticketCards = stus.map(s => {
      const initial = EduSaaS.esc((s.name || "S").trim()[0].toUpperCase());
      const seatInfo = seating[s.id] || null;
      const photo = s.photoUrl
        ? `<img src="${EduSaaS.esc(s.photoUrl)}" style="width:68px;height:78px;border-radius:8px;object-fit:cover;border:1.5px solid #cbd5e1;" />`
        : `<div style="width:68px;height:78px;border-radius:8px;border:1.5px solid #cbd5e1;background:#eff6ff;color:#1e3a8a;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:24px;">${initial}</div>`;
      const qrStr = `ADMIT:${s.id}|ROLL:${s.admNo}|EXM:${linkedId || examTitle}`;
      const qrUri = qrMaker(qrStr);

      return `
        <div style="border:2px solid #0f172a;border-radius:10px;padding:14px 16px;margin-bottom:14px;page-break-inside:avoid;font-family:'DM Sans','Noto Sans Devanagari',sans-serif;background:#fff;">
          <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #1a56db;padding-bottom:8px;margin-bottom:10px;">
            <div style="display:flex;align-items:center;gap:10px;">
              ${logo}
              <div>
                <div style="font-size:16px;font-weight:800;text-transform:uppercase;color:#0f172a;">${EduSaaS.esc(m.name)}</div>
                <div style="font-size:11px;color:#475569;">${EduSaaS.esc(m.city || '')} ${m.mobile ? '• Mob: ' + EduSaaS.esc(m.mobile) : ''}</div>
              </div>
            </div>
            <div style="text-align:right;">
              <div style="background:#0f172a;color:#fff;padding:3px 10px;border-radius:5px;font-size:11px;font-weight:800;display:inline-block;">ADMIT CARD</div>
              <div style="font-size:11px;margin-top:3px;font-weight:700;color:#1a56db;">Roll No: ${EduSaaS.esc(s.admNo)}${s._serialCode ? ` · Sr: ${EduSaaS.esc(s._serialCode)}` : ''}</div>
            </div>
          </div>
          <div style="display:flex;gap:14px;align-items:flex-start;">
            ${photo}
            <div style="flex:1;font-size:12px;line-height:1.65;">
              <div><b>Exam:</b> ${EduSaaS.esc(examTitle)}${linkedExam?.subject ? ` (${EduSaaS.esc(linkedExam.subject)})` : ''}</div>
              <div><b>Student Name:</b> ${EduSaaS.esc(s.name)} ${s.father ? ` &nbsp;|&nbsp; <b>Father:</b> ${EduSaaS.esc(s.father)}` : ''}</div>
              <div><b>Course / Batch:</b> ${EduSaaS.esc(s.course || '')} (${EduSaaS.esc(s.batch || '')})</div>
              <div><b>Exam Date &amp; Time:</b> ${EduSaaS.formatDMY(examDate)} • ${EduSaaS.esc(examTime)}</div>
              <div><b>Exam Center:</b> ${EduSaaS.esc(center)}${seatInfo ? ` &nbsp;|&nbsp; <b>Room:</b> ${EduSaaS.esc(seatInfo.room)} &nbsp;|&nbsp; <b>Seat:</b> #${EduSaaS.esc(seatInfo.seatNo)}` : ''}${s._autoSet ? ` &nbsp;|&nbsp; <b>Set:</b> ${EduSaaS.esc(s._autoSet)}` : ''}</div>
            </div>
            ${qrUri ? `<img src="${qrUri}" alt="Admit QR" style="width:68px;height:68px;display:block;border:1px solid #cbd5e1;" />` : `<div class="admit-qr-slot" data-qr="${EduSaaS.esc(qrStr)}"></div>`}
          </div>
          <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:14px;padding-top:8px;border-top:1px dashed #cbd5e1;font-size:10.5px;color:#334155;">
            <span>Note: Report 15 minutes before exam with this Admit Card &amp; Blue/Black Ball Pen.</span>
            <span style="border-top:1px solid #0f172a;padding-top:3px;font-weight:700;">Controller of Exams</span>
          </div>
        </div>
      `;
    });

    const sheetPages = [];
    for (let i = 0; i < ticketCards.length; i += 2) {
      const chunk = ticketCards.slice(i, i + 2);
      const isLast = i + 2 >= ticketCards.length;
      sheetPages.push(`<div class="yn-pdf-sheet" style="width:202mm;min-height:284mm;margin:0 auto;padding:8mm;box-sizing:border-box;background:#ffffff;page-break-after:${isLast ? 'auto' : 'always'};break-after:${isLast ? 'auto' : 'page'};">${chunk.join("")}</div>`);
    }

    if (window.YouNexPdfEngine && window.YouNexPdfEngine.isHtmlPdfReady()) {
      window.YouNexPdfEngine.downloadHtmlSheetsAsPdf({
        styleHtml: `<style>@page { size: A4 portrait; margin: 5mm; }</style>`,
        bodyHtml: sheetPages.join(""),
        filename: `${examTitle}_AdmitCards_HD.pdf`,
        orientation: "portrait",
        sheetSelector: ".yn-pdf-sheet",
        marginMm: 4,
        loaderLabel: "Generating Ultra-HD Admit Cards PDF..."
      });
      return;
    }

    EduSaaS.printA4(`<div>${ticketCards.join("")}</div>`);
    setTimeout(() => {
      document.querySelectorAll(".admit-qr-slot").forEach(el => {
        el.innerHTML = "";
        new QRCode(el, { text: el.dataset.qr, width: 64, height: 64 });
      });
    }, 80);
  },

  collectStudentExamResults(s) {
    const rows = [];
    const seen = new Set();
    const fullExams = EduSaaS.data.fullExams || {};
    const exams = EduSaaS.data.exams || {};
    const mcqTests = EduSaaS.data.mcqTests || {};
    const resultsMap = EduSaaS.data.results || {};
    const attemptsMap = EduSaaS.data.examAttempts || {};

    // 1. Nested results[examId][studentId] = marks
    Object.entries(resultsMap).forEach(([exId, entry]) => {
      if (!entry || typeof entry !== "object") return;
      // Legacy flat object record support
      if (entry.studentId === s.id || (entry.rollNo && String(entry.rollNo) === String(s.admNo))) {
        seen.add(exId);
        const score = Number(entry.obtained ?? entry.marks ?? entry.score ?? 0);
        const maxM = Number(entry.total ?? entry.maxMarks ?? 100);
        rows.push({
          title: entry.examTitle || entry.title || "Coaching Test",
          date: entry.date || "",
          score, maxM,
          pct: maxM ? Math.round((score / maxM) * 100) : 0,
          rank: entry.rank || ""
        });
        return;
      }

      if (entry[s.id] === undefined) return;
      const meta = fullExams[exId] || exams[exId] || mcqTests[exId];
      if (meta && meta.resultPublished === false) return;
      seen.add(exId);
      const score = Number(entry[s.id] || 0);
      const maxM = Number(meta?.totalMarks || (Array.isArray(meta?.questions) ? meta.questions.reduce((a, q) => a + Number(q.marks || 1), 0) : 100) || 100);
      const allScores = Object.values(entry).map(v => Number(v || 0)).sort((a, b) => b - a);
      const rank = allScores.indexOf(score) + 1;
      rows.push({
        title: (meta?.name || meta?.title || exId) + (meta?.subject ? ` (${meta.subject})` : ""),
        date: meta?.date || "",
        score, maxM,
        pct: maxM ? Math.round((score / maxM) * 100) : 0,
        rank: rank > 0 ? rank : ""
      });
    });

    // 2. examAttempts[examId][studentId] (CBT & OMR attempts not yet in resultsMap)
    Object.entries(attemptsMap).forEach(([exId, stuMap]) => {
      if (seen.has(exId) || !stuMap || !stuMap[s.id]) return;
      const att = stuMap[s.id];
      const meta = fullExams[exId] || exams[exId] || mcqTests[exId];
      if (meta && meta.resultPublished === false) return;
      const score = Number(att.score ?? 0);
      const maxM = Number(att.totalMarks || meta?.totalMarks || 100);
      const allScores = Object.values(stuMap).map(x => Number(x?.score ?? 0)).sort((a, b) => b - a);
      const rank = allScores.indexOf(score) + 1;
      rows.push({
        title: (meta?.name || meta?.title || exId) + (meta?.subject ? ` (${meta.subject})` : ""),
        date: meta?.date || (att.submittedAt || "").slice(0, 10),
        score, maxM,
        pct: maxM ? Math.round((score / maxM) * 100) : 0,
        rank: rank > 0 ? rank : ""
      });
    });

    rows.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
    return rows;
  },

  printProgressReport(stuId, remarks) {
    const s = (EduSaaS.data.students || {})[stuId];
    if (!s) return EduSaaS.toast("Student select karein");
    const m = EduSaaS.tenantMeta;

    // Attendance summary across all recorded dates
    let attTotal = 0, attPresent = 0;
    Object.values(EduSaaS.data.attendance || {}).forEach(dayMap => {
      const bMap = (dayMap || {})[s.batch] || {};
      if (bMap[s.id]) {
        attTotal++;
        if (bMap[s.id] === "Present" || bMap[s.id] === "Late") attPresent++;
      }
    });
    const attPct = attTotal ? Math.round((attPresent / attTotal) * 100) : 0;

    // Exam results collected accurately across OMR, FullExam, and Online CBT
    const results = this.collectStudentExamResults(s);
    const netFee = Math.max(0, Number(s.totalFee || 0) - Number(s.discount || 0));
    const dueFee = Math.max(0, netFee - Number(s.paidFee || 0));
    const logo = m.logoUrl ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:54px;height:54px;border-radius:10px;object-fit:cover;border:1px solid #cbd5e1;"/>` : "";

    EduSaaS.printA4(`
      <div style="border:2px solid #0f172a;padding:22px;font-family:Inter,'Noto Sans Devanagari',sans-serif;min-height:920px;display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2.5px solid #1a56db;padding-bottom:12px;margin-bottom:16px;">
            <div style="display:flex;align-items:center;gap:12px;">
              ${logo}
              <div>
                <h1 style="margin:0;font-size:21px;text-transform:uppercase;color:#0f172a;">${EduSaaS.esc(m.name)}</h1>
                <div style="font-size:12px;color:#475569;">${EduSaaS.esc(m.city || '')} ${m.mobile ? '• Mob: ' + EduSaaS.esc(m.mobile) : ''}</div>
              </div>
            </div>
            <div style="text-align:right;">
              <div style="font-weight:800;color:#1a56db;font-size:15px;">STUDENT PROGRESS REPORT</div>
              <div style="font-size:11.5px;color:#475569;">Generated: ${EduSaaS.formatDMY(EduSaaS.today())}</div>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:12px;font-size:12.5px;margin-bottom:16px;">
            <div><b>Student Name:</b> ${EduSaaS.esc(s.name)}</div>
            <div><b>Serial Roll No:</b> ${EduSaaS.esc(s.admNo)}</div>
            <div><b>Father Name:</b> ${EduSaaS.esc(s.father || '—')}</div>
            <div><b>Course / Batch:</b> ${EduSaaS.esc(s.course || '')} (${EduSaaS.esc(s.batch || '')})</div>
            <div><b>Attendance Summary:</b> ${attPresent}/${attTotal} Days (<b>${attPct}%</b>)</div>
            <div><b>Fee Status:</b> Paid ₹${s.paidFee || 0} / ₹${netFee} ${dueFee > 0 ? `<b style="color:#dc2626;">(Due ₹${dueFee})</b>` : `<b style="color:#059669;">(Cleared)</b>`}</div>
          </div>

          <h3 style="font-size:14px;margin:0 0 8px;color:#0f172a;">Test &amp; Examination Performance (${results.length} Exams)</h3>
          <table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:18px;">
            <tr style="background:#f1f5f9;">
              <th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">Exam / Test Title</th>
              <th style="border:1px solid #cbd5e1;padding:8px;text-align:center;">Date</th>
              <th style="border:1px solid #cbd5e1;padding:8px;text-align:center;">Marks</th>
              <th style="border:1px solid #cbd5e1;padding:8px;text-align:center;">Percentage</th>
              <th style="border:1px solid #cbd5e1;padding:8px;text-align:center;">Rank / Grade</th>
            </tr>
            ${results.length ? results.map(r => `<tr>
                <td style="border:1px solid #cbd5e1;padding:8px;"><b>${EduSaaS.esc(r.title)}</b></td>
                <td style="border:1px solid #cbd5e1;padding:8px;text-align:center;">${EduSaaS.formatDMY(r.date || '')}</td>
                <td style="border:1px solid #cbd5e1;padding:8px;text-align:center;">${r.score} / ${r.maxM}</td>
                <td style="border:1px solid #cbd5e1;padding:8px;text-align:center;"><b>${r.pct}%</b></td>
                <td style="border:1px solid #cbd5e1;padding:8px;text-align:center;">${EduSaaS.esc(r.rank ? 'Rank #' + r.rank : (r.pct >= 75 ? 'A+' : r.pct >= 60 ? 'A' : r.pct >= 45 ? 'B' : 'Needs Effort'))}</td>
              </tr>`).join("") : `<tr><td colspan="5" style="border:1px solid #cbd5e1;padding:12px;text-align:center;color:#64748b;">No exam marks recorded yet — Attendance &amp; Fee progress shown above.</td></tr>`}
          </table>

          <div style="border:1px solid #cbd5e1;border-radius:8px;padding:12px;font-size:13px;">
            <b>Faculty / Director Remarks (PTM):</b>
            <div style="margin-top:6px;color:#1e293b;">${EduSaaS.esc(remarks || "Regular class attendance aur daily revision se performance aur behtar hogi.")}</div>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;margin-top:46px;font-size:12px;">
          <div style="border-top:1px solid #0f172a;padding-top:5px;width:150px;text-align:center;">Parent Signature</div>
          <div style="border-top:1px solid #0f172a;padding-top:5px;width:150px;text-align:center;">Class Teacher</div>
          <div style="border-top:1px solid #0f172a;padding-top:5px;width:160px;text-align:center;font-weight:700;">Director Signature</div>
        </div>
      </div>
    `);
  },

  printCertificate(stuId, awardTitle) {
    if (!EduSaaS.hasFeature("topper_certificates")) {
      return EduSaaS.toast("A4 Certificates Pro Plan me available hai!");
    }
    const s = (EduSaaS.data.students || {})[stuId];
    if (!s) return EduSaaS.toast("Student select karein");
    const m = EduSaaS.tenantMeta;
    const logo = m.logoUrl ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:70px;height:70px;object-fit:cover;border-radius:12px;"/>` : "";
    EduSaaS.printA4(`
      <div style="border:6px double #1e3a8a;padding:16mm;min-height:265mm;text-align:center;font-family:Inter,sans-serif;display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          ${logo}
          <h1 style="font-size:26px;margin:8px 0 4px;color:#0f172a;text-transform:uppercase;">${EduSaaS.esc(m.name)}</h1>
          <p style="font-size:13px;color:#475569;">${EduSaaS.esc(m.city || '')}</p>
          <div style="margin:24px 0 14px;font-size:28px;font-weight:800;color:#b45309;letter-spacing:2px;">CERTIFICATE OF ACHIEVEMENT</div>
          <p style="font-size:15px;color:#334155;">This is proudly awarded to</p>
          <div style="font-size:26px;font-weight:800;color:#1a56db;border-bottom:2px solid #cbd5e1;display:inline-block;padding:4px 28px;margin:10px 0;">${EduSaaS.esc(s.name)}</div>
          <p style="font-size:14.5px;line-height:1.8;max-width:150mm;margin:14px auto;">
            Roll No: <b>${EduSaaS.esc(s.admNo)}</b>, Batch: <b>${EduSaaS.esc(s.batch)}</b> for outstanding performance in <b>${EduSaaS.esc(awardTitle)}</b>.
          </p>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:40px;">
          <div style="font-size:12px;">Date: <b>${EduSaaS.formatDMY(EduSaaS.today())}</b></div>
          <div id="certQrDiv"></div>
          <div style="border-top:1.5px solid #0f172a;padding-top:5px;font-weight:700;font-size:13px;">Director Signature</div>
        </div>
      </div>
    `);
    setTimeout(() => {
      const box = document.getElementById("certQrDiv");
      if (box) new QRCode(box, { text: `CERT:${s.admNo}|${m.name}`, width: 68, height: 68 });
    }, 60);
  },

  printMarketingPoster() {
    const m = EduSaaS.tenantMeta;
    const badge = (document.getElementById("psBadge")?.value || "ADMISSIONS OPEN • NEW BATCH").trim();
    const headline = (document.getElementById("psHeadline")?.value || "Class 10th & 12th Board + Competitive Batches").trim();
    const sub = (document.getElementById("psSub")?.value || "Limited Seats • 3 Days Free Demo Classes • Daily OMR & Doubt Support").trim();
    const highlights = (document.getElementById("psPoints")?.value || "Experienced Faculty & Printed Notes\nWeekly OMR & Online CBT Tests\nQR Attendance & Parent WhatsApp Alerts").split("\n").filter(Boolean);
    const admUrl = `${location.origin}/admission?t=${encodeURIComponent(EduSaaS.session.tenantId)}`;
    const logo = m.logoUrl ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:74px;height:74px;border-radius:14px;object-fit:cover;background:#fff;padding:4px;"/>` : "";

    EduSaaS.printA4(`
      <div style="background:#0f172a;color:#ffffff;padding:34px;border-radius:18px;font-family:Inter,sans-serif;min-height:920px;display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div style="display:flex;align-items:center;gap:16px;border-bottom:1px solid rgba(255,255,255,0.16);padding-bottom:18px;margin-bottom:26px;">
            ${logo}
            <div>
              <div style="font-size:28px;font-weight:900;letter-spacing:-0.02em;text-transform:uppercase;">${EduSaaS.esc(m.name)}</div>
              <div style="font-size:14px;color:#cbd5e1;margin-top:2px;">${EduSaaS.esc(m.city || '')}</div>
            </div>
          </div>

          <div style="display:inline-block;background:#f59e0b;color:#0f172a;font-weight:800;font-size:13px;padding:7px 16px;border-radius:6px;letter-spacing:0.06em;margin-bottom:18px;">
            ${EduSaaS.esc(badge)}
          </div>

          <h1 style="font-size:38px;line-height:1.15;font-weight:900;margin:0 0 14px;color:#ffffff;">${EduSaaS.esc(headline)}</h1>
          <p style="font-size:17px;color:#cbd5e1;line-height:1.55;margin-bottom:28px;">${EduSaaS.esc(sub)}</p>

          <div style="background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.16);border-radius:14px;padding:20px 22px;">
            <div style="font-size:13px;font-weight:700;color:#93c5fd;margin-bottom:12px;text-transform:uppercase;letter-spacing:0.08em;">Key Highlights</div>
            ${highlights.map(pt => `<div style="font-size:16px;font-weight:600;padding:7px 0;border-bottom:1px dashed rgba(255,255,255,0.14);">✓ &nbsp;${EduSaaS.esc(pt)}</div>`).join("")}
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;background:#ffffff;color:#0f172a;border-radius:14px;padding:18px 22px;margin-top:28px;">
          <div>
            <div style="font-size:12px;font-weight:700;color:#1d4ed8;text-transform:uppercase;">Call / WhatsApp for Free Demo</div>
            <div style="font-size:26px;font-weight:900;margin:3px 0;">${EduSaaS.esc(m.mobile || 'Contact Office')}</div>
            <div style="font-size:12px;color:#475569;">Scan QR code for instant Online Admission Enquiry</div>
          </div>
          <div id="posterQrDiv" style="padding:6px;background:#fff;border:1px solid #e2e8f0;border-radius:8px;"></div>
        </div>
      </div>
    `);

    setTimeout(() => {
      const box = document.getElementById("posterQrDiv");
      if (box) new QRCode(box, { text: admUrl, width: 92, height: 92 });
    }, 80);
  }
};

EduSaaS.registerModule({
  id: "printstudio",
  title: "A4 Print Studio",
  shortTitle: "Print",
  icon: "badge",
  featureKey: "id_card_studio",
  order: 14,
  render(el, app) {
    const batches = Object.values(app.data.batches || {});
    const stus = Object.values(app.data.students || {})
      .filter(s => s.status === "Active")
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
    const certUnlocked = app.hasFeature("topper_certificates");
    const t = PrintStudioMod.subTab;
    const filteredIdStus = stus.filter(s => PrintStudioMod.idBatch === "ALL" || s.batch === PrintStudioMod.idBatch);
    if (PrintStudioMod.idStudent !== "ALL" && !filteredIdStus.some(s => s.id === PrintStudioMod.idStudent)) {
      PrintStudioMod.idStudent = "ALL";
    }
    const previewStu = (PrintStudioMod.idStudent !== "ALL"
      ? filteredIdStus.find(s => s.id === PrintStudioMod.idStudent)
      : filteredIdStus[0]) || {
      id: "DEMO", admNo: "1", name: "Aarav Sharma", batch: batches[0]?.name || "Morning Batch",
      course: Object.values(app.data.courses || {})[0]?.name || "Class 12th Board", father: "Rajesh Sharma", mobile: "9876543210"
    };
    const printCount = PrintStudioMod.idStudent !== "ALL" ? 1 : filteredIdStus.length;
    const sheetCount = Math.max(1, Math.ceil(printCount / 9));

    el.innerHTML = `<div class="card">
      <div class="card-header">
        <div class="card-title">A4 Print Studio &amp; Embedded Document Viewer</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn ${t === 'center' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="PrintStudioMod.subTab='center';EduSaaS.renderAll()">Print Center</button>
          <button class="btn ${t === 'idcards' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="PrintStudioMod.subTab='idcards';EduSaaS.renderAll()">Portrait ID Cards</button>
          <button class="btn ${t === 'admit' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="PrintStudioMod.subTab='admit';EduSaaS.renderAll()">Admit Cards</button>
          <button class="btn ${t === 'report' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="PrintStudioMod.subTab='report';EduSaaS.renderAll()">Report Card</button>
          <button class="btn ${t === 'certificates' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="PrintStudioMod.subTab='certificates';EduSaaS.renderAll()">Certificates ${certUnlocked ? '' : '(PRO)'}</button>
          <button class="btn ${t === 'poster' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="PrintStudioMod.subTab='poster';EduSaaS.renderAll()">Poster</button>
        </div>
      </div>

      ${t === "center" ? (() => {
        const allEx = Object.values(app.data.fullExams || {});
        const recents = window.YouNexPrintViewer ? window.YouNexPrintViewer.getRecentPrints().slice(0, 5) : [];
        return `
          <div class="pc-layout">
            <div class="pc-controls">
              <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--primary);">Document Setup</div>
              <div class="form-group" style="margin:0;">
                <label>Document Type</label>
                <select onchange="PrintStudioMod.centerDocType=this.value;EduSaaS.renderAll()">
                  <option value="omr" ${PrintStudioMod.centerDocType === 'omr' ? 'selected' : ''}>A4 OMR Sheet (Blank / Exam)</option>
                  <option value="qpaper" ${PrintStudioMod.centerDocType === 'qpaper' ? 'selected' : ''}>Question Paper (Board Press Set A)</option>
                  <option value="answerkey" ${PrintStudioMod.centerDocType === 'answerkey' ? 'selected' : ''}>Answer Key Sheet (Set A)</option>
                  <option value="idcards" ${PrintStudioMod.centerDocType === 'idcards' ? 'selected' : ''}>Student Portrait ID Cards (3×3)</option>
                  <option value="admit" ${PrintStudioMod.centerDocType === 'admit' ? 'selected' : ''}>Batch Admit Cards</option>
                  <option value="receipt" ${PrintStudioMod.centerDocType === 'receipt' ? 'selected' : ''}>Fee Receipt (Latest / Sample)</option>
                  <option value="notice" ${PrintStudioMod.centerDocType === 'notice' ? 'selected' : ''}>Official Coaching Notice</option>
                </select>
              </div>
              ${(PrintStudioMod.centerDocType === 'omr' || PrintStudioMod.centerDocType === 'qpaper' || PrintStudioMod.centerDocType === 'answerkey' || PrintStudioMod.centerDocType === 'admit') ? `
                <div class="form-group" style="margin:0;">
                  <label>Link Exam (Optional)</label>
                  <select onchange="PrintStudioMod.centerExamId=this.value;PrintStudioMod.refreshPrintCenter()">
                    <option value="">-- Practice / Standalone --</option>
                    ${allEx.map(ex => `<option value="${app.esc(ex.id)}" ${PrintStudioMod.centerExamId === ex.id ? 'selected' : ''}>${app.esc(ex.examCode ? `[${ex.examCode}] ` : '')}${app.esc(ex.name || ex.title)}</option>`).join("")}
                  </select>
                </div>
              ` : ''}
              ${PrintStudioMod.centerDocType === 'omr' ? `
                <div class="form-group" style="margin:0;">
                  <label>OMR Template</label>
                  <select onchange="PrintStudioMod.centerOmrTpl=this.value;PrintStudioMod.refreshPrintCenter()">
                    <option value="bseb_matric" ${PrintStudioMod.centerOmrTpl === 'bseb_matric' ? 'selected' : ''}>Bihar Board 10th Matric (Exact Replica)</option>
                    <option value="board_press" ${PrintStudioMod.centerOmrTpl === 'board_press' ? 'selected' : ''}>Board Press Pure B&amp;W (Barcode + Photo)</option>
                    <option value="apex_grid" ${PrintStudioMod.centerOmrTpl === 'apex_grid' ? 'selected' : ''}>Apex Modern Matrix</option>
                    <option value="bseb_official" ${PrintStudioMod.centerOmrTpl === 'bseb_official' ? 'selected' : ''}>BSEB Official Board</option>
                    <option value="nta_clean" ${PrintStudioMod.centerOmrTpl === 'nta_clean' ? 'selected' : ''}>NTA Clean Grid</option>
                    <option value="upsc_minimal" ${PrintStudioMod.centerOmrTpl === 'upsc_minimal' ? 'selected' : ''}>UPSC Minimal Sheet</option>
                    <option value="ssc_dual" ${PrintStudioMod.centerOmrTpl === 'ssc_dual' ? 'selected' : ''}>SSC Dual Column</option>
                    <option value="bseb_pro" ${PrintStudioMod.centerOmrTpl === 'bseb_pro' ? 'selected' : ''}>Classic Board Pro</option>
                  </select>
                </div>
                <div class="form-group" style="margin:0;">
                  <label>Question Count</label>
                  <select onchange="PrintStudioMod.centerOmrQs=Number(this.value)||50;PrintStudioMod.refreshPrintCenter()">
                    ${[20, 50, 70, 80, 100].map(q => `<option value="${q}" ${Number(PrintStudioMod.centerOmrQs) === q ? 'selected' : ''}>${q} Questions</option>`).join("")}
                  </select>
                </div>
              ` : ''}
              ${(PrintStudioMod.centerDocType === 'idcards' || PrintStudioMod.centerDocType === 'admit') ? `
                <div class="form-group" style="margin:0;">
                  <label>Target Batch</label>
                  <select onchange="PrintStudioMod.centerBatch=this.value;PrintStudioMod.refreshPrintCenter()">
                    <option value="ALL" ${PrintStudioMod.centerBatch === 'ALL' ? 'selected' : ''}>All Active Batches (${stus.length})</option>
                    ${batches.map(b => `<option value="${app.esc(b.name)}" ${PrintStudioMod.centerBatch === b.name ? 'selected' : ''}>${app.esc(b.name)}</option>`).join("")}
                  </select>
                </div>
              ` : ''}
              <div class="pc-imposition-box">
                <div class="pc-imposition-head">
                  <span class="material-icons-round" style="font-size:15px;">auto_stories</span>
                  <span>2-in-1 &amp; Duplex Print</span>
                </div>
                ${PrintStudioMod.centerDocType === 'qpaper' ? `
                  <div class="form-group" style="margin:0;">
                    <label>Question Paper Layout</label>
                    <select id="pcPaperLayoutSel" onchange="PrintStudioMod.applyCenterImposition({ layoutMode: this.value })">
                      <option value="1up" ${PrintStudioMod.centerPaperLayout === '1up' ? 'selected' : ''}>Standard (1 Page / Sheet)</option>
                      <option value="2up_copy" ${PrintStudioMod.centerPaperLayout === '2up_copy' ? 'selected' : ''}>2-in-1 Copy (Cut-to-2 · ✂)</option>
                      <option value="2up_seq" ${PrintStudioMod.centerPaperLayout === '2up_seq' ? 'selected' : ''}>2-in-1 Sequential (P1 + P2)</option>
                    </select>
                  </div>
                  <div class="form-group" id="pcRot90Wrap" style="margin:0;display:${PrintStudioMod.centerPaperLayout !== '1up' ? '' : 'none'};">
                    <label>Print Sheet Orientation</label>
                    <select id="pcRot90Sel" onchange="PrintStudioMod.applyCenterImposition({ rotateToPortrait90: this.value === 'rot90' })">
                      <option value="rot90" ${PrintStudioMod.centerRotate90 ? 'selected' : ''}>90° A4 Portrait (Booklet)</option>
                      <option value="land" ${!PrintStudioMod.centerRotate90 ? 'selected' : ''}>True A4 Landscape (297×210)</option>
                    </select>
                  </div>
                ` : ''}
                <div class="form-group" style="margin:0;">
                  <label>Duplex Printing (Both Sides)</label>
                  <select id="pcDuplexModeSel" onchange="PrintStudioMod.applyCenterImposition({ duplexMode: this.value })">
                    <option value="off" ${PrintStudioMod.centerDuplexMode === 'off' ? 'selected' : ''}>Single-Sided (Off)</option>
                    <option value="long" ${PrintStudioMod.centerDuplexMode === 'long' ? 'selected' : ''}>Long-Edge (Book Flip)</option>
                    <option value="short" ${PrintStudioMod.centerDuplexMode === 'short' ? 'selected' : ''}>Short-Edge (Notepad Flip)</option>
                  </select>
                </div>
                <div class="form-group" id="pcDuplexPassWrap" style="margin:0;display:${PrintStudioMod.centerDuplexMode !== 'off' ? '' : 'none'};">
                  <label>Manual Duplex Pass</label>
                  <select id="pcDuplexPassSel" onchange="PrintStudioMod.applyCenterImposition({ duplexPass: this.value })">
                    <option value="all" ${PrintStudioMod.centerDuplexPass === 'all' ? 'selected' : ''}>All Sides (Auto-Duplex)</option>
                    <option value="odd" ${PrintStudioMod.centerDuplexPass === 'odd' ? 'selected' : ''}>Front Only (1, 3, 5…)</option>
                    <option value="even_rev" ${PrintStudioMod.centerDuplexPass === 'even_rev' ? 'selected' : ''}>Back Only (Reversed)</option>
                  </select>
                </div>
                <div class="pc-summary-card" id="pcImpositionSummary" style="display:${PrintStudioMod.centerLastSummary ? '' : 'none'};">${PrintStudioMod.centerLastSummary ? PrintStudioMod.getCenterSummaryText(PrintStudioMod.centerLastSummary) : ''}</div>
              </div>
              <button class="btn btn-primary btn-sm" style="width:100%;" onclick="PrintStudioMod.refreshPrintCenter()">
                <span class="material-icons-round" style="font-size:16px;">refresh</span> Refresh Live Preview
              </button>
              ${recents.length ? `
                <div style="border-top:1px solid var(--border);padding-top:10px;margin-top:4px;">
                  <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:var(--muted);margin-bottom:6px;">Recent Prints</div>
                  <div class="pc-recent-list">
                    ${recents.map(r => `
                      <div class="pc-recent-item">
                        <span class="pc-recent-title" title="${app.esc(r.title)}">${app.esc(r.title)}</span>
                        <span class="pc-recent-meta">${app.esc(r.docType)} · ${r.pages}p</span>
                      </div>
                    `).join("")}
                  </div>
                </div>
              ` : ''}
              <div style="font-size:11.5px;color:var(--muted);line-height:1.5;border-top:1px solid var(--border);padding-top:8px;">
                All PDF downloads &amp; Print actions across the entire ERP (OMR, Question Papers, Answer Keys, Admission Forms, Admit Cards, Receipts &amp; Hall Packs) now open inside this Print Studio viewer first.
              </div>
            </div>
            <div class="pc-preview-host" id="pcViewerHost"></div>
          </div>
        `;
      })() : t === "idcards" ? `
        <div style="display:grid;grid-template-columns:minmax(0,1.25fr) minmax(240px,0.85fr);gap:20px;align-items:start;" class="grid-2">
          <div>
            <div class="form-grid">
              <div class="form-group">
                <label>Target Batch</label>
                <select onchange="PrintStudioMod.idBatch=this.value;PrintStudioMod.idStudent='ALL';EduSaaS.renderAll()">
                  <option value="ALL" ${PrintStudioMod.idBatch === 'ALL' ? 'selected' : ''}>All Active Batches (${stus.length})</option>
                  ${batches.map(b => {
                    const cnt = stus.filter(s => s.batch === b.name).length;
                    return `<option value="${app.esc(b.name)}" ${PrintStudioMod.idBatch === b.name ? 'selected' : ''}>${app.esc(b.name)} (${cnt})</option>`;
                  }).join("")}
                </select>
              </div>
              <div class="form-group">
                <label>Student Selection</label>
                <select onchange="PrintStudioMod.idStudent=this.value;EduSaaS.renderAll()">
                  <option value="ALL" ${PrintStudioMod.idStudent === 'ALL' ? 'selected' : ''}>All Students in Batch (${filteredIdStus.length})</option>
                  ${filteredIdStus.map(s => `<option value="${app.esc(s.id)}" ${PrintStudioMod.idStudent === s.id ? 'selected' : ''}>Roll ${app.esc(s.admNo)} — ${app.esc(s.name)}</option>`).join("")}
                </select>
              </div>
              <div class="form-group">
                <label>ID Card Color Theme</label>
                <select onchange="PrintStudioMod.idTheme=this.value;EduSaaS.renderAll()">
                  ${Object.entries(PrintStudioMod.ID_THEMES).map(([k, v]) => `<option value="${k}" ${PrintStudioMod.idTheme === k ? 'selected' : ''}>${v.name}</option>`).join("")}
                </select>
              </div>
              <div class="form-group">
                <label>Academic Session / Validity</label>
                <input class="input" id="idSessionInput" value="${app.esc(PrintStudioMod.idSession)}" onchange="PrintStudioMod.idSession=this.value.trim()||PrintStudioMod.idSession;EduSaaS.renderAll()" placeholder="2026-27" />
              </div>
            </div>

            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:6px;">
              <button class="btn btn-primary" onclick="PrintStudioMod.printBatchIdCards()">
                <span class="material-icons-round">print</span> Print / Save A4 Portrait ID Cards
              </button>
              <span style="font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums;">
                ${printCount} Card${printCount === 1 ? "" : "s"} · ${sheetCount} A4 Sheet${sheetCount === 1 ? "" : "s"} (9 Portrait Cards / Page)
              </span>
            </div>

            <p style="font-size:12.5px;color:var(--muted);margin-top:12px;line-height:1.6;">
              Standard vertical CR80 Portrait layout (58mm × 88mm) — lanyard punch mark, Institute Logo, Student Photo / Initials, Serial Roll Number, Batch, Course, Helpline, Director Signature aur scannable QR Attendance code ke saath. Print dialog me <b>Save as PDF</b> chun kar direct PDF download karein.
            </p>
          </div>

          <div style="background:var(--surface-2);border:1px solid var(--border);border-radius:12px;padding:16px;display:flex;flex-direction:column;align-items:center;">
            <div style="font-size:11.5px;font-weight:700;color:var(--muted);margin-bottom:10px;text-align:center;">
              Live Portrait Preview ${filteredIdStus.length ? `· Roll #${app.esc(previewStu.admNo)}` : "· Sample Student"}
            </div>
            <div id="liveIdCardPreviewHost" style="display:flex;justify-content:center;">
              ${PrintStudioMod.buildPortraitIdCard(previewStu, app.tenantMeta, PrintStudioMod.idTheme, PrintStudioMod.idSession, "preview-id-qr")}
            </div>
          </div>
        </div>

      ` : t === "admit" ? `
        ${(() => {
          const allEx = Object.values(app.data.fullExams || {});
          const linked = PrintStudioMod.admitExamId ? (app.data.fullExams || {})[PrintStudioMod.admitExamId] : null;
          return `
            <div class="form-grid">
              <div class="form-group full">
                <label>Link to Created Exam (Auto-fills Serial, Set A–D &amp; Room/Seat No)</label>
                <select onchange="PrintStudioMod.onAdmitExamChange(this.value)">
                  <option value="">-- Custom / Standalone Admit Card --</option>
                  ${allEx.map(ex => `<option value="${app.esc(ex.id)}" ${PrintStudioMod.admitExamId === ex.id ? 'selected' : ''}>${app.esc(ex.name)} (${app.esc(ex.batch)} · ${app.esc(ex.subject)} · ${app.formatDMY(ex.date)})</option>`).join("")}
                </select>
              </div>
              <div class="form-group"><label>Target Batch</label>
                <select onchange="PrintStudioMod.admitBatch=this.value" ${linked ? 'disabled' : ''}>
                  <option value="ALL" ${PrintStudioMod.admitBatch === 'ALL' ? 'selected' : ''}>All Active Batches</option>
                  ${batches.map(b => `<option value="${app.esc(b.name)}" ${(linked ? linked.batch : PrintStudioMod.admitBatch) === b.name ? 'selected' : ''}>${app.esc(b.name)}</option>`).join("")}
                </select>
              </div>
              <div class="form-group"><label>Exam Title *</label><input class="input" id="acExamTitle" value="${app.esc(linked ? linked.name : 'Monthly OMR Assessment Test')}" /></div>
              <div class="form-group"><label>Exam Date</label><input type="date" class="input" id="acExamDate" value="${app.esc(linked ? linked.date : app.today())}" /></div>
              <div class="form-group"><label>Timing</label><input class="input" id="acExamTime" value="${app.esc(linked?.examTime || '10:00 AM — 01:00 PM')}" /></div>
              <div class="form-group full"><label>Exam Center / Venue</label><input class="input" id="acCenter" value="${app.esc(linked?.examCenter || app.tenantMeta.city || 'Main Coaching Campus')}" /></div>
            </div>
            <button class="btn btn-primary" onclick="PrintStudioMod.printAdmitCards()"><span class="material-icons-round">print</span> Generate &amp; Print Batch Admit Cards</button>
          `;
        })()}

      ` : t === "report" ? `
        <div class="form-grid">
          <div class="form-group"><label>Select Student</label><select id="repStu">${stus.map(s => `<option value="${app.esc(s.id)}">Roll ${app.esc(s.admNo)} — ${app.esc(s.name)} (${app.esc(s.batch)})</option>`).join("") || '<option value="">No active students</option>'}</select></div>
          <div class="form-group"><label>Teacher / PTM Remarks</label><input class="input" id="repRemarks" value="Good progress. Keep practicing daily mock tests." /></div>
        </div>
        <button class="btn btn-primary" onclick="PrintStudioMod.printProgressReport(document.getElementById('repStu').value, document.getElementById('repRemarks').value)"><span class="material-icons-round">print</span> Print A4 Progress Report Card</button>

      ` : t === "certificates" ? (!certUnlocked ? `
        <div class="locked-box">
          <div class="locked-ico"><span class="material-icons-round" style="font-size:30px;">lock</span></div>
          <h3 style="font-size:16px;font-weight:800;margin-bottom:6px;">A4 Topper Certificates — Pro Plan</h3>
          <p style="font-size:13px;color:var(--muted);margin-bottom:12px;">1-Click A4 Certificates Pro plan me shamil hain.</p>
          <button class="btn btn-primary" onclick="EduSaaS.requestUpgrade('A4 Topper Certificates')">Request Plan Upgrade</button>
        </div>
      ` : `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 14px;margin-bottom:14px;background:var(--surface-2);border:1px solid var(--border);border-radius:10px;">
          <div>
            <div style="font-size:13.5px;font-weight:800;">New Certificate Studio Available</div>
            <div style="font-size:12px;color:var(--muted);">6 A4 Landscape &amp; Portrait templates, Exam Toppers auto-import, Hindi सम्मान पत्र, Signature PNG upload, QR verification &amp; Issued Register.</div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" onclick="EduSaaS.switchTab('certstudio')">
            <span class="material-icons-round" style="font-size:16px;">workspace_premium</span> Open Certificate Studio →
          </button>
        </div>
        <div class="form-grid">
          <div class="form-group"><label>Select Student</label><select id="certStu">${stus.map(s => `<option value="${app.esc(s.id)}">Roll ${app.esc(s.admNo)} — ${app.esc(s.name)}</option>`).join("") || '<option value="">No active students</option>'}</select></div>
          <div class="form-group"><label>Award / Course Title</label><input class="input" id="certAward" value="Weekly Mock Test — Rank #1 Topper" /></div>
        </div>
        <button class="btn btn-outline" onclick="PrintStudioMod.printCertificate(document.getElementById('certStu').value, document.getElementById('certAward').value)">Quick Print Basic Certificate</button>

      `) : `
        <p style="font-size:12.5px;color:var(--muted);margin-bottom:12px;">New Batch, Admissions Open ya Topper Result ka branded A4 poster (aapke Logo + Online Admission QR Code ke saath) 1-click me PDF/Print karein aur WhatsApp par share karein.</p>
        <div class="form-grid">
          <div class="form-group"><label>Top Tagline</label><input class="input" id="psBadge" value="ADMISSIONS OPEN • NEW BATCH" /></div>
          <div class="form-group"><label>Main Headline</label><input class="input" id="psHeadline" value="Class 10th, 12th Board &amp; Competitive Batches" /></div>
          <div class="form-group full"><label>Sub-headline</label><input class="input" id="psSub" value="3 Days Free Demo Classes • Daily OMR Practice • Dedicated Student App" /></div>
          <div class="form-group full"><label>Key Highlights (One per line)</label><textarea id="psPoints" rows="3">Experienced Faculty &amp; Chapter-wise Notes
Weekly OMR &amp; Online CBT Tests with Rank List
QR Attendance &amp; Instant Parent WhatsApp Alerts</textarea></div>
        </div>
        <button class="btn btn-primary" onclick="PrintStudioMod.printMarketingPoster()"><span class="material-icons-round">campaign</span> Print / Save Branded Poster PDF</button>
      `}
    </div>`;

    if (t === "center") {
      setTimeout(() => PrintStudioMod.refreshPrintCenter(), 20);
    }
    if (t === "idcards" && typeof QRCode !== "undefined") {
      const qrBox = el.querySelector(".preview-id-qr");
      if (qrBox && qrBox.dataset.qr) {
        qrBox.innerHTML = "";
        new QRCode(qrBox, { text: qrBox.dataset.qr, width: 38, height: 38, correctLevel: QRCode.CorrectLevel.M });
      }
    }
  }
});
