import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const photoTool = require("../modules/photo-capture-crop.js");

function loadYouNexDB() {
  const code = fs.readFileSync(path.resolve("db-config.js"), "utf8");
  const sandbox = {
    URL,
    console,
    setTimeout,
    clearTimeout,
    fetch: async () => { throw new Error("fetch disabled in unit test"); },
    document: { createElement: () => ({}) },
    location: { hostname: "localhost", protocol: "http:", href: "http://localhost:3000/" }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(code, sandbox, { filename: "db-config.js" });
  return sandbox.YouNexDB;
}

test("YouNexPhotoTool exposes expected compression & passport constants", () => {
  assert.equal(photoTool.PHOTO_TARGET_KB, 5);
  assert.equal(photoTool.NOTES_TARGET_KB, 30);
  assert.equal(photoTool.PHOTO_MAX_DIM, 220);
  assert.equal(photoTool.NOTES_MAX_DIM, 1000);
  assert.ok(Math.abs(photoTool.DEFAULT_ASPECT - 3.5 / 4.5) < 1e-6);
});

test("computeResizeDimensions preserves aspect ratio and caps longest side", () => {
  const keep = photoTool.computeResizeDimensions(180, 200, 220);
  assert.deepEqual(keep, { w: 180, h: 200 });

  const portrait = photoTool.computeResizeDimensions(800, 1000, 220);
  assert.equal(portrait.h, 220);
  assert.equal(portrait.w, 176);

  const landscape = photoTool.computeResizeDimensions(2000, 1000, 1000);
  assert.equal(landscape.w, 1000);
  assert.equal(landscape.h, 500);

  const tiny = photoTool.computeResizeDimensions(0, -5, 220);
  assert.deepEqual(tiny, { w: 1, h: 1 });
});

test("computePassportCropRect centers crop and enforces exact passport aspect ratio", () => {
  const ar = 3.5 / 4.5;
  const land = photoTool.computePassportCropRect({
    srcW: 1200,
    srcH: 800,
    frameW: 210,
    frameH: 270,
    aspect: ar,
    zoom: 1,
    offsetX: 0,
    offsetY: 0
  });
  assert.equal(Math.round(land.sh), 800);
  assert.ok(Math.abs(land.sw / land.sh - ar) < 1e-4);
  assert.ok(Math.abs(land.sx - (1200 - land.sw) / 2) < 1e-3);
  assert.equal(land.sy, 0);

  const port = photoTool.computePassportCropRect({
    srcW: 700,
    srcH: 1400,
    frameW: 210,
    frameH: 270,
    aspect: ar,
    zoom: 2,
    offsetX: 9999,
    offsetY: -9999
  });
  assert.ok(port.sw < 351 && port.sw > 349);
  assert.ok(port.sx >= 0);
  assert.ok(port.sy >= 0);
  assert.ok(port.sx + port.sw <= 700 + 1e-6);
  assert.ok(port.sy + port.sh <= 1400 + 1e-6);
});

test("computePassportCropRect clamps zoom within [1, 4]", () => {
  const zLow = photoTool.computePassportCropRect({ srcW: 1000, srcH: 1000, frameW: 200, frameH: 257, zoom: 0.2 });
  const zOne = photoTool.computePassportCropRect({ srcW: 1000, srcH: 1000, frameW: 200, frameH: 257, zoom: 1 });
  assert.deepEqual(zLow, zOne);

  const zHigh = photoTool.computePassportCropRect({ srcW: 1000, srcH: 1000, frameW: 200, frameH: 257, zoom: 99 });
  const zFour = photoTool.computePassportCropRect({ srcW: 1000, srcH: 1000, frameW: 200, frameH: 257, zoom: 4 });
  assert.deepEqual(zHigh, zFour);
});

test("formatKB formats sub-10KB with decimal and larger sizes rounded", () => {
  assert.equal(photoTool.formatKB(4096), "4.0 KB");
  assert.equal(photoTool.formatKB(5120), "5.0 KB");
  assert.equal(photoTool.formatKB(28672), "28 KB");
  assert.equal(photoTool.formatKB(0), "0.0 KB");
});

test("YouNexDB media constants and extractCloudinaryPublicId handle valid & malicious inputs", () => {
  const db = loadYouNexDB();
  assert.equal(db.PHOTO_TARGET_KB, 5);
  assert.equal(db.NOTES_TARGET_KB, 30);
  assert.equal(db.PHOTO_MAX_DIM, 220);
  assert.equal(db.NOTES_MAX_DIM, 1000);

  // Versioned URL with folder and extension
  assert.equal(
    db.extractCloudinaryPublicId("https://res.cloudinary.com/dckmi2k1j/image/upload/v1700001234/students/std_101.jpg"),
    "students/std_101"
  );

  // Transformation segments before version
  assert.equal(
    db.extractCloudinaryPublicId("https://res.cloudinary.com/dckmi2k1j/image/upload/c_fill,w_200,h_260/v42/younex/pic_99.webp"),
    "younex/pic_99"
  );

  // Transformation segments without version
  assert.equal(
    db.extractCloudinaryPublicId("https://res.cloudinary.com/dckmi2k1j/image/upload/q_auto/f_auto/folder/avatar_1.png"),
    "folder/avatar_1"
  );

  // Raw valid public_id
  assert.equal(db.extractCloudinaryPublicId("students/roll_102_photo"), "students/roll_102_photo");

  // Reject non-Cloudinary & lookalike domains & path traversal
  assert.equal(db.extractCloudinaryPublicId("https://evil-cloudinary.com/dckmi2k1j/image/upload/v1/a.jpg"), "");
  assert.equal(db.extractCloudinaryPublicId("https://example.com/image/upload/v1/students/a.jpg"), "");
  assert.equal(db.extractCloudinaryPublicId("https://res.cloudinary.com/dckmi2k1j/image/upload/v1/../secret/a.jpg"), "");
  assert.equal(db.extractCloudinaryPublicId("../secret/a"), "");
  assert.equal(db.extractCloudinaryPublicId(""), "");
});
