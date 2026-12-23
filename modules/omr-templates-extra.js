/* =========================================================================
   EXTRA FLAT PRINT-PRESS OMR TEMPLATES (modules/omr-templates-extra.js)
   Strictly flat authentic board/exam print designs (ZERO 2D/3D shadows,
   gradients, bevels, or rounded pill effects).
   Templates:
   1. bseb_official — Bihar School Examination Board (BSEB) Flat Replica
   2. nta_clean     — NTA / JEE / NEET Minimal Open Flat Sheet
   3. upsc_minimal  — UPSC / BPSC Split-Band (1–50 / 51–100 in 5×10 columns)
   4. ssc_dual      — SSC / Railway / Banking Ledger (4×25 Single-Row Zebra)
   ========================================================================= */
window.YouNexOmrTemplatesExtra = {
  /* --- Shared Flat Print Helpers --- */
  drawFiducialsAndTracks(ctx, spec, opticalBlack) {
    const cSize = 34;
    ctx.fillStyle = opticalBlack;
    spec.corners.forEach(pt => {
      ctx.fillRect(pt.x - cSize / 2, pt.y - cSize / 2, cSize, cSize);
    });
    const trackStartY = 104, trackEndY = 1310, trackCount = 44;
    const trackStep = (trackEndY - trackStartY) / (trackCount - 1);
    for (let i = 0; i < trackCount; i++) {
      const cy = trackStartY + i * trackStep;
      ctx.fillRect(52, cy - 3.5, 22, 7);
      ctx.fillRect(926, cy - 3.5, 22, 7);
    }
  },

  drawDigitBoxes(ctx, x, y, count, boxW, boxH, gap, valueStr, borderCol, textCol, monoFont) {
    const val = String(valueStr || "").replace(/\s+/g, "").slice(0, count);
    ctx.save();
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1.1;
    for (let i = 0; i < count; i++) {
      const bx = x + i * (boxW + gap);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(bx, y, boxW, boxH);
      ctx.strokeRect(bx, y, boxW, boxH);
      if (val[i]) {
        ctx.fillStyle = textCol;
        ctx.font = `700 ${Math.min(16, Math.round(boxH * 0.6))}px ${monoFont}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(val[i], bx + boxW / 2, y + boxH / 2 + 0.5);
      }
    }
    ctx.restore();
  },

  drawFlatBarcode(ctx, x, y, w, h, seedText, color) {
    const str = String(seedText || "0001");
    let hash = 2166136261;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    ctx.fillStyle = color;
    let cx = x;
    let step = 0;
    while (cx < x + w - 2) {
      hash = Math.imul(hash ^ (hash >>> 15), 2246822507 + step);
      const isEdge = cx < x + 6 || cx > x + w - 10;
      const bw = isEdge ? 2 : ((Math.abs(hash) % 3) + 1.2);
      const gap = isEdge ? 2 : ((Math.abs(hash >> 3) % 3) + 1.6);
      if (cx + bw <= x + w) ctx.fillRect(cx, y, bw, h);
      cx += bw + gap;
      step++;
    }
  },

  async drawLogoOrInitials(ctx, engine, logoUrl, instName, x, y, size, theme, sansDisplay) {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x, y, size, size);
    if (logoUrl) {
      const bmp = await engine.loadSafeImage(logoUrl);
      if (bmp) {
        const sc = Math.min((size - 8) / bmp.width, (size - 8) / bmp.height);
        const lw = bmp.width * sc, lh = bmp.height * sc;
        ctx.drawImage(bmp, x + (size - lw) / 2, y + (size - lh) / 2, lw, lh);
        return;
      }
    }
    const initials = instName.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase() || "OM";
    ctx.fillStyle = theme.primary;
    ctx.font = `800 ${Math.round(size * 0.36)}px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(initials, x + size / 2, y + size / 2 + 1);
  },

  async drawPhotoBox(ctx, engine, student, isBlank, x, y, w, h, theme, sansBody, labelSub = "PASTE PHOTO") {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.3;
    ctx.strokeRect(x, y, w, h);

    if (!isBlank && student?.photoUrl) {
      const pBmp = await engine.loadSafeImage(student.photoUrl);
      if (pBmp) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x + 2, y + 2, w - 4, h - 4);
        ctx.clip();
        engine.drawImageCover(ctx, pBmp, x + 2, y + 2, w - 4, h - 4);
        ctx.restore();
        return;
      }
    }
    ctx.save();
    ctx.strokeStyle = theme.borderLight;
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 0.9;
    ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
    ctx.restore();
    ctx.fillStyle = theme.mutedText;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 9.5px ${sansBody}`;
    ctx.fillText("PHOTO", x + w / 2, y + h / 2 - 8);
    ctx.font = `600 8.5px ${sansBody}`;
    ctx.fillText(labelSub, x + w / 2, y + h / 2 + 7);
  },

  async drawQrModule(ctx, engine, qrPayload, wrapX, wrapY, wrapW, wrapH, qrBox, theme, monoFont, caption = "SCAN QR VERIFY") {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(wrapX, wrapY, wrapW, wrapH);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.3;
    ctx.strokeRect(wrapX, wrapY, wrapW, wrapH);

    const qrImg = await engine.generateQrImage(qrPayload, qrBox.size);
    const maxDraw = Math.min(qrBox.size, wrapW - 14, wrapH - 22);
    const drawX = wrapX + Math.round((wrapW - maxDraw) / 2);
    const drawY = wrapY + Math.max(5, Math.round((wrapH - 14 - maxDraw) / 2));
    if (qrImg) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(qrImg, drawX, drawY, maxDraw, maxDraw);
      ctx.imageSmoothingEnabled = true;
    } else {
      ctx.strokeStyle = theme.opticalBlack;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(drawX + 6, drawY + 6, maxDraw - 12, maxDraw - 12);
      ctx.fillStyle = theme.opticalBlack;
      ctx.font = `700 11px ${monoFont}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("QR", drawX + maxDraw / 2, drawY + maxDraw / 2);
    }
    ctx.fillStyle = theme.labelText;
    ctx.font = `700 7.8px ${monoFont}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(caption, wrapX + wrapW / 2, wrapY + wrapH - 6.5);
  },

  drawWrongIconsRow(ctx, startX, y, spacing, r, theme) {
    for (let k = 0; k < 4; k++) {
      const bx = startX + k * spacing;
      ctx.beginPath();
      ctx.arc(bx, y, r, 0, Math.PI * 2);
      ctx.strokeStyle = theme.bubbleStroke;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.strokeStyle = theme.opticalBlack;
      ctx.fillStyle = theme.opticalBlack;
      ctx.lineWidth = 1.4;
      if (k === 0) {
        ctx.beginPath();
        ctx.moveTo(bx - r * 0.48, y);
        ctx.lineTo(bx - r * 0.12, y + r * 0.45);
        ctx.lineTo(bx + r * 0.55, y - r * 0.45);
        ctx.stroke();
      } else if (k === 1) {
        ctx.beginPath();
        ctx.moveTo(bx - r * 0.45, y - r * 0.45);
        ctx.lineTo(bx + r * 0.45, y + r * 0.45);
        ctx.moveTo(bx + r * 0.45, y - r * 0.45);
        ctx.lineTo(bx - r * 0.45, y + r * 0.45);
        ctx.stroke();
      } else if (k === 2) {
        ctx.beginPath();
        ctx.arc(bx, y, Math.max(2.2, r * 0.34), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(bx, y, r, -Math.PI / 2, Math.PI / 2);
        ctx.closePath();
        ctx.fill();
      }
    }
  },

  drawBubbles(ctx, spec, filledAnswers, theme, maxQ, sansDisplay, monoFont, qFontSize, bubLetterSize, opts = {}) {
    const pad3 = Boolean(opts && opts.pad3);
    spec.questions.forEach(q => {
      ctx.fillStyle = theme.dataText;
      ctx.font = `700 ${qFontSize}px ${monoFont}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(pad3 ? String(q.qNum).padStart(3, "0") : String(q.qNum), q.qNumX, q.cy + 0.5);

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
          ctx.lineWidth = 1.25;
          ctx.stroke();
          ctx.fillStyle = theme.bubbleLetter;
          ctx.font = `700 ${bubLetterSize}px ${sansDisplay}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(opt.letter, opt.cx, opt.cy + 0.5);
        }
      });
    });
  },

  commonCtx(engine, tpl, opts) {
    const W = engine.SHEET_WIDTH;
    const H = engine.SHEET_HEIGHT;
    const maxQ = engine.normalizeQCount(opts.numQuestions || opts.qCount || 100);
    const spec = engine.getLayoutSpec(tpl, maxQ);
    const theme = engine.getTheme((tpl === "bseb_matric" || tpl === "board_press") ? "bw_laser" : (opts.theme || opts.omrTheme || (tpl === "bseb_official" ? "bseb_pink" : "bw_laser")));
    const student = opts.student || null;
    const isBlank = !student || Boolean(opts.isBlank);
    const instName = String(opts.title || window.EduSaaS?.tenantMeta?.name || "COACHING INSTITUTE").trim();
    const examName = String(opts.examName || "").trim();
    const batchName = String(opts.batch || student?.batch || "").trim();
    const subject = String(opts.subject || "").trim();
    const subjectCode = String(opts.subjectCode || "").trim();
    const shift = String(opts.shift || "FIRST").trim();
    const examDateRaw = opts.examDate || "";
    const examDate = examDateRaw
      ? (window.EduSaaS?.formatDMY ? window.EduSaaS.formatDMY(examDateRaw).replace(/-/g, "/") : examDateRaw)
      : (isBlank ? "" : (window.EduSaaS?.formatDMY ? window.EduSaaS.formatDMY(window.EduSaaS.today()).replace(/-/g, "/") : ""));
    const totalMarks = String(opts.totalMarks ?? maxQ);
    const examCenter = String(opts.examCenter || window.EduSaaS?.tenantMeta?.city || "").trim();
    const serialCode = String(opts.serialCode || student?._serialCode || (isBlank ? "BLANK" : "SR-001"));
    const genderLabel = String(opts.genderLabel || student?._genderLabel || student?.gender || "").trim();
    const assignedSet = String(opts.assignedSet || "").trim().toUpperCase();
    const roomSeat = String(opts.roomSeat || "").trim();
    const filledSet = String(opts.filledSet || "").trim().toUpperCase();
    const filledAnswers = opts.filledAnswers || null;
    const logoUrl = opts.logoUrl ?? (window.EduSaaS?.tenantMeta?.logoUrl || "");
    const qrTag = engine.getQrTemplateTag(tpl) || "BO";
    const qrPayload = String(opts.qrPayload || `Q|${student?.id || "BLANK"}|${serialCode}|${assignedSet}|${opts.examId || "OMR"}|${qrTag}`);
    const rollNoVal = isBlank ? "" : String(student?.admNo || student?.rollNo || "");
    const regNoVal = isBlank ? "" : String(student?.regNo || (student?._serialNum ? `2651${String(student._serialNum).padStart(4, "0")}` : ""));
    return {
      W, H, maxQ, spec, theme, student, isBlank, instName, examName, batchName, subject, subjectCode,
      shift, examDate, totalMarks, examCenter, serialCode, genderLabel, assignedSet, roomSeat,
      filledSet, filledAnswers, logoUrl, qrPayload, rollNoVal, regNoVal,
      sansDisplay: "'Plus Jakarta Sans', 'Noto Sans Devanagari', sans-serif",
      sansBody: "'DM Sans', 'Noto Sans Devanagari', sans-serif",
      monoFont: "'JetBrains Mono', monospace",
      serifFont: "Georgia, 'Times New Roman', 'Noto Sans Devanagari', serif"
    };
  },

  async render(engine, tpl, canvas, opts = {}) {
    try {
      if (document.fonts && document.fonts.ready) {
        await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 900))]);
      }
    } catch (_) {}

    const scale = Number(opts.scale || 4.0);
    canvas.width = Math.round(engine.SHEET_WIDTH * scale);
    canvas.height = Math.round(engine.SHEET_HEIGHT * scale);
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.scale(scale, scale);

    const d = this.commonCtx(engine, tpl, opts);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, d.W, d.H);
    this.drawFiducialsAndTracks(ctx, d.spec, d.theme.opticalBlack);

    if (tpl === "bseb_matric") await this.renderBsebMatric(ctx, engine, d, opts);
    else if (tpl === "board_press") await this.renderBoardPress(ctx, engine, d, opts);
    else if (tpl === "bseb_official") await this.renderBsebOfficial(ctx, engine, d, opts);
    else if (tpl === "nta_clean") await this.renderNtaClean(ctx, engine, d, opts);
    else if (tpl === "upsc_minimal") await this.renderUpscMinimal(ctx, engine, d, opts);
    else await this.renderSscDual(ctx, engine, d, opts);

    ctx.restore();
    return d.spec;
  },

  /* =========================================================================
     00. BIHAR BOARD (BSEB) CLASS 10th MATRIC EXACT REPLICA (Pure Vector B&W)
     Faithful to the official BSEB Class 10th OMR Answer Sheet layout:
     - Devanagari + English official header & ball-pen instructions
     - OMR Number rounded box + L-bracket horizontal barcode + QR + 3×8 blank box
     - Numbered fields 1–7, Field 8 (3-3-4 Booklet Serial boxes), Field 9 Centre
     - Vertical barcode w/ L-brackets & rotated serial + Passport Photo box
     - 3 Signature/Stamp boxes (Examinee, Invigilator, Double-wide Centre Stamp)
     - Left Set Code card w/ Hindi instructions, write-in box & vertical SET-A..J
     - Right 5 separate boxed columns with zero-padded 001..100 crisp bubbles
     ========================================================================= */
  async renderBsebMatric(ctx, engine, d, opts) {
    const { W, maxQ, spec, student, isBlank, subject, subjectCode, shift, examDate, serialCode, filledSet, filledAnswers, qrPayload, rollNoVal, regNoVal, sansDisplay, sansBody, monoFont } = d;
    const black = "#000000";
    const devFont = "'Noto Sans Devanagari', 'DM Sans', sans-serif";
    const yearStr = String(new Date().getFullYear());
    const omrNum = String(opts.omrNumber || (!isBlank && serialCode !== "BLANK" ? serialCode : "1234567890")).slice(0, 12);
    const boardTitle = String(opts.bsebBoardTitle || "बिहार विद्यालय परीक्षा समिति").trim();
    const examSubtitle = String(opts.bsebExamLine || `वार्षिक माध्यमिक परीक्षा, ${yearStr} (कक्षा-दसवीं)`).trim();

    // 1. Centered Official Header (y: 44..128)
    ctx.fillStyle = black;
    ctx.textBaseline = "middle";
    engine.drawFittedText(ctx, boardTitle, W / 2, 54, 700, "800", 29, 20, devFont, "center");
    engine.drawFittedText(ctx, examSubtitle, W / 2, 80, 680, "700", 14.5, 11, devFont, "center");
    engine.drawFittedText(ctx, "ओ. एम. आर. उत्तर पत्रक (OMR ANSWER SHEET)", W / 2, 97, 680, "700", 12.2, 10, devFont, "center");
    engine.drawFittedText(
      ctx,
      'परीक्षार्थी पीछे की तरफ "परीक्षार्थियों के लिए निर्देश" अवश्य पढ़ें। (Examinees must read "Instructions for Examinees" on the back side)',
      W / 2,
      113,
      780,
      "600",
      9.4,
      7.8,
      devFont,
      "center"
    );
    engine.drawFittedText(
      ctx,
      "नीले/काले बॉल पेन से लिखें तथा उचित गोले को नीले/काले बॉल पेन से पूरा भरें (Write and darken the appropriate circles with Blue/Black Ball pen)",
      W / 2,
      126,
      790,
      "600",
      9.2,
      7.6,
      devFont,
      "center"
    );

    // 2. Top Verification Row (y: 138..228)
    // 2a. Left Rounded OMR Number Box (x: 112..262, y: 142..216)
    ctx.save();
    ctx.strokeStyle = black;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(112, 142, 150, 74, 10);
    else ctx.rect(112, 142, 150, 74);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = black;
    ctx.textAlign = "center";
    ctx.font = `700 13px ${devFont}`;
    ctx.fillText("ओ.एम.आर. संख्या", 187, 160);
    ctx.font = `600 10.5px ${sansBody}`;
    ctx.fillText("(OMR Number)", 187, 177);
    engine.drawFittedText(ctx, isBlank ? "" : omrNum, 187, 198, 134, "800", 13.5, 10, monoFont, "center");
    if (isBlank) {
      ctx.font = `800 13px ${monoFont}`;
      ctx.fillText(omrNum, 187, 198);
    }

    // 2b. Center Horizontal Barcode inside L-brackets (x: 288..486, y: 142..216)
    this.drawCropBrackets(ctx, 288, 142, 198, 74, 13, black, 1.15);
    this.drawFlatBarcode(ctx, 304, 153, 166, 36, omrNum, black);
    ctx.fillStyle = black;
    ctx.textAlign = "center";
    ctx.font = `800 12.5px ${monoFont}`;
    ctx.fillText(omrNum, 387, 202);

    // 2c. Scanner QR Code cleanly nestled in open gap (x: 538..622, y: 138..222)
    const qrImg = await engine.generateQrImage(qrPayload, 320);
    const qb = spec.qrBox;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(qb.x - 2, qb.y - 2, qb.size + 4, qb.size + 4);
    if (qrImg) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(qrImg, qb.x, qb.y, qb.size, qb.size);
      ctx.imageSmoothingEnabled = true;
    } else {
      ctx.strokeStyle = black;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(qb.x, qb.y, qb.size, qb.size);
      ctx.fillStyle = black;
      ctx.font = `700 11px ${monoFont}`;
      ctx.fillText("QR", qb.x + qb.size / 2, qb.y + qb.size / 2);
    }

    // 2d. Dynamic 24-Bit BSEB Litho Security Matrix "Please do not write in this box" (3×8)
    const lm = spec.lithoMatrix || { box: { x: 696, y: 138, w: 200, h: 126 }, rows: 3, cols: 8, cells: [] };
    ctx.strokeStyle = black;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(lm.box.x, lm.box.y, lm.box.w, lm.box.h);
    ctx.beginPath();
    ctx.moveTo(lm.box.x, lm.box.y + 36);
    ctx.lineTo(lm.box.x + lm.box.w, lm.box.y + 36);
    ctx.stroke();
    ctx.fillStyle = black;
    ctx.textAlign = "center";
    ctx.font = `700 10px ${devFont}`;
    ctx.fillText("कृपया इस बॉक्स में कुछ नहीं लिखें", lm.box.x + lm.box.w / 2, lm.box.y + 13);
    ctx.font = `700 9.5px ${sansBody}`;
    ctx.fillText("(Please do not write in this box)", lm.box.x + lm.box.w / 2, lm.box.y + 27);

    const lithoData = typeof engine.computeBsebLithoCode === "function"
      ? engine.computeBsebLithoCode({
          qrPayload,
          stuId: student?.id || "",
          serialCode,
          setCode: d.assignedSet || filledSet || "",
          examId: opts.examId || "",
          isBlank
        })
      : { bits: [0,1,0,0,0,1,0,0, 0,0,0,0,1,0,0,0, 0,0,0,0,0,0,1,0], hex: "440802" };

    for (let i = 0; i < 24; i++) {
      const cell = lm.cells[i] || {
        cx: 716 + (i % 8) * 22.8,
        cy: 194 + Math.floor(i / 8) * 26,
        rad: 7.2,
        sq: 15
      };
      if (lithoData.bits[i]) {
        ctx.fillStyle = black;
        ctx.fillRect(cell.cx - cell.sq / 2, cell.cy - cell.sq / 2, cell.sq, cell.sq);
      } else {
        ctx.beginPath();
        ctx.arc(cell.cx, cell.cy, cell.rad, 0, Math.PI * 2);
        ctx.strokeStyle = black;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }

    // Crisp micro Litho ID caption in open white space directly below the security box
    ctx.fillStyle = "#222222";
    ctx.textAlign = "center";
    ctx.font = `700 7.8px ${monoFont}`;
    ctx.fillText(`LITHO ID: ${lithoData.hex}  •  SECURITY CODE`, lm.box.x + lm.box.w / 2, lm.box.y + lm.box.h + 12);

    // 3. Numbered Candidate Info Fields 1–7 (y: 238..342)
    const drawBsebField = (x, y, valX, maxValW, label, val) => {
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = black;
      ctx.font = `700 11.5px ${devFont}`;
      ctx.fillText(label, x, y);
      if (isBlank || !val) {
        ctx.save();
        ctx.strokeStyle = "#666666";
        ctx.lineWidth = 0.9;
        ctx.setLineDash([2, 2.5]);
        ctx.beginPath();
        ctx.moveTo(valX, y + 6);
        ctx.lineTo(valX + maxValW, y + 6);
        ctx.stroke();
        ctx.restore();
      } else {
        engine.drawFittedText(ctx, String(val).toUpperCase(), valX, y, maxValW, "800", 12, 9.5, sansDisplay, "left");
      }
    };

    const candName = isBlank ? "" : String(student?.name || "");
    const rollCodeCombo = isBlank ? "" : (opts.rollCode ? `${opts.rollCode}/${rollNoVal}` : rollNoVal);
    drawBsebField(92, 242, 246, 178, "1. परीक्षार्थी का नाम", candName);
    drawBsebField(92, 268, 246, 178, "2. रौल कोड/रौल नम्बर", rollCodeCombo);
    drawBsebField(92, 294, 246, 178, "3. विषय कोड", subjectCode || opts.examCode || "");
    drawBsebField(92, 320, 246, 178, "4. विषय", subject || "");

    drawBsebField(442, 242, 560, 126, "5. पंजीयन संख्या", regNoVal);
    drawBsebField(442, 268, 560, 126, "6. पाली", isBlank ? (opts.shift || "FIRST") : shift);
    drawBsebField(442, 294, 560, 126, "7. परीक्षा की तिथि", examDate ? examDate.replace(/\//g, ".") : "");

    // 4. Field 8 (3-3-4 Booklet Serial Boxes) & Field 9 (Examination Centre)
    ctx.textAlign = "left";
    ctx.fillStyle = black;
    ctx.font = `700 11.5px ${devFont}`;
    ctx.fillText("8. प्रश्न पत्र क्रमांक लिखें (Write Question Booklet Serial Number)", 92, 366);

    const drawGroupBoxes = (gx, gy, count, bw, bh) => {
      ctx.strokeStyle = black;
      ctx.lineWidth = 1.15;
      for (let i = 0; i < count; i++) {
        ctx.strokeRect(gx + i * bw, gy, bw, bh);
      }
    };
    const bw = 34, bh = 38;
    drawGroupBoxes(114, 382, 3, bw, bh);
    ctx.fillStyle = black;
    ctx.fillRect(220, 405, 8, 2);
    drawGroupBoxes(232, 382, 3, bw, bh);
    ctx.fillRect(338, 405, 8, 2);
    drawGroupBoxes(350, 382, 4, bw, bh);

    ctx.textAlign = "left";
    ctx.fillStyle = black;
    ctx.font = `700 11.5px ${devFont}`;
    ctx.fillText("9. परीक्षा केंद्र का नाम (Name of the Examination Centre)", 92, 464);
    ctx.save();
    ctx.strokeStyle = "#555555";
    ctx.lineWidth = 0.9;
    ctx.setLineDash([2, 2.5]);
    ctx.beginPath();
    ctx.moveTo(108, 492);
    ctx.lineTo(506, 492);
    ctx.stroke();
    ctx.restore();
    if (!isBlank && opts.examCenter) {
      engine.drawFittedText(ctx, String(opts.examCenter), 112, 483, 390, "700", 12, 9.5, sansBody, "left");
    }

    // 5. Tall Vertical Barcode w/ L-Brackets + Rotated Digits (x: 562..644, y: 344..498)
    this.drawCropBrackets(ctx, 560, 342, 86, 158, 12, black, 1.15);
    this.drawVerticalBarcode(ctx, 578, 358, 34, 126, `V-${omrNum}`, black);
    ctx.save();
    ctx.translate(626, 421);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = black;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 12.5px ${monoFont}`;
    ctx.fillText(omrNum, 0, 0);
    ctx.restore();

    // 6. Right Student Passport Photo Box (x: 702..890, y: 326..514)
    await this.drawPhotoBox(
      ctx,
      engine,
      student,
      isBlank,
      702,
      326,
      188,
      188,
      { border: black, opticalBlack: black, mutedText: "#555555", borderLight: "#b4b4b4", labelText: "#333333" },
      sansBody,
      "AFFIX HERE"
    );

    // 7. Three Signature & Centre Superintendent Stamp Boxes Row (y: 534..658)
    const sigBoxes = [
      { x: 92, w: 190, h1: "परीक्षार्थी का पूर्ण हस्ताक्षर", h2: "(Full Signature of the Examinee)", stampNote: false },
      { x: 294, w: 190, h1: "वीक्षक का पूर्ण हस्ताक्षर", h2: "(Invigilator's Full Signature)", stampNote: false },
      { x: 496, w: 400, h1: "केन्द्राधीक्षक की मुहर", h2: "(Facsimile stamp of the Centre Superintendent)", stampNote: true }
    ];
    sigBoxes.forEach(b => {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(b.x, 534, b.w, 124);
      ctx.strokeStyle = black;
      ctx.lineWidth = 1.25;
      ctx.strokeRect(b.x, 534, b.w, 124);
      ctx.beginPath();
      ctx.moveTo(b.x, 622);
      ctx.lineTo(b.x + b.w, 622);
      ctx.stroke();

      if (b.stampNote) {
        ctx.fillStyle = "#444444";
        ctx.textAlign = "center";
        ctx.font = `600 12.5px ${devFont}`;
        ctx.fillText("केन्द्राधीक्षक की मुहर इस बॉक्स के अन्दर ही", b.x + b.w / 2, 570);
        ctx.fillText("रहनी चाहिए, बाहर कदापि नहीं।", b.x + b.w / 2, 590);
      }

      ctx.fillStyle = black;
      ctx.textAlign = "center";
      ctx.font = `700 11px ${devFont}`;
      ctx.fillText(b.h1, b.x + b.w / 2, 634);
      ctx.font = `600 9.5px ${sansBody}`;
      ctx.fillText(b.h2, b.x + b.w / 2, 649);
    });

    // 8. Left Set Code Panel (x: 92..240, y: 678..1312)
    ctx.strokeStyle = black;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(92, 678, 148, 634);
    ctx.beginPath();
    ctx.moveTo(92, 730); ctx.lineTo(240, 730);
    ctx.moveTo(92, 916); ctx.lineTo(240, 916);
    ctx.moveTo(92, 1002); ctx.lineTo(240, 1002);
    ctx.stroke();

    ctx.fillStyle = black;
    ctx.textAlign = "center";
    ctx.font = `800 11.2px ${devFont}`;
    ctx.fillText("10. प्रश्न पत्र सेट कोड", 166, 697);
    ctx.font = `700 10px ${sansDisplay}`;
    ctx.fillText("Question Paper Set Code", 166, 715);

    const setInstrLines = [
      "जिस सेट कोड का प्रश्न पत्र",
      "आपको मिला है उस सेट कोड",
      "के गोलक को नीले / काले",
      "बॉल पेन से नीचे पूरा भरें",
      "अन्यथा आपके इस विषय के",
      "उत्तर की जाँच नहीं की जाएगी",
      "तथा आपको शून्य अंक",
      "दिया जा सकता है :-"
    ];
    ctx.font = `600 10px ${devFont}`;
    setInstrLines.forEach((line, i) => {
      ctx.fillText(line, 166, 750 + i * 20.5);
    });

    ctx.font = `700 9.6px ${devFont}`;
    ctx.fillText("सही सेट कोड को नीचे बॉक्स", 166, 932);
    ctx.fillText("में लिखें एवं गोलक को नीले/", 166, 949);
    ctx.fillText("काले बॉल पेन से पूरा भरें", 166, 966);
    ctx.strokeStyle = black;
    ctx.lineWidth = 1.25;
    ctx.strokeRect(148, 974, 36, 22);
    if (filledSet) {
      ctx.font = `900 14px ${sansDisplay}`;
      ctx.fillText(filledSet, 166, 986);
    }

    spec.setBubbles.forEach(sb => {
      ctx.fillStyle = black;
      ctx.textAlign = "left";
      ctx.font = `800 12px ${sansDisplay}`;
      ctx.fillText(`SET-${sb.letter}`, 114, sb.cy + 0.5);

      const isFilled = filledSet === sb.letter;
      ctx.beginPath();
      ctx.arc(sb.cx, sb.cy, sb.r, 0, Math.PI * 2);
      if (isFilled) {
        ctx.fillStyle = black;
        ctx.fill();
      } else {
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.strokeStyle = black;
        ctx.lineWidth = 1.15;
        ctx.stroke();
        ctx.fillStyle = black;
        ctx.textAlign = "center";
        ctx.font = `700 9.2px ${sansDisplay}`;
        ctx.fillText(sb.letter, sb.cx, sb.cy + 0.5);
      }
    });

    // 9. Right Objective Questions Header + Iconic Flanking Black Anchor Squares
    ctx.fillStyle = black;
    ctx.fillRect(256, 689, 14, 14);
    ctx.fillRect(892, 689, 14, 14);
    ctx.textAlign = "center";
    ctx.font = `800 12.8px ${devFont}`;
    ctx.fillText("वस्तुनिष्ठ प्रश्नों के उत्तर देने के लिए सही गोले को नीले / काले बॉल पेन से पूरा भरें", 581, 688);
    ctx.font = `700 10.6px ${sansDisplay}`;
    ctx.fillText("(For answering objective questions, darken the appropriate circle with Blue/Black Ball pen)", 581, 707);

    // 10. Five Crisp Individual Boxed Columns (001-020, 021-040, ..., 081-100)
    const g = spec.grid;
    for (let c = 0; c < g.cols; c++) {
      const colX = g.left + c * (g.colWidth + g.colGap);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(colX, g.bodyTop, g.colWidth, g.bodyBottom - g.bodyTop);
      ctx.strokeStyle = black;
      ctx.lineWidth = 1.25;
      ctx.strokeRect(colX, g.bodyTop, g.colWidth, g.bodyBottom - g.bodyTop);
    }

    this.drawBubbles(
      ctx,
      spec,
      filledAnswers,
      { dataText: black, opticalBlack: black, bubbleStroke: black, bubbleLetter: black },
      maxQ,
      sansDisplay,
      monoFont,
      maxQ <= 20 ? 15 : (maxQ <= 50 ? 12 : 10.8),
      maxQ <= 20 ? 11.5 : (maxQ <= 50 ? 9.6 : 8.5),
      { pad3: true }
    );
  },

  drawCropBrackets(ctx, x, y, w, h, len = 12, color = "#000000", lw = 1.4) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(x, y + len); ctx.lineTo(x, y); ctx.lineTo(x + len, y);
    // Top-right
    ctx.moveTo(x + w - len, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + len);
    // Bottom-left
    ctx.moveTo(x, y + h - len); ctx.lineTo(x, y + h); ctx.lineTo(x + len, y + h);
    // Bottom-right
    ctx.moveTo(x + w - len, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - len);
    ctx.stroke();
    ctx.restore();
  },

  drawVerticalBarcode(ctx, x, y, w, h, seedText, color = "#000000") {
    const str = String(seedText || "26510002");
    let hash = 2166136261;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    ctx.fillStyle = color;
    let cy = y;
    let step = 0;
    while (cy < y + h - 2) {
      hash = Math.imul(hash ^ (hash >>> 15), 2246822507 + step);
      const isEdge = cy < y + 7 || cy > y + h - 10;
      const bh = isEdge ? 2.2 : ((Math.abs(hash) % 3) + 1.15);
      const gap = isEdge ? 2.0 : ((Math.abs(hash >> 3) % 3) + 1.35);
      if (cy + bh <= y + h) ctx.fillRect(x, cy, w, bh);
      cy += bh + gap;
      step++;
    }
  },

  /* =========================================================================
     0. BOARD PRESS PURE B&W REPLICA (Exact High-Contrast Offset Print Aesthetic)
     - Centered bold heading, L-bracket crop-marked barcodes (H + 2×V)
     - Passport photo box + crisp QR code right underneath
     - Numbered candidate fields 1–7 + bold instruction + heavy MARKS box
     - Solid black header bar, left single vertical SET-A..SET-J column,
       #E6E6E6 column headers, hairline jet-black bubbles & vertical dividers
     ========================================================================= */
  async renderBoardPress(ctx, engine, d, opts) {
    const { W, maxQ, spec, student, isBlank, instName, examName, subject, subjectCode, shift, examDate, totalMarks, serialCode, filledSet, filledAnswers, qrPayload, rollNoVal, regNoVal, sansDisplay, sansBody, monoFont } = d;
    const black = "#000000";
    const heading = String(opts.pressTitle || examName || instName || "ACADEMIC EVALUATION TEST").trim().toUpperCase();

    // 1. Crisp bold centered title (y: 44..94)
    ctx.fillStyle = black;
    ctx.textBaseline = "middle";
    engine.drawFittedText(ctx, heading, W / 2, 68, 760, "900", 33, 20, sansDisplay, "center");

    // 2. Center horizontal barcode inside L-bracket crop marks
    this.drawCropBrackets(ctx, 396, 114, 206, 86, 16, black, 1.3);
    this.drawFlatBarcode(ctx, 434, 141, 130, 32, `${serialCode}-${subjectCode || "OMR"}`, black);

    // 3. Right passport photo box flanked by two vertical barcodes with L-brackets
    this.drawCropBrackets(ctx, 672, 112, 52, 144, 13, black, 1.3);
    this.drawVerticalBarcode(ctx, 682, 126, 32, 116, `L-${rollNoVal || serialCode}`, black);

    await this.drawPhotoBox(
      ctx,
      engine,
      student,
      isBlank,
      740,
      118,
      96,
      132,
      { border: black, opticalBlack: black, mutedText: "#666666", borderLight: "#b4b4b4", labelText: "#333333" },
      sansBody,
      "AFFIX HERE"
    );

    this.drawCropBrackets(ctx, 852, 112, 52, 144, 13, black, 1.3);
    this.drawVerticalBarcode(ctx, 862, 126, 32, 116, `R-${regNoVal || serialCode}`, black);

    // 4. Crisp high-contrast QR Code centered directly below the photo box
    const qrImg = await engine.generateQrImage(qrPayload, 320);
    const qb = spec.qrBox;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(qb.x - 4, qb.y - 4, qb.size + 8, qb.size + 8);
    if (qrImg) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(qrImg, qb.x, qb.y, qb.size, qb.size);
      ctx.imageSmoothingEnabled = true;
    } else {
      ctx.strokeStyle = black;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(qb.x + 2, qb.y + 2, qb.size - 4, qb.size - 4);
      ctx.fillStyle = black;
      ctx.font = `800 12px ${monoFont}`;
      ctx.textAlign = "center";
      ctx.fillText("QR", qb.x + qb.size / 2, qb.y + qb.size / 2);
    }

    // 5. Left & Middle Numbered Candidate Info Fields (1–7, crisp pure black)
    const drawPressField = (x, y, maxW, label, val) => {
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = black;
      ctx.font = `800 14px ${sansDisplay}`;
      const lw = ctx.measureText(label).width;
      ctx.fillText(label, x, y);
      const vx = x + lw + 6;
      const vw = Math.max(40, maxW - lw - 6);
      if (isBlank || !val) {
        ctx.save();
        ctx.strokeStyle = "#555555";
        ctx.lineWidth = 1.0;
        ctx.setLineDash([2, 2.5]);
        ctx.beginPath();
        ctx.moveTo(vx, y + 6);
        ctx.lineTo(x + maxW, y + 6);
        ctx.stroke();
        ctx.restore();
      } else {
        engine.drawFittedText(ctx, String(val), vx, y, vw, "700", 14, 10.5, sansBody, "left");
      }
    };

    const candName = isBlank ? "" : String(student?.name || "");
    drawPressField(108, 224, 266, "1. Candidate's Name :-", candName);
    drawPressField(108, 262, 266, "2. Roll No. :-", rollNoVal);
    drawPressField(108, 300, 266, "3. Subject Code :-", subjectCode || (opts.examCode || ""));

    drawPressField(390, 224, 268, "5. Registration No. :-", regNoVal);
    drawPressField(390, 262, 268, "6. Shift :-", isBlank ? (opts.shift || "FIRST") : shift);
    drawPressField(390, 300, 268, "7. Exam Date :-", examDate);

    drawPressField(108, 340, 550, "4. Subject :-", subject || "General Assessment");

    // 6. Instruction text + heavy-bordered MARKS box (y: 406..478)
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = black;
    ctx.font = `800 14.5px ${sansDisplay}`;
    ctx.fillText("Instruction: Candidate must darken Question Paper Set Code", 306, 429);
    ctx.fillText("below (Sr. 10), otherwise result may be invalid.", 306, 452);

    const mx = 758, my = 406, mw = 148, mh = 72;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = black;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(mx, my, mw, mh);
    ctx.beginPath();
    ctx.moveTo(mx, my + 34);
    ctx.lineTo(mx + mw, my + 34);
    ctx.stroke();
    ctx.fillStyle = black;
    ctx.textAlign = "center";
    ctx.font = `800 15.5px ${sansDisplay}`;
    ctx.fillText("MARKS", mx + mw / 2, my + 18);
    ctx.font = `900 20px ${monoFont}`;
    ctx.fillText(String(totalMarks || maxQ), mx + mw / 2, my + 54);

    // 7. Left vertical rotated margin line (outside main grid, between timing track & grid border)
    ctx.save();
    ctx.translate(92, 904);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = black;
    ctx.font = `800 15.5px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const sideText = String(opts.sideCredit || `EXAMINATION OMR SHEET  •  ${instName.toUpperCase()}`).trim();
    engine.drawFittedText(ctx, sideText, 0, 0, 680, "800", 15, 11, sansDisplay, "center");
    ctx.restore();

    // 8. Main Heavy Jet-Black Bordered Answer Grid Container (x: 108..906, y: 492..1308)
    const boxL = 108, boxT = 492, boxR = 906, boxB = 1308;
    const setDivX = 236;
    const g = spec.grid;

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(boxL, boxT, boxR - boxL, boxB - boxT);

    // Solid black top header bar (y: 492..534)
    ctx.fillStyle = black;
    ctx.fillRect(boxL, boxT, boxR - boxL, 42);
    ctx.fillStyle = "#FFFFFF";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.font = `800 15px ${sansDisplay}`;
    ctx.fillText("10. Set Code", boxL + 12, boxT + 21);
    ctx.textAlign = "center";
    ctx.font = `800 16px ${sansDisplay}`;
    ctx.fillText("Objective Question Answers  (For answering objective questions)", (setDivX + boxR) / 2, boxT + 21);

    // Grey #E6E6E6 sub-header strip across answer columns (y: 534..564)
    ctx.fillStyle = "#E6E6E6";
    ctx.fillRect(setDivX, 534, boxR - setDivX, g.bodyTop - 534);

    // Vertical separator between Set column and Question columns
    ctx.strokeStyle = black;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(setDivX, boxT);
    ctx.lineTo(setDivX, boxB);
    ctx.stroke();

    // Horizontal line below grey sub-header strip
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(setDivX, g.bodyTop);
    ctx.lineTo(boxR, g.bodyTop);
    ctx.stroke();

    // Draw column headers (No.  A B C D) and crisp vertical dividers
    const optLetters = ["A", "B", "C", "D"];
    for (let c = 0; c < g.cols; c++) {
      const colX = g.left + c * g.colWidth;
      if (c > 0) {
        ctx.strokeStyle = black;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(colX, 534);
        ctx.lineTo(colX, boxB);
        ctx.stroke();
      }
      ctx.fillStyle = black;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `800 12.5px ${sansDisplay}`;
      ctx.fillText("No.", colX + g.qNumOff, 549);
      for (let o = 0; o < 4; o++) {
        ctx.fillText(optLetters[o], colX + g.bubStartOff + o * g.optSpacing, 549);
      }
    }

    // Left vertical SET-A .. SET-J bubbles
    spec.setBubbles.forEach(sb => {
      ctx.fillStyle = black;
      ctx.font = `800 14.5px ${sansDisplay}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(`SET-${sb.letter}`, boxL + 16, sb.cy + 0.5);

      const isFilled = filledSet === sb.letter;
      ctx.beginPath();
      ctx.arc(sb.cx, sb.cy, sb.r, 0, Math.PI * 2);
      if (isFilled) {
        ctx.fillStyle = black;
        ctx.fill();
      } else {
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.strokeStyle = black;
        ctx.lineWidth = 1.35;
        ctx.stroke();
        ctx.fillStyle = black;
        ctx.font = `700 12px ${sansDisplay}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(sb.letter, sb.cx, sb.cy + 0.5);
      }
    });

    // Crisp Question Numbers & Jet-Black Circular Bubbles
    this.drawBubbles(
      ctx,
      spec,
      filledAnswers,
      { dataText: black, opticalBlack: black, bubbleStroke: black, bubbleLetter: black },
      maxQ,
      sansDisplay,
      monoFont,
      maxQ <= 20 ? 16.5 : (maxQ <= 50 ? 13.5 : 12.5),
      maxQ <= 20 ? 12.5 : (maxQ <= 50 ? 11.0 : 9.8)
    );

    // Outer heavy jet-black frame drawn last so corners stay razor-sharp
    ctx.strokeStyle = black;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(boxL, boxT, boxR - boxL, boxB - boxT);
  },

  /* =========================================================================
     1. BIHAR SCHOOL EXAMINATION BOARD (BSEB) AUTHENTIC FLAT REPLICA
     ========================================================================= */
  async renderBsebOfficial(ctx, engine, d, opts) {
    const { W, maxQ, spec, theme, student, isBlank, instName, examName, batchName, subject, subjectCode, shift, examDate, totalMarks, examCenter, serialCode, assignedSet, roomSeat, filledSet, filledAnswers, logoUrl, qrPayload, rollNoVal, regNoVal, sansDisplay, sansBody, monoFont, serifFont } = d;
    const examSubtitle = String(opts.examSubtitle || "BIHAR BOARD PATTERN  •  OMR ANSWER SHEET").trim();
    const innerL = 90, innerR = 910, innerW = 820;

    // Classic flat double-ruled board outer border (zero rounding, zero shadow)
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(innerL, 46, innerW, 1280);
    ctx.lineWidth = 0.7;
    ctx.strokeRect(innerL + 3, 49, innerW - 6, 1274);

    // Top Header Band (y: 52..128)
    ctx.fillStyle = theme.subHeaderFill;
    ctx.fillRect(innerL + 4, 52, innerW - 8, 76);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(innerL + 4, 128);
    ctx.lineTo(innerR - 4, 128);
    ctx.stroke();

    await this.drawLogoOrInitials(ctx, engine, logoUrl, instName, 102, 58, 62, theme, sansDisplay);

    ctx.textBaseline = "middle";
    ctx.fillStyle = theme.labelText;
    engine.drawFittedText(ctx, "BIHAR SCHOOL EXAMINATION PATTERN", 456, 65, 540, "700", 9.5, 8, sansDisplay, "center");
    ctx.fillStyle = theme.headerText;
    engine.drawFittedText(ctx, instName.toUpperCase(), 456, 86, 540, "800", 23, 14, serifFont, "center");
    ctx.fillStyle = theme.primary;
    engine.drawFittedText(ctx, examSubtitle, 456, 107, 540, "700", 10.5, 8.5, sansBody, "center");
    const subMeta = [examName, batchName ? `Batch: ${batchName}` : "", `${maxQ} Objective Qs`].filter(Boolean).join("  |  ");
    ctx.fillStyle = theme.labelText;
    engine.drawFittedText(ctx, subMeta, 456, 120, 540, "600", 9.5, 8, sansBody, "center");

    // Right Serial Barcode Stub (x: 742..900, y: 57..123)
    const bcX = 742, bcY = 57, bcW = 158, bcH = 66;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(bcX, bcY, bcW, bcH);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(bcX, bcY, bcW, bcH);
    ctx.fillStyle = theme.headerFill;
    ctx.fillRect(bcX, bcY, bcW, 15);
    ctx.fillStyle = theme.headerText;
    ctx.font = `700 8.2px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.fillText("OMR SHEET SERIAL NO.", bcX + bcW / 2, bcY + 8);
    this.drawFlatBarcode(ctx, bcX + 12, bcY + 19, bcW - 24, 24, serialCode, theme.opticalBlack);
    ctx.fillStyle = theme.opticalBlack;
    engine.drawFittedText(ctx, serialCode, bcX + bcW / 2, bcY + 55, bcW - 12, "800", 13.5, 10, monoFont, "center");

    // Authentic Numbered BSEB Fields 1–8 (y: 134..294)
    const tblX = 96, tblY = 134, tblW = 562, tblH = 160;
    const rh = tblH / 5; // 32
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(tblX, tblY, tblW, tblH);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.3;
    ctx.strokeRect(tblX, tblY, tblW, tblH);

    const drawRowLine = (y) => {
      ctx.strokeStyle = theme.borderLight;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(tblX, y);
      ctx.lineTo(tblX + tblW, y);
      ctx.stroke();
    };
    const drawInlineCell = (x, y, w, h, label, value, writableBlank) => {
      ctx.fillStyle = theme.labelText;
      ctx.font = `700 9.5px ${sansBody}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const lw = Math.min(w * 0.56, ctx.measureText(label).width + 4);
      ctx.fillText(label, x + 7, y + h / 2, lw);
      const vx = x + lw + 8;
      if (writableBlank || !value) {
        ctx.save();
        ctx.strokeStyle = theme.borderLight;
        ctx.setLineDash([2, 2.5]);
        ctx.beginPath();
        ctx.moveTo(vx, y + h - 7);
        ctx.lineTo(x + w - 8, y + h - 7);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = theme.dataText;
        engine.drawFittedText(ctx, value, vx, y + h / 2, Math.max(30, x + w - vx - 7), "700", 12, 9, sansDisplay, "left");
      }
    };

    // Row 1: Candidate Name
    drawInlineCell(tblX, tblY, tblW, rh, "1. Name of Candidate:", isBlank ? "" : String(student?.name || "").toUpperCase(), isBlank);
    drawRowLine(tblY + rh);

    // Row 2: 2. Roll Code (5 digit boxes) | 3. Roll Number (6 digit boxes)
    const r2Y = tblY + rh;
    ctx.strokeStyle = theme.borderLight;
    ctx.beginPath(); ctx.moveTo(tblX + 266, r2Y); ctx.lineTo(tblX + 266, r2Y + rh); ctx.stroke();
    ctx.fillStyle = theme.labelText;
    ctx.font = `700 9.2px ${sansBody}`;
    ctx.textAlign = "left";
    ctx.fillText("2. Roll Code:", tblX + 7, r2Y + rh / 2);
    this.drawDigitBoxes(ctx, tblX + 132, r2Y + 5, 5, 22, 22, 3, isBlank ? "" : (opts.rollCode || ""), theme.border, theme.dataText, monoFont);

    ctx.fillStyle = theme.labelText;
    ctx.fillText("3. Roll No.:", tblX + 273, r2Y + rh / 2);
    this.drawDigitBoxes(ctx, tblX + 394, r2Y + 5, 6, 23, 22, 3, String(rollNoVal || "").replace(/[^0-9A-Za-z]/g, "").slice(-6), theme.border, theme.dataText, monoFont);
    drawRowLine(tblY + rh * 2);

    // Row 3: 4. Subject Code (3 boxes) | 5. Registration No
    const r3Y = tblY + rh * 2;
    ctx.strokeStyle = theme.borderLight;
    ctx.beginPath(); ctx.moveTo(tblX + 266, r3Y); ctx.lineTo(tblX + 266, r3Y + rh); ctx.stroke();
    ctx.fillStyle = theme.labelText;
    ctx.fillText("4. Subject Code:", tblX + 7, r3Y + rh / 2);
    this.drawDigitBoxes(ctx, tblX + 168, r3Y + 5, 3, 24, 22, 4, String(subjectCode || "").replace(/[^0-9]/g, "").slice(0, 3), theme.border, theme.dataText, monoFont);
    drawInlineCell(tblX + 266, r3Y, tblW - 266, rh, "5. Reg. No.:", regNoVal, isBlank);
    drawRowLine(tblY + rh * 3);

    // Row 4: 6. Subject | 7. Shift
    const r4Y = tblY + rh * 3;
    ctx.strokeStyle = theme.borderLight;
    ctx.beginPath(); ctx.moveTo(tblX + 320, r4Y); ctx.lineTo(tblX + 320, r4Y + rh); ctx.stroke();
    drawInlineCell(tblX, r4Y, 320, rh, "6. Subject:", subject.toUpperCase(), !subject);
    drawInlineCell(tblX + 320, r4Y, tblW - 320, rh, "7. Shift:", shift.toUpperCase(), false);
    drawRowLine(tblY + rh * 4);

    // Row 5: 8. Exam Date | Centre
    const r5Y = tblY + rh * 4;
    ctx.strokeStyle = theme.borderLight;
    ctx.beginPath(); ctx.moveTo(tblX + 266, r5Y); ctx.lineTo(tblX + 266, r5Y + rh); ctx.stroke();
    drawInlineCell(tblX, r5Y, 266, rh, "8. Exam Date:", examDate, !examDate);
    drawInlineCell(tblX + 266, r5Y, tblW - 266, rh, "Centre / Seat:", [examCenter, roomSeat].filter(Boolean).join(" • "), !examCenter && !roomSeat);

    // Right Photo + QR + Marks Bar (x: 666..904)
    await this.drawPhotoBox(ctx, engine, student, isBlank, 666, 134, 100, 124, theme, sansBody, "PASTE PHOTO");
    await this.drawQrModule(ctx, engine, qrPayload, 774, 134, 130, 124, spec.qrBox, theme, monoFont, "SCAN QR VERIFY");
    ctx.fillStyle = theme.headerFill;
    ctx.fillRect(666, 264, 238, 30);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(666, 264, 238, 30);
    ctx.fillStyle = theme.headerText;
    ctx.font = `700 10.5px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`TOTAL MARKS: ${totalMarks}  |  Qs: ${maxQ}`, 666 + 119, 279);

    // Middle 3-Panel BSEB Strip (y: 300..446)
    const mY = 300, mH = 146;

    // 9. Booklet Serial (10 boxes) + Centre Line (x: 96..358, w: 262)
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(96, mY, 262, mH);
    ctx.fillStyle = theme.subHeaderFill;
    ctx.fillRect(96, mY, 262, 22);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(96, mY, 262, mH);
    ctx.beginPath(); ctx.moveTo(96, mY + 22); ctx.lineTo(358, mY + 22); ctx.stroke();
    ctx.fillStyle = theme.headerText;
    ctx.font = `700 9px ${sansDisplay}`;
    ctx.textAlign = "left";
    ctx.fillText("9. Booklet Serial No.", 103, mY + 11);
    this.drawDigitBoxes(ctx, 105, mY + 34, 10, 22, 28, 2.6, isBlank ? "" : (opts.bookletSerial || ""), theme.border, theme.dataText, monoFont);

    ctx.fillStyle = theme.subHeaderFill;
    ctx.fillRect(96, mY + 76, 262, 20);
    ctx.strokeStyle = theme.borderLight;
    ctx.beginPath();
    ctx.moveTo(96, mY + 76); ctx.lineTo(358, mY + 76);
    ctx.moveTo(96, mY + 96); ctx.lineTo(358, mY + 96);
    ctx.stroke();
    ctx.fillStyle = theme.headerText;
    ctx.font = `700 8.8px ${sansDisplay}`;
    ctx.textAlign = "left";
    ctx.fillText("Name of Exam Centre", 103, mY + 86);
    if (!isBlank && examCenter) {
      ctx.fillStyle = theme.dataText;
      engine.drawFittedText(ctx, examCenter, 104, mY + 121, 246, "600", 11.5, 9, sansBody, "left");
    } else {
      ctx.save();
      ctx.strokeStyle = theme.borderLight;
      ctx.setLineDash([2, 2.5]);
      ctx.beginPath(); ctx.moveTo(106, mY + 128); ctx.lineTo(348, mY + 128); ctx.stroke();
      ctx.restore();
    }

    // 10. Official BSEB Set Code A–J (2 rows × 5 columns — x: 364..660, w: 296)
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(364, mY, 296, mH);
    ctx.fillStyle = theme.headerFill;
    ctx.fillRect(364, mY, 296, 22);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(364, mY, 296, mH);
    ctx.beginPath(); ctx.moveTo(364, mY + 22); ctx.lineTo(660, mY + 22); ctx.stroke();
    ctx.fillStyle = theme.headerText;
    ctx.font = `700 9px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.fillText("10. Question Paper Set Code (A–J)", 512, mY + 11);

    // Sub-row: Write-in Set Box
    ctx.fillStyle = theme.labelText;
    ctx.font = `700 8.8px ${sansBody}`;
    ctx.textAlign = "right";
    ctx.fillText("Write Set:", 492, mY + 34);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(498, mY + 25, 32, 17);
    if (filledSet || (!isBlank && assignedSet)) {
      ctx.fillStyle = theme.opticalBlack;
      ctx.font = `800 12px ${monoFont}`;
      ctx.textAlign = "center";
      ctx.fillText(filledSet || assignedSet, 514, mY + 34);
    }
    ctx.fillStyle = theme.mutedText;
    ctx.font = `600 8px ${sansBody}`;
    ctx.textAlign = "left";
    ctx.fillText("(Darken 1 Circle)", 538, mY + 34);

    spec.setBubbles.forEach(sb => {
      ctx.fillStyle = theme.labelText;
      ctx.font = `700 8.2px ${monoFont}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`SET-${sb.letter}`, sb.cx, sb.cy - 16.5);

      ctx.beginPath();
      ctx.arc(sb.cx, sb.cy, sb.r, 0, Math.PI * 2);
      if (filledSet === sb.letter) {
        ctx.fillStyle = theme.opticalBlack;
        ctx.fill();
      } else {
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.strokeStyle = theme.bubbleStroke;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = theme.bubbleLetter;
        ctx.font = `700 10.5px ${sansDisplay}`;
        ctx.fillText(sb.letter, sb.cx, sb.cy + 0.5);
      }
    });

    // Right: Flat Marking Method Box (x: 666..904, w: 238)
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(666, mY, 238, mH);
    ctx.fillStyle = theme.subHeaderFill;
    ctx.fillRect(666, mY, 238, 22);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(666, mY, 238, mH);
    ctx.beginPath(); ctx.moveTo(666, mY + 22); ctx.lineTo(904, mY + 22); ctx.stroke();
    ctx.fillStyle = theme.headerText;
    ctx.font = `700 9px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.fillText("Marking Method", 785, mY + 11);

    ctx.fillStyle = "#15803d";
    ctx.font = `700 9.5px ${sansDisplay}`;
    ctx.textAlign = "left";
    ctx.fillText("CORRECT:", 676, mY + 48);
    for (let k = 0; k < 4; k++) {
      const bx = 788 + k * 28;
      ctx.beginPath();
      ctx.arc(bx, mY + 48, 8.2, 0, Math.PI * 2);
      if (k === 1) { ctx.fillStyle = theme.opticalBlack; ctx.fill(); }
      else { ctx.strokeStyle = theme.bubbleStroke; ctx.lineWidth = 1.2; ctx.stroke(); }
    }
    ctx.fillStyle = "#b91c1c";
    ctx.font = `700 9.5px ${sansDisplay}`;
    ctx.fillText("WRONG:", 676, mY + 82);
    this.drawWrongIconsRow(ctx, 788, mY + 82, 28, 8.2, theme);

    ctx.fillStyle = theme.labelText;
    ctx.font = `600 8.5px ${sansBody}`;
    ctx.textAlign = "center";
    ctx.fillText("Darken the complete circle properly.", 785, mY + 114);
    ctx.fillText("Use Blue/Black Ball Pen only • No Whitener", 785, mY + 130);

    // Flat Instruction Strip (y: 452..474)
    ctx.fillStyle = theme.subHeaderFill;
    ctx.fillRect(96, 452, 808, 22);
    ctx.strokeStyle = theme.borderLight;
    ctx.lineWidth = 1;
    ctx.strokeRect(96, 452, 808, 22);
    ctx.fillStyle = theme.headerText;
    ctx.font = `700 8.6px ${sansBody}`;
    ctx.textAlign = "center";
    ctx.fillText(`INSTRUCTIONS: For Q.1 to Q.${maxQ}, darken only ONE circle completely. Do not fold, staple, pin, or use whitener on this OMR sheet.`, 500, 463);

    // Full-Width BSEB Objective Answer Grid (x: 94..906, y: 480..1246)
    const g = spec.grid;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(g.left, 480, g.width, g.bodyBottom - 480);
    ctx.fillStyle = theme.headerFill;
    ctx.fillRect(g.left, 480, g.width, 26);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(g.left, 480, g.width, g.bodyBottom - 480);
    ctx.beginPath(); ctx.moveTo(g.left, 506); ctx.lineTo(g.right, 506); ctx.stroke();
    ctx.fillStyle = theme.headerText;
    ctx.font = `800 11.5px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.fillText(`ANSWERS TO OBJECTIVE QUESTIONS (Q.1 – Q.${maxQ})`, g.left + g.width / 2, 493.5);

    const optLetters = ["A", "B", "C", "D"];
    for (let c = 0; c < g.cols; c++) {
      const colStartX = g.left + c * g.colWidth;
      const colStartQ = c * g.rowsPerCol + 1;
      if (colStartQ > maxQ) break;

      ctx.fillStyle = theme.subHeaderFill;
      ctx.fillRect(colStartX + (c > 0 ? 1 : 0), 506, g.colWidth - (c > 0 ? 1 : 0), 28);
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(colStartX, g.bodyTop); ctx.lineTo(colStartX + g.colWidth, g.bodyTop); ctx.stroke();

      const rowsInCol = Math.min(g.rowsPerCol, maxQ - colStartQ + 1);
      for (let r = 0; r < rowsInCol; r++) {
        const ry = g.bodyTop + r * g.rowH;
        if (Math.floor(r / 5) % 2 === 1) {
          ctx.fillStyle = theme.bandTint;
          ctx.fillRect(colStartX + 1, ry, g.colWidth - 2, g.rowH);
        }
        if (r > 0 && r % 5 === 0) {
          ctx.strokeStyle = theme.borderLight;
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(colStartX + 3, ry); ctx.lineTo(colStartX + g.colWidth - 3, ry); ctx.stroke();
        }
      }
      if (c > 0) {
        ctx.strokeStyle = theme.border;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(colStartX, 506); ctx.lineTo(colStartX, g.bodyBottom); ctx.stroke();
      }
      ctx.fillStyle = theme.headerText;
      ctx.font = `700 11px ${sansDisplay}`;
      ctx.textAlign = "center";
      ctx.fillText("Q.", colStartX + g.qNumOff, 520.5);
      for (let o = 0; o < 4; o++) ctx.fillText(optLetters[o], colStartX + g.bubStartOff + o * g.optSpacing, 520.5);
    }

    this.drawBubbles(ctx, spec, filledAnswers, theme, maxQ, sansDisplay, monoFont, maxQ <= 20 ? 16 : (maxQ <= 50 ? 14 : 12.5), maxQ <= 20 ? 12.5 : (maxQ <= 50 ? 11 : 10));

    // Bottom Official Marks + 3-Signature Bar (y: 1254..1320)
    const fY = 1254, fH = 66;
    const cols = [
      { w: 196, hi: `MARKS OBTAINED ( / ${totalMarks})` },
      { w: 205, hi: "CANDIDATE SIGNATURE" },
      { w: 205, hi: "INVIGILATOR SIGNATURE" },
      { w: 206, hi: "EXAMINER SIGNATURE" }
    ];
    let fx = g.left;
    cols.forEach((col, i) => {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(fx, fY, col.w, fH);
      ctx.fillStyle = theme.subHeaderFill;
      ctx.fillRect(fx, fY + fH - 20, col.w, 20);
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(fx, fY, col.w, fH);
      ctx.strokeStyle = theme.borderLight;
      ctx.beginPath(); ctx.moveTo(fx, fY + fH - 20); ctx.lineTo(fx + col.w, fY + fH - 20); ctx.stroke();
      ctx.fillStyle = theme.headerText;
      ctx.font = `700 8.5px ${sansDisplay}`;
      ctx.textAlign = "center";
      ctx.fillText(col.hi, fx + col.w / 2, fY + fH - 9.5);
      if (i === 0) {
        ctx.fillStyle = theme.dataText;
        ctx.font = `700 18px ${monoFont}`;
        ctx.fillText(`_____ / ${totalMarks}`, fx + col.w / 2, fY + 25);
      }
      fx += col.w;
    });

    const footerCredit = String(opts.footerCredit || `${instName.toUpperCase()}  •  BIHAR BOARD PATTERN OMR SHEET  •  DO NOT FOLD OR USE WHITENER`).trim();
    ctx.fillStyle = theme.mutedText;
    engine.drawFittedText(ctx, footerCredit, W / 2, 1354, 780, "700", 9.5, 8, sansDisplay, "center");
  },

  /* =========================================================================
     2. NTA / JEE / NEET CLEAN MINIMAL FLAT SHEET
     ========================================================================= */
  async renderNtaClean(ctx, engine, d, opts) {
    const { W, maxQ, spec, theme, student, isBlank, instName, examName, batchName, subject, subjectCode, shift, examDate, totalMarks, roomSeat, assignedSet, filledSet, filledAnswers, logoUrl, qrPayload, rollNoVal, sansDisplay, sansBody, monoFont } = d;
    const examSubtitle = String(opts.examSubtitle || "OPTICAL RESPONSE SHEET  •  TEST BOOKLET ANSWER SHEET").trim();
    const innerL = 90, innerR = 910, innerW = 820;

    // Minimal flat top & bottom rules (NO heavy outer frame — classic NTA airy sheet!)
    ctx.fillStyle = theme.opticalBlack;
    ctx.fillRect(innerL, 46, innerW, 2.5);
    ctx.fillRect(innerL, 126, innerW, 1.5);

    await this.drawLogoOrInitials(ctx, engine, logoUrl, instName, innerL, 56, 60, theme, sansDisplay);

    ctx.textBaseline = "middle";
    ctx.fillStyle = theme.dataText;
    engine.drawFittedText(ctx, instName.toUpperCase(), 456, 72, 540, "800", 23, 14, sansDisplay, "center");
    ctx.fillStyle = theme.primary;
    engine.drawFittedText(ctx, examSubtitle, 456, 95, 540, "700", 11, 8.5, sansBody, "center");
    ctx.fillStyle = theme.mutedText;
    const ntaSub = [examName || "ALL INDIA TEST PATTERN", batchName, `${maxQ} Qs • ${totalMarks} Marks`].filter(Boolean).join("   •   ");
    engine.drawFittedText(ctx, ntaSub, 456, 114, 540, "600", 9.5, 8, sansBody, "center");

    // Top-Right Flat Square Test Booklet Code Box
    ctx.strokeStyle = theme.opticalBlack;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(innerR - 110, 54, 110, 64);
    ctx.fillStyle = theme.subHeaderFill;
    ctx.fillRect(innerR - 109, 55, 108, 17);
    ctx.fillStyle = theme.headerText;
    ctx.font = `700 8px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.fillText("BOOKLET CODE", innerR - 55, 63.5);
    ctx.fillStyle = theme.opticalBlack;
    ctx.font = `800 32px ${monoFont}`;
    ctx.fillText(filledSet || (!isBlank && assignedSet ? assignedSet : ""), innerR - 55, 96);

    // Open 2-Column Identity + Photo + QR (y: 138..272)
    // Left Digit Boxes (Roll No & Booklet No)
    ctx.fillStyle = theme.labelText;
    ctx.font = `700 8.5px ${sansDisplay}`;
    ctx.textAlign = "left";
    ctx.fillText("ROLL NUMBER", innerL, 145);
    this.drawDigitBoxes(ctx, innerL, 155, 8, 30, 28, 3, String(rollNoVal || "").replace(/[^0-9A-Za-z]/g, "").slice(-8), theme.border, theme.dataText, monoFont);

    ctx.fillStyle = theme.labelText;
    ctx.fillText("TEST BOOKLET NO.", innerL + 290, 145);
    this.drawDigitBoxes(ctx, innerL + 290, 155, 8, 30, 28, 3, isBlank ? "" : String(opts.bookletSerial || "").slice(-8), theme.border, theme.dataText, monoFont);

    // Clean flat bottom-ruled fields
    const drawRuledLine = (x, y, w, label, val) => {
      ctx.fillStyle = theme.mutedText;
      ctx.font = `700 8px ${sansDisplay}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(label, x, y);
      ctx.strokeStyle = theme.borderLight;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y + 29); ctx.lineTo(x + w, y + 29); ctx.stroke();
      if (val) {
        ctx.fillStyle = theme.dataText;
        ctx.textBaseline = "middle";
        engine.drawFittedText(ctx, val, x, y + 20, w - 6, "700", 12.5, 9, sansDisplay, "left");
      }
    };
    drawRuledLine(innerL, 194, 340, "CANDIDATE'S NAME (IN CAPITAL LETTERS)", isBlank ? "" : String(student?.name || "").toUpperCase());
    drawRuledLine(innerL + 356, 194, 210, "BATCH / COURSE", batchName);
    drawRuledLine(innerL, 232, 235, "SUBJECT & CODE", [subject.toUpperCase(), subjectCode].filter(Boolean).join(" • "));
    drawRuledLine(innerL + 251, 232, 170, "EXAM DATE", examDate);
    drawRuledLine(innerL + 437, 232, 129, "SHIFT / SEAT", [shift, roomSeat].filter(Boolean).join(" • "));

    // Right Photo & High-Res QR (y: 138..272)
    await this.drawPhotoBox(ctx, engine, student, isBlank, 676, 138, 100, 128, theme, sansBody, "PASTE PHOTO");
    await this.drawQrModule(ctx, engine, qrPayload, 786, 138, 124, 128, spec.qrBox, theme, monoFont, "QR VERIFY");

    // Flat Open Horizontal Set Code Bar (y: 282..340)
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(innerL, 282, innerW, 58);
    ctx.fillStyle = theme.subHeaderFill;
    ctx.fillRect(innerL + 1, 283, 174, 56);
    ctx.beginPath(); ctx.moveTo(innerL + 175, 282); ctx.lineTo(innerL + 175, 340); ctx.stroke();
    ctx.fillStyle = theme.headerText;
    ctx.font = `700 10.5px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("TEST BOOKLET CODE", innerL + 87, 303);
    ctx.fillStyle = theme.mutedText;
    ctx.font = `600 8.5px ${sansBody}`;
    ctx.fillText("Darken ONLY 1 Circle (A–J)", innerL + 87, 321);

    spec.setBubbles.forEach(sb => {
      ctx.fillStyle = theme.headerText;
      ctx.font = `700 9.5px ${monoFont}`;
      ctx.textAlign = "center";
      ctx.fillText(sb.letter, sb.cx, 296);

      ctx.beginPath();
      ctx.arc(sb.cx, sb.cy, sb.r, 0, Math.PI * 2);
      if (filledSet === sb.letter) {
        ctx.fillStyle = theme.opticalBlack;
        ctx.fill();
      } else {
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.strokeStyle = theme.bubbleStroke;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = theme.bubbleLetter;
        ctx.font = `700 11px ${sansDisplay}`;
        ctx.fillText(sb.letter, sb.cx, sb.cy + 0.5);
      }
    });

    // Flat Minimal Instructions & Marking Method Strip (y: 348..410)
    ctx.strokeStyle = theme.borderLight;
    ctx.lineWidth = 1;
    ctx.strokeRect(innerL, 348, innerW, 62);
    ctx.fillStyle = "#15803d";
    ctx.font = `700 9.5px ${sansDisplay}`;
    ctx.textAlign = "left";
    ctx.fillText("✓ CORRECT:", innerL + 16, 368);
    for (let k = 0; k < 4; k++) {
      const bx = innerL + 108 + k * 28;
      ctx.beginPath(); ctx.arc(bx, 368, 8.2, 0, Math.PI * 2);
      if (k === 1) { ctx.fillStyle = theme.opticalBlack; ctx.fill(); }
      else { ctx.strokeStyle = theme.bubbleStroke; ctx.lineWidth = 1.2; ctx.stroke(); }
    }
    ctx.fillStyle = "#b91c1c";
    ctx.font = `700 9.5px ${sansDisplay}`;
    ctx.fillText("✕ WRONG:", innerL + 16, 394);
    this.drawWrongIconsRow(ctx, innerL + 108, 394, 28, 8.2, theme);

    ctx.strokeStyle = theme.borderLight;
    ctx.beginPath(); ctx.moveTo(innerL + 236, 358); ctx.lineTo(innerL + 236, 400); ctx.stroke();
    ctx.fillStyle = theme.dataText;
    ctx.font = `600 9px ${sansBody}`;
    ctx.fillText("1. Use Blue or Black Ball Point Pen only to darken circles completely.", innerL + 252, 363);
    ctx.fillText("2. Do not make any stray marks, ticks, or use whitener / correction fluid.", innerL + 252, 380);
    ctx.fillText("3. Keep the sheet flat — do not fold, crease, or staple this answer sheet.", innerL + 252, 397);

    // Open Minimal Answer Grid (y: 422..1234 — flat soft headers, 5-row hairlines only!)
    const g = spec.grid;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(g.left, 422, g.width, g.bodyBottom - 422);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(g.left, 422, g.width, g.bodyBottom - 422);

    const optLetters = ["A", "B", "C", "D"];
    for (let c = 0; c < g.cols; c++) {
      const colStartX = g.left + c * g.colWidth;
      const colStartQ = c * g.rowsPerCol + 1;
      if (colStartQ > maxQ) break;
      const colEndQ = Math.min(maxQ, (c + 1) * g.rowsPerCol);

      ctx.fillStyle = theme.subHeaderFill;
      ctx.fillRect(colStartX + (c > 0 ? 1 : 0), 423, g.colWidth - (c > 0 ? 1 : 0), 21);
      ctx.fillStyle = theme.headerText;
      ctx.font = `700 9.5px ${monoFont}`;
      ctx.textAlign = "center";
      ctx.fillText(`Q.${String(colStartQ).padStart(2, "0")}–${String(colEndQ).padStart(2, "0")}`, colStartX + g.colWidth / 2, 434);

      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(colStartX, 444); ctx.lineTo(colStartX + g.colWidth, 444);
      ctx.moveTo(colStartX, g.bodyTop); ctx.lineTo(colStartX + g.colWidth, g.bodyTop);
      ctx.stroke();

      ctx.fillStyle = theme.labelText;
      ctx.font = `700 10.5px ${sansDisplay}`;
      ctx.fillText("Q#", colStartX + g.qNumOff, 456);
      for (let o = 0; o < 4; o++) ctx.fillText(optLetters[o], colStartX + g.bubStartOff + o * g.optSpacing, 456);

      const rowsInCol = Math.min(g.rowsPerCol, maxQ - colStartQ + 1);
      for (let r = 1; r < rowsInCol; r++) {
        if (r % 5 === 0) {
          const ry = g.bodyTop + r * g.rowH;
          ctx.strokeStyle = theme.borderLight;
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(colStartX + 6, ry); ctx.lineTo(colStartX + g.colWidth - 6, ry); ctx.stroke();
        }
      }
      if (c > 0) {
        ctx.strokeStyle = theme.border;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(colStartX, 422); ctx.lineTo(colStartX, g.bodyBottom); ctx.stroke();
      }
    }

    this.drawBubbles(ctx, spec, filledAnswers, theme, maxQ, sansDisplay, monoFont, maxQ <= 20 ? 16.5 : (maxQ <= 50 ? 14 : 12.8), maxQ <= 20 ? 12.5 : (maxQ <= 50 ? 11 : 10.2));

    // Bottom Declaration + Left Thumb Impression (LTI) + Signatures (y: 1246..1326)
    const fY = 1246, fH = 80;
    ctx.strokeStyle = theme.opticalBlack;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(innerL, fY, innerW, fH);
    const dividers = [innerL + 310, innerL + 430, innerL + 620];
    dividers.forEach(dx => {
      ctx.strokeStyle = theme.borderLight;
      ctx.beginPath(); ctx.moveTo(dx, fY); ctx.lineTo(dx, fY + fH); ctx.stroke();
    });

    ctx.fillStyle = theme.labelText;
    ctx.font = `700 8.5px ${sansDisplay}`;
    ctx.textAlign = "left";
    ctx.fillText("DECLARATION & SCORE SUMMARY", innerL + 10, fY + 14);
    ctx.fillStyle = theme.mutedText;
    ctx.font = `500 7.6px ${sansBody}`;
    ctx.fillText("I certify that the particulars filled above are correct.", innerL + 10, fY + 30);
    ctx.fillStyle = theme.dataText;
    ctx.font = `700 10.5px ${monoFont}`;
    ctx.fillText(`MARKS: ______ / ${totalMarks}    QS: ${maxQ}`, innerL + 10, fY + 58);

    ctx.fillStyle = theme.labelText;
    ctx.font = `700 7.8px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.fillText("LEFT THUMB (LTI)", innerL + 370, fY + fH - 12);
    ctx.fillText("CANDIDATE SIGNATURE", innerL + 525, fY + fH - 12);
    ctx.fillText("INVIGILATOR SIGNATURE", innerL + 715, fY + fH - 12);

    const footerCredit = String(opts.footerCredit || `${instName.toUpperCase()}  •  CLEAN MINIMAL OMR ANSWER SHEET  •  HANDLE WITH CARE`).trim();
    ctx.fillStyle = theme.mutedText;
    engine.drawFittedText(ctx, footerCredit, W / 2, 1354, 780, "700", 9.5, 8, sansDisplay, "center");
  },

  /* =========================================================================
     3. UPSC / BPSC SPLIT-BAND FLAT SHEET (Q.1–50 TOP + Q.51–100 BOTTOM!)
     ========================================================================= */
  async renderUpscMinimal(ctx, engine, d, opts) {
    const { W, maxQ, spec, theme, student, isBlank, instName, examName, batchName, subject, subjectCode, shift, examDate, totalMarks, examCenter, serialCode, assignedSet, roomSeat, filledSet, filledAnswers, logoUrl, qrPayload, rollNoVal, regNoVal, sansDisplay, sansBody, monoFont, serifFont } = d;
    const examSubtitle = String(opts.examSubtitle || "SPLIT-BAND OBJECTIVE ANSWER SHEET  •  SECTION I & II").trim();
    const innerL = 90, innerR = 910, innerW = 820;

    // Classic Commission Double-Rule Header (y: 46..126)
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(innerL, 46, innerW, 80);
    ctx.lineWidth = 0.7;
    ctx.strokeRect(innerL + 3, 49, innerW - 6, 74);

    await this.drawLogoOrInitials(ctx, engine, logoUrl, instName, 100, 56, 60, theme, sansDisplay);

    ctx.textBaseline = "middle";
    ctx.fillStyle = theme.headerText;
    engine.drawFittedText(ctx, instName.toUpperCase(), 456, 70, 540, "800", 22, 14, serifFont, "center");
    ctx.fillStyle = theme.primary;
    engine.drawFittedText(ctx, examSubtitle, 456, 93, 540, "700", 10.5, 8.5, sansDisplay, "center");
    ctx.fillStyle = theme.labelText;
    engine.drawFittedText(ctx, [examName || "PRELIMINARY EXAMINATION TEST SERIES", batchName, `MARKS: ${totalMarks}`].filter(Boolean).join("  •  "), 456, 111, 540, "600", 9, 8, sansBody, "center");

    // Right Serial Box
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.1;
    ctx.strokeRect(innerR - 148, 56, 138, 60);
    ctx.fillStyle = theme.subHeaderFill;
    ctx.fillRect(innerR - 147, 57, 136, 16);
    ctx.fillStyle = theme.headerText;
    ctx.font = `700 8px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.fillText("SHEET SERIAL NO.", innerR - 79, 65);
    ctx.fillStyle = theme.opticalBlack;
    engine.drawFittedText(ctx, serialCode, innerR - 79, 92, 126, "800", 16, 11, monoFont, "center");
    ctx.fillStyle = theme.mutedText;
    ctx.font = `700 8px ${sansBody}`;
    ctx.fillText(isBlank ? "BLANK COPY" : (assignedSet ? `SERIES-${assignedSet}` : "OFFICIAL COPY"), innerR - 79, 108);

    // Horizontal Candidate Ledger + Photo + QR (y: 134..266)
    const idW = 576, idH = 132;
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.3;
    ctx.strokeRect(innerL, 134, idW, idH);

    const cell = (x, y, w, h, lbl, val, blank) => {
      ctx.strokeStyle = theme.borderLight;
      ctx.lineWidth = 0.8;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = theme.mutedText;
      ctx.font = `700 7.8px ${sansDisplay}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(lbl, x + 8, y + 6, w - 14);
      if (!blank && val) {
        ctx.fillStyle = theme.dataText;
        ctx.textBaseline = "middle";
        engine.drawFittedText(ctx, val, x + 8, y + h - 14, w - 14, "700", 12.5, 9, sansDisplay, "left");
      }
    };
    cell(innerL, 134, idW, 44, "NAME OF CANDIDATE", isBlank ? "" : String(student?.name || "").toUpperCase(), isBlank);
    cell(innerL, 178, 192, 44, "ROLL NUMBER", rollNoVal, isBlank);
    cell(innerL + 192, 178, 192, 44, "BATCH / COURSE", batchName, isBlank && !batchName);
    cell(innerL + 384, 178, 192, 44, "REGISTRATION NO.", regNoVal, isBlank);
    cell(innerL, 222, 192, 44, "SUBJECT & CODE", [subject.toUpperCase(), subjectCode].filter(Boolean).join(" • "), !subject);
    cell(innerL + 192, 222, 132, 44, "DATE", examDate, !examDate);
    cell(innerL + 324, 222, 86, 44, "SHIFT", shift.toUpperCase(), false);
    cell(innerL + 410, 222, 166, 44, "CENTRE / SEAT", [examCenter, roomSeat].filter(Boolean).join(" • "), !examCenter && !roomSeat);

    await this.drawPhotoBox(ctx, engine, student, isBlank, 676, 134, 100, 132, theme, sansBody, "PASTE PHOTO");
    await this.drawQrModule(ctx, engine, qrPayload, 786, 134, 124, 132, spec.qrBox, theme, monoFont, "SCAN QR VERIFY");

    // Booklet Serial + Booklet Series A–J (2×5) Strip (y: 274..376)
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(innerL, 274, 314, 102);
    ctx.fillStyle = theme.subHeaderFill;
    ctx.fillRect(innerL + 1, 275, 312, 20);
    ctx.fillStyle = theme.headerText;
    ctx.font = `700 8.8px ${sansDisplay}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("TEST BOOKLET SERIAL NO. (10 DIGITS)", innerL + 10, 285);
    this.drawDigitBoxes(ctx, innerL + 11, 307, 10, 26, 30, 3.4, "", theme.border, theme.dataText, monoFont);
    ctx.fillStyle = theme.mutedText;
    ctx.font = `600 8px ${sansBody}`;
    ctx.textAlign = "center";
    ctx.fillText("Enter exact serial printed on your booklet cover", innerL + 157, 358);

    // Right: Test Booklet Series A–J (2 rows × 5 columns — x: 414..910, w: 496)
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(414, 274, 496, 102);
    ctx.fillStyle = theme.subHeaderFill;
    ctx.fillRect(415, 275, 494, 20);
    ctx.fillStyle = theme.headerText;
    ctx.font = `700 8.8px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.fillText("TEST BOOKLET SERIES (A–J)", 662, 285);

    ctx.fillStyle = theme.labelText;
    ctx.font = `700 8px ${sansDisplay}`;
    ctx.fillText("WRITE", 454, 308);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.3;
    ctx.strokeRect(434, 316, 40, 38);
    if (filledSet || (!isBlank && assignedSet)) {
      ctx.fillStyle = theme.opticalBlack;
      ctx.font = `800 18px ${monoFont}`;
      ctx.fillText(filledSet || assignedSet, 454, 336);
    }
    ctx.strokeStyle = theme.borderLight;
    ctx.beginPath(); ctx.moveTo(490, 298); ctx.lineTo(490, 370); ctx.stroke();

    spec.setBubbles.forEach(sb => {
      ctx.fillStyle = theme.labelText;
      ctx.font = `700 9px ${monoFont}`;
      ctx.textAlign = "right";
      ctx.fillText(sb.letter, sb.cx - 17, sb.cy + 0.5);

      ctx.beginPath();
      ctx.arc(sb.cx, sb.cy, sb.r, 0, Math.PI * 2);
      if (filledSet === sb.letter) {
        ctx.fillStyle = theme.opticalBlack;
        ctx.fill();
      } else {
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.strokeStyle = theme.bubbleStroke;
        ctx.lineWidth = 1.35;
        ctx.stroke();
        ctx.fillStyle = theme.bubbleLetter;
        ctx.font = `700 10.5px ${sansDisplay}`;
        ctx.textAlign = "center";
        ctx.fillText(sb.letter, sb.cx, sb.cy + 0.5);
      }
    });

    // Flat Single-Row Marking Guide (y: 384..414)
    ctx.strokeStyle = theme.borderLight;
    ctx.lineWidth = 1;
    ctx.strokeRect(innerL, 384, innerW, 30);
    ctx.fillStyle = "#15803d";
    ctx.font = `700 9px ${sansDisplay}`;
    ctx.textAlign = "left";
    ctx.fillText("✓ CORRECT:", innerL + 12, 399);
    ctx.beginPath(); ctx.arc(innerL + 84, 399, 7.5, 0, Math.PI * 2); ctx.fillStyle = theme.opticalBlack; ctx.fill();
    ctx.fillStyle = "#b91c1c";
    ctx.fillText("✕ WRONG:", innerL + 114, 399);
    this.drawWrongIconsRow(ctx, innerL + 186, 399, 25, 7.5, theme);
    ctx.fillStyle = theme.dataText;
    ctx.font = `600 8.8px ${sansBody}`;
    ctx.textAlign = "right";
    ctx.fillText("Use Black/Blue Ball Pen only • Darken completely • Do not fold, staple or use whitener", innerR - 12, 399);

    // TWO-TIER SPLIT-BAND ANSWER MATRIX (Unique UPSC/BPSC Design!)
    const g = spec.grid;
    const drawBand = (bandTop, bodyTop, title, startQBase, countInBand, maxRow) => {
      const bandBodyH = maxRow * g.rowH;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(g.left, bandTop, g.width, (bodyTop - bandTop) + bandBodyH);
      ctx.fillStyle = theme.headerFill;
      ctx.fillRect(g.left, bandTop, g.width, 26);
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(g.left, bandTop, g.width, (bodyTop - bandTop) + bandBodyH);
      ctx.beginPath(); ctx.moveTo(g.left, bandTop + 26); ctx.lineTo(g.right, bandTop + 26); ctx.stroke();

      ctx.fillStyle = theme.headerText;
      ctx.font = `800 10.5px ${sansDisplay}`;
      ctx.textAlign = "center";
      ctx.fillText(title, g.left + g.width / 2, bandTop + 13.5);

      const optLetters = ["A", "B", "C", "D"];
      for (let c = 0; c < g.cols; c++) {
        const colStartX = g.left + c * g.colWidth;
        const firstQ = startQBase + c * g.rowsPerCol;
        if (firstQ > startQBase + countInBand - 1) break;
        ctx.fillStyle = theme.subHeaderFill;
        ctx.fillRect(colStartX + (c > 0 ? 1 : 0), bandTop + 26, g.colWidth - (c > 0 ? 1 : 0), bodyTop - (bandTop + 26));
        ctx.strokeStyle = theme.borderLight;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(colStartX, bodyTop); ctx.lineTo(colStartX + g.colWidth, bodyTop); ctx.stroke();

        // Subtle mid-band horizontal line after row 5!
        const midY = bodyTop + 5 * g.rowH;
        if (midY < bodyTop + bandBodyH) {
          ctx.fillStyle = theme.bandTint;
          ctx.fillRect(colStartX + 1, midY, g.colWidth - 2, bandBodyH - 5 * g.rowH);
          ctx.strokeStyle = theme.borderLight;
          ctx.beginPath(); ctx.moveTo(colStartX + 3, midY); ctx.lineTo(colStartX + g.colWidth - 3, midY); ctx.stroke();
        }
        if (c > 0) {
          ctx.strokeStyle = theme.border;
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(colStartX, bandTop + 26); ctx.lineTo(colStartX, bodyTop + bandBodyH); ctx.stroke();
        }
        ctx.fillStyle = theme.headerText;
        ctx.font = `700 10.5px ${sansDisplay}`;
        ctx.fillText("Q.", colStartX + g.qNumOff, bandTop + 38);
        for (let o = 0; o < 4; o++) ctx.fillText(optLetters[o], colStartX + g.bubStartOff + o * g.optSpacing, bandTop + 38);
      }
    };

    if (g.isSplit) {
      drawBand(424, g.bodyTop, "SECTION I  —  QUESTIONS 1 TO 50  (5 × 10 COMPACT BLOCKS)", 1, 50, 10);
      // Clean flat double separator between Section I & Section II
      ctx.strokeStyle = theme.borderLight;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(innerL, 827); ctx.lineTo(innerR, 827);
      ctx.moveTo(innerL, 831); ctx.lineTo(innerR, 831);
      ctx.stroke();
      drawBand(839, g.band2Top, `SECTION II  —  QUESTIONS 51 TO ${maxQ}`, 51, maxQ - 50, 10);
    } else {
      drawBand(424, g.bodyTop, `OBJECTIVE ANSWERS  —  QUESTIONS 1 TO ${maxQ}`, 1, maxQ, 10);
    }

    this.drawBubbles(ctx, spec, filledAnswers, theme, maxQ, sansDisplay, monoFont, maxQ <= 20 ? 16 : (g.isSplit ? 12.5 : 14), maxQ <= 20 ? 12.5 : (g.isSplit ? 10 : 11));

    // Flat Commission Footer (y: 1254..1326)
    const fY = 1254, fH = 72;
    const fCols = [
      { w: 196, t: `MARKS OBTAINED / ${totalMarks}` },
      { w: 208, t: "CANDIDATE SIGNATURE" },
      { w: 208, t: "INVIGILATOR SIGNATURE" },
      { w: 208, t: "EXAMINER SIGNATURE" }
    ];
    let fx = innerL;
    fCols.forEach((c, i) => {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(fx, fY, c.w, fH);
      ctx.fillStyle = theme.subHeaderFill;
      ctx.fillRect(fx, fY + fH - 22, c.w, 22);
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(fx, fY, c.w, fH);
      ctx.strokeStyle = theme.borderLight;
      ctx.beginPath(); ctx.moveTo(fx, fY + fH - 22); ctx.lineTo(fx + c.w, fY + fH - 22); ctx.stroke();
      ctx.fillStyle = theme.headerText;
      ctx.font = `700 8.2px ${sansDisplay}`;
      ctx.textAlign = "center";
      ctx.fillText(c.t, fx + c.w / 2, fY + fH - 10.5);
      if (i === 0) {
        ctx.fillStyle = theme.dataText;
        ctx.font = `700 18px ${monoFont}`;
        ctx.fillText(`_____ / ${totalMarks}`, fx + c.w / 2, fY + 26);
      }
      fx += c.w;
    });

    const footerCredit = String(opts.footerCredit || `${instName.toUpperCase()}  •  SPLIT-BAND OBJECTIVE OMR SHEET  •  NO FOLDING OR WHITENER`).trim();
    ctx.fillStyle = theme.mutedText;
    engine.drawFittedText(ctx, footerCredit, W / 2, 1354, 780, "700", 9.5, 8, sansDisplay, "center");
  },

  /* =========================================================================
     4. SSC / RAILWAY / BANKING FLAT PRECISION LEDGER (4×25 SINGLE-ROW ZEBRA)
     ========================================================================= */
  async renderSscDual(ctx, engine, d, opts) {
    const { W, maxQ, spec, theme, student, isBlank, instName, examName, batchName, subject, subjectCode, shift, examDate, totalMarks, examCenter, serialCode, assignedSet, roomSeat, filledSet, filledAnswers, logoUrl, qrPayload, rollNoVal, regNoVal, sansDisplay, sansBody, monoFont } = d;
    const examSubtitle = String(opts.examSubtitle || "STANDARD OPTICAL RESPONSE SHEET  •  FLAT LEDGER EDITION").trim();
    const innerL = 90, innerR = 910, innerW = 820;

    // Flat Square Masthead Box (y: 46..126)
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(innerL, 46, innerW, 80);
    ctx.fillStyle = theme.headerFill;
    ctx.fillRect(innerL, 46, innerW, 18);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(innerL, 46, innerW, 80);
    ctx.beginPath(); ctx.moveTo(innerL, 64); ctx.lineTo(innerR, 64); ctx.stroke();

    ctx.fillStyle = theme.headerText;
    ctx.font = `700 8.5px ${monoFont}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`PHOTOCOPY-SAFE FLAT LEDGER OMR  •  ${maxQ} QUESTIONS  •  MAX MARKS: ${totalMarks}`, W / 2, 55);

    await this.drawLogoOrInitials(ctx, engine, logoUrl, instName, 100, 70, 48, theme, sansDisplay);
    ctx.fillStyle = theme.dataText;
    engine.drawFittedText(ctx, instName.toUpperCase(), 160, 84, 560, "800", 21, 14, sansDisplay, "left");
    ctx.fillStyle = theme.mutedText;
    engine.drawFittedText(ctx, `${examSubtitle}${examName ? "  •  " + examName : ""}`, 160, 107, 560, "600", 9.8, 8, sansBody, "left");

    ctx.strokeStyle = theme.borderLight;
    ctx.beginPath(); ctx.moveTo(innerR - 166, 64); ctx.lineTo(innerR - 166, 126); ctx.stroke();
    ctx.fillStyle = theme.labelText;
    ctx.font = `700 7.8px ${monoFont}`;
    ctx.textAlign = "center";
    ctx.fillText("SERIAL NO.", innerR - 83, 75);
    ctx.fillStyle = theme.opticalBlack;
    engine.drawFittedText(ctx, serialCode, innerR - 83, 96, 150, "800", 17, 11, monoFont, "center");
    ctx.fillStyle = theme.mutedText;
    ctx.font = `700 8px ${sansBody}`;
    ctx.fillText(isBlank ? "BLANK" : (assignedSet ? `SET-${assignedSet}` : "PRE-PRINTED"), innerR - 83, 114);

    // Compact 5-Row Ledger Form + Photo + QR (y: 132..282, h: 150)
    const lW = 576, lRowH = 30;
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.3;
    ctx.strokeRect(innerL, 132, lW, 150);

    const lCell = (x, y, w, h, lbl, val, blank) => {
      ctx.strokeStyle = theme.borderLight;
      ctx.lineWidth = 0.8;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = theme.labelText;
      ctx.font = `700 8.5px ${sansDisplay}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const lw = Math.min(w * 0.48, ctx.measureText(lbl).width + 3);
      ctx.fillText(lbl, x + 7, y + h / 2, lw);
      if (!blank && val) {
        ctx.fillStyle = theme.dataText;
        engine.drawFittedText(ctx, val, x + lw + 10, y + h / 2, Math.max(24, w - lw - 16), "700", 11.2, 8.5, sansDisplay, "left");
      }
    };
    lCell(innerL, 132, lW, lRowH, "NAME:", isBlank ? "" : String(student?.name || "").toUpperCase(), isBlank);
    lCell(innerL, 162, 192, lRowH, "ROLL NO.:", rollNoVal, isBlank);
    lCell(innerL + 192, 162, 192, lRowH, "REG. NO.:", regNoVal, isBlank);
    lCell(innerL + 384, 162, 192, lRowH, "BATCH:", batchName, isBlank && !batchName);
    lCell(innerL, 192, 260, lRowH, "SUBJECT:", subject.toUpperCase(), !subject);
    lCell(innerL + 260, 192, 136, lRowH, "CODE:", subjectCode, !subjectCode);
    lCell(innerL + 396, 192, 180, lRowH, "SHIFT:", shift.toUpperCase(), false);
    lCell(innerL, 222, 192, lRowH, "DATE:", examDate, !examDate);
    lCell(innerL + 192, 222, 130, lRowH, "SEAT:", roomSeat, !roomSeat);
    lCell(innerL + 322, 222, 254, lRowH, "CENTRE:", examCenter, !examCenter);

    // Row 5 inside ledger: 10-Digit Booklet Serial Boxes
    ctx.strokeStyle = theme.borderLight;
    ctx.strokeRect(innerL, 252, lW, lRowH);
    ctx.fillStyle = theme.labelText;
    ctx.font = `700 8.5px ${sansDisplay}`;
    ctx.textAlign = "left";
    ctx.fillText("BOOKLET SERIAL NO. (10 DIGITS):", innerL + 7, 267);
    this.drawDigitBoxes(ctx, innerL + 198, 256, 10, 26, 22, 4, "", theme.border, theme.dataText, monoFont);

    await this.drawPhotoBox(ctx, engine, student, isBlank, 676, 132, 100, 150, theme, sansBody, "PHOTO");
    await this.drawQrModule(ctx, engine, qrPayload, 786, 132, 124, 150, spec.qrBox, theme, monoFont, "SCAN QR VERIFY");

    // Flat Horizontal Set Code Bar (y: 288..342)
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(innerL, 288, innerW, 54);
    ctx.fillStyle = theme.subHeaderFill;
    ctx.fillRect(innerL + 1, 289, 174, 52);
    ctx.beginPath(); ctx.moveTo(innerL + 175, 288); ctx.lineTo(innerL + 175, 342); ctx.stroke();
    ctx.fillStyle = theme.headerText;
    ctx.font = `800 10.5px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.fillText("SET CODE (A–J)", innerL + 64, 315);
    ctx.strokeStyle = theme.border;
    ctx.strokeRect(innerL + 128, 300, 34, 30);
    if (filledSet || (!isBlank && assignedSet)) {
      ctx.fillStyle = theme.opticalBlack;
      ctx.font = `800 16px ${monoFont}`;
      ctx.fillText(filledSet || assignedSet, innerL + 145, 316);
    }

    spec.setBubbles.forEach((sb, idx) => {
      if (idx % 2 === 1) {
        const bL = sb.cx - 31;
        const bR = idx === spec.setBubbles.length - 1 ? innerR - 1 : sb.cx + 31;
        ctx.fillStyle = theme.bandTint;
        ctx.fillRect(bL, 289, bR - bL, 52);
      }
      ctx.fillStyle = theme.headerText;
      ctx.font = `700 9px ${monoFont}`;
      ctx.textAlign = "center";
      ctx.fillText(sb.letter, sb.cx, 299);
      ctx.beginPath();
      ctx.arc(sb.cx, sb.cy, sb.r, 0, Math.PI * 2);
      if (filledSet === sb.letter) { ctx.fillStyle = theme.opticalBlack; ctx.fill(); }
      else {
        ctx.fillStyle = "#FFFFFF"; ctx.fill();
        ctx.strokeStyle = theme.bubbleStroke; ctx.lineWidth = 1.3; ctx.stroke();
        ctx.fillStyle = theme.bubbleLetter; ctx.font = `700 10.5px ${sansDisplay}`; ctx.fillText(sb.letter, sb.cx, sb.cy + 0.5);
      }
    });

    // Single-Row Instruction Strip (y: 348..380)
    ctx.strokeStyle = theme.borderLight;
    ctx.strokeRect(innerL, 348, innerW, 32);
    ctx.fillStyle = "#15803d";
    ctx.font = `700 9px ${sansDisplay}`;
    ctx.textAlign = "left";
    ctx.fillText("✓ CORRECT:", innerL + 12, 364);
    ctx.beginPath(); ctx.arc(innerL + 84, 364, 7.5, 0, Math.PI * 2); ctx.fillStyle = theme.opticalBlack; ctx.fill();
    ctx.fillStyle = "#b91c1c";
    ctx.fillText("✕ WRONG:", innerL + 114, 364);
    this.drawWrongIconsRow(ctx, innerL + 186, 364, 25, 7.5, theme);
    ctx.fillStyle = theme.dataText;
    ctx.font = `600 8.8px ${sansBody}`;
    ctx.textAlign = "right";
    ctx.fillText("Blue/Black Ball Pen only • Single-row zebra tracking • Do not fold or use whitener", innerR - 12, 364);

    // 4-Column × 25-Row Single-Row Zebra Precision Answer Ledger (y: 388..1250)
    const g = spec.grid;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(g.left, 388, g.width, g.bodyBottom - 388);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(g.left, 388, g.width, g.bodyBottom - 388);

    const optLetters = ["A", "B", "C", "D"];
    for (let c = 0; c < g.cols; c++) {
      const colStartX = g.left + c * g.colWidth;
      const colStartQ = c * g.rowsPerCol + 1;
      if (colStartQ > maxQ) break;
      const colEndQ = Math.min(maxQ, (c + 1) * g.rowsPerCol);

      ctx.fillStyle = theme.headerFill;
      ctx.fillRect(colStartX + (c > 0 ? 1 : 0), 389, g.colWidth - (c > 0 ? 1 : 0), 23);
      ctx.fillStyle = theme.headerText;
      ctx.font = `800 10.5px ${monoFont}`;
      ctx.textAlign = "center";
      ctx.fillText(`Q.${String(colStartQ).padStart(2, "0")} – ${String(colEndQ).padStart(2, "0")}`, colStartX + g.colWidth / 2, 400.5);

      ctx.fillStyle = theme.subHeaderFill;
      ctx.fillRect(colStartX + (c > 0 ? 1 : 0), 412, g.colWidth - (c > 0 ? 1 : 0), 26);
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(colStartX, 412); ctx.lineTo(colStartX + g.colWidth, 412);
      ctx.moveTo(colStartX, g.bodyTop); ctx.lineTo(colStartX + g.colWidth, g.bodyTop);
      ctx.stroke();

      ctx.fillStyle = theme.headerText;
      ctx.font = `700 11px ${sansDisplay}`;
      ctx.fillText("Q#", colStartX + g.qNumOff, 425);
      for (let o = 0; o < 4; o++) ctx.fillText(optLetters[o], colStartX + g.bubStartOff + o * g.optSpacing, 425);

      // Unique Single-Row Alternating Zebra Tracks (every even row!) + crisp 5-row divider
      const rowsInCol = Math.min(g.rowsPerCol, maxQ - colStartQ + 1);
      for (let r = 0; r < rowsInCol; r++) {
        const ry = g.bodyTop + r * g.rowH;
        if (r % 2 === 1) {
          ctx.fillStyle = theme.bandTint;
          ctx.fillRect(colStartX + 1, ry, g.colWidth - 2, g.rowH);
        }
        if (r > 0 && r % 5 === 0) {
          ctx.strokeStyle = theme.borderLight;
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(colStartX + 2, ry); ctx.lineTo(colStartX + g.colWidth - 2, ry); ctx.stroke();
        }
      }
      if (c > 0) {
        ctx.strokeStyle = theme.border;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(colStartX, 388); ctx.lineTo(colStartX, g.bodyBottom); ctx.stroke();
      }
    }

    this.drawBubbles(ctx, spec, filledAnswers, theme, maxQ, sansDisplay, monoFont, maxQ <= 20 ? 16.5 : 12.5, maxQ <= 20 ? 12.5 : 10);

    // Compact Evaluation + 3-Sign Ledger (y: 1258..1326)
    const fY = 1258, fH = 68;
    const fCols = [
      { w: 94, t: "ATTEMPTED" },
      { w: 94, t: "CORRECT (+)" },
      { w: 94, t: "WRONG (−)" },
      { w: 112, t: `MARKS / ${totalMarks}` },
      { w: 142, t: "CANDIDATE SIGN" },
      { w: 142, t: "INVIGILATOR SIGN" },
      { w: 142, t: "EXAMINER SIGN" }
    ];
    let fx = innerL;
    fCols.forEach(c => {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(fx, fY, c.w, fH);
      ctx.fillStyle = theme.subHeaderFill;
      ctx.fillRect(fx, fY + fH - 20, c.w, 20);
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1.1;
      ctx.strokeRect(fx, fY, c.w, fH);
      ctx.strokeStyle = theme.borderLight;
      ctx.beginPath(); ctx.moveTo(fx, fY + fH - 20); ctx.lineTo(fx + c.w, fY + fH - 20); ctx.stroke();
      ctx.fillStyle = theme.headerText;
      ctx.font = `700 7.6px ${sansDisplay}`;
      ctx.textAlign = "center";
      ctx.fillText(c.t, fx + c.w / 2, fY + fH - 9.5);
      fx += c.w;
    });

    const footerCredit = String(opts.footerCredit || `${instName.toUpperCase()}  •  SSC/RAILWAY FLAT LEDGER OMR  •  PHOTOCOPY-SAFE PRINT`).trim();
    ctx.fillStyle = theme.mutedText;
    engine.drawFittedText(ctx, footerCredit, W / 2, 1354, 780, "700", 9.5, 8, sansDisplay, "center");
  }
};
