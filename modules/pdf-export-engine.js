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
  OMR_HD_SCALE: 3.0,     // 3000 x 4242 px (~360 DPI A4 print grade)
  PAPER_HD_SCALE: 3.0,   // 3x retina capture (~300 DPI print grade)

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

  async ensureFontsReady() {
    try {
      if (document.fonts && document.fonts.ready) {
        await Promise.race([
          document.fonts.ready,
          new Promise(res => setTimeout(res, 1500))
        ]);
      }
    } catch (_) {}
  },

  async waitForImages(rootEl, timeoutMs = 2500) {
    if (!rootEl) return;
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
    return new Promise(res => setTimeout(res, 16));
  },

  /* Compute exact aspect-locked box inside A4 page (Zero Oval/Text Stretch) */
  fitBoxInPage(srcW, srcH, pageW, pageH, marginMm = 0) {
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
     1. ULTRA-HD OMR SHEET PDF GENERATOR (360 DPI DIRECT CANVAS -> LOSSLESS PDF)
     ========================================================================= */
  async downloadCanvasesAsA4Pdf({
    count,
    renderItem,
    filename = "OMR_Sheets_HD.pdf",
    orientation = "portrait",
    marginMm = 0,
    loaderLabel = "Generating High-Quality OMR PDF...",
    fallbackPrintHtml = null
  }) {
    const JsPDF = this.getJsPDFConstructor();
    const total = Math.max(0, Number(count || 0));
    if (!total) return false;

    if (!JsPDF) {
      if (typeof fallbackPrintHtml === "function") {
        await fallbackPrintHtml();
        return true;
      }
      if (window.EduSaaS?.toast) EduSaaS.toast("PDF engine load nahi hua — Print dialog khul raha hai.");
      return false;
    }

    await this.ensureFontsReady();
    if (window.YouNexLoader) {
      window.YouNexLoader.startTask(loaderLabel, { initialPct: 8 });
    }

    const isLand = orientation === "landscape";
    const pageW = isLand ? 297 : 210;
    const pageH = isLand ? 210 : 297;
    const pdf = new JsPDF({ orientation, unit: "mm", format: "a4", compress: true });
    const offscreen = document.createElement("canvas");

    try {
      for (let i = 0; i < total; i++) {
        if (window.YouNexLoader) {
          const pct = Math.min(94, Math.round(10 + ((i + 1) / total) * 82));
          window.YouNexLoader.updateTask(pct, `Rendering HD OMR Page ${i + 1} / ${total} (360 DPI)...`);
        }

        await renderItem(offscreen, i, this.OMR_HD_SCALE);
        const pngDataUrl = offscreen.toDataURL("image/png");
        if (i > 0) pdf.addPage("a4", orientation);

        const box = this.fitBoxInPage(offscreen.width, offscreen.height, pageW, pageH, marginMm);
        pdf.addImage(pngDataUrl, "PNG", box.x, box.y, box.w, box.h, undefined, "FAST");

        if (i % 2 === 1) await this.yieldFrame();
      }

      if (window.YouNexLoader) {
        window.YouNexLoader.updateTask(98, "Finalizing High-Quality PDF...");
      }
      await this.yieldFrame();

      const safeName = this.sanitizeFileName(filename, "OMR_Sheets_HD");
      pdf.save(safeName);

      if (window.YouNexLoader?.endTask) window.YouNexLoader.endTask("High-Quality OMR PDF Ready!");
      if (window.EduSaaS?.toast) EduSaaS.toast(`HD PDF Downloaded: ${safeName} (${total} page${total > 1 ? "s" : ""})`);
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
    }
  },

  /* =========================================================================
     2. ULTRA-HD QUESTION PAPER / HTML SHEET PDF GENERATOR (300 DPI LOSSLESS)
     ========================================================================= */
  async downloadHtmlSheetsAsPdf({
    styleHtml = "",
    bodyHtml = "",
    filename = "Question_Paper_HD.pdf",
    orientation = "portrait",
    rotateLandscapeToPortrait = false,
    sheetSelector = ".yn-qp-sheet, .yn-eco2-sheet, .yn-pdf-sheet",
    marginMm = 3.5,
    scale = null,
    loaderLabel = "Generating High-Quality Question Paper PDF...",
    fallbackPrint = true
  }) {
    const JsPDF = this.getJsPDFConstructor();
    const h2c = window.html2canvas;

    if (!JsPDF || typeof h2c !== "function") {
      if (fallbackPrint && window.EduSaaS?.printA4) {
        EduSaaS.printA4(styleHtml + bodyHtml, filename.replace(/\.pdf$/i, ""));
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

    // Isolated offscreen render stage (exact A4 layout width, crisp white background)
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
      "-webkit-font-smoothing:antialiased"
    ].join(";");

    // Override margin bottom & ensure no box shadow/clipping on capture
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
      await this.waitForImages(stage, 3000);
      await this.yieldFrame();

      let sheets = Array.from(stage.querySelectorAll(sheetSelector));
      if (!sheets.length) {
        const directChildren = Array.from(stage.children).filter(el => el.tagName !== "STYLE" && el.tagName !== "SCRIPT");
        sheets = directChildren.length ? directChildren : [stage];
      }

      // Adaptive HD scale: 3.0x (~300 DPI) for up to 24 pages, 2.5x (~250 DPI) for huge multi-student packs to keep RAM stable
      const captureScale = Number(scale || (sheets.length > 24 ? 2.5 : this.PAPER_HD_SCALE));
      const pdf = new JsPDF({ orientation: effectiveOrientation, unit: "mm", format: "a4", compress: true });

      for (let i = 0; i < sheets.length; i++) {
        const el = sheets[i];
        if (window.YouNexLoader) {
          const pct = Math.min(94, Math.round(12 + ((i + 1) / sheets.length) * 80));
          window.YouNexLoader.updateTask(pct, `Rendering HD Page ${i + 1} / ${sheets.length} (300 DPI)...`);
        }

        const elW = Math.max(100, Math.ceil(el.scrollWidth || el.offsetWidth));
        const elH = Math.max(100, Math.ceil(el.scrollHeight || el.offsetHeight));

        const canvas = await h2c(el, {
          scale: captureScale,
          useCORS: true,
          allowTaint: false,
          backgroundColor: "#ffffff",
          logging: false,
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
          rctx.fillStyle = "#ffffff";
          rctx.fillRect(0, 0, rotCanvas.width, rotCanvas.height);
          rctx.translate(rotCanvas.width, 0);
          rctx.rotate(Math.PI / 2);
          rctx.drawImage(canvas, 0, 0);
          outCanvas = rotCanvas;
        }

        const pngDataUrl = outCanvas.toDataURL("image/png");
        if (i > 0) pdf.addPage("a4", effectiveOrientation);

        const box = this.fitBoxInPage(outCanvas.width, outCanvas.height, pageW, pageH, marginMm);
        pdf.addImage(pngDataUrl, "PNG", box.x, box.y, box.w, box.h, undefined, "FAST");

        // Free canvas backing store immediately
        canvas.width = 1;
        canvas.height = 1;
        if (rotCanvas) {
          rotCanvas.width = 1;
          rotCanvas.height = 1;
        }
        await this.yieldFrame();
      }

      if (window.YouNexLoader) {
        window.YouNexLoader.updateTask(98, "Saving High-Quality PDF...");
      }
      await this.yieldFrame();

      const safeName = this.sanitizeFileName(filename, "Question_Paper_HD");
      pdf.save(safeName);

      if (window.YouNexLoader?.endTask) window.YouNexLoader.endTask("High-Quality PDF Ready!");
      if (window.EduSaaS?.toast) EduSaaS.toast(`HD PDF Downloaded: ${safeName} (${sheets.length} page${sheets.length > 1 ? "s" : ""})`);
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
     3. COMPLETE MERGED HALL PACK HD PDF (HTML SEATING + SLIPS + 360-DPI OMR)
     ========================================================================= */
  async downloadMergedHallPackPdf({
    htmlPrefix = "",
    htmlSelector = ".yn-pdf-sheet",
    omrCount = 0,
    renderOmrItem,
    filename = "Complete_Hall_Pack_HD.pdf",
    fallbackPrint = null
  }) {
    const JsPDF = this.getJsPDFConstructor();
    const h2c = window.html2canvas;
    if (!JsPDF || typeof h2c !== "function") {
      if (typeof fallbackPrint === "function") await fallbackPrint();
      return false;
    }

    await this.ensureFontsReady();
    if (window.YouNexLoader) {
      window.YouNexLoader.startTask("Building High-Quality Merged Hall Pack PDF...", { initialPct: 8 });
    }

    const pdf = new JsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
    let pageAdded = false;

    const stage = document.createElement("div");
    stage.setAttribute("data-yn-pdf-stage", "1");
    stage.style.cssText = "position:fixed;left:-24000px;top:0;width:210mm;background:#ffffff;color:#000000;z-index:-1;pointer-events:none;";
    stage.innerHTML = htmlPrefix;
    document.body.appendChild(stage);

    try {
      await this.waitForImages(stage, 2500);
      const htmlSheets = Array.from(stage.querySelectorAll(htmlSelector));
      const totalSteps = htmlSheets.length + omrCount;
      let doneSteps = 0;

      for (let i = 0; i < htmlSheets.length; i++) {
        doneSteps++;
        if (window.YouNexLoader) {
          const pct = Math.min(94, Math.round(10 + (doneSteps / Math.max(1, totalSteps)) * 82));
          window.YouNexLoader.updateTask(pct, `Rendering Hall Sheet ${i + 1} / ${htmlSheets.length}...`);
        }
        const el = htmlSheets[i];
        const elW = Math.max(100, Math.ceil(el.scrollWidth || el.offsetWidth));
        const elH = Math.max(100, Math.ceil(el.scrollHeight || el.offsetHeight));
        const canvas = await h2c(el, {
          scale: 2.5,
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
          window.YouNexLoader.updateTask(pct, `Rendering HD OMR ${i + 1} / ${omrCount} (360 DPI)...`);
        }
        await renderOmrItem(offscreen, i, this.OMR_HD_SCALE);
        if (pageAdded) pdf.addPage("a4", "portrait");
        const box = this.fitBoxInPage(offscreen.width, offscreen.height, 210, 297, 0);
        pdf.addImage(offscreen.toDataURL("image/png"), "PNG", box.x, box.y, box.w, box.h, undefined, "FAST");
        pageAdded = true;
        if (i % 2 === 1) await this.yieldFrame();
      }

      const safeName = this.sanitizeFileName(filename, "Complete_Hall_Pack_HD");
      pdf.save(safeName);
      if (window.YouNexLoader?.endTask) window.YouNexLoader.endTask("HD Hall Pack PDF Ready!");
      if (window.EduSaaS?.toast) EduSaaS.toast(`Complete HD Hall Pack Downloaded: ${safeName}`);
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
