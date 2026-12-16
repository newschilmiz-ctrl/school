/* ============================================================================
   SIMPLE A4 PHYSICAL ADMISSION FORM GENERATOR & PDF DOWNLOADER
   (modules/admission-form-pdf.js)
   - Available to EVERY Coaching Admin (Core Admissions feature)
   - Clean, ink-friendly, simple single-page A4 Portrait design
   - Supports Blank Walk-in Forms (with optional Course/Batch) & Pre-filled Student Forms
   - Direct 1-click HD PDF download via YouNexPdfEngine + A4 Print fallback
   ============================================================================ */
(function (root) {
  "use strict";

  function esc(str) {
    return String(str ?? "").replace(/[&<>"']/g, function (m) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m];
    });
  }

  function formatDMY(iso) {
    if (!iso) return "";
    const s = String(iso).trim();
    const parts = s.slice(0, 10).split("-");
    if (parts.length === 3 && parts[0].length === 4) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return s;
  }

  function formatINR(num) {
    return "₹" + Number(num || 0).toLocaleString("en-IN");
  }

  function getDefaultSession() {
    const yr = new Date().getFullYear();
    return `${yr}-${String(yr + 1).slice(-2)}`;
  }

  function buildFormData({
    student = null,
    tenantMeta = {},
    session = "",
    presetCourse = "",
    presetBatch = "",
    presetBatchTiming = "",
    presetFee = null,
    mode = null,
    showBrandFooter = true
  } = {}) {
    const hasStudent = Boolean(student && typeof student === "object");
    const resolvedMode = mode || (hasStudent ? "filled" : "blank");
    const isBlank = resolvedMode === "blank" || !hasStudent;

    const instName = String(tenantMeta.name || "Coaching Institute").trim();
    const instCity = String(tenantMeta.city || "").trim();
    const instMobile = String(tenantMeta.mobile || "").trim();
    const instEmail = String(tenantMeta.email || "").trim();
    const instLogo = String(tenantMeta.logoUrl || "").trim();

    if (isBlank) {
      const hasFee = presetFee !== null && presetFee !== "" && Number(presetFee) > 0;
      const totalFeeNum = hasFee ? Math.max(0, Number(presetFee)) : null;
      return {
        mode: "blank",
        isBlank: true,
        session: String(session || getDefaultSession()).trim(),
        formNo: "",
        rollNo: "",
        admDate: "",
        name: "",
        father: "",
        mother: "",
        dob: "",
        gender: "",
        mobile: "",
        parentMobile: "",
        email: "",
        address: "",
        branch: "",
        course: String(presetCourse || "").trim(),
        batch: String(presetBatch || "").trim(),
        batchTiming: String(presetBatchTiming || "").trim(),
        totalFee: totalFeeNum,
        discount: null,
        netFee: totalFeeNum,
        paidFee: null,
        dueFee: null,
        nextFeeDueDate: "",
        photoUrl: "",
        showBrandFooter: Boolean(showBrandFooter),
        institute: {
          name: instName,
          city: instCity,
          mobile: instMobile,
          email: instEmail,
          logoUrl: instLogo
        }
      };
    }

    const rollNo = String(student.admNo || student.assignedRollNo || "").trim();
    const refNo = String(student.onlineRefNo || student.refNo || "").trim();
    const rawTotal = student.totalFee !== undefined && student.totalFee !== ""
      ? Number(student.totalFee)
      : (student.finalFee !== undefined ? Number(student.finalFee) : 0);
    const totalFee = Math.max(0, Number.isFinite(rawTotal) ? rawTotal : 0);
    const rawDiscount = student.discount !== undefined
      ? Number(student.discount)
      : Number(student.discountAmount || 0);
    const discount = Math.max(0, Number.isFinite(rawDiscount) ? rawDiscount : 0);
    const netFee = Math.max(0, totalFee - discount);
    const paidFee = Math.max(0, Number(student.paidFee || 0));
    const dueFee = Math.max(0, netFee - paidFee);

    return {
      mode: "filled",
      isBlank: false,
      session: String(session || getDefaultSession()).trim(),
      formNo: refNo || (rollNo ? `ROLL-${rollNo}` : String(student.id || "")),
      rollNo,
      admDate: formatDMY(student.admDate || student.admissionDate || student.date || ""),
      name: String(student.name || "").trim(),
      father: String(student.father || "").trim(),
      mother: String(student.mother || "").trim(),
      dob: formatDMY(student.dob || ""),
      gender: String(student.gender || "").trim(),
      mobile: String(student.mobile || "").trim(),
      parentMobile: String(student.parentMobile || "").trim(),
      email: String(student.email || "").trim(),
      address: String(student.address || student.city || "").trim(),
      branch: String(student.branch || "Main Branch").trim(),
      course: String(student.course || "").trim(),
      batch: String(student.batch || student.assignedBatch || student.preferredBatch || "").trim(),
      batchTiming: String(student.batchTiming || presetBatchTiming || "").trim(),
      totalFee,
      discount,
      netFee,
      paidFee,
      dueFee,
      nextFeeDueDate: formatDMY(student.nextFeeDueDate || ""),
      photoUrl: String(student.photoUrl || "").trim(),
      showBrandFooter: Boolean(showBrandFooter),
      institute: {
        name: instName,
        city: instCity,
        mobile: instMobile,
        email: instEmail,
        logoUrl: instLogo
      }
    };
  }

  function buildPdfFilename(formData) {
    const clean = (val) => String(val || "")
      .replace(/[^a-zA-Z0-9\s_-]/g, "")
      .trim()
      .replace(/\s+/g, "_");
    if (!formData || formData.isBlank) {
      const inst = clean(formData?.institute?.name || "Coaching") || "Coaching";
      const course = clean(formData?.course || "");
      return `${inst}${course ? "_" + course : ""}_Blank_Admission_Form.pdf`;
    }
    const roll = clean(formData.rollNo);
    const name = clean(formData.name || "Student") || "Student";
    return `${roll ? "Roll_" + roll + "_" : ""}${name}_Admission_Form.pdf`;
  }

  function getFormStyles() {
    return `
      <style>
        .yn-adm-sheet {
          width: 210mm;
          min-height: 295mm;
          background: #ffffff;
          color: #0f172a;
          padding: 11mm 13mm 10mm;
          margin: 0 auto;
          box-sizing: border-box;
          font-family: 'DM Sans', 'Plus Jakarta Sans', 'Noto Sans Devanagari', Arial, sans-serif;
          font-size: 10.5px;
          line-height: 1.42;
          position: relative;
        }
        .yn-adm-sheet * { box-sizing: border-box; }
        .yn-adm-frame {
          border: 1.4px solid #0f172a;
          padding: 9mm 9.5mm 8mm;
          min-height: 273mm;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
        }
        .yn-adm-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding-bottom: 10px;
          border-bottom: 1.5px solid #0f172a;
        }
        .yn-adm-head-left {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
          flex: 1;
        }
        .yn-adm-logo {
          width: 48px;
          height: 48px;
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          object-fit: cover;
          background: #ffffff;
          flex-shrink: 0;
        }
        .yn-adm-logo-fallback {
          width: 48px;
          height: 48px;
          border: 1.4px solid #0f172a;
          border-radius: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 800;
          font-size: 16px;
          color: #0f172a;
          background: #f8fafc;
          flex-shrink: 0;
        }
        .yn-adm-inst-name {
          font-size: 18px;
          font-weight: 800;
          color: #0f172a;
          text-transform: uppercase;
          letter-spacing: 0.02em;
          line-height: 1.18;
        }
        .yn-adm-inst-sub {
          font-size: 10px;
          color: #475569;
          margin-top: 2px;
        }
        .yn-adm-head-meta {
          text-align: right;
          font-size: 9.8px;
          color: #334155;
          flex-shrink: 0;
          border: 1px solid #cbd5e1;
          padding: 5px 9px;
          background: #f8fafc;
          min-width: 148px;
        }
        .yn-adm-head-meta div {
          line-height: 1.5;
          font-variant-numeric: tabular-nums;
        }
        .yn-adm-titlebar {
          margin: 9px 0 10px;
          padding: 5px 10px;
          border-top: 1px solid #0f172a;
          border-bottom: 1px solid #0f172a;
          background: #f8fafc;
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .yn-adm-title-en {
          font-size: 13px;
          font-weight: 800;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #0f172a;
        }
        .yn-adm-title-hi {
          font-size: 11px;
          font-weight: 700;
          color: #334155;
        }
        .yn-adm-top-grid {
          display: flex;
          gap: 12px;
          align-items: stretch;
          margin-bottom: 10px;
        }
        .yn-adm-top-fields {
          flex: 1;
          min-width: 0;
        }
        .yn-adm-photo-box {
          width: 34mm;
          height: 43mm;
          border: 1.2px dashed #475569;
          background: #f8fafc;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 3px;
          text-align: center;
          font-size: 8.8px;
          line-height: 1.3;
          color: #475569;
          padding: 4px;
          flex-shrink: 0;
          overflow: hidden;
        }
        .yn-adm-photo-box.has-img {
          border-style: solid;
          border-color: #0f172a;
          padding: 0;
          background: #ffffff;
        }
        .yn-adm-photo-box img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .yn-adm-sec-title {
          font-size: 10.4px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: #0f172a;
          border-bottom: 1.2px solid #64748b;
          padding-bottom: 4px;
          margin: 14px 0 8px;
        }
        .yn-adm-tbl {
          width: 100%;
          border-collapse: collapse;
          font-variant-numeric: tabular-nums;
        }
        .yn-adm-tbl th,
        .yn-adm-tbl td {
          border: 1px solid #cbd5e1;
          padding: 8.5px 9px;
          vertical-align: middle;
          text-align: left;
          font-size: 10.4px;
        }
        .yn-adm-tbl th {
          background: #f8fafc;
          color: #334155;
          font-weight: 700;
          width: 23%;
          white-space: nowrap;
        }
        .yn-adm-tbl td {
          color: #0f172a;
          font-weight: 600;
          width: 27%;
        }
        .yn-adm-blank-line {
          display: inline-block;
          min-width: 100%;
          min-height: 15px;
          color: #64748b;
          font-weight: 400;
        }
        .yn-adm-decl {
          margin-top: 14px;
          padding: 9px 11px;
          border: 1px solid #cbd5e1;
          background: #f8fafc;
          font-size: 9.8px;
          color: #334155;
          line-height: 1.58;
        }
        .yn-adm-sigs {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          gap: 18px;
          margin-top: 22px;
          padding-top: 14px;
        }
        .yn-adm-sig-col {
          flex: 1;
          text-align: center;
        }
        .yn-adm-sig-line {
          border-top: 1px solid #0f172a;
          padding-top: 4px;
          font-size: 9.6px;
          font-weight: 700;
          color: #0f172a;
        }
        .yn-adm-office {
          margin-top: 10px;
          padding-top: 7px;
          border-top: 1px dashed #64748b;
          font-size: 9.3px;
          color: #334155;
        }
        .yn-adm-office-row {
          display: flex;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 10px;
          margin-top: 4px;
        }
        .yn-adm-foot {
          margin-top: 6px;
          display: flex;
          justify-content: space-between;
          font-size: 8.6px;
          color: #64748b;
        }
        @media print {
          .yn-adm-sheet {
            width: 210mm !important;
            min-height: 295mm !important;
            margin: 0 !important;
            padding: 10mm 12mm 9mm !important;
            box-shadow: none !important;
          }
        }
      </style>
    `;
  }

  function cellVal(val, blankPlaceholder = "") {
    const s = String(val ?? "").trim();
    if (s) return esc(s);
    return `<span class="yn-adm-blank-line">${esc(blankPlaceholder)}</span>`;
  }

  function genderCheckboxes(genderVal) {
    const g = String(genderVal || "").trim().toLowerCase();
    const box = (label, key) => {
      const checked = g === key;
      return `<span style="display:inline-flex;align-items:center;gap:3px;margin-right:10px;font-weight:${checked ? "700" : "500"};">${checked ? "☑" : "☐"} ${label}</span>`;
    };
    return `${box("Male", "male")}${box("Female", "female")}${box("Other", "other")}`;
  }

  function buildAdmissionFormHtml(formData) {
    const d = formData || buildFormData({});
    const inst = d.institute || {};
    const initials = (inst.name || "YN").trim().split(/\s+/).slice(0, 2).map(w => w[0] || "").join("").toUpperCase() || "YN";
    const logoHtml = inst.logoUrl
      ? `<img src="${esc(inst.logoUrl)}" alt="Logo" class="yn-adm-logo" crossorigin="anonymous" referrerpolicy="no-referrer" onerror="this.style.display='none';" />`
      : `<div class="yn-adm-logo-fallback">${esc(initials)}</div>`;

    const metaParts = [inst.city, inst.mobile ? `Mob: ${inst.mobile}` : "", inst.email].filter(Boolean);
    const hasPhoto = Boolean(!d.isBlank && d.photoUrl);
    const photoBlock = hasPhoto
      ? `<div class="yn-adm-photo-box has-img"><img src="${esc(d.photoUrl)}" alt="${esc(d.name || "Student")}" crossorigin="anonymous" referrerpolicy="no-referrer" onerror="this.parentElement.classList.remove('has-img');this.parentElement.innerHTML='Paste Recent Passport Photo';" /></div>`
      : `<div class="yn-adm-photo-box">Paste Recent<br/>Passport Size<br/>Photo<br/><span style="font-size:8px;color:#64748b;">(3.5 × 4.5 cm)</span></div>`;

    const batchDisplay = d.batch
      ? `${d.batch}${d.batchTiming ? ` (${d.batchTiming})` : ""}`
      : "";

    const styleHtml = getFormStyles();
    const bodyHtml = `
      <div class="yn-pdf-sheet yn-adm-sheet" data-form-mode="${esc(d.mode)}">
        <div class="yn-adm-frame">
          <div>
            <!-- 1. Institute Header -->
            <div class="yn-adm-head">
              <div class="yn-adm-head-left">
                ${logoHtml}
                <div style="min-width:0;">
                  <div class="yn-adm-inst-name">${esc(inst.name || "Coaching Institute")}</div>
                  ${metaParts.length ? `<div class="yn-adm-inst-sub">${esc(metaParts.join(" · "))}</div>` : ""}
                </div>
              </div>
              <div class="yn-adm-head-meta">
                <div><b>Session:</b> ${esc(d.session)}</div>
                <div><b>Roll / Form No:</b> ${d.rollNo ? esc(d.rollNo) : "____________"}</div>
                <div><b>Adm. Date:</b> ${d.admDate ? esc(d.admDate) : "___ / ___ / 20___"}</div>
              </div>
            </div>

            <!-- 2. Simple Form Title Strip -->
            <div class="yn-adm-titlebar">
              <span class="yn-adm-title-en">Student Admission Form</span>
              <span class="yn-adm-title-hi">प्रवेश आवेदन पत्र</span>
            </div>

            <!-- 3. Student Identity & Photo Box -->
            <div class="yn-adm-top-grid">
              <div class="yn-adm-top-fields">
                <table class="yn-adm-tbl">
                  <tbody>
                    <tr>
                      <th style="width:28%;">1. Student Name</th>
                      <td colspan="3">${cellVal(d.name)}</td>
                    </tr>
                    <tr>
                      <th>2. Father's Name</th>
                      <td colspan="3">${cellVal(d.father)}</td>
                    </tr>
                    <tr>
                      <th>3. Mother's Name</th>
                      <td colspan="3">${cellVal(d.mother)}</td>
                    </tr>
                    <tr>
                      <th>4. Date of Birth</th>
                      <td style="width:24%;">${cellVal(d.dob, "DD / MM / YYYY")}</td>
                      <th style="width:16%;">5. Gender</th>
                      <td style="width:32%;">${genderCheckboxes(d.gender)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              ${photoBlock}
            </div>

            <!-- 4. Contact & Address Details -->
            <div class="yn-adm-sec-title">Contact &amp; Residential Details</div>
            <table class="yn-adm-tbl">
              <tbody>
                <tr>
                  <th>6. Student Mobile</th>
                  <td>${cellVal(d.mobile)}</td>
                  <th>7. Parent Mobile</th>
                  <td>${cellVal(d.parentMobile)}</td>
                </tr>
                <tr>
                  <th>8. Email Address</th>
                  <td>${cellVal(d.email)}</td>
                  <th>9. Branch / Center</th>
                  <td>${cellVal(d.isBlank ? "" : d.branch)}</td>
                </tr>
                <tr>
                  <th>10. Full Address</th>
                  <td colspan="3" style="height:48px;vertical-align:top;">${cellVal(d.address)}</td>
                </tr>
              </tbody>
            </table>

            <!-- 5. Course, Batch & Fee Structure -->
            <div class="yn-adm-sec-title">Course, Batch &amp; Fee Particulars</div>
            <table class="yn-adm-tbl">
              <tbody>
                <tr>
                  <th>11. Course / Class</th>
                  <td>${cellVal(d.course)}</td>
                  <th>12. Batch / Timing</th>
                  <td>${cellVal(batchDisplay)}</td>
                </tr>
                <tr>
                  <th>13. Total Course Fee</th>
                  <td>${d.totalFee !== null ? formatINR(d.totalFee) : cellVal("", "₹")}</td>
                  <th>14. Discount / Concession</th>
                  <td>${d.discount !== null ? formatINR(d.discount) : cellVal("", "₹")}</td>
                </tr>
                <tr>
                  <th>15. Net Payable Fee</th>
                  <td>${d.netFee !== null ? formatINR(d.netFee) : cellVal("", "₹")}</td>
                  <th>16. Amount Paid</th>
                  <td>${d.paidFee !== null ? formatINR(d.paidFee) : cellVal("", "₹")}</td>
                </tr>
                <tr>
                  <th>17. Balance Due</th>
                  <td>${d.dueFee !== null ? formatINR(d.dueFee) : cellVal("", "₹")}</td>
                  <th>18. Next Due Date</th>
                  <td>${cellVal(d.nextFeeDueDate, "DD / MM / YYYY")}</td>
                </tr>
              </tbody>
            </table>

            <!-- 6. Simple Declaration -->
            <div class="yn-adm-decl">
              <b>Declaration:</b> I hereby declare that all information given above is true and correct to the best of my knowledge. I agree to follow the rules, attendance discipline, and fee schedule of <b>${esc(inst.name || "the institute")}</b>.
            </div>
          </div>

          <div>
            <!-- 7. Signatures -->
            <div class="yn-adm-sigs">
              <div class="yn-adm-sig-col">
                <div class="yn-adm-sig-line">Signature of Student</div>
              </div>
              <div class="yn-adm-sig-col">
                <div class="yn-adm-sig-line">Signature of Parent / Guardian</div>
              </div>
              <div class="yn-adm-sig-col">
                <div class="yn-adm-sig-line">Director / Authorised Signatory</div>
              </div>
            </div>

            <!-- 8. For Office Use Only -->
            <div class="yn-adm-office">
              <div><b>FOR OFFICE USE ONLY:</b></div>
              <div class="yn-adm-office-row">
                <span>Documents Attached: ☐ Aadhaar / ID Proof &nbsp;&nbsp; ☐ 2 Passport Photos &nbsp;&nbsp; ☐ Marksheet Copy</span>
                <span>Receipt No.: ________________</span>
              </div>
              <div class="yn-adm-office-row" style="margin-top:7px;">
                <span>Admitted By: ________________________</span>
                <span>Form Ref: ${d.formNo ? esc(d.formNo) : "________________"}</span>
                <span>Office Seal &amp; Date: ________________</span>
              </div>
              ${d.showBrandFooter ? `
                <div class="yn-adm-foot">
                  <span>Official Admission Record · ${esc(inst.name || "Coaching Institute")}</span>
                  <span>Powered by You Nex</span>
                </div>
              ` : ""}
            </div>
          </div>
        </div>
      </div>
    `;

    return { styleHtml, bodyHtml };
  }

  /* =========================================================================
     BROWSER UI CONTROLLER (window.AdmissionFormPdf)
     ========================================================================= */
  const AdmissionFormPdf = {
    esc,
    formatDMY,
    formatINR,
    getDefaultSession,
    buildFormData,
    buildPdfFilename,
    buildAdmissionFormHtml,

    _state: {
      mode: "blank",       // "blank" | "student"
      selectedId: "",      // student id or "ADM:<refNo>"
      session: getDefaultSession(),
      presetCourse: "",
      presetBatch: ""
    },

    _resolveRecord(recordOrId) {
      if (!recordOrId) return null;
      if (typeof recordOrId === "object") return recordOrId;
      const key = String(recordOrId);
      if (key.startsWith("ADM:")) {
        const refNo = key.slice(4);
        const adm = (window.EduSaaS?.data?.onlineAdmissions || {})[refNo];
        return adm ? { ...adm, refNo: adm.refNo || refNo } : null;
      }
      return (window.EduSaaS?.data?.students || {})[key] || null;
    },

    _collectFormDataFromState(overrideRecord = null) {
      const app = window.EduSaaS;
      if (!app) return buildFormData({});
      const tenantMeta = app.tenantMeta || {};
      const showBrandFooter = !(window.YouNexDB && window.YouNexDB.isWhiteLabelTenant(tenantMeta));
      const batches = Object.values(app.data?.batches || {});
      const courses = Object.values(app.data?.courses || {});

      if (overrideRecord) {
        const bObj = batches.find(b => b.name === (overrideRecord.batch || overrideRecord.assignedBatch || overrideRecord.preferredBatch));
        return buildFormData({
          student: overrideRecord,
          tenantMeta,
          session: this._state.session,
          presetBatchTiming: bObj?.timing || "",
          mode: "filled",
          showBrandFooter
        });
      }

      if (this._state.mode === "student" && this._state.selectedId) {
        const rec = this._resolveRecord(this._state.selectedId);
        if (rec) {
          const bObj = batches.find(b => b.name === (rec.batch || rec.assignedBatch || rec.preferredBatch));
          return buildFormData({
            student: rec,
            tenantMeta,
            session: this._state.session,
            presetBatchTiming: bObj?.timing || "",
            mode: "filled",
            showBrandFooter
          });
        }
      }

      const courseObj = this._state.presetCourse ? courses.find(c => c.name === this._state.presetCourse) : null;
      const batchObj = this._state.presetBatch ? batches.find(b => b.name === this._state.presetBatch) : null;
      return buildFormData({
        student: null,
        tenantMeta,
        session: this._state.session,
        presetCourse: this._state.presetCourse,
        presetBatch: this._state.presetBatch,
        presetBatchTiming: batchObj?.timing || "",
        presetFee: courseObj ? Number(courseObj.fee || 0) : null,
        mode: "blank",
        showBrandFooter
      });
    },

    async downloadPdf(recordOrId = null) {
      const rec = recordOrId ? this._resolveRecord(recordOrId) : null;
      const formData = this._collectFormDataFromState(rec);
      const { styleHtml, bodyHtml } = buildAdmissionFormHtml(formData);
      const filename = buildPdfFilename(formData);

      if (window.YouNexPdfEngine && typeof window.YouNexPdfEngine.downloadHtmlSheetsAsPdf === "function") {
        return await window.YouNexPdfEngine.downloadHtmlSheetsAsPdf({
          styleHtml,
          bodyHtml,
          filename,
          orientation: "portrait",
          sheetSelector: ".yn-adm-sheet",
          marginMm: 0,
          scale: 2.8,
          loaderLabel: formData.isBlank
            ? "Generating Blank Physical Admission Form PDF..."
            : `Generating Admission Form PDF (${formData.name || "Student"})...`,
          fallbackPrint: true
        });
      }

      if (window.EduSaaS?.printA4) {
        window.EduSaaS.printA4(styleHtml + bodyHtml, filename.replace(/\.pdf$/i, ""));
        return true;
      }
      return false;
    },

    printForm(recordOrId = null) {
      const rec = recordOrId ? this._resolveRecord(recordOrId) : null;
      const formData = this._collectFormDataFromState(rec);
      const { styleHtml, bodyHtml } = buildAdmissionFormHtml(formData);
      const title = buildPdfFilename(formData).replace(/\.pdf$/i, "");
      if (window.EduSaaS?.printA4) {
        window.EduSaaS.printA4(styleHtml + bodyHtml, title);
      }
    },

    openModal(recordOrId = "") {
      const app = window.EduSaaS;
      if (!app) return;

      if (recordOrId) {
        this._state.mode = "student";
        this._state.selectedId = typeof recordOrId === "object"
          ? (recordOrId.id || (recordOrId.refNo ? `ADM:${recordOrId.refNo}` : ""))
          : String(recordOrId);
      } else {
        this._state.mode = "blank";
        this._state.selectedId = "";
      }

      this._renderModal();
    },

    _renderModal() {
      const app = window.EduSaaS;
      if (!app) return;

      const students = Object.values(app.data?.students || {})
        .filter(s => s.status !== "Archived")
        .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
      const onlineAdms = Object.values(app.data?.onlineAdmissions || {})
        .filter(a => a.status !== "Rejected")
        .sort((a, b) => Number(b.ts || 0) - Number(a.ts || 0));
      const courses = Object.values(app.data?.courses || {});
      const batches = Object.values(app.data?.batches || {});

      if (this._state.mode === "student" && !this._state.selectedId) {
        this._state.selectedId = students[0]?.id || (onlineAdms[0] ? `ADM:${onlineAdms[0].refNo || onlineAdms[0].id}` : "");
      }

      const formData = this._collectFormDataFromState();
      const { styleHtml, bodyHtml } = buildAdmissionFormHtml(formData);

      const modalBody = `
        <div style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <div class="seg-bar">
              <button type="button" class="seg-pill ${this._state.mode === "blank" ? "active" : ""}"
                onclick="AdmissionFormPdf._state.mode='blank';AdmissionFormPdf._renderModal()">
                Blank Walk-in Form
              </button>
              <button type="button" class="seg-pill ${this._state.mode === "student" ? "active" : ""}"
                onclick="AdmissionFormPdf._state.mode='student';AdmissionFormPdf._renderModal()">
                Pre-filled Student Form
              </button>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" onclick="AdmissionFormPdf.printForm()">
                <span class="material-icons-round">print</span> Print A4
              </button>
              <button type="button" class="btn btn-primary btn-sm" onclick="AdmissionFormPdf.downloadPdf()">
                <span class="material-icons-round">download</span> Download Form PDF
              </button>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;margin-bottom:0;">
            ${this._state.mode === "student" ? `
              <div class="form-group" style="margin-bottom:0;">
                <label>Select Student / Online Applicant</label>
                <select id="admPdfStuSelect" onchange="AdmissionFormPdf._state.selectedId=this.value;AdmissionFormPdf._renderModal()">
                  ${students.length ? `<optgroup label="Enrolled Students (${students.length})">${students.map(s => `<option value="${esc(s.id)}" ${this._state.selectedId === s.id ? "selected" : ""}>Roll ${esc(s.admNo)} — ${esc(s.name)} (${esc(s.course || "")})</option>`).join("")}</optgroup>` : ""}
                  ${onlineAdms.length ? `<optgroup label="Online Admission Forms (${onlineAdms.length})">${onlineAdms.map(a => {
                    const key = `ADM:${a.refNo || a.id}`;
                    return `<option value="${esc(key)}" ${this._state.selectedId === key ? "selected" : ""}>${esc(a.refNo || a.id)} — ${esc(a.name)} (${esc(a.status || "Pending")})</option>`;
                  }).join("")}</optgroup>` : ""}
                  ${!students.length && !onlineAdms.length ? `<option value="">No students available yet</option>` : ""}
                </select>
              </div>
            ` : `
              <div class="form-group" style="margin-bottom:0;">
                <label>Pre-fill Course (Optional)</label>
                <select id="admPdfCourseSelect" onchange="AdmissionFormPdf._state.presetCourse=this.value;AdmissionFormPdf._renderModal()">
                  <option value="">-- Completely Blank (Handwrite) --</option>
                  ${courses.map(c => `<option value="${esc(c.name)}" ${this._state.presetCourse === c.name ? "selected" : ""}>${esc(c.name)} (₹${Number(c.fee || 0).toLocaleString("en-IN")})</option>`).join("")}
                </select>
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label>Pre-fill Batch (Optional)</label>
                <select id="admPdfBatchSelect" onchange="AdmissionFormPdf._state.presetBatch=this.value;AdmissionFormPdf._renderModal()">
                  <option value="">-- Blank Batch Line --</option>
                  ${batches.map(b => `<option value="${esc(b.name)}" ${this._state.presetBatch === b.name ? "selected" : ""}>${esc(b.name)}${b.timing ? ` (${esc(b.timing)})` : ""}</option>`).join("")}
                </select>
              </div>
            `}
            <div class="form-group" style="margin-bottom:0;">
              <label>Academic Session</label>
              <input class="input" id="admPdfSessionInput" value="${esc(this._state.session)}"
                onchange="AdmissionFormPdf._state.session=this.value.trim()||AdmissionFormPdf.getDefaultSession();AdmissionFormPdf._renderModal()" />
            </div>
          </div>

          <div style="background:#f1f5f9;border:1px solid var(--border);border-radius:10px;padding:12px;max-height:60vh;overflow:auto;">
            <div style="font-size:11.5px;color:var(--muted);margin-bottom:8px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;">
              <span>A4 Physical Admission Form Preview (1 Page · Simple Ink-Friendly Layout)</span>
              <span>${formData.isBlank ? "Ready for Walk-in Distribution" : `Student: ${esc(formData.name || "-")}`}</span>
            </div>
            <div id="admFormPreviewStage" style="overflow-x:auto;">
              ${styleHtml}
              <div style="box-shadow:0 4px 16px rgba(15,23,42,0.10);width:210mm;margin:0 auto;background:#fff;">
                ${bodyHtml}
              </div>
            </div>
          </div>
        </div>
      `;

      app.modal("Physical Student Admission Form (A4 PDF)", modalBody, "860px");
    }
  };

  if (typeof window !== "undefined") {
    window.AdmissionFormPdf = AdmissionFormPdf;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      esc,
      formatDMY,
      formatINR,
      getDefaultSession,
      buildFormData,
      buildPdfFilename,
      buildAdmissionFormHtml,
      AdmissionFormPdf
    };
  }
})(typeof window !== "undefined" ? window : globalThis);
