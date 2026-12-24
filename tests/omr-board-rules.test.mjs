import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const rules = require("../modules/omr-scoring-utils.js");

test("BSEB First-N attempt rule scores only the first N attempted questions and ignores later bubbles", () => {
  const keyMap = {};
  const answers = {};
  for (let i = 1; i <= 10; i++) {
    keyMap[String(i)] = "A";
    answers[String(i)] = i <= 5 ? "A" : "B"; // First 5 right, 6-10 wrong
  }
  const ev = rules.evaluateOmrAttempt({
    keyMap,
    answers,
    markPerQ: 1,
    negativeMark: 0.25,
    attemptLimit: 5,
    doubleBubblePolicy: "zero"
  });
  assert.equal(ev.attempted, 10);
  assert.equal(ev.countedAttempts, 5);
  assert.equal(ev.ignoredAfterLimit, 5);
  assert.equal(ev.correct, 5);
  assert.equal(ev.wrong, 0);
  assert.equal(ev.omrMaxMarks, 5);
  assert.equal(ev.finalScore, 5);
  assert.equal(ev.pct, 100);
});

test("Double-bubble gives 0 marks with no negative penalty by default and counts as an attempted slot", () => {
  const keyMap = { "1": "A", "2": "B", "3": "C", "4": "D" };
  const answers = { "1": "A", "2": "MULTI", "3": "A", "4": "D" };
  const ev = rules.evaluateOmrAttempt({
    keyMap,
    answers,
    markPerQ: 2,
    negativeMark: 0.5,
    attemptLimit: 3,
    doubleBubblePolicy: "zero"
  });
  // Q1=+2, Q2=MULTI(0M, counted as 2nd), Q3=wrong(-0.5, counted as 3rd), Q4=ignored
  assert.equal(ev.correct, 1);
  assert.equal(ev.multiCount, 1);
  assert.equal(ev.wrong, 1);
  assert.equal(ev.ignoredAfterLimit, 1);
  assert.equal(ev.finalScore, 1.5);
  assert.equal(ev.details.find(d => d.q === 2).status, "multi_zero");
});

test("Grace/Bonus awards +markPerQ to all students and Drop excludes question from max marks", () => {
  const keyMap = { "1": "A", "2": "B", "3": "C", "4": "D" };
  const answers = { "1": "A", "2": "", "3": "X", "4": "C" };
  const ev = rules.evaluateOmrAttempt({
    keyMap,
    answers,
    questionRules: { "2": "bonus", "3": "drop" },
    markPerQ: 2,
    negativeMark: 0.5,
    attemptLimit: 0
  });
  // Active questions: Q1(A correct +2), Q2(bonus +2), Q4(C wrong -0.5). Q3 dropped. Max = 6.
  assert.equal(ev.droppedCount, 1);
  assert.equal(ev.bonusCount, 1);
  assert.equal(ev.activeQuestions, 3);
  assert.equal(ev.omrMaxMarks, 6);
  assert.equal(ev.finalScore, 3.5);
});

test("computeItemAnalysis ranks most-wrong questions, distractors, and weak topics accurately", () => {
  const examMeta = {
    answerKeys: { A: { "1": "A", "2": "B", "3": "C" } },
    masterQuestions: [
      { q: "Force formula", topic: "Kinematics" },
      { q: "Ohm law", topic: "Electricity" },
      { q: "Lens power", topic: "Optics" }
    ],
    marksPerQ: 1,
    negativeMark: 0,
    doubleBubblePolicy: "zero"
  };
  const attempts = [
    { set: "A", answers: { "1": "A", "2": "C", "3": "C" } },
    { set: "A", answers: { "1": "A", "2": "C", "3": "A" } },
    { set: "A", answers: { "1": "A", "2": "MULTI", "3": "C" } }
  ];
  const rep = rules.computeItemAnalysis(attempts, examMeta);
  assert.equal(rep.totalStudents, 3);
  assert.equal(rep.weakestQuestions[0].qNum, 2);
  assert.equal(rep.weakestQuestions[0].accuracyPct, 0);
  assert.equal(rep.weakestQuestions[0].topWrongOpt, "C");
  assert.equal(rep.weakestQuestions[0].multi, 1);
  assert.equal(rep.weakTopics[0].topic, "Electricity");
  assert.equal(rep.weakTopics[0].accuracyPct, 0);
});

test("buildCheckedCopySvg generates crisp vector SVG with status legend & student info", () => {
  const ev = rules.evaluateOmrAttempt({
    keyMap: { "1": "A", "2": "B", "3": "C", "4": "D" },
    answers: { "1": "A", "2": "C", "3": "MULTI", "4": "D" },
    questionRules: { "4": "bonus" },
    attemptLimit: 0
  });
  const svg = rules.buildCheckedCopySvg({
    examName: "Physics Test",
    studentName: "Riya Verma",
    rollNo: "102",
    set: "A",
    score: ev.finalScore,
    maxMarks: ev.omrMaxMarks,
    details: ev.details
  });
  assert.ok(svg.startsWith("<svg "));
  assert.ok(svg.includes("Riya Verma"));
  assert.ok(svg.includes("2× 0M"));
  assert.ok(svg.includes("★ +1"));
  assert.ok(svg.includes("VERIFIED CHECKED OMR COPY"));
});

test("suggestBsebLimit and offline queue helpers behave deterministically", () => {
  assert.equal(rules.suggestBsebLimit(100), 50);
  assert.equal(rules.suggestBsebLimit(80), 40);
  assert.equal(rules.suggestBsebLimit(70), 35);
  assert.equal(rules.suggestBsebLimit(50), 0);

  let q = [];
  q = rules.mergeOfflineQueueEntry(q, { examId: "E1", studentId: "S1", score: 10 });
  q = rules.mergeOfflineQueueEntry(q, { examId: "E2", studentId: "S1", score: 20 });
  q = rules.mergeOfflineQueueEntry(q, { examId: "E1", studentId: "S1", score: 15 }); // overwrite same student+exam
  assert.equal(q.length, 2);
  const part = rules.partitionOfflineQueue(q, "E1");
  assert.equal(part.matching.length, 1);
  assert.equal(part.matching[0].score, 15);
  assert.equal(part.rest.length, 1);
});
