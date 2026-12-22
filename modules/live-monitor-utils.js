/* ============================================================================
   YOUNEX LIVE MONITOR & ULTRA-HD EXPORT UTILITIES (modules/live-monitor-utils.js)
   Pure deterministic helpers shared by Browser UI & Node Unit Tests (UMD)
   ============================================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.YouNexLiveMonitorUtils = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  function computeOptimalPdfScale(pageCount = 1, kind = "paper") {
    const n = Math.max(1, Number(pageCount || 1));
    if (kind === "omr") {
      if (n <= 8) return 4.0;   // 4000 x 5656 (~485 DPI A4 print grade)
      if (n <= 24) return 3.5;  // 3500 x 4949 (~424 DPI)
      return 3.0;               // 3000 x 4242 (~360 DPI)
    }
    if (n <= 12) return 3.125; // ~300 DPI true print-press crisp text
    if (n <= 24) return 2.75;  // ~264 DPI crisp multi-set PDF (e.g. 10 Sets A-J = 20 pages)
    return 2.4;                // ~230 DPI sharp large-batch export
  }

  function fitBoxInPage(srcW, srcH, pageW, pageH, marginMm = 0) {
    const m = Math.max(0, Number(marginMm || 0));
    const availW = Math.max(10, Number(pageW || 210) - m * 2);
    const availH = Math.max(10, Number(pageH || 297) - m * 2);
    const sw = Number(srcW || 0);
    const sh = Number(srcH || 0);
    const ratio = sw > 0 && sh > 0 ? sw / sh : availW / availH;
    let drawW = availW;
    let drawH = drawW / ratio;
    if (drawH > availH) {
      drawH = availH;
      drawW = drawH * ratio;
    }
    return {
      x: (Number(pageW || 210) - drawW) / 2,
      y: (Number(pageH || 297) - drawH) / 2,
      w: drawW,
      h: drawH
    };
  }

  function cleanPathKey(val, fallback = "UNKNOWN") {
    const cleaned = String(val || "")
      .trim()
      .replace(/[^A-Za-z0-9_-]/g, "_")
      .slice(0, 80);
    return cleaned || fallback;
  }

  function sanitizeLiveChannelId(tenantId, examId) {
    return `younex_omr_live_${cleanPathKey(tenantId, "TEN")}_${cleanPathKey(examId, "EXM")}`;
  }

  function clampMarks(rawVal, maxMarks = 100) {
    if (rawVal === "" || rawVal === null || rawVal === undefined) return "";
    const n = Number(rawVal);
    if (Number.isNaN(n)) return "";
    const cap = Math.max(0, Number(maxMarks || 100));
    const bounded = Math.max(0, cap > 0 ? Math.min(cap, n) : n);
    return Math.round(bounded * 100) / 100;
  }

  function normalizeLiveMarkEntry(raw = {}) {
    const kind = raw.kind === "booklet" ? "booklet" : "omr";
    const maxMarks = Math.max(1, Number(raw.maxMarks || (kind === "booklet" ? 50 : 100)));
    const score = clampMarks(raw.score !== undefined ? raw.score : raw.marks, maxMarks);
    const ts = Number(raw.updatedAt || raw.scannedAtMs || Date.now());
    const id = String(
      raw.id ||
      `${kind}_${cleanPathKey(raw.stuId || raw.serial || raw.rollNo || ts, "ROW")}`
    );
    return {
      id,
      kind,
      examId: String(raw.examId || ""),
      stuId: String(raw.stuId || ""),
      stuName: String(raw.stuName || raw.name || (raw.rejected ? "Rejected Scan" : "Student")),
      rollNo: String(raw.rollNo || raw.admNo || "—"),
      serial: String(raw.serial || raw.serialCode || ""),
      set: String(raw.set || (kind === "booklet" ? "SUBJ" : "A")).toUpperCase(),
      score: score === "" ? 0 : score,
      maxMarks,
      correct: Math.max(0, Number(raw.correct || 0)),
      wrong: Math.max(0, Number(raw.wrong || 0)),
      unattempted: Math.max(0, Number(raw.unattempted || 0)),
      tens: raw.tens !== undefined && raw.tens !== null ? Number(raw.tens) : null,
      ones: raw.ones !== undefined && raw.ones !== null ? Number(raw.ones) : null,
      qrVerified: Boolean(raw.qrVerified),
      barcodeVerified: Boolean(raw.barcodeVerified),
      rejected: Boolean(raw.rejected),
      rejectTitle: String(raw.rejectTitle || ""),
      saved: Boolean(raw.saved),
      sourceDevice: String(raw.sourceDevice || "Mobile"),
      answers: raw.answers && typeof raw.answers === "object" ? { ...raw.answers } : {},
      updatedAt: ts,
      timeLabel: String(raw.timeLabel || "")
    };
  }

  function mergeLiveMarkEntries(existingList = [], incomingRaw = {}) {
    const incoming = normalizeLiveMarkEntry(incomingRaw);
    const list = Array.isArray(existingList) ? existingList.map(normalizeLiveMarkEntry) : [];
    const idx = list.findIndex((item) => {
      if (item.id && incoming.id && item.id === incoming.id) return true;
      if (incoming.stuId && item.stuId === incoming.stuId && item.kind === incoming.kind && !incoming.rejected && !item.rejected) {
        return true;
      }
      return false;
    });
    if (idx >= 0) {
      const prev = list[idx];
      if (prev.updatedAt > incoming.updatedAt) {
        return list;
      }
      const next = {
        ...prev,
        ...incoming,
        answers: Object.keys(incoming.answers || {}).length ? incoming.answers : prev.answers
      };
      const out = list.filter((_, i) => i !== idx);
      out.unshift(next);
      return out.slice(0, 120);
    }
    return [incoming, ...list].slice(0, 120);
  }

  function computeLiveMonitorStats(entries = []) {
    const list = Array.isArray(entries) ? entries : [];
    let verified = 0;
    let saved = 0;
    let rejected = 0;
    let sumPct = 0;
    let pctCount = 0;
    list.forEach((e) => {
      if (e.rejected) {
        rejected++;
        return;
      }
      verified++;
      if (e.saved) saved++;
      if (e.maxMarks > 0 && typeof e.score === "number") {
        sumPct += (e.score / e.maxMarks) * 100;
        pctCount++;
      }
    });
    return {
      total: list.length,
      verified,
      saved,
      pendingSave: Math.max(0, verified - saved),
      rejected,
      avgPct: pctCount ? Math.round((sumPct / pctCount) * 10) / 10 : 0
    };
  }

  function csvCell(v) {
    const raw = String(v == null ? "" : v);
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  function isMarksPrivacyEnabled(settings) {
    if (!settings || typeof settings !== "object") return false;
    return settings.hideScanMarks === true || settings.hideScanMarks === "true" || settings.hideScanMarks === 1;
  }

  function formatMaskedScore(score, maxMarks, hidden = false) {
    if (hidden) return "•••";
    const s = score === null || score === undefined || score === "" ? "—" : score;
    const m = maxMarks === null || maxMarks === undefined || maxMarks === "" ? "" : ` / ${maxMarks}`;
    return `${s}${m}`;
  }

  function buildMarksEntryCsv(entries = [], opts = {}) {
    const hideMarks = Boolean(opts && opts.hideMarks);
    const header = ["#", "Type", "Student", "RollNo", "Serial", "Set", "Correct", "Wrong", "Marks", "MaxMarks", "Status", "Device", "UpdatedAt"];
    const rows = (Array.isArray(entries) ? entries : []).map((e, i) => [
      i + 1,
      e.kind === "booklet" ? "Uttarpustika" : "OMR",
      e.stuName || "",
      e.rollNo || "",
      e.serial || "",
      e.set || "",
      hideMarks ? "Hidden" : (e.correct || 0),
      hideMarks ? "Hidden" : (e.wrong || 0),
      hideMarks ? "Hidden" : (e.score ?? 0),
      hideMarks ? "Hidden" : (e.maxMarks ?? 100),
      e.rejected ? "Blocked" : (e.saved ? "Saved" : "Verified"),
      e.sourceDevice || "Mobile",
      e.timeLabel || new Date(e.updatedAt || Date.now()).toLocaleTimeString()
    ]);
    return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
  }

  function isFreshSignalingPacket(pkt, nowMs = Date.now(), maxAgeMs = 120000) {
    if (!pkt || typeof pkt !== "object") return false;
    const ts = Number(pkt.updatedAt || 0);
    if (!ts || Number.isNaN(ts)) return false;
    return (nowMs - ts) <= maxAgeMs;
  }

  function computePreviewFitScale(availW, baseW, maxScale = 1.0) {
    const aw = Math.max(120, Number(availW || 0));
    const bw = Math.max(1, Number(baseW || 1122));
    const raw = aw / bw;
    return Math.max(0.22, Math.min(Number(maxScale || 1.0), raw));
  }

  function stripEphemeralTenantKeys(rawObj) {
    if (!rawObj || typeof rawObj !== "object") return {};
    const out = {};
    const keys = Object.keys(rawObj);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k === "omrLiveSessions" || k === "liveSignaling") continue;
      out[k] = rawObj[k];
    }
    return out;
  }

  function computeTenantDataSignature(rawObj) {
    const clean = stripEphemeralTenantKeys(rawObj);
    try {
      return JSON.stringify(clean);
    } catch (_) {
      return String(Date.now());
    }
  }

  return {
    computeOptimalPdfScale,
    computePreviewFitScale,
    fitBoxInPage,
    cleanPathKey,
    sanitizeLiveChannelId,
    clampMarks,
    normalizeLiveMarkEntry,
    mergeLiveMarkEntries,
    computeLiveMonitorStats,
    csvCell,
    isMarksPrivacyEnabled,
    formatMaskedScore,
    buildMarksEntryCsv,
    isFreshSignalingPacket,
    stripEphemeralTenantKeys,
    computeTenantDataSignature
  };
});
