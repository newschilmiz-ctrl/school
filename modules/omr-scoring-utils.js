/* =========================================================================
   YOU NEX — OMR BOARD SCORING, CHECKED COPY, ANALYTICS & OFFLINE QUEUE
   (modules/omr-scoring-utils.js)
   Single source of truth for:
   1. BSEB "First N Attempt" Rule (e.g. First 50 of 100 / 40 of 80 / 35 of 70)
   2. Double-Bubble = 0 Marks policy (no negative penalty)
   3. Grace / Bonus (+marks to all) & Drop (excluded from max marks) rules
   4. Verified Checked OMR Copy SVG renderer (Admin + Student App)
   5. Most-Wrong Questions & Weak Topic analytics
   6. Offline Exam Hall Queue merge/partition helpers
   ========================================================================= */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === "object") {
    root.YouNexOmrRules = api;
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const OFFLINE_QUEUE_KEY = "younex_omr_offline_queue_v1";

  function escHtml(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function normalizeRule(raw) {
    const r = String(raw || "").trim().toLowerCase();
    if (r === "bonus" || r === "grace") return "bonus";
    if (r === "drop" || r === "dropped" || r === "cancel") return "drop";
    return "normal";
  }

  function suggestBsebLimit(qCount) {
    const q = Number(qCount || 0);
    if (q === 100) return 50;
    if (q === 80) return 40;
    if (q === 70) return 35;
    if (q === 60) return 30;
    return 0;
  }

  function getSortedQNums(keyMap, answers) {
    const set = new Set();
    Object.keys(keyMap || {}).forEach((k) => { if (k !== "") set.add(String(k)); });
    Object.keys(answers || {}).forEach((k) => { if (k !== "" && (!keyMap || !Object.keys(keyMap).length)) set.add(String(k)); });
    return Array.from(set).sort((a, b) => Number(a) - Number(b));
  }

  /**
   * Evaluates one OMR attempt under BSEB First-N, Double-Bubble, Bonus & Drop rules.
   */
  function evaluateOmrAttempt(opts = {}) {
    const keyMap = (opts.keyMap && typeof opts.keyMap === "object") ? opts.keyMap : {};
    const answers = (opts.answers && typeof opts.answers === "object") ? opts.answers : {};
    const questionRules = (opts.questionRules && typeof opts.questionRules === "object") ? opts.questionRules : {};
    const markPerQ = Number(opts.markPerQ) > 0 ? Number(opts.markPerQ) : 1;
    const neg = Math.max(0, Number(opts.negativeMark || opts.neg || 0));
    const attemptLimit = Math.max(0, Math.floor(Number(opts.attemptLimit || 0)));
    const doubleBubblePolicy = String(opts.doubleBubblePolicy || "zero").toLowerCase() === "wrong" ? "wrong" : "zero";

    const qNums = getSortedQNums(keyMap, answers);
    const totalKeyQs = Object.keys(keyMap).length;
    const details = [];

    let correct = 0;
    let wrong = 0;
    let blank = 0;
    let multiCount = 0;
    let bonusCount = 0;
    let droppedCount = 0;
    let ignoredAfterLimit = 0;
    let attempted = 0;
    let countedAttempts = 0;
    let activeQuestions = 0;

    let rawPositive = 0;
    let rawNegative = 0;

    qNums.forEach((qNum) => {
      const key = String(keyMap[qNum] || "").trim().toUpperCase();
      const rawGiven = String(answers[qNum] || "").trim().toUpperCase();
      const isMulti = rawGiven === "MULTI";
      const given = rawGiven;
      const rule = normalizeRule(questionRules[qNum]);

      if (rule === "drop") {
        droppedCount++;
        details.push({ q: Number(qNum), qKey: qNum, given, key, rule, status: "dropped", counted: false, delta: 0 });
        return;
      }

      if (rule === "bonus") {
        bonusCount++;
        activeQuestions++;
        rawPositive += markPerQ;
        details.push({ q: Number(qNum), qKey: qNum, given, key, rule, status: "bonus", counted: true, delta: markPerQ });
        return;
      }

      activeQuestions++;
      const hasAttempt = Boolean(given);

      if (!hasAttempt) {
        blank++;
        details.push({ q: Number(qNum), qKey: qNum, given: "", key, rule, status: "blank", counted: false, delta: 0 });
        return;
      }

      attempted++;

      if (attemptLimit > 0 && countedAttempts >= attemptLimit) {
        ignoredAfterLimit++;
        details.push({ q: Number(qNum), qKey: qNum, given, key, rule, status: "ignored", counted: false, delta: 0 });
        return;
      }

      countedAttempts++;

      if (isMulti) {
        multiCount++;
        if (doubleBubblePolicy === "wrong") {
          wrong++;
          rawNegative += neg;
          details.push({ q: Number(qNum), qKey: qNum, given: "MULTI", key, rule, status: "multi_wrong", counted: true, delta: neg ? -neg : 0 });
        } else {
          details.push({ q: Number(qNum), qKey: qNum, given: "MULTI", key, rule, status: "multi_zero", counted: true, delta: 0 });
        }
        return;
      }

      if (key && given === key) {
        correct++;
        rawPositive += markPerQ;
        details.push({ q: Number(qNum), qKey: qNum, given, key, rule, status: "correct", counted: true, delta: markPerQ });
      } else if (key) {
        wrong++;
        rawNegative += neg;
        details.push({ q: Number(qNum), qKey: qNum, given, key, rule, status: "wrong", counted: true, delta: neg ? -neg : 0 });
      } else {
        details.push({ q: Number(qNum), qKey: qNum, given, key: "", rule, status: "unkeyed", counted: true, delta: 0 });
      }
    });

    // When attemptLimit > 0 (e.g. BSEB First 50 of 100), max marks is capped at min(limit, activeQuestions) * markPerQ
    const scorableMaxQs = attemptLimit > 0
      ? Math.min(attemptLimit, activeQuestions)
      : activeQuestions;
    const omrMaxMarks = totalKeyQs > 0
      ? round2(scorableMaxQs * markPerQ)
      : round2(Math.max(0, Number(opts.fallbackMaxMarks || 0)));

    const rawScore = round2(rawPositive - rawNegative);
    const cappedScore = omrMaxMarks > 0 ? Math.min(omrMaxMarks, Math.max(0, rawScore)) : Math.max(0, rawScore);
    const finalScore = totalKeyQs > 0 ? round2(cappedScore) : 0;
    const pct = omrMaxMarks > 0 ? Math.round((finalScore / omrMaxMarks) * 100) : 0;

    return {
      totalKeyQs,
      activeQuestions,
      scorableMaxQs,
      attemptLimit,
      doubleBubblePolicy,
      attempted,
      countedAttempts,
      ignoredAfterLimit,
      correct,
      wrong,
      unattempted: blank,
      blank,
      multiCount,
      bonusCount,
      droppedCount,
      markPerQ,
      neg,
      omrMaxMarks,
      rawScore,
      finalScore,
      pct,
      details
    };
  }

  /**
   * Computes Most-Wrong Questions & Weak Topic analytics across all saved attempts.
   */
  function computeItemAnalysis(attemptsObj, examMeta = {}) {
    const attempts = Array.isArray(attemptsObj)
      ? attemptsObj.filter(Boolean)
      : Object.values(attemptsObj || {}).filter(Boolean);
    const answerKeys = (examMeta.answerKeys && typeof examMeta.answerKeys === "object") ? examMeta.answerKeys : {};
    const questionRules = (examMeta.questionRules && typeof examMeta.questionRules === "object") ? examMeta.questionRules : {};
    const attemptLimit = Math.max(0, Math.floor(Number(examMeta.attemptLimit || 0)));
    const doubleBubblePolicy = String(examMeta.doubleBubblePolicy || "zero").toLowerCase();

    // Build topic lookup per question number from masterQuestions or sets.A
    const baseQs = Array.isArray(examMeta.masterQuestions) && examMeta.masterQuestions.length
      ? examMeta.masterQuestions
      : (Array.isArray(examMeta.sets?.A) ? examMeta.sets.A : []);
    const topicByQ = {};
    const textByQ = {};
    baseQs.forEach((q, idx) => {
      const qn = String(idx + 1);
      const t = String(q?.topic || q?.chapter || q?.unit || q?.section || "").trim();
      if (t) topicByQ[qn] = t;
      if (q?.q) textByQ[qn] = String(q.q).trim().slice(0, 120);
    });

    const baseKeyA = answerKeys.A || Object.values(answerKeys)[0] || {};
    const allQNums = Object.keys(baseKeyA).sort((a, b) => Number(a) - Number(b));
    const stats = {};
    allQNums.forEach((qNum) => {
      stats[qNum] = {
        qNum: Number(qNum),
        qKey: qNum,
        officialKey: String(baseKeyA[qNum] || "").toUpperCase(),
        rule: normalizeRule(questionRules[qNum]),
        topic: topicByQ[qNum] || "",
        qText: textByQ[qNum] || "",
        attempted: 0,
        right: 0,
        wrong: 0,
        multi: 0,
        blank: 0,
        ignored: 0,
        options: { A: 0, B: 0, C: 0, D: 0 }
      };
    });

    attempts.forEach((att) => {
      const setCode = att.set || "A";
      const keyMap = answerKeys[setCode] || baseKeyA || {};
      const ev = evaluateOmrAttempt({
        keyMap,
        answers: att.answers || {},
        questionRules,
        markPerQ: Number(examMeta.marksPerQ) || 1,
        negativeMark: Number(examMeta.negativeMark) || 0,
        attemptLimit,
        doubleBubblePolicy
      });
      ev.details.forEach((d) => {
        if (!stats[d.qKey]) {
          stats[d.qKey] = {
            qNum: d.q,
            qKey: d.qKey,
            officialKey: d.key,
            rule: d.rule,
            topic: topicByQ[d.qKey] || "",
            qText: textByQ[d.qKey] || "",
            attempted: 0,
            right: 0,
            wrong: 0,
            multi: 0,
            blank: 0,
            ignored: 0,
            options: { A: 0, B: 0, C: 0, D: 0 }
          };
        }
        const st = stats[d.qKey];
        if (d.status === "correct") { st.attempted++; st.right++; if (st.options[d.given] != null) st.options[d.given]++; }
        else if (d.status === "wrong") { st.attempted++; st.wrong++; if (st.options[d.given] != null) st.options[d.given]++; }
        else if (d.status === "multi_zero" || d.status === "multi_wrong") { st.attempted++; st.multi++; }
        else if (d.status === "ignored") { st.ignored++; }
        else if (d.status === "blank") { st.blank++; }
      });
    });

    const items = Object.values(stats).sort((a, b) => a.qNum - b.qNum).map((st) => {
      const acc = st.attempted > 0 ? Math.round((st.right / st.attempted) * 100) : 0;
      const wrongOptEntries = Object.entries(st.options)
        .filter(([opt]) => opt !== st.officialKey)
        .sort((a, b) => b[1] - a[1]);
      const topWrongOpt = (wrongOptEntries[0] && wrongOptEntries[0][1] > 0) ? wrongOptEntries[0][0] : "";
      const topWrongCount = topWrongOpt ? wrongOptEntries[0][1] : 0;
      const severity = st.rule === "drop" || st.rule === "bonus"
        ? "neutral"
        : (st.attempted === 0 ? "none" : (acc < 40 ? "high" : (acc < 65 ? "medium" : "low")));
      return {
        ...st,
        accuracyPct: acc,
        topWrongOpt,
        topWrongCount,
        severity
      };
    });

    const weakestQuestions = items
      .filter((it) => it.rule === "normal" && it.attempted > 0 && (it.wrong > 0 || it.multi > 0))
      .sort((a, b) => (a.accuracyPct - b.accuracyPct) || ((b.wrong + b.multi) - (a.wrong + a.multi)) || (a.qNum - b.qNum));

    const topicAgg = {};
    items.forEach((it) => {
      if (it.rule !== "normal" || it.attempted === 0) return;
      const label = it.topic || `Q${Math.floor((it.qNum - 1) / 10) * 10 + 1}–Q${Math.ceil(it.qNum / 10) * 10}`;
      if (!topicAgg[label]) {
        topicAgg[label] = { topic: label, isRangeFallback: !it.topic, questions: 0, attempted: 0, right: 0, wrong: 0, multi: 0 };
      }
      topicAgg[label].questions++;
      topicAgg[label].attempted += it.attempted;
      topicAgg[label].right += it.right;
      topicAgg[label].wrong += it.wrong;
      topicAgg[label].multi += it.multi;
    });

    const weakTopics = Object.values(topicAgg)
      .map((t) => ({
        ...t,
        accuracyPct: t.attempted > 0 ? Math.round((t.right / t.attempted) * 100) : 0
      }))
      .sort((a, b) => (a.accuracyPct - b.accuracyPct) || (b.wrong - a.wrong));

    return {
      totalStudents: attempts.length,
      totalQuestions: items.length,
      items,
      weakestQuestions,
      weakTopics
    };
  }

  /**
   * Builds a crisp, vector, mobile-friendly Verified Checked OMR Copy SVG.
   * Compact enough for phone screens and crisp enough for print/PDF.
   */
  function buildCheckedCopySvg(opts = {}) {
    const details = Array.isArray(opts.details) ? opts.details : [];
    const rawTitle = String(opts.examName || "Checked OMR Copy");
    const rawStudent = String(opts.studentName || "");
    const rollNo = String(opts.rollNo || "");
    const setCode = String(opts.set || "A");
    const score = opts.score != null ? opts.score : 0;
    const maxMarks = opts.maxMarks != null ? opts.maxMarks : 0;
    const optsLetters = ["A", "B", "C", "D"];

    const n = details.length || 1;
    const cols = n <= 20 ? 1 : (n <= 40 ? 2 : (n <= 75 ? 3 : 4));
    const perCol = Math.ceil(n / cols);
    const isSingle = cols === 1;
    const colW = isSingle ? 356 : 178;
    const colGap = 10;
    const padX = 16;
    const headerH = 76;
    const rowH = isSingle ? 24 : 22;
    const legendH = 52;
    const gridW = cols * colW + (cols - 1) * colGap;
    const width = Math.max(390, padX * 2 + gridW);
    const gridStartX = Math.round((width - gridW) / 2);
    const height = headerH + perCol * rowH + legendH + 10;

    const maxHeaderChars = Math.max(18, Math.floor((width - 135) / 5.7));
    const titleSuffix = ` · SET-${setCode}`;
    const titleBody = rawTitle.length > maxHeaderChars - titleSuffix.length
      ? `${rawTitle.slice(0, Math.max(8, maxHeaderChars - titleSuffix.length - 1))}…`
      : rawTitle;
    const rollSuffix = rollNo ? ` (Roll: ${rollNo})` : "";
    const studentBody = rawStudent.length > maxHeaderChars - rollSuffix.length
      ? `${rawStudent.slice(0, Math.max(8, maxHeaderChars - rollSuffix.length - 1))}…`
      : rawStudent;

    const qPadLeft = isSingle ? 14 : 4;
    const bubbleStart = isSingle ? 86 : 36;
    const bubbleStep = isSingle ? 46 : 24;
    const tagPadRight = isSingle ? 14 : 4;
    const bubbleR = isSingle ? 9 : 8;
    const qFontSize = isSingle ? 11 : 10;
    const ltFontSize = isSingle ? 9.5 : 8.5;
    const tagFontSize = isSingle ? 9.5 : 8.5;

    let rowsSvg = "";
    details.forEach((d, idx) => {
      const c = Math.floor(idx / perCol);
      const r = idx % perCol;
      const x0 = gridStartX + c * (colW + colGap);
      const y0 = headerH + r * rowH;
      const cy = y0 + rowH / 2;

      const bg = r % 2 === 1 ? "#f8fafc" : "#ffffff";
      rowsSvg += `<rect x="${x0}" y="${y0}" width="${colW}" height="${rowH}" fill="${bg}" />`;
      rowsSvg += `<text x="${x0 + qPadLeft}" y="${cy + 3.6}" font-size="${qFontSize}" font-weight="700" fill="#334155" font-family="IBM Plex Mono, monospace">${String(d.q).padStart(2, "0")}</text>`;

      optsLetters.forEach((lt, oi) => {
        const cx = x0 + bubbleStart + oi * bubbleStep;
        let fill = "#ffffff";
        let stroke = "#94a3b8";
        let textCol = "#64748b";
        let sw = 1;

        if (d.status === "dropped") {
          fill = "#f1f5f9"; stroke = "#cbd5e1"; textCol = "#94a3b8";
        } else if (d.status === "bonus") {
          if (lt === d.key) { fill = "#ede9fe"; stroke = "#7c3aed"; textCol = "#5b21b6"; sw = 1.6; }
        } else if (d.status === "ignored") {
          if (lt === d.given) { fill = "#e2e8f0"; stroke = "#64748b"; textCol = "#334155"; }
          else if (lt === d.key) { fill = "#eff6ff"; stroke = "#60a5fa"; textCol = "#1d4ed8"; }
        } else if (d.status === "multi_zero" || d.status === "multi_wrong") {
          if (lt === d.key) { fill = "#eff6ff"; stroke = "#2563eb"; textCol = "#1d4ed8"; sw = 1.5; }
          else { fill = "#fef3c7"; stroke = "#d97706"; textCol = "#92400e"; }
        } else if (d.status === "correct" && lt === d.key) {
          fill = "#059669"; stroke = "#047857"; textCol = "#ffffff"; sw = 1.4;
        } else if (d.status === "wrong") {
          if (lt === d.given) { fill = "#dc2626"; stroke = "#991b1b"; textCol = "#ffffff"; sw = 1.4; }
          else if (lt === d.key) { fill = "#dbeafe"; stroke = "#2563eb"; textCol = "#1e40af"; sw = 1.6; }
        } else if (d.status === "blank" && lt === d.key) {
          fill = "#dbeafe"; stroke = "#2563eb"; textCol = "#1e40af"; sw = 1.4;
        }

        rowsSvg += `<circle cx="${cx}" cy="${cy}" r="${bubbleR}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`;
        rowsSvg += `<text x="${cx}" y="${cy + 3.4}" font-size="${ltFontSize}" font-weight="700" text-anchor="middle" fill="${textCol}" font-family="sans-serif">${lt}</text>`;
      });

      // Right-hand status tag
      let tagTxt = "";
      let tagCol = "#64748b";
      if (d.status === "correct") { tagTxt = "✓"; tagCol = "#047857"; }
      else if (d.status === "wrong") { tagTxt = "✕"; tagCol = "#dc2626"; }
      else if (d.status === "multi_zero") { tagTxt = "2× 0M"; tagCol = "#b45309"; }
      else if (d.status === "multi_wrong") { tagTxt = "2× -"; tagCol = "#dc2626"; }
      else if (d.status === "bonus") { tagTxt = "★ +" + (d.delta || 1); tagCol = "#6d28d9"; }
      else if (d.status === "dropped") { tagTxt = "DROP"; tagCol = "#64748b"; }
      else if (d.status === "ignored") { tagTxt = "SKIP*"; tagCol = "#64748b"; }
      else if (d.status === "blank") { tagTxt = "—"; tagCol = "#94a3b8"; }

      rowsSvg += `<text x="${x0 + colW - tagPadRight}" y="${cy + 3.4}" font-size="${tagFontSize}" font-weight="800" text-anchor="end" fill="${tagCol}" font-family="sans-serif">${escHtml(tagTxt)}</text>`;
    });

    const ly = headerH + perCol * rowH + 10;
    const lx1 = padX;
    const lx2 = Math.round(width * 0.36);
    const lx3 = Math.round(width * 0.67);

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" style="width:100%;height:auto;max-width:${width}px;background:#fff;border:1px solid #cbd5e1;border-radius:10px;display:block;margin:0 auto;">
      <rect x="0" y="0" width="${width}" height="${headerH - 8}" fill="#0f5c4d" />
      <text x="${padX}" y="23" font-size="12.5" font-weight="800" fill="#ffffff" font-family="sans-serif">VERIFIED CHECKED OMR COPY</text>
      <text x="${padX}" y="40" font-size="10.5" fill="#d1fae5" font-family="sans-serif">${escHtml(titleBody + titleSuffix)}</text>
      <text x="${padX}" y="56" font-size="10" font-weight="700" fill="#ffffff" font-family="sans-serif">${escHtml(studentBody + rollSuffix)}</text>
      <text x="${width - padX}" y="35" font-size="18" font-weight="900" text-anchor="end" fill="#ffffff" font-family="IBM Plex Mono, monospace">${escHtml(score)}/${escHtml(maxMarks)}</text>
      <text x="${width - padX}" y="51" font-size="9" text-anchor="end" fill="#a7f3d0" font-family="sans-serif">QR VERIFIED</text>
      ${rowsSvg}
      <line x1="${padX}" y1="${ly}" x2="${width - padX}" y2="${ly}" stroke="#e2e8f0" stroke-width="1" />
      <text x="${lx1}" y="${ly + 16}" font-size="9.5" font-weight="700" fill="#047857" font-family="sans-serif">● Right (✓)</text>
      <text x="${lx2}" y="${ly + 16}" font-size="9.5" font-weight="700" fill="#dc2626" font-family="sans-serif">● Wrong (✕)</text>
      <text x="${lx3}" y="${ly + 16}" font-size="9.5" font-weight="700" fill="#2563eb" font-family="sans-serif">○ Correct Key</text>
      <text x="${lx1}" y="${ly + 33}" font-size="9.5" font-weight="700" fill="#b45309" font-family="sans-serif">2× Double (0M)</text>
      <text x="${lx2}" y="${ly + 33}" font-size="9.5" font-weight="700" fill="#6d28d9" font-family="sans-serif">★ Bonus</text>
      <text x="${lx3}" y="${ly + 33}" font-size="9.5" font-weight="700" fill="#64748b" font-family="sans-serif">SKIP* After Limit</text>
    </svg>`;
  }

  /* ---------- OFFLINE EXAM HALL QUEUE PURE HELPERS ---------- */
  function mergeOfflineQueueEntry(existingQueue, entry) {
    const list = Array.isArray(existingQueue) ? existingQueue.slice() : [];
    if (!entry || !entry.examId || !entry.studentId) return list;
    const key = `${entry.examId}__${entry.studentId}`;
    const idx = list.findIndex((x) => x && `${x.examId}__${x.studentId}` === key);
    const stamped = { ...entry, queuedAt: entry.queuedAt || Date.now() };
    if (idx >= 0) {
      list[idx] = stamped;
    } else {
      list.push(stamped);
    }
    return list;
  }

  function partitionOfflineQueue(queue, examId) {
    const list = Array.isArray(queue) ? queue : [];
    if (!examId) return { matching: list, rest: [] };
    const matching = [];
    const rest = [];
    list.forEach((item) => {
      if (item && item.examId === examId) matching.push(item);
      else rest.push(item);
    });
    return { matching, rest };
  }

  return {
    OFFLINE_QUEUE_KEY,
    normalizeRule,
    suggestBsebLimit,
    evaluateOmrAttempt,
    computeItemAnalysis,
    buildCheckedCopySvg,
    mergeOfflineQueueEntry,
    partitionOfflineQueue
  };
});
