import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const U = require("../modules/print-viewer-utils.js");

test("detectDocumentMeta identifies portrait, landscape, rotated booklet, and full-bleed OMR sheets", () => {
  const omr = U.detectDocumentMeta(`<div class="omr-a4-page">OMR</div>`);
  assert.equal(omr.orientation, "portrait");
  assert.equal(omr.isFullBleed, true);
  assert.equal(omr.defaultMarginMm, 0);

  const eco2 = U.detectDocumentMeta(`<div class="yn-eco2-sheet">Eco 2-Up</div>`);
  assert.equal(eco2.orientation, "landscape");
  assert.equal(eco2.isFullBleed, true);
  assert.equal(eco2.pageMm.w, 297);
  assert.equal(eco2.pageMm.h, 210);

  const rot = U.detectDocumentMeta(`<div class="bsb-port-rot-page" data-bsb-layout="landscape">Rot</div>`);
  assert.equal(rot.orientation, "portrait");
  assert.equal(rot.isPortraitRotated, true);

  const receipt = U.detectDocumentMeta(`<div style="padding:12px;">Fee Receipt</div>`);
  assert.equal(receipt.orientation, "portrait");
  assert.equal(receipt.isFullBleed, false);
  assert.equal(receipt.defaultMarginMm, 9);

  const classicWithSharedCss = U.detectDocumentMeta(`<style>@page { size: A4 portrait; } .yn-eco2-sheet{width:286mm;}</style><div class="yn-qp-sheet">Set A</div>`);
  assert.equal(classicWithSharedCss.orientation, "portrait");
  assert.equal(classicWithSharedCss.isFullBleed, true);
});

test("extractStyleAndBody separates inline style tags from document markup cleanly", () => {
  const raw = `<style>.x{color:red}</style><div class="yn-qp-sheet"><h1>Q1</h1></div><style>.y{font-size:12px}</style>`;
  const out = U.extractStyleAndBody(raw);
  assert.match(out.styleHtml, /\.x\{color:red\}/);
  assert.match(out.styleHtml, /\.y\{font-size:12px\}/);
  assert.equal(out.bodyHtml, `<div class="yn-qp-sheet"><h1>Q1</h1></div>`);
});

test("splitHtmlIntoPages segments nested multi-page A4 sheet divs without breaking inner markup", () => {
  const html = [
    `<div class="a4-page-break"><div>Page 1 <div>Nested A</div></div></div>`,
    `<div class="a4-page-break"><div>Page 2 <div>Nested B</div></div></div>`,
    `<div class="a4-page-break"><div>Page 3</div></div>`
  ].join("\n");
  const pages = U.splitHtmlIntoPages(html);
  assert.equal(pages.length, 3);
  assert.match(pages[0], /Nested A/);
  assert.match(pages[1], /Nested B/);
  assert.match(pages[2], /Page 3/);

  const single = U.splitHtmlIntoPages(`<div><h2>Receipt #101</h2></div>`);
  assert.equal(single.length, 1);
});

test("computeViewerZoom scales cleanly for mobile fit-width, desktop fit-page, and explicit percentages", () => {
  const mobileFit = U.computeViewerZoom(390, 700, "portrait", "fit-width");
  assert.ok(mobileFit > 0.4 && mobileFit < 0.52, `Expected mobile fit-width ~0.46, got ${mobileFit}`);

  const desktopLand = U.computeViewerZoom(1200, 780, "landscape", "fit-page");
  assert.ok(desktopLand > 0.8 && desktopLand < 1.05, `Expected desktop landscape fit-page ~0.92, got ${desktopLand}`);

  assert.equal(U.computeViewerZoom(1000, 800, "portrait", "125"), 1.25);
  assert.equal(U.computeViewerZoom(1000, 800, "portrait", "75"), 0.75);
});

test("clampPage, sanitizeDocTitle, buildPrintPageCss, and appendRecentPrint behave safely", () => {
  assert.equal(U.clampPage(0, 5), 1);
  assert.equal(U.clampPage(99, 5), 5);
  assert.equal(U.clampPage("3", 5), 3);

  assert.equal(U.sanitizeDocTitle(`OMR/Set A: "Class 10"*?`), `OMR Set A Class 10`);

  const css = U.buildPrintPageCss({ orientation: "landscape", marginMm: 0 });
  assert.match(css, /@page\s*\{\s*size:\s*A4 landscape;\s*margin:\s*0mm !important;/);

  const cssMarg = U.buildPrintPageCss({ orientation: "portrait", marginMm: 10 });
  assert.match(cssMarg, /width:\s*190mm !important/);

  const list1 = U.appendRecentPrint([], { title: "Physics Set A", docType: "OMR Sheet", pages: 4, ts: 100 });
  const list2 = U.appendRecentPrint(list1, { title: "Batch 12 ID Cards", docType: "ID Cards", pages: 3, ts: 200 });
  const list3 = U.appendRecentPrint(list2, { title: "Physics Set A", docType: "OMR Sheet", pages: 5, ts: 300 });
  assert.equal(list3.length, 2);
  assert.equal(list3[0].title, "Physics Set A");
  assert.equal(list3[0].pages, 5);
});

test("detectDocTypeLabel recognizes You Nex printable categories", () => {
  assert.equal(U.detectDocTypeLabel("Weekly Test", `<div class="omr-full-a4-sheet"></div>`), "OMR Sheet");
  assert.equal(U.detectDocTypeLabel("ID-Cards-All", `<div class="id-qr-slot"></div>`), "ID Cards");
  assert.equal(U.detectDocTypeLabel("Fee Receipt #24", `<div>Receipt</div>`), "Fee Receipt");
  assert.equal(U.detectDocTypeLabel("Eco 2-Up Paper", `<div class="yn-eco2-sheet"></div>`), "Question Paper");
  assert.equal(U.detectDocTypeLabel("Physics Answer Key Set A", `<div>Keys</div>`), "Answer Key");
});

test("shouldGatePdfDownload routes PDF exports through Print Studio viewer unless bypassed", () => {
  assert.equal(U.shouldGatePdfDownload({}, true), true);
  assert.equal(U.shouldGatePdfDownload({ filename: "OMR.pdf" }, true), true);
  assert.equal(U.shouldGatePdfDownload({ bypassViewer: true }, true), false);
  assert.equal(U.shouldGatePdfDownload({ directDownload: true }, true), false);
  assert.equal(U.shouldGatePdfDownload({}, false), false);
  assert.equal(U.shouldGatePdfDownload(undefined, true), true);
});

test("2-in-1 imposition builds exact copy pairs, sequential pairs, and rotates A4 orientation", () => {
  assert.equal(U.normalizeLayoutMode("2in1_copy"), "2up_copy");
  assert.equal(U.normalizeLayoutMode("2up"), "2up_seq");
  assert.equal(U.normalizeLayoutMode("other"), "1up");

  assert.equal(U.getImposedOrientation("portrait", "1up"), "portrait");
  assert.equal(U.getImposedOrientation("portrait", "2up_copy"), "landscape");
  assert.equal(U.getImposedOrientation("portrait", "2up_seq"), "landscape");
  assert.equal(U.getImposedOrientation("landscape", "2up_seq"), "portrait");

  const copyPairs = U.buildTwoUpPairs(["<div>P1</div>", "<div>P2</div>"], "2up_copy");
  assert.equal(copyPairs.length, 2);
  assert.equal(copyPairs[0].leftHtml, copyPairs[0].rightHtml);
  assert.equal(copyPairs[0].isCopyPair, true);
  assert.equal(copyPairs[0].thumbLabel, "P1×2");

  const seqPairs = U.buildTwoUpPairs(["<div>P1</div>", "<div>P2</div>", "<div>P3</div>"], "2up_seq");
  assert.equal(seqPairs.length, 2);
  assert.equal(seqPairs[0].leftLabel, "P1");
  assert.equal(seqPairs[0].rightLabel, "P2");
  assert.equal(seqPairs[0].isBlankRight, false);
  assert.equal(seqPairs[1].leftLabel, "P3");
  assert.equal(seqPairs[1].isBlankRight, true);

  const wrapped = U.wrapTwoUpSheetHtml({
    leftHtml: "<div>L</div>",
    rightHtml: "<div>R</div>",
    sourceOrientation: "portrait",
    isCopyPair: true
  });
  assert.match(wrapped, /ynpv-2up-sheet is-side/);
  assert.match(wrapped, /✂ CUT HERE/);
  assert.match(wrapped, /transform:scale\(0\.678\)/);
});

test("Duplex sheet planning pads odd pages, picks exact binding edge, and orders manual duplex passes", () => {
  // Portrait Long-Edge (book flip): left on front, right on back
  assert.equal(U.getDuplexBindEdge("portrait", "front", "long"), "left");
  assert.equal(U.getDuplexBindEdge("portrait", "back", "long"), "right");
  // Portrait Short-Edge (notepad flip): top on front, bottom on back
  assert.equal(U.getDuplexBindEdge("portrait", "front", "short"), "top");
  assert.equal(U.getDuplexBindEdge("portrait", "back", "short"), "bottom");
  // Landscape Long-Edge (calendar flip on 297mm edge): top on front, bottom on back
  assert.equal(U.getDuplexBindEdge("landscape", "front", "long"), "top");
  assert.equal(U.getDuplexBindEdge("landscape", "back", "long"), "bottom");

  const plan = U.computeDuplexSheetPlan(3, "long", "portrait");
  assert.equal(plan.logicalSheets, 3);
  assert.equal(plan.paddedSheets, 4);
  assert.equal(plan.physicalPapers, 2);
  assert.equal(plan.hasBlankBack, true);
  assert.equal(plan.sides[3].isBlank, true);
  assert.equal(plan.sides[3].side, "back");

  assert.deepEqual(U.selectDuplexPassIndices(4, "all"), [0, 1, 2, 3]);
  assert.deepEqual(U.selectDuplexPassIndices(4, "odd"), [0, 2]);
  assert.deepEqual(U.selectDuplexPassIndices(4, "even_rev"), [3, 1]);

  const sumSeqDup = U.computePrintSummary({ sourcePages: 4, layoutMode: "2up_seq", duplexMode: "long", sourceOrientation: "portrait" });
  assert.equal(sumSeqDup.orientation, "landscape");
  assert.equal(sumSeqDup.logicalSheets, 2);
  assert.equal(sumSeqDup.physicalPapers, 1);
  assert.equal(sumSeqDup.paperSavedPct, 75);

  const sumCopy = U.computePrintSummary({ sourcePages: 1, layoutMode: "2up_copy", duplexMode: "off", sourceOrientation: "portrait" });
  assert.equal(sumCopy.orientation, "landscape");
  assert.equal(sumCopy.physicalPapers, 1);
  assert.equal(sumCopy.paperSavedPct, 50);

  assert.equal(U.getPrintOutputOrientation("landscape", true), "portrait");
  assert.equal(U.getPrintOutputOrientation("landscape", false), "landscape");
  assert.equal(U.getPrintOutputOrientation("portrait", true), "portrait");

  const rotHtml = U.wrapPortraitRotatedSheetHtml("<div>2-IN-1</div>", 0.955);
  assert.match(rotHtml, /ynpv-port-rot-page/);
  assert.match(rotHtml, /rotate\(90deg\)\s*scale\(0\.955\)/);
});

