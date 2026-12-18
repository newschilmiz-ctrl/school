import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const H = require("../modules/admission-helpers.js");
const AdmPdf = require("../modules/admission-form-pdf.js");

test("parseTimeMinutes and parseTimingWindow parse standard 12h & 24h schedules", () => {
  assert.equal(H.parseTimeMinutes("07:00 AM"), 420);
  assert.equal(H.parseTimeMinutes("12:30 PM"), 750);
  assert.equal(H.parseTimeMinutes("12:00 AM"), 0);
  assert.equal(H.parseTimeMinutes("16:45"), 1005);

  const w1 = H.parseTimingWindow("07:00 AM - 10:00 AM");
  assert.deepEqual(w1, { startMin: 420, endMin: 600 });

  const w2 = H.parseTimingWindow("4:00 - 6:30 PM");
  assert.deepEqual(w2, { startMin: 960, endMin: 1110 });
});

test("isBatchCurrentlyLive detects active batch at current weekday and clock time", () => {
  const morningBatch = {
    id: "B1",
    name: "Morning Foundation",
    course: "Class 12 Science",
    timing: "07:00 AM - 10:00 AM",
    daysLabel: "Mon-Sat",
    status: "Running"
  };
  const eveningBatch = {
    id: "B2",
    name: "Evening Target",
    course: "Class 12 Science",
    timing: "04:00 PM - 06:30 PM",
    daysLabel: "Mon-Sat",
    status: "Running"
  };
  const archivedBatch = {
    id: "B3",
    name: "Old Batch",
    course: "Class 12 Science",
    timing: "07:00 AM - 10:00 AM",
    daysLabel: "Daily",
    status: "Archived"
  };

  // Monday 8:15 AM local
  const mon815 = new Date(2026, 3, 20, 8, 15, 0);
  assert.equal(H.isBatchCurrentlyLive(morningBatch, mon815), true);
  assert.equal(H.isBatchCurrentlyLive(eveningBatch, mon815), false);
  assert.equal(H.isBatchCurrentlyLive(archivedBatch, mon815), false);

  // Sunday 8:15 AM local (Mon-Sat shouldn't be live)
  const sun815 = new Date(2026, 3, 19, 8, 15, 0);
  assert.equal(H.isBatchCurrentlyLive(morningBatch, sun815), false);
});

test("pickLiveBatch auto-selects currently live batch and honors explicit URL course/batch", () => {
  const courses = [
    { name: "Class 12 Science", fee: 12000, status: "Active", subjects: "Physics, Chemistry, Mathematics" },
    { name: "SSC Foundation", fee: 8000, status: "Active", subjects: "Mathematics, Reasoning, English" }
  ];
  const batches = [
    { id: "B1", name: "Morning Science", course: "Class 12 Science", timing: "07:00 AM - 09:30 AM", daysLabel: "Mon-Sat", status: "Running" },
    { id: "B2", name: "Afternoon SSC", course: "SSC Foundation", timing: "01:00 PM - 03:30 PM", daysLabel: "Mon-Sat", status: "Running" },
    { id: "B3", name: "Evening Science", course: "Class 12 Science", timing: "04:00 PM - 06:30 PM", daysLabel: "Mon-Sat", status: "Running" }
  ];

  // At 1:30 PM on Monday -> Afternoon SSC is live right now!
  const mon1330 = new Date(2026, 3, 20, 13, 30, 0);
  const resAuto = H.pickLiveBatch({ batches, courses, now: mon1330 });
  assert.equal(resAuto.selectedCourse, "SSC Foundation");
  assert.equal(resAuto.selectedBatch, "Afternoon SSC");
  assert.equal(resAuto.isLiveNow, true);
  assert.equal(resAuto.reason, "live-now");

  // If URL specifies Class 12 Science at 10:30 AM -> closest upcoming today is Evening Science
  const mon1030 = new Date(2026, 3, 20, 10, 30, 0);
  const resCourse = H.pickLiveBatch({ batches, courses, urlCourse: "Class 12 Science", now: mon1030 });
  assert.equal(resCourse.selectedCourse, "Class 12 Science");
  assert.equal(resCourse.selectedBatch, "Evening Science");
  assert.equal(resCourse.reason, "upcoming-today");

  // Explicit URL batch always wins
  const resExplicit = H.pickLiveBatch({ batches, courses, urlBatch: "Morning Science", now: mon1330 });
  assert.equal(resExplicit.selectedCourse, "Class 12 Science");
  assert.equal(resExplicit.selectedBatch, "Morning Science");
  assert.equal(resExplicit.reason, "url-batch");
});

test("buildPreFilledStudentForPdf prepares complete student object including photoUrl for A4 PDF", () => {
  const payload = {
    refNo: "ADM-2026-123456",
    name: "Riya Verma",
    mobile: "9876501234",
    parentMobile: "9876509999",
    email: "riya@example.com",
    father: "Suresh Verma",
    mother: "Sunita Verma",
    gender: "Female",
    dob: "2008-05-14",
    course: "Class 12 Science",
    preferredBatch: "Morning Science",
    selectedSubjects: ["Physics", "Chemistry", "Biology"],
    address: "Boring Road, Patna",
    photoUrl: "https://example.com/photo.jpg",
    finalFee: 10000,
    date: "2026-04-20"
  };

  const studentRec = H.buildPreFilledStudentForPdf(
    payload,
    { name: "Class 12 Science", fee: 12000, subjects: "Physics, Chemistry, Mathematics, Biology" },
    { name: "Morning Science", timing: "07:00 AM - 09:30 AM", branch: "Main Campus" }
  );

  const formData = AdmPdf.buildFormData({
    student: studentRec,
    tenantMeta: { name: "Apex Academy", city: "Patna", mobile: "9876543210" },
    courses: [{ name: "Class 12 Science", fee: 12000, subjects: "Physics, Chemistry, Mathematics, Biology" }],
    batches: [{ name: "Morning Science", timing: "07:00 AM - 09:30 AM" }],
    mode: "filled"
  });

  assert.equal(formData.isBlank, false);
  assert.equal(formData.formNo, "ADM-2026-123456");
  assert.equal(formData.name, "Riya Verma");
  assert.equal(formData.photoUrl, "https://example.com/photo.jpg");
  assert.deepEqual(formData.selectedSubjects, ["Physics", "Chemistry", "Biology"]);

  const { bodyHtml } = AdmPdf.buildAdmissionFormHtml(formData);
  assert.match(bodyHtml, /Riya Verma/);
  assert.match(bodyHtml, /ADM-2026-123456/);
  assert.match(bodyHtml, /https:\/\/example\.com\/photo\.jpg/);
  assert.match(bodyHtml, /data-subject-cell="Biology"\s+data-checked="1"/);
});

test("generateCourseRollNo starts fresh from serial 1 for every new course", () => {
  const students = {
    s1: { id: "s1", admNo: "1", course: "Class 12th Arts" },
    s2: { id: "s2", admNo: "2", course: "Class 12th Arts" },
    s3: { id: "s3", admNo: "5", course: "Class 12th Arts" },
    s4: { id: "s4", admNo: "1", course: "SSC CGL" }
  };

  assert.equal(H.generateCourseRollNo(students, "Class 12th Arts"), "6");
  assert.equal(H.generateCourseRollNo(students, "SSC CGL"), "2");
  // Brand new course starts fresh at "1"
  assert.equal(H.generateCourseRollNo(students, "Class 12th Science (BSEB)"), "1");
  // Case-insensitive whitespace-trimmed course matching
  assert.equal(H.generateCourseRollNo(students, "  class 12th arts "), "6");
});

test("findDuplicateRollInCourse allows same serial roll across different courses but catches same-course duplicates", () => {
  const students = [
    { id: "s1", name: "Aarav", admNo: "1", course: "Class 12th Arts" },
    { id: "s2", name: "Priya", admNo: "1", course: "Class 12th Science" }
  ];

  assert.equal(H.findDuplicateRollInCourse(students, "1", "SSC CGL")?.name || null, null);
  assert.equal(H.findDuplicateRollInCourse(students, "1", "Class 12th Arts")?.name, "Aarav");
  assert.equal(H.findDuplicateRollInCourse(students, "1", "Class 12th Arts", "s1"), null);
});

test("buildCourseSerialRenumberUpdates resets roll numbers 1..N independently inside each course", () => {
  const students = [
    { id: "a1", admNo: "10", course: "Arts", admDate: "2026-01-01" },
    { id: "b1", admNo: "11", course: "Science", admDate: "2026-01-02" },
    { id: "a2", admNo: "12", course: "Arts", admDate: "2026-01-05" },
    { id: "b2", admNo: "15", course: "Science", admDate: "2026-01-06" }
  ];

  const res = H.buildCourseSerialRenumberUpdates(students);
  assert.equal(res.totalCount, 4);
  assert.deepEqual(res.updates, {
    "a1/admNo": "1",
    "a2/admNo": "2",
    "b1/admNo": "1",
    "b2/admNo": "2"
  });
  assert.deepEqual(res.courseCounts, { Arts: 2, Science: 2 });
});

