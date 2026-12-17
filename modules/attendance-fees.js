/* =========================================================================
   MODULE PACK 2: ATTENDANCE (STUDENT QR/MANUAL + MONTHLY + TEACHER) & FEES
   ========================================================================= */
window.AttFeeMod = {
  attSubTab: "daily", // daily | monthly | teacher | leaves
  attBatch: "",
  attDate: EduSaaS.today(),
  attMonth: EduSaaS.today().slice(0, 7),
  attAutoEmailMode: (typeof localStorage !== "undefined" && localStorage.getItem("yn_att_auto_email")) || "all",
  attStatusFilter: "ALL", // ALL | Present | Absent | Late | Holiday
  _attDrafts: {}, // { "YYYY-MM-DD__BatchName": { [stuId]: "Present" | "Absent" | "Late" | "Holiday" } }
  _qrLastScan: {},
  qrScanner: null,

  feeSearch: "",
  feeBatch: "ALL",
  feeFilter: "ALL", // ALL | OVERDUE | DUE | PAID
  feeSubTab: "ledger", // ledger | installments | receipts
  emiFilter: "ALL", // ALL | OVERDUE | UPCOMING | PAID
  _emiDraftRows: [],
  _emiActiveStuId: "",
  _collectInstallmentId: "",

  getNetFee(s) {
    return Math.max(0, Number(s?.totalFee || 0) - Number(s?.discount || 0));
  },

  getStudentInstallments(stuId) {
    const raw = (EduSaaS.data.feeInstallments || {})[stuId];
    const list = Array.isArray(raw) ? raw : Object.values(raw || {});
    return list
      .filter(x => x && typeof x === "object")
      .map((x, idx) => {
        const amt = Math.max(0, Number(x.amount || 0));
        const paid = Math.max(0, Math.min(amt, Number(x.paidAmount || 0)));
        const rem = Math.max(0, amt - paid);
        const st = rem <= 0 ? "Paid" : (paid > 0 ? "Partial" : "Pending");
        return {
          id: x.id || `EMI-${idx + 1}`,
          label: x.label || `Installment #${idx + 1}`,
          amount: amt,
          paidAmount: paid,
          remaining: rem,
          dueDate: x.dueDate || "",
          status: st,
          paidDate: x.paidDate || "",
          receiptId: x.receiptId || ""
        };
      })
      .sort((a, b) => String(a.dueDate || "9999-99-99").localeCompare(String(b.dueDate || "9999-99-99")));
  },

  _addMonthsIso(isoDate, addMonths) {
    const base = isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? new Date(isoDate + "T00:00:00") : new Date();
    const d = new Date(base.getTime());
    const targetMonth = d.getMonth() + Number(addMonths || 0);
    d.setMonth(targetMonth);
    const pad = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  },

  openInstallmentPlanModal(stuId = "") {
    if (!EduSaaS.canWrite()) return;
    const stus = Object.values(EduSaaS.data.students || {})
      .filter(s => s.status === "Active" || s.id === stuId)
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
    if (!stus.length) return EduSaaS.toast("Pehle active student add karein");
    const targetStu = stus.find(s => s.id === stuId) || stus[0];
    this._emiActiveStuId = targetStu.id;
    const existing = this.getStudentInstallments(targetStu.id);
    const remDue = Math.max(0, this.getNetFee(targetStu) - Number(targetStu.paidFee || 0));

    if (existing.length) {
      this._emiDraftRows = existing.map(x => ({ ...x }));
    } else {
      this._emiDraftRows = this._buildAutoEmiRows(remDue, 3, 1, targetStu.nextFeeDueDate || EduSaaS.today());
    }

    EduSaaS.modal("Fee Installment / EMI Schedule", `
      <div class="form-grid" style="margin-bottom:10px;">
        <div class="form-group full">
          <label>Select Student</label>
          <select id="emiStuSel" onchange="AttFeeMod.onEmiStudentChange(this.value)">
            ${stus.map(s => {
              const d = Math.max(0, AttFeeMod.getNetFee(s) - Number(s.paidFee || 0));
              return `<option value="${EduSaaS.esc(s.id)}" ${s.id === targetStu.id ? "selected" : ""}>Roll ${EduSaaS.esc(s.admNo)} — ${EduSaaS.esc(s.name)} (Remaining Due: ₹${d.toLocaleString("en-IN")})</option>`;
            }).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Split Into Installments</label>
          <select id="emiCountSel">
            <option value="2">2 Installments</option>
            <option value="3" selected>3 Installments</option>
            <option value="4">4 Installments</option>
            <option value="6">6 Installments</option>
            <option value="12">12 Installments</option>
          </select>
        </div>
        <div class="form-group">
          <label>Frequency</label>
          <select id="emiFreqSel">
            <option value="1" selected>Monthly (Every 1 Month)</option>
            <option value="2">Bi-Monthly (Every 2 Months)</option>
            <option value="3">Quarterly (Every 3 Months)</option>
          </select>
        </div>
        <div class="form-group">
          <label>First Due Date</label>
          <input type="date" class="input" id="emiStartDate" value="${EduSaaS.esc(targetStu.nextFeeDueDate || EduSaaS.today())}" />
        </div>
        <div class="form-group" style="display:flex;align-items:flex-end;">
          <button type="button" class="btn btn-outline btn-sm" style="width:100%;" onclick="AttFeeMod.regenerateEmiDraft()">Auto-Generate Equal EMIs</button>
        </div>
      </div>

      <div id="emiSummaryBar" style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--surface-2);margin-bottom:10px;font-size:12px;font-variant-numeric:tabular-nums;"></div>
      <div id="emiRowsHost" style="max-height:260px;overflow-y:auto;border:1px solid var(--border);border-radius:8px;padding:8px;"></div>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:12px;flex-wrap:wrap;">
        <button type="button" class="btn btn-outline btn-sm" onclick="AttFeeMod.addCustomEmiRow()">+ Add Custom Row</button>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
          <button type="button" class="btn btn-primary" onclick="AttFeeMod.saveInstallmentPlan()">Save EMI Schedule</button>
        </div>
      </div>
    `, "640px");

    this._renderEmiDraftRows();
  },

  _buildAutoEmiRows(totalDue, count, intervalMonths, startDate) {
    const n = Math.max(1, Math.min(24, Number(count || 3)));
    const amt = Math.max(0, Math.round(Number(totalDue || 0)));
    const base = Math.floor(amt / n);
    let rem = amt - base * n;
    const rows = [];
    for (let i = 0; i < n; i++) {
      const part = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem--;
      rows.push({
        id: `EMI-${Date.now().toString(36)}-${i + 1}`,
        label: `Installment #${i + 1}`,
        amount: part,
        paidAmount: 0,
        dueDate: this._addMonthsIso(startDate || EduSaaS.today(), i * Number(intervalMonths || 1)),
        status: "Pending",
        paidDate: "",
        receiptId: ""
      });
    }
    return rows;
  },

  onEmiStudentChange(stuId) {
    this._emiActiveStuId = stuId;
    const s = (EduSaaS.data.students || {})[stuId];
    if (!s) return;
    const existing = this.getStudentInstallments(stuId);
    const remDue = Math.max(0, this.getNetFee(s) - Number(s.paidFee || 0));
    this._emiDraftRows = existing.length
      ? existing.map(x => ({ ...x }))
      : this._buildAutoEmiRows(remDue, Number(document.getElementById("emiCountSel")?.value || 3), Number(document.getElementById("emiFreqSel")?.value || 1), s.nextFeeDueDate || EduSaaS.today());
    this._renderEmiDraftRows();
  },

  regenerateEmiDraft() {
    const s = (EduSaaS.data.students || {})[this._emiActiveStuId];
    if (!s) return;
    const paidRows = (this._emiDraftRows || []).filter(r => Number(r.paidAmount || 0) >= Number(r.amount || 0) && Number(r.amount || 0) > 0);
    const remDue = Math.max(0, this.getNetFee(s) - Number(s.paidFee || 0));
    if (remDue <= 0) return EduSaaS.toast("Student ka koi due pending nahi hai");
    const cnt = Number(document.getElementById("emiCountSel")?.value || 3);
    const freq = Number(document.getElementById("emiFreqSel")?.value || 1);
    const start = document.getElementById("emiStartDate")?.value || EduSaaS.today();
    const fresh = this._buildAutoEmiRows(remDue, cnt, freq, start).map((r, idx) => ({
      ...r,
      label: `Installment #${paidRows.length + idx + 1}`
    }));
    this._emiDraftRows = [...paidRows, ...fresh];
    this._renderEmiDraftRows();
  },

  addCustomEmiRow() {
    const idx = (this._emiDraftRows || []).length + 1;
    const prevDate = this._emiDraftRows.length ? this._emiDraftRows[this._emiDraftRows.length - 1].dueDate : EduSaaS.today();
    this._emiDraftRows.push({
      id: `EMI-${Date.now().toString(36)}-${idx}`,
      label: `Installment #${idx}`,
      amount: 1000,
      paidAmount: 0,
      dueDate: this._addMonthsIso(prevDate || EduSaaS.today(), 1),
      status: "Pending",
      paidDate: "",
      receiptId: ""
    });
    this._renderEmiDraftRows();
  },

  updateEmiDraftField(idx, field, val) {
    const row = (this._emiDraftRows || [])[idx];
    if (!row) return;
    if (field === "amount") row.amount = Math.max(0, Number(val || 0));
    else row[field] = String(val || "");
    this._updateEmiSummaryBar();
  },

  removeEmiDraftRow(idx) {
    this._emiDraftRows.splice(idx, 1);
    this._renderEmiDraftRows();
  },

  _updateEmiSummaryBar() {
    const bar = document.getElementById("emiSummaryBar");
    const s = (EduSaaS.data.students || {})[this._emiActiveStuId];
    if (!bar || !s) return;
    const net = this.getNetFee(s);
    const paid = Number(s.paidFee || 0);
    const remDue = Math.max(0, net - paid);
    const pendingSum = (this._emiDraftRows || []).reduce((acc, r) => acc + Math.max(0, Number(r.amount || 0) - Number(r.paidAmount || 0)), 0);
    const diff = pendingSum - remDue;
    bar.innerHTML = `
      <div>Student Due: <b>₹${remDue.toLocaleString("en-IN")}</b> · Scheduled Pending: <b>₹${pendingSum.toLocaleString("en-IN")}</b></div>
      <div style="font-weight:700;color:${diff === 0 ? "#16a34a" : "#d97706"};">${diff === 0 ? "Exact Match" : (diff > 0 ? `+₹${diff.toLocaleString("en-IN")} Extra` : `₹${Math.abs(diff).toLocaleString("en-IN")} Unscheduled`)}</div>
    `;
  },

  _renderEmiDraftRows() {
    const host = document.getElementById("emiRowsHost");
    if (!host) return;
    const rows = this._emiDraftRows || [];
    host.innerHTML = rows.length ? rows.map((r, i) => {
      const isPaid = Number(r.paidAmount || 0) >= Number(r.amount || 0) && Number(r.amount || 0) > 0;
      return `
        <div style="display:grid;grid-template-columns:1.3fr 1fr 1fr auto;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid var(--border);">
          <input class="input" style="padding:5px 8px;font-size:12px;" value="${EduSaaS.esc(r.label)}" ${isPaid ? "disabled" : ""} oninput="AttFeeMod.updateEmiDraftField(${i},'label',this.value)" />
          <input type="number" class="input" style="padding:5px 8px;font-size:12px;font-variant-numeric:tabular-nums;" value="${Number(r.amount || 0)}" ${isPaid ? "disabled" : ""} oninput="AttFeeMod.updateEmiDraftField(${i},'amount',this.value)" />
          <input type="date" class="input" style="padding:5px 8px;font-size:12px;" value="${EduSaaS.esc(r.dueDate || '')}" ${isPaid ? "disabled" : ""} onchange="AttFeeMod.updateEmiDraftField(${i},'dueDate',this.value)" />
          <div>
            ${isPaid
              ? `<span style="font-size:11px;font-weight:700;color:#16a34a;">Paid</span>`
              : `<button type="button" class="btn btn-outline btn-sm" style="padding:4px 8px;color:var(--danger);" onclick="AttFeeMod.removeEmiDraftRow(${i})">✕</button>`}
          </div>
        </div>
      `;
    }).join("") : `<div style="text-align:center;padding:18px;color:var(--muted);font-size:12.5px;">Koi installment row nahi hai. "Auto-Generate Equal EMIs" ya "+ Add Custom Row" click karein.</div>`;
    this._updateEmiSummaryBar();
  },

  async saveInstallmentPlan() {
    if (!EduSaaS.canWrite()) return;
    const stuId = this._emiActiveStuId;
    const s = (EduSaaS.data.students || {})[stuId];
    if (!s) return;
    const clean = (this._emiDraftRows || [])
      .filter(r => Number(r.amount || 0) > 0 && r.dueDate)
      .map((r, i) => ({
        id: r.id || `EMI-${Date.now().toString(36)}-${i + 1}`,
        label: String(r.label || `Installment #${i + 1}`).trim(),
        amount: Math.round(Number(r.amount || 0)),
        paidAmount: Math.min(Math.round(Number(r.amount || 0)), Math.round(Number(r.paidAmount || 0))),
        dueDate: r.dueDate,
        status: Number(r.paidAmount || 0) >= Number(r.amount || 0) ? "Paid" : (Number(r.paidAmount || 0) > 0 ? "Partial" : "Pending"),
        paidDate: r.paidDate || "",
        receiptId: r.receiptId || ""
      }))
      .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));

    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/feeInstallments/${stuId}`).set(clean);
    const nextUnpaid = clean.find(x => x.status !== "Paid");
    const nextDueDate = nextUnpaid ? nextUnpaid.dueDate : "";
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students/${stuId}/nextFeeDueDate`).set(nextDueDate);
    EduSaaS.log("FEE_EMI_SCHEDULE", `${s.name} (${clean.length} installments)`);
    EduSaaS.closeModal();
    EduSaaS.toast(`EMI schedule saved (${clean.length} installments)!`);
  },

  async _allocatePaymentToInstallments(stuId, paidAmt, payDate, recId, preferredInstId = "") {
    const existing = this.getStudentInstallments(stuId);
    if (!existing.length) return null;
    let left = Math.max(0, Number(paidAmt || 0));
    const list = existing.map(x => ({
      id: x.id, label: x.label, amount: x.amount, paidAmount: x.paidAmount,
      dueDate: x.dueDate, status: x.status, paidDate: x.paidDate, receiptId: x.receiptId
    }));

    const applyTo = (item) => {
      if (left <= 0 || item.status === "Paid") return;
      const need = Math.max(0, item.amount - item.paidAmount);
      const take = Math.min(left, need);
      item.paidAmount += take;
      left -= take;
      item.status = item.paidAmount >= item.amount ? "Paid" : (item.paidAmount > 0 ? "Partial" : "Pending");
      item.paidDate = payDate;
      item.receiptId = recId;
    };

    if (preferredInstId) {
      const target = list.find(x => x.id === preferredInstId);
      if (target) applyTo(target);
    }
    list.forEach(applyTo);

    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/feeInstallments/${stuId}`).set(list);
    const nextUnpaid = list.find(x => x.status !== "Paid");
    return nextUnpaid ? nextUnpaid.dueDate : "";
  },

  sendWhatsAppEmiDue(stuId, instLabel, amt, dueDate) {
    const s = (EduSaaS.data.students || {})[stuId];
    if (!s) return;
    const phone = (s.parentMobile || s.mobile || "").replace(/\D/g, "").slice(-10);
    const msg = encodeURIComponent(`Namaste, *${EduSaaS.tenantMeta.name}* me aapke ward *${s.name}* (Roll ${s.admNo}) ki *${instLabel}* (₹${amt}) due date *${EduSaaS.formatDMY(dueDate)}* ko pending hai. Kripya samay par jama karein.`);
    EduSaaS.openExternalUrl(`https://wa.me/91${phone}?text=${msg}`);
  },

  setAttAutoEmailMode(mode) {
    this.attAutoEmailMode = mode || "all";
    try { localStorage.setItem("yn_att_auto_email", this.attAutoEmailMode); } catch (_) {}
    const labels = { all: "All Status (Present/Absent/Late)", absent_late: "Absent & Late Only", off: "Off" };
    EduSaaS.toast(`Attendance Auto-Email: ${labels[this.attAutoEmailMode] || this.attAutoEmailMode}`);
  },

  shouldEmailAttendance(status) {
    if (status === "Holiday") return false;
    if (this.attAutoEmailMode === "off") return false;
    if (this.attAutoEmailMode === "absent_late") return status === "Absent" || status === "Late" || status === "Leave";
    return true;
  },

  getStudentOverallAttPct(stuId) {
    if (window.AttendanceUtils) {
      return window.AttendanceUtils.computeStudentOverallStats(EduSaaS.data.attendance || {}, stuId).pct;
    }
    let total = 0, present = 0;
    Object.values(EduSaaS.data.attendance || {}).forEach(dayObj => {
      Object.values(dayObj || {}).forEach(bObj => {
        if (bObj && bObj[stuId]) {
          const st = bObj[stuId];
          if (st === "Holiday") return;
          if (st === "Present" || st === "Late" || st === "Absent") total++;
          if (st === "Present" || st === "Late") present++;
        }
      });
    });
    return total ? Math.round((present / total) * 100) : 100;
  },

  buildStudentAppUrl() {
    const tid = EduSaaS.session?.tenantId || "";
    try {
      return `${window.location.origin}/student-app/?tenant=${encodeURIComponent(tid)}`;
    } catch (_) {
      return "";
    }
  },

  sendAttendanceEmail(stu, batch, dateIso, status, markedBy, opts = {}) {
    if (!stu || !this.shouldEmailAttendance(status)) return;
    const cleanEmail = String(stu.email || "").trim();
    if (!cleanEmail) {
      if (!opts.silentNoEmail) {
        EduSaaS.toast(`${stu.name} marked ${status} (Email skip: Student ka Email ID save nahi hai)`);
      }
      return;
    }
    if (!window.YouNexOtp || typeof window.YouNexOtp.sendNotificationEmail !== "function") return;
    const pct = this.getStudentOverallAttPct(stu.id);
    window.YouNexOtp.sendNotificationEmail({
      email: cleanEmail,
      template: "attendance_marked",
      instituteName: EduSaaS.session?.coachingName || EduSaaS.tenantMeta?.name || "Coaching Institute",
      data: {
        studentName: stu.name,
        rollNo: stu.admNo || "",
        batch,
        date: EduSaaS.formatDMY(dateIso),
        status,
        markedBy: markedBy || EduSaaS.session?.staffName || EduSaaS.session?.role || "Coaching Admin",
        overallPct: String(pct),
        loginUrl: this.buildStudentAppUrl()
      }
    }).then(res => {
      if (res && res.sent) {
        if (!opts.silentSuccess) {
          EduSaaS.toast(`${stu.name} (${status}) · Email sent to ${res.maskedEmail || cleanEmail}`);
        }
      } else {
        EduSaaS.toast(`${stu.name} marked ${status}, par email fail: ${(res && res.error) || "Delivery error"}`);
      }
    }).catch(err => {
      EduSaaS.toast(`${stu.name} marked ${status}, par email fail: ${(err && err.message) || "Network error"}`);
    });
  },

  /* ---------------- ATTENDANCE (QR + MANUAL + TEACHER) ---------------- */
  startQrGateScanner() {
    if (!EduSaaS.canWrite()) return;
    if (!EduSaaS.hasFeature("qr_attendance")) {
      return EduSaaS.toast("Camera QR Attendance Growth/Pro Plan me available hai!");
    }
    EduSaaS.modal("Camera QR Gate Attendance Scanner", `
      <p style="font-size:12px;color:var(--muted);margin-bottom:10px;">Student ID Card ka QR Code camera ke saamne rakhein—1 second me Present mark hoga.</p>
      <div id="qrReaderBox" style="width:100%;border-radius:12px;overflow:hidden;border:1px solid var(--border);"></div>
      <div id="qrScanResult" style="margin-top:10px;font-size:13px;font-weight:700;color:var(--success);text-align:center;"></div>
      <div style="display:flex;justify-content:flex-end;margin-top:12px;">
        <button class="btn btn-danger btn-sm" onclick="AttFeeMod.stopQrScanner(true)">Stop Camera & Close</button>
      </div>
    `, "440px", () => this.stopQrScanner(false));

    setTimeout(() => {
      const resultEl = document.getElementById("qrScanResult");
      if (typeof Html5Qrcode === "undefined") {
        if (resultEl) resultEl.textContent = "QR Scanner library loading...";
        return;
      }
      this.qrScanner = new Html5Qrcode("qrReaderBox");
      this.qrScanner.start({ facingMode: "environment" }, { fps: 10, qrbox: 220 }, (decodedText) => {
        this.handleQrDecoded(decodedText);
      }).catch(err => {
        if (resultEl) resultEl.textContent = "Camera Permission Error: " + err;
      });
    }, 250);
  },

  stopQrScanner(shouldCloseModal = false) {
    if (this.qrScanner) {
      const scanner = this.qrScanner;
      this.qrScanner = null;
      scanner.stop().catch(() => {});
    }
    if (shouldCloseModal) EduSaaS.closeModal();
  },

  handleQrDecoded(code) {
    const stuId = code.includes("STU:") ? code.split("STU:")[1].split("|")[0] : code.trim();
    const stu = (EduSaaS.data.students || {})[stuId] || Object.values(EduSaaS.data.students || {}).find(s => String(s.admNo) === code.trim());
    const resEl = document.getElementById("qrScanResult");
    if (!stu) {
      if (resEl) { resEl.style.color = "var(--danger)"; resEl.textContent = "Invalid ID Card QR!"; }
      return;
    }
    const now = Date.now();
    if (this._qrLastScan[stu.id] && (now - this._qrLastScan[stu.id]) < 3500) {
      return; // Prevent rapid duplicate writes & emails for the same card
    }
    this._qrLastScan[stu.id] = now;
    const dt = EduSaaS.today();
    const batch = stu.batch || "Morning Batch";
    const alreadyPresent = (((EduSaaS.data.attendance || {})[dt] || {})[batch] || {})[stu.id] === "Present";
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/attendance/${dt}/${batch}/${stu.id}`).set("Present")
      .then(() => {
        if (!alreadyPresent) {
          this.sendAttendanceEmail(stu, batch, dt, "Present", "QR Gate Scanner");
        }
      });
    if (resEl) { resEl.style.color = "var(--success)"; resEl.textContent = `✓ PRESENT: ${stu.name} (Roll ${stu.admNo})${stu.email && this.shouldEmailAttendance("Present") && !alreadyPresent ? " • Email Alert Sent" : ""}`; }
  },

  _getAttDraftKey(dt = this.attDate, batch = "") {
    const batches = Object.values(EduSaaS.data.batches || {});
    const b = batch || this.attBatch || (batches[0] ? batches[0].name : "Morning Batch");
    return `${dt}__${b}`;
  },

  _getCurrentBatchName() {
    const batches = Object.values(EduSaaS.data.batches || {});
    return this.attBatch || (batches[0] ? batches[0].name : "Morning Batch");
  },

  getWorkingAttMap(dt = this.attDate, batch = this._getCurrentBatchName()) {
    const saved = (((EduSaaS.data.attendance || {})[dt] || {})[batch]) || {};
    const draft = this._attDrafts[this._getAttDraftKey(dt, batch)];
    return draft ? { ...saved, ...draft } : { ...saved };
  },

  hasUnsavedAttChanges(dt = this.attDate, batch = this._getCurrentBatchName(), stus = null) {
    const saved = (((EduSaaS.data.attendance || {})[dt] || {})[batch]) || {};
    const draft = this._attDrafts[this._getAttDraftKey(dt, batch)];
    if (!draft) return false;
    const list = stus || Object.values(EduSaaS.data.students || {}).filter(s => s.batch === batch && s.status === "Active");
    return list.some(s => (draft[s.id] || "") !== (saved[s.id] || "")) ||
      Object.keys(draft).some(id => (draft[id] || "") !== (saved[id] || ""));
  },

  setManualAtt(stuId, status) {
    if (!EduSaaS.canWrite()) return;
    const batch = this._getCurrentBatchName();
    const dt = this.attDate;
    const key = this._getAttDraftKey(dt, batch);
    if (!this._attDrafts[key]) {
      const saved = (((EduSaaS.data.attendance || {})[dt] || {})[batch]) || {};
      this._attDrafts[key] = { ...saved };
    }
    this._attDrafts[key][stuId] = status;
    EduSaaS.renderAll();
  },

  markAllPresent() {
    if (!EduSaaS.canWrite()) return;
    const batch = this._getCurrentBatchName();
    const dt = this.attDate;
    const stus = Object.values(EduSaaS.data.students || {}).filter(s => s.batch === batch && s.status === "Active");
    if (!stus.length) return EduSaaS.toast("Iss batch me koi active student nahi hai.");
    const key = this._getAttDraftKey(dt, batch);
    const nextDraft = { ...(this._attDrafts[key] || (((EduSaaS.data.attendance || {})[dt] || {})[batch]) || {}) };
    stus.forEach(s => { nextDraft[s.id] = "Present"; });
    this._attDrafts[key] = nextDraft;
    EduSaaS.renderAll();
    EduSaaS.toast(`${stus.length} students marked Present — Save dabakar confirm karein.`);
  },

  saveDailyAttendance() {
    if (!EduSaaS.canWrite()) return;
    const batch = this._getCurrentBatchName();
    const dt = this.attDate;
    const stus = Object.values(EduSaaS.data.students || {}).filter(s => s.batch === batch && s.status === "Active");
    if (!stus.length) return EduSaaS.toast("Iss batch me koi active student nahi hai.");
    const prevMap = (((EduSaaS.data.attendance || {})[dt] || {})[batch]) || {};
    const workingMap = this.getWorkingAttMap(dt, batch);

    const payload = {};
    stus.forEach(s => {
      if (workingMap[s.id]) payload[s.id] = workingMap[s.id];
    });
    // Keep any historical keys already saved for non-listed students on that date
    Object.entries(workingMap).forEach(([id, st]) => {
      if (st && !payload[id]) payload[id] = st;
    });

    if (!Object.keys(payload).length) {
      return EduSaaS.toast("Pehle kam se kam ek student ki attendance mark karein.");
    }

    const key = this._getAttDraftKey(dt, batch);
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/attendance/${dt}/${batch}`).set(payload)
      .then(() => {
        delete this._attDrafts[key];
        const summary = window.AttendanceUtils
          ? window.AttendanceUtils.computeDailySummary(stus, payload)
          : { present: 0, absent: 0, late: 0, holiday: 0 };
        EduSaaS.log("ATTENDANCE_SAVED", `${batch} (${dt}) · P:${summary.present} A:${summary.absent} L:${summary.late} H:${summary.holiday}`);

        const newlyChanged = stus.filter(s => payload[s.id] && prevMap[s.id] !== payload[s.id] && this.shouldEmailAttendance(payload[s.id]));
        const toNotify = newlyChanged.filter(s => String(s.email || "").trim());
        const noEmailCnt = newlyChanged.length - toNotify.length;

        if (toNotify.length && window.YouNexOtp && typeof window.YouNexOtp.sendBatchNotifications === "function") {
          const instName = EduSaaS.session?.coachingName || EduSaaS.tenantMeta?.name || "Coaching Institute";
          const markedBy = EduSaaS.session?.staffName || EduSaaS.session?.role || "Coaching Admin";
          const dmy = EduSaaS.formatDMY(dt);
          const loginUrl = this.buildStudentAppUrl();
          EduSaaS.toast(`Attendance saved! ${toNotify.length} students ko email bheja ja raha hai...`);
          window.YouNexOtp.sendBatchNotifications(toNotify.map(s => ({
            email: s.email,
            template: "attendance_marked",
            instituteName: instName,
            data: {
              studentName: s.name,
              rollNo: s.admNo || "",
              batch,
              date: dmy,
              status: payload[s.id],
              markedBy,
              overallPct: String(this.getStudentOverallAttPct(s.id)),
              loginUrl
            }
          }))).then(r => {
            const parts = [`Saved · Emails Sent: ${r.sentCount}/${r.total}`];
            if (r.failedCount) parts.push(`Failed: ${r.failedCount}${r.error ? ` (${r.error})` : ""}`);
            if (noEmailCnt) parts.push(`${noEmailCnt} ka Email missing`);
            EduSaaS.toast(parts.join(" · "));
          }).catch(err => {
            EduSaaS.toast(`Attendance saved, par batch email fail: ${(err && err.message) || "Network error"}`);
          });
        } else if (noEmailCnt > 0) {
          EduSaaS.toast(`Attendance saved! (${noEmailCnt} students ka Email ID save nahi hai)`);
        } else {
          EduSaaS.toast("Attendance saved successfully!");
        }
        EduSaaS.renderAll();
      });
  },

  buildTeacherAppUrl() {
    const tid = EduSaaS.session?.tenantId || "";
    try {
      return `${window.location.origin}/teacher-app/?tenant=${encodeURIComponent(tid)}`;
    } catch (_) {
      return "";
    }
  },

  setTeacherAtt(teaId, status) {
    if (!EduSaaS.canWrite()) return;
    const nowTime = new Date().toTimeString().slice(0, 5);
    const tea = (EduSaaS.data.teachers || {})[teaId];
    const prevSt = (((EduSaaS.data.teacherAttendance || {})[teaId] || {})[this.attDate] || {}).status;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/teacherAttendance/${teaId}/${this.attDate}`).set({
      status, checkIn: status === "Present" ? nowTime : "", markedBy: EduSaaS.session.staffName || EduSaaS.session.role, date: this.attDate
    }).then(() => {
      if (tea && tea.email && prevSt !== status && window.YouNexOtp && typeof window.YouNexOtp.sendNotificationEmail === "function") {
        window.YouNexOtp.sendNotificationEmail({
          email: tea.email,
          template: "teacher_attendance",
          instituteName: EduSaaS.session?.coachingName || EduSaaS.tenantMeta?.name || "Coaching Institute",
          data: {
            studentName: tea.name || "Teacher",
            status,
            date: EduSaaS.formatDMY(this.attDate),
            time: status === "Present" ? nowTime : "",
            markedBy: EduSaaS.session?.staffName || EduSaaS.session?.role || "Coaching Admin",
            loginUrl: this.buildTeacherAppUrl()
          }
        }).then(r => {
          if (r && r.sent) EduSaaS.toast(`Teacher marked ${status} · Email sent to ${r.maskedEmail || tea.email}`);
          else EduSaaS.toast(`Teacher marked ${status} (Email fail: ${(r && r.error) || "Error"})`);
        }).catch(() => EduSaaS.toast(`Teacher marked ${status}`));
      } else {
        EduSaaS.toast(`Teacher marked ${status}${tea && !tea.email ? " (Email saved nahi hai)" : ""}`);
      }
    });
  },

  async decideTeacherLeave(leaveId, decision) {
    if (!EduSaaS.canWrite()) return;
    const lv = (EduSaaS.data.teacherLeaves || {})[leaveId];
    if (!lv) return;
    const tid = EduSaaS.session.tenantId;
    const decider = EduSaaS.session.staffName || EduSaaS.session.role;
    const updates = {};
    updates[`${EduSaaS.TENANT_ROOT}/${tid}/teacherLeaves/${leaveId}/status`] = decision;
    updates[`${EduSaaS.TENANT_ROOT}/${tid}/teacherLeaves/${leaveId}/decidedBy`] = decider;
    updates[`${EduSaaS.TENANT_ROOT}/${tid}/teacherLeaves/${leaveId}/decidedAt`] = EduSaaS.nowStamp();

    // If Approved, mark Leave on teacherAttendance for fromDate..toDate (up to 15 days safely)
    if (decision === "Approved" && lv.teacherId && lv.fromDate) {
      const start = new Date(lv.fromDate);
      const end = new Date(lv.toDate || lv.fromDate);
      let guard = 0;
      for (let d = new Date(start); d <= end && guard < 15; d.setDate(d.getDate() + 1), guard++) {
        const iso = d.toISOString().slice(0, 10);
        updates[`${EduSaaS.TENANT_ROOT}/${tid}/teacherAttendance/${lv.teacherId}/${iso}`] = {
          status: "Leave", checkIn: "", markedBy: "Leave Approval", date: iso
        };
      }
    }
    await EduSaaS.db.ref().update(updates);
    EduSaaS.log("TEACHER_LEAVE_" + decision.toUpperCase(), `${lv.teacherName || lv.teacherId} (${lv.fromDate})`);

    const tea = lv.teacherId ? (EduSaaS.data.teachers || {})[lv.teacherId] : null;
    const targetEmail = (tea && tea.email) || lv.teacherEmail || "";
    if (targetEmail && window.YouNexOtp && typeof window.YouNexOtp.sendNotificationEmail === "function") {
      const dateRange = lv.toDate && lv.toDate !== lv.fromDate
        ? `${EduSaaS.formatDMY(lv.fromDate)} to ${EduSaaS.formatDMY(lv.toDate)}`
        : EduSaaS.formatDMY(lv.fromDate);
      const mRes = await window.YouNexOtp.sendNotificationEmail({
        email: targetEmail,
        template: "teacher_leave_decision",
        instituteName: EduSaaS.session?.coachingName || EduSaaS.tenantMeta?.name || "Coaching Institute",
        data: {
          studentName: lv.teacherName || tea?.name || "Teacher",
          status: decision,
          date: dateRange,
          subject: lv.type || "Leave",
          remark: lv.reason || "",
          markedBy: decider,
          loginUrl: this.buildTeacherAppUrl()
        }
      });
      if (mRes && mRes.sent) {
        return EduSaaS.toast(`Leave ${decision}! Email sent to ${mRes.maskedEmail || targetEmail}`);
      }
      return EduSaaS.toast(`Leave ${decision}! (Email fail: ${(mRes && mRes.error) || "Error"})`);
    }
    EduSaaS.toast(`Leave ${decision}!`);
  },

  getMonthlyStats(batch, monthPrefix) {
    if (window.AttendanceUtils) {
      return window.AttendanceUtils.computeMonthlyBatchStats(EduSaaS.data.attendance || {}, EduSaaS.data.students || {}, batch, monthPrefix);
    }
    const allAtt = EduSaaS.data.attendance || {};
    const stus = Object.values(EduSaaS.data.students || {})
      .filter(s => s.batch === batch && s.status === "Active")
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));

    const dates = Object.keys(allAtt).filter(dt => dt.startsWith(monthPrefix) && allAtt[dt] && allAtt[dt][batch]);
    return stus.map(s => {
      let present = 0, absent = 0, late = 0, holiday = 0;
      dates.forEach(dt => {
        const st = allAtt[dt][batch][s.id];
        if (st === "Present") present++;
        else if (st === "Absent") absent++;
        else if (st === "Late") late++;
        else if (st === "Holiday") holiday++;
      });
      const total = present + absent + late;
      const pct = total ? Math.round(((present + late) / total) * 100) : 0;
      return { stu: s, present, absent, late, holiday, total, pct };
    });
  },

  exportMonthlyAttCSV() {
    const batches = Object.values(EduSaaS.data.batches || {});
    const batch = this.attBatch || (batches[0] ? batches[0].name : "Morning Batch");
    const rows = this.getMonthlyStats(batch, this.attMonth).map(r => [
      r.stu.admNo, r.stu.name, batch, this.attMonth, r.present, r.late, r.absent, r.holiday || 0, r.total, r.pct + "%"
    ]);
    EduSaaS.downloadCSV(`attendance_${batch}_${this.attMonth}.csv`, ["Roll No","Student","Batch","Month","Present","Late","Absent","Holiday","Total Days","Attendance %"], rows);
  },

  sendAbsentWhatsApp() {
    const batches = Object.values(EduSaaS.data.batches || {});
    const batch = this.attBatch || (batches[0] ? batches[0].name : "Morning Batch");
    const rec = this.getWorkingAttMap(this.attDate, batch);
    const abs = Object.values(EduSaaS.data.students || {}).filter(s => s.batch === batch && s.status === "Active" && rec[s.id] === "Absent");
    if (!abs.length) return EduSaaS.toast("Koi bhi student Absent nahi hai!");
    const names = abs.map(s => `${s.name} (Roll ${s.admNo})`).join(", ");
    EduSaaS.openExternalUrl(`https://wa.me/?text=${encodeURIComponent(`*${EduSaaS.tenantMeta.name} — Absent Alert (${EduSaaS.formatDMY(this.attDate)})*\nBatch: ${batch}\nAbsent Students: ${names}`)}`);
  },

  /* ---------------- FEES & A4 LOGO RECEIPTS ---------------- */
  openCollectFeeModal(stuId = "", instId = "") {
    if (!EduSaaS.canWrite()) return;
    const stus = Object.values(EduSaaS.data.students || {})
      .filter(s => s.status === "Active" || s.id === stuId)
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
    if (!stus.length) return EduSaaS.toast("Pehle active student add karein");
    const selectedStu = stus.find(s => s.id === stuId) || stus[0];
    this._collectInstallmentId = instId || "";
    const stuEmis = this.getStudentInstallments(selectedStu.id);
    const pickedEmi = instId ? stuEmis.find(e => e.id === instId) : stuEmis.find(e => e.status !== "Paid");
    const defaultDue = pickedEmi && pickedEmi.remaining > 0
      ? pickedEmi.remaining
      : Math.max(0, this.getNetFee(selectedStu) - Number(selectedStu.paidFee || 0));
    const defaultNote = pickedEmi ? `${pickedEmi.label} (Due ${EduSaaS.formatDMY(pickedEmi.dueDate)})` : "Fee Installment";
    const activeCoupons = window.CouponsMod ? CouponsMod.getActiveCoupons() : [];

    EduSaaS.modal("Collect Student Fee", `
      <div class="form-group"><label>Select Active Student</label>
        <select id="fmStu" onchange="AttFeeMod.onFeeStudentChange()">${stus.map(s => {
          const d = Math.max(0, AttFeeMod.getNetFee(s) - Number(s.paidFee || 0));
          return `<option value="${EduSaaS.esc(s.id)}" ${s.id === selectedStu.id ? 'selected' : ''}>Roll ${EduSaaS.esc(s.admNo)} — ${EduSaaS.esc(s.name)} (Due: ₹${d})</option>`;
        }).join("")}</select>
      </div>
      ${activeCoupons.length ? `<div class="form-group">
        <label>Apply Offer Coupon (Optional Extra Discount on Due Fee)</label>
        <select id="fmCoupon" onchange="AttFeeMod.applyFeeCoupon()">
          <option value="">No Coupon Applied</option>
          ${activeCoupons.map(cp => {
            const lbl = cp.type === "percent" ? `${cp.value}% OFF` : `₹${cp.value} OFF`;
            return `<option value="${EduSaaS.esc(cp.code)}">${EduSaaS.esc(cp.code)} — ${EduSaaS.esc(lbl)} (${EduSaaS.esc(cp.applicableCourse === "ALL" ? "All Courses" : cp.applicableCourse)})</option>`;
          }).join("")}
        </select>
        <div id="fmCouponInfo" style="display:none;margin-top:6px;padding:7px 10px;border:1px solid #bbf7d0;border-radius:7px;font-size:12px;"></div>
      </div>` : `<input type="hidden" id="fmCoupon" value="" />`}
      <div class="form-grid">
        <div class="form-group"><label>Amount Paying (₹) *</label><input type="number" class="input" id="fmAmt" value="${defaultDue > 0 ? defaultDue : 1000}" /></div>
        <div class="form-group"><label>Payment Mode</label><select id="fmMode"><option value="Cash">Cash</option><option value="UPI">UPI / QR</option><option value="Bank">Bank</option></select></div>
        <div class="form-group"><label>Payment Date</label><input type="date" class="input" id="fmDate" value="${EduSaaS.today()}" /></div>
        <div class="form-group"><label>Next Installment Due Date</label><input type="date" class="input" id="fmNextDue" value="${EduSaaS.esc(selectedStu.nextFeeDueDate || '')}" /></div>
        <div class="form-group full"><label>Note / Installment Label</label><input class="input" id="fmNote" value="${EduSaaS.esc(defaultNote)}" /></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="AttFeeMod.saveFee()">Collect & Save</button>
      </div>
    `);
  },

  onFeeStudentChange() {
    const stuId = document.getElementById("fmStu")?.value;
    const s = (EduSaaS.data.students || {})[stuId];
    if (!s) return;
    const due = Math.max(0, this.getNetFee(s) - Number(s.paidFee || 0));
    const amtEl = document.getElementById("fmAmt");
    const dueEl = document.getElementById("fmNextDue");
    if (amtEl) amtEl.value = due > 0 ? due : 1000;
    if (dueEl) dueEl.value = s.nextFeeDueDate || "";
    this.applyFeeCoupon();
  },

  applyFeeCoupon() {
    const stuId = document.getElementById("fmStu")?.value;
    const s = (EduSaaS.data.students || {})[stuId];
    const cpSel = document.getElementById("fmCoupon");
    const infoEl = document.getElementById("fmCouponInfo");
    const amtEl = document.getElementById("fmAmt");
    if (!s || !cpSel || !amtEl) return;

    const baseDue = Math.max(0, this.getNetFee(s) - Number(s.paidFee || 0));
    const code = cpSel.value || "";
    if (!code) {
      if (infoEl) infoEl.style.display = "none";
      amtEl.value = baseDue > 0 ? baseDue : 1000;
      return;
    }
    const cp = (EduSaaS.data.coupons || {})[code];
    if (!cp || !window.CouponsMod) return;
    const res = CouponsMod.computeDiscount(cp, baseDue > 0 ? baseDue : Number(s.totalFee || 0), s.course || "");
    if (infoEl) infoEl.style.display = "block";
    if (!res.valid) {
      amtEl.value = baseDue > 0 ? baseDue : 1000;
      if (infoEl) {
        infoEl.style.background = "#fffbeb";
        infoEl.style.borderColor = "#fde68a";
        infoEl.style.color = "#92400e";
        infoEl.textContent = `${code}: ${res.reason}`;
      }
      return;
    }
    const payable = Math.max(0, baseDue - res.discount);
    amtEl.value = payable;
    if (infoEl) {
      infoEl.style.background = "#f0fdf4";
      infoEl.style.borderColor = "#bbf7d0";
      infoEl.style.color = "#166534";
      infoEl.innerHTML = `Coupon <b>${EduSaaS.esc(code)}</b> applied: Due ₹${baseDue.toLocaleString("en-IN")} − Discount ₹${res.discount.toLocaleString("en-IN")} = <b>Payable ₹${payable.toLocaleString("en-IN")}</b>`;
    }
  },

  saveFee() {
    if (!EduSaaS.canWrite()) return;
    const stuId = document.getElementById("fmStu").value;
    const s = (EduSaaS.data.students || {})[stuId];
    const amt = Number(document.getElementById("fmAmt").value || 0);
    const cpCode = (document.getElementById("fmCoupon")?.value || "").trim();
    if (!s) return EduSaaS.toast("Student select karein");

    let extraDisc = 0;
    let appliedCp = "";
    if (cpCode && window.CouponsMod) {
      const cp = (EduSaaS.data.coupons || {})[cpCode];
      const baseDue = Math.max(0, this.getNetFee(s) - Number(s.paidFee || 0));
      const res = CouponsMod.computeDiscount(cp, baseDue > 0 ? baseDue : Number(s.totalFee || 0), s.course || "");
      if (res.valid && res.discount > 0) {
        extraDisc = res.discount;
        appliedCp = cpCode;
      }
    }

    if (amt <= 0 && extraDisc <= 0) return EduSaaS.toast("Valid amount dalein");
    const recId = "REC-" + Math.floor(100000 + Math.random() * 900000);
    const updatedDiscount = Number(s.discount || 0) + extraDisc;
    const updatedNetFee = Math.max(0, Number(s.totalFee || 0) - updatedDiscount);
    const newPaid = Number(s.paidFee || 0) + amt;
    const remDue = Math.max(0, updatedNetFee - newPaid);
    const nextDue = remDue > 0 ? (document.getElementById("fmNextDue")?.value || s.nextFeeDueDate || "") : "";
    const payMode = document.getElementById("fmMode").value;
    const payDate = document.getElementById("fmDate").value;
    const payNote = document.getElementById("fmNote").value;

    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/feePayments/${recId}`).set({
      id: recId, studentId: stuId, studentName: s.name, admNo: s.admNo,
      amount: amt, couponCode: appliedCp, couponDiscount: extraDisc,
      mode: payMode,
      date: payDate, note: payNote, status: "Paid"
    }).then(async () => {
      const autoNextDue = await this._allocatePaymentToInstallments(stuId, amt + extraDisc, payDate, recId, this._collectInstallmentId);
      this._collectInstallmentId = "";
      const finalNextDue = remDue > 0 ? (autoNextDue !== null ? autoNextDue : nextDue) : "";
      const updates = { paidFee: newPaid, nextFeeDueDate: finalNextDue };
      if (extraDisc > 0) {
        updates.discount = updatedDiscount;
        updates.couponCode = appliedCp;
      }
      if (remDue <= 0 && s.appAccess === "Disabled") updates.appAccess = "Enabled";
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students/${stuId}`).update(updates);
      if (appliedCp && window.CouponsMod) CouponsMod.incrementUsage(appliedCp);
      EduSaaS.log("FEE_COLLECTED", `₹${amt} from ${s.name} [${recId}]${appliedCp ? ` (Coupon ${appliedCp}: -₹${extraDisc})` : ""}`);
      EduSaaS.closeModal();
      EduSaaS.toast(appliedCp ? `Fee collected with Coupon ${appliedCp} (−₹${extraDisc})!` : "Fee collected!");

      // Auto-email Official Fee Receipt PDF to Student
      if (String(s.email || "").trim() && window.YouNexOtp && typeof window.YouNexOtp.sendNotificationEmail === "function") {
        window.YouNexOtp.sendNotificationEmail({
          email: s.email,
          template: "fee_receipt",
          instituteName: EduSaaS.session?.coachingName || EduSaaS.tenantMeta?.name || "Coaching Institute",
          data: {
            receiptId: recId,
            studentName: s.name,
            rollNo: s.admNo || "",
            course: s.course || "",
            batch: s.batch || "",
            amount: amt,
            mode: payMode,
            date: EduSaaS.formatDMY(payDate),
            note: payNote || "Course Tuition Fee",
            discount: updatedDiscount,
            couponCode: appliedCp || s.couponCode || "",
            netFee: updatedNetFee,
            totalPaid: newPaid,
            remainingDue: remDue,
            nextDueDate: nextDue ? EduSaaS.formatDMY(nextDue) : "",
            city: EduSaaS.tenantMeta?.city || "",
            helpline: EduSaaS.tenantMeta?.mobile || "",
            loginUrl: this.buildStudentAppUrl()
          }
        }).then(mRes => {
          if (mRes && mRes.sent) {
            EduSaaS.toast(`Fee Receipt${mRes.pdfAttached ? " PDF" : ""} emailed to ${mRes.maskedEmail || s.email}`);
          } else {
            EduSaaS.toast(`Fee collected, par Receipt Email fail: ${(mRes && mRes.error) || "Delivery error"}`);
          }
        }).catch(err => {
          EduSaaS.toast(`Fee collected, par Receipt Email fail: ${(err && err.message) || "Network error"}`);
        });
      } else {
        EduSaaS.toast("Fee collected! (Receipt Email skip — student ka Email ID save nahi hai)");
      }
    });
  },

  voidReceipt(recId) {
    if (!EduSaaS.canWrite()) return;
    const p = (EduSaaS.data.feePayments || {})[recId];
    if (!p || p.status === "Cancelled") return;
    EduSaaS.modal("Cancel / Void Receipt", `
      <p style="font-size:13px;color:var(--muted);margin-bottom:14px;">
        Receipt <b>${EduSaaS.esc(recId)}</b> (₹${p.amount} — ${EduSaaS.esc(p.studentName)}) cancel kar diya jayega aur student ka Paid balance adjust ho jayega.
      </p>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Back</button>
        <button class="btn btn-danger" onclick="AttFeeMod.confirmVoidReceipt('${recId}')">Confirm Cancel</button>
      </div>
    `, "420px");
  },

  async confirmVoidReceipt(recId) {
    const p = (EduSaaS.data.feePayments || {})[recId];
    if (!p) return EduSaaS.closeModal();
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/feePayments/${recId}/status`).set("Cancelled");
    const s = (EduSaaS.data.students || {})[p.studentId];
    if (s) {
      const adjusted = Math.max(0, Number(s.paidFee || 0) - Number(p.amount || 0));
      await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students/${p.studentId}/paidFee`).set(adjusted);
    }
    EduSaaS.log("FEE_RECEIPT_CANCELLED", `${recId} (₹${p.amount})`);
    EduSaaS.closeModal();
    EduSaaS.toast("Receipt cancelled & balance updated");
  },

  sendWhatsAppDue(stuId) {
    const s = (EduSaaS.data.students || {})[stuId];
    if (!s) return;
    const due = Math.max(0, this.getNetFee(s) - Number(s.paidFee || 0));
    const phone = (s.parentMobile || s.mobile || "").replace(/\D/g, "").slice(-10);
    const duePart = s.nextFeeDueDate ? ` (Due Date: ${EduSaaS.formatDMY(s.nextFeeDueDate)})` : "";
    const msg = encodeURIComponent(`Namaste, *${EduSaaS.tenantMeta.name}* me aapke ward *${s.name}* (Roll ${s.admNo}) ki ₹${due} course fee due hai${duePart}. Kripya samay par jama karein.`);
    EduSaaS.openExternalUrl(`https://wa.me/91${phone}?text=${msg}`);
  },

  async sendEmailDue(stuId) {
    const s = (EduSaaS.data.students || {})[stuId];
    if (!s || !s.email) return EduSaaS.toast("Student email available nahi hai");
    if (!window.YouNexOtp || typeof window.YouNexOtp.sendNotificationEmail !== "function") {
      return EduSaaS.toast("Email mailer loaded nahi hai");
    }
    const due = Math.max(0, this.getNetFee(s) - Number(s.paidFee || 0));
    if (due <= 0) return EduSaaS.toast("Student ka koi due pending nahi hai");
    const res = await window.YouNexOtp.sendNotificationEmail({
      email: s.email,
      template: "fee_due_reminder",
      instituteName: EduSaaS.session?.coachingName || EduSaaS.tenantMeta?.name || "Coaching Institute",
      data: {
        studentName: s.name,
        rollNo: s.admNo || "",
        course: s.course || "",
        batch: s.batch || "",
        dueAmount: due,
        dueDate: s.nextFeeDueDate ? EduSaaS.formatDMY(s.nextFeeDueDate) : "",
        loginUrl: this.buildStudentAppUrl()
      }
    });
    if (res && res.sent) {
      EduSaaS.toast(`Fee Due Reminder emailed to ${res.maskedEmail || s.email}`);
    } else {
      EduSaaS.toast(res?.error || "Email send nahi ho saka — Super Admin me Email Mailer check karein");
    }
  },

  exportFeeCSV() {
    const stus = Object.values(EduSaaS.data.students || {})
      .filter(s => s.status === "Active")
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
    const rows = stus.map(s => {
      const net = this.getNetFee(s);
      const due = Math.max(0, net - Number(s.paidFee || 0));
      return [s.admNo, s.name, s.mobile, s.parentMobile || "", s.course, s.batch, s.totalFee || 0, s.discount || 0, net, s.paidFee || 0, due];
    });
    EduSaaS.downloadCSV(`fee_ledger_${EduSaaS.today()}.csv`, ["Roll No","Student","Mobile","Parent Mobile","Course","Batch","Total Fee","Discount","Net Fee","Paid","Due"], rows);
  },

  printReceipt(recId) {
    const p = (EduSaaS.data.feePayments || {})[recId];
    if (!p) return;
    const s = (EduSaaS.data.students || {})[p.studentId] || {};
    const m = EduSaaS.tenantMeta;
    const due = Math.max(0, this.getNetFee(s) - Number(s.paidFee || 0));
    const logo = m.logoUrl ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:56px;height:56px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1;" />` : "";

    EduSaaS.printA4(`
      <div style="border:2px solid #0f172a;padding:22px;font-family:Inter,sans-serif;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #1a56db;padding-bottom:12px;margin-bottom:16px;">
          <div style="display:flex;align-items:center;gap:12px;">
            ${logo}
            <div><h1 style="font-size:20px;margin:0;text-transform:uppercase;">${EduSaaS.esc(m.name)}</h1><p style="font-size:12px;color:#475569;">${EduSaaS.esc(m.city || '')} | Mob: ${EduSaaS.esc(m.mobile || '')}</p></div>
          </div>
          <div style="text-align:right;"><div style="font-weight:800;color:#1a56db;">FEE RECEIPT</div><div style="font-size:12px;">Receipt #: <b>${EduSaaS.esc(p.id)}</b></div><div style="font-size:12px;">Date: <b>${EduSaaS.formatDMY(p.date)}</b></div></div>
        </div>
        <div style="display:flex;justify-content:space-between;margin-bottom:16px;font-size:13px;line-height:1.7;">
          <div><div><b>Student:</b> ${EduSaaS.esc(p.studentName)}</div><div><b>Roll No:</b> ${EduSaaS.esc(p.admNo)}</div><div><b>Course/Batch:</b> ${EduSaaS.esc(s.course || '')} (${EduSaaS.esc(s.batch || '')})</div><div><b>Mode:</b> ${EduSaaS.esc(p.mode)} ${p.status === 'Cancelled' ? '(CANCELLED)' : ''}</div></div>
          <div id="recQrDiv"></div>
        </div>
        <table style="width:100%;border-collapse:collapse;margin-bottom:18px;">
          <tr style="background:#f1f5f9;"><th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">Particulars</th><th style="border:1px solid #cbd5e1;padding:8px;text-align:right;">Amount (₹)</th></tr>
          <tr><td style="border:1px solid #cbd5e1;padding:9px;">Course Tuition Fee Received (${EduSaaS.esc(p.note || 'Installment')})</td><td style="border:1px solid #cbd5e1;padding:9px;text-align:right;"><b>₹${p.amount}.00</b></td></tr>
          ${Number(s.discount || 0) > 0 ? `<tr><td style="border:1px solid #cbd5e1;padding:9px;color:#15803d;">Fee Discount / Concession Applied${(p.couponCode || s.couponCode) ? ` (Coupon: <b>${EduSaaS.esc(p.couponCode || s.couponCode)}</b>)` : ""}</td><td style="border:1px solid #cbd5e1;padding:9px;text-align:right;color:#15803d;">− ₹${s.discount}.00</td></tr>` : ""}
          <tr><td style="border:1px solid #cbd5e1;padding:9px;"><b>Remaining Balance Due</b></td><td style="border:1px solid #cbd5e1;padding:9px;text-align:right;color:#dc2626;"><b>₹${due}.00</b></td></tr>
        </table>
        <div style="display:flex;justify-content:space-between;margin-top:34px;font-size:12px;"><span>Thank you!</span><span style="border-top:1px solid #000;padding-top:4px;">Authorized Signatory</span></div>
      </div>
    `);
    setTimeout(() => {
      const box = document.getElementById("recQrDiv");
      if (box) new QRCode(box, { text: `REC:${p.id}|ROLL:${p.admNo}|AMT:${p.amount}`, width: 70, height: 70 });
    }, 60);
  }
};

EduSaaS.registerModule({
  id: "attendance", title: "Attendance (Stu + Tea)", shortTitle: "Attend.", icon: "fact_check", featureKey: "manual_attendance", order: 8,
  render(el, app) {
    const batches = Object.values(app.data.batches || {});
    if (!AttFeeMod.attBatch && batches[0]) AttFeeMod.attBatch = batches[0].name;
    const batch = AttFeeMod.attBatch || "Morning Batch";
    const workingMap = AttFeeMod.getWorkingAttMap(AttFeeMod.attDate, batch);
    const stus = Object.values(app.data.students || {})
      .filter(s => s.batch === batch && s.status === "Active")
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
    const qrUnlocked = app.hasFeature("qr_attendance");
    const teachers = Object.values(app.data.teachers || {}).filter(t => t.status !== "Inactive");
    const allLeaves = Object.values(app.data.teacherLeaves || {}).reverse();
    const pendingLeaves = allLeaves.filter(l => (l.status || "Pending") === "Pending").length;

    const Utils = window.AttendanceUtils;
    const summary = Utils
      ? Utils.computeDailySummary(stus, workingMap)
      : { present: 0, absent: 0, late: 0, holiday: 0, unmarked: stus.length, totalStudents: stus.length };
    const headerDate = Utils ? Utils.formatHeaderDate(AttFeeMod.attDate) : app.formatDMY(AttFeeMod.attDate);
    const hasChanges = AttFeeMod.hasUnsavedAttChanges(AttFeeMod.attDate, batch, stus);
    const activeFilter = AttFeeMod.attStatusFilter || "ALL";
    const visibleStus = activeFilter === "ALL"
      ? stus
      : stus.filter(s => (workingMap[s.id] || "") === activeFilter);

    el.innerHTML = `
      <div class="att-shell-top">
        <div class="seg-bar">
          <button type="button" class="seg-pill ${AttFeeMod.attSubTab === 'daily' ? 'active' : ''}" onclick="AttFeeMod.attSubTab='daily';EduSaaS.renderAll()"><span class="material-icons-round">fact_check</span> Daily Student</button>
          <button type="button" class="seg-pill ${AttFeeMod.attSubTab === 'monthly' ? 'active' : ''}" onclick="AttFeeMod.attSubTab='monthly';EduSaaS.renderAll()"><span class="material-icons-round">bar_chart</span> Monthly Reports</button>
          <button type="button" class="seg-pill ${AttFeeMod.attSubTab === 'teacher' ? 'active' : ''}" onclick="AttFeeMod.attSubTab='teacher';EduSaaS.renderAll()"><span class="material-icons-round">co_present</span> Teacher</button>
          <button type="button" class="seg-pill ${AttFeeMod.attSubTab === 'leaves' ? 'active' : ''}" onclick="AttFeeMod.attSubTab='leaves';EduSaaS.renderAll()"><span class="material-icons-round">event_busy</span> Leaves ${pendingLeaves ? `(${pendingLeaves})` : ''}</button>
        </div>
      </div>

      ${AttFeeMod.attSubTab === "daily" ? `
        <div class="att-sheet" data-att-screen="admin">
          <div class="att-sheet-head">
            <div class="att-head-left">
              <button type="button" class="att-back-btn" aria-label="Back to Dashboard" onclick="EduSaaS.switchTab('dashboard')">
                <span class="material-icons-round">chevron_left</span>
              </button>
              <div class="att-head-titles">
                <div class="att-title-row">
                  <h2 class="att-title">Mark Attendance</h2>
                  ${hasChanges ? `<span class="att-unsaved-dot" title="Unsaved changes">Unsaved</span>` : ""}
                </div>
                <div class="att-subtitle">${app.esc(batch)} &middot; ${app.esc(headerDate)}</div>
              </div>
            </div>
            <div class="att-head-acts">
              <button type="button" class="btn ${qrUnlocked ? 'btn-primary' : 'btn-warning'} btn-sm" onclick="AttFeeMod.startQrGateScanner()">
                <span class="material-icons-round">qr_code_scanner</span> ${qrUnlocked ? 'Scan QR' : 'QR (Growth)'}
              </button>
              <button type="button" class="btn btn-outline btn-sm" onclick="AttFeeMod.sendAbsentWhatsApp()" title="Send Absent Alert on WhatsApp">
                <span class="material-icons-round">chat</span> WhatsApp
              </button>
            </div>
          </div>

          <div class="att-controls">
            <div class="att-ctrl-field">
              <span class="material-icons-round att-ctrl-ico" aria-hidden="true">groups</span>
              <select aria-label="Select Batch" onchange="AttFeeMod.attBatch=this.value;AttFeeMod.attStatusFilter='ALL';EduSaaS.renderAll()">
                ${batches.map(b => `<option value="${app.esc(b.name)}" ${b.name === batch ? 'selected' : ''}>${app.esc(b.name)}</option>`).join("") || '<option value="Morning Batch">Morning Batch</option>'}
              </select>
            </div>
            <div class="att-ctrl-field">
              <span class="material-icons-round att-ctrl-ico" aria-hidden="true">calendar_today</span>
              <input type="date" aria-label="Select Date" class="input" value="${AttFeeMod.attDate}" onchange="AttFeeMod.attDate=this.value;EduSaaS.renderAll()" />
            </div>
            <div class="att-ctrl-field">
              <span class="material-icons-round att-ctrl-ico" aria-hidden="true">mark_email_read</span>
              <select title="Attendance Auto-Email Alert Mode" aria-label="Attendance Auto-Email Mode" onchange="AttFeeMod.setAttAutoEmailMode(this.value)">
                <option value="all" ${AttFeeMod.attAutoEmailMode === 'all' ? 'selected' : ''}>Auto-Email: All Status</option>
                <option value="absent_late" ${AttFeeMod.attAutoEmailMode === 'absent_late' ? 'selected' : ''}>Auto-Email: Absent &amp; Late</option>
                <option value="off" ${AttFeeMod.attAutoEmailMode === 'off' ? 'selected' : ''}>Auto-Email: Off</option>
              </select>
            </div>
          </div>

          <div class="att-summary-grid" role="group" aria-label="Attendance Status Summary">
            <button type="button" class="att-kpi is-present ${activeFilter === 'Present' ? 'is-selected' : ''}" onclick="AttFeeMod.attStatusFilter=AttFeeMod.attStatusFilter==='Present'?'ALL':'Present';EduSaaS.renderAll()">
              <div class="att-kpi-val" data-att-count="present">${summary.present}</div>
              <div class="att-kpi-lbl"><span class="material-icons-round" aria-hidden="true">check_circle</span>Present</div>
            </button>
            <button type="button" class="att-kpi is-absent ${activeFilter === 'Absent' ? 'is-selected' : ''}" onclick="AttFeeMod.attStatusFilter=AttFeeMod.attStatusFilter==='Absent'?'ALL':'Absent';EduSaaS.renderAll()">
              <div class="att-kpi-val" data-att-count="absent">${summary.absent}</div>
              <div class="att-kpi-lbl"><span class="material-icons-round" aria-hidden="true">cancel</span>Absent</div>
            </button>
            <button type="button" class="att-kpi is-late ${activeFilter === 'Late' ? 'is-selected' : ''}" onclick="AttFeeMod.attStatusFilter=AttFeeMod.attStatusFilter==='Late'?'ALL':'Late';EduSaaS.renderAll()">
              <div class="att-kpi-val" data-att-count="late">${summary.late}</div>
              <div class="att-kpi-lbl"><span class="material-icons-round" aria-hidden="true">schedule</span>Late</div>
            </button>
            <button type="button" class="att-kpi is-holiday ${activeFilter === 'Holiday' ? 'is-selected' : ''}" onclick="AttFeeMod.attStatusFilter=AttFeeMod.attStatusFilter==='Holiday'?'ALL':'Holiday';EduSaaS.renderAll()">
              <div class="att-kpi-val" data-att-count="holiday">${summary.holiday}</div>
              <div class="att-kpi-lbl"><span class="material-icons-round" aria-hidden="true">event_available</span>Holiday</div>
            </button>
          </div>

          ${activeFilter !== "ALL" ? `
            <div class="att-filter-chip">
              <span>Showing <b>${app.esc(activeFilter)}</b> (${visibleStus.length})</span>
              <button type="button" class="att-chip-clear" onclick="AttFeeMod.attStatusFilter='ALL';EduSaaS.renderAll()"><span class="material-icons-round">filter_alt_off</span> Show All (${stus.length})</button>
            </div>
          ` : ""}

          <div class="att-list">
            ${visibleStus.map(s => {
              const st = workingMap[s.id] || "";
              const initials = Utils ? Utils.getInitials(s.name) : String(s.name || "ST").slice(0, 2).toUpperCase();
              const tone = Utils ? Utils.getAvatarTone(`${s.id || ""}_${s.admNo || ""}_${s.name || ""}`) : 0;
              const pMob = (s.parentMobile || s.mobile || "").replace(/\D/g, "").slice(-10);
              const absMsg = encodeURIComponent(`Namaste, *${app.tenantMeta.name}* se suchna: Aapka ward *${s.name}* (Roll ${s.admNo}, Batch: ${batch}) aaj (${app.formatDMY(AttFeeMod.attDate)}) class me ABSENT raha. Kripya dhyan dein.`);
              const avatarHtml = s.photoUrl
                ? `<div class="att-avatar tone-${tone}"><img src="${app.esc(s.photoUrl)}" alt="" onerror="this.remove();" /></div>`
                : `<div class="att-avatar tone-${tone}">${app.esc(initials)}</div>`;

              return `
                <div class="att-stu-card" data-stu-id="${app.esc(s.id)}">
                  <div class="att-stu-left">
                    ${avatarHtml}
                    <div class="att-stu-info">
                      <div class="att-stu-name">${app.esc(s.name)}</div>
                      <div class="att-stu-meta">
                        <span>Roll ${app.esc(s.admNo)}</span>
                        ${st === "Absent" && pMob ? `<a class="att-wa-link" target="_blank" rel="noopener" href="https://wa.me/91${app.esc(pMob)}?text=${absMsg}"><span class="material-icons-round" aria-hidden="true">chat</span>Parent Alert</a>` : ""}
                      </div>
                    </div>
                  </div>
                  <div class="att-palh-group" role="group" aria-label="Attendance for ${app.esc(s.name)}">
                    <button type="button" class="att-opt-btn ${st === 'Present' ? 'is-p' : ''}" onclick="AttFeeMod.setManualAtt('${s.id}','Present')" title="Present">P</button>
                    <button type="button" class="att-opt-btn ${st === 'Absent' ? 'is-a' : ''}" onclick="AttFeeMod.setManualAtt('${s.id}','Absent')" title="Absent">A</button>
                    <button type="button" class="att-opt-btn ${st === 'Late' ? 'is-l' : ''}" onclick="AttFeeMod.setManualAtt('${s.id}','Late')" title="Late">L</button>
                    <button type="button" class="att-opt-btn ${st === 'Holiday' ? 'is-h' : ''}" onclick="AttFeeMod.setManualAtt('${s.id}','Holiday')" title="Holiday">H</button>
                  </div>
                </div>
              `;
            }).join("") || `<div class="att-empty"><span class="material-icons-round" aria-hidden="true">group_off</span><span>${stus.length ? `No students marked ${app.esc(activeFilter)} yet.` : "No active students in this batch"}</span></div>`}
          </div>

          <div class="att-footer-bar">
            <button type="button" class="att-mark-all-btn" onclick="AttFeeMod.markAllPresent()"><span class="material-icons-round">done_all</span> Mark all present</button>
            <button type="button" class="att-save-btn" onclick="AttFeeMod.saveDailyAttendance()">
              <span class="material-icons-round">save</span><span>Save</span>${hasChanges ? `<span class="att-save-badge"></span>` : ""}
            </button>
          </div>
        </div>
      ` : AttFeeMod.attSubTab === "monthly" ? `
        <div class="card">
          <div class="card-header">
            <div class="card-title"><span class="material-icons-round" style="color:var(--primary);font-size:19px;">bar_chart</span> Monthly Attendance Report</div>
            <button class="btn btn-primary btn-sm" onclick="AttFeeMod.exportMonthlyAttCSV()"><span class="material-icons-round">download</span> Export Monthly CSV</button>
          </div>
          <div class="toolbar">
            <select onchange="AttFeeMod.attBatch=this.value;EduSaaS.renderAll()">
              ${batches.map(b => `<option value="${app.esc(b.name)}" ${b.name === batch ? 'selected' : ''}>${app.esc(b.name)}</option>`).join("") || '<option value="Morning Batch">Morning Batch</option>'}
            </select>
            <input type="month" class="input" value="${AttFeeMod.attMonth}" onchange="AttFeeMod.attMonth=this.value;EduSaaS.renderAll()" />
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Roll</th><th>Student</th><th>Present</th><th>Late</th><th>Absent</th><th>Holiday</th><th>Working Days</th><th>Attendance %</th></tr></thead>
            <tbody>${AttFeeMod.getMonthlyStats(batch, AttFeeMod.attMonth).map(r => `<tr>
              <td><b>${app.esc(r.stu.admNo)}</b></td><td>${app.esc(r.stu.name)}</td>
              <td style="color:var(--success);font-weight:700;">${r.present}</td>
              <td>${r.late}</td>
              <td style="color:var(--danger);font-weight:700;">${r.absent}</td>
              <td style="color:var(--primary);font-weight:700;">${r.holiday || 0}</td>
              <td>${r.total}</td>
              <td><span class="badge ${r.pct >= 75 ? 'b-paid' : 'b-due'}">${r.pct}%</span></td>
            </tr>`).join("") || `<tr><td colspan="8" style="text-align:center;color:var(--muted);">No students in this batch</td></tr>`}</tbody>
          </table></div>
        </div>
      ` : AttFeeMod.attSubTab === "teacher" ? `
        <div class="card">
          <div class="card-header">
            <div class="card-title"><span class="material-icons-round" style="color:var(--primary);font-size:19px;">co_present</span> Faculty / Teacher Attendance</div>
            <input type="date" class="input" value="${AttFeeMod.attDate}" onchange="AttFeeMod.attDate=this.value;EduSaaS.renderAll()" />
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Teacher</th><th>Mobile</th><th>Subjects</th><th>Status (${app.formatDMY(AttFeeMod.attDate)})</th><th>Mark</th></tr></thead>
            <tbody>${teachers.map(t => {
              const rec = ((app.data.teacherAttendance || {})[t.id] || {})[AttFeeMod.attDate] || {};
              const st = rec.status || "Not Marked";
              return `<tr>
                <td><b>${app.esc(t.name)}</b></td><td>${app.esc(t.mobile)}</td><td>${app.esc(t.subjects || '—')}</td>
                <td><span class="badge ${st === 'Present' ? 'b-paid' : st === 'Absent' ? 'b-due' : 'b-info'}">${app.esc(st)}</span></td>
                <td style="white-space:nowrap;">
                  <button class="btn btn-success btn-sm" onclick="AttFeeMod.setTeacherAtt('${t.id}','Present')"><span class="material-icons-round">check</span> Present</button>
                  <button class="btn btn-warning btn-sm" onclick="AttFeeMod.setTeacherAtt('${t.id}','Leave')"><span class="material-icons-round">event_busy</span> Leave</button>
                  <button class="btn btn-danger btn-sm" onclick="AttFeeMod.setTeacherAtt('${t.id}','Absent')"><span class="material-icons-round">close</span> Absent</button>
                </td>
              </tr>`;
            }).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">No active teachers</td></tr>`}</tbody>
          </table></div>
        </div>
      ` : `
        <div class="card">
          <div class="card-header">
            <div class="card-title"><span class="material-icons-round" style="color:var(--primary);font-size:19px;">event_note</span> Teacher Leave Requests</div>
          </div>
          <p style="font-size:12.5px;color:var(--muted);margin-bottom:12px;">Teacher App se bheji gayi leave applications yaha Approve/Reject karein. Approve karne par un dates par Teacher Attendance me automatically "Leave" mark ho jayega.</p>
          <div class="table-wrap"><table>
            <thead><tr><th>Teacher</th><th>Leave Type</th><th>Dates</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>${allLeaves.map(lv => {
              const st = lv.status || "Pending";
              const tName = lv.teacherName || ((app.data.teachers || {})[lv.teacherId]?.name) || "Teacher";
              return `<tr>
                <td><b>${app.esc(tName)}</b></td>
                <td><span class="badge b-blue">${app.esc(lv.type || 'Leave')}</span></td>
                <td>${app.formatDMY(lv.fromDate)}${lv.toDate && lv.toDate !== lv.fromDate ? ' → ' + app.formatDMY(lv.toDate) : ''}</td>
                <td style="max-width:240px;white-space:normal;">${app.esc(lv.reason || '—')}</td>
                <td><span class="badge ${st === 'Approved' ? 'b-paid' : st === 'Rejected' ? 'b-due' : 'b-info'}">${app.esc(st)}</span></td>
                <td style="white-space:nowrap;">
                  ${st === 'Pending' ? `
                    <button class="btn btn-success btn-sm" onclick="AttFeeMod.decideTeacherLeave('${lv.id}','Approved')"><span class="material-icons-round">check</span> Approve</button>
                    <button class="btn btn-danger btn-sm" onclick="AttFeeMod.decideTeacherLeave('${lv.id}','Rejected')"><span class="material-icons-round">close</span> Reject</button>
                  ` : `<span style="font-size:11.5px;color:var(--muted);">By ${app.esc(lv.decidedBy || 'Admin')}</span>`}
                </td>
              </tr>`;
            }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">Abhi koi teacher leave request nahi hai.</td></tr>`}</tbody>
          </table></div>
        </div>
      `}
    `;
  }
});

EduSaaS.registerModule({
  id: "fees", title: "Fees & Receipts", shortTitle: "Fees", icon: "payments", featureKey: "fee_whatsapp", order: 9,
  render(el, app) {
    const batches = Object.values(app.data.batches || {});
    const todayIso = app.today();
    const allActive = Object.values(app.data.students || {}).filter(s => s.status === "Active");
    const overdueCount = allActive.filter(s => {
      const due = Math.max(0, AttFeeMod.getNetFee(s) - Number(s.paidFee || 0));
      return due > 0 && s.nextFeeDueDate && s.nextFeeDueDate <= todayIso;
    }).length;

    const stus = allActive
      .filter(s => AttFeeMod.feeBatch === "ALL" || s.batch === AttFeeMod.feeBatch)
      .filter(s => `${s.name} ${s.admNo} ${s.mobile}`.toLowerCase().includes(AttFeeMod.feeSearch))
      .filter(s => {
        const due = Math.max(0, AttFeeMod.getNetFee(s) - Number(s.paidFee || 0));
        if (AttFeeMod.feeFilter === "OVERDUE") return due > 0 && s.nextFeeDueDate && s.nextFeeDueDate <= todayIso;
        if (AttFeeMod.feeFilter === "DUE") return due > 0;
        if (AttFeeMod.feeFilter === "PAID") return due === 0;
        return true;
      })
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));

    const pays = Object.values(app.data.feePayments || {}).reverse();

    // Flatten all scheduled installments across active students for EMI Schedule Tracker
    const next7Date = (() => {
      const d = new Date(todayIso + "T00:00:00");
      d.setDate(d.getDate() + 7);
      const pad = n => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    })();
    const allEmis = [];
    allActive.forEach(s => {
      const list = AttFeeMod.getStudentInstallments(s.id);
      list.forEach(em => allEmis.push({ ...em, stu: s }));
    });
    allEmis.sort((a, b) => String(a.dueDate || "9999-99-99").localeCompare(String(b.dueDate || "9999-99-99")));

    const emiOverdue = allEmis.filter(x => x.status !== "Paid" && x.dueDate && x.dueDate <= todayIso);
    const emiUpcoming7 = allEmis.filter(x => x.status !== "Paid" && x.dueDate && x.dueDate > todayIso && x.dueDate <= next7Date);
    const emiPaidTotal = allEmis.reduce((acc, x) => acc + Number(x.paidAmount || 0), 0);
    const emiPendingTotal = allEmis.reduce((acc, x) => acc + Number(x.remaining || 0), 0);

    const filteredEmis = allEmis.filter(x => {
      if (AttFeeMod.feeBatch !== "ALL" && x.stu.batch !== AttFeeMod.feeBatch) return false;
      if (AttFeeMod.feeSearch && !`${x.stu.name} ${x.stu.admNo} ${x.stu.mobile} ${x.label}`.toLowerCase().includes(AttFeeMod.feeSearch)) return false;
      if (AttFeeMod.emiFilter === "OVERDUE") return x.status !== "Paid" && x.dueDate && x.dueDate <= todayIso;
      if (AttFeeMod.emiFilter === "UPCOMING") return x.status !== "Paid" && (!x.dueDate || x.dueDate > todayIso);
      if (AttFeeMod.emiFilter === "PAID") return x.status === "Paid";
      return true;
    });

    const feeSub = AttFeeMod.feeSubTab || "ledger";

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title">Fees, Installment / EMI Schedule &amp; Receipts</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            ${(overdueCount > 0 || emiOverdue.length > 0) ? `<button class="btn btn-danger btn-sm" onclick="AttFeeMod.feeSubTab='${emiOverdue.length ? 'installments' : 'ledger'}';AttFeeMod.emiFilter='OVERDUE';AttFeeMod.feeFilter='OVERDUE';EduSaaS.renderAll()">Overdue Alerts: ${Math.max(overdueCount, emiOverdue.length)}</button>` : ''}
            <button class="btn btn-outline btn-sm" onclick="AttFeeMod.openInstallmentPlanModal()">+ Create EMI Plan</button>
            <button class="btn btn-outline btn-sm" onclick="AttFeeMod.exportFeeCSV()">Export Fee CSV</button>
            <button class="btn btn-primary btn-sm" onclick="AttFeeMod.openCollectFeeModal()">+ Collect Fee</button>
          </div>
        </div>

        <div style="margin-bottom:14px;">
          <div class="seg-bar">
            <button type="button" class="seg-pill ${feeSub === 'ledger' ? 'active' : ''}" onclick="AttFeeMod.feeSubTab='ledger';EduSaaS.renderAll()">Fee Ledger (${allActive.length})</button>
            <button type="button" class="seg-pill ${feeSub === 'installments' ? 'active' : ''}" onclick="AttFeeMod.feeSubTab='installments';EduSaaS.renderAll()">Installments / EMI (${allEmis.length})</button>
            <button type="button" class="seg-pill ${feeSub === 'receipts' ? 'active' : ''}" onclick="AttFeeMod.feeSubTab='receipts';EduSaaS.renderAll()">Receipts (${pays.length})</button>
          </div>
        </div>

        ${feeSub === "ledger" ? `
          <div class="toolbar">
            <input class="input" placeholder="Search roll, name, mobile..." value="${app.esc(AttFeeMod.feeSearch)}" oninput="AttFeeMod.feeSearch=this.value.toLowerCase();EduSaaS.renderAll()" style="flex:1;min-width:170px;" />
            <select onchange="AttFeeMod.feeBatch=this.value;EduSaaS.renderAll()">
              <option value="ALL">All Batches</option>
              ${batches.map(b => `<option value="${app.esc(b.name)}" ${AttFeeMod.feeBatch === b.name ? 'selected' : ''}>${app.esc(b.name)}</option>`).join("")}
            </select>
            <select onchange="AttFeeMod.feeFilter=this.value;EduSaaS.renderAll()">
              <option value="ALL" ${AttFeeMod.feeFilter === 'ALL' ? 'selected' : ''}>All Status</option>
              <option value="OVERDUE" ${AttFeeMod.feeFilter === 'OVERDUE' ? 'selected' : ''}>Overdue Today (${overdueCount})</option>
              <option value="DUE" ${AttFeeMod.feeFilter === 'DUE' ? 'selected' : ''}>All Due Pending</option>
              <option value="PAID" ${AttFeeMod.feeFilter === 'PAID' ? 'selected' : ''}>Fully Paid</option>
            </select>
          </div>
          <div class="table-wrap erp-desk-table"><table>
            <thead><tr><th>Roll</th><th>Student</th><th>Net Fee</th><th>Paid</th><th>Due &amp; EMI Schedule</th><th>Actions</th></tr></thead>
            <tbody>${stus.map(s => {
              const net = AttFeeMod.getNetFee(s);
              const due = Math.max(0, net - Number(s.paidFee || 0));
              const isOverdue = due > 0 && s.nextFeeDueDate && s.nextFeeDueDate <= todayIso;
              const emis = AttFeeMod.getStudentInstallments(s.id);
              const paidEmis = emis.filter(e => e.status === "Paid").length;
              return `<tr>
                <td style="font-variant-numeric:tabular-nums;"><b>${app.esc(s.admNo)}</b></td>
                <td><b>${app.esc(s.name)}</b><div style="font-size:11px;color:var(--muted);">${app.esc(s.batch)}${emis.length ? ` · EMI ${paidEmis}/${emis.length} Paid` : ''}</div></td>
                <td style="font-variant-numeric:tabular-nums;">₹${net.toLocaleString("en-IN")}${Number(s.discount || 0) > 0 ? `<div style="font-size:10px;color:var(--muted);">Disc: ₹${s.discount}</div>` : ''}</td>
                <td style="color:var(--success);font-weight:700;font-variant-numeric:tabular-nums;">₹${Number(s.paidFee || 0).toLocaleString("en-IN")}</td>
                <td style="font-variant-numeric:tabular-nums;">
                  <span style="color:${due > 0 ? 'var(--danger)' : 'var(--muted)'};font-weight:700;">₹${due.toLocaleString("en-IN")}</span>
                  ${due > 0 && s.nextFeeDueDate ? `<div style="font-size:11px;margin-top:2px;font-weight:600;color:${isOverdue ? 'var(--danger)' : 'var(--muted)'};">${isOverdue ? 'Overdue · ' : 'Next Due · '}${app.formatDMY(s.nextFeeDueDate)}</div>` : ''}
                </td>
                <td style="white-space:nowrap;">
                  <div class="row-act-wrap">
                    <button class="btn btn-primary btn-sm" onclick="AttFeeMod.openCollectFeeModal('${s.id}')">+ Fee</button>
                    <button type="button" class="row-menu-btn" onclick="EduSaaS.toggleRowMenu(this, event)" aria-label="More fee actions">
                      <span class="material-icons-round" style="font-size:18px;">more_vert</span>
                    </button>
                    <div class="row-menu-pop">
                      <button type="button" class="row-menu-item" onclick="AttFeeMod.openInstallmentPlanModal('${s.id}')"><span class="material-icons-round" style="font-size:16px;">calendar_month</span>${emis.length ? 'Edit EMI Plan' : 'Create EMI Plan'}</button>
                      ${due > 0 ? `<button type="button" class="row-menu-item" onclick="AttFeeMod.sendWhatsAppDue('${s.id}')"><span class="material-icons-round" style="font-size:16px;">chat</span>WhatsApp Reminder</button>` : ""}
                      ${due > 0 && s.email ? `<button type="button" class="row-menu-item" onclick="AttFeeMod.sendEmailDue('${s.id}')"><span class="material-icons-round" style="font-size:16px;">mail</span>Email Reminder</button>` : ""}
                      ${app.canAccessTab("students") ? `<button type="button" class="row-menu-item" onclick="StudentsMod.openStudentProfile360('${s.id}')"><span class="material-icons-round" style="font-size:16px;">person</span>Open 360° Profile</button>` : ""}
                    </div>
                  </div>
                </td>
              </tr>`;
            }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No matching students</td></tr>`}</tbody>
          </table></div>

          <div class="erp-mob-cards">
            ${stus.map(s => {
              const net = AttFeeMod.getNetFee(s);
              const due = Math.max(0, net - Number(s.paidFee || 0));
              const isOverdue = due > 0 && s.nextFeeDueDate && s.nextFeeDueDate <= todayIso;
              const emis = AttFeeMod.getStudentInstallments(s.id);
              const paidEmis = emis.filter(e => e.status === "Paid").length;
              return `
                <div class="erp-mcard">
                  <div class="erp-mcard-head">
                    <div>
                      <div class="erp-mcard-title">${app.esc(s.name)}</div>
                      <div class="erp-mcard-sub">Roll ${app.esc(s.admNo)} • ${app.esc(s.batch)}${emis.length ? ` • EMI ${paidEmis}/${emis.length}` : ''}</div>
                    </div>
                    <span class="badge ${due === 0 ? 'b-active' : isOverdue ? 'b-danger' : 'b-warn'}">${due === 0 ? 'Paid' : isOverdue ? 'Overdue' : 'Due'}</span>
                  </div>
                  <div class="erp-mcard-stats">
                    <div><div class="erp-mcard-slbl">Net Fee</div><div class="erp-mcard-sval">₹${net.toLocaleString("en-IN")}</div></div>
                    <div><div class="erp-mcard-slbl">Paid</div><div class="erp-mcard-sval" style="color:var(--success);">₹${Number(s.paidFee || 0).toLocaleString("en-IN")}</div></div>
                    <div><div class="erp-mcard-slbl">Due${s.nextFeeDueDate && due > 0 ? ' · ' + app.formatDMY(s.nextFeeDueDate) : ''}</div><div class="erp-mcard-sval" style="color:${due > 0 ? 'var(--danger)' : 'var(--success)'};">₹${due.toLocaleString("en-IN")}</div></div>
                  </div>
                  <div class="erp-mcard-acts">
                    <button class="btn btn-primary btn-sm" onclick="AttFeeMod.openCollectFeeModal('${s.id}')">+ Fee</button>
                    <button class="btn btn-outline btn-sm" onclick="AttFeeMod.openInstallmentPlanModal('${s.id}')">${emis.length ? 'EMI Plan' : '+ EMI'}</button>
                    ${due > 0 ? `<button class="btn btn-success btn-sm" onclick="AttFeeMod.sendWhatsAppDue('${s.id}')">WhatsApp</button>` : ""}
                  </div>
                </div>
              `;
            }).join("") || `<div class="erp-mcard" style="text-align:center;color:var(--muted);">No matching students</div>`}
          </div>
        ` : feeSub === "installments" ? `
          <div class="kpi-grid" style="margin-bottom:14px;">
            <div class="kpi-card"><div class="kpi-label">Overdue Installments</div><div class="kpi-val" style="color:var(--danger);font-variant-numeric:tabular-nums;">${emiOverdue.length}</div></div>
            <div class="kpi-card"><div class="kpi-label">Due Next 7 Days</div><div class="kpi-val" style="color:var(--warning);font-variant-numeric:tabular-nums;">${emiUpcoming7.length}</div></div>
            <div class="kpi-card"><div class="kpi-label">Pending EMI Amount</div><div class="kpi-val" style="color:var(--danger);font-variant-numeric:tabular-nums;">₹${emiPendingTotal.toLocaleString("en-IN")}</div></div>
            <div class="kpi-card"><div class="kpi-label">Collected via EMIs</div><div class="kpi-val" style="color:var(--success);font-variant-numeric:tabular-nums;">₹${emiPaidTotal.toLocaleString("en-IN")}</div></div>
          </div>
          <div class="toolbar">
            <input class="input" placeholder="Search student or installment..." value="${app.esc(AttFeeMod.feeSearch)}" oninput="AttFeeMod.feeSearch=this.value.toLowerCase();EduSaaS.renderAll()" style="flex:1;min-width:170px;" />
            <select onchange="AttFeeMod.feeBatch=this.value;EduSaaS.renderAll()">
              <option value="ALL">All Batches</option>
              ${batches.map(b => `<option value="${app.esc(b.name)}" ${AttFeeMod.feeBatch === b.name ? 'selected' : ''}>${app.esc(b.name)}</option>`).join("")}
            </select>
            <select onchange="AttFeeMod.emiFilter=this.value;EduSaaS.renderAll()">
              <option value="ALL" ${AttFeeMod.emiFilter === 'ALL' ? 'selected' : ''}>All Installments (${allEmis.length})</option>
              <option value="OVERDUE" ${AttFeeMod.emiFilter === 'OVERDUE' ? 'selected' : ''}>Overdue (${emiOverdue.length})</option>
              <option value="UPCOMING" ${AttFeeMod.emiFilter === 'UPCOMING' ? 'selected' : ''}>Upcoming Pending</option>
              <option value="PAID" ${AttFeeMod.emiFilter === 'PAID' ? 'selected' : ''}>Paid</option>
            </select>
          </div>
          <div class="table-wrap erp-desk-table"><table>
            <thead><tr><th>Due Date</th><th>Student</th><th>Installment</th><th>Amount / Paid</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>${filteredEmis.map(em => {
              const isOver = em.status !== "Paid" && em.dueDate && em.dueDate <= todayIso;
              return `<tr>
                <td style="font-variant-numeric:tabular-nums;font-weight:700;color:${isOver ? 'var(--danger)' : 'var(--text)'};">${app.formatDMY(em.dueDate)}</td>
                <td><b>${app.esc(em.stu.name)}</b><div style="font-size:11px;color:var(--muted);">Roll ${app.esc(em.stu.admNo)} · ${app.esc(em.stu.batch)}</div></td>
                <td>${app.esc(em.label)}</td>
                <td style="font-variant-numeric:tabular-nums;"><b>₹${em.amount.toLocaleString("en-IN")}</b>${em.paidAmount > 0 && em.status !== "Paid" ? `<div style="font-size:11px;color:var(--success);">Paid ₹${em.paidAmount.toLocaleString("en-IN")} · Bal ₹${em.remaining.toLocaleString("en-IN")}</div>` : ''}</td>
                <td style="font-size:12px;font-weight:700;color:${em.status === 'Paid' ? 'var(--success)' : isOver ? 'var(--danger)' : 'var(--warning)'};">${em.status === 'Paid' ? 'Paid' : isOver ? 'Overdue' : em.status}</td>
                <td style="white-space:nowrap;">
                  <div class="row-act-wrap">
                    ${em.status !== "Paid"
                      ? `<button class="btn btn-primary btn-sm" onclick="AttFeeMod.openCollectFeeModal('${em.stu.id}','${em.id}')">Collect ₹${em.remaining}</button>`
                      : `<span style="font-size:11.5px;color:var(--muted);padding-right:4px;">${em.paidDate ? app.formatDMY(em.paidDate) : 'Settled'}</span>`}
                    <button type="button" class="row-menu-btn" onclick="EduSaaS.toggleRowMenu(this, event)" aria-label="More EMI actions">
                      <span class="material-icons-round" style="font-size:18px;">more_vert</span>
                    </button>
                    <div class="row-menu-pop">
                      ${em.status !== "Paid" ? `<button type="button" class="row-menu-item" onclick="AttFeeMod.sendWhatsAppEmiDue('${em.stu.id}','${app.esc(em.label).replace(/'/g, "")}',${em.remaining},'${em.dueDate}')"><span class="material-icons-round" style="font-size:16px;">chat</span>WhatsApp Reminder</button>` : ""}
                      <button type="button" class="row-menu-item" onclick="AttFeeMod.openInstallmentPlanModal('${em.stu.id}')"><span class="material-icons-round" style="font-size:16px;">edit_calendar</span>Edit EMI Plan</button>
                    </div>
                  </div>
                </td>
              </tr>`;
            }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:22px;">Abhi koi EMI schedule create nahi hai. Upar "+ Create EMI Plan" ya student row par "+ EMI" click karke monthly/quarterly schedule banayein.</td></tr>`}</tbody>
          </table></div>

          <div class="erp-mob-cards">
            ${filteredEmis.map(em => {
              const isOver = em.status !== "Paid" && em.dueDate && em.dueDate <= todayIso;
              return `
                <div class="erp-mcard">
                  <div class="erp-mcard-head">
                    <div>
                      <div class="erp-mcard-title">${app.esc(em.stu.name)}</div>
                      <div class="erp-mcard-sub">${app.esc(em.label)} • Roll ${app.esc(em.stu.admNo)} • ${app.esc(em.stu.batch)}</div>
                    </div>
                    <span class="badge ${em.status === 'Paid' ? 'b-active' : isOver ? 'b-danger' : 'b-warn'}">${em.status === 'Paid' ? 'Paid' : isOver ? 'Overdue' : em.status}</span>
                  </div>
                  <div class="erp-mcard-stats">
                    <div><div class="erp-mcard-slbl">Due Date</div><div class="erp-mcard-sval" style="color:${isOver ? 'var(--danger)' : 'var(--text)'};">${app.formatDMY(em.dueDate)}</div></div>
                    <div><div class="erp-mcard-slbl">Installment</div><div class="erp-mcard-sval">₹${em.amount.toLocaleString("en-IN")}</div></div>
                    <div><div class="erp-mcard-slbl">Balance</div><div class="erp-mcard-sval" style="color:${em.remaining > 0 ? 'var(--danger)' : 'var(--success)'};">₹${em.remaining.toLocaleString("en-IN")}</div></div>
                  </div>
                  <div class="erp-mcard-acts">
                    ${em.status !== "Paid" ? `<button class="btn btn-primary btn-sm" onclick="AttFeeMod.openCollectFeeModal('${em.stu.id}','${em.id}')">Collect ₹${em.remaining}</button>` : ""}
                    ${em.status !== "Paid" ? `<button class="btn btn-success btn-sm" onclick="AttFeeMod.sendWhatsAppEmiDue('${em.stu.id}','${app.esc(em.label).replace(/'/g, "")}',${em.remaining},'${em.dueDate}')">WhatsApp</button>` : ""}
                    <button class="btn btn-outline btn-sm" onclick="AttFeeMod.openInstallmentPlanModal('${em.stu.id}')">Edit Plan</button>
                  </div>
                </div>
              `;
            }).join("") || `<div class="erp-mcard" style="text-align:center;color:var(--muted);">Abhi koi EMI schedule create nahi hai.</div>`}
          </div>
        ` : `
          <div class="table-wrap"><table>
            <thead><tr><th>Receipt #</th><th>Date</th><th>Student</th><th>Mode</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>${pays.map(p => `<tr>
              <td style="font-variant-numeric:tabular-nums;"><b>${app.esc(p.id)}</b></td>
              <td>${app.formatDMY(p.date)}</td>
              <td>${app.esc(p.studentName)} (Roll ${app.esc(p.admNo)})</td>
              <td>${app.esc(p.mode)}</td>
              <td style="font-variant-numeric:tabular-nums;"><b>₹${Number(p.amount || 0).toLocaleString("en-IN")}</b></td>
              <td style="font-size:12px;font-weight:700;color:${p.status === 'Cancelled' ? '#dc2626' : '#16a34a'};">${app.esc(p.status || 'Paid')}</td>
              <td style="white-space:nowrap;">
                <button class="btn btn-outline btn-sm" onclick="AttFeeMod.printReceipt('${p.id}')">A4 Receipt</button>
                ${p.status !== 'Cancelled' ? `<button class="btn btn-danger btn-sm" onclick="AttFeeMod.voidReceipt('${p.id}')">Cancel</button>` : ''}
              </td>
            </tr>`).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);">No receipts yet</td></tr>`}</tbody>
          </table></div>
        `}
      </div>`;
  }
});
