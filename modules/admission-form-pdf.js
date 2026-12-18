/* ============================================================================
   SIMPLE A4 PHYSICAL ADMISSION FORM GENERATOR & PDF DOWNLOADER
   (modules/admission-form-pdf.js)
   - Available to EVERY Coaching Admin (Core Admissions feature)
   - Ink-friendly, single-page A4 Portrait design matching physical application form:
     * Outer dark-slate frame + Coaching header + ADMISSION / REGISTRATION APPLICATION FORM
     * Form No & Date + Fields 1–4 alongside PASSPORT photo box
     * 10-digit Mobile & Parents Mobile boxes + DD/MM/YYYY DOB boxes + underline Father/Mother/Address
     * Course-synced 3-column Subjects Select checkbox grid (dynamic per Course!)
     * Declaration, Date/Place, Applicant & Parent Signatures, FOR OFFICE USE ONLY bar
   ============================================================================ */
(function (root) {
  "use strict";

  const DEFAULT_SUBJECT_FALLBACK = [
    "Physics", "Mathematics", "Chemistry",
    "Biology", "Computer Science", "English",
    "Hindi", "History", "Economics",
    "Geography", "Political Science", "Accountancy",
    "Business Studies", "Environmental Sci.", "General Studies"
  ];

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
    return `${yr} - ${yr + 1}`;
  }

  function parseSelectedSubjects(raw) {
    const list = Array.isArray(raw)
      ? raw
      : String(raw || "").split(",");
    const seen = new Set();
    const out = [];
    list.forEach((item) => {
      const clean = String(item || "").trim();
      const key = clean.toLowerCase();
      if (clean && !seen.has(key)) {
        seen.add(key);
        out.push(clean);
      }
    });
    return out;
  }

  function getSubjectsForCourse(courseName = "", coursesSource = {}, batchesSource = {}) {
    const courses = Array.isArray(coursesSource) ? coursesSource : Object.values(coursesSource || {});
    const batches = Array.isArray(batchesSource) ? batchesSource : Object.values(batchesSource || {});
    const targetName = String(courseName || "").trim().toLowerCase();

    const seen = new Set();
    const collected = [];
    const addList = (arr) => {
      parseSelectedSubjects(arr).forEach((s) => {
        const key = s.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          collected.push(s);
        }
      });
    };

    if (targetName) {
      const matchedCourse = courses.find(c => String(c?.name || "").trim().toLowerCase() === targetName);
      if (matchedCourse) {
        addList(Array.isArray(matchedCourse.subjectsList) && matchedCourse.subjectsList.length ? matchedCourse.subjectsList : matchedCourse.subjects);
      }
      // If course doesn't list subjects, check matching batches for that course
      if (!collected.length) {
        batches
          .filter(b => String(b?.course || "").trim().toLowerCase() === targetName)
          .forEach(b => addList(Array.isArray(b?.subjectsList) && b.subjectsList.length ? b.subjectsList : b?.subjects));
      }
    }

    // If blank general form (no specific course chosen) or course has no configured subjects, pool institute subjects
    if (!collected.length) {
      courses.forEach(c => addList(Array.isArray(c?.subjectsList) && c.subjectsList.length ? c.subjectsList : c?.subjects));
      batches.forEach(b => addList(Array.isArray(b?.subjectsList) && b.subjectsList.length ? b.subjectsList : b?.subjects));
    }

    return collected.length ? collected : DEFAULT_SUBJECT_FALLBACK.slice();
  }

  function splitDigits(value, length = 10) {
    const digits = String(value || "").replace(/\D/g, "");
    const sliced = digits.length > length ? digits.slice(-length) : digits;
    const arr = new Array(length).fill("");
    for (let i = 0; i < sliced.length && i < length; i++) {
      arr[i] = sliced[i];
    }
    return arr;
  }

  function splitDobParts(isoOrStr) {
    const formatted = formatDMY(isoOrStr);
    const digits = formatted.replace(/\D/g, "");
    if (digits.length === 8) {
      return {
        dd: [digits[0], digits[1]],
        mm: [digits[2], digits[3]],
        yyyy: [digits[4], digits[5], digits[6], digits[7]]
      };
    }
    return {
      dd: ["", ""],
      mm: ["", ""],
      yyyy: ["", "", "", ""]
    };
  }

  function buildFormData({
    student = null,
    tenantMeta = {},
    courses = {},
    batches = {},
    session = "",
    presetCourse = "",
    presetBatch = "",
    presetBatchTiming = "",
    presetFee = null,
    presetSubjects = null,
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
      const courseStr = String(presetCourse || "").trim();
      const courseSubjects = getSubjectsForCourse(courseStr, courses, batches);
      const selectedSubjects = presetSubjects !== null
        ? parseSelectedSubjects(presetSubjects)
        : [];
      const unionSubjects = [...courseSubjects];
      selectedSubjects.forEach((s) => {
        if (!unionSubjects.some(x => x.toLowerCase() === s.toLowerCase())) unionSubjects.push(s);
      });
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
        course: courseStr,
        batch: String(presetBatch || "").trim(),
        batchTiming: String(presetBatchTiming || "").trim(),
        availableSubjects: unionSubjects,
        selectedSubjects,
        totalFee: totalFeeNum,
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
    const courseStr = String(student.course || presetCourse || "").trim();
    const courseSubjects = getSubjectsForCourse(courseStr, courses, batches);

    let studentSelected = [];
    if (Array.isArray(student.selectedSubjects) && student.selectedSubjects.length) {
      studentSelected = parseSelectedSubjects(student.selectedSubjects);
    } else if (Array.isArray(student.subjectsList) && student.subjectsList.length) {
      studentSelected = parseSelectedSubjects(student.subjectsList);
    } else if (typeof student.subjects === "string" && student.subjects.trim()) {
      studentSelected = parseSelectedSubjects(student.subjects);
    } else if (Array.isArray(presetSubjects) && presetSubjects.length) {
      studentSelected = parseSelectedSubjects(presetSubjects);
    } else {
      // Legacy student without explicit subject selection defaults to all subjects of their enrolled course
      studentSelected = courseSubjects.slice();
    }

    const unionSubjects = [...courseSubjects];
    studentSelected.forEach((s) => {
      if (!unionSubjects.some(x => x.toLowerCase() === s.toLowerCase())) unionSubjects.push(s);
    });

    const rawTotal = student.totalFee !== undefined && student.totalFee !== ""
      ? Number(student.totalFee)
      : (student.finalFee !== undefined ? Number(student.finalFee) : 0);
    const totalFee = Math.max(0, Number.isFinite(rawTotal) ? rawTotal : 0);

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
      dob: student.dob || "",
      gender: String(student.gender || "").trim(),
      mobile: String(student.mobile || "").trim(),
      parentMobile: String(student.parentMobile || "").trim(),
      email: String(student.email || "").trim(),
      address: String(student.address || student.city || "").trim(),
      branch: String(student.branch || "Main Branch").trim(),
      course: courseStr,
      batch: String(student.batch || student.assignedBatch || student.preferredBatch || "").trim(),
      batchTiming: String(student.batchTiming || presetBatchTiming || "").trim(),
      availableSubjects: unionSubjects,
      selectedSubjects: studentSelected,
      photoUrl: String(student.photoUrl || "").trim(),
      totalFee,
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
          padding: 8mm 10mm 8mm;
          margin: 0 auto;
          box-sizing: border-box;
          font-family: 'DM Sans', 'Plus Jakarta Sans', 'Noto Sans Devanagari', Arial, sans-serif;
          font-size: 11px;
          line-height: 1.38;
          position: relative;
        }
        .yn-adm-sheet * { box-sizing: border-box; }
        .yn-adm-frame {
          border: 1.8px solid #1e293b;
          padding: 7mm 8.5mm 6.5mm;
          min-height: 278mm;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          background: #ffffff;
        }
        .yn-adm-brand-strip {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding-bottom: 6px;
          margin-bottom: 7px;
          border-bottom: 1px solid #cbd5e1;
        }
        .yn-adm-brand-left {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
        }
        .yn-adm-logo {
          width: 34px;
          height: 34px;
          border: 1px solid #cbd5e1;
          border-radius: 5px;
          object-fit: cover;
          background: #ffffff;
          flex-shrink: 0;
        }
        .yn-adm-logo-fallback {
          width: 34px;
          height: 34px;
          border: 1.4px solid #1e293b;
          border-radius: 5px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 800;
          font-size: 13px;
          color: #1e293b;
          background: #f8fafc;
          flex-shrink: 0;
        }
        .yn-adm-inst-name {
          font-size: 13px;
          font-weight: 800;
          color: #0f172a;
          text-transform: uppercase;
          letter-spacing: 0.03em;
          line-height: 1.15;
        }
        .yn-adm-inst-sub {
          font-size: 9.2px;
          color: #475569;
          margin-top: 1px;
        }
        .yn-adm-course-badge {
          font-size: 9.5px;
          font-weight: 700;
          color: #1e293b;
          border: 1px solid #94a3b8;
          padding: 3px 8px;
          background: #f8fafc;
          white-space: nowrap;
        }
        .yn-adm-title-block {
          text-align: center;
          margin: 2px 0 8px;
        }
        .yn-adm-main-title {
          font-size: 16.5px;
          font-weight: 800;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          color: #0f172a;
          line-height: 1.2;
        }
        .yn-adm-acad-year {
          font-size: 12px;
          font-weight: 600;
          color: #1e293b;
          margin-top: 2px;
        }
        .yn-adm-meta-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 11px;
          font-weight: 600;
          color: #0f172a;
          margin: 6px 0 10px;
          font-variant-numeric: tabular-nums;
        }
        .yn-adm-top-grid {
          display: flex;
          gap: 14px;
          align-items: flex-start;
          margin-bottom: 10px;
        }
        .yn-adm-top-fields {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 9px;
        }
        .yn-adm-field-row {
          display: flex;
          align-items: center;
          gap: 7px;
          min-height: 24px;
        }
        .yn-adm-lbl {
          font-size: 11.2px;
          font-weight: 700;
          color: #0f172a;
          white-space: nowrap;
          flex-shrink: 0;
        }
        .yn-adm-input-box {
          flex: 1;
          min-height: 23px;
          border: 1.1px solid #475569;
          background: #ffffff;
          padding: 3px 8px;
          font-size: 11.2px;
          font-weight: 600;
          color: #0f172a;
          display: flex;
          align-items: center;
        }
        .yn-adm-digit-row {
          display: inline-flex;
          align-items: center;
          gap: 0;
          flex-wrap: nowrap;
        }
        .yn-adm-dbox {
          width: 21px;
          height: 23px;
          border: 1.1px solid #475569;
          border-right: none;
          background: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 11.2px;
          font-weight: 700;
          color: #0f172a;
          font-variant-numeric: tabular-nums;
        }
        .yn-adm-dbox:last-child {
          border-right: 1.1px solid #475569;
        }
        .yn-adm-dbox.gap-after {
          border-right: 1.1px solid #475569;
        }
        .yn-adm-hint {
          font-size: 10px;
          color: #334155;
          margin-left: 6px;
          white-space: nowrap;
        }
        .yn-adm-photo-box {
          width: 34mm;
          height: 41mm;
          border: 1.2px dashed #475569;
          background: #f8fafc;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 4px;
          text-align: center;
          font-size: 9.5px;
          line-height: 1.3;
          color: #334155;
          padding: 6px;
          flex-shrink: 0;
          overflow: hidden;
        }
        .yn-adm-photo-box.has-img {
          border-style: solid;
          border-color: #1e293b;
          padding: 0;
          background: #ffffff;
        }
        .yn-adm-photo-box img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .yn-adm-line-stack {
          display: flex;
          flex-direction: column;
          gap: 10px;
          margin-bottom: 12px;
        }
        .yn-adm-line-row {
          display: flex;
          align-items: flex-end;
          gap: 8px;
          min-height: 22px;
        }
        .yn-adm-underline {
          flex: 1;
          border-bottom: 1.15px solid #1e293b;
          min-height: 19px;
          padding: 0 4px 2px;
          font-size: 11.2px;
          font-weight: 600;
          color: #0f172a;
        }
        .yn-adm-gender-wrap {
          display: inline-flex;
          align-items: center;
          gap: 18px;
          font-size: 11.2px;
          color: #0f172a;
          padding-bottom: 1px;
        }
        .yn-adm-chk-item {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-weight: 600;
        }
        .yn-adm-sq {
          width: 13px;
          height: 13px;
          border: 1.25px solid #1e293b;
          background: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-size: 10px;
          font-weight: 800;
          line-height: 1;
          color: #0f172a;
          flex-shrink: 0;
        }
        .yn-adm-sq.checked {
          background: #0f172a;
          color: #ffffff;
        }
        .yn-adm-addr-wrap {
          display: flex;
          flex-direction: column;
          gap: 9px;
        }
        .yn-adm-sub-section {
          margin-top: 8px;
        }
        .yn-adm-sub-head {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 8px;
          flex-wrap: wrap;
          margin-bottom: 5px;
        }
        .yn-adm-sub-title {
          font-size: 12.5px;
          font-weight: 800;
          color: #0f172a;
        }
        .yn-adm-sub-caption {
          font-size: 10.2px;
          color: #334155;
          margin-bottom: 5px;
        }
        .yn-adm-sub-table {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
        }
        .yn-adm-sub-table td {
          width: 33.333%;
          border: 1.1px solid #475569;
          padding: 5.5px 8px;
          font-size: 10.6px;
          color: #0f172a;
          vertical-align: middle;
          background: #ffffff;
        }
        .yn-adm-sub-cell {
          display: flex;
          align-items: center;
          gap: 7px;
          min-height: 15px;
        }
        .yn-adm-sub-name {
          font-weight: 600;
          line-height: 1.25;
          word-break: break-word;
        }
        .yn-adm-decl {
          margin-top: 10px;
          font-size: 10px;
          color: #1e293b;
          line-height: 1.42;
        }
        .yn-adm-sign-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 16px 26px;
          margin-top: 14px;
          font-size: 10.5px;
          font-weight: 600;
          color: #0f172a;
        }
        .yn-adm-sign-row {
          display: flex;
          align-items: flex-end;
          gap: 6px;
        }
        .yn-adm-sign-line {
          flex: 1;
          border-bottom: 1.1px solid #1e293b;
          min-height: 16px;
          padding: 0 3px 1px;
          font-size: 10.2px;
          font-weight: 600;
        }
        .yn-adm-office {
          margin-top: 12px;
          padding-top: 7px;
          border-top: 1px solid #cbd5e1;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
          font-size: 10px;
          color: #0f172a;
          font-weight: 600;
        }
        .yn-adm-foot {
          margin-top: 5px;
          display: flex;
          justify-content: space-between;
          font-size: 8.5px;
          color: #64748b;
        }
        @media print {
          .yn-adm-sheet {
            width: 210mm !important;
            min-height: 295mm !important;
            margin: 0 !important;
            padding: 8mm 10mm !important;
            box-shadow: none !important;
          }
        }
      </style>
    `;
  }

  function renderCheckboxSquare(checked) {
    return `<span class="yn-adm-sq ${checked ? "checked" : ""}">${checked ? "✓" : ""}</span>`;
  }

  function renderDigitBoxes(value, count = 10) {
    const digits = splitDigits(value, count);
    return `<div class="yn-adm-digit-row">${digits.map(d => `<span class="yn-adm-dbox">${esc(d)}</span>`).join("")}</div>`;
  }

  function renderDobBoxes(dobVal) {
    const { dd, mm, yyyy } = splitDobParts(dobVal);
    return `
      <span class="yn-adm-digit-row" data-dob-boxes="1">
        <span class="yn-adm-dbox">${esc(dd[0] || "")}</span>
        <span class="yn-adm-dbox gap-after">${esc(dd[1] || "")}</span>
      </span>
      <span style="margin:0 4px;font-weight:700;">/</span>
      <span class="yn-adm-digit-row">
        <span class="yn-adm-dbox">${esc(mm[0] || "")}</span>
        <span class="yn-adm-dbox gap-after">${esc(mm[1] || "")}</span>
      </span>
      <span style="margin:0 4px;font-weight:700;">/</span>
      <span class="yn-adm-digit-row">
        <span class="yn-adm-dbox">${esc(yyyy[0] || "")}</span>
        <span class="yn-adm-dbox">${esc(yyyy[1] || "")}</span>
        <span class="yn-adm-dbox">${esc(yyyy[2] || "")}</span>
        <span class="yn-adm-dbox">${esc(yyyy[3] || "")}</span>
      </span>
    `;
  }

  function splitAddressTwoLines(addr) {
    const text = String(addr || "").trim();
    if (!text) return ["", ""];
    if (text.length <= 54) return [text, ""];
    const breakIdx = text.lastIndexOf(" ", 54);
    const splitAt = breakIdx > 24 ? breakIdx : 54;
    return [text.slice(0, splitAt).trim(), text.slice(splitAt).trim()];
  }

  function buildSubjectsGridHtml(availableSubjects = [], selectedSubjects = []) {
    const list = Array.isArray(availableSubjects) && availableSubjects.length
      ? availableSubjects
      : DEFAULT_SUBJECT_FALLBACK;
    const selectedSet = new Set(parseSelectedSubjects(selectedSubjects).map(s => s.toLowerCase()));

    const rows = [];
    for (let i = 0; i < list.length; i += 3) {
      const cells = [];
      for (let col = 0; col < 3; col++) {
        const subName = list[i + col];
        if (subName) {
          const isChecked = selectedSet.has(subName.toLowerCase());
          cells.push(`
            <td>
              <div class="yn-adm-sub-cell" data-subject-cell="${esc(subName)}" data-checked="${isChecked ? "1" : "0"}">
                ${renderCheckboxSquare(isChecked)}
                <span class="yn-adm-sub-name">${esc(subName)}</span>
              </div>
            </td>
          `);
        } else {
          cells.push(`<td></td>`);
        }
      }
      rows.push(`<tr>${cells.join("")}</tr>`);
    }
    return `<table class="yn-adm-sub-table"><tbody>${rows.join("")}</tbody></table>`;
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
      ? `<div class="yn-adm-photo-box has-img"><img src="${esc(d.photoUrl)}" alt="${esc(d.name || "Student")}" crossorigin="anonymous" referrerpolicy="no-referrer" onerror="this.parentElement.classList.remove('has-img');this.parentElement.innerHTML='<b>PASSPORT</b><br/>Affix Recent<br/>Passport Size<br/>Photograph Here';" /></div>`
      : `<div class="yn-adm-photo-box"><b style="font-size:10.5px;color:#0f172a;letter-spacing:0.04em;">PASSPORT</b><span>Affix Recent<br/>Passport Size<br/>Photograph Here</span></div>`;

    const gLower = String(d.gender || "").trim().toLowerCase();
    const [addrLine1, addrLine2] = splitAddressTwoLines(d.address);
    const batchLabel = d.batch ? `${d.batch}${d.batchTiming ? ` (${d.batchTiming})` : ""}` : "";

    const styleHtml = getFormStyles();
    const bodyHtml = `
      <div class="yn-pdf-sheet yn-adm-sheet" data-form-mode="${esc(d.mode)}" data-course="${esc(d.course || "")}">
        <div class="yn-adm-frame">
          <div>
            <!-- Coaching Brand Strip -->
            <div class="yn-adm-brand-strip">
              <div class="yn-adm-brand-left">
                ${logoHtml}
                <div style="min-width:0;">
                  <div class="yn-adm-inst-name">${esc(inst.name || "Coaching Institute")}</div>
                  ${metaParts.length ? `<div class="yn-adm-inst-sub">${esc(metaParts.join(" · "))}</div>` : ""}
                </div>
              </div>
              <div class="yn-adm-course-badge">
                ${d.course ? `Course: ${esc(d.course)}` : "All Courses Walk-in Form"}
              </div>
            </div>

            <!-- Main Form Heading -->
            <div class="yn-adm-title-block">
              <div class="yn-adm-main-title">Admission / Registration Application Form</div>
              <div class="yn-adm-acad-year">Academic Year: ${esc(d.session || getDefaultSession())}</div>
            </div>

            <!-- Form No & Date -->
            <div class="yn-adm-meta-row">
              <div>Form No: <span style="font-weight:700;">${d.formNo ? esc(d.formNo) : "__________________"}</span>${d.rollNo ? ` &nbsp;·&nbsp; Roll No: <b>${esc(d.rollNo)}</b>` : ""}</div>
              <div>Date: ${d.admDate ? esc(d.admDate) : "____ / ____ / ________"}</div>
            </div>

            <!-- Fields 1 to 4 + Passport Photo Box -->
            <div class="yn-adm-top-grid">
              <div class="yn-adm-top-fields">
                <div class="yn-adm-field-row">
                  <span class="yn-adm-lbl">1 &nbsp;Name:</span>
                  <div class="yn-adm-input-box">${esc(d.name)}</div>
                </div>
                <div class="yn-adm-field-row">
                  <span class="yn-adm-lbl">2 &nbsp;Mobile No:</span>
                  ${renderDigitBoxes(d.mobile, 10)}
                  <span class="yn-adm-hint">(10 Digits)</span>
                </div>
                <div class="yn-adm-field-row">
                  <span class="yn-adm-lbl">3 &nbsp;Parents Mo No:</span>
                  ${renderDigitBoxes(d.parentMobile, 10)}
                  <span class="yn-adm-hint">(10 Digits)</span>
                </div>
                <div class="yn-adm-field-row">
                  <span class="yn-adm-lbl">4 &nbsp;Email ID:</span>
                  <div class="yn-adm-input-box">${esc(d.email)}</div>
                </div>
              </div>
              ${photoBlock}
            </div>

            <!-- Fields 5 to 9 -->
            <div class="yn-adm-line-stack">
              <div class="yn-adm-line-row">
                <span class="yn-adm-lbl">5 &nbsp;Father Name:</span>
                <div class="yn-adm-underline">${esc(d.father)}</div>
              </div>
              <div class="yn-adm-line-row">
                <span class="yn-adm-lbl">6 &nbsp;Mother Name:</span>
                <div class="yn-adm-underline">${esc(d.mother)}</div>
              </div>
              <div class="yn-adm-line-row" style="align-items:center;">
                <span class="yn-adm-lbl">7 &nbsp;Gender:</span>
                <div class="yn-adm-gender-wrap">
                  <span class="yn-adm-chk-item">${renderCheckboxSquare(gLower === "male")} Male</span>
                  <span class="yn-adm-chk-item">${renderCheckboxSquare(gLower === "female")} Female</span>
                  <span class="yn-adm-chk-item">${renderCheckboxSquare(gLower === "other")} Other</span>
                </div>
              </div>
              <div class="yn-adm-line-row" style="align-items:center;">
                <span class="yn-adm-lbl">8 &nbsp;DOB :</span>
                ${renderDobBoxes(d.dob)}
                <span class="yn-adm-hint">(DD / MM / YYYY)</span>
              </div>
              <div class="yn-adm-addr-wrap">
                <div class="yn-adm-line-row">
                  <span class="yn-adm-lbl">9 &nbsp;City Village/Address:</span>
                  <div class="yn-adm-underline">${esc(addrLine1)}</div>
                </div>
                <div class="yn-adm-line-row">
                  <div class="yn-adm-underline">${esc(addrLine2)}</div>
                </div>
              </div>
            </div>

            <!-- Course-linked Subjects Select -->
            <div class="yn-adm-sub-section">
              <div class="yn-adm-sub-head">
                <span class="yn-adm-sub-title">Subjects Select</span>
                <span style="font-size:10.2px;color:#334155;font-weight:600;">
                  ${d.course ? `Course: <b>${esc(d.course)}</b>` : "Course: ________________"}${batchLabel ? ` &nbsp;·&nbsp; Batch: <b>${esc(batchLabel)}</b>` : ""}
                </span>
              </div>
              <div class="yn-adm-sub-caption">Auto-fetch Selected Course / Subject (Select Checkbox):</div>
              ${buildSubjectsGridHtml(d.availableSubjects, d.selectedSubjects)}
            </div>
          </div>

          <div>
            <!-- Declaration & Signatures -->
            <div class="yn-adm-decl">
              <b>Declaration:</b> I hereby declare that the particulars furnished above are true, complete, and correct.
            </div>

            <div class="yn-adm-sign-grid">
              <div class="yn-adm-sign-row">
                <span>Date:</span>
                <span class="yn-adm-sign-line">${esc(d.admDate || "")}</span>
              </div>
              <div class="yn-adm-sign-row">
                <span>Place:</span>
                <span class="yn-adm-sign-line">${esc(!d.isBlank ? (inst.city || "") : "")}</span>
              </div>
              <div class="yn-adm-sign-row">
                <span>Signature of Applicant:</span>
                <span class="yn-adm-sign-line"></span>
              </div>
              <div class="yn-adm-sign-row">
                <span>Signature of Parent/Guardian:</span>
                <span class="yn-adm-sign-line"></span>
              </div>
            </div>

            <!-- Office Use Bar -->
            <div class="yn-adm-office">
              <span>FOR OFFICE USE ONLY — Received Date: ______________</span>
              <span>Verified by: ______________</span>
              <span style="display:inline-flex;align-items:center;gap:8px;">
                Approved:
                <span class="yn-adm-chk-item">${renderCheckboxSquare(false)} Yes</span>
                <span class="yn-adm-chk-item">${renderCheckboxSquare(false)} No</span>
              </span>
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
    parseSelectedSubjects,
    getSubjectsForCourse,
    splitDigits,
    splitDobParts,
    buildFormData,
    buildPdfFilename,
    buildAdmissionFormHtml,

    _state: {
      mode: "blank",       // "blank" | "student"
      selectedId: "",      // student id or "ADM:<refNo>"
      session: getDefaultSession(),
      presetCourse: "",
      presetBatch: "",
      blankPrecheckedSubjects: []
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
      const coursesMap = app.data?.courses || {};
      const batchesMap = app.data?.batches || {};
      const batches = Object.values(batchesMap);
      const courses = Object.values(coursesMap);

      if (overrideRecord) {
        const bObj = batches.find(b => b.name === (overrideRecord.batch || overrideRecord.assignedBatch || overrideRecord.preferredBatch));
        return buildFormData({
          student: overrideRecord,
          tenantMeta,
          courses: coursesMap,
          batches: batchesMap,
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
            courses: coursesMap,
            batches: batchesMap,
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
        courses: coursesMap,
        batches: batchesMap,
        session: this._state.session,
        presetCourse: this._state.presetCourse,
        presetBatch: this._state.presetBatch,
        presetBatchTiming: batchObj?.timing || "",
        presetFee: courseObj ? Number(courseObj.fee || 0) : null,
        presetSubjects: this._state.blankPrecheckedSubjects || [],
        mode: "blank",
        showBrandFooter
      });
    },

    onBlankCourseChange(courseName) {
      this._state.presetCourse = courseName;
      this._state.blankPrecheckedSubjects = [];
      const batches = Object.values(window.EduSaaS?.data?.batches || {});
      if (this._state.presetBatch) {
        const curB = batches.find(b => b.name === this._state.presetBatch);
        if (curB && courseName && curB.course !== courseName) {
          this._state.presetBatch = "";
        }
      }
      this._renderModal();
    },

    toggleBlankSubject(subName) {
      const list = Array.isArray(this._state.blankPrecheckedSubjects) ? [...this._state.blankPrecheckedSubjects] : [];
      const idx = list.findIndex(s => s.toLowerCase() === String(subName || "").toLowerCase());
      if (idx >= 0) list.splice(idx, 1);
      else list.push(subName);
      this._state.blankPrecheckedSubjects = list;
      this._renderModal();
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
          scale: 2.6,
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
        this._state.blankPrecheckedSubjects = [];
        const courses = Object.values(app.data?.courses || {});
        if (!this._state.presetCourse && courses.length === 1) {
          this._state.presetCourse = courses[0].name;
        }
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
      const selectedSet = new Set((formData.selectedSubjects || []).map(s => s.toLowerCase()));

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
                <label>Select Course (Auto-fetches Subjects)</label>
                <select id="admPdfCourseSelect" onchange="AdmissionFormPdf.onBlankCourseChange(this.value)">
                  <option value="">-- All Institute Subjects (Blank) --</option>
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
              <label>Academic Year / Session</label>
              <input class="input" id="admPdfSessionInput" value="${esc(this._state.session)}"
                onchange="AdmissionFormPdf._state.session=this.value.trim()||AdmissionFormPdf.getDefaultSession();AdmissionFormPdf._renderModal()" />
            </div>
          </div>

          ${this._state.mode === "blank" && formData.availableSubjects.length ? `
            <div style="padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--surface-2, #f8fafc);font-size:12px;">
              <div style="font-weight:700;color:var(--text);margin-bottom:5px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
                <span>Subjects Auto-Fetched ${formData.course ? `for "${esc(formData.course)}"` : "(All Courses)"} — Optional Pre-Tick:</span>
                ${this._state.blankPrecheckedSubjects.length ? `<button type="button" class="btn btn-outline btn-sm" style="min-height:24px;padding:2px 8px;font-size:11px;" onclick="AdmissionFormPdf._state.blankPrecheckedSubjects=[];AdmissionFormPdf._renderModal()">Clear Ticks</button>` : `<span style="font-size:11px;color:var(--muted);">Leave unticked for handwritten walk-in forms</span>`}
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                ${formData.availableSubjects.map(sub => {
                  const chk = selectedSet.has(sub.toLowerCase());
                  const safeSub = esc(sub).replace(/'/g, "\\'");
                  return `<label style="display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border:1px solid ${chk ? "var(--primary, #2563eb)" : "var(--border)"};border-radius:6px;background:#fff;cursor:pointer;font-size:11.5px;font-weight:${chk ? "700" : "500"};">
                    <input type="checkbox" ${chk ? "checked" : ""} onchange="AdmissionFormPdf.toggleBlankSubject('${safeSub}')" style="width:auto;min-height:auto;" />
                    ${esc(sub)}
                  </label>`;
                }).join("")}
              </div>
            </div>
          ` : ""}

          <div style="background:#f1f5f9;border:1px solid var(--border);border-radius:10px;padding:12px;max-height:60vh;overflow:auto;">
            <div style="font-size:11.5px;color:var(--muted);margin-bottom:8px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;">
              <span>A4 Physical Admission Form Preview (1 Page · ${formData.availableSubjects.length} Course Subjects)</span>
              <span>${formData.isBlank ? "Ready for Walk-in Distribution" : `Student: ${esc(formData.name || "-")} (${formData.selectedSubjects.length} subjects)`}</span>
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
      DEFAULT_SUBJECT_FALLBACK,
      esc,
      formatDMY,
      formatINR,
      getDefaultSession,
      parseSelectedSubjects,
      getSubjectsForCourse,
      splitDigits,
      splitDobParts,
      buildFormData,
      buildPdfFilename,
      buildAdmissionFormHtml,
      AdmissionFormPdf
    };
  }
})(typeof window !== "undefined" ? window : globalThis);
