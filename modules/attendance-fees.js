/* =========================================================================
   MODULE PACK 2: ATTENDANCE (STUDENT QR/MANUAL + MONTHLY + TEACHER) & FEES
   ========================================================================= */
window.AttFeeMod = {
  attSubTab: "daily", // daily | monthly | teacher | leaves
  attBatch: "",
  attDate: EduSaaS.today(),
  attMonth: EduSaaS.today().slice(0, 7),
  attAutoEmailMode: (typeof localStorage !== "undefined" && localStorage.getItem("yn_att_auto_email")) || "all",
  _qrLastScan: {},
  qrScanner: null,

  feeSearch: "",
  feeBatch: "ALL",
  feeFilter: "ALL", // ALL | OVERDUE | DUE | PAID

  getNetFee(s) {
    return Math.max(0, Number(s?.totalFee || 0) - Number(s?.discount || 0));
  },

  setAttAutoEmailMode(mode) {
    this.attAutoEmailMode = mode || "all";
    try { localStorage.setItem("yn_att_auto_email", this.attAutoEmailMode); } catch (_) {}
    const labels = { all: "All Status (Present/Absent/Late)", absent_late: "Absent & Late Only", off: "Off" };
    EduSaaS.toast(`Attendance Auto-Email: ${labels[this.attAutoEmailMode] || this.attAutoEmailMode}`);
  },

  shouldEmailAttendance(status) {
    if (this.attAutoEmailMode === "off") return false;
    if (this.attAutoEmailMode === "absent_late") return status === "Absent" || status === "Late" || status === "Leave";
    return true;
  },

  getStudentOverallAttPct(stuId) {
    let total = 0, present = 0;
    Object.values(EduSaaS.data.attendance || {}).forEach(dayObj => {
      Object.values(dayObj || {}).forEach(bObj => {
        if (bObj && bObj[stuId]) {
          total++;
          if (bObj[stuId] === "Present" || bObj[stuId] === "Late") present++;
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

  setManualAtt(stuId, status) {
    if (!EduSaaS.canWrite()) return;
    const batches = Object.values(EduSaaS.data.batches || {});
    const batch = this.attBatch || (batches[0] ? batches[0].name : "Morning Batch");
    const prevStatus = (((EduSaaS.data.attendance || {})[this.attDate] || {})[batch] || {})[stuId];
    const stu = (EduSaaS.data.students || {})[stuId];
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/attendance/${this.attDate}/${batch}/${stuId}`).set(status)
      .then(() => {
        if (prevStatus !== status && stu) {
          this.sendAttendanceEmail(stu, batch, this.attDate, status, EduSaaS.session?.staffName || EduSaaS.session?.role || "Coaching Admin");
        }
      });
  },

  markAllPresent() {
    if (!EduSaaS.canWrite()) return;
    const batches = Object.values(EduSaaS.data.batches || {});
    const batch = this.attBatch || (batches[0] ? batches[0].name : "Morning Batch");
    const stus = Object.values(EduSaaS.data.students || {}).filter(s => s.batch === batch && s.status === "Active");
    const prevMap = ((EduSaaS.data.attendance || {})[this.attDate] || {})[batch] || {};
    const map = {};
    stus.forEach(s => { map[s.id] = "Present"; });
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/attendance/${this.attDate}/${batch}`).set(map)
      .then(() => {
        EduSaaS.log("ATTENDANCE_ALL_PRESENT", `${batch} (${this.attDate})`);
        const newlyMarked = stus.filter(s => prevMap[s.id] !== "Present");
        const toNotify = newlyMarked.filter(s => String(s.email || "").trim());
        const noEmailCnt = newlyMarked.length - toNotify.length;
        if (toNotify.length && this.shouldEmailAttendance("Present") && window.YouNexOtp && typeof window.YouNexOtp.sendBatchNotifications === "function") {
          const instName = EduSaaS.session?.coachingName || EduSaaS.tenantMeta?.name || "Coaching Institute";
          const markedBy = EduSaaS.session?.staffName || EduSaaS.session?.role || "Coaching Admin";
          const dmy = EduSaaS.formatDMY(this.attDate);
          const loginUrl = this.buildStudentAppUrl();
          EduSaaS.toast(`All Present marked! ${toNotify.length} students ko attendance email bheja ja raha hai...`);
          window.YouNexOtp.sendBatchNotifications(toNotify.map(s => ({
            email: s.email,
            template: "attendance_marked",
            instituteName: instName,
            data: {
              studentName: s.name,
              rollNo: s.admNo || "",
              batch,
              date: dmy,
              status: "Present",
              markedBy,
              overallPct: String(this.getStudentOverallAttPct(s.id)),
              loginUrl
            }
          }))).then(r => {
            const parts = [`Attendance Emails Sent: ${r.sentCount}/${r.total}`];
            if (r.failedCount) parts.push(`Failed: ${r.failedCount}${r.error ? ` (${r.error})` : ""}`);
            if (noEmailCnt) parts.push(`${noEmailCnt} students ka Email ID save nahi hai`);
            EduSaaS.toast(parts.join(" · "));
          }).catch(err => {
            EduSaaS.toast(`Attendance marked, par batch email fail: ${(err && err.message) || "Network error"}`);
          });
        } else if (noEmailCnt > 0 && this.shouldEmailAttendance("Present")) {
          EduSaaS.toast(`All Present marked! (${noEmailCnt} students ka Email ID save nahi hai, isliye email skip hua)`);
        } else {
          EduSaaS.toast("All students marked Present!");
        }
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
    const allAtt = EduSaaS.data.attendance || {};
    const stus = Object.values(EduSaaS.data.students || {})
      .filter(s => s.batch === batch && s.status === "Active")
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));

    const dates = Object.keys(allAtt).filter(dt => dt.startsWith(monthPrefix) && allAtt[dt] && allAtt[dt][batch]);
    return stus.map(s => {
      let present = 0, absent = 0, late = 0;
      dates.forEach(dt => {
        const st = allAtt[dt][batch][s.id];
        if (st === "Present") present++;
        else if (st === "Absent") absent++;
        else if (st === "Late") late++;
      });
      const total = present + absent + late;
      const pct = total ? Math.round(((present + late) / total) * 100) : 0;
      return { stu: s, present, absent, late, total, pct };
    });
  },

  exportMonthlyAttCSV() {
    const batches = Object.values(EduSaaS.data.batches || {});
    const batch = this.attBatch || (batches[0] ? batches[0].name : "Morning Batch");
    const rows = this.getMonthlyStats(batch, this.attMonth).map(r => [
      r.stu.admNo, r.stu.name, batch, this.attMonth, r.present, r.late, r.absent, r.total, r.pct + "%"
    ]);
    EduSaaS.downloadCSV(`attendance_${batch}_${this.attMonth}.csv`, ["Roll No","Student","Batch","Month","Present","Late","Absent","Total Days","Attendance %"], rows);
  },

  sendAbsentWhatsApp() {
    const batches = Object.values(EduSaaS.data.batches || {});
    const batch = this.attBatch || (batches[0] ? batches[0].name : "Morning Batch");
    const rec = ((EduSaaS.data.attendance || {})[this.attDate] || {})[batch] || {};
    const abs = Object.values(EduSaaS.data.students || {}).filter(s => s.batch === batch && rec[s.id] === "Absent");
    if (!abs.length) return EduSaaS.toast("Koi bhi student Absent nahi hai!");
    const names = abs.map(s => `${s.name} (Roll ${s.admNo})`).join(", ");
    EduSaaS.openExternalUrl(`https://wa.me/?text=${encodeURIComponent(`*${EduSaaS.tenantMeta.name} — Absent Alert (${EduSaaS.formatDMY(this.attDate)})*\nBatch: ${batch}\nAbsent Students: ${names}`)}`);
  },

  /* ---------------- FEES & A4 LOGO RECEIPTS ---------------- */
  openCollectFeeModal(stuId = "") {
    if (!EduSaaS.canWrite()) return;
    const stus = Object.values(EduSaaS.data.students || {})
      .filter(s => s.status === "Active" || s.id === stuId)
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
    if (!stus.length) return EduSaaS.toast("Pehle active student add karein");
    const selectedStu = stus.find(s => s.id === stuId) || stus[0];
    const defaultDue = Math.max(0, this.getNetFee(selectedStu) - Number(selectedStu.paidFee || 0));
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
        <div class="form-group full"><label>Note / Installment Label</label><input class="input" id="fmNote" value="Fee Installment" /></div>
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
    }).then(() => {
      const updates = { paidFee: newPaid, nextFeeDueDate: nextDue };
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
    const saved = ((app.data.attendance || {})[AttFeeMod.attDate] || {})[batch] || {};
    const stus = Object.values(app.data.students || {})
      .filter(s => s.batch === batch && s.status === "Active")
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
    const qrUnlocked = app.hasFeature("qr_attendance");
    const teachers = Object.values(app.data.teachers || {}).filter(t => t.status !== "Inactive");
    const allLeaves = Object.values(app.data.teacherLeaves || {}).reverse();
    const pendingLeaves = allLeaves.filter(l => (l.status || "Pending") === "Pending").length;

    el.innerHTML = `<div class="card">
      <div class="card-header">
        <div class="card-title">Attendance & Teacher Leave Manager</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn ${AttFeeMod.attSubTab === 'daily' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="AttFeeMod.attSubTab='daily';EduSaaS.renderAll()">1. Daily Student</button>
          <button class="btn ${AttFeeMod.attSubTab === 'monthly' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="AttFeeMod.attSubTab='monthly';EduSaaS.renderAll()">2. Monthly Report</button>
          <button class="btn ${AttFeeMod.attSubTab === 'teacher' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="AttFeeMod.attSubTab='teacher';EduSaaS.renderAll()">3. Teacher Attendance</button>
          <button class="btn ${AttFeeMod.attSubTab === 'leaves' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="AttFeeMod.attSubTab='leaves';EduSaaS.renderAll()">4. Leave Requests ${pendingLeaves ? `(${pendingLeaves})` : ''}</button>
        </div>
      </div>

      ${AttFeeMod.attSubTab === "daily" ? `
        <div class="toolbar">
          <select onchange="AttFeeMod.attBatch=this.value;EduSaaS.renderAll()">
            ${batches.map(b => `<option value="${app.esc(b.name)}" ${b.name === batch ? 'selected' : ''}>${app.esc(b.name)}</option>`).join("") || '<option value="Morning Batch">Morning Batch</option>'}
          </select>
          <input type="date" class="input" value="${AttFeeMod.attDate}" onchange="AttFeeMod.attDate=this.value;EduSaaS.renderAll()" />
          <button class="btn ${qrUnlocked ? 'btn-primary' : 'btn-warning'} btn-sm" onclick="AttFeeMod.startQrGateScanner()">
            <span class="material-icons-round">qr_code_scanner</span> ${qrUnlocked ? 'Scan QR ID' : 'QR Scan (Growth)'}
          </button>
          <button class="btn btn-success btn-sm" onclick="AttFeeMod.markAllPresent()">All Present</button>
          <button class="btn btn-outline btn-sm" onclick="AttFeeMod.sendAbsentWhatsApp()">WhatsApp Absent List</button>
          <select title="Attendance Auto-Email Alert Mode" onchange="AttFeeMod.setAttAutoEmailMode(this.value)" style="min-width:170px;">
            <option value="all" ${AttFeeMod.attAutoEmailMode === 'all' ? 'selected' : ''}>Auto-Email: All Status</option>
            <option value="absent_late" ${AttFeeMod.attAutoEmailMode === 'absent_late' ? 'selected' : ''}>Auto-Email: Absent &amp; Late</option>
            <option value="off" ${AttFeeMod.attAutoEmailMode === 'off' ? 'selected' : ''}>Auto-Email: Off</option>
          </select>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Roll No</th><th>Student</th><th>Status</th><th>Mark Today & Parent Alert</th></tr></thead>
          <tbody>${stus.map(s => {
            const st = saved[s.id] || "Not Marked";
            const pMob = (s.parentMobile || s.mobile || "").replace(/\D/g, "").slice(-10);
            const absMsg = encodeURIComponent(`Namaste, *${app.tenantMeta.name}* se suchna: Aapka ward *${s.name}* (Roll ${s.admNo}, Batch: ${batch}) aaj (${app.formatDMY(AttFeeMod.attDate)}) class me ABSENT raha. Kripya dhyan dein.`);
            return `<tr>
              <td><b>${app.esc(s.admNo)}</b></td>
              <td>
                <b>${app.esc(s.name)}</b>
                ${String(s.email || "").trim()
                  ? `<div style="font-size:11px;color:var(--muted);">${app.esc(s.email)}</div>`
                  : `<div style="font-size:11px;color:#b45309;font-weight:600;">No Email ID (Edit Student me email dalein)</div>`}
              </td>
              <td><span class="badge ${st === 'Present' ? 'b-paid' : st === 'Absent' ? 'b-due' : 'b-info'}">${st}</span></td>
              <td style="white-space:nowrap;">
                <button class="btn btn-success btn-sm" onclick="AttFeeMod.setManualAtt('${s.id}','Present')">Present</button>
                <button class="btn btn-danger btn-sm" onclick="AttFeeMod.setManualAtt('${s.id}','Absent')">Absent</button>
                <button class="btn btn-warning btn-sm" onclick="AttFeeMod.setManualAtt('${s.id}','Late')">Late</button>
                ${st === 'Absent' && pMob ? `<a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="https://wa.me/91${app.esc(pMob)}?text=${absMsg}">Parent Alert</a>` : ''}
              </td>
            </tr>`;
          }).join("") || `<tr><td colspan="4" style="text-align:center;color:var(--muted);">No active students in this batch</td></tr>`}</tbody>
        </table></div>
      ` : AttFeeMod.attSubTab === "monthly" ? `
        <div class="toolbar">
          <select onchange="AttFeeMod.attBatch=this.value;EduSaaS.renderAll()">
            ${batches.map(b => `<option value="${app.esc(b.name)}" ${b.name === batch ? 'selected' : ''}>${app.esc(b.name)}</option>`).join("") || '<option value="Morning Batch">Morning Batch</option>'}
          </select>
          <input type="month" class="input" value="${AttFeeMod.attMonth}" onchange="AttFeeMod.attMonth=this.value;EduSaaS.renderAll()" />
          <button class="btn btn-primary btn-sm" onclick="AttFeeMod.exportMonthlyAttCSV()">Export Monthly CSV</button>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Roll</th><th>Student</th><th>Present</th><th>Late</th><th>Absent</th><th>Total Days</th><th>Attendance %</th></tr></thead>
          <tbody>${AttFeeMod.getMonthlyStats(batch, AttFeeMod.attMonth).map(r => `<tr>
            <td><b>${app.esc(r.stu.admNo)}</b></td><td>${app.esc(r.stu.name)}</td>
            <td style="color:var(--success);font-weight:700;">${r.present}</td>
            <td>${r.late}</td>
            <td style="color:var(--danger);font-weight:700;">${r.absent}</td>
            <td>${r.total}</td>
            <td><span class="badge ${r.pct >= 75 ? 'b-paid' : 'b-due'}">${r.pct}%</span></td>
          </tr>`).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);">No students in this batch</td></tr>`}</tbody>
        </table></div>
      ` : AttFeeMod.attSubTab === "teacher" ? `
        <div class="toolbar">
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
                <button class="btn btn-success btn-sm" onclick="AttFeeMod.setTeacherAtt('${t.id}','Present')">Present</button>
                <button class="btn btn-warning btn-sm" onclick="AttFeeMod.setTeacherAtt('${t.id}','Leave')">Leave</button>
                <button class="btn btn-danger btn-sm" onclick="AttFeeMod.setTeacherAtt('${t.id}','Absent')">Absent</button>
              </td>
            </tr>`;
          }).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">No active teachers</td></tr>`}</tbody>
        </table></div>
      ` : `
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
                  <button class="btn btn-success btn-sm" onclick="AttFeeMod.decideTeacherLeave('${lv.id}','Approved')">Approve</button>
                  <button class="btn btn-danger btn-sm" onclick="AttFeeMod.decideTeacherLeave('${lv.id}','Rejected')">Reject</button>
                ` : `<span style="font-size:11.5px;color:var(--muted);">By ${app.esc(lv.decidedBy || 'Admin')}</span>`}
              </td>
            </tr>`;
          }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">Abhi koi teacher leave request nahi hai.</td></tr>`}</tbody>
        </table></div>
      `}
    </div>`;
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

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title">Student Fee Ledger, Installment Due Dates & WhatsApp Recovery</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            ${overdueCount > 0 ? `<button class="btn btn-danger btn-sm" onclick="AttFeeMod.feeFilter='OVERDUE';EduSaaS.renderAll()">Overdue Today: ${overdueCount}</button>` : ''}
            <button class="btn btn-outline btn-sm" onclick="AttFeeMod.exportFeeCSV()">Export Fee CSV</button>
            <button class="btn btn-primary btn-sm" onclick="AttFeeMod.openCollectFeeModal()">+ Collect Fee</button>
          </div>
        </div>
        <div class="toolbar">
          <input class="input" placeholder="Search roll, name, mobile..." value="${app.esc(AttFeeMod.feeSearch)}" oninput="AttFeeMod.feeSearch=this.value.toLowerCase();EduSaaS.renderAll()" style="flex:1;min-width:170px;" />
          <select onchange="AttFeeMod.feeBatch=this.value;EduSaaS.renderAll()">
            <option value="ALL">All Batches</option>
            ${batches.map(b => `<option value="${app.esc(b.name)}" ${AttFeeMod.feeBatch === b.name ? 'selected' : ''}>${app.esc(b.name)}</option>`).join("")}
          </select>
          <select onchange="AttFeeMod.feeFilter=this.value;EduSaaS.renderAll()">
            <option value="ALL" ${AttFeeMod.feeFilter === 'ALL' ? 'selected' : ''}>All Status</option>
            <option value="OVERDUE" ${AttFeeMod.feeFilter === 'OVERDUE' ? 'selected' : ''}>Overdue Installments (${overdueCount})</option>
            <option value="DUE" ${AttFeeMod.feeFilter === 'DUE' ? 'selected' : ''}>All Due Pending</option>
            <option value="PAID" ${AttFeeMod.feeFilter === 'PAID' ? 'selected' : ''}>Fully Paid</option>
          </select>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Roll</th><th>Student</th><th>Net Fee</th><th>Paid</th><th>Due & Due Date</th><th>Actions</th></tr></thead>
          <tbody>${stus.map(s => {
            const net = AttFeeMod.getNetFee(s);
            const due = Math.max(0, net - Number(s.paidFee || 0));
            const isOverdue = due > 0 && s.nextFeeDueDate && s.nextFeeDueDate <= todayIso;
            return `<tr>
              <td><b>${app.esc(s.admNo)}</b></td>
              <td><b>${app.esc(s.name)}</b><div style="font-size:11px;color:var(--muted);">${app.esc(s.batch)}</div></td>
              <td>₹${net}${Number(s.discount || 0) > 0 ? `<div style="font-size:10px;color:var(--muted);">Disc: ₹${s.discount}</div>` : ''}</td>
              <td style="color:var(--success);font-weight:700;">₹${s.paidFee || 0}</td>
              <td>
                <span style="color:${due > 0 ? 'var(--danger)' : 'var(--muted)'};font-weight:700;">₹${due}</span>
                ${due > 0 && s.nextFeeDueDate ? `<div style="font-size:10.5px;margin-top:2px;"><span class="badge ${isOverdue ? 'b-due' : 'b-info'}">${isOverdue ? 'Overdue: ' : 'Due: '}${app.formatDMY(s.nextFeeDueDate)}</span></div>` : ''}
              </td>
              <td style="white-space:nowrap;">
                <button class="btn btn-primary btn-sm" onclick="AttFeeMod.openCollectFeeModal('${s.id}')">+ Fee</button>
                ${due > 0 ? `<button class="btn btn-success btn-sm" onclick="AttFeeMod.sendWhatsAppDue('${s.id}')">WhatsApp Due</button>` : ""}
                ${due > 0 && s.email ? `<button class="btn btn-outline btn-sm" onclick="AttFeeMod.sendEmailDue('${s.id}')">Email Due</button>` : ""}
              </td>
            </tr>`;
          }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No matching students</td></tr>`}</tbody>
        </table></div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Fee Receipts (With Institute Logo)</div></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Receipt #</th><th>Date</th><th>Student</th><th>Mode</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>${pays.map(p => `<tr>
            <td><b>${app.esc(p.id)}</b></td><td>${app.formatDMY(p.date)}</td><td>${app.esc(p.studentName)} (Roll ${app.esc(p.admNo)})</td><td>${app.esc(p.mode)}</td><td><b>₹${p.amount}</b></td>
            <td><span class="badge ${p.status === 'Cancelled' ? 'b-due' : 'b-paid'}">${app.esc(p.status || 'Paid')}</span></td>
            <td style="white-space:nowrap;">
              <button class="btn btn-outline btn-sm" onclick="AttFeeMod.printReceipt('${p.id}')">A4 Receipt</button>
              ${p.status !== 'Cancelled' ? `<button class="btn btn-danger btn-sm" onclick="AttFeeMod.voidReceipt('${p.id}')">Cancel</button>` : ''}
            </td>
          </tr>`).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);">No receipts yet</td></tr>`}</tbody>
        </table></div>
      </div>`;
  }
});
