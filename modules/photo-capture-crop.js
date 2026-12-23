/* =========================================================================
   YOU NEX — MOBILE CAMERA CAPTURE, PASSPORT PHOTO CROPPER & COMPRESSOR
   (modules/photo-capture-crop.js)
   - Works cleanly in Node tests (pure helpers) and browser (camera + crop UI)
   - Live mobile camera capture (front/rear toggle, face guide, file fallback)
   - Touch & mouse passport cropper (3.5:4.5 default, drag, zoom, rotate 90°)
   - Auto-compresses output strictly to targetKB (5KB for student photos)
   ========================================================================= */
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === "object") {
    root.YouNexPhotoTool = api;
  }
})(typeof window !== "undefined" ? window : globalThis, function (global) {
  "use strict";

  const DEFAULT_ASPECT = 3.5 / 4.5; // Standard passport photo ratio (width / height)
  const PHOTO_TARGET_KB = 5;
  const NOTES_TARGET_KB = 30;
  const PHOTO_MAX_DIM = 220;
  const NOTES_MAX_DIM = 1000;

  /* ---------- PURE HELPERS (UNIT TESTABLE) ---------- */
  function clamp(val, min, max) {
    const n = Number(val);
    if (!Number.isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
  }

  function computeResizeDimensions(srcW, srcH, maxDim) {
    const w0 = Math.max(1, Number(srcW) || 1);
    const h0 = Math.max(1, Number(srcH) || 1);
    const cap = Math.max(16, Number(maxDim) || 220);
    if (w0 <= cap && h0 <= cap) return { w: Math.round(w0), h: Math.round(h0) };
    if (w0 >= h0) {
      return { w: Math.round(cap), h: Math.max(1, Math.round((h0 * cap) / w0)) };
    }
    return { w: Math.max(1, Math.round((w0 * cap) / h0)), h: Math.round(cap) };
  }

  function computePassportCropRect({ srcW, srcH, frameW, frameH, aspect = DEFAULT_ASPECT, zoom = 1, offsetX = 0, offsetY = 0 }) {
    const sw = Math.max(1, Number(srcW) || 1);
    const sh = Math.max(1, Number(srcH) || 1);
    const ar = Number(aspect) > 0 ? Number(aspect) : DEFAULT_ASPECT;
    const z = clamp(zoom, 1, 4);

    // Base crop box maximizes inside source image at exact aspect ratio
    let baseW = sw;
    let baseH = sw / ar;
    if (baseH > sh) {
      baseH = sh;
      baseW = sh * ar;
    }

    const cropW = baseW / z;
    const cropH = baseH / z;

    // Convert normalized frame drag offsets to source image pixels
    const fw = Math.max(1, Number(frameW) || cropW);
    const fh = Math.max(1, Number(frameH) || cropH);
    const shiftX = (Number(offsetX) || 0) * (cropW / fw);
    const shiftY = (Number(offsetY) || 0) * (cropH / fh);

    const maxX = Math.max(0, sw - cropW);
    const maxY = Math.max(0, sh - cropH);
    const sx = clamp((sw - cropW) / 2 - shiftX, 0, maxX);
    const sy = clamp((sh - cropH) / 2 - shiftY, 0, maxY);

    return { sx, sy, sw: cropW, sh: cropH };
  }

  function formatKB(bytes) {
    const kb = Math.max(0, Number(bytes || 0)) / 1024;
    if (kb < 10) return `${kb.toFixed(1)} KB`;
    return `${Math.round(kb)} KB`;
  }

  /* ---------- STYLE INJECTION ---------- */
  let _stylesDone = false;
  function injectStyles() {
    if (_stylesDone || typeof document === "undefined") return;
    _stylesDone = true;
    const st = document.createElement("style");
    st.id = "ynPhotoToolStyles";
    st.textContent = `
      .ynpt-backdrop {
        position: fixed;
        inset: 0;
        z-index: 99995;
        background: rgba(15, 23, 42, 0.8);
        backdrop-filter: blur(4px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        box-sizing: border-box;
      }
      .ynpt-modal {
        width: 100%;
        max-width: 440px;
        max-height: 94vh;
        overflow-y: auto;
        background: #ffffff;
        color: #0f172a;
        border-radius: 16px;
        border: 1px solid #e2e8f0;
        box-shadow: 0 24px 60px rgba(2, 6, 23, 0.38);
        font-family: 'IBM Plex Sans', system-ui, -apple-system, sans-serif;
        display: flex;
        flex-direction: column;
      }
      .ynpt-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 12px 16px;
        border-bottom: 1px solid #e2e8f0;
      }
      .ynpt-title {
        font-size: 15px;
        font-weight: 700;
        margin: 0;
        color: #0f172a;
      }
      .ynpt-sub {
        font-size: 11.5px;
        color: #64748b;
        margin-top: 2px;
      }
      .ynpt-close {
        width: 32px;
        height: 32px;
        border-radius: 8px;
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #334155;
        font-size: 20px;
        line-height: 1;
        cursor: pointer;
        flex-shrink: 0;
      }
      .ynpt-body {
        padding: 14px 16px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
      }
      .ynpt-stage {
        position: relative;
        width: 100%;
        max-width: 280px;
        aspect-ratio: 3.5 / 4.5;
        background: #0f172a;
        border-radius: 12px;
        overflow: hidden;
        touch-action: none;
        user-select: none;
        border: 2px solid #cbd5e1;
      }
      .ynpt-stage canvas,
      .ynpt-stage video {
        width: 100%;
        height: 100%;
        display: block;
        object-fit: cover;
      }
      .ynpt-guide-oval {
        position: absolute;
        inset: 11% 16% 19% 16%;
        border: 2px dashed rgba(255, 255, 255, 0.85);
        border-radius: 50% / 44%;
        pointer-events: none;
        box-shadow: 0 0 0 999px rgba(2, 6, 23, 0.25);
      }
      .ynpt-crop-grid {
        position: absolute;
        inset: 0;
        pointer-events: none;
        background:
          linear-gradient(to right, rgba(255,255,255,0.4) 1px, transparent 1px) 33.33% 0 / 33.33% 100%,
          linear-gradient(to bottom, rgba(255,255,255,0.4) 1px, transparent 1px) 0 33.33% / 100% 33.33%;
        box-shadow: inset 0 0 0 2px rgba(255,255,255,0.8);
      }
      .ynpt-controls {
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .ynpt-slider-row {
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 12px;
        font-weight: 600;
        color: #334155;
      }
      .ynpt-slider-row input[type="range"] {
        flex: 1;
        accent-color: #0f766e;
      }
      .ynpt-tool-row {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .ynpt-btn {
        min-height: 36px;
        padding: 7px 12px;
        border-radius: 9px;
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #0f172a;
        font-size: 12.5px;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
      }
      .ynpt-btn:hover { background: #f1f5f9; }
      .ynpt-btn-primary {
        border-color: #0f766e;
        background: #0f766e;
        color: #ffffff;
      }
      .ynpt-btn-primary:hover { background: #0d5e58; }
      .ynpt-btn:disabled { opacity: 0.55; cursor: not-allowed; }
      .ynpt-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 12px 16px;
        border-top: 1px solid #e2e8f0;
        background: #f8fafc;
        border-radius: 0 0 16px 16px;
      }
      .ynpt-badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 8px;
        border-radius: 999px;
        background: #ecfdf5;
        border: 1px solid #a7f3d0;
        color: #047857;
        font-size: 11px;
        font-weight: 700;
      }
      .ynpt-err {
        width: 100%;
        padding: 9px 11px;
        border-radius: 9px;
        background: #fef2f2;
        border: 1px solid #fecaca;
        color: #b91c1c;
        font-size: 12px;
        line-height: 1.4;
      }
    `;
    document.head.appendChild(st);
  }

  /* ---------- IMAGE LOADING & ROTATION HELPERS ---------- */
  function readSourceToImage(source) {
    return new Promise((resolve, reject) => {
      if (!source) return reject(new Error("No image selected"));
      const loadUrl = (url) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("Image load nahi ho saki."));
        img.src = url;
      };
      if (typeof source === "string") {
        loadUrl(source);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => loadUrl(String(reader.result || ""));
      reader.onerror = () => reject(new Error("File read error."));
      reader.readAsDataURL(source);
    });
  }

  function makeRotatedCanvas(img, deg) {
    const rot = ((Number(deg) || 0) % 360 + 360) % 360;
    const swap = rot === 90 || rot === 270;
    const c = document.createElement("canvas");
    c.width = swap ? img.naturalHeight || img.height : img.naturalWidth || img.width;
    c.height = swap ? img.naturalWidth || img.width : img.naturalHeight || img.height;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(img, -(img.naturalWidth || img.width) / 2, -(img.naturalHeight || img.height) / 2);
    return c;
  }

  async function compressCanvasToTargetKB(canvas, targetKB = PHOTO_TARGET_KB, fileName = "passport_photo.jpg", minDim = 96) {
    if (global.YouNexDB && typeof global.YouNexDB.compressCanvas === "function") {
      return await global.YouNexDB.compressCanvas(canvas, targetKB, fileName, minDim);
    }
    const maxBytes = Math.max(1024, Number(targetKB || PHOTO_TARGET_KB) * 1024);
    let work = canvas;
    let bestBlob = null;

    const encode = (cv, q) => new Promise((res) => cv.toBlob((b) => res(b), "image/jpeg", q));

    for (let pass = 0; pass < 7; pass++) {
      for (const q of [0.84, 0.72, 0.60, 0.48, 0.36, 0.26, 0.18]) {
        const blob = await encode(work, q);
        if (!blob) continue;
        if (!bestBlob || blob.size < bestBlob.size) bestBlob = blob;
        if (blob.size <= maxBytes) {
          const outName = String(fileName || "photo.jpg").replace(/\.\w+$/, ".jpg");
          return new File([blob], outName, { type: "image/jpeg" });
        }
      }
      const nextW = Math.round(work.width * 0.8);
      const nextH = Math.round(work.height * 0.8);
      if (Math.max(nextW, nextH) < minDim) break;
      const small = document.createElement("canvas");
      small.width = Math.max(48, nextW);
      small.height = Math.max(48, nextH);
      const sctx = small.getContext("2d");
      sctx.fillStyle = "#ffffff";
      sctx.fillRect(0, 0, small.width, small.height);
      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = "high";
      sctx.drawImage(work, 0, 0, small.width, small.height);
      work = small;
    }

    const outName = String(fileName || "photo.jpg").replace(/\.\w+$/, ".jpg");
    return new File([bestBlob], outName, { type: "image/jpeg" });
  }

  function fileToDataUrl(file) {
    return new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ""));
      r.onerror = () => resolve("");
      r.readAsDataURL(file);
    });
  }

  function assignFileToInput(inputEl, file) {
    if (!inputEl || !file) return false;
    try {
      const dt = new DataTransfer();
      dt.items.add(file);
      inputEl.files = dt.files;
      return true;
    } catch (_) {
      return false;
    }
  }

  /* ---------- INTERACTIVE PASSPORT CROPPER MODAL ---------- */
  function openCropper(source, opts = {}) {
    if (typeof document === "undefined") return Promise.resolve(null);
    injectStyles();

    const aspect = Number(opts.aspectRatio) > 0 ? Number(opts.aspectRatio) : DEFAULT_ASPECT;
    const targetKB = Number(opts.targetKB) > 0 ? Number(opts.targetKB) : PHOTO_TARGET_KB;
    const maxDim = Number(opts.maxDim) > 0 ? Number(opts.maxDim) : PHOTO_MAX_DIM;
    const title = opts.title || "Crop Passport Photo";
    const fileName = opts.fileName || "student_photo.jpg";

    return new Promise(async (resolve) => {
      let img;
      try {
        img = await readSourceToImage(source);
      } catch (err) {
        if (typeof opts.onError === "function") opts.onError(err.message);
        return resolve(null);
      }

      let rotation = 0;
      let zoom = 1;
      let offsetX = 0;
      let offsetY = 0;
      let rotatedCanvas = makeRotatedCanvas(img, rotation);

      const backdrop = document.createElement("div");
      backdrop.className = "ynpt-backdrop";
      backdrop.innerHTML = `
        <div class="ynpt-modal" role="dialog" aria-modal="true" aria-label="${title}">
          <div class="ynpt-head">
            <div>
              <h3 class="ynpt-title">${title}</h3>
              <div class="ynpt-sub">Drag &amp; zoom face inside frame · Auto ≤ ${targetKB} KB</div>
            </div>
            <button type="button" class="ynpt-close" data-act="cancel" aria-label="Close">&times;</button>
          </div>
          <div class="ynpt-body">
            <div class="ynpt-stage" id="ynptCropStage" style="aspect-ratio:${aspect};cursor:grab;">
              <canvas id="ynptCropCanvas"></canvas>
              <div class="ynpt-crop-grid"></div>
              <div class="ynpt-guide-oval" style="box-shadow:none;opacity:0.55;"></div>
            </div>
            <div class="ynpt-controls">
              <div class="ynpt-slider-row">
                <span>Zoom</span>
                <input type="range" id="ynptZoomRange" min="1" max="3.5" step="0.02" value="1" />
                <span id="ynptZoomVal" style="min-width:34px;text-align:right;">1.0×</span>
              </div>
              <div class="ynpt-tool-row">
                <button type="button" class="ynpt-btn" data-act="rot-left">↺ Rotate L</button>
                <button type="button" class="ynpt-btn" data-act="rot-right">↻ Rotate R</button>
                <button type="button" class="ynpt-btn" data-act="reset">Reset</button>
              </div>
            </div>
          </div>
          <div class="ynpt-foot">
            <button type="button" class="ynpt-btn" data-act="cancel">Cancel</button>
            <button type="button" class="ynpt-btn ynpt-btn-primary" data-act="apply" id="ynptApplyBtn">Crop &amp; Save (≤${targetKB}KB)</button>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);

      const stage = backdrop.querySelector("#ynptCropStage");
      const canvas = backdrop.querySelector("#ynptCropCanvas");
      const zoomRange = backdrop.querySelector("#ynptZoomRange");
      const zoomVal = backdrop.querySelector("#ynptZoomVal");
      const applyBtn = backdrop.querySelector("#ynptApplyBtn");

      const frameW = Math.round(stage.clientWidth || 260);
      const frameH = Math.round(frameW / aspect);
      canvas.width = frameW * 2;
      canvas.height = frameH * 2;

      const draw = () => {
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const rect = computePassportCropRect({
          srcW: rotatedCanvas.width,
          srcH: rotatedCanvas.height,
          frameW,
          frameH,
          aspect,
          zoom,
          offsetX,
          offsetY
        });
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(rotatedCanvas, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, canvas.width, canvas.height);
        if (zoomVal) zoomVal.textContent = `${zoom.toFixed(1)}×`;
      };
      draw();

      // Pointer drag/pan + pinch-to-zoom
      const pointers = new Map();
      let dragStart = null;
      let pinchStartDist = 0;
      let pinchStartZoom = 1;

      const getPinchDist = () => {
        const pts = Array.from(pointers.values());
        if (pts.length < 2) return 0;
        return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      };

      stage.addEventListener("pointerdown", (e) => {
        stage.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size === 1) {
          dragStart = { x: e.clientX, y: e.clientY, ox: offsetX, oy: offsetY };
          stage.style.cursor = "grabbing";
        } else if (pointers.size === 2) {
          pinchStartDist = getPinchDist();
          pinchStartZoom = zoom;
          dragStart = null;
        }
      });

      stage.addEventListener("pointermove", (e) => {
        if (!pointers.has(e.pointerId)) return;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size === 2 && pinchStartDist > 0) {
          const dist = getPinchDist();
          zoom = clamp(pinchStartZoom * (dist / pinchStartDist), 1, 3.5);
          zoomRange.value = String(zoom);
          draw();
        } else if (pointers.size === 1 && dragStart) {
          offsetX = dragStart.ox + (e.clientX - dragStart.x);
          offsetY = dragStart.oy + (e.clientY - dragStart.y);
          draw();
        }
      });

      const endPtr = (e) => {
        pointers.delete(e.pointerId);
        if (pointers.size === 0) {
          dragStart = null;
          stage.style.cursor = "grab";
        }
      };
      stage.addEventListener("pointerup", endPtr);
      stage.addEventListener("pointercancel", endPtr);

      stage.addEventListener("wheel", (e) => {
        e.preventDefault();
        zoom = clamp(zoom + (e.deltaY < 0 ? 0.12 : -0.12), 1, 3.5);
        zoomRange.value = String(zoom);
        draw();
      }, { passive: false });

      zoomRange.addEventListener("input", () => {
        zoom = clamp(parseFloat(zoomRange.value), 1, 3.5);
        draw();
      });

      const cleanup = () => {
        backdrop.remove();
      };

      backdrop.addEventListener("click", async (e) => {
        const actBtn = e.target.closest("[data-act]");
        if (!actBtn) {
          if (e.target === backdrop) { cleanup(); resolve(null); }
          return;
        }
        const act = actBtn.dataset.act;
        if (act === "cancel") {
          cleanup();
          resolve(null);
        } else if (act === "rot-left") {
          rotation = (rotation - 90 + 360) % 360;
          offsetX = 0; offsetY = 0;
          rotatedCanvas = makeRotatedCanvas(img, rotation);
          draw();
        } else if (act === "rot-right") {
          rotation = (rotation + 90) % 360;
          offsetX = 0; offsetY = 0;
          rotatedCanvas = makeRotatedCanvas(img, rotation);
          draw();
        } else if (act === "reset") {
          rotation = 0; zoom = 1; offsetX = 0; offsetY = 0;
          zoomRange.value = "1";
          rotatedCanvas = makeRotatedCanvas(img, rotation);
          draw();
        } else if (act === "apply") {
          applyBtn.disabled = true;
          applyBtn.textContent = "Compressing...";
          try {
            const outDims = aspect >= 1
              ? { w: maxDim, h: Math.max(1, Math.round(maxDim / aspect)) }
              : { w: Math.max(1, Math.round(maxDim * aspect)), h: maxDim };
            const outCanvas = document.createElement("canvas");
            outCanvas.width = outDims.w;
            outCanvas.height = outDims.h;
            const octx = outCanvas.getContext("2d");
            octx.fillStyle = "#ffffff";
            octx.fillRect(0, 0, outCanvas.width, outCanvas.height);
            octx.imageSmoothingEnabled = true;
            octx.imageSmoothingQuality = "high";
            const rect = computePassportCropRect({
              srcW: rotatedCanvas.width,
              srcH: rotatedCanvas.height,
              frameW,
              frameH,
              aspect,
              zoom,
              offsetX,
              offsetY
            });
            octx.drawImage(rotatedCanvas, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, outCanvas.width, outCanvas.height);
            const file = await compressCanvasToTargetKB(outCanvas, targetKB, fileName, 84);
            const dataUrl = await fileToDataUrl(file);
            cleanup();
            resolve({
              file,
              dataUrl,
              sizeBytes: file.size,
              sizeKB: Number((file.size / 1024).toFixed(1)),
              width: outDims.w,
              height: outDims.h
            });
          } catch (err) {
            applyBtn.disabled = false;
            applyBtn.textContent = `Crop & Save (≤${targetKB}KB)`;
            if (typeof opts.onError === "function") opts.onError(err.message);
          }
        }
      });
    });
  }

  /* ---------- LIVE MOBILE CAMERA CAPTURE MODAL ---------- */
  function openCamera(opts = {}) {
    if (typeof document === "undefined") return Promise.resolve(null);
    injectStyles();

    const aspect = Number(opts.aspectRatio) > 0 ? Number(opts.aspectRatio) : DEFAULT_ASPECT;
    const autoCrop = opts.autoCrop !== false;
    const targetKB = Number(opts.targetKB) > 0 ? Number(opts.targetKB) : PHOTO_TARGET_KB;
    const maxDim = Number(opts.maxDim) > 0 ? Number(opts.maxDim) : PHOTO_MAX_DIM;
    const title = opts.title || "Capture Passport Photo";
    let facingMode = opts.facingMode || "user"; // Front camera default for student selfie

    // Native mobile fallback when getUserMedia is unavailable
    const pickNativeCameraFile = () => new Promise((res) => {
      const inp = document.createElement("input");
      inp.type = "file";
      inp.accept = "image/*";
      inp.setAttribute("capture", facingMode === "environment" ? "environment" : "user");
      inp.style.display = "none";
      document.body.appendChild(inp);
      inp.addEventListener("change", () => {
        const f = inp.files && inp.files[0] ? inp.files[0] : null;
        inp.remove();
        res(f);
      }, { once: true });
      inp.click();
    });

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
      return pickNativeCameraFile().then((f) => {
        if (!f) return null;
        return autoCrop
          ? openCropper(f, { aspectRatio: aspect, targetKB, maxDim, title: "Crop Captured Photo", fileName: "captured_photo.jpg" })
          : { file: f, dataUrl: "", sizeBytes: f.size, sizeKB: Number((f.size / 1024).toFixed(1)) };
      });
    }

    return new Promise((resolve) => {
      let stream = null;
      const backdrop = document.createElement("div");
      backdrop.className = "ynpt-backdrop";
      backdrop.innerHTML = `
        <div class="ynpt-modal" role="dialog" aria-modal="true" aria-label="${title}">
          <div class="ynpt-head">
            <div>
              <h3 class="ynpt-title">${title}</h3>
              <div class="ynpt-sub">Keep face inside oval · Bright lighting recommended</div>
            </div>
            <button type="button" class="ynpt-close" data-act="cancel" aria-label="Close">&times;</button>
          </div>
          <div class="ynpt-body">
            <div class="ynpt-stage" style="aspect-ratio:${aspect};">
              <video id="ynptVideo" autoplay playsinline muted></video>
              <div class="ynpt-guide-oval"></div>
            </div>
            <div id="ynptCamErr" class="ynpt-err" style="display:none;"></div>
            <div class="ynpt-tool-row">
              <button type="button" class="ynpt-btn" data-act="switch">⇄ Flip Camera</button>
              <button type="button" class="ynpt-btn" data-act="native">📁 Mobile Camera / Gallery</button>
            </div>
          </div>
          <div class="ynpt-foot">
            <button type="button" class="ynpt-btn" data-act="cancel">Cancel</button>
            <button type="button" class="ynpt-btn ynpt-btn-primary" data-act="capture" id="ynptSnapBtn" disabled>● Capture Photo</button>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);

      const video = backdrop.querySelector("#ynptVideo");
      const errBox = backdrop.querySelector("#ynptCamErr");
      const snapBtn = backdrop.querySelector("#ynptSnapBtn");

      const stopStream = () => {
        if (stream) {
          try { stream.getTracks().forEach((t) => t.stop()); } catch (_) {}
          stream = null;
        }
      };

      const startStream = async () => {
        stopStream();
        snapBtn.disabled = true;
        errBox.style.display = "none";
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: facingMode }, width: { ideal: 960 }, height: { ideal: 1280 } },
            audio: false
          });
          video.srcObject = stream;
          // Mirror preview when using front camera so positioning feels natural
          video.style.transform = facingMode === "user" ? "scaleX(-1)" : "none";
          await video.play();
          snapBtn.disabled = false;
        } catch (err) {
          errBox.textContent = "Camera permission denied ya available nahi hai. Neeche 'Mobile Camera / Gallery' button dabayein.";
          errBox.style.display = "block";
        }
      };

      startStream();

      const close = () => {
        stopStream();
        backdrop.remove();
      };

      backdrop.addEventListener("click", async (e) => {
        const actBtn = e.target.closest("[data-act]");
        if (!actBtn) {
          if (e.target === backdrop) { close(); resolve(null); }
          return;
        }
        const act = actBtn.dataset.act;
        if (act === "cancel") {
          close();
          resolve(null);
        } else if (act === "switch") {
          facingMode = facingMode === "user" ? "environment" : "user";
          startStream();
        } else if (act === "native") {
          close();
          const f = await pickNativeCameraFile();
          if (!f) return resolve(null);
          const out = autoCrop
            ? await openCropper(f, { aspectRatio: aspect, targetKB, maxDim, title: "Crop Captured Photo", fileName: "captured_photo.jpg" })
            : { file: f, dataUrl: await fileToDataUrl(f), sizeBytes: f.size, sizeKB: Number((f.size / 1024).toFixed(1)) };
          resolve(out);
        } else if (act === "capture") {
          const vw = video.videoWidth || 640;
          const vh = video.videoHeight || 480;
          const cv = document.createElement("canvas");
          cv.width = vw;
          cv.height = vh;
          const ctx = cv.getContext("2d");
          if (facingMode === "user") {
            ctx.translate(vw, 0);
            ctx.scale(-1, 1);
          }
          ctx.drawImage(video, 0, 0, vw, vh);
          const dataUrl = cv.toDataURL("image/jpeg", 0.92);
          close();
          if (autoCrop) {
            const cropped = await openCropper(dataUrl, {
              aspectRatio: aspect,
              targetKB,
              maxDim,
              title: "Crop Captured Photo",
              fileName: "captured_photo.jpg"
            });
            resolve(cropped);
          } else {
            const file = await compressCanvasToTargetKB(cv, targetKB, "captured_photo.jpg", 84);
            resolve({ file, dataUrl: await fileToDataUrl(file), sizeBytes: file.size, sizeKB: Number((file.size / 1024).toFixed(1)) });
          }
        }
      });
    });
  }

  return {
    DEFAULT_ASPECT,
    PHOTO_TARGET_KB,
    NOTES_TARGET_KB,
    PHOTO_MAX_DIM,
    NOTES_MAX_DIM,
    clamp,
    computeResizeDimensions,
    computePassportCropRect,
    formatKB,
    assignFileToInput,
    fileToDataUrl,
    compressCanvasToTargetKB,
    openCropper,
    openCamera
  };
});
