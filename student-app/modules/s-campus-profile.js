/* =========================================================================
   STUDENT MODULE 4: ATTENDANCE, TIMETABLE, FEES + RECEIPT, QR ID CARD & PROFILE
   ========================================================================= */
window.StuCampusMod = {
  openAttCorrectionModal() {
    StudentApp.modal("Request Attendance Correction", `
      <div class="form-group"><label>Date *</label><input type="date" class="input" id="acrDate" value="${StudentApp.today()}" /></div>
      <div class="form-group"><label>Expected Status</label><select id="acrStatus"><option>Present</option><option>Leave (Approved)</option></select></div>
      <div class="form-group"><label>Reason *</label><textarea id="acrReason" rows="2" placeholder="Explain correction request..."></textarea></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="StudentApp.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="StuCampusMod.submitAttCorrection()">Send Request</button>
      </div>
    `, "420px");
  },

  submitAttCorrection() {
    const reason = document.getElementById("acrReason").value.trim();
    if (!reason) return StudentApp.toast("Reason likhein");
    const id = "ATTREQ_" + Date.now();
    StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/attendanceRequests/${id}`).set({
      id, stuId: StudentApp.me.id, studentName: StudentApp.me.name, batch: StudentApp.me.batch,
      date: document.getElementById("acrDate").value, newStatus: document.getElementById("acrStatus").value,
      reason, approvalStatus: "Pending Student Request", time: StudentApp.nowStamp()
    }).then(() => { StudentApp.closeModal(); StudentApp.toast("Correction request sent to Teacher/Admin!"); });
  },

  printFeeReceipt(recId) {
    const p = (StudentApp.data.feePayments || {})[recId];
    if (!p) return;
    const m = StudentApp.tenantMeta;
    const s = StudentApp.me;
    const due = StudentApp.getMyDueFee();
    const logo = m.logoUrl ? `<img src="${StudentApp.esc(m.logoUrl)}" style="width:54px;height:54px;object-fit:cover;border-radius:8px;"/>` : "";

    StudentApp.printA4(`
      <div style="border:2px solid #0f172a;padding:22px;font-family:Inter,sans-serif;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #1a56db;padding-bottom:12px;margin-bottom:16px;">
          <div style="display:flex;align-items:center;gap:12px;">
            ${logo}
            <div><h1 style="font-size:20px;margin:0;text-transform:uppercase;">${StudentApp.esc(m.name)}</h1><p style="font-size:12px;color:#475569;">${StudentApp.esc(m.city || '')}</p></div>
          </div>
          <div style="text-align:right;"><div style="font-weight:800;color:#1a56db;">STUDENT FEE RECEIPT</div><div style="font-size:12px;">Receipt #: <b>${StudentApp.esc(p.id)}</b></div><div style="font-size:12px;">Date: <b>${StudentApp.formatDMY(p.date)}</b></div></div>
        </div>
        <div style="display:flex;justify-content:space-between;margin-bottom:16px;font-size:13px;line-height:1.7;">
          <div><div><b>Student:</b> ${StudentApp.esc(s.name)}</div><div><b>Roll No:</b> ${StudentApp.esc(s.admNo)}</div><div><b>Course/Batch:</b> ${StudentApp.esc(s.course)} (${StudentApp.esc(s.batch)})</div><div><b>Mode:</b> ${StudentApp.esc(p.mode)}</div></div>
          <div id="stuFeeQr"></div>
        </div>
        <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
          <tr style="background:#f1f5f9;"><th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">Particulars</th><th style="border:1px solid #cbd5e1;padding:8px;text-align:right;">Amount (₹)</th></tr>
          <tr><td style="border:1px solid #cbd5e1;padding:9px;">Course Tuition Fee Paid</td><td style="border:1px solid #cbd5e1;padding:9px;text-align:right;"><b>₹${p.amount}.00</b></td></tr>
          <tr><td style="border:1px solid #cbd5e1;padding:9px;"><b>Balance Remaining Due</b></td><td style="border:1px solid #cbd5e1;padding:9px;text-align:right;color:#dc2626;"><b>₹${due}.00</b></td></tr>
        </table>
      </div>
    `);
    setTimeout(() => {
      const box = document.getElementById("stuFeeQr");
      if (box) new QRCode(box, { text: `REC:${p.id}|ROLL:${s.admNo}|AMT:${p.amount}`, width: 68, height: 68 });
    }, 60);
  },

  shareParentReportWhatsApp() {
    const s = StudentApp.me;
    const att = StudentApp.getMyAttendanceStats();
    const due = StudentApp.getMyDueFee();
    const msg = encodeURIComponent(`*${StudentApp.tenantMeta.name} — Student Progress Report*\nName: ${s.name} (${s.admNo})\nClass/Batch: ${s.course} (${s.batch})\nAttendance: ${att.pct}% (${att.present}/${att.total} days)\nFee Paid: ₹${s.paidFee || 0} | Due: ₹${due}`);
    const phone = (s.parentMobile || "").replace(/\D/g, "");
    StudentApp.openExternalUrl(`https://wa.me/${phone ? '91' + phone : ''}?text=${msg}`);
  }
};

/* Attendance History & Correction Request */
StudentApp.registerModule({
  id: "attendance", title: "My Attendance", titleHi: "मेरी उपस्थिति", shortTitle: "Attend.", icon: "fact_check", order: 9,
  render(el, app) {
    const att = app.getMyAttendanceStats();
    el.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-head"><div class="kpi-label">Attendance %</div><span class="kpi-ico material-icons-round" style="background:var(--primary-soft);color:var(--primary);">fact_check</span></div>
          <div class="kpi-val" style="color:${att.pct < 75 ? 'var(--danger)' : 'var(--success)'};">${att.pct}%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><div class="kpi-label">Present Days</div><span class="kpi-ico material-icons-round" style="background:var(--success-bg);color:var(--success);">check_circle</span></div>
          <div class="kpi-val">${att.present}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><div class="kpi-label">Absent Days</div><span class="kpi-ico material-icons-round" style="background:var(--danger-bg);color:var(--danger);">cancel</span></div>
          <div class="kpi-val" style="color:var(--danger);">${att.absent}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><div class="kpi-label">Total Sessions</div><span class="kpi-ico material-icons-round" style="background:var(--warning-bg);color:var(--warning);">event_note</span></div>
          <div class="kpi-val">${att.total}</div>
        </div>
      </div>
      <div class="card">
        <div class="card-header">
          <div class="card-title"><span class="material-icons-round" style="color:var(--primary);font-size:19px;">calendar_month</span> Date-wise Attendance Register</div>
          <button class="btn btn-outline btn-sm" onclick="StuCampusMod.openAttCorrectionModal()"><span class="material-icons-round">edit_calendar</span> Request Correction</button>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Date</th><th>Batch</th><th>Status</th></tr></thead>
          <tbody>${att.history.map(h => `<tr><td><b>${app.formatDMY(h.date)}</b></td><td>${app.esc(h.batch)}</td>
          <td><span class="badge ${h.status === 'Present' ? 'b-green' : h.status === 'Absent' ? 'b-red' : h.status === 'Holiday' ? 'b-blue' : 'b-amber'}">${app.esc(h.status)}</span></td></tr>`).join("") || `<tr><td colspan="3" style="text-align:center;color:var(--muted);">No attendance records yet.</td></tr>`}</tbody>
        </table></div>
      </div>
    `;
  }
});

/* Timetable */
StudentApp.registerModule({
  id: "timetable", title: "Timetable", titleHi: "टाइमटेबल", shortTitle: "Schedule", icon: "schedule", order: 10,
  render(el, app) {
    const list = Object.values(app.data.timetable || {}).filter(t => t.batch === app.me.batch);
    el.innerHTML = `<div class="card">
      <div class="card-header"><div class="card-title">Class Timetable (${app.esc(app.me.batch)})</div></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Day / Date</th><th>Time</th><th>Subject</th><th>Faculty</th><th>Room</th><th>Status</th></tr></thead>
        <tbody>${list.map(t => `<tr><td><b>${app.esc(t.date)}</b></td><td>${app.esc(t.start)} - ${app.esc(t.end)}</td><td><b>${app.esc(t.subject)}</b></td><td>${app.esc(t.teacher)}</td><td>${app.esc(t.room || '—')}</td>
        <td><span class="badge ${t.status === 'Cancelled' ? 'b-red' : 'b-green'}">${app.esc(t.status || 'Scheduled')}</span></td></tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No timetable published yet.</td></tr>`}</tbody>
      </table></div></div>`;
  }
});

/* Fees & Receipts */
StudentApp.registerModule({
  id: "fees", title: "Fees & Receipts", titleHi: "फीस और रसीद", shortTitle: "Fees", icon: "payments", order: 11,
  render(el, app) {
    const s = app.me;
    const due = app.getMyDueFee();
    const myPays = Object.values(app.data.feePayments || {}).filter(p => p.studentId === s.id).reverse();
    el.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Total Course Fee</div><div class="kpi-val">₹${Number(s.totalFee || 0).toLocaleString("en-IN")}</div></div>
        <div class="kpi-card"><div class="kpi-label">Total Paid</div><div class="kpi-val" style="color:var(--success);">₹${Number(s.paidFee || 0).toLocaleString("en-IN")}</div></div>
        <div class="kpi-card"><div class="kpi-label">Balance Due</div><div class="kpi-val" style="color:${due > 0 ? 'var(--danger)' : 'var(--muted)'};">₹${due.toLocaleString("en-IN")}</div></div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Payment History & A4 Receipts</div></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Receipt #</th><th>Date</th><th>Mode</th><th>Amount</th><th>Status</th><th>Download</th></tr></thead>
          <tbody>${myPays.map(p => `<tr><td><b>${app.esc(p.id)}</b></td><td>${app.formatDMY(p.date)}</td><td>${app.esc(p.mode)}</td><td><b>₹${p.amount}</b></td>
          <td><span class="badge b-green">${app.esc(p.status)}</span></td>
          <td><button class="btn btn-primary btn-sm" onclick="StuCampusMod.printFeeReceipt('${p.id}')">A4 Receipt</button></td></tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No fee receipts recorded yet.</td></tr>`}</tbody>
        </table></div>
      </div>
    `;
  }
});

/* Student Profile, Digital QR ID Card, Parent Summary & Settings */
StudentApp.registerModule({
  id: "profile", title: "Profile & QR ID", titleHi: "प्रोफ़ाइल और ID कार्ड", shortTitle: "Profile", shortHi: "प्रोफ़ाइल", icon: "account_circle", order: 5,
  render(el, app) {
    const s = app.me;
    const m = app.tenantMeta;
    el.innerHTML = `
      <div class="grid-2">
        <!-- Digital Scannable QR ID Card (Works with Teacher/Admin QR Gate Scanner) -->
        <div class="card" style="border:2px solid var(--primary);">
          <div class="card-header">
            <div class="card-title">Digital Student QR ID Card</div>
            <span class="badge b-green">Gate Scan Ready</span>
          </div>
          <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
            <img src="${app.esc(s.photoUrl || 'https://via.placeholder.com/80?text=STU')}" style="width:74px;height:82px;border-radius:12px;object-fit:cover;border:1px solid var(--border);" />
            <div style="flex:1;min-width:150px;font-size:13px;line-height:1.7;">
              <div style="font-size:16px;font-weight:800;color:var(--primary);">${app.esc(s.name)}</div>
              <div><b>Roll / Adm No:</b> ${app.esc(s.admNo)}</div>
              <div><b>Class / Batch:</b> ${app.esc(s.course)} (${app.esc(s.batch)})</div>
              <div><b>Mobile:</b> ${app.esc(s.mobile)}</div>
            </div>
            <div id="studentDigitalQrBox" style="background:#fff;padding:6px;border-radius:10px;border:1px solid #cbd5e1;"></div>
          </div>
        </div>

        <!-- Account, Parent Share & App Settings -->
        <div class="card">
          <div class="card-header"><div class="card-title">Account, Guardian & App Settings</div></div>
          <div style="font-size:13px;line-height:1.8;margin-bottom:12px;">
            <div><b>Institute:</b> ${app.esc(m.name)} (${app.esc(m.id)})</div>
            <div><b>Father / Guardian:</b> ${app.esc(s.father || '—')} (${app.esc(s.parentMobile || '—')})</div>
            <div><b>Admission Date:</b> ${app.formatDMY(s.admDate)}</div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <button class="btn btn-success btn-sm" onclick="StuCampusMod.shareParentReportWhatsApp()">Share Report to Parent (WhatsApp)</button>
            <button class="btn btn-outline btn-sm" onclick="StudentApp.toggleLanguage()">Language: ${app.lang === 'hi' ? 'हिन्दी' : 'English'}</button>
            <button class="btn btn-outline btn-sm" onclick="StudentApp.toggleDarkTheme()">Dark / Light Theme</button>
          </div>
        </div>
      </div>
    `;

    setTimeout(() => {
      const qrBox = document.getElementById("studentDigitalQrBox");
      if (qrBox) {
        qrBox.innerHTML = "";
        new QRCode(qrBox, { text: `STU:${s.id}|ROLL:${s.admNo}`, width: 84, height: 84 });
      }
    }, 50);
  }
});
