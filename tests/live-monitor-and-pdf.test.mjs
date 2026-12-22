import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const utils = require('../modules/live-monitor-utils.js');

test('computeOptimalPdfScale picks Ultra-HD 4.0x for small batches and safe scales for large packs', () => {
  assert.equal(utils.computeOptimalPdfScale(1, 'omr'), 4.0);
  assert.equal(utils.computeOptimalPdfScale(8, 'omr'), 4.0);
  assert.equal(utils.computeOptimalPdfScale(16, 'omr'), 3.5);
  assert.equal(utils.computeOptimalPdfScale(40, 'omr'), 3.0);

  assert.equal(utils.computeOptimalPdfScale(1, 'paper'), 3.125);
  assert.equal(utils.computeOptimalPdfScale(12, 'paper'), 3.125);
  assert.equal(utils.computeOptimalPdfScale(20, 'paper'), 2.75);
  assert.equal(utils.computeOptimalPdfScale(30, 'paper'), 2.4);
});

test('computePreviewFitScale scales 3-part landscape sheet without horizontal overflow', () => {
  assert.equal(utils.computePreviewFitScale(1400, 1122, 1.0), 1.0);
  const mobileZoom = utils.computePreviewFitScale(340, 1122, 1.0);
  assert.ok(mobileZoom > 0.25 && mobileZoom < 0.35);
  assert.equal(utils.computePreviewFitScale(50, 1122, 1.0), 0.22);
});

test('fitBoxInPage preserves aspect ratio inside A4 with margins', () => {
  const omrBox = utils.fitBoxInPage(4000, 5656, 210, 297, 0);
  assert.ok(omrBox.w <= 210.01 && omrBox.h <= 297.01);
  assert.ok(omrBox.x >= 0 && omrBox.y >= 0);

  const bookletBox = utils.fitBoxInPage(2100, 2970, 210, 297, 7);
  assert.ok(bookletBox.w <= 196.01 && bookletBox.h <= 283.01);
  assert.ok(Math.abs(bookletBox.x - (210 - bookletBox.w) / 2) < 0.01);
  assert.ok(Math.abs(bookletBox.y - (297 - bookletBox.h) / 2) < 0.01);
});

test('cleanPathKey and sanitizeLiveChannelId strip unsafe Firebase path characters', () => {
  assert.equal(utils.cleanPathKey('TEN/abc.123#xyz'), 'TEN_abc_123_xyz');
  assert.equal(utils.cleanPathKey('', 'FB'), 'FB');
  assert.equal(utils.sanitizeLiveChannelId('TEN:01', 'EXM/2027'), 'younex_omr_live_TEN_01_EXM_2027');
});

test('clampMarks enforces [0, maxMarks] bounds and handles blanks safely', () => {
  assert.equal(utils.clampMarks('', 100), '');
  assert.equal(utils.clampMarks(null, 100), '');
  assert.equal(utils.clampMarks(-5, 100), 0);
  assert.equal(utils.clampMarks(112, 100), 100);
  assert.equal(utils.clampMarks('43.678', 50), 43.68);
});

test('normalizeLiveMarkEntry and mergeLiveMarkEntries deduplicate by student+kind and keep newer updates', () => {
  const e1 = {
    kind: 'omr',
    stuId: 'STU-101',
    stuName: 'Aarav Kumar',
    rollNo: '101',
    set: 'B',
    correct: 82,
    wrong: 10,
    score: 82,
    maxMarks: 100,
    answers: { 1: 'A', 2: 'C' },
    updatedAt: 1000
  };
  let list = utils.mergeLiveMarkEntries([], e1);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'omr_STU-101');
  assert.equal(list[0].saved, false);

  // Stale update ignored
  const stale = { ...e1, score: 50, updatedAt: 900 };
  list = utils.mergeLiveMarkEntries(list, stale);
  assert.equal(list[0].score, 82);

  // Newer update merges and preserves answers if omitted
  const savedUpdate = { kind: 'omr', stuId: 'STU-101', stuName: 'Aarav Kumar', score: 85, maxMarks: 100, saved: true, updatedAt: 2000 };
  list = utils.mergeLiveMarkEntries(list, savedUpdate);
  assert.equal(list.length, 1);
  assert.equal(list[0].score, 85);
  assert.equal(list[0].saved, true);
  assert.deepEqual(list[0].answers, { 1: 'A', 2: 'C' });

  // Different kind (booklet) creates separate entry for same student
  list = utils.mergeLiveMarkEntries(list, { kind: 'booklet', stuId: 'STU-101', stuName: 'Aarav Kumar', score: 42, maxMarks: 50, updatedAt: 3000 });
  assert.equal(list.length, 2);
});

test('computeLiveMonitorStats summarizes verified, saved, rejected, and average score pct', () => {
  const stats = utils.computeLiveMonitorStats([
    { score: 80, maxMarks: 100, saved: true, rejected: false },
    { score: 30, maxMarks: 50, saved: false, rejected: false },
    { score: 0, maxMarks: 100, saved: false, rejected: true }
  ]);
  assert.equal(stats.total, 3);
  assert.equal(stats.verified, 2);
  assert.equal(stats.saved, 1);
  assert.equal(stats.pendingSave, 1);
  assert.equal(stats.rejected, 1);
  assert.equal(stats.avgPct, 70);
});

test('buildMarksEntryCsv escapes formula payloads and renders both OMR and Booklet rows', () => {
  const csv = utils.buildMarksEntryCsv([
    { kind: 'omr', stuName: '=SUM(A1)', rollNo: '101', serial: 'M-001', set: 'A', correct: 45, wrong: 5, score: 45, maxMarks: 50, saved: true, sourceDevice: 'Mobile', timeLabel: '10:00:00' }
  ]);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[1].includes('"\'=SUM(A1)"'));
  assert.ok(lines[1].includes('"OMR"'));
  assert.ok(lines[1].includes('"Saved"'));
});

test('isMarksPrivacyEnabled, formatMaskedScore, and buildMarksEntryCsv hideMarks mask student marks cleanly', () => {
  assert.equal(utils.isMarksPrivacyEnabled(null), false);
  assert.equal(utils.isMarksPrivacyEnabled({}), false);
  assert.equal(utils.isMarksPrivacyEnabled({ hideScanMarks: false }), false);
  assert.equal(utils.isMarksPrivacyEnabled({ hideScanMarks: true }), true);
  assert.equal(utils.isMarksPrivacyEnabled({ hideScanMarks: 'true' }), true);

  assert.equal(utils.formatMaskedScore(42, 50, false), '42 / 50');
  assert.equal(utils.formatMaskedScore(42, 50, true), '•••');

  const maskedCsv = utils.buildMarksEntryCsv([
    { kind: 'omr', stuName: 'Ananya', rollNo: '205', serial: 'M-205', set: 'B', correct: 44, wrong: 6, score: 44, maxMarks: 50, saved: true, sourceDevice: 'Mobile', timeLabel: '10:05:00' }
  ], { hideMarks: true });
  const row = maskedCsv.split('\n')[1];
  assert.ok(row.includes('"Hidden"'));
  assert.ok(!row.includes('"44"'));
  assert.ok(!row.includes('"6"'));
});

test('isFreshSignalingPacket accepts fresh timestamps and rejects stale or invalid packets', () => {
  assert.equal(utils.isFreshSignalingPacket({ updatedAt: 95000 }, 100000, 10000), true);
  assert.equal(utils.isFreshSignalingPacket({ updatedAt: 85000 }, 100000, 10000), false);
  assert.equal(utils.isFreshSignalingPacket(null, 100000, 10000), false);
  assert.equal(utils.isFreshSignalingPacket({}, 100000, 10000), false);
});

test('stripEphemeralTenantKeys and computeTenantDataSignature ignore omrLiveSessions signaling churn', () => {
  const baseTenant = {
    students: { STU1: { name: 'Rishabh', status: 'Active' } },
    fullExams: { EX1: { title: 'Physics Test' } },
    omrLiveSessions: { EX1: { broadcaster: { updatedAt: 1000, previewFrame: 'data:image/jpeg;base64,AAA' } } }
  };
  const updatedSignalingOnly = {
    ...baseTenant,
    omrLiveSessions: { EX1: { broadcaster: { updatedAt: 2200, previewFrame: 'data:image/jpeg;base64,BBB' }, viewers: { V1: { offer: { sdp: 'x' } } } } }
  };
  const stripped = utils.stripEphemeralTenantKeys(updatedSignalingOnly);
  assert.equal(stripped.omrLiveSessions, undefined);
  assert.equal(
    utils.computeTenantDataSignature(baseTenant),
    utils.computeTenantDataSignature(updatedSignalingOnly)
  );

  const realExamUpdate = {
    ...updatedSignalingOnly,
    fullExams: { EX1: { title: 'Physics Test', resultPublished: true } }
  };
  assert.notEqual(
    utils.computeTenantDataSignature(baseTenant),
    utils.computeTenantDataSignature(realExamUpdate)
  );
});
