/* ============================================================================
   YOUNEX BSEB-STYLE उत्तरपुस्तिका (SUBJECTIVE ANSWER BOOKLET) COVER ENGINE
   - Authentic 3-Part Horizontal A4 Landscape (297mm × 210mm) BSEB Front Cover
     (Part 1: Candidate Fill + Set A-J Bubbles | Part 2: Examiner Marks + OMR
      Marks Grid | Part 3: Pre-Printed Student Foil + Photo + Barcode + QR)
   - Alternate Standard A4 Portrait (210mm × 297mm) Coaching Copy Cover
   - Optional Ruled Inside Answer Writing Pages (Red Margin + Page Numbers)
   - Zero external font/barcode dependency for crisp 300-DPI Print & HD PDF
   ============================================================================ */

window.YouNexBsebBooklet = {
  THEMES: {
    bseb_pink: {
      id: "bseb_pink",
      label: "BSEB Pink (Official)",
      ink: "#9d174d",
      inkDark: "#701a3e",
      softBg: "#fdf2f8",
      headerBg: "#fce7f3",
      border: "#be185d",
      muted: "#6b2140",
      marginLine: "#dc2626"
    },
    bseb_blue: {
      id: "bseb_blue",
      label: "BSEB Royal Blue",
      ink: "#1e40af",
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
      ink: "#0f172a",
      inkDark: "#000000",
      softBg: "#f8fafc",
      headerBg: "#f1f5f9",
      border: "#1e293b",
      muted: "#334155",
      marginLine: "#475569"
    }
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
      autoFillSetBubble: saved.autoFillSetBubble !== false,
      includeRuledPages: Boolean(saved.includeRuledPages),
      ruledPagesCount: Math.max(1, Math.min(4, Number(saved.ruledPagesCount || 2))),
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

  /* Deterministic crisp vector Code-128 style Barcode SVG (prints sharp at any DPI) */
  buildBarcodeSvg(codeText = "UB-2026-0001", opts = {}) {
    const text = String(codeText || "UB-2026-0001").toUpperCase();
    const width = Number(opts.width || 168);
    const height = Number(opts.height || 30);
    const barColor = opts.color || "#0f172a";
    const bars = [];
    let x = 4;
    // Start guard
    const pushBar = (w, black) => {
      if (black) bars.push(`<rect x="${x.toFixed(1)}" y="0" width="${w.toFixed(1)}" height="${height}" fill="${barColor}"/>`);
      x += w;
    };
    pushBar(2, true); pushBar(1.2, false); pushBar(1.2, true); pushBar(1.2, false);
    for (let i = 0; i < text.length; i++) {
      const ch = text.charCodeAt(i);
      const pattern = [
        ((ch >> 0) & 1) ? 2.1 : 1.1,
        ((ch >> 1) & 1) ? 1.8 : 1.0,
        ((ch >> 2) & 1) ? 2.2 : 1.1,
        ((ch >> 3) & 1) ? 1.6 : 1.0,
        ((ch >> 4) & 1) ? 2.0 : 1.1,
        ((ch >> 5) & 1) ? 1.5 : 1.0
      ];
      pattern.forEach((w, idx) => pushBar(w, idx % 2 === 0));
    }
    // End guard
    pushBar(1.2, true); pushBar(1.2, false); pushBar(2.1, true);
    const totalW = Math.max(width, x + 4);
    return `
      <svg viewBox="0 0 ${totalW.toFixed(0)} ${height + 11}" style="width:${width}px;height:${height + 11}px;display:block;" aria-label="Barcode ${this.esc(text)}">
        ${bars.join("")}
        <text x="${(totalW / 2).toFixed(1)}" y="${height + 9.5}" text-anchor="middle" font-family="'JetBrains Mono',monospace" font-size="8.5" font-weight="700" fill="${barColor}" letter-spacing="1.2">${this.esc(text)}</text>
      </svg>
    `;
  },

  /* Deterministic clean 21x21 verification QR matrix SVG for offline 300-DPI crispness */
  buildMiniQrSvg(payload = "BSEB|COPY", size = 56, color = "#0f172a") {
    const N = 21;
    const cells = [];
    const hash = this._hashStr(payload);
    const isFinder = (r, c) =>
      (r < 7 && c < 7) || (r < 7 && c >= N - 7) || (r >= N - 7 && c < 7);
    const drawFinder = (r0, c0) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const border = r === 0 || r === 6 || c === 0 || c === 6;
          const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          if (border || inner) cells.push(`<rect x="${c0 + c}" y="${r0 + r}" width="1" height="1" fill="${color}"/>`);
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
          if ((r + c) % 2 === 0) cells.push(`<rect x="${c}" y="${r}" width="1" height="1" fill="${color}"/>`);
          continue;
        }
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        if ((seed & 3) === 0 || (seed & 7) === 3) {
          cells.push(`<rect x="${c}" y="${r}" width="1" height="1" fill="${color}"/>`);
        }
      }
    }
    return `<svg viewBox="-1 -1 ${N + 2} ${N + 2}" width="${size}" height="${size}" style="display:block;background:#fff;border:1px solid ${color};border-radius:3px;">${cells.join("")}</svg>`;
  },

  _digitBoxes(val = "", count = 6, border = "#be185d") {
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
      return `BSEB-${yr}-MASTER`;
    }
    const sr = String(student._serialCode || student.admNo || "001").replace(/[^A-Z0-9-]/gi, "").toUpperCase();
    return `UB${yr}-${sr}`;
  },

  getPrintStyles(layout = "landscape_3part") {
    const isLand = layout !== "portrait_classic";
    return `
      <style>
        @page {
          size: A4 ${isLand ? "landscape" : "portrait"};
          margin: 4mm !important;
        }
        @media print {
          html, body, #printArea {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
        .bsb-sheet {
          box-sizing: border-box;
          background: #ffffff;
          color: #0f172a;
          font-family: 'Noto Sans Devanagari', 'Plus Jakarta Sans', 'Inter', Arial, sans-serif;
          line-height: 1.25;
          position: relative;
          overflow: hidden;
        }
        .bsb-sheet * { box-sizing: border-box; }
        .bsb-sheet.is-land {
          width: 289mm;
          height: 201mm;
          padding: 4.5mm;
          display: flex;
          flex-direction: column;
        }
        .bsb-sheet.is-port {
          width: 202mm;
          min-height: 288mm;
          padding: 6mm;
          display: flex;
          flex-direction: column;
        }
        .bsb-outer-frame {
          flex: 1;
          border: 2px solid var(--bsb-border, #be185d);
          border-radius: 3px;
          display: flex;
          flex-direction: column;
          background: #ffffff;
        }
        .bsb-top-banner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 6px 10px;
          background: var(--bsb-head-bg, #fce7f3);
          border-bottom: 1.8px solid var(--bsb-border, #be185d);
        }
        .bsb-brand-left {
          display: flex;
          align-items: center;
          gap: 9px;
          min-width: 0;
        }
        .bsb-logo-box {
          width: 42px;
          height: 42px;
          border-radius: 6px;
          border: 1.5px solid var(--bsb-border, #be185d);
          background: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          flex-shrink: 0;
          font-weight: 800;
          font-size: 16px;
          color: var(--bsb-ink, #9d174d);
        }
        .bsb-logo-box img { width: 100%; height: 100%; object-fit: contain; }
        .bsb-inst-name {
          font-size: 15px;
          font-weight: 800;
          color: var(--bsb-ink-dark, #701a3e);
          letter-spacing: 0.2px;
          text-transform: uppercase;
        }
        .bsb-sub-hi {
          font-size: 11.5px;
          font-weight: 700;
          color: var(--bsb-ink, #9d174d);
          margin-top: 1px;
        }
        .bsb-banner-mid {
          text-align: center;
          flex-shrink: 0;
        }
        .bsb-copy-pill {
          display: inline-block;
          border: 1.5px solid var(--bsb-border, #be185d);
          background: #ffffff;
          color: var(--bsb-ink-dark, #701a3e);
          font-size: 11px;
          font-weight: 800;
          padding: 3px 10px;
          border-radius: 4px;
        }
        .bsb-pages-note {
          font-size: 9.5px;
          font-weight: 700;
          color: var(--bsb-muted, #6b2140);
          margin-top: 2px;
        }
        .bsb-banner-right {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          flex-shrink: 0;
        }

        /* 3-PART GRID (REAL BSEB HORIZONTAL LAYOUT) */
        .bsb-3part {
          flex: 1;
          display: grid;
          grid-template-columns: 1.02fr 1.02fr 1.06fr;
          min-height: 0;
        }
        .bsb-col {
          padding: 7px 8px;
          display: flex;
          flex-direction: column;
          gap: 6px;
          min-width: 0;
          position: relative;
        }
        .bsb-col.has-perf {
          border-right: 1.8px dashed var(--bsb-border, #be185d);
        }
        .bsb-perf-tag {
          position: absolute;
          right: -7px;
          top: 50%;
          transform: translateY(-50%) rotate(90deg);
          background: #ffffff;
          color: var(--bsb-ink, #9d174d);
          font-size: 8px;
          font-weight: 800;
          padding: 0 4px;
          letter-spacing: 0.6px;
          white-space: nowrap;
        }
        .bsb-part-head {
          background: var(--bsb-ink, #9d174d);
          color: #ffffff;
          font-size: 10px;
          font-weight: 800;
          padding: 4px 7px;
          border-radius: 3px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
        }
        .bsb-field-box {
          border: 1px solid var(--bsb-border, #be185d);
          border-radius: 3px;
          padding: 4.5px 6px;
          background: #ffffff;
        }
        .bsb-flbl {
          font-size: 9px;
          font-weight: 700;
          color: var(--bsb-ink-dark, #701a3e);
          margin-bottom: 3px;
          display: flex;
          justify-content: space-between;
          gap: 4px;
        }
        .bsb-fval {
          font-size: 11px;
          font-weight: 800;
          color: #0f172a;
          min-height: 15px;
        }
        .bsb-dboxes {
          display: inline-flex;
          gap: 2.5px;
          flex-wrap: nowrap;
        }
        .bsb-dbox {
          width: 17px;
          height: 19px;
          border: 1.2px solid var(--bsb-border, #be185d);
          border-radius: 2px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px;
          font-weight: 800;
          color: #0f172a;
          background: #ffffff;
        }
        .bsb-chk-row {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
          font-size: 9.5px;
          font-weight: 700;
          color: #0f172a;
        }
        .bsb-chk {
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .bsb-chk-sq {
          width: 12px;
          height: 12px;
          border: 1.3px solid var(--bsb-border, #be185d);
          border-radius: 2px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 9px;
          font-weight: 900;
          color: #0f172a;
        }

        /* SET CODE BUBBLES (A to J) */
        .bsb-set-wrap {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
        }
        .bsb-set-grid {
          display: grid;
          grid-template-columns: repeat(5, 1fr);
          gap: 4px 5px;
          flex: 1;
        }
        .bsb-bub-cell {
          display: flex;
          align-items: center;
          gap: 3px;
          font-size: 9px;
          font-weight: 800;
          color: var(--bsb-ink-dark, #701a3e);
        }
        .bsb-bub {
          width: 15px;
          height: 15px;
          border-radius: 50%;
          border: 1.3px solid var(--bsb-border, #be185d);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-family: 'JetBrains Mono', monospace;
          font-size: 8.5px;
          font-weight: 800;
          color: var(--bsb-ink, #9d174d);
          background: #ffffff;
        }
        .bsb-bub.filled {
          background: #0f172a;
          border-color: #0f172a;
          color: #ffffff;
        }
        .bsb-set-bigbox {
          width: 34px;
          height: 34px;
          border: 1.8px solid var(--bsb-border, #be185d);
          border-radius: 3px;
          background: var(--bsb-soft-bg, #fdf2f8);
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: 'JetBrains Mono', monospace;
          font-size: 18px;
          font-weight: 900;
          color: #0f172a;
          flex-shrink: 0;
        }

        /* EXAMINER MARKS TABLE + COMPACT OMR MARKS BUBBLES */
        .bsb-marks-tbl {
          width: 100%;
          border-collapse: collapse;
          font-size: 8.8px;
          font-variant-numeric: tabular-nums;
        }
        .bsb-marks-tbl th, .bsb-marks-tbl td {
          border: 1px solid var(--bsb-border, #be185d);
          padding: 2.2px 4px;
          text-align: center;
        }
        .bsb-marks-tbl th {
          background: var(--bsb-head-bg, #fce7f3);
          color: var(--bsb-ink-dark, #701a3e);
          font-weight: 800;
          font-size: 8.2px;
        }
        .bsb-marks-tbl td.qnum {
          font-weight: 700;
          background: var(--bsb-soft-bg, #fdf2f8);
          color: var(--bsb-ink-dark, #701a3e);
          width: 16%;
        }
        .bsb-omr-mini {
          border: 1px solid var(--bsb-border, #be185d);
          border-radius: 3px;
          padding: 4px 5px;
          background: var(--bsb-soft-bg, #fdf2f8);
        }
        .bsb-omr-row {
          display: flex;
          align-items: center;
          gap: 3px;
          margin-top: 3px;
        }
        .bsb-omr-rlbl {
          width: 36px;
          font-size: 8px;
          font-weight: 800;
          color: var(--bsb-ink-dark, #701a3e);
          flex-shrink: 0;
        }
        .bsb-mbub {
          width: 13px;
          height: 13px;
          border-radius: 50%;
          border: 1px solid var(--bsb-border, #be185d);
          background: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-family: 'JetBrains Mono', monospace;
          font-size: 7.5px;
          font-weight: 700;
          color: var(--bsb-ink, #9d174d);
        }

        /* STUDENT PRE-PRINTED FOIL (PART 3) */
        .bsb-stu-top {
          display: flex;
          gap: 7px;
          align-items: stretch;
        }
        .bsb-photo-frame {
          width: 66px;
          height: 78px;
          border: 1.5px solid var(--bsb-border, #be185d);
          border-radius: 3px;
          background: var(--bsb-soft-bg, #fdf2f8);
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          flex-shrink: 0;
          font-size: 8px;
          font-weight: 700;
          color: var(--bsb-muted, #6b2140);
          text-align: center;
        }
        .bsb-photo-frame img { width: 100%; height: 100%; object-fit: cover; }
        .bsb-stu-tbl {
          width: 100%;
          border-collapse: collapse;
          font-size: 9.4px;
        }
        .bsb-stu-tbl td {
          border: 1px solid var(--bsb-border, #be185d);
          padding: 3.5px 5px;
          vertical-align: middle;
        }
        .bsb-stu-tbl td.k {
          width: 38%;
          background: var(--bsb-soft-bg, #fdf2f8);
          color: var(--bsb-ink-dark, #701a3e);
          font-weight: 700;
          font-size: 8.6px;
        }
        .bsb-stu-tbl td.v {
          font-weight: 800;
          color: #0f172a;
          font-variant-numeric: tabular-nums;
        }
        .bsb-sign-row {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 6px;
          margin-top: auto;
        }
        .bsb-sign-box {
          border: 1px solid var(--bsb-border, #be185d);
          border-radius: 3px;
          padding: 3px 5px;
          min-height: 36px;
          display: flex;
          flex-direction: column;
          justify-content: flex-end;
          text-align: center;
          font-size: 8px;
          font-weight: 700;
          color: var(--bsb-ink-dark, #701a3e);
          background: #ffffff;
        }
        .bsb-inst-box {
          border: 1px solid var(--bsb-border, #be185d);
          border-radius: 3px;
          padding: 4px 6px;
          background: var(--bsb-soft-bg, #fdf2f8);
          font-size: 8px;
          color: var(--bsb-ink-dark, #701a3e);
          line-height: 1.35;
        }
        .bsb-inst-box b { color: var(--bsb-ink-dark, #701a3e); }

        /* PORTRAIT CLASSIC LAYOUT OVERRIDES */
        .bsb-port-body {
          flex: 1;
          padding: 9px 10px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .bsb-port-grid2 {
          display: grid;
          grid-template-columns: 1.12fr 0.88fr;
          gap: 9px;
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
        .bsb-ruled-sheet.is-land { width: 289mm; height: 201mm; padding: 5mm; }
        .bsb-ruled-sheet.is-port { width: 202mm; height: 288mm; padding: 6mm; }
        .bsb-ruled-frame {
          flex: 1;
          border: 1.5px solid var(--bsb-border, #be185d);
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }
        .bsb-ruled-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 4px 10px;
          border-bottom: 1.5px solid var(--bsb-border, #be185d);
          background: var(--bsb-soft-bg, #fdf2f8);
          font-size: 9.5px;
          font-weight: 700;
          color: var(--bsb-ink-dark, #701a3e);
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
    const sets = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
    const fillLetter = !isBlank && autoFill ? String(assignedSet || "").toUpperCase() : "";
    return `
      <div class="bsb-set-wrap">
        <div class="bsb-set-grid">
          ${sets.map(l => {
            const on = fillLetter === l;
            return `<div class="bsb-bub-cell"><span class="bsb-bub ${on ? "filled" : ""}">${l}</span></div>`;
          }).join("")}
        </div>
        <div style="text-align:center;">
          <div style="font-size:7.5px;font-weight:800;color:var(--bsb-ink-dark);margin-bottom:2px;">SET CODE</div>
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
            <th>प्र.सं.<br/>Q.No.</th>
            <th>प्राप्तांक<br/>Marks</th>
            <th>प्र.सं.<br/>Q.No.</th>
            <th>प्राप्तांक<br/>Marks</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
          <tr>
            <td colspan="2" style="text-align:left;font-weight:800;background:var(--bsb-head-bg);color:var(--bsb-ink-dark);">कुल प्राप्तांक (Total)</td>
            <td colspan="2" style="font-weight:800;font-size:10px;text-align:right;padding-right:6px;">/ ${Number(maxMarks || 50)}</td>
          </tr>
        </tbody>
      </table>
    `;
  },

  _buildOmrMarksGridHtml() {
    const digits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    return `
      <div class="bsb-omr-mini">
        <div style="font-size:8px;font-weight:800;color:var(--bsb-ink-dark);display:flex;justify-content:space-between;">
          <span>OMR प्राप्तांक गोलक (Head Examiner Only)</span>
          <span>अंक भरें: [ &nbsp; ][ &nbsp; ]</span>
        </div>
        <div class="bsb-omr-row">
          <span class="bsb-omr-rlbl">दहाई (10s)</span>
          ${digits.map(d => `<span class="bsb-mbub">${d}</span>`).join("")}
        </div>
        <div class="bsb-omr-row">
          <span class="bsb-omr-rlbl">इकाई (1s)</span>
          ${digits.map(d => `<span class="bsb-mbub">${d}</span>`).join("")}
        </div>
      </div>
    `;
  },

  buildCoverSheetHtml({ exam = {}, student = null, tenant = {}, config = null, isBlank = false, isLast = true }) {
    const cfg = config || this.getDefaultConfig(exam, tenant);
    const theme = this.getTheme(cfg.theme);
    const isLand = cfg.layout !== "portrait_classic";
    const copySerial = this.buildCopySerial(exam, student, isBlank);
    const instName = tenant.name || "COACHING INSTITUTE";
    const instLogo = tenant.logoUrl || tenant.logo || "";
    const dateDigits = this._formatDateDigits(exam.date);
    const isFirstSitting = String(cfg.sitting || "").toLowerCase().includes("1st") || String(cfg.sitting || "").includes("प्रथम");
    const isHindiMed = String(cfg.medium || "").toLowerCase().includes("hindi") || String(cfg.medium || "").includes("हिन्दी");
    const stuSet = !isBlank && student ? (student._autoSet || "A") : "";
    const stuRoom = !isBlank && student ? (student._seatLabel || "") : "";
    const stuRegNo = !isBlank && student ? (student.regNo || `${cfg.rollCode}-${String(student.admNo || "001")}-${String(exam.date || "2026").slice(0, 4)}`) : "";
    const qrPayload = `BSEB|${tenant.id || "COACH"}|${exam.id || "EX"}|${student ? student.admNo : "BLANK"}|${copySerial}`;

    const themeVars = `--bsb-ink:${theme.ink};--bsb-ink-dark:${theme.inkDark};--bsb-soft-bg:${theme.softBg};--bsb-head-bg:${theme.headerBg};--bsb-border:${theme.border};--bsb-muted:${theme.muted};--bsb-margin:${theme.marginLine};`;
    const breakCss = `page-break-after:${isLast && !cfg.includeRuledPages ? "auto" : "always"};break-after:${isLast && !cfg.includeRuledPages ? "auto" : "page"};`;

    const topBanner = `
      <div class="bsb-top-banner">
        <div class="bsb-brand-left">
          <div class="bsb-logo-box">
            ${instLogo ? `<img src="${this.esc(instLogo)}" alt="Logo" />` : this.esc((instName || "B")[0].toUpperCase())}
          </div>
          <div style="min-width:0;">
            <div class="bsb-inst-name">${this.esc(instName)}</div>
            <div class="bsb-sub-hi">${this.esc(cfg.examTitleHindi)} (${this.esc(cfg.examTitleEng)})</div>
            <div style="font-size:9px;font-weight:700;color:var(--bsb-muted);margin-top:1px;">
              ${this.esc(exam.name || "Board Pattern Examination")} · ${this.esc(exam.batch || "")} · Subject: ${this.esc(exam.subject || "")}
            </div>
          </div>
        </div>
        <div class="bsb-banner-mid">
          <div class="bsb-copy-pill">उत्तरपुस्तिका / ANSWER BOOKLET</div>
          <div class="bsb-pages-note">${Number(cfg.pagesCount || 24)} पृष्ठ (Pages) · Max Marks: ${Number(cfg.maxMarks || 50)}</div>
        </div>
        <div class="bsb-banner-right">
          ${this.buildBarcodeSvg(copySerial, { width: isLand ? 168 : 144, height: 24, color: theme.inkDark })}
        </div>
      </div>
    `;

    let coverHtml = "";
    if (isLand) {
      coverHtml = `
        <div class="yn-pdf-sheet bsb-sheet is-land" style="${themeVars}${breakCss}">
          <div class="bsb-outer-frame">
            ${topBanner}
            <div class="bsb-3part">
              <!-- ===== PART 1: LEFT SECTION (CANDIDATE FILL) ===== -->
              <div class="bsb-col has-perf">
                <span class="bsb-perf-tag">✂ FOLD / TEAR</span>
                <div class="bsb-part-head">
                  <span>भाग-1 : परीक्षार्थी द्वारा भरा जाए</span>
                  <span>PART-1</span>
                </div>

                <div class="bsb-field-box">
                  <div class="bsb-flbl"><span>1. विषय (Subject)</span><span>विषय कोड (Code)</span></div>
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                    <div class="bsb-fval">${isBlank ? "________________________" : this.esc(exam.subject || "")}</div>
                    ${this._digitBoxes(isBlank ? "" : cfg.subjectCode, 3, theme.border)}
                  </div>
                </div>

                <div class="bsb-field-box">
                  <div class="bsb-flbl"><span>2. परीक्षा की तिथि (Date of Exam)</span><span>DD-MM-YYYY</span></div>
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                    ${this._digitBoxes(isBlank ? "" : dateDigits, 8, theme.border)}
                  </div>
                </div>

                <div class="bsb-field-box">
                  <div class="bsb-flbl"><span>3. पाली (Sitting) एवं उत्तर देने का माध्यम (Medium)</span></div>
                  <div class="bsb-chk-row" style="margin-bottom:3px;">
                    <span class="bsb-chk"><span class="bsb-chk-sq">${!isBlank && isFirstSitting ? "✓" : ""}</span> प्रथम पाली (1st)</span>
                    <span class="bsb-chk"><span class="bsb-chk-sq">${!isBlank && !isFirstSitting ? "✓" : ""}</span> द्वितीय पाली (2nd)</span>
                  </div>
                  <div class="bsb-chk-row">
                    <span class="bsb-chk"><span class="bsb-chk-sq">${!isBlank && isHindiMed ? "✓" : ""}</span> हिन्दी (Hindi)</span>
                    <span class="bsb-chk"><span class="bsb-chk-sq">${!isBlank && !isHindiMed ? "✓" : ""}</span> अंग्रेजी (English)</span>
                  </div>
                </div>

                <div class="bsb-field-box">
                  <div class="bsb-flbl"><span>4. प्रश्न-पत्र सेट कोड (Question Paper Set Code A–J)</span><span>गोलक काला करें</span></div>
                  ${this._buildSetBubblesHtml(stuSet, cfg.autoFillSetBubble, isBlank)}
                </div>

                <div class="bsb-field-box">
                  <div class="bsb-flbl"><span>5. प्रश्न-पत्र पुस्तिका क्रमांक (Question Booklet Sr. No.)</span></div>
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
                  <div class="bsb-sign-box">केन्द्राधीक्षक का मुहर एवं हस्ताक्षर<br/>Centre Supdt. Seal &amp; Sign</div>
                </div>
              </div>

              <!-- ===== PART 2: MIDDLE SECTION (EXAMINER MARKS FLAP) ===== -->
              <div class="bsb-col has-perf">
                <span class="bsb-perf-tag">✂ LITHO / BARCODE</span>
                <div class="bsb-part-head">
                  <span>भाग-2 : केवल परीक्षक के उपयोग हेतु</span>
                  <span>FOR EXAMINER</span>
                </div>

                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;border:1px solid var(--bsb-border);border-radius:3px;padding:3px 6px;background:var(--bsb-soft-bg);">
                  <div>
                    <div style="font-size:8px;font-weight:800;color:var(--bsb-ink-dark);">लिथो / कॉपी कोड (LITHO CODE)</div>
                    <div style="font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:900;color:#0f172a;">${this.esc(copySerial)}</div>
                  </div>
                  <div style="text-align:right;font-size:8.5px;font-weight:700;color:var(--bsb-muted);">
                    विषय कोड: <b>${this.esc(cfg.subjectCode)}</b><br/>पूर्णांक: <b>${Number(cfg.maxMarks || 50)}</b>
                  </div>
                </div>

                ${this._buildExaminerMarksTableHtml(cfg.maxMarks)}

                <div class="bsb-field-box" style="padding:4px 6px;">
                  <div class="bsb-flbl"><span>कुल प्राप्तांक शब्दों में (Total Marks in Words)</span></div>
                  <div style="border-bottom:1px dotted var(--bsb-border);height:14px;"></div>
                </div>

                ${this._buildOmrMarksGridHtml()}

                <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;margin-top:auto;">
                  <div class="bsb-sign-box" style="min-height:34px;">परीक्षक<br/>Examiner</div>
                  <div class="bsb-sign-box" style="min-height:34px;">प्रधान परीक्षक<br/>Head Examiner</div>
                  <div class="bsb-sign-box" style="min-height:34px;">अंक-संधारक<br/>Scrutinizer</div>
                </div>
              </div>

              <!-- ===== PART 3: RIGHT SECTION (PRE-PRINTED STUDENT FOIL) ===== -->
              <div class="bsb-col">
                <div class="bsb-part-head">
                  <span>भाग-3 : परीक्षार्थी का विवरण</span>
                  <span>STUDENT FOIL</span>
                </div>

                <div class="bsb-stu-top">
                  <div style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:space-between;border:1px solid var(--bsb-border);border-radius:3px;padding:5px 6px;background:var(--bsb-soft-bg);">
                    <div style="font-size:8.2px;font-weight:800;color:var(--bsb-ink-dark);">उत्तरपुस्तिका क्रमांक (Booklet Sr. No.)</div>
                    <div style="font-family:'JetBrains Mono',monospace;font-size:13px;font-weight:900;color:#0f172a;">${this.esc(copySerial)}</div>
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;margin-top:3px;">
                      <div>
                        <div style="font-size:8px;font-weight:700;color:var(--bsb-muted);">Roll Code: <b style="color:#0f172a;">${this.esc(cfg.rollCode)}</b></div>
                        <div style="font-size:8px;font-weight:700;color:var(--bsb-muted);">Exam Date: <b style="color:#0f172a;">${this.esc(this._formatDMY(exam.date))}</b></div>
                      </div>
                      ${this.buildMiniQrSvg(qrPayload, 44, theme.inkDark)}
                    </div>
                  </div>
                  <div class="bsb-photo-frame">
                    ${!isBlank && student && student.photoUrl
                      ? `<img src="${this.esc(student.photoUrl)}" alt="Photo" />`
                      : `<span>परीक्षार्थी फोटो<br/>Student<br/>Photo</span>`}
                  </div>
                </div>

                <table class="bsb-stu-tbl">
                  <tbody>
                    <tr><td class="k">परीक्षार्थी का नाम<br/>Student Name</td><td class="v">${isBlank || !student ? "" : this.esc(student.name)}</td></tr>
                    <tr><td class="k">पिता का नाम<br/>Father's Name</td><td class="v">${isBlank || !student ? "" : this.esc(student.fatherName || student.parentName || "")}</td></tr>
                    <tr><td class="k">रोल कोड / रोल नं.<br/>Roll Code / Roll No.</td><td class="v">${isBlank || !student ? `${this.esc(cfg.rollCode)} / ` : `${this.esc(cfg.rollCode)} / ${this.esc(student.admNo || "")}`}</td></tr>
                    <tr><td class="k">पंजीयन संख्या<br/>Reg. Number</td><td class="v">${isBlank || !student ? "" : this.esc(stuRegNo)}</td></tr>
                    <tr><td class="k">कक्षा / बैच<br/>Class / Batch</td><td class="v">${this.esc(exam.batch || (student && student.batch) || "")}</td></tr>
                    <tr><td class="k">कक्ष / सीट<br/>Room &amp; Seat</td><td class="v">${isBlank ? "" : this.esc(stuRoom || "Assigned at Hall")}</td></tr>
                    <tr><td class="k">विषय एवं कोड<br/>Subject &amp; Code</td><td class="v">${this.esc(exam.subject || "")} (${this.esc(cfg.subjectCode)})</td></tr>
                  </tbody>
                </table>

                <div class="bsb-sign-box" style="min-height:36px;">
                  परीक्षार्थी का पूर्ण हस्ताक्षर (केवल हिन्दी या अंग्रेजी में)<br/>Full Signature of Candidate
                </div>

                <div class="bsb-inst-box">
                  <b>महत्वपूर्ण निर्देश (Instructions):</b><br/>
                  1. केवल नीले या काले बॉल पेन का ही प्रयोग करें। पेंसिल/जेल पेन वर्जित है।<br/>
                  2. उत्तरपुस्तिका का कोई भी पन्ना न फाड़ें और न ही उस पर नाम/मोबाइल नंबर लिखें।<br/>
                  3. भाग-1 में प्रश्न-पत्र का सही <b>Set Code (A–J)</b> भरकर गोलक काला करें।
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    } else {
      // STANDARD A4 PORTRAIT COACHING BOOKLET COVER (210mm × 297mm)
      coverHtml = `
        <div class="yn-pdf-sheet bsb-sheet is-port" style="${themeVars}${breakCss}">
          <div class="bsb-outer-frame">
            ${topBanner}
            <div class="bsb-port-body">
              <div class="bsb-part-head">
                <span>परीक्षार्थी का विवरण (CANDIDATE PARTICULARS — BSEB PATTERN)</span>
                <span>Sr: ${this.esc(copySerial)}</span>
              </div>

              <div class="bsb-stu-top">
                <table class="bsb-stu-tbl" style="flex:1;">
                  <tbody>
                    <tr><td class="k">परीक्षार्थी का नाम (Student Name)</td><td class="v">${isBlank || !student ? "" : this.esc(student.name)}</td></tr>
                    <tr><td class="k">पिता का नाम (Father's Name)</td><td class="v">${isBlank || !student ? "" : this.esc(student.fatherName || student.parentName || "")}</td></tr>
                    <tr><td class="k">रोल कोड / रोल नं. (Roll Code / No.)</td><td class="v">${isBlank || !student ? `${this.esc(cfg.rollCode)} / ` : `${this.esc(cfg.rollCode)} / ${this.esc(student.admNo || "")}`}</td></tr>
                    <tr><td class="k">पंजीयन संख्या (Reg. No.)</td><td class="v">${isBlank || !student ? "" : this.esc(stuRegNo)}</td></tr>
                    <tr><td class="k">कक्षा / बैच एवं कक्ष (Batch &amp; Room)</td><td class="v">${this.esc(exam.batch || "")}${stuRoom ? ` · ${this.esc(stuRoom)}` : ""}</td></tr>
                  </tbody>
                </table>
                <div style="display:flex;flex-direction:column;align-items:center;gap:6px;">
                  <div class="bsb-photo-frame" style="width:74px;height:86px;">
                    ${!isBlank && student && student.photoUrl
                      ? `<img src="${this.esc(student.photoUrl)}" alt="Photo" />`
                      : `<span>परीक्षार्थी फोटो<br/>Student Photo</span>`}
                  </div>
                  ${this.buildMiniQrSvg(qrPayload, 52, theme.inkDark)}
                </div>
              </div>

              <div class="bsb-port-grid2">
                <div style="display:flex;flex-direction:column;gap:7px;">
                  <div class="bsb-part-head"><span>भाग-1 : परीक्षार्थी द्वारा भरा जाए</span><span>CANDIDATE</span></div>
                  <div class="bsb-field-box">
                    <div class="bsb-flbl"><span>विषय (Subject)</span><span>कोड (Code)</span></div>
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                      <div class="bsb-fval">${isBlank ? "________________" : this.esc(exam.subject || "")}</div>
                      ${this._digitBoxes(isBlank ? "" : cfg.subjectCode, 3, theme.border)}
                    </div>
                  </div>
                  <div class="bsb-field-box">
                    <div class="bsb-flbl"><span>परीक्षा तिथि (Date)</span><span>DD-MM-YYYY</span></div>
                    ${this._digitBoxes(isBlank ? "" : dateDigits, 8, theme.border)}
                  </div>
                  <div class="bsb-field-box">
                    <div class="bsb-flbl"><span>पाली (Sitting) एवं माध्यम (Medium)</span></div>
                    <div class="bsb-chk-row" style="margin-bottom:4px;">
                      <span class="bsb-chk"><span class="bsb-chk-sq">${!isBlank && isFirstSitting ? "✓" : ""}</span> 1st Sitting</span>
                      <span class="bsb-chk"><span class="bsb-chk-sq">${!isBlank && !isFirstSitting ? "✓" : ""}</span> 2nd Sitting</span>
                    </div>
                    <div class="bsb-chk-row">
                      <span class="bsb-chk"><span class="bsb-chk-sq">${!isBlank && isHindiMed ? "✓" : ""}</span> हिन्दी (Hindi)</span>
                      <span class="bsb-chk"><span class="bsb-chk-sq">${!isBlank && !isHindiMed ? "✓" : ""}</span> अंग्रेजी (English)</span>
                    </div>
                  </div>
                  <div class="bsb-field-box">
                    <div class="bsb-flbl"><span>प्रश्न-पत्र सेट कोड (Set Code A–J)</span></div>
                    ${this._buildSetBubblesHtml(stuSet, cfg.autoFillSetBubble, isBlank)}
                  </div>
                  <div class="bsb-field-box">
                    <div class="bsb-flbl"><span>प्रश्न-पत्र क्रमांक (Question Booklet No.)</span></div>
                    ${this._digitBoxes("", 10, theme.border)}
                  </div>
                </div>

                <div style="display:flex;flex-direction:column;gap:7px;">
                  <div class="bsb-part-head"><span>भाग-2 : परीक्षक अंक तालिका</span><span>EXAMINER</span></div>
                  ${this._buildExaminerMarksTableHtml(cfg.maxMarks)}
                  <div class="bsb-field-box">
                    <div class="bsb-flbl"><span>कुल प्राप्तांक शब्दों में (Marks in Words)</span></div>
                    <div style="border-bottom:1px dotted var(--bsb-border);height:16px;"></div>
                  </div>
                  ${this._buildOmrMarksGridHtml()}
                </div>
              </div>

              <div class="bsb-inst-box" style="font-size:9px;">
                <b>महत्वपूर्ण निर्देश (Instructions for Candidates):</b>
                1. उत्तर लिखने के लिए केवल नीले या काले बॉल पेन का प्रयोग करें।
                2. किसी भी पृष्ठ पर अपना नाम, मोबाइल नंबर या पहचान चिह्न न लिखें।
                3. प्रश्न-पत्र का सही Set Code (A–J) भरकर गोलक को पूरी तरह काला करें।
              </div>

              <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:auto;">
                <div class="bsb-sign-box" style="min-height:46px;">परीक्षार्थी का हस्ताक्षर<br/>Candidate Sign</div>
                <div class="bsb-sign-box" style="min-height:46px;">वीक्षक का हस्ताक्षर<br/>Invigilator Sign</div>
                <div class="bsb-sign-box" style="min-height:46px;">परीक्षक का हस्ताक्षर<br/>Examiner Sign</div>
                <div class="bsb-sign-box" style="min-height:46px;">केन्द्राधीक्षक मुहर<br/>Centre Supdt.</div>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (cfg.includeRuledPages) {
      const rCount = Math.max(1, Math.min(4, Number(cfg.ruledPagesCount || 2)));
      for (let p = 1; p <= rCount; p++) {
        const lastRuled = isLast && p === rCount;
        coverHtml += this.buildRuledPageHtml({
          pageNum: p + 1,
          copySerial,
          exam,
          tenant,
          cfg,
          themeVars,
          isLast: lastRuled
        });
      }
    }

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
