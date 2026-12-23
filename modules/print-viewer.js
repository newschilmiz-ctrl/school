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
    const pages = U.splitHtmlIntoPages(bodyHtml);
    const title = U.sanitizeDocTitle(options.title || "YouNex Document");
    const docType = options.docType || U.detectDocTypeLabel(title, rawHtml);
    const isModal = Boolean(options.isModal);
    const defaultZoom = options.zoomMode || (window.innerWidth < 768 ? "fit-width" : (meta.orientation === "landscape" ? "fit-page" : "fit-width"));

    return {
      hostEl,
      isModal,
      rawHtml,
      styleHtml,
      bodyHtml,
      pages,
      totalPages: Math.max(1, pages.length),
      currentPage: 1,
      title,
      docType,
      orientation: meta.orientation,
      isFullBleed: meta.isFullBleed,
      marginMm: typeof options.marginMm === "number" ? options.marginMm : meta.defaultMarginMm,
      zoomMode: defaultZoom,
      scale: 0.75,
      sidebarOpen: !options.compact && window.innerWidth >= 900 && pages.length > 1,
      isFullscreen: false,
      onDownloadPdf: typeof options.onDownloadPdf === "function" ? options.onDownloadPdf : null,
      onClose: typeof options.onClose === "function" ? options.onClose : null,
      observers: [],
      keyHandler: null,
      resizeObs: null,
      uid: "ynpv_" + Math.random().toString(36).slice(2, 9)
    };
  },

  renderShell(state) {
    const U = this.getUtils();
    const pageMm = U.A4_MM[state.orientation];
    const docTitleSafe = this.esc(state.title);
    const docTypeSafe = this.esc(state.docType);
    const canShare = Boolean(navigator.share && navigator.canShare);

    state.hostEl.innerHTML = `
      <div class="ynpv-shell ${state.isModal ? "is-modal" : "is-inline"} ${state.isFullscreen ? "is-fullscreen" : ""}" id="${state.uid}" data-orientation="${state.orientation}">
        <div class="ynpv-toolbar" role="toolbar" aria-label="Document Print Viewer Toolbar">
          <div class="ynpv-tb-group ynpv-tb-left">
            <button type="button" class="ynpv-btn ${state.sidebarOpen ? "is-active" : ""}" data-act="toggle-sidebar" title="Toggle Pages Sidebar" aria-label="Toggle Pages Sidebar">
              <span class="material-icons-round">view_sidebar</span>
            </button>
            <div class="ynpv-pager" aria-label="Page navigation">
              <button type="button" class="ynpv-btn ynpv-btn-sm" data-act="prev-page" title="Previous Page" aria-label="Previous Page">
                <span class="material-icons-round">keyboard_arrow_up</span>
              </button>
              <input type="number" min="1" max="${state.totalPages}" value="1" class="ynpv-page-input" data-role="page-input" aria-label="Current Page" />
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

            ${!state.isFullBleed ? `
              <select class="ynpv-select ynpv-margin-select" data-role="margin-select" title="Page Margin" aria-label="Page Margin">
                <option value="0" ${state.marginMm === 0 ? "selected" : ""}>0mm</option>
                <option value="6" ${state.marginMm === 6 ? "selected" : ""}>6mm</option>
                <option value="9" ${state.marginMm === 9 ? "selected" : ""}>9mm</option>
                <option value="12" ${state.marginMm === 12 ? "selected" : ""}>12mm</option>
              </select>
            ` : `<span class="ynpv-orient-tag">${state.orientation === "landscape" ? "A4 Land" : "A4 Port"}</span>`}
          </div>

          <div class="ynpv-tb-group ynpv-tb-right">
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
              <span>Pages (${state.totalPages})</span>
              <button type="button" class="ynpv-sidebar-close" data-act="toggle-sidebar" aria-label="Close sidebar">
                <span class="material-icons-round" style="font-size:16px;">close</span>
              </button>
            </div>
            <div class="ynpv-thumb-list" data-role="thumb-list">
              ${state.pages.map((_, idx) => `
                <button type="button" class="ynpv-thumb ${idx === 0 ? "is-active" : ""}" data-act="jump-page" data-page="${idx + 1}">
                  <div class="ynpv-thumb-paper ${state.orientation === "landscape" ? "is-land" : ""}">
                    <span>${idx + 1}</span>
                  </div>
                  <div class="ynpv-thumb-label">Page ${idx + 1}</div>
                </button>
              `).join("")}
            </div>
          </aside>

          <div class="ynpv-stage" data-role="stage" tabindex="0">
            <div class="ynpv-pages-col" data-role="pages-col">
              ${this.buildScopedStyle(state.styleHtml, state.uid)}
              ${state.pages.map((pageHtml, idx) => `
                <div class="ynpv-sheet-outer" data-page-outer="${idx + 1}">
                  <div class="ynpv-sheet-paper ${state.isFullBleed ? "is-fullbleed" : ""}"
                       data-page-paper="${idx + 1}"
                       style="width:${pageMm.w}mm;min-height:${pageMm.h}mm;padding:${state.isFullBleed ? 0 : state.marginMm}mm;">
                    ${pageHtml}
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        </div>

        <div class="ynpv-statusbar">
          <span>${docTypeSafe} · ${state.orientation === "landscape" ? "A4 Landscape (297 × 210 mm)" : "A4 Portrait (210 × 297 mm)"} · ${state.isFullBleed ? "Full-Bleed 0mm" : `${state.marginMm}mm Margin`}</span>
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
      const actualH = Math.max(baseH, paper.scrollHeight || baseH);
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
      if (target.dataset.role === "zoom-select") {
        state.zoomMode = target.value;
        this.applyScale(state);
      } else if (target.dataset.role === "margin-select") {
        state.marginMm = Math.max(0, Math.min(25, Number(target.value) || 0));
        shell.querySelectorAll("[data-page-paper]").forEach((paper) => {
          paper.style.padding = `${state.marginMm}mm`;
        });
        const sb = shell.querySelector(".ynpv-statusbar span");
        if (sb) {
          sb.textContent = `${state.docType} · ${state.orientation === "landscape" ? "A4 Landscape (297 × 210 mm)" : "A4 Portrait (210 × 297 mm)"} · ${state.marginMm}mm Margin`;
        }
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

  getHydratedPagesHtml(state) {
    const shell = state.hostEl.querySelector(`#${state.uid}`);
    if (!shell) return state.pages;
    return Array.from(shell.querySelectorAll("[data-page-paper]")).map(p => p.innerHTML);
  },

  async printState(state) {
    const U = this.getUtils();
    const pagesHtml = this.getHydratedPagesHtml(state);
    const printCss = U.buildPrintPageCss({
      orientation: state.orientation,
      marginMm: state.isFullBleed ? 0 : state.marginMm
    });

    this.saveRecentPrint({
      title: state.title,
      docType: state.docType,
      pages: state.totalPages,
      orientation: state.orientation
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
      // Safe fallback to core directPrint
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
  ${printCss}
</style>
</head>
<body>
  ${pagesHtml.map(p => `<div class="ynpv-print-page">${p}</div>`).join("\n")}
</body>
</html>`;

    doc.open();
    doc.write(htmlDoc);
    doc.close();

    // Wait briefly for fonts & images to decode cleanly inside the print frame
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

  async downloadPdfState(state) {
    this.saveRecentPrint({
      title: state.title,
      docType: state.docType,
      pages: state.totalPages,
      orientation: state.orientation
    });

    if (state.onDownloadPdf) {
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

    const pagesHtml = this.getHydratedPagesHtml(state);
    const wrapped = pagesHtml.map(p => `<div class="yn-pdf-sheet" style="width:${state.orientation === "landscape" ? "297mm" : "210mm"};min-height:${state.orientation === "landscape" ? "210mm" : "297mm"};padding:${state.isFullBleed ? 0 : state.marginMm}mm;background:#ffffff;box-sizing:border-box;">${p}</div>`).join("");

    await engine.downloadHtmlSheetsAsPdf({
      styleHtml: state.styleHtml,
      bodyHtml: wrapped,
      sheetSelector: ".yn-pdf-sheet",
      orientation: state.orientation,
      marginMm: 0,
      filename: state.title,
      bypassViewer: true
    });
  },

  async sharePdfState(state) {
    const engine = window.YouNexPdfEngine;
    if (!navigator.share || !engine || !engine.isHtmlPdfReady()) {
      await this.downloadPdfState(state);
      return;
    }
    try {
      const safeName = engine.sanitizeFileName(state.title, "YouNex_Document");
      const pagesHtml = this.getHydratedPagesHtml(state);
      const JsPDF = engine.getJsPDFConstructor();
      const h2c = window.html2canvas;
      const pdf = new JsPDF({ orientation: state.orientation, unit: "mm", format: "a4", compress: true });
      const pageMm = this.getUtils().A4_MM[state.orientation];

      const stage = document.createElement("div");
      stage.style.cssText = `position:fixed;left:-24000px;top:0;width:${pageMm.w}mm;background:#fff;z-index:-1;`;
      stage.innerHTML = `${state.styleHtml}${pagesHtml.map(p => `<div class="ynpv-share-pg" style="width:${pageMm.w}mm;min-height:${pageMm.h}mm;padding:${state.isFullBleed ? 0 : state.marginMm}mm;box-sizing:border-box;background:#fff;">${p}</div>`).join("")}`;
      document.body.appendChild(stage);

      try {
        await engine.waitForImages(stage, 2200);
        const els = Array.from(stage.querySelectorAll(".ynpv-share-pg"));
        const sc = engine.getAdaptiveScale(els.length, "paper");
        for (let i = 0; i < els.length; i++) {
          const el = els[i];
          const sz = engine.getCaptureSize(el);
          const canvas = await h2c(el, { scale: sc, useCORS: true, backgroundColor: "#ffffff", logging: false, width: sz.w, height: sz.h, windowWidth: sz.w, windowHeight: sz.h });
          if (i > 0) pdf.addPage("a4", state.orientation);
          const box = engine.fitBoxInPage(canvas.width, canvas.height, pageMm.w, pageMm.h, 0);
          pdf.addImage(canvas.toDataURL("image/png"), "PNG", box.x, box.y, box.w, box.h, undefined, "FAST");
          canvas.width = 1;
          canvas.height = 1;
        }
        const blob = pdf.output("blob");
        const file = new File([blob], safeName, { type: "application/pdf" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ title: state.title, files: [file] });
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
