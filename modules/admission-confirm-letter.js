/* =========================================================================
   2-IN-1 A4 ADMISSION CONFIRMATION LETTER ENGINE
   (modules/admission-confirm-letter.js)
   - Mode A ("single"): 1 Student -> Student Copy (Top) + Office Copy (Bottom)
   - Mode B ("bulk"):   2 Different Approved Students per A4 Portrait Sheet
   - Instant Vector Print via EduSaaS.printA4() with dashed scissor cut line
   - XSS-safe escaping, QR verification code, photo, course/batch/subjects & fees
   ========================================================================= */
;(function (root) {
const YouNexConfirmLetter = {
  esc(raw) {
    return String(raw ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  },

  isSafeUrl(url) {
    const u = String(url || "").trim();
    if (!u) return false;
    return /^(https?:\/\/|data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,|\/)/i.test(u);
  },

  inr(val) {
    const n = Math.max(0, Number(val || 0));
    try {
      return "₹" + n.toLocaleString("en-IN");
    } catch (_) {
      return "₹" + n;
    }
  },

  formatDate(raw) {
    if (!raw) return "—";
    if (typeof window !== "undefined" && window.EduSaaS && typeof window.EduSaaS.formatDMY === "function") {
      return window.EduSaaS.formatDMY(raw);
    }
    const s = String(raw).trim();
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : s;
  },

  normalizeSubjects(stu) {
    if (Array.isArray(stu?.selectedSubjects) && stu.selectedSubjects.length) {
      return stu.selectedSubjects.filter(Boolean).join(", ");
    }
    if (typeof stu?.subjects === "string" && stu.subjects.trim()) {
      return stu.subjects.trim();
    }
    return "As per Course Curriculum";
  },

  generateQrDataUrl(text) {
    if (typeof document === "undefined" || typeof window === "undefined" || typeof window.QRCode !== "function") {
      return "";
    }
    const val = String(text || "").trim();
    if (!val) return "";
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;left:-9999px;top:0;width:128px;height:128px;visibility:hidden;";
    document.body.appendChild(host);
    try {
      new window.QRCode(host, {
        text: val,
        width: 128,
        height: 128,
        colorDark: "#0f172a",
        colorLight: "#ffffff",
        correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 0
      });
      const canvas = host.querySelector("canvas");
      if (canvas && typeof canvas.toDataURL === "function") {
        return canvas.toDataURL("image/png");
      }
      const img = host.querySelector("img");
      return img ? (img.getAttribute("src") || "") : "";
    } catch (_) {
      return "";
    } finally {
      host.remove();
    }
  },

  resolveBatchTiming(stu, batchesMap) {
    const batchName = String(stu?.batch || stu?.assignedBatch || stu?.preferredBatch || "").trim();
    if (!batchName) return "";
    const list = batchesMap && typeof batchesMap === "object" ? Object.values(batchesMap) : [];
    const hit = list.find(b => b && (b.name === batchName || b.id === batchName));
    if (!hit) return "";
    const timing = hit.timing || hit.schedule || "";
    const days = Array.isArray(hit.days) && hit.days.length ? ` (${hit.days.join("/")})` : "";
    return timing ? `${timing}${days}` : "";
  },

  buildLetterCardHtml(stu, meta = {}, copyLabel = "STUDENT COPY") {
    const e = (v) => this.esc(v);
    const instName = meta.instituteName || "COACHING INSTITUTE";
    const instAddr = [meta.address, meta.city].filter(Boolean).join(", ");
    const helpline = meta.mobile || meta.helpline || "";
    const logoUrl = this.isSafeUrl(meta.logoUrl) ? meta.logoUrl : "";
    const photoUrl = this.isSafeUrl(stu?.photoUrl) ? stu.photoUrl : "";

    const rollNo = stu?.admNo || stu?.assignedRollNo || stu?.rollNo || "PENDING";
    const refNo = stu?.onlineRefNo || stu?.refNo || (rollNo !== "PENDING" ? `CL-${rollNo}` : "ADMISSION");
    const issueDate = this.formatDate(stu?.admissionDate || stu?.admDate || stu?.date || meta.today || "");
    const dob = stu?.dob ? this.formatDate(stu.dob) : "—";
    const gender = stu?.gender === "F" ? "Female" : (stu?.gender === "M" ? "Male" : (stu?.gender || "—"));
    const batchName = stu?.batch || stu?.assignedBatch || stu?.preferredBatch || "—";
    const timing = stu?._batchTiming || this.resolveBatchTiming(stu, meta.batches);
    const subjects = this.normalizeSubjects(stu);

    const totalFee = Math.max(0, Number(stu?.totalFee ?? stu?.courseFee ?? 0));
    const discount = Math.max(0, Number(stu?.discount ?? stu?.couponDiscount ?? 0));
    const netFee = Math.max(0, Number(stu?.finalFee ?? (totalFee - discount)));
    const paidFee = Math.max(0, Number(stu?.paidFee || 0));
    const dueFee = Math.max(0, netFee - paidFee);
    const couponTag = stu?.couponCode ? ` (${e(stu.couponCode)})` : "";

    const verifyUrl = stu?._verifyUrl || meta.trackerUrl || "";
    const qrSrc = this.isSafeUrl(stu?._qrSrc) ? stu._qrSrc : "";
    const isOffice = /OFFICE/i.test(copyLabel);

    return `
      <div class="yn-cl-card ${isOffice ? "is-office" : "is-student"}">
        <!-- Header Band -->
        <div class="yn-cl-head">
          <div class="yn-cl-brand">
            ${logoUrl ? `<img class="yn-cl-logo" src="${e(logoUrl)}" alt="Logo" referrerpolicy="no-referrer" onerror="this.style.display='none'" />` : `<div class="yn-cl-logo-fb">${e(instName.slice(0, 2).toUpperCase())}</div>`}
            <div class="yn-cl-brand-txt">
              <div class="yn-cl-inst">${e(instName)}</div>
              ${instAddr ? `<div class="yn-cl-addr">${e(instAddr)}</div>` : ""}
              ${helpline ? `<div class="yn-cl-addr">Helpline: <b>${e(helpline)}</b>${meta.email ? ` · ${e(meta.email)}` : ""}</div>` : ""}
            </div>
          </div>
          <div class="yn-cl-head-right">
            <div class="yn-cl-status">ADMISSION CONFIRMED</div>
            <div class="yn-cl-copy-tag">${e(copyLabel)}</div>
            <div class="yn-cl-ref">Ref: <b>${e(refNo)}</b> · Date: <b>${e(issueDate)}</b></div>
          </div>
        </div>

        <!-- Body: Student Details Grid + Passport Photo -->
        <div class="yn-cl-body">
          <div class="yn-cl-main">
            <div class="yn-cl-salute">
              This is to certify that <b>${e(stu?.name || "—")}</b> has been officially admitted to our institute with the following details:
            </div>

            <div class="yn-cl-grid">
              <div class="yn-cl-cell"><span class="yn-cl-lbl">Roll No</span><b class="yn-cl-roll">${e(rollNo)}</b></div>
              <div class="yn-cl-cell"><span class="yn-cl-lbl">Student Name</span><b>${e(stu?.name || "—")}</b></div>
              <div class="yn-cl-cell"><span class="yn-cl-lbl">Father's Name</span><span>${e(stu?.father || "—")}</span></div>
              <div class="yn-cl-cell"><span class="yn-cl-lbl">Mother's Name</span><span>${e(stu?.mother || "—")}</span></div>
              <div class="yn-cl-cell"><span class="yn-cl-lbl">DOB / Gender</span><span>${e(dob)} · ${e(gender)}</span></div>
              <div class="yn-cl-cell"><span class="yn-cl-lbl">Mobile</span><span>${e(stu?.mobile || "—")}${stu?.parentMobile ? ` / P: ${e(stu.parentMobile)}` : ""}</span></div>
              <div class="yn-cl-cell span-2"><span class="yn-cl-lbl">Email</span><span>${e(stu?.email || "—")}</span></div>
              <div class="yn-cl-cell span-2"><span class="yn-cl-lbl">Address</span><span class="yn-cl-clamp">${e(stu?.address || "—")}</span></div>
            </div>

            <div class="yn-cl-acad">
              <div><span class="yn-cl-lbl">Course:</span> <b>${e(stu?.course || "—")}</b></div>
              <div><span class="yn-cl-lbl">Batch:</span> <b>${e(batchName)}</b>${timing ? ` <span class="yn-cl-muted">(${e(timing)})</span>` : ""}</div>
              <div class="span-2"><span class="yn-cl-lbl">Subjects:</span> <span class="yn-cl-clamp">${e(subjects)}</span></div>
            </div>
          </div>

          <div class="yn-cl-side">
            <div class="yn-cl-photo">
              ${photoUrl ? `<img src="${e(photoUrl)}" alt="Photo" referrerpolicy="no-referrer" onerror="this.style.display='none'" />` : `<span class="yn-cl-photo-ph">STUDENT<br/>PHOTO</span>`}
            </div>
            <div class="yn-cl-roll-pill">
              <div class="yn-cl-rp-lbl">ROLL NO.</div>
              <div class="yn-cl-rp-val">${e(rollNo)}</div>
            </div>
          </div>
        </div>

        <!-- Fee Summary Strip -->
        <div class="yn-cl-fees">
          <div><span>Total Fee</span><b>${e(this.inr(totalFee))}</b></div>
          <div><span>Discount${couponTag}</span><b>${e(this.inr(discount))}</b></div>
          <div><span>Net Payable</span><b>${e(this.inr(netFee))}</b></div>
          <div><span>Paid</span><b class="is-paid">${e(this.inr(paidFee))}</b></div>
          <div><span>Balance Due</span><b class="${dueFee > 0 ? "is-due" : "is-paid"}">${dueFee > 0 ? e(this.inr(dueFee)) : "PAID"}</b></div>
        </div>

        <!-- Verification QR + Rules + Signatures -->
        <div class="yn-cl-foot">
          <div class="yn-cl-qr-box">
            ${qrSrc ? `<img src="${e(qrSrc)}" alt="Verify QR" />` : `<div class="yn-cl-qr-ph">QR</div>`}
            <div class="yn-cl-qr-txt">
              <div class="yn-cl-qr-title">Scan to Verify / Login</div>
              <div class="yn-cl-qr-sub">${e(verifyUrl ? "Student Portal & Tracker" : `ID: ${rollNo}`)}</div>
            </div>
          </div>

          <div class="yn-cl-rules">
            <b>Note:</b> 1) Bring this letter &amp; ID Card daily. 2) Maintain 75%+ attendance &amp; pay dues on time. 3) Keep this slip safe for exam admit cards.
          </div>

          <div class="yn-cl-signs">
            <div class="yn-cl-sign">
              <div class="yn-cl-sign-line"></div>
              <span>Student / Parent Sign</span>
            </div>
            <div class="yn-cl-sign">
              <div class="yn-cl-sign-line"></div>
              <span>Director / Auth. Sign</span>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  buildPagesHtml(records = [], mode = "single", meta = {}) {
    const list = (Array.isArray(records) ? records : []).filter(Boolean);
    if (!list.length) return "";
    const pages = [];

    if (mode === "bulk") {
      for (let i = 0; i < list.length; i += 2) {
        const s1 = list[i];
        const s2 = list[i + 1] || null;
        const isLast = i + 2 >= list.length;
        pages.push(`
          <div class="yn-pdf-sheet yn-cl-sheet" style="page-break-after:${isLast ? "auto" : "always"};break-after:${isLast ? "auto" : "page"};">
            ${this.buildLetterCardHtml(s1, meta, "STUDENT COPY")}
            <div class="yn-cl-cut"><span>✂ CUT HERE ✂</span></div>
            ${s2 ? this.buildLetterCardHtml(s2, meta, "STUDENT COPY") : `<div class="yn-cl-empty">Blank Half — Paper Saver Slot</div>`}
          </div>
        `);
      }
      return pages.join("");
    }

    // Default: "single" mode — 1 student per A4 page (Student Copy Top + Office Copy Bottom)
    list.forEach((stu, idx) => {
      const isLast = idx === list.length - 1;
      pages.push(`
        <div class="yn-pdf-sheet yn-cl-sheet" style="page-break-after:${isLast ? "auto" : "always"};break-after:${isLast ? "auto" : "page"};">
          ${this.buildLetterCardHtml(stu, meta, "STUDENT COPY")}
          <div class="yn-cl-cut"><span>✂ CUT HERE ✂</span></div>
          ${this.buildLetterCardHtml(stu, meta, "OFFICE COPY")}
        </div>
      `);
    });
    return pages.join("");
  },

  getPrintStyles() {
    return `
      <style>
        @page { size: A4 portrait; margin: 0mm; }
        @media print {
          html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          .yn-cl-sheet { margin: 0 auto !important; box-shadow: none !important; }
        }
        .yn-cl-sheet {
          width: 210mm;
          height: 295mm;
          margin: 0 auto 12px auto;
          padding: 5.5mm 7mm;
          box-sizing: border-box;
          background: #ffffff;
          color: #0f172a;
          font-family: 'DM Sans', 'Noto Sans Devanagari', Arial, sans-serif;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          overflow: hidden;
        }
        .yn-cl-card {
          height: 135mm;
          box-sizing: border-box;
          border: 1.6px solid #0f172a;
          border-radius: 6px;
          padding: 4.5mm 5.5mm 4mm;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          background: #ffffff;
          position: relative;
          overflow: hidden;
        }
        .yn-cl-card.is-office { border-style: solid; border-color: #1e293b; }
        .yn-cl-empty {
          height: 135mm;
          box-sizing: border-box;
          border: 1.2px dashed #cbd5e1;
          border-radius: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #94a3b8;
          font-size: 11px;
          font-weight: 600;
          letter-spacing: 0.04em;
        }
        .yn-cl-cut {
          height: 11mm;
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .yn-cl-cut::before {
          content: "";
          position: absolute;
          left: 0;
          right: 0;
          top: 50%;
          border-top: 1.4px dashed #475569;
        }
        .yn-cl-cut span {
          position: relative;
          background: #ffffff;
          padding: 0 10px;
          font-size: 8.5px;
          font-weight: 800;
          letter-spacing: 0.12em;
          color: #334155;
        }

        /* Header */
        .yn-cl-head {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
          padding-bottom: 4mm;
          border-bottom: 1.8px solid #0f172a;
        }
        .yn-cl-brand { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1; }
        .yn-cl-logo { width: 46px; height: 46px; object-fit: contain; border-radius: 6px; border: 1px solid #cbd5e1; background: #fff; flex-shrink: 0; }
        .yn-cl-logo-fb {
          width: 46px; height: 46px; border-radius: 6px; background: #0f172a; color: #fff;
          font-weight: 800; font-size: 16px; display: flex; align-items: center; justify-content: center; flex-shrink: 0;
        }
        .yn-cl-brand-txt { min-width: 0; }
        .yn-cl-inst {
          font-family: 'Plus Jakarta Sans', 'Noto Sans Devanagari', Arial, sans-serif;
          font-size: 16.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.015em;
          color: #0f172a; line-height: 1.15;
        }
        .yn-cl-addr { font-size: 9.2px; color: #334155; line-height: 1.38; margin-top: 1.5px; }
        .yn-cl-head-right { text-align: right; flex-shrink: 0; display: flex; flex-direction: column; align-items: flex-end; gap: 3px; }
        .yn-cl-status {
          background: #0f172a; color: #ffffff; font-size: 9px; font-weight: 800;
          letter-spacing: 0.08em; padding: 3px 9px; border-radius: 3px;
        }
        .yn-cl-copy-tag {
          border: 1.2px solid #0f172a; color: #0f172a; font-size: 8px; font-weight: 800;
          letter-spacing: 0.09em; padding: 1.5px 7px; border-radius: 3px;
        }
        .yn-cl-ref { font-size: 8.6px; color: #334155; font-variant-numeric: tabular-nums; }

        /* Body */
        .yn-cl-body {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 92px;
          gap: 12px;
          align-items: stretch;
          margin-top: 3.5mm;
          flex: 1;
        }
        .yn-cl-main { display: flex; flex-direction: column; justify-content: flex-start; }
        .yn-cl-salute { font-size: 9.8px; color: #1e293b; line-height: 1.4; margin-bottom: 3mm; }
        .yn-cl-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          border: 1.1px solid #cbd5e1;
          border-radius: 5px;
          overflow: hidden;
        }
        .yn-cl-cell {
          padding: 5.5px 8px;
          border-right: 1px solid #e2e8f0;
          border-bottom: 1px solid #e2e8f0;
          font-size: 9.4px;
          line-height: 1.32;
          display: flex;
          align-items: baseline;
          gap: 5px;
          min-width: 0;
        }
        .yn-cl-cell:nth-child(2n) { border-right: none; }
        .yn-cl-cell.span-2 { grid-column: 1 / -1; border-right: none; }
        .yn-cl-grid .yn-cl-cell:last-child { border-bottom: none; }
        .yn-cl-lbl { color: #64748b; font-size: 8.4px; font-weight: 700; white-space: nowrap; flex-shrink: 0; }
        .yn-cl-roll { font-family: 'JetBrains Mono', monospace; font-size: 10px; color: #0f172a; }
        .yn-cl-clamp { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .yn-cl-acad {
          margin-top: 3mm;
          padding: 6px 9px;
          background: #f8fafc;
          border: 1.1px solid #cbd5e1;
          border-radius: 5px;
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 4px 12px;
          font-size: 9.3px;
          line-height: 1.38;
        }
        .yn-cl-acad .span-2 { grid-column: 1 / -1; }
        .yn-cl-muted { color: #475569; font-size: 8.6px; }

        .yn-cl-side { display: flex; flex-direction: column; gap: 7px; align-items: center; justify-content: flex-start; padding-top: 1px; }
        .yn-cl-photo {
          width: 88px; height: 108px; border: 1.4px solid #0f172a; border-radius: 5px;
          background: #f8fafc; display: flex; align-items: center; justify-content: center; overflow: hidden;
        }
        .yn-cl-photo img { width: 100%; height: 100%; object-fit: cover; }
        .yn-cl-photo-ph { font-size: 8.2px; font-weight: 700; color: #64748b; text-align: center; line-height: 1.35; }
        .yn-cl-roll-pill {
          width: 100%; border: 1.3px solid #0f172a; border-radius: 5px; text-align: center; overflow: hidden;
        }
        .yn-cl-rp-lbl { background: #0f172a; color: #fff; font-size: 7.5px; font-weight: 800; padding: 2px 3px; letter-spacing: 0.08em; }
        .yn-cl-rp-val { font-family: 'JetBrains Mono', monospace; font-size: 13px; font-weight: 800; padding: 3.5px 4px; color: #0f172a; }

        /* Fees Strip */
        .yn-cl-fees {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          border: 1.3px solid #0f172a;
          border-radius: 5px;
          margin-top: 3mm;
          background: #f8fafc;
          font-variant-numeric: tabular-nums;
        }
        .yn-cl-fees > div {
          padding: 5px 6px;
          border-right: 1px solid #cbd5e1;
          text-align: center;
          display: flex;
          flex-direction: column;
          gap: 1.5px;
        }
        .yn-cl-fees > div:last-child { border-right: none; }
        .yn-cl-fees span { font-size: 7.5px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.03em; }
        .yn-cl-fees b { font-size: 10.4px; font-weight: 800; color: #0f172a; }
        .yn-cl-fees b.is-paid { color: #065f46; }
        .yn-cl-fees b.is-due { color: #991b1b; }

        /* Footer: QR + Rules + Signatures */
        .yn-cl-foot {
          display: grid;
          grid-template-columns: 142px minmax(0, 1fr) 222px;
          gap: 10px;
          align-items: end;
          margin-top: 3.5mm;
          padding-top: 3.5mm;
          border-top: 1.1px dashed #94a3b8;
        }
        .yn-cl-qr-box { display: flex; align-items: center; gap: 7px; }
        .yn-cl-qr-box img { width: 52px; height: 52px; border: 1px solid #cbd5e1; border-radius: 4px; padding: 1.5px; background: #fff; flex-shrink: 0; }
        .yn-cl-qr-ph {
          width: 52px; height: 52px; border: 1px solid #94a3b8; border-radius: 4px;
          display: flex; align-items: center; justify-content: center; font-size: 9.5px; font-weight: 800; color: #64748b; flex-shrink: 0;
        }
        .yn-cl-qr-title { font-size: 8.3px; font-weight: 800; color: #0f172a; line-height: 1.25; }
        .yn-cl-qr-sub { font-size: 7.4px; color: #64748b; line-height: 1.3; }
        .yn-cl-rules { font-size: 7.8px; color: #334155; line-height: 1.44; }
        .yn-cl-signs { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        .yn-cl-sign { text-align: center; font-size: 7.8px; font-weight: 700; color: #334155; }
        .yn-cl-sign-line { border-bottom: 1.2px solid #0f172a; height: 28px; margin-bottom: 3px; }
      </style>
    `;
  },

  prepareEnrichedRecords(rawRecords, meta = {}) {
    return (Array.isArray(rawRecords) ? rawRecords : []).filter(Boolean).map(stu => {
      const verifyUrl = stu._verifyUrl || meta.trackerUrl || "";
      const qrText = verifyUrl || `${meta.instituteName || "Institute"} | Roll: ${stu.admNo || stu.assignedRollNo || ""} | ${stu.name || ""}`;
      return {
        ...stu,
        _batchTiming: stu._batchTiming || this.resolveBatchTiming(stu, meta.batches),
        _verifyUrl: verifyUrl,
        _qrSrc: stu._qrSrc || this.generateQrDataUrl(qrText)
      };
    });
  },

  async printLetters(records, mode = "single", meta = {}, docTitle = "Admission_Confirmation_Letter") {
    const app = typeof window !== "undefined" ? window.EduSaaS : null;
    if (!app || typeof app.printA4 !== "function") return false;
    const enriched = this.prepareEnrichedRecords(records, meta);
    if (!enriched.length) {
      if (app.toast) app.toast("Print karne ke liye kam se kam 1 student select karein.");
      return false;
    }
    const html = this.getPrintStyles() + this.buildPagesHtml(enriched, mode, meta);
    await app.printA4(html, docTitle);
    return true;
  }
};

if (typeof root !== "undefined") root.YouNexConfirmLetter = YouNexConfirmLetter;
if (typeof module !== "undefined" && module.exports) module.exports = YouNexConfirmLetter;
})(typeof window !== "undefined" ? window : globalThis);
