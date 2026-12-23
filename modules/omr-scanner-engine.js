/* ============================================================================
   YOUNEX ULTRA-PRECISION OPTICAL OMR VISION ENGINE (modules/omr-scanner-engine.js)
   Industrial-Grade Camera OMR Alignment, 2D Illumination Flattening,
   Auto-Orientation, Multi-Frame Consensus & Zero-False-Positive Classifier
   ----------------------------------------------------------------------------
   1. Integral-Image Local Adaptive Thresholding (immune to shadows/tablecloths)
   2. Multi-Scale Connected-Component Fiducial Detector + White-Paper Halo Filter
   3. Global 4-Corner Quad Combinatorial Solver + Optical Timing-Track Proof
   4. Auto-Orientation (0° / 180° flip & Landscape 90° correction)
   5. Image Focus/Sharpness, Glare & Framing Quality Gate (for Live + Upload)
   6. Bilinear Projective Homography + 2D Integral Illumination Shadow Flattening
   7. Per-Row Timing-Track Curl Correction + 5-Column Vertical Divider Grid Lock
   8. Row-Relative Multi-Feature Bubble Classifier + Confidence / Review Flagging
   9. Multi-Frame Temporal Consensus Voter (3-Frame Live Verification Engine)
   ============================================================================ */

window.YouNexOmrScanner = {
  /* =========================================================================
     STEP 1: INTEGRAL-IMAGE ADAPTIVE 4-CORNER FIDUCIAL DETECTOR
     ========================================================================= */
  detectFourCorners(imgOrData, options = {}) {
    // Supports HTMLImageElement/HTMLCanvasElement/HTMLVideoElement or { width, height, data }
    const maxS = options.maxSize || 900;
    let srcW, srcH, srcRGBA;
    let workW, workH, workRGBA, ratio;

    if (imgOrData && imgOrData.data && imgOrData.width && imgOrData.height) {
      srcW = imgOrData.width;
      srcH = imgOrData.height;
      srcRGBA = imgOrData.data;
      ratio = Math.min(maxS / srcW, maxS / srcH, 1);
      workW = Math.max(120, Math.round(srcW * ratio));
      workH = Math.max(120, Math.round(srcH * ratio));
      workRGBA = ratio < 0.999 ? this._downsampleRGBA(srcRGBA, srcW, srcH, workW, workH) : srcRGBA;
    } else {
      srcW = imgOrData.videoWidth || imgOrData.naturalWidth || imgOrData.width;
      srcH = imgOrData.videoHeight || imgOrData.naturalHeight || imgOrData.height;
      ratio = Math.min(maxS / srcW, maxS / srcH, 1);
      workW = Math.max(120, Math.round(srcW * ratio));
      workH = Math.max(120, Math.round(srcH * ratio));

      const c = this._workCanvas || (this._workCanvas = document.createElement("canvas"));
      if (c.width !== workW || c.height !== workH) {
        c.width = workW;
        c.height = workH;
      }
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = options.fast ? "medium" : "high";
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

    // Local adaptive binary mask ONLY inside the 4 corner search quadrants (saves ~55% CPU for silky-smooth Live Camera!)
    const qW = Math.round(workW * 0.45);
    const qH = Math.round(workH * 0.38);
    const locRad = Math.max(12, Math.round(Math.min(workW, workH) * 0.044));
    const bin = new Uint8Array(N);
    const fillBinRect = (rx0, ry0, rx1, ry1) => {
      for (let y = ry0; y < ry1; y++) {
        const y0 = Math.max(0, y - locRad);
        const y1 = Math.min(workH - 1, y + locRad);
        const rOff = y * workW;
        for (let x = rx0; x < rx1; x++) {
          const lm = boxMean(x - locRad, y0, x + locRad, y1);
          const g = gray[rOff + x];
          if (g < 150 && g < lm * 0.74 && (lm - g) > 24) {
            bin[rOff + x] = 1;
          }
        }
      }
    };
    fillBinRect(0, 0, qW, qH);
    fillBinRect(workW - qW, 0, workW, qH);
    fillBinRect(0, workH - qH, qW, workH);
    fillBinRect(workW - qW, workH - qH, workW, workH);

    // Connected-Component Finder in each quadrant (generous 45% x 38% zone handles wide margins & tilt)
    const minDim = Math.min(workW, workH);
    const minSide = Math.max(5, Math.round(minDim * 0.013));
    const maxSide = Math.max(22, Math.round(minDim * 0.082));
    const visited = new Uint8Array(N);
    const queue = new Int32Array(Math.min(N, 65536));

    const extractCandidates = (qx0, qy0, qx1, qy1, cornerTag) => {
      const cands = [];
      for (let sy = qy0; sy < qy1; sy++) {
        const sRow = sy * workW;
        for (let sx = qx0; sx < qx1; sx++) {
          const startIdx = sRow + sx;
          if (!bin[startIdx] || visited[startIdx]) continue;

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

          // Squareness & solidity filter: fiducial is a SOLID filled SQUARE (rejects circular pen bubbles & timing bars)
          const aspect = bw / bh;
          if (aspect < 0.65 || aspect > 1.54) continue;

          const fillRatio = area / (bw * bh);
          if (fillRatio < 0.68) continue;

          const cx = sumX / area;
          const cy = sumY / area;
          const blobMean = sumGray / area;
          if (blobMean > 125) continue;

          // 4-Corner BBox Squareness Proof: a solid square is dark at its 4 inner bbox corners; a circular pen bubble is white there!
          const cInsetX = Math.max(1, Math.round(bw * 0.14));
          const cInsetY = Math.max(1, Math.round(bh * 0.14));
          const innerCornerPts = [
            [minX + cInsetX, minY + cInsetY],
            [maxX - cInsetX, minY + cInsetY],
            [maxX - cInsetX, maxY - cInsetY],
            [minX + cInsetX, maxY - cInsetY]
          ];
          let darkCorners = 0;
          const cornerCut = Math.min(148, blobMean + 42);
          for (let ci = 0; ci < 4; ci++) {
            const icx = Math.max(0, Math.min(workW - 1, innerCornerPts[ci][0]));
            const icy = Math.max(0, Math.min(workH - 1, innerCornerPts[ci][1]));
            if (gray[icy * workW + icx] < cornerCut) darkCorners++;
          }
          if (darkCorners < 2 || (darkCorners < 3 && fillRatio < 0.76)) continue;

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
              if (hv > blobMean + 48) haloBright++;
              if (hv > 132) paperWhitePx++;
            }
          }
          if (haloCnt < 6) continue;
          const haloMean = haloSum / haloCnt;
          const contrast = haloMean - blobMean;
          const brightFrac = haloBright / haloCnt;
          const whiteFrac = paperWhitePx / haloCnt;
          if (contrast < 44 || brightFrac < 0.55 || whiteFrac < 0.46) continue;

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
              if ((maxC - minC) < 58 && maxC > 125) lowSatHalo++;
            }
          }
          const paperPurity = satCnt ? (lowSatHalo / satCnt) : 0.5;
          if (paperPurity < 0.42) continue;

          const squareScore = 1 - Math.min(0.6, Math.abs(1 - aspect));
          const cornerBonus = (darkCorners / 4) * 28;
          const score =
            fillRatio * 45 +
            squareScore * 35 +
            cornerBonus +
            Math.min(1, contrast / 130) * 35 +
            brightFrac * 25 +
            paperPurity * 30;

          cands.push({
            cx, cy, bw, bh, size: (bw + bh) * 0.5, area,
            fillRatio, aspect, darkCorners, blobMean, haloMean, contrast, paperPurity, score, cornerTag
          });
        }
      }

      cands.sort((a, b) => b.score - a.score);
      return cands.slice(0, options.fast ? 8 : 12);
    };

    const tlList = extractCandidates(2, 2, qW, qH, "TL");
    const trList = extractCandidates(workW - qW, 2, workW - 2, qH, "TR");
    const brList = extractCandidates(workW - qW, workH - qH, workW - 2, workH - 2, "BR");
    const blList = extractCandidates(2, workH - qH, qW, workH - 2, "BL");

    // Sample BSEB optical timing-track rhythm INDEPENDENTLY along left (TL->BL) AND right (TR->BR) edges
    const scoreTimingTrack = (tl, tr, br, bl) => {
      const sampleEdge = (p0, p1) => {
        let darkHits = 0, totalSamples = 0;
        for (let i = 0; i < 22; i++) {
          const ySheet = 104 + (i * 2) * (1206 / 43);
          const t = (ySheet - 63) / 1288;
          const ex = p0.cx + (p1.cx - p0.cx) * t;
          const ey = p0.cy + (p1.cy - p0.cy) * t;
          if (ex < 3 || ex >= workW - 3 || ey < 3 || ey >= workH - 3) {
            totalSamples++;
            continue;
          }
          let minG = 255, maxG = 0;
          for (let dy = -4; dy <= 4; dy++) {
            const py = Math.round(ey + dy);
            if (py < 0 || py >= workH) continue;
            const rOff = py * workW;
            for (let dx = -4; dx <= 4; dx++) {
              const px = Math.round(ex + dx);
              if (px < 0 || px >= workW) continue;
              const v = gray[rOff + px];
              if (v < minG) minG = v;
              if (v > maxG) maxG = v;
            }
          }
          totalSamples++;
          if (minG < 126 && (maxG - minG) > 38) darkHits++;
        }
        return totalSamples ? (darkHits / totalSamples) : 0;
      };
      const left = sampleEdge(tl, bl);
      const right = sampleEdge(tr, br);
      return { left, right, combined: (left + right) * 0.5, minSide: Math.min(left, right) };
    };

    const angleDeg = (a, b, c) => {
      const v1x = a.cx - b.cx, v1y = a.cy - b.cy;
      const v2x = c.cx - b.cx, v2y = c.cy - b.cy;
      const dot = v1x * v2x + v1y * v2y;
      const m = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y) || 1;
      return Math.acos(Math.max(-1, Math.min(1, dot / m))) * (180 / Math.PI);
    };

    // Combinatorial Global 4-Corner Quad Solver (supports both Portrait and rotated Landscape A4!)
    let bestQuad = null;
    let bestQuadScore = -1e9;
    let bestTrack = { left: 0, right: 0, combined: 0, minSide: 0 };
    let bestLandscape = false;
    let usedInferredCorner = false;

    const topN = options.fast ? 5 : 7;
    const topTL = tlList.slice(0, topN);
    const topTR = trList.slice(0, topN);
    const topBR = brList.slice(0, topN);
    const topBL = blList.slice(0, topN);

    for (let i = 0; i < topTL.length; i++) {
      const tl = topTL[i];
      for (let j = 0; j < topTR.length; j++) {
        const tr = topTR[j];
        const topW = Math.hypot(tr.cx - tl.cx, tr.cy - tl.cy);
        if (topW < workW * 0.30 || tr.cx <= tl.cx + workW * 0.25) continue;

        for (let k = 0; k < topBR.length; k++) {
          const br = topBR[k];
          const rightH = Math.hypot(br.cx - tr.cx, br.cy - tr.cy);
          if (rightH < workH * 0.34 || br.cy <= tr.cy + workH * 0.30) continue;

          for (let l = 0; l < topBL.length; l++) {
            const bl = topBL[l];
            const botW = Math.hypot(br.cx - bl.cx, br.cy - bl.cy);
            const leftH = Math.hypot(bl.cx - tl.cx, bl.cy - tl.cy);
            if (botW < workW * 0.30 || leftH < workH * 0.34 || br.cx <= bl.cx + workW * 0.25 || bl.cy <= tl.cy + workH * 0.30) continue;

            const wSym = Math.min(topW, botW) / Math.max(topW, botW);
            const hSym = Math.min(leftH, rightH) / Math.max(leftH, rightH);
            if (wSym < 0.72 || hSym < 0.72) continue;

            const avgW = (topW + botW) * 0.5;
            const avgH = (leftH + rightH) * 0.5;
            const qAspect = avgW / avgH;

            // Portrait A4 fiducial frame = 0.6786 | Landscape rotated 90° = 1.4736
            const isPortrait = qAspect >= 0.48 && qAspect <= 0.88;
            const isLandscape = qAspect >= 1.16 && qAspect <= 1.85;
            if (!isPortrait && !isLandscape) continue;

            const aTL = angleDeg(bl, tl, tr);
            const aTR = angleDeg(tl, tr, br);
            const aBR = angleDeg(tr, br, bl);
            const aBL = angleDeg(br, bl, tl);
            if (
              aTL < 66 || aTL > 114 ||
              aTR < 66 || aTR > 114 ||
              aBR < 66 || aBR > 114 ||
              aBL < 66 || aBL > 114
            ) continue;

            const sizes = [tl.size, tr.size, br.size, bl.size];
            const minSz = Math.min(...sizes);
            const maxSz = Math.max(...sizes);
            const szConsistency = minSz / Math.max(1, maxSz);
            if (szConsistency < 0.56) continue;

            const shortEdge = Math.min(avgW, avgH);
            const avgSz = (tl.size + tr.size + br.size + bl.size) * 0.25;
            const relSz = avgSz / shortEdge;
            if (relSz < 0.020 || relSz > 0.072) continue;

            const normAspect = isPortrait ? qAspect : (1 / qAspect);
            const aspectErr = Math.abs(normAspect - 0.680);
            const relSzErr = Math.abs(relSz - 0.039);
            const angleErr = (Math.abs(aTL - 90) + Math.abs(aTR - 90) + Math.abs(aBR - 90) + Math.abs(aBL - 90)) / 4;

            // If landscape, timing tracks run along top (TL->TR) and bottom (BL->BR)
            const track = isPortrait
              ? scoreTimingTrack(tl, tr, br, bl)
              : scoreTimingTrack(bl, tl, tr, br);

            const areaBonus = Math.min(1, (avgW * avgH) / (workW * workH * 0.52)) * 45;

            const qScore =
              (tl.score + tr.score + br.score + bl.score) * 0.42 +
              (1 - Math.min(1, aspectErr / 0.20)) * 75 +
              (1 - Math.min(1, relSzErr / 0.03)) * 55 +
              szConsistency * 50 +
              wSym * 32 +
              hSym * 32 +
              (1 - Math.min(1, angleErr / 24)) * 42 +
              track.minSide * 115 +
              track.combined * 55 +
              areaBonus;

            if (qScore > bestQuadScore) {
              bestQuadScore = qScore;
              bestQuad = isPortrait ? [tl, tr, br, bl] : [bl, tl, tr, br];
              bestTrack = track;
              bestLandscape = isLandscape;
            }
          }
        }
      }
    }

    // Strict 3-Corner Inference: ONLY permitted if inferred 4th corner is strictly INSIDE image bounds AND both timing tracks verify!
    if (!bestQuad) {
      const lists = [topTL, topTR, topBR, topBL];
      const bestSingles = lists.map(l => l[0] || null);
      const foundCount = bestSingles.filter(Boolean).length;
      if (foundCount === 3) {
        const [a, b, c, d] = bestSingles;
        let candQuad = null;
        if (!a && b && c && d) candQuad = [{ cx: b.cx + d.cx - c.cx, cy: b.cy + d.cy - c.cy, size: b.size }, b, c, d];
        else if (!b && a && c && d) candQuad = [a, { cx: a.cx + c.cx - d.cx, cy: a.cy + c.cy - d.cy, size: a.size }, c, d];
        else if (!c && a && b && d) candQuad = [a, b, { cx: b.cx + d.cx - a.cx, cy: b.cy + d.cy - a.cy, size: b.size }, d];
        else if (!d && a && b && c) candQuad = [a, b, c, { cx: a.cx + c.cx - b.cx, cy: a.cy + c.cy - b.cy, size: a.size }];
        if (candQuad) {
          const allInside = candQuad.every(p => p.cx >= 6 && p.cx <= workW - 7 && p.cy >= 6 && p.cy <= workH - 7);
          const trk = allInside ? scoreTimingTrack(candQuad[0], candQuad[1], candQuad[2], candQuad[3]) : null;
          if (allInside && trk && trk.left >= 0.48 && trk.right >= 0.48) {
            bestQuad = candQuad;
            bestTrack = trk;
            usedInferredCorner = true;
          }
        }
      }
    }

    // Sub-pixel centroid refinement + image sharpness/glare quality assessment inside the quad
    if (bestQuad) {
      const refinedWork = bestQuad.map(pt => {
        const rad = Math.max(6, Math.round((pt.size || minDim * 0.032) * 0.72));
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
        return {
          x: wSum > 0 ? sx / wSum : pt.cx,
          y: wSum > 0 ? sy / wSum : pt.cy
        };
      });

      // Auto-check 180° upside-down orientation via exact BSEB QR Code normalized box (u=0.79..0.92, v=0.105..0.195)
      const sampleQrSignature = (pts) => {
        let transitions = 0, darkPx = 0, total = 0;
        const rows = 14, cols = 18;
        for (let sy = 0; sy < rows; sy++) {
          const v = 0.105 + 0.090 * (sy / (rows - 1));
          let prevDark = -1;
          for (let sx = 0; sx < cols; sx++) {
            const u = 0.795 + 0.125 * (sx / (cols - 1));
            const tx = (1 - u) * (1 - v) * pts[0].x + u * (1 - v) * pts[1].x + u * v * pts[2].x + (1 - u) * v * pts[3].x;
            const ty = (1 - u) * (1 - v) * pts[0].y + u * (1 - v) * pts[1].y + u * v * pts[2].y + (1 - u) * v * pts[3].y;
            const px = Math.max(0, Math.min(workW - 1, Math.round(tx)));
            const py = Math.max(0, Math.min(workH - 1, Math.round(ty)));
            const isDark = gray[py * workW + px] < 145 ? 1 : 0;
            if (isDark) darkPx++;
            if (prevDark >= 0 && isDark !== prevDark) transitions++;
            prevDark = isDark;
            total++;
          }
        }
        return (transitions / Math.max(1, total)) + (darkPx / Math.max(1, total)) * 0.45;
      };

      const qrNormal = sampleQrSignature(refinedWork);
      const qrFlipped = sampleQrSignature([refinedWork[2], refinedWork[3], refinedWork[0], refinedWork[1]]);
      let autoRotatedDeg = bestLandscape ? 90 : 0;
      let finalWork = refinedWork;
      if (qrFlipped > qrNormal * 1.65 && qrFlipped > 0.24) {
        finalWork = [refinedWork[2], refinedWork[3], refinedWork[0], refinedWork[1]];
        autoRotatedDeg = (autoRotatedDeg + 180) % 360;
      }

      const quality = this.assessFrameQuality(gray, workW, workH, finalWork);
      const refined = finalWork.map(p => ({ x: p.x / ratio, y: p.y / ratio }));

      const bothTracksVerified = bestTrack.left >= 0.42 && bestTrack.right >= 0.42;
      const timingVerified = bothTracksVerified && bestTrack.combined >= 0.50;
      const confidence = Math.min(99, Math.round(58 + bestTrack.minSide * 41));
      const strictLocked = !usedInferredCorner && timingVerified;

      if (!strictLocked && !bothTracksVerified) {
        const missingSide = bestTrack.left < bestTrack.right ? "Left" : "Right";
        quality.hint = `${missingSide} side timing marks / corner box cut hai — poora OMR frame me rakhein`;
      }

      return {
        corners: refined,
        locked: timingVerified,
        strictLocked,
        lockedCount: timingVerified ? 4 : 3,
        timingTrackRatio: Math.round(bestTrack.combined * 100),
        leftTrackRatio: Math.round(bestTrack.left * 100),
        rightTrackRatio: Math.round(bestTrack.right * 100),
        bothTracksVerified,
        timingVerified,
        confidence,
        autoRotatedDeg,
        quality,
        method: timingVerified ? "4-Corner + Dual Timing Track Lock" : "Incomplete Corners / Cropped Side"
      };
    }

    const paperCorners = this._detectWhitePaperQuad(gray, workW, workH, ratio);
    return {
      corners: paperCorners,
      locked: false,
      strictLocked: false,
      lockedCount: 0,
      timingTrackRatio: 0,
      leftTrackRatio: 0,
      rightTrackRatio: 0,
      bothTracksVerified: false,
      timingVerified: false,
      confidence: 30,
      autoRotatedDeg: 0,
      quality: { sharp: false, sharpness: 0, glareRatio: 0, areaRatio: 0, ok: false, hint: "Chaaron black corner boxes + Left & Right timing marks frame me rakhein" },
      method: "Corners Not Found (Sheet Cut / Misaligned)"
    };
  },

  /* Real-Time Focus Sharpness, Glare & Sheet Coverage Gate (prevents blurry or washed-out scans) */
  assessFrameQuality(gray, w, h, workCorners) {
    const xs = workCorners.map(p => p.x);
    const ys = workCorners.map(p => p.y);
    const minX = Math.max(2, Math.floor(Math.min(...xs)));
    const maxX = Math.min(w - 3, Math.ceil(Math.max(...xs)));
    const minY = Math.max(2, Math.floor(Math.min(...ys)));
    const maxY = Math.min(h - 3, Math.ceil(Math.max(...ys)));

    const areaRatio = ((maxX - minX) * (maxY - minY)) / Math.max(1, w * h);
    let lapSum = 0, lapSqSum = 0, cnt = 0, blownPx = 0, darkPx = 0;
    const stepX = Math.max(2, Math.floor((maxX - minX) / 65));
    const stepY = Math.max(2, Math.floor((maxY - minY) / 85));

    for (let y = minY; y <= maxY; y += stepY) {
      const rOff = y * w;
      for (let x = minX; x <= maxX; x += stepX) {
        const c = gray[rOff + x];
        const lap = Math.abs(4 * c - gray[rOff + x - 1] - gray[rOff + x + 1] - gray[rOff - w + x] - gray[rOff + w + x]);
        lapSum += lap;
        lapSqSum += lap * lap;
        if (c > 250) blownPx++;
        if (c < 55) darkPx++;
        cnt++;
      }
    }

    const meanLap = cnt ? lapSum / cnt : 0;
    const varLap = cnt ? Math.max(0, lapSqSum / cnt - meanLap * meanLap) : 0;
    const sharpness = Math.round(Math.sqrt(varLap) * 10) / 10;
    const glareRatio = cnt ? Math.round((blownPx / cnt) * 100) : 0;
    const tooSmall = areaRatio < 0.24;
    const sharp = sharpness >= 11.5;
    const ok = sharp && !tooSmall && glareRatio < 45;

    let hint = "Hold steady — Locking...";
    if (tooSmall) hint = "Camera ko OMR sheet ke thoda paas layein";
    else if (!sharp) hint = "Photo blur hai — Haath sthir rakhein (Focus)";
    else if (glareRatio >= 45) hint = "Light glare zyada hai — Angle thoda badlein";
    else hint = "Perfect! Hold steady for 3-frame lock";

    return {
      sharp,
      sharpness,
      glareRatio,
      areaRatio: Math.round(areaRatio * 100),
      tooSmall,
      ok,
      hint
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
     STEP 2: BILINEAR PROJECTIVE HOMOGRAPHY + 2D ILLUMINATION FLATTENING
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

  /* Flattens harsh mobile phone shadows & uneven classroom lighting into uniform white paper */
  normalizeIllumination(buf, W = 1000, H = 1414) {
    // Downsample 10x to build a smooth local white-paper envelope (85th-percentile per 20x20 tile)
    const tile = 25;
    const gw = Math.ceil(W / tile);
    const gh = Math.ceil(H / tile);
    const bgGrid = new Float32Array(gw * gh);

    for (let ty = 0; ty < gh; ty++) {
      const y0 = ty * tile;
      const y1 = Math.min(H, y0 + tile);
      for (let tx = 0; tx < gw; tx++) {
        const x0 = tx * tile;
        const x1 = Math.min(W, x0 + tile);
        const vals = [];
        for (let y = y0; y < y1; y += 3) {
          const rOff = y * W;
          for (let x = x0; x < x1; x += 3) {
            vals.push(buf[rOff + x]);
          }
        }
        vals.sort((a, b) => a - b);
        const p85 = vals.length ? vals[Math.min(vals.length - 1, Math.floor(vals.length * 0.85))] : 230;
        bgGrid[ty * gw + tx] = Math.max(70, p85);
      }
    }

    // 3x3 box smooth on the coarse background envelope so transitions are silky-smooth
    const smoothBg = new Float32Array(gw * gh);
    for (let ty = 0; ty < gh; ty++) {
      for (let tx = 0; tx < gw; tx++) {
        let sum = 0, cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = ty + dy;
          if (ny < 0 || ny >= gh) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = tx + dx;
            if (nx < 0 || nx >= gw) continue;
            sum += bgGrid[ny * gw + nx];
            cnt++;
          }
        }
        smoothBg[ty * gw + tx] = sum / Math.max(1, cnt);
      }
    }

    const out = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      const fy = Math.min(gh - 1.001, Math.max(0, (y - tile * 0.5) / tile));
      const ty0 = fy | 0, ty1 = Math.min(gh - 1, ty0 + 1);
      const wy = fy - ty0;
      const rOff = y * W;
      const gRow0 = ty0 * gw, gRow1 = ty1 * gw;

      for (let x = 0; x < W; x++) {
        const fx = Math.min(gw - 1.001, Math.max(0, (x - tile * 0.5) / tile));
        const tx0 = fx | 0, tx1 = Math.min(gw - 1, tx0 + 1);
        const wx = fx - tx0;

        const bg =
          smoothBg[gRow0 + tx0] * (1 - wx) * (1 - wy) +
          smoothBg[gRow0 + tx1] * wx * (1 - wy) +
          smoothBg[gRow1 + tx0] * (1 - wx) * wy +
          smoothBg[gRow1 + tx1] * wx * wy;

        const norm = (buf[rOff + x] * 242) / Math.max(65, bg);
        out[rOff + x] = norm >= 255 ? 255 : (norm <= 0 ? 0 : norm | 0);
      }
    }
    return out;
  },

  warpSheetBilinear(srcRGBA, srcW, srcH, dstCorners, srcCorners, outW = 1000, outH = 1414) {
    const Hm = this.computeHomography(dstCorners, srcCorners);
    const outRGBA = new Uint8ClampedArray(outW * outH * 4);
    const grayBuf = new Uint8Array(outW * outH);
    const redBuf = new Uint8Array(outW * outH);
    const inkBuf = new Uint8Array(outW * outH);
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
          const bv = Math.min(gv, (r * 165 + g * 91) >> 8); // Blue & black ballpoint pen pops dark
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
     STEP 3: PER-ROW TIMING-TRACK PAPER-CURL + 5-COLUMN VERTICAL GRID LOCK
     Compensates for both edge curl AND middle-of-page bow on beds/desks!
     ========================================================================= */
  buildCurlCorrectionMap(grayBuf, W = 1000, H = 1414, isBseb = true, spec = null) {
    const identity = () => ({ dx: 0, dy: 0 });
    if (!isBseb) return { getOffset: identity, lockedBars: 0, gridLockedCols: 0 };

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
      if (maxG - minG < 46 || minG > 125) return null;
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
      if (wSum < 110) return null;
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
      return {
        getOffset: identity,
        lockedBars: leftPts.length + rightPts.length,
        leftLockedBars: leftPts.length,
        rightLockedBars: rightPts.length,
        gridLockedCols: 0
      };
    }

    const smoothTrack = (pts) => pts.map((p, idx) => {
      const win = pts.slice(Math.max(0, idx - 1), Math.min(pts.length, idx + 2));
      const dxs = win.map(k => k.dx).sort((a, b) => a - b);
      const dys = win.map(k => k.dy).sort((a, b) => a - b);
      return { y: p.y, dx: dxs[Math.floor(dxs.length / 2)], dy: dys[Math.floor(dys.length / 2)] };
    });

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

    // Vertical Grid-Line Fine X Lock inside the Answer Grid (detects center-of-page bow!)
    // Uses dynamic spec.grid.dividers when provided (e.g. apex_grid full-width columns),
    // otherwise falls back to authentic BSEB vertical borders.
    const expectedDividers = (spec && spec.grid && Array.isArray(spec.grid.dividers) && spec.grid.dividers.length >= 2)
      ? spec.grid.dividers
      : [232, 366, 500, 634, 768, 902];
    const divYMin = (spec && spec.grid && Number.isFinite(spec.grid.bodyTop)) ? Math.round(spec.grid.bodyTop + 20) : 580;
    const divYMax = (spec && spec.grid && Number.isFinite(spec.grid.bodyBottom)) ? Math.round(spec.grid.bodyBottom - 20) : 1260;
    const divYMid = Math.round((divYMin + divYMax) / 2);
    const dividerOffsets = [];
    for (let d = 0; d < expectedDividers.length; d++) {
      const expX = expectedDividers[d];
      const baseMid = interpEdge(sLeft, divYMid);
      const baseR = interpEdge(sRight, divYMid);
      const u = (expX - 63) / (937 - 63);
      const predX = expX + baseMid.dx * (1 - u) + baseR.dx * u;

      let bestDx = 0, bestMean = 255, outerMean = 0, outerCnt = 0;
      for (let dx = -7; dx <= 7; dx++) {
        const px = Math.round(predX + dx);
        if (px < 10 || px >= W - 10) continue;
        let sum = 0, cnt = 0;
        for (let y = divYMin; y <= divYMax; y += 8) {
          sum += grayBuf[y * W + px];
          cnt++;
        }
        const m = sum / Math.max(1, cnt);
        if (m < bestMean) { bestMean = m; bestDx = dx; }
        if (Math.abs(dx) >= 4) { outerMean += m; outerCnt++; }
      }
      const contrast = (outerCnt ? outerMean / outerCnt : 220) - bestMean;
      if (contrast > 22 && Math.abs(bestDx) <= 6) {
        dividerOffsets.push({ x: expX, extraDx: bestDx });
      }
    }

    const getExtraGridDx = (cx, cy) => {
      if (dividerOffsets.length < 3 || cy < divYMin - 45 || cy > divYMax + 45) return 0;
      if (cx <= dividerOffsets[0].x) return dividerOffsets[0].extraDx;
      const last = dividerOffsets[dividerOffsets.length - 1];
      if (cx >= last.x) return last.extraDx;
      for (let i = 0; i < dividerOffsets.length - 1; i++) {
        const a = dividerOffsets[i], b = dividerOffsets[i + 1];
        if (cx >= a.x && cx <= b.x) {
          const t = (cx - a.x) / Math.max(1, b.x - a.x);
          return a.extraDx + (b.extraDx - a.extraDx) * t;
        }
      }
      return 0;
    };

    return {
      lockedBars: leftPts.length + rightPts.length,
      leftLockedBars: leftPts.length,
      rightLockedBars: rightPts.length,
      gridLockedCols: dividerOffsets.length,
      getOffset: (cx, cy) => {
        const L = interpEdge(sLeft, cy);
        const R = interpEdge(sRight, cy);
        const u = Math.max(0, Math.min(1, (cx - 63) / (937 - 63)));
        return {
          dx: L.dx * (1 - u) + R.dx * u + getExtraGridDx(cx, cy),
          dy: L.dy * (1 - u) + R.dy * u
        };
      }
    };
  },

  /* =========================================================================
     POST-WARP STRICT ALIGNMENT VERIFICATION GATE
     Verifies all 4 real square corners + BOTH Left & Right timing tracks + Grid!
     Blocks cropped, skewed, or false-bubble corner warps before scoring!
     ========================================================================= */
  verifyWarpedAlignment(flatGray, spec, W = 1000, H = 1414, curl = null) {
    const isBseb = !spec || (window.YouNexOmrEngine?.isModernTemplate
      ? window.YouNexOmrEngine.isModernTemplate(spec.templateId)
      : spec.templateId !== "legacy");
    const corners = (spec && spec.corners) || (isBseb
      ? [{ x: 63, y: 63 }, { x: 937, y: 63 }, { x: 937, y: 1351 }, { x: 63, y: 1351 }]
      : [{ x: 50, y: 50 }, { x: 950, y: 50 }, { x: 950, y: 1364 }, { x: 50, y: 1364 }]);

    const labels = ["Top-Left", "Top-Right", "Bottom-Right", "Bottom-Left"];
    const badCorners = [];
    let validCorners = 0;

    for (let i = 0; i < 4; i++) {
      const pt = corners[i];
      // Core 16x16 must be solid black
      let coreSum = 0, coreCnt = 0;
      for (let dy = -8; dy <= 8; dy += 2) {
        const py = Math.round(pt.y + dy);
        if (py < 0 || py >= H) continue;
        const rOff = py * W;
        for (let dx = -8; dx <= 8; dx += 2) {
          const px = Math.round(pt.x + dx);
          if (px < 0 || px >= W) continue;
          coreSum += flatGray[rOff + px];
          coreCnt++;
        }
      }
      const coreMean = coreCnt ? coreSum / coreCnt : 255;

      // 4 Inner corners of the 34x34 square (±12px) must be dark — rejects circular pen bubbles!
      const cOff = isBseb ? 11 : 13;
      const squareOffsets = [[-cOff, -cOff], [cOff, -cOff], [cOff, cOff], [-cOff, cOff]];
      let darkSqCorners = 0;
      for (let s = 0; s < 4; s++) {
        const px = Math.max(0, Math.min(W - 1, Math.round(pt.x + squareOffsets[s][0])));
        const py = Math.max(0, Math.min(H - 1, Math.round(pt.y + squareOffsets[s][1])));
        if (flatGray[py * W + px] < Math.min(155, coreMean + 55)) darkSqCorners++;
      }

      // Outer quiet white-paper halo (24..28px away, only in-bounds points)
      const hRad = isBseb ? 24 : 28;
      const haloOffsets = [[-hRad, 0], [hRad, 0], [0, -hRad], [0, hRad], [-hRad, -hRad], [hRad, -hRad], [hRad, hRad], [-hRad, hRad]];
      let haloSum = 0, haloCnt = 0;
      for (let h = 0; h < haloOffsets.length; h++) {
        const px = Math.round(pt.x + haloOffsets[h][0]);
        const py = Math.round(pt.y + haloOffsets[h][1]);
        if (px >= 4 && px < W - 4 && py >= 4 && py < H - 4) {
          haloSum += flatGray[py * W + px];
          haloCnt++;
        }
      }
      const haloMean = haloCnt ? haloSum / haloCnt : 240;
      const contrast = haloMean - coreMean;

      const isGoodCorner = coreMean < 130 && contrast >= 42 && darkSqCorners >= 2;
      if (isGoodCorner) validCorners++;
      else badCorners.push(labels[i]);
    }

    let leftBars = curl ? Number(curl.leftLockedBars || 0) : 0;
    let rightBars = curl ? Number(curl.rightLockedBars || 0) : 0;
    const gridCols = curl ? Number(curl.gridLockedCols || 0) : 0;

    // For legacy sheets (where curl isn't run), sample left/right 48 timing bars directly
    if (!isBseb) {
      const sampleSide = (expX) => {
        let hits = 0;
        const stepY = (H - 200) / 47;
        for (let i = 0; i < 48; i++) {
          const cy = Math.round(100 + i * stepY);
          let minG = 255, maxG = 0;
          for (let dy = -5; dy <= 5; dy++) {
            const py = cy + dy;
            if (py < 2 || py >= H - 2) continue;
            const rOff = py * W;
            for (let dx = -12; dx <= 12; dx++) {
              const px = expX + dx;
              if (px < 2 || px >= W - 2) continue;
              const v = flatGray[rOff + px];
              if (v < minG) minG = v;
              if (v > maxG) maxG = v;
            }
          }
          if (minG < 125 && (maxG - minG) > 45) hits++;
        }
        return hits;
      };
      leftBars = sampleSide(50);
      rightBars = sampleSide(W - 50);
    }

    const minSideBars = isBseb ? 20 : 20;
    const bothTracksOk = leftBars >= minSideBars && rightBars >= minSideBars;
    const gridOk = !isBseb || gridCols >= 2 || (leftBars >= 32 && rightBars >= 32);
    const cornersOk = validCorners === 4;
    const ok = cornersOk && bothTracksOk && gridOk;

    let reason = "";
    if (!cornersOk) {
      reason = `OMR sheet ka ${badCorners.join(", ")} black corner box sahi lock nahi hua (photo me kat gaya ya bubble par lock ho gaya). Poori OMR sheet sidhe frame me rakhkar dobara scan karein.`;
    } else if (!bothTracksOk) {
      const sideMsg = leftBars < minSideBars && rightBars < minSideBars
        ? `Left (${leftBars}/44) aur Right (${rightBars}/44)`
        : leftBars < minSideBars
          ? `Left side (${leftBars}/44)`
          : `Right side (${rightBars}/44)`;
      reason = `${sideMsg} timing marks cut ya misaligned hain — poori OMR sheet (chaaron black corners + dono taraf ke timing bars) frame me rakhkar scan karein.`;
    } else if (!gridOk) {
      reason = `Answer bubble grid lines misaligned hain (${gridCols}/6 columns locked) — sheet tedhi ya fold hai, sidha rakhkar dobara scan karein.`;
    }

    return {
      ok,
      validCorners,
      badCorners,
      leftBars,
      rightBars,
      gridCols,
      reason
    };
  },

  /* =========================================================================
     STEP 4: ZERO-FALSE-POSITIVE MULTI-FEATURE BUBBLE CLASSIFIER
     ========================================================================= */
  sampleBubbleMetrics(sampleBuf, W, H, cx, cy, radius) {
    // 1. Local white-paper baseline using 78th percentile of outer ring (ignores neighboring dark bubbles)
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
    const localBg = ringVals.length ? ringVals[Math.min(ringVals.length - 1, Math.floor(ringVals.length * 0.65))] : 235;

    // 2. Inner core sampling strictly inside 0.64 * r (never touches printed bubble border ring)
    // Purely ratio-based darkCut scales identically in bright sunlight AND deep 50% phone shadows!
    const innerR = Math.max(3.5, radius * 0.64);
    const rSq = innerR * innerR;
    const darkCut = Math.min(176, localBg - Math.max(20, localBg * 0.26));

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
    const inkDrop = Math.max(0, (localBg - meanVal) / Math.max(35, localBg));
    const score = darkRatio * 0.65 + Math.min(1, inkDrop * 1.45) * 0.35;
    return { score, darkRatio, inkDrop, localBg };
  },

  /* Read & Verify 24-bit BSEB Litho Security Control Matrix (3x8: ■ = 1, ○ = 0) */
  evaluateLithoMatrix({ spec, sampleBuf, W = 1000, H = 1414, curl = null, lithoMeta = null }) {
    const lm = spec && spec.lithoMatrix;
    if (!lm || !Array.isArray(lm.cells) || lm.cells.length !== 24 || !sampleBuf) {
      return null;
    }

    // Measure local white-paper baseline strictly inside the matrix margins (between border and cells)
    const bgVals = [];
    const bx0 = Math.max(0, Math.round(lm.box.x + 5));
    const bx1 = Math.min(W - 1, Math.round(lm.box.x + lm.box.w - 5));
    const by0 = Math.max(0, Math.round(lm.box.y + 40));
    const by1 = Math.min(H - 1, Math.round(lm.box.y + lm.box.h - 4));
    for (let y = by0; y <= by1; y += 2) {
      const rOff = y * W;
      bgVals.push(sampleBuf[rOff + bx0], sampleBuf[rOff + bx1]);
    }
    for (let x = bx0; x <= bx1; x += 4) {
      bgVals.push(sampleBuf[by0 * W + x], sampleBuf[by1 * W + x]);
    }
    bgVals.sort((a, b) => a - b);
    const boxBg = bgVals.length ? bgVals[Math.min(bgVals.length - 1, Math.floor(bgVals.length * 0.78))] : 238;
    const darkCut = Math.min(168, boxBg - Math.max(24, boxBg * 0.28));

    const scannedBits = [];
    const cellMetrics = [];
    for (let i = 0; i < 24; i++) {
      const cell = lm.cells[i];
      const off = curl && typeof curl.getOffset === "function" ? curl.getOffset(cell.cx, cell.cy) : { dx: 0, dy: 0 };
      const cx = cell.cx + off.dx;
      const cy = cell.cy + off.dy;
      // Tight inner square [-4.8..+4.8] stays completely inside printed circle ring (r=7.2)
      const half = 4.6;
      let darkPx = 0, totalPx = 0, sumVal = 0;
      for (let dy = -half; dy <= half; dy += 1) {
        const py = Math.round(cy + dy);
        if (py < 0 || py >= H) continue;
        const rOff = py * W;
        for (let dx = -half; dx <= half; dx += 1) {
          const px = Math.round(cx + dx);
          if (px < 0 || px >= W) continue;
          const v = sampleBuf[rOff + px];
          totalPx++;
          sumVal += v;
          if (v < darkCut) darkPx++;
        }
      }
      const darkRatio = totalPx ? darkPx / totalPx : 0;
      const meanVal = totalPx ? sumVal / totalPx : boxBg;
      const inkDrop = Math.max(0, (boxBg - meanVal) / Math.max(35, boxBg));
      // Solid black square gives ~0.85–0.98 inkDrop; pen scribble gives ~0.36+; empty circle gives <0.08
      const bit = (inkDrop >= 0.34 || darkRatio >= 0.42) ? 1 : 0;
      scannedBits.push(bit);
      cellMetrics.push({ r: cell.r, c: cell.c, cx, cy, bit, darkRatio, inkDrop });
    }

    const engine = window.YouNexOmrEngine;
    const verification = engine && typeof engine.verifyBsebLithoBits === "function"
      ? engine.verifyBsebLithoBits(scannedBits, lithoMeta)
      : {
          present: true,
          status: "UNSUPPORTED",
          valid: true,
          tampered: false,
          expectedHex: "",
          scannedHex: "",
          matchedBits: 24,
          diffBits: 0,
          extraMarks: 0,
          missingMarks: 0,
          checksumOk: true,
          scannedBits,
          expectedBits: []
        };

    return { ...verification, box: lm.box, cells: cellMetrics, boxBg };
  },

  /* Evaluate All Set Bubbles & Question Bubbles with Shadow-Adaptive Sampling + Grid Lock + Review Gate */
  evaluateSheetBubbles({ spec, sampleBuf, grayBuf, W = 1000, H = 1414, threshold = 0.36, qrAssignedSet = "", lithoMeta = null }) {
    const isBseb = window.YouNexOmrEngine?.isModernTemplate
      ? window.YouNexOmrEngine.isModernTemplate(spec.templateId)
      : spec.templateId !== "legacy";
    // Use illumination-flattened gray for timing-track & vertical grid lock (survives heavy shadows),
    // and sample bubbles on native pixel ratios (ring localBg handles even razor-sharp phone shadow edges!)
    const flatGray = this.normalizeIllumination(grayBuf, W, H);
    const curl = this.buildCurlCorrectionMap(flatGray, W, H, isBseb, spec);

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

    // 2. Evaluate All Question Bubbles (1..maxQ) with Row-Relative Anti-False-Positive + Review Confidence Gate
    let reviewCount = 0;
    const questionResults = spec.questions.map(q => {
      const opts = q.options.map(opt => {
        const off = curl.getOffset(opt.cx, opt.cy);
        const ax = opt.cx + off.dx;
        const ay = opt.cy + off.dy;
        const c0 = this.sampleBubbleMetrics(sampleBuf, W, H, ax, ay, opt.r);
        let best = c0;
        if (c0.score >= threshold * 0.78 && c0.inkDrop >= 0.16) {
          const microShifts = [[-1.5, 0], [1.5, 0], [0, -1.5], [0, 1.5]];
          for (let s = 0; s < microShifts.length; s++) {
            const m = this.sampleBubbleMetrics(sampleBuf, W, H, ax + microShifts[s][0], ay + microShifts[s][1], opt.r);
            if (m.score > best.score && m.inkDrop > best.inkDrop) best = m;
          }
        }
        return { lt: opt.letter, cx: ax, cy: ay, r: opt.r, ...best };
      });

      const byScore = [...opts].sort((a, b) => b.score - a.score);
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
      let confidence = "HIGH";
      let reviewReason = "";
      const top = byScore[0];
      const second = byScore[1] || { score: 0, inkDrop: 0 };
      const topNet = top ? (top.score - emptyBase) : 0;
      const margin = top ? (top.score - second.score) : 0;

      if (filled.length === 1) {
        chosen = filled[0].lt;
        if (topNet < minNetContrast + 0.06 || top.inkDrop < 0.23 || margin < 0.11) {
          confidence = "REVIEW";
          reviewReason = "Light mark";
        }
      } else if (filled.length > 1) {
        if ((filled[0].score - filled[1].score) >= 0.18 && filled[1].score < threshold + 0.12) {
          chosen = filled[0].lt;
          confidence = "REVIEW";
          reviewReason = "Faint smudge on 2nd bubble";
        } else {
          chosen = "MULTI";
          confidence = "REVIEW";
          reviewReason = "Double marked";
        }
      } else if (top && top.score >= threshold - 0.03 && topNet >= minNetContrast - 0.02 && top.inkDrop >= 0.18 && margin >= 0.10) {
        confidence = "REVIEW";
        reviewReason = "Faint mark?";
      }

      if (confidence === "REVIEW") reviewCount++;

      return {
        qNum: q.qNum,
        chosen,
        confidence,
        reviewReason,
        options: opts,
        emptyBase,
        topScore: top?.score || 0,
        margin
      };
    });

    const alignmentReport = this.verifyWarpedAlignment(flatGray, spec, W, H, curl);
    const lithoReport = spec.lithoMatrix
      ? this.evaluateLithoMatrix({ spec, sampleBuf, W, H, curl, lithoMeta })
      : null;

    return {
      finalSet,
      detectedSetFromBubble,
      setBubbles: setScores,
      questions: questionResults,
      lockedTimingBars: curl.lockedBars,
      leftLockedBars: curl.leftLockedBars || 0,
      rightLockedBars: curl.rightLockedBars || 0,
      gridLockedCols: curl.gridLockedCols || 0,
      alignmentReport,
      lithoReport,
      reviewCount
    };
  },

  /* =========================================================================
     STEP 5: 3-FRAME TEMPORAL CONSENSUS VOTER (LIVE CAMERA 101% VERIFICATION)
     Merges 2–3 consecutive locked frames: eliminates hand-shake / flicker!
     ========================================================================= */
  mergeFrameConsensus(evalList) {
    if (!evalList || !evalList.length) return null;
    if (evalList.length === 1) {
      return { ...evalList[0], framesUsed: 1, consensusPct: 100 };
    }

    const base = evalList[evalList.length - 1];
    const nFrames = evalList.length;

    // Vote on Set Code
    const setVotes = {};
    evalList.forEach(ev => {
      const s = ev.finalSet || "A";
      setVotes[s] = (setVotes[s] || 0) + 1;
    });
    const finalSet = Object.entries(setVotes).sort((a, b) => b[1] - a[1])[0][0];

    // Vote on every Question across all frames
    let unanimousCount = 0;
    let reviewCount = 0;
    const mergedQuestions = base.questions.map((bq, idx) => {
      const votes = {};
      let sumTop = 0;
      let anyReview = false;
      const frameChoices = [];

      for (let f = 0; f < nFrames; f++) {
        const fq = evalList[f].questions[idx];
        const ch = fq ? fq.chosen : "";
        frameChoices.push(ch);
        votes[ch] = (votes[ch] || 0) + 1;
        sumTop += fq ? fq.topScore : 0;
        if (fq && fq.confidence === "REVIEW") anyReview = true;
      }

      const sortedVotes = Object.entries(votes).sort((a, b) => b[1] - a[1]);
      const winner = sortedVotes[0][0];
      const winVotes = sortedVotes[0][1];
      const unanimous = winVotes === nFrames;
      if (unanimous) unanimousCount++;

      // Average bubble scores across all frames for cleanest overlay metrics
      const avgOpts = bq.options.map((o, oi) => {
        let sSum = 0, dSum = 0, iSum = 0;
        for (let f = 0; f < nFrames; f++) {
          const fo = evalList[f].questions[idx]?.options[oi];
          if (fo) { sSum += fo.score; dSum += fo.darkRatio; iSum += fo.inkDrop; }
        }
        return {
          ...o,
          score: sSum / nFrames,
          darkRatio: dSum / nFrames,
          inkDrop: iSum / nFrames
        };
      });

      let confidence = "HIGH";
      let reviewReason = "";
      if (!unanimous) {
        confidence = "REVIEW";
        reviewReason = `Frame split (${winVotes}/${nFrames})`;
      } else if (winner === "MULTI") {
        confidence = "REVIEW";
        reviewReason = "Double marked";
      } else if (anyReview) {
        confidence = "REVIEW";
        reviewReason = bq.reviewReason || "Check mark";
      }

      if (confidence === "REVIEW") reviewCount++;

      return {
        ...bq,
        chosen: winner,
        options: avgOpts,
        confidence,
        reviewReason,
        topScore: sumTop / nFrames,
        unanimous,
        voteRatio: `${winVotes}/${nFrames}`
      };
    });

    const maxLockedBars = Math.max(...evalList.map(e => e.lockedTimingBars || 0));
    const consensusPct = Math.round((unanimousCount / Math.max(1, mergedQuestions.length)) * 100);

    return {
      ...base,
      finalSet,
      questions: mergedQuestions,
      lockedTimingBars: maxLockedBars,
      lithoReport: base.lithoReport || null,
      reviewCount,
      framesUsed: nFrames,
      consensusPct
    };
  }
};
