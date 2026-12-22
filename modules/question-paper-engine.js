/* =========================================================================
   SHARED QUESTION PAPER PRINT ENGINE (modules/question-paper-engine.js)
   Print-Grade A4 Question Paper Templates + Pro Academic Formatters
   Templates:
   1. bseb_booklet  — Authentic Bihar Board (BSEB) Booklet (Cover + 2-Col + Rough)
   2. mixed_board   — Mixed Board Paper (Sec-A Objective + Sec-B Subjective)
   3. eco_2up       — Paper-Saver Eco 2-Up Half-Page (A4 Landscape + Cut Line)
   4. eco_3col      — Paper-Saver Eco Ultra-Compact 3-Column (A4 Portrait)
   5. classic_2col  — Classic Official 2-Column A4 Paper
   Pro Upgrades:
   - Smart Auto-Options Layout (4-col / 2-col / 1-col auto-fit)
   - Safe Math Formula Formatter (Fractions, Superscripts, Subscripts, Symbols)
   - Embedded Diagram Figures with Graceful Print Fallbacks
   - 10-Digit Booklet Serial Generator synced with OMR Field #9
   ========================================================================= */
;(function (root) {
const YouNexPaperEngine = {
  TEMPLATES: [
    { id: "bseb_booklet", label: "BSEB Booklet", fullLabel: "Authentic Bihar Board (BSEB) Booklet", desc: "Front Cover + 10-Digit Serial + 2-Col + Rough Page" },
    { id: "mixed_board", label: "Mixed Board", fullLabel: "Mixed Board Exam (Sec-A Objective + Sec-B Subjective)", desc: "2-Col MCQs + Short/Long Subjective with OR & Marks" },
    { id: "eco_2up", label: "Eco 2-Up Cut", fullLabel: "Paper-Saver Eco 2-Up Half-Page (Scissor Cut-Line)", desc: "2 Copies Side-by-Side on A4 Landscape (50% Paper Saved)" },
    { id: "eco_3col", label: "Eco 3-Col", fullLabel: "Paper-Saver Eco Ultra-Compact 3-Column", desc: "High-Density 3-Column A4 Portrait Weekly Test" },
    { id: "classic_2col", label: "Classic 2-Col", fullLabel: "Classic Official 2-Column A4", desc: "Standard Coaching 2-Column MCQ Sheet" }
  ],

  MATH_SYMBOLS: [
    { label: "x²", insert: "^{2}", title: "Square / Superscript" },
    { label: "xⁿ", insert: "^{n}", title: "Power / Superscript" },
    { label: "H₂O", insert: "_{2}", title: "Subscript" },
    { label: "a/b", insert: "\\frac{a}{b}", title: "Vertical Fraction" },
    { label: "√", insert: "√", title: "Square Root" },
    { label: "π", insert: "π", title: "Pi" },
    { label: "θ", insert: "θ", title: "Theta" },
    { label: "α", insert: "α", title: "Alpha" },
    { label: "β", insert: "β", title: "Beta" },
    { label: "Δ", insert: "Δ", title: "Delta" },
    { label: "±", insert: "±", title: "Plus-Minus" },
    { label: "×", insert: "×", title: "Multiply" },
    { label: "÷", insert: "÷", title: "Divide" },
    { label: "≤", insert: "≤", title: "Less or Equal" },
    { label: "≥", insert: "≥", title: "Greater or Equal" },
    { label: "≠", insert: "≠", title: "Not Equal" },
    { label: "°", insert: "°", title: "Degree" },
    { label: "→", insert: "→", title: "Reaction Arrow" },
    { label: "∞", insert: "∞", title: "Infinity" },
    { label: "∑", insert: "∑", title: "Summation" },
    { label: "∫", insert: "∫", title: "Integral" }
  ],

  escHtml(raw) {
    return String(raw ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  },

  /* Safe Math & Scientific Notation Formatter (XSS-Safe: Escapes First, Then Formats Tokens) */
  formatMathHtml(raw) {
    let s = this.escHtml(raw);
    if (!s) return "";

    // 1. \frac{num}{den} -> stacked print-crisp vertical fraction
    s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, (_, num, den) => {
      return `<span class="yn-frac"><span class="yn-fnum">${num}</span><span class="yn-fden">${den}</span></span>`;
    });

    // 2. \sqrt{expr} -> √ with overline
    s = s.replace(/\\sqrt\{([^{}]+)\}/g, (_, expr) => {
      return `<span class="yn-sqrt">√<span class="yn-rad">${expr}</span></span>`;
    });

    // 3. Explicit braced superscripts & subscripts: ^{2x+1}, _{10}
    s = s.replace(/\^\{([^{}]+)\}/g, "<sup>$1</sup>");
    s = s.replace(/_\{([^{}]+)\}/g, "<sub>$1</sub>");

    // 4. Shorthand single-token powers & subscripts: x^2, 10^-3, cm^3, H_2O, H_2SO_4, a_n
    s = s.replace(/([A-Za-z0-9)\]])\^([+-]?\d+|[A-Za-z])/g, "$1<sup>$2</sup>");
    s = s.replace(/([A-Za-z0-9)\]])_(\d+|[A-Za-z])/g, "$1<sub>$2</sub>");

    // 5. Preserve intentional line breaks cleanly
    s = s.replace(/\r?\n/g, "<br/>");
    return s;
  },

  stripMathTokens(raw) {
    return String(raw ?? "")
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1/$2")
      .replace(/\\sqrt\{([^{}]+)\}/g, "√$1")
      .replace(/[\^_]\{([^{}]+)\}/g, "$1")
      .replace(/[\^_]([+-]?\d+|[A-Za-z])/g, "$1")
      .trim();
  },

  /* Visual character width ignoring zero-width combining marks (Devanagari matras, halant, bindu) */
  visualTextLen(raw) {
    const s = this.stripMathTokens(raw || "");
    if (!s) return 0;
    return s.replace(/[\u0900-\u0903\u093A-\u094F\u0951-\u0957\u0962-\u0963\u0300-\u036F\u200C\u200D]/g, "").length;
  },

  /* Smart Auto-Options Column Detector (4-Col / 2-Col / 1-Col — Conservative 4-Col so names never break mid-word) */
  getOptionLayoutClass(q, smartEnabled = true, isCompact = false) {
    if (!smartEnabled) return "yn-opts-2";
    const rawVals = [q?.A ?? q?.a, q?.B ?? q?.b, q?.C ?? q?.c, q?.D ?? q?.d].map(v => this.stripMathTokens(v || ""));
    const visLens = rawVals.map(v => this.visualTextLen(v));
    const maxLen = Math.max(...visLens, 0);
    const hasNewline = rawVals.some(v => v.includes("\n"));
    if (hasNewline) return "yn-opts-1";
    // Tight 4-col threshold prevents 2-line wrapping on multi-word names like "जयप्रकाश नारायण" or "अपादान तत्पुरुष"
    const fourColCap = isCompact ? 5 : 7;
    const twoColCap = isCompact ? 17 : 26;
    if (maxLen > 0 && maxLen <= fourColCap) return "yn-opts-4";
    if (maxLen <= twoColCap) return "yn-opts-2";
    return "yn-opts-1";
  },

  isSafeImageUrl(url) {
    const u = String(url || "").trim();
    if (!u) return false;
    return /^(https?:\/\/|data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,|\/)/i.test(u);
  },

  renderDiagramHtml(url, compact = false) {
    if (!this.isSafeImageUrl(url)) return "";
    const maxH = compact ? "68px" : "105px";
    return `
      <div class="yn-q-fig">
        <img src="${this.escHtml(url)}" alt="Question Diagram" referrerpolicy="no-referrer" style="max-height:${maxH};" onerror="this.parentNode.style.display='none'" />
      </div>
    `;
  },

  /* Deterministic 10-Digit Bihar Board Booklet Serial (Matches OMR Field #9) */
  getBookletSerial(exam, setName, stuMeta = null, cfg = {}) {
    const prefix = String(cfg.bookletSeriesPrefix || "").replace(/\D/g, "").slice(0, 4);
    const yr = String((exam?.date || "").slice(2, 4) || new Date().getFullYear().toString().slice(-2)).replace(/\D/g, "").padStart(2, "0");
    const rawSubCode = String(cfg.subjectCode || exam?.subjectCode || exam?.subject || "101");
    let subDigits = rawSubCode.replace(/\D/g, "").slice(0, 3);
    if (!subDigits) {
      let h = 0;
      for (let i = 0; i < rawSubCode.length; i++) h = (h * 31 + rawSubCode.charCodeAt(i)) % 899;
      subDigits = String(101 + h);
    }
    subDigits = subDigits.padStart(3, "0");
    const setIdx = Math.max(0, "ABCDEFGHIJ".indexOf(String(setName || "A").toUpperCase()));
    const stuDigits = stuMeta
      ? String(stuMeta._serialNum || stuMeta.admNo || "1").replace(/\D/g, "").slice(-4).padStart(4, "0")
      : String(1001 + setIdx * 100).padStart(4, "0");
    const base = prefix
      ? (prefix + String(setIdx) + stuDigits + "00000").slice(0, 10)
      : `${yr}${subDigits}${setIdx}${stuDigits}`.slice(0, 10);
    return base.padEnd(10, "0");
  },

  formatDateText(dateStr) {
    if (!dateStr) return "";
    if (window.EduSaaS && typeof window.EduSaaS.formatDMY === "function") {
      return window.EduSaaS.formatDMY(dateStr);
    }
    return String(dateStr);
  },

  /* Strip accidental leading numbers like "1. ", "Q.12 ", "15) ", "प्र. 4." so 1..N sequence never duplicates */
  cleanQuestionPrefix(raw) {
    return String(raw ?? "")
      .trim()
      .replace(/^(?:(?:Q|Ques|Question|Prashn|प्र\.?|प्रश्न)\s*\.?\s*#?\s*\d{1,3}\s*[\.\)\:\-–—]?\s+|\d{1,3}\s*[\.\)\:\-–—]\s+)/i, "")
      .trim();
  },

  /* Render a Single MCQ Block (Used across all templates; honors live anti-wrap optClsOverride) */
  renderMcqItem(q, qNo, smartCols = true, isCompact = false, optClsOverride = null) {
    const txt = this.cleanQuestionPrefix(q?.q || "");
    const qHtml = txt ? this.formatMathHtml(txt) : "....................................................................... ?";
    const optCls = optClsOverride || this.getOptionLayoutClass(q, smartCols, isCompact);
    const figHtml = this.renderDiagramHtml(q?.imageUrl, isCompact);

    const rawOpts = [
      { tag: "(A)", val: String(q?.A ?? q?.a ?? "").trim() },
      { tag: "(B)", val: String(q?.B ?? q?.b ?? "").trim() },
      { tag: "(C)", val: String(q?.C ?? q?.c ?? "").trim() },
      { tag: "(D)", val: String(q?.D ?? q?.d ?? "").trim() }
    ];
    // Never print fake literal "Option C" / "Option D" if blank (supports 2-option True/False cleanly!)
    const activeOpts = rawOpts.filter((o, idx) => idx < 2 || o.val.length > 0);
    const effectiveOptCls = activeOpts.length === 2 ? "yn-opts-2" : optCls;

    return `
      <div class="yn-qp-q ${isCompact ? "yn-qp-q-compact" : ""}">
        <div class="yn-qp-qline">
          <span class="yn-qp-qnum">${qNo}.</span>
          <span class="yn-qp-qtxt">${qHtml}</span>
        </div>
        ${figHtml}
        <div class="yn-qp-opts ${effectiveOptCls}">
          ${activeOpts.map(o => `<div><span class="yn-opt-tag">${o.tag}</span> ${this.formatMathHtml(o.val || "—")}</div>`).join("")}
        </div>
      </div>
    `;
  },

  /* =========================================================================
     LIVE BROWSER DOM HEIGHT & ANTI-WRAP OPTION PROBE (~95% EXACT PAGE FILL)
     Measures actual rendered pixels using loaded Devanagari & Latin fonts.
     Falls back seamlessly to calibrated mm estimator in non-DOM environments.
     ========================================================================= */
  measureMcqLayoutLive({
    templateId = "bseb_booklet",
    sheetClass = "yn-qp-sheet",
    bodyMode = "standard",
    header1Html = "",
    headerNextHtml = "",
    footerHtml = "",
    questionsList = [],
    numCols = 2,
    smartCols = true,
    isCompact = false
  }) {
    if (typeof document === "undefined" || !document.body || !questionsList.length) return null;
    const probe = document.createElement("div");
    probe.setAttribute("data-yn-measure-probe", "1");
    probe.style.cssText = "position:fixed;left:-26000px;top:0;visibility:hidden;pointer-events:none;z-index:-9999;background:#fff;";

    try {
      const isEco2 = bodyMode === "eco2";
      const isEco3 = bodyMode === "eco3";
      const colGridHtml = isEco2
        ? `<div class="yn-eco2-grid"><div class="yn-eco2-col" data-yn-mcol="1"></div><div class="yn-qp-divider"></div><div class="yn-eco2-col"></div></div>`
        : isEco3
          ? `<div class="yn-eco3-body"><div class="yn-eco3-col" data-yn-mcol="1"></div><div class="yn-qp-divider"></div><div class="yn-eco3-col"></div><div class="yn-qp-divider"></div><div class="yn-eco3-col"></div></div>`
          : `<div class="yn-qp-body"><div class="yn-qp-col" data-yn-mcol="1"></div><div class="yn-qp-divider"></div><div class="yn-qp-col"></div></div>`;

      const sheetShell = isEco2
        ? `<div class="yn-eco2-sheet"><div class="yn-eco2-half" data-yn-msheet="1"><div data-yn-mh1="1">${header1Html}</div><div data-yn-mhn="1">${headerNextHtml}</div>${colGridHtml}<div data-yn-mf="1">${footerHtml}</div></div><div class="yn-cut-line"><span>✂</span></div><div class="yn-eco2-half yn-eco2-empty"></div></div>`
        : `<div class="${sheetClass}" data-yn-msheet="1" style="height:auto;overflow:visible;"><div data-yn-mh1="1">${header1Html}</div><div data-yn-mhn="1">${headerNextHtml}</div>${colGridHtml}<div data-yn-mf="1">${footerHtml}</div></div>`;

      // Also include an empty reference sheet to measure exact min-height inner box cleanly
      const refShell = isEco2
        ? `<div class="yn-eco2-sheet"><div class="yn-eco2-half" data-yn-mref="1"></div><div class="yn-cut-line"><span>✂</span></div><div class="yn-eco2-half"></div></div>`
        : `<div class="${sheetClass}" data-yn-mref="1"></div>`;

      probe.innerHTML = `${this.getPaperStyles(templateId)}${refShell}${sheetShell}`;
      document.body.appendChild(probe);

      const refSheet = probe.querySelector("[data-yn-mref='1']");
      const h1Wrap = probe.querySelector("[data-yn-mh1='1']");
      const hnWrap = probe.querySelector("[data-yn-mhn='1']");
      const fWrap = probe.querySelector("[data-yn-mf='1']");
      const colEl = probe.querySelector("[data-yn-mcol='1']");
      if (!refSheet || !colEl) return null;

      const refCs = window.getComputedStyle(refSheet);
      const padV = (parseFloat(refCs.paddingTop) || 0) + (parseFloat(refCs.paddingBottom) || 0);
      const sheetInnerPx = refSheet.clientHeight - padV;
      if (!sheetInnerPx || sheetInnerPx < 200) return null;

      const h1Px = h1Wrap ? h1Wrap.getBoundingClientRect().height : 0;
      const hnPx = hnWrap ? hnWrap.getBoundingClientRect().height : 0;
      const footPx = fWrap ? fWrap.getBoundingClientRect().height : 0;

      // Target ~96.5% usable body height (leaves clean ~3.5-4mm cushion above footer, zero clipping!)
      const firstAvailPx = Math.max(140, Math.floor((sheetInnerPx - h1Px - footPx - 5) * 0.975));
      const nextAvailPx = Math.max(140, Math.floor((sheetInnerPx - hnPx - footPx - 5) * 0.975));

      // Render all items inside colEl at the exact printed column width
      // Candidates with <= 12 visual chars get a live 4-col test so short 1-line options stay compact,
      // while anything that actually wraps onto 2 lines is immediately upgraded to 2-col!
      colEl.innerHTML = questionsList.map((q, i) => {
        let initialCls = this.getOptionLayoutClass(q, smartCols, isCompact);
        if (smartCols && initialCls === "yn-opts-2") {
          const vals = [q?.A ?? q?.a, q?.B ?? q?.b, q?.C ?? q?.c, q?.D ?? q?.d].map(v => String(v ?? "").trim());
          const hasNl = vals.some(v => v.includes("\n"));
          const maxVis = Math.max(...vals.map(v => this.visualTextLen(v)), 0);
          if (!hasNl && maxVis > 0 && maxVis <= (isCompact ? 9 : 13)) {
            initialCls = "yn-opts-4";
          }
        }
        return this.renderMcqItem(q, i + 1, smartCols, isCompact, initialCls);
      }).join("");

      const cards = Array.from(colEl.children);
      const optClasses = new Array(questionsList.length);

      // Anti-Wrap Pass 1: Promote any 4-col question where ANY option wraps onto >1 line -> 2-col
      if (smartCols) {
        cards.forEach((card) => {
          const optsEl = card.querySelector(".yn-qp-opts");
          if (!optsEl || !optsEl.classList.contains("yn-opts-4")) return;
          const lh = parseFloat(window.getComputedStyle(optsEl).lineHeight) || (isCompact ? 10.6 : 13.7);
          const cells = Array.from(optsEl.children);
          const wraps = cells.some(c => c.getBoundingClientRect().height > lh * 1.48);
          if (wraps) {
            optsEl.classList.remove("yn-opts-4");
            optsEl.classList.add("yn-opts-2");
          }
        });

        // Anti-Wrap Pass 2: Promote any 2-col question where ANY option wraps onto 3+ lines -> 1-col
        cards.forEach((card) => {
          const optsEl = card.querySelector(".yn-qp-opts");
          if (!optsEl || !optsEl.classList.contains("yn-opts-2")) return;
          const lh = parseFloat(window.getComputedStyle(optsEl).lineHeight) || (isCompact ? 10.6 : 13.7);
          const cells = Array.from(optsEl.children);
          const tooTall = cells.some(c => c.getBoundingClientRect().height > lh * 2.48);
          if (tooTall) {
            optsEl.classList.remove("yn-opts-2");
            optsEl.classList.add("yn-opts-1");
          }
        });
      }

      const colCs = window.getComputedStyle(colEl);
      const rowGapPx = parseFloat(colCs.rowGap || colCs.gap) || (isCompact ? 4.5 : 6);
      const heights = new Array(questionsList.length);

      cards.forEach((card, i) => {
        const optsEl = card.querySelector(".yn-qp-opts");
        optClasses[i] = optsEl?.classList.contains("yn-opts-4")
          ? "yn-opts-4"
          : (optsEl?.classList.contains("yn-opts-1") ? "yn-opts-1" : "yn-opts-2");
        heights[i] = Math.ceil(card.getBoundingClientRect().height) + rowGapPx;
      });

      return { firstAvailPx, nextAvailPx, heights, optClasses, rowGapPx };
    } catch (_) {
      return null;
    } finally {
      probe.remove();
    }
  },

  /* Live DOM Height Probe for Section-B Subjective Flow */
  measureSubjectiveLayoutLive({ header1Html = "", headerNextHtml = "", footerHtml = "", flowEntries = [], renderEntryHtml }) {
    if (typeof document === "undefined" || !document.body || !flowEntries.length) return null;
    const probe = document.createElement("div");
    probe.setAttribute("data-yn-measure-probe", "1");
    probe.style.cssText = "position:fixed;left:-26000px;top:0;visibility:hidden;pointer-events:none;z-index:-9999;background:#fff;";
    try {
      probe.innerHTML = `
        ${this.getPaperStyles("mixed_board")}
        <div class="yn-qp-sheet yn-mixed-subj-sheet" data-yn-mref="1"></div>
        <div class="yn-qp-sheet yn-mixed-subj-sheet" style="height:auto;overflow:visible;">
          <div data-yn-mh1="1">${header1Html}</div>
          <div data-yn-mhn="1">${headerNextHtml}</div>
          <div class="yn-subj-list" data-yn-mlist="1">${flowEntries.map((e, i) => renderEntryHtml(e, i)).join("")}</div>
          <div data-yn-mf="1">${footerHtml}</div>
        </div>
      `;
      document.body.appendChild(probe);
      const refSheet = probe.querySelector("[data-yn-mref='1']");
      const listEl = probe.querySelector("[data-yn-mlist='1']");
      if (!refSheet || !listEl) return null;
      const refCs = window.getComputedStyle(refSheet);
      const padV = (parseFloat(refCs.paddingTop) || 0) + (parseFloat(refCs.paddingBottom) || 0);
      const sheetInnerPx = refSheet.clientHeight - padV;
      if (!sheetInnerPx || sheetInnerPx < 200) return null;
      const h1Px = probe.querySelector("[data-yn-mh1='1']")?.getBoundingClientRect().height || 0;
      const hnPx = probe.querySelector("[data-yn-mhn='1']")?.getBoundingClientRect().height || 0;
      const footPx = probe.querySelector("[data-yn-mf='1']")?.getBoundingClientRect().height || 0;
      const gapPx = parseFloat(window.getComputedStyle(listEl).rowGap || window.getComputedStyle(listEl).gap) || 10;
      const heights = Array.from(listEl.children).map(el => Math.ceil(el.getBoundingClientRect().height) + gapPx);
      return {
        firstAvailPx: Math.max(140, Math.floor((sheetInnerPx - h1Px - footPx - 8) * 0.96)),
        nextAvailPx: Math.max(140, Math.floor((sheetInnerPx - hnPx - footPx - 8) * 0.96)),
        heights
      };
    } catch (_) {
      return null;
    } finally {
      probe.remove();
    }
  },

  /* Calibrated Millimeter (mm) Height Estimator — Accurate for Hindi Devanagari, English, Math \frac & Diagrams */
  estimateMcqWeight(q, smartCols = true, isCompact = false, numCols = 2) {
    const rawQ = this.cleanQuestionPrefix(q?.q || "");
    const qVis = this.visualTextLen(rawQ);
    const qBreaks = (rawQ.match(/\r?\n/g) || []).length;
    const allText = `${rawQ} ${q?.A || ""} ${q?.B || ""} ${q?.C || ""} ${q?.D || ""}`;
    const fracCount = (allText.match(/\\frac\{/g) || []).length;

    const lineMm = isCompact ? 2.95 : 3.95;
    const optLineMm = isCompact ? 2.8 : 3.75;
    const gapMm = isCompact ? 1.15 : 1.7;
    const cpl = isCompact ? (numCols === 3 ? 31 : 35) : 50;

    const qLines = Math.max(1, Math.ceil(Math.max(1, qVis) / cpl)) + qBreaks;
    let hMm = qLines * lineMm + (isCompact ? 0.45 : 0.65);

    const activeOpts = [q?.A ?? q?.a, q?.B ?? q?.b, q?.C ?? q?.c, q?.D ?? q?.d]
      .map((v, i) => ({ i, val: String(v ?? "").trim() }))
      .filter(o => o.i < 2 || o.val.length > 0);
    const optCls = activeOpts.length === 2 ? "yn-opts-2" : this.getOptionLayoutClass(q, smartCols, isCompact);

    if (optCls === "yn-opts-4") {
      const cellCpl = Math.max(6, Math.floor((cpl - 12) / 4));
      const maxRows = Math.max(1, ...activeOpts.map(o => Math.ceil((this.visualTextLen(o.val) + 4) / (cellCpl + 4))));
      hMm += maxRows * optLineMm;
    } else if (optCls === "yn-opts-2") {
      const cellCpl = Math.max(12, Math.floor((cpl - 6) / 2));
      const row1 = Math.max(1,
        Math.ceil((this.visualTextLen(activeOpts[0]?.val || "") + 4) / cellCpl),
        Math.ceil((this.visualTextLen(activeOpts[1]?.val || "") + 4) / cellCpl)
      );
      const row2 = activeOpts.length > 2 ? Math.max(1,
        Math.ceil((this.visualTextLen(activeOpts[2]?.val || "") + 4) / cellCpl),
        Math.ceil((this.visualTextLen(activeOpts[3]?.val || "") + 4) / cellCpl)
      ) : 0;
      hMm += (row1 + row2) * optLineMm + (row2 > 0 ? 0.5 : 0);
    } else {
      const cellCpl = Math.max(18, cpl - 4);
      let optLines = 0;
      activeOpts.forEach(o => {
        optLines += Math.max(1, Math.ceil((this.visualTextLen(o.val) + 4) / cellCpl));
      });
      hMm += optLines * optLineMm + Math.max(0, activeOpts.length - 1) * 0.45;
    }

    if (fracCount > 0) hMm += Math.min(9.0, fracCount * 2.8);
    if (this.isSafeImageUrl(q?.imageUrl)) hMm += isCompact ? 18.5 : 27.0;
    return hMm + gapMm;
  },

  /* Dual-Flow Precision Paginator (Defaults to Top-to-Bottom "col" 1,2,3... per standard Question Booklet layout) */
  paginateQuestionsLayout(questionsList, perColBudgetMm, numCols, smartCols = true, isCompact = false, firstPageBudgetMm = null, columnFlow = "col", liveMetrics = null) {
    const flow = columnFlow === "row" ? "row" : "col";
    const total = questionsList.length;
    if (!total) return [];

    const firstBudget = liveMetrics ? liveMetrics.firstAvailPx : (firstPageBudgetMm !== null ? firstPageBudgetMm : perColBudgetMm);
    const nextBudget = liveMetrics ? liveMetrics.nextAvailPx : perColBudgetMm;
    const items = questionsList.map((q, i) => ({
      q,
      qNo: i + 1,
      _w: liveMetrics ? liveMetrics.heights[i] : this.estimateMcqWeight(q, smartCols, isCompact, numCols),
      optCls: liveMetrics ? liveMetrics.optClasses[i] : null
    }));

    // MODE A: LEFT-TO-RIGHT ROW-WISE SEQUENCE (1 Left | 2 Right, 3 Left | 4 Right ...)
    if (flow === "row") {
      const pages = [];
      let idx = 0;
      let pageNum = 1;
      while (idx < total) {
        const budget = pageNum === 1 ? firstBudget : nextBudget;
        const rows = [];
        let used = 0;
        while (idx < total) {
          const rowSlice = items.slice(idx, Math.min(total, idx + numCols));
          const rowH = Math.max(...rowSlice.map(it => it._w));
          if (rows.length > 0 && used + rowH > budget) break;
          rows.push(rowSlice);
          used += rowH;
          idx += rowSlice.length;
        }
        pages.push({ flow: "row", rows });
        pageNum++;
      }
      return pages;
    }

    // MODE B: TOP-TO-BOTTOM COLUMN-WISE SEQUENCE (1..N Left, N+1..M Right, Balanced Final Page)
    const pages = [];
    let idx = 0;
    let pageNum = 1;
    const slack = liveMetrics ? 18 : 4.5;

    while (idx < total) {
      const budget = pageNum === 1 ? firstBudget : nextBudget;
      const greedyCols = [];
      const pageItems = [];
      let pageSum = 0;

      for (let c = 0; c < numCols; c++) {
        const colItems = [];
        let used = 0;
        while (idx < total) {
          const entry = items[idx];
          if (colItems.length > 0 && used + entry._w > budget) break;
          colItems.push(entry);
          pageItems.push(entry);
          used += entry._w;
          pageSum += entry._w;
          idx++;
        }
        greedyCols.push(colItems);
      }

      if (idx === total && numCols >= 2 && pageItems.length >= numCols && pageSum < budget * numCols * 0.94) {
        const target = Math.min(budget, (pageSum / numCols) + slack);
        const balCols = Array.from({ length: numCols }, () => []);
        let p = 0;
        let overflowed = false;
        for (let c = 0; c < numCols; c++) {
          let used = 0;
          const isLastCol = c === numCols - 1;
          while (p < pageItems.length) {
            const w = pageItems[p]._w;
            if (!isLastCol && balCols[c].length > 0 && used + w > target) break;
            if (isLastCol && balCols[c].length > 0 && used + w > budget) { overflowed = true; break; }
            balCols[c].push(pageItems[p]);
            used += w;
            p++;
          }
          if (overflowed) break;
        }
        if (!overflowed && p === pageItems.length) {
          pages.push({ flow: "col", cols: balCols });
          pageNum++;
          continue;
        }
      }

      pages.push({ flow: "col", cols: greedyCols });
      pageNum++;
    }
    return pages;
  },

  /* Legacy wrapper preserved for backward compatibility */
  paginateQuestions(questionsList, perColBudgetMm, numCols, smartCols = true, isCompact = false, firstPageBudgetMm = null) {
    return this.paginateQuestionsLayout(questionsList, perColBudgetMm, numCols, smartCols, isCompact, firstPageBudgetMm, "col", null)
      .map(p => p.cols);
  },

  /* Unified Multi-Column Question Body Renderer (Supports Row-Wise 1|2 and Column-Wise 1↓ seamlessly) */
  renderQuestionBodyHtml(pageObj, numCols, smartCols, isCompact, bodyMode = "standard") {
    const renderItem = (it) => this.renderMcqItem(it.q, it.qNo, smartCols, isCompact, it.optCls || null);

    if (pageObj && pageObj.flow === "row") {
      if (bodyMode === "eco2") {
        return `
          <div class="yn-eco2-rows">
            <div class="yn-row-vline" style="left:50%;"></div>
            ${pageObj.rows.map(r => `
              <div class="yn-eco2-row">
                <div>${r[0] ? renderItem(r[0]) : ""}</div>
                <div>${r[1] ? renderItem(r[1]) : ""}</div>
              </div>
            `).join("")}
          </div>
        `;
      }
      if (bodyMode === "eco3") {
        return `
          <div class="yn-eco3-rows">
            <div class="yn-row-vline" style="left:33.333%;"></div>
            <div class="yn-row-vline" style="left:66.666%;"></div>
            ${pageObj.rows.map(r => `
              <div class="yn-eco3-row">
                <div>${r[0] ? renderItem(r[0]) : ""}</div>
                <div>${r[1] ? renderItem(r[1]) : ""}</div>
                <div>${r[2] ? renderItem(r[2]) : ""}</div>
              </div>
            `).join("")}
          </div>
        `;
      }
      return `
        <div class="yn-qp-body-rows">
          <div class="yn-row-vline" style="left:50%;"></div>
          ${pageObj.rows.map(r => `
            <div class="yn-qp-row">
              <div>${r[0] ? renderItem(r[0]) : ""}</div>
              <div>${r[1] ? renderItem(r[1]) : ""}</div>
            </div>
          `).join("")}
        </div>
      `;
    }

    const cols = pageObj?.cols || pageObj || [];
    if (bodyMode === "eco2") {
      return `
        <div class="yn-eco2-grid">
          <div class="yn-eco2-col">${(cols[0] || []).map(renderItem).join("")}</div>
          <div class="yn-qp-divider"></div>
          <div class="yn-eco2-col">${(cols[1] || []).map(renderItem).join("")}</div>
        </div>
      `;
    }
    if (bodyMode === "eco3") {
      return `
        <div class="yn-eco3-body">
          <div class="yn-eco3-col">${(cols[0] || []).map(renderItem).join("")}</div>
          <div class="yn-qp-divider"></div>
          <div class="yn-eco3-col">${(cols[1] || []).map(renderItem).join("")}</div>
          <div class="yn-qp-divider"></div>
          <div class="yn-eco3-col">${(cols[2] || []).map(renderItem).join("")}</div>
        </div>
      `;
    }
    return `
      <div class="yn-qp-body">
        <div class="yn-qp-col">${(cols[0] || []).map(renderItem).join("")}</div>
        <div class="yn-qp-divider"></div>
        <div class="yn-qp-col">${(cols[1] || []).map(renderItem).join("")}</div>
      </div>
    `;
  },

  /* =========================================================================
     TEMPLATE 1: AUTHENTIC BIHAR BOARD (BSEB) BOOKLET STYLE
     (Optional Front Cover Page + 2-Col Inside Pages + Optional Rough Work)
     ========================================================================= */
  buildBsebBookletHtml(exam, cfg, setName, questionsList, stuMeta = null, isLastSet = true) {
    const inst = window.EduSaaS?.tenantMeta || {};
    const instName = cfg.runByText || inst.name || "COACHING INSTITUTE";
    const logoUrl = inst.logoUrl || "";
    const totalQ = questionsList.length;
    const totalMarks = Number(exam.totalMarks || totalQ || 100);
    const timeMin = Number(exam.durationMin || 60);
    const hrs = Math.floor(timeMin / 60);
    const mins = timeMin % 60;
    const timeStr = hrs > 0 ? `${hrs} Hr${hrs > 1 ? "s" : ""}${mins > 0 ? ` ${mins} Min` : ""}` : `${timeMin} Minutes`;
    const subCode = cfg.subjectCode || exam.subjectCode || "101";
    const shift = cfg.shift || exam.shift || "FIRST";
    const bookletSerial = this.getBookletSerial(exam, setName, stuMeta, cfg);
    const serialBoxes = bookletSerial.split("").map(d => `<span>${this.escHtml(d)}</span>`).join("");
    const includeCover = cfg.includeCoverPage !== false;
    const includeRough = cfg.includeRoughPage !== false;
    const smartCols = cfg.smartOptionCols !== false;
    const columnFlow = cfg.columnFlow === "row" ? "row" : "col";

    const compactHeadHtml = `
      <div class="yn-bseb-compact-head">
        <div class="yn-bseb-c-left">
          <div class="yn-bseb-c-inst">${this.escHtml(instName)}</div>
          <div class="yn-bseb-c-sub">${this.escHtml(exam.name)} · ${this.escHtml(exam.subject)} (${this.escHtml(subCode)})</div>
          <div class="yn-bseb-c-meta">Booklet No: <b>${this.escHtml(bookletSerial)}</b> · Full Marks: <b>${totalMarks}</b> · Time: <b>${this.escHtml(timeStr)}</b></div>
        </div>
        <div class="yn-bseb-setcard yn-setcard-sm">
          <div class="yn-bseb-set-top">SET</div>
          <div class="yn-bseb-set-big">${this.escHtml(setName)}</div>
        </div>
      </div>
      ${stuMeta ? `
        <div class="yn-qp-stubar">
          <span><b>Name:</b> ${this.escHtml(stuMeta.name)}</span>
          <span><b>Roll:</b> ${this.escHtml(stuMeta.admNo)}</span>
          <span><b>OMR Sr:</b> ${this.escHtml(stuMeta._serialCode || "")}</span>
          <span><b>Date:</b> ${this.escHtml(this.formatDateText(exam.date))}</span>
        </div>
      ` : ""}
    `;
    const runHeadHtml = `
      <div class="yn-bseb-runhead">
        <span><b>${this.escHtml(subCode)}</b> · ${this.escHtml(exam.subject)}</span>
        <span>Booklet No: <b class="yn-mono">${this.escHtml(bookletSerial)}</b></span>
        <span><b>SET CODE: ${this.escHtml(setName)}</b></span>
      </div>
    `;
    const runFootHtml = `
      <div class="yn-bseb-runfoot">
        <span>${this.escHtml(cfg.addressText || instName)}</span>
        <span>Page 1 of 1</span>
      </div>
    `;

    const liveMetrics = this.measureMcqLayoutLive({
      templateId: "bseb_booklet",
      sheetClass: "yn-qp-sheet yn-bseb-page",
      bodyMode: "standard",
      header1Html: includeCover ? runHeadHtml : compactHeadHtml,
      headerNextHtml: runHeadHtml,
      footerHtml: runFootHtml,
      questionsList,
      numCols: 2,
      smartCols,
      isCompact: false
    });

    const qPages = this.paginateQuestionsLayout(
      questionsList,
      244,
      2,
      smartCols,
      false,
      includeCover ? 244 : 210,
      columnFlow,
      liveMetrics
    );
    const totalPages = (includeCover ? 1 : 0) + qPages.length + (includeRough ? 1 : 0);
    const chunks = [];
    let runningPage = 1;

    // --- PAGE 1: AUTHENTIC BSEB BOOKLET FRONT COVER ---
    if (includeCover) {
      const hasMore = qPages.length > 0 || includeRough;
      const breakStyle = (!hasMore && isLastSet) ? "auto" : "always";
      const breakModern = (!hasMore && isLastSet) ? "auto" : "page";
      const rollDigits = stuMeta?.admNo ? String(stuMeta.admNo).slice(0, 10).split("") : [];
      const rollBoxes = Array.from({ length: 8 }).map((_, i) => `<span>${this.escHtml(rollDigits[i] || "")}</span>`).join("");

      chunks.push(`
        <div class="yn-qp-sheet yn-bseb-cover" style="page-break-after:${breakStyle};break-after:${breakModern};">
          <div class="yn-bseb-toprow">
            <div class="yn-bseb-codebox">
              <div class="yn-bseb-c-lbl">SUBJECT CODE / विषय कोड</div>
              <div class="yn-bseb-c-val">${this.escHtml(subCode)}</div>
            </div>
            <div class="yn-bseb-serial-wrap">
              <div class="yn-bseb-s-lbl">QUESTION BOOKLET SERIAL NO. (प्रश्न पुस्तिका क्रमांक)</div>
              <div class="yn-bseb-digit-row">${serialBoxes}</div>
            </div>
            <div class="yn-bseb-setcard">
              <div class="yn-bseb-set-top">SET CODE</div>
              <div class="yn-bseb-set-big">${this.escHtml(setName)}</div>
            </div>
          </div>

          <div class="yn-bseb-brand">
            ${this.isSafeImageUrl(logoUrl) ? `<img class="yn-bseb-logo" src="${this.escHtml(logoUrl)}" alt="Institute Logo" referrerpolicy="no-referrer" onerror="this.style.display='none'" />` : ""}
            <div class="yn-bseb-inst">${this.escHtml(instName)}</div>
            <div class="yn-bseb-exam">${this.escHtml(cfg.headerText || exam.name || "QUESTION BOOKLET")}</div>
            <div class="yn-bseb-subband">
              <span>${this.escHtml(exam.subject || "SUBJECT")}</span>
              <span>·</span>
              <span>${this.escHtml(exam.name || "")}</span>
              ${exam.batch ? `<span>·</span><span>${this.escHtml(exam.batch)}</span>` : ""}
            </div>
          </div>

          <div class="yn-bseb-stats">
            <div><span>Total Printed Pages</span><b>${totalPages}</b></div>
            <div><span>Total Questions</span><b>${totalQ}</b></div>
            <div><span>Full Marks</span><b>${totalMarks}</b></div>
            <div><span>Time Allowed</span><b>${this.escHtml(timeStr)}</b></div>
            <div><span>Shift / पाली</span><b>${this.escHtml(shift)}</b></div>
            <div><span>Exam Date</span><b>${this.escHtml(this.formatDateText(exam.date) || "—")}</b></div>
          </div>

          <div class="yn-bseb-candbox">
            <div class="yn-bseb-cand-row">
              <span class="yn-bseb-clbl">Candidate's Roll No. (रोल नंबर):</span>
              <div class="yn-bseb-digit-row yn-roll-boxes">${rollBoxes}</div>
            </div>
            <div class="yn-bseb-cand-row" style="margin-top:8px;">
              <span class="yn-bseb-clbl">Candidate's Name (परीक्षार्थी का नाम):</span>
              <span class="yn-bseb-fillline">${stuMeta ? this.escHtml(stuMeta.name) : ""}</span>
              <span class="yn-bseb-clbl" style="margin-left:14px;">OMR Sr. No.:</span>
              <span class="yn-bseb-fillline" style="max-width:110px;">${stuMeta ? this.escHtml(stuMeta._serialCode || "") : ""}</span>
            </div>
          </div>

          <div class="yn-bseb-instr-box">
            <div class="yn-bseb-instr-title">परीक्षार्थियों के लिए निर्देश  /  INSTRUCTIONS FOR CANDIDATES</div>
            <ol class="yn-bseb-instr-list">
              <li>परीक्षार्थी अपने OMR उत्तर पत्रक के क्रमांक 9 में ऊपर दिया गया 10-अंकीय <b>प्रश्न पुस्तिका क्रमांक (${this.escHtml(bookletSerial)})</b> तथा क्रमांक 10 में <b>सेट कोड (SET-${this.escHtml(setName)})</b> अवश्य भरें।</li>
              <li>इस प्रश्न पुस्तिका में कुल <b>${totalQ} वस्तुनिष्ठ प्रश्न</b> हैं। प्रत्येक प्रश्न के चार विकल्प (A), (B), (C), (D) दिए गए हैं जिनमें से केवल एक सही है।</li>
              <li>अपना उत्तर केवल <b>नीले या काले बॉल पेन (Blue/Black Ball Pen)</b> से OMR शीट के गोले को पूर्णतः काला/नीला करके अंकित करें।</li>
              <li>OMR शीट पर व्हाइटनर (Whitener), ब्लेड, नाखून या किसी तरल पदार्थ का प्रयोग सर्वथा वर्जित है, अन्यथा परिणाम अमान्य होगा।</li>
              <li>Candidates must write the 10-digit <b>Question Booklet Serial Number</b> and darken the exact <b>Set Code (${this.escHtml(setName)})</b> on the OMR Sheet before answering.</li>
              ${cfg.instructions ? `<li><b>Special Note:</b> ${this.escHtml(cfg.instructions)}</li>` : ""}
            </ol>
          </div>

          <div class="yn-bseb-signrow">
            <div class="yn-bseb-signslot">
              <div class="yn-bseb-signline"></div>
              <div>परीक्षार्थी का हस्ताक्षर (Candidate's Signature)</div>
            </div>
            <div class="yn-bseb-signslot">
              <div class="yn-bseb-signline"></div>
              <div>वीक्षक का हस्ताक्षर (Invigilator's Signature)</div>
            </div>
          </div>

          <div class="yn-bseb-cover-foot">
            <span>DO NOT OPEN THIS QUESTION BOOKLET UNTIL YOU ARE TOLD TO DO SO</span>
            <span>Page ${runningPage} of ${totalPages}</span>
          </div>
        </div>
      `);
      runningPage++;
    }

    // --- INSIDE 2-COLUMN QUESTION PAGES ---
    qPages.forEach((pageObj, pIdx) => {
      const isLastContentPage = pIdx === qPages.length - 1;
      const isVeryLast = isLastSet && isLastContentPage && !includeRough;
      const showCompactHeader = !includeCover && pIdx === 0;

      chunks.push(`
        <div class="yn-qp-sheet yn-bseb-page" style="page-break-after:${isVeryLast ? "auto" : "always"};break-after:${isVeryLast ? "auto" : "page"};">
          <div class="yn-qp-wm">${this.escHtml(setName)}</div>
          ${cfg.sideWatermark ? `<div class="yn-qp-vleft">${this.escHtml(cfg.sideWatermark)}</div><div class="yn-qp-vright">${this.escHtml(cfg.sideWatermark)}</div>` : ""}

          ${showCompactHeader ? compactHeadHtml : runHeadHtml}

          ${this.renderQuestionBodyHtml(pageObj, 2, smartCols, false, "standard")}

          <div class="yn-bseb-runfoot">
            <span>${this.escHtml(cfg.addressText || instName)}</span>
            <span>Page ${runningPage} of ${totalPages}${!isLastContentPage ? "  ·  P.T.O." : ""}</span>
          </div>
        </div>
      `);
      runningPage++;
    });

    // --- FINAL PAGE: ROUGH WORK / रफ़ कार्य ---
    if (includeRough) {
      chunks.push(`
        <div class="yn-qp-sheet yn-bseb-rough" style="page-break-after:${isLastSet ? "auto" : "always"};break-after:${isLastSet ? "auto" : "page"};">
          <div class="yn-bseb-runhead">
            <span><b>${this.escHtml(subCode)}</b> · ${this.escHtml(exam.subject)}</span>
            <span>Booklet No: <b class="yn-mono">${this.escHtml(bookletSerial)}</b></span>
            <span><b>SET CODE: ${this.escHtml(setName)}</b></span>
          </div>
          <div class="yn-rough-title">SPACE FOR ROUGH WORK  /  रफ़ कार्य के लिए स्थान</div>
          <div class="yn-rough-box"></div>
          <div class="yn-bseb-runfoot">
            <span>${this.escHtml(instName)} · End of Question Booklet</span>
            <span>Page ${runningPage} of ${totalPages}</span>
          </div>
        </div>
      `);
    }

    return chunks.join("");
  },

  /* =========================================================================
     TEMPLATE 2: MIXED BOARD EXAM PAPER (SEC-A OBJECTIVE + SEC-B SUBJECTIVE)
     ========================================================================= */
  buildMixedBoardHtml(exam, cfg, setName, questionsList, subjectiveList = [], stuMeta = null, isLastSet = true) {
    const inst = window.EduSaaS?.tenantMeta || {};
    const instName = cfg.runByText || inst.name || "COACHING INSTITUTE";
    const logoUrl = inst.logoUrl || "";
    const subCode = cfg.subjectCode || exam.subjectCode || "101";
    const bookletSerial = this.getBookletSerial(exam, setName, stuMeta, cfg);
    const totalQ = questionsList.length;
    const objMarks = Number(exam.objectiveMarks ?? Math.round((exam.totalMarks || 100) / 2));
    const subjMarks = Number(exam.subjectiveMarks ?? Math.max(0, (exam.totalMarks || 100) - objMarks));
    const totalMarks = Number(exam.totalMarks || (objMarks + subjMarks));
    const timeMin = Number(exam.durationMin || 180);
    const hrs = Math.floor(timeMin / 60);
    const mins = timeMin % 60;
    const timeStr = hrs > 0 ? `${hrs} Hr${hrs > 1 ? "s" : ""}${mins > 0 ? ` ${mins} Min` : ""}` : `${timeMin} Min`;
    const smartCols = cfg.smartOptionCols !== false;

    const shortQs = (subjectiveList || []).filter(q => (q.category || "short") === "short");
    const longQs = (subjectiveList || []).filter(q => q.category === "long");
    const subMeta = exam.subjectiveMeta || {};
    const shortInstr = subMeta.shortInstruction || "लघु उत्तरीय प्रश्न (Short Answer Type Questions) — प्रत्येक प्रश्न के अंक दाहिनी ओर अंकित हैं।";
    const longInstr = subMeta.longInstruction || "दीर्घ उत्तरीय प्रश्न (Long Answer Type Questions) — विस्तार से उत्तर लिखें।";

    const renderSubjItem = (sq, qNo) => {
      const cleanMain = this.cleanQuestionPrefix(sq.q || "");
      const cleanOr = this.cleanQuestionPrefix(sq.orQ || "");
      const hasOr = cleanOr.length > 0;
      const figHtml = this.renderDiagramHtml(sq.imageUrl, false);
      return `
        <div class="yn-subj-q">
          <div class="yn-subj-row">
            <div class="yn-subj-main">
              <span class="yn-subj-num">${qNo}.</span>
              <span class="yn-subj-txt">${this.formatMathHtml(cleanMain)}</span>
            </div>
            <div class="yn-subj-marks">[ ${Number(sq.marks || (sq.category === "long" ? 5 : 2))} Marks ]</div>
          </div>
          ${figHtml}
          ${hasOr ? `
            <div class="yn-subj-or"><span>OR / अथवा</span></div>
            <div class="yn-subj-row">
              <div class="yn-subj-main" style="padding-left:20px;">
                <span class="yn-subj-txt">${this.formatMathHtml(cleanOr)}</span>
              </div>
              <div class="yn-subj-marks"></div>
            </div>
          ` : ""}
        </div>
      `;
    };

    // Millimeter-Calibrated Multi-Page Paginator for Section-B Subjective (Zero Half-Empty Pages, Zero Cut-Off!)
    const estimateSubjWeight = (sq) => {
      const mainPlain = this.cleanQuestionPrefix(sq.q || "");
      const orPlain = this.cleanQuestionPrefix(sq.orQ || "");
      const mainVis = this.visualTextLen(mainPlain);
      const orVis = this.visualTextLen(orPlain);
      const cpl = 84;
      let hMm = Math.max(1, Math.ceil(Math.max(1, mainVis) / cpl)) * 4.5 + 3.2;
      if (orVis > 0) hMm += Math.max(1, Math.ceil(orVis / cpl)) * 4.5 + 6.5;
      if (this.isSafeImageUrl(sq.imageUrl)) hMm += 28.0;
      return hMm;
    };

    const paginateSubjective = (sList, lList, firstBudgetMm = 224, nextBudgetMm = 242, header1Html = "", headerNextHtml = "", footerHtml = "") => {
      const flow = [];
      if (sList.length) {
        flow.push({ type: "part", title: "PART I — Short Answer Type Questions (लघु उत्तरीय प्रश्न)", note: shortInstr, weight: 14.5 });
        sList.forEach((sq, idx) => flow.push({ type: "q", sq, qNo: idx + 1, weight: estimateSubjWeight(sq) }));
      }
      if (lList.length) {
        flow.push({ type: "part", title: "PART II — Long Answer Type Questions (दीर्घ उत्तरीय प्रश्न)", note: longInstr, weight: 16.5 });
        lList.forEach((sq, idx) => flow.push({ type: "q", sq, qNo: sList.length + idx + 1, weight: estimateSubjWeight(sq) }));
      }

      const secBannerHtml = `
        <div class="yn-sec-banner" style="margin-top:4px;">
          <span>SECTION–B  :  NON-OBJECTIVE / SUBJECTIVE QUESTIONS (विषयनिष्ठ प्रश्न)</span>
          <span>${sList.length + lList.length} Qs · ${subjMarks} Marks</span>
        </div>
      `;
      const liveSubj = this.measureSubjectiveLayoutLive({
        header1Html: header1Html + secBannerHtml,
        headerNextHtml,
        footerHtml,
        flowEntries: flow,
        renderEntryHtml: (e) => e.type === "part"
          ? `<div class="yn-subsec-head"><b>${this.escHtml(e.title)}</b><div class="yn-subsec-note">${this.escHtml(e.note)}</div></div>`
          : renderSubjItem(e.sq, e.qNo)
      });

      const firstBudget = liveSubj ? liveSubj.firstAvailPx : firstBudgetMm;
      const nextBudget = liveSubj ? liveSubj.nextAvailPx : nextBudgetMm;
      const pages = [];
      let cur = [];
      let used = 0;
      let budget = firstBudget;
      flow.forEach((entry, i) => {
        const w = liveSubj ? liveSubj.heights[i] : entry.weight;
        const nextW = flow[i + 1] ? (liveSubj ? liveSubj.heights[i + 1] : flow[i + 1].weight) : 0;
        // Avoid orphaned part header at very bottom of page
        const extraNeed = entry.type === "part" && flow[i + 1] ? (w + nextW) : w;
        if (cur.length > 0 && used + extraNeed > budget) {
          pages.push(cur);
          cur = [];
          used = 0;
          budget = nextBudget;
        }
        cur.push(entry);
        used += w;
      });
      if (cur.length) pages.push(cur);
      return pages;
    };

    const renderSubjFlowPage = (entries, isFirstSubjPage) => {
      let html = isFirstSubjPage ? `
        <div class="yn-sec-banner" style="margin-top:4px;">
          <span>SECTION–B  :  NON-OBJECTIVE / SUBJECTIVE QUESTIONS (विषयनिष्ठ प्रश्न)</span>
          <span>${shortQs.length + longQs.length} Qs · ${subjMarks} Marks</span>
        </div>
      ` : "";
      html += `<div class="yn-subj-list">`;
      entries.forEach((e, idx) => {
        if (e.type === "part") {
          html += `
            <div class="yn-subsec-head" style="${idx > 0 ? "margin-top:10px;" : ""}">
              <b>${this.escHtml(e.title)}</b>
              <div class="yn-subsec-note">${this.escHtml(e.note)}</div>
            </div>
          `;
        } else {
          html += renderSubjItem(e.sq, e.qNo);
        }
      });
      html += `</div>`;
      return html;
    };

    const columnFlow = cfg.columnFlow === "row" ? "row" : "col";
    const mixedHeader1Html = `
      ${this._buildMixedTopHeader(exam, cfg, instName, logoUrl, setName, subCode, bookletSerial, totalMarks, objMarks, subjMarks, timeStr, stuMeta)}
      <div class="yn-sec-banner">
        <span>SECTION–A  :  OBJECTIVE TYPE QUESTIONS (वस्तुनिष्ठ प्रश्न — OMR BASED)</span>
        <span>${totalQ} Qs · ${objMarks} Marks</span>
      </div>
    `;
    const mixedRunHeadHtml = `
      <div class="yn-bseb-runhead">
        <span><b>SECTION–A (OBJECTIVE)</b> · ${this.escHtml(exam.subject)}</span>
        <span>Booklet: <b class="yn-mono">${this.escHtml(bookletSerial)}</b></span>
        <span><b>SET-${this.escHtml(setName)} · Page 2</b></span>
      </div>
    `;
    const mixedRunFootHtml = `
      <div class="yn-bseb-runfoot">
        <span>${this.escHtml(cfg.addressText || instName)}</span>
        <span>Section–A · Page 1</span>
      </div>
    `;

    const liveObjMetrics = questionsList.length ? this.measureMcqLayoutLive({
      templateId: "mixed_board",
      sheetClass: "yn-qp-sheet yn-mixed-sheet",
      bodyMode: "standard",
      header1Html: mixedHeader1Html,
      headerNextHtml: mixedRunHeadHtml,
      footerHtml: mixedRunFootHtml,
      questionsList,
      numCols: 2,
      smartCols,
      isCompact: false
    }) : null;

    const qPages = questionsList.length
      ? this.paginateQuestionsLayout(questionsList, 244, 2, smartCols, false, 206, columnFlow, liveObjMetrics)
      : [];
    const hasSubjective = shortQs.length > 0 || longQs.length > 0;
    const chunks = [];

    // Pure Subjective (no objective questions yet): still paginates cleanly across multiple A4 sheets!
    if (!qPages.length) {
      if (!hasSubjective) {
        chunks.push(`
          <div class="yn-qp-sheet yn-mixed-sheet" style="page-break-after:${isLastSet ? "auto" : "always"};break-after:${isLastSet ? "auto" : "page"};">
            ${this._buildMixedTopHeader(exam, cfg, instName, logoUrl, setName, subCode, bookletSerial, totalMarks, objMarks, subjMarks, timeStr, stuMeta)}
            <div style="padding:24px;text-align:center;color:#64748b;font-size:12px;">Add Objective or Subjective questions in Question Paper Studio.</div>
            <div class="yn-qp-footer">${this.escHtml(cfg.addressText || "★  ALL THE BEST  ★")}</div>
          </div>
        `);
        return chunks.join("");
      }
      const pureSubjTop = this._buildMixedTopHeader(exam, cfg, instName, logoUrl, setName, subCode, bookletSerial, totalMarks, objMarks, subjMarks, timeStr, stuMeta);
      const pureSubjNext = `<div class="yn-bseb-runhead"><span><b>SECTION–B (SUBJECTIVE)</b> · ${this.escHtml(exam.subject)}</span><span>Booklet: <b class="yn-mono">${this.escHtml(bookletSerial)}</b></span><span><b>SET-${this.escHtml(setName)} · Page 2</b></span></div>`;
      const pureSubjFoot = `<div class="yn-qp-footer">${this.escHtml(cfg.addressText || "★  ALL THE BEST  ★")}</div>`;
      const subjPages = paginateSubjective(shortQs, longQs, 186, 242, pureSubjTop, pureSubjNext, pureSubjFoot);
      subjPages.forEach((entries, spIdx) => {
        const isVeryLast = isLastSet && spIdx === subjPages.length - 1;
        chunks.push(`
          <div class="yn-qp-sheet yn-mixed-subj-sheet" style="page-break-after:${isVeryLast ? "auto" : "always"};break-after:${isVeryLast ? "auto" : "page"};">
            ${spIdx === 0
              ? pureSubjTop
              : `<div class="yn-bseb-runhead"><span><b>SECTION–B (SUBJECTIVE)</b> · ${this.escHtml(exam.subject)}</span><span>Booklet: <b class="yn-mono">${this.escHtml(bookletSerial)}</b></span><span><b>SET-${this.escHtml(setName)} · Page ${spIdx + 1}</b></span></div>`}
            ${renderSubjFlowPage(entries, spIdx === 0)}
            <div class="yn-qp-footer">${this.escHtml(cfg.addressText || "★  ALL THE BEST  ★")}</div>
          </div>
        `);
      });
      return chunks.join("");
    }

    qPages.forEach((pageObj, pIdx) => {
      const isLastObjPage = pIdx === qPages.length - 1;
      const isVeryLast = isLastSet && isLastObjPage && !hasSubjective;
      chunks.push(`
        <div class="yn-qp-sheet yn-mixed-sheet" style="page-break-after:${isVeryLast ? "auto" : "always"};break-after:${isVeryLast ? "auto" : "page"};">
          <div class="yn-qp-wm">${this.escHtml(setName)}</div>
          ${pIdx === 0 ? mixedHeader1Html : `
            <div class="yn-bseb-runhead">
              <span><b>SECTION–A (OBJECTIVE)</b> · ${this.escHtml(exam.subject)}</span>
              <span>Booklet: <b class="yn-mono">${this.escHtml(bookletSerial)}</b></span>
              <span><b>SET-${this.escHtml(setName)} · Page ${pIdx + 1}</b></span>
            </div>
          `}
          ${this.renderQuestionBodyHtml(pageObj, 2, smartCols, false, "standard")}
          <div class="yn-bseb-runfoot">
            <span>${this.escHtml(cfg.addressText || instName)}</span>
            <span>Section–A · Page ${pIdx + 1}${hasSubjective && isLastObjPage ? "  ·  Section–B on Next Page" : ""}</span>
          </div>
        </div>
      `);
    });

    if (hasSubjective) {
      const subjRunHead = `
        <div class="yn-bseb-runhead">
          <span><b>${this.escHtml(instName)}</b> · ${this.escHtml(exam.subject)} (${this.escHtml(subCode)})</span>
          <span>Booklet: <b class="yn-mono">${this.escHtml(bookletSerial)}</b></span>
          <span><b>SET-${this.escHtml(setName)} · Page 1</b></span>
        </div>
      `;
      const subjRunFoot = `
        <div class="yn-bseb-runfoot">
          <span>${this.escHtml(cfg.addressText || "★  ALL THE BEST  ★")}</span>
          <span>Section–B · Page 1/1</span>
        </div>
      `;
      const subjPages = paginateSubjective(shortQs, longQs, 224, 242, subjRunHead, subjRunHead, subjRunFoot);
      subjPages.forEach((entries, spIdx) => {
        const isVeryLast = isLastSet && spIdx === subjPages.length - 1;
        const pageNo = qPages.length + spIdx + 1;
        chunks.push(`
          <div class="yn-qp-sheet yn-mixed-subj-sheet" style="page-break-after:${isVeryLast ? "auto" : "always"};break-after:${isVeryLast ? "auto" : "page"};">
            <div class="yn-bseb-runhead">
              <span><b>${this.escHtml(instName)}</b> · ${this.escHtml(exam.subject)} (${this.escHtml(subCode)})</span>
              <span>Booklet: <b class="yn-mono">${this.escHtml(bookletSerial)}</b></span>
              <span><b>SET-${this.escHtml(setName)} · Page ${pageNo}</b></span>
            </div>
            ${renderSubjFlowPage(entries, spIdx === 0)}
            <div class="yn-bseb-runfoot">
              <span>${this.escHtml(cfg.addressText || "★  ALL THE BEST  ★")}</span>
              <span>Section–B · Page ${spIdx + 1}/${subjPages.length}</span>
            </div>
          </div>
        `);
      });
    }

    return chunks.join("");
  },

  _buildMixedTopHeader(exam, cfg, instName, logoUrl, setName, subCode, bookletSerial, totalMarks, objMarks, subjMarks, timeStr, stuMeta) {
    return `
      <div class="yn-mixed-head">
        <div class="yn-bseb-setcard yn-setcard-sm">
          <div class="yn-bseb-set-top">SET</div>
          <div class="yn-bseb-set-big">${this.escHtml(setName)}</div>
        </div>
        <div class="yn-mixed-center">
          <div class="yn-mixed-inst">
            ${this.isSafeImageUrl(logoUrl) ? `<img src="${this.escHtml(logoUrl)}" class="yn-mixed-logo" alt="Logo" referrerpolicy="no-referrer" onerror="this.style.display='none'" />` : ""}
            <span>${this.escHtml(instName)}</span>
          </div>
          <div class="yn-mixed-title">${this.escHtml(cfg.headerText || exam.name || "BOARD EXAMINATION")}</div>
          <div class="yn-mixed-sub">${this.escHtml(exam.subject)} (${this.escHtml(subCode)}) · ${this.escHtml(exam.batch || "")} · Booklet: <span class="yn-mono">${this.escHtml(bookletSerial)}</span></div>
        </div>
        <div class="yn-qp-meta">
          <div><span>Full Marks</span><b>: ${totalMarks}</b></div>
          <div><span>Sec-A / Sec-B</span><b>: ${objMarks} + ${subjMarks}</b></div>
          <div><span>Time</span><b>: ${this.escHtml(timeStr)}</b></div>
        </div>
      </div>
      ${stuMeta ? `
        <div class="yn-qp-stubar">
          <span><b>Name:</b> ${this.escHtml(stuMeta.name)}</span>
          <span><b>Roll No:</b> ${this.escHtml(stuMeta.admNo)}</span>
          <span><b>OMR Sr:</b> ${this.escHtml(stuMeta._serialCode || "")}</span>
          <span><b>Date:</b> ${this.escHtml(this.formatDateText(exam.date))}</span>
        </div>
      ` : ""}
      ${cfg.instructions ? `<div class="yn-qp-instr"><b>निर्देश : </b>${this.escHtml(cfg.instructions)}</div>` : ""}
    `;
  },

  /* =========================================================================
     TEMPLATE 3: PAPER-SAVER ECO 2-UP HALF-PAGE (A4 LANDSCAPE + SCISSOR CUT)
     Saves 50% Photocopy Cost — 2 Copies Side-by-Side per A4 Landscape Sheet
     ========================================================================= */
  buildEco2UpHalfCard(exam, cfg, setName, questionsList, stuMeta = null, pageData = null, pageLabel = "") {
    const inst = window.EduSaaS?.tenantMeta || {};
    const instName = cfg.runByText || inst.name || "COACHING INSTITUTE";
    const totalQ = questionsList.length;
    const totalMarks = Number(exam.totalMarks || totalQ || 50);
    const timeMin = Number(exam.durationMin || 45);
    const smartCols = cfg.smartOptionCols !== false;

    let pageObj = pageData;
    if (!pageObj || (!pageObj.flow && !Array.isArray(pageObj[0]))) {
      const items = Array.isArray(pageData) ? pageData : questionsList.map((q, i) => ({ q, qNo: i + 1 }));
      const halfIdx = Math.ceil(items.length / 2);
      pageObj = { flow: "col", cols: [items.slice(0, halfIdx), items.slice(halfIdx)] };
    }

    return `
      <div class="yn-eco2-half">
        <div class="yn-eco2-head">
          <div class="yn-eco2-hleft">
            <div class="yn-eco2-inst">${this.escHtml(instName)}</div>
            <div class="yn-eco2-sub">${this.escHtml(exam.name)} · <b>${this.escHtml(exam.subject)}</b></div>
          </div>
          <div class="yn-eco2-hright">
            <span class="yn-eco2-set">SET ${this.escHtml(setName)}</span>
            <span class="yn-eco2-meta">${totalQ}Q · ${totalMarks}M · ${timeMin}m</span>
          </div>
        </div>
        <div class="yn-eco2-stubar">
          <span><b>Name:</b> ${stuMeta ? this.escHtml(stuMeta.name) : "______________________"}</span>
          <span><b>Roll:</b> ${stuMeta ? this.escHtml(stuMeta.admNo) : "________"}</span>
          <span><b>Date:</b> ${this.escHtml(this.formatDateText(exam.date) || "________")}</span>
        </div>
        ${this.renderQuestionBodyHtml(pageObj, 2, smartCols, true, "eco2")}
        <div class="yn-eco2-foot">
          <span>${this.escHtml(cfg.addressText || "ALL THE BEST")}</span>
          <span>${this.escHtml(pageLabel || "Eco 2-Up Copy")}</span>
        </div>
      </div>
    `;
  },

  buildEco2UpHtml(exam, cfg, setName, questionsList, stuMeta = null, isLastSet = true, rightPair = null) {
    const inst = window.EduSaaS?.tenantMeta || {};
    const instName = cfg.runByText || inst.name || "COACHING INSTITUTE";
    const smartCols = cfg.smartOptionCols !== false;
    const columnFlow = cfg.columnFlow === "row" ? "row" : "col";

    const buildHalfChrome = (qs, sc, sm) => ({
      h: `
        <div class="yn-eco2-head">
          <div class="yn-eco2-hleft">
            <div class="yn-eco2-inst">${this.escHtml(instName)}</div>
            <div class="yn-eco2-sub">${this.escHtml(exam.name)} · <b>${this.escHtml(exam.subject)}</b></div>
          </div>
          <div class="yn-eco2-hright">
            <span class="yn-eco2-set">SET ${this.escHtml(sc)}</span>
            <span class="yn-eco2-meta">${qs.length}Q · ${Number(exam.totalMarks || qs.length || 50)}M · ${Number(exam.durationMin || 45)}m</span>
          </div>
        </div>
        <div class="yn-eco2-stubar">
          <span><b>Name:</b> ${sm ? this.escHtml(sm.name) : "______________________"}</span>
          <span><b>Roll:</b> ${sm ? this.escHtml(sm.admNo) : "________"}</span>
          <span><b>Date:</b> ${this.escHtml(this.formatDateText(exam.date) || "________")}</span>
        </div>
      `,
      f: `<div class="yn-eco2-foot"><span>${this.escHtml(cfg.addressText || "ALL THE BEST")}</span><span>Page 1</span></div>`
    });

    const leftChrome = buildHalfChrome(questionsList, setName, stuMeta);
    const leftLive = this.measureMcqLayoutLive({
      templateId: "eco_2up",
      sheetClass: "yn-eco2-half",
      bodyMode: "eco2",
      header1Html: leftChrome.h,
      headerNextHtml: leftChrome.h,
      footerHtml: leftChrome.f,
      questionsList,
      numCols: 2,
      smartCols,
      isCompact: true
    });
    const leftPages = this.paginateQuestionsLayout(questionsList, 160, 2, smartCols, true, 158, columnFlow, leftLive);

    const rightQs = rightPair ? rightPair.questionsList : questionsList;
    const rightSet = rightPair ? rightPair.setName : setName;
    const rightStu = rightPair ? rightPair.stuMeta : stuMeta;
    let rightPages = leftPages;
    if (rightPair && rightQs !== questionsList) {
      const rightChrome = buildHalfChrome(rightQs, rightSet, rightStu);
      const rightLive = this.measureMcqLayoutLive({
        templateId: "eco_2up",
        sheetClass: "yn-eco2-half",
        bodyMode: "eco2",
        header1Html: rightChrome.h,
        headerNextHtml: rightChrome.h,
        footerHtml: rightChrome.f,
        questionsList: rightQs,
        numCols: 2,
        smartCols,
        isCompact: true
      });
      rightPages = this.paginateQuestionsLayout(rightQs, 160, 2, smartCols, true, 158, columnFlow, rightLive);
    }

    const maxPages = Math.max(leftPages.length, rightPages.length, 1);
    const hasItems = (pg) => pg && (pg.flow === "row" ? pg.rows.length > 0 : (pg.cols[0].length > 0 || pg.cols[1].length > 0));

    const chunks = [];
    for (let p = 0; p < maxPages; p++) {
      const isVeryLast = isLastSet && p === maxPages - 1;
      const lPg = leftPages[p] || null;
      const rPg = rightPages[p] || null;
      const pLbl = maxPages > 1 ? `Page ${p + 1}/${maxPages}` : "50% Paper-Saver Copy";

      chunks.push(`
        <div class="yn-eco2-sheet" style="page-break-after:${isVeryLast ? "auto" : "always"};break-after:${isVeryLast ? "auto" : "page"};">
          ${hasItems(lPg)
            ? this.buildEco2UpHalfCard(exam, cfg, setName, questionsList, stuMeta, lPg, pLbl)
            : `<div class="yn-eco2-half yn-eco2-empty"></div>`}
          <div class="yn-cut-line"><span>✂ CUT HERE ✂</span></div>
          ${hasItems(rPg)
            ? this.buildEco2UpHalfCard(exam, cfg, rightSet, rightQs, rightStu, rPg, pLbl)
            : `<div class="yn-eco2-half yn-eco2-empty"></div>`}
        </div>
      `);
    }
    return chunks.join("");
  },

  /* =========================================================================
     TEMPLATE 4: PAPER-SAVER ECO ULTRA-COMPACT 3-COLUMN (A4 PORTRAIT)
     ========================================================================= */
  buildEco3ColHtml(exam, cfg, setName, questionsList, stuMeta = null, isLastSet = true) {
    const inst = window.EduSaaS?.tenantMeta || {};
    const instName = cfg.runByText || inst.name || "COACHING INSTITUTE";
    const totalQ = questionsList.length;
    const totalMarks = Number(exam.totalMarks || totalQ || 50);
    const timeMin = Number(exam.durationMin || 45);
    const smartCols = cfg.smartOptionCols !== false;
    const columnFlow = cfg.columnFlow === "row" ? "row" : "col";

    const head1Html = `
      <div class="yn-eco3-head">
        <div>
          <div class="yn-eco3-inst">${this.escHtml(instName)} — <span style="font-weight:700;">${this.escHtml(cfg.headerText || "WEEKLY TEST")}</span></div>
          <div class="yn-eco3-meta">${this.escHtml(exam.name)} · <b>${this.escHtml(exam.subject)}</b> · Total Qs: <b>${totalQ}</b> · Marks: <b>${totalMarks}</b> · Time: <b>${timeMin} Min</b></div>
        </div>
        <div class="yn-eco3-setbox">SET ${this.escHtml(setName)}</div>
      </div>
      <div class="yn-eco2-stubar" style="margin-bottom:5px;">
        <span><b>Name:</b> ${stuMeta ? this.escHtml(stuMeta.name) : "___________________________"}</span>
        <span><b>Roll:</b> ${stuMeta ? this.escHtml(stuMeta.admNo) : "___________"}</span>
        <span><b>OMR Sr:</b> ${stuMeta ? this.escHtml(stuMeta._serialCode || "") : "_______"}</span>
        <span><b>Date:</b> ${this.escHtml(this.formatDateText(exam.date) || "________")}</span>
      </div>
    `;
    const headNextHtml = `
      <div class="yn-bseb-runhead" style="margin-bottom:5px;">
        <span><b>${this.escHtml(instName)}</b> · ${this.escHtml(exam.subject)}</span>
        <span><b>SET-${this.escHtml(setName)} (Page 2)</b></span>
      </div>
    `;
    const footHtml = `
      <div class="yn-bseb-runfoot" style="margin-top:6px;">
        <span>${this.escHtml(cfg.addressText || "★ ALL THE BEST ★")}</span>
        <span>Eco 3-Column · Page 1/1</span>
      </div>
    `;

    const liveMetrics = this.measureMcqLayoutLive({
      templateId: "eco_3col",
      sheetClass: "yn-qp-sheet yn-eco3-sheet",
      bodyMode: "eco3",
      header1Html: head1Html,
      headerNextHtml: headNextHtml,
      footerHtml: footHtml,
      questionsList,
      numCols: 3,
      smartCols,
      isCompact: true
    });
    const qPages = this.paginateQuestionsLayout(questionsList, 244, 3, smartCols, true, 228, columnFlow, liveMetrics);

    return qPages.map((pageObj, pIdx) => {
      const isVeryLast = isLastSet && pIdx === qPages.length - 1;
      return `
        <div class="yn-qp-sheet yn-eco3-sheet" style="page-break-after:${isVeryLast ? "auto" : "always"};break-after:${isVeryLast ? "auto" : "page"};">
          <div class="yn-qp-wm" style="font-size:280px;">${this.escHtml(setName)}</div>
          ${pIdx === 0 ? head1Html : `
            <div class="yn-bseb-runhead" style="margin-bottom:5px;">
              <span><b>${this.escHtml(instName)}</b> · ${this.escHtml(exam.subject)}</span>
              <span><b>SET-${this.escHtml(setName)} (Page ${pIdx + 1}/${qPages.length})</b></span>
            </div>
          `}
          ${this.renderQuestionBodyHtml(pageObj, 3, smartCols, true, "eco3")}
          <div class="yn-bseb-runfoot" style="margin-top:6px;">
            <span>${this.escHtml(cfg.addressText || "★ ALL THE BEST ★")}</span>
            <span>Eco 3-Column · Page ${pIdx + 1}/${qPages.length}</span>
          </div>
        </div>
      `;
    }).join("");
  },

  /* =========================================================================
     TEMPLATE 5: CLASSIC OFFICIAL 2-COLUMN A4 (UPGRADED WITH MATH & SMART OPTS)
     ========================================================================= */
  buildClassic2ColHtml(exam, cfg, setName, questionsList, stuMeta = null, isLastSet = true) {
    const totalQ = questionsList.length;
    const totalMarks = Number(exam.totalMarks || totalQ || 100);
    const timeMin = Number(exam.durationMin || 60);
    const smartCols = cfg.smartOptionCols !== false;
    const columnFlow = cfg.columnFlow === "row" ? "row" : "col";

    const head1Html = `
      <div class="yn-qp-head">
        <div class="yn-qp-setwrap">
          <div class="yn-qp-setlbl">SET CODE</div>
          <div class="yn-qp-setbox">${this.escHtml(setName)}</div>
        </div>
        <div class="yn-qp-center">
          <div class="yn-qp-title">${this.escHtml(cfg.headerText)}</div>
          <div class="yn-qp-orn"><span></span><i>◆</i><span></span></div>
          <div class="yn-qp-pill">MULTIPLE CHOICE QUESTIONS (MCQ)</div>
          <div class="yn-qp-submeta">${this.escHtml(exam.name)} • ${this.escHtml(exam.subject)}</div>
        </div>
        <div class="yn-qp-meta">
          <div><span>Total Questions</span><b>: ${totalQ}</b></div>
          <div><span>Total Marks</span><b>: ${totalMarks}</b></div>
          <div><span>Time Allowed</span><b>: ${timeMin} Minutes</b></div>
        </div>
      </div>
      ${(cfg.runByText || cfg.directorText) ? `
        <div class="yn-qp-credit">
          <span>${cfg.runByText ? `Run By: ${this.escHtml(cfg.runByText)}` : ""}</span>
          <span>${cfg.directorText ? `Director: ${this.escHtml(cfg.directorText)}` : ""}</span>
        </div>
      ` : ""}
      ${stuMeta ? `
        <div class="yn-qp-stubar">
          <span><b>Name:</b> ${this.escHtml(stuMeta.name)}</span>
          <span><b>Roll No:</b> ${this.escHtml(stuMeta.admNo)}</span>
          <span><b>OMR Sr:</b> ${this.escHtml(stuMeta._serialCode || "")}</span>
          <span><b>Date:</b> ${this.escHtml(this.formatDateText(exam.date))}</span>
        </div>
      ` : ""}
      <div class="yn-qp-instr"><b>Instructions : </b>${this.escHtml(cfg.instructions || "Each question carries 1 mark. Choose the correct option (A / B / C / D) and darken your answer on the OMR sheet.")}</div>
    `;
    const headNextHtml = `
      <div class="yn-qp-minihead">
        <span>${this.escHtml(exam.name || "")}${exam.subject ? ` — ${this.escHtml(exam.subject)}` : ""}</span>
        <b>SET CODE : ${this.escHtml(setName)}</b>
      </div>
    `;
    const footText = String(cfg.addressText || "").trim();
    const footHtml = `<div class="yn-qp-footer">${footText ? this.escHtml(footText) : "★ ALL THE BEST ★"}</div>`;

    const liveMetrics = this.measureMcqLayoutLive({
      templateId: "classic_2col",
      sheetClass: "yn-qp-sheet",
      bodyMode: "standard",
      header1Html: head1Html,
      headerNextHtml: headNextHtml,
      footerHtml: footHtml,
      questionsList,
      numCols: 2,
      smartCols,
      isCompact: false
    });
    const qPages = this.paginateQuestionsLayout(questionsList, 244, 2, smartCols, false, 204, columnFlow, liveMetrics);

    return qPages.map((pageObj, pIdx) => {
      const isVeryLast = isLastSet && pIdx === qPages.length - 1;
      return `
        <div class="yn-qp-sheet" style="page-break-after:${isVeryLast ? "auto" : "always"};break-after:${isVeryLast ? "auto" : "page"};">
          <div class="yn-qp-wm">${this.escHtml(setName)}</div>
          ${cfg.sideWatermark ? `<div class="yn-qp-vleft">${this.escHtml(cfg.sideWatermark)}</div><div class="yn-qp-vright">${this.escHtml(cfg.sideWatermark)}</div>` : ""}

          ${pIdx === 0 ? head1Html : `
            <div class="yn-qp-minihead">
              <span>${this.escHtml(exam.name)} — ${this.escHtml(exam.subject)}</span>
              <b>SET CODE : ${this.escHtml(setName)} (Page ${pIdx + 1})</b>
            </div>
          `}

          ${this.renderQuestionBodyHtml(pageObj, 2, smartCols, false, "standard")}
          ${footHtml}
        </div>
      `;
    }).join("");
  },

  /* Unified Dispatcher */
  buildPaperHtml(exam, cfg, setName, questionsList, subjectiveList = [], stuMeta = null, isLastSet = true, rightPair = null) {
    const tpl = cfg.templateId || (exam.examPattern === "mixed" ? "mixed_board" : "bseb_booklet");
    if (tpl === "bseb_booklet") return this.buildBsebBookletHtml(exam, cfg, setName, questionsList, stuMeta, isLastSet);
    if (tpl === "mixed_board") return this.buildMixedBoardHtml(exam, cfg, setName, questionsList, subjectiveList, stuMeta, isLastSet);
    if (tpl === "eco_2up") return this.buildEco2UpHtml(exam, cfg, setName, questionsList, stuMeta, isLastSet, rightPair);
    if (tpl === "eco_3col") return this.buildEco3ColHtml(exam, cfg, setName, questionsList, stuMeta, isLastSet);
    return this.buildClassic2ColHtml(exam, cfg, setName, questionsList, stuMeta, isLastSet);
  },

  /* Unified Print & Preview Stylesheet (Portrait A4 & Landscape A4 for Eco 2-Up) */
  getPaperStyles(templateId = "bseb_booklet") {
    const isLandscape = templateId === "eco_2up";
    return `
      <style>
        @page { size: ${isLandscape ? "A4 landscape" : "A4 portrait"}; margin: ${isLandscape ? "4mm" : "5mm"}; }
        @media print {
          body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; background: #fff !important; }
        }
        .yn-mono { font-family: 'JetBrains Mono', ui-monospace, monospace; font-variant-numeric: tabular-nums; }
        /* Math Formatting Primitives */
        .yn-frac { display: inline-flex; flex-direction: column; align-items: center; vertical-align: middle; line-height: 1.05; margin: 0 2px; font-size: 0.88em; }
        .yn-fnum { border-bottom: 1px solid currentColor; padding: 0 3px 1px; }
        .yn-fden { padding: 1px 3px 0; }
        .yn-sqrt { display: inline-flex; align-items: baseline; }
        .yn-rad { border-top: 1px solid currentColor; padding: 0 2px; margin-left: 1px; }
        .yn-q-fig { margin: 4px 0 4px 18px; }
        .yn-q-fig img { display: block; max-width: 92%; height: auto; border: 1px solid #cbd5e1; border-radius: 3px; padding: 2px; background: #fff; }

        /* Base Portrait A4 Sheet (Safe hardware print margins so outer border NEVER cuts) */
        .yn-qp-sheet {
          position: relative; width: 196mm; min-height: 282mm;
          margin: 0 auto 10px auto; padding: 7.5mm 8.5mm 8.5mm 8.5mm;
          box-sizing: border-box; border: 1.6px solid #000; background: #fff; color: #000;
          font-family: 'DM Sans', 'Noto Sans Devanagari', Arial, sans-serif;
          -webkit-font-smoothing: antialiased; text-rendering: geometricPrecision;
          overflow: hidden; display: flex; flex-direction: column;
        }
        @media print { .yn-qp-sheet { margin: 6mm auto 0 auto !important; } }
        .yn-qp-wm {
          position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
          font-size: 380px; font-weight: 900; color: rgba(0,0,0,0.065); pointer-events: none; user-select: none; z-index: 0;
        }
        .yn-qp-vleft, .yn-qp-vright {
          position: absolute; top: 50%; font-size: 9.5px; font-weight: 700; letter-spacing: 2px;
          color: rgba(0,0,0,0.28); white-space: nowrap; pointer-events: none; z-index: 1; text-transform: uppercase;
        }
        .yn-qp-vleft { left: 2mm; transform: translate(-42%, -50%) rotate(-90deg); }
        .yn-qp-vright { right: 2mm; transform: translate(42%, -50%) rotate(90deg); }

        /* Shared Question & Smart Options Grid (Crisp border-based divider never vanishes in PDF/print) */
        .yn-qp-body { position: relative; z-index: 2; flex: 1; display: grid; grid-template-columns: minmax(0, 1fr) 2px minmax(0, 1fr); gap: 8.5px; padding-bottom: 5px; }
        .yn-qp-divider { width: 0; border-left: 1.25px solid #000; align-self: stretch; justify-self: center; }
        .yn-qp-col { display: flex; flex-direction: column; gap: 6.5px; padding-bottom: 2px; }
        .yn-qp-q { font-size: 10.6px; line-height: 1.4; padding-bottom: 1.5px; break-inside: avoid; }
        .yn-qp-q-compact { font-size: 8.7px; line-height: 1.28; padding-bottom: 1px; }
        .yn-qp-qline { display: flex; gap: 4px; margin-bottom: 2px; }
        .yn-qp-qnum { font-weight: 800; min-width: 18px; font-variant-numeric: tabular-nums; }
        .yn-qp-q-compact .yn-qp-qnum { min-width: 14px; }
        .yn-qp-qtxt { font-weight: 600; flex: 1; word-break: break-word; }
        .yn-qp-opts { display: grid; gap: 1.8px 7px; padding-left: 20px; font-size: 10.2px; }
        .yn-qp-q-compact .yn-qp-opts { padding-left: 14px; font-size: 8.3px; gap: 1px 4px; }
        .yn-opts-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
        .yn-opts-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .yn-opts-1 { grid-template-columns: 1fr; }
        .yn-opt-tag { font-weight: 700; }

        /* Classic Board Press Header & Meta (Zero Overflow, Crisp B&W Offset Aesthetic) */
        .yn-qp-head { position: relative; z-index: 2; display: grid; grid-template-columns: 74px minmax(0, 1fr) 184px; gap: 10px; align-items: center; padding-bottom: 7px; border-bottom: 1.6px solid #000; margin-bottom: 7px; }
        .yn-qp-setlbl { font-size: 9.5px; font-weight: 800; text-align: center; letter-spacing: .5px; margin-bottom: 3px; }
        .yn-qp-setbox { width: 68px; height: 68px; margin: 0 auto; background: #fff; color: #000; border: 2.8px solid #000; display: flex; align-items: center; justify-content: center; font-size: 46px; font-weight: 900; line-height: 1; }
        .yn-qp-center { text-align: center; padding-top: 1px; }
        .yn-qp-title { font-family: 'Plus Jakarta Sans', 'DM Sans', Arial, sans-serif; font-size: 25px; font-weight: 900; letter-spacing: .6px; line-height: 1.08; text-transform: uppercase; }
        .yn-qp-orn { display: flex; align-items: center; justify-content: center; gap: 8px; margin: 5px auto 6px; max-width: 248px; }
        .yn-qp-orn span { flex: 1; height: 1.8px; background: #000; }
        .yn-qp-orn i { font-style: normal; font-size: 10px; line-height: 1; }
        .yn-qp-pill { display: inline-block; background: #000; color: #fff; font-size: 10px; font-weight: 800; padding: 3.5px 15px; border-radius: 999px; letter-spacing: .5px; }
        .yn-qp-submeta { font-size: 10px; font-weight: 700; margin-top: 4px; color: #111; }
        .yn-qp-meta { border: 1.3px solid #000; border-radius: 4px; padding: 5px 8px; font-size: 10px; line-height: 1.62; font-variant-numeric: tabular-nums; box-sizing: border-box; }
        .yn-qp-meta > div { display: flex; justify-content: space-between; align-items: center; gap: 6px; white-space: nowrap; }
        .yn-qp-credit { position: relative; z-index: 2; display: flex; justify-content: space-between; font-size: 10.5px; font-weight: 800; margin: 2px 0 5px; }
        .yn-qp-stubar { position: relative; z-index: 2; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6px; border: 1.1px solid #000; background: #f8fafc; border-radius: 3px; padding: 4px 8px; font-size: 10px; margin-bottom: 5px; }
        .yn-qp-instr { position: relative; z-index: 2; border: 1.3px solid #000; border-radius: 4px; padding: 6px 10px; font-size: 10.2px; line-height: 1.42; margin-bottom: 8px; }
        .yn-qp-minihead { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: center; border-bottom: 1.4px solid #000; padding-bottom: 4px; margin-bottom: 8px; font-size: 11px; font-weight: 700; }
        .yn-qp-footer { position: relative; z-index: 2; border-top: 1.35px solid #000; margin-top: auto; padding-top: 5px; text-align: center; font-size: 11.5px; font-weight: 800; letter-spacing: .8px; }

        /* 1. AUTHENTIC BSEB BOOKLET COVER & RUNNING BARS */
        .yn-bseb-cover { border: 2.5px double #000; padding: 10mm 11mm; }
        .yn-bseb-toprow { display: grid; grid-template-columns: 115px 1fr 78px; gap: 10px; align-items: stretch; margin-bottom: 14px; }
        .yn-bseb-codebox { border: 1.5px solid #000; text-align: center; display: flex; flex-direction: column; justify-content: center; padding: 5px; }
        .yn-bseb-c-lbl { font-size: 8.5px; font-weight: 800; letter-spacing: .3px; border-bottom: 1px solid #000; padding-bottom: 3px; margin-bottom: 4px; }
        .yn-bseb-c-val { font-family: 'JetBrains Mono', monospace; font-size: 20px; font-weight: 900; }
        .yn-bseb-serial-wrap { border: 1.5px solid #000; padding: 6px 8px; display: flex; flex-direction: column; justify-content: center; align-items: center; }
        .yn-bseb-s-lbl { font-size: 9px; font-weight: 800; margin-bottom: 5px; text-align: center; }
        .yn-bseb-digit-row { display: inline-flex; gap: 0; }
        .yn-bseb-digit-row span {
          width: 21px; height: 24px; border: 1.2px solid #000; border-right: none;
          display: inline-flex; align-items: center; justify-content: center;
          font-family: 'JetBrains Mono', monospace; font-size: 13px; font-weight: 900;
        }
        .yn-bseb-digit-row span:last-child { border-right: 1.2px solid #000; }
        .yn-bseb-setcard { border: 2px solid #000; display: flex; flex-direction: column; overflow: hidden; }
        .yn-bseb-set-top { background: #fff; color: #000; font-size: 9px; font-weight: 900; text-align: center; padding: 2px 4px; border-bottom: 1.5px solid #000; }
        .yn-bseb-set-big { flex: 1; background: #000; color: #fff; font-size: 38px; font-weight: 900; display: flex; align-items: center; justify-content: center; line-height: 1; }
        .yn-setcard-sm { width: 58px; min-height: 56px; }
        .yn-setcard-sm .yn-bseb-set-big { font-size: 30px; }
        .yn-bseb-brand { text-align: center; border-top: 2px solid #000; border-bottom: 2px solid #000; padding: 14px 8px; margin-bottom: 14px; }
        .yn-bseb-logo { width: 54px; height: 54px; object-fit: contain; margin: 0 auto 6px; display: block; }
        .yn-bseb-inst { font-family: Georgia, 'Times New Roman', serif; font-size: 22px; font-weight: 900; text-transform: uppercase; letter-spacing: .4px; }
        .yn-bseb-exam { font-size: 14px; font-weight: 800; margin-top: 4px; letter-spacing: .5px; text-transform: uppercase; }
        .yn-bseb-subband { display: inline-flex; gap: 8px; font-size: 12px; font-weight: 700; margin-top: 6px; padding: 4px 12px; border: 1.2px solid #000; background: #f8fafc; }
        .yn-bseb-stats { display: grid; grid-template-columns: repeat(3, 1fr); border: 1.5px solid #000; margin-bottom: 14px; font-variant-numeric: tabular-nums; }
        .yn-bseb-stats > div { padding: 7px 10px; border-right: 1px solid #000; border-bottom: 1px solid #000; display: flex; justify-content: space-between; font-size: 11px; }
        .yn-bseb-stats > div:nth-child(3n) { border-right: none; }
        .yn-bseb-stats > div:nth-child(n+4) { border-bottom: none; }
        .yn-bseb-candbox { border: 1.5px solid #000; padding: 10px 12px; margin-bottom: 14px; background: #fafafa; }
        .yn-bseb-cand-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .yn-bseb-clbl { font-size: 11px; font-weight: 800; }
        .yn-bseb-fillline { flex: 1; min-width: 110px; border-bottom: 1.2px dotted #000; font-size: 12px; font-weight: 800; padding: 0 4px 2px; min-height: 18px; }
        .yn-bseb-instr-box { border: 1.5px solid #000; padding: 11px 14px; flex: 1; }
        .yn-bseb-instr-title { text-align: center; font-size: 12px; font-weight: 900; border-bottom: 1.5px solid #000; padding-bottom: 5px; margin-bottom: 9px; letter-spacing: .4px; }
        .yn-bseb-instr-list { margin: 0; padding-left: 18px; font-size: 11.2px; line-height: 1.62; }
        .yn-bseb-instr-list li { margin-bottom: 6px; }
        .yn-bseb-signrow { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; margin-top: 22px; margin-bottom: 12px; }
        .yn-bseb-signslot { text-align: center; font-size: 10.5px; font-weight: 700; }
        .yn-bseb-signline { border-bottom: 1.2px solid #000; height: 26px; margin-bottom: 4px; }
        .yn-bseb-cover-foot { display: flex; justify-content: space-between; align-items: center; border-top: 2px solid #000; padding-top: 6px; font-size: 10px; font-weight: 900; letter-spacing: .4px; }
        .yn-bseb-runhead { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: center; border-bottom: 1.5px solid #000; padding-bottom: 4px; margin-bottom: 7px; font-size: 10.5px; }
        .yn-bseb-runfoot { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: center; border-top: 1.25px solid #000; margin-top: auto; padding-top: 5px; font-size: 10px; font-weight: 700; }
        .yn-bseb-compact-head { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: center; gap: 10px; border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 7px; }
        .yn-bseb-c-inst { font-family: Georgia, serif; font-size: 17px; font-weight: 900; text-transform: uppercase; }
        .yn-bseb-c-sub { font-size: 11.5px; font-weight: 700; margin-top: 2px; }
        .yn-bseb-c-meta { font-size: 10.5px; margin-top: 2px; }
        .yn-rough-title { text-align: center; font-size: 14px; font-weight: 900; letter-spacing: 1px; margin: 8px 0; padding: 6px; border: 1.5px solid #000; background: #f8fafc; }
        .yn-rough-box { flex: 1; border: 1.2px dashed #64748b; margin-bottom: 10px; }

        /* 2. MIXED BOARD EXAM (SECTION-A OBJECTIVE + SECTION-B SUBJECTIVE) */
        .yn-mixed-head { position: relative; z-index: 2; display: grid; grid-template-columns: 60px 1fr 165px; gap: 10px; align-items: center; border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 6px; }
        .yn-mixed-center { text-align: center; }
        .yn-mixed-inst { display: inline-flex; align-items: center; gap: 6px; font-family: Georgia, serif; font-size: 18px; font-weight: 900; text-transform: uppercase; }
        .yn-mixed-logo { width: 28px; height: 28px; object-fit: contain; }
        .yn-mixed-title { font-size: 12.5px; font-weight: 800; margin-top: 2px; }
        .yn-mixed-sub { font-size: 10px; font-weight: 600; margin-top: 2px; color: #1e293b; }
        .yn-sec-banner { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: center; background: #000; color: #fff; padding: 5px 10px; font-size: 11px; font-weight: 800; letter-spacing: .3px; margin-bottom: 7px; }
        .yn-subsec-head { border-bottom: 1.5px solid #000; padding-bottom: 4px; margin-bottom: 8px; font-size: 12px; }
        .yn-subsec-note { font-size: 10.5px; font-style: italic; margin-top: 2px; color: #1e293b; }
        .yn-subj-list { display: flex; flex-direction: column; gap: 10px; padding-bottom: 6px; }
        .yn-subj-q { font-size: 11.4px; line-height: 1.52; padding-bottom: 2px; break-inside: avoid; }
        .yn-subj-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
        .yn-subj-main { display: flex; gap: 6px; flex: 1; }
        .yn-subj-num { font-weight: 800; min-width: 20px; font-variant-numeric: tabular-nums; }
        .yn-subj-txt { font-weight: 600; flex: 1; }
        .yn-subj-marks { font-family: 'JetBrains Mono', monospace; font-size: 10.5px; font-weight: 800; white-space: nowrap; }
        .yn-subj-or { text-align: center; margin: 4px 0; font-size: 10px; font-weight: 900; letter-spacing: .8px; position: relative; }
        .yn-subj-or span { background: #fff; padding: 0 8px; border: 1px solid #000; }

        /* 3. PAPER-SAVER ECO 2-UP LANDSCAPE (2 HALF-PAGES + SCISSOR CUT-LINE) */
        .yn-eco2-sheet {
          width: 286mm; min-height: 196mm; margin: 0 auto 10px auto;
          display: grid; grid-template-columns: 1fr 16px 1fr; gap: 0;
          background: #fff; color: #000; box-sizing: border-box;
          font-family: 'DM Sans', 'Noto Sans Devanagari', Arial, sans-serif;
        }
        @media print { .yn-eco2-sheet { margin: 5mm auto 0 auto !important; } }
        .yn-eco2-half {
          border: 1.3px solid #000; padding: 5mm 5.5mm; display: flex; flex-direction: column;
          box-sizing: border-box; min-height: 194mm; overflow: hidden;
        }
        .yn-eco2-empty { border: 1px dashed #cbd5e1; }
        .yn-cut-line {
          position: relative; display: flex; align-items: center; justify-content: center;
          border-left: 1.5px dashed #000; margin-left: 7px;
        }
        .yn-cut-line span {
          writing-mode: vertical-rl; transform: rotate(180deg);
          background: #fff; padding: 6px 0; font-size: 8.5px; font-weight: 800; letter-spacing: 1.2px;
        }
        .yn-eco2-head { display: flex; justify-content: space-between; align-items: center; border-bottom: 1.5px solid #000; padding-bottom: 4px; margin-bottom: 4px; gap: 6px; }
        .yn-eco2-inst { font-size: 12px; font-weight: 900; text-transform: uppercase; line-height: 1.1; }
        .yn-eco2-sub { font-size: 9.5px; margin-top: 1px; }
        .yn-eco2-hright { text-align: right; display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
        .yn-eco2-set { background: #000; color: #fff; font-size: 10px; font-weight: 900; padding: 2px 7px; }
        .yn-eco2-meta { font-size: 8.5px; font-weight: 700; font-variant-numeric: tabular-nums; }
        .yn-eco2-stubar { display: flex; justify-content: space-between; gap: 6px; font-size: 8.5px; border: 1px solid #000; padding: 2.5px 6px; margin-bottom: 5px; background: #f8fafc; }
        .yn-eco2-grid { flex: 1; display: grid; grid-template-columns: minmax(0, 1fr) 2px minmax(0, 1fr); gap: 6px; }
        .yn-eco2-col { display: flex; flex-direction: column; gap: 4.5px; }
        .yn-eco2-foot { border-top: 1.2px solid #000; margin-top: auto; padding-top: 3px; display: flex; justify-content: space-between; font-size: 8.5px; font-weight: 700; }

        /* 4. PAPER-SAVER ECO 3-COLUMN PORTRAIT */
        .yn-eco3-sheet { padding: 6mm 6.5mm; }
        .yn-eco3-head { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: center; border-bottom: 1.6px solid #000; padding-bottom: 4px; margin-bottom: 4px; gap: 8px; }
        .yn-eco3-inst { font-size: 13.5px; font-weight: 900; text-transform: uppercase; }
        .yn-eco3-meta { font-size: 9.5px; margin-top: 2px; }
        .yn-eco3-setbox { background: #000; color: #fff; font-size: 13px; font-weight: 900; padding: 4px 10px; white-space: nowrap; }
        .yn-eco3-body { position: relative; z-index: 2; flex: 1; display: grid; grid-template-columns: minmax(0, 1fr) 2px minmax(0, 1fr) 2px minmax(0, 1fr); gap: 6px; }
        .yn-eco3-col { display: flex; flex-direction: column; gap: 4px; }

        /* LEFT-TO-RIGHT ROW-ALIGNED SEQUENCE LAYOUTS (1|2, 3|4, 5|6 ...) */
        .yn-qp-body-rows { position: relative; z-index: 2; flex: 1; display: flex; flex-direction: column; gap: 6px; padding-bottom: 4px; }
        .yn-qp-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: 19px; align-items: start; break-inside: avoid; }
        .yn-eco2-rows { position: relative; flex: 1; display: flex; flex-direction: column; gap: 4.5px; }
        .yn-eco2-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: 13px; align-items: start; break-inside: avoid; }
        .yn-eco3-rows { position: relative; z-index: 2; flex: 1; display: flex; flex-direction: column; gap: 4px; }
        .yn-eco3-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); column-gap: 13px; align-items: start; break-inside: avoid; }
        .yn-row-vline { position: absolute; top: 0; bottom: 0; width: 0; border-left: 1.25px solid #000; pointer-events: none; z-index: 1; }
      </style>
    `;
  }
};
if (typeof root !== "undefined") root.YouNexPaperEngine = YouNexPaperEngine;
if (typeof module !== "undefined" && module.exports) module.exports = YouNexPaperEngine;
})(typeof window !== "undefined" ? window : globalThis);
