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
