import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
if (typeof globalThis.window === "undefined") {
  globalThis.window = globalThis;
}
const QP = require("../modules/question-paper-engine.js");

function makeSampleQuestions(count = 50) {
  return Array.from({ length: count }, (_, idx) => ({
    q: `Question text number ${idx + 1}`,
    A: "Option Alpha",
    B: "Option Beta",
    C: "Option Gamma",
    D: "Option Delta",
    ans: "A"
  }));
}

test("paginateQuestionsLayout defaults to top-to-bottom sequential column numbering (1, 2, 3...)", () => {
  const qs = makeSampleQuestions(50);
  const pages = QP.paginateQuestionsLayout(qs, 244, 2, true, false, 204);

  assert.ok(pages.length >= 2);
  assert.equal(pages[0].flow, "col");

  const leftColNums = pages[0].cols[0].map(it => it.qNo);
  const rightColNums = pages[0].cols[1].map(it => it.qNo);

  // Left column must be strictly consecutive 1, 2, 3... (never odd 1, 3, 5...)
  assert.ok(leftColNums.length >= 10);
  assert.equal(leftColNums[0], 1);
  assert.equal(leftColNums[1], 2);
  assert.equal(leftColNums[2], 3);
  leftColNums.forEach((n, i) => assert.equal(n, i + 1));

  // Right column starts immediately where left column stopped
  const lastLeft = leftColNums[leftColNums.length - 1];
  assert.equal(rightColNums[0], lastLeft + 1);
  assert.equal(rightColNums[1], lastLeft + 2);
  rightColNums.forEach((n, i) => assert.equal(n, lastLeft + 1 + i));
});

test("buildClassic2ColHtml renders left column top-to-bottom before right column by default", () => {
  const qs = makeSampleQuestions(30);
  const html = QP.buildClassic2ColHtml(
    { name: "Monthly Test", subject: "Hindi", totalMarks: 30, durationMin: 60 },
    { headerText: "QUESTION BOOKLET", instructions: "Select correct option.", addressText: "ALL THE BEST" },
    "A",
    qs
  );

  // Left column wrapper (.yn-qp-col) must contain Q1 and Q2 before the divider, NOT zig-zag Q2 after divider
  const colSplit = html.split('<div class="yn-qp-divider"></div>');
  assert.ok(colSplit.length >= 2);
  const leftColHtml = colSplit[0];
  const rightColHtml = colSplit[1];

  assert.match(leftColHtml, /<span class="yn-qp-qnum">1\.<\/span>/);
  assert.match(leftColHtml, /<span class="yn-qp-qnum">2\.<\/span>/);
  assert.match(leftColHtml, /<span class="yn-qp-qnum">3\.<\/span>/);
  assert.doesNotMatch(rightColHtml, /<span class="yn-qp-qnum">2\.<\/span>/);
});
