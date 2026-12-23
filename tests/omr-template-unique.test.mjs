import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

function loadOmrEngine() {
  const code = fs.readFileSync(path.resolve("modules/omr-template-engine.js"), "utf8");
  const sandbox = { window: {}, console };
  vm.runInNewContext(code, sandbox, { filename: "omr-template-engine.js" });
  return sandbox.window.YouNexOmrEngine;
}

test("normalizeTemplateId, getQrTemplateTag, getTemplateIdFromQrTag and isModernTemplate handle all 9 templates", () => {
  const engine = loadOmrEngine();
  const cases = [
    ["bseb_matric", "bseb_matric", "BM", true],
    ["bseb_10th", "bseb_matric", "BM", true],
    ["matric", "bseb_matric", "BM", true],
    ["BM", "bseb_matric", "BM", true],
    ["board_press", "board_press", "BP", true],
    ["press", "board_press", "BP", true],
    ["bw_board", "board_press", "BP", true],
    ["BP", "board_press", "BP", true],
    ["bseb_official", "bseb_official", "BO", true],
    ["bseb_replica", "bseb_official", "BO", true],
    ["bihar_board", "bseb_official", "BO", true],
    ["BO", "bseb_official", "BO", true],
    ["nta_clean", "nta_clean", "NT", true],
    ["nta", "nta_clean", "NT", true],
    ["neet", "nta_clean", "NT", true],
    ["jee", "nta_clean", "NT", true],
    ["NT", "nta_clean", "NT", true],
    ["upsc_minimal", "upsc_minimal", "UP", true],
    ["upsc", "upsc_minimal", "UP", true],
    ["bpsc", "upsc_minimal", "UP", true],
    ["split_band", "upsc_minimal", "UP", true],
    ["UP", "upsc_minimal", "UP", true],
    ["ssc_dual", "ssc_dual", "SC", true],
    ["ssc", "ssc_dual", "SC", true],
    ["railway", "ssc_dual", "SC", true],
    ["ledger", "ssc_dual", "SC", true],
    ["SC", "ssc_dual", "SC", true],
    ["apex_grid", "apex_grid", "A3", true],
    ["apex", "apex_grid", "A3", true],
    ["modern_matrix", "apex_grid", "A3", true],
    ["unique", "apex_grid", "A3", true],
    ["A3", "apex_grid", "A3", true],
    ["bseb_pro", "bseb_pro", "B2", true],
    ["", "bseb_pro", "B2", true],
    ["legacy", "legacy", "", false],
    ["RollBubble", "legacy", "", false]
  ];

  for (const [raw, expectedId, expectedTag, expectedModern] of cases) {
    assert.equal(engine.normalizeTemplateId(raw), expectedId, `normalizeTemplateId(${raw})`);
    assert.equal(engine.getQrTemplateTag(raw), expectedTag, `getQrTemplateTag(${raw})`);
    assert.equal(engine.isModernTemplate(raw), expectedModern, `isModernTemplate(${raw})`);
  }

  // Round-trip QR tag → template ID
  for (const tpl of ["bseb_matric", "board_press", "bseb_official", "nta_clean", "upsc_minimal", "ssc_dual", "apex_grid", "bseb_pro", "legacy"]) {
    const tag = engine.getQrTemplateTag(tpl);
    assert.equal(engine.getTemplateIdFromQrTag(tag), tpl, `QR tag round-trip for ${tpl}`);
  }
  assert.equal(engine.TEMPLATES.length, 9);
});

test("bseb_matric exact replica template has exact corners, vertical Set A-J bar, crisp QR crop, and zero overlaps", () => {
  const engine = loadOmrEngine();
  const bseb100 = engine.getLayoutSpec("bseb_pro", 100);
  for (const qCount of [20, 50, 80, 100]) {
    const spec = engine.getLayoutSpec("bseb_matric", qCount);
    assert.equal(spec.templateId, "bseb_matric");
    assert.equal(JSON.stringify(spec.corners), JSON.stringify(bseb100.corners));
    assert.equal(spec.setBubbles.length, 10);
    assert.equal(spec.questions.length, qCount);
    const { qrBox, qrCropPrimary, qrCropWide } = spec;
    assert.ok(qrBox.x >= qrCropPrimary.x && qrBox.x + qrBox.size <= qrCropPrimary.x + qrCropPrimary.w);
    assert.ok(qrCropPrimary.x >= qrCropWide.x && qrCropPrimary.x + qrCropPrimary.w <= qrCropWide.x + qrCropWide.w);
    for (let i = 0; i < spec.setBubbles.length; i++) {
      for (let j = i + 1; j < spec.setBubbles.length; j++) {
        const a = spec.setBubbles[i], b = spec.setBubbles[j];
        assert.ok(Math.hypot(a.cx - b.cx, a.cy - b.cy) > a.r + b.r + 10);
      }
    }
    const allOpts = spec.questions.flatMap(q => q.options);
    for (let i = 0; i < allOpts.length; i++) {
      const a = allOpts[i];
      assert.ok(a.cx + a.r < spec.grid.right && a.cx - a.r > spec.grid.left);
      for (let j = i + 1; j < allOpts.length; j++) {
        const b = allOpts[j];
        if (Math.abs(a.cy - b.cy) > 25 || Math.abs(a.cx - b.cx) > 30) continue;
        assert.ok(Math.hypot(a.cx - b.cx, a.cy - b.cy) > a.r + b.r + 2.0, `Overlap Q opt ${qCount}`);
      }
    }
  }
});

test("board_press pure B&W template has exact corners, left vertical Set A-J bar, crisp QR crop, and zero overlaps", () => {
  const engine = loadOmrEngine();
  const bseb100 = engine.getLayoutSpec("bseb_pro", 100);
  for (const qCount of [20, 50, 80, 100]) {
    const spec = engine.getLayoutSpec("board_press", qCount);
    assert.equal(spec.templateId, "board_press");
    assert.equal(JSON.stringify(spec.corners), JSON.stringify(bseb100.corners));
    assert.equal(spec.setBubbles.length, 10);
    assert.equal(spec.questions.length, qCount);
    const { qrBox, qrCropPrimary, qrCropWide } = spec;
    assert.ok(qrBox.x >= qrCropPrimary.x && qrBox.x + qrBox.size <= qrCropPrimary.x + qrCropPrimary.w);
    assert.ok(qrCropPrimary.x >= qrCropWide.x && qrCropPrimary.x + qrCropPrimary.w <= qrCropWide.x + qrCropWide.w);
    for (let i = 0; i < spec.setBubbles.length; i++) {
      for (let j = i + 1; j < spec.setBubbles.length; j++) {
        const a = spec.setBubbles[i], b = spec.setBubbles[j];
        assert.ok(Math.hypot(a.cx - b.cx, a.cy - b.cy) > a.r + b.r + 12);
      }
    }
    const allOpts = spec.questions.flatMap(q => q.options);
    for (let i = 0; i < allOpts.length; i++) {
      const a = allOpts[i];
      assert.ok(a.cx + a.r < spec.grid.right && a.cx - a.r > spec.grid.left);
      for (let j = i + 1; j < allOpts.length; j++) {
        const b = allOpts[j];
        if (Math.abs(a.cy - b.cy) > 30 || Math.abs(a.cx - b.cx) > 35) continue;
        assert.ok(Math.hypot(a.cx - b.cx, a.cy - b.cy) > a.r + b.r + 2.5, `Overlap Q opt ${qCount}`);
      }
    }
  }
});

test("all 4 OMR ink themes expose valid hex tokens", () => {
  const engine = loadOmrEngine();
  const hexRe = /^#[0-9a-f]{6}$/i;
  for (const id of ["bseb_pink", "bw_laser", "royal_indigo", "emerald_drop"]) {
    const t = engine.getTheme(id);
    assert.equal(t.id, id);
    assert.match(t.primary, hexRe);
    assert.match(t.border, hexRe);
    assert.match(t.headerFill, hexRe);
    assert.match(t.bubbleStroke, hexRe);
    assert.match(t.opticalBlack, hexRe);
  }
});

test("all 5 modern full-width templates have exact corners, zero overlaps, and safe bounds for 20/50/70/80/100 Qs", () => {
  const engine = loadOmrEngine();
  const bseb100 = engine.getLayoutSpec("bseb_pro", 100);
  const modernTemplates = ["bseb_official", "nta_clean", "upsc_minimal", "ssc_dual", "apex_grid"];

  for (const tplId of modernTemplates) {
    for (const qCount of [20, 50, 70, 80, 100]) {
      const spec = engine.getLayoutSpec(tplId, qCount);
      assert.equal(spec.templateId, tplId);
      assert.equal(spec.width, 1000);
      assert.equal(spec.height, 1414);
      assert.equal(JSON.stringify(spec.corners), JSON.stringify(bseb100.corners), `${tplId} ${qCount} corners mismatch`);

      // Full-width grid wider than bseb_pro
      assert.ok(spec.grid.width >= 812, `${tplId} width too narrow: ${spec.grid.width}`);
      assert.ok(spec.grid.width > bseb100.grid.width, `${tplId} must exceed bseb_pro grid width`);
      assert.equal(spec.grid.dividers.length, spec.grid.cols + 1);
      assert.equal(spec.grid.dividers[0], spec.grid.left);
      assert.equal(spec.grid.dividers[spec.grid.dividers.length - 1], spec.grid.right);

      // QR box fits cleanly inside primary & wide crop bounds
      const { qrBox, qrCropPrimary, qrCropWide } = spec;
      assert.ok(qrBox.x >= qrCropPrimary.x && qrBox.x + qrBox.size <= qrCropPrimary.x + qrCropPrimary.w, `${tplId} QR X overflow primary`);
      assert.ok(qrBox.y >= qrCropPrimary.y && qrBox.y + qrBox.size <= qrCropPrimary.y + qrCropPrimary.h, `${tplId} QR Y overflow primary`);
      assert.ok(qrCropPrimary.x >= qrCropWide.x && qrCropPrimary.x + qrCropPrimary.w <= qrCropWide.x + qrCropWide.w, `${tplId} primary X overflow wide`);
      assert.ok(qrCropPrimary.y >= qrCropWide.y && qrCropPrimary.y + qrCropPrimary.h <= qrCropWide.y + qrCropWide.h, `${tplId} primary Y overflow wide`);

      // Set A–J bubbles: all 10 present, inside sheet, and zero pairwise overlap (supports 1-row & 2-row Set blocks)
      assert.equal(spec.setBubbles.length, 10);
      const setLetters = Array.from(spec.setBubbles, s => s.letter);
      assert.equal(JSON.stringify(setLetters), JSON.stringify(["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"]));
      for (let i = 0; i < spec.setBubbles.length; i++) {
        const sb = spec.setBubbles[i];
        assert.ok(sb.cx - sb.r > 80 && sb.cx + sb.r < 920, `${tplId} Set ${sb.letter} X out of bounds`);
        assert.ok(sb.cy - sb.r > 120 && sb.cy + sb.r < spec.grid.bodyTop, `${tplId} Set ${sb.letter} Y out of bounds`);
        for (let j = i + 1; j < spec.setBubbles.length; j++) {
          const other = spec.setBubbles[j];
          const dist = Math.hypot(sb.cx - other.cx, sb.cy - other.cy);
          assert.ok(dist > sb.r + other.r + 12, `${tplId} Set ${sb.letter}-${other.letter} spacing too tight (${dist.toFixed(1)})`);
        }
      }

      // Question grid: exact count, safe bounds, zero overlap
      assert.equal(spec.questions.length, qCount);
      const allCircles = [];
      for (const q of spec.questions) {
        assert.equal(q.options.length, 4);
        const colRight = q.colStartX + spec.grid.colWidth;
        for (const opt of q.options) {
          assert.ok(opt.cx - opt.r > q.colStartX, `${tplId} ${qCount} Q${q.qNum} ${opt.letter} clips left col edge`);
          assert.ok(opt.cx + opt.r < colRight - 4, `${tplId} ${qCount} Q${q.qNum} ${opt.letter} clips right col edge`);
          assert.ok(opt.cy - opt.r >= spec.grid.bodyTop, `${tplId} ${qCount} Q${q.qNum} clips top edge`);
          assert.ok(opt.cy + opt.r <= spec.grid.bodyBottom, `${tplId} ${qCount} Q${q.qNum} clips bottom edge`);
          allCircles.push({ qNum: q.qNum, lt: opt.letter, cx: opt.cx, cy: opt.cy, r: opt.r });
        }
      }

      for (let i = 0; i < allCircles.length; i++) {
        for (let j = i + 1; j < allCircles.length; j++) {
          const a = allCircles[i];
          const b = allCircles[j];
          const dist = Math.hypot(a.cx - b.cx, a.cy - b.cy);
          assert.ok(dist > a.r + b.r + 3.5, `${tplId} ${qCount} overlap: Q${a.qNum}${a.lt} vs Q${b.qNum}${b.lt} (dist=${dist.toFixed(1)})`);
        }
      }
    }
  }

  // Unique architectural invariants
  const upsc100 = engine.getLayoutSpec("upsc_minimal", 100);
  assert.equal(upsc100.grid.isSplit, true);
  const band0 = upsc100.questions.filter(q => q.band === 0);
  const band1 = upsc100.questions.filter(q => q.band === 1);
  assert.equal(band0.length, 50);
  assert.equal(band1.length, 50);
  assert.equal(band0[49].qNum, 50);
  assert.equal(band1[0].qNum, 51);
  assert.ok(band1[0].cy - band0[49].cy > 60 || upsc100.grid.band2Top > Math.max(...band0.map(q => q.cy + q.r)) + 40);

  const ssc100 = engine.getLayoutSpec("ssc_dual", 100);
  assert.equal(ssc100.grid.cols, 4);
  assert.equal(ssc100.grid.rowsPerCol, 25);

  const apex100 = engine.getLayoutSpec("apex_grid", 100);
  assert.ok(apex100.grid.bubbleR > bseb100.grid.bubbleR);
  assert.ok(apex100.grid.optSpacing > bseb100.grid.optSpacing);
});

test("bseb_pro and legacy specs remain intact and backward-compatible", () => {
  const engine = loadOmrEngine();
  const bseb = engine.getLayoutSpec("bseb_pro", 100);
  assert.equal(bseb.templateId, "bseb_pro");
  assert.equal(bseb.questions.length, 100);
  assert.equal(bseb.setBubbles.length, 10);
  assert.equal(bseb.setBubbles[0].cx, 198);

  const legacy = engine.getLayoutSpec("legacy", 100);
  assert.equal(legacy.templateId, "legacy");
  assert.equal(legacy.questions.length, 100);
  assert.equal(legacy.setBubbles.length, 10);
  assert.equal(legacy.setBubbles[0].cx, 215);
});

test("bseb_matric 24-bit Litho Security Matrix is deterministic, unique per student/set/exam, and detects tampering", () => {
  const engine = loadOmrEngine();
  const spec = engine.getLayoutSpec("bseb_matric", 100);
  assert.ok(spec.lithoMatrix, "bseb_matric must expose lithoMatrix");
  assert.equal(spec.lithoMatrix.rows, 3);
  assert.equal(spec.lithoMatrix.cols, 8);
  assert.equal(spec.lithoMatrix.cells.length, 24);
  const { box } = spec.lithoMatrix;
  for (const cell of spec.lithoMatrix.cells) {
    assert.ok(cell.cx - cell.sq / 2 > box.x && cell.cx + cell.sq / 2 < box.x + box.w);
    assert.ok(cell.cy - cell.sq / 2 > box.y + 36 && cell.cy + cell.sq / 2 < box.y + box.h);
  }

  const m1 = { stuId: "S1", serialCode: "M-001", setCode: "A", examId: "EX-1" };
  const m2 = { stuId: "S2", serialCode: "M-002", setCode: "A", examId: "EX-1" };
  const m1SetB = { stuId: "S1", serialCode: "M-001", setCode: "B", examId: "EX-1" };
  const m1FromQr = { qrPayload: "Q|S1|M-001|A|EX-1|BM" };

  const c1 = engine.computeBsebLithoCode(m1);
  const c1Qr = engine.computeBsebLithoCode(m1FromQr);
  const c2 = engine.computeBsebLithoCode(m2);
  const c1B = engine.computeBsebLithoCode(m1SetB);
  const cBlank = engine.computeBsebLithoCode({ isBlank: true });

  assert.equal(c1.bits.length, 24);
  assert.equal(c1.hex.length, 6);
  assert.equal(c1.hex, c1Qr.hex, "QR payload seed and explicit fields must match bit-for-bit");
  assert.notEqual(c1.hex, c2.hex, "Different students must receive different Litho codes");
  assert.notEqual(c1.hex, c1B.hex, "Different Set codes must receive different Litho codes");
  assert.notEqual(c1.hex, cBlank.hex, "Blank sheet must differ from registered student sheet");

  // Clean scan verification
  const okRes = engine.verifyBsebLithoBits(c1.bits, m1FromQr);
  assert.equal(okRes.status, "VERIFIED");
  assert.equal(okRes.valid, true);
  assert.equal(okRes.tampered, false);
  assert.equal(okRes.matchedBits, 24);
  assert.equal(okRes.checksumOk, true);

  // Student scribbles / marks 2 empty circles inside "Please do not write in this box"
  const tamperedBits = [...c1.bits];
  let flipped = 0;
  for (let i = 0; i < tamperedBits.length && flipped < 2; i++) {
    if (tamperedBits[i] === 0) { tamperedBits[i] = 1; flipped++; }
  }
  const tampRes = engine.verifyBsebLithoBits(tamperedBits, m1FromQr);
  assert.equal(tampRes.status, "TAMPERED");
  assert.equal(tampRes.valid, false);
  assert.equal(tampRes.tampered, true);
  assert.equal(tampRes.extraMarks, 2);

  // Wrong student/sheet QR swap detection
  const swapRes = engine.verifyBsebLithoBits(c2.bits, m1FromQr);
  assert.equal(swapRes.valid, false);
  assert.ok(swapRes.status === "MISMATCH" || swapRes.status === "TAMPERED");
});
