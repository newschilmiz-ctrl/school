/* ============================================================================
   YOUNEX ONLINE ADMISSION PURE HELPERS (modules/admission-helpers.js)
   - Zero DOM dependencies so all logic runs identically in Node tests & browser
   - Auto-detects currently live/running batch by schedule timing + weekday
   - Normalizes pre-filled student payload for A4 Physical Form PDF generation
   ============================================================================ */
(function (root) {
  "use strict";

  const INACTIVE_BATCH_STATUSES = new Set(["archived", "completed", "inactive", "closed", "ended"]);
  const LIVE_PRIORITY_STATUSES = new Set(["running", "live", "active", "ongoing"]);
  const DAY_SHORT = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

  function toArray(val) {
    if (Array.isArray(val)) return val.filter(Boolean);
    if (val && typeof val === "object") return Object.values(val).filter(Boolean);
    return [];
  }

  function norm(str) {
    return String(str || "").trim().toLowerCase();
  }

  function parseTimeMinutes(str, fallbackMeridiem = "") {
    const raw = String(str || "").trim().toUpperCase();
    if (!raw) return null;
    const m = raw.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i);
    if (!m) return null;
    let hr = parseInt(m[1], 10);
    const min = m[2] ? parseInt(m[2], 10) : 0;
    const mer = (m[3] || fallbackMeridiem || "").toUpperCase();
    if (Number.isNaN(hr) || Number.isNaN(min) || min < 0 || min > 59 || hr < 0 || hr > 24) {
      return null;
    }
    if (mer === "AM") {
      if (hr === 12) hr = 0;
    } else if (mer === "PM") {
      if (hr < 12) hr += 12;
    } else if (hr > 24) {
      return null;
    }
    if (hr === 24 && min === 0) return 1440;
    if (hr >= 24) return null;
    return hr * 60 + min;
  }

  function parseTimingWindow(timingStr) {
    const raw = String(timingStr || "").trim();
    if (!raw) return null;

    // Split ranges like "07:00 AM - 10:00 AM", "7:00 - 9:00 PM", "08:00 to 10:30"
    const parts = raw.split(/\s*(?:-|–|—|\bto\b)\s*/i).map(s => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
      const endMerMatch = parts[1].match(/\b(AM|PM)\b/i);
      const endMer = endMerMatch ? endMerMatch[1].toUpperCase() : "";
      const startHasMer = /\b(AM|PM)\b/i.test(parts[0]);
      const startMin = parseTimeMinutes(parts[0], startHasMer ? "" : endMer);
      const endMin = parseTimeMinutes(parts[1], "");
      if (startMin !== null && endMin !== null) {
        return {
          startMin,
          endMin: endMin >= startMin ? endMin : endMin + 12 * 60
        };
      }
    }

    const single = parseTimeMinutes(raw, "");
    if (single !== null) {
      return { startMin: single, endMin: single + 90 };
    }
    return null;
  }

  function matchesBatchDay(batch, nowDate) {
    const d = nowDate instanceof Date ? nowDate : new Date(nowDate || Date.now());
    const dow = d.getDay(); // 0=Sun..6=Sat
    const daysRaw = String(batch?.daysLabel || batch?.days || "").trim().toLowerCase();
    if (!daysRaw) return true;

    if (/(daily|all\s*days|7\s*days|every\s*day)/i.test(daysRaw)) return true;
    if (/mon\s*[-–to]+\s*sat/i.test(daysRaw)) return dow >= 1 && dow <= 6;
    if (/mon\s*[-–to]+\s*fri/i.test(daysRaw)) return dow >= 1 && dow <= 5;
    if (/\bmwf\b/i.test(daysRaw)) return dow === 1 || dow === 3 || dow === 5;
    if (/\btts\b/i.test(daysRaw)) return dow === 2 || dow === 4 || dow === 6;
    if (/weekend/i.test(daysRaw)) return dow === 0 || dow === 6;

    const matchedDays = [];
    DAY_SHORT.forEach((abbr, idx) => {
      if (new RegExp(`\\b${abbr}`, "i").test(daysRaw)) matchedDays.push(idx);
    });
    if (matchedDays.length) return matchedDays.includes(dow);
    return true;
  }

  function isBatchCurrentlyLive(batch, nowDate = new Date()) {
    if (!batch || typeof batch !== "object") return false;
    const st = norm(batch.status || "running");
    if (INACTIVE_BATCH_STATUSES.has(st)) return false;

    const d = nowDate instanceof Date ? nowDate : new Date(nowDate);
    if (Number.isNaN(d.getTime())) return false;
    if (!matchesBatchDay(batch, d)) return false;

    const win = parseTimingWindow(batch.timing || batch.time || batch.schedule || "");
    if (!win) return false;

    const nowMin = d.getHours() * 60 + d.getMinutes();
    return nowMin >= win.startMin && nowMin <= win.endMin;
  }

  function isActiveBatch(batch) {
    if (!batch || typeof batch !== "object") return false;
    const name = String(batch.name || "").trim();
    if (!name) return false;
    return !INACTIVE_BATCH_STATUSES.has(norm(batch.status || "running"));
  }

  function pickLiveBatch({
    batches = [],
    courses = [],
    urlCourse = "",
    urlBatch = "",
    now = new Date()
  } = {}) {
    const nowDate = now instanceof Date ? now : new Date(now);
    const nowMin = Number.isNaN(nowDate.getTime()) ? 0 : nowDate.getHours() * 60 + nowDate.getMinutes();

    const activeBatches = toArray(batches).filter(isActiveBatch);
    const activeCourses = toArray(courses).filter(c => norm(c?.status || "active") === "active");

    const reqCourse = String(urlCourse || "").trim();
    const reqBatch = String(urlBatch || "").trim();

    // Decorate each active batch with timing & live status metadata
    const decorated = activeBatches.map((b) => {
      const win = parseTimingWindow(b.timing || b.time || b.schedule || "");
      const liveNow = isBatchCurrentlyLive(b, nowDate);
      const isRunningStatus = LIVE_PRIORITY_STATUSES.has(norm(b.status || "running"));
      const matchesDay = matchesBatchDay(b, nowDate);
      const upcomingDelta = (win && matchesDay && win.startMin > nowMin) ? (win.startMin - nowMin) : null;
      return {
        ...b,
        isLiveNow: liveNow,
        isRunningStatus,
        timingWindow: win,
        upcomingDelta
      };
    });

    // 1. Check explicit URL batch match first
    const urlBatchObj = reqBatch
      ? decorated.find(b => norm(b.name) === norm(reqBatch) || norm(b.batchCode) === norm(reqBatch))
      : null;

    // 2. Resolve selected course
    let selectedCourse = "";
    if (reqCourse) {
      const matchedC = activeCourses.find(c => norm(c.name) === norm(reqCourse));
      selectedCourse = matchedC ? matchedC.name : reqCourse;
    } else if (urlBatchObj && urlBatchObj.course) {
      selectedCourse = urlBatchObj.course;
    } else {
      // If a batch is literally LIVE right now and no course was specified, prefer that course
      const anyLive = decorated.find(b => b.isLiveNow);
      if (anyLive && anyLive.course && activeCourses.some(c => norm(c.name) === norm(anyLive.course))) {
        selectedCourse = anyLive.course;
      } else if (activeCourses.length) {
        selectedCourse = activeCourses[0].name;
      }
    }

    // 3. Pick best batch for selectedCourse
    const courseBatches = selectedCourse
      ? decorated.filter(b => norm(b.course) === norm(selectedCourse))
      : [];
    const pool = courseBatches.length ? courseBatches : decorated;

    let selectedObj = null;
    let reason = "fallback";

    if (urlBatchObj && (!selectedCourse || norm(urlBatchObj.course) === norm(selectedCourse) || !courseBatches.length)) {
      selectedObj = urlBatchObj;
      reason = "url-batch";
    } else if (pool.length) {
      // Prefer currently live at this exact hour/day
      const liveMatches = pool.filter(b => b.isLiveNow).sort((a, b) => Number(b.isRunningStatus) - Number(a.isRunningStatus));
      if (liveMatches.length) {
        selectedObj = liveMatches[0];
        reason = "live-now";
      } else {
        // Next upcoming batch today
        const upcoming = pool
          .filter(b => b.upcomingDelta !== null)
          .sort((a, b) => a.upcomingDelta - b.upcomingDelta);
        if (upcoming.length) {
          selectedObj = upcoming[0];
          reason = "upcoming-today";
        } else {
          // Running status batch first, otherwise first batch in pool
          const running = pool.filter(b => b.isRunningStatus);
          selectedObj = running[0] || pool[0];
          reason = selectedObj.isRunningStatus ? "running-status" : "course-first";
        }
      }
    }

    const rankedBatches = decorated
      .map(b => ({
        ...b,
        matchesCourse: Boolean(selectedCourse && norm(b.course) === norm(selectedCourse))
      }))
      .sort((a, b) => {
        if (a.isLiveNow !== b.isLiveNow) return Number(b.isLiveNow) - Number(a.isLiveNow);
        if (a.matchesCourse !== b.matchesCourse) return Number(b.matchesCourse) - Number(a.matchesCourse);
        return Number(b.isRunningStatus) - Number(a.isRunningStatus);
      });

    return {
      selectedCourse,
      selectedBatch: selectedObj ? selectedObj.name : "Any Available Batch",
      selectedBatchObj: selectedObj || null,
      isLiveNow: Boolean(selectedObj && selectedObj.isLiveNow),
      reason,
      rankedBatches
    };
  }

  function buildPreFilledStudentForPdf(admissionPayload = {}, courseObj = null, batchObj = null) {
    const p = admissionPayload || {};
    const subs = Array.isArray(p.selectedSubjects) && p.selectedSubjects.length
      ? p.selectedSubjects
      : (typeof p.subjects === "string" && p.subjects.trim()
        ? p.subjects.split(",").map(s => s.trim()).filter(Boolean)
        : []);
    const feeVal = p.finalFee !== undefined && p.finalFee !== null && p.finalFee !== ""
      ? Number(p.finalFee)
      : (p.totalFee !== undefined ? Number(p.totalFee) : Number(courseObj?.fee || 0));

    return {
      id: p.studentId || p.id || p.refNo || "",
      refNo: p.refNo || p.id || "",
      onlineRefNo: p.refNo || p.onlineRefNo || p.id || "",
      admNo: p.assignedRollNo || p.admNo || "",
      admDate: p.date || new Date().toISOString().slice(0, 10),
      name: String(p.name || "").trim(),
      father: String(p.father || "").trim(),
      mother: String(p.mother || "").trim(),
      dob: String(p.dob || "").trim(),
      gender: String(p.gender || "").trim(),
      mobile: String(p.mobile || "").trim(),
      parentMobile: String(p.parentMobile || "").trim(),
      email: String(p.email || "").trim(),
      address: String(p.address || p.city || "").trim(),
      branch: String(p.branch || batchObj?.branch || "Main Branch").trim(),
      course: String(p.course || courseObj?.name || "").trim(),
      batch: String(p.preferredBatch || p.batch || batchObj?.name || "").trim(),
      batchTiming: String(batchObj?.timing || p.batchTiming || "").trim(),
      selectedSubjects: subs,
      subjects: subs.join(", "),
      photoUrl: String(p.photoUrl || "").trim(),
      totalFee: Math.max(0, Number.isFinite(feeVal) ? feeVal : 0)
    };
  }

  const API = {
    parseTimeMinutes,
    parseTimingWindow,
    matchesBatchDay,
    isBatchCurrentlyLive,
    isActiveBatch,
    pickLiveBatch,
    buildPreFilledStudentForPdf
  };

  if (typeof root !== "undefined") {
    root.YouNexAdmissionHelpers = API;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = API;
  }
})(typeof window !== "undefined" ? window : globalThis);
