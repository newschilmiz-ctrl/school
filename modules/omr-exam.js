/* =========================================================================
   MODULE: BIHAR BOARD OMR SHEET EXAMINATION SYSTEM (modules/omr-exam.js)
   100% Full-Fit A4 Page (210mm x 297mm) + Exact Kotlin OmrGenerator (1000x1414)
   ========================================================================= */
window.OmrExamMod = {
  subTab: "exams",      // exams | key | evaluate
  activeExamId: "",
  activeSet: "A",
  evalStuId: "",
  evalSet: "A",
  evalResponses: {},
  qrScanner: null,
  previewState: { examId: "", theme: "bseb_pink", templateType: "bseb_pro", mode: "student" },

  SHEET_WIDTH: 1000,
  SHEET_HEIGHT: 1414,

  /* --- Load External Image Safely for Canvas (CORS + Blob DataURI Fallback) --- */
  async loadSafeImage(url) {
    if (!url) return null;
    const direct = await new Promise(resolve => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      const t = setTimeout(() => resolve(null), 2200);
      img.onload = () => { clearTimeout(t); resolve(img); };
      img.onerror = () => { clearTimeout(t); resolve(null); };
      img.src = url;
    });
    if (direct) return direct;
    try {
      const uri = window.YouNexPdfEngine?.fetchAsDataUri
        ? await window.YouNexPdfEngine.fetchAsDataUri(url, 2400)
        : "";
      if (!uri) return null;
      return await new Promise(resolve => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = uri;
      });
    } catch (_) {
      return null;
    }
  },

  /* --- Generate High-Res QR Code Image --- */
  generateQrImage(text, sizePx) {
    return new Promise(resolve => {
      if (!text || typeof QRCode === "undefined") return resolve(null);
      const px = Math.max(640, Math.round(Number(sizePx || 100) * 6));
      const holder = document.createElement("div");
      holder.style.position = "fixed";
      holder.style.left = "-9999px";
      document.body.appendChild(holder);
      try {
        new QRCode(holder, {
          text: String(text),
          width: px,
          height: px,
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

  /* --- Deterministic Code-128 / PDF-417 Style Barcode Renderer --- */
  drawBarcodePattern(ctx, text, x, y, w, h, is2D = false) {
    const str = String(text || "8596312");
    ctx.save();
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#000000";

    if (is2D) {
      const rows = 10;
      const rowH = h / rows;
      for (let r = 0; r < rows; r++) {
        let curX = x + 2;
        ctx.fillRect(curX, y + r * rowH, 4, rowH - 0.5); curX += 6;
        ctx.fillRect(curX, y + r * rowH, 2, rowH - 0.5); curX += 5;
        let idx = 0;
        while (curX < x + w - 10) {
          const ch = str.charCodeAt(idx % str.length) + r * 17 + idx * 7;
          const barW = (ch % 3) + 1.5;
          const gapW = ((ch >> 2) % 3) + 1.5;
          if (curX + barW <= x + w - 8) {
            ctx.fillRect(curX, y + r * rowH, barW, rowH - 0.5);
          }
          curX += barW + gapW;
          idx++;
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
        if (curX + barW <= x + w - 6) {
          ctx.fillRect(curX, y, barW, h);
        }
        curX += barW + gapW;
        idx++;
      }
      ctx.fillRect(x + w - 5, y, 3, h);
    }
    ctx.restore();
  },

  /* --- Draw L-Shaped Corner Scan Brackets --- */
  drawCornerBrackets(ctx, x, y, w, h, cLen = 15) {
    ctx.beginPath();
    ctx.moveTo(x, y + cLen); ctx.lineTo(x, y); ctx.lineTo(x + cLen, y);
    ctx.moveTo(x + w - cLen, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + cLen);
    ctx.moveTo(x, y + h - cLen); ctx.lineTo(x, y + h); ctx.lineTo(x + cLen, y + h);
    ctx.moveTo(x + w - cLen, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - cLen);
    ctx.stroke();
  },

  /* =========================================================================
     EXACT KOTLIN OmrGenerator.drawOmrToCanvas (1000 x 1414 -> 3x Ultra-Crisp)
     ========================================================================= */
  async renderOmrToCanvas(canvas, opts) {
    const chosenTpl = opts?.templateType || "bseb_pro";
    const isModern = window.YouNexOmrEngine?.isModernTemplate
      ? window.YouNexOmrEngine.isModernTemplate(chosenTpl)
      : (chosenTpl === "bseb_pro" || chosenTpl === "apex_grid");
    if (isModern && window.YouNexOmrEngine) {
      const renderFn = typeof window.YouNexOmrEngine.renderOmrSheet === "function"
        ? window.YouNexOmrEngine.renderOmrSheet.bind(window.YouNexOmrEngine)
        : window.YouNexOmrEngine.renderBsebProOmr.bind(window.YouNexOmrEngine);
      return renderFn(canvas, {
        templateId: chosenTpl,
        scale: Number(opts.scale || 4.0),
        numQuestions: opts.numQuestions || opts.qCount || 100,
        student: opts.student || null,
        isBlank: Boolean(opts.isBlank || !opts.student),
        theme: opts.theme || opts.omrTheme || "bseb_pink",
        title: opts.title || window.EduSaaS?.tenantMeta?.name || "COACHING INSTITUTE",
        examSubtitle: opts.examSubtitle || "",
        examName: opts.examName || "",
        batch: opts.batch || opts.student?.batch || "",
        subject: opts.subject || "",
        subjectCode: opts.subjectCode || "",
        shift: opts.shift || "FIRST",
        examDate: opts.examDate || "",
        totalMarks: opts.totalMarks ?? opts.numQuestions ?? 100,
        examCenter: opts.examCenter || window.EduSaaS?.tenantMeta?.city || "",
        serialCode: opts.serialCode || "",
        assignedSet: opts.assignedSet || "",
        filledSet: opts.filledSet || "",
        filledAnswers: opts.filledAnswers || null,
        logoUrl: opts.logoUrl ?? (window.EduSaaS?.tenantMeta?.logoUrl || ""),
        qrPayload: opts.qrPayload || "",
        footerCredit: opts.footerCredit || "",
        examId: opts.examId || ""
      });
    }

    const W = this.SHEET_WIDTH;   // 1000
    const H = this.SHEET_HEIGHT;  // 1414 (Exact A4 1:1.414 Aspect Ratio)
    const scale = Number(opts.scale || 4.0); // 4000 x 5656 (~485 DPI Ultra-HD Print Grade)
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.scale(scale, scale);

    const {
      numQuestions = 100,
      student = null,
      title = (window.EduSaaS?.tenantMeta?.name || "COACHING INSTITUTE"),
      subject = "SUBJECT",
      subjectCode = "101",
      shift = "FIRST",
      examDate = "",
      totalMarks = "100",
      templateType = "Standard",
      logoUrl = "",
      logoOpacity = 0.2,
      logoSize = 100,
      logoPosition = "Left",
      footerCredit = `${String(window.EduSaaS?.tenantMeta?.name || "COACHING INSTITUTE").toUpperCase()} — OFFICIAL OMR ANSWER SHEET`,
      filledSet = "",
      filledAnswers = null,
      qrPayload = ""
    } = opts;

    // 1. Pure White Background
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, H);

    // 2. Vertical Text on Left
    ctx.save();
    ctx.translate(95, H - 100);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = "#000000";
    ctx.font = "bold 24px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(footerCredit, 0, 0);
    ctx.restore();

    // 3. Watermark / Institute Logo in Top Header
    if (logoUrl) {
      const logoBmp = await this.loadSafeImage(logoUrl);
      if (logoBmp) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, Number(logoOpacity)));
        const s = Math.min(logoSize / logoBmp.width, logoSize / logoBmp.height);
        const lw = logoBmp.width * s;
        const lh = logoBmp.height * s;
        const top = 20;
        const marginX = 80;
        let left = marginX;
        if (logoPosition === "Right") left = W - marginX - lw;
        else if (logoPosition === "Center") left = (W - lw) / 2;
        ctx.drawImage(logoBmp, left, top, lw, lh);
        ctx.restore();
      }
    }

    // 4. Four Corner Registration Squares (40x40 at margin 30)
    const cornerSize = 40;
    const edgeMarginX = 30;
    const edgeMarginY = 30;
    ctx.fillStyle = "#000000";
    ctx.fillRect(edgeMarginX, edgeMarginY, cornerSize, cornerSize);
    ctx.fillRect(W - edgeMarginX - cornerSize, edgeMarginY, cornerSize, cornerSize);
    ctx.fillRect(edgeMarginX, H - edgeMarginY - cornerSize, cornerSize, cornerSize);
    ctx.fillRect(W - edgeMarginX - cornerSize, H - edgeMarginY - cornerSize, cornerSize, cornerSize);

    // 5. Timing Marks along Left and Right Edges (48 bars, 25 x 8)
    const timingMarkW = 25;
    const timingMarkH = 8;
    const leftX = edgeMarginX + (cornerSize - timingMarkW) / 2;
    const rightX = W - edgeMarginX - cornerSize + (cornerSize - timingMarkW) / 2;
    const startY = edgeMarginY + cornerSize + 30; // 100
    const endY = H - edgeMarginY - cornerSize - 30; // 1314
    const numTimingMarks = 48;
    const timingStepY = (endY - startY) / (numTimingMarks - 1);

    for (let i = 0; i < numTimingMarks; i++) {
      const cy = startY + i * timingStepY;
      ctx.fillRect(leftX, cy - timingMarkH / 2, timingMarkW, timingMarkH);
      ctx.fillRect(rightX, cy - timingMarkH / 2, timingMarkW, timingMarkH);
    }

    // 6. Top Main Title
    ctx.fillStyle = "#000000";
    ctx.font = "bold 36px 'Noto Sans Devanagari', Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(title, W / 2, 60);

    const startX = 110;
    const col2X = 400;
    const col3X = 750;

    if (templateType === "Standard") {
      const textYStart = 220;
      const lineSpacing = 40;
      const rollNoText = student?.admNo || student?.rollNo || "8596312";
      const regNoText = student?.regNo || (student?.admNo ? "2651" + String(student.admNo).replace(/\D/g, "").slice(-4).padStart(4, "0") : "<<Reg>>");
      const dateStr = examDate ? EduSaaS.formatDMY(examDate).replace(/-/g, "/") : EduSaaS.formatDMY(EduSaaS.today()).replace(/-/g, "/");

      // Left Column (Fields 1 to 4)
      ctx.fillStyle = "#000000";
      ctx.font = "bold 15px 'Noto Sans Devanagari', Inter, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`1. Candidate Name: ${student?.name ? student.name.toUpperCase() : "<<NAME>>"}`, startX, textYStart);
      ctx.fillText(`2. Roll No.: ${student?.admNo || student?.rollNo || "<<Roll>>"}`, startX, textYStart + lineSpacing);
      ctx.fillText(`3. Subject Code: ${subjectCode}`, startX, textYStart + 2 * lineSpacing);
      ctx.fillText(`4. Subject: ${subject}`, startX, textYStart + 3 * lineSpacing);

      // Middle Column: 2D Barcode (400, 110, 200x60) + L-Brackets
      const barcodeY = 110;
      const barcodeW = 200;
      const barcodeH = 60;
      const scanPadding = 5;
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 1.5;
      this.drawCornerBrackets(ctx, col2X - scanPadding, barcodeY - scanPadding, barcodeW + 2 * scanPadding, barcodeH + 2 * scanPadding, 15);
      this.drawBarcodePattern(ctx, rollNoText, col2X, barcodeY, barcodeW, barcodeH, true);

      // Middle Column (Fields 5 to 7)
      ctx.fillStyle = "#000000";
      ctx.font = "bold 15px 'Noto Sans Devanagari', Inter, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`5. Reg. No.: ${regNoText}`, col2X, textYStart);
      ctx.fillText(`6. Shift: ${shift}`, col2X, textYStart + lineSpacing);
      ctx.fillText(`7. Exam Date: ${dateStr}`, col2X, textYStart + 2 * lineSpacing);

      // Right Column: Student Photo Box (750, 110, 110x140)
      const photoX = col3X;
      const photoY = 110;
      const photoW = 110;
      const photoH = 140;
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(photoX, photoY, photoW, photoH);

      let drewPhoto = false;
      if (student?.photoUrl) {
        const stuBmp = await this.loadSafeImage(student.photoUrl);
        if (stuBmp) {
          ctx.drawImage(stuBmp, photoX + 1, photoY + 1, photoW - 2, photoH - 2);
          drewPhoto = true;
        }
      }
      if (!drewPhoto) {
        ctx.fillStyle = "#000000";
        ctx.font = "16px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("<<photo>>", photoX + photoW / 2, photoY + photoH / 2 + 5);
      }

      // Vertical Barcodes Left & Right of Photo
      const vBarW = 50;
      const vBarH = 140;
      const leftVBarcodeX = photoX - 70;
      const rightVBarcodeX = photoX + photoW + 20;

      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 1.5;
      this.drawCornerBrackets(ctx, leftVBarcodeX, photoY, vBarW, vBarH, 15);
      this.drawCornerBrackets(ctx, rightVBarcodeX, photoY, vBarW, vBarH, 15);

      ctx.save();
      ctx.translate(leftVBarcodeX + 10, photoY + (vBarH / 2) + 60);
      ctx.rotate(-Math.PI / 2);
      this.drawBarcodePattern(ctx, rollNoText, 0, 0, 120, 30, false);
      ctx.restore();

      ctx.save();
      ctx.translate(rightVBarcodeX + 10, photoY + (vBarH / 2) + 60);
      ctx.rotate(-Math.PI / 2);
      this.drawBarcodePattern(ctx, rollNoText, 0, 0, 120, 30, false);
      ctx.restore();

      // QR Code below Photo
      const qrBoxY = photoY + photoH + 20;
      const qrBoxX = photoX + photoW / 2;
      const qrSize = 90;
      const qrImg = await this.generateQrImage(qrPayload || rollNoText, qrSize);
      if (qrImg) {
        ctx.drawImage(qrImg, qrBoxX - qrSize / 2, qrBoxY, qrSize, qrSize);
      } else {
        ctx.strokeRect(qrBoxX - 35, qrBoxY + 5, 70, 70);
        ctx.font = "bold 14px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("QR", qrBoxX, qrBoxY + 45);
      }
    } else {
      // Alternate Template: Roll Number 7-Column Bubble Grid + Signature Box
      const rStartX = 150;
      const rStartY = 120;
      const rSpacingX = 42;
      const rSpacingY = 28;
      const rBubbleRadius = 11;

      ctx.fillStyle = "#000000";
      ctx.font = "bold 20px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("ROLL NUMBER", rStartX + 3 * rSpacingX, rStartY - 25);

      const rollDigits = String(student?.admNo || "").replace(/\D/g, "").slice(-7).padStart(7, " ");
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 1.5;

      for (let col = 0; col < 7; col++) {
        const cx = rStartX + col * rSpacingX;
        ctx.strokeRect(cx - 18, rStartY - 18, 36, 20);
        if (rollDigits[col] && rollDigits[col] !== " ") {
          ctx.font = "bold 14px Inter, sans-serif";
          ctx.fillText(rollDigits[col], cx, rStartY - 3);
        }
        for (let row = 0; row <= 9; row++) {
          const cy = rStartY + 28 + row * rSpacingY;
          const isFilled = rollDigits[col] === String(row);
          ctx.beginPath();
          ctx.arc(cx, cy, rBubbleRadius, 0, Math.PI * 2);
          if (isFilled) {
            ctx.fillStyle = "#000000";
            ctx.fill();
          } else {
            ctx.stroke();
            ctx.fillStyle = "#000000";
            ctx.font = "14px Inter, sans-serif";
            ctx.fillText(String(row), cx, cy + 5);
          }
        }
      }

      const sigX = 650;
      const sigY = 220;
      const sigW = 250;
      const sigH = 80;
      ctx.strokeRect(sigX, sigY, sigW, sigH);
      ctx.fillStyle = "#000000";
      ctx.font = "bold 16px 'Noto Sans Devanagari', Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Full Signature of Candidate", sigX + sigW / 2, sigY + sigH + 25);
      ctx.font = "14px Inter, sans-serif";
      ctx.fillText("(Sign Inside Box)", sigX + sigW / 2, sigY + sigH + 45);
    }

    // 7. Set Code Instructions
    ctx.fillStyle = "#000000";
    ctx.font = "bold 21px 'Noto Sans Devanagari', Inter, sans-serif";
    ctx.textAlign = "right";
    const textX = 750;
    ctx.fillText("Instructions: Darken your Question Paper Set Code below (No. 10)", textX, 450);
    ctx.fillText("carefully, otherwise your result may be treated as invalid.", textX, 480);

    // 8. MARKS Box
    const marksBoxTop = 410;
    const marksBoxBottom = 495;
    const marksBoxRight = W - 80;
    const marksBoxLeft = marksBoxRight - 150;

    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 3;
    ctx.strokeRect(marksBoxLeft, marksBoxTop, 150, marksBoxBottom - marksBoxTop);

    ctx.fillStyle = "#000000";
    ctx.font = "bold 20px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("MARKS", marksBoxLeft + 75, marksBoxTop + 25);

    ctx.beginPath();
    ctx.moveTo(marksBoxLeft + 15, marksBoxTop + 55);
    ctx.lineTo(marksBoxRight - 15, marksBoxTop + 55);
    ctx.stroke();

    ctx.fillText(String(totalMarks), marksBoxLeft + 75, marksBoxTop + 82);

    // 9. Bottom Section Outer Box
    const boxTop = 510;
    const boxBottom = 1360;
    const boxLeft = 110;
    const boxRight = W - 80;
    const splitX = boxLeft + 160;

    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 3;
    ctx.strokeRect(boxLeft, boxTop, boxRight - boxLeft, boxBottom - boxTop);

    ctx.beginPath();
    ctx.moveTo(splitX, boxTop);
    ctx.lineTo(splitX, boxBottom);
    ctx.stroke();

    // Solid Black Header Bar
    ctx.fillStyle = "#000000";
    ctx.fillRect(boxLeft, boxTop, boxRight - boxLeft, 40);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 19px 'Noto Sans Devanagari', Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("10. SET CODE", boxLeft + 80, boxTop + 26);
    ctx.fillText("ANSWERS TO OBJECTIVE QUESTIONS", splitX + (boxRight - splitX) / 2, boxTop + 26);

    // 10. Left Column: Set Codes SET-A to SET-J
    const setLetters = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
    const setBubbleRadius = 13;
    const setGridStartX = boxLeft + 105;
    const setGridStartY = boxTop + 80;
    const setRowHeight = 60;

    for (let i = 0; i < setLetters.length; i++) {
      const letter = setLetters[i];
      const cy = setGridStartY + i * setRowHeight;
      const isSetFilled = filledSet === letter;

      ctx.fillStyle = "#000000";
      ctx.font = "bold 15px Inter, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`SET-${letter}`, boxLeft + 25, cy + 6);

      ctx.beginPath();
      ctx.arc(setGridStartX, cy, setBubbleRadius, 0, Math.PI * 2);
      if (isSetFilled) {
        ctx.fillStyle = "#000000";
        ctx.fill();
      } else {
        ctx.strokeStyle = "#000000";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = "#000000";
        ctx.font = "14px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(letter, setGridStartX, cy + 5);
      }
    }

    // 11. Right Column: 5 Columns x 20 Rows (Questions 1 to 100)
    const numCols = 5;
    const numQPerCol = 20;
    const rightBoxWidth = boxRight - splitX;
    const colWidth = rightBoxWidth / numCols;
    const bubbleRadius = 10;
    const optSpacing = 21;
    const qRowHeight = 39;
    const optLetters = ["A", "B", "C", "D"];
    const maxQ = Number(numQuestions) || 100;

    let currentQ = 1;
    for (let col = 0; col < numCols; col++) {
      const colStartX = splitX + col * colWidth;
      const qNumX = colStartX + 18;
      const bubblesStartX = colStartX + 46;

      if (col > 0) {
        ctx.strokeStyle = "#000000";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(colStartX, boxTop + 40);
        ctx.lineTo(colStartX, boxBottom);
        ctx.stroke();
      }

      const headerTop = boxTop + 40;
      const headerH = 30;
      ctx.fillStyle = "#C0C0C0";
      ctx.fillRect(colStartX + (col > 0 ? 1.5 : 0), headerTop, colWidth - (col > 0 ? 1.5 : 0), headerH);

      ctx.fillStyle = "#000000";
      ctx.font = "bold 15px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("No.", qNumX, headerTop + 20);
      for (let opt = 0; opt < 4; opt++) {
        ctx.fillText(optLetters[opt], bubblesStartX + opt * optSpacing, headerTop + 20);
      }

      const headerBottom = headerTop + headerH;
      for (let row = 0; row < numQPerCol; row++) {
        if (currentQ > maxQ) break;
        const rowTop = headerBottom + row * qRowHeight;
        const cy = rowTop + qRowHeight / 2;

        ctx.fillStyle = "#000000";
        ctx.font = "16px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(String(currentQ), qNumX, cy + 6);

        const ansChoice = filledAnswers ? (filledAnswers[currentQ] || "") : "";

        for (let opt = 0; opt < 4; opt++) {
          const letter = optLetters[opt];
          const cx = bubblesStartX + opt * optSpacing;
          const isFilled = ansChoice === letter;

          ctx.beginPath();
          ctx.arc(cx, cy, bubbleRadius, 0, Math.PI * 2);
          if (isFilled) {
            ctx.fillStyle = "#000000";
            ctx.fill();
          } else {
            ctx.strokeStyle = "#000000";
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.fillStyle = "#000000";
            ctx.font = "14px Inter, sans-serif";
            ctx.fillText(letter, cx, cy + 4);
          }
        }
        currentQ++;
      }
    }

    ctx.restore();
  },

  /* --- Create New OMR Examination Modal --- */
  openCreateOmrModal() {
    if (!EduSaaS.canWrite()) return;
    const batches = Object.values(EduSaaS.data.batches || {});
    const instName = String(EduSaaS.tenantMeta?.name || "COACHING INSTITUTE").trim();
    const defaultFooter = `${instName.toUpperCase()}  •  OFFICIAL OMR ANSWER SHEET  •  DO NOT FOLD, STAPLE OR USE WHITENER`;
    EduSaaS.modal("Create Bihar Board OMR Examination", `
      <div class="form-grid">
        <div class="form-group full"><label>Exam Name (Internal) *</label><input class="input" id="omrName" placeholder="e.g. Sent-Up Exam / Weekly Objective Test" /></div>
        <div class="form-group full"><label>OMR Header Title (Coaching Institute Name — Editable)</label><input class="input" id="omrTitle" value="${EduSaaS.esc(instName)}" /></div>
        <div class="form-group full"><label>OMR Exam Subtitle (Editable)</label><input class="input" id="omrSubtitle" value="OMR ANSWER SHEET" /></div>
        <div class="form-group"><label>Batch *</label>
          <select id="omrBatch">${batches.map(b => `<option value="${EduSaaS.esc(b.name)}">${EduSaaS.esc(b.name)}</option>`).join("") || '<option value="Morning Batch">Morning Batch</option>'}</select>
        </div>
        <div class="form-group"><label>OMR Sheet Template</label>
          <select id="omrTemplate">
            ${(window.YouNexOmrEngine?.TEMPLATES || []).filter(t => t.id !== "legacy").map(t => `<option value="${t.id}" ${t.id === "bseb_pro" ? "selected" : ""}>${EduSaaS.esc(t.label)}</option>`).join("")}
            <option value="Standard">Legacy Standard (2D/1D Barcodes + QR)</option>
            <option value="RollBubble">Legacy Roll Bubble Grid + Signature</option>
          </select>
        </div>
        <div class="form-group"><label>OMR Print Ink Theme</label>
          <select id="omrTheme">
            <option value="bseb_pink" selected>Classic BSEB Pink (Drop-out Ink)</option>
            <option value="royal_indigo">Royal Indigo (Modern Crisp)</option>
            <option value="emerald_drop">Emerald Board (Eye-Comfort)</option>
            <option value="bw_laser">B&W Photocopy Safe (Laser Print)</option>
          </select>
        </div>
        <div class="form-group"><label>Questions Count</label>
          <select id="omrQCount">
            <option value="20">20 Questions (2 × 10)</option>
            <option value="50">50 Questions (3 Columns)</option>
            <option value="70">70 Questions (4 Columns)</option>
            <option value="80">80 Questions (4 × 20)</option>
            <option value="100" selected>100 Questions (5 × 20)</option>
          </select>
        </div>
        <div class="form-group"><label>Subject *</label><input class="input" id="omrSubject" placeholder="e.g. PHYSICS / MATHEMATICS" /></div>
        <div class="form-group"><label>Subject Code</label><input class="input" id="omrSubCode" value="101" /></div>
        <div class="form-group"><label>Shift</label>
          <select id="omrShift"><option value="FIRST">FIRST</option><option value="SECOND">SECOND</option></select>
        </div>
        <div class="form-group"><label>Exam Date</label><input type="date" class="input" id="omrDate" value="${EduSaaS.today()}" /></div>
        <div class="form-group"><label>Total Marks</label><input type="number" class="input" id="omrMarks" value="100" /></div>
        <div class="form-group"><label>Negative Mark (per wrong)</label><input type="number" step="0.05" class="input" id="omrNeg" value="0" /></div>
        <div class="form-group"><label>Legacy Watermark Position</label>
          <select id="omrLogoPos">
            <option value="Left">Left (Opacity 0.20)</option>
            <option value="Center">Center Watermark (Opacity 0.15)</option>
            <option value="Right">Right (Opacity 0.20)</option>
          </select>
        </div>
        <div class="form-group full"><label>Bottom Footer Text (White-Label)</label><input class="input" id="omrFooterText" value="${EduSaaS.esc(defaultFooter)}" /></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="OmrExamMod.saveOmrExam()">Create OMR Exam</button>
      </div>
    `);
  },

  saveOmrExam() {
    const name = document.getElementById("omrName").value.trim();
    const subject = document.getElementById("omrSubject").value.trim();
    if (!name || !subject) return EduSaaS.toast("Exam Name aur Subject zaroori hain");

    const id = "OMR_" + Date.now();
    const instName = String(EduSaaS.tenantMeta?.name || "COACHING INSTITUTE").trim();
    const logoPos = document.getElementById("omrLogoPos").value;
    const allSets = window.YouNexOmrEngine?.ALL_SETS || ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
    const answerKeys = {};
    allSets.forEach(s => { answerKeys[s] = {}; });

    const payload = {
      id,
      name,
      title: document.getElementById("omrTitle").value.trim() || instName,
      examSubtitle: document.getElementById("omrSubtitle").value.trim() || "OMR ANSWER SHEET",
      batch: document.getElementById("omrBatch").value,
      templateType: document.getElementById("omrTemplate").value || "bseb_pro",
      omrTheme: document.getElementById("omrTheme").value || "bseb_pink",
      subject: subject.toUpperCase(),
      subjectCode: document.getElementById("omrSubCode").value.trim() || "101",
      shift: document.getElementById("omrShift").value,
      examDate: document.getElementById("omrDate").value || EduSaaS.today(),
      qCount: Number(document.getElementById("omrQCount").value || 100),
      totalMarks: Number(document.getElementById("omrMarks").value || 100),
      negativeMark: Number(document.getElementById("omrNeg").value || 0),
      logoPosition: logoPos,
      logoOpacity: logoPos === "Center" ? 0.15 : 0.22,
      footerCredit: document.getElementById("omrFooterText").value.trim() || `${instName.toUpperCase()}  •  OFFICIAL OMR ANSWER SHEET`,
      answerKeys
    };

    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/omrExams/${id}`).set(payload).then(() => {
      this.activeExamId = id;
      EduSaaS.log("OMR_EXAM_CREATED", `${name} (${payload.batch})`);
      EduSaaS.closeModal();
      EduSaaS.toast("OMR Exam created!");
    });
  },

  /* --- Preview Exact OMR Sheet on Screen with Live Theme / Mode Toggles --- */
  async previewOmrSheet(examId, mode = "student") {
    const exam = (EduSaaS.data.omrExams || {})[examId];
    if (!exam) return;

    this.previewState = {
      examId,
      theme: exam.omrTheme || "bseb_pink",
      templateType: exam.templateType || "bseb_pro",
      mode: mode === "blank" ? "blank" : "student"
    };

    const renderToggleBtns = () => {
      const st = this.previewState;
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <select class="input" aria-label="OMR Ink Theme" style="width:auto;min-width:125px;padding:5px 8px;font-size:12px;" onchange="OmrExamMod.switchPreviewOption('theme',this.value)">
            ${Object.values(window.YouNexOmrEngine?.THEMES || {}).map(th => `<option value="${th.id}" ${st.theme === th.id ? "selected" : ""}>${EduSaaS.esc(th.shortLabel || th.label)}</option>`).join("")}
          </select>
          <select class="input" aria-label="Preview Mode" style="width:auto;min-width:105px;padding:5px 8px;font-size:12px;" onchange="OmrExamMod.switchPreviewOption('mode',this.value)">
            <option value="student" ${st.mode === 'student' ? 'selected' : ''}>Pre-Filled</option>
            <option value="blank" ${st.mode === 'blank' ? 'selected' : ''}>Blank Sheet</option>
          </select>
          <select class="input" aria-label="OMR Sheet Template" style="flex:1;min-width:190px;padding:5px 8px;font-size:12px;" onchange="OmrExamMod.switchPreviewOption('templateType',this.value)">
            ${(window.YouNexOmrEngine?.TEMPLATES || []).filter(t => t.id !== "legacy").map(t => `<option value="${t.id}" ${st.templateType === t.id ? "selected" : ""}>${EduSaaS.esc(t.label)}</option>`).join("")}
            <option value="Standard" ${!window.YouNexOmrEngine?.isModernTemplate?.(st.templateType) ? "selected" : ""}>Legacy Classic OMR</option>
          </select>
        </div>
      `;
    };

    EduSaaS.modal(`Live A4 OMR Sheet Preview — ${EduSaaS.esc(exam.name)}`, `
      <div style="text-align:center;">
        <div id="omrPreviewControls">${renderToggleBtns()}</div>
        <div id="omrPreviewStatus" style="font-size:12px;color:var(--muted);margin-bottom:8px;">Rendering 300-DPI Full-Fit A4 OMR Sheet...</div>
        <div style="border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;background:#f8fafc;">
          <canvas id="omrPreviewCanvas" style="width:100%;height:auto;display:block;"></canvas>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;flex-wrap:wrap;">
          <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Close</button>
          <button class="btn btn-outline" onclick="EduSaaS.closeModal();OmrExamMod.printOmrSheets('${examId}','blank','pdf')">Blank HD PDF</button>
          <button class="btn btn-outline" onclick="EduSaaS.closeModal();OmrExamMod.printOmrSheets('${examId}','batch','print')">Direct Print</button>
          <button class="btn btn-primary" onclick="EduSaaS.closeModal();OmrExamMod.printOmrSheets('${examId}','batch','pdf')">Download Batch HD PDF</button>
        </div>
      </div>
    `, "700px");

    setTimeout(() => this._renderPreviewModalCanvas(), 50);
  },

  switchPreviewOption(field, val) {
    this.previewState[field] = val;
    const exam = (EduSaaS.data.omrExams || {})[this.previewState.examId];
    if (exam && (field === "theme" || field === "templateType") && EduSaaS.canWrite()) {
      const dbKey = field === "theme" ? "omrTheme" : "templateType";
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/omrExams/${exam.id}/${dbKey}`).set(val);
    }
    const ctrl = document.getElementById("omrPreviewControls");
    if (ctrl) {
      const st = this.previewState;
      ctrl.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <select class="input" aria-label="OMR Ink Theme" style="width:auto;min-width:125px;padding:5px 8px;font-size:12px;" onchange="OmrExamMod.switchPreviewOption('theme',this.value)">
            ${Object.values(window.YouNexOmrEngine?.THEMES || {}).map(th => `<option value="${th.id}" ${st.theme === th.id ? "selected" : ""}>${EduSaaS.esc(th.shortLabel || th.label)}</option>`).join("")}
          </select>
          <select class="input" aria-label="Preview Mode" style="width:auto;min-width:105px;padding:5px 8px;font-size:12px;" onchange="OmrExamMod.switchPreviewOption('mode',this.value)">
            <option value="student" ${st.mode === 'student' ? 'selected' : ''}>Pre-Filled</option>
            <option value="blank" ${st.mode === 'blank' ? 'selected' : ''}>Blank Sheet</option>
          </select>
          <select class="input" aria-label="OMR Sheet Template" style="flex:1;min-width:190px;padding:5px 8px;font-size:12px;" onchange="OmrExamMod.switchPreviewOption('templateType',this.value)">
            ${(window.YouNexOmrEngine?.TEMPLATES || []).filter(t => t.id !== "legacy").map(t => `<option value="${t.id}" ${st.templateType === t.id ? "selected" : ""}>${EduSaaS.esc(t.label)}</option>`).join("")}
            <option value="Standard" ${!window.YouNexOmrEngine?.isModernTemplate?.(st.templateType) ? "selected" : ""}>Legacy Classic OMR</option>
          </select>
        </div>
      `;
    }
    this._renderPreviewModalCanvas();
  },

  async _renderPreviewModalCanvas() {
    const st = this.previewState;
    const exam = (EduSaaS.data.omrExams || {})[st.examId];
    const c = document.getElementById("omrPreviewCanvas");
    if (!exam || !c) return;

    const stEl = document.getElementById("omrPreviewStatus");
    if (stEl) stEl.textContent = "Rendering 300-DPI A4 OMR Sheet...";

    const stus = Object.values(EduSaaS.data.students || {}).filter(s => s.status === "Active" && s.batch === exam.batch);
    const isBlank = st.mode === "blank";
    const sampleStu = isBlank ? null : (stus[0] || { id: "STU_SAMPLE", name: "AALOK KUMAR", admNo: "26002", regNo: "26510002", photoUrl: "" });
    const instName = String(EduSaaS.tenantMeta?.name || "COACHING INSTITUTE").trim();

    await this.renderOmrToCanvas(c, {
      numQuestions: exam.qCount,
      student: sampleStu,
      isBlank,
      theme: st.theme,
      title: exam.title || instName,
      examSubtitle: exam.examSubtitle || "OMR ANSWER SHEET",
      examName: exam.name,
      batch: exam.batch,
      subject: exam.subject,
      subjectCode: exam.subjectCode,
      shift: exam.shift,
      examDate: exam.examDate,
      totalMarks: exam.totalMarks,
      templateType: st.templateType,
      logoUrl: EduSaaS.tenantMeta?.logoUrl || "",
      logoOpacity: exam.logoOpacity ?? 0.2,
      logoSize: 100,
      logoPosition: exam.logoPosition || "Left",
      footerCredit: exam.footerCredit || `${instName.toUpperCase()}  •  OFFICIAL OMR ANSWER SHEET`,
      serialCode: isBlank ? "BLANK" : "SR-001",
      examId: exam.id,
      qrPayload: sampleStu
        ? `OMR:${exam.id}|STU:${sampleStu.id}|ROLL:${sampleStu.admNo}${window.YouNexOmrEngine?.getQrTemplateTag(st.templateType) ? "|T:" + window.YouNexOmrEngine.getQrTemplateTag(st.templateType) : ""}`
        : `OMR:${exam.id}|BLANK${window.YouNexOmrEngine?.getQrTemplateTag(st.templateType) ? "|T:" + window.YouNexOmrEngine.getQrTemplateTag(st.templateType) : ""}`
    });

    if (stEl) {
      const themeLabel = window.YouNexOmrEngine?.getThemeLabel(st.theme) || st.theme;
      const tplLabel = window.YouNexOmrEngine?.getTemplateLabel(st.templateType) || st.templateType;
      stEl.textContent = `Ready • ${tplLabel} • ${themeLabel} • ${exam.qCount || 100} Qs • Aspect-Locked A4 (210mm × 297mm)`;
    }
  },

  /* --- Aspect-Locked 360-DPI Direct HD PDF & A4 Print Engine --- */
  async printOmrSheets(examId, mode = "batch", outputMode = "pdf") {
    const exam = (EduSaaS.data.omrExams || {})[examId];
    if (!exam) return;

    let items = [];
    if (mode === "answer_key") {
      const keyMap = (exam.answerKeys || {})[this.activeSet] || {};
      items.push({
        stu: { id: "MASTER", name: `MASTER ANSWER KEY (SET-${this.activeSet})`, admNo: "KEY-001", regNo: "MASTER-KEY" },
        isBlank: false,
        filledSet: this.activeSet,
        filledAnswers: keyMap,
        serialCode: `KEY-${this.activeSet}`
      });
    } else if (mode === "blank") {
      items.push({
        stu: null,
        isBlank: true,
        filledSet: "",
        filledAnswers: null,
        serialCode: "BLANK"
      });
    } else {
      const stus = Object.values(EduSaaS.data.students || {}).filter(s => s.status === "Active" && s.batch === exam.batch);
      if (!stus.length) return EduSaaS.toast(`Batch "${exam.batch}" me koi active student nahi hai.`);
      stus.forEach((s, idx) => items.push({
        stu: s,
        isBlank: false,
        filledSet: "",
        filledAnswers: null,
        serialCode: `SR-${String(idx + 1).padStart(3, "0")}`
      }));
    }

    const instName = String(EduSaaS.tenantMeta?.name || "COACHING INSTITUTE").trim();
    const tpl = exam.templateType || "bseb_pro";
    const theme = exam.omrTheme || "bseb_pink";

    const buildRenderOpts = (it, scale) => ({
      scale,
      numQuestions: exam.qCount,
      student: it.stu,
      isBlank: it.isBlank,
      theme,
      title: exam.title || instName,
      examSubtitle: exam.examSubtitle || "OMR ANSWER SHEET",
      examName: exam.name,
      batch: exam.batch,
      subject: exam.subject,
      subjectCode: exam.subjectCode,
      shift: exam.shift,
      examDate: exam.examDate,
      totalMarks: exam.totalMarks,
      templateType: tpl,
      logoUrl: EduSaaS.tenantMeta?.logoUrl || "",
      logoOpacity: exam.logoOpacity ?? 0.2,
      logoSize: 100,
      logoPosition: exam.logoPosition || "Left",
      footerCredit: exam.footerCredit || `${instName.toUpperCase()}  •  OFFICIAL OMR ANSWER SHEET`,
      serialCode: it.serialCode,
      examId: exam.id,
      filledSet: it.filledSet,
      filledAnswers: it.filledAnswers,
      qrPayload: it.stu
        ? `OMR:${exam.id}|STU:${it.stu.id}|ROLL:${it.stu.admNo}${window.YouNexOmrEngine?.getQrTemplateTag(tpl) ? "|T:" + window.YouNexOmrEngine.getQrTemplateTag(tpl) : ""}`
        : `OMR:${exam.id}|BLANK${window.YouNexOmrEngine?.getQrTemplateTag(tpl) ? "|T:" + window.YouNexOmrEngine.getQrTemplateTag(tpl) : ""}`
    });

    const runDirectPrint = async () => {
      EduSaaS.toast("Preparing 360-DPI A4 OMR Print...");
      const offscreen = document.createElement("canvas");
      const pages = [];
      for (let i = 0; i < items.length; i++) {
        await this.renderOmrToCanvas(offscreen, buildRenderOpts(items[i], 3.0));
        const dataUrl = offscreen.toDataURL("image/png");
        const isLast = i === items.length - 1;
        pages.push(
          window.YouNexOmrEngine
            ? window.YouNexOmrEngine.buildA4PrintPageHtml(dataUrl, isLast)
            : `<div class="omr-full-a4-sheet" style="width:210mm;height:297mm;margin:0;padding:0;overflow:hidden;background:#fff;display:flex;align-items:center;justify-content:center;page-break-after:${isLast ? 'auto' : 'always'};break-after:${isLast ? 'auto' : 'page'};"><img src="${dataUrl}" style="width:210mm;height:297mm;max-width:100%;max-height:100%;display:block;object-fit:contain;" /></div>`
        );
      }
      const fullFitPrintCss = window.YouNexOmrEngine
        ? window.YouNexOmrEngine.getA4PrintStyleTag()
        : `<style>@page { size: A4 portrait; margin: 0mm !important; } @media print { html, body, #printArea { width: 210mm !important; margin: 0 !important; padding: 0 !important; background: #fff !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; } }</style>`;
      await EduSaaS.printA4(fullFitPrintCss + pages.join(""), `${exam.name}_OMR_${mode}`);
    };

    if (outputMode !== "print" && window.YouNexPdfEngine && window.YouNexPdfEngine.isReady()) {
      const modeTag = mode === "answer_key" ? `AnswerKey_SET-${this.activeSet}` : mode === "blank" ? "Blank_A4" : `Batch_${items.length}Students`;
      await window.YouNexPdfEngine.downloadCanvasesAsA4Pdf({
        count: items.length,
        filename: `${exam.name}_OMR_${modeTag}_HD.pdf`,
        orientation: "portrait",
        marginMm: 0,
        loaderLabel: `Generating High-Quality OMR PDF (${items.length} sheet${items.length > 1 ? "s" : ""})...`,
        renderItem: async (canvas, idx, scale) => {
          await this.renderOmrToCanvas(canvas, buildRenderOpts(items[idx], scale));
        },
        fallbackPrintHtml: runDirectPrint
      });
      return;
    }

    await runDirectPrint();
  },

  /* --- Answer Key & OMR Evaluation Helpers --- */
  setKeyBubble(examId, setLetter, qNum, opt) {
    const path = `${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/omrExams/${examId}/answerKeys/${setLetter}/${qNum}`;
    const cur = (((EduSaaS.data.omrExams || {})[examId] || {}).answerKeys || {})[setLetter]?.[qNum];
    EduSaaS.db.ref(path).set(cur === opt ? null : opt);
  },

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
        const parts = {};
        txt.split("|").forEach(p => { const [k, v] = p.split(":"); if (k && v) parts[k] = v; });
        if (parts.OMR) this.activeExamId = parts.OMR;
        if (parts.STU) this.evalStuId = parts.STU;
        this.evalResponses = {};
        this.stopOmrQr();
        EduSaaS.toast("Student OMR loaded!");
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
    const qCount = Number(exam.qCount || Object.keys(keyMap).length || 100);
    const markPerQ = Number(exam.marksPerQ) > 0 ? Number(exam.marksPerQ) : 1;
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
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/omrExams/${exam.id}/submissions/${this.evalStuId}`).set({
      set: this.evalSet, correct, wrong, score, responses: this.evalResponses, checkedAt: EduSaaS.nowStamp()
    });
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/exams/${exam.id}`).set({
      id: exam.id, name: `${exam.name} (OMR)`, batch: exam.batch, subject: exam.subject,
      date: exam.examDate, totalMarks: exam.totalMarks, passMarks: Math.round(exam.totalMarks * 0.33), published: true
    });
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/results/${exam.id}/${this.evalStuId}`).set(score).then(() => {
      EduSaaS.log("OMR_EVALUATED", `Checked OMR for ${this.evalStuId}: ${score}/${exam.totalMarks}`);
      EduSaaS.toast(`Score Published: ${score}/${exam.totalMarks} (Correct: ${correct}, Wrong: ${wrong})`);
    });
  }
};

/* Register OMR Sheet Exam System Module */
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

    const allSets = window.YouNexOmrEngine?.ALL_SETS || ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Authentic Bihar Board (BSEB) OMR Sheet System</div>
            <div style="font-size:12px;color:var(--muted);">Aspect-Locked A4 (210mm × 297mm) • BSEB Pink Drop-out Ink &amp; B&amp;W Photocopy • Set A–J • 20/50/70/80/100 Qs</div>
          </div>
          <button class="btn btn-primary btn-sm" onclick="OmrExamMod.openCreateOmrModal()">+ Create OMR Exam</button>
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">
          <button class="btn ${OmrExamMod.subTab === 'exams' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="OmrExamMod.subTab='exams';EduSaaS.renderAll()">1. OMR Exams &amp; Full-Fit A4 Print</button>
          <button class="btn ${OmrExamMod.subTab === 'key' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="OmrExamMod.subTab='key';EduSaaS.renderAll()">2. Answer Key (SET A–J)</button>
          <button class="btn ${OmrExamMod.subTab === 'evaluate' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="OmrExamMod.subTab='evaluate';EduSaaS.renderAll()">3. OMR Checking &amp; Result</button>
        </div>

        ${OmrExamMod.subTab === "exams" ? `
          <div class="table-wrap"><table>
            <thead><tr><th>Exam &amp; Header Title</th><th>Batch &amp; Subject</th><th>Template &amp; Ink</th><th>Qs / Marks</th><th>Preview &amp; Full-Fit A4</th></tr></thead>
            <tbody>${exams.map(ex => {
              const tpl = ex.templateType || "bseb_pro";
              const tplLabel = window.YouNexOmrEngine?.getTemplateLabel(tpl) || tpl;
              const themeLabel = window.YouNexOmrEngine?.getTheme(ex.omrTheme || "bseb_pink")?.shortLabel || "BSEB Pink";
              return `<tr>
              <td><b>${app.esc(ex.name)}</b><div style="font-size:11px;color:var(--muted);">${app.esc(ex.title)}</div></td>
              <td>${app.esc(ex.batch)} • <b>${app.esc(ex.subject)}</b> (${app.esc(ex.subjectCode)})</td>
              <td>
                <span class="badge b-info">${app.esc(tplLabel)}</span>
                <span style="font-size:11px;color:var(--muted);margin-left:4px;">${app.esc(themeLabel)}</span>
              </td>
              <td>${ex.qCount} Qs / ${ex.totalMarks} M</td>
              <td>
                <div style="display:flex;gap:4px;flex-wrap:wrap;">
                  <button class="btn btn-outline btn-sm" onclick="OmrExamMod.previewOmrSheet('${ex.id}','student')">Preview</button>
                  <button class="btn btn-outline btn-sm" onclick="OmrExamMod.previewOmrSheet('${ex.id}','blank')">Blank Preview</button>
                  <button class="btn btn-primary btn-sm" onclick="OmrExamMod.printOmrSheets('${ex.id}','batch','pdf')">Batch HD PDF</button>
                  <button class="btn btn-outline btn-sm" onclick="OmrExamMod.printOmrSheets('${ex.id}','blank','pdf')">Blank HD PDF</button>
                </div>
              </td>
            </tr>`;
            }).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:18px;">Click "+ Create OMR Exam" to generate full-fit A4 OMR sheets.</td></tr>`}</tbody>
          </table></div>
        ` : !curExam ? `<div style="color:var(--muted);font-size:13px;">Pehle ek OMR Exam create karein.</div>` : OmrExamMod.subTab === "key" ? `
          <div class="toolbar">
            <select onchange="OmrExamMod.activeExamId=this.value;EduSaaS.renderAll()">
              ${exams.map(ex => `<option value="${ex.id}" ${ex.id === curExam.id ? 'selected' : ''}>${app.esc(ex.name)}</option>`).join("")}
            </select>
            <select onchange="OmrExamMod.activeSet=this.value;EduSaaS.renderAll()">
              ${allSets.map(s => `<option value="${s}" ${OmrExamMod.activeSet === s ? 'selected' : ''}>Set-${s}</option>`).join("")}
            </select>
            <button class="btn btn-success btn-sm" onclick="OmrExamMod.printOmrSheets('${curExam.id}','answer_key','pdf')">
              <span class="material-icons-round">picture_as_pdf</span> Download Filled Key OMR PDF (SET-${OmrExamMod.activeSet})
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
            <select onchange="OmrExamMod.activeExamId=this.value;EduSaaS.renderAll()">
              ${exams.map(ex => `<option value="${ex.id}" ${ex.id === curExam.id ? 'selected' : ''}>${app.esc(ex.name)}</option>`).join("")}
            </select>
            <select onchange="OmrExamMod.evalStuId=this.value;OmrExamMod.evalResponses={};EduSaaS.renderAll()">
              <option value="">-- Select Student --</option>
              ${Object.values(app.data.students || {}).filter(s => s.batch === curExam.batch && s.status === "Active").map(s =>
                `<option value="${s.id}" ${OmrExamMod.evalStuId === s.id ? 'selected' : ''}>${app.esc(s.admNo)} — ${app.esc(s.name)}</option>`
              ).join("")}
            </select>
            <select onchange="OmrExamMod.evalSet=this.value;EduSaaS.renderAll()">
              ${allSets.map(s => `<option value="${s}" ${OmrExamMod.evalSet === s ? 'selected' : ''}>Set-${s}</option>`).join("")}
            </select>
            <button class="btn btn-primary btn-sm" onclick="OmrExamMod.calculateAndPublishOmrScore()">Calculate &amp; Publish Result</button>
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
