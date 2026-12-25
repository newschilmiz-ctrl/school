/* ============================================================================
   YOUNEX PRINT VIEWER — PURE DECOUPLED UTILITIES
   (modules/print-viewer-utils.js)
   Works in both browser (window.YouNexPrintViewerUtils) and Node (tests).
   ============================================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.YouNexPrintViewerUtils = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const A4_MM = {
    portrait: { w: 210, h: 297 },
    landscape: { w: 297, h: 210 }
  };
  const MM_TO_PX = 96 / 25.4;

  function detectDocumentMeta(html) {
    const raw = String(html || "");
    const { styleHtml, bodyHtml } = extractStyleAndBody(raw);
    const isFullBleed = /omr-a4-page|omr-full-a4-sheet|yn-qp-sheet|yn-eco2-sheet|yn-pdf-sheet|yn-cert-sheet|bsb-sheet|bsb-port-rot-page/i.test(bodyHtml);
    const isPortraitRotated = /bsb-port-rot-page|data-bsb-print="portrait-rotated"/i.test(bodyHtml);
    const bodyHasLandscape = /data-bsb-layout="landscape"|bsb-sheet\s+is-land|bsb-ruled-sheet\s+is-land|yn-eco2-sheet/i.test(bodyHtml);
    const styleHasLandscape = /@page\s*\{[^}]*size:\s*(?:A4\s+landscape|297mm\s+210mm)/i.test(styleHtml);
    const isLandscape = !isPortraitRotated && (bodyHasLandscape || styleHasLandscape);
    const orientation = isLandscape ? "landscape" : "portrait";
    const defaultMarginMm = isFullBleed ? 0 : 9;
    return {
      orientation,
      isFullBleed,
      isPortraitRotated,
      defaultMarginMm,
      pageMm: A4_MM[orientation]
    };
  }

  function extractStyleAndBody(html) {
    const raw = String(html || "");
    const styles = [];
    const bodyHtml = raw.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, (match) => {
      styles.push(match);
      return "";
    }).trim();
    return {
      styleHtml: styles.join("\n"),
      bodyHtml
    };
  }

  function detectDocTypeLabel(title, html) {
    const hay = `${title || ""} ${String(html || "").slice(0, 1200)}`.toLowerCase();
    if (/omr-a4-page|omr-full-a4-sheet|\bomr\b/.test(hay)) return "OMR Sheet";
    if (/bsb-sheet|booklet/.test(hay)) return "Exam Booklet";
    if (/answer\s*key/.test(hay)) return "Answer Key";
    if (/yn-eco2-sheet|yn-qp-sheet|question\s*paper/.test(hay)) return "Question Paper";
    if (/hall\s*pack|seating/.test(hay)) return "Hall Pack";
    if (/id-qr-slot|student\s*id|id-card/.test(hay)) return "ID Cards";
    if (/admit\s*card|admit-qr-slot/.test(hay)) return "Admit Cards";
    if (/progress\s*report|report\s*card|marksheet/.test(hay)) return "Report Card";
    if (/certificate/.test(hay)) return "Certificate";
    if (/poster|admissions\s*open/.test(hay)) return "Poster";
    if (/fee\s*receipt|receipt/.test(hay)) return "Fee Receipt";
    if (/admission\s*form|confirmation\s*letter/.test(hay)) return "Admission Doc";
    if (/notice|timetable/.test(hay)) return "Notice";
    return "A4 Document";
  }

  function findClosingDivIndex(html, openStart) {
    const tagRe = /<\/?div\b[^>]*>/gi;
    tagRe.lastIndex = openStart;
    let depth = 0;
    let match;
    while ((match = tagRe.exec(html)) !== null) {
      if (match[0].startsWith("</")) {
        depth--;
        if (depth === 0) {
          return match.index + match[0].length;
        }
      } else if (!match[0].endsWith("/>")) {
        depth++;
      }
    }
    return -1;
  }

  function splitByTopLevelClass(bodyHtml, classRegex) {
    const pages = [];
    const openRe = /<div\b[^>]*class="([^"]*)"[^>]*>/gi;
    let cursor = 0;
    let match;
    while ((match = openRe.exec(bodyHtml)) !== null) {
      if (match.index < cursor) continue;
      if (!classRegex.test(match[1])) continue;
      const end = findClosingDivIndex(bodyHtml, match.index);
      if (end === -1) break;
      pages.push(bodyHtml.slice(match.index, end));
      cursor = end;
      openRe.lastIndex = end;
    }
    return pages;
  }

  function splitHtmlIntoPages(bodyHtml) {
    const raw = String(bodyHtml || "").trim();
    if (!raw) return [""];

    const explicitRegex = /(?:^|\s)(omr-a4-page|omr-full-a4-sheet|yn-qp-sheet|yn-eco2-sheet|yn-pdf-sheet|yn-cert-sheet|bsb-sheet|bsb-port-rot-page|a4-page-break)(?:\s|$)/i;
    const explicitPages = splitByTopLevelClass(raw, explicitRegex);
    if (explicitPages.length > 0) {
      return explicitPages;
    }

    // Also support explicit CSS page-break divs when no sheet class exists
    const breakParts = raw
      .split(/<div[^>]*style="[^"]*page-break-after\s*:\s*always[^"]*"[^>]*>\s*<\/div>/i)
      .map(s => s.trim())
      .filter(Boolean);
    if (breakParts.length > 1) return breakParts;

    return [raw];
  }

  function computeViewerZoom(containerWidth, containerHeight, orientation = "portrait", mode = "fit-width") {
    const dims = A4_MM[orientation === "landscape" ? "landscape" : "portrait"];
    const pageW = dims.w * MM_TO_PX;
    const pageH = dims.h * MM_TO_PX;
    const safeW = Math.max(240, Number(containerWidth || 800));
    const safeH = Math.max(240, Number(containerHeight || 600));

    if (mode === "fit-width") {
      const pad = safeW < 520 ? 20 : 48;
      const s = (safeW - pad) / pageW;
      return Math.max(0.28, Math.min(1.05, Number(s.toFixed(3))));
    }
    if (mode === "fit-page") {
      const padX = safeW < 520 ? 20 : 48;
      const padY = 40;
      const sx = (safeW - padX) / pageW;
      const sy = (safeH - padY) / pageH;
      return Math.max(0.25, Math.min(1.35, Number(Math.min(sx, sy).toFixed(3))));
    }
    const numeric = Number(mode);
    if (Number.isFinite(numeric) && numeric > 0) {
      const pct = numeric > 3 ? numeric / 100 : numeric;
      return Math.max(0.25, Math.min(2.25, Number(pct.toFixed(3))));
    }
    return 1;
  }

  function clampPage(page, totalPages) {
    const max = Math.max(1, Number(totalPages || 1));
    const n = Math.floor(Number(page || 1));
    if (!Number.isFinite(n) || n < 1) return 1;
    if (n > max) return max;
    return n;
  }

  function sanitizeDocTitle(title, fallback = "YouNex_Document") {
    const cleaned = String(title || fallback)
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 90);
    return cleaned || fallback;
  }

  function buildPrintPageCss({ orientation = "portrait", marginMm = 0 } = {}) {
    const isLand = orientation === "landscape";
    const m = Math.max(0, Math.min(25, Number(marginMm) || 0));
    const size = isLand ? "A4 landscape" : "A4 portrait";
    const widthMm = isLand ? 297 : 210;
    return `
      @page { size: ${size}; margin: ${m}mm !important; }
      @media print {
        html, body {
          width: ${widthMm - (m * 2)}mm !important;
          margin: 0 auto !important;
          padding: 0 !important;
          background: #ffffff !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .ynpv-print-page {
          width: 100% !important;
          page-break-after: always;
          break-after: page;
          box-sizing: border-box;
        }
        .ynpv-print-page:last-child {
          page-break-after: auto;
          break-after: auto;
        }
      }
    `;
  }

  function formatRecentPrintEntry({ title, docType, pages = 1, orientation = "portrait", ts = Date.now() }) {
    return {
      title: sanitizeDocTitle(title, "Untitled Document"),
      docType: String(docType || "A4 Document").slice(0, 40),
      pages: Math.max(1, Math.floor(Number(pages) || 1)),
      orientation: orientation === "landscape" ? "landscape" : "portrait",
      ts: Number(ts) || Date.now()
    };
  }

  function appendRecentPrint(existingList, entry, maxItems = 8) {
    const list = Array.isArray(existingList) ? existingList : [];
    const safe = formatRecentPrintEntry(entry || {});
    const filtered = list.filter(item => !(item && item.title === safe.title && item.docType === safe.docType));
    return [safe, ...filtered].slice(0, Math.max(1, maxItems));
  }

  function shouldGatePdfDownload(opts = {}, hasViewer = false) {
    if (!hasViewer) return false;
    if (opts && (opts.bypassViewer === true || opts.directDownload === true)) {
      return false;
    }
    return true;
  }

  function normalizeLayoutMode(mode) {
    const m = String(mode || "1up").toLowerCase();
    if (m === "2up_copy" || m === "2in1_copy" || m === "copy2") return "2up_copy";
    if (m === "2up_seq" || m === "2in1_seq" || m === "2up" || m === "seq2") return "2up_seq";
    return "1up";
  }

  function normalizeDuplexMode(mode) {
    const m = String(mode || "off").toLowerCase();
    if (m === "long" || m === "long-edge" || m === "book") return "long";
    if (m === "short" || m === "short-edge" || m === "notepad" || m === "tablet") return "short";
    return "off";
  }

  function normalizeDuplexPass(pass) {
    const p = String(pass || "all").toLowerCase();
    if (p === "odd" || p === "front" || p === "fronts") return "odd";
    if (p === "even_rev" || p === "back" || p === "backs" || p === "even") return "even_rev";
    return "all";
  }

  function getImposedOrientation(sourceOrientation = "portrait", layoutMode = "1up") {
    const src = sourceOrientation === "landscape" ? "landscape" : "portrait";
    const lm = normalizeLayoutMode(layoutMode);
    if (lm === "1up") return src;
    return src === "portrait" ? "landscape" : "portrait";
  }

  function buildTwoUpPairs(pages = [], layoutMode = "2up_seq") {
    const list = Array.isArray(pages) && pages.length ? pages : [""];
    const lm = normalizeLayoutMode(layoutMode);
    if (lm === "2up_copy") {
      return list.map((html, idx) => ({
        sheetIndex: idx,
        leftHtml: html,
        rightHtml: html,
        leftLabel: `P${idx + 1}`,
        rightLabel: `P${idx + 1}`,
        thumbLabel: list.length > 1 ? `P${idx + 1}×2` : "1×2",
        isBlankRight: false,
        isCopyPair: true
      }));
    }
    const pairs = [];
    for (let i = 0; i < list.length; i += 2) {
      const hasRight = i + 1 < list.length;
      pairs.push({
        sheetIndex: pairs.length,
        leftHtml: list[i],
        rightHtml: hasRight ? list[i + 1] : "",
        leftLabel: `P${i + 1}`,
        rightLabel: hasRight ? `P${i + 2}` : "Blank",
        thumbLabel: hasRight ? `${i + 1}-${i + 2}` : `${i + 1}`,
        isBlankRight: !hasRight,
        isCopyPair: false
      });
    }
    return pairs;
  }

  function getDuplexBindEdge(orientation = "portrait", side = "front", duplexMode = "off") {
    const dm = normalizeDuplexMode(duplexMode);
    if (dm === "off") return "none";
    const isLand = orientation === "landscape";
    const isFront = side === "front";
    // Long edge of A4 is 297mm (left/right on Portrait, top/bottom on Landscape).
    if ((dm === "long" && !isLand) || (dm === "short" && isLand)) {
      return isFront ? "left" : "right";
    }
    return isFront ? "top" : "bottom";
  }

  function computeDuplexSheetPlan(logicalSheetCount, duplexMode = "off", orientation = "portrait") {
    const count = Math.max(1, Math.floor(Number(logicalSheetCount) || 1));
    const dm = normalizeDuplexMode(duplexMode);
    if (dm === "off") {
      const sides = [];
      for (let i = 0; i < count; i++) {
        sides.push({
          index: i,
          sheetNum: i + 1,
          side: "front",
          flipMode: "off",
          isBlank: false,
          bindEdge: "none"
        });
      }
      return {
        logicalSheets: count,
        paddedSheets: count,
        physicalPapers: count,
        hasBlankBack: false,
        sides
      };
    }

    const paddedSheets = count % 2 === 1 ? count + 1 : count;
    const physicalPapers = paddedSheets / 2;
    const hasBlankBack = paddedSheets > count;
    const sides = [];
    for (let i = 0; i < paddedSheets; i++) {
      const isFront = i % 2 === 0;
      const side = isFront ? "front" : "back";
      sides.push({
        index: i,
        sheetNum: Math.floor(i / 2) + 1,
        side,
        flipMode: dm,
        isBlank: i >= count,
        bindEdge: getDuplexBindEdge(orientation, side, dm)
      });
    }
    return {
      logicalSheets: count,
      paddedSheets,
      physicalPapers,
      hasBlankBack,
      sides
    };
  }

  function selectDuplexPassIndices(totalSides, passMode = "all") {
    const n = Math.max(0, Math.floor(Number(totalSides) || 0));
    const pass = normalizeDuplexPass(passMode);
    const out = [];
    if (pass === "odd") {
      for (let i = 0; i < n; i += 2) out.push(i);
      return out;
    }
    if (pass === "even_rev") {
      for (let i = 1; i < n; i += 2) out.push(i);
      return out.reverse();
    }
    for (let i = 0; i < n; i++) out.push(i);
    return out;
  }

  function computePrintSummary({ sourcePages = 1, layoutMode = "1up", duplexMode = "off", sourceOrientation = "portrait" } = {}) {
    const src = Math.max(1, Math.floor(Number(sourcePages) || 1));
    const lm = normalizeLayoutMode(layoutMode);
    const dm = normalizeDuplexMode(duplexMode);
    const orientation = getImposedOrientation(sourceOrientation, lm);

    let logicalSheets = src;
    if (lm === "2up_seq") {
      logicalSheets = Math.ceil(src / 2);
    } else if (lm === "2up_copy") {
      // Each sheet carries 2 identical copies of one page.
      logicalSheets = src;
    }

    const plan = computeDuplexSheetPlan(logicalSheets, dm, orientation);
    const baselinePapers = lm === "2up_copy" ? src * 2 : src;
    const rawSaved = baselinePapers > 0 ? Math.round(((baselinePapers - plan.physicalPapers) / baselinePapers) * 100) : 0;

    return {
      sourcePages: src,
      layoutMode: lm,
      duplexMode: dm,
      orientation,
      logicalSheets: plan.logicalSheets,
      paddedSheets: plan.paddedSheets,
      physicalPapers: plan.physicalPapers,
      hasBlankBack: plan.hasBlankBack,
      paperSavedPct: Math.max(0, rawSaved)
    };
  }

  function wrapTwoUpSheetHtml({
    leftHtml = "",
    rightHtml = "",
    sourceOrientation = "portrait",
    isBlankRight = false,
    isCopyPair = false,
    innerMarginMm = 0
  } = {}) {
    const isSrcLand = sourceOrientation === "landscape";
    const srcW = isSrcLand ? 297 : 210;
    const srcH = isSrcLand ? 210 : 297;
    // Scale 0.678 fits ISO A4 cleanly inside half-A4 (148.5 × 210 mm) with balanced outer breathing room
    const scale = 0.678;
    const scaledW = (srcW * scale).toFixed(2);
    const scaledH = (srcH * scale).toFixed(2);
    const padCss = innerMarginMm > 0 ? `padding:${innerMarginMm}mm;` : "";
    const cutText = isCopyPair ? "✂ CUT HERE" : "FOLD / 2-IN-1";
    const cutClass = isCopyPair ? "ynpv-2up-cut is-cut" : "ynpv-2up-cut is-fold";
    const stackClass = isSrcLand ? "ynpv-2up-sheet is-stacked" : "ynpv-2up-sheet is-side";

    const renderSlot = (content, isBlank, label) => {
      if (isBlank) {
        return `<div class="ynpv-2up-slot is-blank"><span class="ynpv-2up-blank-note">Blank Half Page</span></div>`;
      }
      return `
        <div class="ynpv-2up-slot" data-slot="${label}">
          <div class="ynpv-2up-scaler" style="width:${scaledW}mm;height:${scaledH}mm;">
            <div class="ynpv-2up-inner" style="width:${srcW}mm;min-height:${srcH}mm;transform:scale(${scale});transform-origin:top left;${padCss}">
              ${content}
            </div>
          </div>
        </div>
      `;
    };

    return `
      <div class="${stackClass}">
        ${renderSlot(leftHtml, false, "left")}
        <div class="${cutClass}" aria-hidden="true"><span>${cutText}</span></div>
        ${renderSlot(rightHtml, isBlankRight, "right")}
      </div>
    `;
  }

  function getPrintOutputOrientation(logicalOrientation = "portrait", rotateToPortrait90 = false) {
    const logic = logicalOrientation === "landscape" ? "landscape" : "portrait";
    if (logic === "landscape" && rotateToPortrait90) return "portrait";
    return logic;
  }

  function wrapPortraitRotatedSheetHtml(innerLandscapeHtml = "", scale = 0.955) {
    const safeScale = Math.max(0.8, Math.min(1, Number(scale) || 0.955));
    return `
      <div class="ynpv-port-rot-page" data-ynpv-rot90="1">
        <div class="ynpv-port-rot-inner" style="transform:rotate(90deg) scale(${safeScale});transform-origin:center center;">
          ${innerLandscapeHtml}
        </div>
      </div>
    `;
  }

  return {
    A4_MM,
    MM_TO_PX,
    detectDocumentMeta,
    extractStyleAndBody,
    detectDocTypeLabel,
    splitHtmlIntoPages,
    computeViewerZoom,
    clampPage,
    sanitizeDocTitle,
    buildPrintPageCss,
    formatRecentPrintEntry,
    appendRecentPrint,
    shouldGatePdfDownload,
    normalizeLayoutMode,
    normalizeDuplexMode,
    normalizeDuplexPass,
    getImposedOrientation,
    buildTwoUpPairs,
    getDuplexBindEdge,
    computeDuplexSheetPlan,
    selectDuplexPassIndices,
    computePrintSummary,
    wrapTwoUpSheetHtml,
    getPrintOutputOrientation,
    wrapPortraitRotatedSheetHtml
  };
});
