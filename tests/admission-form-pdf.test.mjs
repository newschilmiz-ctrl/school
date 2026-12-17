import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  formatDMY,
  getSubjectsForCourse,
  parseSelectedSubjects,
  splitDigits,
  splitDobParts,
  buildFormData,
  buildPdfFilename,
  buildAdmissionFormHtml
} = require("../modules/admission-form-pdf.js");

const SAMPLE_COURSES = {
  CRS1: { id: "CRS1", name: "SSC CGL Target", subjects: "Reasoning, General Awareness, Maths, English" },
  CRS2: { id: "CRS2", name: "Class 12 Science", subjects: "Physics, Chemistry, Mathematics, Biology, Hindi, English" }
};

test("getSubjectsForCourse fetches only the chosen course subjects cleanly", () => {
  const sscSubs = getSubjectsForCourse("SSC CGL Target", SAMPLE_COURSES);
  assert.deepEqual(sscSubs, ["Reasoning", "General Awareness", "Maths", "English"]);

  const sciSubs = getSubjectsForCourse("Class 12 Science", SAMPLE_COURSES);
  assert.deepEqual(sciSubs, ["Physics", "Chemistry", "Mathematics", "Biology", "Hindi", "English"]);

  const blankAllSubs = getSubjectsForCourse("", SAMPLE_COURSES);
  assert.equal(blankAllSubs.length, 9);
});

test("blank walk-in physical form renders uploaded-image layout and empty checkboxes", () => {
  const data = buildFormData({
    tenantMeta: { name: "Career Vision", city: "Begusarai", mobile: "9876543210" },
    courses: SAMPLE_COURSES,
    presetCourse: "Class 12 Science",
    session: "2026 - 2027",
    mode: "blank"
  });

  assert.equal(data.isBlank, true);
  assert.equal(data.mode, "blank");
  assert.deepEqual(data.availableSubjects, ["Physics", "Chemistry", "Mathematics", "Biology", "Hindi", "English"]);
  assert.deepEqual(data.selectedSubjects, []);
  assert.equal(buildPdfFilename(data), "Career_Vision_Class_12_Science_Blank_Admission_Form.pdf");

  const { bodyHtml } = buildAdmissionFormHtml(data);
  assert.match(bodyHtml, /Admission \/ Registration Application Form/i);
  assert.match(bodyHtml, /Academic Year: 2026 - 2027/);
  assert.match(bodyHtml, /Affix Recent/);
  assert.match(bodyHtml, /Subjects Select/);
  assert.match(bodyHtml, /FOR OFFICE USE ONLY/);
  assert.match(bodyHtml, /data-subject-cell="Physics" data-checked="0"/);
  assert.doesNotMatch(bodyHtml, /data-checked="1"/);
  assert.doesNotMatch(bodyHtml, /Reasoning/);
  assert.doesNotMatch(bodyHtml, /class="yn-adm-dbox[^"]*">[DMY]<\/span>/);
  assert.match(bodyHtml, /data-dob-boxes="1"/);
});

test("filled student physical form populates 10-digit boxes, DOB boxes, gender, and selective course subjects", () => {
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
      parentMobile: "+91 9123456780",
      email: "aarav@example.com",
      address: "Station Road, Patna",
      course: "Class 12 Science",
      batch: "Alpha Batch",
      selectedSubjects: ["Physics", "Chemistry", "Mathematics", "English"],
      admDate: "2026-04-02"
    },
    courses: SAMPLE_COURSES,
    tenantMeta: { name: "Sankalp Classes", city: "Patna" },
    session: "2026 - 2027",
    showBrandFooter: false
  });

  assert.equal(data.isBlank, false);
  assert.equal(formatDMY("2026-04-02"), "02/04/2026");
  assert.deepEqual(splitDigits("+91 9123456780", 10), ["9", "1", "2", "3", "4", "5", "6", "7", "8", "0"]);
  assert.deepEqual(splitDobParts("2008-05-14"), { dd: ["1", "4"], mm: ["0", "5"], yyyy: ["2", "0", "0", "8"] });
  assert.equal(buildPdfFilename(data), "Roll_104_Aarav_Kumar_Admission_Form.pdf");

  const { bodyHtml } = buildAdmissionFormHtml(data);
  assert.match(bodyHtml, /Aarav &lt;Kumar&gt;/);
  assert.doesNotMatch(bodyHtml, /Aarav <Kumar>/);
  assert.match(bodyHtml, /data-subject-cell="Physics" data-checked="1"/);
  assert.match(bodyHtml, /data-subject-cell="Mathematics" data-checked="1"/);
  assert.match(bodyHtml, /data-subject-cell="Biology" data-checked="0"/);
  assert.match(bodyHtml, /data-subject-cell="Hindi" data-checked="0"/);
  assert.doesNotMatch(bodyHtml, /Powered by You Nex/);
});

test("online applicant record preserves comma-separated subjects and refNo cleanly", () => {
  const data = buildFormData({
    student: {
      refNo: "ADM-2026-88",
      name: "Priya Singh",
      father: "Manoj Singh",
      mobile: "9123456789",
      gender: "Female",
      course: "SSC CGL Target",
      preferredBatch: "Evening Batch",
      subjects: "Reasoning, General Awareness, English",
      city: "Muzaffarpur",
      date: "2026-04-10"
    },
    courses: SAMPLE_COURSES,
    tenantMeta: { name: "R.S Arts" }
  });

  assert.equal(data.isBlank, false);
  assert.equal(data.formNo, "ADM-2026-88");
  assert.equal(data.batch, "Evening Batch");
  assert.equal(data.address, "Muzaffarpur");
  assert.deepEqual(parseSelectedSubjects("Reasoning, Reasoning, English "), ["Reasoning", "English"]);
  assert.deepEqual(data.selectedSubjects, ["Reasoning", "General Awareness", "English"]);

  const { bodyHtml } = buildAdmissionFormHtml(data);
  assert.match(bodyHtml, /data-subject-cell="Reasoning" data-checked="1"/);
  assert.match(bodyHtml, /data-subject-cell="Maths" data-checked="0"/);
});
