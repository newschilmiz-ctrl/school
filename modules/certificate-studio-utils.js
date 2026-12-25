/* =========================================================================
   YOU NEX — CERTIFICATE STUDIO TEMPLATES & PURE HELPERS
   (modules/certificate-studio-utils.js)
   Single source of truth for:
   - 6 Print-Ready A4 Landscape/Portrait Certificate Templates (SVG ornaments)
   - 5 One-Click Presets (Topper, Completion, Merit, Attendance, Hindi सम्मान)
   - Placeholder Interpolation & Serial Formatting
   - Exam Topper Auto-Ranking (OMR Attempts / Results fallback)
   - Self-Contained Full-Bleed HTML Builder for Print Studio Viewer
   ========================================================================= */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === "object") {
    root.YouNexCertUtils = api;
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  function escHtml(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  const TEMPLATES = [
    {
      id: "royal_gold",
      name: "Royal Gold",
      sub: "Navy & Gold Classic",
      primary: "#14213d",
      accent: "#b5892e",
      accentLight: "#e7d29d",
      bg: "#fffdf8",
      surface: "#fcf7eb",
      text: "#1e293b",
      muted: "#5b6472",
      sealBg: "#b5892e",
      sealInner: "#14213d",
      fontHead: "'Playfair Display', Georgia, 'Noto Sans Devanagari', serif",
      fontBody: "'Plus Jakarta Sans', 'IBM Plex Sans', 'Noto Sans Devanagari', sans-serif"
    },
    {
      id: "emerald_merit",
      name: "Emerald Merit",
      sub: "Forest Teal & Gold",
      primary: "#0f5c52",
      accent: "#b88a2e",
      accentLight: "#cce3de",
      bg: "#fbfdfc",
      surface: "#eef7f5",
      text: "#11221f",
      muted: "#4d635e",
      sealBg: "#0f5c52",
      sealInner: "#d4af37",
      fontHead: "'Playfair Display', Georgia, 'Noto Sans Devanagari', serif",
      fontBody: "'Plus Jakarta Sans', 'IBM Plex Sans', 'Noto Sans Devanagari', sans-serif"
    },
    {
      id: "crimson_topper",
      name: "Crimson Topper",
      sub: "Maroon Rank #1",
      primary: "#7f1d1d",
      accent: "#a16207",
      accentLight: "#f5d0a9",
      bg: "#fffcfb",
      surface: "#fdf2f0",
      text: "#271414",
      muted: "#6b4f4f",
      sealBg: "#7f1d1d",
      sealInner: "#d97706",
      fontHead: "'Playfair Display', Georgia, 'Noto Sans Devanagari', serif",
      fontBody: "'Plus Jakarta Sans', 'IBM Plex Sans', 'Noto Sans Devanagari', sans-serif"
    },
    {
      id: "modern_slate",
      name: "Modern Slate",
      sub: "Clean Minimalist",
      primary: "#0f172a",
      accent: "#1d4ed8",
      accentLight: "#cbd5e1",
      bg: "#ffffff",
      surface: "#f1f5f9",
      text: "#0f172a",
      muted: "#475569",
      sealBg: "#1d4ed8",
      sealInner: "#0f172a",
      fontHead: "'Plus Jakarta Sans', 'IBM Plex Sans', 'Noto Sans Devanagari', sans-serif",
      fontBody: "'Plus Jakarta Sans', 'IBM Plex Sans', 'Noto Sans Devanagari', sans-serif"
    },
    {
      id: "saffron_hindi",
      name: "सम्मान पत्र",
      sub: "Hindi Board Award",
      primary: "#9a3412",
      accent: "#c2410c",
      accentLight: "#fed7aa",
      bg: "#fffaf3",
      surface: "#ffedd5",
      text: "#2a160c",
      muted: "#7c4a2e",
      sealBg: "#9a3412",
      sealInner: "#ea580c",
      fontHead: "'Noto Sans Devanagari', 'Playfair Display', Georgia, serif",
      fontBody: "'Noto Sans Devanagari', 'Plus Jakarta Sans', sans-serif"
    },
    {
      id: "press_bw",
      name: "Pure B&W Press",
      sub: "Zero Color Ink",
      primary: "#111111",
      accent: "#333333",
      accentLight: "#d4d4d4",
      bg: "#ffffff",
      surface: "#f5f5f5",
      text: "#111111",
      muted: "#444444",
      sealBg: "#111111",
      sealInner: "#555555",
      fontHead: "'Playfair Display', Georgia, 'Noto Sans Devanagari', serif",
      fontBody: "'Plus Jakarta Sans', 'IBM Plex Sans', 'Noto Sans Devanagari', sans-serif"
    }
  ];

  const PRESETS = [
    {
      id: "topper",
      label: "Exam Topper",
      templateId: "crimson_topper",
      heading: "CERTIFICATE OF EXCELLENCE",
      subtitle: "Proudly Awarded To",
      awardTitle: "Rank #{rank} Topper — {exam}",
      bodyText: "Roll No. {roll} ({batch}) for securing Rank #{rank} with {score}/{maxMarks} marks ({pct}%) in {exam}. We commend your dedication and academic brilliance."
    },
    {
      id: "completion",
      label: "Completion",
      templateId: "royal_gold",
      heading: "CERTIFICATE OF COMPLETION",
      subtitle: "This Is To Certify That",
      awardTitle: "{course}",
      bodyText: "Roll No. {roll} of Batch {batch} has successfully completed the prescribed curriculum and assessments for {course} with sincere effort and discipline."
    },
    {
      id: "merit",
      label: "Merit Award",
      templateId: "emerald_merit",
      heading: "CERTIFICATE OF ACHIEVEMENT",
      subtitle: "In Recognition Of",
      awardTitle: "Outstanding Academic Performance",
      bodyText: "Awarded to {name} (Roll No. {roll}, {batch}) for demonstrating exceptional consistency, problem-solving skills, and meritorious progress at {institute}."
    },
    {
      id: "attendance",
      label: "100% Attendance",
      templateId: "modern_slate",
      heading: "APPRECIATION AWARD",
      subtitle: "Presented With Pride To",
      awardTitle: "100% Regular Attendance Honor",
      bodyText: "In appreciation of {name} (Roll No. {roll}, {batch}) for maintaining exemplary punctuality, discipline, and dedicated classroom presence."
    },
    {
      id: "hindi_samman",
      label: "सम्मान पत्र",
      templateId: "saffron_hindi",
      heading: "सम्मान एवं प्रशस्ति पत्र",
      subtitle: "गर्वपूर्वक प्रदान किया जाता है",
      awardTitle: "उत्कृष्ट प्रदर्शन पुरस्कार",
      bodyText: "प्रिय {name} (रोल नं.: {roll}, बैच: {batch}) को {exam} में उत्कृष्ट सफलता ({score}/{maxMarks} अंक) एवं अनुकरणीय अनुशासन के लिए यह सम्मान पत्र प्रदान किया जाता है।"
    }
  ];

  function getTemplateById(id) {
    return TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];
  }

  function getPresetById(id) {
    return PRESETS.find((p) => p.id === id) || PRESETS[0];
  }

  function formatSerial(prefix, num) {
    const cleanPrefix = String(prefix || "YN-CERT-2026-").trim();
    const seq = Math.max(1, Math.floor(Number(num) || 1));
    return `${cleanPrefix}${String(seq).padStart(4, "0")}`;
  }

  function interpolateCertText(template, vars = {}) {
    return String(template == null ? "" : template).replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) => {
      if (Object.prototype.hasOwnProperty.call(vars, key) && vars[key] != null && String(vars[key]).trim() !== "") {
        return String(vars[key]);
      }
      return key === "rank" ? "1"
        : key === "score" ? "—"
        : key === "maxMarks" ? "—"
        : key === "pct" ? "—"
        : key === "exam" ? "Assessment Test"
        : key === "course" ? "Academic Program"
        : key === "batch" ? "Regular Batch"
        : key === "roll" ? "—"
        : match;
    });
  }

  function utf8ByteLen(str) {
    let bytes = 0;
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (code < 0x80) bytes += 1;
      else if (code < 0x800) bytes += 2;
      else if (code >= 0xd800 && code <= 0xdbff) { bytes += 4; i++; }
      else bytes += 3;
    }
    return bytes;
  }

  function asciiCompact(str, maxLen = 26) {
    return String(str || "")
      .replace(/\|/g, "/")
      .replace(/[^\x20-\x7E]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, maxLen);
  }

  function buildCertQrPayload(serial, recipient = {}, cfg = {}, meta = {}) {
    const s = asciiCompact(serial, 28) || "CERT";
    const roll = asciiCompact(recipient.admNo || recipient.roll || "", 16);
    const dt = asciiCompact(cfg.issueDate || "", 14);
    const inst = asciiCompact(meta.name || "Institute", 22);
    const name = asciiCompact(recipient.name || "", 24);
    const award = asciiCompact(cfg.awardTitle || cfg.heading || "", 22);

    // Compact pipe-delimited verification string kept <= 105 UTF-8 bytes
    // so qrcodejs renders reliably even when certificate copy is in Hindi/Unicode.
    const candidates = [
      ["CERT", s, roll, name, award, inst, dt],
      ["CERT", s, roll, name, inst, dt],
      ["CERT", s, roll, dt]
    ];
    for (const parts of candidates) {
      const out = parts.filter((p) => p !== "").join("|");
      if (utf8ByteLen(out) <= 105) return out;
    }
    return `CERT|${s}`.slice(0, 90);
  }

  function extractExamToppers(exam, studentsMap = {}, attemptsMap = {}, limit = 3) {
    if (!exam || typeof exam !== "object") return [];
    const examAttempts = (attemptsMap && attemptsMap[exam.id]) || {};
    const rows = [];
    const seen = new Set();

    Object.entries(examAttempts).forEach(([stuId, att]) => {
      if (!att) return;
      seen.add(stuId);
      const stu = studentsMap[stuId] || { id: stuId, name: att.studentName || stuId, admNo: att.rollNo || "—", batch: exam.batch || "" };
      const score = Number(att.score ?? att.marks ?? 0);
      const maxMarks = Number(att.omrMaxMarks ?? att.totalMarks ?? exam.totalMarks ?? 0) || 100;
      const pct = maxMarks > 0 ? Math.round((score / maxMarks) * 100) : 0;
      rows.push({
        stuId,
        name: stu.name || stuId,
        father: stu.father || "",
        admNo: stu.admNo || "—",
        batch: stu.batch || exam.batch || "",
        course: stu.course || exam.subject || "",
        photoUrl: stu.photoUrl || "",
        score,
        maxMarks,
        pct,
        examName: exam.name || exam.title || "Exam"
      });
    });

    // Fallback to exam.results if no examAttempts stored
    if (!rows.length && exam.results && typeof exam.results === "object") {
      Object.entries(exam.results).forEach(([stuId, rec]) => {
        if (seen.has(stuId) || rec == null) return;
        const stu = studentsMap[stuId] || { id: stuId, name: stuId, admNo: "—", batch: exam.batch || "" };
        const score = typeof rec === "object" ? Number(rec.marks ?? rec.score ?? 0) : Number(rec || 0);
        const maxMarks = Number(exam.totalMarks || 0) || 100;
        const pct = maxMarks > 0 ? Math.round((score / maxMarks) * 100) : 0;
        rows.push({
          stuId,
          name: stu.name || stuId,
          father: stu.father || "",
          admNo: stu.admNo || "—",
          batch: stu.batch || exam.batch || "",
          course: stu.course || exam.subject || "",
          photoUrl: stu.photoUrl || "",
          score,
          maxMarks,
          pct,
          examName: exam.name || exam.title || "Exam"
        });
      });
    }

    rows.sort((a, b) => (b.score - a.score) || String(a.admNo).localeCompare(String(b.admNo), undefined, { numeric: true }));
    rows.forEach((r, idx) => { r.rank = idx + 1; });

    const cap = Number(limit) > 0 ? Number(limit) : rows.length;
    return rows.slice(0, cap);
  }

  function renderCornerSvg(tpl, pos) {
    const tf = pos === "tr" ? "scale(-1,1)"
      : pos === "bl" ? "scale(1,-1)"
      : pos === "br" ? "scale(-1,-1)"
      : "";
    const stylePos = pos === "tl" ? "top:10.4mm;left:10.4mm;"
      : pos === "tr" ? "top:10.4mm;right:10.4mm;"
      : pos === "bl" ? "bottom:10.4mm;left:10.4mm;"
      : "bottom:10.4mm;right:10.4mm;";
    return `<svg viewBox="0 0 80 80" style="position:absolute;${stylePos}width:56px;height:56px;pointer-events:none;transform:${tf};" aria-hidden="true">
      <path d="M2 2 L74 2 M2 2 L2 74" stroke="${tpl.accent}" stroke-width="2.4" fill="none" />
      <path d="M10 10 L54 10 M10 10 L10 54" stroke="${tpl.primary}" stroke-width="1.3" fill="none" opacity="0.72" />
      <path d="M2 22 C16 22 22 16 22 2" stroke="${tpl.accent}" stroke-width="1.5" fill="none" />
      <circle cx="10" cy="10" r="3" fill="${tpl.accent}" />
      <circle cx="30" cy="10" r="1.7" fill="${tpl.primary}" opacity="0.65" />
      <circle cx="10" cy="30" r="1.7" fill="${tpl.primary}" opacity="0.65" />
    </svg>`;
  }

  function renderSealSvg(tpl, label = "VERIFIED") {
    return `<svg viewBox="0 0 110 110" width="84" height="84" aria-hidden="true" style="display:block;flex-shrink:0;">
      <polygon points="55,2 63,11 75,6 79,18 92,18 91,31 103,36 98,48 107,57 98,66 102,78 90,82 90,95 77,94 72,106 60,101 51,109 43,100 31,104 27,92 14,92 15,79 3,74 8,62 0,53 9,44 5,32 17,28 17,15 30,16 35,4 47,9" fill="${tpl.sealBg}" opacity="0.96"/>
      <circle cx="55" cy="55" r="38" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-dasharray="3 2.5" opacity="0.88"/>
      <circle cx="55" cy="55" r="32" fill="${tpl.bg}" stroke="${tpl.accent}" stroke-width="2"/>
      <text x="55" y="48" text-anchor="middle" font-size="6.4" font-weight="800" fill="${tpl.primary}" letter-spacing="0.5" font-family="sans-serif">EXCELLENCE</text>
      <text x="55" y="61" text-anchor="middle" font-size="11.5" font-weight="900" fill="${tpl.accent}" font-family="sans-serif">★</text>
      <text x="55" y="73" text-anchor="middle" font-size="6.6" font-weight="800" fill="${tpl.primary}" letter-spacing="0.8" font-family="sans-serif">${escHtml(label)}</text>
    </svg>`;
  }

  function buildCertificateHtml(cfg = {}, recipient = {}, meta = {}, opts = {}) {
    const tpl = getTemplateById(cfg.templateId);
    const isLand = (cfg.orientation || "landscape") !== "portrait";
    const wMm = isLand ? 297 : 210;
    const hMm = isLand ? 210 : 297;
    const qrDomId = opts.qrDomId || `certQr_${Math.random().toString(36).slice(2, 8)}`;
    const serial = opts.serial || formatSerial(cfg.serialPrefix, opts.index || 1);

    const vars = {
      name: recipient.name || "Student Name",
      father: recipient.father || "",
      roll: recipient.admNo || recipient.roll || "—",
      batch: recipient.batch || "",
      course: recipient.course || cfg.awardTitle || "Academic Program",
      rank: recipient.rank != null ? String(recipient.rank) : "",
      score: recipient.score != null ? String(recipient.score) : "",
      maxMarks: recipient.maxMarks != null ? String(recipient.maxMarks) : "",
      pct: recipient.pct != null ? String(recipient.pct) : "",
      exam: recipient.examName || cfg.examName || "",
      date: cfg.issueDateDisplay || cfg.issueDate || "",
      institute: meta.name || "Coaching Institute"
    };

    const awardResolved = interpolateCertText(cfg.awardTitle || "", vars);
    const bodyResolved = interpolateCertText(cfg.bodyText || "", vars);
    const qrPayload = buildCertQrPayload(serial, recipient, { ...cfg, awardTitle: awardResolved }, meta);

    const showLogo = cfg.showLogo !== false && Boolean(meta.logoUrl);
    const showPhoto = Boolean(cfg.showPhoto) && Boolean(recipient.photoUrl);
    const showFather = Boolean(cfg.showFather) && Boolean(recipient.father);
    const showSeal = cfg.showSeal !== false;
    const showQr = cfg.showQr !== false;
    const showSerial = cfg.showSerial !== false;
    const isModern = tpl.id === "modern_slate";

    const photoHtml = showPhoto
      ? `<div style="position:absolute;top:${isLand ? 28 : 34}px;right:${isLand ? 38 : 32}px;width:${isLand ? 78 : 84}px;height:${isLand ? 96 : 104}px;border-radius:6px;border:2.5px solid ${tpl.accent};background:#fff;padding:2px;box-shadow:0 3px 10px rgba(0,0,0,0.08);overflow:hidden;">
           <img src="${escHtml(recipient.photoUrl)}" alt="${escHtml(vars.name)}" style="width:100%;height:100%;object-fit:cover;border-radius:3px;display:block;" referrerpolicy="no-referrer" />
         </div>`
      : "";

    const logoHtml = showLogo
      ? `<img src="${escHtml(meta.logoUrl)}" alt="${escHtml(vars.institute)}" style="width:${isLand ? 58 : 66}px;height:${isLand ? 58 : 66}px;object-fit:contain;border-radius:10px;background:#fff;padding:4px;border:1px solid ${tpl.accentLight};flex-shrink:0;" referrerpolicy="no-referrer" />`
      : `<div style="width:${isLand ? 52 : 58}px;height:${isLand ? 52 : 58}px;border-radius:10px;background:${tpl.primary};color:#fff;font-size:20px;font-weight:900;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${escHtml(String(vars.institute || "Y").slice(0, 1).toUpperCase())}</div>`;

    const leftSigImg = cfg.leftSigUrl
      ? `<img src="${escHtml(cfg.leftSigUrl)}" alt="Signature" style="max-height:42px;max-width:130px;object-fit:contain;display:block;margin:0 auto 2px;" />`
      : `<div style="height:34px;"></div>`;
    const rightSigImg = cfg.rightSigUrl
      ? `<img src="${escHtml(cfg.rightSigUrl)}" alt="Signature" style="max-height:42px;max-width:130px;object-fit:contain;display:block;margin:0 auto 2px;" />`
      : `<div style="height:34px;"></div>`;

    return `
      <div class="yn-cert-sheet" data-bsb-layout="${isLand ? "landscape" : "portrait"}" style="position:relative;width:${wMm}mm;height:${hMm}mm;background:${tpl.bg};color:${tpl.text};font-family:${tpl.fontBody};overflow:hidden;box-sizing:border-box;padding:${isLand ? "10mm 12mm" : "12mm 11mm"};page-break-after:always;break-after:page;">
        ${isModern
          ? `<div style="position:absolute;top:0;left:0;bottom:0;width:16px;background:${tpl.primary};"></div>
             <div style="position:absolute;top:0;left:16px;bottom:0;width:4px;background:${tpl.accent};"></div>`
          : `<div style="position:absolute;inset:7mm;border:3px solid ${tpl.primary};pointer-events:none;"></div>
             <div style="position:absolute;inset:9.2mm;border:1.2px solid ${tpl.accent};pointer-events:none;"></div>
             ${renderCornerSvg(tpl, "tl")}
             ${renderCornerSvg(tpl, "tr")}
             ${renderCornerSvg(tpl, "bl")}
             ${renderCornerSvg(tpl, "br")}`
        }

        ${photoHtml}

        <div style="position:relative;z-index:2;height:100%;display:flex;flex-direction:column;justify-content:space-between;align-items:center;text-align:center;padding:${isLand ? "10px 30px 10px" : "24px 20px 18px"};box-sizing:border-box;">
          <!-- Header: Institute Brand -->
          <div style="display:flex;flex-direction:column;align-items:center;gap:6px;width:100%;">
            <div style="display:flex;align-items:center;justify-content:center;gap:14px;">
              ${logoHtml}
              <div style="text-align:left;">
                <div style="font-size:${isLand ? 24 : 22}px;font-weight:900;color:${tpl.primary};letter-spacing:0.04em;text-transform:uppercase;line-height:1.12;">${escHtml(vars.institute)}</div>
                ${(meta.city || meta.tagline) ? `<div style="font-size:12px;color:${tpl.muted};margin-top:3px;font-weight:600;">${escHtml([meta.tagline, meta.city].filter(Boolean).join(" · "))}</div>` : ""}
              </div>
            </div>
            ${showSerial ? `<div style="font-family:'IBM Plex Mono',monospace;font-size:10.5px;color:${tpl.muted};letter-spacing:0.04em;margin-top:2px;">Certificate No: <b style="color:${tpl.primary};">${escHtml(serial)}</b>${vars.date ? ` · Issued: ${escHtml(vars.date)}` : ""}</div>` : ""}
          </div>

          <!-- Center Body -->
          <div style="display:flex;flex-direction:column;align-items:center;width:100%;max-width:${isLand ? "225mm" : "162mm"};">
            <div style="display:inline-flex;align-items:center;gap:10px;margin-bottom:${isLand ? 6 : 12}px;">
              <span style="width:42px;height:1.5px;background:${tpl.accent};display:inline-block;"></span>
              <span style="font-size:11px;font-weight:800;letter-spacing:0.18em;color:${tpl.accent};text-transform:uppercase;">${escHtml(cfg.kicker || "Official Academic Honor")}</span>
              <span style="width:42px;height:1.5px;background:${tpl.accent};display:inline-block;"></span>
            </div>

            <div style="font-family:${tpl.fontHead};font-size:${isLand ? 38 : 31}px;font-weight:800;color:${tpl.primary};line-height:1.12;letter-spacing:0.02em;margin:2px 0 ${isLand ? 10 : 14}px;">
              ${escHtml(cfg.heading || "CERTIFICATE OF ACHIEVEMENT")}
            </div>

            <div style="font-size:${isLand ? 14 : 15}px;font-style:italic;color:${tpl.muted};margin-bottom:6px;">
              ${escHtml(cfg.subtitle || "This is proudly awarded to")}
            </div>

            <div style="font-family:${tpl.fontHead};font-size:${isLand ? 36 : 32}px;font-weight:700;color:${tpl.accent};padding:2px 34px 6px;border-bottom:2px solid ${tpl.accentLight};min-width:${isLand ? "125mm" : "100mm"};margin-bottom:${isLand ? 6 : 10}px;line-height:1.18;">
              ${escHtml(vars.name)}
            </div>

            ${showFather ? `<div style="font-size:13px;color:${tpl.muted};margin-bottom:8px;font-weight:600;">S/o / D/o: <b style="color:${tpl.text};">${escHtml(recipient.father)}</b></div>` : ""}

            ${awardResolved ? `<div style="margin:${isLand ? "6px 0 10px" : "8px 0 14px"};padding:6px 20px;background:${tpl.surface};border:1px solid ${tpl.accentLight};border-radius:6px;font-size:${isLand ? 16 : 15.5}px;font-weight:800;color:${tpl.primary};letter-spacing:0.01em;">${escHtml(awardResolved)}</div>` : ""}

            <p style="font-size:${isLand ? 14.5 : 14.5}px;line-height:1.68;color:${tpl.text};margin:0 auto;max-width:${isLand ? "205mm" : "152mm"};">
              ${escHtml(bodyResolved)}
            </p>
          </div>

          <!-- Footer: Left Signatory · Seal & QR · Right Signatory -->
          <div style="width:100%;display:grid;grid-template-columns:1fr auto 1fr;align-items:end;gap:18px;padding:0 ${isLand ? "12px" : "6px"};">
            <div style="text-align:center;">
              ${leftSigImg}
              <div style="border-top:1.5px solid ${tpl.primary};padding-top:5px;width:${isLand ? "155px" : "130px"};margin:0 auto;">
                <div style="font-size:12.5px;font-weight:800;color:${tpl.primary};">${escHtml(cfg.leftSigTitle || "Class Teacher")}</div>
                ${cfg.leftSigName ? `<div style="font-size:11px;color:${tpl.muted};margin-top:1px;">${escHtml(cfg.leftSigName)}</div>` : ""}
              </div>
            </div>

            <div style="display:flex;align-items:center;justify-content:center;gap:14px;">
              ${showSeal ? renderSealSvg(tpl, "VERIFIED") : ""}
              ${showQr ? `<div style="display:flex;flex-direction:column;align-items:center;gap:3px;">
                <div id="${escHtml(qrDomId)}" data-cert-qr="${escHtml(qrPayload)}" style="width:62px;height:62px;background:#fff;border:1px solid ${tpl.accentLight};border-radius:6px;padding:3px;display:flex;align-items:center;justify-content:center;box-sizing:border-box;"></div>
                <span style="font-size:8.5px;font-weight:700;color:${tpl.muted};letter-spacing:0.06em;">SCAN TO VERIFY</span>
              </div>` : ""}
            </div>

            <div style="text-align:center;">
              ${rightSigImg}
              <div style="border-top:1.5px solid ${tpl.primary};padding-top:5px;width:${isLand ? "155px" : "130px"};margin:0 auto;">
                <div style="font-size:12.5px;font-weight:800;color:${tpl.primary};">${escHtml(cfg.rightSigTitle || "Director / Principal")}</div>
                ${cfg.rightSigName ? `<div style="font-size:11px;color:${tpl.muted};margin-top:1px;">${escHtml(cfg.rightSigName)}</div>` : ""}
              </div>
            </div>
          </div>
        </div>
      </div>`;
  }

  function buildCertificateDocumentHtml(cfg = {}, recipients = [], meta = {}) {
    const isLand = (cfg.orientation || "landscape") !== "portrait";
    const list = Array.isArray(recipients) && recipients.length ? recipients : [{ name: "Sample Student", admNo: "101", batch: "Morning Batch" }];
    const baseNum = Math.max(1, Number(cfg.startSerialNum) || 1);
    const pages = list.map((rec, idx) => {
      const serial = rec.serial || formatSerial(cfg.serialPrefix, baseNum + idx);
      return buildCertificateHtml(cfg, rec, meta, { serial, index: baseNum + idx, qrDomId: `certPrintQr_${idx}` });
    });
    const style = `<style>
      @page { size: A4 ${isLand ? "landscape" : "portrait"}; margin: 0mm; }
      .yn-cert-sheet:last-child { page-break-after: auto !important; break-after: auto !important; }
    </style>`;
    return `${style}<div>${pages.join("")}</div>`;
  }

  return {
    TEMPLATES,
    PRESETS,
    getTemplateById,
    getPresetById,
    formatSerial,
    interpolateCertText,
    buildCertQrPayload,
    extractExamToppers,
    buildCertificateHtml,
    buildCertificateDocumentHtml
  };
});
