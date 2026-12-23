/* =========================================================================
   MODULE: QUICK OMR SCANNER — EXAM ID FIRST (modules/quick-scanner.js)
   Enter a 4-digit Exam ID (1000–9999) to auto-fetch Exam Config + Answer
   Keys (Sets A–J) and launch the OMR Scanner immediately.
   ========================================================================= */
window.QuickScannerMod = {
  codeInput: "",
  errorMsg: "",
  pendingExam: null, // Held when matched exam is missing Answer Keys
  autoSubmitting: false,

  getUtils() {
    return window.YouNexExamCodeUtils || null;
  },

  getAllExams() {
    if (window.FullExamMod && typeof window.FullExamMod.getAllExams === "function") {
      return window.FullExamMod.getAllExams();
    }
    const raw = Object.values((window.EduSaaS?.data?.fullExams) || {});
    const u = this.getUtils();
    return u ? u.ensureExamCodesMap(raw).enrichedExams : raw;
  },

  openEntry() {
    this.errorMsg = "";
    this.pendingExam = null;
    if (window.FullExamMod) {
      window.FullExamMod.launchedFromQuickScan = false;
      window.FullExamMod._syncStudioMode(false);
    }
    EduSaaS.switchTab("quickscan");
    setTimeout(() => this.focusDigit(0), 60);
  },

  focusDigit(idx) {
    const el = document.getElementById(`qsDigit${idx}`);
    if (el) {
      el.focus();
      try { el.select(); } catch (_) {}
    }
  },

  getEnteredCode() {
    let out = "";
    for (let i = 0; i < 4; i++) {
      const el = document.getElementById(`qsDigit${i}`);
      out += el ? String(el.value || "").replace(/\D/g, "").slice(0, 1) : "";
    }
    return out;
  },

  setDigits(str) {
    const d = String(str || "").replace(/\D/g, "").slice(0, 4);
    this.codeInput = d;
    for (let i = 0; i < 4; i++) {
      const el = document.getElementById(`qsDigit${i}`);
      if (el) el.value = d[i] || "";
    }
  },

  handleDigitInput(idx, el) {
    const cleaned = String(el.value || "").replace(/\D/g, "");
    if (cleaned.length > 1) {
      this.setDigits(cleaned);
      if (cleaned.length >= 4) {
        this.lookupAndLaunch(cleaned.slice(0, 4));
      } else {
        this.focusDigit(Math.min(3, cleaned.length));
      }
      return;
    }
    el.value = cleaned;
    this.codeInput = this.getEnteredCode();
    if (this.errorMsg || this.pendingExam) {
      this.errorMsg = "";
      this.pendingExam = null;
      const errBox = document.getElementById("qsErrorBox");
      if (errBox) errBox.style.display = "none";
    }
    if (cleaned && idx < 3) {
      this.focusDigit(idx + 1);
    }
    if (this.codeInput.length === 4) {
      this.lookupAndLaunch(this.codeInput);
    }
  },

  handleDigitKeydown(idx, ev) {
    if (ev.key === "Backspace") {
      const cur = ev.target.value;
      if (!cur && idx > 0) {
        ev.preventDefault();
        const prev = document.getElementById(`qsDigit${idx - 1}`);
        if (prev) {
          prev.value = "";
          prev.focus();
        }
        this.codeInput = this.getEnteredCode();
      }
    } else if (ev.key === "ArrowLeft" && idx > 0) {
      ev.preventDefault();
      this.focusDigit(idx - 1);
    } else if (ev.key === "ArrowRight" && idx < 3) {
      ev.preventDefault();
      this.focusDigit(idx + 1);
    } else if (ev.key === "Enter") {
      ev.preventDefault();
      this.lookupAndLaunch(this.getEnteredCode());
    }
  },

  handlePaste(ev) {
    const text = (ev.clipboardData || window.clipboardData)?.getData("text") || "";
    const digits = String(text).replace(/\D/g, "").slice(0, 4);
    if (!digits) return;
    ev.preventDefault();
    this.setDigits(digits);
    if (digits.length === 4) {
      this.lookupAndLaunch(digits);
    } else {
      this.focusDigit(Math.min(3, digits.length));
    }
  },

  clearEntry() {
    this.codeInput = "";
    this.errorMsg = "";
    this.pendingExam = null;
    EduSaaS.renderAll();
    setTimeout(() => this.focusDigit(0), 50);
  },

  lookupAndLaunch(rawCode) {
    const u = this.getUtils();
    const digits = String(rawCode || this.getEnteredCode()).replace(/\D/g, "");
    this.codeInput = digits.slice(0, 4);

    if (digits.length !== 4 || !u || !u.isValidExamCode(digits)) {
      this.pendingExam = null;
      this.errorMsg = "Please enter a valid 4-digit Exam ID (1000–9999).";
      EduSaaS.renderAll();
      setTimeout(() => this.focusDigit(Math.min(3, digits.length)), 40);
      return;
    }

    const exams = this.getAllExams();
    const exam = u.findExamByCode(exams, digits);
    if (!exam) {
      this.pendingExam = null;
      this.codeInput = "";
      this.errorMsg = `No exam found for Exam ID #${digits}. Check the code on your exam list and try again.`;
      EduSaaS.renderAll();
      setTimeout(() => this.focusDigit(0), 40);
      return;
    }

    const keySummary = u.summarizeExamKeyReadiness(exam);
    if (!keySummary.hasKeys) {
      this.errorMsg = "";
      this.pendingExam = exam;
      EduSaaS.renderAll();
      return;
    }

    this.launchExamScanner(exam.id, "scanner");
  },

  launchExamScanner(examId, tab = "scanner") {
    this.errorMsg = "";
    this.pendingExam = null;
    if (!window.FullExamMod) return;
    window.FullExamMod.launchedFromQuickScan = true;
    window.FullExamMod.scannerSubTab = "omr";

    // Only open Exam Studio when user explicitly asks to add missing Answer Keys
    if (tab !== "scanner") {
      EduSaaS.activeTab = "fullexam";
      document.querySelectorAll(".nav-item").forEach(el => el.classList.toggle("active", el.dataset.tab === "fullexam"));
      document.querySelectorAll(".bnav-item").forEach(el => el.classList.toggle("active", el.dataset.btab === "fullexam"));
      document.querySelectorAll(".section").forEach(sec => sec.classList.toggle("active", sec.id === "sec-fullexam"));
      const tEl = document.getElementById("topTitle");
      if (tEl) tEl.textContent = "Offline & OMR Exams";
      const gEl = document.getElementById("topGroupLabel");
      if (gEl) gEl.textContent = "Finance & Exams";
      window.FullExamMod.openExamWorkspace(examId, tab);
      return;
    }

    // Directly open fullscreen Rapid Batch Scanner (and nothing else)
    window.FullExamMod.activeExamId = examId;
    if (typeof window.FullExamMod._syncStudioMode === "function") {
      window.FullExamMod._syncStudioMode(false);
    }
    const ex = window.FullExamMod.getActiveExam();
    const ks = ex ? this.getUtils()?.summarizeExamKeyReadiness(ex) : null;
    const code = ex?.examCode || "";
    const subParts = [
      code ? `ID #${code}` : "",
      ex?.subject || "",
      ks && ks.hasKeys ? `${ks.rangeLabel} · ${ks.qCount}Q` : "No Key"
    ].filter(Boolean).join(" · ");

    if (!window.YouNexLiveOmr || typeof window.FullExamMod.openLiveOmrScanner !== "function") {
      EduSaaS.toast("Rapid Batch Scanner module load nahi hua — page refresh karein.");
      return;
    }

    window.FullExamMod.openLiveOmrScanner(true, {
      examSubLabel: subParts,
      closeLabel: "Back to Exam ID",
      onClose: (scannedCount) => {
        this.codeInput = "";
        this.errorMsg = "";
        this.pendingExam = null;
        window.FullExamMod.launchedFromQuickScan = false;
        EduSaaS.switchTab("quickscan");
        if (scannedCount > 0) {
          EduSaaS.toast(`Exam #${code}: ${scannedCount} sheet(s) scanned!`);
        }
        setTimeout(() => this.focusDigit(0), 60);
      }
    });

    if (ex) {
      if (ks && ks.hasKeys) {
        EduSaaS.toast(`Exam #${code} · Rapid Batch Scanner ready (${ks.rangeLabel}, ${ks.qCount}Q)`);
      } else {
        EduSaaS.toast(`Exam #${code} · Rapid Batch Scanner open`);
      }
    }
  }
};

EduSaaS.registerModule({
  id: "quickscan",
  title: "Quick OMR Scanner",
  shortTitle: "Scan",
  icon: "qr_code_scanner",
  featureKey: "omr_generator",
  order: 11,

  render(el, app) {
    const qs = QuickScannerMod;
    const u = qs.getUtils();
    const exams = qs.getAllExams();
    const recentExams = exams.slice(0, 6);
    const digits = String(qs.codeInput || "").padEnd(4, " ");
    const pending = qs.pendingExam;
    const pendingMeta = pending && u ? u.buildQuickScanMeta(pending) : null;

    el.innerHTML = `
      <style>
        .qs-wrap{max-width:520px;margin:8px auto 18px;display:flex;flex-direction:column;gap:10px;}
        .qs-hero{background:var(--surface,#fff);border:1px solid var(--border);border-radius:10px;padding:18px 16px 16px;text-align:center;}
        .qs-ico{width:36px;height:36px;border-radius:8px;margin:0 auto 8px;display:flex;align-items:center;justify-content:center;background:var(--surface-2,#efede7);border:1px solid var(--border);color:var(--primary,#0f5c4d);}
        .qs-title{font-size:16px;font-weight:700;color:var(--text);letter-spacing:-0.015em;margin:0;}
        .qs-sub{font-size:11.5px;color:var(--muted);margin:4px auto 13px;max-width:340px;line-height:1.38;}
        .qs-digits{display:flex;justify-content:center;gap:8px;margin:0 auto 13px;}
        .qs-digit{width:48px;height:54px;border:1px solid var(--border-strong,#c8c4b8);border-radius:8px;background:var(--surface-2,#efede7);color:var(--text);font-family:'IBM Plex Mono',monospace;font-size:22px;font-weight:700;text-align:center;outline:none;transition:border-color .12s,box-shadow .12s,background .12s;}
        .qs-digit:focus{border-color:var(--primary);background:var(--surface,#fff);box-shadow:0 0 0 2px var(--primary-soft);}
        .qs-actions{display:flex;justify-content:center;gap:6px;flex-wrap:wrap;}
        .qs-actions .btn{padding:7px 14px;font-size:12px;border-radius:7px;}
        .qs-err{margin:10px auto 0;max-width:420px;background:var(--danger-bg,#fbf0f0);border:1px solid var(--danger-border,#e9c2c2);color:var(--danger-text,#991b1b);border-radius:6px;padding:7px 10px;font-size:11.5px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:6px;}
        .qs-warn-card{background:var(--surface,#fff);border:1px solid var(--warning-border,#ebd29d);border-radius:8px;padding:12px 13px;display:flex;flex-direction:column;gap:9px;}
        .qs-warn-head{display:flex;align-items:flex-start;gap:9px;}
        .qs-warn-ico{width:28px;height:28px;border-radius:6px;background:var(--warning-bg,#fdf6e9);border:1px solid var(--warning-border,#ebd29d);color:var(--warning-text,#92400e);display:flex;align-items:center;justify-content:center;flex-shrink:0;}
        .qs-recent{background:var(--surface,#fff);border:1px solid var(--border);border-radius:10px;overflow:hidden;}
        .qs-recent-hd{padding:8px 12px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:8px;background:var(--table-head,#f3f1ec);}
        .qs-recent-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px;border-bottom:1px solid var(--border);cursor:pointer;transition:background .12s;background:transparent;border-left:0;border-right:0;border-top:0;width:100%;text-align:left;}
        .qs-recent-row:last-child{border-bottom:0;}
        .qs-recent-row:hover{background:var(--row-hover,#f9f8f4);}
        .qs-code-badge{font-family:'IBM Plex Mono',monospace;font-size:11px;font-weight:700;color:var(--text);background:var(--surface-2,#efede7);border:1px solid var(--border-strong,#c8c4b8);border-radius:5px;padding:2px 6px;white-space:nowrap;flex-shrink:0;}
        .qs-meta-right{display:flex;align-items:center;gap:4px;flex-shrink:0;}
        .qs-key-tag{font-size:10px;font-weight:700;padding:2px 6px;border-radius:4px;white-space:nowrap;border:1px solid transparent;}
        .qs-key-tag.ok{background:var(--success-bg,#edf7f2);color:var(--success-text,#065f46);border-color:var(--success-border,#b6dfd0);}
        .qs-key-tag.miss{background:var(--warning-bg,#fdf6e9);color:var(--warning-text,#92400e);border-color:var(--warning-border,#ebd29d);}
        .qs-ex-name{font-size:12.5px;font-weight:700;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
        .qs-ex-meta{font-size:10.5px;color:var(--muted);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
        @media (max-width:520px){
          .qs-wrap{margin:2px auto 16px;gap:8px;}
          .qs-hero{padding:14px 12px 13px;border-radius:9px;}
          .qs-ico{width:32px;height:32px;margin-bottom:6px;}
          .qs-title{font-size:14.5px;}
          .qs-sub{font-size:11px;margin:3px auto 11px;}
          .qs-digits{gap:7px;margin-bottom:11px;}
          .qs-digit{width:44px;height:48px;font-size:20px;border-radius:7px;}
          .qs-actions .btn{padding:6px 12px;font-size:11.5px;width:auto;}
          .qs-recent-hd{padding:7px 10px;}
          .qs-recent-row{padding:8px 10px;gap:6px;}
          .qs-ex-name{font-size:12px;}
          .qs-ex-meta{font-size:10px;}
        }
      </style>

      <div class="qs-wrap">
        <div class="qs-hero">
          <div class="qs-ico"><span class="material-icons-round" style="font-size:19px;">qr_code_scanner</span></div>
          <h2 class="qs-title">Quick OMR Scanner</h2>
          <p class="qs-sub">Enter 4-digit Exam ID to auto-fetch Answer Keys and launch Rapid Batch Scanner.</p>

          <div class="qs-digits" onpaste="QuickScannerMod.handlePaste(event)">
            ${[0, 1, 2, 3].map(i => `
              <input
                id="qsDigit${i}"
                class="qs-digit"
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                maxlength="4"
                autocomplete="off"
                aria-label="Exam ID digit ${i + 1}"
                value="${digits[i] && digits[i] !== ' ' ? digits[i] : ''}"
                oninput="QuickScannerMod.handleDigitInput(${i}, this)"
                onkeydown="QuickScannerMod.handleDigitKeydown(${i}, event)"
              />
            `).join("")}
          </div>

          <div class="qs-actions">
            <button type="button" class="btn btn-primary" onclick="QuickScannerMod.lookupAndLaunch()">
              <span class="material-icons-round" style="font-size:15px;">burst_mode</span> Open Batch Scanner
            </button>
            ${qs.codeInput ? `<button type="button" class="btn btn-outline" onclick="QuickScannerMod.clearEntry()">Clear</button>` : ""}
          </div>

          ${qs.errorMsg ? `
            <div id="qsErrorBox" class="qs-err" role="alert">
              <span class="material-icons-round" style="font-size:17px;">error_outline</span>
              <span>${app.esc(qs.errorMsg)}</span>
            </div>
          ` : ""}
        </div>

        ${pending && pendingMeta ? `
          <div class="qs-warn-card" role="alert">
            <div class="qs-warn-head">
              <div class="qs-warn-ico"><span class="material-icons-round">warning_amber</span></div>
              <div style="min-width:0;flex:1;">
                <div style="font-size:14px;font-weight:800;color:var(--text);">Answer Key not saved for Exam #${app.esc(pendingMeta.examCode)}</div>
                <div style="font-size:12.5px;color:var(--muted);margin-top:3px;line-height:1.4;">
                  <b>${app.esc(pendingMeta.name)}</b> · ${app.esc(pendingMeta.batch)} · ${app.esc(pendingMeta.subject)} · ${pendingMeta.qCount} Qs.<br/>
                  Add Answer Keys first so scanned sheets can be scored accurately.
                </div>
              </div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
              <button type="button" class="btn btn-outline btn-sm" onclick="QuickScannerMod.clearEntry()">Try Another ID</button>
              <button type="button" class="btn btn-outline btn-sm" onclick="QuickScannerMod.launchExamScanner('${app.esc(pending.id)}','scanner')">Open Scanner Anyway</button>
              <button type="button" class="btn btn-primary btn-sm" onclick="QuickScannerMod.launchExamScanner('${app.esc(pending.id)}','paper')">
                <span class="material-icons-round" style="font-size:15px;">edit_note</span> Add Answer Key
              </button>
            </div>
          </div>
        ` : ""}

        <div class="qs-recent">
          <div class="qs-recent-hd">
            <div style="font-size:12.5px;font-weight:800;color:var(--text);">Recent Exams</div>
            <button type="button" class="btn btn-outline btn-sm" onclick="EduSaaS.switchTab('fullexam')">All Exams →</button>
          </div>
          ${recentExams.length ? recentExams.map(ex => {
            const meta = u ? u.buildQuickScanMeta(ex) : null;
            const code = meta ? meta.examCode : (ex.examCode || "----");
            const ks = meta ? meta.keySummary : { hasKeys: false, rangeLabel: "No Keys", qCount: 0 };
            return `
              <button type="button" class="qs-recent-row" onclick="QuickScannerMod.lookupAndLaunch('${app.esc(code)}')">
                <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
                  <span class="qs-code-badge">#${app.esc(code)}</span>
                  <div style="min-width:0;flex:1;">
                    <div class="qs-ex-name">${app.esc(ex.name || ex.title)}</div>
                    <div class="qs-ex-meta">${app.esc(ex.batch || "")}${ex.subject ? ` · ${app.esc(ex.subject)}` : ""} · ${app.formatDMY(ex.date)}</div>
                  </div>
                </div>
                <div class="qs-meta-right">
                  <span class="qs-key-tag ${ks.hasKeys ? 'ok' : 'miss'}">${ks.hasKeys ? `${app.esc(ks.rangeLabel)} · ${ks.qCount}Q` : "No Key"}</span>
                  <span class="material-icons-round" style="font-size:16px;color:var(--muted);">chevron_right</span>
                </div>
              </button>
            `;
          }).join("") : `
            <div style="padding:24px 16px;text-align:center;font-size:13px;color:var(--muted);">
              No exams created yet. Create an exam in <b>Offline &amp; OMR Exams</b> to get its 4-digit Exam ID.
            </div>
          `}
        </div>
      </div>
    `;
  }
});
