/* =========================================================================
   MODULE: CERTIFICATE STUDIO (modules/certificate-studio.js)
   Full-featured A4 Landscape & Portrait Certificate Designer, Bulk Generator
   (Single Student / Whole Batch / Exam Toppers), Live Scaled Preview,
   Signature Upload, QR Verification, and Issued Certificates Register.
   ========================================================================= */
window.CertificateStudioMod = {
  subTab: "design", // design | register
  mode: "single",   // single | batch | toppers
  selectedStuId: "",
  customName: "",
  customRoll: "",
  customFather: "",
  selectedBatch: "ALL",
  selectedExamId: "",
  topLimit: 3,
  previewIdx: 0,
  registerSearch: "",
  _resizeObs: null,

  cfg: {
    templateId: "royal_gold",
    orientation: "landscape",
    kicker: "Official Academic Honor",
    heading: "CERTIFICATE OF EXCELLENCE",
    subtitle: "Proudly Awarded To",
    awardTitle: "Outstanding Academic Performance",
    bodyText: "Roll No. {roll} ({batch}) for demonstrating exceptional dedication, consistent practice, and meritorious progress at {institute}.",
    serialPrefix: `YN-CERT-${new Date().getFullYear()}-`,
    issueDate: "",
    leftSigTitle: "Class Teacher",
    leftSigName: "",
    rightSigTitle: "Director / Principal",
    rightSigName: "",
    leftSigUrl: "",
    rightSigUrl: "",
    showLogo: true,
    showSeal: true,
    showQr: true,
    showPhoto: false,
    showSerial: true,
    showFather: false
  },

  getUtils() {
    return window.YouNexCertUtils || null;
  },

  _ensureStyles() {
    if (document.getElementById("ynCertStudioCss")) return;
    const st = document.createElement("style");
    st.id = "ynCertStudioCss";
    st.textContent = `
      .cs-grid { display:grid; grid-template-columns:minmax(0, 420px) minmax(0, 1fr); gap:18px; align-items:start; }
      @media (max-width: 980px) { .cs-grid { grid-template-columns: 1fr; } }
      .cs-panel { display:flex; flex-direction:column; gap:14px; }
      .cs-section { border-top:1px solid var(--border); padding-top:12px; display:flex; flex-direction:column; gap:9px; }
      .cs-section-lbl { font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.06em; color:var(--muted); }
      .cs-tpl-grid { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:8px; }
      @media (max-width: 480px) { .cs-tpl-grid { grid-template-columns:repeat(2, minmax(0, 1fr)); } }
      .cs-tpl-card { border:1.5px solid var(--border); border-radius:10px; padding:7px; background:var(--surface); cursor:pointer; text-align:left; font-family:inherit; transition:border-color 0.15s ease, box-shadow 0.15s ease; }
      .cs-tpl-card:hover { border-color:var(--primary); }
      .cs-tpl-card.is-active { border-color:var(--primary); box-shadow:0 0 0 2px rgba(15,92,82,0.16); background:var(--surface-2); }
      .cs-tpl-swatch { height:38px; border-radius:6px; border:2px solid #ccc; margin-bottom:5px; position:relative; overflow:hidden; display:flex; align-items:center; justify-content:center; }
      .cs-tpl-name { font-size:11.5px; font-weight:800; color:var(--text); line-height:1.15; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .cs-tpl-sub { font-size:10px; color:var(--muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .cs-chip-row { display:flex; flex-wrap:wrap; gap:4px; }
      .cs-chip { border:1px solid var(--border); background:var(--surface); color:var(--text); font-size:10.5px; font-weight:700; padding:4px 7px; border-radius:7px; cursor:pointer; white-space:nowrap; }
      .cs-chip:hover { border-color:var(--primary); color:var(--primary); }
      .cs-chip.is-active { background:var(--primary); border-color:var(--primary); color:#fff; }
      .cs-tok-btn { border:1px dashed var(--border); background:var(--surface-2); color:var(--primary); font-family:'IBM Plex Mono',monospace; font-size:10.5px; font-weight:700; padding:2px 6px; border-radius:5px; cursor:pointer; }
      .cs-tok-btn:hover { background:var(--primary); color:#fff; border-style:solid; }
      .cs-toggle-grid { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:6px 10px; }
      .cs-toggle-item { display:flex; align-items:center; gap:7px; font-size:12px; font-weight:600; color:var(--text); cursor:pointer; user-select:none; }
      .cs-preview-col { position:sticky; top:70px; display:flex; flex-direction:column; gap:10px; }
      @media (max-width: 980px) { .cs-preview-col { position:static; } }
      .cs-preview-bar { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; padding:8px 12px; background:var(--surface-2); border:1px solid var(--border); border-radius:10px; font-size:12px; }
      .cs-stage-wrap { background:#e2e8f0; border:1px solid var(--border); border-radius:12px; padding:16px; display:flex; align-items:center; justify-content:center; overflow:hidden; min-height:220px; }
      #csPreviewHost { box-shadow:0 12px 30px rgba(15,23,42,0.18); border-radius:4px; overflow:hidden; background:#fff; position:relative; margin:0 auto; flex-shrink:0; }
      .cs-stage-scaler { transform-origin:top left; position:absolute; top:0; left:0; background:#fff; }
      .cs-sig-row { display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-top:4px; }
      .cs-row-2 { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
      @media (max-width: 480px) { .cs-row-2 { grid-template-columns:1fr; } }
    `;
    document.head.appendChild(st);
  },

  _getActiveStudents() {
    return Object.values(EduSaaS.data.students || {})
      .filter((s) => s && s.status !== "Left" && s.status !== "Inactive")
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
  },

  _getAllExams() {
    return Object.values(EduSaaS.data.fullExams || {})
      .filter(Boolean)
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  },

  _getIssuedRecords() {
    const raw = EduSaaS.data.issuedCertificates || {};
    return Object.entries(raw)
      .map(([id, rec]) => ({ id, ...(rec || {}) }))
      .filter((r) => r && r.studentName)
      .sort((a, b) => Number(b.ts || 0) - Number(a.ts || 0));
  },

  _getNextSerialNum() {
    const existing = this._getIssuedRecords().length;
    return existing + 1;
  },

  _buildEffectiveCfg() {
    const issueDate = this.cfg.issueDate || EduSaaS.today();
    return {
      ...this.cfg,
      issueDate,
      issueDateDisplay: EduSaaS.formatDMY(issueDate),
      startSerialNum: this._getNextSerialNum()
    };
  },

  _getRecipients() {
    const utils = this.getUtils();
    const students = this._getActiveStudents();
    if (this.mode === "toppers") {
      const exams = this._getAllExams();
      const exam = exams.find((e) => e.id === this.selectedExamId) || exams[0];
      if (!exam || !utils) return [];
      const list = utils.extractExamToppers(exam, EduSaaS.data.students || {}, EduSaaS.data.examAttempts || {}, this.topLimit);
      return list;
    }
    if (this.mode === "batch") {
      const filtered = students.filter((s) => this.selectedBatch === "ALL" || s.batch === this.selectedBatch);
      return filtered.map((s) => ({
        stuId: s.id,
        name: s.name || "Student",
        father: s.father || "",
        admNo: s.admNo || "—",
        batch: s.batch || "",
        course: s.course || "",
        photoUrl: s.photoUrl || ""
      }));
    }
    // Single mode
    if (this.customName.trim()) {
      return [{
        stuId: "",
        name: this.customName.trim(),
        father: this.customFather.trim(),
        admNo: this.customRoll.trim() || "—",
        batch: this.selectedBatch !== "ALL" ? this.selectedBatch : "",
        course: this.cfg.awardTitle || "",
        photoUrl: ""
      }];
    }
    const stu = students.find((s) => s.id === this.selectedStuId) || students[0];
    if (!stu) {
      return [{
        stuId: "SAMPLE",
        name: "Aarav Sharma",
        father: "Rajesh Sharma",
        admNo: "101",
        batch: Object.values(EduSaaS.data.batches || {})[0]?.name || "Morning Batch",
        course: Object.values(EduSaaS.data.courses || {})[0]?.name || "Class 12th Science",
        photoUrl: "",
        rank: 1,
        score: 48,
        maxMarks: 50,
        pct: 96,
        examName: "Monthly Assessment Test"
      }];
    }
    return [{
      stuId: stu.id,
      name: stu.name || "Student",
      father: stu.father || "",
      admNo: stu.admNo || "—",
      batch: stu.batch || "",
      course: stu.course || "",
      photoUrl: stu.photoUrl || ""
    }];
  },

  applyPreset(presetId) {
    const utils = this.getUtils();
    if (!utils) return;
    const p = utils.getPresetById(presetId);
    this.cfg.templateId = p.templateId;
    this.cfg.heading = p.heading;
    this.cfg.subtitle = p.subtitle;
    this.cfg.awardTitle = p.awardTitle;
    this.cfg.bodyText = p.bodyText;
    this.cfg.kicker = p.id === "hindi_samman" ? "विशिष्ट अकादमिक सम्मान" : "Official Academic Honor";
    if (p.id === "topper" && this.mode === "single" && this._getAllExams().length) {
      this.mode = "toppers";
      this.selectedExamId = this.selectedExamId || this._getAllExams()[0].id;
    }
    this.previewIdx = 0;
    EduSaaS.renderAll();
  },

  setField(key, val, rerenderAll = false) {
    this.cfg[key] = val;
    if (rerenderAll) EduSaaS.renderAll();
    else this.updatePreviewOnly();
  },

  insertToken(fieldId, key, token) {
    const el = document.getElementById(fieldId);
    if (!el) return;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const next = el.value.slice(0, start) + token + el.value.slice(end);
    el.value = next;
    this.cfg[key] = next;
    el.focus();
    const pos = start + token.length;
    try { el.setSelectionRange(pos, pos); } catch (_) {}
    this.updatePreviewOnly();
  },

  stepPreview(delta) {
    const recs = this._getRecipients();
    if (!recs.length) return;
    this.previewIdx = (this.previewIdx + delta + recs.length) % recs.length;
    this.updatePreviewOnly();
  },

  handleSignatureUpload(side, input) {
    const file = input?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 320;
        const maxH = 120;
        const scale = Math.min(1, maxW / img.width, maxH / img.height);
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const dataUrl = c.toDataURL("image/png");
        this.cfg[side === "left" ? "leftSigUrl" : "rightSigUrl"] = dataUrl;
        EduSaaS.toast("Signature uploaded");
        EduSaaS.renderAll();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    input.value = "";
  },

  clearSignature(side) {
    this.cfg[side === "left" ? "leftSigUrl" : "rightSigUrl"] = "";
    EduSaaS.renderAll();
  },

  updatePreviewOnly() {
    const utils = this.getUtils();
    const host = document.getElementById("csPreviewHost");
    const counterEl = document.getElementById("csPreviewCounter");
    const prevBtn = document.getElementById("csPrevRecBtn");
    const nextBtn = document.getElementById("csNextRecBtn");
    const recNameEl = document.getElementById("csPreviewRecName");
    if (!utils || !host) return;

    const recipients = this._getRecipients();
    if (!recipients.length) {
      host.innerHTML = `<div style="padding:28px;text-align:center;color:#475569;font-size:13px;">No matching recipients found. Switch mode or select a student/exam with evaluated scores.</div>`;
      if (counterEl) counterEl.textContent = "0 / 0";
      if (recNameEl) recNameEl.textContent = "—";
      if (prevBtn) prevBtn.disabled = true;
      if (nextBtn) nextBtn.disabled = true;
      return;
    }

    if (this.previewIdx >= recipients.length) this.previewIdx = 0;
    const rec = recipients[this.previewIdx];
    const effCfg = this._buildEffectiveCfg();
    const serial = utils.formatSerial(effCfg.serialPrefix, effCfg.startSerialNum + this.previewIdx);
    const meta = EduSaaS.tenantMeta || { name: "Coaching Institute" };
    const qrDomId = "csLivePreviewQr";

    host.innerHTML = `<div class="cs-stage-scaler" id="csStageScaler">${utils.buildCertificateHtml(effCfg, rec, meta, { serial, index: effCfg.startSerialNum + this.previewIdx, qrDomId })}</div>`;

    if (counterEl) counterEl.textContent = `${this.previewIdx + 1} / ${recipients.length}`;
    if (recNameEl) recNameEl.textContent = `${rec.name}${rec.rank ? ` (Rank #${rec.rank})` : ""}`;
    if (prevBtn) prevBtn.disabled = recipients.length <= 1;
    if (nextBtn) nextBtn.disabled = recipients.length <= 1;

    this._fitPreviewScale();

    if (effCfg.showQr && typeof QRCode !== "undefined") {
      setTimeout(() => {
        const box = document.getElementById(qrDomId);
        if (box) this._renderQrSafe(box, box.getAttribute("data-cert-qr") || serial);
      }, 20);
    }
  },

  _renderQrSafe(box, text) {
    if (!box || typeof QRCode === "undefined") return;
    box.innerHTML = "";
    const safeText = String(text || "CERT").slice(0, 120);
    try {
      new QRCode(box, { text: safeText, width: 54, height: 54, correctLevel: QRCode.CorrectLevel.M });
    } catch (_) {
      try {
        box.innerHTML = "";
        new QRCode(box, { text: safeText.slice(0, 72), width: 54, height: 54, correctLevel: QRCode.CorrectLevel.L });
      } catch (__) {
        box.textContent = "QR";
      }
    }
  },

  _fitPreviewScale() {
    const wrap = document.getElementById("csStageWrap");
    const scaler = document.getElementById("csStageScaler");
    if (!wrap || !scaler) return;
    const isLand = (this.cfg.orientation || "landscape") !== "portrait";
    const sheetEl = scaler.querySelector(".yn-cert-sheet");
    const naturalW = (sheetEl && sheetEl.offsetWidth) || Math.round((isLand ? 297 : 210) * 3.7795275591);
    const naturalH = (sheetEl && sheetEl.offsetHeight) || Math.round((isLand ? 210 : 297) * 3.7795275591);
    const availW = Math.max(220, wrap.clientWidth - 32);
    const maxH = window.innerWidth >= 980 ? Math.max(360, window.innerHeight - 250) : 420;
    const scale = Math.min(1, availW / naturalW, maxH / naturalH);
    const wPx = Math.floor(naturalW * scale);
    const hPx = Math.floor(naturalH * scale);
    scaler.style.width = `${naturalW}px`;
    scaler.style.height = `${naturalH}px`;
    scaler.style.transform = `scale(${scale})`;
    const inner = scaler.parentElement;
    if (inner) {
      inner.style.width = `${wPx}px`;
      inner.style.height = `${hPx}px`;
    }
  },

  _attachResizeWatcher() {
    const wrap = document.getElementById("csStageWrap");
    if (!wrap) return;
    if (this._resizeObs) {
      try { this._resizeObs.disconnect(); } catch (_) {}
    }
    if (typeof ResizeObserver !== "undefined") {
      this._resizeObs = new ResizeObserver(() => this._fitPreviewScale());
      this._resizeObs.observe(wrap);
    }
  },

  _hydratePrintQrs() {
    if (typeof QRCode === "undefined") return;
    document.querySelectorAll("[data-cert-qr]").forEach((el) => {
      if (el.id === "csLivePreviewQr") return;
      if (el.querySelector("canvas, img")) return;
      this._renderQrSafe(el, el.getAttribute("data-cert-qr") || "CERT");
    });
  },

  async saveToRegister(recipients, effCfg, showToast = true) {
    if (!EduSaaS.canWrite() || !EduSaaS.db || !EduSaaS.session?.tenantId) return;
    const tid = EduSaaS.session.tenantId;
    const utils = this.getUtils();
    const baseNum = effCfg.startSerialNum;
    const updates = {};
    recipients.forEach((rec, idx) => {
      const id = `CERT_${Date.now()}_${idx}`;
      const serial = utils.formatSerial(effCfg.serialPrefix, baseNum + idx);
      const awardResolved = utils.interpolateCertText(effCfg.awardTitle, {
        name: rec.name, roll: rec.admNo, batch: rec.batch, course: rec.course,
        rank: rec.rank ?? "", score: rec.score ?? "", maxMarks: rec.maxMarks ?? "", pct: rec.pct ?? "", exam: rec.examName || ""
      });
      updates[id] = {
        id,
        serial,
        stuId: rec.stuId || "",
        studentName: rec.name || "Student",
        father: rec.father || "",
        rollNo: rec.admNo || "—",
        batch: rec.batch || "",
        course: rec.course || "",
        photoUrl: rec.photoUrl || "",
        rank: rec.rank ?? null,
        score: rec.score ?? null,
        maxMarks: rec.maxMarks ?? null,
        pct: rec.pct ?? null,
        examName: rec.examName || "",
        awardTitle: awardResolved,
        heading: effCfg.heading,
        subtitle: effCfg.subtitle,
        kicker: effCfg.kicker,
        bodyText: effCfg.bodyText,
        templateId: effCfg.templateId,
        orientation: effCfg.orientation,
        issueDate: effCfg.issueDate,
        leftSigTitle: effCfg.leftSigTitle,
        leftSigName: effCfg.leftSigName,
        rightSigTitle: effCfg.rightSigTitle,
        rightSigName: effCfg.rightSigName,
        showSeal: effCfg.showSeal,
        showQr: effCfg.showQr,
        showSerial: effCfg.showSerial,
        showLogo: effCfg.showLogo,
        showPhoto: effCfg.showPhoto,
        showFather: effCfg.showFather,
        ts: Date.now()
      };
    });
    try {
      await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/issuedCertificates`).update(updates);
      EduSaaS.data.issuedCertificates = { ...(EduSaaS.data.issuedCertificates || {}), ...updates };
      if (showToast) EduSaaS.toast(`${recipients.length} certificate(s) saved to register`);
    } catch (_) {
      if (showToast) EduSaaS.toast("Could not save to register", "err");
    }
  },

  async printCertificates(saveRecord = true) {
    const utils = this.getUtils();
    if (!utils) return EduSaaS.toast("Certificate engine missing");
    const recipients = this._getRecipients();
    if (!recipients.length) return EduSaaS.toast("No students / toppers selected");
    const effCfg = this._buildEffectiveCfg();
    const meta = EduSaaS.tenantMeta || { name: "Coaching Institute" };
    const docHtml = utils.buildCertificateDocumentHtml(effCfg, recipients, meta);
    const docTitle = recipients.length === 1
      ? `Certificate — ${recipients[0].name}`
      : `Certificates (${recipients.length}) — ${effCfg.heading}`;

    if (saveRecord && EduSaaS.canWrite()) {
      this.saveToRegister(recipients, effCfg, false);
    }

    EduSaaS.printA4(docHtml, docTitle);
    setTimeout(() => this._hydratePrintQrs(), 180);
    setTimeout(() => this._hydratePrintQrs(), 550);
  },

  reprintFromRegister(certId) {
    const rec = (EduSaaS.data.issuedCertificates || {})[certId];
    const utils = this.getUtils();
    if (!rec || !utils) return;
    const cfg = {
      ...this.cfg,
      templateId: rec.templateId || this.cfg.templateId,
      orientation: rec.orientation || "landscape",
      kicker: rec.kicker || "Official Academic Honor",
      heading: rec.heading || "CERTIFICATE OF EXCELLENCE",
      subtitle: rec.subtitle || "Proudly Awarded To",
      awardTitle: rec.awardTitle || "",
      bodyText: rec.bodyText || this.cfg.bodyText,
      issueDate: rec.issueDate || EduSaaS.today(),
      issueDateDisplay: EduSaaS.formatDMY(rec.issueDate || EduSaaS.today()),
      leftSigTitle: rec.leftSigTitle || this.cfg.leftSigTitle,
      leftSigName: rec.leftSigName || this.cfg.leftSigName,
      rightSigTitle: rec.rightSigTitle || this.cfg.rightSigTitle,
      rightSigName: rec.rightSigName || this.cfg.rightSigName,
      showLogo: rec.showLogo !== false,
      showSeal: rec.showSeal !== false,
      showQr: rec.showQr !== false,
      showPhoto: Boolean(rec.showPhoto),
      showSerial: rec.showSerial !== false,
      showFather: Boolean(rec.showFather)
    };
    const recipient = {
      stuId: rec.stuId || "",
      name: rec.studentName,
      father: rec.father || "",
      admNo: rec.rollNo || "—",
      batch: rec.batch || "",
      course: rec.course || "",
      photoUrl: rec.photoUrl || "",
      rank: rec.rank,
      score: rec.score,
      maxMarks: rec.maxMarks,
      pct: rec.pct,
      examName: rec.examName || "",
      serial: rec.serial
    };
    const docHtml = utils.buildCertificateDocumentHtml(cfg, [recipient], EduSaaS.tenantMeta || { name: "Coaching Institute" });
    EduSaaS.printA4(docHtml, `Certificate — ${rec.studentName}`);
    setTimeout(() => this._hydratePrintQrs(), 180);
    setTimeout(() => this._hydratePrintQrs(), 550);
  },

  updateRegisterTableOnly() {
    const tbody = document.getElementById("csRegTbody");
    const utils = this.getUtils();
    if (!tbody || !utils) return;
    const issued = this._getIssuedRecords();
    const q = (this.registerSearch || "").trim().toLowerCase();
    const filtered = q
      ? issued.filter((r) => `${r.serial || ""} ${r.studentName || ""} ${r.rollNo || ""} ${r.awardTitle || ""} ${r.batch || ""}`.toLowerCase().includes(q))
      : issued;
    const esc = (v) => EduSaaS.esc(v);
    tbody.innerHTML = filtered.map((r) => `
      <tr>
        <td style="font-family:'IBM Plex Mono',monospace;font-weight:700;font-size:12px;">${esc(r.serial || "—")}</td>
        <td><b>${esc(r.studentName)}</b>${r.batch ? `<div style="font-size:11px;color:var(--muted);">${esc(r.batch)}</div>` : ""}</td>
        <td>${esc(r.rollNo || "—")}</td>
        <td>${esc(r.awardTitle || r.heading || "—")}</td>
        <td style="font-size:12px;">${esc(utils.getTemplateById(r.templateId).name)}</td>
        <td style="font-size:12px;">${EduSaaS.formatDMY(r.issueDate)}</td>
        <td>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" onclick="CertificateStudioMod.reprintFromRegister('${esc(r.id)}')">Re-Print</button>
            <button type="button" class="btn btn-danger btn-sm" onclick="CertificateStudioMod.deleteRegisterItem('${esc(r.id)}')">Delete</button>
          </div>
        </td>
      </tr>
    `).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:26px;">Abhi koi certificate issued nahi hua hai. <b>Design &amp; Generate</b> tab se apna pehla certificate banayein.</td></tr>`;
  },

  async deleteRegisterItem(certId) {
    if (!EduSaaS.canWrite() || !EduSaaS.db || !EduSaaS.session?.tenantId) return;
    if (!confirm("Is certificate record ko Register se delete karein?")) return;
    const tid = EduSaaS.session.tenantId;
    try {
      await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/issuedCertificates/${certId}`).remove();
      if (EduSaaS.data.issuedCertificates) delete EduSaaS.data.issuedCertificates[certId];
      EduSaaS.toast("Record deleted");
      EduSaaS.renderAll();
    } catch (_) {
      EduSaaS.toast("Delete failed", "err");
    }
  }
};

EduSaaS.registerModule({
  id: "certstudio",
  title: "Certificate Studio",
  shortTitle: "Certificates",
  icon: "workspace_premium",
  featureKey: "id_card_studio",
  order: 14.5,
  render(el, app) {
    const mod = window.CertificateStudioMod;
    mod._ensureStyles();
    const utils = mod.getUtils();
    if (!utils) {
      el.innerHTML = `<div class="card"><div class="card-title">Certificate Studio failed to load.</div></div>`;
      return;
    }

    const students = mod._getActiveStudents();
    const batches = Object.values(app.data.batches || {});
    const exams = mod._getAllExams();
    const issued = mod._getIssuedRecords();
    const recipients = mod._getRecipients();
    if (!mod.selectedStuId && students.length) mod.selectedStuId = students[0].id;
    if (!mod.selectedExamId && exams.length) mod.selectedExamId = exams[0].id;
    if (!mod.cfg.issueDate) mod.cfg.issueDate = app.today();

    const isDesign = mod.subTab === "design";
    const tokens = ["{name}", "{roll}", "{batch}", "{rank}", "{score}", "{maxMarks}", "{pct}", "{exam}", "{course}"];

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Certificate Studio</div>
            <div style="font-size:12px;color:var(--muted);margin-top:2px;">Design A4 Landscape &amp; Portrait certificates, auto-import OMR Toppers, bulk print with QR verification</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn ${isDesign ? "btn-primary" : "btn-outline"} btn-sm" onclick="CertificateStudioMod.subTab='design';EduSaaS.renderAll()">
              <span class="material-icons-round" style="font-size:16px;">palette</span> Design &amp; Generate
            </button>
            <button type="button" class="btn ${!isDesign ? "btn-primary" : "btn-outline"} btn-sm" onclick="CertificateStudioMod.subTab='register';EduSaaS.renderAll()">
              <span class="material-icons-round" style="font-size:16px;">inventory_2</span> Issued Register (${issued.length})
            </button>
          </div>
        </div>

        ${isDesign ? `
          <div class="cs-grid">
            <!-- LEFT: CONTROLS -->
            <div class="cs-panel">
              <!-- Recipient Mode -->
              <div style="display:flex;flex-direction:column;gap:8px;">
                <div class="cs-section-lbl">1. Recipients Mode</div>
                <div class="cs-chip-row">
                  <button type="button" class="cs-chip ${mod.mode === "single" ? "is-active" : ""}" onclick="CertificateStudioMod.mode='single';CertificateStudioMod.previewIdx=0;EduSaaS.renderAll()">Single Student</button>
                  <button type="button" class="cs-chip ${mod.mode === "batch" ? "is-active" : ""}" onclick="CertificateStudioMod.mode='batch';CertificateStudioMod.previewIdx=0;EduSaaS.renderAll()">Whole Batch</button>
                  <button type="button" class="cs-chip ${mod.mode === "toppers" ? "is-active" : ""}" onclick="CertificateStudioMod.mode='toppers';CertificateStudioMod.previewIdx=0;EduSaaS.renderAll()">Exam Toppers</button>
                </div>

                ${mod.mode === "single" ? `
                  <div class="form-group" style="margin:0;">
                    <label>Select Enrolled Student</label>
                    <select onchange="CertificateStudioMod.selectedStuId=this.value;CertificateStudioMod.customName='';CertificateStudioMod.updatePreviewOnly()">
                      ${students.map((s) => `<option value="${app.esc(s.id)}" ${mod.selectedStuId === s.id ? "selected" : ""}>Roll ${app.esc(s.admNo)} — ${app.esc(s.name)} (${app.esc(s.batch)})</option>`).join("") || `<option value="">Sample Student</option>`}
                    </select>
                  </div>
                  <div class="cs-row-2">
                    <div class="form-group" style="margin:0;">
                      <label>Or Custom Name</label>
                      <input class="input" placeholder="Guest / Custom Name" value="${app.esc(mod.customName)}" oninput="CertificateStudioMod.customName=this.value;CertificateStudioMod.updatePreviewOnly()" />
                    </div>
                    <div class="form-group" style="margin:0;">
                      <label>Custom Roll / ID</label>
                      <input class="input" placeholder="e.g. 2026-01" value="${app.esc(mod.customRoll)}" oninput="CertificateStudioMod.customRoll=this.value;CertificateStudioMod.updatePreviewOnly()" />
                    </div>
                  </div>
                ` : mod.mode === "batch" ? `
                  <div class="form-group" style="margin:0;">
                    <label>Target Batch (${recipients.length} student${recipients.length === 1 ? "" : "s"})</label>
                    <select onchange="CertificateStudioMod.selectedBatch=this.value;CertificateStudioMod.previewIdx=0;EduSaaS.renderAll()">
                      <option value="ALL" ${mod.selectedBatch === "ALL" ? "selected" : ""}>All Active Batches (${students.length})</option>
                      ${batches.map((b) => `<option value="${app.esc(b.name)}" ${mod.selectedBatch === b.name ? "selected" : ""}>${app.esc(b.name)}</option>`).join("")}
                    </select>
                  </div>
                ` : `
                  <div class="cs-row-2">
                    <div class="form-group" style="margin:0;">
                      <label>Select OMR / Offline Exam</label>
                      <select onchange="CertificateStudioMod.selectedExamId=this.value;CertificateStudioMod.previewIdx=0;EduSaaS.renderAll()">
                        ${exams.map((ex) => `<option value="${app.esc(ex.id)}" ${mod.selectedExamId === ex.id ? "selected" : ""}>${app.esc(ex.name || ex.title)}</option>`).join("") || `<option value="">No exams created yet</option>`}
                      </select>
                    </div>
                    <div class="form-group" style="margin:0;">
                      <label>Top Rankers</label>
                      <select onchange="CertificateStudioMod.topLimit=Number(this.value)||0;CertificateStudioMod.previewIdx=0;EduSaaS.renderAll()">
                        <option value="1" ${mod.topLimit === 1 ? "selected" : ""}>Rank #1 Only</option>
                        <option value="3" ${mod.topLimit === 3 ? "selected" : ""}>Top 3 Rankers</option>
                        <option value="5" ${mod.topLimit === 5 ? "selected" : ""}>Top 5 Rankers</option>
                        <option value="10" ${mod.topLimit === 10 ? "selected" : ""}>Top 10 Rankers</option>
                        <option value="0" ${mod.topLimit === 0 ? "selected" : ""}>All Evaluated</option>
                      </select>
                    </div>
                  </div>
                `}
              </div>

              <!-- Quick Presets -->
              <div class="cs-section">
                <div class="cs-section-lbl">2. Quick Presets</div>
                <div class="cs-chip-row">
                  ${utils.PRESETS.map((p) => `<button type="button" class="cs-chip" onclick="CertificateStudioMod.applyPreset('${p.id}')">${app.esc(p.label)}</button>`).join("")}
                </div>
              </div>

              <!-- Template Picker -->
              <div class="cs-section">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <div class="cs-section-lbl">3. Template Design</div>
                  <div class="cs-chip-row">
                    <button type="button" class="cs-chip ${mod.cfg.orientation === "landscape" ? "is-active" : ""}" onclick="CertificateStudioMod.setField('orientation','landscape',true)">Landscape</button>
                    <button type="button" class="cs-chip ${mod.cfg.orientation === "portrait" ? "is-active" : ""}" onclick="CertificateStudioMod.setField('orientation','portrait',true)">Portrait</button>
                  </div>
                </div>
                <div class="cs-tpl-grid">
                  ${utils.TEMPLATES.map((t) => `
                    <button type="button" class="cs-tpl-card ${mod.cfg.templateId === t.id ? "is-active" : ""}" onclick="CertificateStudioMod.setField('templateId','${t.id}',true)">
                      <div class="cs-tpl-swatch" style="background:${t.bg};border-color:${t.primary};">
                        <div style="position:absolute;inset:3px;border:1px solid ${t.accent};border-radius:3px;"></div>
                        <span style="width:14px;height:14px;border-radius:50%;background:${t.accent};display:inline-block;"></span>
                      </div>
                      <div class="cs-tpl-name">${app.esc(t.name)}</div>
                      <div class="cs-tpl-sub">${app.esc(t.sub)}</div>
                    </button>
                  `).join("")}
                </div>
              </div>

              <!-- Content Fields -->
              <div class="cs-section">
                <div class="cs-section-lbl">4. Certificate Text</div>
                <div class="cs-row-2">
                  <div class="form-group" style="margin:0;">
                    <label>Heading</label>
                    <input class="input" value="${app.esc(mod.cfg.heading)}" oninput="CertificateStudioMod.setField('heading',this.value)" />
                  </div>
                  <div class="form-group" style="margin:0;">
                    <label>Kicker Line</label>
                    <input class="input" value="${app.esc(mod.cfg.kicker)}" oninput="CertificateStudioMod.setField('kicker',this.value)" />
                  </div>
                </div>
                <div class="cs-row-2">
                  <div class="form-group" style="margin:0;">
                    <label>Subtitle</label>
                    <input class="input" value="${app.esc(mod.cfg.subtitle)}" oninput="CertificateStudioMod.setField('subtitle',this.value)" />
                  </div>
                  <div class="form-group" style="margin:0;">
                    <label>Award / Course Title</label>
                    <input class="input" id="csAwardInput" value="${app.esc(mod.cfg.awardTitle)}" oninput="CertificateStudioMod.setField('awardTitle',this.value)" />
                  </div>
                </div>
                <div class="form-group" style="margin:0;">
                  <label>Body Message (Auto-fills placeholders)</label>
                  <textarea id="csBodyInput" rows="3" oninput="CertificateStudioMod.setField('bodyText',this.value)">${app.esc(mod.cfg.bodyText)}</textarea>
                  <div class="cs-chip-row" style="margin-top:5px;">
                    ${tokens.map((tk) => `<button type="button" class="cs-tok-btn" onclick="CertificateStudioMod.insertToken('csBodyInput','bodyText','${tk}')">${tk}</button>`).join("")}
                  </div>
                </div>
                <div class="cs-row-2">
                  <div class="form-group" style="margin:0;">
                    <label>Issue Date</label>
                    <input type="date" class="input" value="${app.esc(mod.cfg.issueDate)}" onchange="CertificateStudioMod.setField('issueDate',this.value)" />
                  </div>
                  <div class="form-group" style="margin:0;">
                    <label>Serial Prefix</label>
                    <input class="input" value="${app.esc(mod.cfg.serialPrefix)}" oninput="CertificateStudioMod.setField('serialPrefix',this.value)" />
                  </div>
                </div>
              </div>

              <!-- Signatories & Toggles -->
              <div class="cs-section">
                <div class="cs-section-lbl">5. Signatories &amp; Options</div>
                <div class="cs-row-2">
                  <div class="form-group" style="margin:0;">
                    <label>Left Signatory Title</label>
                    <input class="input" value="${app.esc(mod.cfg.leftSigTitle)}" oninput="CertificateStudioMod.setField('leftSigTitle',this.value)" />
                    <input class="input" style="margin-top:5px;" placeholder="Name (optional)" value="${app.esc(mod.cfg.leftSigName)}" oninput="CertificateStudioMod.setField('leftSigName',this.value)" />
                    <div class="cs-sig-row">
                      <label class="cs-chip" style="cursor:pointer;">Upload Sign PNG
                        <input type="file" accept="image/png,image/jpeg,image/webp" style="display:none;" onchange="CertificateStudioMod.handleSignatureUpload('left',this)" />
                      </label>
                      ${mod.cfg.leftSigUrl ? `<button type="button" class="cs-chip" onclick="CertificateStudioMod.clearSignature('left')">Clear</button>` : ""}
                    </div>
                  </div>
                  <div class="form-group" style="margin:0;">
                    <label>Right Signatory Title</label>
                    <input class="input" value="${app.esc(mod.cfg.rightSigTitle)}" oninput="CertificateStudioMod.setField('rightSigTitle',this.value)" />
                    <input class="input" style="margin-top:5px;" placeholder="Name (optional)" value="${app.esc(mod.cfg.rightSigName)}" oninput="CertificateStudioMod.setField('rightSigName',this.value)" />
                    <div class="cs-sig-row">
                      <label class="cs-chip" style="cursor:pointer;">Upload Sign PNG
                        <input type="file" accept="image/png,image/jpeg,image/webp" style="display:none;" onchange="CertificateStudioMod.handleSignatureUpload('right',this)" />
                      </label>
                      ${mod.cfg.rightSigUrl ? `<button type="button" class="cs-chip" onclick="CertificateStudioMod.clearSignature('right')">Clear</button>` : ""}
                    </div>
                  </div>
                </div>

                <div class="cs-toggle-grid" style="margin-top:4px;">
                  <label class="cs-toggle-item"><input type="checkbox" ${mod.cfg.showSeal ? "checked" : ""} onchange="CertificateStudioMod.setField('showSeal',this.checked)" /> Gold Seal</label>
                  <label class="cs-toggle-item"><input type="checkbox" ${mod.cfg.showQr ? "checked" : ""} onchange="CertificateStudioMod.setField('showQr',this.checked)" /> Verify QR Code</label>
                  <label class="cs-toggle-item"><input type="checkbox" ${mod.cfg.showPhoto ? "checked" : ""} onchange="CertificateStudioMod.setField('showPhoto',this.checked)" /> Student Photo</label>
                  <label class="cs-toggle-item"><input type="checkbox" ${mod.cfg.showSerial ? "checked" : ""} onchange="CertificateStudioMod.setField('showSerial',this.checked)" /> Serial Number</label>
                  <label class="cs-toggle-item"><input type="checkbox" ${mod.cfg.showLogo ? "checked" : ""} onchange="CertificateStudioMod.setField('showLogo',this.checked)" /> Institute Logo</label>
                  <label class="cs-toggle-item"><input type="checkbox" ${mod.cfg.showFather ? "checked" : ""} onchange="CertificateStudioMod.setField('showFather',this.checked)" /> Father's Name</label>
                </div>
              </div>

              <!-- Actions -->
              <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:6px;">
                <button type="button" class="btn btn-primary" style="flex:1;" onclick="CertificateStudioMod.printCertificates(true)">
                  <span class="material-icons-round" style="font-size:18px;">print</span>
                  Print / Save PDF (${recipients.length})
                </button>
                <button type="button" class="btn btn-outline" onclick="CertificateStudioMod.saveToRegister(CertificateStudioMod._getRecipients(), CertificateStudioMod._buildEffectiveCfg(), true)">
                  Save Only
                </button>
              </div>
            </div>

            <!-- RIGHT: LIVE SCALED A4 PREVIEW -->
            <div class="cs-preview-col">
              <div class="cs-preview-bar">
                <div style="min-width:0;">
                  <div style="font-weight:800;color:var(--text);">Live ${mod.cfg.orientation === "landscape" ? "A4 Landscape (297×210mm)" : "A4 Portrait (210×297mm)"} Preview</div>
                  <div style="font-size:11.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" id="csPreviewRecName">—</div>
                </div>
                <div style="display:flex;align-items:center;gap:6px;">
                  <button type="button" id="csPrevRecBtn" class="btn btn-outline btn-sm" style="padding:3px 8px;" onclick="CertificateStudioMod.stepPreview(-1)">←</button>
                  <span id="csPreviewCounter" style="font-family:'IBM Plex Mono',monospace;font-size:12px;font-weight:700;">1 / 1</span>
                  <button type="button" id="csNextRecBtn" class="btn btn-outline btn-sm" style="padding:3px 8px;" onclick="CertificateStudioMod.stepPreview(1)">→</button>
                </div>
              </div>

              <div class="cs-stage-wrap" id="csStageWrap">
                <div id="csPreviewHost"></div>
              </div>
            </div>
          </div>
        ` : (() => {
          const q = (mod.registerSearch || "").trim().toLowerCase();
          const filtered = q
            ? issued.filter((r) => `${r.serial || ""} ${r.studentName || ""} ${r.rollNo || ""} ${r.awardTitle || ""} ${r.batch || ""}`.toLowerCase().includes(q))
            : issued;
          return `
            <div class="toolbar" style="margin-bottom:12px;">
              <input id="csRegSearchInput" class="input" style="flex:1;min-width:200px;" placeholder="Search serial no, student name, roll or award..." value="${app.esc(mod.registerSearch)}" oninput="CertificateStudioMod.registerSearch=this.value;CertificateStudioMod.updateRegisterTableOnly()" />
            </div>
            <div class="table-wrap"><table>
              <thead>
                <tr><th>Serial No.</th><th>Student</th><th>Roll</th><th>Award Title</th><th>Template</th><th>Issued Date</th><th>Actions</th></tr>
              </thead>
              <tbody id="csRegTbody">
                ${filtered.map((r) => `
                  <tr>
                    <td style="font-family:'IBM Plex Mono',monospace;font-weight:700;font-size:12px;">${app.esc(r.serial || "—")}</td>
                    <td><b>${app.esc(r.studentName)}</b>${r.batch ? `<div style="font-size:11px;color:var(--muted);">${app.esc(r.batch)}</div>` : ""}</td>
                    <td>${app.esc(r.rollNo || "—")}</td>
                    <td>${app.esc(r.awardTitle || r.heading || "—")}</td>
                    <td style="font-size:12px;">${app.esc(utils.getTemplateById(r.templateId).name)}</td>
                    <td style="font-size:12px;">${app.formatDMY(r.issueDate)}</td>
                    <td>
                      <div style="display:flex;gap:5px;flex-wrap:wrap;">
                        <button type="button" class="btn btn-primary btn-sm" onclick="CertificateStudioMod.reprintFromRegister('${app.esc(r.id)}')">Re-Print</button>
                        <button type="button" class="btn btn-danger btn-sm" onclick="CertificateStudioMod.deleteRegisterItem('${app.esc(r.id)}')">Delete</button>
                      </div>
                    </td>
                  </tr>
                `).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:26px;">Abhi koi certificate issued nahi hua hai. <b>Design &amp; Generate</b> tab se apna pehla certificate banayein.</td></tr>`}
              </tbody>
            </table></div>
          `;
        })()}
      </div>
    `;

    if (isDesign) {
      setTimeout(() => {
        mod.updatePreviewOnly();
        mod._attachResizeWatcher();
      }, 20);
    }
  }
});
