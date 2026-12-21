/* ============================================================================
   YOUNEX WEBRTC MULTI-DEVICE LIVE CAMERA & MARKS ENTRY MONITOR
   (modules/omr-live-monitor.js)
   - Same Coaching Admin logged in on Mobile (Scanner) & Laptop (Live Monitor)
   - Streams live OMR / उत्तरपुस्तिका camera over P2P WebRTC (STUN + trickle ICE)
     signaled via Firebase RTDB + same-browser BroadcastChannel
   - Automatic Live Camera Frame Relay fallback if strict NAT/firewall blocks UDP
   - Synchronized Real-Time Marks Entry Live View Table (inline edit + instant save)
   ============================================================================ */

window.YouNexLiveMonitor = {
  ICE_SERVERS: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
    { urls: "stun:stun3.l.google.com:19302" },
    { urls: "stun:stun4.l.google.com:19302" }
  ],

  _bc: null,
  _bcChannelName: "",
  _dbListeners: [],
  _activeTenantId: "",
  _activeExamId: "",
  _viewerId: `V_${Math.random().toString(36).slice(2, 8)}_${Date.now().toString(36)}`,
  _broadcasterSessionId: `B_${Math.random().toString(36).slice(2, 7)}_${Date.now().toString(36)}`,

  // Broadcaster state (Mobile / Scanner side)
  isBroadcasting: false,
  isManualCasting: false,
  broadcasterKind: "omr", // "omr" | "booklet"
  broadcasterStream: null,
  _broadcasterPeers: {}, // viewerId -> { pc, iceCursor, viewerUpdatedAt }
  _relayCanvas: null,
  _relayTimer: null,
  _lastRtdbFrameAt: 0,
  _lastTelemetryAt: 0,

  // Viewer state (Laptop Live Monitor side)
  _viewerPc: null,
  _viewerOfferCreatedAt: 0,
  _lastAutoOfferAt: 0,
  _viewerIceCursor: 0,
  remoteStream: null,
  remoteRelayUrl: "",
  connState: "idle", // "idle" | "waiting" | "connecting" | "connected" | "relay" | "disconnected"
  drawerOpen: false,

  // Synchronized live marks entries & telemetry
  entries: [],
  telemetry: {
    sourceKind: "omr",
    deviceLabel: "Mobile Scanner",
    statusText: "Waiting for mobile scanner...",
    cornersText: "0/4",
    focusText: "--",
    steadyText: "0/3",
    updatedAt: 0
  },

  _utils() {
    return window.YouNexLiveMonitorUtils || null;
  },

  _cleanKey(v, fb = "EXM") {
    const u = this._utils();
    if (u && typeof u.cleanPathKey === "function") return u.cleanPathKey(v, fb);
    return String(v || fb).replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80) || fb;
  },

  _esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  },

  _deviceTag() {
    const w = typeof window !== "undefined" ? window.innerWidth : 1024;
    return w <= 768 ? "Mobile Admin" : "Desktop Admin";
  },

  _getSessionPath(tenantId, examId) {
    const tid = this._cleanKey(tenantId || (window.EduSaaS?.session?.tenantId) || "TEN-DEMO", "TEN");
    const eid = this._cleanKey(examId || "DEFAULT_EXAM", "EXM");
    const root = (window.EduSaaS && window.EduSaaS.TENANT_ROOT) || "edusaas_tenants";
    return `${root}/${tid}/omrLiveSessions/${eid}`;
  },

  /* =========================================================================
     SIGNALING INITIALIZATION (FIREBASE RTDB + BROADCAST CHANNEL)
     ========================================================================= */
  ensureConnected(tenantId, examId) {
    const tid = String(tenantId || window.EduSaaS?.session?.tenantId || "TEN-DEMO");
    const eid = String(examId || window.FullExamMod?.activeExamId || "DEFAULT_EXAM");
    if (this._activeTenantId === tid && this._activeExamId === eid && this._bc) {
      return;
    }

    this._detachListeners();
    this._activeTenantId = tid;
    this._activeExamId = eid;

    const chanName = `younex_omr_live_${this._cleanKey(tid, "TEN")}`;
    this._bcChannelName = chanName;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        if (this._bc) this._bc.close();
        this._bc = new BroadcastChannel(chanName);
        this._bc.onmessage = (ev) => this._handleBcMessage(ev?.data);
      } catch (_) {
        this._bc = null;
      }
    }

    const db = window.EduSaaS && window.EduSaaS.db;
    if (db && typeof db.ref === "function") {
      const basePath = this._getSessionPath(tid, eid);

      // Listen for broadcaster presence & live relay frames
      const bcRef = db.ref(`${basePath}/broadcaster`);
      const onBcVal = (snap) => {
        const val = snap && typeof snap.val === "function" ? snap.val() : null;
        this._onRemoteBroadcasterMeta(val);
      };
      bcRef.on("value", onBcVal);
      this._dbListeners.push({ ref: bcRef, cb: onBcVal });

      // Listen for live synchronized marks entries
      const entRef = db.ref(`${basePath}/entries`);
      const onEntVal = (snap) => {
        const raw = snap && typeof snap.val === "function" ? snap.val() : null;
        if (!raw || typeof raw !== "object") return;
        const incomingList = Object.values(raw).filter(Boolean);
        let changed = false;
        const u = this._utils();
        incomingList.forEach((item) => {
          const merged = u ? u.mergeLiveMarkEntries(this.entries, item) : [item, ...this.entries];
          if (merged.length !== this.entries.length || JSON.stringify(merged[0]) !== JSON.stringify(this.entries[0])) {
            this.entries = merged;
            changed = true;
          }
        });
        if (changed) {
          this.entries.sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
          this._refreshAllUiViews();
        }
      };
      entRef.on("value", onEntVal);
      this._dbListeners.push({ ref: entRef, cb: onEntVal });

      // Listen for viewer join requests when acting as Broadcaster
      const viewersRef = db.ref(`${basePath}/viewers`);
      const onViewersVal = (snap) => {
        if (!this.isBroadcasting) return;
        const viewersMap = snap && typeof snap.val === "function" ? snap.val() : null;
        if (!viewersMap || typeof viewersMap !== "object") return;
        Object.entries(viewersMap).forEach(([vid, pkt]) => {
          if (!pkt || vid === this._viewerId) return;
          if (pkt.offer && pkt.offer.sdp) {
            this._acceptViewerJoin(eid, vid, pkt.offer, Number(pkt.updatedAt || Date.now()), pkt.viewerIce || []);
          }
        });
      };
      viewersRef.on("value", onViewersVal);
      this._dbListeners.push({ ref: viewersRef, cb: onViewersVal });

      // Listen for broadcaster answer + ICE when acting as Viewer
      const myViewerRef = db.ref(`${basePath}/viewers/${this._viewerId}`);
      const onMyViewerVal = (snap) => {
        const pkt = snap && typeof snap.val === "function" ? snap.val() : null;
        if (!pkt || !this._viewerPc) return;
        if (pkt.answer && pkt.answer.sdp && !this._viewerPc.currentRemoteDescription) {
          this._applyBroadcasterAnswer(pkt.answer).catch(() => {});
        }
        if (Array.isArray(pkt.hostIce)) {
          this._drainRemoteIce(this._viewerPc, pkt.hostIce, "_viewerHostIceCursor");
        }
      };
      myViewerRef.on("value", onMyViewerVal);
      this._dbListeners.push({ ref: myViewerRef, cb: onMyViewerVal });
    }
  },

  _detachListeners() {
    this._dbListeners.forEach(({ ref, cb }) => {
      try { if (ref && typeof ref.off === "function") ref.off("value", cb); } catch (_) {}
    });
    this._dbListeners = [];
    if (this._bc) {
      try { this._bc.close(); } catch (_) {}
      this._bc = null;
    }
  },

  _postBc(type, payload = {}) {
    if (!this._bc) return;
    try {
      this._bc.postMessage({
        type,
        examId: this._activeExamId,
        tenantId: this._activeTenantId,
        senderId: this._viewerId,
        ...payload
      });
    } catch (_) {}
  },

  _isFresh(ts, maxMs = 95000) {
    const u = this._utils();
    if (u && typeof u.isFreshSignalingPacket === "function") {
      return u.isFreshSignalingPacket({ updatedAt: ts }, Date.now(), maxMs);
    }
    return ts && (Date.now() - Number(ts)) <= maxMs;
  },

  /* =========================================================================
     BROADCASTER API (CALLED BY OMR / BOOKLET LIVE CAMERAS + SCANNER TOOLBAR)
     ========================================================================= */
  async startBroadcast(stream, kind = "omr", meta = {}) {
    const tid = meta.tenantId || window.EduSaaS?.session?.tenantId || "TEN-DEMO";
    const eid = meta.examId || window.FullExamMod?.activeExamId || "DEFAULT_EXAM";
    this.ensureConnected(tid, eid);

    this.broadcasterKind = kind === "booklet" ? "booklet" : "omr";
    this.broadcasterStream = stream || null;
    this.isBroadcasting = true;

    const now = Date.now();
    const bMeta = {
      active: true,
      kind: this.broadcasterKind,
      sessionId: this._broadcasterSessionId,
      deviceLabel: this._deviceTag(),
      examName: String(meta.examName || ""),
      updatedAt: now
    };
    this.telemetry = {
      ...this.telemetry,
      sourceKind: this.broadcasterKind,
      deviceLabel: bMeta.deviceLabel,
      statusText: "Mobile camera live",
      updatedAt: now
    };

    const db = window.EduSaaS?.db;
    if (db && typeof db.ref === "function") {
      db.ref(`${this._getSessionPath(tid, eid)}/broadcaster`).set(bMeta).catch(() => {});
    }
    this._postBc("BROADCASTER_ONLINE", { meta: bMeta });
    this._startFrameRelayLoop();
    this._refreshScannerLiveIndicators();
  },

  async toggleManualBroadcast(preferredKind = "omr") {
    if (this.isBroadcasting) {
      await this.stopBroadcast();
      if (window.EduSaaS?.toast) window.EduSaaS.toast("Live Broadcast Stopped");
      return false;
    }
    this.isManualCasting = true;
    const activeStream = window.YouNexLiveOmr?.stream || window.YouNexBsebScanner?.cam?.stream || null;
    if (activeStream) {
      await this.startBroadcast(activeStream, preferredKind, {
        examId: window.FullExamMod?.activeExamId,
        examName: window.FullExamMod?.getActiveExam()?.name || ""
      });
      if (window.EduSaaS?.toast) window.EduSaaS.toast("Live Camera Cast ON — Laptop monitor par dekhein!");
      return true;
    }
    // If live modal isn't open yet, launch camera cleanly so real camera stream starts
    if (preferredKind === "booklet" && window.FullExamMod?.openLiveBookletScanner) {
      await window.FullExamMod.openLiveBookletScanner(false);
    } else if (window.FullExamMod?.openLiveOmrScanner) {
      await window.FullExamMod.openLiveOmrScanner(false);
    } else {
      // Fallback: broadcast telemetry & marks table session even without active camera modal
      await this.startBroadcast(null, preferredKind, {
        examId: window.FullExamMod?.activeExamId
      });
    }
    return true;
  },

  updateStreamTrack(newStream) {
    if (!newStream) return;
    this.broadcasterStream = newStream;
    const newTrack = newStream.getVideoTracks ? newStream.getVideoTracks()[0] : null;
    if (!newTrack) return;
    Object.values(this._broadcasterPeers).forEach((entry) => {
      if (!entry || !entry.pc) return;
      try {
        const sender = entry.pc.getSenders().find((s) => s.track && s.track.kind === "video");
        if (sender && typeof sender.replaceTrack === "function") {
          sender.replaceTrack(newTrack).catch(() => {});
        }
      } catch (_) {}
    });
  },

  updateTelemetry(patch = {}) {
    const cleanField = (val, prefix) => {
      let s = String(val == null ? "" : val).trim();
      if (prefix && s.toLowerCase().startsWith(prefix.toLowerCase())) {
        s = s.slice(prefix.length).replace(/^[:\s-]+/, "").trim();
      }
      return s;
    };

    const now = Date.now();
    this.telemetry = {
      ...this.telemetry,
      sourceKind: patch.sourceKind || this.broadcasterKind || this.telemetry.sourceKind,
      statusText: patch.statusText !== undefined ? String(patch.statusText) : this.telemetry.statusText,
      cornersText: patch.cornersText !== undefined ? (cleanField(patch.cornersText, "Corners") || "0/4") : this.telemetry.cornersText,
      focusText: patch.focusText !== undefined ? (cleanField(patch.focusText, "Focus") || "--") : this.telemetry.focusText,
      steadyText: patch.steadyText !== undefined ? (cleanField(patch.steadyText, "3-Frame Lock") || "0/3") : this.telemetry.steadyText,
      updatedAt: now
    };

    this._updateMonitorHudDom();
    if (now - this._lastTelemetryAt < 250) return;
    this._lastTelemetryAt = now;
    this._postBc("TELEMETRY", { telemetry: this.telemetry });
  },

  _startFrameRelayLoop() {
    this._stopFrameRelayLoop();
    const tick = () => {
      if (!this.isBroadcasting) return;
      const vid = document.getElementById("ynLiveVideo") || document.getElementById("ynBsebVideo");
      const hasConnectedPeer = Object.values(this._broadcasterPeers).some(
        (p) => p && p.pc && p.pc.connectionState === "connected"
      );

      if (hasConnectedPeer) {
        const now = Date.now();
        if (now - this._lastRtdbFrameAt > 20000) {
          this._lastRtdbFrameAt = now;
          const db = window.EduSaaS?.db;
          if (db && typeof db.ref === "function" && this._activeTenantId) {
            db.ref(`${this._getSessionPath(this._activeTenantId, this._activeExamId)}/broadcaster`).update({
              active: true,
              previewFrame: "",
              updatedAt: now
            }).catch(() => {});
          }
        }
        this._relayTimer = setTimeout(tick, 1000);
        return;
      }

      if (vid && vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
        try {
          if (!this._relayCanvas) this._relayCanvas = document.createElement("canvas");
          const c = this._relayCanvas;
          const targetW = 420;
          const targetH = Math.max(180, Math.round((vid.videoHeight / vid.videoWidth) * targetW));
          if (c.width !== targetW || c.height !== targetH) {
            c.width = targetW;
            c.height = targetH;
          }
          const ctx = c.getContext("2d");
          ctx.drawImage(vid, 0, 0, targetW, targetH);
          const frameUrl = c.toDataURL("image/jpeg", 0.56);
          const now = Date.now();
          this._postBc("PREVIEW_FRAME", { frameUrl, updatedAt: now, telemetry: this.telemetry });

          if (now - this._lastRtdbFrameAt > 1400) {
            this._lastRtdbFrameAt = now;
            const db = window.EduSaaS?.db;
            if (db && typeof db.ref === "function" && this._activeTenantId) {
              db.ref(`${this._getSessionPath(this._activeTenantId, this._activeExamId)}/broadcaster`).update({
                previewFrame: frameUrl,
                updatedAt: now
              }).catch(() => {});
            }
          }
        } catch (_) {}
      }
      this._relayTimer = setTimeout(tick, 320);
    };
    this._relayTimer = setTimeout(tick, 180);
  },

  _stopFrameRelayLoop() {
    if (this._relayTimer) {
      clearTimeout(this._relayTimer);
      this._relayTimer = null;
    }
  },

  async stopBroadcast() {
    this.isBroadcasting = false;
    this.isManualCasting = false;
    this._stopFrameRelayLoop();

    Object.values(this._broadcasterPeers).forEach((entry) => {
      try { if (entry && entry.pc) entry.pc.close(); } catch (_) {}
    });
    this._broadcasterPeers = {};
    this.broadcasterStream = null;

    const db = window.EduSaaS?.db;
    if (db && typeof db.ref === "function" && this._activeTenantId) {
      db.ref(`${this._getSessionPath(this._activeTenantId, this._activeExamId)}/broadcaster`).update({
        active: false,
        previewFrame: "",
        updatedAt: Date.now()
      }).catch(() => {});
    }
    this._postBc("BROADCASTER_OFFLINE", {});
    this._refreshScannerLiveIndicators();
  },

  /* =========================================================================
     WEBRTC PEER CONNECTION HANDSHAKE (HOST <-> VIEWER)
     ========================================================================= */
  async _acceptViewerJoin(examId, viewerId, remoteOffer, updatedAt = 0, remoteIceList = []) {
    if (!this.isBroadcasting || !viewerId || viewerId === this._viewerId) return;
    const prev = this._broadcasterPeers[viewerId];
    if (prev && prev.pc) {
      const sameTs = updatedAt && Math.abs(Number(updatedAt) - Number(prev.viewerUpdatedAt || 0)) < 1200;
      const sameSdp = remoteOffer && remoteOffer.sdp && prev.lastOfferSdp === remoteOffer.sdp;
      if (sameTs || sameSdp || prev.pc.connectionState === "connected") {
        if (Array.isArray(remoteIceList) && remoteIceList.length) {
          this._drainRemoteIce(prev.pc, remoteIceList, "hostAppliedCursor", prev);
        }
        return;
      }
      try { prev.pc.close(); } catch (_) {}
    }

    if (typeof RTCPeerConnection === "undefined") return;
    const pc = new RTCPeerConnection({ iceServers: this.ICE_SERVERS });
    const stateObj = {
      pc,
      viewerUpdatedAt: Number(updatedAt || Date.now()),
      lastOfferSdp: remoteOffer?.sdp || "",
      hostIce: [],
      hostAppliedCursor: 0
    };
    this._broadcasterPeers[viewerId] = stateObj;

    if (this.broadcasterStream) {
      try {
        this.broadcasterStream.getTracks().forEach((track) => pc.addTrack(track, this.broadcasterStream));
      } catch (_) {}
    }

    const basePath = this._getSessionPath(this._activeTenantId, examId || this._activeExamId);
    const viewerRef = window.EduSaaS?.db?.ref(`${basePath}/viewers/${this._cleanKey(viewerId, "V")}`);

    pc.onicecandidate = (ev) => {
      if (!ev.candidate) return;
      const cand = ev.candidate.toJSON ? ev.candidate.toJSON() : {
        candidate: ev.candidate.candidate,
        sdpMid: ev.candidate.sdpMid,
        sdpMLineIndex: ev.candidate.sdpMLineIndex
      };
      stateObj.hostIce.push(cand);
      this._postBc("HOST_ICE", { targetViewerId: viewerId, candidate: cand });
      if (viewerRef) {
        viewerRef.update({ hostIce: stateObj.hostIce, updatedAt: Date.now() }).catch(() => {});
      }
    };

    try {
      if (remoteOffer && remoteOffer.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(remoteOffer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        const answerPayload = { type: answer.type, sdp: answer.sdp };
        this._postBc("HOST_ANSWER", { targetViewerId: viewerId, answer: answerPayload });
        if (viewerRef) {
          await viewerRef.update({ answer: answerPayload, updatedAt: Date.now() });
        }
        if (Array.isArray(remoteIceList) && remoteIceList.length) {
          this._drainRemoteIce(pc, remoteIceList, "hostAppliedCursor", stateObj);
        }
      }
    } catch (_) {}
  },

  needsViewerConnect(examId, tenantId) {
    const tid = String(tenantId || window.EduSaaS?.session?.tenantId || "TEN-DEMO");
    const eid = String(examId || window.FullExamMod?.activeExamId || "DEFAULT_EXAM");
    if (this._activeTenantId !== tid || this._activeExamId !== eid) return true;
    if (!this._viewerPc) return true;
    const st = this._viewerPc.connectionState;
    if (st === "connected") return false;
    if ((st === "new" || st === "connecting") && (Date.now() - Number(this._viewerOfferCreatedAt || 0)) < 12000) {
      return false;
    }
    return true;
  },

  async connectViewer(examId, tenantId, force = false) {
    if (!force && !this.needsViewerConnect(examId, tenantId)) {
      this.attachMonitorVideo();
      return;
    }
    this.ensureConnected(tenantId, examId);
    this.connState = "connecting";
    this._updateMonitorStatusDom();

    // Ask any same-browser broadcaster tab for immediate handshake + latest entries
    this._postBc("VIEWER_PROBE", { viewerId: this._viewerId });

    // Also probe RTDB for cross-device mobile broadcaster
    const db = window.EduSaaS?.db;
    if (db && typeof db.ref === "function") {
      try {
        const snap = await db.ref(`${this._getSessionPath(this._activeTenantId, this._activeExamId)}/broadcaster`).once("value");
        const val = snap && typeof snap.val === "function" ? snap.val() : null;
        if (val && val.active && this._isFresh(val.updatedAt, 95000)) {
          this._onRemoteBroadcasterMeta(val);
        } else if (!this.remoteStream && !this.remoteRelayUrl) {
          this.connState = "waiting";
          this._updateMonitorStatusDom();
        }
      } catch (_) {}
    }

    await this._initiateViewerOffer();
  },

  async _initiateViewerOffer() {
    if (typeof RTCPeerConnection === "undefined") {
      this.connState = this.remoteRelayUrl ? "relay" : "waiting";
      this._updateMonitorStatusDom();
      return;
    }

    if (this._viewerPc) {
      try { this._viewerPc.close(); } catch (_) {}
      this._viewerPc = null;
    }

    const pc = new RTCPeerConnection({ iceServers: this.ICE_SERVERS });
    this._viewerPc = pc;
    this._viewerOfferCreatedAt = Date.now();
    this._viewerIceCursor = 0;
    this._viewerHostIceCursor = 0;
    const localIce = [];

    try { pc.addTransceiver("video", { direction: "recvonly" }); } catch (_) {}

    pc.ontrack = (ev) => {
      const stream = (ev.streams && ev.streams[0]) || new MediaStream([ev.track]);
      this.remoteStream = stream;
      this.connState = "connected";
      this._syncMonitorVideoDom();
      this._updateMonitorStatusDom();
    };

    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === "connected") {
        this.connState = "connected";
      } else if (st === "failed" || st === "disconnected" || st === "closed") {
        this.connState = this.remoteRelayUrl ? "relay" : "waiting";
      }
      this._updateMonitorStatusDom();
    };

    const basePath = this._getSessionPath(this._activeTenantId, this._activeExamId);
    const viewerRef = window.EduSaaS?.db?.ref(`${basePath}/viewers/${this._cleanKey(this._viewerId, "V")}`);

    pc.onicecandidate = (ev) => {
      if (!ev.candidate) return;
      const cand = ev.candidate.toJSON ? ev.candidate.toJSON() : {
        candidate: ev.candidate.candidate,
        sdpMid: ev.candidate.sdpMid,
        sdpMLineIndex: ev.candidate.sdpMLineIndex
      };
      localIce.push(cand);
      this._postBc("VIEWER_ICE", { viewerId: this._viewerId, candidate: cand });
      if (viewerRef) {
        viewerRef.update({ viewerIce: localIce, updatedAt: Date.now() }).catch(() => {});
      }
    };

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const offerPayload = { type: offer.type, sdp: offer.sdp };
      const joinedAt = Date.now();
      this._postBc("VIEWER_JOIN", { viewerId: this._viewerId, offer: offerPayload, updatedAt: joinedAt });
      if (viewerRef) {
        await viewerRef.update({
          viewerId: this._viewerId,
          offer: offerPayload,
          updatedAt: joinedAt
        });
      }
    } catch (_) {}
  },

  async _applyBroadcasterAnswer(answer) {
    if (!this._viewerPc || !answer || !answer.sdp) return;
    if (this._viewerPc.signalingState === "have-local-offer") {
      await this._viewerPc.setRemoteDescription(new RTCSessionDescription(answer));
    }
  },

  _drainRemoteIce(pc, candList, cursorField, hostObj = null) {
    const target = hostObj || this;
    const start = Number(target[cursorField] || 0);
    for (let i = start; i < candList.length; i++) {
      const c = candList[i];
      if (c && c.candidate) {
        pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
      }
    }
    target[cursorField] = candList.length;
  },

  _hasPlayingMonitorVideo() {
    const vid = document.getElementById("ynLiveMonitorVideo");
    return Boolean(vid && vid.srcObject && vid.readyState >= 2 && vid.videoWidth > 0);
  },

  _onRemoteBroadcasterMeta(val) {
    if (!val) return;
    if (val.active && this._isFresh(val.updatedAt, 95000)) {
      this.telemetry = {
        ...this.telemetry,
        sourceKind: val.kind || this.telemetry.sourceKind,
        deviceLabel: val.deviceLabel || "Mobile Admin",
        updatedAt: val.updatedAt || Date.now()
      };
      if (val.previewFrame) {
        this.remoteRelayUrl = val.previewFrame;
        if (this.connState !== "connected") this.connState = "relay";
      } else if (this.connState === "idle" || this.connState === "waiting") {
        this.connState = "connecting";
      }
      const now = Date.now();
      const pcSt = this._viewerPc ? this._viewerPc.connectionState : "";
      const canOffer = !this._viewerPc || pcSt === "closed" || pcSt === "failed";
      if (!this.isBroadcasting && canOffer && (now - Number(this._lastAutoOfferAt || 0)) > 6000) {
        this._lastAutoOfferAt = now;
        this._initiateViewerOffer();
      }
      if (!this._hasPlayingMonitorVideo()) {
        this._syncMonitorVideoDom();
      }
      this._updateMonitorStatusDom();
    } else if (val.active === false) {
      this.remoteRelayUrl = "";
      if (!this.isBroadcasting && !this.remoteStream) {
        this.connState = "waiting";
        this._syncMonitorVideoDom();
        this._updateMonitorStatusDom();
      }
    }
  },

  _handleBcMessage(msg) {
    if (!msg || !msg.type) return;
    if (msg.examId && this._activeExamId && msg.examId !== this._activeExamId && msg.examId !== "DEFAULT_EXAM") {
      return;
    }

    if (msg.type === "VIEWER_PROBE" && this.isBroadcasting) {
      this._postBc("BROADCASTER_ONLINE", {
        meta: {
          active: true,
          kind: this.broadcasterKind,
          deviceLabel: this._deviceTag(),
          updatedAt: Date.now()
        },
        entries: this.entries
      });
    } else if (msg.type === "VIEWER_JOIN" && this.isBroadcasting) {
      this._acceptViewerJoin(msg.examId || this._activeExamId, msg.viewerId, msg.offer || null, msg.updatedAt || Date.now());
    } else if (msg.type === "VIEWER_ICE" && this.isBroadcasting) {
      const peer = this._broadcasterPeers[msg.viewerId];
      if (peer && peer.pc && msg.candidate) {
        peer.pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
      }
    } else if (msg.type === "BROADCASTER_ONLINE") {
      if (msg.senderId === this._viewerId && this.isBroadcasting) return;
      if (Array.isArray(msg.entries) && msg.entries.length) {
        const u = this._utils();
        msg.entries.forEach((e) => {
          this.entries = u ? u.mergeLiveMarkEntries(this.entries, e) : [e, ...this.entries];
        });
        this._refreshAllUiViews();
      }
      if (!this.isBroadcasting) {
        if (this.needsViewerConnect(this._activeExamId, this._activeTenantId)) {
          this.connState = "connecting";
          this._updateMonitorStatusDom();
          this._initiateViewerOffer();
        }
      }
    } else if (msg.type === "BROADCASTER_OFFLINE") {
      this.remoteStream = null;
      this.remoteRelayUrl = "";
      this.connState = "waiting";
      this._syncMonitorVideoDom();
      this._updateMonitorStatusDom();
    } else if (msg.type === "HOST_ANSWER" && msg.targetViewerId === this._viewerId) {
      this._applyBroadcasterAnswer(msg.answer).catch(() => {});
    } else if (msg.type === "HOST_ICE" && msg.targetViewerId === this._viewerId && this._viewerPc && msg.candidate) {
      this._viewerPc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
    } else if (msg.type === "PREVIEW_FRAME") {
      if (msg.senderId === this._viewerId && this.isBroadcasting) return;
      this.remoteRelayUrl = msg.frameUrl || "";
      if (msg.telemetry) this.telemetry = { ...this.telemetry, ...msg.telemetry };
      if (!this._hasPlayingMonitorVideo()) {
        if (this.connState !== "connected") this.connState = "relay";
        this._syncMonitorVideoDom();
        this._updateMonitorStatusDom();
      }
      this._updateMonitorHudDom();
    } else if (msg.type === "TELEMETRY") {
      if (msg.telemetry) {
        this.telemetry = { ...this.telemetry, ...msg.telemetry };
        this._updateMonitorHudDom();
      }
    } else if (msg.type === "MARKS_SYNC" && msg.entry) {
      const u = this._utils();
      this.entries = u ? u.mergeLiveMarkEntries(this.entries, msg.entry) : [msg.entry, ...this.entries];
      this.entries.sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
      this._refreshAllUiViews();
    } else if (msg.type === "CLEAR_ENTRIES") {
      this.entries = [];
      this._refreshAllUiViews();
    }
  },

  /* =========================================================================
     SYNCHRONIZED MARKS ENTRY LIVE VIEW TABLE ACTIONS
     ========================================================================= */
  publishScanEntry(rawOrExamId, extra = null) {
    let payload = null;
    let examId = this._activeExamId;
    if (typeof rawOrExamId === "string" && extra && typeof extra === "object") {
      examId = rawOrExamId;
      payload = { ...extra, examId };
    } else if (rawOrExamId && typeof rawOrExamId === "object") {
      payload = { ...rawOrExamId };
      examId = payload.examId || this._activeExamId;
    } else {
      return null;
    }

    const tid = window.EduSaaS?.session?.tenantId || this._activeTenantId || "TEN-DEMO";
    this.ensureConnected(tid, examId);

    const now = Date.now();
    const u = this._utils();
    const normalized = u ? u.normalizeLiveMarkEntry({
      ...payload,
      examId: examId || this._activeExamId,
      sourceDevice: payload.sourceDevice || this._deviceTag(),
      updatedAt: payload.updatedAt || now,
      timeLabel: payload.timeLabel || new Date(now).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    }) : payload;

    this.entries = u ? u.mergeLiveMarkEntries(this.entries, normalized) : [normalized, ...this.entries];
    this.entries.sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));

    this._postBc("MARKS_SYNC", { entry: normalized });
    const db = window.EduSaaS?.db;
    if (db && typeof db.ref === "function") {
      const safeRowId = this._cleanKey(normalized.id, `ROW_${now}`);
      db.ref(`${this._getSessionPath(tid, examId)}/entries/${safeRowId}`).set(normalized).catch(() => {});
    }

    this._refreshAllUiViews();
    return normalized;
  },

  updateEntryMarks(entryId, rawValue) {
    const idx = this.entries.findIndex((e) => e.id === entryId);
    if (idx < 0) return;
    const item = this.entries[idx];
    if (item.rejected) return;
    const u = this._utils();
    const clamped = u ? u.clampMarks(rawValue, item.maxMarks) : Math.max(0, Math.min(item.maxMarks || 100, Number(rawValue) || 0));
    if (clamped === "") return;

    const updated = {
      ...item,
      score: clamped,
      saved: false,
      updatedAt: Date.now(),
      timeLabel: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    };
    this.entries[idx] = updated;
    this._postBc("MARKS_SYNC", { entry: updated });

    const db = window.EduSaaS?.db;
    if (db && typeof db.ref === "function") {
      const safeRowId = this._cleanKey(updated.id, "ROW");
      db.ref(`${this._getSessionPath(this._activeTenantId, updated.examId || this._activeExamId)}/entries/${safeRowId}`).set(updated).catch(() => {});
    }
    this._refreshAllUiViews();
  },

  async saveEntryToResults(entryId) {
    const item = this.entries.find((e) => e.id === entryId);
    if (!item || item.rejected || !item.stuId) {
      if (window.EduSaaS?.toast) window.EduSaaS.toast("Save Blocked: Sirf QR/Code-39 verified student row save ho sakti hai.");
      return false;
    }
    if (!window.EduSaaS?.canWrite || !window.EduSaaS.canWrite()) return false;

    const examId = item.examId || window.FullExamMod?.activeExamId || this._activeExamId;
    const exam = (window.EduSaaS.data?.fullExams || {})[examId] || window.FullExamMod?.getActiveExam();
    if (!exam) return false;

    const tid = window.EduSaaS.session.tenantId;
    const root = window.EduSaaS.TENANT_ROOT;
    const tasks = [];

    try {
      if (item.kind === "booklet") {
        const clamped = Number(item.score || 0);
        const scanRecord = {
          stuId: item.stuId,
          marks: clamped,
          maxMarks: Number(item.maxMarks || 50),
          tens: Math.floor(Math.min(99, Math.round(clamped)) / 10),
          ones: Math.min(99, Math.round(clamped)) % 10,
          serial: item.serial || "",
          matchedBy: "live_monitor",
          qrVerified: Boolean(item.qrVerified),
          barcodeVerified: Boolean(item.barcodeVerified),
          scannedAt: window.EduSaaS.nowStamp()
        };
        if (!exam.subjectiveScores) exam.subjectiveScores = {};
        exam.subjectiveScores[item.stuId] = clamped;
        if (!exam.bookletScans) exam.bookletScans = {};
        exam.bookletScans[item.stuId] = scanRecord;
        if (!exam.examAttendance) exam.examAttendance = {};
        exam.examAttendance[item.stuId] = "Present";

        tasks.push(
          window.EduSaaS.db.ref(`${root}/${tid}/fullExams/${exam.id}/subjectiveScores/${item.stuId}`).set(clamped),
          window.EduSaaS.db.ref(`${root}/${tid}/fullExams/${exam.id}/bookletScans/${item.stuId}`).set(scanRecord),
          window.EduSaaS.db.ref(`${root}/${tid}/fullExams/${exam.id}/examAttendance/${item.stuId}`).set("Present")
        );

        const attempts = (window.EduSaaS.data?.examAttempts || {})[exam.id] || {};
        const att = attempts[item.stuId];
        const objScore = att && att.score !== undefined ? Number(att.score) : 0;
        const pubTotal = exam.examPattern === "mixed" ? Math.round((objScore + clamped) * 100) / 100 : clamped;
        if (exam.resultPublished || exam.autoPublishResult) {
          tasks.push(window.EduSaaS.db.ref(`${root}/${tid}/results/${exam.id}/${item.stuId}`).set(pubTotal));
        }
      } else {
        const clamped = Number(item.score || 0);
        const totalKeyQs = Object.keys(((exam.answerKeys || {})[item.set || "A"]) || {}).length;
        const scoring = window.FullExamMod
          ? window.FullExamMod.getOmrScoringMeta(exam, totalKeyQs)
          : { markPerQ: 1, omrMaxMarks: Number(item.maxMarks || 100) };

        const attemptObj = {
          studentId: item.stuId,
          submitted: true,
          set: item.set || "A",
          correct: Number(item.correct || 0),
          wrong: Number(item.wrong || 0),
          unattempted: Number(item.unattempted || 0),
          score: clamped,
          markPerQ: scoring.markPerQ,
          omrMaxMarks: Number(item.maxMarks || scoring.omrMaxMarks || 100),
          totalMarks: Number(item.maxMarks || scoring.omrMaxMarks || 100),
          qrVerified: Boolean(item.qrVerified),
          answers: item.answers || {},
          evaluatedAt: window.EduSaaS.nowStamp()
        };

        if (!window.EduSaaS.data.examAttempts) window.EduSaaS.data.examAttempts = {};
        if (!window.EduSaaS.data.examAttempts[exam.id]) window.EduSaaS.data.examAttempts[exam.id] = {};
        window.EduSaaS.data.examAttempts[exam.id][item.stuId] = attemptObj;
        if (!exam.examAttendance) exam.examAttendance = {};
        exam.examAttendance[item.stuId] = "Present";

        tasks.push(
          window.EduSaaS.db.ref(`${root}/${tid}/examAttempts/${exam.id}/${item.stuId}`).set(attemptObj),
          window.EduSaaS.db.ref(`${root}/${tid}/fullExams/${exam.id}/examAttendance/${item.stuId}`).set("Present")
        );

        const existingSubj = Number((exam.subjectiveScores || {})[item.stuId] || 0);
        const pubVal = exam.examPattern === "mixed" ? Math.round((clamped + existingSubj) * 100) / 100 : clamped;
        if (exam.resultPublished || exam.autoPublishResult) {
          tasks.push(window.EduSaaS.db.ref(`${root}/${tid}/results/${exam.id}/${item.stuId}`).set(pubVal));
        }
      }

      await Promise.all(tasks);
      item.saved = true;
      item.updatedAt = Date.now();
      this._postBc("MARKS_SYNC", { entry: item });
      if (window.EduSaaS.db) {
        window.EduSaaS.db.ref(`${this._getSessionPath(tid, exam.id)}/entries/${this._cleanKey(item.id, "ROW")}`).set(item).catch(() => {});
      }
      if (window.EduSaaS.toast) window.EduSaaS.toast(`Saved ✓ ${item.stuName}: ${item.score}/${item.maxMarks}`);
      this._refreshAllUiViews();
      if (window.EduSaaS.renderAll) window.EduSaaS.renderAll();
      return true;
    } catch (err) {
      if (window.EduSaaS?.toast) window.EduSaaS.toast("Save Error: " + (err?.message || "Retry"));
      return false;
    }
  },

  async saveAllVerifiedEntries() {
    const targets = this.entries.filter((e) => !e.rejected && e.stuId && !e.saved);
    if (!targets.length) {
      if (window.EduSaaS?.toast) window.EduSaaS.toast("Sabhi verified entries pehle se Saved hain.");
      return 0;
    }
    let count = 0;
    for (const item of targets) {
      const ok = await this.saveEntryToResults(item.id);
      if (ok) count++;
    }
    if (window.EduSaaS?.toast && count > 0) {
      window.EduSaaS.toast(`${count} student marks results me save ho gaye!`);
    }
    return count;
  },

  isMarksHidden() {
    const u = this._utils();
    const settings = window.EduSaaS?.data?.settings;
    if (u && typeof u.isMarksPrivacyEnabled === "function") {
      return u.isMarksPrivacyEnabled(settings);
    }
    return Boolean(settings && settings.hideScanMarks === true);
  },

  setHideMarks(nextVal, { silent = false } = {}) {
    const hidden = Boolean(nextVal);
    if (window.EduSaaS) {
      if (!window.EduSaaS.data) window.EduSaaS.data = {};
      if (!window.EduSaaS.data.settings) window.EduSaaS.data.settings = {};
      window.EduSaaS.data.settings.hideScanMarks = hidden;
      const tid = window.EduSaaS.session?.tenantId;
      if (window.EduSaaS.db && typeof window.EduSaaS.db.ref === "function" && tid && (!window.EduSaaS.canWrite || window.EduSaaS.canWrite())) {
        window.EduSaaS.db.ref(`${window.EduSaaS.TENANT_ROOT}/${tid}/settings/hideScanMarks`).set(hidden).catch(() => {});
      }
      if (!silent && typeof window.EduSaaS.toast === "function") {
        window.EduSaaS.toast(hidden ? "Marks Hidden (Privacy Mode ON)" : "Marks Visible (Privacy Mode OFF)");
      }
    }
    this._refreshAllUiViews();
    return hidden;
  },

  toggleHideMarks() {
    return this.setHideMarks(!this.isMarksHidden());
  },

  exportCsv() {
    if (!this.entries.length) {
      if (window.EduSaaS?.toast) window.EduSaaS.toast("Export karne ke liye koi live marks entry nahi hai.");
      return;
    }
    const u = this._utils();
    const csv = u ? u.buildMarksEntryCsv(this.entries, { hideMarks: this.isMarksHidden() }) : "";
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Live_Marks_Monitor_${this._cleanKey(this._activeExamId, "Exam")}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  clearEntries() {
    this.entries = [];
    this._postBc("CLEAR_ENTRIES", {});
    const db = window.EduSaaS?.db;
    if (db && typeof db.ref === "function" && this._activeTenantId) {
      db.ref(`${this._getSessionPath(this._activeTenantId, this._activeExamId)}/entries`).remove().catch(() => {});
    }
    this._refreshAllUiViews();
  },

  /* =========================================================================
     UI DRAWER & LIVE MONITOR DOM RENDERERS + SURGICAL SYNC
     ========================================================================= */
  toggleScannerDrawer(prefix = "omr") {
    this.drawerOpen = !this.drawerOpen;
    const p = prefix === "bseb" ? "bseb" : "omr";
    const drawer = document.getElementById(p === "bseb" ? "ynBsebLiveDrawer" : "ynOmrLiveDrawer");
    if (drawer) {
      drawer.classList.toggle("open", this.drawerOpen);
      const body = drawer.querySelector(".yn-scan-drawer-body");
      if (body) body.innerHTML = this.renderMarksTableHtml({ compact: true });
    }
    this._refreshScannerLiveIndicators();
  },

  closeScannerDrawer() {
    this.drawerOpen = false;
    ["ynOmrLiveDrawer", "ynBsebLiveDrawer"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.remove("open");
    });
  },

  renderScannerDrawerHtml(prefix = "omr") {
    const p = prefix === "bseb" ? "bseb" : "omr";
    const id = p === "bseb" ? "ynBsebLiveDrawer" : "ynOmrLiveDrawer";
    const castActive = this.isBroadcasting;
    const hideMarks = this.isMarksHidden();
    const cnt = this.entries.length;
    return `
      <div id="${id}" class="yn-scan-drawer ${this.drawerOpen ? "open" : ""}" aria-label="Live View &amp; Marks Entry Table">
        <div class="yn-scan-drawer-head">
          <div style="display:flex;align-items:center;gap:6px;min-width:0;flex:1;overflow:hidden;">
            <span class="yn-mon-pulse ${castActive ? "is-on" : ""}"></span>
            <span style="font-size:12px;font-weight:800;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Live Marks (${cnt})</span>
          </div>
          <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
            <button type="button" class="yn-drawer-pill-btn yn-drawer-hide-btn ${hideMarks ? "is-on" : ""}" onclick="YouNexLiveMonitor.toggleHideMarks()">
              ${hideMarks ? "Marks: OFF" : "Marks: ON"}
            </button>
            <button type="button" class="yn-drawer-pill-btn yn-drawer-cast-btn ${castActive ? "is-on" : ""}" onclick="YouNexLiveMonitor.toggleManualBroadcast('${p === "bseb" ? "booklet" : "omr"}')">
              ${castActive ? "Cast: ON" : "Cast: OFF"}
            </button>
            <button type="button" class="yn-drawer-pill-btn" onclick="YouNexLiveMonitor.closeScannerDrawer();if(window.YouNexLiveOmr?.isOpen)YouNexLiveOmr.close();if(window.YouNexBsebScanner?.cam?.isOpen)YouNexBsebScanner.closeLiveCamera();if(window.FullExamMod)FullExamMod.setWorkspaceTab('monitor');">
              Monitor →
            </button>
            <button type="button" class="yn-drawer-close" aria-label="Close Live View" onclick="YouNexLiveMonitor.closeScannerDrawer()">✕</button>
          </div>
        </div>
        <div class="yn-scan-drawer-body">
          ${this.renderMarksTableHtml({ compact: true })}
        </div>
      </div>
    `;
  },

  renderMarksTableHtml(opts = {}) {
    const compact = Boolean(opts.compact);
    const hideMarks = this.isMarksHidden();
    if (!this.entries.length) {
      return `
        <div style="padding:${compact ? "18px 12px" : "28px 16px"};text-align:center;color:${compact ? "#94a3b8" : "var(--muted)"};font-size:12.5px;">
          <div style="font-weight:800;margin-bottom:4px;">Koi live scanned entry abhi nahi aayi hai</div>
          <div>Mobile scanner par OMR ya उत्तरपुस्तिका scan hote hi yahan real-time Marks Entry Table auto-update hogi.</div>
        </div>
      `;
    }

    return `
      <div class="table-wrap" style="max-height:${compact ? "220px" : "460px"};overflow:auto;">
        <table class="yn-live-tbl ${compact ? "is-dark" : ""}">
          <thead>
            <tr>
              <th>#</th>
              <th>Type</th>
              <th>Student &amp; Roll</th>
              <th>Set</th>
              <th>✓/✕</th>
              <th>Marks</th>
              <th>Status</th>
              <th>Save ✓</th>
            </tr>
          </thead>
          <tbody>
            ${this.entries.map((row, idx) => {
              const isBooklet = row.kind === "booklet";
              const typeBadge = isBooklet
                ? `<span class="badge" style="background:rgba(176,28,96,0.14);color:#db2777;">Copy</span>`
                : `<span class="badge b-info">OMR</span>`;
              const statBadge = row.rejected
                ? `<span class="badge b-due">Blocked</span>`
                : (row.saved ? `<span class="badge b-active">Saved ✓</span>` : `<span class="badge b-info">Live</span>`);
              return `
                <tr data-live-row="${this._esc(row.id)}">
                  <td><b>${idx + 1}</b></td>
                  <td>${typeBadge}</td>
                  <td style="min-width:125px;">
                    <div style="font-weight:700;line-height:1.2;">${this._esc(row.stuName)}</div>
                    <div style="font-size:10.5px;opacity:0.78;">Roll: ${this._esc(row.rollNo)}${row.serial ? ` · ${this._esc(row.serial)}` : ""}</div>
                  </td>
                  <td><b>${isBooklet ? "SUBJ" : `SET-${this._esc(row.set)}`}</b></td>
                  <td style="white-space:nowrap;font-variant-numeric:tabular-nums;">
                    ${isBooklet
                      ? (row.qrVerified ? "QR ✓" : "Code39")
                      : (hideMarks
                        ? `<span style="color:${compact ? "#94a3b8" : "var(--muted)"};font-weight:700;">•••</span>`
                        : `<span style="color:#10b981;font-weight:700;">${row.correct}✓</span> <span style="color:#ef4444;font-weight:700;">${row.wrong}✕</span>`)}
                  </td>
                  <td>
                    ${row.rejected ? "—" : (hideMarks
                      ? `<span class="badge" style="background:rgba(100,116,139,0.16);color:${compact ? "#cbd5e1" : "var(--muted)"};display:inline-flex;align-items:center;gap:4px;font-weight:700;"><span class="material-icons-round" style="font-size:13px;">visibility_off</span> Hidden</span>`
                      : `<div class="yn-marks-edit-box">
                          <input type="number" step="0.5" min="0" max="${row.maxMarks}" aria-label="Marks for ${this._esc(row.stuName)}" value="${row.score}" onchange="YouNexLiveMonitor.updateEntryMarks('${this._esc(row.id)}', this.value)" />
                          <span>/${row.maxMarks}</span>
                        </div>`)}
                  </td>
                  <td>${statBadge}</td>
                  <td>
                    ${row.rejected || !row.stuId
                      ? "—"
                      : `<button type="button" class="btn btn-sm ${row.saved ? "btn-outline" : "btn-success"}" style="padding:3px 8px;font-size:11px;white-space:nowrap;" onclick="YouNexLiveMonitor.saveEntryToResults('${this._esc(row.id)}')">${row.saved ? "Update" : "Save ✓"}</button>`}
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
  },

  attachMonitorVideo() {
    this._syncMonitorVideoDom();
    this._updateMonitorStatusDom();
    this._updateMonitorHudDom();
  },

  _syncMonitorVideoDom() {
    const vid = document.getElementById("ynLiveMonitorVideo");
    const relayImg = document.getElementById("ynMonitorRelayImg");
    const emptyEl = document.getElementById("ynMonitorVideoEmpty");
    const activeStream = this.remoteStream || (this.isBroadcasting ? this.broadcasterStream : null);

    if (vid) {
      if (activeStream) {
        if (vid.srcObject !== activeStream) {
          vid.srcObject = activeStream;
          const onReady = () => {
            this._syncMonitorVideoDom();
            this._updateMonitorStatusDom();
          };
          vid.onloadedmetadata = () => {
            vid.play().catch(() => {});
            onReady();
          };
          vid.onloadeddata = onReady;
          vid.onplaying = onReady;
          vid.play().catch(() => {});
        }
      } else if (vid.srcObject) {
        vid.srcObject = null;
      }
    }

    const hasPlayingVideo = Boolean(vid && vid.srcObject && vid.readyState >= 2 && vid.videoWidth > 0);
    if (vid) {
      vid.style.display = "block";
      vid.style.opacity = hasPlayingVideo ? "1" : "0";
      vid.style.pointerEvents = hasPlayingVideo ? "auto" : "none";
    }

    if (relayImg) {
      if (!hasPlayingVideo && this.remoteRelayUrl) {
        if (relayImg.getAttribute("src") !== this.remoteRelayUrl) {
          relayImg.src = this.remoteRelayUrl;
        }
        relayImg.style.display = "block";
      } else {
        relayImg.style.display = "none";
      }
    }

    if (emptyEl) {
      emptyEl.style.display = (hasPlayingVideo || Boolean(this.remoteRelayUrl)) ? "none" : "flex";
    }
  },

  _updateMonitorStatusDom() {
    const pill = document.getElementById("ynMonitorConnPill");
    if (!pill) return;
    const vid = document.getElementById("ynLiveMonitorVideo");
    const hasPlayingVideo = Boolean(vid && vid.srcObject && vid.readyState >= 2 && vid.videoWidth > 0);

    let cls = "is-wait";
    let label = "Waiting for Mobile Scanner";
    if (hasPlayingVideo || this.connState === "connected") {
      cls = "is-live";
      label = "WebRTC P2P Live";
    } else if (this.remoteRelayUrl || this.connState === "relay") {
      cls = "is-live";
      label = "Live Stream Synced";
    } else if (this.connState === "connecting") {
      cls = "is-conn";
      label = "Connecting WebRTC...";
    }
    pill.className = `yn-mon-pill ${cls}`;
    pill.textContent = label;
  },

  _updateMonitorHudDom() {
    const hud = document.getElementById("ynMonitorTelemetryHud");
    if (!hud) return;
    const t = this.telemetry || {};
    const cVal = String(t.cornersText || "0/4").replace(/^Corners:\s*/i, "");
    const fVal = String(t.focusText || "--").replace(/^Focus:\s*/i, "");
    const sVal = String(t.steadyText || "0/3").replace(/^3-Frame Lock:\s*/i, "");
    hud.innerHTML = `
      <span>Corners: ${this._esc(cVal)}</span>
      <span>Focus: ${this._esc(fVal)}</span>
      <span>3-Frame Lock: ${this._esc(sVal)}</span>
    `;
  },

  _refreshScannerLiveIndicators() {
    const cnt = this.entries.length;
    [
      { btn: "ynOmrLiveViewBtn", badge: "ynOmrLiveCount", dot: "ynOmrLiveDot" },
      { btn: "ynBsebLiveViewBtn", badge: "ynBsebLiveCount", dot: "ynBsebLiveDot" }
    ].forEach((cfg) => {
      const btn = document.getElementById(cfg.btn);
      const badge = document.getElementById(cfg.badge);
      const dot = document.getElementById(cfg.dot);
      if (btn) btn.classList.toggle("is-casting", this.isBroadcasting);
      if (badge) badge.textContent = String(cnt);
      if (dot) dot.style.background = this.isBroadcasting ? "#10b981" : "#64748b";
    });
  },

  _refreshAllUiViews() {
    this._refreshScannerLiveIndicators();

    // Update open scanner drawers cleanly without stealing focus from an active marks input
    ["ynOmrLiveDrawer", "ynBsebLiveDrawer"].forEach((id) => {
      const drawer = document.getElementById(id);
      if (!drawer) return;
      const body = drawer.querySelector(".yn-scan-drawer-body");
      const ae = document.activeElement;
      if (body && (!ae || !body.contains(ae))) {
        body.innerHTML = this.renderMarksTableHtml({ compact: true });
      }
      const headTitle = drawer.querySelector(".yn-scan-drawer-head span:last-child");
      if (headTitle) headTitle.textContent = `Live Marks (${this.entries.length})`;
      const pulse = drawer.querySelector(".yn-scan-drawer-head .yn-mon-pulse");
      if (pulse) pulse.classList.toggle("is-on", this.isBroadcasting);
      const castBtn = drawer.querySelector(".yn-drawer-cast-btn");
      if (castBtn) {
        castBtn.classList.toggle("is-on", this.isBroadcasting);
        castBtn.textContent = this.isBroadcasting ? "Cast: ON" : "Cast: OFF";
      }
      const hideBtn = drawer.querySelector(".yn-drawer-hide-btn");
      if (hideBtn) {
        const hm = this.isMarksHidden();
        hideBtn.classList.toggle("is-on", hm);
        hideBtn.textContent = hm ? "Marks: OFF" : "Marks: ON";
      }
    });

    // Update Step 7 Live Monitor Table, Privacy Button & Stats if mounted (preserve active input focus)
    const hideMarksBtn = document.getElementById("ynMonitorHideMarksBtn");
    if (hideMarksBtn) {
      const hm = this.isMarksHidden();
      hideMarksBtn.className = `btn btn-sm ${hm ? "btn-primary" : "btn-outline"}`;
      hideMarksBtn.setAttribute("aria-pressed", hm ? "true" : "false");
      hideMarksBtn.innerHTML = `<span class="material-icons-round" style="font-size:15px;">${hm ? "visibility_off" : "visibility"}</span> ${hm ? "Hide Marks: ON" : "Hide Marks: OFF"}`;
    }

    const host = document.getElementById("ynMonitorMarksTableHost");
    if (host) {
      const ae = document.activeElement;
      if (!ae || !host.contains(ae)) {
        host.innerHTML = this.renderMarksTableHtml({ compact: false });
      }
    }

    const statsHost = document.getElementById("ynMonitorStatsHost");
    if (statsHost) {
      const u = this._utils();
      const st = u ? u.computeLiveMonitorStats(this.entries) : { total: this.entries.length, verified: this.entries.length, saved: 0, pendingSave: 0 };
      const hm = this.isMarksHidden();
      statsHost.innerHTML = `
        <span>Live Rows: <b>${st.total}</b></span>
        <span>Verified: <b style="color:var(--success);">${st.verified}</b></span>
        <span>Saved: <b style="color:var(--primary);">${st.saved}</b></span>
        ${st.rejected ? `<span>Blocked: <b style="color:var(--danger);">${st.rejected}</b></span>` : ""}
        ${hm ? `<span style="color:var(--primary);font-weight:700;">Privacy: Marks Hidden</span>` : ""}
      `;
    }
  },

  toggleMonitorFullscreen() {
    const stage = document.getElementById("ynMonitorVideoStage");
    if (!stage) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (stage.requestFullscreen) {
      stage.requestFullscreen().catch(() => {});
    }
  }
};
