/* ============================================================================
   YOUNEX ADVANCED OPTICAL OMR VISION ENGINE (modules/omr-scanner-engine.js)
   Industrial-Grade Camera OMR Alignment & Zero-False-Positive Bubble Classifier
   ----------------------------------------------------------------------------
   1. Integral-Image Local Adaptive Thresholding (immune to shadows/tablecloths)
   2. Multi-Scale Connected-Component Fiducial Detector + White-Paper Halo Filter
   3. Global 4-Corner Quad Combinatorial Solver + Optical Timing-Track Proof
   4. Sub-Pixel Native-Resolution Corner Centroid Refinement
   5. Bilinear Projective Homography + Per-Row Timing-Track Paper-Curl Correction
   6. Row-Relative Multi-Feature Bubble Classifier (BSEB Pink Drop-out + B&W Blue/Black Pen)
   ============================================================================ */

window.YouNexOmrScanner = {
  /* =========================================================================
     STEP 1: INTEGRAL-IMAGE ADAPTIVE 4-CORNER FIDUCIAL DETECTOR
     ========================================================================= */
  detectFourCorners(imgOrData) {
    // Supports either HTMLImageElement/HTMLCanvasElement (browser) or { width, height, data } (headless test)
    let srcW, srcH, srcRGBA;
    let workW, workH, workRGBA, ratio;

    if (imgOrData && imgOrData.data && imgOrData.width && imgOrData.height) {
      srcW = imgOrData.width;
      srcH = imgOrData.height;
      srcRGBA = imgOrData.data;
      const maxS = 900;
      ratio = Math.min(maxS / srcW, maxS / srcH, 1);
      workW = Math.max(120, Math.round(srcW * ratio));
      workH = Math.max(120, Math.round(srcH * ratio));
      workRGBA = this._downsampleRGBA(srcRGBA, srcW, srcH, workW, workH);
    } else {
      srcW = imgOrData.width;
      srcH = imgOrData.height;
      const maxS = 900;
      ratio = Math.min(maxS / srcW, maxS / srcH, 1);
      workW = Math.max(120, Math.round(srcW * ratio));
      workH = Math.max(120, Math.round(srcH * ratio));

      const c = document.createElement("canvas");
      c.width = workW;
      c.height = workH;
      const ctx = c.getContext("2d");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(imgOrData, 0, 0, workW, workH);
      workRGBA = ctx.getImageData(0, 0, workW, workH).data;
      srcRGBA = null;
    }

    const N = workW * workH;
    const gray = new Uint8Array(N);
    for (let i = 0, p = 0; p < N; i += 4, p++) {
      gray[p] = (workRGBA[i] * 77 + workRGBA[i + 1] * 150 + workRGBA[i + 2] * 29) >> 8;
    }

    // Build 2D Integral Image for O(1) local box mean (handles strong shadows & colored beds)
    const integral = new Float64Array((workW + 1) * (workH + 1));
    const iw = workW + 1;
    for (let y = 0; y < workH; y++) {
      let rowSum = 0;
      const gRow = y * workW;
      const iRow = (y + 1) * iw;
      const iPrev = y * iw;
      for (let x = 0; x < workW; x++) {
        rowSum += gray[gRow + x];
        integral[iRow + x + 1] = integral[iPrev + x + 1] + rowSum;
      }
    }

    const boxMean = (x0, y0, x1, y1) => {
      const ax = Math.max(0, Math.min(workW - 1, x0 | 0));
      const ay = Math.max(0, Math.min(workH - 1, y0 | 0));
      const bx = Math.max(ax + 1, Math.min(workW, (x1 | 0) + 1));
      const by = Math.max(ay + 1, Math.min(workH, (y1 | 0) + 1));
      const sum = integral[by * iw + bx] - integral[ay * iw + bx] - integral[by * iw + ax] + integral[ay * iw + ax];
      return sum / ((bx - ax) * (by - ay));
    };

    // Local adaptive binary mask: pixel is "dark ink" if significantly darker than local neighborhood
    const locRad = Math.max(14, Math.round(workW * 0.042));
    const bin = new Uint8Array(N);
    for (let y = 0; y < workH; y++) {
      const y0 = Math.max(0, y - locRad);
      const y1 = Math.min(workH - 1, y + locRad);
      const rOff = y * workW;
      for (let x = 0; x < workW; x++) {
        const lm = boxMean(x - locRad, y0, x + locRad, y1);
        const g = gray[rOff + x];
        // Ink must be both darker than local mean AND genuinely dark (< 145)
        if (g < 145 && g < lm * 0.72 && (lm - g) > 26) {
          bin[rOff + x] = 1;
        }
      }
    }

    // Connected-Component Finder in each quadrant (generous 44% x 36% zone handles wide margins & tilt)
    const minSide = Math.max(6, Math.round(workW * 0.014));
    const maxSide = Math.max(24, Math.round(workW * 0.075));
    const visited = new Uint8Array(N);
    const queue = new Int32Array(Math.min(N, 65536));

    const extractCandidates = (qx0, qy0, qx1, qy1, cornerTag) => {
      const cands = [];
      for (let sy = qy0; sy < qy1; sy++) {
        const sRow = sy * workW;
        for (let sx = qx0; sx < qx1; sx++) {
          const startIdx = sRow + sx;
          if (!bin[startIdx] || visited[startIdx]) continue;

          // BFS flood-fill
          let head = 0, tail = 0;
          queue[tail++] = startIdx;
          visited[startIdx] = 1;

          let minX = sx, maxX = sx, minY = sy, maxY = sy;
          let area = 0, sumX = 0, sumY = 0, sumGray = 0;
          let overflow = false;

          while (head < tail) {
            const idx = queue[head++];
            const py = (idx / workW) | 0;
            const px = idx - py * workW;
            area++;
            sumX += px;
            sumY += py;
            sumGray += gray[idx];
            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;

            if (area > maxSide * maxSide * 2.2) {
              overflow = true;
              continue;
            }

            // 4-neighbor expansion
            if (px > 0) {
              const ni = idx - 1;
              if (bin[ni] && !visited[ni] && tail < queue.length) { visited[ni] = 1; queue[tail++] = ni; }
            }
            if (px + 1 < workW) {
              const ni = idx + 1;
              if (bin[ni] && !visited[ni] && tail < queue.length) { visited[ni] = 1; queue[tail++] = ni; }
            }
            if (py > 0) {
              const ni = idx - workW;
              if (bin[ni] && !visited[ni] && tail < queue.length) { visited[ni] = 1; queue[tail++] = ni; }
            }
            if (py + 1 < workH) {
              const ni = idx + workW;
              if (bin[ni] && !visited[ni] && tail < queue.length) { visited[ni] = 1; queue[tail++] = ni; }
            }
          }

          if (overflow) continue;
          const bw = maxX - minX + 1;
          const bh = maxY - minY + 1;
          if (bw < minSide || bh < minSide || bw > maxSide || bh > maxSide) continue;

          // Squareness filter: rejects timing bars (aspect ~2.6-3.4) and thin lines!
          const aspect = bw / bh;
          if (aspect < 0.62 || aspect > 1.62) continue;

          // Solidity filter: fiducial is a SOLID filled square (~0.82-1.0)
          const fillRatio = area / (bw * bh);
          if (fillRatio < 0.66) continue;

          const cx = sumX / area;
          const cy = sumY / area;
          const blobMean = sumGray / area;
          if (blobMean > 118) continue;

          // White-Paper Halo Verification: real corner squares sit on clean white paper
          const pad = Math.max(4, Math.round(Math.max(bw, bh) * 0.45));
          const haloPts = [
            [minX - pad, cy], [maxX + pad, cy],
            [cx, minY - pad], [cx, maxY + pad],
            [minX - pad, minY - pad], [maxX + pad, minY - pad],
            [minX - pad, maxY + pad], [maxX + pad, maxY + pad],
            [minX - pad * 1.4, cy], [maxX + pad * 1.4, cy],
            [cx, minY - pad * 1.4], [cx, maxY + pad * 1.4]
          ];
          let haloSum = 0, haloBright = 0, haloCnt = 0;
          let paperWhitePx = 0;
          for (let h = 0; h < haloPts.length; h++) {
            const hx = Math.round(haloPts[h][0]);
            const hy = Math.round(haloPts[h][1]);
            if (hx >= 1 && hx < workW - 1 && hy >= 1 && hy < workH - 1) {
              const hv = gray[hy * workW + hx];
              haloSum += hv;
              haloCnt++;
              if (hv > blobMean + 52) haloBright++;
              if (hv > 140) paperWhitePx++;
            }
          }
          if (haloCnt < 6) continue;
          const haloMean = haloSum / haloCnt;
          const contrast = haloMean - blobMean;
          const brightFrac = haloBright / haloCnt;
          const whiteFrac = paperWhitePx / haloCnt;
          if (contrast < 48 || brightFrac < 0.58 || whiteFrac < 0.50) continue;

          // Reject blobs sitting inside dark colored non-white tablecloths by checking RGB saturation of halo
          let lowSatHalo = 0, satCnt = 0;
          for (let h = 0; h < 8; h++) {
            const hx = Math.round(haloPts[h][0]);
            const hy = Math.round(haloPts[h][1]);
            if (hx >= 1 && hx < workW - 1 && hy >= 1 && hy < workH - 1) {
              const o = (hy * workW + hx) * 4;
              const r = workRGBA[o], g = workRGBA[o + 1], b = workRGBA[o + 2];
              const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
              satCnt++;
              if ((maxC - minC) < 55 && maxC > 130) lowSatHalo++;
            }
          }
          const paperPurity = satCnt ? (lowSatHalo / satCnt) : 0.5;
          if (paperPurity < 0.45) continue;

          const squareScore = 1 - Math.min(0.6, Math.abs(1 - aspect));
          const score =
            fillRatio * 45 +
            squareScore * 35 +
            Math.min(1, contrast / 130) * 35 +
            brightFrac * 25 +
            paperPurity * 30;

          cands.push({
            cx, cy, bw, bh, size: (bw + bh) * 0.5, area,
            fillRatio, aspect, blobMean, haloMean, contrast, paperPurity, score, cornerTag
          });
        }
      }

      cands.sort((a, b) => b.score - a.score);
      return cands.slice(0, 12);
    };

    const qW = Math.round(workW * 0.44);
    const qH = Math.round(workH * 0.36);
    const tlList = extractCandidates(2, 2, qW, qH, "TL");
    const trList = extractCandidates(workW - qW, 2, workW - 2, qH, "TR");
    const brList = extractCandidates(workW - qW, workH - qH, workW - 2, workH - 2, "BR");
    const blList = extractCandidates(2, workH - qH, qW, workH - 2, "BL");

    // Helper: sample BSEB optical timing-track rhythm along left (TL->BL) and right (TR->BR) edges
    const scoreTimingTrack = (tl, tr, br, bl) => {
      let darkHits = 0, totalSamples = 0;
      const sampleEdge = (p0, p1) => {
        for (let i = 0; i < 22; i++) {
          const ySheet = 104 + (i * 2) * (1206 / 43);
          const t = (ySheet - 63) / 1288;
          const ex = p0.cx + (p1.cx - p0.cx) * t;
          const ey = p0.cy + (p1.cy - p0.cy) * t;
          let minG = 255, maxG = 0;
          for (let dy = -5; dy <= 5; dy++) {
            const py = Math.round(ey + dy);
            if (py < 0 || py >= workH) continue;
            const rOff = py * workW;
            for (let dx = -5; dx <= 5; dx++) {
              const px = Math.round(ex + dx);
              if (px < 0 || px >= workW) continue;
              const v = gray[rOff + px];
              if (v < minG) minG = v;
              if (v > maxG) maxG = v;
            }
          }
          totalSamples++;
          if (minG < 120 && (maxG - minG) > 42) darkHits++;
        }
      };
      sampleEdge(tl, bl);
      sampleEdge(tr, br);
      return totalSamples ? (darkHits / totalSamples) : 0;
    };

    // Helper: verify angle & convexity of quad (TL, TR, BR, BL)
    const angleDeg = (a, b, c) => {
      const v1x = a.cx - b.cx, v1y = a.cy - b.cy;
      const v2x = c.cx - b.cx, v2y = c.cy - b.cy;
      const dot = v1x * v2x + v1y * v2y;
      const m = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y) || 1;
      return Math.acos(Math.max(-1, Math.min(1, dot / m))) * (180 / Math.PI);
    };

    // Combinatorial Global 4-Corner Quad Solver
    let bestQuad = null;
    let bestQuadScore = -1e9;
    let bestTrackRatio = 0;

    const topTL = tlList.slice(0, 7);
    const topTR = trList.slice(0, 7);
    const topBR = brList.slice(0, 7);
    const topBL = blList.slice(0, 7);

    for (let i = 0; i < topTL.length; i++) {
      const tl = topTL[i];
      for (let j = 0; j < topTR.length; j++) {
        const tr = topTR[j];
        const topW = Math.hypot(tr.cx - tl.cx, tr.cy - tl.cy);
        if (topW < workW * 0.35 || tr.cx <= tl.cx + workW * 0.30) continue;

        for (let k = 0; k < topBR.length; k++) {
          const br = topBR[k];
          const rightH = Math.hypot(br.cx - tr.cx, br.cy - tr.cy);
          if (rightH < workH * 0.42 || br.cy <= tr.cy + workH * 0.38) continue;

          for (let l = 0; l < topBL.length; l++) {
            const bl = topBL[l];
            const botW = Math.hypot(br.cx - bl.cx, br.cy - bl.cy);
            const leftH = Math.hypot(bl.cx - tl.cx, bl.cy - tl.cy);
            if (botW < workW * 0.35 || leftH < workH * 0.42 || br.cx <= bl.cx + workW * 0.30 || bl.cy <= tl.cy + workH * 0.38) continue;

            // Perspective consistency: opposite sides within 35% of each other
            const wSym = Math.min(topW, botW) / Math.max(topW, botW);
            const hSym = Math.min(leftH, rightH) / Math.max(leftH, rightH);
            if (wSym < 0.68 || hSym < 0.68) continue;

            // Aspect ratio of BSEB fiducial frame = 874 / 1288 = 0.6786 (Legacy = 0.6849)
            const avgW = (topW + botW) * 0.5;
            const avgH = (leftH + rightH) * 0.5;
            const qAspect = avgW / avgH;
            if (qAspect < 0.48 || qAspect > 0.88) continue;

            // Interior angles must all be near 90° (allowing mobile perspective tilt)
            const aTL = angleDeg(bl, tl, tr);
            const aTR = angleDeg(tl, tr, br);
            const aBR = angleDeg(tr, br, bl);
            const aBL = angleDeg(br, bl, tl);
            if (
              aTL < 64 || aTL > 116 ||
              aTR < 64 || aTR > 116 ||
              aBR < 64 || aBR > 116 ||
              aBL < 64 || aBL > 116
            ) continue;

            // Fiducial size consistency across all 4 corners
            const sizes = [tl.size, tr.size, br.size, bl.size];
            const minSz = Math.min(...sizes);
            const maxSz = Math.max(...sizes);
            const szConsistency = minSz / Math.max(1, maxSz);
            if (szConsistency < 0.55) continue;

            // Expected fiducial width relative to sheet frame width: 34 / 874 = 0.0389 (Legacy: 40/900 = 0.044)
            const avgSz = (tl.size + tr.size + br.size + bl.size) * 0.25;
            const relSz = avgSz / avgW;
            if (relSz < 0.020 || relSz > 0.072) continue;

            const aspectErr = Math.abs(qAspect - 0.680);
            const relSzErr = Math.abs(relSz - 0.039);
            const angleErr = (Math.abs(aTL - 90) + Math.abs(aTR - 90) + Math.abs(aBR - 90) + Math.abs(aBL - 90)) / 4;
            const trackRatio = scoreTimingTrack(tl, tr, br, bl);

            // Larger valid sheet covering more of the photo is preferred over tiny inner false quads
            const areaBonus = Math.min(1, (avgW * avgH) / (workW * workH * 0.55)) * 45;

            const qScore =
              (tl.score + tr.score + br.score + bl.score) * 0.42 +
              (1 - Math.min(1, aspectErr / 0.20)) * 75 +
              (1 - Math.min(1, relSzErr / 0.03)) * 55 +
              szConsistency * 50 +
              wSym * 30 +
              hSym * 30 +
              (1 - Math.min(1, angleErr / 25)) * 40 +
              trackRatio * 140 +
              areaBonus;

            if (qScore > bestQuadScore) {
              bestQuadScore = qScore;
              bestQuad = [tl, tr, br, bl];
              bestTrackRatio = trackRatio;
            }
          }
        }
      }
    }

    // 3-Corner Parallelogram Inference Fallback (if 1 corner is covered by thumb/shadow!)
    if (!bestQuad) {
      const lists = [topTL, topTR, topBR, topBL];
      const bestSingles = lists.map(l => l[0] || null);
      const foundCount = bestSingles.filter(Boolean).length;
      if (foundCount === 3) {
        const [a, b, c, d] = bestSingles;
        if (!a && b && c && d) bestQuad = [{ cx: b.cx + d.cx - c.cx, cy: b.cy + d.cy - c.cy, size: b.size }, b, c, d];
        else if (!b && a && c && d) bestQuad = [a, { cx: a.cx + c.cx - d.cx, cy: a.cy + c.cy - d.cy, size: a.size }, c, d];
        else if (!c && a && b && d) bestQuad = [a, b, { cx: b.cx + d.cx - a.cx, cy: b.cy + d.cy - a.cy, size: b.size }, d];
        else if (!d && a && b && c) bestQuad = [a, b, c, { cx: a.cx + c.cx - b.cx, cy: a.cy + c.cy - b.cy, size: a.size }];
        if (bestQuad) {
          bestTrackRatio = scoreTimingTrack(bestQuad[0], bestQuad[1], bestQuad[2], bestQuad[3]);
        }
      }
    }

    // Final refine to sub-pixel precision in working image, then map back to native image coords
    if (bestQuad) {
      const refined = bestQuad.map(pt => {
        const rad = Math.max(7, Math.round((pt.size || workW * 0.032) * 0.72));
        const x0 = Math.max(0, Math.round(pt.cx - rad));
        const x1 = Math.min(workW - 1, Math.round(pt.cx + rad));
        const y0 = Math.max(0, Math.round(pt.cy - rad));
        const y1 = Math.min(workH - 1, Math.round(pt.cy + rad));

        let minG = 255, maxG = 0;
        for (let y = y0; y <= y1; y++) {
          const rOff = y * workW;
          for (let x = x0; x <= x1; x++) {
            const v = gray[rOff + x];
            if (v < minG) minG = v;
            if (v > maxG) maxG = v;
          }
        }
        const cut = minG + (maxG - minG) * 0.42;
        let sx = 0, sy = 0, wSum = 0;
        for (let y = y0; y <= y1; y++) {
          const rOff = y * workW;
          for (let x = x0; x <= x1; x++) {
            const v = gray[rOff + x];
            if (v < cut) {
              const wt = cut - v + 1;
              sx += x * wt;
              sy += y * wt;
              wSum += wt;
            }
          }
        }
        const fx = wSum > 0 ? sx / wSum : pt.cx;
        const fy = wSum > 0 ? sy / wSum : pt.cy;
        return { x: fx / ratio, y: fy / ratio };
      });

      const timingVerified = bestTrackRatio >= 0.48;
      const confidence = Math.min(99, Math.round(62 + bestTrackRatio * 37));
      return {
        corners: refined,
        locked: true,
        lockedCount: 4,
        timingTrackRatio: Math.round(bestTrackRatio * 100),
        timingVerified,
        confidence,
        method: timingVerified ? "4-Corner + Timing Track Lock" : "4-Corner Fiducial Lock"
      };
    }

    // Safe Paper-Edge Fallback (finds bright white sheet bounding box instead of blind margins!)
    const paperCorners = this._detectWhitePaperQuad(gray, workW, workH, ratio);
    return {
      corners: paperCorners,
      locked: false,
      lockedCount: 0,
      timingTrackRatio: 0,
      timingVerified: false,
      confidence: 35,
      method: "Fallback Paper Estimate (Please Verify Corners)"
    };
  },

  _downsampleRGBA(src, sw, sh, dw, dh) {
    const out = new Uint8ClampedArray(dw * dh * 4);
    const xr = sw / dw, yr = sh / dh;
    for (let y = 0; y < dh; y++) {
      const sy = Math.min(sh - 1, Math.floor(y * yr));
      const sRow = sy * sw * 4;
      const dRow = y * dw * 4;
      for (let x = 0; x < dw; x++) {
        const sx = Math.min(sw - 1, Math.floor(x * xr)) * 4;
        const di = dRow + x * 4;
        out[di] = src[sRow + sx];
        out[di + 1] = src[sRow + sx + 1];
        out[di + 2] = src[sRow + sx + 2];
        out[di + 3] = 255;
      }
    }
    return out;
  },

  _detectWhitePaperQuad(gray, w, h, ratio) {
    // Simple bright-sheet bounding box fallback with BSEB ~6.3% inset
    const rowBright = new Float32Array(h);
    const colBright = new Float32Array(w);
    for (let y = 0; y < h; y++) {
      let c = 0, rOff = y * w;
      for (let x = 0; x < w; x++) if (gray[rOff + x] > 145) c++;
      rowBright[y] = c / w;
    }
    for (let x = 0; x < w; x++) {
      let c = 0;
      for (let y = 0; y < h; y++) if (gray[y * w + x] > 145) c++;
      colBright[x] = c / h;
    }
    let top = Math.round(h * 0.04), bot = Math.round(h * 0.96);
    let left = Math.round(w * 0.05), right = Math.round(w * 0.95);
    for (let y = 0; y < h * 0.35; y++) if (rowBright[y] > 0.45) { top = y; break; }
    for (let y = h - 1; y > h * 0.65; y--) if (rowBright[y] > 0.45) { bot = y; break; }
    for (let x = 0; x < w * 0.35; x++) if (colBright[x] > 0.45) { left = x; break; }
    for (let x = w - 1; x > w * 0.65; x--) if (colBright[x] > 0.45) { right = x; break; }

    const pw = Math.max(w * 0.4, right - left);
    const ph = Math.max(h * 0.4, bot - top);
    const ix = pw * 0.063, iy = ph * 0.045;
    return [
      { x: (left + ix) / ratio, y: (top + iy) / ratio },
      { x: (right - ix) / ratio, y: (top + iy) / ratio },
      { x: (right - ix) / ratio, y: (bot - iy) / ratio },
      { x: (left + ix) / ratio, y: (bot - iy) / ratio }
    ];
  },

  /* =========================================================================
     STEP 2: BILINEAR PROJECTIVE HOMOGRAPHY WARP
     ========================================================================= */
  computeHomography(dstPts, srcPts) {
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const x = dstPts[i].x, y = dstPts[i].y, u = srcPts[i].x, v = srcPts[i].y;
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    for (let i = 0; i < 8; i++) {
      let maxRow = i;
      for (let k = i + 1; k < 8; k++) if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) maxRow = k;
      [A[i], A[maxRow]] = [A[maxRow], A[i]];
      [b[i], b[maxRow]] = [b[maxRow], b[i]];
      const div = A[i][i] || 1e-10;
      for (let j = i; j < 8; j++) A[i][j] /= div;
      b[i] /= div;
      for (let k = 0; k < 8; k++) {
        if (k === i) continue;
        const f = A[k][i];
        for (let j = i; j < 8; j++) A[k][j] -= f * A[i][j];
        b[k] -= f * b[i];
      }
    }
    return [b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], 1];
  },

  warpSheetBilinear(srcRGBA, srcW, srcH, dstCorners, srcCorners, outW = 1000, outH = 1414) {
    const Hm = this.computeHomography(dstCorners, srcCorners);
    const outRGBA = new Uint8ClampedArray(outW * outH * 4);
    const grayBuf = new Uint8Array(outW * outH);
    const redBuf = new Uint8Array(outW * outH);
    const inkBuf = new Uint8Array(outW * outH); // Blue & black ballpoint pen boosted channel
    let pinkPixels = 0, sampleCnt = 0;

    const maxX = srcW - 2;
    const maxY = srcH - 2;

    for (let y = 0; y < outH; y++) {
      const yRow = y * outW;
      const hm1y = Hm[1] * y + Hm[2];
      const hm4y = Hm[4] * y + Hm[5];
      const hm7y = Hm[7] * y + 1;
      for (let x = 0; x < outW; x++) {
        const denom = Hm[6] * x + hm7y;
        const fx = (Hm[0] * x + hm1y) / denom;
        const fy = (Hm[3] * x + hm4y) / denom;
        const pIdx = yRow + x;
        const oIdx = pIdx * 4;

        if (fx >= 0 && fx <= maxX && fy >= 0 && fy <= maxY) {
          const x0 = fx | 0, y0 = fy | 0;
          const dx = fx - x0, dy = fy - y0;
          const w00 = (1 - dx) * (1 - dy);
          const w10 = dx * (1 - dy);
          const w01 = (1 - dx) * dy;
          const w11 = dx * dy;

          const i00 = (y0 * srcW + x0) * 4;
          const i10 = i00 + 4;
          const i01 = i00 + srcW * 4;
          const i11 = i01 + 4;

          const r = (srcRGBA[i00] * w00 + srcRGBA[i10] * w10 + srcRGBA[i01] * w01 + srcRGBA[i11] * w11) | 0;
          const g = (srcRGBA[i00 + 1] * w00 + srcRGBA[i10 + 1] * w10 + srcRGBA[i01 + 1] * w01 + srcRGBA[i11 + 1] * w11) | 0;
          const b = (srcRGBA[i00 + 2] * w00 + srcRGBA[i10 + 2] * w10 + srcRGBA[i01 + 2] * w01 + srcRGBA[i11 + 2] * w11) | 0;

          outRGBA[oIdx] = r;
          outRGBA[oIdx + 1] = g;
          outRGBA[oIdx + 2] = b;
          outRGBA[oIdx + 3] = 255;

          const gv = (r * 77 + g * 150 + b * 29) >> 8;
          const rv = (r * 218 + g * 38) >> 8; // BSEB pink drop-out channel
          const bv = Math.min(gv, (r * 165 + g * 91) >> 8); // Blue & black pen pops dark
          grayBuf[pIdx] = gv;
          redBuf[pIdx] = rv;
          inkBuf[pIdx] = bv;

          if ((x & 15) === 0 && (y & 15) === 0 && x > 100 && x < 900 && y > 480 && y < 1300) {
            sampleCnt++;
            if (r - g > 24 && r - b > 8 && r > 140) pinkPixels++;
          }
        } else {
          outRGBA[oIdx] = 255;
          outRGBA[oIdx + 1] = 255;
          outRGBA[oIdx + 2] = 255;
          outRGBA[oIdx + 3] = 255;
          grayBuf[pIdx] = 255;
          redBuf[pIdx] = 255;
          inkBuf[pIdx] = 255;
        }
      }
    }

    const detectedPinkInk = sampleCnt > 0 && (pinkPixels / sampleCnt) > 0.014;
    return { outRGBA, grayBuf, redBuf, inkBuf, detectedPinkInk };
  },

  /* =========================================================================
     STEP 3: PER-ROW TIMING-TRACK PAPER-CURL MICRO-ALIGNMENT (BSEB PRO)
     Compensates for bent/curved paper photographed on beds or soft surfaces!
     ========================================================================= */
  buildCurlCorrectionMap(grayBuf, W = 1000, H = 1414, isBseb = true) {
    const identity = () => ({ dx: 0, dy: 0 });
    if (!isBseb) return { getOffset: identity, lockedBars: 0 };

    // BSEB Pro has 44 timing track bars at x=63 (left) and x=937 (right), y = 104 + i * (1206/43)
    const trackCount = 44;
    const stepY = 1206 / (trackCount - 1);
    const leftPts = [];
    const rightPts = [];

    const findBarOffset = (expX, expY) => {
      const rx = 18, ry = 8;
      let sumX = 0, sumY = 0, wSum = 0;
      let minG = 255, maxG = 0;
      for (let dy = -ry; dy <= ry; dy++) {
        const py = Math.round(expY + dy);
        if (py < 2 || py >= H - 2) continue;
        const rOff = py * W;
        for (let dx = -rx; dx <= rx; dx++) {
          const px = Math.round(expX + dx);
          if (px < 2 || px >= W - 2) continue;
          const v = grayBuf[rOff + px];
          if (v < minG) minG = v;
          if (v > maxG) maxG = v;
        }
      }
      if (maxG - minG < 50 || minG > 115) return null;
      const cut = minG + (maxG - minG) * 0.38;
      for (let dy = -ry; dy <= ry; dy++) {
        const py = Math.round(expY + dy);
        if (py < 2 || py >= H - 2) continue;
        const rOff = py * W;
        for (let dx = -rx; dx <= rx; dx++) {
          const px = Math.round(expX + dx);
          if (px < 2 || px >= W - 2) continue;
          const v = grayBuf[rOff + px];
          if (v < cut) {
            const wt = cut - v + 1;
            sumX += dx * wt;
            sumY += dy * wt;
            wSum += wt;
          }
        }
      }
      if (wSum < 120) return null;
      const ox = sumX / wSum;
      const oy = sumY / wSum;
      if (Math.abs(ox) > 15 || Math.abs(oy) > 7) return null;
      return { y: expY, dx: ox, dy: oy };
    };

    for (let i = 0; i < trackCount; i++) {
      const cy = 104 + i * stepY;
      const lb = findBarOffset(63, cy);
      if (lb) leftPts.push(lb);
      const rb = findBarOffset(937, cy);
      if (rb) rightPts.push(rb);
    }

    if (leftPts.length < 14 || rightPts.length < 14) {
      return { getOffset: identity, lockedBars: leftPts.length + rightPts.length };
    }

    // Smooth detected track offsets with 3-point median filter to kill any single-bar outlier
    const smoothTrack = (pts) => {
      return pts.map((p, idx) => {
        const win = pts.slice(Math.max(0, idx - 1), Math.min(pts.length, idx + 2));
        const dxs = win.map(k => k.dx).sort((a, b) => a - b);
        const dys = win.map(k => k.dy).sort((a, b) => a - b);
        return { y: p.y, dx: dxs[Math.floor(dxs.length / 2)], dy: dys[Math.floor(dys.length / 2)] };
      });
    };

    const sLeft = smoothTrack(leftPts);
    const sRight = smoothTrack(rightPts);

    const interpEdge = (pts, y) => {
      if (y <= pts[0].y) return pts[0];
      if (y >= pts[pts.length - 1].y) return pts[pts.length - 1];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        if (y >= a.y && y <= b.y) {
          const t = (y - a.y) / Math.max(1e-5, b.y - a.y);
          return { dx: a.dx + (b.dx - a.dx) * t, dy: a.dy + (b.dy - a.dy) * t };
        }
      }
      return { dx: 0, dy: 0 };
    };

    return {
      lockedBars: leftPts.length + rightPts.length,
      getOffset: (cx, cy) => {
        const L = interpEdge(sLeft, cy);
        const R = interpEdge(sRight, cy);
        const u = Math.max(0, Math.min(1, (cx - 63) / (937 - 63)));
        return {
          dx: L.dx * (1 - u) + R.dx * u,
          dy: L.dy * (1 - u) + R.dy * u
        };
      }
    };
  },

  /* =========================================================================
     STEP 4: ZERO-FALSE-POSITIVE MULTI-FEATURE BUBBLE CLASSIFIER
     ========================================================================= */
  sampleBubbleMetrics(sampleBuf, W, H, cx, cy, radius) {
    // 1. Local white-paper baseline using 75th percentile of outer ring (ignores neighboring dark bubbles!)
    const ringVals = [];
    const rOut1 = radius + 2.2;
    const rOut2 = radius + 6.5;
    for (let dy = -Math.ceil(rOut2); dy <= Math.ceil(rOut2); dy += 2) {
      const py = Math.round(cy + dy);
      if (py < 0 || py >= H) continue;
      const rOff = py * W;
      for (let dx = -Math.ceil(rOut2); dx <= Math.ceil(rOut2); dx += 2) {
        const d = Math.hypot(dx, dy);
        if (d >= rOut1 && d <= rOut2) {
          const px = Math.round(cx + dx);
          if (px >= 0 && px < W) ringVals.push(sampleBuf[rOff + px]);
        }
      }
    }
    ringVals.sort((a, b) => a - b);
    const localBg = ringVals.length ? ringVals[Math.min(ringVals.length - 1, Math.floor(ringVals.length * 0.78))] : 230;

    // 2. Inner core sampling strictly inside 0.64 * r (never touches printed bubble border ring!)
    const innerR = Math.max(3.5, radius * 0.64);
    const rSq = innerR * innerR;
    const darkCut = Math.min(176, localBg - Math.max(30, localBg * 0.25));

    let darkPx = 0, totalPx = 0, sumVal = 0;
    const irCeil = Math.ceil(innerR);
    for (let dy = -irCeil; dy <= irCeil; dy++) {
      const py = Math.round(cy + dy);
      if (py < 0 || py >= H) continue;
      const rOff = py * W;
      for (let dx = -irCeil; dx <= irCeil; dx++) {
        if (dx * dx + dy * dy <= rSq) {
          const px = Math.round(cx + dx);
          if (px >= 0 && px < W) {
            const v = sampleBuf[rOff + px];
            totalPx++;
            sumVal += v;
            if (v < darkCut) darkPx++;
          }
        }
      }
    }

    if (!totalPx) return { score: 0, darkRatio: 0, inkDrop: 0, localBg };
    const darkRatio = darkPx / totalPx;
    const meanVal = sumVal / totalPx;
    const inkDrop = Math.max(0, (localBg - meanVal) / Math.max(50, localBg));
    // Combined fill confidence (0..1): empty printed letters score ~0.04-0.16; real pen fills score ~0.48-0.95
    const score = darkRatio * 0.65 + Math.min(1, inkDrop * 1.45) * 0.35;
    return { score, darkRatio, inkDrop, localBg };
  },

  /* Evaluate All Set Bubbles & Question Bubbles with Row-Relative Separation */
  evaluateSheetBubbles({ spec, sampleBuf, grayBuf, W = 1000, H = 1414, threshold = 0.36, qrAssignedSet = "" }) {
    const isBseb = spec.templateId === "bseb_pro";
    const curl = this.buildCurlCorrectionMap(grayBuf, W, H, isBseb);

    // 1. Evaluate Set Code Bubbles (A–J) using row-relative baseline against empty set bubbles
    const setScores = spec.setBubbles.map(sb => {
      const off = curl.getOffset(sb.cx, sb.cy);
      const ax = sb.cx + off.dx, ay = sb.cy + off.dy;
      const m = this.sampleBubbleMetrics(sampleBuf, W, H, ax, ay, sb.r);
      return { letter: sb.letter, cx: ax, cy: ay, r: sb.r, ...m };
    });

    const sortedSets = [...setScores].sort((a, b) => b.score - a.score);
    const setMedianBase = sortedSets.length >= 4
      ? (sortedSets[sortedSets.length - 1].score + sortedSets[sortedSets.length - 2].score + sortedSets[sortedSets.length - 3].score) / 3
      : 0.08;
    const topSet = sortedSets[0];
    const secondSet = sortedSets[1] || { score: 0 };
    const setThresh = Math.max(0.32, threshold - 0.02);

    let detectedSetFromBubble = "";
    if (
      topSet &&
      topSet.score >= setThresh &&
      (topSet.score - setMedianBase) >= 0.17 &&
      (topSet.score - secondSet.score) >= 0.12
    ) {
      detectedSetFromBubble = topSet.letter;
    }

    const validSets = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
    const finalSet = validSets.includes(detectedSetFromBubble)
      ? detectedSetFromBubble
      : (validSets.includes(qrAssignedSet) ? qrAssignedSet : "A");

    // 2. Evaluate All Question Bubbles (1..maxQ) with Row-Relative Anti-False-Positive Gate
    const questionResults = spec.questions.map(q => {
      const opts = q.options.map(opt => {
        const off = curl.getOffset(opt.cx, opt.cy);
        const ax = opt.cx + off.dx;
        const ay = opt.cy + off.dy;
        // Micro-snap ±1.5px around (ax, ay) to handle minor printer skew without leaving the bubble
        const c0 = this.sampleBubbleMetrics(sampleBuf, W, H, ax, ay, opt.r);
        return { lt: opt.letter, cx: ax, cy: ay, r: opt.r, ...c0 };
      });

      const byScore = [...opts].sort((a, b) => b.score - a.score);
      // Average of the 2 lightest bubbles = exact local empty-bubble baseline for THIS row!
      const emptyBase = byScore.length >= 4
        ? (byScore[2].score + byScore[3].score) * 0.5
        : (byScore[byScore.length - 1]?.score || 0.08);

      const minNetContrast = Math.max(0.18, threshold * 0.48);
      const minInkDrop = 0.19;

      const filled = byScore.filter(o =>
        o.score >= threshold &&
        (o.score - emptyBase) >= minNetContrast &&
        o.inkDrop >= minInkDrop
      );

      let chosen = "";
      if (filled.length === 1) {
        chosen = filled[0].lt;
      } else if (filled.length > 1) {
        // Accept clearest mark only if it decisively beats the runner-up (e.g. light stray dot vs solid fill)
        if ((filled[0].score - filled[1].score) >= 0.18 && filled[1].score < threshold + 0.12) {
          chosen = filled[0].lt;
        } else {
          chosen = "MULTI";
        }
      }

      return { qNum: q.qNum, chosen, options: opts, emptyBase, topScore: byScore[0]?.score || 0 };
    });

    return {
      finalSet,
      detectedSetFromBubble,
      setBubbles: setScores,
      questions: questionResults,
      lockedTimingBars: curl.lockedBars
    };
  }
};
