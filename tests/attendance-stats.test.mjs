import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  normalizeAttStatus,
  getAttShortCode,
  getInitials,
  getAvatarTone,
  formatHeaderDate,
  computeDailySummary,
  computeStudentOverallStats,
  computeMonthlyBatchStats
} = require("../modules/attendance-utils.js");

test("normalizeAttStatus and getAttShortCode support P/A/L/H cleanly", () => {
  assert.equal(normalizeAttStatus("P"), "Present");
  assert.equal(normalizeAttStatus("Present"), "Present");
  assert.equal(normalizeAttStatus("a"), "Absent");
  assert.equal(normalizeAttStatus("Late"), "Late");
  assert.equal(normalizeAttStatus("h"), "Holiday");
  assert.equal(normalizeAttStatus("Holiday"), "Holiday");
  assert.equal(normalizeAttStatus(""), "");

  assert.equal(getAttShortCode("Present"), "P");
  assert.equal(getAttShortCode("Absent"), "A");
  assert.equal(getAttShortCode("Late"), "L");
  assert.equal(getAttShortCode("Holiday"), "H");
});

test("getInitials and formatHeaderDate format student avatars and subtitle cleanly", () => {
  assert.equal(getInitials("Arjun Singh"), "AS");
  assert.equal(getInitials("Saanvi Iyer"), "SI");
  assert.equal(getInitials("Dhruv"), "DH");
  assert.equal(getInitials(""), "ST");

  const tone = getAvatarTone("Arjun Singh");
  assert.ok(tone >= 0 && tone < 6);

  assert.equal(formatHeaderDate("2026-10-12"), "12 Oct");
  assert.equal(formatHeaderDate("2026-01-05"), "5 Jan");
});

test("computeDailySummary counts Present, Absent, Late, Holiday, and Unmarked accurately", () => {
  const students = [
    { id: "S1", name: "Arjun Singh" },
    { id: "S2", name: "Saanvi Iyer" },
    { id: "S3", name: "Aditya Nair" },
    { id: "S4", name: "Anika Desai" },
    { id: "S5", name: "Vihaan Mishra" }
  ];
  const map = {
    S1: "Present",
    S2: "Absent",
    S3: "Late",
    S4: "Holiday"
  };

  assert.deepEqual(computeDailySummary(students, map), {
    present: 1,
    absent: 1,
    late: 1,
    holiday: 1,
    unmarked: 1,
    totalStudents: 5
  });
});

test("Holiday records never penalize Student overall or monthly attendance %", () => {
  const attendance = {
    "2026-10-01": { "NEET Batch": { S1: "Present", S2: "Absent" } },
    "2026-10-02": { "NEET Batch": { S1: "Late", S2: "Present" } },
    "2026-10-03": { "NEET Batch": { S1: "Holiday", S2: "Holiday" } }
  };

  const s1Overall = computeStudentOverallStats(attendance, "S1");
  assert.equal(s1Overall.present, 1);
  assert.equal(s1Overall.late, 1);
  assert.equal(s1Overall.holiday, 1);
  assert.equal(s1Overall.total, 2);
  assert.equal(s1Overall.pct, 100);

  const s2Overall = computeStudentOverallStats(attendance, "S2");
  assert.equal(s2Overall.present, 1);
  assert.equal(s2Overall.absent, 1);
  assert.equal(s2Overall.holiday, 1);
  assert.equal(s2Overall.total, 2);
  assert.equal(s2Overall.pct, 50);

  const students = {
    S1: { id: "S1", admNo: "101", name: "Arjun Singh", batch: "NEET Batch", status: "Active" },
    S2: { id: "S2", admNo: "102", name: "Saanvi Iyer", batch: "NEET Batch", status: "Active" }
  };
  const monthly = computeMonthlyBatchStats(attendance, students, "NEET Batch", "2026-10");
  assert.equal(monthly.length, 2);
  assert.deepEqual(
    { present: monthly[0].present, late: monthly[0].late, absent: monthly[0].absent, holiday: monthly[0].holiday, total: monthly[0].total, pct: monthly[0].pct },
    { present: 1, late: 1, absent: 0, holiday: 1, total: 2, pct: 100 }
  );
  assert.deepEqual(
    { present: monthly[1].present, late: monthly[1].late, absent: monthly[1].absent, holiday: monthly[1].holiday, total: monthly[1].total, pct: monthly[1].pct },
    { present: 1, late: 0, absent: 1, holiday: 1, total: 2, pct: 50 }
  );
});
