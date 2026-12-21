import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

function loadExamCodeUtils() {
  const code = fs.readFileSync(path.resolve("modules/exam-code-utils.js"), "utf8");
  const sandbox = { window: {}, console };
  vm.runInNewContext(code, sandbox, { filename: "exam-code-utils.js" });
  return sandbox.window.YouNexExamCodeUtils;
}

test("normalizeExamCode and isValidExamCode strictly validate 4-digit 1000-9999 Exam IDs", () => {
  const u = loadExamCodeUtils();
  assert.equal(u.normalizeExamCode("4821"), "4821");
  assert.equal(u.normalizeExamCode("  #48-21  "), "4821");
  assert.equal(u.normalizeExamCode("0123"), "");
  assert.equal(u.normalizeExamCode("999"), "");
  assert.equal(u.normalizeExamCode("12345"), "");
  assert.equal(u.normalizeExamCode("abcd"), "");
  assert.equal(u.isValidExamCode("1000"), true);
  assert.equal(u.isValidExamCode("9999"), true);
  assert.equal(u.isValidExamCode("0999"), false);
  assert.equal(u.isValidExamCode("48a1"), false);
});

test("generateUniqueExamCode avoids collisions with existing exams and honors excludeExamId", () => {
  const u = loadExamCodeUtils();
  const existing = [
    { id: "E1", examCode: "4821" },
    { id: "E2", examCode: "1000" }
  ];
  let seq = 0;
  const rolls = [3821 / 9000, 3821 / 9000, 4608 / 9000]; // 1st & 2nd hit 4821, 3rd yields 5608
  const rng = () => rolls[seq++] ?? 0.7;
  const code = u.generateUniqueExamCode(existing, "", rng);
  assert.equal(code, "5608");
  assert.notEqual(code, "4821");
  assert.notEqual(code, "1000");
  assert.match(code, /^[1-9]\d{3}$/);

  const reused = u.generateUniqueExamCode(existing, "E1", () => 3821 / 9000);
  assert.equal(reused, "4821");
});

test("ensureExamCodesMap preserves existing valid codes and backfills unique deterministic codes for legacy exams", () => {
  const u = loadExamCodeUtils();
  const list = [
    { id: "EXM_1", name: "Physics", examCode: "4821" },
    { id: "EXM_2", name: "Math" },
    { id: "EXM_3", name: "Chem", examCode: "4821" } // duplicate should be reassigned!
  ];
  const r1 = u.ensureExamCodesMap(list);
  const r2 = u.ensureExamCodesMap(list);
  assert.equal(r1.enrichedExams.length, 3);
  assert.equal(r1.enrichedExams[0].examCode, "4821");

  const codes1 = Array.from(r1.enrichedExams, e => e.examCode);
  const codes2 = Array.from(r2.enrichedExams, e => e.examCode);
  assert.equal(new Set(codes1).size, 3, "All codes must be unique");
  assert.equal(JSON.stringify(codes1), JSON.stringify(codes2), "Backfill must be deterministic");
  assert.ok(r1.updatesById.EXM_2);
  assert.ok(r1.updatesById.EXM_3);
  assert.equal(r1.updatesById.EXM_1, undefined);
});

test("findExamByCode resolves both stored and legacy exams from formatted input", () => {
  const u = loadExamCodeUtils();
  const list = [
    { id: "EXM_A", name: "Unit Test 1", examCode: "7352" },
    { id: "EXM_B", name: "Legacy Test" }
  ];
  const legacyCode = u.ensureExamCodesMap(list).enrichedExams[1].examCode;
  assert.equal(u.findExamByCode(list, "#73-52")?.id, "EXM_A");
  assert.equal(u.findExamByCode(list, legacyCode)?.id, "EXM_B");
  assert.equal(u.findExamByCode(list, "0000"), null);
  assert.equal(u.findExamByCode(list, "1111"), null);
});

test("summarizeExamKeyReadiness and buildQuickScanMeta accurately report missing and ready Answer Keys", () => {
  const u = loadExamCodeUtils();
  const missing = u.summarizeExamKeyReadiness({ id: "E1", qCount: 50, answerKeys: { A: {}, B: {} } });
  assert.equal(missing.hasKeys, false);
  assert.equal(missing.status, "missing");
  assert.equal(missing.setCount, 0);
  assert.equal(missing.rangeLabel, "No Keys");

  const keyA = {};
  const keyB = {};
  for (let i = 1; i <= 50; i++) { keyA[i] = "A"; keyB[i] = "B"; }
  const readyMeta = u.buildQuickScanMeta({
    id: "E2",
    examCode: "6042",
    name: "Weekly Mock",
    subject: "Physics",
    batch: "Batch A",
    qCount: 50,
    totalMarks: 100,
    marksPerQ: 2,
    negativeMark: 0.5,
    omrTemplate: "bseb_official",
    answerKeys: { A: keyA, B: keyB }
  });
  assert.equal(readyMeta.examCode, "6042");
  assert.equal(readyMeta.keySummary.hasKeys, true);
  assert.equal(readyMeta.keySummary.status, "ready");
  assert.equal(readyMeta.keySummary.setCount, 2);
  assert.equal(readyMeta.keySummary.qCount, 50);
  assert.equal(readyMeta.keySummary.rangeLabel, "Sets A–B");
  assert.equal(readyMeta.marksPerQ, 2);
  assert.equal(readyMeta.negativeMark, 0.5);
});
