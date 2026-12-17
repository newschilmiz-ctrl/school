/* =========================================================================
   SHARED ATTENDANCE PURE HELPERS & CALCULATIONS
   (modules/attendance-utils.js)
   Used by Coaching Admin ERP, Teacher Faculty App, Student App & Node Tests
   ========================================================================= */
(function (root) {
  "use strict";

  const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function normalizeAttStatus(raw) {
    const val = String(raw || "").trim().toLowerCase();
    if (!val) return "";
    if (val === "p" || val === "present") return "Present";
    if (val === "a" || val === "absent") return "Absent";
    if (val === "l" || val === "late") return "Late";
    if (val === "h" || val === "holiday") return "Holiday";
    if (val === "leave") return "Leave";
    return "";
  }

  function getAttShortCode(status) {
    const norm = normalizeAttStatus(status);
    if (norm === "Present") return "P";
    if (norm === "Absent") return "A";
    if (norm === "Late") return "L";
    if (norm === "Holiday") return "H";
    if (norm === "Leave") return "Leave";
    return "";
  }

  function getInitials(name) {
    const clean = String(name || "").trim();
    if (!clean) return "ST";
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return ((parts[0][0] || "") + (parts[1][0] || "")).toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }

  function getAvatarTone(seed) {
    const str = String(seed || "ST");
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
    }
    return Math.abs(hash) % 6;
  }

  function formatHeaderDate(isoDate) {
    const s = String(isoDate || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const parts = s.split("-");
    const day = Number(parts[2]);
    const monthIdx = Number(parts[1]) - 1;
    const month = MONTH_SHORT[monthIdx] || parts[1];
    return `${day} ${month}`;
  }

  function computeDailySummary(students, statusMap) {
    const list = Array.isArray(students) ? students : Object.values(students || {});
    const map = statusMap && typeof statusMap === "object" ? statusMap : {};
    let present = 0, absent = 0, late = 0, holiday = 0, unmarked = 0;
    list.forEach(stu => {
      if (!stu || !stu.id) return;
      const st = normalizeAttStatus(map[stu.id]);
      if (st === "Present") present++;
      else if (st === "Absent") absent++;
      else if (st === "Late") late++;
      else if (st === "Holiday") holiday++;
      else unmarked++;
    });
    return {
      present,
      absent,
      late,
      holiday,
      unmarked,
      totalStudents: list.length
    };
  }

  function computeStudentOverallStats(attendanceObj, stuId) {
    let present = 0, absent = 0, late = 0, holiday = 0, leave = 0;
    const history = [];
    Object.entries(attendanceObj || {}).forEach(([dt, dayObj]) => {
      Object.entries(dayObj || {}).forEach(([batchName, batchMap]) => {
        if (!batchMap || !batchMap[stuId]) return;
        const st = normalizeAttStatus(batchMap[stuId]);
        if (!st) return;
        if (st === "Present") present++;
        else if (st === "Absent") absent++;
        else if (st === "Late") late++;
        else if (st === "Holiday") holiday++;
        else if (st === "Leave") leave++;
        history.push({ date: dt, batch: batchName, status: st });
      });
    });
    history.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const workingDays = present + absent + late;
    const attendedDays = present + late;
    const pct = workingDays > 0 ? Math.round((attendedDays / workingDays) * 100) : 100;
    return {
      present,
      absent,
      late,
      holiday,
      leave,
      attendedDays,
      total: workingDays,
      pct,
      history
    };
  }

  function computeMonthlyBatchStats(attendanceObj, studentsObj, batchName, monthPrefix) {
    const allAtt = attendanceObj || {};
    const stus = Object.values(studentsObj || {})
      .filter(s => s && s.batch === batchName && s.status === "Active")
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));

    const dates = Object.keys(allAtt).filter(dt => dt.startsWith(monthPrefix) && allAtt[dt] && allAtt[dt][batchName]);
    return stus.map(s => {
      let present = 0, absent = 0, late = 0, holiday = 0;
      dates.forEach(dt => {
        const st = normalizeAttStatus(allAtt[dt][batchName][s.id]);
        if (st === "Present") present++;
        else if (st === "Absent") absent++;
        else if (st === "Late") late++;
        else if (st === "Holiday") holiday++;
      });
      const total = present + absent + late;
      const pct = total ? Math.round(((present + late) / total) * 100) : 0;
      return { stu: s, present, absent, late, holiday, total, pct };
    });
  }

  const AttendanceUtils = {
    normalizeAttStatus,
    getAttShortCode,
    getInitials,
    getAvatarTone,
    formatHeaderDate,
    computeDailySummary,
    computeStudentOverallStats,
    computeMonthlyBatchStats
  };

  if (typeof window !== "undefined") {
    window.AttendanceUtils = AttendanceUtils;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = AttendanceUtils;
  }
})(typeof window !== "undefined" ? window : globalThis);
