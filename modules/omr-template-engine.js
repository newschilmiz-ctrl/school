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
      bannerFill: "#0f172a",
      bannerSub: "#cbd5e1",
      subHeaderFill: "#f1f5f9",
      bandTint: "#f1f5f9",
      labelText: "#334155",
      mutedText: "#475569",
      bubbleStroke: "#64748b",
      bubbleLetter: "#64748b",
      opticalBlack: "#000000",
      dataText: "#0f172a",
      isPinkDropout: false
    },
    royal_indigo: {
      id: "royal_indigo",
      label: "Royal Indigo (Modern Crisp)",
      shortLabel: "Royal Indigo",
      primary: "#1e40af",
      border: "#1e3a8a",
      borderLight: "#93c5fd",
      headerFill: "#dbeafe",
      headerText: "#172554",
      bannerFill: "#1e3a8a",
      bannerSub: "#bfdbfe",
      subHeaderFill: "#eff6ff",
      bandTint: "#f0f7ff",
      labelText: "#1e3a8a",
      mutedText: "#2563eb",
      bubbleStroke: "#3b82f6",
      bubbleLetter: "#2563eb",
      opticalBlack: "#000000",
      dataText: "#0f172a",
      isPinkDropout: false
    },
    emerald_drop: {
      id: "emerald_drop",
      label: "Emerald Board (Eye-Comfort)",
      shortLabel: "Emerald",
      primary: "#047857",
      border: "#065f46",
      borderLight: "#6ee7b7",
      headerFill: "#d1fae5",
      headerText: "#064e3b",
      bannerFill: "#065f46",
      bannerSub: "#a7f3d0",
      subHeaderFill: "#ecfdf5",
      bandTint: "#eefbf5",
      labelText: "#065f46",
      mutedText: "#059669",
      bubbleStroke: "#10b981",
      bubbleLetter: "#059669",
      opticalBlack: "#000000",
      dataText: "#0f172a",
      isPinkDropout: false
    }
  },

  TEMPLATES: [
    { id: "bseb_matric", label: "Bihar Board 10th Matric (Exact Replica)", shortLabel: "BSEB Matric 10th", qrTag: "BM" },
    { id: "board_press", label: "Board Press Pure B&W (Barcode + Photo)", shortLabel: "Board Press", qrTag: "BP" },
    { id: "bseb_official", label: "Bihar Board (BSEB) Official Flat", shortLabel: "BSEB Official", qrTag: "BO" },
    { id: "nta_clean", label: "NTA / NEET Clean Minimal Flat", shortLabel: "NTA Clean", qrTag: "NT" },
    { id: "upsc_minimal", label: "UPSC / BPSC Split-Band (1–50 / 51–100)", shortLabel: "UPSC Split", qrTag: "UP" },
    { id: "ssc_dual", label: "SSC / Railway Ledger (4×25 Zebra)", shortLabel: "SSC Ledger", qrTag: "SC" },
    { id: "apex_grid", label: "Apex Modern Grid (Full-Width)", shortLabel: "Apex Grid", qrTag: "A3" },
    { id: "bseb_pro", label: "Classic BSEB Pro (Left Set Bar)", shortLabel: "BSEB Pro", qrTag: "B2" },
    { id: "legacy", label: "Legacy Classic OMR", shortLabel: "Legacy", qrTag: "L1" }
  ],

  getTheme(themeId) {
    return this.THEMES[themeId] || this.THEMES.bseb_pink;
  },

  getThemeLabel(themeId) {
    return this.getTheme(themeId).label;
  },

  getTemplateLabel(templateId) {
    const id = this.normalizeTemplateId(templateId);
    const hit = this.TEMPLATES.find(t => t.id === id);
    return hit ? hit.shortLabel : "BSEB Pro";
  },

  getQrTemplateTag(templateId) {
    const id = this.normalizeTemplateId(templateId);
    if (id === "bseb_matric") return "BM";
    if (id === "board_press") return "BP";
    if (id === "bseb_official") return "BO";
    if (id === "nta_clean") return "NT";
    if (id === "upsc_minimal") return "UP";
    if (id === "ssc_dual") return "SC";
    if (id === "apex_grid") return "A3";
    if (id === "bseb_pro") return "B2";
    return "";
  },

  getTemplateIdFromQrTag(tag) {
    const t = String(tag || "").trim().toUpperCase();
    if (t === "BM") return "bseb_matric";
    if (t === "BP") return "board_press";
    if (t === "BO") return "bseb_official";
    if (t === "NT") return "nta_clean";
    if (t === "UP") return "upsc_minimal";
    if (t === "SC") return "ssc_dual";
    if (t === "A3") return "apex_grid";
    if (t === "B2") return "bseb_pro";
    return "legacy";
  },

  isModernTemplate(templateId) {
    return this.normalizeTemplateId(templateId) !== "legacy";
  },

  normalizeTemplateId(raw) {
    const v = String(raw || "").trim().toLowerCase();
    if (v === "legacy" || v === "classic" || v === "standard" || v === "rollbubble") return "legacy";
    if (v === "bseb_matric" || v === "bseb_10th" || v === "matric" || v === "bm") return "bseb_matric";
    if (v === "board_press" || v === "press" || v === "bw_board" || v === "academic_press" || v === "bp") return "board_press";
    if (v === "bseb_official" || v === "bseb_replica" || v === "bihar_board" || v === "bo") return "bseb_official";
    if (v === "nta_clean" || v === "nta" || v === "neet" || v === "jee" || v === "nt") return "nta_clean";
    if (v === "upsc_minimal" || v === "upsc" || v === "bpsc" || v === "split_band" || v === "up") return "upsc_minimal";
    if (v === "ssc_dual" || v === "ssc" || v === "railway" || v === "ledger" || v === "sc") return "ssc_dual";
    if (v === "apex_grid" || v === "apex" || v === "modern_matrix" || v === "modern" || v === "unique" || v === "a3") return "apex_grid";
    return "bseb_pro";
  },

  normalizeQCount(qCount) {
    const n = Number(qCount || 100);
    if (!Number.isFinite(n) || n <= 0) return 100;
    return Math.min(100, Math.max(1, Math.round(n)));
  },

  /* =========================================================================
     BSEB 24-BIT (3x8) LITHO / SECURITY CONTROL CODE ENGINE
     Encodes unique Sheet/Student/Exam identity + 8-bit integrity checksum
     into the "कृपया इस बॉक्स में कुछ नहीं लिखें" matrix (■ = 1, ○ = 0).
     ========================================================================= */
  computeLithoChecksumByte(b0, b1) {
    const x = Number(b0 || 0) & 0xFF;
    const y = Number(b1 || 0) & 0xFF;
    return ((x ^ y ^ ((x << 1) & 0xFF) ^ ((y >>> 1) & 0xFF) ^ 0x5A) & 0xFF);
  },

  bitsToHex24(bits) {
    if (!Array.isArray(bits) || bits.length < 24) return "000000";
    let hex = "";
    for (let byteIdx = 0; byteIdx < 3; byteIdx++) {
      let val = 0;
      for (let b = 0; b < 8; b++) {
        val = (val << 1) | (bits[byteIdx * 8 + b] ? 1 : 0);
      }
      hex += val.toString(16).toUpperCase().padStart(2, "0");
    }
    return hex;
  },

  extractLithoSeed(meta = {}) {
    if (meta && meta.isBlank) return "BSEB_LITHO|BLANK";
    let stuId = String(meta?.stuId || "").trim().toUpperCase();
    let serialCode = String(meta?.serialCode || meta?.omrNo || "").trim().toUpperCase();
    let setCode = String(meta?.setCode || meta?.assignedSet || "").trim().toUpperCase();
    let examId = String(meta?.examId || "").trim().toUpperCase();

    const qr = String(meta?.qrPayload || "").trim();
    if (qr.startsWith("Q|")) {
      const parts = qr.split("|");
      if (!stuId) stuId = String(parts[1] || "").trim().toUpperCase();
      if (!serialCode) serialCode = String(parts[2] || "").trim().toUpperCase();
      if (!setCode) setCode = String(parts[3] || "").trim().toUpperCase();
      if (!examId) examId = String(parts[4] || "").trim().toUpperCase();
    } else if (qr.includes("STU:")) {
      qr.split("|").forEach(p => {
        const idx = p.indexOf(":");
        if (idx === -1) return;
        const k = p.slice(0, idx).trim().toUpperCase();
        const v = p.slice(idx + 1).trim().toUpperCase();
        if (k === "STU" && !stuId) stuId = v;
        if (k === "SR" && !serialCode) serialCode = v;
        if (k === "SET" && !setCode) setCode = v;
        if ((k === "EXM" || k === "EXAM") && !examId) examId = v;
      });
    }

    if (!stuId || stuId === "BLANK" || serialCode === "BLANK") {
      return "BSEB_LITHO|BLANK";
    }
    return `BSEB_LITHO|${stuId}|${serialCode}|${setCode}|${examId || "OMR"}`;
  },

  computeBsebLithoCode(meta = {}) {
    const seed = this.extractLithoSeed(meta);
    // Deterministic 32-bit FNV-1a hash
    let h = 0x811c9dc5;
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    let b0 = ((h >>> 24) ^ (h >>> 8)) & 0xFF;
    let b1 = ((h >>> 16) ^ h) & 0xFF;
    // Prevent all-empty or all-solid rows so matrix always looks authentic
    if (b0 === 0 || b0 === 0xFF) b0 ^= 0x42;
    if (b1 === 0 || b1 === 0xFF) b1 ^= 0x18;
    const b2 = this.computeLithoChecksumByte(b0, b1);
    const bytes = [b0, b1, b2];
    const rows = bytes.map(byte => {
      const row = [];
      for (let i = 7; i >= 0; i--) row.push((byte >> i) & 1);
      return row;
    });
    const bits = [...rows[0], ...rows[1], ...rows[2]];
    const hex = this.bitsToHex24(bits);
    return { seed, bytes, rows, bits, hex };
  },

  verifyBsebLithoBits(scannedBits, expectedMeta = null) {
    if (!Array.isArray(scannedBits) || scannedBits.length !== 24) {
      return {
        present: false,
        status: "UNREADABLE",
        valid: false,
        tampered: false,
        expectedHex: "",
        scannedHex: "",
        matchedBits: 0,
        diffBits: 24,
        extraMarks: 0,
        missingMarks: 0,
        checksumOk: false,
        scannedBits: [],
        expectedBits: []
      };
    }

    const normBits = scannedBits.map(v => (v ? 1 : 0));
    const scannedHex = this.bitsToHex24(normBits);
    const b0 = parseInt(scannedHex.slice(0, 2), 16);
    const b1 = parseInt(scannedHex.slice(2, 4), 16);
    const b2 = parseInt(scannedHex.slice(4, 6), 16);
    const checksumOk = this.computeLithoChecksumByte(b0, b1) === b2;

    if (!expectedMeta) {
      return {
        present: true,
        status: checksumOk ? "CHECKSUM_OK" : "TAMPERED",
        valid: checksumOk,
        tampered: !checksumOk,
        expectedHex: "",
        scannedHex,
        matchedBits: checksumOk ? 24 : 0,
        diffBits: checksumOk ? 0 : 1,
        extraMarks: 0,
        missingMarks: 0,
        checksumOk,
        scannedBits: normBits,
        expectedBits: []
      };
    }

    const expected = this.computeBsebLithoCode(expectedMeta);
    let matchedBits = 0, extraMarks = 0, missingMarks = 0;
    for (let i = 0; i < 24; i++) {
      if (normBits[i] === expected.bits[i]) matchedBits++;
      else if (normBits[i] === 1 && expected.bits[i] === 0) extraMarks++;
      else missingMarks++;
    }
    const diffBits = 24 - matchedBits;

    let status = "VERIFIED";
    let valid = true;
    let tampered = false;
    if (diffBits === 0 && checksumOk) {
      status = "VERIFIED";
      valid = true;
    } else if (diffBits === 1 && extraMarks <= 1 && missingMarks <= 1) {
      status = "MINOR_NOISE";
      valid = true;
    } else if (extraMarks >= 2) {
      status = "TAMPERED";
      valid = false;
      tampered = true;
    } else if (!checksumOk || diffBits >= 2) {
      status = "MISMATCH";
      valid = false;
      tampered = extraMarks >= 1;
    }

    return {
      present: true,
      status,
      valid,
      tampered,
      expectedHex: expected.hex,
      scannedHex,
      matchedBits,
      diffBits,
      extraMarks,
      missingMarks,
      checksumOk,
      scannedBits: normBits,
      expectedBits: expected.bits
    };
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

    if (tpl === "bseb_matric" || tpl === "board_press" || tpl === "bseb_official" || tpl === "nta_clean" || tpl === "upsc_minimal" || tpl === "ssc_dual") {
      // Exact shared coordinates for authentic flat print-press templates
      const corners = [
        { x: 63, y: 63 },
        { x: 937, y: 63 },
        { x: 937, y: 1351 },
        { x: 63, y: 1351 }
      ];

      if (tpl === "bseb_matric") {
        // Exact Bihar Board (BSEB) Class 10th Matric OMR Replica
        const qrBox = { x: 538, y: 138, size: 84 };
        const qrCropPrimary = { x: 522, y: 126, w: 116, h: 108 };
        const qrCropWide = { x: 496, y: 114, w: 168, h: 132 };
        const setBubbles = this.ALL_SETS.map((letter, i) => ({
          letter,
          cx: 200,
          cy: 1020 + i * 30.2,
          r: 8.8
        }));
        const gridLeft = 256, gridRight = 906, gridWidth = gridRight - gridLeft; // 650
        const bodyTop = 724, bodyBottom = 1304;
        let cols = 5, rowsPerCol = 20, bubbleR = 8.8, optSpacing = 21.0, qNumOff = 19, bubStartOff = 47, rowH = 29, colGap = 8.75;
        if (maxQ <= 20) {
          cols = 2; rowsPerCol = 10; bubbleR = 13.5; optSpacing = 54; qNumOff = 42; bubStartOff = 114; rowH = 58; colGap = 14;
        } else if (maxQ <= 50) {
          cols = 3; rowsPerCol = 17; bubbleR = 10.6; optSpacing = 36; qNumOff = 28; bubStartOff = 74; rowH = 34; colGap = 11;
        } else if (maxQ <= 80) {
          cols = 4; rowsPerCol = 20; bubbleR = 9.8; optSpacing = 27.5; qNumOff = 22; bubStartOff = 56; rowH = 29; colGap = 9;
        }
        const colWidth = (gridWidth - (cols - 1) * colGap) / cols;
        const dividers = Array.from({ length: cols + 1 }, (_, c) => Math.round(gridLeft + c * (colWidth + colGap)));
        const questions = [];
        for (let q = 1; q <= maxQ; q++) {
          const col = Math.floor((q - 1) / rowsPerCol);
          const row = (q - 1) % rowsPerCol;
          const colStartX = gridLeft + col * (colWidth + colGap);
          const bStartX = colStartX + bubStartOff;
          const cy = bodyTop + row * rowH + rowH / 2;
          questions.push({
            qNum: q, col, row, colStartX, qNumX: colStartX + qNumOff, cy, r: bubbleR,
            options: ["A", "B", "C", "D"].map((lt, o) => ({ letter: lt, cx: bStartX + o * optSpacing, cy, r: bubbleR }))
          });
        }
        const lithoCells = [];
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 8; c++) {
            lithoCells.push({ r, c, cx: 716 + c * 22.8, cy: 194 + r * 26, rad: 7.2, sq: 15 });
          }
        }
        const lithoMatrix = {
          box: { x: 696, y: 138, w: 200, h: 126 },
          rows: 3,
          cols: 8,
          cells: lithoCells
        };
        return {
          templateId: "bseb_matric", width: W, height: H, corners, qrBox, qrCropPrimary, qrCropWide, lithoMatrix, setBubbles, questions,
          grid: { left: gridLeft, right: gridRight, width: gridWidth, bodyTop, bodyBottom, cols, rowsPerCol, colWidth, colGap, rowH, bubbleR, optSpacing, qNumOff, bubStartOff, dividers }
        };
      }

      if (tpl === "board_press") {
        // Pure B&W Print-Press Replica: Dual vertical barcodes + photo + QR + left Set A–J column + 5 answer columns
        const qrBox = { x: 744, y: 270, size: 88 };
        const qrCropPrimary = { x: 728, y: 256, w: 120, h: 116 };
        const qrCropWide = { x: 696, y: 242, w: 184, h: 146 };
        const setBubbles = this.ALL_SETS.map((letter, i) => ({
          letter,
          cx: 206,
          cy: 568 + i * 56,
          r: 12.2
        }));
        const gridLeft = 236, gridRight = 906, gridWidth = gridRight - gridLeft; // 670
        const bodyTop = 564, bodyBottom = 1306;
        let cols = 5, rowsPerCol = 20, bubbleR = 10.2, optSpacing = 24.5, qNumOff = 17, bubStartOff = 44, rowH = 37;
        if (maxQ <= 20) {
          cols = 2; rowsPerCol = 10; bubbleR = 14.0; optSpacing = 60; qNumOff = 46; bubStartOff = 128; rowH = 74;
        } else if (maxQ <= 50) {
          cols = 3; rowsPerCol = 17; bubbleR = 12.2; optSpacing = 41; qNumOff = 29; bubStartOff = 78; rowH = 43.5;
        } else if (maxQ <= 80) {
          cols = 4; rowsPerCol = 20; bubbleR = 11.2; optSpacing = 31; qNumOff = 22; bubStartOff = 56; rowH = 37;
        }
        const colWidth = gridWidth / cols;
        const dividers = Array.from({ length: cols + 1 }, (_, c) => Math.round(gridLeft + c * colWidth));
        const questions = [];
        for (let q = 1; q <= maxQ; q++) {
          const col = Math.floor((q - 1) / rowsPerCol);
          const row = (q - 1) % rowsPerCol;
          const colStartX = gridLeft + col * colWidth;
          const bStartX = colStartX + bubStartOff;
          const cy = bodyTop + row * rowH + rowH / 2;
          questions.push({
            qNum: q, col, row, colStartX, qNumX: colStartX + qNumOff, cy, r: bubbleR,
            options: ["A", "B", "C", "D"].map((lt, o) => ({ letter: lt, cx: bStartX + o * optSpacing, cy, r: bubbleR }))
          });
        }
        return {
          templateId: "board_press", width: W, height: H, corners, qrBox, qrCropPrimary, qrCropWide, setBubbles, questions,
          grid: { left: gridLeft, right: gridRight, width: gridWidth, bodyTop, bodyBottom, cols, rowsPerCol, colWidth, rowH, bubbleR, optSpacing, qNumOff, bubStartOff, dividers }
        };
      }

      if (tpl === "bseb_official") {
        // Authentic Bihar School Examination Board (BSEB) Flat Replica
        const qrBox = { x: 786, y: 141, size: 108 };
        const qrCropPrimary = { x: 770, y: 128, w: 140, h: 132 };
        const qrCropWide = { x: 738, y: 112, w: 186, h: 166 };
        const setBubbles = this.ALL_SETS.map((letter, i) => ({
          letter,
          cx: 404 + (i % 5) * 54,
          cy: i < 5 ? 368 : 416,
          r: 11.5
        }));
        const gridLeft = 94, gridRight = 906, gridWidth = gridRight - gridLeft; // 812
        const bodyTop = 534, bodyBottom = 1246;
        let cols = 5, rowsPerCol = 20, bubbleR = 10.0, optSpacing = 28.5, qNumOff = 20, bubStartOff = 54, rowH = 35;
        if (maxQ <= 20) {
          cols = 2; rowsPerCol = 10; bubbleR = 13.5; optSpacing = 65; qNumOff = 48; bubStartOff = 144; rowH = 69;
        } else if (maxQ <= 50) {
          cols = 3; rowsPerCol = 17; bubbleR = 11.8; optSpacing = 44; qNumOff = 33; bubStartOff = 91; rowH = 41;
        } else if (maxQ <= 80) {
          cols = 4; rowsPerCol = 20; bubbleR = 10.6; optSpacing = 36; qNumOff = 24; bubStartOff = 68; rowH = 35;
        }
        const colWidth = gridWidth / cols;
        const dividers = Array.from({ length: cols + 1 }, (_, c) => Math.round(gridLeft + c * colWidth));
        const questions = [];
        for (let q = 1; q <= maxQ; q++) {
          const col = Math.floor((q - 1) / rowsPerCol);
          const row = (q - 1) % rowsPerCol;
          const colStartX = gridLeft + col * colWidth;
          const bStartX = colStartX + bubStartOff;
          const cy = bodyTop + row * rowH + rowH / 2;
          questions.push({
            qNum: q, col, row, colStartX, qNumX: colStartX + qNumOff, cy, r: bubbleR,
            options: ["A", "B", "C", "D"].map((lt, o) => ({ letter: lt, cx: bStartX + o * optSpacing, cy, r: bubbleR }))
          });
        }
        return {
          templateId: "bseb_official", width: W, height: H, corners, qrBox, qrCropPrimary, qrCropWide, setBubbles, questions,
          grid: { left: gridLeft, right: gridRight, width: gridWidth, bodyTop, bodyBottom, cols, rowsPerCol, colWidth, rowH, bubbleR, optSpacing, qNumOff, bubStartOff, dividers }
        };
      }

      if (tpl === "nta_clean") {
        // NTA / JEE / NEET Open Minimal Flat Sheet
        const qrBox = { x: 794, y: 144, size: 108 };
        const qrCropPrimary = { x: 778, y: 130, w: 140, h: 134 };
        const qrCropWide = { x: 746, y: 116, w: 184, h: 168 };
        const setBubbles = this.ALL_SETS.map((letter, i) => ({
          letter,
          cx: 304 + i * 62,
          cy: 319,
          r: 13.0
        }));
        const gridLeft = 90, gridRight = 910, gridWidth = gridRight - gridLeft; // 820
        const bodyTop = 468, bodyBottom = 1234;
        let cols = 5, rowsPerCol = 20, bubbleR = 10.4, optSpacing = 29, qNumOff = 20, bubStartOff = 54.5, rowH = 38;
        if (maxQ <= 20) {
          cols = 2; rowsPerCol = 10; bubbleR = 14.0; optSpacing = 66; qNumOff = 50; bubStartOff = 145; rowH = 74;
        } else if (maxQ <= 50) {
          cols = 3; rowsPerCol = 17; bubbleR = 12.2; optSpacing = 45; qNumOff = 34; bubStartOff = 92; rowH = 44;
        } else if (maxQ <= 80) {
          cols = 4; rowsPerCol = 20; bubbleR = 10.8; optSpacing = 36; qNumOff = 24; bubStartOff = 68; rowH = 38;
        }
        const colWidth = gridWidth / cols;
        const dividers = Array.from({ length: cols + 1 }, (_, c) => Math.round(gridLeft + c * colWidth));
        const questions = [];
        for (let q = 1; q <= maxQ; q++) {
          const col = Math.floor((q - 1) / rowsPerCol);
          const row = (q - 1) % rowsPerCol;
          const colStartX = gridLeft + col * colWidth;
          const bStartX = colStartX + bubStartOff;
          const cy = bodyTop + row * rowH + rowH / 2;
          questions.push({
            qNum: q, col, row, colStartX, qNumX: colStartX + qNumOff, cy, r: bubbleR,
            options: ["A", "B", "C", "D"].map((lt, o) => ({ letter: lt, cx: bStartX + o * optSpacing, cy, r: bubbleR }))
          });
        }
        return {
          templateId: "nta_clean", width: W, height: H, corners, qrBox, qrCropPrimary, qrCropWide, setBubbles, questions,
          grid: { left: gridLeft, right: gridRight, width: gridWidth, bodyTop, bodyBottom, cols, rowsPerCol, colWidth, rowH, bubbleR, optSpacing, qNumOff, bubStartOff, dividers }
        };
      }

      if (tpl === "upsc_minimal") {
        // UPSC / BPSC Split-Band Flat Sheet (Top Q.1–50 in 5×10 + Bottom Q.51–100 in 5×10)
        const qrBox = { x: 794, y: 140, size: 108 };
        const qrCropPrimary = { x: 778, y: 128, w: 140, h: 134 };
        const qrCropWide = { x: 746, y: 114, w: 184, h: 168 };
        const setBubbles = this.ALL_SETS.map((letter, i) => ({
          letter,
          cx: 532 + (i % 5) * 78,
          cy: i < 5 ? 316 : 356,
          r: 12.0
        }));
        const gridLeft = 90, gridRight = 910, gridWidth = gridRight - gridLeft; // 820
        const bodyTop = 474, bodyBottom = 1234;
        const isSplit = maxQ > 50;
        const cols = maxQ <= 20 ? 2 : 5;
        const rowsPerCol = 10;
        const rowH = isSplit ? 34.5 : 68;
        const bubbleR = maxQ <= 20 ? 14.0 : (isSplit ? 10.2 : 12.0);
        const optSpacing = maxQ <= 20 ? 66 : 29;
        const qNumOff = maxQ <= 20 ? 50 : 20;
        const bubStartOff = maxQ <= 20 ? 145 : 54.5;
        const band2Top = 889;
        const colWidth = gridWidth / cols;
        const dividers = Array.from({ length: cols + 1 }, (_, c) => Math.round(gridLeft + c * colWidth));
        const questions = [];
        for (let q = 1; q <= maxQ; q++) {
          const band = (isSplit && q > 50) ? 1 : 0;
          const idxInBand = band === 1 ? (q - 51) : (q - 1);
          const col = Math.floor(idxInBand / rowsPerCol);
          const row = idxInBand % rowsPerCol;
          const colStartX = gridLeft + col * colWidth;
          const bStartX = colStartX + bubStartOff;
          const cy = (band === 0 ? bodyTop : band2Top) + row * rowH + rowH / 2;
          questions.push({
            qNum: q, band, col, row, colStartX, qNumX: colStartX + qNumOff, cy, r: bubbleR,
            options: ["A", "B", "C", "D"].map((lt, o) => ({ letter: lt, cx: bStartX + o * optSpacing, cy, r: bubbleR }))
          });
        }
        return {
          templateId: "upsc_minimal", width: W, height: H, corners, qrBox, qrCropPrimary, qrCropWide, setBubbles, questions,
          grid: { left: gridLeft, right: gridRight, width: gridWidth, bodyTop, bodyBottom, band2Top, isSplit, cols, rowsPerCol, colWidth, rowH, bubbleR, optSpacing, qNumOff, bubStartOff, dividers }
        };
      }

      // ssc_dual — SSC / Railway / Banking Flat Ultra-Clean Ledger (4×25 Zebra)
      const qrBox = { x: 794, y: 146, size: 108 };
      const qrCropPrimary = { x: 778, y: 132, w: 140, h: 136 };
      const qrCropWide = { x: 746, y: 118, w: 184, h: 170 };
      const setBubbles = this.ALL_SETS.map((letter, i) => ({
        letter,
        cx: 304 + i * 62,
        cy: 321,
        r: 12.5
      }));
      const gridLeft = 90, gridRight = 910, gridWidth = gridRight - gridLeft; // 820
      const bodyTop = 438, bodyBottom = 1250;
      let cols = 4, rowsPerCol = 25, bubbleR = 10.4, optSpacing = 36, qNumOff = 24, bubStartOff = 68, rowH = 32;
      if (maxQ <= 20) {
        cols = 2; rowsPerCol = 10; bubbleR = 14.0; optSpacing = 66; qNumOff = 50; bubStartOff = 145; rowH = 74;
      } else if (maxQ <= 50) {
        cols = 2; rowsPerCol = 25; bubbleR = 11.2; optSpacing = 66; qNumOff = 50; bubStartOff = 145; rowH = 32;
      } else if (maxQ <= 75) {
        cols = 3; rowsPerCol = 25; bubbleR = 10.6; optSpacing = 45; qNumOff = 34; bubStartOff = 92; rowH = 32;
      }
      const colWidth = gridWidth / cols;
      const dividers = Array.from({ length: cols + 1 }, (_, c) => Math.round(gridLeft + c * colWidth));
      const questions = [];
      for (let q = 1; q <= maxQ; q++) {
        const col = Math.floor((q - 1) / rowsPerCol);
        const row = (q - 1) % rowsPerCol;
        const colStartX = gridLeft + col * colWidth;
        const bStartX = colStartX + bubStartOff;
        const cy = bodyTop + row * rowH + rowH / 2;
        questions.push({
          qNum: q, col, row, colStartX, qNumX: colStartX + qNumOff, cy, r: bubbleR,
          options: ["A", "B", "C", "D"].map((lt, o) => ({ letter: lt, cx: bStartX + o * optSpacing, cy, r: bubbleR }))
        });
      }
      return {
        templateId: "ssc_dual", width: W, height: H, corners, qrBox, qrCropPrimary, qrCropWide, setBubbles, questions,
        grid: { left: gridLeft, right: gridRight, width: gridWidth, bodyTop, bodyBottom, cols, rowsPerCol, colWidth, rowH, bubbleR, optSpacing, qNumOff, bubStartOff, dividers }
      };
    }

    if (tpl === "apex_grid") {
      // APEX MODERN MATRIX (2026 UNIQUE FULL-WIDTH ARCHITECTURE)
      // Same 4 optical corners & 44 side timing tracks as BSEB Pro for instant camera lock,
      // but horizontal Set Code A–J strip unlocks the ENTIRE 820px width for extra-spacious bubbles!
      const corners = [
        { x: 63, y: 63 },
        { x: 937, y: 63 },
        { x: 937, y: 1351 },
        { x: 63, y: 1351 }
      ];

      const qrBox = { x: 794, y: 180, size: 108 };
      const qrCropPrimary = { x: 778, y: 166, w: 140, h: 136 };
      const qrCropWide = { x: 746, y: 150, w: 184, h: 170 };

      // Full-width horizontal Set Code A–J selector bar (y: 400..464)
      const setBubbles = this.ALL_SETS.map((letter, i) => ({
        letter,
        cx: 304 + i * 62,
        cy: 439,
        r: 13.5
      }));

      // Full-width Answer Bubble Matrix (x: 90..910, width: 820; body y: 536..1244, height: 708)
      const gridLeft = 90;
      const gridRight = 910;
      const gridWidth = gridRight - gridLeft; // 820
      const bodyTop = 536;
      const bodyBottom = 1244;

      let cols = 5, rowsPerCol = 20, bubbleR = 10.2, optSpacing = 29, qNumOff = 20, bubStartOff = 54.5, rowH = 35;
      if (maxQ <= 20) {
        cols = 2; rowsPerCol = 10; bubbleR = 14.0; optSpacing = 66; qNumOff = 50; bubStartOff = 145; rowH = 69;
      } else if (maxQ <= 50) {
        cols = 3; rowsPerCol = 17; bubbleR = 12.0; optSpacing = 45; qNumOff = 34; bubStartOff = 92; rowH = 41;
      } else if (maxQ <= 80) {
        cols = 4; rowsPerCol = 20; bubbleR = 10.6; optSpacing = 36; qNumOff = 24; bubStartOff = 68; rowH = 35;
      } else {
        cols = 5; rowsPerCol = 20; bubbleR = 10.2; optSpacing = 29; qNumOff = 20; bubStartOff = 54.5; rowH = 35;
      }

      const colWidth = gridWidth / cols;
      const dividers = [];
      for (let c = 0; c <= cols; c++) {
        dividers.push(Math.round(gridLeft + c * colWidth));
      }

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
        templateId: "apex_grid",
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
          bubStartOff,
          dividers
        }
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
    const examSubtitle = String(opts.examSubtitle || "OMR ANSWER SHEET").trim();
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
    drawCredCell(tblL, z2Top, tblW, rowH2, "1. Name of Candidate:", isBlank ? "" : String(student?.name || "").toUpperCase(), isBlank);
    // Row 2: 2. Roll Code / Batch | 3. Roll Number
    const halfW = tblW / 2;
    drawCredCell(tblL, z2Top + rowH2, halfW, rowH2, "2. Roll Code / Batch:", batchName, isBlank && !batchName);
    drawCredCell(tblL + halfW, z2Top + rowH2, halfW, rowH2, "3. Roll Number:", rollNoVal, isBlank);
    // Row 3: 4. Subject Code | 5. Subject
    drawCredCell(tblL, z2Top + 2 * rowH2, halfW, rowH2, "4. Subject Code:", subjectCode, !subjectCode);
    drawCredCell(tblL + halfW, z2Top + 2 * rowH2, halfW, rowH2, "5. Subject:", subject.toUpperCase(), !subject);
    // Row 4: 6. Registration No | 7. Shift
    drawCredCell(tblL, z2Top + 3 * rowH2, halfW, rowH2, "6. Registration No.:", regNoVal, isBlank);
    drawCredCell(tblL + halfW, z2Top + 3 * rowH2, halfW, rowH2, "7. Shift:", shift.toUpperCase(), false);
    // Row 5: 8. Exam Date | Room / Seat No.
    drawCredCell(tblL, z2Top + 4 * rowH2, halfW, rowH2, "8. Exam Date:", dateVal, !dateVal);
    drawCredCell(tblL + halfW, z2Top + 4 * rowH2, halfW, rowH2, "Room / Seat:", roomSeat, !roomSeat);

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
      ctx.fillText("PASSPORT", phX + phW / 2, phY + phH / 2 - 9);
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
    ctx.fillText(`TOTAL MARKS: ${totalMarks}   |   Qs: ${maxQ}`, 672 + 118, 299);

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
    ctx.fillText("9. Question Booklet Serial No.", z3c1X + 8, z3Top + 12.5);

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
    ctx.fillText("Name of Examination Centre", z3c1X + 8, cenY + 11.5);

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
    ctx.fillText("Marking Method", z3c2X + z3c2W / 2, z3Top + 12.5);

    // Row 1: CORRECT METHOD
    const corY = z3Top + 48;
    ctx.fillStyle = "#15803d";
    ctx.font = `700 10.5px ${sansDisplay}`;
    ctx.textAlign = "left";
    ctx.fillText("CORRECT:", z3c2X + 12, corY);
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
    ctx.fillText("WRONG:", z3c2X + 12, wrgY);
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
    ctx.fillText("Darken the full circle completely.", z3c2X + z3c2W / 2, z3Top + 114);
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
      ctx.fillText(enLabel, z3c3X + z3c3W / 2, y + sigH - 10.5, z3c3W - 10);
    };

    drawSigBox(z3Top, "", "Candidate Signature");
    drawSigBox(z3Top + sigH + 6, "", "Invigilator Signature");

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
    ctx.fillText("10. Question Paper Set", setPanelX + setPanelW / 2, z4Top + 13);
    ctx.font = `700 9.5px ${sansBody}`;
    ctx.fillText("(SET CODE A–J)", setPanelX + setPanelW / 2, z4Top + 27);

    // Write-in Set Letter Box (y: 522..558)
    ctx.fillStyle = theme.labelText;
    ctx.font = `700 10.5px ${sansBody}`;
    ctx.textAlign = "left";
    ctx.fillText("Write Set:", setPanelX + 12, 540);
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
    ctx.fillText("MARKS OBTAINED", setPanelX + setPanelW / 2, exBoxY + 14.5);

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
    ctx.fillText("Examiner Signature", setPanelX + setPanelW / 2, z4Bottom - 12);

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
    ctx.fillText(`ANSWERS TO OBJECTIVE QUESTIONS (Q.1 – Q.${maxQ})`, g.left + g.width / 2, z4Top + 18.5);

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

  /* =========================================================================
     UNIFIED RENDER DISPATCHER (Routes apex_grid vs bseb_pro cleanly)
     ========================================================================= */
  async renderOmrSheet(canvas, opts = {}) {
    const tpl = this.normalizeTemplateId(opts.templateId || opts.omrTemplate || opts.templateType || "bseb_pro");
    if (tpl === "apex_grid") {
      return this.renderApexGridOmr(canvas, opts);
    }
    if (
      (tpl === "bseb_matric" || tpl === "board_press" || tpl === "bseb_official" || tpl === "nta_clean" || tpl === "upsc_minimal" || tpl === "ssc_dual") &&
      window.YouNexOmrTemplatesExtra &&
      typeof window.YouNexOmrTemplatesExtra.render === "function"
    ) {
      return window.YouNexOmrTemplatesExtra.render(this, tpl, canvas, opts);
    }
    return this.renderBsebProOmr(canvas, opts);
  },

  /* =========================================================================
     UNIQUE 2026 TEMPLATE: APEX MODERN MATRIX (FULL-WIDTH ANSWER GRID)
     - Architectural dark top command banner + white inverted serial block
     - 5-column telemetry ribbon (Subject | Code | Date | Shift | Marks/Qs)
     - Hairline modern Identity Matrix + corner-tick Photo Frame + High-Res QR
     - Full-width horizontal Set Code A–J strip unlocking 820px bubble width
     - Extra-roomy 5-row zebra answer grid with dark column range capsules
     - Official Office Evaluation Scorecard + 3-slot Signature Dock
     ========================================================================= */
  async renderApexGridOmr(canvas, opts = {}) {
    try {
      if (document.fonts && document.fonts.ready) {
        await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 900))]);
      }
    } catch (_) {}

    const W = this.SHEET_WIDTH;
    const H = this.SHEET_HEIGHT;
    const scale = Number(opts.scale || 4.0);
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.scale(scale, scale);

    const theme = this.getTheme(opts.theme || opts.omrTheme || "royal_indigo");
    const bannerFill = theme.bannerFill || theme.primary;
    const bannerSub = theme.bannerSub || "#fde68a";
    const maxQ = this.normalizeQCount(opts.numQuestions || opts.qCount || 100);
    const spec = this.getLayoutSpec("apex_grid", maxQ);

    const student = opts.student || null;
    const isBlank = !student || Boolean(opts.isBlank);
    const instName = String(opts.title || window.EduSaaS?.tenantMeta?.name || "COACHING INSTITUTE").trim();
    const examSubtitle = String(opts.examSubtitle || "APEX MODERN OMR ANSWER SHEET").trim();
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
    const qrPayload = String(opts.qrPayload || `Q|${student?.id || "BLANK"}|${serialCode}|${assignedSet}|${opts.examId || "OMR"}|A3`);
    const footerCredit = String(
      opts.footerCredit || `${instName.toUpperCase()}  •  APEX MODERN OMR SHEET  •  KEEP FLAT • NO FOLDING OR WHITENER`
    ).trim();

    const sansDisplay = "'Plus Jakarta Sans', 'Noto Sans Devanagari', sans-serif";
    const sansBody = "'DM Sans', 'Noto Sans Devanagari', sans-serif";
    const monoFont = "'JetBrains Mono', monospace";

    const innerL = 90;
    const innerR = 910;
    const innerW = innerR - innerL; // 820

    const roundRect = (x, y, w, h, r) => {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    };

    // 1. PURE WHITE A4 PAPER
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, H);

    // 2. CORNER REGISTRATION FIDUCIALS (10mm Safe Printer Inset — 34x34 Pure Black)
    const cSize = 34;
    ctx.fillStyle = theme.opticalBlack;
    spec.corners.forEach(pt => {
      ctx.fillRect(pt.x - cSize / 2, pt.y - cSize / 2, cSize, cSize);
    });

    // 3. LEFT & RIGHT OPTICAL TIMING TRACKS (44 crisp black bars)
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

    // 4. ZONE 1 — ARCHITECTURAL DARK COMMAND HEADER (x: 90..910, y: 46..136)
    const hdrY = 46, hdrH = 90;
    roundRect(innerL, hdrY, innerW, hdrH, 8);
    ctx.fillStyle = bannerFill;
    ctx.fill();

    // Subtle geometric accent diagonal stripes on right edge of dark banner (clean modern texture)
    ctx.save();
    roundRect(innerL, hdrY, innerW, hdrH, 8);
    ctx.clip();
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.beginPath();
    ctx.moveTo(640, hdrY); ctx.lineTo(740, hdrY); ctx.lineTo(685, hdrY + hdrH); ctx.lineTo(585, hdrY + hdrH);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(758, hdrY); ctx.lineTo(786, hdrY); ctx.lineTo(731, hdrY + hdrH); ctx.lineTo(703, hdrY + hdrH);
    ctx.closePath(); ctx.fill();
    // Crisp bottom accent rule on banner
    ctx.fillStyle = theme.borderLight;
    ctx.fillRect(innerL, hdrY + hdrH - 4, innerW, 4);
    ctx.restore();

    // 4a. Left White Logo Badge
    const logoX = innerL + 12, logoY = hdrY + 11, logoS = 64;
    roundRect(logoX, logoY, logoS, logoS, 8);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();

    let drewLogo = false;
    if (logoUrl) {
      const logoBmp = await this.loadSafeImage(logoUrl);
      if (logoBmp) {
        ctx.save();
        roundRect(logoX + 3, logoY + 3, logoS - 6, logoS - 6, 5);
        ctx.clip();
        const sc = Math.min((logoS - 8) / logoBmp.width, (logoS - 8) / logoBmp.height);
        const lw = logoBmp.width * sc;
        const lh = logoBmp.height * sc;
        ctx.drawImage(logoBmp, logoX + (logoS - lw) / 2, logoY + (logoS - lh) / 2, lw, lh);
        ctx.restore();
        drewLogo = true;
      }
    }
    if (!drewLogo) {
      const initials = instName.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase() || "YN";
      ctx.fillStyle = bannerFill;
      ctx.font = `800 24px ${sansDisplay}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(initials, logoX + logoS / 2, logoY + logoS / 2 + 1);
    }

    // 4b. Left-Aligned Modern Editorial Title Block (distinct from centered BSEB!)
    const titleX = logoX + logoS + 16;
    const titleMaxW = 526;
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#FFFFFF";
    this.drawFittedText(ctx, instName.toUpperCase(), titleX, hdrY + 31, titleMaxW, "800", 24, 15, sansDisplay, "left");

    ctx.fillStyle = bannerSub;
    this.drawFittedText(ctx, examSubtitle, titleX, hdrY + 56, titleMaxW, "700", 12.5, 10, sansBody, "left");

    const hdrMeta = [examName || "OFFICIAL EXAMINATION", batchName ? `BATCH: ${batchName.toUpperCase()}` : ""].filter(Boolean).join("   |   ");
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    this.drawFittedText(ctx, hdrMeta, titleX, hdrY + 74, titleMaxW, "600", 10.5, 8.5, sansBody, "left");

    // 4c. Right Inverted White Serial Block
    const srW = 160, srH = 66, srX = innerR - srW - 12, srY = hdrY + 10;
    roundRect(srX, srY, srW, srH, 6);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();

    ctx.fillStyle = theme.mutedText;
    ctx.font = `800 8.5px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("OMR SHEET SERIAL NO.", srX + srW / 2, srY + 12);

    ctx.fillStyle = theme.opticalBlack;
    this.drawFittedText(ctx, serialCode, srX + srW / 2, srY + 34, srW - 14, "800", 19, 12, monoFont, "center");

    const srSub = isBlank
      ? "WRITABLE BLANK"
      : [assignedSet ? `SET-${assignedSet}` : "", genderLabel ? genderLabel.toUpperCase() : ""].filter(Boolean).join(" • ") || "VERIFIED COPY";
    ctx.fillStyle = theme.primary;
    ctx.fillRect(srX + 14, srY + 47, srW - 28, 1);
    ctx.fillStyle = theme.labelText;
    this.drawFittedText(ctx, srSub, srX + srW / 2, srY + 57, srW - 12, "700", 8.8, 7.5, sansBody, "center");

    // 5. ZONE 1B — 5-COLUMN EXAM TELEMETRY RIBBON (y: 142..168)
    const telY = 142, telH = 26;
    ctx.fillStyle = theme.subHeaderFill;
    ctx.fillRect(innerL, telY, innerW, telH);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(innerL, telY, innerW, telH);

    const dateVal = examDate
      ? (window.EduSaaS?.formatDMY ? window.EduSaaS.formatDMY(examDate).replace(/-/g, "/") : examDate)
      : (isBlank ? "____/____/20__" : (window.EduSaaS?.formatDMY ? window.EduSaaS.formatDMY(window.EduSaaS.today()).replace(/-/g, "/") : ""));

    const telItems = [
      { k: "SUBJECT", v: subject ? subject.toUpperCase() : "________________", w: 224 },
      { k: "CODE", v: subjectCode || "___", w: 108 },
      { k: "EXAM DATE", v: dateVal || "____/____/20__", w: 156 },
      { k: "SHIFT", v: shift.toUpperCase() || "FIRST", w: 118 },
      { k: "MARKS / Qs", v: `${totalMarks} M  •  ${maxQ} Qs`, w: 214 }
    ];
    let tx = innerL;
    telItems.forEach((it, idx) => {
      if (idx > 0) {
        ctx.strokeStyle = theme.borderLight;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tx, telY + 3);
        ctx.lineTo(tx, telY + telH - 3);
        ctx.stroke();
      }
      ctx.fillStyle = theme.mutedText;
      ctx.font = `800 8.5px ${sansDisplay}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(it.k + ":", tx + 8, telY + telH / 2);
      const kw = ctx.measureText(it.k + ":").width;
      ctx.fillStyle = theme.dataText;
      this.drawFittedText(ctx, it.v, tx + 13 + kw, telY + telH / 2, it.w - kw - 20, "700", 11, 8.5, sansDisplay, "left");
      tx += it.w;
    });

    // 6. ZONE 2 — MODERN STACKED IDENTITY MATRIX + PHOTO + HIGH-RES QR (y: 174..304)
    const z2Y = 174, z2H = 130;
    const idX = innerL, idW = 576; // 90..666

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(idX, z2Y, idW, z2H);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(idX, z2Y, idW, z2H);

    // Subtle left accent bar on identity box
    ctx.fillStyle = bannerFill;
    ctx.fillRect(idX, z2Y, 4, z2H);

    const drawStackedField = (x, y, w, h, label, value, writableBlank, valSize = 14) => {
      ctx.strokeStyle = theme.borderLight;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x + w, y + h);
      ctx.moveTo(x + w, y);
      ctx.lineTo(x + w, y + h);
      ctx.stroke();

      ctx.fillStyle = theme.labelText;
      ctx.font = `700 8.5px ${sansDisplay}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(label.toUpperCase(), x + 10, y + 6, w - 16);

      if (writableBlank || !value) {
        ctx.save();
        ctx.strokeStyle = theme.borderLight;
        ctx.setLineDash([2.5, 2.5]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 10, y + h - 9);
        ctx.lineTo(x + w - 10, y + h - 9);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = theme.dataText;
        ctx.textBaseline = "middle";
        this.drawFittedText(ctx, value, x + 10, y + h - 15, w - 18, "800", valSize, 9.5, sansDisplay, "left");
      }
    };

    const r1H = 44, r2H = 43, r3H = 43;
    const rollNoVal = isBlank ? "" : String(student?.admNo || student?.rollNo || "");
    const regNoVal = isBlank ? "" : String(student?.regNo || (student?._serialNum ? `2651${String(student._serialNum).padStart(4, "0")}` : ""));

    // Row 1: Full-width Candidate Name
    drawStackedField(idX + 4, z2Y, idW - 4, r1H, "1. Candidate Name", isBlank ? "" : String(student?.name || "").toUpperCase(), isBlank, 16);
    // Row 2: Roll No | Batch | Registration No
    const w3 = (idW - 4) / 3;
    drawStackedField(idX + 4, z2Y + r1H, w3, r2H, "2. Roll Number", rollNoVal, isBlank, 13.5);
    drawStackedField(idX + 4 + w3, z2Y + r1H, w3, r2H, "3. Batch / Class", batchName, isBlank && !batchName, 12.5);
    drawStackedField(idX + 4 + w3 * 2, z2Y + r1H, w3, r2H, "4. Registration No.", regNoVal, isBlank, 13);
    // Row 3: Examination Name | Exam Centre | Room / Seat
    const wEx = 286, wCen = 186, wSeat = (idW - 4) - wEx - wCen;
    drawStackedField(idX + 4, z2Y + r1H + r2H, wEx, r3H, "5. Examination", examName, !examName, 12);
    drawStackedField(idX + 4 + wEx, z2Y + r1H + r2H, wCen, r3H, "6. Exam Centre", examCenter, !examCenter, 12);
    drawStackedField(idX + 4 + wEx + wCen, z2Y + r1H + r2H, wSeat, r3H, "Room / Seat", roomSeat, !roomSeat, 12);

    // 6b. Corner-Tick Passport Photo Frame (x: 676..776, y: 174..304)
    const phX = 676, phY = z2Y, phW = 100, phH = z2H;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(phX, phY, phW, phH);
    ctx.strokeStyle = theme.borderLight;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(phX, phY, phW, phH);

    // Architectural corner ticks around photo box
    const tL = 12;
    ctx.strokeStyle = bannerFill;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(phX, phY + tL); ctx.lineTo(phX, phY); ctx.lineTo(phX + tL, phY);
    ctx.moveTo(phX + phW - tL, phY); ctx.lineTo(phX + phW, phY); ctx.lineTo(phX + phW, phY + tL);
    ctx.moveTo(phX, phY + phH - tL); ctx.lineTo(phX, phY + phH); ctx.lineTo(phX + tL, phY + phH);
    ctx.moveTo(phX + phW - tL, phY + phH); ctx.lineTo(phX + phW, phY + phH); ctx.lineTo(phX + phW, phY + phH - tL);
    ctx.stroke();

    let drewPhoto = false;
    if (!isBlank && student?.photoUrl) {
      const pBmp = await this.loadSafeImage(student.photoUrl);
      if (pBmp) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(phX + 3, phY + 3, phW - 6, phH - 6);
        ctx.clip();
        this.drawImageCover(ctx, pBmp, phX + 3, phY + 3, phW - 6, phH - 6);
        ctx.restore();
        drewPhoto = true;
      }
    }
    if (!drewPhoto) {
      // Minimal silhouette icon + clean caption
      ctx.fillStyle = theme.subHeaderFill;
      ctx.beginPath();
      ctx.arc(phX + phW / 2, phY + 46, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(phX + phW / 2, phY + 86, 26, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = theme.mutedText;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `800 9.5px ${sansDisplay}`;
      ctx.fillText("PASTE PHOTO", phX + phW / 2, phY + phH - 22);
      ctx.font = `600 8px ${sansBody}`;
      ctx.fillText("Passport Size", phX + phW / 2, phY + phH - 10);
    }

    // 6c. High-Res QR Verification Module (x: 786..910, y: 174..304 -> QR at 794, 180, 108)
    const qrWrapX = 786, qrWrapY = z2Y, qrWrapW = 124, qrWrapH = z2H;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(qrWrapX, qrWrapY, qrWrapW, qrWrapH);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(qrWrapX, qrWrapY, qrWrapW, qrWrapH);

    const qrImg = await this.generateQrImage(qrPayload, spec.qrBox.size);
    if (qrImg) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(qrImg, spec.qrBox.x, spec.qrBox.y, spec.qrBox.size, spec.qrBox.size);
      ctx.imageSmoothingEnabled = true;
    } else {
      ctx.strokeStyle = theme.opticalBlack;
      ctx.strokeRect(spec.qrBox.x + 10, spec.qrBox.y + 10, spec.qrBox.size - 20, spec.qrBox.size - 20);
      ctx.fillStyle = theme.opticalBlack;
      ctx.font = `700 12px ${monoFont}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("QR", spec.qrBox.x + spec.qrBox.size / 2, spec.qrBox.y + spec.qrBox.size / 2);
    }
    ctx.fillStyle = theme.labelText;
    ctx.font = `800 8.5px ${monoFont}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("QR SCAN VERIFY", qrWrapX + qrWrapW / 2, qrWrapY + qrWrapH - 8);

    // 7. ZONE 3 — BOOKLET SERIAL (10 BOXES) + VISUAL MARKING GUIDE (y: 312..392)
    const z3Y = 312, z3H = 80;

    // 7a. Left: 10-Digit Booklet Serial Box (x: 90..418, w: 328)
    const bkX = innerL, bkW = 328;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(bkX, z3Y, bkW, z3H);
    ctx.fillStyle = theme.subHeaderFill;
    ctx.fillRect(bkX, z3Y, bkW, 21);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(bkX, z3Y, bkW, z3H);
    ctx.beginPath();
    ctx.moveTo(bkX, z3Y + 21);
    ctx.lineTo(bkX + bkW, z3Y + 21);
    ctx.stroke();

    ctx.fillStyle = theme.headerText;
    ctx.font = `800 9.5px ${sansDisplay}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("7. QUESTION BOOKLET SERIAL NO.", bkX + 10, z3Y + 11);

    const bw10 = 26, bh10 = 28, bg10 = 4.5;
    const bsx = bkX + (bkW - (10 * bw10 + 9 * bg10)) / 2;
    const bsy = z3Y + 30;
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.2;
    for (let b = 0; b < 10; b++) {
      roundRect(bsx + b * (bw10 + bg10), bsy, bw10, bh10, 3);
      ctx.stroke();
    }
    ctx.fillStyle = theme.mutedText;
    ctx.font = `600 8.2px ${sansBody}`;
    ctx.textAlign = "center";
    ctx.fillText("Copy exact digits from question paper cover", bkX + bkW / 2, z3Y + 70);

    // 7b. Right: Sleek Horizontal Marking Guide + Pen Rules (x: 428..910, w: 482)
    const mgX = 428, mgW = 482;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(mgX, z3Y, mgW, z3H);
    ctx.fillStyle = theme.subHeaderFill;
    ctx.fillRect(mgX, z3Y, mgW, 21);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(mgX, z3Y, mgW, z3H);
    ctx.beginPath();
    ctx.moveTo(mgX, z3Y + 21);
    ctx.lineTo(mgX + mgW, z3Y + 21);
    ctx.stroke();

    ctx.fillStyle = theme.headerText;
    ctx.font = `800 9.5px ${sansDisplay}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("INSTRUCTIONS & OPTICAL MARKING GUIDE", mgX + 10, z3Y + 11);

    // Divider between visual bubbles and concise rules
    ctx.strokeStyle = theme.borderLight;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(mgX + 242, z3Y + 28);
    ctx.lineTo(mgX + 242, z3Y + z3H - 8);
    ctx.stroke();

    // Correct row
    const cRowY = z3Y + 38;
    ctx.fillStyle = "#15803d";
    ctx.font = `800 9.5px ${sansDisplay}`;
    ctx.textAlign = "left";
    ctx.fillText("✓ CORRECT:", mgX + 12, cRowY);
    for (let k = 0; k < 4; k++) {
      const bx = mgX + 112 + k * 27;
      ctx.beginPath();
      ctx.arc(bx, cRowY, 8.5, 0, Math.PI * 2);
      if (k === 2) {
        ctx.fillStyle = theme.opticalBlack;
        ctx.fill();
      } else {
        ctx.strokeStyle = theme.bubbleStroke;
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
    }

    // Wrong row
    const wRowY = z3Y + 63;
    ctx.fillStyle = "#b91c1c";
    ctx.font = `800 9.5px ${sansDisplay}`;
    ctx.textAlign = "left";
    ctx.fillText("✕ WRONG:", mgX + 12, wRowY);
    for (let k = 0; k < 4; k++) {
      const bx = mgX + 112 + k * 27;
      ctx.beginPath();
      ctx.arc(bx, wRowY, 8.5, 0, Math.PI * 2);
      ctx.strokeStyle = theme.bubbleStroke;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.strokeStyle = theme.opticalBlack;
      ctx.fillStyle = theme.opticalBlack;
      ctx.lineWidth = 1.5;
      if (k === 0) {
        ctx.beginPath();
        ctx.moveTo(bx - 4, wRowY); ctx.lineTo(bx - 1, wRowY + 4); ctx.lineTo(bx + 5, wRowY - 4);
        ctx.stroke();
      } else if (k === 1) {
        ctx.beginPath();
        ctx.moveTo(bx - 4, wRowY - 4); ctx.lineTo(bx + 4, wRowY + 4);
        ctx.moveTo(bx + 4, wRowY - 4); ctx.lineTo(bx - 4, wRowY + 4);
        ctx.stroke();
      } else if (k === 2) {
        ctx.beginPath();
        ctx.arc(bx, wRowY, 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(bx, wRowY, 8.5, -Math.PI / 2, Math.PI / 2);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Pen rules (right side of instructions box)
    ctx.fillStyle = theme.dataText;
    ctx.font = `600 9.2px ${sansBody}`;
    ctx.textAlign = "left";
    ctx.fillText("• Use Blue / Black Ball Point Pen only.", mgX + 254, z3Y + 35);
    ctx.fillText("• Darken only ONE bubble per question.", mgX + 254, z3Y + 51);
    ctx.fillText("• Do NOT fold, staple, or use whitener.", mgX + 254, z3Y + 67);

    // 8. ZONE 4 — FULL-WIDTH HORIZONTAL SET CODE A–J BAR (y: 400..464)
    // This horizontal layout frees the entire 820px width for giant, spacious answer bubbles!
    const setY = 400, setH = 64;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(innerL, setY, innerW, setH);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(innerL, setY, innerW, setH);

    // Left dark title block
    ctx.fillStyle = bannerFill;
    ctx.fillRect(innerL, setY, 126, setH);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `800 12.5px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("8. SET CODE", innerL + 63, setY + 21);
    ctx.fillStyle = bannerSub;
    ctx.font = `700 9.2px ${sansBody}`;
    ctx.fillText("SET SERIES (A–J)", innerL + 63, setY + 38);
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.font = `600 8px ${sansBody}`;
    ctx.fillText("Fill ONLY 1 Bubble", innerL + 63, setY + 52);

    // Write-in Set Box
    const wsX = innerL + 136, wsY = setY + 18, wsW = 42, wsH = 38;
    ctx.fillStyle = theme.labelText;
    ctx.font = `800 8px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.fillText("WRITE", wsX + wsW / 2, setY + 10);
    roundRect(wsX, wsY, wsW, wsH, 4);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (filledSet) {
      ctx.fillStyle = theme.opticalBlack;
      ctx.font = `800 20px ${monoFont}`;
      ctx.fillText(filledSet, wsX + wsW / 2, wsY + wsH / 2 + 1);
    }

    // Subtle divider between write-in box and horizontal bubbles
    ctx.strokeStyle = theme.borderLight;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(innerL + 188, setY + 8);
    ctx.lineTo(innerL + 188, setY + setH - 8);
    ctx.stroke();

    // Horizontal A–J Bubbles (exact spec.setBubbles!)
    spec.setBubbles.forEach((sb, idx) => {
      if (idx % 2 === 1) {
        const bandL = sb.cx - 31;
        const bandR = idx === spec.setBubbles.length - 1 ? innerR - 1 : sb.cx + 31;
        ctx.fillStyle = theme.bandTint;
        ctx.fillRect(bandL, setY + 1.5, bandR - bandL, setH - 3);
      }

      // Permanent top letter tag (stays visible even after student blacks out the bubble!)
      ctx.fillStyle = theme.headerText;
      ctx.font = `800 10.5px ${monoFont}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(sb.letter, sb.cx, setY + 13);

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
        ctx.font = `700 11.5px ${sansDisplay}`;
        ctx.fillText(sb.letter, sb.cx, sb.cy + 0.5);
      }
    });

    // 9. ZONE 5 — FULL-WIDTH PRECISION ANSWER MATRIX (x: 90..910, y: 474..1244)
    const g = spec.grid;
    const gridTop = 474;
    const gridH = g.bodyBottom - gridTop; // 770
    const capH = 32;  // 474..506
    const subH = 30;  // 506..536

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(g.left, gridTop, g.width, gridH);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(g.left, gridTop, g.width, gridH);

    // Column Header Capsules + Sub-Headers + 5-Row Zebra Tracks
    const optLetters = ["A", "B", "C", "D"];
    for (let c = 0; c < g.cols; c++) {
      const colStartX = g.left + c * g.colWidth;
      const colStartQ = c * g.rowsPerCol + 1;
      if (colStartQ > maxQ) break;
      const colEndQ = Math.min(maxQ, (c + 1) * g.rowsPerCol);

      // Dark accent column header bar (unique Apex Grid look!)
      ctx.fillStyle = bannerFill;
      ctx.fillRect(colStartX + (c > 0 ? 1 : 0), gridTop, g.colWidth - (c > 0 ? 1 : 0), capH);

      // Subtle white separator inside dark capsule bar
      if (c > 0) {
        ctx.strokeStyle = "rgba(255,255,255,0.45)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(colStartX, gridTop + 4);
        ctx.lineTo(colStartX, gridTop + capH - 4);
        ctx.stroke();
      }

      const rangeText = `Q.${String(colStartQ).padStart(2, "0")} — ${String(colEndQ).padStart(2, "0")}`;
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `800 12px ${monoFont}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(rangeText, colStartX + g.colWidth / 2, gridTop + capH / 2 + 0.5);

      // Sub-header row (#  A  B  C  D)
      ctx.fillStyle = theme.headerFill;
      ctx.fillRect(colStartX + (c > 0 ? 1 : 0), gridTop + capH, g.colWidth - (c > 0 ? 1 : 0), subH);
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(colStartX, g.bodyTop);
      ctx.lineTo(colStartX + g.colWidth, g.bodyTop);
      ctx.stroke();

      ctx.fillStyle = theme.headerText;
      ctx.font = `800 12px ${sansDisplay}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Q#", colStartX + g.qNumOff, gridTop + capH + subH / 2 + 0.5);
      for (let o = 0; o < 4; o++) {
        ctx.fillText(optLetters[o], colStartX + g.bubStartOff + o * g.optSpacing, gridTop + capH + subH / 2 + 0.5);
      }

      // Alternating 5-row soft tint tracks + crisp group separator lines
      const rowsInCol = Math.min(g.rowsPerCol, maxQ - colStartQ + 1);
      for (let r = 0; r < rowsInCol; r++) {
        const ry = g.bodyTop + r * g.rowH;
        if (Math.floor(r / 5) % 2 === 1) {
          ctx.fillStyle = theme.bandTint;
          ctx.fillRect(colStartX + 1, ry, g.colWidth - 2, g.rowH);
        }
        if (r > 0 && r % 5 === 0) {
          ctx.strokeStyle = theme.borderLight;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(colStartX + 4, ry);
          ctx.lineTo(colStartX + g.colWidth - 4, ry);
          ctx.stroke();
        } else if (r > 0) {
          // Ultra-subtle dashed row guide between question rows for zero mis-row errors
          ctx.save();
          ctx.strokeStyle = theme.borderLight;
          ctx.globalAlpha = 0.35;
          ctx.setLineDash([2, 3]);
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(colStartX + 34, ry);
          ctx.lineTo(colStartX + g.colWidth - 8, ry);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Crisp optical vertical column divider (used by scanner grid-line lock!)
      if (c > 0) {
        ctx.strokeStyle = theme.border;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(colStartX, gridTop + capH);
        ctx.lineTo(colStartX, g.bodyBottom);
        ctx.stroke();
      }
    }

    // Draw every question number & extra-roomy A–D bubble using exact spec.questions coordinates
    const qFontSize = maxQ <= 20 ? 17 : (maxQ <= 50 ? 14.5 : 13);
    const bubLetterSize = maxQ <= 20 ? 13 : (maxQ <= 50 ? 11.5 : 10.5);

    spec.questions.forEach(q => {
      // Bold Q number with crisp tabular spacing
      ctx.fillStyle = theme.dataText;
      ctx.font = `800 ${qFontSize}px ${monoFont}`;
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
          ctx.lineWidth = 1.35;
          ctx.stroke();
          ctx.fillStyle = theme.bubbleLetter;
          ctx.font = `700 ${bubLetterSize}px ${sansDisplay}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(opt.letter, opt.cx, opt.cy + 0.5);
        }
      });
    });

    // 10. ZONE 6 — EVALUATION SCORECARD & 3-SLOT SIGNATURE DOCK (y: 1254..1326)
    const ftY = 1254, ftH = 72;

    // 10a. Left Scorecard (x: 90..480, w: 390)
    const scX = innerL, scW = 390;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(scX, ftY, scW, ftH);
    ctx.fillStyle = theme.headerFill;
    ctx.fillRect(scX, ftY, scW, 19);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(scX, ftY, scW, ftH);
    ctx.beginPath();
    ctx.moveTo(scX, ftY + 19);
    ctx.lineTo(scX + scW, ftY + 19);
    ctx.stroke();

    ctx.fillStyle = theme.headerText;
    ctx.font = `800 8.8px ${sansDisplay}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("FOR OFFICE / EXAMINER EVALUATION USE ONLY", scX + scW / 2, ftY + 10);

    const scCols = [
      { label: "ATTEMPTED", w: 92 },
      { label: "CORRECT (+)", w: 96 },
      { label: "WRONG (−)", w: 92 },
      { label: `TOTAL / ${totalMarks}`, w: 110, highlight: true }
    ];
    let sx = scX;
    scCols.forEach((col, i) => {
      if (col.highlight) {
        ctx.fillStyle = theme.subHeaderFill;
        ctx.fillRect(sx + 1, ftY + 20, col.w - 2, ftH - 21);
      }
      if (i > 0) {
        ctx.strokeStyle = theme.borderLight;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx, ftY + 19);
        ctx.lineTo(sx, ftY + ftH);
        ctx.stroke();
      }
      ctx.fillStyle = theme.labelText;
      ctx.font = `800 8.2px ${sansDisplay}`;
      ctx.textAlign = "center";
      ctx.fillText(col.label, sx + col.w / 2, ftY + 31);
      sx += col.w;
    });

    // 10b. Right 3-Slot Official Signature Dock (x: 492..910, w: 418)
    const sgX = 492, sgW = 418;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(sgX, ftY, sgW, ftH);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(sgX, ftY, sgW, ftH);

    const sgSlotW = sgW / 3;
    const sgLabels = [
      ["CANDIDATE SIGN", "Full Signature"],
      ["INVIGILATOR SIGN", "Room Invigilator"],
      ["EXAMINER SIGN", "Evaluator Signature"]
    ];
    sgLabels.forEach((pair, i) => {
      const slotX = sgX + i * sgSlotW;
      if (i > 0) {
        ctx.strokeStyle = theme.borderLight;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(slotX, ftY);
        ctx.lineTo(slotX, ftY + ftH);
        ctx.stroke();
      }
      ctx.fillStyle = theme.subHeaderFill;
      ctx.fillRect(slotX + 1, ftY + ftH - 23, sgSlotW - 2, 22);
      ctx.strokeStyle = theme.borderLight;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(slotX, ftY + ftH - 23);
      ctx.lineTo(slotX + sgSlotW, ftY + ftH - 23);
      ctx.stroke();

      ctx.fillStyle = theme.headerText;
      ctx.font = `800 8.2px ${sansDisplay}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(pair[0], slotX + sgSlotW / 2, ftY + ftH - 16);
      ctx.fillStyle = theme.mutedText;
      ctx.font = `600 7.6px ${sansBody}`;
      ctx.fillText(pair[1], slotX + sgSlotW / 2, ftY + ftH - 7.5);
    });

    // 11. CLEAN WHITE-LABEL BOTTOM CREDIT LINE (Centered between bottom fiducials)
    ctx.fillStyle = theme.mutedText;
    ctx.textBaseline = "middle";
    this.drawFittedText(ctx, footerCredit, W / 2, 1356, 780, "700", 10, 8, sansDisplay, "center");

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
