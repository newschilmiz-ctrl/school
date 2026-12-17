/* =========================================================================
   SHARED OMR SHEET ENGINE (modules/omr-template-engine.js)
   Authentic Bihar Board (BSEB) White-Label A4 Template + Coordinate Sync
   - 100% Unified Layout Spec shared by Renderer & Camera Optical OMR Scanner
   - Dual Print Ink Themes: Classic BSEB Pink Drop-out Ink & B&W Photocopy Safe
   - Full Set A–J (10 Sets) + Dynamic 20 / 50 / 70 / 80 / 100 Question Grids
   - 10mm Printer-Safe Corner Fiducials + Aspect-Locked A4 Print Wrapper
   ========================================================================= */
window.YouNexOmrEngine = {
  SHEET_WIDTH: 1000,
  SHEET_HEIGHT: 1414,
  ALL_SETS: ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"],
  QUESTION_COUNTS: [20, 50, 70, 80, 100],

  THEMES: {
    bseb_pink: {
      id: "bseb_pink",
      label: "BSEB Pink (Drop-out Ink)",
      shortLabel: "BSEB Pink",
      primary: "#be185d",
      border: "#be185d",
      borderLight: "#f472b6",
      headerFill: "#fce7f3",
      headerText: "#831843",
      subHeaderFill: "#fdf2f8",
      bandTint: "#fff5f8",
      labelText: "#9d174d",
      mutedText: "#be185d",
      bubbleStroke: "#ec4899",
      bubbleLetter: "#db2777",
      opticalBlack: "#000000",
      dataText: "#0f172a",
      isPinkDropout: true
    },
    bw_laser: {
      id: "bw_laser",
      label: "B&W Photocopy Safe",
      shortLabel: "B&W Photocopy",
      primary: "#0f172a",
      border: "#1e293b",
      borderLight: "#94a3b8",
      headerFill: "#e2e8f0",
      headerText: "#0f172a",
      subHeaderFill: "#f1f5f9",
      bandTint: "#f8fafc",
      labelText: "#334155",
      mutedText: "#475569",
      bubbleStroke: "#64748b",
      bubbleLetter: "#94a3b8",
      opticalBlack: "#000000",
      dataText: "#0f172a",
      isPinkDropout: false
    }
  },

  getTheme(themeId) {
    return this.THEMES[themeId] || this.THEMES.bseb_pink;
  },

  normalizeTemplateId(raw) {
    const v = String(raw || "").trim().toLowerCase();
    if (v === "legacy" || v === "classic" || v === "standard") return "legacy";
    return "bseb_pro";
  },

  normalizeQCount(qCount) {
    const n = Number(qCount || 100);
    if (!Number.isFinite(n) || n <= 0) return 100;
    return Math.min(100, Math.max(1, Math.round(n)));
  },

  /* =========================================================================
     EXACT MATHEMATICAL LAYOUT SPEC (USED BY BOTH RENDERER & CAMERA SCANNER)
     ========================================================================= */
  getLayoutSpec(templateId = "bseb_pro", qCount = 100) {
    const tpl = this.normalizeTemplateId(templateId);
    const maxQ = this.normalizeQCount(qCount);
    const W = this.SHEET_WIDTH;
    const H = this.SHEET_HEIGHT;

    if (tpl === "legacy") {
      // Exact backward-compatible geometry for previously printed legacy sheets
      const setBubbles = this.ALL_SETS.map((letter, i) => ({
        letter,
        cx: 215,
        cy: 590 + i * 60,
        r: 13
      }));
      const questions = [];
      for (let q = 1; q <= maxQ; q++) {
        const col = Math.floor((q - 1) / 20);
        const row = (q - 1) % 20;
        const bStartX = 270 + col * 130 + 46;
        const cy = 580 + row * 39 + 19.5;
        questions.push({
          qNum: q,
          col,
          row,
          cy,
          r: 10,
          options: ["A", "B", "C", "D"].map((lt, o) => ({
            letter: lt,
            cx: bStartX + o * 21,
            cy,
            r: 10
          }))
        });
      }
      return {
        templateId: "legacy",
        width: W,
        height: H,
        corners: [
          { x: 50, y: 50 },
          { x: 950, y: 50 },
          { x: 950, y: 1364 },
          { x: 50, y: 1364 }
        ],
        qrBox: { x: 753, y: 264, size: 104 },
        qrCropPrimary: { x: 735, y: 248, w: 140, h: 136 },
        qrCropWide: { x: 695, y: 230, w: 215, h: 175 },
        setBubbles,
        questions,
        grid: { cols: 5, rowsPerCol: 20, colWidth: 130, rowH: 39, bubbleR: 10, optSpacing: 21 }
      };
    }

    // AUTHENTIC BSEB PRO LAYOUT (10mm Safe Printer Margins, Zero Bubble Collision)
    const corners = [
      { x: 63, y: 63 },
      { x: 937, y: 63 },
      { x: 937, y: 1351 },
      { x: 63, y: 1351 }
    ];

    const qrBox = { x: 793, y: 149, size: 108 };
    const qrCropPrimary = { x: 775, y: 133, w: 144, h: 140 };
    const qrCropWide = { x: 745, y: 120, w: 185, h: 175 };

    // Left panel: 10 Set Codes (SET-A to SET-J)
    const setBubbles = this.ALL_SETS.map((letter, i) => ({
      letter,
      cx: 198,
      cy: 588 + i * 58,
      r: 12.5
    }));

    // Right panel: Dynamic Question Matrix (x = 244..908, width = 664; body y = 544..1336, height = 792)
    const gridLeft = 244;
    const gridRight = 908;
    const gridWidth = gridRight - gridLeft; // 664
    const bodyTop = 544;
    const bodyBottom = 1336;

    let cols = 5, rowsPerCol = 20, bubbleR = 9.2, optSpacing = 24.4, qNumOff = 17, bubStartOff = 42.5, rowH = 39;
    if (maxQ <= 20) {
      cols = 2; rowsPerCol = 10; bubbleR = 12.5; optSpacing = 48; qNumOff = 38; bubStartOff = 104; rowH = 74;
    } else if (maxQ <= 50) {
      cols = 3; rowsPerCol = 20; bubbleR = 10.8; optSpacing = 34; qNumOff = 28; bubStartOff = 74; rowH = 39;
    } else if (maxQ <= 80) {
      cols = 4; rowsPerCol = 20; bubbleR = 10.0; optSpacing = 29; qNumOff = 22; bubStartOff = 56; rowH = 39;
    } else {
      cols = 5; rowsPerCol = 20; bubbleR = 9.2; optSpacing = 24.4; qNumOff = 17; bubStartOff = 42.5; rowH = 39;
    }

    const colWidth = gridWidth / cols;
    const questions = [];
    for (let q = 1; q <= maxQ; q++) {
      const col = Math.floor((q - 1) / rowsPerCol);
      const row = (q - 1) % rowsPerCol;
      const colStartX = gridLeft + col * colWidth;
      const bStartX = colStartX + bubStartOff;
      const cy = bodyTop + row * rowH + rowH / 2;
      questions.push({
        qNum: q,
        col,
        row,
        colStartX,
        qNumX: colStartX + qNumOff,
        cy,
        r: bubbleR,
        options: ["A", "B", "C", "D"].map((lt, o) => ({
          letter: lt,
          cx: bStartX + o * optSpacing,
          cy,
          r: bubbleR
        }))
      });
    }

    return {
      templateId: "bseb_pro",
      width: W,
      height: H,
      corners,
      qrBox,
      qrCropPrimary,
      qrCropWide,
      setBubbles,
      questions,
      grid: {
        left: gridLeft,
        right: gridRight,
        width: gridWidth,
        bodyTop,
        bodyBottom,
        cols,
        rowsPerCol,
        colWidth,
        rowH,
        bubbleR,
        optSpacing,
        qNumOff,
        bubStartOff
      }
    };
  },

  /* --- Helpers: Safe Image Loader (CORS + Blob DataURI Fallback), Aspect Cover Crop, Auto-Fit Text, High-Res QR --- */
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

  drawImageCover(ctx, img, dx, dy, dw, dh) {
    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;
    const scale = Math.max(dw / iw, dh / ih);
    const sw = dw / scale;
    const sh = dh / scale;
    const sx = (iw - sw) / 2;
    const sy = Math.max(0, (ih - sh) * 0.25); // Bias slightly upward for portrait headshots
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  },

  drawFittedText(ctx, text, x, y, maxWidth, fontWeight, maxPx, minPx, fontFamily, align = "left") {
    const str = String(text || "");
    ctx.textAlign = align;
    let size = maxPx;
    while (size > minPx) {
      ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
      if (ctx.measureText(str).width <= maxWidth) break;
      size -= 1;
    }
    ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
    ctx.fillText(str, x, y, maxWidth);
  },

  generateQrImage(text, sizePx) {
    return new Promise(resolve => {
      if (!text || typeof QRCode === "undefined") return resolve(null);
      const holder = document.createElement("div");
      holder.style.position = "fixed";
      holder.style.left = "-9999px";
      document.body.appendChild(holder);
      const px = Math.max(640, Math.round(Number(sizePx || 100) * 6));
      try {
        new QRCode(holder, {
          text: String(text),
          width: px,
          height: px,
          colorDark: "#000000",
          colorLight: "#FFFFFF",
          correctLevel: QRCode.CorrectLevel.H
        });
        setTimeout(() => {
          const c = holder.querySelector("canvas");
          const im = holder.querySelector("img");
          const src = c ? c.toDataURL("image/png") : (im ? im.src : null);
          document.body.removeChild(holder);
          if (!src) return resolve(null);
          const out = new Image();
          out.onload = () => resolve(out);
          out.onerror = () => resolve(null);
          out.src = src;
        }, 55);
      } catch (_) {
        if (holder.parentNode) document.body.removeChild(holder);
        resolve(null);
      }
    });
  },

  /* =========================================================================
     MAIN RENDERER: AUTHENTIC BIHAR BOARD (BSEB) WHITE-LABEL A4 OMR SHEET
     ========================================================================= */
  async renderBsebProOmr(canvas, opts = {}) {
    try {
      if (document.fonts && document.fonts.ready) {
        await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 900))]);
      }
    } catch (_) {}

    const W = this.SHEET_WIDTH;
    const H = this.SHEET_HEIGHT;
    const scale = Number(opts.scale || 4.0); // 4000 x 5656 (~485 DPI Ultra-HD Print Grade)
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.scale(scale, scale);

    const theme = this.getTheme(opts.theme || opts.omrTheme || "bseb_pink");
    const maxQ = this.normalizeQCount(opts.numQuestions || opts.qCount || 100);
    const spec = this.getLayoutSpec("bseb_pro", maxQ);

    const student = opts.student || null;
    const isBlank = !student || Boolean(opts.isBlank);
    const instName = String(opts.title || window.EduSaaS?.tenantMeta?.name || "COACHING INSTITUTE").trim();
    const examSubtitle = String(opts.examSubtitle || "OMR ANSWER SHEET • ओ०एम०आर० उत्तर पत्रक").trim();
    const examName = String(opts.examName || "").trim();
    const batchName = String(opts.batch || student?.batch || "").trim();
    const subject = String(opts.subject || "").trim();
    const subjectCode = String(opts.subjectCode || "").trim();
    const shift = String(opts.shift || "FIRST").trim();
    const examDate = opts.examDate || "";
    const totalMarks = String(opts.totalMarks ?? maxQ);
    const examCenter = String(opts.examCenter || window.EduSaaS?.tenantMeta?.city || "").trim();
    const serialCode = String(opts.serialCode || student?._serialCode || (isBlank ? "BLANK" : "SR-001"));
    const genderLabel = String(opts.genderLabel || student?._genderLabel || student?.gender || "").trim();
    const assignedSet = String(opts.assignedSet || "").trim();
    const roomSeat = String(opts.roomSeat || "").trim();
    const filledSet = String(opts.filledSet || "").trim().toUpperCase();
    const filledAnswers = opts.filledAnswers || null;
    const logoUrl = opts.logoUrl ?? (window.EduSaaS?.tenantMeta?.logoUrl || "");
    const qrPayload = String(opts.qrPayload || `Q|${student?.id || "BLANK"}|${serialCode}|${assignedSet}|${opts.examId || "OMR"}|B2`);
    const footerCredit = String(
      opts.footerCredit || `${instName.toUpperCase()}  •  OFFICIAL OMR ANSWER SHEET  •  DO NOT FOLD, STAPLE OR USE WHITENER`
    ).trim();

    const sansDisplay = "'Plus Jakarta Sans', 'Noto Sans Devanagari', sans-serif";
    const sansBody = "'DM Sans', 'Noto Sans Devanagari', sans-serif";
    const monoFont = "'JetBrains Mono', monospace";

    // 1. PURE WHITE A4 PAPER CANVAS
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, H);

    // 2. FOUR CORNER REGISTRATION FIDUCIAL SQUARES (SAFE ~10mm PRINTER INSET)
    // Centers: (63,63), (937,63), (937,1351), (63,1351) — 34x34 pure black
    const cSize = 34;
    ctx.fillStyle = theme.opticalBlack;
    spec.corners.forEach(pt => {
      ctx.fillRect(pt.x - cSize / 2, pt.y - cSize / 2, cSize, cSize);
    });

    // 3. LEFT & RIGHT OPTICAL TIMING TRACKS (44 bars, 22x7, 18px quiet zone to inner frame)
    const trackStartY = 104;
    const trackEndY = 1310;
    const trackCount = 44;
    const trackStep = (trackEndY - trackStartY) / (trackCount - 1);
    ctx.fillStyle = theme.opticalBlack;
    for (let i = 0; i < trackCount; i++) {
      const cy = trackStartY + i * trackStep;
      ctx.fillRect(52, cy - 3.5, 22, 7);
      ctx.fillRect(926, cy - 3.5, 22, 7);
    }

    // 4. ZONE 1 — INSTITUTIONAL TOP HEADER (x: 92..908, y: 46..136)
    const innerL = 92;
    const innerR = 908;
    const innerW = innerR - innerL; // 816

    ctx.fillStyle = theme.subHeaderFill;
    ctx.fillRect(innerL, 46, innerW, 90);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2;
    ctx.strokeRect(innerL, 46, innerW, 90);

    // 4a. Institute Logo Emblem (x: 102..170, y: 57..125 — Full Opacity, Crisp Fit)
    const logoBoxX = 102, logoBoxY = 57, logoBoxS = 68;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(logoBoxX, logoBoxY, logoBoxS, logoBoxS);
    ctx.strokeStyle = theme.borderLight;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(logoBoxX, logoBoxY, logoBoxS, logoBoxS);

    let drewLogo = false;
    if (logoUrl) {
      const logoBmp = await this.loadSafeImage(logoUrl);
      if (logoBmp) {
        const sc = Math.min((logoBoxS - 8) / logoBmp.width, (logoBoxS - 8) / logoBmp.height);
        const lw = logoBmp.width * sc;
        const lh = logoBmp.height * sc;
        ctx.drawImage(logoBmp, logoBoxX + (logoBoxS - lw) / 2, logoBoxY + (logoBoxS - lh) / 2, lw, lh);
        drewLogo = true;
      }
    }
    if (!drewLogo) {
      const initials = instName.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase() || "YN";
      ctx.fillStyle = theme.primary;
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      ctx.font = `800 24px ${sansDisplay}`;
      ctx.fillText(initials, logoBoxX + logoBoxS / 2, logoBoxY + logoBoxS / 2 + 1);
    }

    // 4b. Center Auto-Fitted Institute Header & Bilingual Subtitle (x: 182..736, center: 459)
    ctx.textBaseline = "middle";
    ctx.fillStyle = theme.headerText;
    this.drawFittedText(ctx, instName.toUpperCase(), 459, 73, 540, "800", 25, 16, sansDisplay, "center");

    ctx.fillStyle = theme.primary;
    this.drawFittedText(ctx, examSubtitle, 459, 99, 540, "700", 14, 11, sansBody, "center");

    const metaLine = [examName, batchName ? `Batch: ${batchName}` : "", `${maxQ} Questions`]
      .filter(Boolean)
      .join("  •  ");
    ctx.fillStyle = theme.labelText;
    this.drawFittedText(ctx, metaLine, 459, 121, 540, "600", 11.5, 9.5, sansBody, "center");

    // 4c. Right OMR Serial Box (x: 746..898, y: 56..126)
    const srX = 746, srY = 56, srW = 152, srH = 70;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(srX, srY, srW, srH);
    ctx.fillStyle = theme.headerFill;
    ctx.fillRect(srX, srY, srW, 20);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(srX, srY, srW, srH);
    ctx.beginPath();
    ctx.moveTo(srX, srY + 20);
    ctx.lineTo(srX + srW, srY + 20);
    ctx.stroke();

    ctx.fillStyle = theme.headerText;
    ctx.font = `700 10px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("OMR SHEET SERIAL NO.", srX + srW / 2, srY + 10.5);

    ctx.fillStyle = theme.opticalBlack;
    this.drawFittedText(ctx, serialCode, srX + srW / 2, srY + 39, srW - 14, "700", 18, 12, monoFont, "center");

    const srSub = isBlank
      ? "WRITABLE BLANK"
      : [assignedSet ? `SET-${assignedSet}` : "", genderLabel ? genderLabel.toUpperCase() : ""].filter(Boolean).join(" • ") || "PRE-PRINTED";
    ctx.fillStyle = theme.labelText;
    this.drawFittedText(ctx, srSub, srX + srW / 2, srY + 59, srW - 12, "700", 10, 8.5, sansBody, "center");

    // 5. ZONE 2 — NUMBERED STUDENT DETAILS (FIELDS 1–8) + PHOTO + QR (y: 144..316)
    const z2Top = 144;
    const z2H = 172;
    const tblL = innerL;      // 92
    const tblW = 570;         // 92..662
    const tblR = tblL + tblW; // 662
    const rowH2 = z2H / 5;    // 34.4

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(tblL, z2Top, tblW, z2H);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(tblL, z2Top, tblW, z2H);

    const drawCredCell = (x, y, w, h, label, value, writableBlank) => {
      ctx.strokeStyle = theme.borderLight;
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, w, h);

      ctx.fillStyle = theme.labelText;
      ctx.font = `700 10.5px ${sansBody}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const lblMax = Math.min(w * 0.56, ctx.measureText(label).width + 4);
      ctx.fillText(label, x + 8, y + h / 2, lblMax);

      const valX = x + lblMax + 10;
      const valMaxW = Math.max(40, x + w - valX - 8);
      if (writableBlank || !value) {
        // Clean writable dotted rule for students on Blank OMR Sheets
        ctx.save();
        ctx.strokeStyle = theme.borderLight;
        ctx.setLineDash([2.5, 2.5]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(valX, y + h - 8);
        ctx.lineTo(x + w - 10, y + h - 8);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = theme.dataText;
        this.drawFittedText(ctx, value, valX, y + h / 2, valMaxW, "700", 12.5, 9.5, sansDisplay, "left");
      }
    };

    const rollNoVal = isBlank ? "" : String(student?.admNo || student?.rollNo || "");
    const regNoVal = isBlank ? "" : String(student?.regNo || (student?._serialNum ? `2651${String(student._serialNum).padStart(4, "0")}` : ""));
    const dateVal = examDate
      ? (window.EduSaaS?.formatDMY ? window.EduSaaS.formatDMY(examDate).replace(/-/g, "/") : examDate)
      : (isBlank ? "" : (window.EduSaaS?.formatDMY ? window.EduSaaS.formatDMY(window.EduSaaS.today()).replace(/-/g, "/") : ""));

    // Row 1: 1. Candidate Name (Full Width)
    drawCredCell(tblL, z2Top, tblW, rowH2, "1. परीक्षार्थी का नाम (Name):", isBlank ? "" : String(student?.name || "").toUpperCase(), isBlank);
    // Row 2: 2. Roll Code / Batch | 3. Roll Number
    const halfW = tblW / 2;
    drawCredCell(tblL, z2Top + rowH2, halfW, rowH2, "2. रोल कोड / बैच:", batchName, isBlank && !batchName);
    drawCredCell(tblL + halfW, z2Top + rowH2, halfW, rowH2, "3. रोल नंबर (Roll):", rollNoVal, isBlank);
    // Row 3: 4. Subject Code | 5. Subject
    drawCredCell(tblL, z2Top + 2 * rowH2, halfW, rowH2, "4. विषय कोड (Code):", subjectCode, !subjectCode);
    drawCredCell(tblL + halfW, z2Top + 2 * rowH2, halfW, rowH2, "5. विषय (Subject):", subject.toUpperCase(), !subject);
    // Row 4: 6. Registration No | 7. Shift
    drawCredCell(tblL, z2Top + 3 * rowH2, halfW, rowH2, "6. पंजीयन सं. (Reg):", regNoVal, isBlank);
    drawCredCell(tblL + halfW, z2Top + 3 * rowH2, halfW, rowH2, "7. पाली (Shift):", shift.toUpperCase(), false);
    // Row 5: 8. Exam Date | Room / Seat No.
    drawCredCell(tblL, z2Top + 4 * rowH2, halfW, rowH2, "8. परीक्षा तिथि (Date):", dateVal, !dateVal);
    drawCredCell(tblL + halfW, z2Top + 4 * rowH2, halfW, rowH2, "कमरा / सीट (Seat):", roomSeat, !roomSeat);

    // 5b. Right Verification Column (x: 672..908, y: 144..316)
    // Passport Photo Box (672..776, y: 144..274 -> 104x130)
    const phX = 672, phY = 144, phW = 104, phH = 130;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(phX, phY, phW, phH);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(phX, phY, phW, phH);

    let drewPhoto = false;
    if (!isBlank && student?.photoUrl) {
      const pBmp = await this.loadSafeImage(student.photoUrl);
      if (pBmp) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(phX + 2, phY + 2, phW - 4, phH - 4);
        ctx.clip();
        this.drawImageCover(ctx, pBmp, phX + 2, phY + 2, phW - 4, phH - 4);
        ctx.restore();
        drewPhoto = true;
      }
    }
    if (!drewPhoto) {
      ctx.save();
      ctx.strokeStyle = theme.borderLight;
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1;
      ctx.strokeRect(phX + 7, phY + 7, phW - 14, phH - 14);
      ctx.restore();
      ctx.fillStyle = theme.mutedText;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `700 11px ${sansBody}`;
      ctx.fillText("पासपोर्ट फोटो", phX + phW / 2, phY + phH / 2 - 9);
      ctx.font = `600 10px ${sansBody}`;
      ctx.fillText("Paste Photo", phX + phW / 2, phY + phH / 2 + 10);
    }

    // QR Code Box (x: 786..908, y: 144..274 -> 122x130; QR at spec.qrBox: 793, 149, 108x108)
    const qrWrapX = 786, qrWrapY = 144, qrWrapW = 122, qrWrapH = 130;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(qrWrapX, qrWrapY, qrWrapW, qrWrapH);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(qrWrapX, qrWrapY, qrWrapW, qrWrapH);

    const qrImg = await this.generateQrImage(qrPayload, spec.qrBox.size);
    if (qrImg) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(qrImg, spec.qrBox.x, spec.qrBox.y, spec.qrBox.size, spec.qrBox.size);
      ctx.imageSmoothingEnabled = true;
    } else {
      ctx.strokeStyle = theme.opticalBlack;
      ctx.strokeRect(spec.qrBox.x + 8, spec.qrBox.y + 8, spec.qrBox.size - 16, spec.qrBox.size - 16);
      ctx.fillStyle = theme.opticalBlack;
      ctx.font = `700 12px ${monoFont}`;
      ctx.textAlign = "center";
      ctx.fillText("QR", spec.qrBox.x + spec.qrBox.size / 2, spec.qrBox.y + spec.qrBox.size / 2);
    }
    ctx.fillStyle = theme.labelText;
    ctx.font = `700 9px ${monoFont}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("SCAN QR VERIFY", qrWrapX + qrWrapW / 2, qrWrapY + qrWrapH - 8);

    // Total Marks Strip below Photo & QR (x: 672..908, y: 282..316)
    ctx.fillStyle = theme.headerFill;
    ctx.fillRect(672, 282, 236, 34);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(672, 282, 236, 34);
    ctx.fillStyle = theme.headerText;
    ctx.font = `700 12px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`पूर्णांक (TOTAL MARKS): ${totalMarks}   |   Qs: ${maxQ}`, 672 + 118, 299);

    // 6. ZONE 3 — STUDENT-FILL BOOKLET SERIAL (FIELD 9), MARKING GUIDE & SIGNATURES (y: 324..468)
    const z3Top = 324;
    const z3H = 144;

    // 6a. Left Box (x: 92..406, w: 314) — Field 9 (10 Digit Boxes) + Exam Centre
    const z3c1X = 92, z3c1W = 314;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(z3c1X, z3Top, z3c1W, z3H);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(z3c1X, z3Top, z3c1W, z3H);

    // Field 9 Header Strip
    ctx.fillStyle = theme.subHeaderFill;
    ctx.fillRect(z3c1X, z3Top, z3c1W, 24);
    ctx.beginPath();
    ctx.moveTo(z3c1X, z3Top + 24);
    ctx.lineTo(z3c1X + z3c1W, z3Top + 24);
    ctx.stroke();

    ctx.fillStyle = theme.headerText;
    ctx.font = `700 11px ${sansDisplay}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("9. प्रश्न पुस्तिका क्रमांक (Question Booklet Serial No.)", z3c1X + 8, z3Top + 12.5);

    // 10 Individual Square Boxes for 10-Digit Booklet Serial
    const boxW10 = 26, boxH10 = 30, boxGap10 = 3.5;
    const start10X = z3c1X + (z3c1W - (10 * boxW10 + 9 * boxGap10)) / 2;
    const start10Y = z3Top + 34;
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.2;
    for (let b = 0; b < 10; b++) {
      ctx.strokeRect(start10X + b * (boxW10 + boxGap10), start10Y, boxW10, boxH10);
    }

    // Examination Centre Sub-section (y: 400..468)
    const cenY = z3Top + 76;
    ctx.fillStyle = theme.subHeaderFill;
    ctx.fillRect(z3c1X, cenY, z3c1W, 22);
    ctx.strokeStyle = theme.borderLight;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(z3c1X, cenY); ctx.lineTo(z3c1X + z3c1W, cenY);
    ctx.moveTo(z3c1X, cenY + 22); ctx.lineTo(z3c1X + z3c1W, cenY + 22);
    ctx.stroke();

    ctx.fillStyle = theme.headerText;
    ctx.font = `700 10.5px ${sansDisplay}`;
    ctx.textAlign = "left";
    ctx.fillText("परीक्षा केंद्र का नाम (Name of Examination Centre)", z3c1X + 8, cenY + 11.5);

    if (!isBlank && examCenter) {
      ctx.fillStyle = theme.dataText;
      this.drawFittedText(ctx, examCenter, z3c1X + 10, cenY + 45, z3c1W - 20, "600", 12.5, 9.5, sansBody, "left");
    } else {
      ctx.save();
      ctx.strokeStyle = theme.borderLight;
      ctx.setLineDash([2.5, 2.5]);
      ctx.beginPath();
      ctx.moveTo(z3c1X + 12, cenY + 52);
      ctx.lineTo(z3c1X + z3c1W - 12, cenY + 52);
      ctx.stroke();
      ctx.restore();
    }

    // 6b. Middle Box (x: 414..658, w: 244) — Visual Marking Guide (Correct vs Wrong Method)
    const z3c2X = 414, z3c2W = 244;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(z3c2X, z3Top, z3c2W, z3H);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(z3c2X, z3Top, z3c2W, z3H);

    ctx.fillStyle = theme.subHeaderFill;
    ctx.fillRect(z3c2X, z3Top, z3c2W, 24);
    ctx.beginPath();
    ctx.moveTo(z3c2X, z3Top + 24);
    ctx.lineTo(z3c2X + z3c2W, z3Top + 24);
    ctx.stroke();

    ctx.fillStyle = theme.headerText;
    ctx.font = `700 11px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("गोला भरने का तरीका (Marking Method)", z3c2X + z3c2W / 2, z3Top + 12.5);

    // Row 1: CORRECT METHOD
    const corY = z3Top + 48;
    ctx.fillStyle = "#15803d";
    ctx.font = `700 10.5px ${sansDisplay}`;
    ctx.textAlign = "left";
    ctx.fillText("सही (CORRECT):", z3c2X + 12, corY);
    for (let k = 0; k < 4; k++) {
      const bx = z3c2X + 124 + k * 27;
      ctx.beginPath();
      ctx.arc(bx, corY, 8.5, 0, Math.PI * 2);
      if (k === 1) {
        ctx.fillStyle = theme.opticalBlack;
        ctx.fill();
      } else {
        ctx.strokeStyle = theme.bubbleStroke;
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
    }

    // Row 2: WRONG METHOD (tick, cross, dot, half-fill)
    const wrgY = z3Top + 82;
    ctx.fillStyle = "#b91c1c";
    ctx.font = `700 10.5px ${sansDisplay}`;
    ctx.textAlign = "left";
    ctx.fillText("गलत (WRONG):", z3c2X + 12, wrgY);
    for (let k = 0; k < 4; k++) {
      const bx = z3c2X + 124 + k * 27;
      ctx.beginPath();
      ctx.arc(bx, wrgY, 8.5, 0, Math.PI * 2);
      ctx.strokeStyle = theme.bubbleStroke;
      ctx.lineWidth = 1.3;
      ctx.stroke();

      ctx.strokeStyle = theme.opticalBlack;
      ctx.fillStyle = theme.opticalBlack;
      ctx.lineWidth = 1.5;
      if (k === 0) {
        // Tick mark
        ctx.beginPath();
        ctx.moveTo(bx - 4, wrgY); ctx.lineTo(bx - 1, wrgY + 4); ctx.lineTo(bx + 5, wrgY - 4);
        ctx.stroke();
      } else if (k === 1) {
        // Cross mark
        ctx.beginPath();
        ctx.moveTo(bx - 4, wrgY - 4); ctx.lineTo(bx + 4, wrgY + 4);
        ctx.moveTo(bx + 4, wrgY - 4); ctx.lineTo(bx - 4, wrgY + 4);
        ctx.stroke();
      } else if (k === 2) {
        // Tiny dot
        ctx.beginPath();
        ctx.arc(bx, wrgY, 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Half fill
        ctx.beginPath();
        ctx.arc(bx, wrgY, 8.5, -Math.PI / 2, Math.PI / 2);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Concise Bilingual Pen Rules
    ctx.fillStyle = theme.labelText;
    ctx.font = `600 9.5px ${sansBody}`;
    ctx.textAlign = "center";
    ctx.fillText("केवल नीले/काले बॉल पेन से पूरा गोला भरें।", z3c2X + z3c2W / 2, z3Top + 114);
    ctx.fillText("Use Blue/Black Ball Pen only • No Whitener", z3c2X + z3c2W / 2, z3Top + 130);

    // 6c. Right Box (x: 666..908, w: 242) — Candidate Signature + Invigilator Signature
    const z3c3X = 666, z3c3W = 242;
    const sigH = 69;

    const drawSigBox = (y, hiLabel, enLabel) => {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(z3c3X, y, z3c3W, sigH);
      ctx.fillStyle = theme.subHeaderFill;
      ctx.fillRect(z3c3X, y + sigH - 22, z3c3W, 22);
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(z3c3X, y, z3c3W, sigH);
      ctx.strokeStyle = theme.borderLight;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(z3c3X, y + sigH - 22);
      ctx.lineTo(z3c3X + z3c3W, y + sigH - 22);
      ctx.stroke();

      ctx.fillStyle = theme.headerText;
      ctx.font = `700 10px ${sansDisplay}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${hiLabel} (${enLabel})`, z3c3X + z3c3W / 2, y + sigH - 10.5, z3c3W - 10);
    };

    drawSigBox(z3Top, "परीक्षार्थी का हस्ताक्षर", "Candidate Sign");
    drawSigBox(z3Top + sigH + 6, "वीक्षक का हस्ताक्षर", "Invigilator Sign");

    // 7. ZONE 4 — SET CODE (FIELD 10) + OBJECTIVE ANSWER BUBBLE GRID (y: 478..1336)
    const z4Top = 478;
    const z4Bottom = 1336;
    const z4H = z4Bottom - z4Top; // 858
    const setPanelX = innerL;     // 92
    const setPanelW = 144;        // 92..236

    // 7a. Left Set Code Panel
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(setPanelX, z4Top, setPanelW, z4H);
    ctx.fillStyle = theme.headerFill;
    ctx.fillRect(setPanelX, z4Top, setPanelW, 36);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(setPanelX, z4Top, setPanelW, z4H);
    ctx.beginPath();
    ctx.moveTo(setPanelX, z4Top + 36);
    ctx.lineTo(setPanelX + setPanelW, z4Top + 36);
    ctx.stroke();

    ctx.fillStyle = theme.headerText;
    ctx.font = `800 12px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("10. प्रश्न पत्र सेट कोड", setPanelX + setPanelW / 2, z4Top + 13);
    ctx.font = `700 9.5px ${sansBody}`;
    ctx.fillText("(SET CODE A–J)", setPanelX + setPanelW / 2, z4Top + 27);

    // Write-in Set Letter Box (y: 522..558)
    ctx.fillStyle = theme.labelText;
    ctx.font = `700 10.5px ${sansBody}`;
    ctx.textAlign = "left";
    ctx.fillText("लिखें / Write:", setPanelX + 12, 540);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(setPanelX + 92, 524, 36, 32);
    if (filledSet) {
      ctx.fillStyle = theme.opticalBlack;
      ctx.font = `800 18px ${monoFont}`;
      ctx.textAlign = "center";
      ctx.fillText(filledSet, setPanelX + 110, 541);
    }

    // Subtle divider below write-in box
    ctx.strokeStyle = theme.borderLight;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(setPanelX + 8, 565);
    ctx.lineTo(setPanelX + setPanelW - 8, 565);
    ctx.stroke();

    // Draw SET-A through SET-J using exact spec.setBubbles coordinates
    spec.setBubbles.forEach((sb, idx) => {
      if (idx % 2 === 1) {
        ctx.fillStyle = theme.bandTint;
        ctx.fillRect(setPanelX + 2, sb.cy - 28, setPanelW - 4, 56);
      }

      ctx.fillStyle = theme.labelText;
      ctx.font = `700 13.5px ${monoFont}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(`SET-${sb.letter}`, setPanelX + 18, sb.cy);

      ctx.beginPath();
      ctx.arc(sb.cx, sb.cy, sb.r, 0, Math.PI * 2);
      if (filledSet === sb.letter) {
        ctx.fillStyle = theme.opticalBlack;
        ctx.fill();
      } else {
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.strokeStyle = theme.bubbleStroke;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = theme.bubbleLetter;
        ctx.font = `700 12px ${sansDisplay}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(sb.letter, sb.cx, sb.cy + 0.5);
      }
    });

    // Lower-Left Examiner Marks Obtained Box (y: 1152..1336 — purposeful use of space below Set-J!)
    const exBoxY = 1152;
    ctx.fillStyle = theme.headerFill;
    ctx.fillRect(setPanelX, exBoxY, setPanelW, 28);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(setPanelX, exBoxY); ctx.lineTo(setPanelX + setPanelW, exBoxY);
    ctx.moveTo(setPanelX, exBoxY + 28); ctx.lineTo(setPanelX + setPanelW, exBoxY + 28);
    ctx.stroke();

    ctx.fillStyle = theme.headerText;
    ctx.font = `800 11px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("प्राप्तांक / MARKS", setPanelX + setPanelW / 2, exBoxY + 14.5);

    // Fraction line for Obtained / Total Marks
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(setPanelX + 26, exBoxY + 86);
    ctx.lineTo(setPanelX + setPanelW - 26, exBoxY + 86);
    ctx.stroke();

    ctx.fillStyle = theme.dataText;
    ctx.font = `800 20px ${monoFont}`;
    ctx.fillText(totalMarks, setPanelX + setPanelW / 2, exBoxY + 112);

    ctx.strokeStyle = theme.borderLight;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(setPanelX + 12, z4Bottom - 26);
    ctx.lineTo(setPanelX + setPanelW - 12, z4Bottom - 26);
    ctx.stroke();
    ctx.fillStyle = theme.labelText;
    ctx.font = `600 9.5px ${sansBody}`;
    ctx.fillText("परीक्षक हस्ताक्षर / Examiner", setPanelX + setPanelW / 2, z4Bottom - 12);

    // 7b. Right Objective Answer Bubble Grid (x: 244..908, y: 478..1336)
    const g = spec.grid;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(g.left, z4Top, g.width, z4H);
    ctx.fillStyle = theme.headerFill;
    ctx.fillRect(g.left, z4Top, g.width, 36);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(g.left, z4Top, g.width, z4H);
    ctx.beginPath();
    ctx.moveTo(g.left, z4Top + 36);
    ctx.lineTo(g.right, z4Top + 36);
    ctx.stroke();

    ctx.fillStyle = theme.headerText;
    ctx.font = `800 14.5px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`वस्तुनिष्ठ प्रश्नों के उत्तर  —  ANSWERS TO OBJECTIVE QUESTIONS (Q.1 – Q.${maxQ})`, g.left + g.width / 2, z4Top + 18.5);

    // Sub-headers (No. A B C D) & 5-row alternating tint bands per active column
    const optLetters = ["A", "B", "C", "D"];
    for (let c = 0; c < g.cols; c++) {
      const colStartX = g.left + c * g.colWidth;
      const colStartQ = c * g.rowsPerCol + 1;
      if (colStartQ > maxQ) break;

      // Sub-header strip (y: 514..544)
      ctx.fillStyle = theme.subHeaderFill;
      ctx.fillRect(colStartX + (c > 0 ? 1 : 0), 514, g.colWidth - (c > 0 ? 1 : 0), 30);
      ctx.strokeStyle = theme.borderLight;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(colStartX, 544);
      ctx.lineTo(colStartX + g.colWidth, 544);
      ctx.stroke();

      // Alternating 5-row tracking bands (rows 5..9, 15..19)
      const rowsInCol = Math.min(g.rowsPerCol, maxQ - colStartQ + 1);
      for (let r = 0; r < rowsInCol; r++) {
        if (Math.floor(r / 5) % 2 === 1) {
          ctx.fillStyle = theme.bandTint;
          ctx.fillRect(colStartX + 1, g.bodyTop + r * g.rowH, g.colWidth - 2, g.rowH);
        }
        // Subtle 5-row group hairline separator
        if (r > 0 && r % 5 === 0) {
          ctx.strokeStyle = theme.borderLight;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(colStartX + 4, g.bodyTop + r * g.rowH);
          ctx.lineTo(colStartX + g.colWidth - 4, g.bodyTop + r * g.rowH);
          ctx.stroke();
        }
      }

      // Column vertical divider
      if (c > 0) {
        ctx.strokeStyle = theme.border;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(colStartX, 514);
        ctx.lineTo(colStartX, z4Bottom);
        ctx.stroke();
      }

      // Column sub-header labels: No. A B C D
      ctx.fillStyle = theme.headerText;
      ctx.font = `800 12.5px ${sansDisplay}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("No.", colStartX + g.qNumOff, 529.5);
      for (let o = 0; o < 4; o++) {
        ctx.fillText(optLetters[o], colStartX + g.bubStartOff + o * g.optSpacing, 529.5);
      }
    }

    // Draw every question number & well-spaced A–D circles using exact spec.questions coordinates
    const qFontSize = maxQ <= 20 ? 16 : (maxQ <= 50 ? 14 : 13);
    const bubLetterSize = maxQ <= 20 ? 12.5 : (maxQ <= 50 ? 11 : 10);

    spec.questions.forEach(q => {
      // Question Number
      ctx.fillStyle = theme.dataText;
      ctx.font = `700 ${qFontSize}px ${monoFont}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(q.qNum), q.qNumX, q.cy + 0.5);

      const ansChoice = filledAnswers ? String(filledAnswers[q.qNum] || "").toUpperCase() : "";

      q.options.forEach(opt => {
        const isFilled = ansChoice === opt.letter;
        ctx.beginPath();
        ctx.arc(opt.cx, opt.cy, opt.r, 0, Math.PI * 2);
        if (isFilled) {
          ctx.fillStyle = theme.opticalBlack;
          ctx.fill();
        } else {
          ctx.fillStyle = "#FFFFFF";
          ctx.fill();
          ctx.strokeStyle = theme.bubbleStroke;
          ctx.lineWidth = 1.3;
          ctx.stroke();
          ctx.fillStyle = theme.bubbleLetter;
          ctx.font = `700 ${bubLetterSize}px ${sansDisplay}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(opt.letter, opt.cx, opt.cy + 0.5);
        }
      });
    });

    // 8. CLEAN BOTTOM WHITE-LABEL FOOTER (Centered safely between bottom fiducials)
    ctx.fillStyle = theme.mutedText;
    ctx.textBaseline = "middle";
    this.drawFittedText(ctx, footerCredit, W / 2, 1360, 780, "700", 10.5, 8.5, sansDisplay, "center");

    ctx.restore();
    return spec;
  },

  /* --- Aspect-Locked Full A4 Print Page Wrapper (Zero Oval Stretch, Zero Blank Page) --- */
  buildA4PrintPageHtml(dataUrl, isLast) {
    return `
      <div class="omr-a4-page" style="width:210mm;height:297mm;margin:0;padding:0;overflow:hidden;background:#ffffff;display:flex;align-items:center;justify-content:center;page-break-after:${isLast ? "auto" : "always"};break-after:${isLast ? "auto" : "page"};">
        <img src="${dataUrl}" style="width:210mm;height:297mm;max-width:100%;max-height:100%;display:block;object-fit:contain;" />
      </div>
    `;
  },

  getA4PrintStyleTag() {
    return `
      <style>
        @page { size: A4 portrait; margin: 0mm !important; }
        @media print {
          html, body { width: 210mm !important; margin: 0 !important; padding: 0 !important; background: #ffffff !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          #printArea { position: static !important; width: 210mm !important; margin: 0 !important; padding: 0 !important; }
        }
      </style>
    `;
  }
};
