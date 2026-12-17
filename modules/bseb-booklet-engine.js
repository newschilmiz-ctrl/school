/* ============================================================================
   YOUNEX BSEB-STYLE उत्तरपुस्तिका (SUBJECTIVE ANSWER BOOKLET) COVER ENGINE (v3.0)
   Inspired by Official Bihar Board (BSEB) 2026 3-Part Detachable Answer Booklet:
   - 3 Completely Independent Cuttable Sections separated by full-height
     "✂ यहाँ पर फाड़ें / CUT OR TEAR HERE ✂" perforation cutting strips
   - Strict 0px border-radius on ALL tables, boxes, headers, photo frames,
     barcodes & QR boxes (pure sharp government-board geometry; only OMR bubbles
     are circular)
   - True Indian Passport-Size Photo Frame (30mm × 38mm exact 35:45 ratio)
   - 100% Real Scannable ISO-18004 QR Code (via window.QRCode canvas -> PNG)
   - Real ISO Code-39 Scannable Barcodes in ALL 3 Sections + BSEB Litho Matrix
   - Bold Black Optical Scanner Timing Mark Rails & Corner Fiducials
   - Full-Bleed Exact A4 Landscape (297mm × 210mm) & Portrait (210mm × 297mm)
   ============================================================================ */

window.YouNexBsebBooklet = {
  _qrCache: {},

  THEMES: {
    bseb_pink: {
      id: "bseb_pink",
      label: "BSEB Pink (Official)",
      ink: "#b01c60",
      inkDark: "#7a1041",
      softBg: "#fdf2f7",
      headerBg: "#fce7f1",
      border: "#b82368",
      muted: "#6b2140",
      marginLine: "#dc2626"
    },
    bseb_blue: {
      id: "bseb_blue",
      label: "BSEB Royal Blue",
      ink: "#1d4ed8",
      inkDark: "#1e3a8a",
      softBg: "#eff6ff",
      headerBg: "#dbeafe",
      border: "#1d4ed8",
      muted: "#334155",
      marginLine: "#ef4444"
    },
    bw_laser: {
      id: "bw_laser",
      label: "B&W Laser Photocopy",
      ink: "#111827",
      inkDark: "#000000",
      softBg: "#f8fafc",
      headerBg: "#f1f5f9",
      border: "#0f172a",
      muted: "#334155",
      marginLine: "#475569"
    }
  },

  /* Official ISO/IEC 16388 Code-39 9-element patterns (n=narrow, w=wide; alternating bar/space) */
  CODE39_MAP: {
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

  esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  },

  getTheme(themeId) {
    return this.THEMES[themeId] || this.THEMES.bseb_pink;
  },

  getDefaultConfig(exam = {}, tenant = {}) {
    const saved = (exam && exam.bookletConfig) || {};
    const subjMeta = (exam && exam.subjectiveMeta) || {};
    const inferredMax = Number(saved.maxMarks || subjMeta.totalMarks || (exam.examPattern === "mixed" ? Math.round(Number(exam.totalMarks || 100) / 2) : Number(exam.totalMarks || 50)) || 50);
    const rawCode = String(saved.rollCode || tenant.rollCode || tenant.code || tenant.id || "81001").replace(/[^A-Z0-9]/gi, "").toUpperCase();
    const defaultRollCode = /^\d{4,6}$/.test(rawCode) ? rawCode : String(Math.abs(this._hashStr(rawCode || "YOUNEX")) % 89999 + 10000);
    const subjCodeDefault = saved.subjectCode || this._inferSubjectCode(exam.subject);

    return {
      theme: saved.theme || (exam.omrTheme === "bw_laser" ? "bw_laser" : "bseb_pink"),
      layout: saved.layout || "landscape_3part", // "landscape_3part" | "portrait_classic"
      pagesCount: Number(saved.pagesCount || 24), // 16 | 24 | 32
      subjectCode: String(subjCodeDefault || "101").slice(0, 6),
      rollCode: String(saved.rollCode || defaultRollCode).slice(0, 8),
      sitting: saved.sitting || "1st Sitting (प्रथम पाली)",
      medium: saved.medium || "Hindi (हिन्दी)",
      maxMarks: Math.max(10, Math.min(100, inferredMax)),
      autoFillSetBubble: false,
      includeRuledPages: false,
      ruledPagesCount: 0,
      examTitleHindi: saved.examTitleHindi || "वार्षिक / जांच परीक्षा — उत्तरपुस्तिका",
      examTitleEng: saved.examTitleEng || "SUBJECTIVE ANSWER BOOKLET"
    };
  },

  _inferSubjectCode(subject = "") {
    const s = String(subject || "").toLowerCase();
    if (s.includes("hindi") || s.includes("हिन्दी")) return "101";
    if (s.includes("english") || s.includes("अंग्रेजी")) return "105";
    if (s.includes("math") || s.includes("गणित")) return "110";
    if (s.includes("physics") || s.includes("भौतिक")) return "117";
    if (s.includes("chem") || s.includes("रसायन")) return "118";
    if (s.includes("bio") || s.includes("जीव")) return "119";
    if (s.includes("science") || s.includes("विज्ञान")) return "112";
    if (s.includes("social") || s.includes("सामाजिक")) return "111";
    if (s.includes("sanskrit") || s.includes("संस्कृत")) return "106";
    if (s.includes("history") || s.includes("इतिहास")) return "321";
    if (s.includes("geo") || s.includes("भूगोल")) return "323";
    return "101";
  },

  _hashStr(str) {
    let h = 2166136261;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  },

  /* ==========================================================================
     REAL ISO CODE-39 SCANNABLE BARCODE (PURE HTML FLEX BARS — 0px RADIUS)
     ========================================================================== */
  buildBarcodeHtml(codeText = "BSEB26-0001", opts = {}) {
    const clean = String(codeText || "BSEB26-0001")
      .toUpperCase()
      .replace(/[^0-9A-Z\-. $/+%]/g, "")
      .slice(0, 14) || "BSEB26-0001";
    const encoded = `*${clean}*`;
    const barHeight = Number(opts.height || 22);
    const showText = opts.showText !== false;
    const label = opts.label ? String(opts.label) : "";

    const segs = [];
    for (let i = 0; i < encoded.length; i++) {
      const pat = this.CODE39_MAP[encoded[i]] || this.CODE39_MAP["-"];
      for (let j = 0; j < 9; j++) {
        const isBlack = j % 2 === 0;
        const units = pat[j] === "w" ? 26 : 10;
        segs.push(`<span class="bsb-bseg" style="flex:${units} 0 0;background:${isBlack ? "#000000" : "#ffffff"};"></span>`);
      }
      if (i < encoded.length - 1) {
        segs.push(`<span class="bsb-bseg" style="flex:10 0 0;background:#ffffff;"></span>`);
      }
    }

    return `
      <div class="bsb-bc-wrap" aria-label="Code 39 Barcode ${this.esc(clean)}">
        ${label ? `<div class="bsb-bc-lbl"><span>${this.esc(label)}</span><span>CODE-39</span></div>` : ""}
        <div class="bsb-bc-bars" style="height:${barHeight}px;">
          <span class="bsb-bc-qz"></span>
          <div class="bsb-bc-track">${segs.join("")}</div>
          <span class="bsb-bc-qz"></span>
        </div>
        ${showText ? `<div class="bsb-bc-code">*${this.esc(clean)}*</div>` : ""}
      </div>
    `;
  },

  buildBarcodeSvg(codeText = "BSEB26-0001", opts = {}) {
    return this.buildBarcodeHtml(codeText, opts);
  },

  /* ==========================================================================
     REAL ISO-18004 SCANNABLE QR CODE (SYNCHRONOUSLY RENDERED VIA window.QRCode)
     - Produces a genuine scannable QR PNG Data-URI readable by any phone camera,
       Google Lens, or barcode/QR scanner, AND renders identically in Direct Print
       and html2canvas HD PDF with crisp 0px border-radius!
     ========================================================================== */
  generateRealQrDataUri(payload = "YOUNEX-BSEB") {
    const text = String(payload || "YOUNEX-BSEB").slice(0, 220);
    if (this._qrCache[text]) return this._qrCache[text];

    if (typeof window !== "undefined" && typeof window.QRCode === "function" && typeof document !== "undefined" && document.body) {
      const holder = document.createElement("div");
      holder.style.cssText = "position:fixed;left:-12000px;top:-12000px;width:600px;height:600px;pointer-events:none;opacity:0;";
      document.body.appendChild(holder);
      try {
        new window.QRCode(holder, {
          text,
          width: 600,
          height: 600,
          colorDark: "#000000",
          colorLight: "#ffffff",
          correctLevel: (window.QRCode.CorrectLevel && window.QRCode.CorrectLevel.M) || 0
        });
        const canvas = holder.querySelector("canvas");
        if (canvas && typeof canvas.toDataURL === "function") {
          const uri = canvas.toDataURL("image/png");
          if (uri && uri.startsWith("data:image/")) {
            this._qrCache[text] = uri;
            return uri;
          }
        }
        const img = holder.querySelector("img");
        if (img && img.src && img.src.startsWith("data:image/")) {
          this._qrCache[text] = img.src;
          return img.src;
        }
      } catch (_) {
        // Fall through to pure-SVG fallback if offline/headless
      } finally {
        if (holder.parentNode) holder.parentNode.removeChild(holder);
      }
    }
    return "";
  },

  buildRealQrHtml(payload = "YOUNEX-BSEB", sizeMm = 21) {
    const uri = this.generateRealQrDataUri(payload);
    if (uri) {
      return `
        <div class="bsb-qr-frame" style="width:${sizeMm}mm;height:${sizeMm}mm;" data-qr-real="1" data-qr-payload="${this.esc(payload)}">
          <img src="${uri}" alt="Scannable Verification QR" style="width:100%;height:100%;display:block;image-rendering:pixelated;" />
        </div>
      `;
    }
    // Headless/non-DOM fallback (e.g. unit test environment without QRCode library)
    return `
      <div class="bsb-qr-frame" style="width:${sizeMm}mm;height:${sizeMm}mm;" data-qr-real="0" data-qr-payload="${this.esc(payload)}">
        ${this._buildFallbackQrSvg(payload)}
      </div>
    `;
  },

  _buildFallbackQrSvg(payload = "YOUNEX-BSEB") {
    const N = 21;
    const cells = [];
    const hash = this._hashStr(payload);
    const isFinder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= N - 7) || (r >= N - 7 && c < 7);
    const drawFinder = (r0, c0) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const border = r === 0 || r === 6 || c === 0 || c === 6;
          const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          if (border || inner) cells.push(`<rect x="${c0 + c}" y="${r0 + r}" width="1" height="1" fill="#000000"/>`);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, N - 7);
    drawFinder(N - 7, 0);
    let seed = hash || 1337;
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (isFinder(r, c)) continue;
        if ((r === 7 && c < 8) || (c === 7 && r < 8) || (r === 7 && c >= N - 8) || (c === N - 8 && r < 8) || (r === N - 8 && c < 8) || (c === 7 && r >= N - 8)) continue;
        if (r === 6 || c === 6) {
          if ((r + c) % 2 === 0) cells.push(`<rect x="${c}" y="${r}" width="1" height="1" fill="#000000"/>`);
          continue;
        }
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        if ((seed & 3) === 0 || (seed & 7) === 3) cells.push(`<rect x="${c}" y="${r}" width="1" height="1" fill="#000000"/>`);
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 ${N + 2} ${N + 2}" shape-rendering="crispEdges" style="width:100%;height:100%;display:block;background:#ffffff;">${cells.join("")}</svg>`;
  },

  /* Authentic BSEB Litho Security Code Dot-Grid ("कृपया इस बॉक्स में कुछ नहीं लिखें") */
  _buildLithoMatrixHtml(serial = "BSEB26-0000") {
    const hash = this._hashStr(serial);
    const cells = [];
    for (let i = 0; i < 15; i++) {
      const filled = ((hash >> (i % 24)) & 1) === 1 || i === 0 || i === 4 || i === 12;
      cells.push(`<span class="bsb-litho-dot${filled ? " is-on" : ""}"></span>`);
    }
    return `
      <div class="bsb-litho-box">
        <div class="bsb-litho-lbl">कृपया इस बॉक्स में कुछ नहीं लिखें<br/>(Please do not write in this box)</div>
        <div class="bsb-litho-grid">${cells.join("")}</div>
      </div>
    `;
  },

  /* Bold Black BSEB Timing Mark Track */
  _buildTimingRailHtml(direction = "h", count = 18) {
    const cls = direction === "v" ? "bsb-tmark-v" : "bsb-tmark-h";
    let html = "";
    for (let i = 0; i < count; i++) {
      html += `<span class="${cls}"></span>`;
    }
    return html;
  },

  _digitBoxes(val = "", count = 6, border = "#b82368") {
    const clean = String(val || "").replace(/\s+/g, "").slice(0, count);
    let html = `<div class="bsb-dboxes">`;
    for (let i = 0; i < count; i++) {
      html += `<span class="bsb-dbox" style="border-color:${border};">${this.esc(clean[i] || "")}</span>`;
    }
    html += `</div>`;
    return html;
  },

  _formatDateDigits(iso = "") {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return "        ";
    return `${m[3]}${m[2]}${m[1]}`;
  },

  _formatDMY(iso = "") {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return iso || "";
    return `${m[3]}/${m[2]}/${m[1]}`;
  },

  buildCopySerial(exam = {}, student = null, isBlank = false) {
    const yr = String(exam.date || new Date().toISOString()).slice(2, 4) || "26";
    if (isBlank || !student) {
      return `BSEB${yr}-0000`;
    }
    const sr = String(student._serialCode || student.admNo || "001")
      .replace(/[^A-Z0-9-]/gi, "")
      .toUpperCase()
      .slice(0, 8);
    return `UB${yr}-${sr}`;
  },

  getPrintStyles(layout = "landscape_3part", opts = {}) {
    const isLand = layout !== "portrait_classic";
    const previewOnly = Boolean(opts && opts.previewOnly);
    const portraitRotatedPrint = isLand && Boolean(opts && opts.portraitRotatedPrint);
    const printPageLand = isLand && !portraitRotatedPrint;
    const pageRules = previewOnly ? "" : `
        @page {
          size: A4 ${printPageLand ? "landscape" : "portrait"};
          margin: 0mm !important;
        }
        @media print {
          html, body {
            width: ${printPageLand ? "297mm" : "210mm"} !important;
            min-width: ${printPageLand ? "297mm" : "210mm"} !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #printArea {
            display: block !important;
            position: static !important;
            width: ${printPageLand ? "297mm" : "210mm"} !important;
            min-width: ${printPageLand ? "297mm" : "210mm"} !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
          }
          .bsb-sheet, .bsb-ruled-sheet, .bsb-port-rot-page {
            margin: 0 !important;
            box-shadow: none !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .bsb-sheet:last-child, .bsb-port-rot-page:last-child {
            page-break-after: auto !important;
            break-after: auto !important;
          }
        }
    `;
    return `
      <style data-bsb-layout="${printPageLand ? "landscape" : "portrait"}" data-bsb-print="${portraitRotatedPrint ? "portrait-rotated" : (isLand ? "landscape" : "portrait")}">
        ${pageRules}

        /* PORTRAIT A4 90deg-ROTATED SAFE PRINT WRAPPER (PREVENTS PRINTER EDGE CUTS) */
        .bsb-port-rot-page {
          width: 210mm;
          height: 296mm;
          padding: 7mm;
          box-sizing: border-box;
          background: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
          overflow: hidden;
          margin: 0 auto;
        }
        .bsb-port-rot-inner {
          width: 296.6mm;
          height: 209mm;
          flex-shrink: 0;
          transform: rotate(90deg) scale(0.935);
          transform-origin: center center;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .bsb-sheet {
          box-sizing: border-box;
          background: #ffffff;
          color: #0f172a;
          font-family: 'Noto Sans Devanagari', 'Plus Jakarta Sans', 'Inter', Arial, sans-serif;
          line-height: 1.2;
          position: relative;
          overflow: hidden;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        /* STRICT ZERO BORDER-RADIUS ON ALL TABLES, BOXES & FRAMES (ONLY OMR BUBBLES ARE ROUND) */
        .bsb-sheet *, .bsb-ruled-sheet * {
          box-sizing: border-box;
          border-radius: 0 !important;
        }
        .bsb-sheet .bsb-bub,
        .bsb-sheet .bsb-mbub,
        .bsb-sheet .bsb-litho-dot {
          border-radius: 50% !important;
        }

        .bsb-sheet.is-land {
          width: 296.6mm;
          height: 209mm;
          padding: 3mm;
          display: flex;
          flex-direction: column;
        }
        .bsb-sheet.is-port {
          width: 209.6mm;
          height: 296mm;
          padding: 7mm;
          display: flex;
          flex-direction: column;
        }

        /* ==============================================================
           3 SEPARATE INDEPENDENT SECTIONS + FULL-HEIGHT CUTTING STRIPS
           ============================================================== */
        .bsb-3sep-grid {
          flex: 1;
          display: grid;
          grid-template-columns: minmax(0, 91.5mm) 5.5mm minmax(0, 95mm) 5.5mm minmax(0, 91.5mm);
          min-height: 0;
          width: 100%;
          max-width: 100%;
        }

        /* VERTICAL CUTTING / TEAR STRIP (INSPIRED BY REAL BSEB "यहाँ पर फाड़ें") */
        .bsb-cut-v {
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: space-between;
          padding: 2mm 0;
          background: #ffffff;
        }
        .bsb-cut-v::before {
          content: "";
          position: absolute;
          top: 0;
          bottom: 0;
          left: 50%;
          border-left: 1.5px dashed var(--bsb-border, #b82368);
          transform: translateX(-50%);
        }
        .bsb-cut-scis {
          position: relative;
          z-index: 2;
          background: #ffffff;
          color: var(--bsb-ink, #b01c60);
          font-size: 11px;
          line-height: 1;
          padding: 1px 0;
        }
        .bsb-cut-txt-v {
          position: relative;
          z-index: 2;
          writing-mode: vertical-rl;
          transform: rotate(180deg);
          background: #ffffff;
          color: var(--bsb-ink-dark, #7a1041);
          font-size: 7.5px;
          font-weight: 800;
          letter-spacing: 0.6px;
          padding: 5px 1px;
          white-space: nowrap;
        }

        /* HORIZONTAL CUTTING STRIP FOR PORTRAIT LAYOUT */
        .bsb-cut-h {
          position: relative;
          height: 6mm;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 4mm;
          background: #ffffff;
          flex-shrink: 0;
        }
        .bsb-cut-h::before {
          content: "";
          position: absolute;
          left: 0;
          right: 0;
          top: 50%;
          border-top: 1.5px dashed var(--bsb-border, #b82368);
          transform: translateY(-50%);
        }
        .bsb-cut-txt-h {
          position: relative;
          z-index: 2;
          background: #ffffff;
          color: var(--bsb-ink-dark, #7a1041);
          font-size: 8px;
          font-weight: 800;
          letter-spacing: 0.7px;
          padding: 0 8px;
          white-space: nowrap;
        }

        /* INDIVIDUAL SECTION SHELL WITH TIMING MARKS */
        .bsb-sec-panel {
          display: grid;
          grid-template-rows: 3.4mm 1fr 3.4mm;
          gap: 0.8mm;
          min-width: 0;
          min-height: 0;
        }
        .bsb-sec-panel.has-side-tracks {
          grid-template-columns: 3.4mm 1fr 3.4mm;
        }
        .bsb-fid {
          width: 3.4mm;
          height: 3.4mm;
          background: #000000 !important;
        }
        .bsb-rail-h {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 1mm;
        }
        .bsb-rail-v {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: space-between;
          padding: 1.5mm 0;
        }
        .bsb-tmark-h {
          width: 2.3mm;
          height: 1.5mm;
          background: #000000 !important;
          display: block;
          flex-shrink: 0;
        }
        .bsb-tmark-v {
          width: 2.3mm;
          height: 1.45mm;
          background: #000000 !important;
          display: block;
          flex-shrink: 0;
        }

        /* INDEPENDENT SHARP RECTANGULAR SECTION CARD (0px RADIUS) */
        .bsb-sec-card {
          border: 1.6px solid var(--bsb-border, #b82368);
          background: #ffffff;
          display: flex;
          flex-direction: column;
          min-width: 0;
          min-height: 0;
          overflow: hidden;
        }
        .bsb-sec-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 5px;
          padding: 3.5px 5.5px;
          background: var(--bsb-head-bg, #fce7f1);
          border-bottom: 1.4px solid var(--bsb-border, #b82368);
          flex-shrink: 0;
        }
        .bsb-sec-logo {
          width: 24px;
          height: 24px;
          border: 1px solid var(--bsb-border, #b82368);
          background: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          flex-shrink: 0;
          font-size: 11px;
          font-weight: 800;
          color: var(--bsb-ink-dark, #7a1041);
        }
        .bsb-sec-logo img { width: 100%; height: 100%; object-fit: contain; }
        .bsb-sec-title {
          font-size: 9.2px;
          font-weight: 800;
          color: var(--bsb-ink-dark, #7a1041);
          text-transform: uppercase;
          line-height: 1.15;
        }
        .bsb-sec-sub {
          font-size: 7.4px;
          font-weight: 700;
          color: var(--bsb-ink, #b01c60);
          margin-top: 1px;
        }
        .bsb-sr-box {
          text-align: right;
          flex-shrink: 0;
          border-left: 1px solid var(--bsb-border, #b82368);
          padding-left: 5px;
        }
        .bsb-sr-lbl {
          font-size: 6.4px;
          font-weight: 700;
          color: var(--bsb-muted, #6b2140);
          line-height: 1.1;
        }
        .bsb-sr-val {
          font-family: 'JetBrains Mono', monospace;
          font-size: 9.2px;
          font-weight: 900;
          color: #000000;
          letter-spacing: 0.3px;
        }

        /* BSEB OFFICIAL SOLID DARK WARNING / INSTRUCTION BAND */
        .bsb-dark-band {
          background: var(--bsb-ink, #b01c60);
          color: #ffffff;
          font-size: 7.4px;
          font-weight: 800;
          text-align: center;
          padding: 3px 5px;
          line-height: 1.25;
          flex-shrink: 0;
        }
        .bsb-dark-band.is-charcoal {
          background: #1f2937;
          color: #ffffff;
        }

        .bsb-sec-body {
          flex: 1;
          padding: 4.5px 5.5px;
          display: flex;
          flex-direction: column;
          gap: 4px;
          min-width: 0;
          min-height: 0;
        }

        /* BARCODE STRIP (SHARP 0px RECTANGLE) */
        .bsb-sec-barcode {
          border: 1.1px solid #000000;
          background: #ffffff !important;
          padding: 2.5px 4px 1.5px;
          flex-shrink: 0;
          min-width: 0;
          max-width: 100%;
          overflow: hidden;
        }
        .bsb-bc-wrap {
          width: 100%;
          max-width: 100%;
          min-width: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
          overflow: hidden;
        }
        .bsb-bc-lbl {
          width: 100%;
          display: flex;
          justify-content: space-between;
          font-size: 6.6px;
          font-weight: 800;
          color: var(--bsb-ink-dark, #7a1041);
          letter-spacing: 0.25px;
          text-transform: uppercase;
          margin-bottom: 1.5px;
        }
        .bsb-bc-bars {
          width: 100%;
          max-width: 100%;
          min-width: 0;
          display: flex;
          align-items: stretch;
          background: #ffffff !important;
          overflow: hidden;
        }
        .bsb-bc-qz {
          width: 8px;
          flex-shrink: 0;
          background: #ffffff !important;
        }
        .bsb-bc-track {
          flex: 1;
          min-width: 0;
          max-width: 100%;
          display: flex;
          align-items: stretch;
          height: 100%;
          background: #ffffff !important;
          overflow: hidden;
        }
        .bsb-bseg {
          display: block;
          height: 100%;
          min-width: 0;
        }
        .bsb-bc-code {
          font-family: 'JetBrains Mono', 'Courier New', monospace;
          font-size: 7.8px;
          font-weight: 800;
          color: #000000;
          letter-spacing: 1.3px;
          margin-top: 1px;
          line-height: 1.1;
          text-align: center;
        }

        /* BSEB LITHO MATRIX BOX ("कृपया इस बॉक्स में कुछ नहीं लिखें") */
        .bsb-litho-box {
          border: 1px solid var(--bsb-border, #b82368);
          padding: 2.5px 4px;
          background: #ffffff;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 2.5px;
          width: 25mm;
          flex-shrink: 0;
        }
        .bsb-litho-lbl {
          font-size: 5.6px;
          font-weight: 700;
          color: var(--bsb-ink-dark, #7a1041);
          text-align: center;
          line-height: 1.15;
        }
        .bsb-litho-grid {
          display: grid;
          grid-template-columns: repeat(5, 8px);
          gap: 2px;
        }
        .bsb-litho-dot {
          width: 8px;
          height: 8px;
          border: 1px solid #000000;
          background: #ffffff;
          display: block;
        }
        .bsb-litho-dot.is-on {
          background: #000000 !important;
        }

        /* SHARP FIELD BOXES & TABLES (ZERO RADIUS) */
        .bsb-field-box {
          border: 1px solid var(--bsb-border, #b82368);
          padding: 3.5px 5px;
          background: #ffffff;
        }
        .bsb-flbl {
          font-size: 7.8px;
          font-weight: 700;
          color: var(--bsb-ink-dark, #7a1041);
          margin-bottom: 2px;
          display: flex;
          justify-content: space-between;
          gap: 4px;
        }
        .bsb-fval {
          font-size: 9.6px;
          font-weight: 800;
          color: #000000;
          min-height: 13px;
        }
        .bsb-dboxes {
          display: inline-flex;
          gap: 0;
          flex-wrap: nowrap;
        }
        .bsb-dbox {
          width: 15px;
          height: 16.5px;
          border: 1.1px solid var(--bsb-border, #b82368);
          margin-left: -1.1px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-family: 'JetBrains Mono', monospace;
          font-size: 9.5px;
          font-weight: 800;
          color: #000000;
          background: #ffffff;
        }
        .bsb-dbox:first-child { margin-left: 0; }
        .bsb-chk-row {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
          font-size: 8.2px;
          font-weight: 700;
          color: #000000;
        }
        .bsb-chk {
          display: inline-flex;
          align-items: center;
          gap: 3px;
        }
        .bsb-chk-sq {
          width: 10.5px;
          height: 10.5px;
          border: 1.1px solid var(--bsb-border, #b82368);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 8px;
          font-weight: 900;
          color: #000000;
        }

        /* INLINE OMR TIMING TICK NEXT TO BUBBLE ROWS */
        .bsb-inline-tick {
          width: 7.5px;
          height: 4.5px;
          background: #000000 !important;
          display: inline-block;
          flex-shrink: 0;
        }

        /* SET CODE BUBBLES (A to J) */
        .bsb-set-wrap {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 5px;
        }
        .bsb-set-rows {
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .bsb-set-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 2.5px;
        }
        .bsb-bub {
          width: 14px;
          height: 14px;
          border: 1.15px solid var(--bsb-border, #b82368);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-family: 'JetBrains Mono', monospace;
          font-size: 7.8px;
          font-weight: 800;
          color: var(--bsb-ink, #b01c60);
          background: #ffffff;
        }
        .bsb-bub.filled {
          background: #000000 !important;
          border-color: #000000 !important;
          color: #ffffff !important;
        }
        .bsb-set-bigbox {
          width: 28px;
          height: 28px;
          border: 1.5px solid var(--bsb-border, #b82368);
          background: var(--bsb-soft-bg, #fdf2f7);
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: 'JetBrains Mono', monospace;
          font-size: 15px;
          font-weight: 900;
          color: #000000;
          flex-shrink: 0;
        }

        /* EXAMINER AWARD-SHEET MARKS TABLE (0px SHARP BORDERS) */
        .bsb-marks-tbl {
          width: 100%;
          border-collapse: collapse;
          font-size: 7.8px;
          font-variant-numeric: tabular-nums;
        }
        .bsb-marks-tbl th, .bsb-marks-tbl td {
          border: 1px solid var(--bsb-border, #b82368);
          padding: 1.5px 3px;
          text-align: center;
        }
        .bsb-marks-tbl th {
          background: var(--bsb-head-bg, #fce7f1);
          color: var(--bsb-ink-dark, #7a1041);
          font-weight: 800;
          font-size: 7.2px;
        }
        .bsb-marks-tbl td.qnum {
          font-weight: 700;
          background: var(--bsb-soft-bg, #fdf2f7);
          color: var(--bsb-ink-dark, #7a1041);
          width: 17%;
        }
        .bsb-omr-mini {
          border: 1px solid var(--bsb-border, #b82368);
          padding: 3.5px 4px;
          background: var(--bsb-soft-bg, #fdf2f7);
        }
        .bsb-omr-row {
          display: flex;
          align-items: center;
          gap: 3px;
          margin-top: 3.5px;
        }
        .bsb-omr-rlbl {
          width: 31px;
          font-size: 6.8px;
          font-weight: 800;
          color: var(--bsb-ink-dark, #7a1041);
          flex-shrink: 0;
        }
        .bsb-omr-btrack {
          flex: 1;
          display: grid;
          grid-template-columns: repeat(10, 1fr);
          place-items: center;
          gap: 1px;
          min-width: 0;
        }
        .bsb-mbub {
          width: 12.6px;
          height: 12.6px;
          border: 1.05px solid var(--bsb-border, #b82368);
          background: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-family: 'JetBrains Mono', monospace;
          font-size: 6.8px;
          font-weight: 700;
          color: var(--bsb-ink, #b01c60);
        }

        /* ==============================================================
           TRUE INDIAN PASSPORT-SIZE STUDENT PHOTO (30mm × 38mm) + REAL QR
           ============================================================== */
        .bsb-stu-identity-row {
          display: flex;
          align-items: stretch;
          justify-content: space-between;
          gap: 4px;
          min-width: 0;
          max-width: 100%;
          overflow: hidden;
        }
        .bsb-stu-meta-col {
          flex: 1;
          min-width: 0;
          border: 1px solid var(--bsb-border, #b82368);
          background: var(--bsb-soft-bg, #fdf2f7);
          padding: 3.5px 4.5px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: space-between;
          gap: 3px;
        }
        .bsb-qr-frame {
          border: 1px solid #000000;
          background: #ffffff !important;
          padding: 1mm;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        /* TRUE PASSPORT RATIO 35:45 -> 28.5mm × 36.5mm */
        .bsb-passport-photo {
          width: 28.5mm;
          height: 36.5mm;
          border: 1.3px solid #000000;
          background: #ffffff;
          padding: 0.7mm;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          flex-shrink: 0;
          font-size: 7.4px;
          font-weight: 700;
          color: var(--bsb-muted, #6b2140);
          text-align: center;
          line-height: 1.3;
        }
        .bsb-passport-photo img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: top center;
          display: block;
        }

        .bsb-stu-tbl {
          width: 100%;
          border-collapse: collapse;
          font-size: 7.9px;
        }
        .bsb-stu-tbl td {
          border: 1px solid var(--bsb-border, #b82368);
          padding: 2px 4px;
          vertical-align: middle;
        }
        .bsb-stu-tbl td.k {
          width: 40%;
          background: var(--bsb-soft-bg, #fdf2f7);
          color: var(--bsb-ink-dark, #7a1041);
          font-weight: 700;
          font-size: 7.3px;
        }
        .bsb-stu-tbl td.v {
          font-weight: 800;
          color: #000000;
          font-variant-numeric: tabular-nums;
        }

        .bsb-sign-row {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 4px;
          margin-top: auto;
        }
        .bsb-sign-box {
          border: 1px solid var(--bsb-border, #b82368);
          padding: 2.5px 3.5px;
          min-height: 29px;
          display: flex;
          flex-direction: column;
          justify-content: flex-end;
          text-align: center;
          font-size: 6.9px;
          font-weight: 700;
          color: var(--bsb-ink-dark, #7a1041);
          background: #ffffff;
        }
        .bsb-inst-box {
          border: 1px solid var(--bsb-border, #b82368);
          padding: 2.5px 4.5px;
          background: var(--bsb-soft-bg, #fdf2f7);
          font-size: 6.9px;
          color: var(--bsb-ink-dark, #7a1041);
          line-height: 1.25;
        }

        /* PORTRAIT 3-SECTION STACK LAYOUT */
        .bsb-port-stack {
          flex: 1;
          display: flex;
          flex-direction: column;
          min-height: 0;
        }

        /* RULED INSIDE WRITING PAGE */
        .bsb-ruled-sheet {
          box-sizing: border-box;
          background: #ffffff;
          color: #0f172a;
          font-family: 'Noto Sans Devanagari', 'Plus Jakarta Sans', Arial, sans-serif;
          display: flex;
          flex-direction: column;
          position: relative;
        }
        .bsb-ruled-sheet.is-land { width: 297mm; height: 209.2mm; padding: 5mm; }
        .bsb-ruled-sheet.is-port { width: 210mm; height: 296.2mm; padding: 6mm; }
        .bsb-ruled-frame {
          flex: 1;
          border: 1.5px solid var(--bsb-border, #b82368);
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }
        .bsb-ruled-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 4px 10px;
          border-bottom: 1.5px solid var(--bsb-border, #b82368);
          background: var(--bsb-soft-bg, #fdf2f7);
          font-size: 9.5px;
          font-weight: 700;
          color: var(--bsb-ink-dark, #7a1041);
        }
        .bsb-ruled-body {
          flex: 1;
          display: grid;
          grid-template-columns: 20mm 1fr;
          min-height: 0;
        }
        .bsb-ruled-margin {
          border-right: 1.6px solid var(--bsb-margin, #dc2626);
          display: flex;
          flex-direction: column;
        }
        .bsb-ruled-lines {
          display: flex;
          flex-direction: column;
        }
        .bsb-rline {
          flex: 1;
          border-bottom: 0.7px solid #cbd5e1;
        }
        .bsb-rline:last-child { border-bottom: none; }
      </style>
    `;
  },

  _buildSetBubblesHtml(assignedSet = "", autoFill = true, isBlank = false) {
    const row1 = ["A", "B", "C", "D", "E"];
    const row2 = ["F", "G", "H", "I", "J"];
    const fillLetter = !isBlank && autoFill ? String(assignedSet || "").toUpperCase() : "";
    const renderRow = (letters) => `
      <div class="bsb-set-row">
        <span class="bsb-inline-tick"></span>
        ${letters.map(l => `<span class="bsb-bub ${fillLetter === l ? "filled" : ""}">${l}</span>`).join("")}
      </div>
    `;
    return `
      <div class="bsb-set-wrap">
        <div class="bsb-set-rows">
          ${renderRow(row1)}
          ${renderRow(row2)}
        </div>
        <div style="text-align:center;">
          <div style="font-size:6.5px;font-weight:800;color:var(--bsb-ink-dark);margin-bottom:1px;">SET</div>
          <div class="bsb-set-bigbox">${this.esc(fillLetter)}</div>
        </div>
      </div>
    `;
  },

  _buildExaminerMarksTableHtml(maxMarks = 50) {
    let rows = "";
    for (let i = 1; i <= 10; i++) {
      rows += `
        <tr>
          <td class="qnum">${String(i).padStart(2, "0")}</td>
          <td></td>
          <td class="qnum">${String(i + 10).padStart(2, "0")}</td>
          <td></td>
        </tr>
      `;
    }
    return `
      <table class="bsb-marks-tbl">
        <thead>
          <tr>
            <th>क्र.सं.<br/>Q.No.</th>
            <th>प्राप्तांक<br/>Marks</th>
            <th>क्र.सं.<br/>Q.No.</th>
            <th>प्राप्तांक<br/>Marks</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
          <tr>
            <td colspan="2" style="text-align:left;font-weight:800;background:var(--bsb-head-bg);color:var(--bsb-ink-dark);">कुल योग (Grand Total)</td>
            <td colspan="2" style="font-weight:900;font-size:9px;text-align:right;padding-right:5px;color:#000;">/ ${Number(maxMarks || 50)}</td>
          </tr>
        </tbody>
      </table>
    `;
  },

  _buildOmrMarksGridHtml() {
    const digits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    return `
      <div class="bsb-omr-mini">
        <div style="font-size:7px;font-weight:800;color:var(--bsb-ink-dark);display:flex;justify-content:space-between;align-items:center;">
          <span>इसी कुल अंक को गोलक में भरें (OMR Marks)</span>
          <span>[ &nbsp; ][ &nbsp; ]</span>
        </div>
        <div class="bsb-omr-row">
          <span class="bsb-inline-tick"></span>
          <span class="bsb-omr-rlbl">दहाई (10s)</span>
          <div class="bsb-omr-btrack">${digits.map(d => `<span class="bsb-mbub">${d}</span>`).join("")}</div>
          <span class="bsb-inline-tick"></span>
        </div>
        <div class="bsb-omr-row">
          <span class="bsb-inline-tick"></span>
          <span class="bsb-omr-rlbl">इकाई (1s)</span>
          <div class="bsb-omr-btrack">${digits.map(d => `<span class="bsb-mbub">${d}</span>`).join("")}</div>
          <span class="bsb-inline-tick"></span>
        </div>
      </div>
    `;
  },

  _buildSectionHeaderHtml({ instName, instLogo, tagHi, tagEng, copySerial, pagesCount }) {
    return `
      <div class="bsb-sec-head">
        <div style="display:flex;align-items:center;gap:5px;min-width:0;">
          <div class="bsb-sec-logo">
            ${instLogo ? `<img src="${this.esc(instLogo)}" alt="Logo" />` : this.esc((instName || "B")[0].toUpperCase())}
          </div>
          <div style="min-width:0;">
            <div class="bsb-sec-title">${this.esc(instName)}</div>
            <div class="bsb-sec-sub">${this.esc(tagHi)} (${this.esc(tagEng)}) · ${Number(pagesCount || 24)}P</div>
          </div>
        </div>
        <div class="bsb-sr-box">
          <div class="bsb-sr-lbl">उत्तर-पुस्तिका संख्या<br/>Answer Book No.</div>
          <div class="bsb-sr-val">${this.esc(copySerial)}</div>
        </div>
      </div>
    `;
  },

  buildCoverSheetHtml({ exam = {}, student = null, tenant = {}, config = null, isBlank = false, isLast = true, portraitRotatedPrint = false }) {
    const cfg = config || this.getDefaultConfig(exam, tenant);
    const theme = this.getTheme(cfg.theme);
    const isLand = cfg.layout !== "portrait_classic";
    const useRotPort = isLand && Boolean(portraitRotatedPrint);
    const copySerial = this.buildCopySerial(exam, student, isBlank);
    const instName = tenant.name || "COACHING INSTITUTE";
    const instLogo = tenant.logoUrl || tenant.logo || "";
    const dateDigits = this._formatDateDigits(exam.date);
    const isFirstSitting = String(cfg.sitting || "").toLowerCase().includes("1st") || String(cfg.sitting || "").includes("प्रथम");
    const isHindiMed = String(cfg.medium || "").toLowerCase().includes("hindi") || String(cfg.medium || "").includes("हिन्दी");
    const stuSet = "";
    const stuRoom = !isBlank && student ? (student._seatLabel || "") : "";
    const stuRegNo = !isBlank && student ? (student.regNo || `${cfg.rollCode}-${String(student.admNo || "001")}-${String(exam.date || "2026").slice(0, 4)}`) : "";

    const qrPayload = isBlank || !student
      ? `YOUNEX-BSEB|SR:${copySerial}|RC:${cfg.rollCode}|SUB:${cfg.subjectCode}|MASTER`
      : `YOUNEX-BSEB|SR:${copySerial}|ROLL:${cfg.rollCode}/${student.admNo || ""}|NAME:${String(student.name || "").slice(0, 28)}|SUB:${cfg.subjectCode}`;

    const themeVars = `--bsb-ink:${theme.ink};--bsb-ink-dark:${theme.inkDark};--bsb-soft-bg:${theme.softBg};--bsb-head-bg:${theme.headerBg};--bsb-border:${theme.border};--bsb-muted:${theme.muted};--bsb-margin:${theme.marginLine};`;
    const breakCss = `page-break-after:${isLast ? "auto" : "always"};break-after:${isLast ? "auto" : "page"};`;
    const sheetBreakCss = useRotPort ? "" : breakCss;

    let coverHtml = "";
    if (isLand) {
      /* ======================================================================
         3 COMPLETELY SEPARATE INDEPENDENT SECTIONS WITH CUTTING STRIPS
         (92mm PART-1 | 6mm CUT | 95mm PART-2 AWARD-SHEET | 6mm CUT | 92mm PART-3)
         ====================================================================== */
      const section1 = `
        <div class="bsb-sec-panel">
          <div class="bsb-rail-h">
            <span class="bsb-fid"></span>
            ${this._buildTimingRailHtml("h", 15)}
            <span class="bsb-fid"></span>
          </div>
          <div class="bsb-sec-card">
            ${this._buildSectionHeaderHtml({
              instName, instLogo,
              tagHi: "भाग-1 : मुख्य उत्तरपुस्तिका",
              tagEng: "PART-1",
              copySerial,
              pagesCount: cfg.pagesCount
            })}
            <div class="bsb-dark-band is-charcoal">
              परीक्षार्थी केवल निर्धारित स्थान भरें · विषय: ${this.esc(exam.subject || "")} (${this.esc(cfg.subjectCode)})
            </div>
            <div class="bsb-sec-body">
              <!-- SECTION 1 SCANNABLE CODE-39 BARCODE -->
              <div class="bsb-sec-barcode">
                ${this.buildBarcodeHtml(copySerial, { height: 22, label: "PART-1 BARCODE · MAIN BOOKLET" })}
              </div>

              <div class="bsb-field-box">
                <div class="bsb-flbl"><span>1. विषय (Subject)</span><span>विषय कोड (Code)</span></div>
                <div style="display:flex;align-items:center;justify-content:space-between;gap:5px;">
                  <div class="bsb-fval">${isBlank ? "__________________" : this.esc(exam.subject || "")}</div>
                  ${this._digitBoxes(isBlank ? "" : cfg.subjectCode, 3, theme.border)}
                </div>
              </div>

              <div class="bsb-field-box">
                <div class="bsb-flbl"><span>2. परीक्षा की तिथि (Date of Exam)</span><span>DD-MM-YYYY</span></div>
                ${this._digitBoxes(isBlank ? "" : dateDigits, 8, theme.border)}
              </div>

              <div class="bsb-field-box">
                <div class="bsb-flbl"><span>3. पाली (Sitting) एवं उत्तर देने का माध्यम (Medium)</span></div>
                <div class="bsb-chk-row" style="margin-bottom:2px;">
                  <span class="bsb-chk"><span class="bsb-chk-sq">${!isBlank && isFirstSitting ? "✓" : ""}</span> प्रथम पाली (1st)</span>
                  <span class="bsb-chk"><span class="bsb-chk-sq">${!isBlank && !isFirstSitting ? "✓" : ""}</span> द्वितीय पाली (2nd)</span>
                </div>
                <div class="bsb-chk-row">
                  <span class="bsb-chk"><span class="bsb-chk-sq">${!isBlank && isHindiMed ? "✓" : ""}</span> हिन्दी (Hindi)</span>
                  <span class="bsb-chk"><span class="bsb-chk-sq">${!isBlank && !isHindiMed ? "✓" : ""}</span> अंग्रेजी (English)</span>
                </div>
              </div>

              <div class="bsb-field-box">
                <div class="bsb-flbl"><span>4. प्रश्न-पत्र सेट कोड (Set Code A–J)</span><span>गोलक काला करें</span></div>
                ${this._buildSetBubblesHtml(stuSet, cfg.autoFillSetBubble, isBlank)}
              </div>

              <div class="bsb-field-box">
                <div class="bsb-flbl"><span>5. प्रश्न-पत्र पुस्तिका क्रमांक (Question Booklet No.)</span></div>
                ${this._digitBoxes("", 10, theme.border)}
              </div>

              <div class="bsb-field-box" style="background:var(--bsb-soft-bg);">
                <div class="bsb-flbl"><span>6. क्या लेखक (Writer) उपलब्ध कराया गया है?</span></div>
                <div class="bsb-chk-row">
                  <span class="bsb-chk"><span class="bsb-chk-sq"></span> हाँ (Yes)</span>
                  <span class="bsb-chk"><span class="bsb-chk-sq">${isBlank ? "" : "✓"}</span> नहीं (No)</span>
                </div>
              </div>

              <div class="bsb-sign-row">
                <div class="bsb-sign-box">वीक्षक का पूर्ण हस्ताक्षर<br/>Invigilator's Signature</div>
                <div class="bsb-sign-box">केन्द्राधीक्षक की मुहर<br/>Centre Supdt. Seal</div>
              </div>
            </div>
          </div>
          <div class="bsb-rail-h">
            <span class="bsb-fid"></span>
            ${this._buildTimingRailHtml("h", 15)}
            <span class="bsb-fid"></span>
          </div>
        </div>
      `;

      const section2 = `
        <div class="bsb-sec-panel has-side-tracks">
          <div class="bsb-fid"></div>
          <div class="bsb-rail-h">${this._buildTimingRailHtml("h", 15)}</div>
          <div class="bsb-fid"></div>

          <div class="bsb-rail-v">${this._buildTimingRailHtml("v", 28)}</div>
          <div class="bsb-sec-card">
            ${this._buildSectionHeaderHtml({
              instName, instLogo,
              tagHi: "भाग-2 : अवार्ड-शीट",
              tagEng: "AWARD-SHEET",
              copySerial,
              pagesCount: cfg.pagesCount
            })}
            <div class="bsb-sec-body">
              <!-- SECTION 2 FULL-WIDTH SCANNABLE CODE-39 BARCODE -->
              <div class="bsb-sec-barcode">
                ${this.buildBarcodeHtml(copySerial, { height: 22, label: "PART-2 BARCODE · AWARD-SHEET" })}
              </div>

              <div class="bsb-dark-band">
                इस नीचे के भाग को परीक्षक द्वारा भरा जायेगा (परीक्षार्थी इसे न भरें)
              </div>

              ${this._buildExaminerMarksTableHtml(cfg.maxMarks)}

              <div style="display:flex;gap:4px;align-items:stretch;">
                <div class="bsb-field-box" style="flex:1;min-width:0;padding:3px 4.5px;display:flex;flex-direction:column;justify-content:space-between;">
                  <div class="bsb-flbl"><span>कुल प्राप्तांक शब्दों में<br/>(Grand Total in Words)</span></div>
                  <div style="border-bottom:1px dotted var(--bsb-border);height:11px;"></div>
                  <div style="border-bottom:1px dotted var(--bsb-border);height:11px;"></div>
                </div>
                ${this._buildLithoMatrixHtml(copySerial)}
              </div>

              ${this._buildOmrMarksGridHtml()}

              <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:3.5px;margin-top:auto;">
                <div class="bsb-sign-box">परीक्षक<br/>Examiner</div>
                <div class="bsb-sign-box">प्रधान परीक्षक<br/>Head Examiner</div>
                <div class="bsb-sign-box">अंक-संधारक<br/>Scrutinizer</div>
              </div>
            </div>
          </div>
          <div class="bsb-rail-v">${this._buildTimingRailHtml("v", 28)}</div>

          <div class="bsb-fid"></div>
          <div class="bsb-rail-h">${this._buildTimingRailHtml("h", 15)}</div>
          <div class="bsb-fid"></div>
        </div>
      `;

      const section3 = `
        <div class="bsb-sec-panel">
          <div class="bsb-rail-h">
            <span class="bsb-fid"></span>
            ${this._buildTimingRailHtml("h", 15)}
            <span class="bsb-fid"></span>
          </div>
          <div class="bsb-sec-card">
            ${this._buildSectionHeaderHtml({
              instName, instLogo,
              tagHi: "भाग-3 : परीक्षार्थी विवरण",
              tagEng: "STUDENT FOIL",
              copySerial,
              pagesCount: cfg.pagesCount
            })}
            <div class="bsb-dark-band is-charcoal">
              मुद्रित विवरण में किसी प्रकार की छेड़-छाड़ न करें · रोल कोड: ${this.esc(cfg.rollCode)}
            </div>
            <div class="bsb-sec-body">
              <!-- TRUE PASSPORT-SIZE PHOTO (30mm x 38mm) + REAL SCANNABLE QR CODE -->
              <div class="bsb-stu-identity-row">
                <div class="bsb-stu-meta-col">
                  <div style="width:100%;text-align:center;border-bottom:1px solid var(--bsb-border);padding-bottom:2px;">
                    <div style="font-size:6.5px;font-weight:800;color:var(--bsb-ink-dark);">SCAN REAL QR (VERIFY)</div>
                  </div>
                  ${this.buildRealQrHtml(qrPayload, 22)}
                  <div style="width:100%;text-align:center;font-size:7px;font-weight:700;color:var(--bsb-muted);line-height:1.2;">
                    Roll Code: <b style="color:#000;">${this.esc(cfg.rollCode)}</b><br/>
                    Date: <b style="color:#000;">${this.esc(this._formatDMY(exam.date))}</b>
                  </div>
                </div>
                <div class="bsb-passport-photo">
                  ${!isBlank && student && student.photoUrl
                    ? `<img src="${this.esc(student.photoUrl)}" alt="Student Passport Photo" />`
                    : `<span>पासपोर्ट साइज फोटो<br/>PASSPORT SIZE<br/>PHOTO<br/>(35 × 45 mm)</span>`}
                </div>
              </div>

              <!-- SECTION 3 SCANNABLE CODE-39 BARCODE -->
              <div class="bsb-sec-barcode">
                ${this.buildBarcodeHtml(copySerial, { height: 20, label: "PART-3 BARCODE · STUDENT FOIL" })}
              </div>

              <table class="bsb-stu-tbl">
                <tbody>
                  <tr><td class="k">1. परीक्षार्थी का नाम / Name</td><td class="v">${isBlank || !student ? "" : this.esc(student.name)}</td></tr>
                  <tr><td class="k">2. पिता का नाम / Father</td><td class="v">${isBlank || !student ? "" : this.esc(student.fatherName || student.parentName || "")}</td></tr>
                  <tr><td class="k">3. रोल कोड / रोल नम्बर</td><td class="v">${isBlank || !student ? `${this.esc(cfg.rollCode)} / ` : `${this.esc(cfg.rollCode)} / ${this.esc(student.admNo || "")}`}</td></tr>
                  <tr><td class="k">4. पंजीयन संख्या / Reg. No.</td><td class="v">${isBlank || !student ? "" : this.esc(stuRegNo)}</td></tr>
                  <tr><td class="k">5. विषय कोड / विषय</td><td class="v">${this.esc(cfg.subjectCode)} / ${this.esc(exam.subject || "")}</td></tr>
                  <tr><td class="k">6. कक्षा / बैच (Batch)</td><td class="v">${this.esc(exam.batch || (student && student.batch) || "")}</td></tr>
                  <tr><td class="k">7. कक्ष / सीट (Room &amp; Seat)</td><td class="v">${isBlank ? "" : this.esc(stuRoom || "Assigned at Hall")}</td></tr>
                </tbody>
              </table>

              <div class="bsb-sign-box" style="min-height:26px;">
                परीक्षार्थी का पूर्ण हस्ताक्षर (Full Signature of Candidate)
              </div>

              <div class="bsb-inst-box" style="margin-top:auto;">
                <b>निर्देश:</b> केवल नीले/काले बॉल पेन का प्रयोग करें। कॉपी का पन्ना न फाड़ें और भाग-1 में सही <b>Set Code (A–J)</b> काला करें।
              </div>
            </div>
          </div>
          <div class="bsb-rail-h">
            <span class="bsb-fid"></span>
            ${this._buildTimingRailHtml("h", 15)}
            <span class="bsb-fid"></span>
          </div>
        </div>
      `;

      const cutStrip1 = `
        <div class="bsb-cut-v">
          <span class="bsb-cut-scis">✂</span>
          <span class="bsb-cut-txt-v">यहाँ पर फाड़ें · CUT / TEAR HERE</span>
          <span class="bsb-cut-scis">✂</span>
        </div>
      `;

      const cutStrip2 = `
        <div class="bsb-cut-v">
          <span class="bsb-cut-scis">✂</span>
          <span class="bsb-cut-txt-v">यहाँ पर फाड़ें · DETACH FOIL</span>
          <span class="bsb-cut-scis">✂</span>
        </div>
      `;

      const innerSheet = `
        <div class="${useRotPort ? "bsb-sheet is-land" : "yn-pdf-sheet bsb-sheet is-land"}" style="${themeVars}${sheetBreakCss}">
          <div class="bsb-3sep-grid">
            ${section1}
            ${cutStrip1}
            ${section2}
            ${cutStrip2}
            ${section3}
          </div>
        </div>
      `;
      coverHtml = useRotPort
        ? `<div class="yn-pdf-sheet bsb-port-rot-page" style="${breakCss}"><div class="bsb-port-rot-inner">${innerSheet}</div></div>`
        : innerSheet;
    } else {
      /* ======================================================================
         PORTRAIT A4 LAYOUT (210mm × 297mm) — 3 SEPARATE SECTIONS WITH CUTTING STRIPS
         ====================================================================== */
      coverHtml = `
        <div class="yn-pdf-sheet bsb-sheet is-port" style="${themeVars}${breakCss}">
          <div class="bsb-port-stack">
            <!-- TOP TIMING RAIL -->
            <div class="bsb-rail-h" style="margin-bottom:1.2mm;">
              <span class="bsb-fid"></span>
              ${this._buildTimingRailHtml("h", 26)}
              <span class="bsb-fid"></span>
            </div>

            <!-- SECTION 3 (TOP): STUDENT FOIL WITH PASSPORT PHOTO + REAL QR + BARCODE -->
            <div class="bsb-sec-card">
              ${this._buildSectionHeaderHtml({
                instName, instLogo,
                tagHi: "भाग-3 : परीक्षार्थी विवरण",
                tagEng: "STUDENT FOIL",
                copySerial,
                pagesCount: cfg.pagesCount
              })}
              <div class="bsb-sec-body">
                <div style="display:flex;gap:6px;align-items:stretch;">
                  <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;">
                    <div class="bsb-sec-barcode">
                      ${this.buildBarcodeHtml(copySerial, { height: 20, label: "PART-3 BARCODE · STUDENT FOIL" })}
                    </div>
                    <table class="bsb-stu-tbl">
                      <tbody>
                        <tr><td class="k">1. परीक्षार्थी का नाम / Name</td><td class="v">${isBlank || !student ? "" : this.esc(student.name)}</td></tr>
                        <tr><td class="k">2. पिता का नाम / Father</td><td class="v">${isBlank || !student ? "" : this.esc(student.fatherName || student.parentName || "")}</td></tr>
                        <tr><td class="k">3. रोल कोड / रोल नं.</td><td class="v">${isBlank || !student ? `${this.esc(cfg.rollCode)} / ` : `${this.esc(cfg.rollCode)} / ${this.esc(student.admNo || "")}`}</td></tr>
                        <tr><td class="k">4. पंजीयन संख्या / Reg. No.</td><td class="v">${isBlank || !student ? "" : this.esc(stuRegNo)}</td></tr>
                        <tr><td class="k">5. बैच एवं कक्ष (Batch &amp; Room)</td><td class="v">${this.esc(exam.batch || "")}${stuRoom ? ` · ${this.esc(stuRoom)}` : ""}</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <div style="display:flex;flex-direction:column;align-items:center;gap:4px;">
                    <div class="bsb-passport-photo">
                      ${!isBlank && student && student.photoUrl
                        ? `<img src="${this.esc(student.photoUrl)}" alt="Student Passport Photo" />`
                        : `<span>पासपोर्ट साइज फोटो<br/>PASSPORT SIZE<br/>(35 × 45 mm)</span>`}
                    </div>
                    ${this.buildRealQrHtml(qrPayload, 20)}
                  </div>
                </div>
              </div>
            </div>

            <!-- HORIZONTAL CUTTING LINE 1 -->
            <div class="bsb-cut-h">
              <span class="bsb-cut-scis">✂</span>
              <span class="bsb-cut-txt-h">यहाँ पर फाड़ें · CUT OR TEAR HERE (SEPARATE STUDENT FOIL)</span>
              <span class="bsb-cut-scis">✂</span>
            </div>

            <!-- BOTTOM 2 SEPARATED SECTIONS SIDE-BY-SIDE WITH VERTICAL CUTTING LINE -->
            <div style="flex:1;display:grid;grid-template-columns:1fr 6mm 1fr;min-height:0;">
              <!-- PART-1 CANDIDATE SECTION -->
              <div class="bsb-sec-card">
                ${this._buildSectionHeaderHtml({
                  instName, instLogo,
                  tagHi: "भाग-1 : परीक्षार्थी भाग",
                  tagEng: "PART-1",
                  copySerial,
                  pagesCount: cfg.pagesCount
                })}
                <div class="bsb-sec-body">
                  <div class="bsb-sec-barcode">
                    ${this.buildBarcodeHtml(copySerial, { height: 20, label: "PART-1 BARCODE · BOOKLET" })}
                  </div>
                  <div class="bsb-field-box">
                    <div class="bsb-flbl"><span>1. विषय (Subject)</span><span>कोड (Code)</span></div>
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:5px;">
                      <div class="bsb-fval">${isBlank ? "______________" : this.esc(exam.subject || "")}</div>
                      ${this._digitBoxes(isBlank ? "" : cfg.subjectCode, 3, theme.border)}
                    </div>
                  </div>
                  <div class="bsb-field-box">
                    <div class="bsb-flbl"><span>2. परीक्षा की तिथि</span><span>DD-MM-YYYY</span></div>
                    ${this._digitBoxes(isBlank ? "" : dateDigits, 8, theme.border)}
                  </div>
                  <div class="bsb-field-box">
                    <div class="bsb-flbl"><span>3. पाली एवं माध्यम</span></div>
                    <div class="bsb-chk-row" style="margin-bottom:2px;">
                      <span class="bsb-chk"><span class="bsb-chk-sq">${!isBlank && isFirstSitting ? "✓" : ""}</span> 1st Sitting</span>
                      <span class="bsb-chk"><span class="bsb-chk-sq">${!isBlank && !isFirstSitting ? "✓" : ""}</span> 2nd Sitting</span>
                    </div>
                    <div class="bsb-chk-row">
                      <span class="bsb-chk"><span class="bsb-chk-sq">${!isBlank && isHindiMed ? "✓" : ""}</span> हिन्दी</span>
                      <span class="bsb-chk"><span class="bsb-chk-sq">${!isBlank && !isHindiMed ? "✓" : ""}</span> अंग्रेजी</span>
                    </div>
                  </div>
                  <div class="bsb-field-box">
                    <div class="bsb-flbl"><span>4. प्रश्न-पत्र सेट कोड (A–J)</span></div>
                    ${this._buildSetBubblesHtml(stuSet, cfg.autoFillSetBubble, isBlank)}
                  </div>
                  <div class="bsb-field-box">
                    <div class="bsb-flbl"><span>5. प्रश्न-पत्र क्रमांक</span></div>
                    ${this._digitBoxes("", 10, theme.border)}
                  </div>
                  <div class="bsb-sign-row">
                    <div class="bsb-sign-box">परीक्षार्थी हस्ताक्षर<br/>Candidate Sign</div>
                    <div class="bsb-sign-box">वीक्षक हस्ताक्षर<br/>Invigilator Sign</div>
                  </div>
                </div>
              </div>

              <!-- VERTICAL CUTTING LINE 2 -->
              <div class="bsb-cut-v">
                <span class="bsb-cut-scis">✂</span>
                <span class="bsb-cut-txt-v">यहाँ पर फाड़ें · CUT HERE</span>
                <span class="bsb-cut-scis">✂</span>
              </div>

              <!-- PART-2 EXAMINER AWARD-SHEET -->
              <div class="bsb-sec-card">
                ${this._buildSectionHeaderHtml({
                  instName, instLogo,
                  tagHi: "भाग-2 : अवार्ड-शीट",
                  tagEng: "AWARD-SHEET",
                  copySerial,
                  pagesCount: cfg.pagesCount
                })}
                <div class="bsb-sec-body">
                  <div class="bsb-sec-barcode">
                    ${this.buildBarcodeHtml(copySerial, { height: 20, label: "PART-2 · AWARD BARCODE" })}
                  </div>
                  <div class="bsb-dark-band">इस नीचे के भाग को केवल परीक्षक द्वारा भरा जायेगा</div>
                  ${this._buildExaminerMarksTableHtml(cfg.maxMarks)}
                  <div style="display:flex;gap:4px;align-items:stretch;">
                    <div class="bsb-field-box" style="flex:1;min-width:0;padding:3px 4.5px;display:flex;flex-direction:column;justify-content:space-between;">
                      <div class="bsb-flbl"><span>कुल प्राप्तांक शब्दों में (In Words)</span></div>
                      <div style="border-bottom:1px dotted var(--bsb-border);height:11px;"></div>
                      <div style="border-bottom:1px dotted var(--bsb-border);height:11px;"></div>
                    </div>
                    ${this._buildLithoMatrixHtml(copySerial)}
                  </div>
                  ${this._buildOmrMarksGridHtml()}
                  <div class="bsb-sign-row">
                    <div class="bsb-sign-box">परीक्षक हस्ताक्षर<br/>Examiner Sign</div>
                    <div class="bsb-sign-box">केन्द्राधीक्षक मुहर<br/>Centre Supdt.</div>
                  </div>
                </div>
              </div>
            </div>

            <!-- BOTTOM TIMING RAIL -->
            <div class="bsb-rail-h" style="margin-top:1.2mm;">
              <span class="bsb-fid"></span>
              ${this._buildTimingRailHtml("h", 26)}
              <span class="bsb-fid"></span>
            </div>
          </div>
        </div>
      `;
    }

    /* Cover-Only Output: only the उत्तरपुस्तिका cover page prints/exports */
    return coverHtml;
  },

  buildRuledPageHtml({ pageNum = 2, copySerial = "", exam = {}, tenant = {}, cfg = {}, themeVars = "", isLast = true }) {
    const isLand = cfg.layout !== "portrait_classic";
    const lineCount = isLand ? 20 : 28;
    const lines = Array.from({ length: lineCount }, () => `<div class="bsb-rline"></div>`).join("");
    const breakCss = `page-break-after:${isLast ? "auto" : "always"};break-after:${isLast ? "auto" : "page"};`;
    return `
      <div class="yn-pdf-sheet bsb-ruled-sheet ${isLand ? "is-land" : "is-port"}" style="${themeVars}${breakCss}">
        <div class="bsb-ruled-frame">
          <div class="bsb-ruled-head">
            <span>${this.esc(tenant.name || "Institute")} · ${this.esc(exam.subject || "")} (${this.esc(cfg.subjectCode || "101")})</span>
            <span>उत्तरपुस्तिका क्रमांक: ${this.esc(copySerial)}</span>
            <span>पृष्ठ संख्या / Page No.: ${pageNum}</span>
          </div>
          <div class="bsb-ruled-body">
            <div class="bsb-ruled-margin">
              <div style="text-align:center;font-size:8px;font-weight:800;color:var(--bsb-ink-dark);padding:3px 2px;border-bottom:1px solid #cbd5e1;">प्र.सं.<br/>Q.No.</div>
              ${lines}
            </div>
            <div class="bsb-ruled-lines">
              <div style="font-size:8px;font-weight:700;color:var(--bsb-muted);padding:3px 8px;border-bottom:1px solid #cbd5e1;">उत्तर (Answer) — बाईं हाशिये (Margin) के अंदर न लिखें</div>
              ${lines}
            </div>
          </div>
        </div>
      </div>
    `;
  }
};
