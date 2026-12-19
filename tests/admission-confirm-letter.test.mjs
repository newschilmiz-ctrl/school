import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ConfirmLetter = require("../modules/admission-confirm-letter.js");

const SAMPLE_META = {
  instituteName: "Apex Coaching Centre",
  address: "Station Road",
  city: "Purnea",
  mobile: "9876543210",
  email: "info@apexcoaching.in",
  today: "2026-12-19",
  batches: {
    b1: { name: "Morning Target", timing: "07:00 AM - 09:00 AM", days: ["Mon", "Wed", "Fri"] }
  }
};

const SAMPLE_STUDENTS = [
  {
    id: "STU_1",
    admNo: "101",
    name: "Aarav Kumar",
    father: "Rajesh Kumar",
    mother: "Sunita Devi",
    dob: "2008-05-14",
    gender: "M",
    mobile: "9988776655",
    parentMobile: "9988776600",
    email: "aarav@example.com",
    address: "Line Bazar, Purnea",
    course: "Class 12 Science",
    batch: "Morning Target",
    selectedSubjects: ["Physics", "Chemistry", "Biology"],
    admDate: "2026-12-18",
    totalFee: 18000,
    discount: 2000,
    couponCode: "SAVE2K",
    paidFee: 6000
  },
  {
    id: "STU_2",
    admNo: "102",
    name: "Priya Kumari",
    father: "Manoj Singh",
    mother: "Kavita Devi",
    dob: "2009-02-20",
    gender: "F",
    mobile: "9123456789",
    course: "Class 12 Science",
    batch: "Morning Target",
    subjects: "Physics, Chemistry, Math",
    admDate: "2026-12-19",
    totalFee: 18000,
    discount: 0,
    paidFee: 18000
  },
  {
    id: "STU_3",
    admNo: "103",
    name: "Rohan Das",
    father: "Suresh Das",
    mobile: "9000011111",
    course: "Foundation 10th",
    batch: "Evening",
    totalFee: 12000,
    discount: 1000,
    paidFee: 4000
  }
];

test("single mode renders Student Copy and Office Copy with cut line on 1 A4 sheet", () => {
  const html = ConfirmLetter.buildPagesHtml([SAMPLE_STUDENTS[0]], "single", SAMPLE_META);
  const sheetCount = (html.match(/class="yn-pdf-sheet yn-cl-sheet"/g) || []).length;
  assert.equal(sheetCount, 1);
  assert.match(html, /STUDENT COPY/);
  assert.match(html, /OFFICE COPY/);
  assert.match(html, /CUT HERE/);
  assert.match(html, /Aarav Kumar/);
  assert.match(html, /18-12-2026/);
  assert.match(html, /07:00 AM - 09:00 AM/);
  assert.match(html, /Physics, Chemistry, Biology/);
  assert.match(html, /SAVE2K/);
  assert.match(html, /₹10,000/); // Net 16,000 - Paid 6,000 = Due 10,000
});

test("bulk mode puts 2 different students per A4 sheet and dashed blank slot for odd count", () => {
  const html = ConfirmLetter.buildPagesHtml(SAMPLE_STUDENTS, "bulk", SAMPLE_META);
  const sheetCount = (html.match(/class="yn-pdf-sheet yn-cl-sheet"/g) || []).length;
  assert.equal(sheetCount, 2);
  assert.match(html, /Aarav Kumar/);
  assert.match(html, /Priya Kumari/);
  assert.match(html, /Rohan Das/);
  assert.match(html, /Blank Half — Paper Saver Slot/);
  assert.doesNotMatch(html, /OFFICE COPY/);
});

test("fee math displays PAID when balance due is zero", () => {
  const html = ConfirmLetter.buildLetterCardHtml(SAMPLE_STUDENTS[1], SAMPLE_META, "STUDENT COPY");
  assert.match(html, /₹18,000/);
  assert.match(html, />PAID<\/b>/);
});

test("XSS payloads and unsafe image URLs are escaped or stripped", () => {
  const evil = {
    name: `<img src=x onerror="alert(1)">`,
    father: `Bob & "Co"`,
    photoUrl: "javascript:alert(1)",
    selectedSubjects: ["<script>x</script>", "Hindi"]
  };
  const html = ConfirmLetter.buildLetterCardHtml(evil, { instituteName: `<b>Bad</b>` }, "STUDENT COPY");
  assert.doesNotMatch(html, /<script>/i);
  assert.doesNotMatch(html, /javascript:/i);
  assert.doesNotMatch(html, /onerror="alert/i);
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  assert.match(html, /&lt;b&gt;Bad&lt;\/b&gt;/);
  assert.match(html, /&lt;script&gt;x&lt;\/script&gt;, Hindi/);
});

test("normalizeSubjects handles array, string, and empty defaults", () => {
  assert.equal(ConfirmLetter.normalizeSubjects({ selectedSubjects: ["A", "", "B"] }), "A, B");
  assert.equal(ConfirmLetter.normalizeSubjects({ subjects: "Math, Science" }), "Math, Science");
  assert.equal(ConfirmLetter.normalizeSubjects({}), "As per Course Curriculum");
});

test("print styles define exact A4 zero-margin portrait page and 135mm half-page cards", () => {
  const css = ConfirmLetter.getPrintStyles();
  assert.match(css, /@page\s*\{\s*size:\s*A4 portrait;\s*margin:\s*0mm;\s*\}/);
  assert.match(css, /width:\s*210mm;/);
  assert.match(css, /height:\s*295mm;/);
  assert.match(css, /height:\s*135mm;/);
});
