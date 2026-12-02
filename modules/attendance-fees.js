/* =========================================================================
   MODULE PACK 2: DUAL ATTENDANCE (CAMERA QR + MANUAL) & FEES + WHATSAPP
   ========================================================================= */
window.AttFeeMod = {
  attBatch: "",
  attDate: EduSaaS.today(),
  qrScanner: null,

  /* ---------------- ATTENDANCE (QR + MANUAL) ---------------- */
  startQrGateScanner() {
    if (!EduSaaS.hasFeature("qr_attendance")) {
      return EduSaaS.toast("Camera QR Attendance Growth/Pro Plan me available hai!");
    }
    EduSaaS.modal("Camera QR Gate Attendance Scanner", `
      <p style="font-size:12px;color:var(--muted);margin-bottom:10px;">Student ID Card ka QR Code camera ke saamne rakhein—1 second me Present mark hoga.</p>
      <div id="qrReaderBox" style="width:100%;border-radius:12px;overflow:hidden;border:1px solid var(--border);"></div>
      <div id="qrScanResult" style="margin-top:10px;font-size:13px;font-weight:700;color:var(--success);text-align:center;"></div>
      <div style="display:flex;justify-content:flex-end;margin-top:12px;">
        <button class="btn btn-danger btn-sm" onclick="AttFeeMod.stopQrScanner()">Stop Camera & Close</button>
      </div>
    `, "440px");

    setTimeout(() => {
      if (typeof Html5Qrcode === "undefined") {
        document.getElementById("qrScanResult").textContent = "QR Scanner library loading...";
        return;
      }
      this.qrScanner = new Html5Qrcode("qrReaderBox");
      this.qrScanner.start({ facingMode: "environment" }, { fps: 10, qrbox: 220 }, (decodedText) => {
        this.handleQrDecoded(decodedText);
      }).catch(err => {
        document.getElementById("qrScanResult").textContent = "Camera Permission Error: " + err;
      });
    }, 250);
  },

  stopQrScanner() {
    if (this.qrScanner) {
      this.qrScanner.stop().catch(() => {});
      this.qrScanner = null;
    }
    EduSaaS.closeModal();
  },

  handleQrDecoded(code) {
    // Expected QR format: STU:STU_123|ROLL:2026-SSC-001
    const stuId = code.includes("STU:") ? code.split("STU:")[1].split("|")[0] : code.trim();
    const stu = (EduSaaS.data.students || {})[stuId] || Object.values(EduSaaS.data.students || {}).find(s => s.admNo === code.trim());
    if (!stu) {
      document.getElementById("qrScanResult").style.color = "var(--danger)";
      document.getElementById("qrScanResult").textContent = "Invalid ID Card QR!";
      return;
    }
    const dt = EduSaaS.today();
    const batch = stu.batch || "Morning Batch";
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/attendance/${dt}/${batch}/${stu.id}`).set("Present");
    document.getElementById("qrScanResult").style.color = "var(--success)";
    document.getElementById("qrScanResult").textContent = `✓ PRESENT: ${stu.name} (${stu.admNo})`;
  },

  setManualAtt(stuId, status) {
    if (!EduSaaS.canWrite()) return;
    const batches = Object.values(EduSaaS.data.batches || {});
    const batch = this.attBatch || (batches[0] ? batches[0].name : "Morning Batch");
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/attendance/${this.attDate}/${batch}/${stuId}`).set(status);
  },

  markAllPresent() {
    if (!EduSaaS.canWrite()) return;
    const batches = Object.values(EduSaaS.data.batches || {});
    const batch = this.attBatch || (batches[0] ? batches[0].name : "Morning Batch");
    const stus = Object.values(EduSaaS.data.students || {}).filter(s => s.batch === batch && s.status === "Active");
    const map = {};
    stus.forEach(s => { map[s.id] = "Present"; });
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/attendance/${this.attDate}/${batch}`).set(map)
      .then(() => EduSaaS.toast("All students marked Present!"));
  },

  sendAbsentWhatsApp() {
    const batches = Object.values(EduSaaS.data.batches || {});
    const batch = this.attBatch || (batches[0] ? batches[0].name : "Morning Batch");
    const rec = ((EduSaaS.data.attendance || {})[this.attDate] || {})[batch] || {};
    const abs = Object.values(EduSaaS.data.students || {}).filter(s => s.batch === batch && rec[s.id] === "Absent");
    if (!abs.length) return EduSaaS.toast("Koi bhi student Absent nahi hai!");
    const names = abs.map(s => `${s.name} (${s.admNo})`).join(", ");
    window.open(`https://wa.me/?text=${encodeURIComponent(`*${EduSaaS.tenantMeta.name} — Absent Alert (${EduSaaS.formatDMY(this.attDate)})*\nBatch: ${batch}\nAbsent Students: ${names}`)}`, "_blank");
  },

  /* ---------------- FEES & A4 LOGO RECEIPTS ---------------- */
  openCollectFeeModal(stuId = "") {
    if (!EduSaaS.canWrite()) return;
    const stus = Object.values(EduSaaS.data.students || {});
    if (!stus.length) return EduSaaS.toast("Pehle student add karein");
    EduSaaS.modal("Collect Student Fee", `
      <div class="form-group"><label>Select Student</label>
        <select id="fmStu">${stus.map(s => `<option value="${EduSaaS.esc(s.id)}" ${s.id === stuId ? 'selected' : ''}>${EduSaaS.esc(s.admNo)} — ${EduSaaS.esc(s.name)} (Due: ₹${Math.max(0,(s.totalFee||0)-(s.paidFee||0))})</option>`).join("")}</select>
      </div>
      <div class="form-grid">
        <div class="form-group"><label>Amount Paying (₹) *</label><input type="number" class="input" id="fmAmt" value="1000" /></div>
        <div class="form-group"><label>Payment Mode</label><select id="fmMode"><option value="Cash">Cash</option><option value="UPI">UPI / QR</option><option value="Bank">Bank</option></select></div>
        <div class="form-group"><label>Date</label><input type="date" class="input" id="fmDate" value="${EduSaaS.today()}" /></div>
        <div class="form-group"><label>Note</label><input class="input" id="fmNote" value="Fee Installment" /></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="AttFeeMod.saveFee()">Collect & Save</button>
      </div>
    `);
  },

  saveFee() {
    const stuId = document.getElementById("fmStu").value;
    const s = (EduSaaS.data.students || {})[stuId];
    const amt = Number(document.getElementById("fmAmt").value || 0);
    if (!s || amt <= 0) return EduSaaS.toast("Valid amount dalein");
    const recId = "REC-" + Math.floor(100000 + Math.random() * 900000);
    const newPaid = Number(s.paidFee || 0) + amt;

    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/feePayments/${recId}`).set({
      id: recId, studentId: stuId, studentName: s.name, admNo: s.admNo,
      amount: amt, mode: document.getElementById("fmMode").value,
      date: document.getElementById("fmDate").value, note: document.getElementById("fmNote").value, status: "Paid"
    }).then(() => {
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students/${stuId}/paidFee`).set(newPaid);
      EduSaaS.log("FEE_COLLECTED", `₹${amt} from ${s.name} [${recId}]`);
      EduSaaS.closeModal();
      EduSaaS.toast("Fee collected!");
    });
  },

  sendWhatsAppDue(stuId) {
    const s = (EduSaaS.data.students || {})[stuId];
    if (!s) return;
    const due = Math.max(0, Number(s.totalFee || 0) - Number(s.paidFee || 0));
    const phone = (s.parentMobile || s.mobile || "").replace(/\D/g, "");
    const msg = encodeURIComponent(`Namaste, *${EduSaaS.tenantMeta.name}* me aapke ward *${s.name}* (${s.admNo}) ki ₹${due} course fee due hai. Kripya samay par jama karein.`);
    window.open(`https://wa.me/91${phone}?text=${msg}`, "_blank");
  },

  printReceipt(recId) {
    const p = (EduSaaS.data.feePayments || {})[recId];
    if (!p) return;
    const s = (EduSaaS.data.students || {})[p.studentId] || {};
    const m = EduSaaS.tenantMeta;
    const due = Math.max(0, Number(s.totalFee || 0) - Number(s.paidFee || 0));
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
          <div><div><b>Student:</b> ${EduSaaS.esc(p.studentName)}</div><div><b>Roll No:</b> ${EduSaaS.esc(p.admNo)}</div><div><b>Course/Batch:</b> ${EduSaaS.esc(s.course || '')} (${EduSaaS.esc(s.batch || '')})</div><div><b>Mode:</b> ${EduSaaS.esc(p.mode)}</div></div>
          <div id="recQrDiv"></div>
        </div>
        <table style="width:100%;border-collapse:collapse;margin-bottom:18px;">
          <tr style="background:#f1f5f9;"><th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">Particulars</th><th style="border:1px solid #cbd5e1;padding:8px;text-align:right;">Amount (₹)</th></tr>
          <tr><td style="border:1px solid #cbd5e1;padding:9px;">Course Tuition Fee Received (${EduSaaS.esc(p.note || 'Installment')})</td><td style="border:1px solid #cbd5e1;padding:9px;text-align:right;"><b>₹${p.amount}.00</b></td></tr>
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
  id: "attendance", title: "Attendance (QR+Manual)", shortTitle: "Attend.", icon: "fact_check", featureKey: "manual_attendance", order: 7,
  render(el, app) {
    const batches = Object.values(app.data.batches || {});
    if (!AttFeeMod.attBatch && batches[0]) AttFeeMod.attBatch = batches[0].name;
    const batch = AttFeeMod.attBatch || "Morning Batch";
    const saved = ((app.data.attendance || {})[AttFeeMod.attDate] || {})[batch] || {};
    const stus = Object.values(app.data.students || {}).filter(s => s.batch === batch && s.status === "Active");
    const qrUnlocked = app.hasFeature("qr_attendance");

    el.innerHTML = `<div class="card">
      <div class="card-header">
        <div class="card-title">Attendance (Camera QR Scan + Manual)</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn ${qrUnlocked ? 'btn-primary' : 'btn-warning'} btn-sm" onclick="AttFeeMod.startQrGateScanner()">
            <span class="material-icons-round">qr_code_scanner</span> ${qrUnlocked ? 'Scan QR ID Card' : 'QR Scan (Growth Plan)'}
          </button>
          <button class="btn btn-success btn-sm" onclick="AttFeeMod.markAllPresent()">All Present</button>
          <button class="btn btn-outline btn-sm" onclick="AttFeeMod.sendAbsentWhatsApp()">WhatsApp Absent</button>
        </div>
      </div>
      <div class="toolbar">
        <select onchange="AttFeeMod.attBatch=this.value;app.renderAll()">
          ${batches.map(b => `<option value="${app.esc(b.name)}" ${b.name === batch ? 'selected' : ''}>${app.esc(b.name)}</option>`).join("") || '<option value="Morning Batch">Morning Batch</option>'}
        </select>
        <input type="date" class="input" value="${AttFeeMod.attDate}" onchange="AttFeeMod.attDate=this.value;app.renderAll()" />
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Roll No</th><th>Student</th><th>Status</th><th>Mark Today</th></tr></thead>
        <tbody>${stus.map(s => {
          const st = saved[s.id] || "Not Marked";
          return `<tr>
            <td><b>${app.esc(s.admNo)}</b></td><td>${app.esc(s.name)}</td>
            <td><span class="badge ${st === 'Present' ? 'b-paid' : st === 'Absent' ? 'b-due' : 'b-info'}">${st}</span></td>
            <td>
              <button class="btn btn-success btn-sm" onclick="AttFeeMod.setManualAtt('${s.id}','Present')">Present</button>
              <button class="btn btn-danger btn-sm" onclick="AttFeeMod.setManualAtt('${s.id}','Absent')">Absent</button>
              <button class="btn btn-warning btn-sm" onclick="AttFeeMod.setManualAtt('${s.id}','Late')">Late</button>
            </td>
          </tr>`;
        }).join("") || `<tr><td colspan="4" style="text-align:center;color:var(--muted);">No active students in this batch</td></tr>`}</tbody>
      </table></div></div>`;
  }
});

EduSaaS.registerModule({
  id: "fees", title: "Fees & Receipts", shortTitle: "Fees", icon: "payments", featureKey: "fee_whatsapp", order: 8,
  render(el, app) {
    const stus = Object.values(app.data.students || {});
    const pays = Object.values(app.data.feePayments || {}).reverse();
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><div class="card-title">Student Fee Ledger & WhatsApp Due Recovery</div><button class="btn btn-primary btn-sm" onclick="AttFeeMod.openCollectFeeModal()">+ Collect Fee</button></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Roll No</th><th>Student</th><th>Total</th><th>Paid</th><th>Due</th><th>Actions</th></tr></thead>
          <tbody>${stus.map(s => {
            const due = Math.max(0, Number(s.totalFee || 0) - Number(s.paidFee || 0));
            return `<tr>
              <td><b>${app.esc(s.admNo)}</b></td><td>${app.esc(s.name)}</td><td>₹${s.totalFee || 0}</td><td style="color:var(--success);font-weight:700;">₹${s.paidFee || 0}</td>
              <td style="color:${due > 0 ? 'var(--danger)' : 'var(--muted)'};font-weight:700;">₹${due}</td>
              <td>
                <button class="btn btn-primary btn-sm" onclick="AttFeeMod.openCollectFeeModal('${s.id}')">+ Fee</button>
                ${due > 0 ? `<button class="btn btn-success btn-sm" onclick="AttFeeMod.sendWhatsAppDue('${s.id}')">WhatsApp Due</button>` : ""}
              </td>
            </tr>`;
          }).join("")}</tbody>
        </table></div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Fee Receipts (With Institute Logo)</div></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Receipt #</th><th>Date</th><th>Student</th><th>Mode</th><th>Amount</th><th>Print</th></tr></thead>
          <tbody>${pays.map(p => `<tr><td><b>${app.esc(p.id)}</b></td><td>${app.formatDMY(p.date)}</td><td>${app.esc(p.studentName)}</td><td>${app.esc(p.mode)}</td><td><b>₹${p.amount}</b></td>
          <td><button class="btn btn-outline btn-sm" onclick="AttFeeMod.printReceipt('${p.id}')">A4 Receipt</button></td></tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No receipts yet</td></tr>`}</tbody>
        </table></div>
      </div>`;
  }
});
