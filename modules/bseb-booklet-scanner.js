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

  // Live Camera Overlay State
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
          serial: String(obj.sr || obj.serial || obj.s || "").trim(),
          rollNo: String(obj.r || obj.roll || obj.admNo || "").trim(),
          name: String(obj.n || obj.name || "").trim(),
          set: String(obj.st || obj.set || "").trim().toUpperCase().slice(0, 1),
          stuId: String(obj.id || obj.stuId || "").trim()
        };
      } catch (_) {}
    }

    // Plain serial code fallback
    return { format: "plain", raw, serial: raw.replace(/^\*|\*$/g, "").trim() };
  },

  matchStudentFromCodes({ qrParsed, barcodeText, exam, students = [] }) {
    const clean = (s) => String(s || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
    const digitsOnly = (s) => String(s || "").replace(/\D/g, "");
    const serialCandidates = [];
    if (qrParsed && qrParsed.serial) serialCandidates.push(qrParsed.serial);
    if (barcodeText) serialCandidates.push(barcodeText);

    const rollCandidate = qrParsed && qrParsed.rollNo ? clean(qrParsed.rollNo) : "";
    const stuIdCandidate = qrParsed && qrParsed.stuId ? qrParsed.stuId : "";
    const nameCandidate = qrParsed && qrParsed.name ? String(qrParsed.name).trim().toLowerCase() : "";

    // Pass 1: Direct Student ID
    if (stuIdCandidate) {
      const hit = students.find(s => s.id === stuIdCandidate);
      if (hit) return { student: hit, matchedBy: "qr_id" };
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
      if (hit) return { student: hit, matchedBy: (qrParsed && qrParsed.serial === rawSr) ? "qr_serial" : "barcode_serial" };
    }

    // Pass 3: Roll No / Admission No
    if (rollCandidate) {
      const hit = students.find(s => {
        const adm = clean(s.admNo);
        return adm === rollCandidate || (digitsOnly(adm) && digitsOnly(adm) === digitsOnly(rollCandidate));
      });
      if (hit) return { student: hit, matchedBy: "qr_roll" };
    }

    // Pass 4: Exact Name fallback (only when unique)
    if (nameCandidate && nameCandidate.length >= 3) {
      const matches = students.filter(s => String(s.name || "").trim().toLowerCase() === nameCandidate);
      if (matches.length === 1) return { student: matches[0], matchedBy: "qr_name" };
    }

    return { student: null, matchedBy: "" };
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
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  },

  async decodeQrMultiPass(canvas, rawFile = null) {
    const W = canvas.width;
    const H = canvas.height;

    if (typeof window.jsQR !== "function") {
      if (window.FullExamMod && typeof window.FullExamMod.ensureJsQR === "function") {
        try { await window.FullExamMod.ensureJsQR(); } catch (_) {}
      }
    }

    // Smart crops covering: (1) Full frame, (2) Right third (Landscape Part-3 Student Foil),
    // (3) Top-right quadrant (Portrait Student Foil), (4) Center third (Standalone Award-Sheet with QR)
    const regions = [
      { x: 0, y: 0, w: W, h: H, up: Math.min(1.5, 920 / Math.max(W, H)) },
      { x: W * 0.62, y: 0, w: W * 0.38, h: H * 0.56, up: 1.8 },
      { x: W * 0.52, y: 0, w: W * 0.48, h: H * 0.45, up: 1.8 },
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
     4. OPTICAL PART-2 AWARD-SHEET OMR MARKS READER (10s & 1s BUBBLES)
     Locates the 4 corner black fiducials of Part-2 Award-Sheet (either full
     standalone Part-2 OR middle panel of a 3-part Landscape sheet), warps via
     homography, and reads the 2-row OMR Marks Grid (दहाई 10s + इकाई 1s)!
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

  _warpRegionToCanvas(srcCanvas, srcPts, outW = 600, outH = 1200) {
    const dstPts = [
      { x: 0, y: 0 },
      { x: outW, y: 0 },
      { x: outW, y: outH },
      { x: 0, y: outH }
    ];
    // Map destination -> source (inverse homography)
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

    for (let y = 0; y < outH; y++) {
      for (let x = 0; x < outW; x++) {
        const w = H[6] * x + H[7] * y + 1;
        const sx = Math.round((H[0] * x + H[1] * y + H[2]) / w);
        const sy = Math.round((H[3] * x + H[4] * y + H[5]) / w);
        const di = (y * outW + x) * 4;
        if (sx >= 0 && sx < sW && sy >= 0 && sy < sH) {
          const si = (sy * sW + sx) * 4;
          oData[di] = sData[si];
          oData[di + 1] = sData[si + 1];
          oData[di + 2] = sData[si + 2];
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
    // Search for a dense dark square blob (fiducial box ~1.5%..5% of width)
    const x0 = Math.max(0, Math.floor(qx));
    const y0 = Math.max(0, Math.floor(qy));
    const x1 = Math.min(W - 1, Math.floor(qx + qw));
    const y1 = Math.min(H - 1, Math.floor(qy + qh));
    if (x1 - x0 < 16 || y1 - y0 < 16) return null;

    // Measure paper white in this quadrant
    let sumBright = 0, cnt = 0;
    for (let y = y0; y < y1; y += 4) {
      for (let x = x0; x < x1; x += 4) {
        const o = (y * W + x) * 4;
        const l = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
        if (l > 140) { sumBright += l; cnt++; }
      }
    }
    const paperL = cnt > 10 ? sumBright / cnt : 220;
    const darkTh = Math.min(110, paperL * 0.48);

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

        // Prefer outermost corner blob matching cornerMode (TL, TR, BR, BL)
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
      // Pink ink has high R (small dR) and low G (large dG).
      // Black & Blue ballpoint pens BOTH have very low R (huge dR)!
      return dR * 0.78 + dB * 0.14 + dG * 0.08;
    }
    // For Blue or B&W sheets: standard perceptual luminance drop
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
        // Detect pink/magenta template ink (R significantly higher than G, and B > G)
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

    // Auto mode:
    // 1. Wide Landscape sheet (aspect > 1.15) -> 3-Part BSEB Cover -> Part-2 is middle panel
    if (W > H * 1.15) {
      return { rx: Math.floor(W * 0.31), ry: 0, rw: Math.floor(W * 0.38), rh: H, modeUsed: "landscape_middle" };
    }
    // 2. Standard A4 Portrait full 3-part sheet has aspect W/H ~ 0.65..0.85,
    //    whereas a single detached Part-2 Award-Sheet (95mm x 209mm) has aspect W/H ~ 0.40..0.60.
    //    However, phone cameras are 3:4 (0.75) even when photographing a detached Part-2!
    //    So in Auto mode we test full frame first; if portrait full-sheet is suspected we also check bottom-right!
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

    const lockedCorners = [tl, tr, br, bl].filter(Boolean).length;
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

    // 2. Estimate local paper RGB & whether BSEB Pink Dropout should be active
    const scanY0 = Math.floor(wH * 0.36);
    const scanY1 = Math.floor(wH * 0.95);
    const tint = this._estimatePaperAndTint(wData, wW, wH, scanY0, scanY1);
    const darkLumaTh = Math.min(130, (0.299 * tint.paperR + 0.587 * tint.paperG + 0.114 * tint.paperB) * 0.54);

    // Sensitivity thresholds (row-median relative delta + absolute minimum ink fill)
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
        // Micro-center search (+/- 5px X, +/- 4px Y) to absorb perspective / CSS font-width jitter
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
      return {
        cy,
        digit: isClear ? top.digit : null,
        ambiguous: isAmbiguous,
        topFill: top.fill,
        medianFill: Number(medianFill.toFixed(3)),
        deltaTop: Number(deltaTop.toFixed(3)),
        deltaSep: Number(deltaSep.toFixed(3)),
        rad,
        fills
      };
    };

    // 4. FULL-HEIGHT INLINE TIMING-TICK DETECTOR (Scans y = 36%..95% — works on REAL HTML at y=52% AND test sheets at y=82%!)
    const findTickClusters = (x0Frac, x1Frac) => {
      const tx0 = Math.floor(wW * x0Frac);
      const tx1 = Math.floor(wW * x1Frac);
      const peaks = [];
      for (let y = scanY0; y <= scanY1; y++) {
        let dark = 0, tot = 0;
        for (let x = tx0; x <= tx1; x++) {
          const o = (y * wW + x) * 4;
          const l = 0.299 * wData[o] + 0.587 * wData[o + 1] + 0.114 * wData[o + 2];
          if (l < darkLumaTh) dark++;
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
      // Filter out thick blocks (> 18px tall, like barcodes or dark bands) — real timing ticks are 3..15px tall!
      return clusters
        .filter(c => (c.maxY - c.minY) <= 18)
        .map(c => ({ y: Math.round(c.sumY / c.sumW), weight: c.sumW, peak: c.peak }));
    };

    const leftTicks = findTickClusters(0.055, 0.155);
    const rightTicks = findTickClusters(0.875, 0.955);

    // 3 exact X-span profiles covering:
    // A) New dual-tick 10-col grid (bseb-booklet-engine v3.1): 0.245..0.878
    // B) Previous v3.0 single-tick flex space-between grid:   0.262..0.922
    // C) Generated Test Award-Sheet canvas:                   0.275..0.885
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
        // Penalize rows that are solid dark bars/text bands (high medianFill > 0.28)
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

    // Build candidate (y1, y2) row pairs from detected timing ticks (gap 16..95px)
    let bestPair = null;
    for (let i = 0; i < leftTicks.length; i++) {
      for (let j = i + 1; j < leftTicks.length; j++) {
        const gap = leftTicks[j].y - leftTicks[i].y;
        if (gap < 16 || gap > 95) continue;
        // Huge bonus if matching right-side ticks ALSO align within +/- 5px!
        const hasR1 = rightTicks.some(rt => Math.abs(rt.y - leftTicks[i].y) <= 5);
        const hasR2 = rightTicks.some(rt => Math.abs(rt.y - leftTicks[j].y) <= 5);
        const dualBonus = (hasR1 && hasR2) ? 1.6 : 0.45;
        const cand = evalPair(leftTicks[i].y, leftTicks[j].y, dualBonus, true);
        if (cand && (!bestPair || cand.totalScore > bestPair.totalScore)) bestPair = cand;
      }
    }

    // PASS 2: Direct Optical Fallback Sweep across y = 38%..93% (if timing ticks missed or produced no filled marks!)
    if (!bestPair || (bestPair.r1.digit === null && bestPair.r2.digit === null)) {
      const strongRows = [];
      for (let y = Math.floor(wH * 0.38); y <= Math.floor(wH * 0.93); y += 5) {
        const rProbe = sampleRowAt(y, 0.255, 0.905);
        if (rProbe.medianFill <= 0.25 && rProbe.digit !== null && rProbe.deltaTop >= sensCfg.minDelta) {
          strongRows.push({ y, score: rProbe.deltaTop + rProbe.deltaSep, digit: rProbe.digit });
        }
      }
      // Cluster adjacent Y hits into distinct row centers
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

    // Final fallback default coordinates if sheet is completely blank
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

    // 5. Draw crystal-clear visual verification overlay onto warped Part-2 preview
    wCtx.strokeStyle = "rgba(16,185,129,0.75)";
    wCtx.lineWidth = 2;
    wCtx.strokeRect(18, Math.max(0, bestPair.y1 - 24), wW - 36, Math.min(wH, (bestPair.y2 - bestPair.y1) + 48));

    const drawOverlayRow = (rowObj, label) => {
      rowObj.fills.forEach(b => {
        const isHit = rowObj.digit === b.digit;
        wCtx.beginPath();
        wCtx.arc(b.cx, b.cy, rowObj.rad + 2, 0, Math.PI * 2);
        wCtx.lineWidth = isHit ? 3.5 : 1.2;
        wCtx.strokeStyle = isHit ? "#10b981" : (b.fill > rowObj.medianFill + 0.08 ? "#f59e0b" : "rgba(148,163,184,0.55)");
        wCtx.stroke();
      });
      wCtx.fillStyle = "#065f46";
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

    return {
      lockedCorners,
      timingTickLocked: bestPair.tickLocked,
      isPinkDropout: tint.isPinkSheet,
      gridProfile: bestPair.prof.id,
      detectedRowYs: [bestPair.y1, bestPair.y2],
      tens: tensRow.digit,
      ones: onesRow.digit,
      marks,
      ambiguous: tensRow.ambiguous || onesRow.ambiguous,
      confidence: Math.round(((lockedCorners / 4) * 35) + (bestPair.tickLocked ? 25 : 0) + (marks !== null ? 40 : 0)),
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

    // If Auto mode on Portrait/Square image didn't read both digits, ALSO check Portrait Bottom-Right panel
    // (because in Portrait A4 BSEB Cover, Part-2 Award-Sheet is bottom-right!)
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

  /* ==========================================================================
     5. UNIFIED FULL-PIPELINE SCANNER (PHOTO OR LIVE CAMERA FRAME)
     ========================================================================== */
  async scanCanvas(canvas, { exam = {}, students = [], maxMarks = 50, rawFile = null, regionMode = "auto", sensitivity = "normal" } = {}) {
    // Cache last canvas so operator can re-scan with Light Pen / Sheet Mode instantly!
    this._lastScanCanvas = canvas;
    const W = canvas.width;
    const H = canvas.height;
    const t0 = Date.now();

    // 1. Decode Real QR Code (Student Foil / Full Cover)
    const qrRes = await this.decodeQrMultiPass(canvas, rawFile);
    const qrParsed = qrRes.text ? this.parseQrPayload(qrRes.text) : null;

    // 2. Decode Real ISO Code-39 Barcode (Works on Part-1, Part-2 Award-Sheet, Part-3!)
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

    // 3. Match Student from QR + Code-39 Barcode
    const match = this.matchStudentFromCodes({
      qrParsed,
      barcodeText: bcRes.text,
      exam,
      students
    });

    // 4. Adaptive Optical OMR Marks Bubble Detection on Part-2 Award-Sheet
    const omrRes = this.detectPart2AwardOmrMarks(canvas, maxMarks, { regionMode, sensitivity });

    // 5. Build annotated full-frame preview showing detected QR / Barcode / Part-2 Lock
    const annC = document.createElement("canvas");
    const scale = Math.min(1, 960 / Math.max(W, H));
    annC.width = Math.round(W * scale);
    annC.height = Math.round(H * scale);
    const aCtx = annC.getContext("2d");
    aCtx.drawImage(canvas, 0, 0, annC.width, annC.height);

    if (qrRes.box) {
      aCtx.strokeStyle = "#10b981";
      aCtx.lineWidth = 3;
      aCtx.strokeRect(qrRes.box.x * scale, qrRes.box.y * scale, qrRes.box.w * scale, qrRes.box.h * scale);
      aCtx.fillStyle = "#059669";
      aCtx.fillRect(qrRes.box.x * scale, Math.max(0, qrRes.box.y * scale - 18), 78, 18);
      aCtx.fillStyle = "#ffffff";
      aCtx.font = "bold 11px monospace";
      aCtx.fillText("QR VERIFIED", qrRes.box.x * scale + 4, Math.max(12, qrRes.box.y * scale - 5));
    }
    if (bcRes.box) {
      aCtx.strokeStyle = "#2563eb";
      aCtx.lineWidth = 3;
      aCtx.strokeRect(bcRes.box.x * scale, bcRes.box.y * scale, bcRes.box.w * scale, bcRes.box.h * scale);
      aCtx.fillStyle = "#1d4ed8";
      aCtx.fillRect(bcRes.box.x * scale, Math.max(0, bcRes.box.y * scale - 18), 118, 18);
      aCtx.fillStyle = "#ffffff";
      aCtx.font = "bold 11px monospace";
      aCtx.fillText("CODE-39: " + bcRes.text.slice(0, 10), bcRes.box.x * scale + 4, Math.max(12, bcRes.box.y * scale - 5));
    }

    const serial = (qrParsed && qrParsed.serial) || bcRes.text || "";
    const detectedSet = (qrParsed && qrParsed.set) || "";

    return {
      ok: Boolean(match.student || serial || omrRes.marks !== null),
      elapsedMs: Date.now() - t0,
      qrText: qrRes.text || "",
      qrParsed,
      barcodeText: bcRes.text || "",
      barcodeVotes: bcRes.votes || 0,
      serial,
      student: match.student,
      stuId: match.student ? match.student.id : "",
      matchedBy: match.matchedBy,
      detectedSet,
      tens: omrRes.tens,
      ones: omrRes.ones,
      marks: omrRes.marks,
      omrAmbiguous: omrRes.ambiguous,
      lockedCorners: omrRes.lockedCorners,
      timingTickLocked: omrRes.timingTickLocked,
      isPinkDropout: omrRes.isPinkDropout,
      modeUsed: omrRes.modeUsed,
      gridProfile: omrRes.gridProfile,
      confidence: omrRes.confidence,
      annotatedUrl: annC.toDataURL("image/jpeg", 0.84),
      warpedAwardUrl: omrRes.warpedAwardUrl
    };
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
     6. BUILT-IN TEST FILLED BSEB AWARD-SHEET PNG GENERATOR (FOR 1-CLICK DEMO)
     Renders a sharp Part-2 Award-Sheet with real ISO Code-39 Barcode, real QR,
     4 black corner fiducials, timing marks, and darkened 10s/1s OMR bubbles!
     ========================================================================== */
  generateTestAwardSheetCanvas({ exam = {}, student = null, tenant = {}, config = null, sampleMarks = 43 } = {}) {
    const W = 720;
    const H = 1440;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d");

    // White sheet background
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

    // Top & bottom timing bars
    for (let i = 1; i <= 14; i++) {
      const tx = pad + fid + 14 + (i - 1) * ((W - 2 * (pad + fid + 14)) / 14);
      ctx.fillRect(tx, pad + 4, 14, 9);
      ctx.fillRect(tx, H - pad - 13, 14, 9);
    }
    // Left & right vertical timing bars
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

    // Header band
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

    // 3. REAL ISO CODE-39 BARCODE (Full-width, razor-sharp!)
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

    // Marks Table Skeleton + Student Info + Real QR on right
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

    // Real QR on right of table (if window.QRCode available)
    const qrPayload = student
      ? `YOUNEX-BSEB|SR:${serial}|ROLL:${cfg.rollCode}/${student.admNo || ""}|NAME:${String(student.name || "").slice(0, 28)}|SUB:${cfg.subjectCode}`
      : `YOUNEX-BSEB|SR:${serial}|RC:${cfg.rollCode}|SUB:${cfg.subjectCode}|MASTER`;
    const qrBoxX = cx0 + cw - 178;
    const qrBoxY = tblY;
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 2;
    ctx.strokeRect(qrBoxX, qrBoxY, 162, 162);
    if (window.YouNexBsebBooklet && typeof window.YouNexBsebBooklet.generateRealQrDataUri === "function") {
      // Draw synchronously via temporary QRCode canvas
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
    }
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 12px monospace";
    ctx.fillText(student ? String(student.name || "").slice(0, 18) : "MASTER COPY", qrBoxX + 4, qrBoxY + 186);
    ctx.font = "12px monospace";
    ctx.fillText("Roll: " + (student ? student.admNo : "000"), qrBoxX + 4, qrBoxY + 206);

    // 5. OMR MARKS GRID AT EXACT NORMALIZED COORDINATES (y ~ 81.8% & 86.5%)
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

    // Map coordinates in fiducial-warped space (pad+fid/2 .. W-pad-fid/2)
    const fMinX = pad + fid / 2;
    const fSpanX = W - 2 * fMinX;
    const fMinY = pad + fid / 2;
    const fSpanY = H - 2 * fMinY;

    const drawOmrRow = (normY, label, filledDigit) => {
      const cy = Math.round(fMinY + fSpanY * normY);
      // Left inline black timing tick (normX ~ 0.105..0.145)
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

    // Examiner Sign Footer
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
     7. FULL-SCREEN LIVE CAMERA BSEB उत्तरपुस्तिका SCANNER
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
    const el = document.getElementById("younexBsebCamOverlay");
    if (el) el.remove();
    if (typeof this.cam.options.onClose === "function") {
      try { this.cam.options.onClose(this.cam.sessionCount); } catch (_) {}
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
    div.style.cssText = "position:fixed;inset:0;z-index:99999;background:#020617;color:#f8fafc;display:flex;flex-direction:column;font-family:Inter,system-ui,sans-serif;user-select:none;";

    div.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;background:rgba(15,23,42,0.95);border-bottom:1px solid rgba(148,163,184,0.2);">
        <div style="min-width:0;">
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="width:9px;height:9px;border-radius:50%;background:#ec4899;box-shadow:0 0 8px #ec4899;display:inline-block;"></span>
            <span style="font-size:13.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">BSEB उत्तरपुस्तिका LIVE SCANNER</span>
          </div>
          <div style="font-size:11px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${this.esc(examName)} · QR + Code-39 + OMR Marks</div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
          <button id="ynBsebTorchBtn" onclick="YouNexBsebScanner.toggleTorch()" style="display:none;align-items:center;gap:4px;background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:8px;padding:6px 10px;font-size:11.5px;font-weight:700;cursor:pointer;">
            <span class="material-icons-round" style="font-size:16px;">flashlight_on</span> Flash
          </button>
          <button onclick="YouNexBsebScanner.switchCamera()" style="display:inline-flex;align-items:center;gap:4px;background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:8px;padding:6px 10px;font-size:11.5px;font-weight:700;cursor:pointer;">
            <span class="material-icons-round" style="font-size:16px;">cameraswitch</span>
          </button>
          <button onclick="YouNexBsebScanner.closeLiveCamera()" style="display:inline-flex;align-items:center;gap:4px;background:#dc2626;color:#fff;border:none;border-radius:8px;padding:6px 11px;font-size:12px;font-weight:800;cursor:pointer;">
            <span class="material-icons-round" style="font-size:16px;">close</span> Close
          </button>
        </div>
      </div>

      <div style="position:relative;flex:1;overflow:hidden;background:#000;display:flex;align-items:center;justify-content:center;">
        <video id="ynBsebVideo" autoplay playsinline muted style="width:100%;height:100%;object-fit:cover;"></video>

        <!-- SHARP VIEWFINDER GUIDE FRAME -->
        <div style="position:absolute;inset:12% 7%;border:2px dashed rgba(244,114,182,0.85);pointer-events:none;box-shadow:0 0 0 9999px rgba(2,6,23,0.42);">
          <div style="position:absolute;top:-2px;left:-2px;width:24px;height:24px;border-top:4px solid #ec4899;border-left:4px solid #ec4899;"></div>
          <div style="position:absolute;top:-2px;right:-2px;width:24px;height:24px;border-top:4px solid #ec4899;border-right:4px solid #ec4899;"></div>
          <div style="position:absolute;bottom:-2px;left:-2px;width:24px;height:24px;border-bottom:4px solid #ec4899;border-left:4px solid #ec4899;"></div>
          <div style="position:absolute;bottom:-2px;right:-2px;width:24px;height:24px;border-bottom:4px solid #ec4899;border-right:4px solid #ec4899;"></div>
        </div>

        <div id="ynBsebFlash" style="position:absolute;inset:0;background:#10b981;opacity:0;pointer-events:none;transition:opacity 0.2s;"></div>

        <div style="position:absolute;top:12px;left:12px;right:12px;display:flex;justify-content:center;pointer-events:none;">
          <div id="ynBsebStatus" style="background:rgba(15,23,42,0.88);border:1px solid rgba(244,114,182,0.45);border-radius:10px;padding:7px 14px;font-size:12.5px;font-weight:800;color:#fbcfe8;text-align:center;">
            Starting Rear HD Camera...
          </div>
        </div>

        <div id="ynBsebBatchCard" style="display:none;position:absolute;left:12px;right:12px;bottom:14px;z-index:4;background:rgba(15,23,42,0.96);border:2px solid #10b981;border-radius:12px;padding:12px 14px;max-width:520px;margin:0 auto;"></div>

        <div id="ynBsebCamErr" style="display:none;position:absolute;inset:16px;z-index:5;background:rgba(15,23,42,0.96);border:1px solid #475569;border-radius:12px;padding:24px;max-width:420px;margin:auto;height:fit-content;text-align:center;">
          <span class="material-icons-round" style="font-size:40px;color:#f59e0b;">no_photography</span>
          <div id="ynBsebCamErrTitle" style="font-size:15px;font-weight:800;margin-top:8px;">Camera Access Unavailable</div>
          <div id="ynBsebCamErrMsg" style="font-size:12.5px;color:#cbd5e1;margin-top:6px;line-height:1.5;"></div>
          <div style="display:flex;gap:8px;justify-content:center;margin-top:14px;">
            <button onclick="YouNexBsebScanner._startCameraStream()" style="background:#2563eb;color:#fff;border:none;border-radius:8px;padding:8px 14px;font-size:12.5px;font-weight:700;cursor:pointer;">Retry Camera</button>
            <button onclick="YouNexBsebScanner.closeLiveCamera()" style="background:#334155;color:#fff;border:none;border-radius:8px;padding:8px 14px;font-size:12.5px;font-weight:700;cursor:pointer;">Use Photo Upload</button>
          </div>
        </div>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;background:rgba(15,23,42,0.96);border-top:1px solid rgba(148,163,184,0.2);">
        <button id="ynBsebAutoBtn" onclick="YouNexBsebScanner.toggleAutoScan()" style="display:flex;flex-direction:column;align-items:center;gap:2px;background:#064e3b;color:#a7f3d0;border:1px solid #10b981;border-radius:10px;padding:7px 11px;font-size:11px;font-weight:800;cursor:pointer;min-width:92px;">
          <span class="material-icons-round" style="font-size:18px;">qr_code_scanner</span>
          <span id="ynBsebAutoLbl">Auto-Scan: ON</span>
        </button>

        <button onclick="YouNexBsebScanner.captureNow()" title="Scan Full Award-Sheet Now" style="width:62px;height:62px;border-radius:50%;background:#fff;border:4px solid #ec4899;box-shadow:0 0 0 3px rgba(236,72,153,0.28);display:flex;align-items:center;justify-content:center;cursor:pointer;">
          <span class="material-icons-round" style="font-size:28px;color:#0f172a;">document_scanner</span>
        </button>

        <button id="ynBsebContBtn" onclick="YouNexBsebScanner.toggleContinuous()" style="display:flex;flex-direction:column;align-items:center;gap:2px;background:${this.cam.continuousMode ? "#1d4ed8" : "#1e293b"};color:${this.cam.continuousMode ? "#dbeafe" : "#cbd5e1"};border:1px solid ${this.cam.continuousMode ? "#3b82f6" : "#475569"};border-radius:10px;padding:7px 11px;font-size:11px;font-weight:800;cursor:pointer;min-width:96px;">
          <span class="material-icons-round" style="font-size:18px;">burst_mode</span>
          <span id="ynBsebContLbl">${this.cam.continuousMode ? "Rapid Batch: ON" : "Single Booklet"}</span>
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
      { video: { facingMode: { exact: this.cam.facingMode }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false },
      { video: { facingMode: { ideal: this.cam.facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
      { video: true, audio: false }
    ];

    let stream = null;
    for (const c of tries) {
      try { stream = await navigator.mediaDevices.getUserMedia(c); if (stream) break; } catch (_) {}
    }

    if (!stream) {
      this._showCamError("Camera Permission Denied", "Browser settings me Camera permission Allow karein ya Photo Upload button use karein.");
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
      } catch (_) {}
    }

    this._setCamStatus("उत्तरपुस्तिका (QR / Code-39 Barcode / Award-Sheet) ko frame me rakhein...");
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

  _setCamStatus(txt) {
    const el = document.getElementById("ynBsebStatus");
    if (el) el.textContent = txt;
  },

  async toggleTorch() {
    if (!this.cam.videoTrack || !this.cam.torchSupported) return;
    try {
      this.cam.torchOn = !this.cam.torchOn;
      await this.cam.videoTrack.applyConstraints({ advanced: [{ torch: this.cam.torchOn }] });
      const btn = document.getElementById("ynBsebTorchBtn");
      if (btn) btn.style.background = this.cam.torchOn ? "#d97706" : "#1e293b";
    } catch (_) {}
  },

  async switchCamera() {
    this.cam.facingMode = this.cam.facingMode === "environment" ? "user" : "environment";
    await this._startCameraStream();
  },

  toggleAutoScan() {
    this.cam.autoScan = !this.cam.autoScan;
    const lbl = document.getElementById("ynBsebAutoLbl");
    const btn = document.getElementById("ynBsebAutoBtn");
    if (lbl) lbl.textContent = this.cam.autoScan ? "Auto-Scan: ON" : "Auto-Scan: OFF";
    if (btn) btn.style.background = this.cam.autoScan ? "#064e3b" : "#1e293b";
  },

  toggleContinuous() {
    this.cam.continuousMode = !this.cam.continuousMode;
    const lbl = document.getElementById("ynBsebContLbl");
    const btn = document.getElementById("ynBsebContBtn");
    if (lbl) lbl.textContent = this.cam.continuousMode ? "Rapid Batch: ON" : "Single Booklet";
    if (btn) btn.style.background = this.cam.continuousMode ? "#1d4ed8" : "#1e293b";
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

  _scheduleScanTick() {
    if (!this.cam.isOpen) return;
    this.cam.loopTimer = setTimeout(() => this._liveTick(), 280);
  },

  async _liveTick() {
    if (!this.cam.isOpen) return;
    if (this.cam.autoScan && !this.cam.busy && Date.now() >= this.cam.cooldownUntil) {
      const frame = this._grabVideoCanvas();
      if (frame) {
        // Fast probe: check QR or Code-39 first so we only run full OMR evaluation when a booklet is detected
        const qr = await this.decodeQrMultiPass(frame, null);
        const bc = qr.text ? { text: "" } : this.decodeCode39FromCanvas(frame, null);
        if (qr.text || bc.text) {
          await this._processCapturedFrame(frame);
        }
      }
    }
    this._scheduleScanTick();
  },

  async captureNow() {
    if (this.cam.busy) return;
    const frame = this._grabVideoCanvas();
    if (!frame) return;
    await this._processCapturedFrame(frame);
  },

  async _processCapturedFrame(frameCanvas) {
    this.cam.busy = true;
    this._setCamStatus("Scanning QR + Code-39 Barcode + OMR Marks...");
    try {
      const opts = this.cam.options || {};
      const res = await this.scanCanvas(frameCanvas, {
        exam: opts.exam || {},
        students: opts.students || [],
        maxMarks: opts.maxMarks || 50
      });
      res.fileName = `LiveBooklet_${new Date().toTimeString().slice(0, 8).replace(/:/g, "")}.jpg`;

      // Green shutter flash + audio beep
      const fl = document.getElementById("ynBsebFlash");
      if (fl) {
        fl.style.opacity = "0.45";
        setTimeout(() => { fl.style.opacity = "0"; }, 180);
      }
      this.playBeep(res.ok);
      this.cam.sessionCount++;

      if (typeof opts.onScan === "function") {
        opts.onScan(res, { continuousMode: this.cam.continuousMode });
      }

      if (this.cam.continuousMode) {
        this.cam.cooldownUntil = Date.now() + 2200;
        const card = document.getElementById("ynBsebBatchCard");
        if (card) {
          card.style.display = "block";
          card.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
              <div>
                <div style="font-size:11px;font-weight:800;color:#34d399;">✓ BOOKLET #${this.cam.sessionCount} CAPTURED (${res.serial || "Manual Match"})</div>
                <div style="font-size:14px;font-weight:800;margin-top:2px;">${res.student ? this.esc(res.student.name) : "Student Not Matched — Select in Queue"}</div>
                <div style="font-size:11.5px;color:#cbd5e1;">OMR Marks: <b>${res.marks !== null ? res.marks : "Manual Entry"}</b> · ${res.qrText ? "QR ✓" : ""}${res.barcodeText ? " Code-39 ✓" : ""}</div>
              </div>
              <button onclick="document.getElementById('ynBsebBatchCard').style.display='none'" style="background:#1e293b;color:#fff;border:1px solid #475569;border-radius:8px;padding:6px 10px;font-size:11.5px;font-weight:700;cursor:pointer;">Next →</button>
            </div>
          `;
        }
        this._setCamStatus(`Saved to Batch (${this.cam.sessionCount}) — Next उत्तरपुस्तिका दिखाएं...`);
      } else {
        this.closeLiveCamera();
      }
    } catch (err) {
      this._setCamStatus("Scan retry: " + (err.message || "Adjust light & hold steady"));
    } finally {
      this.cam.busy = false;
    }
  }
};
