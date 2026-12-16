import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  formatDMY,
  buildFormData,
  buildPdfFilename,
  buildAdmissionFormHtml
} = require("../modules/admission-form-pdf.js");

test("blank walk-in physical admission form leaves personal fields empty for handwriting", () => {
  const data = buildFormData({
    tenantMeta: { name: "Career Vision", city: "Begusarai", mobile: "9876543210" },
    session: "2026-27",
    mode: "blank"
  });

  assert.equal(data.isBlank, true);
  assert.equal(data.mode, "blank");
  assert.equal(data.name, "");
  assert.equal(data.totalFee, null);
  assert.equal(buildPdfFilename(data), "Career_Vision_Blank_Admission_Form.pdf");

  const { bodyHtml } = buildAdmissionFormHtml(data);
  assert.match(bodyHtml, /Student Admission Form/i);
  assert.match(bodyHtml, /CAREER VISION|Career Vision/i);
  assert.match(bodyHtml, /Paste Recent/i);
  assert.match(bodyHtml, /☐ Male/);
  assert.match(bodyHtml, /☐ Female/);
  assert.doesNotMatch(bodyHtml, /☑/);
});

test("blank physical form supports optional course, batch timing and fee prefill", () => {
  const data = buildFormData({
    tenantMeta: { name: "Target Academy" },
    session: "2026-27",
    presetCourse: "Class 12 Science",
    presetBatch: "Morning Target",
    presetBatchTiming: "07:00 AM - 09:00 AM",
    presetFee: 6500,
    mode: "blank"
  });

  assert.equal(data.isBlank, true);
  assert.equal(data.course, "Class 12 Science");
  assert.equal(data.totalFee, 6500);
  assert.equal(data.netFee, 6500);
  assert.equal(data.paidFee, null);
  assert.equal(buildPdfFilename(data), "Target_Academy_Class_12_Science_Blank_Admission_Form.pdf");

  const { bodyHtml } = buildAdmissionFormHtml(data);
  assert.match(bodyHtml, /Class 12 Science/);
  assert.match(bodyHtml, /Morning Target \(07:00 AM - 09:00 AM\)/);
  assert.match(bodyHtml, /₹6,500/);
});

test("filled student physical form computes fee math and escapes HTML safely", () => {
  const data = buildFormData({
    student: {
      id: "STU_1",
      admNo: "104",
      name: "Aarav <Kumar>",
      father: "Ramesh Kumar",
      mother: "Sunita Devi",
      dob: "2008-05-14",
      gender: "Female",
      mobile: "9988776655",
      parentMobile: "9988776600",
      email: "aarav@example.com",
      address: "Station Road, Patna",
      course: "JEE Foundation",
      batch: "Alpha Batch",
      branch: "Main Branch",
      admDate: "2026-04-02",
      totalFee: 10000,
      discount: 1500,
      paidFee: 5000,
      nextFeeDueDate: "2026-05-10"
    },
    tenantMeta: { name: "Sankalp Classes", city: "Patna" },
    session: "2026-27",
    showBrandFooter: false
  });

  assert.equal(data.isBlank, false);
  assert.equal(data.netFee, 8500);
  assert.equal(data.dueFee, 3500);
  assert.equal(formatDMY("2026-04-02"), "02/04/2026");
  assert.equal(buildPdfFilename(data), "Roll_104_Aarav_Kumar_Admission_Form.pdf");

  const { bodyHtml } = buildAdmissionFormHtml(data);
  assert.match(bodyHtml, /Aarav &lt;Kumar&gt;/);
  assert.doesNotMatch(bodyHtml, /Aarav <Kumar>/);
  assert.match(bodyHtml, /☑ Female/);
  assert.match(bodyHtml, /₹8,500/);
  assert.match(bodyHtml, /₹3,500/);
  assert.match(bodyHtml, /10\/05\/2026/);
  assert.doesNotMatch(bodyHtml, /Powered by You Nex/);
});

test("online applicant record maps refNo, preferredBatch, and city cleanly", () => {
  const data = buildFormData({
    student: {
      refNo: "ADM-2026-88",
      name: "Priya Singh",
      father: "Manoj Singh",
      mobile: "9123456789",
      gender: "Female",
      course: "12th Arts",
      preferredBatch: "Evening Batch",
      city: "Muzaffarpur",
      date: "2026-04-10",
      finalFee: 4500,
      discountAmount: 500
    },
    tenantMeta: { name: "R.S Arts" }
  });

  assert.equal(data.isBlank, false);
  assert.equal(data.formNo, "ADM-2026-88");
  assert.equal(data.batch, "Evening Batch");
  assert.equal(data.address, "Muzaffarpur");
  assert.equal(data.netFee, 4000);
  assert.equal(data.dueFee, 4000);
});
