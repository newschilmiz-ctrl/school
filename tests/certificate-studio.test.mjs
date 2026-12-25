import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const cert = require("../modules/certificate-studio-utils.js");

test("Certificate Studio exposes 6 templates and 5 presets with valid IDs", () => {
  assert.equal(cert.TEMPLATES.length, 6);
  assert.equal(cert.PRESETS.length, 5);
  assert.equal(cert.getTemplateById("emerald_merit").id, "emerald_merit");
  assert.equal(cert.getTemplateById("unknown").id, "royal_gold");
  assert.equal(cert.getPresetById("hindi_samman").templateId, "saffron_hindi");
});

test("formatSerial and interpolateCertText replace placeholders deterministically", () => {
  assert.equal(cert.formatSerial("YN-CERT-2026-", 7), "YN-CERT-2026-0007");
  const out = cert.interpolateCertText("Rank #{rank} for {name} ({score}/{maxMarks}, {pct}%)", {
    name: "Aarav",
    rank: 1,
    score: 48,
    maxMarks: 50,
    pct: 96
  });
  assert.equal(out, "Rank #1 for Aarav (48/50, 96%)");
});

test("extractExamToppers ranks examAttempts by score descending and supports fallback results", () => {
  const exam = { id: "EX1", name: "Physics Mock", batch: "12th Sci", totalMarks: 50 };
  const students = {
    S1: { id: "S1", name: "Ravi", admNo: "101", batch: "12th Sci" },
    S2: { id: "S2", name: "Priya", admNo: "102", batch: "12th Sci" },
    S3: { id: "S3", name: "Aman", admNo: "103", batch: "12th Sci" }
  };
  const attempts = {
    EX1: {
      S1: { score: 38, omrMaxMarks: 50 },
      S2: { score: 47, omrMaxMarks: 50 },
      S3: { score: 42, omrMaxMarks: 50 }
    }
  };
  const top2 = cert.extractExamToppers(exam, students, attempts, 2);
  assert.equal(top2.length, 2);
  assert.equal(top2[0].name, "Priya");
  assert.equal(top2[0].rank, 1);
  assert.equal(top2[0].pct, 94);
  assert.equal(top2[1].name, "Aman");
  assert.equal(top2[1].rank, 2);

  // Fallback to exam.results when examAttempts empty
  const examRes = { id: "EX2", name: "Math Test", totalMarks: 20, results: { S1: { marks: 19 } } };
  const fallback = cert.extractExamToppers(examRes, students, {}, 3);
  assert.equal(fallback.length, 1);
  assert.equal(fallback[0].score, 19);
  assert.equal(fallback[0].pct, 95);
});

test("buildCertificateDocumentHtml outputs full-bleed landscape A4 HTML with QR payload and escapes XSS", () => {
  const html = cert.buildCertificateDocumentHtml(
    {
      templateId: "royal_gold",
      orientation: "landscape",
      heading: "CERTIFICATE OF EXCELLENCE",
      awardTitle: "Rank #{rank} — {exam}",
      bodyText: "Awarded to {name}",
      serialPrefix: "APEX-",
      startSerialNum: 10,
      showSeal: true,
      showQr: true,
      showSerial: true
    },
    [{ name: "<script>alert(1)</script>", admNo: "205", rank: 1, examName: "Board Mock" }],
    { name: "Apex Academy", city: "Patna" }
  );
  assert.ok(html.includes("size: A4 landscape"));
  assert.ok(html.includes('data-bsb-layout="landscape"'));
  assert.ok(html.includes("APEX-0010"));
  assert.ok(html.includes("data-cert-qr="));
  assert.ok(!html.includes("<script>alert(1)</script>"));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
});

test("buildCertQrPayload keeps Hindi/Unicode certificate payloads compact within QR capacity", () => {
  const payload = cert.buildCertQrPayload(
    "YN-CERT-2026-0001",
    { name: "आरव कुमार", admNo: "101" },
    { awardTitle: "उत्कृष्ट प्रदर्शन पुरस्कार", heading: "सम्मान एवं प्रशस्ति पत्र", issueDate: "2026-12-25" },
    { name: "Apex Career Academy" }
  );
  const bytes = Buffer.byteLength(payload, "utf8");
  assert.ok(bytes > 0 && bytes <= 105, `Expected <= 105 bytes, got ${bytes}`);
  assert.ok(payload.includes("YN-CERT-2026-0001"));
  assert.ok(payload.includes("101"));
});
