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
    const isFullBleed = /omr-a4-page|omr-full-a4-sheet|yn-qp-sheet|yn-eco2-sheet|yn-pdf-sheet|bsb-sheet|bsb-port-rot-page/i.test(bodyHtml);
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

    const explicitRegex = /(?:^|\s)(omr-a4-page|omr-full-a4-sheet|yn-qp-sheet|yn-eco2-sheet|yn-pdf-sheet|bsb-sheet|bsb-port-rot-page|a4-page-break)(?:\s|$)/i;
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
    shouldGatePdfDownload
  };
});
