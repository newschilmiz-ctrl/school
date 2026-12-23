/* ============================================================================
   YOUNEX EMBEDDED A4 PRINT & PDF VIEWER (modules/print-viewer.js)
   Screenshot-faithful dark-canvas A4 previewer for OMR, Question Papers,
   Booklets, ID Cards, Admit Cards, Receipts, Certificates, and Notices.
   Supports:
   - Modal mode (YouNexPrintViewer.open) — hooked into EduSaaS.printA4()
   - Inline embedded mode (YouNexPrintViewer.mount) — used in Print Center
   - Exact Portrait/Landscape A4 proportions, zoom (Fit Width/Page/50–150%),
     page thumbnails rail, live page counter, clean isolated iframe print,
     Ultra-HD PDF download (via YouNexPdfEngine), and mobile Web Share API.
   ============================================================================ */

window.YouNexPrintViewer = {
  RECENT_KEY: "yn_recent_prints_v1",
  _modalState: null,
  _inlineInstances: new WeakMap(),

  getUtils() {
    return window.YouNexPrintViewerUtils;
  },

  esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  },

  getRecentPrints() {
    try {
      const parsed = JSON.parse(localStorage.getItem(this.RECENT_KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  },

  saveRecentPrint(entry) {
    try {
      const U = this.getUtils();
      const next = U ? U.appendRecentPrint(this.getRecentPrints(), entry, 8) : [entry];
      localStorage.setItem(this.RECENT_KEY, JSON.stringify(next));
    } catch (_) {}
  },

  hydrateQrSlots(rootEl) {
    if (!rootEl || typeof window.QRCode !== "function") return;
    const slots = rootEl.querySelectorAll("[data-qr], .id-qr-slot, .admit-qr-slot");
    slots.forEach((slot) => {
      if (slot.dataset.ynQrDone === "1") return;
      const text = slot.dataset.qr;
      if (!text) return;
      try {
        slot.innerHTML = "";
        const cs = window.getComputedStyle(slot);
        const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
        const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
        const innerW = (slot.clientWidth || 0) - padX;
        const innerH = (slot.clientHeight || 0) - padY;
        const rawInner = innerW > 0 && innerH > 0 ? Math.min(innerW, innerH) : (innerW || innerH || 38);
        const size = Math.max(28, Math.min(88, Math.round(rawInner) || 38));
        new window.QRCode(slot, {
          text,
          width: size,
          height: size,
          correctLevel: window.QRCode.CorrectLevel?.M || 0
        });
        slot.dataset.ynQrDone = "1";
      } catch (_) {}
    });
  },

  buildScopedStyle(styleHtml, scopeClass) {
    if (!styleHtml) return "";
    // Inject stylesheet rules safely scoped under the viewer document host
    const rawCss = styleHtml
      .replace(/<style\b[^>]*>/gi, "")
      .replace(/<\/style>/gi, "")
      .replace(/@page\s*\{[^}]*\}/gi, "")
      .replace(/@media\s+print\s*\{[\s\S]*?\}\s*\}/gi, "");
    if (!rawCss.trim()) return "";
    return `<style data-ynpv-scoped="1">${rawCss}</style>`;
  },

  createInstanceState(hostEl, options = {}) {
    const U = this.getUtils();
    const rawHtml = String(options.html || "");
    const meta = U.detectDocumentMeta(rawHtml);
    const { styleHtml, bodyHtml } = U.extractStyleAndBody(rawHtml);
    const rawPages = U.splitHtmlIntoPages(bodyHtml);
    const isNativeTwoUp = /yn-eco2-sheet/i.test(bodyHtml);
    const title = U.sanitizeDocTitle(options.title || "YouNex Document");
    const docType = options.docType || U.detectDocTypeLabel(title, rawHtml);
    const isModal = Boolean(options.isModal);

    const layoutMode = isNativeTwoUp ? "1up" : U.normalizeLayoutMode(options.layoutMode || "1up");
    const duplexMode = U.normalizeDuplexMode(options.duplexMode || "off");
    const duplexPass = duplexMode === "off" ? "all" : U.normalizeDuplexPass(options.duplexPass || "all");
    const effectiveOrientation = U.getImposedOrientation(meta.orientation, layoutMode);
    const defaultZoom = options.zoomMode || (window.innerWidth < 768 ? "fit-width" : (effectiveOrientation === "landscape" ? "fit-page" : "fit-width"));

    const state = {
      hostEl,
      isModal,
      hideImpositionControls: Boolean(options.hideImpositionControls),
      rawHtml,
      styleHtml,
      bodyHtml,
      rawPages,
      isNativeTwoUp,
      sourceOrientation: meta.orientation,
      orientation: effectiveOrientation,
      isFullBleed: meta.isFullBleed,
      marginMm: typeof options.marginMm === "number" ? options.marginMm : meta.defaultMarginMm,
      layoutMode,
      duplexMode,
      duplexPass,
      rotateToPortrait90: options.rotateToPortrait90 !== undefined ? Boolean(options.rotateToPortrait90) : true,
      previewRotated90: Boolean(options.previewRotated90),
      pages: rawPages,
      sheetMeta: [],
      totalPages: Math.max(1, rawPages.length),
      currentPage: 1,
      title,
      docType,
      zoomMode: defaultZoom,
      scale: 0.75,
      sidebarOpen: !options.compact && window.innerWidth >= 900 && rawPages.length > 1,
      isFullscreen: false,
      onDownloadPdf: typeof options.onDownloadPdf === "function" ? options.onDownloadPdf : null,
      onOptionsChange: typeof options.onOptionsChange === "function" ? options.onOptionsChange : null,
      onClose: typeof options.onClose === "function" ? options.onClose : null,
      observers: [],
      keyHandler: null,
      resizeObs: null,
      uid: "ynpv_" + Math.random().toString(36).slice(2, 9)
    };
    this.recomputeSheets(state);
    return state;
  },

  recomputeSheets(state) {
    const U = this.getUtils();
    const isTwoUp = !state.isNativeTwoUp && state.layoutMode !== "1up";
    const logicalOrientation = U.getImposedOrientation(state.sourceOrientation, isTwoUp ? state.layoutMode : "1up");
    const shouldRotatePrint = logicalOrientation === "landscape" && Boolean(state.rotateToPortrait90);
    const shouldRotatePreview = shouldRotatePrint && Boolean(state.previewRotated90);
    state.logicalOrientation = logicalOrientation;
    state.shouldRotatePrint = shouldRotatePrint;
    state.shouldRotatePreview = shouldRotatePreview;
    state.outputOrientation = U.getPrintOutputOrientation(logicalOrientation, shouldRotatePrint);
    // Viewer canvas orientation switches to portrait only when previewing 90° rotated physical sheet
    state.orientation = shouldRotatePreview ? "portrait" : logicalOrientation;

    let logicalSheets = [];
    if (isTwoUp) {
      const pairs = U.buildTwoUpPairs(state.rawPages, state.layoutMode);
      logicalSheets = pairs.map((pair) => {
        const inner = U.wrapTwoUpSheetHtml({
          leftHtml: pair.leftHtml,
          rightHtml: pair.rightHtml,
          sourceOrientation: state.sourceOrientation,
          isBlankRight: pair.isBlankRight,
          isCopyPair: pair.isCopyPair,
          innerMarginMm: state.isFullBleed ? 0 : state.marginMm
        });
        return {
          html: shouldRotatePreview ? U.wrapPortraitRotatedSheetHtml(inner, 0.955) : inner,
          rawSheetHtml: inner,
          thumbLabel: pair.thumbLabel,
          isCopyPair: pair.isCopyPair,
          isTwoUp: true
        };
      });
    } else {
      logicalSheets = state.rawPages.map((html, idx) => ({
        html: shouldRotatePreview ? U.wrapPortraitRotatedSheetHtml(html, 0.955) : html,
        rawSheetHtml: html,
        thumbLabel: `${idx + 1}`,
        isCopyPair: false,
        isTwoUp: false
      }));
    }

    const plan = U.computeDuplexSheetPlan(logicalSheets.length, state.duplexMode, state.outputOrientation);
    const activePass = state.duplexMode === "off" ? "all" : state.duplexPass;
    const indices = U.selectDuplexPassIndices(plan.paddedSheets, activePass);

    const renderedPages = [];
    const sheetMeta = [];
    indices.forEach((idx, outIdx) => {
      const sideInfo = plan.sides[idx];
      const logical = logicalSheets[idx] || null;
      const isBlankBack = !logical || sideInfo.isBlank;
      const html = isBlankBack
        ? `<div class="ynpv-blank-back" data-blank-back="1"><div class="ynpv-blank-back-note">Intentional Blank Back Page<span>Kept empty for Duplex Sheet ${sideInfo.sheetNum}</span></div></div>`
        : logical.html;
      renderedPages.push(html);
      sheetMeta.push({
        displayNum: outIdx + 1,
        logicalIndex: idx,
        sheetNum: sideInfo.sheetNum,
        side: sideInfo.side,
        flipMode: sideInfo.flipMode,
        bindEdge: sideInfo.bindEdge,
        isBlankBack,
        isTwoUp: Boolean(logical && logical.isTwoUp),
        isCopyPair: Boolean(logical && logical.isCopyPair),
        isRotated90: Boolean(shouldRotatePreview && !isBlankBack),
        thumbLabel: state.duplexMode !== "off"
          ? `S${sideInfo.sheetNum} ${sideInfo.side === "front" ? "F" : "B"}`
          : (logical ? logical.thumbLabel : String(idx + 1)),
        thumbSub: isBlankBack
          ? "Blank"
          : (state.duplexMode !== "off"
            ? `${sideInfo.side === "front" ? "Front" : "Back"}${logical && logical.isTwoUp ? ` (${logical.thumbLabel})` : ""}`
            : `Page ${idx + 1}`)
      });
    });

    state.pages = renderedPages.length ? renderedPages : [""];
    state.sheetMeta = sheetMeta;
    state.totalPages = state.pages.length;
    state.currentPage = U.clampPage(state.currentPage || 1, state.totalPages);
    state.plan = plan;
    state.summary = U.computePrintSummary({
      sourcePages: state.rawPages.length,
      layoutMode: isTwoUp ? state.layoutMode : "1up",
      duplexMode: state.duplexMode,
      sourceOrientation: state.sourceOrientation
    });
    state.summary.rotateToPortrait90 = shouldRotatePrint;
    state.summary.outputOrientation = state.outputOrientation;
  },

  formatStatusText(state) {
    const s = state.summary || { sourcePages: state.rawPages.length, logicalSheets: state.totalPages, physicalPapers: state.totalPages, paperSavedPct: 0 };
    const orientTxt = state.shouldRotatePrint
      ? "90° on A4 Portrait (Booklet Print)"
      : (state.orientation === "landscape" ? "A4 Landscape (297 × 210 mm)" : "A4 Portrait (210 × 297 mm)");
    const layoutTxt = state.isNativeTwoUp
      ? "Native 2-in-1"
      : (state.layoutMode === "2up_copy" ? "2-in-1 Cut Copies" : (state.layoutMode === "2up_seq" ? "2-in-1 Sequential" : (state.isFullBleed ? "Full-Bleed 0mm" : `${state.marginMm}mm Margin`)));
    const duplexTxt = state.duplexMode === "long"
      ? " · Duplex Long-Edge"
      : (state.duplexMode === "short" ? " · Duplex Short-Edge" : "");
    const passTxt = state.duplexMode !== "off" && state.duplexPass === "odd"
      ? " (Front Pass)"
      : (state.duplexMode !== "off" && state.duplexPass === "even_rev" ? " (Back Pass Rev)" : "");
    const saveTxt = s.paperSavedPct > 0 ? ` · ${s.paperSavedPct}% saved` : "";
    const countTxt = s.physicalPapers !== s.sourcePages
      ? ` · ${s.sourcePages}p → ${s.physicalPapers} sheet${s.physicalPapers === 1 ? "" : "s"}`
      : ` · ${s.physicalPapers} sheet${s.physicalPapers === 1 ? "" : "s"}`;
    return `${state.docType} · ${orientTxt} · ${layoutTxt}${duplexTxt}${passTxt}${countTxt}${saveTxt}`;
  },

  rerenderKeepingShell(state, notify = true) {
    this.cleanupState(state);
    this.recomputeSheets(state);
    if (state.layoutMode !== "1up" && state.zoomMode === "fit-width" && window.innerWidth >= 900) {
      state.zoomMode = "fit-page";
    }
    this.renderShell(state);
    if (notify && state.onOptionsChange) {
      try {
        state.onOptionsChange({
          layoutMode: state.layoutMode,
          duplexMode: state.duplexMode,
          duplexPass: state.duplexPass,
          rotateToPortrait90: state.rotateToPortrait90,
          previewRotated90: state.previewRotated90,
          summary: state.summary
        });
      } catch (_) {}
    }
  },

  renderShell(state) {
    const U = this.getUtils();
    const pageMm = U.A4_MM[state.orientation];
    const docTitleSafe = this.esc(state.title);
    const docTypeSafe = this.esc(state.docType);
    const canShare = Boolean(navigator.share && navigator.canShare);
    const isTwoUpActive = !state.isNativeTwoUp && state.layoutMode !== "1up";
    const showMargins = !state.isFullBleed && !isTwoUpActive;

    state.hostEl.innerHTML = `
      <div class="ynpv-shell ${state.isModal ? "is-modal" : "is-inline"} ${state.isFullscreen ? "is-fullscreen" : ""}" id="${state.uid}" data-orientation="${state.orientation}" data-layout="${state.layoutMode}" data-duplex="${state.duplexMode}">
        <div class="ynpv-toolbar" role="toolbar" aria-label="Document Print Viewer Toolbar">
          <div class="ynpv-tb-group ynpv-tb-left">
            <button type="button" class="ynpv-btn ${state.sidebarOpen ? "is-active" : ""}" data-act="toggle-sidebar" title="Toggle Pages Sidebar" aria-label="Toggle Pages Sidebar">
              <span class="material-icons-round">view_sidebar</span>
            </button>
            <div class="ynpv-pager" aria-label="Page navigation">
              <button type="button" class="ynpv-btn ynpv-btn-sm" data-act="prev-page" title="Previous Page" aria-label="Previous Page">
                <span class="material-icons-round">keyboard_arrow_up</span>
              </button>
              <input type="number" min="1" max="${state.totalPages}" value="${state.currentPage}" class="ynpv-page-input" data-role="page-input" aria-label="Current Page" />
              <span class="ynpv-page-total">of ${state.totalPages}</span>
              <button type="button" class="ynpv-btn ynpv-btn-sm" data-act="next-page" title="Next Page" aria-label="Next Page">
                <span class="material-icons-round">keyboard_arrow_down</span>
              </button>
            </div>
            <div class="ynpv-doc-meta" title="${docTitleSafe}">
              <span class="ynpv-doc-type">${docTypeSafe}</span>
              <span class="ynpv-doc-title">${docTitleSafe}</span>
            </div>
          </div>

          <div class="ynpv-tb-group ynpv-tb-center">
            <button type="button" class="ynpv-btn ynpv-btn-sm" data-act="zoom-out" title="Zoom Out" aria-label="Zoom Out">
              <span class="material-icons-round">remove</span>
            </button>
            <select class="ynpv-select" data-role="zoom-select" aria-label="Zoom Level">
              <option value="fit-width" ${state.zoomMode === "fit-width" ? "selected" : ""}>Fit Width</option>
              <option value="fit-page" ${state.zoomMode === "fit-page" ? "selected" : ""}>Fit Page</option>
              <option value="50" ${state.zoomMode === "50" ? "selected" : ""}>50%</option>
              <option value="75" ${state.zoomMode === "75" ? "selected" : ""}>75%</option>
              <option value="90" ${state.zoomMode === "90" ? "selected" : ""}>90%</option>
              <option value="100" ${state.zoomMode === "100" ? "selected" : ""}>100%</option>
              <option value="125" ${state.zoomMode === "125" ? "selected" : ""}>125%</option>
              <option value="150" ${state.zoomMode === "150" ? "selected" : ""}>150%</option>
            </select>
            <button type="button" class="ynpv-btn ynpv-btn-sm" data-act="zoom-in" title="Zoom In" aria-label="Zoom In">
              <span class="material-icons-round">add</span>
            </button>

            ${!state.hideImpositionControls ? (
              !state.isNativeTwoUp ? `
                <select class="ynpv-select ynpv-mode-select ${state.layoutMode !== "1up" ? "is-on" : ""}" data-role="layout-select" title="Page Layout (1-Up or 2-in-1)" aria-label="Page Layout">
                  <option value="1up" ${state.layoutMode === "1up" ? "selected" : ""}>1-Up</option>
                  <option value="2up_copy" ${state.layoutMode === "2up_copy" ? "selected" : ""}>2-in-1 Copy (✂)</option>
                  <option value="2up_seq" ${state.layoutMode === "2up_seq" ? "selected" : ""}>2-in-1 (P1+P2)</option>
                </select>
              ` : `<span class="ynpv-orient-tag">2-in-1</span>`
            ) : ""}

            ${!state.hideImpositionControls ? `
              <select class="ynpv-select ynpv-mode-select ${state.duplexMode !== "off" ? "is-on" : ""}" data-role="duplex-select" title="Duplex Double-Sided Printing" aria-label="Duplex Mode">
                <option value="off" ${state.duplexMode === "off" ? "selected" : ""}>Single-Sided</option>
                <option value="long" ${state.duplexMode === "long" ? "selected" : ""}>Duplex Long</option>
                <option value="short" ${state.duplexMode === "short" ? "selected" : ""}>Duplex Short</option>
              </select>
            ` : ""}

            ${!state.hideImpositionControls && state.duplexMode !== "off" && state.plan?.paddedSheets > 1 ? `
              <select class="ynpv-select ynpv-mode-select is-pass" data-role="pass-select" title="Manual Duplex Pass" aria-label="Duplex Print Pass">
                <option value="all" ${state.duplexPass === "all" ? "selected" : ""}>All Sides</option>
                <option value="odd" ${state.duplexPass === "odd" ? "selected" : ""}>Front Only</option>
                <option value="even_rev" ${state.duplexPass === "even_rev" ? "selected" : ""}>Back (Rev)</option>
              </select>
            ` : ""}

            ${showMargins ? `
              <select class="ynpv-select ynpv-margin-select" data-role="margin-select" title="Page Margin" aria-label="Page Margin">
                <option value="0" ${state.marginMm === 0 ? "selected" : ""}>0mm</option>
                <option value="6" ${state.marginMm === 6 ? "selected" : ""}>6mm</option>
                <option value="9" ${state.marginMm === 9 ? "selected" : ""}>9mm</option>
                <option value="12" ${state.marginMm === 12 ? "selected" : ""}>12mm</option>
              </select>
            ` : `<span class="ynpv-orient-tag">${state.orientation === "landscape" ? "A4 Land" : "A4 Port"}</span>`}
          </div>

          <div class="ynpv-tb-group ynpv-tb-right">
            ${state.shouldRotatePrint ? `
              <button type="button" class="ynpv-btn ${state.previewRotated90 ? "is-active" : ""}" data-act="toggle-rot90-preview" title="${state.previewRotated90 ? "Show Upright Reading Preview" : "Preview 90° Rotated Print Sheet (उत्तरपुस्तिका Style)"}" aria-label="Toggle 90 Degree Print Preview">
                <span class="material-icons-round">rotate_90_degrees_cw</span>
              </button>
            ` : ""}
            <button type="button" class="ynpv-btn" data-act="fullscreen" title="Fullscreen Preview" aria-label="Fullscreen Preview">
              <span class="material-icons-round">${state.isFullscreen ? "fullscreen_exit" : "fullscreen"}</span>
            </button>
            <button type="button" class="ynpv-btn ynpv-btn-primary" data-act="print" title="Print A4" aria-label="Print A4">
              <span class="material-icons-round">print</span>
              <span class="ynpv-btn-lbl">Print</span>
            </button>
            <button type="button" class="ynpv-btn ynpv-btn-teal" data-act="download" title="Download PDF" aria-label="Download PDF">
              <span class="material-icons-round">download</span>
              <span class="ynpv-btn-lbl">PDF</span>
            </button>
            ${canShare ? `
              <button type="button" class="ynpv-btn ynpv-share-btn" data-act="share" title="Share PDF" aria-label="Share PDF">
                <span class="material-icons-round">share</span>
              </button>
            ` : ""}
            ${state.isModal ? `
              <button type="button" class="ynpv-btn ynpv-btn-close" data-act="close" title="Close Viewer (Esc)" aria-label="Close Viewer">
                <span class="material-icons-round">close</span>
              </button>
            ` : ""}
          </div>
        </div>

        <div class="ynpv-workspace">
          <aside class="ynpv-sidebar ${state.sidebarOpen ? "is-open" : ""}" data-role="sidebar" aria-label="Page thumbnails">
            <div class="ynpv-sidebar-head">
              <span>${state.duplexMode !== "off" ? `Sides (${state.totalPages})` : `Pages (${state.totalPages})`}</span>
              <button type="button" class="ynpv-sidebar-close" data-act="toggle-sidebar" aria-label="Close sidebar">
                <span class="material-icons-round" style="font-size:16px;">close</span>
              </button>
            </div>
            <div class="ynpv-thumb-list" data-role="thumb-list">
              ${state.pages.map((_, idx) => {
                const sm = state.sheetMeta[idx] || { thumbLabel: String(idx + 1), thumbSub: `Page ${idx + 1}`, side: "front", isBlankBack: false };
                return `
                  <button type="button" class="ynpv-thumb ${idx + 1 === state.currentPage ? "is-active" : ""} ${sm.side === "back" ? "is-back" : ""}" data-act="jump-page" data-page="${idx + 1}">
                    <div class="ynpv-thumb-paper ${state.orientation === "landscape" ? "is-land" : ""} ${sm.isBlankBack ? "is-blank" : ""}">
                      <span>${this.esc(sm.thumbLabel)}</span>
                    </div>
                    <div class="ynpv-thumb-label">${this.esc(sm.thumbSub)}</div>
                  </button>
                `;
              }).join("")}
            </div>
          </aside>

          <div class="ynpv-stage" data-role="stage" tabindex="0">
            <div class="ynpv-pages-col" data-role="pages-col">
              ${this.buildScopedStyle(state.styleHtml, state.uid)}
              ${state.pages.map((pageHtml, idx) => {
                const sm = state.sheetMeta[idx] || { sheetNum: idx + 1, side: "front", bindEdge: "none", flipMode: "off", isBlankBack: false, isTwoUp: false };
                const padMm = (state.isFullBleed || sm.isTwoUp || sm.isBlankBack) ? 0 : state.marginMm;
                const badgeHtml = state.duplexMode !== "off"
                  ? `<div class="ynpv-duplex-badge is-${sm.side}" aria-hidden="true">
                      <span>Sheet ${sm.sheetNum} · ${sm.side === "front" ? "FRONT" : "BACK"}${sm.isBlankBack ? " (BLANK)" : ""}</span>
                      <span class="ynpv-duplex-flip">${sm.flipMode === "long" ? "Long-Edge Flip" : "Short-Edge Flip"} · Bind ${sm.bindEdge}</span>
                    </div>`
                  : "";
                const rotBadgeHtml = (!state.duplexMode || state.duplexMode === "off") && state.shouldRotatePrint && idx === 0
                  ? `<div class="ynpv-rot-badge" aria-hidden="true">
                      <span class="material-icons-round" style="font-size:13px;">rotate_90_degrees_cw</span>
                      <span>${state.previewRotated90 ? "90° Rotated A4 Portrait Preview (Exact Print Output)" : "Prints 90° Rotated on A4 Portrait (उत्तरपुस्तिका Style)"}</span>
                    </div>`
                  : "";
                const bindClass = sm.bindEdge && sm.bindEdge !== "none" ? `has-bind bind-${sm.bindEdge}` : "";
                return `
                  <div class="ynpv-sheet-wrap">
                    ${badgeHtml || rotBadgeHtml}
                    <div class="ynpv-sheet-outer ${bindClass}" data-page-outer="${idx + 1}">
                      <div class="ynpv-sheet-paper ${(state.isFullBleed || sm.isTwoUp || sm.isBlankBack) ? "is-fullbleed" : ""} ${(sm.isTwoUp || sm.isRotated90) ? "is-two-up" : ""}"
                           data-page-paper="${idx + 1}"
                           style="width:${pageMm.w}mm;min-height:${pageMm.h}mm;height:${(sm.isTwoUp || sm.isBlankBack || sm.isRotated90) ? `${pageMm.h}mm` : "auto"};padding:${padMm}mm;">
                        ${pageHtml}
                      </div>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          </div>
        </div>

        <div class="ynpv-statusbar">
          <span data-role="status-meta">${this.esc(this.formatStatusText(state))}</span>
          <span class="tabular" data-role="zoom-status">100%</span>
        </div>
      </div>
    `;

    // Hydrate QR slots inside rendered pages cleanly
    setTimeout(() => this.hydrateQrSlots(state.hostEl), 30);
    this.applyScale(state);
    this.bindEvents(state);
    this.bindPageObserver(state);
  },

  applyScale(state) {
    const U = this.getUtils();
    const shell = state.hostEl.querySelector(`#${state.uid}`);
    if (!shell) return;
    const stage = shell.querySelector('[data-role="stage"]');
    if (!stage) return;

    const dims = U.A4_MM[state.orientation];
    const baseW = dims.w * U.MM_TO_PX;
    const baseH = dims.h * U.MM_TO_PX;
    const rect = stage.getBoundingClientRect();
    const availW = rect.width || (state.isModal ? window.innerWidth : 800);
    const availH = rect.height || (state.isModal ? window.innerHeight - 100 : 620);
    const scale = U.computeViewerZoom(availW, availH, state.orientation, state.zoomMode);
    state.scale = scale;

    shell.querySelectorAll("[data-page-outer]").forEach((outer) => {
      const paper = outer.querySelector("[data-page-paper]");
      if (!paper) return;
      paper.style.transform = `scale(${scale})`;
      paper.style.transformOrigin = "top left";
      const isFixedHeight = paper.classList.contains("is-two-up") || Boolean(paper.querySelector(".ynpv-blank-back"));
      const actualH = isFixedHeight ? baseH : Math.max(baseH, paper.scrollHeight || baseH);
      outer.style.width = `${Math.round(baseW * scale)}px`;
      outer.style.height = `${Math.round(actualH * scale)}px`;
    });

    const zoomSel = shell.querySelector('[data-role="zoom-select"]');
    if (zoomSel && ["fit-width", "fit-page", "50", "75", "90", "100", "125", "150"].includes(String(state.zoomMode))) {
      zoomSel.value = String(state.zoomMode);
    }
    const statusZoom = shell.querySelector('[data-role="zoom-status"]');
    if (statusZoom) statusZoom.textContent = `${Math.round(scale * 100)}%`;
  },

  setPage(state, targetPage, shouldScroll = true) {
    const U = this.getUtils();
    const next = U.clampPage(targetPage, state.totalPages);
    state.currentPage = next;
    const shell = state.hostEl.querySelector(`#${state.uid}`);
    if (!shell) return;
    const input = shell.querySelector('[data-role="page-input"]');
    if (input) input.value = String(next);
    shell.querySelectorAll(".ynpv-thumb").forEach((btn) => {
      btn.classList.toggle("is-active", Number(btn.dataset.page) === next);
    });
    if (shouldScroll) {
      const outer = shell.querySelector(`[data-page-outer="${next}"]`);
      if (outer) {
        outer.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  },

  bindPageObserver(state) {
    const shell = state.hostEl.querySelector(`#${state.uid}`);
    if (!shell || typeof IntersectionObserver !== "function") return;
    const stage = shell.querySelector('[data-role="stage"]');
    const outers = shell.querySelectorAll("[data-page-outer]");
    if (!stage || outers.length <= 1) return;

    const obs = new IntersectionObserver((entries) => {
      let best = null;
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        if (!best || e.intersectionRatio > best.intersectionRatio) best = e;
      }
      if (best) {
        const pg = Number(best.target.dataset.pageOuter || 1);
        if (pg && pg !== state.currentPage) {
          this.setPage(state, pg, false);
        }
      }
    }, { root: stage, threshold: [0.25, 0.55, 0.85] });

    outers.forEach(o => obs.observe(o));
    state.observers.push(obs);
  },

  bindEvents(state) {
    const shell = state.hostEl.querySelector(`#${state.uid}`);
    if (!shell) return;

    shell.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-act]");
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === "toggle-sidebar") {
        state.sidebarOpen = !state.sidebarOpen;
        shell.querySelector('[data-role="sidebar"]')?.classList.toggle("is-open", state.sidebarOpen);
        btn.classList.toggle("is-active", state.sidebarOpen);
        setTimeout(() => this.applyScale(state), 220);
      } else if (act === "prev-page") {
        this.setPage(state, state.currentPage - 1, true);
      } else if (act === "next-page") {
        this.setPage(state, state.currentPage + 1, true);
      } else if (act === "jump-page") {
        this.setPage(state, Number(btn.dataset.page || 1), true);
        if (window.innerWidth < 840) {
          state.sidebarOpen = false;
          shell.querySelector('[data-role="sidebar"]')?.classList.remove("is-open");
        }
      } else if (act === "zoom-in") {
        const curPct = Math.round(state.scale * 100);
        state.zoomMode = String(Math.min(200, curPct + 15));
        this.applyScale(state);
      } else if (act === "zoom-out") {
        const curPct = Math.round(state.scale * 100);
        state.zoomMode = String(Math.max(30, curPct - 15));
        this.applyScale(state);
      } else if (act === "toggle-rot90-preview") {
        state.previewRotated90 = !state.previewRotated90;
        this.rerenderKeepingShell(state, true);
      } else if (act === "fullscreen") {
        state.isFullscreen = !state.isFullscreen;
        shell.classList.toggle("is-fullscreen", state.isFullscreen);
        const ico = btn.querySelector(".material-icons-round");
        if (ico) ico.textContent = state.isFullscreen ? "fullscreen_exit" : "fullscreen";
        setTimeout(() => this.applyScale(state), 80);
      } else if (act === "print") {
        this.printState(state);
      } else if (act === "download") {
        this.downloadPdfState(state);
      } else if (act === "share") {
        this.sharePdfState(state);
      } else if (act === "close") {
        this.closeModal();
      }
    });

    shell.addEventListener("change", (e) => {
      const target = e.target;
      const U = this.getUtils();
      if (target.dataset.role === "zoom-select") {
        state.zoomMode = target.value;
        this.applyScale(state);
      } else if (target.dataset.role === "layout-select") {
        state.layoutMode = U.normalizeLayoutMode(target.value);
        state.currentPage = 1;
        this.rerenderKeepingShell(state, true);
      } else if (target.dataset.role === "duplex-select") {
        state.duplexMode = U.normalizeDuplexMode(target.value);
        if (state.duplexMode === "off") state.duplexPass = "all";
        state.currentPage = 1;
        this.rerenderKeepingShell(state, true);
      } else if (target.dataset.role === "pass-select") {
        state.duplexPass = U.normalizeDuplexPass(target.value);
        state.currentPage = 1;
        this.rerenderKeepingShell(state, true);
      } else if (target.dataset.role === "margin-select") {
        state.marginMm = Math.max(0, Math.min(25, Number(target.value) || 0));
        shell.querySelectorAll("[data-page-paper]").forEach((paper) => {
          if (!paper.classList.contains("is-two-up")) {
            paper.style.padding = `${state.marginMm}mm`;
          }
        });
        const sb = shell.querySelector('[data-role="status-meta"]');
        if (sb) sb.textContent = this.formatStatusText(state);
        this.applyScale(state);
      } else if (target.dataset.role === "page-input") {
        this.setPage(state, Number(target.value || 1), true);
      }
    });

    if (typeof ResizeObserver === "function") {
      const stage = shell.querySelector('[data-role="stage"]');
      if (stage) {
        const ro = new ResizeObserver(() => this.applyScale(state));
        ro.observe(stage);
        state.resizeObs = ro;
      }
    }

    if (state.isModal) {
      state.keyHandler = (e) => {
        if (e.key === "Escape") {
          this.closeModal();
        } else if (e.key === "ArrowRight" || e.key === "PageDown") {
          if (document.activeElement?.tagName !== "INPUT") this.setPage(state, state.currentPage + 1, true);
        } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
          if (document.activeElement?.tagName !== "INPUT") this.setPage(state, state.currentPage - 1, true);
        }
      };
      document.addEventListener("keydown", state.keyHandler);
    }
  },

  cleanupState(state) {
    if (!state) return;
    if (Array.isArray(state.observers)) {
      state.observers.forEach(o => { try { o.disconnect(); } catch (_) {} });
      state.observers = [];
    }
    if (state.resizeObs) {
      try { state.resizeObs.disconnect(); } catch (_) {}
      state.resizeObs = null;
    }
    if (state.keyHandler) {
      document.removeEventListener("keydown", state.keyHandler);
      state.keyHandler = null;
    }
  },

  collectFontLinksHtml() {
    const links = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
      .map(el => el.getAttribute("href"))
      .filter(Boolean)
      .map(href => `<link rel="stylesheet" href="${this.esc(href)}">`);
    return links.join("\n");
  },

  getHydratedPagesHtml(state, opts = {}) {
    const unwrapRot90 = Boolean(opts.unwrapRot90);
    const shell = state.hostEl.querySelector(`#${state.uid}`);
    if (!shell) return state.pages;
    return Array.from(shell.querySelectorAll("[data-page-paper]")).map((p) => {
      if (unwrapRot90) {
        const inner = p.querySelector(".ynpv-port-rot-inner");
        if (inner) return inner.innerHTML;
      }
      return p.innerHTML;
    });
  },

  getTwoUpPrintCss() {
    return `
      .ynpv-2up-sheet {
        position: relative;
        display: flex;
        align-items: stretch;
        justify-content: center;
        background: #ffffff;
        box-sizing: border-box;
        overflow: hidden;
      }
      .ynpv-2up-sheet.is-side {
        flex-direction: row;
        width: 297mm;
        height: 210mm;
      }
      .ynpv-2up-sheet.is-stacked {
        flex-direction: column;
        width: 210mm;
        height: 297mm;
      }
      .ynpv-2up-slot {
        flex: 1 1 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        background: #ffffff;
        box-sizing: border-box;
      }
      .ynpv-2up-scaler {
        position: relative;
        overflow: hidden;
        flex-shrink: 0;
      }
      .ynpv-2up-inner {
        box-sizing: border-box;
        background: #ffffff;
      }
      .ynpv-2up-cut {
        position: relative;
        flex: 0 0 0;
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 4;
      }
      .ynpv-2up-sheet.is-side .ynpv-2up-cut {
        border-left: 1px dashed #64748b;
        margin: 4mm 0;
      }
      .ynpv-2up-sheet.is-side .ynpv-2up-cut.is-fold {
        border-left: 1px dashed #cbd5e1;
      }
      .ynpv-2up-sheet.is-stacked .ynpv-2up-cut {
        border-top: 1px dashed #64748b;
        margin: 0 4mm;
      }
      .ynpv-2up-cut span {
        position: absolute;
        background: #ffffff;
        color: #475569;
        font: 700 8px/1 'IBM Plex Sans', sans-serif;
        letter-spacing: 0.06em;
        padding: 3px 5px;
        white-space: nowrap;
      }
      .ynpv-2up-sheet.is-side .ynpv-2up-cut span {
        transform: rotate(-90deg);
      }
      .ynpv-2up-blank-note,
      .ynpv-blank-back-note {
        display: none !important;
      }
      .ynpv-blank-back {
        width: 100%;
        height: 100%;
        background: #ffffff;
      }
      .ynpv-port-rot-page {
        width: 210mm;
        height: 297mm;
        box-sizing: border-box;
        background: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        position: relative;
        overflow: hidden;
        margin: 0 auto;
      }
      .ynpv-port-rot-inner {
        width: 297mm;
        height: 210mm;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
      }
    `;
  },

  buildOutputSheets(state, opts = {}) {
    const U = this.getUtils();
    const forCanvasPdf = Boolean(opts.forCanvasPdf);
    const isTwoUp = !state.isNativeTwoUp && state.layoutMode !== "1up";
    const logicalOrientation = state.logicalOrientation || (isTwoUp ? U.getImposedOrientation(state.sourceOrientation, state.layoutMode) : state.orientation);
    const outputOrientation = state.outputOrientation || state.orientation;
    const rotateForOutput = Boolean(state.shouldRotatePrint);
    const useCanvasRotate = forCanvasPdf && rotateForOutput;
    const hydrated = this.getHydratedPagesHtml(state, { unwrapRot90: useCanvasRotate });
    const pagesHtml = hydrated.map((html, idx) => {
      const sm = state.sheetMeta[idx] || {};
      if (sm.isBlankBack) return html;
      // Browser print uses crisp vector CSS .ynpv-port-rot-page wrapper;
      // html2canvas PDF/Share captures unrotated Landscape and rotates via pure 2D Canvas.
      if (rotateForOutput && !useCanvasRotate && !sm.isRotated90) {
        return U.wrapPortraitRotatedSheetHtml(html, 0.955);
      }
      return html;
    });
    const captureOrientation = useCanvasRotate ? logicalOrientation : outputOrientation;
    return {
      isTwoUp,
      outputOrientation,
      captureOrientation,
      rotateForOutput,
      rotateLandscapeToPortrait: useCanvasRotate,
      pageMm: U.A4_MM[outputOrientation],
      capturePageMm: U.A4_MM[captureOrientation],
      pdfMarginMm: useCanvasRotate ? 4.5 : 0,
      pagesHtml
    };
  },

  async printState(state) {
    const U = this.getUtils();
    const out = this.buildOutputSheets(state);
    const effectiveMargin = (state.isFullBleed || out.isTwoUp || out.rotateForOutput) ? 0 : state.marginMm;
    const printCss = U.buildPrintPageCss({
      orientation: out.outputOrientation,
      marginMm: effectiveMargin
    });

    this.saveRecentPrint({
      title: state.title,
      docType: state.docType,
      pages: state.totalPages,
      orientation: out.outputOrientation
    });

    // Clean isolated hidden-iframe A4 print (zero popup blockers, exact @page lock!)
    const prevIframe = document.getElementById("ynpvPrintFrame");
    if (prevIframe) prevIframe.remove();

    const iframe = document.createElement("iframe");
    iframe.id = "ynpvPrintFrame";
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;";
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      if (window.EduSaaS?.printA4) {
        await window.EduSaaS.printA4(state.rawHtml, state.title, { directPrint: true });
      }
      return;
    }

    const htmlDoc = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${this.esc(state.title)}</title>
${this.collectFontLinksHtml()}
${state.styleHtml}
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #ffffff; color: #18181b; font-family: 'IBM Plex Sans', 'Noto Sans Devanagari', sans-serif; }
  ${this.getTwoUpPrintCss()}
  ${printCss}
</style>
</head>
<body>
  ${out.pagesHtml.map(p => `<div class="ynpv-print-page">${p}</div>`).join("\n")}
</body>
</html>`;

    doc.open();
    doc.write(htmlDoc);
    doc.close();

    const win = iframe.contentWindow;
    setTimeout(async () => {
      try {
        if (doc.fonts?.ready) {
          await Promise.race([doc.fonts.ready, new Promise(r => setTimeout(r, 900))]);
        }
        const imgs = Array.from(doc.querySelectorAll("img"));
        if (imgs.length) {
          await Promise.race([
            Promise.all(imgs.map(img => img.complete ? Promise.resolve() : new Promise(res => {
              img.addEventListener("load", res, { once: true });
              img.addEventListener("error", res, { once: true });
            }))),
            new Promise(r => setTimeout(r, 1800))
          ]);
        }
        win?.focus();
        win?.print();
      } catch (_) {
        if (window.EduSaaS?.printA4) {
          await window.EduSaaS.printA4(state.rawHtml, state.title, { directPrint: true });
        }
      }
      setTimeout(() => {
        if (iframe.parentNode) iframe.remove();
      }, 60000);
    }, 180);
  },

  buildExportFileSuffix(state) {
    const parts = [];
    if (!state.isNativeTwoUp && state.layoutMode === "2up_copy") parts.push("2in1_Copy");
    else if (!state.isNativeTwoUp && state.layoutMode === "2up_seq") parts.push("2in1");
    if (state.shouldRotatePrint) parts.push("Rot90_A4");
    if (state.duplexMode === "long") parts.push("DuplexLong");
    else if (state.duplexMode === "short") parts.push("DuplexShort");
    if (state.duplexMode !== "off" && state.duplexPass === "odd") parts.push("FrontOnly");
    else if (state.duplexMode !== "off" && state.duplexPass === "even_rev") parts.push("BackRev");
    return parts.length ? `_${parts.join("_")}` : "";
  },

  async downloadPdfState(state) {
    const out = this.buildOutputSheets(state, { forCanvasPdf: true });
    this.saveRecentPrint({
      title: state.title,
      docType: state.docType,
      pages: state.totalPages,
      orientation: out.outputOrientation
    });

    // When user enabled custom 2-in-1 or Duplex options in the viewer, always export the imposed sheets
    const hasCustomImposition = out.isTwoUp || state.duplexMode !== "off" || out.rotateForOutput;
    if (state.onDownloadPdf && !hasCustomImposition) {
      await state.onDownloadPdf(state);
      return;
    }
    const engine = window.YouNexPdfEngine;
    if (!engine || !engine.isHtmlPdfReady()) {
      if (window.EduSaaS?.toast) {
        window.EduSaaS.toast("Print dialog khol kar 'Save as PDF' select karein.");
      }
      await this.printState(state);
      return;
    }

    const wrapped = out.pagesHtml.map((p, idx) => {
      const sm = state.sheetMeta[idx] || {};
      const fixedBox = out.isTwoUp || out.rotateForOutput || sm.isBlankBack;
      const padMm = (state.isFullBleed || fixedBox) ? 0 : state.marginMm;
      return `<div class="yn-pdf-sheet" style="width:${out.capturePageMm.w}mm;height:${fixedBox ? `${out.capturePageMm.h}mm` : "auto"};min-height:${out.capturePageMm.h}mm;padding:${padMm}mm;background:#ffffff;box-sizing:border-box;overflow:hidden;">${p}</div>`;
    }).join("");

    const exportStyle = `${state.styleHtml}<style>${this.getTwoUpPrintCss()}</style>`;
    const fname = `${state.title}${this.buildExportFileSuffix(state)}`;

    await engine.downloadHtmlSheetsAsPdf({
      styleHtml: exportStyle,
      bodyHtml: wrapped,
      sheetSelector: ".yn-pdf-sheet",
      orientation: out.captureOrientation,
      rotateLandscapeToPortrait: out.rotateLandscapeToPortrait,
      marginMm: out.pdfMarginMm,
      filename: fname,
      bypassViewer: true
    });
  },

  async sharePdfState(state) {
    const engine = window.YouNexPdfEngine;
    const out = this.buildOutputSheets(state, { forCanvasPdf: true });
    if (!navigator.share || !engine || !engine.isHtmlPdfReady()) {
      await this.downloadPdfState(state);
      return;
    }
    try {
      const fname = `${state.title}${this.buildExportFileSuffix(state)}`;
      const safeName = engine.sanitizeFileName(fname, "YouNex_Document");
      const JsPDF = engine.getJsPDFConstructor();
      const h2c = window.html2canvas;
      const pdf = new JsPDF({ orientation: out.outputOrientation, unit: "mm", format: "a4", compress: true });

      const stage = document.createElement("div");
      stage.style.cssText = `position:fixed;left:-24000px;top:0;width:${out.capturePageMm.w}mm;background:#fff;z-index:-1;`;
      stage.innerHTML = `${state.styleHtml}<style>${this.getTwoUpPrintCss()}</style>${out.pagesHtml.map((p, idx) => {
        const sm = state.sheetMeta[idx] || {};
        const fixedBox = out.isTwoUp || out.rotateForOutput || sm.isBlankBack;
        const padMm = (state.isFullBleed || fixedBox) ? 0 : state.marginMm;
        return `<div class="ynpv-share-pg" style="width:${out.capturePageMm.w}mm;height:${fixedBox ? `${out.capturePageMm.h}mm` : "auto"};min-height:${out.capturePageMm.h}mm;padding:${padMm}mm;box-sizing:border-box;background:#fff;overflow:hidden;">${p}</div>`;
      }).join("")}`;
      document.body.appendChild(stage);

      try {
        await engine.waitForImages(stage, 2200);
        const els = Array.from(stage.querySelectorAll(".ynpv-share-pg"));
        const sc = engine.getAdaptiveScale(els.length, "paper");
        for (let i = 0; i < els.length; i++) {
          const el = els[i];
          const sz = engine.getCaptureSize(el);
          const canvas = await h2c(el, { scale: sc, useCORS: true, backgroundColor: "#ffffff", logging: false, width: sz.w, height: sz.h, windowWidth: sz.w, windowHeight: sz.h });
          let drawCanvas = canvas;
          let rotCanvas = null;
          if (out.rotateLandscapeToPortrait) {
            rotCanvas = document.createElement("canvas");
            rotCanvas.width = canvas.height;
            rotCanvas.height = canvas.width;
            const rctx = rotCanvas.getContext("2d");
            rctx.imageSmoothingEnabled = true;
            rctx.imageSmoothingQuality = "high";
            rctx.fillStyle = "#ffffff";
            rctx.fillRect(0, 0, rotCanvas.width, rotCanvas.height);
            rctx.translate(rotCanvas.width, 0);
            rctx.rotate(Math.PI / 2);
            rctx.drawImage(canvas, 0, 0);
            drawCanvas = rotCanvas;
          }
          if (i > 0) pdf.addPage("a4", out.outputOrientation);
          const box = engine.fitBoxInPage(drawCanvas.width, drawCanvas.height, out.pageMm.w, out.pageMm.h, out.pdfMarginMm);
          pdf.addImage(drawCanvas.toDataURL("image/png"), "PNG", box.x, box.y, box.w, box.h, undefined, "FAST");
          canvas.width = 1;
          canvas.height = 1;
          if (rotCanvas) {
            rotCanvas.width = 1;
            rotCanvas.height = 1;
          }
        }
        const blob = pdf.output("blob");
        const file = new File([blob], safeName, { type: "application/pdf" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ title: fname, files: [file] });
        } else {
          pdf.save(safeName);
        }
      } finally {
        stage.remove();
      }
    } catch (_) {
      await this.downloadPdfState(state);
    }
  },

  mount(containerEl, options = {}) {
    if (!containerEl) return null;
    const prev = this._inlineInstances.get(containerEl);
    if (prev) this.cleanupState(prev);
    const state = this.createInstanceState(containerEl, { ...options, isModal: false });
    this._inlineInstances.set(containerEl, state);
    this.renderShell(state);
    return state;
  },

  open(options = {}) {
    this.closeModal();
    const overlay = document.createElement("div");
    overlay.id = "ynpvModalOverlay";
    overlay.className = "ynpv-modal-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    document.body.appendChild(overlay);
    document.body.classList.add("ynpv-body-lock");

    const state = this.createInstanceState(overlay, { ...options, isModal: true });
    this._modalState = state;
    this.renderShell(state);
    this.saveRecentPrint({
      title: state.title,
      docType: state.docType,
      pages: state.totalPages,
      orientation: state.orientation
    });
    return state;
  },

  closeModal() {
    if (this._modalState) {
      const cb = this._modalState.onClose;
      this.cleanupState(this._modalState);
      this._modalState = null;
      if (cb) {
        try { cb(); } catch (_) {}
      }
    }
    const overlay = document.getElementById("ynpvModalOverlay");
    if (overlay) overlay.remove();
    document.body.classList.remove("ynpv-body-lock");
  }
};
