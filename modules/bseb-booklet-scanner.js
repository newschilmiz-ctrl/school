/* ============================================================================
   YOUNEX BSEB उत्तरपुस्तिका OPTICAL, QR & CODE-39 BARCODE SCANNER (v1.0)
   Dedicated Scanner for BSEB-Style 3-Part Subjective Answer Booklets:
   1. Real ISO-18004 QR Code Decoder (Student Foil / Full Cover — multi-pass jsQR
      + native BarcodeDetector + Html5Qrcode fallback)
   2. Real Pure-JS ISO/IEC 16388 Code-39 Optical Barcode Reader (works on ALL 3
      cut sections — Part-1, Part-2 Award-Sheet, Part-3 Foil — forward & 180°)
   3. Real Optical OMR Marks Bubble Reader (4-Corner Fiducial Lock + Homography
      Warp + Part-2 Award-Sheet 10s/1s Bubble Fill Analysis with Visual Overlay)
   4. Full-Screen Rear HD Live Camera Scanner (Flashlight, Beep, Rapid Batch)
   5. Built-in Test Filled Award-Sheet PNG Generator for instant verification
   ============================================================================ */

window.YouNexBsebScanner = {
  // Inverted ISO Code-39 lookup table built lazily from YouNexBsebBooklet.CODE39_MAP
  _code39Rev: null,
  _audioCtx: null,

  // Live Camera Overlay State (OMR-Grade AR + 3-Frame Stability Lock)
  cam: {
    isOpen: false,
    stream: null,
    videoTrack: null,
    facingMode: "environment",
    torchOn: false,
    torchSupported: false,
    autoScan: true,
    continuousMode: false,
    busy: false,
    cooldownUntil: 0,
    loopTimer: null,
    sessionCount: 0,
    lastCorners: null,
    steadyFrames: [],
    REQUIRED_STEADY: 3,
    options: {}
  },

  CODE39_FALLBACK: {
    "0": "nnnwwnwnn", "1": "wnnwnnnnw", "2": "nnwwnnnnw", "3": "wnwwnnnnn",
    "4": "nnnwwnnnw", "5": "wnnwwnnnn", "6": "nnwwwnnnn", "7": "nnnwnnwnw",
    "8": "wnnwnnwnn", "9": "nnwwnnwnn", "A": "wnnnnwnnw", "B": "nnwnnwnnw",
    "C": "wnwnnwnnn", "D": "nnnnwwnnw", "E": "wnnnwwnnn", "F": "nnwnwwnnn",
    "G": "nnnnnwwnw", "H": "wnnnnwwnn", "I": "nnwnnwwnn", "J": "nnnnwwwnn",
    "K": "wnnnnnnww", "L": "nnwnnnnww", "M": "wnwnnnnwn", "N": "nnnnwnnww",
    "O": "wnnnwnnwn", "P": "nnwnwnnwn", "Q": "nnnnnnwww", "R": "wnnnnnwwn",
    "S": "nnwnnnwwn", "T": "nnnnwnwwn", "U": "wwnnnnnnw", "V": "nwwnnnnnw",
    "W": "wwwnnnnnn", "X": "nwnnwnnnw", "Y": "wwnnwnnnn", "Z": "nwwnwnnnn",
    "-": "nwnnnnwnw", ".": "wwnnnnwnn", " ": "nwwnnnwnn", "$": "nwnwnwnnn",
    "/": "nwnwnnnwn", "+": "nwnnnwnwn", "%": "nnnwnwnwn", "*": "nwnnwnwnn"
  },

  _getCode39Rev() {
    if (this._code39Rev) return this._code39Rev;
    const src = (window.YouNexBsebBooklet && window.YouNexBsebBooklet.CODE39_MAP) || this.CODE39_FALLBACK;
    const rev = {};
    Object.keys(src).forEach(ch => { rev[src[ch]] = ch; });
    this._code39Rev = rev;
    return rev;
  },

  esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  },

  playBeep(ok = true) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!this._audioCtx) this._audioCtx = new AC();
      if (this._audioCtx.state === "suspended") this._audioCtx.resume();
      const now = this._audioCtx.currentTime;
      const osc = this._audioCtx.createOscillator();
      const gain = this._audioCtx.createGain();
      osc.type = ok ? "sine" : "triangle";
      osc.frequency.setValueAtTime(ok ? 920 : 420, now);
      if (ok) osc.frequency.setValueAtTime(1260, now + 0.08);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(this._audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.23);
    } catch (_) {}
  },

  /* ==========================================================================
     1. PAYLOAD PARSER & STUDENT MATCHING (QR + CODE-39 BARCODE)
     ========================================================================== */
  parseQrPayload(rawText = "") {
    const raw = String(rawText || "").trim();
    if (!raw) return null;

    // Official YOUNEX-BSEB v3.0 pipe format:
    // YOUNEX-BSEB|SR:UB26-101|ROLL:84076/26030203|NAME:DEEPAK KUMAR|SUB:323|SET:C
    if (raw.toUpperCase().startsWith("YOUNEX-BSEB|")) {
      const out = { format: "bseb_qr", raw, serial: "", rollCode: "", rollNo: "", name: "", subjectCode: "", set: "", isMaster: false };
      raw.split("|").slice(1).forEach(part => {
        if (part === "MASTER") { out.isMaster = true; return; }
        const idx = part.indexOf(":");
        if (idx === -1) return;
        const k = part.slice(0, idx).trim().toUpperCase();
        const v = part.slice(idx + 1).trim();
        if (k === "SR") out.serial = v;
        else if (k === "RC") out.rollCode = v;
        else if (k === "ROLL") {
          const sp = v.split("/");
          if (sp.length >= 2) {
            out.rollCode = sp[0].trim();
            out.rollNo = sp.slice(1).join("/").trim();
          } else {
            out.rollNo = v;
          }
        } else if (k === "NAME") out.name = v;
        else if (k === "SUB") out.subjectCode = v;
        else if (k === "SET") out.set = v.toUpperCase().slice(0, 1);
      });
      return out;
    }

    // JSON OMR / Student QR fallback
    if (raw.startsWith("{") && raw.endsWith("}")) {
      try {
        const obj = JSON.parse(raw);
        return {
          format: "json_qr",
          raw,
          examId: String(obj.e || obj.examId || "").trim(),
          serial: String(obj.sr || obj.serial || obj.s || "").trim(),
          rollNo: String(obj.r || obj.roll || obj.admNo || "").trim(),
          name: String(obj.n || obj.name || "").trim(),
          set: String(obj.st || obj.set || "").trim().toUpperCase().slice(0, 1),
          stuId: String(obj.id || obj.stuId || "").trim(),
          isMaster: String(obj.id || "").toUpperCase() === "BLANK" || String(obj.sr || obj.serial || "").toUpperCase() === "BLANK"
        };
      } catch (_) {}
    }

    // Plain serial code fallback
    const plainClean = raw.replace(/^\*|\*$/g, "").trim();
    return { format: "plain", raw, serial: plainClean, isMaster: plainClean.toUpperCase() === "MASTER" || /^BSEB\d*-0000$/i.test(plainClean) };
  },

  matchStudentFromCodes({ qrParsed, barcodeText, exam, students = [] }) {
    const clean = (s) => String(s || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
    const digitsOnly = (s) => String(s || "").replace(/\D/g, "");
    const serialCandidates = [];
    if (qrParsed && qrParsed.serial) serialCandidates.push(qrParsed.serial);
    if (barcodeText) serialCandidates.push(barcodeText);

    const isMasterSerial = serialCandidates.some(sr => {
      const c = clean(sr);
      return c === "MASTER" || /^BSEB\d*-0000$/.test(c);
    });
    const isMasterBlank = Boolean((qrParsed && qrParsed.isMaster) || isMasterSerial);
    if (isMasterBlank) {
      return { student: null, matchedBy: "", isMasterBlank: true, otherBatchStudentName: "", examMismatch: false };
    }

    // Check explicit examId mismatch if QR carries one
    const qrExamId = qrParsed && qrParsed.examId ? String(qrParsed.examId).trim() : "";
    let examMismatch = false;
    if (qrExamId && qrExamId.toUpperCase() !== "OMR" && exam && exam.id && qrExamId !== exam.id) {
      examMismatch = true;
    }

    const rollCandidate = qrParsed && qrParsed.rollNo ? clean(qrParsed.rollNo) : "";
    const stuIdCandidate = qrParsed && qrParsed.stuId ? qrParsed.stuId : "";
    const nameCandidate = qrParsed && qrParsed.name ? String(qrParsed.name).trim().toLowerCase() : "";

    const matchesStudent = (s) => {
      if (!s) return false;
      if (stuIdCandidate && s.id === stuIdCandidate) return true;
      for (const rawSr of serialCandidates) {
        const target = clean(rawSr);
        if (!target) continue;
        const targetTail = target.includes("-") ? target.split("-").slice(1).join("-") : target;
        const expectedCopySr = window.YouNexBsebBooklet
          ? clean(window.YouNexBsebBooklet.buildCopySerial(exam || {}, s, false))
          : "";
        const omrSr = clean(s._serialCode);
        const adm = clean(s.admNo);
        if ((expectedCopySr && expectedCopySr === target)
          || (omrSr && (omrSr === target || omrSr === targetTail))
          || (adm && (adm === target || adm === targetTail))) {
          return true;
        }
      }
      return false;
    };

    if (!examMismatch) {
      // Pass 1: Direct Student ID
      if (stuIdCandidate) {
        const hit = students.find(s => s.id === stuIdCandidate);
        if (hit) return { student: hit, matchedBy: "qr_id", isMasterBlank: false, otherBatchStudentName: "", examMismatch: false };
      }

      // Pass 2: Exact Booklet Copy Serial (UB26-XXXX) OR OMR Serial (_serialCode)
      for (const rawSr of serialCandidates) {
        const target = clean(rawSr);
        if (!target) continue;
        const targetTail = target.includes("-") ? target.split("-").slice(1).join("-") : target;
        const hit = students.find(s => {
          const expectedCopySr = window.YouNexBsebBooklet
            ? clean(window.YouNexBsebBooklet.buildCopySerial(exam || {}, s, false))
            : "";
          const omrSr = clean(s._serialCode);
          const adm = clean(s.admNo);
          return (expectedCopySr && expectedCopySr === target)
            || (omrSr && (omrSr === target || omrSr === targetTail))
            || (adm && (adm === target || adm === targetTail));
        });
        if (hit) {
          return {
            student: hit,
            matchedBy: (qrParsed && qrParsed.serial === rawSr) ? "qr_serial" : "barcode_serial",
            isMasterBlank: false,
            otherBatchStudentName: "",
            examMismatch: false
          };
        }
      }

      // Pass 3: Roll No / Admission No
      if (rollCandidate) {
        const hit = students.find(s => {
          const adm = clean(s.admNo);
          return adm === rollCandidate || (digitsOnly(adm) && digitsOnly(adm) === digitsOnly(rollCandidate));
        });
        if (hit) return { student: hit, matchedBy: "qr_roll", isMasterBlank: false, otherBatchStudentName: "", examMismatch: false };
      }

      // Pass 4: Exact Name fallback (only when unique)
      if (nameCandidate && nameCandidate.length >= 3) {
        const matches = students.filter(s => String(s.name || "").trim().toLowerCase() === nameCandidate);
        if (matches.length === 1) return { student: matches[0], matchedBy: "qr_name", isMasterBlank: false, otherBatchStudentName: "", examMismatch: false };
      }
    }

    // Check if this student belongs to a DIFFERENT batch/exam in EduSaaS.data.students
    let otherBatchStudentName = "";
    const allTenantStudents = (typeof EduSaaS !== "undefined" && EduSaaS.data && EduSaaS.data.students)
      ? Object.values(EduSaaS.data.students)
      : [];
    if (allTenantStudents.length) {
      const otherHit = allTenantStudents.find(s => matchesStudent(s) || (rollCandidate && clean(s.admNo) === rollCandidate));
      if (otherHit) otherBatchStudentName = otherHit.name || otherHit.admNo || "";
    }

    return { student: null, matchedBy: "", isMasterBlank: false, otherBatchStudentName, examMismatch };
  },

  /* ==========================================================================
     2. PURE-JS ISO/IEC 16388 CODE-39 OPTICAL BARCODE DECODER
     Reads our 3-section Code-39 barcodes (*UB26-101*) from ANY camera/photo
     ========================================================================== */
  _decodeCode39RunLine(runs) {
    const rev = this._getCode39Rev();
    const decodeDir = (arr) => {
      if (!arr || arr.length < 27) return "";
      const n = arr.length;
      // Find first valid black bar index
      const chars = [];
      let inCode = false;
      let i = 0;

      while (i + 8 < n) {
        if (!arr[i].black) { i++; continue; }
        const win = arr.slice(i, i + 9);
        // Classify 3 widest runs as 'w' and 6 narrowest as 'n'
        const indexed = win.map((r, idx) => ({ w: r.len, idx })).sort((a, b) => a.w - b.w);
        const maxNarrow = indexed[5].w;
        const minWide = indexed[6].w;
        const maxWide = indexed[8].w;
        const minNarrow = indexed[0].w;

        // Validate Code-39 ratio: wide must be clearly wider than narrow (~1.45x to 4.2x)
        const ratio = minWide / Math.max(0.5, maxNarrow);
        const spread = maxWide / Math.max(0.5, minNarrow);
        let pat = "";
        if (ratio >= 1.32 && spread <= 6.2) {
          const wideSet = new Set([indexed[6].idx, indexed[7].idx, indexed[8].idx]);
          for (let k = 0; k < 9; k++) pat += wideSet.has(k) ? "w" : "n";
        }

        const ch = pat ? rev[pat] : "";
        if (!inCode) {
          if (ch === "*") {
            inCode = true;
            i += 10; // 9 elements + 1 inter-character narrow space
          } else {
            i += 2; // shift by next black bar
          }
        } else {
          if (ch === "*") {
            const payload = chars.join("").trim();
            if (payload.length >= 3) return payload;
            chars.length = 0;
            inCode = false;
            i += 2;
          } else if (ch) {
            chars.push(ch);
            i += 10;
          } else {
            // Broken character -> reset and keep searching
            chars.length = 0;
            inCode = false;
            i += 2;
          }
        }
      }
      return "";
    };

    const fwd = decodeDir(runs);
    if (fwd) return fwd;
    // Try reversed runs (handles 180-degree rotated sheet)
    const revRuns = runs.slice().reverse();
    return decodeDir(revRuns);
  },

  _extractRunsFromLumaRow(lumaArr, thresh) {
    const runs = [];
    let curBlack = lumaArr[0] < thresh;
    let curLen = 1;
    for (let i = 1; i < lumaArr.length; i++) {
      const b = lumaArr[i] < thresh;
      if (b === curBlack) {
        curLen++;
      } else {
        runs.push({ black: curBlack, len: curLen });
        curBlack = b;
        curLen = 1;
      }
    }
    runs.push({ black: curBlack, len: curLen });
    return runs;
  },

  decodeCode39FromCanvas(canvas, region = null) {
    if (!canvas || !canvas.width || !canvas.height) return { text: "", votes: 0, box: null };
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return { text: "", votes: 0, box: null };

    const W = canvas.width;
    const H = canvas.height;
    const rx = Math.max(0, Math.floor(region ? region.x : 0));
    const ry = Math.max(0, Math.floor(region ? region.y : 0));
    const rw = Math.min(W - rx, Math.floor(region ? region.w : W));
    const rh = Math.min(H - ry, Math.floor(region ? region.h : H));
    if (rw < 60 || rh < 12) return { text: "", votes: 0, box: null };

    const imgData = ctx.getImageData(rx, ry, rw, rh).data;
    const votes = {};
    const hitRows = {};

    // Scan ~64 horizontal lines across the region (fast + dense enough to catch any 20px+ barcode!)
    const lineCount = Math.min(rh, Math.max(24, Math.min(72, Math.round(rh / 6))));
    const stepY = Math.max(1, Math.floor(rh / lineCount));
    const luma = new Float32Array(rw);

    for (let y = Math.floor(stepY / 2); y < rh; y += stepY) {
      let minL = 255, maxL = 0;
      const rowOff = y * rw * 4;
      for (let x = 0; x < rw; x++) {
        const o = rowOff + x * 4;
        const lv = 0.299 * imgData[o] + 0.587 * imgData[o + 1] + 0.114 * imgData[o + 2];
        luma[x] = lv;
        if (lv < minL) minL = lv;
        if (lv > maxL) maxL = lv;
      }
      if (maxL - minL < 45) continue;

      // Try 2 adaptive thresholds (mid + slightly dark-biased for ink bleed)
      const thresholds = [
        minL + (maxL - minL) * 0.50,
        minL + (maxL - minL) * 0.42
      ];
      for (const th of thresholds) {
        const runs = this._extractRunsFromLumaRow(luma, th);
        if (runs.length < 27) continue;
        const decoded = this._decodeCode39RunLine(runs);
        if (decoded && decoded.length >= 3) {
          votes[decoded] = (votes[decoded] || 0) + 1;
          if (!hitRows[decoded]) hitRows[decoded] = { minY: ry + y, maxY: ry + y };
          else {
            if (ry + y < hitRows[decoded].minY) hitRows[decoded].minY = ry + y;
            if (ry + y > hitRows[decoded].maxY) hitRows[decoded].maxY = ry + y;
          }
          break; // Don't double-vote same row
        }
      }
    }

    // Pick best candidate by consensus votes
    let bestText = "";
    let bestVotes = 0;
    Object.keys(votes).forEach(k => {
      if (votes[k] > bestVotes || (votes[k] === bestVotes && k.length > bestText.length)) {
        bestVotes = votes[k];
        bestText = k;
      }
    });

    if (bestText && (bestVotes >= 2 || (bestVotes >= 1 && bestText.length >= 5 && /^[A-Z0-9-]+$/.test(bestText)))) {
      const hr = hitRows[bestText];
      return {
        text: bestText,
        votes: bestVotes,
        box: hr ? { x: rx, y: Math.max(0, hr.minY - 12), w: rw, h: Math.max(28, hr.maxY - hr.minY + 24) } : null
      };
    }

    return { text: "", votes: 0, box: null };
  },

  /* ==========================================================================
     3. MULTI-PASS QR DECODER (jsQR + NATIVE BarcodeDetector + Html5Qrcode)
     ========================================================================== */
  _decodeQrRegionJsQr(srcCanvas, sx, sy, sw, sh, upscale = 1.6) {
    if (typeof window.jsQR !== "function") return { text: "", box: null, cropUrl: "" };
    const cx = Math.max(0, Math.round(sx));
    const cy = Math.max(0, Math.round(sy));
    const cw = Math.min(srcCanvas.width - cx, Math.round(sw));
    const ch = Math.min(srcCanvas.height - cy, Math.round(sh));
    if (cw < 32 || ch < 32) return { text: "", box: null, cropUrl: "" };

    const outW = Math.min(960, Math.max(180, Math.round(cw * upscale)));
    const outH = Math.min(960, Math.max(180, Math.round(ch * upscale)));
    const c = document.createElement("canvas");
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(srcCanvas, cx, cy, cw, ch, 0, 0, outW, outH);

    const imgData = ctx.getImageData(0, 0, outW, outH);
    const data = imgData.data;

    // Pass 1: Raw image
    let res = window.jsQR(data, outW, outH, { inversionAttempts: "attemptBoth" });
    if (res && res.data) {
      return { text: res.data.trim(), box: this._mapQrLoc(res.location, cx, cy, cw / outW, ch / outH), cropUrl: c.toDataURL("image/png") };
    }

    // Pass 2: Contrast-stretched + multi-threshold binarized
    const lum = new Uint8Array(outW * outH);
    let minL = 255, maxL = 0;
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const g = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) | 0;
      lum[p] = g;
      if (g < minL) minL = g;
      if (g > maxL) maxL = g;
    }
    const span = Math.max(1, maxL - minL);
    const buf = new Uint8ClampedArray(data.length);
    for (const ratio of [0.48, 0.38, 0.58]) {
      const th = minL + span * ratio;
      for (let p = 0, i = 0; p < lum.length; p++, i += 4) {
        const v = lum[p] < th ? 0 : 255;
        buf[i] = v; buf[i + 1] = v; buf[i + 2] = v; buf[i + 3] = 255;
      }
      res = window.jsQR(buf, outW, outH, { inversionAttempts: "dontInvert" });
      if (res && res.data) {
        return { text: res.data.trim(), box: this._mapQrLoc(res.location, cx, cy, cw / outW, ch / outH), cropUrl: c.toDataURL("image/png") };
      }
    }

    return { text: "", box: null, cropUrl: "" };
  },

  _mapQrLoc(loc, ox, oy, scaleX, scaleY) {
    if (!loc || !loc.topLeftCorner) return null;
    const pts = [loc.topLeftCorner, loc.topRightCorner, loc.bottomRightCorner, loc.bottomLeftCorner];
    const xs = pts.map(p => ox + p.x * scaleX);
    const ys = pts.map(p => oy + p.y * scaleY);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    return {
      x: minX,
      y: minY,
      w: maxX - minX,
      h: maxY - minY,
      rawLoc: {
        tl: { x: ox + loc.topLeftCorner.x * scaleX, y: oy + loc.topLeftCorner.y * scaleY },
        tr: { x: ox + loc.topRightCorner.x * scaleX, y: oy + loc.topRightCorner.y * scaleY },
        br: { x: ox + loc.bottomRightCorner.x * scaleX, y: oy + loc.bottomRightCorner.y * scaleY },
        bl: { x: ox + loc.bottomLeftCorner.x * scaleX, y: oy + loc.bottomLeftCorner.y * scaleY }
      }
    };
  },

  _getQrOrientationRotation(box) {
    const rl = box && box.rawLoc;
    if (!rl || !rl.tl || !rl.tr) return 0;
    const dx = rl.tr.x - rl.tl.x;
    const dy = rl.tr.y - rl.tl.y;
    if (Math.abs(dx) >= Math.abs(dy)) {
      return dx >= 0 ? 0 : 180;
    }
    // If top-edge points downwards (dy > 0), sheet is rotated +90 CW -> rotate 270 CW (-90) to restore upright!
    return dy > 0 ? 270 : 90;
  },

  _rotateCanvas(srcCanvas, deg = 0) {
    const d = ((deg % 360) + 360) % 360;
    if (d === 0) return srcCanvas;
    const sw = srcCanvas.width;
    const sh = srcCanvas.height;
    const out = document.createElement("canvas");
    out.width = (d === 90 || d === 270) ? sh : sw;
    out.height = (d === 90 || d === 270) ? sw : sh;
    const ctx = out.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.translate(out.width / 2, out.height / 2);
    ctx.rotate((d * Math.PI) / 180);
    ctx.drawImage(srcCanvas, -sw / 2, -sh / 2);
    return out;
  },

  async decodeQrMultiPass(canvas, rawFile = null) {
    const W = canvas.width;
    const H = canvas.height;

    if (typeof window.jsQR !== "function") {
      if (window.FullExamMod && typeof window.FullExamMod.ensureJsQR === "function") {
        try { await window.FullExamMod.ensureJsQR(); } catch (_) {}
      }
    }

    // Smart crops covering full frame + all 4 possible orientations (0°, 90°-Portrait bottom, 270°, Landscape right)
    const regions = [
      { x: 0, y: 0, w: W, h: H, up: Math.min(1.5, 920 / Math.max(W, H)) },
      { x: W * 0.60, y: 0, w: W * 0.40, h: H * 0.56, up: 1.8 },
      { x: W * 0.50, y: 0, w: W * 0.50, h: H * 0.45, up: 1.8 },
      { x: 0, y: H * 0.58, w: W, h: H * 0.42, up: 1.7 },
      { x: 0, y: 0, w: W, h: H * 0.45, up: 1.4 }
    ];

    for (const r of regions) {
      const hit = this._decodeQrRegionJsQr(canvas, r.x, r.y, r.w, r.h, r.up);
      if (hit.text) return hit;
    }

    // Native BarcodeDetector fallback (Chrome / Android / Edge — super fast!)
    if (typeof window.BarcodeDetector !== "undefined") {
      try {
        const bd = new window.BarcodeDetector({ formats: ["qr_code"] });
        const hits = await bd.detect(canvas);
        if (hits && hits.length && hits[0].rawValue) {
          const bb = hits[0].boundingBox || null;
          return {
            text: String(hits[0].rawValue).trim(),
            box: bb ? { x: bb.x, y: bb.y, w: bb.width, h: bb.height } : null,
            cropUrl: ""
          };
        }
      } catch (_) {}
    }

    // Html5Qrcode file fallback
    if (rawFile && typeof window.Html5Qrcode !== "undefined") {
      try {
        let holder = document.getElementById("bsebHiddenQrDiv");
        if (!holder) {
          holder = document.createElement("div");
          holder.id = "bsebHiddenQrDiv";
          holder.style.display = "none";
          document.body.appendChild(holder);
        }
        const decoded = await (new window.Html5Qrcode("bsebHiddenQrDiv")).scanFile(rawFile, false);
        if (decoded) return { text: String(decoded).trim(), box: null, cropUrl: "" };
      } catch (_) {}
    }

    return { text: "", box: null, cropUrl: "" };
  },

  /* ==========================================================================
     4. OMR-GRADE LIVE FRAME DETECTOR (4-CORNER FIDUCIALS + FOCUS + GLARE GATE)
     ========================================================================== */
  assessFrameQuality(gray, w, h, corners) {
    const pts = corners && corners.length === 4
      ? corners
      : [{ x: w * 0.08, y: h * 0.08 }, { x: w * 0.92, y: h * 0.08 }, { x: w * 0.92, y: h * 0.92 }, { x: w * 0.08, y: h * 0.92 }];
    const xs = pts.map(p => p.x);
    const ys = pts.map(p => p.y);
    const minX = Math.max(2, Math.floor(Math.min(...xs)));
    const maxX = Math.min(w - 3, Math.ceil(Math.max(...xs)));
    const minY = Math.max(2, Math.floor(Math.min(...ys)));
    const maxY = Math.min(h - 3, Math.ceil(Math.max(...ys)));

    const areaRatio = ((maxX - minX) * (maxY - minY)) / Math.max(1, w * h);
    let lapSum = 0, lapSqSum = 0, cnt = 0, blownPx = 0;
    const stepX = Math.max(2, Math.floor((maxX - minX) / 60));
    const stepY = Math.max(2, Math.floor((maxY - minY) / 72));

    for (let y = minY; y <= maxY; y += stepY) {
      const rOff = y * w;
      for (let x = minX; x <= maxX; x += stepX) {
        const c = gray[rOff + x];
        const lap = Math.abs(4 * c - gray[rOff + x - 1] - gray[rOff + x + 1] - gray[rOff - w + x] - gray[rOff + w + x]);
        lapSum += lap;
        lapSqSum += lap * lap;
        if (c > 251) blownPx++;
        cnt++;
      }
    }

    const meanLap = cnt ? lapSum / cnt : 0;
    const varLap = cnt ? Math.max(0, lapSqSum / cnt - meanLap * meanLap) : 0;
    const sharpness = Math.round(Math.sqrt(varLap) * 10) / 10;
    const glareRatio = cnt ? Math.round((blownPx / cnt) * 100) : 0;
    const tooSmall = areaRatio < 0.16;
    const sharp = sharpness >= 10.0;
    const washedOutGlare = glareRatio >= 92 || (glareRatio >= 82 && sharpness < 18);
    const ok = sharp && !tooSmall && !washedOutGlare;

    let hint = "Hold steady — Locking...";
    if (tooSmall) hint = "Camera ko उत्तरपुस्तिका ke thoda paas layein";
    else if (!sharp) hint = "Photo blur hai — Haath sthir rakhein (Focus)";
    else if (washedOutGlare) hint = "Light glare zyada hai — Angle thoda badlein";
    else hint = "Perfect! Hold steady for 3-frame lock";

    return {
      sharp,
      sharpness,
      glareRatio,
      areaRatio: Math.round(areaRatio * 100),
      tooSmall,
      ok,
      hint
    };
  },

  detectBookletFrame(source, opts = {}) {
    let sw = source?.videoWidth || source?.naturalWidth || source?.width || 0;
    let sh = source?.videoHeight || source?.naturalHeight || source?.height || 0;
    if (!sw || !sh) return null;

    const maxSize = opts.maxSize || 420;
    const ratio = Math.min(1, maxSize / Math.max(sw, sh));
    const w = Math.max(48, Math.round(sw * ratio));
    const h = Math.max(48, Math.round(sh * ratio));

    if (!this._probeCanvas) this._probeCanvas = document.createElement("canvas");
    const pc = this._probeCanvas;
    pc.width = w;
    pc.height = h;
    const pCtx = pc.getContext("2d", { willReadFrequently: true });
    if (source.data && !source.getContext && !source.play) {
      // Raw ImageData-like object
      const tmp = document.createElement("canvas");
      tmp.width = sw; tmp.height = sh;
      const tCtx = tmp.getContext("2d");
      const im = tCtx.createImageData(sw, sh);
      im.data.set(source.data);
      tCtx.putImageData(im, 0, 0);
      pCtx.drawImage(tmp, 0, 0, w, h);
    } else {
      pCtx.drawImage(source, 0, 0, w, h);
    }

    const rgba = pCtx.getImageData(0, 0, w, h).data;
    const gray = new Uint8Array(w * h);
    const integral = new Int32Array((w + 1) * (h + 1));

    for (let y = 0; y < h; y++) {
      let rowSum = 0;
      const rOff = y * w;
      const intPrev = y * (w + 1);
      const intCurr = (y + 1) * (w + 1);
      for (let x = 0; x < w; x++) {
        const o = (rOff + x) * 4;
        const g = (rgba[o] * 77 + rgba[o + 1] * 150 + rgba[o + 2] * 29) >> 8;
        gray[rOff + x] = g;
        rowSum += g;
        integral[intCurr + x + 1] = integral[intPrev + x + 1] + rowSum;
      }
    }

    // Integral-image adaptive corner candidate search in 4 outer bands (also works for centered Part-2 in 3-part sheets)
    const minDim = Math.min(w, h);
    const rad = Math.max(8, Math.round(minDim * 0.042));
    const qW = Math.floor(w * 0.46);
    const qH = Math.floor(h * 0.44);

    const findCandidates = (x0, y0, x1, y1, tag) => {
      const bin = new Uint8Array(w * h);
      const minX = Math.max(2, x0), maxX = Math.min(w - 3, x1);
      const minY = Math.max(2, y0), maxY = Math.min(h - 3, y1);
      for (let y = minY; y <= maxY; y++) {
        const ay0 = Math.max(0, y - rad), ay1 = Math.min(h - 1, y + rad);
        const i0 = ay0 * (w + 1), i1 = (ay1 + 1) * (w + 1);
        const rOff = y * w;
        for (let x = minX; x <= maxX; x++) {
          const ax0 = Math.max(0, x - rad), ax1 = Math.min(w - 1, x + rad);
          const area = (ax1 - ax0 + 1) * (ay1 - ay0 + 1);
          const sum = integral[i1 + ax1 + 1] - integral[i0 + ax1 + 1] - integral[i1 + ax0] + integral[i0 + ax0];
          const localMean = sum / area;
          const gv = gray[rOff + x];
          if (gv < localMean - 26 && gv < 145) bin[rOff + x] = 1;
        }
      }

      const visited = new Uint8Array(w * h);
      const qx = new Int16Array(2048);
      const qy = new Int16Array(2048);
      const cands = [];
      const minSide = Math.max(3, Math.round(minDim * 0.011));
      const maxSide = Math.max(12, Math.round(minDim * 0.072));

      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const idx = y * w + x;
          if (!bin[idx] || visited[idx]) continue;
          let head = 0, tail = 0;
          qx[tail] = x; qy[tail] = y; tail++;
          visited[idx] = 1;
          let bMinX = x, bMaxX = x, bMinY = y, bMaxY = y, area = 0, sumG = 0;

          while (head < tail) {
            const cx0 = qx[head], cy0 = qy[head]; head++;
            area++;
            sumG += gray[cy0 * w + cx0];
            if (cx0 < bMinX) bMinX = cx0; if (cx0 > bMaxX) bMaxX = cx0;
            if (cy0 < bMinY) bMinY = cy0; if (cy0 > bMaxY) bMaxY = cy0;

            const nbs = [[cx0 + 1, cy0], [cx0 - 1, cy0], [cx0, cy0 + 1], [cx0, cy0 - 1]];
            for (let n = 0; n < 4; n++) {
              const nx = nbs[n][0], ny = nbs[n][1];
              if (nx >= minX && nx <= maxX && ny >= minY && ny <= maxY) {
                const nIdx = ny * w + nx;
                if (bin[nIdx] && !visited[nIdx]) {
                  visited[nIdx] = 1;
                  if (tail < 2047) { qx[tail] = nx; qy[tail] = ny; tail++; }
                }
              }
            }
          }

          const bw = bMaxX - bMinX + 1;
          const bh = bMaxY - bMinY + 1;
          if (bw < minSide || bh < minSide || bw > maxSide || bh > maxSide) continue;
          const aspect = bw / bh;
          if (aspect < 0.58 || aspect > 1.72) continue;
          const fillRatio = area / (bw * bh);
          if (fillRatio < 0.52) continue;
          const blobMean = sumG / area;
          if (blobMean > 130) continue;

          const cx = (bMinX + bMaxX) * 0.5;
          const cy = (bMinY + bMaxY) * 0.5;
          const pad = Math.max(4, Math.round(Math.max(bw, bh) * 0.55));
          let hSum = 0, hCnt = 0;
          const hPts = [[bMinX - pad, cy], [bMaxX + pad, cy], [cx, bMinY - pad], [cx, bMaxY + pad]];
          for (const hp of hPts) {
            const hx = Math.round(hp[0]), hy = Math.round(hp[1]);
            if (hx >= 1 && hx < w - 1 && hy >= 1 && hy < h - 1) { hSum += gray[hy * w + hx]; hCnt++; }
          }
          const contrast = hCnt ? (hSum / hCnt) - blobMean : 0;
          if (contrast < 38) continue;

          const nx = (cx - minX) / Math.max(1, maxX - minX);
          const ny = (cy - minY) / Math.max(1, maxY - minY);
          const edgeScore = tag === "TL" ? (1 - nx) + (1 - ny) : tag === "TR" ? nx + (1 - ny) : tag === "BR" ? nx + ny : (1 - nx) + ny;
          const score = fillRatio * 40 + Math.min(1, contrast / 120) * 35 + (1 - Math.abs(1 - aspect)) * 25 + edgeScore * 12;
          cands.push({ cx, cy, size: (bw + bh) * 0.5, score });
        }
      }
      cands.sort((a, b) => b.score - a.score);
      return cands.slice(0, 6);
    };

    const topTL = findCandidates(2, 2, qW, qH, "TL");
    const topTR = findCandidates(w - qW, 2, w - 2, qH, "TR");
    const topBR = findCandidates(w - qW, h - qH, w - 2, h - 2, "BR");
    const topBL = findCandidates(2, h - qH, qW, h - 2, "BL");

    const angleDeg = (a, b, c) => {
      const v1x = a.cx - b.cx, v1y = a.cy - b.cy;
      const v2x = c.cx - b.cx, v2y = c.cy - b.cy;
      const dot = v1x * v2x + v1y * v2y;
      const m = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y) || 1;
      return Math.acos(Math.max(-1, Math.min(1, dot / m))) * (180 / Math.PI);
    };

    let bestQuad = null;
    let bestScore = -1e9;
    let bestAspect = 0;

    for (const tl of topTL) {
      for (const tr of topTR) {
        const topW = Math.hypot(tr.cx - tl.cx, tr.cy - tl.cy);
        if (topW < w * 0.22 || tr.cx <= tl.cx + w * 0.18) continue;
        for (const br of topBR) {
          const rightH = Math.hypot(br.cx - tr.cx, br.cy - tr.cy);
          if (rightH < h * 0.25 || br.cy <= tr.cy + h * 0.20) continue;
          for (const bl of topBL) {
            const botW = Math.hypot(br.cx - bl.cx, br.cy - bl.cy);
            const leftH = Math.hypot(bl.cx - tl.cx, bl.cy - tl.cy);
            if (botW < w * 0.22 || leftH < h * 0.25 || br.cx <= bl.cx + w * 0.18 || bl.cy <= tl.cy + h * 0.20) continue;

            const wSym = Math.min(topW, botW) / Math.max(topW, botW);
            const hSym = Math.min(leftH, rightH) / Math.max(leftH, rightH);
            if (wSym < 0.72 || hSym < 0.72) continue;

            const qAspect = ((topW + botW) * 0.5) / ((leftH + rightH) * 0.5);
            // Valid BSEB Booklet aspects: detached Part-2 (0.38..0.62), Portrait 3-part rotated (0.60..0.85), Landscape 3-part (1.18..1.72), sideways Part-2 (1.60..2.35)
            if (qAspect < 0.36 || qAspect > 2.40) continue;

            const aTL = angleDeg(bl, tl, tr);
            const aTR = angleDeg(tl, tr, br);
            const aBR = angleDeg(tr, br, bl);
            const aBL = angleDeg(br, bl, tl);
            if (aTL < 66 || aTL > 114 || aTR < 66 || aTR > 114 || aBR < 66 || aBR > 114 || aBL < 66 || aBL > 114) continue;

            const avgErr = (Math.abs(aTL - 90) + Math.abs(aTR - 90) + Math.abs(aBR - 90) + Math.abs(aBL - 90)) / 4;
            const areaFrac = (((topW + botW) * 0.5) * ((leftH + rightH) * 0.5)) / (w * h);
            const sc = (tl.score + tr.score + br.score + bl.score) * 0.45 + wSym * 35 + hSym * 35 + (1 - avgErr / 24) * 45 + Math.min(1, areaFrac / 0.5) * 40;
            if (sc > bestScore) {
              bestScore = sc;
              bestQuad = [tl, tr, br, bl];
              bestAspect = qAspect;
            }
          }
        }
      }
    }

    if (bestQuad) {
      const workPts = bestQuad.map(p => ({ x: p.cx, y: p.cy }));
      const quality = this.assessFrameQuality(gray, w, h, workPts);
      const fullPts = workPts.map(p => ({ x: p.x / ratio, y: p.y / ratio }));
      const sheetKind = bestAspect > 1.15 ? "3-Part Landscape" : (bestAspect < 0.62 ? "Part-2 Award-Sheet" : "Portrait 3-Part");
      return {
        locked: true,
        lockedCount: 4,
        corners: fullPts,
        quality,
        sheetKind,
        confidence: Math.min(99, Math.round(74 + (quality.sharp ? 24 : 8))),
        method: `4-Corner Fiducial Lock (${sheetKind})`
      };
    }

    const quality = this.assessFrameQuality(gray, w, h, null);
    return {
      locked: false,
      lockedCount: [topTL[0], topTR[0], topBR[0], topBL[0]].filter(Boolean).length,
      corners: null,
      quality,
      sheetKind: "",
      confidence: 35,
      method: "Scanning for Registered Booklet..."
    };
  },

  /* ==========================================================================
     5. BILINEAR HOMOGRAPHY + 2D ILLUMINATION FLATTENING + PART-2 OMR READER
     ========================================================================== */
  _solveHomography(srcPts, dstPts) {
    const A = [], B = [];
    for (let i = 0; i < 4; i++) {
      const x = srcPts[i].x, y = srcPts[i].y;
      const u = dstPts[i].x, v = dstPts[i].y;
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
      B.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
      B.push(v);
    }
    const n = 8;
    for (let i = 0; i < n; i++) {
      let maxRow = i;
      for (let k = i + 1; k < n; k++) {
        if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) maxRow = k;
      }
      if (Math.abs(A[maxRow][i]) < 1e-10) return null;
      [A[i], A[maxRow]] = [A[maxRow], A[i]];
      [B[i], B[maxRow]] = [B[maxRow], B[i]];
      const piv = A[i][i];
      for (let j = i; j < n; j++) A[i][j] /= piv;
      B[i] /= piv;
      for (let k = 0; k < n; k++) {
        if (k === i) continue;
        const f = A[k][i];
        for (let j = i; j < n; j++) A[k][j] -= f * A[i][j];
        B[k] -= f * B[i];
      }
    }
    return [B[0], B[1], B[2], B[3], B[4], B[5], B[6], B[7], 1];
  },

  _normalizeIlluminationGray(buf, W, H) {
    const tile = 24;
    const gw = Math.ceil(W / tile);
    const gh = Math.ceil(H / tile);
    const bgGrid = new Float32Array(gw * gh);
    for (let ty = 0; ty < gh; ty++) {
      const y0 = ty * tile, y1 = Math.min(H, y0 + tile);
      for (let tx = 0; tx < gw; tx++) {
        const x0 = tx * tile, x1 = Math.min(W, x0 + tile);
        const vals = [];
        for (let y = y0; y < y1; y += 3) {
          const rOff = y * W;
          for (let x = x0; x < x1; x += 3) vals.push(buf[rOff + x]);
        }
        vals.sort((a, b) => a - b);
        bgGrid[ty * gw + tx] = Math.max(70, vals.length ? vals[Math.min(vals.length - 1, Math.floor(vals.length * 0.85))] : 230);
      }
    }
    const smoothBg = new Float32Array(gw * gh);
    for (let ty = 0; ty < gh; ty++) {
      for (let tx = 0; tx < gw; tx++) {
        let sum = 0, cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = ty + dy; if (ny < 0 || ny >= gh) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = tx + dx; if (nx < 0 || nx >= gw) continue;
            sum += bgGrid[ny * gw + nx]; cnt++;
          }
        }
        smoothBg[ty * gw + tx] = sum / Math.max(1, cnt);
      }
    }
    const out = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      const fy = Math.min(gh - 1.001, Math.max(0, (y - tile * 0.5) / tile));
      const ty0 = fy | 0, ty1 = Math.min(gh - 1, ty0 + 1), wy = fy - ty0;
      const rOff = y * W, g0 = ty0 * gw, g1 = ty1 * gw;
      for (let x = 0; x < W; x++) {
        const fx = Math.min(gw - 1.001, Math.max(0, (x - tile * 0.5) / tile));
        const tx0 = fx | 0, tx1 = Math.min(gw - 1, tx0 + 1), wx = fx - tx0;
        const bg = smoothBg[g0 + tx0] * (1 - wx) * (1 - wy) + smoothBg[g0 + tx1] * wx * (1 - wy) + smoothBg[g1 + tx0] * (1 - wx) * wy + smoothBg[g1 + tx1] * wx * wy;
        const norm = (buf[rOff + x] * 242) / Math.max(65, bg);
        out[rOff + x] = norm >= 255 ? 255 : (norm <= 0 ? 0 : norm | 0);
      }
    }
    return out;
  },

  _warpRegionToCanvas(srcCanvas, srcPts, outW = 600, outH = 1200) {
    const dstPts = [
      { x: 0, y: 0 },
      { x: outW, y: 0 },
      { x: outW, y: outH },
      { x: 0, y: outH }
    ];
    const H = this._solveHomography(dstPts, srcPts);
    if (!H) return null;

    const sCtx = srcCanvas.getContext("2d", { willReadFrequently: true });
    const sW = srcCanvas.width, sH = srcCanvas.height;
    const sData = sCtx.getImageData(0, 0, sW, sH).data;

    const outC = document.createElement("canvas");
    outC.width = outW;
    outC.height = outH;
    const oCtx = outC.getContext("2d", { willReadFrequently: true });
    const oImg = oCtx.createImageData(outW, outH);
    const oData = oImg.data;
    const maxX = sW - 2;
    const maxY = sH - 2;

    for (let y = 0; y < outH; y++) {
      const hm1y = H[1] * y + H[2];
      const hm4y = H[4] * y + H[5];
      const hm7y = H[7] * y + 1;
      for (let x = 0; x < outW; x++) {
        const w = H[6] * x + hm7y;
        const fx = (H[0] * x + hm1y) / w;
        const fy = (H[3] * x + hm4y) / w;
        const di = (y * outW + x) * 4;
        if (fx >= 0 && fx <= maxX && fy >= 0 && fy <= maxY) {
          const x0 = fx | 0, y0 = fy | 0;
          const dx = fx - x0, dy = fy - y0;
          const w00 = (1 - dx) * (1 - dy), w10 = dx * (1 - dy), w01 = (1 - dx) * dy, w11 = dx * dy;
          const i00 = (y0 * sW + x0) * 4, i10 = i00 + 4, i01 = i00 + sW * 4, i11 = i01 + 4;
          oData[di] = (sData[i00] * w00 + sData[i10] * w10 + sData[i01] * w01 + sData[i11] * w11) | 0;
          oData[di + 1] = (sData[i00 + 1] * w00 + sData[i10 + 1] * w10 + sData[i01 + 1] * w01 + sData[i11 + 1] * w11) | 0;
          oData[di + 2] = (sData[i00 + 2] * w00 + sData[i10 + 2] * w10 + sData[i01 + 2] * w01 + sData[i11 + 2] * w11) | 0;
          oData[di + 3] = 255;
        } else {
          oData[di] = 255; oData[di + 1] = 255; oData[di + 2] = 255; oData[di + 3] = 255;
        }
      }
    }
    oCtx.putImageData(oImg, 0, 0);
    return outC;
  },

  _findDarkCornerInQuadrant(data, W, H, qx, qy, qw, qh, cornerMode) {
    const x0 = Math.max(0, Math.floor(qx));
    const y0 = Math.max(0, Math.floor(qy));
    const x1 = Math.min(W - 1, Math.floor(qx + qw));
    const y1 = Math.min(H - 1, Math.floor(qy + qh));
    if (x1 - x0 < 16 || y1 - y0 < 16) return null;

    let sumBright = 0, cnt = 0;
    for (let y = y0; y < y1; y += 4) {
      for (let x = x0; x < x1; x += 4) {
        const o = (y * W + x) * 4;
        const l = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
        if (l > 140) { sumBright += l; cnt++; }
      }
    }
    const paperL = cnt > 10 ? sumBright / cnt : 220;
    const darkTh = Math.min(115, paperL * 0.49);

    const box = Math.max(6, Math.min(22, Math.round(W * 0.022)));
    let best = null;
    let bestScore = 0;

    for (let y = y0; y <= y1 - box; y += 3) {
      for (let x = x0; x <= x1 - box; x += 3) {
        let darkCnt = 0, total = 0;
        for (let dy = 0; dy < box; dy += 2) {
          const row = (y + dy) * W;
          for (let dx = 0; dx < box; dx += 2) {
            const o = (row + x + dx) * 4;
            const l = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
            if (l < darkTh) darkCnt++;
            total++;
          }
        }
        const fill = darkCnt / Math.max(1, total);
        if (fill < 0.72) continue;

        const nx = (x - x0) / Math.max(1, x1 - x0);
        const ny = (y - y0) / Math.max(1, y1 - y0);
        const edgeBias =
          cornerMode === "TL" ? (1 - nx) + (1 - ny) :
          cornerMode === "TR" ? nx + (1 - ny) :
          cornerMode === "BR" ? nx + ny :
          (1 - nx) + ny;

        const score = fill * 1.4 + edgeBias * 0.45;
        if (score > bestScore) {
          bestScore = score;
          best = { x: x + box / 2, y: y + box / 2, fill };
        }
      }
    }
    return best;
  },

  /* Compute blue/black pen ink darkness (0..1) relative to local paper RGB,
     using BSEB Red-Channel Dropout so pink pre-printed borders/digits are ignored! */
  _pixelInkScore(r, g, b, paperR, paperG, paperB, isPinkSheet) {
    const dR = Math.max(0, paperR - r) / Math.max(60, paperR);
    const dG = Math.max(0, paperG - g) / Math.max(60, paperG);
    const dB = Math.max(0, paperB - b) / Math.max(60, paperB);
    if (isPinkSheet) {
      return dR * 0.78 + dB * 0.14 + dG * 0.08;
    }
    return dR * 0.34 + dG * 0.48 + dB * 0.18;
  },

  _estimatePaperAndTint(data, W, H, y0, y1) {
    const rs = [], gs = [], bs = [];
    let pinkPx = 0, coloredPx = 0;
    const stepY = Math.max(2, Math.floor((y1 - y0) / 70));
    const stepX = Math.max(2, Math.floor(W / 60));
    for (let y = y0; y < y1; y += stepY) {
      for (let x = Math.floor(W * 0.08); x < Math.floor(W * 0.92); x += stepX) {
        const o = (y * W + x) * 4;
        const r = data[o], g = data[o + 1], b = data[o + 2];
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        if (l > 155) { rs.push(r); gs.push(g); bs.push(b); }
        if (r - g > 35 && r > 110 && b > g + 8) pinkPx++;
        if (Math.max(r, g, b) - Math.min(r, g, b) > 30) coloredPx++;
      }
    }
    const p80 = (arr, def) => {
      if (arr.length < 10) return def;
      arr.sort((a, b) => a - b);
      return arr[Math.floor(arr.length * 0.80)];
    };
    return {
      paperR: p80(rs, 240),
      paperG: p80(gs, 236),
      paperB: p80(bs, 238),
      isPinkSheet: pinkPx >= 8 && pinkPx >= coloredPx * 0.35
    };
  },

  _detectPart2Roi(srcCanvas, regionMode = "auto") {
    const W = srcCanvas.width;
    const H = srcCanvas.height;
    if (regionMode === "full") return { rx: 0, ry: 0, rw: W, rh: H, modeUsed: "detached_full" };
    if (regionMode === "middle") {
      return { rx: Math.floor(W * 0.31), ry: 0, rw: Math.floor(W * 0.38), rh: H, modeUsed: "landscape_middle" };
    }
    if (regionMode === "portrait_br") {
      return { rx: Math.floor(W * 0.49), ry: Math.floor(H * 0.32), rw: Math.floor(W * 0.51), rh: Math.floor(H * 0.68), modeUsed: "portrait_bottom_right" };
    }
    if (W > H * 1.15) {
      return { rx: Math.floor(W * 0.31), ry: 0, rw: Math.floor(W * 0.38), rh: H, modeUsed: "landscape_middle" };
    }
    return { rx: 0, ry: 0, rw: W, rh: H, modeUsed: "detached_full" };
  },

  _analyzePart2SubCanvas(subC, { maxMarks = 100, sensitivity = "normal" } = {}) {
    const rw = subC.width;
    const rh = subC.height;
    const sCtx = subC.getContext("2d", { willReadFrequently: true });
    const subData = sCtx.getImageData(0, 0, rw, rh).data;

    // 1. Locate 4 corner black fiducials of Part-2 Award-Sheet
    const qW = rw * 0.24;
    const qH = rh * 0.18;
    const tl = this._findDarkCornerInQuadrant(subData, rw, rh, 0, 0, qW, qH, "TL");
    const tr = this._findDarkCornerInQuadrant(subData, rw, rh, rw - qW, 0, qW, qH, "TR");
    const br = this._findDarkCornerInQuadrant(subData, rw, rh, rw - qW, rh - qH, qW, qH, "BR");
    const bl = this._findDarkCornerInQuadrant(subData, rw, rh, 0, rh - qH, qW, qH, "BL");

    const cornerNames = ["Top-Left", "Top-Right", "Bottom-Right", "Bottom-Left"];
    const foundArr = [tl, tr, br, bl];
    const badCorners = cornerNames.filter((_, idx) => !foundArr[idx]);
    const lockedCorners = foundArr.filter(Boolean).length;
    const corners = [
      tl || { x: rw * 0.025, y: rh * 0.02 },
      tr || { x: rw * 0.975, y: rh * 0.02 },
      br || { x: rw * 0.975, y: rh * 0.98 },
      bl || { x: rw * 0.025, y: rh * 0.98 }
    ];

    const warpW = 600;
    const warpH = 1200;
    const warped = lockedCorners >= 3
      ? (this._warpRegionToCanvas(subC, corners, warpW, warpH) || subC)
      : (() => {
          const c = document.createElement("canvas");
          c.width = warpW; c.height = warpH;
          c.getContext("2d").drawImage(subC, 0, 0, rw, rh, 0, 0, warpW, warpH);
          return c;
        })();

    const wCtx = warped.getContext("2d", { willReadFrequently: true });
    const wW = warped.width;
    const wH = warped.height;
    const wData = wCtx.getImageData(0, 0, wW, wH).data;

    // 2. Illumination-normalized grayscale buffer for robust timing-tick & border lock
    const grayRaw = new Uint8Array(wW * wH);
    for (let p = 0, i = 0; i < wData.length; i += 4, p++) {
      grayRaw[p] = (wData[i] * 77 + wData[i + 1] * 150 + wData[i + 2] * 29) >> 8;
    }
    const flatGray = this._normalizeIlluminationGray(grayRaw, wW, wH);

    // Estimate local paper RGB & whether BSEB Pink Dropout should be active
    const scanY0 = Math.floor(wH * 0.36);
    const scanY1 = Math.floor(wH * 0.95);
    const tint = this._estimatePaperAndTint(wData, wW, wH, scanY0, scanY1);
    const darkLumaTh = 126; // normalized white is ~242

    const sensCfg = sensitivity === "light"
      ? { minDelta: 0.09, minAbs: 0.18, minSep: 0.055 }
      : sensitivity === "dark"
        ? { minDelta: 0.20, minAbs: 0.34, minSep: 0.11 }
        : { minDelta: 0.13, minAbs: 0.24, minSep: 0.08 };

    // 3. Helper: Sample 10 bubbles (0..9) along a horizontal row Y using a specific X-span
    const sampleRowAt = (cy, startFrac, endFrac) => {
      const startX = wW * startFrac;
      const endX = wW * endFrac;
      const stepX = (endX - startX) / 9;
      const rad = Math.max(8, Math.min(16, Math.round(stepX * 0.29)));
      const ir = Math.max(5, Math.round(rad * 0.72));
      const fills = [];

      for (let d = 0; d < 10; d++) {
        const cx = Math.round(startX + d * stepX);
        let bestFill = 0, bestCx = cx, bestCy = cy;
        for (let oy = -4; oy <= 4; oy += 4) {
          for (let ox = -5; ox <= 5; ox += 5) {
            let inkSum = 0, tot = 0;
            for (let dy = -ir; dy <= ir; dy += 2) {
              const py = cy + oy + dy;
              if (py < 0 || py >= wH) continue;
              const rowOff = py * wW;
              for (let dx = -ir; dx <= ir; dx += 2) {
                if (dx * dx + dy * dy > ir * ir) continue;
                const px = cx + ox + dx;
                if (px < 0 || px >= wW) continue;
                const o = (rowOff + px) * 4;
                inkSum += this._pixelInkScore(wData[o], wData[o + 1], wData[o + 2], tint.paperR, tint.paperG, tint.paperB, tint.isPinkSheet);
                tot++;
              }
            }
            const score = inkSum / Math.max(1, tot);
            if (score > bestFill) {
              bestFill = score;
              bestCx = cx + ox;
              bestCy = cy + oy;
            }
          }
        }
        fills.push({ digit: d, fill: Number(bestFill.toFixed(3)), cx: bestCx, cy: bestCy });
      }

      const sorted = fills.slice().sort((a, b) => b.fill - a.fill);
      const medianFill = (sorted[4].fill + sorted[5].fill) / 2;
      const top = sorted[0];
      const second = sorted[1];
      const deltaTop = top.fill - medianFill;
      const deltaSep = top.fill - second.fill;

      const isClear = top.fill >= sensCfg.minAbs && deltaTop >= sensCfg.minDelta && deltaSep >= sensCfg.minSep;
      const isAmbiguous = top.fill >= sensCfg.minAbs && deltaTop >= sensCfg.minDelta && deltaSep < sensCfg.minSep;
      const isLightReview = isClear && (deltaTop < sensCfg.minDelta + 0.04 || deltaSep < sensCfg.minSep + 0.03);
      return {
        cy,
        digit: isClear ? top.digit : null,
        ambiguous: isAmbiguous || isLightReview,
        reviewReason: isAmbiguous ? "Double / Ambiguous mark" : (isLightReview ? "Light / Borderline mark" : ""),
        topFill: top.fill,
        secondFill: second.fill,
        medianFill: Number(medianFill.toFixed(3)),
        deltaTop: Number(deltaTop.toFixed(3)),
        deltaSep: Number(deltaSep.toFixed(3)),
        rad,
        fills
      };
    };

    // 4. Shadow-Flattened Inline Timing-Tick Detector (y = 36%..95%)
    const findTickClusters = (x0Frac, x1Frac) => {
      const tx0 = Math.floor(wW * x0Frac);
      const tx1 = Math.floor(wW * x1Frac);
      const peaks = [];
      for (let y = scanY0; y <= scanY1; y++) {
        let dark = 0, tot = 0;
        const rOff = y * wW;
        for (let x = tx0; x <= tx1; x++) {
          if (flatGray[rOff + x] < darkLumaTh) dark++;
          tot++;
        }
        const ratio = dark / Math.max(1, tot);
        if (ratio >= 0.20) peaks.push({ y, score: ratio });
      }
      const clusters = [];
      peaks.forEach(p => {
        const last = clusters[clusters.length - 1];
        if (!last || p.y - last.maxY > 7) {
          clusters.push({ minY: p.y, maxY: p.y, sumY: p.y * p.score, sumW: p.score, peak: p.score });
        } else {
          last.maxY = p.y;
          last.sumY += p.y * p.score;
          last.sumW += p.score;
          if (p.score > last.peak) last.peak = p.score;
        }
      });
      return clusters
        .filter(c => (c.maxY - c.minY) <= 18)
        .map(c => ({ y: Math.round(c.sumY / c.sumW), weight: c.sumW, peak: c.peak }));
    };

    const leftTicks = findTickClusters(0.055, 0.155);
    const rightTicks = findTickClusters(0.875, 0.955);

    const xProfiles = [
      { id: "grid_dual", start: 0.245, end: 0.878 },
      { id: "grid_v30", start: 0.262, end: 0.922 },
      { id: "grid_test", start: 0.275, end: 0.885 }
    ];

    const evalPair = (y1, y2, tickBonus = 0, locked = false) => {
      let best = null;
      for (const prof of xProfiles) {
        const r1 = sampleRowAt(y1, prof.start, prof.end);
        const r2 = sampleRowAt(y2, prof.start, prof.end);
        if (r1.medianFill > 0.28 || r2.medianFill > 0.28) continue;
        const hits = (r1.digit !== null ? 1 : 0) + (r2.digit !== null ? 1 : 0);
        const contrastScore = Math.max(0, r1.deltaTop) + Math.max(0, r2.deltaTop) + (r1.deltaSep + r2.deltaSep) * 0.5;
        const totalScore = tickBonus + hits * 1.35 + contrastScore * 1.8;
        if (!best || totalScore > best.totalScore) {
          best = { y1, y2, r1, r2, prof, totalScore, tickLocked: locked };
        }
      }
      return best;
    };

    let bestPair = null;
    for (let i = 0; i < leftTicks.length; i++) {
      for (let j = i + 1; j < leftTicks.length; j++) {
        const gap = leftTicks[j].y - leftTicks[i].y;
        if (gap < 16 || gap > 95) continue;
        const hasR1 = rightTicks.some(rt => Math.abs(rt.y - leftTicks[i].y) <= 5);
        const hasR2 = rightTicks.some(rt => Math.abs(rt.y - leftTicks[j].y) <= 5);
        const dualBonus = (hasR1 && hasR2) ? 1.6 : 0.45;
        const cand = evalPair(leftTicks[i].y, leftTicks[j].y, dualBonus, true);
        if (cand && (!bestPair || cand.totalScore > bestPair.totalScore)) bestPair = cand;
      }
    }

    if (!bestPair || (bestPair.r1.digit === null && bestPair.r2.digit === null)) {
      const strongRows = [];
      for (let y = Math.floor(wH * 0.38); y <= Math.floor(wH * 0.93); y += 5) {
        const rProbe = sampleRowAt(y, 0.255, 0.905);
        if (rProbe.medianFill <= 0.25 && rProbe.digit !== null && rProbe.deltaTop >= sensCfg.minDelta) {
          strongRows.push({ y, score: rProbe.deltaTop + rProbe.deltaSep, digit: rProbe.digit });
        }
      }
      const rowCenters = [];
      strongRows.forEach(r => {
        const last = rowCenters[rowCenters.length - 1];
        if (!last || r.y - last.maxY > 12) {
          rowCenters.push({ minY: r.y, maxY: r.y, bestY: r.y, bestS: r.score });
        } else {
          last.maxY = r.y;
          if (r.score > last.bestS) { last.bestY = r.y; last.bestS = r.score; }
        }
      });
      for (let i = 0; i < rowCenters.length; i++) {
        for (let j = i + 1; j < rowCenters.length; j++) {
          const gap = rowCenters[j].bestY - rowCenters[i].bestY;
          if (gap < 18 || gap > 95) continue;
          const cand = evalPair(rowCenters[i].bestY, rowCenters[j].bestY, 0.35, false);
          if (cand && (!bestPair || cand.totalScore > bestPair.totalScore)) bestPair = cand;
        }
      }
    }

    if (!bestPair) {
      bestPair = evalPair(Math.round(wH * 0.56), Math.round(wH * 0.595), 0, false) || {
        y1: Math.round(wH * 0.56),
        y2: Math.round(wH * 0.595),
        r1: sampleRowAt(Math.round(wH * 0.56), 0.255, 0.905),
        r2: sampleRowAt(Math.round(wH * 0.595), 0.255, 0.905),
        prof: xProfiles[0],
        totalScore: 0,
        tickLocked: false
      };
    }

    const tensRow = bestPair.r1;
    const onesRow = bestPair.r2;

    // 5. Draw verification overlay onto warped Part-2 preview
    wCtx.strokeStyle = lockedCorners >= 3 ? "rgba(16,185,129,0.8)" : "rgba(245,158,11,0.8)";
    wCtx.lineWidth = 2;
    wCtx.strokeRect(18, Math.max(0, bestPair.y1 - 24), wW - 36, Math.min(wH, (bestPair.y2 - bestPair.y1) + 48));

    const drawOverlayRow = (rowObj, label) => {
      rowObj.fills.forEach(b => {
        const isHit = rowObj.digit === b.digit;
        wCtx.beginPath();
        wCtx.arc(b.cx, b.cy, rowObj.rad + 2, 0, Math.PI * 2);
        wCtx.lineWidth = isHit ? (rowObj.ambiguous ? 3.5 : 3.5) : 1.2;
        wCtx.strokeStyle = isHit
          ? (rowObj.ambiguous ? "#f59e0b" : "#10b981")
          : (b.fill > rowObj.medianFill + 0.08 ? "#f59e0b" : "rgba(148,163,184,0.55)");
        wCtx.stroke();
      });
      wCtx.fillStyle = rowObj.ambiguous ? "#b45309" : "#065f46";
      wCtx.font = "bold 12px monospace";
      wCtx.fillText(label + (rowObj.digit !== null ? `=${rowObj.digit}` : "=?"), 8, rowObj.cy + 4);
    };
    drawOverlayRow(tensRow, "10s");
    drawOverlayRow(onesRow, "1s");

    let marks = null;
    if (tensRow.digit !== null && onesRow.digit !== null) {
      marks = Math.min(Number(maxMarks || 100), tensRow.digit * 10 + onesRow.digit);
    } else if (tensRow.digit === null && onesRow.digit !== null) {
      marks = Math.min(Number(maxMarks || 100), onesRow.digit);
    }

    const reviewReasons = [];
    if (tensRow.reviewReason) reviewReasons.push(`10s: ${tensRow.reviewReason}`);
    if (onesRow.reviewReason) reviewReasons.push(`1s: ${onesRow.reviewReason}`);

    return {
      lockedCorners,
      badCorners,
      leftTicksCount: leftTicks.length,
      rightTicksCount: rightTicks.length,
      timingTickLocked: bestPair.tickLocked,
      isPinkDropout: tint.isPinkSheet,
      gridProfile: bestPair.prof.id,
      detectedRowYs: [bestPair.y1, bestPair.y2],
      tens: tensRow.digit,
      ones: onesRow.digit,
      marks,
      ambiguous: tensRow.ambiguous || onesRow.ambiguous,
      reviewReason: reviewReasons.join(" · "),
      tensMeta: { cy: tensRow.cy, topFill: tensRow.topFill, secondFill: tensRow.secondFill, medianFill: tensRow.medianFill, deltaTop: tensRow.deltaTop, deltaSep: tensRow.deltaSep, rad: tensRow.rad },
      onesMeta: { cy: onesRow.cy, topFill: onesRow.topFill, secondFill: onesRow.secondFill, medianFill: onesRow.medianFill, deltaTop: onesRow.deltaTop, deltaSep: onesRow.deltaSep, rad: onesRow.rad },
      confidence: Math.round(((lockedCorners / 4) * 35) + (bestPair.tickLocked ? 25 : 0) + (marks !== null ? 40 : 0)),
      warpedCanvas: warped,
      warpedAwardUrl: warped.toDataURL("image/jpeg", 0.86),
      tensFills: tensRow.fills,
      onesFills: onesRow.fills,
      scoreMetric: bestPair.totalScore
    };
  },

  detectPart2AwardOmrMarks(srcCanvas, maxMarks = 100, opts = {}) {
    const W = srcCanvas.width;
    const H = srcCanvas.height;
    const regionMode = opts.regionMode || "auto";
    const sensitivity = opts.sensitivity || "normal";

    const runRoi = (roi) => {
      const subC = document.createElement("canvas");
      subC.width = Math.max(1, roi.rw);
      subC.height = Math.max(1, roi.rh);
      subC.getContext("2d", { willReadFrequently: true }).drawImage(srcCanvas, roi.rx, roi.ry, roi.rw, roi.rh, 0, 0, roi.rw, roi.rh);
      const res = this._analyzePart2SubCanvas(subC, { maxMarks, sensitivity });
      res.modeUsed = roi.modeUsed;
      return res;
    };

    const primaryRoi = this._detectPart2Roi(srcCanvas, regionMode);
    let best = runRoi(primaryRoi);

    if (regionMode === "auto" && W <= H * 1.15 && (best.tens === null || best.ones === null)) {
      const altRoi = this._detectPart2Roi(srcCanvas, "portrait_br");
      const alt = runRoi(altRoi);
      const bestHits = (best.tens !== null ? 1 : 0) + (best.ones !== null ? 1 : 0);
      const altHits = (alt.tens !== null ? 1 : 0) + (alt.ones !== null ? 1 : 0);
      if (altHits > bestHits || (altHits === bestHits && alt.scoreMetric > best.scoreMetric + 0.4)) {
        best = alt;
      }
    }

    return best;
  },

  mergeBookletConsensus(omrList, maxMarks = 100) {
    if (!omrList || !omrList.length) return null;
    if (omrList.length === 1) {
      return { ...omrList[0], framesUsed: 1, consensusPct: 100 };
    }
    const base = omrList[omrList.length - 1];
    const n = omrList.length;

    const voteDigit = (key) => {
      const counts = {};
      omrList.forEach(item => {
        const v = item[key] === null || item[key] === undefined ? "NULL" : String(item[key]);
        counts[v] = (counts[v] || 0) + 1;
      });
      const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
      const winKey = sorted[0][0];
      const winVotes = sorted[0][1];
      return {
        digit: winKey === "NULL" ? null : Number(winKey),
        winVotes,
        unanimous: winVotes === n
      };
    };

    const tVote = voteDigit("tens");
    const oVote = voteDigit("ones");

    const avgFills = (key) => {
      const arr = base[key] || [];
      return arr.map((b, idx) => {
        let sum = 0, cnt = 0;
        for (let f = 0; f < n; f++) {
          const fItem = omrList[f][key]?.[idx];
          if (fItem) { sum += fItem.fill; cnt++; }
        }
        return { ...b, fill: cnt ? Number((sum / cnt).toFixed(3)) : b.fill };
      });
    };

    let marks = null;
    if (tVote.digit !== null && oVote.digit !== null) {
      marks = Math.min(Number(maxMarks || 100), tVote.digit * 10 + oVote.digit);
    } else if (tVote.digit === null && oVote.digit !== null) {
      marks = Math.min(Number(maxMarks || 100), oVote.digit);
    }

    const consensusPct = Math.round(((tVote.unanimous ? 1 : 0.5) + (oVote.unanimous ? 1 : 0.5)) * 50);
    const anyAmbig = omrList.some(x => x.ambiguous) || !tVote.unanimous || !oVote.unanimous;
    const reasons = [];
    if (base.reviewReason) reasons.push(base.reviewReason);
    if (!tVote.unanimous) reasons.push(`10s Frame Split (${tVote.winVotes}/${n})`);
    if (!oVote.unanimous) reasons.push(`1s Frame Split (${oVote.winVotes}/${n})`);

    return {
      ...base,
      tens: tVote.digit,
      ones: oVote.digit,
      marks,
      ambiguous: anyAmbig,
      reviewReason: reasons.join(" · "),
      tensFills: avgFills("tensFills"),
      onesFills: avgFills("onesFills"),
      framesUsed: n,
      consensusPct
    };
  },

  verifyStrictBookletGate({ qrRes, qrParsed, bcRes, match, omrRes, exam = {}, students = [] }) {
    let rejectCode = "";
    let rejectTitle = "";
    let rejectReason = "";

    const serial = (qrParsed && qrParsed.serial) || (bcRes && bcRes.text) || "";
    const hasQr = Boolean(qrRes && qrRes.text);
    const hasBc = Boolean(bcRes && bcRes.text);

    if (match && match.isMasterBlank) {
      rejectCode = "BLANK_BOOKLET";
      rejectTitle = "Blank / Master उत्तरपुस्तिका Blocked";
      rejectReason = "Yeh Blank Master booklet cover hai (koi student registered nahi hai). Sirf Registered Student ki उत्तरपुस्तिका hi scan karein.";
    } else if (!hasQr && !hasBc) {
      rejectCode = "NO_CODE";
      rejectTitle = "Unregistered / Missing QR & Code-39 Blocked";
      rejectReason = "Is photo me Registered उत्तरपुस्तिका ka QR Code ya Code-39 Barcode detect nahi hua. Galti se koi random page ya cut/blurry photo scan ho gayi hai.";
    } else if (hasQr && !hasBc && qrParsed && qrParsed.format === "plain" && !match.student) {
      rejectCode = "INVALID_QR";
      rejectTitle = "Invalid / Non-Booklet QR Code Blocked";
      rejectReason = "Yeh official Registered उत्तरपुस्तिका ka QR nahi hai — koi doosra document ya external QR scan ho gaya hai.";
    } else if (match && match.examMismatch) {
      rejectCode = "WRONG_EXAM";
      rejectTitle = "Dusre Exam Ki उत्तरपुस्तिका Blocked";
      rejectReason = `Yeh उत्तरपुस्तिका current active exam "${exam.name || exam.title || exam.id}" ki nahi hai. Sahi exam open karke scan karein.`;
    } else if (!match || !match.student) {
      rejectCode = "UNREGISTERED_STUDENT";
      rejectTitle = "Student Is Exam Me Registered Nahi Hai";
      rejectReason = (match && match.otherBatchStudentName)
        ? `Student "${match.otherBatchStudentName}" is exam ke registered batch me shamil nahi hai — scan blocked.`
        : `Booklet Serial (${serial || "Unknown"}) is exam ke registered students list (${students.length} students) me nahi mila.`;
    } else if (!hasQr && hasBc && omrRes && omrRes.lockedCorners < 2 && !omrRes.timingTickLocked && omrRes.marks === null) {
      rejectCode = "MISALIGNED";
      rejectTitle = "Part-2 Award-Sheet Cut / Misaligned — Blocked";
      rejectReason = `Part-2 Award-Sheet ke corner boxes (${omrRes.lockedCorners}/4) aur timing ticks cut ya blur hain. Poora Award-Sheet sidha frame me rakhkar scan karein.`;
    }

    const alignmentReport = omrRes ? {
      validCorners: omrRes.lockedCorners || 0,
      badCorners: omrRes.badCorners || [],
      leftTicks: omrRes.leftTicksCount || 0,
      rightTicks: omrRes.rightTicksCount || 0,
      timingTickLocked: Boolean(omrRes.timingTickLocked),
      isPinkDropout: Boolean(omrRes.isPinkDropout),
      ok: (omrRes.lockedCorners >= 3 || omrRes.timingTickLocked || hasQr)
    } : null;

    return {
      rejected: Boolean(rejectCode),
      rejectCode,
      rejectTitle,
      rejectReason,
      alignmentReport
    };
  },

  _drawRejectionBannerOnCanvas(canvas, rejectTitle, badCorners = []) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;
    ctx.fillStyle = "rgba(185, 28, 28, 0.92)";
    ctx.fillRect(0, 0, W, Math.max(64, Math.round(H * 0.10)));
    ctx.fillStyle = "#ffffff";
    ctx.font = `bold ${Math.max(16, Math.round(W * 0.036))}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("✕ SCAN REJECTED — SAVE BLOCKED", W / 2, Math.max(24, Math.round(H * 0.042)));
    ctx.fillStyle = "#fecaca";
    ctx.font = `bold ${Math.max(12, Math.round(W * 0.025))}px sans-serif`;
    ctx.fillText(String(rejectTitle || "Invalid / Unregistered Booklet").slice(0, 56), W / 2, Math.max(46, Math.round(H * 0.075)));
    ctx.textAlign = "left";
    if (badCorners && badCorners.length) {
      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = Math.max(4, Math.round(W * 0.008));
      ctx.strokeRect(4, 4, W - 8, H - 8);
    }
  },

  /* ==========================================================================
     6. UNIFIED AUTO-ORIENTED PIPELINE (0° / 90° / 180° / 270° + 3-FRAME CONSENSUS)
     ========================================================================== */
  async _decodeBarcodeAllBands(canvas) {
    const W = canvas.width;
    const H = canvas.height;
    let bcRes = { text: "", votes: 0, box: null };

    if (typeof window.BarcodeDetector !== "undefined") {
      try {
        const bd = new window.BarcodeDetector({ formats: ["code_39"] });
        const hits = await bd.detect(canvas);
        if (hits && hits.length && hits[0].rawValue) {
          const bb = hits[0].boundingBox || null;
          bcRes = {
            text: String(hits[0].rawValue).replace(/^\*|\*$/g, "").trim().toUpperCase(),
            votes: 10,
            box: bb ? { x: bb.x, y: bb.y, w: bb.width, h: bb.height } : null
          };
        }
      } catch (_) {}
    }

    if (!bcRes.text) {
      bcRes = this.decodeCode39FromCanvas(canvas, null);
    }
    if (!bcRes.text && W > H * 1.15) {
      const bands = [
        { x: W * 0.31, y: 0, w: W * 0.38, h: H * 0.42 },
        { x: 0, y: 0, w: W * 0.34, h: H * 0.42 },
        { x: W * 0.65, y: H * 0.25, w: W * 0.35, h: H * 0.35 }
      ];
      for (const b of bands) {
        const hit = this.decodeCode39FromCanvas(canvas, b);
        if (hit.text) { bcRes = hit; break; }
      }
    }
    return bcRes;
  },

  async _autoOrientAndDecode(canvas, rawFile = null, forcedDeg = null) {
    let working = canvas;
    let orientationDeg = 0;

    let qrRes = await this.decodeQrMultiPass(working, rawFile);
    let bcRes = { text: "", votes: 0, box: null };

    if (typeof forcedDeg === "number" && forcedDeg !== 0) {
      orientationDeg = ((forcedDeg % 360) + 360) % 360;
      working = this._rotateCanvas(canvas, orientationDeg);
      qrRes = await this.decodeQrMultiPass(working, rawFile);
      bcRes = await this._decodeBarcodeAllBands(working);
      return { working, orientationDeg, qrRes, bcRes };
    }

    // 1. If QR found, its finder geometry gives exact sheet rotation (0, 90, 180, or 270)!
    if (qrRes.text && qrRes.box && qrRes.box.rawLoc) {
      const rot = this._getQrOrientationRotation(qrRes.box);
      if (rot !== 0) {
        orientationDeg = rot;
        working = this._rotateCanvas(canvas, rot);
        qrRes = await this.decodeQrMultiPass(working, null);
      }
    }

    // 2. Try Code-39 on current upright candidate
    bcRes = await this._decodeBarcodeAllBands(working);

    // 3. If neither QR nor upright Code-39 read cleanly, probe 270° (-90° CW Portrait Printed Sheet!) and 90°!
    if (!qrRes.text && !bcRes.text) {
      for (const tryDeg of [270, 90, 180]) {
        const rotC = this._rotateCanvas(canvas, tryDeg);
        const tryBc = await this._decodeBarcodeAllBands(rotC);
        const tryQr = tryBc.text ? await this.decodeQrMultiPass(rotC, null) : { text: "", box: null, cropUrl: "" };
        if (tryBc.text || tryQr.text) {
          working = rotC;
          orientationDeg = tryDeg;
          bcRes = tryBc;
          if (tryQr.text) qrRes = tryQr;
          break;
        }
      }
    }

    // 4. Portrait A4 90°-Rotated fallback if QR was read by Html5Qrcode/BarcodeDetector without rawLoc and sheet is tall Portrait (H > W * 1.15)
    if (orientationDeg === 0 && !bcRes.text && working.height > working.width * 1.15) {
      const rot270 = this._rotateCanvas(canvas, 270);
      const tryBc = await this._decodeBarcodeAllBands(rot270);
      if (tryBc.text) {
        working = rot270;
        orientationDeg = 270;
        bcRes = tryBc;
        const tryQr = await this.decodeQrMultiPass(rot270, null);
        if (tryQr.text) qrRes = tryQr;
      }
    }

    return { working, orientationDeg, qrRes, bcRes };
  },

  async scanCanvas(canvas, { exam = {}, students = [], maxMarks = 50, rawFile = null, regionMode = "auto", sensitivity = "normal", extraCanvases = null } = {}) {
    this._lastScanCanvas = canvas;
    const t0 = Date.now();

    // 1. Auto-Orient (0° / 90° / 180° / 270°) & Decode QR + Code-39
    const oriented = await this._autoOrientAndDecode(canvas, rawFile, null);
    const working = oriented.working;
    const orientationDeg = oriented.orientationDeg;
    const qrRes = oriented.qrRes;
    const bcRes = oriented.bcRes;
    const W = working.width;
    const H = working.height;
    this._lastOrientedCanvas = working;

    const qrParsed = qrRes.text ? this.parseQrPayload(qrRes.text) : null;

    // 2. Match Student strictly against exam's eligible students
    const match = this.matchStudentFromCodes({
      qrParsed,
      barcodeText: bcRes.text,
      exam,
      students
    });

    // 3. Measure Quality + Evaluate Part-2 Award-Sheet OMR Marks (with 1–3 Frame Temporal Consensus!)
    const detQuality = this.detectBookletFrame(working, { maxSize: 480 });
    const primaryOmr = this.detectPart2AwardOmrMarks(working, maxMarks, { regionMode, sensitivity });

    let omrRes = primaryOmr;
    if (Array.isArray(extraCanvases) && extraCanvases.length > 0) {
      const omrList = [];
      for (const ec of extraCanvases) {
        if (!ec) continue;
        const ecWork = orientationDeg ? this._rotateCanvas(ec, orientationDeg) : ec;
        omrList.push(this.detectPart2AwardOmrMarks(ecWork, maxMarks, { regionMode, sensitivity }));
      }
      omrList.push(primaryOmr);
      omrRes = this.mergeBookletConsensus(omrList, maxMarks) || primaryOmr;
    }

    // 4. Enforce Strict Zero-Accidental-Scan & Registered-Booklet-Only Verification Gate
    const gate = this.verifyStrictBookletGate({
      qrRes,
      qrParsed,
      bcRes,
      match,
      omrRes,
      exam,
      students
    });

    // 5. Build annotated full-frame preview showing detected QR / Barcode / Rejection Banner
    const annC = document.createElement("canvas");
    const scale = Math.min(1, 960 / Math.max(W, H));
    annC.width = Math.round(W * scale);
    annC.height = Math.round(H * scale);
    const aCtx = annC.getContext("2d");
    aCtx.drawImage(working, 0, 0, annC.width, annC.height);

    if (qrRes.box) {
      aCtx.strokeStyle = gate.rejected ? "#ef4444" : "#10b981";
      aCtx.lineWidth = 3;
      aCtx.strokeRect(qrRes.box.x * scale, qrRes.box.y * scale, qrRes.box.w * scale, qrRes.box.h * scale);
      aCtx.fillStyle = gate.rejected ? "#dc2626" : "#059669";
      aCtx.fillRect(qrRes.box.x * scale, Math.max(0, qrRes.box.y * scale - 18), 96, 18);
      aCtx.fillStyle = "#ffffff";
      aCtx.font = "bold 11px monospace";
      aCtx.fillText(gate.rejected ? "QR BLOCKED" : "QR VERIFIED", qrRes.box.x * scale + 4, Math.max(12, qrRes.box.y * scale - 5));
    }
    if (bcRes.box) {
      aCtx.strokeStyle = gate.rejected ? "#ef4444" : "#2563eb";
      aCtx.lineWidth = 3;
      aCtx.strokeRect(bcRes.box.x * scale, bcRes.box.y * scale, bcRes.box.w * scale, bcRes.box.h * scale);
      aCtx.fillStyle = gate.rejected ? "#dc2626" : "#1d4ed8";
      aCtx.fillRect(bcRes.box.x * scale, Math.max(0, bcRes.box.y * scale - 18), 118, 18);
      aCtx.fillStyle = "#ffffff";
      aCtx.font = "bold 11px monospace";
      aCtx.fillText("CODE-39: " + bcRes.text.slice(0, 10), bcRes.box.x * scale + 4, Math.max(12, bcRes.box.y * scale - 5));
    }

    if (gate.rejected) {
      this._drawRejectionBannerOnCanvas(annC, gate.rejectTitle, omrRes.badCorners);
      if (omrRes.warpedCanvas) {
        this._drawRejectionBannerOnCanvas(omrRes.warpedCanvas, gate.rejectTitle, omrRes.badCorners);
        omrRes.warpedAwardUrl = omrRes.warpedCanvas.toDataURL("image/jpeg", 0.86);
      }
    }

    const serial = (qrParsed && qrParsed.serial) || bcRes.text || "";
    const detectedSet = (qrParsed && qrParsed.set) || "";

    return {
      ok: !gate.rejected,
      rejected: gate.rejected,
      rejectCode: gate.rejectCode,
      rejectTitle: gate.rejectTitle,
      rejectReason: gate.rejectReason,
      alignmentReport: gate.alignmentReport,
      elapsedMs: Date.now() - t0,
      orientationDeg,
      qrText: qrRes.text || "",
      qrCropUrl: qrRes.cropUrl || "",
      qrParsed,
      barcodeText: bcRes.text || "",
      barcodeVotes: bcRes.votes || 0,
      serial,
      student: gate.rejected ? null : match.student,
      stuId: (!gate.rejected && match.student) ? match.student.id : "",
      matchedBy: gate.rejected ? "" : match.matchedBy,
      detectedSet,
      tens: gate.rejected ? null : omrRes.tens,
      ones: gate.rejected ? null : omrRes.ones,
      marks: gate.rejected ? null : omrRes.marks,
      omrAmbiguous: Boolean(omrRes.ambiguous),
      reviewReason: omrRes.reviewReason || "",
      tensFills: omrRes.tensFills || [],
      onesFills: omrRes.onesFills || [],
      lockedCorners: omrRes.lockedCorners,
      badCorners: omrRes.badCorners || [],
      timingTickLocked: omrRes.timingTickLocked,
      isPinkDropout: omrRes.isPinkDropout,
      modeUsed: omrRes.modeUsed,
      gridProfile: omrRes.gridProfile,
      confidence: omrRes.confidence,
      framesUsed: omrRes.framesUsed || 1,
      consensusPct: omrRes.consensusPct != null ? omrRes.consensusPct : 100,
      quality: detQuality ? detQuality.quality : null,
      annotatedUrl: annC.toDataURL("image/jpeg", 0.84),
      warpedAwardUrl: omrRes.warpedAwardUrl
    };
  },

  async scanMultiFrames(frames, opts = {}) {
    if (!frames || !frames.length) return null;
    const primary = frames[frames.length - 1];
    const extras = frames.slice(0, frames.length - 1).map(f => f && (f.canvas || f)).filter(Boolean);
    return await this.scanCanvas(primary.canvas || primary, {
      ...opts,
      extraCanvases: extras
    });
  },

  async scanImageFile(file, opts = {}) {
    const img = await new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => { URL.revokeObjectURL(url); resolve(im); };
      im.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Image load failed")); };
      im.src = url;
    });
    const maxDim = 1800;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * scale));
    c.height = Math.max(1, Math.round(img.height * scale));
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const res = await this.scanCanvas(c, { ...opts, rawFile: file });
    res.fileName = file.name || "Booklet_Photo.jpg";
    return res;
  },

  /* ==========================================================================
     7. BUILT-IN TEST FILLED BSEB AWARD-SHEET PNG GENERATOR (FOR 1-CLICK DEMO)
     ========================================================================== */
  generateTestAwardSheetCanvas({ exam = {}, student = null, tenant = {}, config = null, sampleMarks = 43 } = {}) {
    const W = 720;
    const H = 1440;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    const cfg = config || (window.YouNexBsebBooklet ? window.YouNexBsebBooklet.getDefaultConfig(exam, tenant) : { rollCode: "81001", subjectCode: "101", maxMarks: 50 });
    const serial = window.YouNexBsebBooklet ? window.YouNexBsebBooklet.buildCopySerial(exam, student, !student) : "UB26-101";
    const clampedMarks = Math.max(0, Math.min(Number(cfg.maxMarks || 99), Number(sampleMarks || 43)));
    const tens = Math.floor(clampedMarks / 10);
    const ones = clampedMarks % 10;

    // 1. Draw 4 Corner Black Fiducials + 4-Side Timing Tracks
    const fid = 18;
    const pad = 16;
    ctx.fillStyle = "#000000";
    ctx.fillRect(pad, pad, fid, fid);
    ctx.fillRect(W - pad - fid, pad, fid, fid);
    ctx.fillRect(pad, H - pad - fid, fid, fid);
    ctx.fillRect(W - pad - fid, H - pad - fid, fid, fid);

    for (let i = 1; i <= 14; i++) {
      const tx = pad + fid + 14 + (i - 1) * ((W - 2 * (pad + fid + 14)) / 14);
      ctx.fillRect(tx, pad + 4, 14, 9);
      ctx.fillRect(tx, H - pad - 13, 14, 9);
    }
    for (let i = 1; i <= 26; i++) {
      const ty = pad + fid + 18 + (i - 1) * ((H - 2 * (pad + fid + 18)) / 26);
      ctx.fillRect(pad + 3, ty, 12, 8);
      ctx.fillRect(W - pad - 15, ty, 12, 8);
    }

    // 2. Sharp 0px Outer Card Border (BSEB Pink)
    const cx0 = 46, cy0 = 46, cw = W - 92, ch = H - 92;
    ctx.strokeStyle = "#b82368";
    ctx.lineWidth = 3;
    ctx.strokeRect(cx0, cy0, cw, ch);

    ctx.fillStyle = "#fce7f1";
    ctx.fillRect(cx0 + 2, cy0 + 2, cw - 4, 72);
    ctx.fillStyle = "#7a1041";
    ctx.font = "bold 20px Arial, sans-serif";
    ctx.fillText((tenant.name || "COACHING INSTITUTE").slice(0, 26).toUpperCase(), cx0 + 16, cy0 + 30);
    ctx.font = "bold 14px Arial, sans-serif";
    ctx.fillStyle = "#b01c60";
    ctx.fillText("PART-2 : EXAMINER AWARD-SHEET · " + (exam.subject || "SUBJECT"), cx0 + 16, cy0 + 54);
    ctx.fillStyle = "#000000";
    ctx.font = "bold 18px monospace";
    ctx.fillText(serial, cx0 + cw - 138, cy0 + 48);

    // 3. REAL ISO CODE-39 BARCODE
    const bcY = cy0 + 92;
    const bcH = 84;
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 2;
    ctx.strokeRect(cx0 + 16, bcY, cw - 32, bcH + 34);
    const map = (window.YouNexBsebBooklet && window.YouNexBsebBooklet.CODE39_MAP) || this.CODE39_FALLBACK;
    const enc = `*${serial.toUpperCase().replace(/[^0-9A-Z\-. $/+%]/g, "").slice(0, 14)}*`;
    let totalUnits = 0;
    for (let i = 0; i < enc.length; i++) {
      const p = map[enc[i]] || map["-"];
      for (let j = 0; j < 9; j++) totalUnits += (p[j] === "w" ? 2.6 : 1);
      if (i < enc.length - 1) totalUnits += 1;
    }
    const barAreaX = cx0 + 42;
    const barAreaW = cw - 84;
    const unitPx = barAreaW / totalUnits;
    let curX = barAreaX;
    ctx.fillStyle = "#000000";
    for (let i = 0; i < enc.length; i++) {
      const p = map[enc[i]] || map["-"];
      for (let j = 0; j < 9; j++) {
        const w = (p[j] === "w" ? 2.6 : 1) * unitPx;
        if (j % 2 === 0) ctx.fillRect(curX, bcY + 10, w, bcH - 6);
        curX += w;
      }
      curX += unitPx;
    }
    ctx.font = "bold 17px monospace";
    ctx.textAlign = "center";
    ctx.fillText(enc, W / 2, bcY + bcH + 24);
    ctx.textAlign = "left";

    // 4. Solid Pink Warning Band + Real QR + Marks Summary
    const bandY = bcY + bcH + 48;
    ctx.fillStyle = "#b01c60";
    ctx.fillRect(cx0 + 16, bandY, cw - 32, 34);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 14px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("EXAMINER EVALUATION AWARD-SHEET (ONLY FOR EXAMINER)", W / 2, bandY + 22);
    ctx.textAlign = "left";

    const tblY = bandY + 48;
    ctx.strokeStyle = "#b82368";
    ctx.lineWidth = 1.5;
    for (let r = 0; r <= 10; r++) {
      const ry = tblY + r * 42;
      ctx.strokeRect(cx0 + 16, ry, cw - 208, 42);
      if (r === 0) {
        ctx.fillStyle = "#fce7f1";
        ctx.fillRect(cx0 + 17, ry + 1, cw - 210, 40);
        ctx.fillStyle = "#7a1041";
        ctx.font = "bold 14px Arial, sans-serif";
        ctx.fillText("Q.No.        Marks Awarded", cx0 + 30, ry + 26);
      } else if (r === 10) {
        ctx.fillStyle = "#fdf2f7";
        ctx.fillRect(cx0 + 17, ry + 1, cw - 210, 40);
        ctx.fillStyle = "#000000";
        ctx.font = "bold 16px monospace";
        ctx.fillText(`GRAND TOTAL:   ${clampedMarks} / ${cfg.maxMarks || 50}`, cx0 + 28, ry + 26);
      } else {
        ctx.fillStyle = "#334155";
        ctx.font = "bold 13px monospace";
        ctx.fillText(`Q.${String(r).padStart(2, "0")}`, cx0 + 30, ry + 26);
      }
    }

    const qrPayload = student
      ? `YOUNEX-BSEB|SR:${serial}|ROLL:${cfg.rollCode}/${student.admNo || ""}|NAME:${String(student.name || "").slice(0, 28)}|SUB:${cfg.subjectCode}`
      : `YOUNEX-BSEB|SR:${serial}|RC:${cfg.rollCode}|SUB:${cfg.subjectCode}|MASTER`;
    const qrBoxX = cx0 + cw - 178;
    const qrBoxY = tblY;
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 2;
    ctx.strokeRect(qrBoxX, qrBoxY, 162, 162);
    if (typeof window.QRCode === "function" && document.body) {
      const holder = document.createElement("div");
      holder.style.cssText = "position:fixed;left:-12000px;top:-12000px;";
      document.body.appendChild(holder);
      try {
        new window.QRCode(holder, { text: qrPayload, width: 148, height: 148, colorDark: "#000000", colorLight: "#ffffff" });
        const qCanvas = holder.querySelector("canvas");
        if (qCanvas) ctx.drawImage(qCanvas, qrBoxX + 7, qrBoxY + 7, 148, 148);
      } catch (_) {}
      if (holder.parentNode) holder.parentNode.removeChild(holder);
    }
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 12px monospace";
    ctx.fillText(student ? String(student.name || "").slice(0, 18) : "MASTER COPY", qrBoxX + 4, qrBoxY + 186);
    ctx.font = "12px monospace";
    ctx.fillText("Roll: " + (student ? student.admNo : "000"), qrBoxX + 4, qrBoxY + 206);

    // 5. OMR MARKS GRID
    const omrBoxY = Math.round(H * 0.77);
    const omrBoxH = Math.round(H * 0.14);
    ctx.fillStyle = "#fdf2f7";
    ctx.fillRect(cx0 + 16, omrBoxY, cw - 32, omrBoxH);
    ctx.strokeStyle = "#b82368";
    ctx.lineWidth = 2;
    ctx.strokeRect(cx0 + 16, omrBoxY, cw - 32, omrBoxH);

    ctx.fillStyle = "#7a1041";
    ctx.font = "bold 14px Arial, sans-serif";
    ctx.fillText(`OMR MARKS GRID (DARKEN BUBBLES) — TOTAL: [${tens}][${ones}]`, cx0 + 28, omrBoxY + 24);

    const fMinX = pad + fid / 2;
    const fSpanX = W - 2 * fMinX;
    const fMinY = pad + fid / 2;
    const fSpanY = H - 2 * fMinY;

    const drawOmrRow = (normY, label, filledDigit) => {
      const cy = Math.round(fMinY + fSpanY * normY);
      ctx.fillStyle = "#000000";
      ctx.fillRect(Math.round(fMinX + fSpanX * 0.095), cy - 5, 24, 10);
      ctx.fillStyle = "#7a1041";
      ctx.font = "bold 14px monospace";
      ctx.fillText(label, Math.round(fMinX + fSpanX * 0.155), cy + 5);

      const sX = fMinX + fSpanX * 0.275;
      const eX = fMinX + fSpanX * 0.885;
      const step = (eX - sX) / 9;
      for (let d = 0; d < 10; d++) {
        const bx = Math.round(sX + d * step);
        ctx.beginPath();
        ctx.arc(bx, cy, 15, 0, Math.PI * 2);
        if (d === filledDigit) {
          ctx.fillStyle = "#0f172a";
          ctx.fill();
        } else {
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.strokeStyle = "#b82368";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = "#b01c60";
          ctx.font = "bold 13px monospace";
          ctx.textAlign = "center";
          ctx.fillText(String(d), bx, cy + 5);
          ctx.textAlign = "left";
        }
      }
    };

    drawOmrRow(0.818, "10s", tens);
    drawOmrRow(0.865, "1s", ones);

    const signY = omrBoxY + omrBoxH + 18;
    const signW = (cw - 48) / 3;
    ["Examiner", "Head Examiner", "Scrutinizer"].forEach((lbl, idx) => {
      const sx = cx0 + 16 + idx * (signW + 8);
      ctx.strokeStyle = "#b82368";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(sx, signY, signW, 56);
      ctx.fillStyle = "#7a1041";
      ctx.font = "bold 12px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(lbl, sx + signW / 2, signY + 46);
      ctx.textAlign = "left";
    });

    return { canvas: c, serial, marks: clampedMarks, tens, ones };
  },

  /* ==========================================================================
     8. FULL-SCREEN LIVE AR CAMERA उत्तरपुस्तिका SCANNER (OMR-GRADE 3-FRAME LOCK)
     ========================================================================== */
  async openLiveCamera(opts = {}) {
    if (this.cam.isOpen) this.closeLiveCamera();
    this.cam.options = opts || {};
    this.cam.isOpen = true;
    this.cam.autoScan = true;
    this.cam.continuousMode = !!opts.continuousMode;
    this.cam.busy = false;
    this.cam.cooldownUntil = 0;
    this.cam.sessionCount = 0;
    this.cam.lastCorners = null;
    this.cam.steadyFrames = [];
    this.cam.torchOn = false;
    this.cam.torchSupported = false;

    this._mountCameraOverlay();
    await this._startCameraStream();
  },

  closeLiveCamera() {
    this.cam.isOpen = false;
    this.cam.busy = false;
    if (this.cam.loopTimer) {
      clearTimeout(this.cam.loopTimer);
      this.cam.loopTimer = null;
    }
    this._stopCameraStream();
    if (window.YouNexLiveMonitor) {
      window.YouNexLiveMonitor.stopBroadcast();
      window.YouNexLiveMonitor.closeScannerDrawer();
    }
    const el = document.getElementById("younexBsebCamOverlay");
    if (el) el.remove();
    if (typeof this.cam.options.onClose === "function") {
      try { this.cam.options.onClose(this.cam.sessionCount); } catch (_) {}
    }
    if (window.EduSaaS && window.EduSaaS._deferredRender) {
      window.EduSaaS._deferredRender = false;
      window.EduSaaS.scheduleRender();
    }
  },

  _stopCameraStream() {
    if (this.cam.stream) {
      try { this.cam.stream.getTracks().forEach(t => t.stop()); } catch (_) {}
    }
    this.cam.stream = null;
    this.cam.videoTrack = null;
    this.cam.torchOn = false;
    this.cam.torchSupported = false;
  },

  _mountCameraOverlay() {
    const old = document.getElementById("younexBsebCamOverlay");
    if (old) old.remove();

    const examName = this.cam.options.examName || "BSEB उत्तरपुस्तिका Scanner";
    const div = document.createElement("div");
    div.id = "younexBsebCamOverlay";
    div.style.cssText = "position:fixed;inset:0;z-index:99999;background:#020617;color:#f8fafc;display:flex;flex-direction:column;font-family:Inter,system-ui,-apple-system,sans-serif;user-select:none;-webkit-user-select:none;touch-action:manipulation;";

    div.innerHTML = `
      <!-- TOP BAR -->
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;background:rgba(15,23,42,0.94);border-bottom:1px solid rgba(148,163,184,0.2);z-index:3;">
        <div style="min-width:0;">
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="width:9px;height:9px;border-radius:50%;background:#ec4899;box-shadow:0 0 8px #ec4899;display:inline-block;"></span>
            <span style="font-size:13.5px;font-weight:800;letter-spacing:0.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">LIVE उत्तरपुस्तिका SCANNER · 3-FRAME LOCK</span>
          </div>
          <div style="font-size:11px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${this.esc(examName)} · Registered QR/Code-39 Only</div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
          <button id="ynBsebTorchBtn" onclick="YouNexBsebScanner.toggleTorch()" style="display:none;align-items:center;gap:4px;background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:8px;padding:6px 10px;font-size:11.5px;font-weight:700;cursor:pointer;">
            <span class="material-icons-round" style="font-size:16px;">flashlight_on</span> Flash
          </button>
          <button onclick="YouNexBsebScanner.switchCamera()" title="Switch Camera" style="display:inline-flex;align-items:center;gap:4px;background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:8px;padding:6px 10px;font-size:11.5px;font-weight:700;cursor:pointer;">
            <span class="material-icons-round" style="font-size:16px;">cameraswitch</span>
          </button>
          <button onclick="YouNexBsebScanner.closeLiveCamera()" style="display:inline-flex;align-items:center;gap:4px;background:#dc2626;color:#fff;border:none;border-radius:8px;padding:6px 11px;font-size:12px;font-weight:800;cursor:pointer;">
            <span class="material-icons-round" style="font-size:16px;">close</span> Close
          </button>
        </div>
      </div>

      <!-- LIVE CAMERA VIEWFINDER STAGE WITH AR POLYGON OVERLAY -->
      <div id="ynBsebStage" style="position:relative;flex:1;overflow:hidden;background:#000;display:flex;align-items:center;justify-content:center;">
        <video id="ynBsebVideo" autoplay playsinline muted style="width:100%;height:100%;object-fit:cover;"></video>
        <canvas id="ynBsebCanvas" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;"></canvas>

        <!-- SHUTTER FLASH FEEDBACK -->
        <div id="ynBsebFlash" style="position:absolute;inset:0;background:#10b981;opacity:0;pointer-events:none;transition:opacity 0.22s ease;"></div>

        <!-- LIVE TELEMETRY BAR (CORNERS · FOCUS · 3-FRAME LOCK) -->
        <div style="position:absolute;top:12px;left:12px;right:12px;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none;z-index:2;">
          <div id="ynBsebStatus" style="background:rgba(15,23,42,0.88);backdrop-filter:blur(6px);border:1px solid rgba(244,114,182,0.4);border-radius:10px;padding:7px 14px;font-size:12.5px;font-weight:800;color:#fde68a;text-align:center;max-width:94%;">
            Starting Rear HD Camera...
          </div>
          <div id="ynBsebMetricsRow" style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;">
            <span id="ynBsebCornerTag" style="background:rgba(15,23,42,0.82);border:1px solid rgba(148,163,184,0.3);border-radius:6px;padding:3px 8px;font-size:11px;font-weight:700;color:#cbd5e1;">Corners: 0/4</span>
            <span id="ynBsebFocusTag" style="background:rgba(15,23,42,0.82);border:1px solid rgba(148,163,184,0.3);border-radius:6px;padding:3px 8px;font-size:11px;font-weight:700;color:#cbd5e1;">Focus: --</span>
            <span id="ynBsebSteadyTag" style="background:rgba(15,23,42,0.82);border:1px solid rgba(148,163,184,0.3);border-radius:6px;padding:3px 8px;font-size:11px;font-weight:700;color:#cbd5e1;">3-Frame Lock: 0/3</span>
          </div>
        </div>

        <!-- CONTINUOUS MODE INSTANT RESULT POPUP (VERIFIED OR REJECTED) -->
        <div id="ynBsebBatchCard" style="display:none;position:absolute;left:12px;right:12px;bottom:14px;z-index:4;background:rgba(15,23,42,0.96);border:2px solid #10b981;border-radius:14px;padding:12px 14px;box-shadow:0 16px 40px rgba(0,0,0,0.65);max-width:520px;margin:0 auto;"></div>

        <!-- CAMERA ERROR PANEL -->
        <div id="ynBsebCamErr" style="display:none;position:absolute;inset:16px;z-index:5;background:rgba(15,23,42,0.96);border:1px solid #475569;border-radius:14px;padding:24px;max-width:420px;margin:auto;height:fit-content;text-align:center;">
          <span class="material-icons-round" style="font-size:42px;color:#f59e0b;">no_photography</span>
          <div id="ynBsebCamErrTitle" style="font-size:15px;font-weight:800;margin-top:8px;">Camera Access Unavailable</div>
          <div id="ynBsebCamErrMsg" style="font-size:12.5px;color:#cbd5e1;margin-top:6px;line-height:1.5;"></div>
          <div style="display:flex;gap:8px;justify-content:center;margin-top:14px;flex-wrap:wrap;">
            <button onclick="YouNexBsebScanner._startCameraStream()" style="background:#2563eb;color:#fff;border:none;border-radius:8px;padding:8px 14px;font-size:12.5px;font-weight:700;cursor:pointer;">Retry Camera</button>
            <button onclick="YouNexBsebScanner.closeLiveCamera()" style="background:#334155;color:#fff;border:none;border-radius:8px;padding:8px 14px;font-size:12.5px;font-weight:700;cursor:pointer;">Use Photo Upload</button>
          </div>
        </div>

        ${window.YouNexLiveMonitor ? window.YouNexLiveMonitor.renderScannerDrawerHtml("bseb") : ""}
      </div>

      <!-- BOTTOM CONTROL DOCK -->
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:10px 10px;background:rgba(15,23,42,0.96);border-top:1px solid rgba(148,163,184,0.2);z-index:3;">
        <button id="ynBsebAutoBtn" onclick="YouNexBsebScanner.toggleAutoScan()" style="display:flex;flex-direction:column;align-items:center;gap:2px;background:#064e3b;color:#a7f3d0;border:1px solid #10b981;border-radius:10px;padding:7px 8px;font-size:10.5px;font-weight:800;cursor:pointer;min-width:74px;">
          <span class="material-icons-round" style="font-size:18px;">auto_awesome</span>
          <span id="ynBsebAutoLbl">Auto-Lock: ON</span>
        </button>

        <button id="ynBsebShutterBtn" onclick="YouNexBsebScanner.captureNow()" title="Capture & Verify Now" style="width:58px;height:58px;border-radius:50%;background:#fff;border:4px solid #ec4899;box-shadow:0 0 0 3px rgba(236,72,153,0.28);display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;">
          <span class="material-icons-round" style="font-size:26px;color:#0f172a;">document_scanner</span>
        </button>

        <button id="ynBsebContBtn" onclick="YouNexBsebScanner.toggleContinuous()" style="display:flex;flex-direction:column;align-items:center;gap:2px;background:${this.cam.continuousMode ? "#1d4ed8" : "#1e293b"};color:${this.cam.continuousMode ? "#dbeafe" : "#cbd5e1"};border:1px solid ${this.cam.continuousMode ? "#3b82f6" : "#475569"};border-radius:10px;padding:7px 8px;font-size:10.5px;font-weight:800;cursor:pointer;min-width:78px;">
          <span class="material-icons-round" style="font-size:18px;">burst_mode</span>
          <span id="ynBsebContLbl">${this.cam.continuousMode ? "Rapid Batch: ON" : "Single Booklet"}</span>
        </button>

        <button id="ynBsebLiveViewBtn" type="button" class="yn-live-dock-btn ${window.YouNexLiveMonitor?.isBroadcasting ? "is-casting" : ""}" title="Live WebRTC View & Marks Table" aria-label="Live View and Marks Entry" onclick="if(window.YouNexLiveMonitor)YouNexLiveMonitor.toggleScannerDrawer('bseb')">
          <span id="ynBsebLiveDot" class="yn-live-dock-dot" style="background:${window.YouNexLiveMonitor?.isBroadcasting ? "#10b981" : "#64748b"};"></span>
          <span class="material-icons-round" style="font-size:18px;">cast_connected</span>
          <span style="display:inline-flex;align-items:center;gap:3px;">Live View <b id="ynBsebLiveCount" style="background:rgba(56,189,248,0.2);color:#7dd3fc;padding:0 4px;border-radius:4px;font-size:10px;">${window.YouNexLiveMonitor?.entries?.length || 0}</b></span>
        </button>
      </div>
    `;

    document.body.appendChild(div);
  },

  async _startCameraStream() {
    this._stopCameraStream();
    const errEl = document.getElementById("ynBsebCamErr");
    if (errEl) errEl.style.display = "none";

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this._showCamError("Camera API Not Supported", "Is device/browser me live camera nahi mila. Kripya HTTPS par kholein ya Photo Upload use karein.");
      return;
    }

    const tries = [
      { video: { facingMode: { exact: this.cam.facingMode }, width: { ideal: 1920, min: 1080 }, height: { ideal: 1080, min: 720 }, focusMode: "continuous" }, audio: false },
      { video: { facingMode: { ideal: this.cam.facingMode }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false },
      { video: true, audio: false }
    ];

    let stream = null;
    let lastErr = null;
    for (const c of tries) {
      try { stream = await navigator.mediaDevices.getUserMedia(c); if (stream) break; } catch (e) { lastErr = e; }
    }

    if (!stream || !this.cam.isOpen) {
      if (stream) stream.getTracks().forEach(t => t.stop());
      this._showCamError("Camera Permission Denied", (lastErr && lastErr.name === "NotAllowedError")
        ? "Browser settings me Camera permission Allow karein aur 'Retry Camera' dabayein."
        : "Rear camera start nahi ho saka (" + (lastErr?.message || "Camera busy") + ").");
      return;
    }

    this.cam.stream = stream;
    const video = document.getElementById("ynBsebVideo");
    if (video) {
      video.srcObject = stream;
      try { await video.play(); } catch (_) {}
    }

    const track = stream.getVideoTracks()[0] || null;
    this.cam.videoTrack = track;
    if (track && typeof track.getCapabilities === "function") {
      try {
        const caps = track.getCapabilities();
        this.cam.torchSupported = !!caps.torch;
        const tBtn = document.getElementById("ynBsebTorchBtn");
        if (tBtn) tBtn.style.display = this.cam.torchSupported ? "inline-flex" : "none";
        if (caps && caps.focusMode && caps.focusMode.includes("continuous")) {
          track.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
        }
      } catch (_) {}
    }

    this._setCamStatus("Registered उत्तरपुस्तिका / Part-2 Award-Sheet ko frame me rakhein", "#fde68a");
    if (window.YouNexLiveMonitor) {
      window.YouNexLiveMonitor.startBroadcast(stream, "booklet", {
        examId: this.cam.options?.exam?.id || "",
        examName: this.cam.options?.examName || ""
      });
    }
    this._scheduleScanTick();
  },

  _showCamError(title, msg) {
    const box = document.getElementById("ynBsebCamErr");
    const t = document.getElementById("ynBsebCamErrTitle");
    const m = document.getElementById("ynBsebCamErrMsg");
    if (t) t.textContent = title;
    if (m) m.textContent = msg;
    if (box) box.style.display = "block";
  },

  _setCamStatus(txt, color = "") {
    const el = document.getElementById("ynBsebStatus");
    if (el) {
      el.textContent = txt;
      if (color) el.style.color = color;
    }
  },

  async toggleTorch() {
    if (!this.cam.videoTrack || !this.cam.torchSupported) return;
    try {
      this.cam.torchOn = !this.cam.torchOn;
      await this.cam.videoTrack.applyConstraints({ advanced: [{ torch: this.cam.torchOn }] });
      const btn = document.getElementById("ynBsebTorchBtn");
      if (btn) {
        btn.style.background = this.cam.torchOn ? "#eab308" : "#1e293b";
        btn.style.color = this.cam.torchOn ? "#0f172a" : "#f8fafc";
      }
    } catch (_) { this.cam.torchOn = false; }
  },

  async switchCamera() {
    this.cam.facingMode = this.cam.facingMode === "environment" ? "user" : "environment";
    this.cam.steadyFrames = [];
    this.cam.lastCorners = null;
    await this._startCameraStream();
    if (window.YouNexLiveMonitor && this.cam.stream) {
      window.YouNexLiveMonitor.updateStreamTrack(this.cam.stream);
    }
  },

  toggleAutoScan() {
    this.cam.autoScan = !this.cam.autoScan;
    const lbl = document.getElementById("ynBsebAutoLbl");
    const btn = document.getElementById("ynBsebAutoBtn");
    if (lbl) lbl.textContent = this.cam.autoScan ? "Auto-Lock: ON" : "Auto-Lock: OFF";
    if (btn) {
      btn.style.background = this.cam.autoScan ? "#064e3b" : "#1e293b";
      btn.style.color = this.cam.autoScan ? "#a7f3d0" : "#cbd5e1";
      btn.style.borderColor = this.cam.autoScan ? "#10b981" : "#475569";
    }
  },

  toggleContinuous() {
    this.cam.continuousMode = !this.cam.continuousMode;
    const lbl = document.getElementById("ynBsebContLbl");
    const btn = document.getElementById("ynBsebContBtn");
    if (lbl) lbl.textContent = this.cam.continuousMode ? `Rapid Batch (${this.cam.sessionCount})` : "Single Booklet";
    if (btn) {
      btn.style.background = this.cam.continuousMode ? "#1d4ed8" : "#1e293b";
      btn.style.color = this.cam.continuousMode ? "#dbeafe" : "#cbd5e1";
      btn.style.borderColor = this.cam.continuousMode ? "#3b82f6" : "#475569";
    }
  },

  _grabVideoCanvas() {
    const video = document.getElementById("ynBsebVideo");
    if (!video || !video.videoWidth || !video.videoHeight) return null;
    const c = document.createElement("canvas");
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(video, 0, 0, c.width, c.height);
    return c;
  },

  _computeCornerJitter(prev, curr, refW) {
    if (!prev || !curr || prev.length !== 4 || curr.length !== 4) return 0;
    let maxD = 0;
    for (let i = 0; i < 4; i++) {
      const d = Math.hypot(curr[i].x - prev[i].x, curr[i].y - prev[i].y);
      if (d > maxD) maxD = d;
    }
    return maxD / Math.max(1, refW);
  },

  _scheduleScanTick() {
    if (!this.cam.isOpen) return;
    if (this.cam.loopTimer) clearTimeout(this.cam.loopTimer);
    this.cam.loopTimer = setTimeout(() => this._liveTick(), 105);
  },

  async _liveTick() {
    if (!this.cam.isOpen) return;
    const video = document.getElementById("ynBsebVideo");
    const canvas = document.getElementById("ynBsebCanvas");
    if (!video || !canvas || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      return this._scheduleScanTick();
    }

    if (this.cam.busy) {
      this._drawOverlay(canvas, video, this.cam.lastCorners, Boolean(this.cam.lastCorners), true, 1);
      return this._scheduleScanTick();
    }

    const now = Date.now();
    const inCooldown = now < this.cam.cooldownUntil;
    const det = this.detectBookletFrame(video, { maxSize: 420, fast: true });

    const cornerTag = document.getElementById("ynBsebCornerTag");
    const focusTag = document.getElementById("ynBsebFocusTag");
    const steadyTag = document.getElementById("ynBsebSteadyTag");

    const q = (det && det.quality) || { sharp: false, sharpness: 0, glareRatio: 0, ok: false, hint: "Sheet ko frame me rakhein" };

    if (focusTag) {
      focusTag.textContent = q.sharpness ? (q.sharp ? `Sharp ✓ (${q.sharpness})` : `Blur (${q.sharpness})`) : "Focus: --";
      focusTag.style.color = q.sharp ? "#6ee7b7" : (q.sharpness ? "#fca5a5" : "#cbd5e1");
      focusTag.style.borderColor = q.sharp ? "#10b981" : (q.sharpness ? "#ef4444" : "rgba(148,163,184,0.3)");
    }

    if (det && det.locked && det.corners) {
      const jitter = this._computeCornerJitter(this.cam.lastCorners, det.corners, video.videoWidth);
      this.cam.lastCorners = det.corners;
      const isSteady = jitter < 0.018;
      const isGoodFrame = q.ok && isSteady;

      if (cornerTag) {
        cornerTag.textContent = `4/4 ${det.sheetKind || "Locked"} ✓`;
        cornerTag.style.color = "#6ee7b7";
        cornerTag.style.borderColor = "#10b981";
      }

      if (!inCooldown && isGoodFrame) {
        this.cam.steadyFrames.push({ corners: det.corners });
        if (this.cam.steadyFrames.length > this.cam.REQUIRED_STEADY) this.cam.steadyFrames.shift();
      } else if (!isSteady || !q.ok) {
        this.cam.steadyFrames = [];
      }

      const stCount = this.cam.steadyFrames.length;
      if (steadyTag) {
        steadyTag.textContent = `3-Frame Lock: ${stCount}/${this.cam.REQUIRED_STEADY}`;
        steadyTag.style.color = stCount >= this.cam.REQUIRED_STEADY ? "#6ee7b7" : "#93c5fd";
        steadyTag.style.borderColor = stCount >= this.cam.REQUIRED_STEADY ? "#10b981" : "#3b82f6";
      }

      if (inCooldown) {
        this._setCamStatus("Processed! Agli उत्तरपुस्तिका camera ke neeche rakhein...", "#93c5fd");
      } else if (!q.ok) {
        this._setCamStatus(q.hint || "Hold steady & focus", "#fde68a");
      } else if (!isSteady) {
        this._setCamStatus("4/4 Corners Locked — Haath 1 second sthir rakhein...", "#6ee7b7");
      } else if (stCount < this.cam.REQUIRED_STEADY) {
        this._setCamStatus(`Verifying Stability (${stCount}/${this.cam.REQUIRED_STEADY}) — Mat hilayein!`, "#34d399");
      } else {
        this._setCamStatus("✓ 3-FRAME LOCK ACHIEVED — Capturing Ultra-HD...", "#10b981");
      }

      this._drawOverlay(canvas, video, det.corners, true, false, stCount / this.cam.REQUIRED_STEADY);
      if (window.YouNexLiveMonitor) {
        window.YouNexLiveMonitor.updateTelemetry({
          sourceKind: "booklet",
          statusText: document.getElementById("ynBsebStatus")?.textContent || "Locked",
          cornersText: cornerTag ? cornerTag.textContent : "4/4 ✓",
          focusText: focusTag ? focusTag.textContent : "--",
          steadyText: steadyTag ? steadyTag.textContent : `${stCount}/${this.cam.REQUIRED_STEADY}`
        });
      }

      if (this.cam.autoScan && !inCooldown && stCount >= this.cam.REQUIRED_STEADY) {
        this.cam.steadyFrames = [];
        await this._captureTripleConsensus(video);
        return;
      }
    } else {
      // If 4 outer corners not yet locked (e.g. close-up of Part-3 Foil QR or Part-2 Barcode), probe sharp frame for QR/Barcode lock
      this.cam.lastCorners = null;
      if (cornerTag) {
        const lc = det ? det.lockedCount : 0;
        cornerTag.textContent = lc > 0 ? `Corners: ${lc}/4` : "Corners: 0/4";
        cornerTag.style.color = lc >= 2 ? "#fde68a" : "#fca5a5";
        cornerTag.style.borderColor = lc >= 2 ? "#f59e0b" : "#ef4444";
      }

      let codeHit = false;
      if (this.cam.autoScan && !inCooldown && q.ok) {
        const snap = this._grabVideoCanvas();
        if (snap) {
          const qr = await this.decodeQrMultiPass(snap, null);
          const bc = qr.text ? { text: "" } : await this._decodeBarcodeAllBands(snap);
          if (qr.text || bc.text) {
            codeHit = true;
            this.cam.steadyFrames.push({ code: true });
            if (this.cam.steadyFrames.length > this.cam.REQUIRED_STEADY) this.cam.steadyFrames.shift();
          } else {
            this.cam.steadyFrames = [];
          }
        }
      } else if (!q.ok) {
        this.cam.steadyFrames = [];
      }

      const stCount = this.cam.steadyFrames.length;
      if (steadyTag) {
        steadyTag.textContent = `3-Frame Lock: ${stCount}/${this.cam.REQUIRED_STEADY}`;
        steadyTag.style.color = stCount >= this.cam.REQUIRED_STEADY ? "#6ee7b7" : "#cbd5e1";
        steadyTag.style.borderColor = stCount >= this.cam.REQUIRED_STEADY ? "#10b981" : "rgba(148,163,184,0.3)";
      }

      if (inCooldown) {
        this._setCamStatus("Ready — Agli उत्तरपुस्तिका frame me rakhein...", "#93c5fd");
      } else if (codeHit) {
        this._setCamStatus(`QR / Code-39 Detected (${stCount}/${this.cam.REQUIRED_STEADY}) — Hold steady...`, "#34d399");
      } else {
        this._setCamStatus(q.hint || "Registered उत्तरपुस्तिका / Part-2 Award-Sheet frame me rakhein", "#fde68a");
      }

      this._drawOverlay(canvas, video, null, false, false, stCount / this.cam.REQUIRED_STEADY);
      if (window.YouNexLiveMonitor) {
        window.YouNexLiveMonitor.updateTelemetry({
          sourceKind: "booklet",
          statusText: document.getElementById("ynBsebStatus")?.textContent || "Scanning...",
          cornersText: cornerTag ? cornerTag.textContent : "0/4",
          focusText: focusTag ? focusTag.textContent : "--",
          steadyText: steadyTag ? steadyTag.textContent : `${stCount}/${this.cam.REQUIRED_STEADY}`
        });
      }

      if (this.cam.autoScan && !inCooldown && stCount >= this.cam.REQUIRED_STEADY) {
        this.cam.steadyFrames = [];
        await this._captureTripleConsensus(video);
        return;
      }
    }

    this._scheduleScanTick();
  },

  async captureNow() {
    const video = document.getElementById("ynBsebVideo");
    if (!video || video.readyState < 2 || this.cam.busy) return;
    await this._captureTripleConsensus(video);
  },

  /* Capture 3 Full-Resolution HD Frames 75ms apart for Temporal Consensus Verification! */
  async _captureTripleConsensus(video) {
    if (this.cam.busy || !this.cam.isOpen) return;
    this.cam.busy = true;
    this._triggerCamFlash();
    this.playBeep(true);
    this._setCamStatus("Capturing & Triple-Verifying 3 HD Frames...", "#34d399");

    const frames = [];
    const vw = video.videoWidth;
    const vh = video.videoHeight;

    for (let f = 0; f < 3; f++) {
      if (!this.cam.isOpen) return;
      const c = document.createElement("canvas");
      c.width = vw;
      c.height = vh;
      c.getContext("2d", { willReadFrequently: true }).drawImage(video, 0, 0, vw, vh);
      frames.push({ canvas: c, width: vw, height: vh });
      if (f < 2) await new Promise(r => setTimeout(r, 75));
    }

    try {
      const opts = this.cam.options || {};
      const res = await this.scanMultiFrames(frames, {
        exam: opts.exam || {},
        students: opts.students || [],
        maxMarks: opts.maxMarks || 50
      });
      res.fileName = `LiveBooklet_${new Date().toTimeString().slice(0, 8).replace(/:/g, "")}.jpg`;

      if (res.rejected) {
        this.playBeep(false);
        this._showContinuousResultCard(res);
        if (typeof opts.onScan === "function") {
          opts.onScan(res, { continuousMode: this.cam.continuousMode });
        }
        if (this.cam.continuousMode) {
          this.cam.cooldownUntil = Date.now() + 2600;
          this.cam.busy = false;
          this._scheduleScanTick();
        } else {
          // Wait briefly or close to show full rejection workbench card
          this.closeLiveCamera();
        }
        return;
      }

      this.playBeep(true);
      this.cam.sessionCount++;
      let scanMetaRes = res;
      if (typeof opts.onScan === "function") {
        const ret = await opts.onScan(res, { continuousMode: this.cam.continuousMode });
        if (ret && typeof ret === "object") scanMetaRes = { ...res, ...ret };
      }

      if (this.cam.continuousMode) {
        const lbl = document.getElementById("ynBsebContLbl");
        if (lbl) lbl.textContent = `Rapid Batch (${this.cam.sessionCount})`;
        this._showContinuousResultCard(scanMetaRes);
        this.cam.cooldownUntil = Date.now() + 2400;
        this.cam.busy = false;
        this._setCamStatus(`Verified #${this.cam.sessionCount} — Next उत्तरपुस्तिका दिखाएं...`, "#6ee7b7");
        this._scheduleScanTick();
      } else {
        this.closeLiveCamera();
      }
    } catch (err) {
      this._setCamStatus("Scan Error — Dobara try karein: " + (err?.message || ""), "#fca5a5");
      this.cam.busy = false;
      this.cam.cooldownUntil = Date.now() + 1200;
      this._scheduleScanTick();
    }
  },

  _triggerCamFlash() {
    const fl = document.getElementById("ynBsebFlash");
    if (!fl) return;
    fl.style.opacity = "0.48";
    setTimeout(() => { fl.style.opacity = "0"; }, 180);
  },

  _showContinuousResultCard(res) {
    const card = document.getElementById("ynBsebBatchCard");
    if (!card || !res) return;

    if (res.rejected) {
      card.style.borderColor = "#ef4444";
      card.style.display = "block";
      card.innerHTML = `
        <div>
          <div style="font-size:11.5px;font-weight:900;color:#f87171;">✕ SCAN REJECTED — SAVE BLOCKED</div>
          <div style="font-size:14px;font-weight:800;color:#fff;margin-top:3px;">${this.esc(res.rejectTitle || "Invalid / Unregistered उत्तरपुस्तिका")}</div>
          <div style="font-size:11.5px;color:#fecaca;margin-top:4px;line-height:1.45;">${this.esc(res.rejectReason || "Sirf is exam ki registered QR/Code-39 उत्तरपुस्तिका hi scan hogi.")}</div>
        </div>
        <div style="display:flex;gap:8px;margin-top:10px;">
          <button onclick="document.getElementById('ynBsebBatchCard').style.display='none';YouNexBsebScanner.cam.cooldownUntil=Date.now()+400;" style="flex:1;background:#ef4444;color:#fff;border:none;border-radius:8px;padding:8px;font-size:12px;font-weight:800;cursor:pointer;">Dobara Sahi Scan Karein</button>
          <button onclick="YouNexBsebScanner.closeLiveCamera()" style="background:#334155;color:#fff;border:none;border-radius:8px;padding:8px 12px;font-size:12px;font-weight:700;cursor:pointer;">Close</button>
        </div>
      `;
      return;
    }

    const ok = Boolean(res.student) && !res.omrAmbiguous;
    card.style.borderColor = ok ? "#10b981" : "#f59e0b";
    card.style.display = "block";
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
        <div>
          <div style="font-size:11px;font-weight:800;color:${ok ? "#34d399" : "#fbbf24"};">
            ✓ REGISTERED BOOKLET VERIFIED · ${res.framesUsed || 3}-FRAME (${res.consensusPct || 100}%)
          </div>
          <div style="font-size:15px;font-weight:800;color:#fff;margin-top:2px;">${res.student ? this.esc(res.student.name) : "Registered Student"}</div>
          <div style="font-size:11.5px;color:#cbd5e1;margin-top:2px;">
            Sr: <b>${this.esc(res.serial || "—")}</b> · ${res.qrText ? '<span style="color:#34d399;">QR ✓</span> ' : ""}${res.barcodeText ? '<span style="color:#93c5fd;">Code-39 ✓</span>' : ""}
            ${res.omrAmbiguous ? '· <b style="color:#fbbf24;">Review Flag</b>' : ""}
          </div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:20px;font-weight:900;color:#38bdf8;">${res.marks !== null && res.marks !== undefined ? res.marks : "--"}</div>
          <div style="font-size:10.5px;color:#94a3b8;">${res.autoSaved ? "Auto-Saved ✓" : "Queued"}</div>
        </div>
      </div>
      <div style="display:flex;gap:8px;margin-top:10px;">
        <button onclick="document.getElementById('ynBsebBatchCard').style.display='none';YouNexBsebScanner.cam.cooldownUntil=Date.now()+400;" style="flex:1;background:#10b981;color:#022c22;border:none;border-radius:8px;padding:8px;font-size:12px;font-weight:800;cursor:pointer;">Scan Next Booklet →</button>
        <button onclick="YouNexBsebScanner.closeLiveCamera()" style="background:#334155;color:#fff;border:none;border-radius:8px;padding:8px 12px;font-size:12px;font-weight:700;cursor:pointer;">Inspect</button>
      </div>
    `;
  },

  /* Draw Pixel-Exact AR Tracking Polygon over <video style="object-fit:cover"> */
  _drawOverlay(canvas, video, corners, locked, capturing, progress = 0) {
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(1, Math.round(rect.width));
    const ch = Math.max(1, Math.round(rect.height));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, cw, ch);

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return;

    const scale = Math.max(cw / vw, ch / vh);
    const drawW = vw * scale;
    const drawH = vh * scale;
    const offX = (cw - drawW) * 0.5;
    const offY = (ch - drawH) * 0.5;
    const toScreen = (pt) => ({ x: pt.x * scale + offX, y: pt.y * scale + offY });

    const guideW = cw * 0.84;
    const guideH = ch * 0.72;
    const gx = (cw - guideW) * 0.5;
    const gy = (ch - guideH) * 0.5;

    ctx.strokeStyle = locked ? "rgba(16,185,129,0.28)" : "rgba(244,114,182,0.55)";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(gx, gy, guideW, guideH);
    ctx.setLineDash([]);

    const brk = 24;
    ctx.strokeStyle = locked ? "#10b981" : "#ec4899";
    ctx.lineWidth = 3.5;
    const drawL = (x, y, dx, dy) => {
      ctx.beginPath();
      ctx.moveTo(x + dx * brk, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + dy * brk);
      ctx.stroke();
    };
    drawL(gx, gy, 1, 1);
    drawL(gx + guideW, gy, -1, 1);
    drawL(gx + guideW, gy + guideH, -1, -1);
    drawL(gx, gy + guideH, 1, -1);

    if (locked && corners && corners.length === 4) {
      const sp = corners.map(toScreen);
      ctx.fillStyle = capturing ? "rgba(16,185,129,0.22)" : "rgba(16,185,129,0.11)";
      ctx.beginPath();
      ctx.moveTo(sp[0].x, sp[0].y);
      ctx.lineTo(sp[1].x, sp[1].y);
      ctx.lineTo(sp[2].x, sp[2].y);
      ctx.lineTo(sp[3].x, sp[3].y);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "#10b981";
      ctx.lineWidth = 3.5;
      ctx.stroke();

      if (progress > 0) {
        const t = Math.min(1, progress);
        const lx = sp[0].x + (sp[3].x - sp[0].x) * t;
        const ly = sp[0].y + (sp[3].y - sp[0].y) * t;
        const rx = sp[1].x + (sp[2].x - sp[1].x) * t;
        const ry = sp[1].y + (sp[2].y - sp[1].y) * t;
        ctx.strokeStyle = "#34d399";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(rx, ry);
        ctx.stroke();
      }

      ["TL", "TR", "BR", "BL"].forEach((lbl, idx) => {
        const p = sp[idx];
        ctx.beginPath();
        ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(16,185,129,0.92)";
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#022c22";
        ctx.font = "bold 9px Inter,sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(lbl, p.x, p.y + 3);
      });
    }
  }
};
