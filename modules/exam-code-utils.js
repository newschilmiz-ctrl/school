/* =========================================================================
   EXAM CODE & QUICK SCANNER UTILITIES (modules/exam-code-utils.js)
   Pure helpers for unique 4-digit Exam IDs (1000–9999), lookup,
   collision-free backfill, and Answer Key readiness checks.
   ========================================================================= */
(function (root) {
  const SETS_ALL = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];

  function normalizeExamCode(raw) {
    const digits = String(raw || "").replace(/\D/g, "");
    if (digits.length !== 4) return "";
    const n = Number(digits);
    if (!Number.isFinite(n) || n < 1000 || n > 9999) return "";
    return String(n);
  }

  function isValidExamCode(raw) {
    return /^[1-9]\d{3}$/.test(String(raw || "").trim());
  }

  function hashString32(str) {
    let h = 2166136261;
    const s = String(str || "EXM");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function deterministicCodeFromId(id) {
    const n = 1000 + (hashString32(id) % 9000);
    return String(n);
  }

  function collectUsedCodes(existingExams, excludeExamId = "") {
    const used = new Set();
    (existingExams || []).forEach(ex => {
      if (!ex || (excludeExamId && ex.id === excludeExamId)) return;
      const code = normalizeExamCode(ex.examCode);
      if (code) used.add(code);
    });
    return used;
  }

  function generateUniqueExamCode(existingExams = [], excludeExamId = "", rngFn = Math.random) {
    const used = collectUsedCodes(existingExams, excludeExamId);
    for (let attempt = 0; attempt < 200; attempt++) {
      const candidate = String(1000 + Math.floor(rngFn() * 9000));
      if (!used.has(candidate)) return candidate;
    }
    // Guaranteed deterministic fallback scan if 90% full
    for (let n = 1000; n <= 9999; n++) {
      const c = String(n);
      if (!used.has(c)) return c;
    }
    return "9999";
  }

  function ensureExamCodesMap(examsList = []) {
    const list = Array.isArray(examsList) ? examsList.filter(Boolean) : [];
    const used = new Set();
    const assigned = new Map();
    const updatesById = {};

    // First pass: preserve valid existing unique exam codes
    list.forEach(ex => {
      const existing = normalizeExamCode(ex.examCode);
      if (existing && !used.has(existing)) {
        used.add(existing);
        assigned.set(ex.id, existing);
      }
    });

    // Second pass: deterministically assign unique 4-digit codes to exams missing one (or colliding)
    const sortedMissing = list
      .filter(ex => !assigned.has(ex.id))
      .sort((a, b) => String(a.id || "").localeCompare(String(b.id || "")));

    sortedMissing.forEach(ex => {
      let base = Number(deterministicCodeFromId(ex.id));
      let chosen = "";
      for (let step = 0; step < 9000; step++) {
        const num = 1000 + ((base - 1000 + step) % 9000);
        const c = String(num);
        if (!used.has(c)) {
          chosen = c;
          break;
        }
      }
      if (!chosen) chosen = "9999";
      used.add(chosen);
      assigned.set(ex.id, chosen);
      updatesById[ex.id] = chosen;
    });

    const enrichedExams = list.map(ex => ({
      ...ex,
      examCode: assigned.get(ex.id) || deterministicCodeFromId(ex.id)
    }));

    return { enrichedExams, updatesById };
  }

  function findExamByCode(examsList = [], rawCode = "") {
    const target = normalizeExamCode(rawCode);
    if (!target) return null;
    const { enrichedExams } = ensureExamCodesMap(examsList);
    return enrichedExams.find(ex => ex.examCode === target) || null;
  }

  function summarizeExamKeyReadiness(exam) {
    const keysObj = (exam && exam.answerKeys && typeof exam.answerKeys === "object") ? exam.answerKeys : {};
    const expectedQ = Math.max(0, Number(exam?.qCount || 0) || (Array.isArray(exam?.masterQuestions) ? exam.masterQuestions.length : 0) || 100);
    const setList = [];
    let maxSavedQ = 0;
    let totalSavedEntries = 0;

    SETS_ALL.forEach(setKey => {
      const m = keysObj[setKey];
      if (!m || typeof m !== "object") return;
      const validKeys = Object.keys(m).filter(k => {
        const v = String(m[k] || "").trim().toUpperCase();
        return v === "A" || v === "B" || v === "C" || v === "D";
      });
      if (validKeys.length > 0) {
        setList.push({ set: setKey, count: validKeys.length });
        totalSavedEntries += validKeys.length;
        if (validKeys.length > maxSavedQ) maxSavedQ = validKeys.length;
      }
    });

    const hasKeys = setList.length > 0;
    const setCount = setList.length;
    const status = !hasKeys
      ? "missing"
      : (maxSavedQ >= Math.min(expectedQ, 1) && setCount >= 1 ? "ready" : "partial");

    const rangeLabel = setCount === 0
      ? "No Keys"
      : setCount === 1
        ? `Set ${setList[0].set}`
        : `Sets ${setList[0].set}–${setList[setList.length - 1].set}`;

    return {
      hasKeys,
      status,
      setCount,
      qCount: maxSavedQ,
      expectedQ,
      totalSavedEntries,
      setList,
      rangeLabel
    };
  }

  function buildQuickScanMeta(exam) {
    if (!exam) return null;
    const keySummary = summarizeExamKeyReadiness(exam);
    const qCount = Math.max(1, Number(exam.qCount || keySummary.qCount || 100));
    const marksPerQ = Number(exam.marksPerQ || 0) || (Number(exam.totalMarks || qCount) / qCount);
    const negativeMark = Number(exam.negativeMark || 0);
    const templateId = String(exam.omrTemplate || "bseb_pro");
    return {
      id: exam.id,
      examCode: normalizeExamCode(exam.examCode) || deterministicCodeFromId(exam.id),
      name: String(exam.name || exam.title || "Untitled Exam"),
      subject: String(exam.subject || ""),
      batch: String(exam.batch || ""),
      date: String(exam.date || ""),
      totalMarks: Number(exam.totalMarks || qCount),
      qCount,
      marksPerQ: Math.round(marksPerQ * 100) / 100,
      negativeMark,
      templateId,
      keySummary
    };
  }

  const api = {
    SETS_ALL,
    normalizeExamCode,
    isValidExamCode,
    deterministicCodeFromId,
    generateUniqueExamCode,
    ensureExamCodesMap,
    findExamByCode,
    summarizeExamKeyReadiness,
    buildQuickScanMeta
  };

  if (typeof window !== "undefined") window.YouNexExamCodeUtils = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && typeof root === "object") root.YouNexExamCodeUtils = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
