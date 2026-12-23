/* ============================================================================
   YOUNEX ULTRA-HD PDF EXPORT ENGINE (modules/pdf-export-engine.js)
   - Direct 300+ DPI A4 PDF Download for ALL OMR Sheets (Portrait 210x297mm)
   - Direct 300+ DPI A4 PDF Download for ALL Question Paper Templates
     (BSEB Booklet, Mixed Board, Eco 2-Up Landscape, Eco 3-Col, Classic 2-Col,
      Student Papers, Answer Keys, and Complete Hall Packs)
   - Zero JPEG blur: uses lossless PNG embedding with aspect-locked A4 fitting
   - Graceful fallback to upgraded EduSaaS.printA4 when offline / library missing
   ============================================================================ */

window.YouNexPdfEngine = {
  OMR_HD_SCALE: 4.0,     // 4000 x 5656 px (~485 DPI A4 ultra print grade)
  PAPER_HD_SCALE: 4.0,   // 4x retina capture (~384-400 DPI ultra-sharp print grade)

  getAdaptiveScale(pageCount = 1, kind = "paper") {
    if (window.YouNexLiveMonitorUtils && typeof window.YouNexLiveMonitorUtils.computeOptimalPdfScale === "function") {
      return window.YouNexLiveMonitorUtils.computeOptimalPdfScale(pageCount, kind);
    }
    const n = Math.max(1, Number(pageCount || 1));
    if (kind === "omr") return n <= 8 ? 4.0 : (n <= 24 ? 3.5 : 3.0);
    return n <= 12 ? 3.125 : (n <= 24 ? 2.75 : 2.4);
  },

  sanitizeFileName(rawName, fallback = "YouNex_Document") {
    const base = String(rawName || fallback)
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
      .replace(/\s+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 90) || fallback;
    return base.toLowerCase().endsWith(".pdf") ? base : `${base}.pdf`;
  },

  getJsPDFConstructor() {
    return (window.jspdf && window.jspdf.jsPDF) || window.jsPDF || null;
  },

  isReady() {
    return Boolean(this.getJsPDFConstructor());
  },

  isHtmlPdfReady() {
    return Boolean(this.getJsPDFConstructor() && typeof window.html2canvas === "function");
  },

  shouldOpenInViewer(opts = {}) {
    const hasViewer = Boolean(window.YouNexPrintViewer && typeof window.YouNexPrintViewer.open === "function");
    if (window.YouNexPrintViewerUtils && typeof window.YouNexPrintViewerUtils.shouldGatePdfDownload === "function") {
      return window.YouNexPrintViewerUtils.shouldGatePdfDownload(opts, hasViewer);
    }
    return Boolean(hasViewer && !opts?.bypassViewer && !opts?.directDownload);
  },

  formatViewerTitle(filename, fallback = "YouNex Document") {
    return String(filename || fallback)
      .replace(/\.pdf$/i, "")
      .replace(/_/g, " ")
      .replace(/\s+/g, " ")
      .trim() || fallback;
  },

  async ensureFontsReady() {
    try {
      if (document.fonts && document.fonts.ready) {
        await Promise.race([
          document.fonts.ready,
          new Promise(res => setTimeout(res, 1800))
        ]);
      }
    } catch (_) {}
  },

  /* Convert cross-origin or relative <img> sources into inline Data URIs so html2canvas renders 0 blanks & 0 CORS taints */
  async inlineStageImages(rootEl, timeoutMs = 2400) {
    if (!rootEl) return;
    const imgs = Array.from(rootEl.querySelectorAll("img"));
    if (!imgs.length) return;
    await Promise.race([
      Promise.all(imgs.map(async (img) => {
        const src = img.getAttribute("src") || "";
        if (!src || src.startsWith("data:") || src.startsWith("blob:")) return;
        try {
          const resp = await fetch(src, { mode: "cors", credentials: "omit" });
          if (!resp.ok) return;
          const blob = await resp.blob();
          const dataUrl = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ""));
            reader.onerror = () => resolve("");
            reader.readAsDataURL(blob);
          });
          if (dataUrl && dataUrl.startsWith("data:image/")) {
            img.src = dataUrl;
          }
        } catch (_) {}
      })),
      new Promise(res => setTimeout(res, timeoutMs))
    ]);
  },

  async waitForImages(rootEl, timeoutMs = 2800) {
    if (!rootEl) return;
    await this.inlineStageImages(rootEl, Math.min(2000, timeoutMs));
    const imgs = Array.from(rootEl.querySelectorAll("img"));
    if (!imgs.length) return;
    await Promise.race([
      Promise.all(imgs.map(img => new Promise(resolve => {
        if (img.complete && img.naturalWidth > 0) {
          if (typeof img.decode === "function") {
            img.decode().then(resolve).catch(resolve);
          } else {
            resolve();
          }
          return;
        }
        const done = () => {
          img.removeEventListener("load", done);
          img.removeEventListener("error", done);
          resolve();
        };
        img.addEventListener("load", done, { once: true });
        img.addEventListener("error", done, { once: true });
      }))),
      new Promise(res => setTimeout(res, timeoutMs))
    ]);
  },

  yieldFrame() {
    return new Promise(res => setTimeout(res, 0));
  },

  /* Measure true outer border-box dimensions so CSS borders never get sliced off by html2canvas */
  getCaptureSize(el) {
    const rect = el.getBoundingClientRect();
    return {
      w: Math.max(100, Math.ceil(Math.max(rect.width, el.offsetWidth || 0, el.scrollWidth || 0))),
      h: Math.max(100, Math.ceil(Math.max(rect.height, el.offsetHeight || 0, el.scrollHeight || 0)))
    };
  },

  /* Compute exact aspect-locked box inside A4 page (Zero Oval/Text Stretch) */
  fitBoxInPage(srcW, srcH, pageW, pageH, marginMm = 0) {
    if (window.YouNexLiveMonitorUtils && typeof window.YouNexLiveMonitorUtils.fitBoxInPage === "function") {
      return window.YouNexLiveMonitorUtils.fitBoxInPage(srcW, srcH, pageW, pageH, marginMm);
    }
    const availW = Math.max(10, pageW - marginMm * 2);
    const availH = Math.max(10, pageH - marginMm * 2);
    const ratio = srcW > 0 && srcH > 0 ? srcW / srcH : availW / availH;
    let drawW = availW;
    let drawH = drawW / ratio;
    if (drawH > availH) {
      drawH = availH;
      drawW = drawH * ratio;
    }
    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;
    return { x, y, w: drawW, h: drawH };
  },

  /* =========================================================================
     1. ULTRA-HD OMR SHEET PDF GENERATOR (480 DPI DIRECT CANVAS -> LOSSLESS PDF)
     ========================================================================= */
  async downloadCanvasesAsA4Pdf(opts = {}) {
    const {
      count,
      renderItem,
      filename = "OMR_Sheets_HD.pdf",
      orientation = "portrait",
      marginMm = 0,
      loaderLabel = "Generating Ultra-HD OMR PDF...",
      fallbackPrintHtml = null
    } = opts;
    const total = Math.max(0, Number(count || 0));
    if (!total) return false;

    const isLand = orientation === "landscape";
    const pageW = isLand ? 297 : 210;
    const pageH = isLand ? 210 : 297;

    if (this.shouldOpenInViewer(opts)) {
      await this.ensureFontsReady();
      const previewCount = Math.min(total, 12);
      const previewScale = total <= 4 ? 2.5 : 2.0;
      const previewCanvas = document.createElement("canvas");
      const previewPages = [];
      if (window.YouNexLoader) {
        window.YouNexLoader.startTask("Preparing OMR Print Studio Preview...", { initialPct: 12 });
      }
      try {
        for (let i = 0; i < previewCount; i++) {
          if (window.YouNexLoader) {
            const pct = Math.min(92, Math.round(14 + ((i + 1) / previewCount) * 76));
            window.YouNexLoader.updateTask(pct, `Rendering OMR Preview ${i + 1} / ${previewCount}...`);
          }
          await renderItem(previewCanvas, i, previewScale);
          const url = previewCanvas.toDataURL("image/png");
          previewPages.push(
            `<div class="omr-a4-page" style="width:${pageW}mm;height:${pageH}mm;background:#ffffff;margin:0;padding:0;overflow:hidden;"><img src="${url}" alt="OMR Sheet ${i + 1}" style="width:100%;height:100%;display:block;object-fit:contain;" /></div>`
          );
          if (i % 2 === 1) await this.yieldFrame();
        }
        if (window.YouNexLoader?.endTask) window.YouNexLoader.endTask("Preview Ready!");
        const cleanTitle = this.formatViewerTitle(filename, "OMR Sheets HD");
        window.YouNexPrintViewer.open({
          html: previewPages.join(""),
          title: total > previewCount ? `${cleanTitle} (Preview ${previewCount}/${total})` : cleanTitle,
          docType: "OMR Sheet",
          onDownloadPdf: () => this.downloadCanvasesAsA4Pdf({ ...opts, bypassViewer: true })
        });
        if (total > previewCount && window.EduSaaS?.toast) {
          EduSaaS.toast(`Showing first ${previewCount} of ${total} OMR pages in preview — click PDF to export all ${total} pages at Ultra-HD.`);
        }
        return true;
      } catch (err) {
        console.error("[YouNexPdfEngine] OMR preview error:", err);
        if (window.YouNexLoader?.failTask) window.YouNexLoader.failTask();
        // Fall through to direct download on unexpected preview failure
      } finally {
        previewCanvas.width = 1;
        previewCanvas.height = 1;
      }
    }

    const JsPDF = this.getJsPDFConstructor();
    if (!JsPDF) {
      if (typeof fallbackPrintHtml === "function") {
        await fallbackPrintHtml();
        return true;
      }
      if (window.EduSaaS?.toast) EduSaaS.toast("PDF engine load nahi hua — Print dialog khul raha hai.");
      return false;
    }

    await this.ensureFontsReady();
    const scale = this.getAdaptiveScale(total, "omr");
    const dpiLabel = scale >= 4.0 ? "485 DPI Ultra-HD" : (scale >= 3.5 ? "424 DPI HD" : "360 DPI HD");
    if (window.YouNexLoader) {
      window.YouNexLoader.startTask(loaderLabel, { initialPct: 8 });
    }

    const pdf = new JsPDF({ orientation, unit: "mm", format: "a4", compress: true });
    const offscreen = document.createElement("canvas");

    try {
      for (let i = 0; i < total; i++) {
        if (window.YouNexLoader) {
          const pct = Math.min(94, Math.round(10 + ((i + 1) / total) * 82));
          window.YouNexLoader.updateTask(pct, `Rendering ${dpiLabel} OMR Page ${i + 1} / ${total}...`);
        }

        await renderItem(offscreen, i, scale);
        const pngDataUrl = offscreen.toDataURL("image/png");
        if (i > 0) pdf.addPage("a4", orientation);

        const box = this.fitBoxInPage(offscreen.width, offscreen.height, pageW, pageH, marginMm);
        pdf.addImage(pngDataUrl, "PNG", box.x, box.y, box.w, box.h, undefined, "FAST");

        if (i % 2 === 1) await this.yieldFrame();
      }

      if (window.YouNexLoader) {
        window.YouNexLoader.updateTask(98, "Finalizing Ultra-HD PDF...");
      }
      await this.yieldFrame();

      const safeName = this.sanitizeFileName(filename, "OMR_Sheets_HD");
      pdf.save(safeName);

      if (window.YouNexLoader?.endTask) window.YouNexLoader.endTask(`Ultra-HD OMR PDF Ready (${dpiLabel})!`);
      if (window.EduSaaS?.toast) EduSaaS.toast(`Ultra-HD PDF Downloaded (${dpiLabel}): ${safeName} (${total} page${total > 1 ? "s" : ""})`);
      return true;
    } catch (err) {
      console.error("[YouNexPdfEngine] OMR PDF error:", err);
      if (window.YouNexLoader?.failTask) window.YouNexLoader.failTask();
      if (typeof fallbackPrintHtml === "function") {
        await fallbackPrintHtml();
      } else if (window.EduSaaS?.toast) {
        EduSaaS.toast("PDF export failed: " + (err?.message || "Unknown error"));
      }
      return false;
    } finally {
      offscreen.width = 1;
      offscreen.height = 1;
    }
  },

  /* =========================================================================
     2. ULTRA-HD QUESTION PAPER / BOOKLET COVER PDF GENERATOR (400 DPI LOSSLESS)
     ========================================================================= */
  async downloadHtmlSheetsAsPdf(opts = {}) {
    const {
      styleHtml = "",
      bodyHtml = "",
      filename = "Question_Paper_HD.pdf",
      orientation = "portrait",
      rotateLandscapeToPortrait = false,
      sheetSelector = ".yn-qp-sheet, .yn-eco2-sheet, .yn-pdf-sheet",
      marginMm = 3.5,
      scale = null,
      loaderLabel = "Generating Ultra-HD 400-DPI PDF...",
      fallbackPrint = true,
      docType = undefined
    } = opts;

    if (this.shouldOpenInViewer(opts)) {
      const cleanTitle = this.formatViewerTitle(filename, "YouNex Document");
      window.YouNexPrintViewer.open({
        html: styleHtml + bodyHtml,
        title: cleanTitle,
        docType,
        onDownloadPdf: () => this.downloadHtmlSheetsAsPdf({ ...opts, bypassViewer: true })
      });
      return true;
    }

    const JsPDF = this.getJsPDFConstructor();
    const h2c = window.html2canvas;

    if (!JsPDF || typeof h2c !== "function") {
      if (fallbackPrint && window.EduSaaS?.printA4) {
        EduSaaS.printA4(styleHtml + bodyHtml, filename.replace(/\.pdf$/i, ""), { directPrint: true });
        return true;
      }
      return false;
    }

    await this.ensureFontsReady();
    if (window.YouNexLoader) {
      window.YouNexLoader.startTask(loaderLabel, { initialPct: 8 });
    }

    const effectiveOrientation = rotateLandscapeToPortrait ? "portrait" : orientation;
    const isLandPdf = effectiveOrientation === "landscape";
    const isLandStage = rotateLandscapeToPortrait || orientation === "landscape";
    const pageW = isLandPdf ? 297 : 210;
    const pageH = isLandPdf ? 210 : 297;

    const stage = document.createElement("div");
    stage.setAttribute("data-yn-pdf-stage", "1");
    stage.style.cssText = [
      "position:fixed",
      "left:-24000px",
      "top:0",
      `width:${isLandStage ? "305mm" : "215mm"}`,
      "background:#ffffff",
      "color:#000000",
      "padding:0",
      "margin:0",
      "z-index:-1",
      "pointer-events:none",
      "opacity:1",
      "-webkit-font-smoothing:antialiased",
      "text-rendering:geometricPrecision"
    ].join(";");

    const captureResetCss = `
      <style>
        [data-yn-pdf-stage="1"] .yn-qp-sheet,
        [data-yn-pdf-stage="1"] .yn-eco2-sheet,
        [data-yn-pdf-stage="1"] .yn-pdf-sheet {
          margin: 0 !important;
          box-shadow: none !important;
          background: #ffffff !important;
        }
      </style>
    `;
    stage.innerHTML = styleHtml + captureResetCss + bodyHtml;
    document.body.appendChild(stage);

    try {
      await this.waitForImages(stage, 3200);
      await this.yieldFrame();

      let sheets = Array.from(stage.querySelectorAll(sheetSelector));
      if (!sheets.length) {
        const directChildren = Array.from(stage.children).filter(el => el.tagName !== "STYLE" && el.tagName !== "SCRIPT");
        sheets = directChildren.length ? directChildren : [stage];
      }

      const captureScale = Number(scale || this.getAdaptiveScale(sheets.length, "paper"));
      const dpiLabel = `${Math.round(captureScale * 96)} DPI Lossless`;
      const pdf = new JsPDF({ orientation: effectiveOrientation, unit: "mm", format: "a4", compress: true });

      for (let i = 0; i < sheets.length; i++) {
        const el = sheets[i];
        if (window.YouNexLoader) {
          const pct = Math.min(94, Math.round(12 + ((i + 1) / sheets.length) * 80));
          window.YouNexLoader.updateTask(pct, `Rendering Page ${i + 1} / ${sheets.length} (${dpiLabel})...`);
        }

        const { w: elW, h: elH } = this.getCaptureSize(el);

        const canvas = await h2c(el, {
          scale: captureScale,
          useCORS: true,
          allowTaint: false,
          backgroundColor: "#ffffff",
          logging: false,
          imageTimeout: 4000,
          width: elW,
          height: elH,
          windowWidth: elW,
          windowHeight: elH,
          scrollX: 0,
          scrollY: 0
        });

        let outCanvas = canvas;
        let rotCanvas = null;
        if (rotateLandscapeToPortrait) {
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
          outCanvas = rotCanvas;
        }

        // Lossless PNG preserves razor-sharp black-on-white typography, Devanagari matras, hairlines & barcodes with zero JPEG artifacts
        const imgDataUrl = outCanvas.toDataURL("image/png");
        if (i > 0) pdf.addPage("a4", effectiveOrientation);

        const box = this.fitBoxInPage(outCanvas.width, outCanvas.height, pageW, pageH, marginMm);
        pdf.addImage(imgDataUrl, "PNG", box.x, box.y, box.w, box.h, undefined, "FAST");

        canvas.width = 1;
        canvas.height = 1;
        if (rotCanvas) {
          rotCanvas.width = 1;
          rotCanvas.height = 1;
        }
        await this.yieldFrame();
      }

      if (window.YouNexLoader) {
        window.YouNexLoader.updateTask(98, "Saving PDF...");
      }
      await this.yieldFrame();

      const safeName = this.sanitizeFileName(filename, "Question_Paper_HD");
      pdf.save(safeName);

      if (window.YouNexLoader?.endTask) window.YouNexLoader.endTask(`PDF Ready (${dpiLabel})!`);
      if (window.EduSaaS?.toast) EduSaaS.toast(`PDF Downloaded (${dpiLabel}): ${safeName} (${sheets.length} page${sheets.length > 1 ? "s" : ""})`);
      return true;
    } catch (err) {
      console.error("[YouNexPdfEngine] HTML PDF error:", err);
      if (window.YouNexLoader?.failTask) window.YouNexLoader.failTask();
      if (fallbackPrint && window.EduSaaS?.printA4) {
        EduSaaS.printA4(styleHtml + bodyHtml, filename.replace(/\.pdf$/i, ""));
      } else if (window.EduSaaS?.toast) {
        EduSaaS.toast("PDF export failed: " + (err?.message || "Unknown error"));
      }
      return false;
    } finally {
      if (stage.parentNode) stage.parentNode.removeChild(stage);
    }
  },

  /* =========================================================================
     2B. ULTRA-HD SINGLE SHEET PNG DOWNLOADER (4.0x CRISP PRINT GRADE)
     ========================================================================= */
  async downloadHtmlAsHighResPng({
    styleHtml = "",
    bodyHtml = "",
    filename = "Document_UltraHD.png",
    orientation = "portrait",
    scale = 4.0,
    sheetSelector = ".yn-qp-sheet, .yn-eco2-sheet, .yn-pdf-sheet, .bsb-sheet"
  }) {
    const h2c = window.html2canvas;
    if (typeof h2c !== "function") return false;
    await this.ensureFontsReady();

    const isLand = orientation === "landscape";
    const stage = document.createElement("div");
    stage.setAttribute("data-yn-pdf-stage", "1");
    stage.style.cssText = `position:fixed;left:-24000px;top:0;width:${isLand ? "305mm" : "215mm"};background:#ffffff;color:#000000;z-index:-1;pointer-events:none;-webkit-font-smoothing:antialiased;`;
    stage.innerHTML = styleHtml + bodyHtml;
    document.body.appendChild(stage);

    try {
      await this.waitForImages(stage, 3000);
      await this.yieldFrame();
      const target = stage.querySelector(sheetSelector) || stage.firstElementChild || stage;
      const { w: elW, h: elH } = this.getCaptureSize(target);
      const canvas = await h2c(target, {
        scale: Number(scale || 4.0),
        useCORS: true,
        allowTaint: false,
        backgroundColor: "#ffffff",
        logging: false,
        width: elW,
        height: elH,
        windowWidth: elW,
        windowHeight: elH
      });
      const base = this.sanitizeFileName(filename, "Document_UltraHD").replace(/\.pdf$/i, "");
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = `${base}.png`;
      a.click();
      canvas.width = 1;
      canvas.height = 1;
      if (window.EduSaaS?.toast) EduSaaS.toast(`Ultra-HD PNG Downloaded: ${base}.png (${scale}x)`);
      return true;
    } catch (err) {
      console.error("[YouNexPdfEngine] PNG export error:", err);
      if (window.EduSaaS?.toast) EduSaaS.toast("PNG export failed: " + (err?.message || "Error"));
      return false;
    } finally {
      if (stage.parentNode) stage.parentNode.removeChild(stage);
    }
  },

  /* =========================================================================
     3. COMPLETE MERGED HALL PACK HD PDF (HTML SEATING + SLIPS + 485-DPI OMR)
     ========================================================================= */
  async downloadMergedHallPackPdf(opts = {}) {
    const {
      htmlPrefix = "",
      htmlSelector = ".yn-pdf-sheet",
      omrCount = 0,
      renderOmrItem,
      filename = "Complete_Hall_Pack_HD.pdf",
      fallbackPrint = null
    } = opts;

    if (this.shouldOpenInViewer(opts)) {
      await this.ensureFontsReady();
      const previewOmr = Math.min(Math.max(0, Number(omrCount || 0)), 6);
      let omrPreviewHtml = "";
      if (previewOmr > 0 && typeof renderOmrItem === "function") {
        if (window.YouNexLoader) {
          window.YouNexLoader.startTask("Preparing Hall Pack Print Studio Preview...", { initialPct: 12 });
        }
        const previewCanvas = document.createElement("canvas");
        const parts = [];
        try {
          for (let i = 0; i < previewOmr; i++) {
            if (window.YouNexLoader) {
              window.YouNexLoader.updateTask(
                Math.min(92, Math.round(15 + ((i + 1) / previewOmr) * 75)),
                `Rendering OMR Preview ${i + 1} / ${previewOmr}...`
              );
            }
            await renderOmrItem(previewCanvas, i, 1.8);
            const url = previewCanvas.toDataURL("image/png");
            parts.push(
              `<div class="omr-a4-page" style="width:210mm;height:297mm;background:#ffffff;margin:0;padding:0;overflow:hidden;"><img src="${url}" alt="Hall Pack OMR ${i + 1}" style="width:100%;height:100%;display:block;object-fit:contain;" /></div>`
            );
            if (i % 2 === 1) await this.yieldFrame();
          }
          omrPreviewHtml = parts.join("");
          if (window.YouNexLoader?.endTask) window.YouNexLoader.endTask("Hall Pack Preview Ready!");
        } catch (err) {
          console.error("[YouNexPdfEngine] Hall Pack preview error:", err);
          if (window.YouNexLoader?.failTask) window.YouNexLoader.failTask();
        } finally {
          previewCanvas.width = 1;
          previewCanvas.height = 1;
        }
      }
      const cleanTitle = this.formatViewerTitle(filename, "Complete Hall Pack HD");
      window.YouNexPrintViewer.open({
        html: htmlPrefix + omrPreviewHtml,
        title: omrCount > previewOmr ? `${cleanTitle} (OMR Preview ${previewOmr}/${omrCount})` : cleanTitle,
        docType: "Hall Pack",
        onDownloadPdf: () => this.downloadMergedHallPackPdf({ ...opts, bypassViewer: true })
      });
      if (omrCount > previewOmr && window.EduSaaS?.toast) {
        EduSaaS.toast(`Showing first ${previewOmr} of ${omrCount} OMR sheets in preview — click PDF to export the full Hall Pack.`);
      }
      return true;
    }

    const JsPDF = this.getJsPDFConstructor();
    const h2c = window.html2canvas;
    if (!JsPDF || typeof h2c !== "function") {
      if (typeof fallbackPrint === "function") await fallbackPrint();
      return false;
    }

    await this.ensureFontsReady();
    if (window.YouNexLoader) {
      window.YouNexLoader.startTask("Building Ultra-HD Merged Hall Pack PDF...", { initialPct: 8 });
    }

    const pdf = new JsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
    let pageAdded = false;

    const stage = document.createElement("div");
    stage.setAttribute("data-yn-pdf-stage", "1");
    stage.style.cssText = "position:fixed;left:-24000px;top:0;width:210mm;background:#ffffff;color:#000000;z-index:-1;pointer-events:none;-webkit-font-smoothing:antialiased;";
    stage.innerHTML = htmlPrefix;
    document.body.appendChild(stage);

    try {
      await this.waitForImages(stage, 2800);
      const htmlSheets = Array.from(stage.querySelectorAll(htmlSelector));
      const htmlScale = this.getAdaptiveScale(htmlSheets.length, "paper");
      const omrScale = this.getAdaptiveScale(omrCount, "omr");
      const totalSteps = htmlSheets.length + omrCount;
      let doneSteps = 0;

      for (let i = 0; i < htmlSheets.length; i++) {
        doneSteps++;
        if (window.YouNexLoader) {
          const pct = Math.min(94, Math.round(10 + (doneSteps / Math.max(1, totalSteps)) * 82));
          window.YouNexLoader.updateTask(pct, `Rendering HD Hall Sheet ${i + 1} / ${htmlSheets.length}...`);
        }
        const el = htmlSheets[i];
        const { w: elW, h: elH } = this.getCaptureSize(el);
        const canvas = await h2c(el, {
          scale: htmlScale,
          useCORS: true,
          allowTaint: false,
          backgroundColor: "#ffffff",
          logging: false,
          width: elW,
          height: elH,
          windowWidth: elW,
          windowHeight: elH
        });
        if (pageAdded) pdf.addPage("a4", "portrait");
        const box = this.fitBoxInPage(canvas.width, canvas.height, 210, 297, 0);
        pdf.addImage(canvas.toDataURL("image/png"), "PNG", box.x, box.y, box.w, box.h, undefined, "FAST");
        pageAdded = true;
        canvas.width = 1;
        canvas.height = 1;
        await this.yieldFrame();
      }

      if (stage.parentNode) stage.parentNode.removeChild(stage);

      const offscreen = document.createElement("canvas");
      for (let i = 0; i < omrCount; i++) {
        doneSteps++;
        if (window.YouNexLoader) {
          const pct = Math.min(95, Math.round(10 + (doneSteps / Math.max(1, totalSteps)) * 84));
          window.YouNexLoader.updateTask(pct, `Rendering Ultra-HD OMR ${i + 1} / ${omrCount}...`);
        }
        await renderOmrItem(offscreen, i, omrScale);
        if (pageAdded) pdf.addPage("a4", "portrait");
        const box = this.fitBoxInPage(offscreen.width, offscreen.height, 210, 297, 0);
        pdf.addImage(offscreen.toDataURL("image/png"), "PNG", box.x, box.y, box.w, box.h, undefined, "FAST");
        pageAdded = true;
        if (i % 2 === 1) await this.yieldFrame();
      }
      offscreen.width = 1;
      offscreen.height = 1;

      const safeName = this.sanitizeFileName(filename, "Complete_Hall_Pack_HD");
      pdf.save(safeName);
      if (window.YouNexLoader?.endTask) window.YouNexLoader.endTask("Ultra-HD Hall Pack PDF Ready!");
      if (window.EduSaaS?.toast) EduSaaS.toast(`Complete Ultra-HD Hall Pack Downloaded: ${safeName}`);
      return true;
    } catch (err) {
      console.error("[YouNexPdfEngine] Merged Hall Pack error:", err);
      if (window.YouNexLoader?.failTask) window.YouNexLoader.failTask();
      if (typeof fallbackPrint === "function") await fallbackPrint();
      return false;
    } finally {
      if (stage.parentNode) stage.parentNode.removeChild(stage);
    }
  }
};

