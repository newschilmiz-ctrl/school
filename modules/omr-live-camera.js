/* ============================================================================
   YOUNEX LIVE CAMERA OMR SCANNER (modules/omr-live-camera.js)
   Real-Time Rear-Camera Viewfinder with Live 4-Corner AR Tracking,
   Focus/Stability Gate, Flashlight Torch, Audio Beep, 3-Frame High-Res
   Consensus Capture & Continuous Multi-Sheet Rapid Scanning
   ============================================================================ */

window.YouNexLiveOmr = {
  isOpen: false,
  stream: null,
  videoTrack: null,
  facingMode: "environment",
  torchOn: false,
  torchSupported: false,
  autoCapture: true,
  continuousMode: false,
  busyEvaluating: false,
  cooldownUntil: 0,
  scannedSessionCount: 0,
  lastCapturedResult: null,
  options: {},

  // Real-time tracking loop state
  _loopTimer: null,
  _lastCorners: null,
  _steadyFrames: [], // Array of { corners, alignInfo } when steady & sharp
  _REQUIRED_STEADY: 3,
  _frameCanvas: null,
  _audioCtx: null,

  /* Open Full-Screen Live Camera OMR Viewfinder */
  async open(opts = {}) {
    if (this.isOpen) this.close();
    this.options = opts || {};
    this.isOpen = true;
    this.autoCapture = true;
    this.continuousMode = !!opts.continuousMode;
    this.busyEvaluating = false;
    this.cooldownUntil = 0;
    this.scannedSessionCount = 0;
    this.lastCapturedResult = null;
    this._lastCorners = null;
    this._steadyFrames = [];
    this.torchOn = false;
    this.torchSupported = false;

    this._mountOverlay();
    await this._startCamera();
  },

  close() {
    this.isOpen = false;
    this.busyEvaluating = false;
    if (this._loopTimer) {
      clearTimeout(this._loopTimer);
      this._loopTimer = null;
    }
    this._stopStream();
    if (window.YouNexLiveMonitor) {
      window.YouNexLiveMonitor.stopBroadcast();
      window.YouNexLiveMonitor.closeScannerDrawer();
    }
    const el = document.getElementById("younexLiveOmrOverlay");
    if (el) el.remove();
    if (typeof this.options.onClose === "function") {
      try { this.options.onClose(this.scannedSessionCount); } catch (_) {}
    }
    if (window.EduSaaS && window.EduSaaS._deferredRender) {
      window.EduSaaS._deferredRender = false;
      window.EduSaaS.scheduleRender();
    }
  },

  _stopStream() {
    if (this.stream) {
      try {
        this.stream.getTracks().forEach(t => t.stop());
      } catch (_) {}
    }
    this.stream = null;
    this.videoTrack = null;
    this.torchOn = false;
    this.torchSupported = false;
  },

  _mountOverlay() {
    const existing = document.getElementById("younexLiveOmrOverlay");
    if (existing) existing.remove();

    const examTitle = this.options.examName || "Live OMR Scanner";
    const div = document.createElement("div");
    div.id = "younexLiveOmrOverlay";
    div.style.cssText = [
      "position:fixed", "inset:0", "z-index:99999",
      "background:#020617", "color:#f8fafc",
      "display:flex", "flex-direction:column",
      "font-family:Inter,system-ui,-apple-system,sans-serif",
      "user-select:none", "-webkit-user-select:none",
      "touch-action:manipulation"
    ].join(";");

    div.innerHTML = `
      <!-- TOP BAR -->
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;background:rgba(15,23,42,0.92);border-bottom:1px solid rgba(148,163,184,0.18);z-index:3;">
        <div style="min-width:0;">
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="width:9px;height:9px;border-radius:50%;background:#10b981;box-shadow:0 0 8px #10b981;display:inline-block;"></span>
            <span style="font-size:13.5px;font-weight:800;letter-spacing:0.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${this.continuousMode ? "RAPID BATCH SCANNER · 3-FRAME LOCK" : "LIVE OMR SCANNER · 3-FRAME LOCK"}</span>
          </div>
          <div style="font-size:11px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${this._esc(examTitle)}</div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
          <button id="ynLiveTorchBtn" onclick="YouNexLiveOmr.toggleTorch()" style="display:none;align-items:center;gap:4px;background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:8px;padding:6px 10px;font-size:11.5px;font-weight:700;cursor:pointer;">
            <span class="material-icons-round" style="font-size:16px;">flashlight_on</span> Flash
          </button>
          <button onclick="YouNexLiveOmr.switchCamera()" title="Switch Camera" style="display:inline-flex;align-items:center;gap:4px;background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:8px;padding:6px 10px;font-size:11.5px;font-weight:700;cursor:pointer;">
            <span class="material-icons-round" style="font-size:16px;">cameraswitch</span>
          </button>
          <button onclick="YouNexLiveOmr.close()" style="display:inline-flex;align-items:center;gap:4px;background:#dc2626;color:#fff;border:none;border-radius:8px;padding:6px 11px;font-size:12px;font-weight:800;cursor:pointer;">
            <span class="material-icons-round" style="font-size:16px;">close</span> Close
          </button>
        </div>
      </div>

      <!-- LIVE CAMERA VIEWFINDER STAGE -->
      <div id="ynLiveStage" style="position:relative;flex:1;overflow:hidden;background:#000;display:flex;align-items:center;justify-content:center;">
        <video id="ynLiveVideo" autoplay playsinline muted style="width:100%;height:100%;object-fit:cover;"></video>
        <canvas id="ynLiveCanvas" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;"></canvas>

        <!-- SHUTTER FLASH FEEDBACK -->
        <div id="ynLiveFlash" style="position:absolute;inset:0;background:#10b981;opacity:0;pointer-events:none;transition:opacity 0.22s ease;"></div>

        <!-- LIVE STATUS TELEMETRY BAR -->
        <div style="position:absolute;top:12px;left:12px;right:12px;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none;z-index:2;">
          <div id="ynLiveStatusPill" style="background:rgba(15,23,42,0.86);backdrop-filter:blur(6px);border:1px solid rgba(148,163,184,0.35);border-radius:10px;padding:7px 14px;font-size:12.5px;font-weight:800;color:#fde68a;text-align:center;max-width:94%;">
            Starting Rear HD Camera...
          </div>
          <div id="ynLiveMetricsRow" style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;">
            <span id="ynLiveCornerTag" style="background:rgba(15,23,42,0.82);border:1px solid rgba(148,163,184,0.3);border-radius:6px;padding:3px 8px;font-size:11px;font-weight:700;color:#cbd5e1;">Corners: 0/4</span>
            <span id="ynLiveFocusTag" style="background:rgba(15,23,42,0.82);border:1px solid rgba(148,163,184,0.3);border-radius:6px;padding:3px 8px;font-size:11px;font-weight:700;color:#cbd5e1;">Focus: --</span>
            <span id="ynLiveSteadyTag" style="background:rgba(15,23,42,0.82);border:1px solid rgba(148,163,184,0.3);border-radius:6px;padding:3px 8px;font-size:11px;font-weight:700;color:#cbd5e1;">3-Frame Lock: 0/3</span>
          </div>
        </div>

        <!-- CONTINUOUS MODE INSTANT RESULT POPUP -->
        <div id="ynLiveResultCard" style="display:none;position:absolute;left:12px;right:12px;bottom:14px;z-index:4;background:rgba(15,23,42,0.96);border:2px solid #10b981;border-radius:14px;padding:12px 14px;box-shadow:0 16px 40px rgba(0,0,0,0.65);max-width:520px;margin:0 auto;"></div>

        <!-- CAMERA ERROR / FALLBACK PANEL -->
        <div id="ynLiveErrorBox" style="display:none;position:absolute;inset:16px;z-index:5;background:rgba(15,23,42,0.96);border:1px solid #475569;border-radius:14px;padding:24px;max-width:420px;margin:auto;height:fit-content;text-align:center;">
          <span class="material-icons-round" style="font-size:42px;color:#f59e0b;">no_photography</span>
          <div id="ynLiveErrorTitle" style="font-size:15px;font-weight:800;margin-top:8px;">Camera Access Unavailable</div>
          <div id="ynLiveErrorMsg" style="font-size:12.5px;color:#cbd5e1;margin-top:6px;line-height:1.5;"></div>
          <div style="display:flex;gap:8px;justify-content:center;margin-top:14px;flex-wrap:wrap;">
            <button onclick="YouNexLiveOmr._startCamera()" style="background:#2563eb;color:#fff;border:none;border-radius:8px;padding:8px 14px;font-size:12.5px;font-weight:700;cursor:pointer;">Retry Camera</button>
            <button onclick="YouNexLiveOmr.close()" style="background:#334155;color:#fff;border:none;border-radius:8px;padding:8px 14px;font-size:12.5px;font-weight:700;cursor:pointer;">${this._esc(this.options.closeLabel || "Use Upload / Photo")}</button>
          </div>
        </div>

        ${window.YouNexLiveMonitor ? window.YouNexLiveMonitor.renderScannerDrawerHtml("omr") : ""}
      </div>

      <!-- BOTTOM CONTROL DOCK -->
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:10px 10px;background:rgba(15,23,42,0.96);border-top:1px solid rgba(148,163,184,0.18);z-index:3;">
        <button id="ynLiveAutoBtn" onclick="YouNexLiveOmr.toggleAutoCapture()" style="display:flex;flex-direction:column;align-items:center;gap:2px;background:#064e3b;color:#a7f3d0;border:1px solid #10b981;border-radius:10px;padding:7px 8px;font-size:10.5px;font-weight:800;cursor:pointer;min-width:74px;">
          <span class="material-icons-round" style="font-size:18px;">auto_awesome</span>
          <span id="ynLiveAutoLabel">Auto-Lock: ON</span>
        </button>

        <button id="ynLiveShutterBtn" onclick="YouNexLiveOmr.triggerManualCapture()" title="Capture & Verify Now" style="width:58px;height:58px;border-radius:50%;background:#fff;border:4px solid #10b981;box-shadow:0 0 0 3px rgba(16,185,129,0.28);display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;">
          <span class="material-icons-round" style="font-size:26px;color:#0f172a;">document_scanner</span>
        </button>

        <button id="ynLiveBatchBtn" onclick="YouNexLiveOmr.toggleContinuousMode()" style="display:flex;flex-direction:column;align-items:center;gap:2px;background:${this.continuousMode ? '#1d4ed8' : '#1e293b'};color:${this.continuousMode ? '#dbeafe' : '#cbd5e1'};border:1px solid ${this.continuousMode ? '#3b82f6' : '#475569'};border-radius:10px;padding:7px 8px;font-size:10.5px;font-weight:800;cursor:pointer;min-width:78px;">
          <span class="material-icons-round" style="font-size:18px;">burst_mode</span>
          <span id="ynLiveBatchLabel">${this.continuousMode ? 'Rapid Batch: ON' : 'Single Sheet'}</span>
        </button>

        <button id="ynOmrLiveViewBtn" type="button" class="yn-live-dock-btn ${window.YouNexLiveMonitor?.isBroadcasting ? 'is-casting' : ''}" title="Live WebRTC View & Marks Table" aria-label="Live View and Marks Entry" onclick="if(window.YouNexLiveMonitor)YouNexLiveMonitor.toggleScannerDrawer('omr')">
          <span id="ynOmrLiveDot" class="yn-live-dock-dot" style="background:${window.YouNexLiveMonitor?.isBroadcasting ? '#10b981' : '#64748b'};"></span>
          <span class="material-icons-round" style="font-size:18px;">cast_connected</span>
          <span style="display:inline-flex;align-items:center;gap:3px;">Live View <b id="ynOmrLiveCount" style="background:rgba(56,189,248,0.2);color:#7dd3fc;padding:0 4px;border-radius:4px;font-size:10px;">${window.YouNexLiveMonitor?.entries?.length || 0}</b></span>
        </button>
      </div>
    `;

    document.body.appendChild(div);
  },

  async _startCamera() {
    this._stopStream();
    const errBox = document.getElementById("ynLiveErrorBox");
    if (errBox) errBox.style.display = "none";

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this._showError("Browser Camera API Not Supported", "Is browser/device me live camera available nahi hai. Kripya HTTPS par kholein ya Single/Camera photo upload use karein.");
      return;
    }

    const constraintsList = [
      {
        video: {
          facingMode: { exact: this.facingMode },
          width: { ideal: 1920, min: 1080 },
          height: { ideal: 1080, min: 720 },
          focusMode: "continuous"
        },
        audio: false
      },
      {
        video: {
          facingMode: { ideal: this.facingMode },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        },
        audio: false
      },
      { video: true, audio: false }
    ];

    let stream = null;
    let lastErr = null;
    for (let i = 0; i < constraintsList.length; i++) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraintsList[i]);
        if (stream) break;
      } catch (e) {
        lastErr = e;
      }
    }

    if (!stream || !this.isOpen) {
      if (stream) stream.getTracks().forEach(t => t.stop());
      this._showError(
        "Camera Permission Required",
        (lastErr && lastErr.name === "NotAllowedError")
          ? "Browser me Camera Permission allow karein aur 'Retry Camera' dabayein."
          : "Rear camera start nahi ho saka (" + (lastErr?.message || "Device camera busy") + ")."
      );
      return;
    }

    this.stream = stream;
    this.videoTrack = stream.getVideoTracks()[0] || null;

    // Detect Flashlight / Torch capability & Continuous Auto-Focus
    if (this.videoTrack && typeof this.videoTrack.getCapabilities === "function") {
      try {
        const caps = this.videoTrack.getCapabilities();
        if (caps && caps.torch) {
          this.torchSupported = true;
          const tb = document.getElementById("ynLiveTorchBtn");
          if (tb) tb.style.display = "inline-flex";
        }
        if (caps && caps.focusMode && caps.focusMode.includes("continuous")) {
          this.videoTrack.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
        }
      } catch (_) {}
    }

    const video = document.getElementById("ynLiveVideo");
    if (!video) return;
    video.srcObject = stream;
    try {
      await video.play();
    } catch (_) {}

    this._setStatus("Align all 4 Black Corner Squares inside frame", "#fde68a");
    if (window.YouNexLiveMonitor) {
      window.YouNexLiveMonitor.startBroadcast(stream, "omr", {
        examName: this.options.examName || ""
      });
    }
    this._scheduleNextFrame();
  },

  _showError(title, msg) {
    const box = document.getElementById("ynLiveErrorBox");
    const t = document.getElementById("ynLiveErrorTitle");
    const m = document.getElementById("ynLiveErrorMsg");
    if (t) t.textContent = title;
    if (m) m.textContent = msg;
    if (box) box.style.display = "block";
  },

  async toggleTorch() {
    if (!this.videoTrack || !this.torchSupported) return;
    this.torchOn = !this.torchOn;
    try {
      await this.videoTrack.applyConstraints({ advanced: [{ torch: this.torchOn }] });
      const btn = document.getElementById("ynLiveTorchBtn");
      if (btn) {
        btn.style.background = this.torchOn ? "#eab308" : "#1e293b";
        btn.style.color = this.torchOn ? "#0f172a" : "#f8fafc";
      }
    } catch (_) {
      this.torchOn = false;
    }
  },

  async switchCamera() {
    this.facingMode = this.facingMode === "environment" ? "user" : "environment";
    this._steadyFrames = [];
    this._lastCorners = null;
    await this._startCamera();
    if (window.YouNexLiveMonitor && this.stream) {
      window.YouNexLiveMonitor.updateStreamTrack(this.stream);
    }
  },

  toggleAutoCapture() {
    this.autoCapture = !this.autoCapture;
    const btn = document.getElementById("ynLiveAutoBtn");
    const lbl = document.getElementById("ynLiveAutoLabel");
    if (lbl) lbl.textContent = this.autoCapture ? "Auto-Lock: ON" : "Auto-Lock: OFF";
    if (btn) {
      btn.style.background = this.autoCapture ? "#064e3b" : "#1e293b";
      btn.style.color = this.autoCapture ? "#a7f3d0" : "#cbd5e1";
      btn.style.borderColor = this.autoCapture ? "#10b981" : "#475569";
    }
  },

  toggleContinuousMode() {
    this.continuousMode = !this.continuousMode;
    const btn = document.getElementById("ynLiveBatchBtn");
    const lbl = document.getElementById("ynLiveBatchLabel");
    if (lbl) lbl.textContent = this.continuousMode ? `Rapid Batch (${this.scannedSessionCount})` : "Single Sheet";
    if (btn) {
      btn.style.background = this.continuousMode ? "#1d4ed8" : "#1e293b";
      btn.style.color = this.continuousMode ? "#dbeafe" : "#cbd5e1";
      btn.style.borderColor = this.continuousMode ? "#3b82f6" : "#475569";
    }
  },

  _scheduleNextFrame() {
    if (!this.isOpen) return;
    if (this._loopTimer) clearTimeout(this._loopTimer);
    // ~10 FPS fast live detection loop keeps UI butter-smooth on mid-range Android phones
    this._loopTimer = setTimeout(() => this._tickDetect(), 95);
  },

  _tickDetect() {
    if (!this.isOpen) return;
    const video = document.getElementById("ynLiveVideo");
    const canvas = document.getElementById("ynLiveCanvas");
    if (!video || !canvas || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      return this._scheduleNextFrame();
    }

    if (this.busyEvaluating) {
      this._drawOverlay(canvas, video, this._lastCorners, true, true);
      return this._scheduleNextFrame();
    }

    const now = Date.now();
    const inCooldown = now < this.cooldownUntil;

    let det = null;
    if (window.YouNexOmrScanner && typeof window.YouNexOmrScanner.detectFourCorners === "function") {
      det = window.YouNexOmrScanner.detectFourCorners(video, { maxSize: 420, fast: true });
    }

    const cornerTag = document.getElementById("ynLiveCornerTag");
    const focusTag = document.getElementById("ynLiveFocusTag");
    const steadyTag = document.getElementById("ynLiveSteadyTag");

    if (det && det.locked && det.bothTracksVerified) {
      const q = det.quality || { sharp: true, sharpness: 16, ok: true, hint: "Hold steady" };
      const jitter = this._computeCornerJitter(this._lastCorners, det.corners, video.videoWidth);
      this._lastCorners = det.corners;

      const isSteady = jitter < 0.016; // < 1.6% frame movement between ticks
      const isGoodFrame = det.timingVerified === true && det.bothTracksVerified === true && q.ok && isSteady;

      if (cornerTag) {
        cornerTag.textContent = `4/4 + L${det.leftTrackRatio || 0}%/R${det.rightTrackRatio || 0}% ✓`;
        cornerTag.style.color = "#6ee7b7";
        cornerTag.style.borderColor = "#10b981";
      }
      if (focusTag) {
        focusTag.textContent = q.sharp ? `Sharp ✓ (${q.sharpness})` : `Blur (${q.sharpness})`;
        focusTag.style.color = q.sharp ? "#6ee7b7" : "#fca5a5";
        focusTag.style.borderColor = q.sharp ? "#10b981" : "#ef4444";
      }

      if (!inCooldown && isGoodFrame) {
        this._steadyFrames.push({ corners: det.corners, alignInfo: det });
        if (this._steadyFrames.length > this._REQUIRED_STEADY) {
          this._steadyFrames.shift();
        }
      } else if (!isSteady || !q.ok) {
        this._steadyFrames = [];
      }

      const stCount = this._steadyFrames.length;
      if (steadyTag) {
        steadyTag.textContent = `3-Frame Lock: ${stCount}/${this._REQUIRED_STEADY}`;
        steadyTag.style.color = stCount >= this._REQUIRED_STEADY ? "#6ee7b7" : "#93c5fd";
        steadyTag.style.borderColor = stCount >= this._REQUIRED_STEADY ? "#10b981" : "#3b82f6";
      }

      if (inCooldown) {
        this._setStatus("Sheet Saved! Agli OMR sheet camera ke neeche rakhein...", "#93c5fd");
      } else if (!q.ok) {
        this._setStatus(q.hint || "Hold steady & focus", "#fde68a");
      } else if (!isSteady) {
        this._setStatus("4/4 Corners Locked — Haath 1 second sthir rakhein...", "#6ee7b7");
      } else if (stCount < this._REQUIRED_STEADY) {
        this._setStatus(`Verifying Stability (${stCount}/${this._REQUIRED_STEADY}) — Mat hilayein!`, "#34d399");
      } else {
        this._setStatus("✓ 3-FRAME LOCK ACHIEVED — Capturing Ultra-HD...", "#10b981");
      }

      this._drawOverlay(canvas, video, det.corners, true, false, stCount / this._REQUIRED_STEADY);
      if (window.YouNexLiveMonitor) {
        window.YouNexLiveMonitor.updateTelemetry({
          sourceKind: "omr",
          statusText: document.getElementById("ynLiveStatusPill")?.textContent || "Locked",
          cornersText: cornerTag ? cornerTag.textContent : "4/4 ✓",
          focusText: focusTag ? focusTag.textContent : "--",
          steadyText: steadyTag ? steadyTag.textContent : `${stCount}/${this._REQUIRED_STEADY}`
        });
      }

      if (this.autoCapture && !inCooldown && stCount >= this._REQUIRED_STEADY) {
        this._steadyFrames = [];
        this._captureTripleConsensus(video);
        return;
      }
    } else {
      this._steadyFrames = [];
      this._lastCorners = null;
      if (cornerTag) {
        cornerTag.textContent = det && det.leftTrackRatio !== undefined && (det.leftTrackRatio > 0 || det.rightTrackRatio > 0)
          ? `Cut! L:${det.leftTrackRatio}% R:${det.rightTrackRatio}%`
          : "Corners: 0/4";
        cornerTag.style.color = "#fca5a5";
        cornerTag.style.borderColor = "#ef4444";
      }
      if (focusTag) {
        focusTag.textContent = "Focus: --";
        focusTag.style.color = "#cbd5e1";
        focusTag.style.borderColor = "rgba(148,163,184,0.3)";
      }
      if (steadyTag) {
        steadyTag.textContent = `3-Frame Lock: 0/${this._REQUIRED_STEADY}`;
        steadyTag.style.color = "#cbd5e1";
        steadyTag.style.borderColor = "rgba(148,163,184,0.3)";
      }
      this._setStatus((det && det.quality && det.quality.hint) || "Puri Registered OMR sheet (chaaron black corners + Left/Right timing bars) frame me rakhein", "#fde68a");
      this._drawOverlay(canvas, video, null, false, false, 0);
      if (window.YouNexLiveMonitor) {
        window.YouNexLiveMonitor.updateTelemetry({
          sourceKind: "omr",
          statusText: document.getElementById("ynLiveStatusPill")?.textContent || "Searching sheet...",
          cornersText: cornerTag ? cornerTag.textContent : "0/4",
          focusText: focusTag ? focusTag.textContent : "--",
          steadyText: steadyTag ? steadyTag.textContent : `0/${this._REQUIRED_STEADY}`
        });
      }
    }

    this._scheduleNextFrame();
  },

  _computeCornerJitter(prev, curr, refW) {
    if (!prev || !curr || prev.length !== 4 || curr.length !== 4) return 0;
    let maxD = 0;
    for (let i = 0; i < 4; i++) {
      const d = Math.hypot(curr[i].x - prev[i].x, curr[i].y - prev[i].y);
      if (d > maxD) maxD = d;
    }
    return maxD / Math.max(1, refW);
  },

  /* Capture 3 Full-Resolution Frames 75ms apart for Temporal Consensus Verification! */
  async _captureTripleConsensus(video) {
    if (this.busyEvaluating || !this.isOpen) return;
    this.busyEvaluating = true;
    this._triggerFlash();
    this._playBeep(880, 0.09);
    this._setStatus("Capturing & Triple-Verifying 3 HD Frames...", "#34d399");

    const frames = [];
    const vw = video.videoWidth;
    const vh = video.videoHeight;

    for (let f = 0; f < 3; f++) {
      if (!this.isOpen) return;
      const c = document.createElement("canvas");
      c.width = vw;
      c.height = vh;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(video, 0, 0, vw, vh);
      const imgData = ctx.getImageData(0, 0, vw, vh);
      const det = window.YouNexOmrScanner
        ? window.YouNexOmrScanner.detectFourCorners({ width: vw, height: vh, data: imgData.data }, { maxSize: 900 })
        : null;
      frames.push({
        canvas: c,
        rgba: imgData.data,
        width: vw,
        height: vh,
        det
      });
      if (f < 2) await new Promise(r => setTimeout(r, 75));
    }

    // Filter to frames with strict locked 4 corners + dual timing tracks; fallback to best frame if manual capture
    const lockedFrames = frames.filter(fr => fr.det && fr.det.locked && fr.det.bothTracksVerified);
    const usableFrames = lockedFrames.length ? lockedFrames : [frames[0]];

    try {
      if (typeof this.options.onCapture === "function") {
        const res = await this.options.onCapture({
          frames: usableFrames,
          continuous: this.continuousMode
        });

        if (res && res.rejected) {
          this._playBeep(240, 0.22);
          this._showContinuousResultCard(res);
          this.cooldownUntil = Date.now() + 2600;
          this.busyEvaluating = false;
          this._scheduleNextFrame();
          return;
        }

        this._playBeep(1180, 0.12);
        this.scannedSessionCount++;
        if (this.continuousMode) {
          const lbl = document.getElementById("ynLiveBatchLabel");
          if (lbl) lbl.textContent = `Rapid Batch (${this.scannedSessionCount})`;
          this._showContinuousResultCard(res);
          this.cooldownUntil = Date.now() + 2600;
          this.busyEvaluating = false;
          this._scheduleNextFrame();
        } else {
          this.close();
        }
      } else {
        this.close();
      }
    } catch (err) {
      this._setStatus("Scan Error — Dobara try karein: " + (err?.message || ""), "#fca5a5");
      this.busyEvaluating = false;
      this.cooldownUntil = Date.now() + 1200;
      this._scheduleNextFrame();
    }
  },

  triggerManualCapture() {
    const video = document.getElementById("ynLiveVideo");
    if (!video || video.readyState < 2 || this.busyEvaluating) return;
    this._captureTripleConsensus(video);
  },

  _showContinuousResultCard(res) {
    const card = document.getElementById("ynLiveResultCard");
    if (!card || !res) return;
    if (res.rejected) {
      card.style.borderColor = "#ef4444";
      card.style.display = "block";
      card.innerHTML = `
        <div>
          <div style="font-size:11.5px;font-weight:900;color:#f87171;">✕ SCAN REJECTED — SAVE BLOCKED</div>
          <div style="font-size:14px;font-weight:800;color:#fff;margin-top:3px;">${this._esc(res.rejectTitle || "Invalid / Unregistered OMR")}</div>
          <div style="font-size:11.5px;color:#fecaca;margin-top:4px;line-height:1.45;">${this._esc(res.rejectReason || "Sirf is exam ki QR-registered OMR sheet (chaaron black corners + dono side timing marks) hi scan hogi.")}</div>
        </div>
        <div style="display:flex;gap:8px;margin-top:10px;">
          <button onclick="document.getElementById('ynLiveResultCard').style.display='none';YouNexLiveOmr.cooldownUntil=Date.now()+400;" style="flex:1;background:#ef4444;color:#fff;border:none;border-radius:8px;padding:8px;font-size:12px;font-weight:800;cursor:pointer;">Dobara Sahi Scan Karein</button>
          <button onclick="YouNexLiveOmr.close()" style="background:#334155;color:#fff;border:none;border-radius:8px;padding:8px 12px;font-size:12px;font-weight:700;cursor:pointer;">Close</button>
        </div>
      `;
      return;
    }

    const ok = res.qrVerified && (res.reviewCount || 0) === 0;
    const hideMarks = Boolean(
      (window.YouNexLiveMonitor && typeof window.YouNexLiveMonitor.isMarksHidden === "function" && window.YouNexLiveMonitor.isMarksHidden()) ||
      (window.YouNexLiveMonitorUtils && window.YouNexLiveMonitorUtils.isMarksPrivacyEnabled(window.EduSaaS?.data?.settings))
    );
    card.style.borderColor = ok ? "#10b981" : "#f59e0b";
    card.style.display = "block";
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
        <div>
          <div style="font-size:11px;font-weight:800;color:${ok ? '#34d399' : '#fbbf24'};">
            ✓ REGISTERED OMR VERIFIED · ${res.framesUsed || 3}-FRAME CONSENSUS (${res.consensusPct || 100}%)
          </div>
          <div style="font-size:15px;font-weight:800;color:#fff;margin-top:2px;">${this._esc(res.studentName || "Verified Student")}</div>
          <div style="font-size:11.5px;color:#cbd5e1;margin-top:2px;">
            SET-${this._esc(res.set || "A")}
            ${hideMarks
              ? `· <b style="color:#94a3b8;">Score Hidden (Privacy)</b>`
              : `· <b style="color:#34d399;">${res.correct || 0}✓</b> · <b style="color:#f87171;">${res.wrong || 0}✕</b>`}
            ${res.reviewCount ? `· <b style="color:#fbbf24;">${res.reviewCount} Flagged</b>` : '· <b style="color:#34d399;">0 Flagged</b>'}
          </div>
        </div>
        <div style="text-align:right;">
          ${hideMarks
            ? `<div style="display:inline-flex;align-items:center;gap:4px;font-size:13px;font-weight:800;color:#cbd5e1;background:rgba(100,116,139,0.28);border:1px solid rgba(148,163,184,0.35);border-radius:8px;padding:5px 9px;"><span class="material-icons-round" style="font-size:15px;">visibility_off</span> Hidden</div>`
            : `<div style="font-size:20px;font-weight:900;color:#38bdf8;">${res.finalScore}/${res.totalMarks}</div>`}
          <div style="font-size:10.5px;color:#94a3b8;margin-top:2px;">${res.saved ? 'Auto-Saved ✓' : 'Queued'}</div>
        </div>
      </div>
      <div style="display:flex;gap:8px;margin-top:10px;">
        <button onclick="document.getElementById('ynLiveResultCard').style.display='none';YouNexLiveOmr.cooldownUntil=Date.now()+400;" style="flex:1;background:#10b981;color:#022c22;border:none;border-radius:8px;padding:8px;font-size:12px;font-weight:800;cursor:pointer;">Scan Next Sheet →</button>
        <button onclick="YouNexLiveOmr.close()" style="background:#334155;color:#fff;border:none;border-radius:8px;padding:8px 12px;font-size:12px;font-weight:700;cursor:pointer;">Inspect Sheet</button>
      </div>
    `;
  },

  /* Draw Pixel-Exact AR Tracking Polygon over <video style="object-fit:cover"> */
  _drawOverlay(canvas, video, corners, locked, capturing, progress = 0) {
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(1, Math.round(rect.width));
    const ch = Math.max(1, Math.round(rect.height));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, cw, ch);

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return;

    // Exact object-fit: cover mapping from video pixel coords -> canvas screen coords
    const scale = Math.max(cw / vw, ch / vh);
    const drawW = vw * scale;
    const drawH = vh * scale;
    const offX = (cw - drawW) * 0.5;
    const offY = (ch - drawH) * 0.5;
    const toScreen = (pt) => ({ x: pt.x * scale + offX, y: pt.y * scale + offY });

    // Subtle A4 center framing guide when not locked
    const guideH = Math.min(ch * 0.78, cw * 0.88 * 1.414);
    const guideW = guideH / 1.414;
    const gx = (cw - guideW) * 0.5;
    const gy = (ch - guideH) * 0.5;

    ctx.strokeStyle = locked ? "rgba(16,185,129,0.28)" : "rgba(255,255,255,0.45)";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(gx, gy, guideW, guideH);
    ctx.setLineDash([]);

    // Draw corner guide L-brackets on the A4 frame
    const brk = 24;
    ctx.strokeStyle = locked ? "#10b981" : "#38bdf8";
    ctx.lineWidth = 3.5;
    const drawL = (x, y, dx, dy) => {
      ctx.beginPath();
      ctx.moveTo(x + dx * brk, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + dy * brk);
      ctx.stroke();
    };
    drawL(gx, gy, 1, 1);
    drawL(gx + guideW, gy, -1, 1);
    drawL(gx + guideW, gy + guideH, -1, -1);
    drawL(gx, gy + guideH, 1, -1);

    // Draw Live Locked 4-Corner AR Polygon!
    if (locked && corners && corners.length === 4) {
      const sp = corners.map(toScreen);
      ctx.fillStyle = capturing ? "rgba(16,185,129,0.22)" : "rgba(16,185,129,0.11)";
      ctx.beginPath();
      ctx.moveTo(sp[0].x, sp[0].y);
      ctx.lineTo(sp[1].x, sp[1].y);
      ctx.lineTo(sp[2].x, sp[2].y);
      ctx.lineTo(sp[3].x, sp[3].y);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "#10b981";
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Animated progress sweep line across the locked sheet
      if (progress > 0) {
        const t = Math.min(1, progress);
        const lx = sp[0].x + (sp[3].x - sp[0].x) * t;
        const ly = sp[0].y + (sp[3].y - sp[0].y) * t;
        const rx = sp[1].x + (sp[2].x - sp[1].x) * t;
        const ry = sp[1].y + (sp[2].y - sp[1].y) * t;
        ctx.strokeStyle = "#34d399";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(rx, ry);
        ctx.stroke();
      }

      // Corner Lock Target Circles
      ["TL", "TR", "BR", "BL"].forEach((lbl, idx) => {
        const p = sp[idx];
        ctx.beginPath();
        ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(16,185,129,0.92)";
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#022c22";
        ctx.font = "bold 9px Inter,sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(lbl, p.x, p.y + 3);
      });
    }
  },

  _setStatus(text, color) {
    const el = document.getElementById("ynLiveStatusPill");
    if (el) {
      el.textContent = text;
      if (color) el.style.color = color;
    }
  },

  _triggerFlash() {
    const fl = document.getElementById("ynLiveFlash");
    if (!fl) return;
    fl.style.opacity = "0.52";
    setTimeout(() => { fl.style.opacity = "0"; }, 180);
  },

  _playBeep(freq = 880, dur = 0.09) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!this._audioCtx) this._audioCtx = new AC();
      const ctx = this._audioCtx;
      if (ctx.state === "suspended") ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch (_) {}
  },

  _esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[m]));
  }
};
