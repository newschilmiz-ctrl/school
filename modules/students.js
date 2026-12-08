window.StudentsMod = {
  search: "",
  statusFilter: "Active",
  batchFilter: "ALL",

  getCourseFee(courseName) {
    const c = Object.values(EduSaaS.data.courses || {}).find(x => x.name === courseName);
    return c ? Number(c.fee || 0) : 3000;
  },

  applyAdmissionCoupon() {
    const cpSel = document.getElementById("smCoupon");
    const feeEl = document.getElementById("smFee");
    const discEl = document.getElementById("smDiscount");
    const infoEl = document.getElementById("smCouponInfo");
    const courseEl = document.getElementById("smCourse");
    if (!cpSel || !feeEl || !discEl || !infoEl) return;

    const code = cpSel.value || "";
    const baseFee = Math.max(0, Number(feeEl.value || 0));
    const courseName = courseEl ? courseEl.value : "";

    if (!code) {
      infoEl.style.display = "none";
      return;
    }
    const cp = (EduSaaS.data.coupons || {})[code];
    if (!cp || !window.CouponsMod) {
      infoEl.style.display = "none";
      return;
    }
    const res = CouponsMod.computeDiscount(cp, baseFee, courseName);
    infoEl.style.display = "block";
    if (!res.valid) {
      discEl.value = 0;
      infoEl.style.background = "#fffbeb";
      infoEl.style.borderColor = "#fde68a";
      infoEl.style.color = "#92400e";
      infoEl.textContent = `${code}: ${res.reason}`;
      return;
    }
    discEl.value = res.discount;
    infoEl.style.background = "#f0fdf4";
    infoEl.style.borderColor = "#bbf7d0";
    infoEl.style.color = "#166534";
    infoEl.innerHTML = `Coupon <b>${EduSaaS.esc(code)}</b> applied: Course Fee ₹${baseFee.toLocaleString("en-IN")} − Discount ₹${res.discount.toLocaleString("en-IN")} = <b>Net Payable ₹${res.finalFee.toLocaleString("en-IN")}</b>`;
  },

  openAddModal(editId = "", prefill = null) {
    if (!EduSaaS.canWrite()) return;
    const s = editId ? (EduSaaS.data.students || {})[editId] : null;
    if (!s) {
      const activeCnt = Object.values(EduSaaS.data.students || {}).filter(x => x.status === "Active").length;
      const limit = EduSaaS.getStudentLimit();
      if (activeCnt >= limit) return EduSaaS.toast(`Student Limit Reached (${activeCnt}/${limit})`);
    }

    const courses = Object.values(EduSaaS.data.courses || {});
    const batches = Object.values(EduSaaS.data.batches || {});
    const branches = Object.values(EduSaaS.data.branches || {});
    const autoRoll = s ? s.admNo : EduSaaS.generateRollNo();
    const defaultCourse = s ? s.course : (prefill?.course || (courses[0] ? courses[0].name : "General"));
    const defaultFee = s ? Number(s.totalFee || 0) : this.getCourseFee(defaultCourse);

    EduSaaS.modal(s ? `Edit Student — ${s.name}` : "New Student Admission (Serial Roll No)", `
      <input type="hidden" id="smId" value="${EduSaaS.esc(editId)}" />
      <input type="hidden" id="smExistingPhoto" value="${EduSaaS.esc(s ? (s.photoUrl || '') : '')}" />
      <input type="hidden" id="smPrefillEnqId" value="${EduSaaS.esc(prefill?.enqId || '')}" />
      <div class="form-grid">
        <div class="form-group"><label>Auto Roll Number (Serial) *</label><input class="input" id="smRoll" value="${EduSaaS.esc(autoRoll)}" placeholder="1, 2, 3..." /></div>
        <div class="form-group"><label>Student Name *</label><input class="input" id="smName" value="${EduSaaS.esc(s ? s.name : (prefill?.name || ''))}" placeholder="Rahul Kumar" /></div>
        <div class="form-group"><label>Student Mobile *</label><input class="input" id="smMobile" value="${EduSaaS.esc(s ? s.mobile : (prefill?.mobile || ''))}" placeholder="98XXXXXXXX" /></div>
        <div class="form-group"><label>Parent / Guardian Mobile</label><input class="input" id="smParentMob" value="${EduSaaS.esc(s ? (s.parentMobile || '') : '')}" placeholder="For WhatsApp Alerts" /></div>
        <div class="form-group"><label>Father Name</label><input class="input" id="smFather" value="${EduSaaS.esc(s ? (s.father || '') : '')}" /></div>
        <div class="form-group"><label>Gender</label>
          <select id="smGender">
            <option value="Male" ${!s || (s.gender || 'Male') === 'Male' ? 'selected' : ''}>Male</option>
            <option value="Female" ${s && s.gender === 'Female' ? 'selected' : ''}>Female</option>
          </select>
        </div>
        <div class="form-group">
          <label>Course</label>
          <select id="smCourse" onchange="if(!document.getElementById('smId').value){document.getElementById('smFee').value=StudentsMod.getCourseFee(this.value)}StudentsMod.applyAdmissionCoupon();">
            ${courses.length ? courses.map(c => `<option value="${EduSaaS.esc(c.name)}" ${defaultCourse === c.name ? 'selected' : ''}>${EduSaaS.esc(c.name)} (₹${c.fee || 0})</option>`).join("") : `<option value="General">General</option>`}
          </select>
        </div>
        <div class="form-group">
          <label>Batch</label>
          <select id="smBatch">
            ${batches.length ? batches.map(b => `<option value="${EduSaaS.esc(b.name)}" ${s && s.batch === b.name ? 'selected' : ''}>${EduSaaS.esc(b.name)}</option>`).join("") : `<option value="Morning Batch">Morning Batch</option>`}
          </select>
        </div>
        <div class="form-group"><label>Total Fees (₹)</label><input type="number" class="input" id="smFee" value="${defaultFee}" oninput="StudentsMod.applyAdmissionCoupon()" /></div>
        <div class="form-group"><label>Apply Offer Coupon (Auto Discount)</label>
          <select id="smCoupon" onchange="StudentsMod.applyAdmissionCoupon()">
            <option value="">No Coupon / Manual Concession</option>
            ${(window.CouponsMod ? CouponsMod.getActiveCoupons() : []).map(cp => {
              const selectedCode = s ? (s.couponCode || "") : (prefill?.couponCode || "");
              const lbl = cp.type === "percent" ? `${cp.value}% OFF` : `₹${cp.value} OFF`;
              return `<option value="${EduSaaS.esc(cp.code)}" ${selectedCode === cp.code ? "selected" : ""}>${EduSaaS.esc(cp.code)} — ${EduSaaS.esc(lbl)} (${EduSaaS.esc(cp.applicableCourse === "ALL" ? "All Courses" : cp.applicableCourse)})</option>`;
            }).join("")}
          </select>
        </div>
        <div class="form-group"><label>Discount / Concession (₹)</label><input type="number" class="input" id="smDiscount" value="${s ? Number(s.discount || 0) : 0}" /></div>
        <div class="form-group"><label>Next Fee Due Date (Installment)</label><input type="date" class="input" id="smDueDate" value="${EduSaaS.esc(s ? (s.nextFeeDueDate || '') : '')}" /></div>
        <div class="form-group full" id="smCouponInfo" style="display:none;padding:9px 12px;border:1px solid #bbf7d0;border-radius:8px;font-size:12.5px;"></div>
        <div class="form-group"><label>Date of Birth (Birthday Wish)</label><input type="date" class="input" id="smDob" value="${EduSaaS.esc(s ? (s.dob || '') : '')}" /></div>
        <div class="form-group"><label>Student App Access</label>
          <select id="smAppAccess">
            <option value="Enabled" ${!s || (s.appAccess || 'Enabled') === 'Enabled' ? 'selected' : ''}>Enabled</option>
            <option value="Disabled" ${s && s.appAccess === 'Disabled' ? 'selected' : ''}>Disabled (Locked)</option>
          </select>
        </div>
        <div class="form-group"><label>App Security PIN (Blank = Mobile Last 4)</label><input class="input" id="smPin" value="${EduSaaS.esc(s ? (s.loginPin || '') : '')}" placeholder="e.g., 4321 (optional)" maxlength="10" /></div>
        ${branches.length ? `<div class="form-group"><label>Branch</label><select id="smBranch"><option value="Main Branch">Main Branch</option>${branches.map(br => `<option value="${EduSaaS.esc(br.name)}" ${s && s.branch === br.name ? 'selected' : ''}>${EduSaaS.esc(br.name)}</option>`).join("")}</select></div>` : `<input type="hidden" id="smBranch" value="${EduSaaS.esc(s ? (s.branch || 'Main Branch') : 'Main Branch')}" />`}
        <div class="form-group full"><label>Passport Photo (~35KB) ${s && s.photoUrl ? '(Leave blank to keep existing)' : ''}</label><input type="file" id="smPhoto" accept="image/*" class="input" /></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="StudentsMod.save()">${s ? 'Update Student' : 'Save Admission'}</button>
      </div>
    `, "620px");
    if ((s && s.couponCode) || prefill?.couponCode) {
      setTimeout(() => this.applyAdmissionCoupon(), 40);
    }
  },

  async save() {
    if (!EduSaaS.canWrite()) return;
    const editId = document.getElementById("smId").value.trim();
    const existingStu = editId ? (EduSaaS.data.students || {})[editId] : null;
    const name = document.getElementById("smName").value.trim();
    const mobile = document.getElementById("smMobile").value.trim();
    if (!name || !mobile) return EduSaaS.toast("Name aur Mobile zaroori hain");

    const admNo = document.getElementById("smRoll").value.trim() || EduSaaS.generateRollNo();
    const duplicate = Object.values(EduSaaS.data.students || {}).find(
      s => s.id !== editId && String(s.admNo ?? "").trim() === admNo
    );
    if (duplicate) {
      return EduSaaS.toast(`Roll No "${admNo}" pehle se ${duplicate.name} ko assigned hai`);
    }

    let photoUrl = document.getElementById("smExistingPhoto").value || "";
    const fileInp = document.getElementById("smPhoto");
    if (fileInp.files && fileInp.files[0]) {
      EduSaaS.toast("Compressing & uploading photo...");
      photoUrl = await EduSaaS.uploadImage(fileInp.files[0], true);
    }

    const id = editId || "STU_" + Date.now();
    const appliedCouponCode = (document.getElementById("smCoupon")?.value || "").trim();
    const prevCouponCode = existingStu ? (existingStu.couponCode || "") : "";
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students/${id}`).set({
      ...(existingStu || {}),
      id, admNo, name, mobile,
      parentMobile: document.getElementById("smParentMob").value.trim(),
      father: document.getElementById("smFather").value.trim(),
      gender: document.getElementById("smGender").value,
      course: document.getElementById("smCourse").value,
      batch: document.getElementById("smBatch").value,
      branch: document.getElementById("smBranch")?.value || "Main Branch",
      admDate: existingStu?.admDate || EduSaaS.today(),
      totalFee: Number(document.getElementById("smFee").value || 0),
      discount: Number(document.getElementById("smDiscount").value || 0),
      couponCode: appliedCouponCode,
      nextFeeDueDate: document.getElementById("smDueDate")?.value || "",
      dob: document.getElementById("smDob")?.value || "",
      paidFee: existingStu ? Number(existingStu.paidFee || 0) : 0,
      status: existingStu?.status || "Active",
      appAccess: document.getElementById("smAppAccess").value,
      loginPin: (document.getElementById("smPin")?.value || "").trim(),
      photoUrl
    });

    if (appliedCouponCode && appliedCouponCode !== prevCouponCode && window.CouponsMod) {
      CouponsMod.incrementUsage(appliedCouponCode);
    }

    const prefillEnqId = document.getElementById("smPrefillEnqId")?.value;
    if (prefillEnqId) {
      await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/enquiries/${prefillEnqId}/status`).set("Converted");
    }

    EduSaaS.syncCountsToSuperAdmin();
    EduSaaS.log(editId ? "STUDENT_UPDATED" : "STUDENT_ADMITTED", `${name} (Roll No: ${admNo})`);
    EduSaaS.closeModal();
    EduSaaS.toast(editId ? `Updated ${name} (Roll No: ${admNo})` : `Admitted with Roll No: ${admNo}`);
  },

  toggleStatus(id, nextStatus) {
    if (!EduSaaS.canWrite()) return;
    if (nextStatus === "Active") {
      const activeCnt = Object.values(EduSaaS.data.students || {}).filter(s => s.status === "Active").length;
      const limit = EduSaaS.getStudentLimit();
      if (activeCnt >= limit) return EduSaaS.toast(`Student Limit Reached (${activeCnt}/${limit})`);
    }
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students/${id}/status`).set(nextStatus).then(() => {
      EduSaaS.syncCountsToSuperAdmin();
      EduSaaS.log("STUDENT_STATUS", `${id} -> ${nextStatus}`);
      EduSaaS.toast(nextStatus === "Active" ? "Student restored!" : "Student archived");
    });
  },

  toggleAppAccess(id, nextState) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students/${id}/appAccess`).set(nextState).then(() => {
      EduSaaS.log("APP_ACCESS_TOGGLED", `${id} -> ${nextState}`);
      EduSaaS.toast(`Student App Access: ${nextState}`);
    });
  },

  openDefaulterLockModal() {
    if (!EduSaaS.canWrite()) return;
    if (!EduSaaS.hasFeature("fee_defaulter_lock")) {
      return EduSaaS.toast("Fee-Defaulter Auto-Lock Pro Plan me available hai!");
    }
    EduSaaS.modal("Fee-Defaulter Student App Auto-Lock", `
      <p style="font-size:13px;color:var(--muted);margin-bottom:12px;">
        Jinke fee dues threshold se zyada hain unka Student App Access automatically lock ho jayega, aur jinke dues clear hain unka unlock ho jayega.
      </p>
      <div class="form-group">
        <label>Lock Student App if Due Fee ≥ (₹)</label>
        <input type="number" class="input" id="defLockAmt" value="500" />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-danger" onclick="StudentsMod.runDefaulterAutoLock()">Apply Auto-Lock</button>
      </div>
    `, "440px");
  },

  async runDefaulterAutoLock() {
    const threshold = Math.max(1, Number(document.getElementById("defLockAmt").value || 500));
    const stus = Object.values(EduSaaS.data.students || {}).filter(s => s.status === "Active");
    const updates = {};
    let locked = 0, unlocked = 0;
    stus.forEach(s => {
      const netFee = Math.max(0, Number(s.totalFee || 0) - Number(s.discount || 0));
      const due = Math.max(0, netFee - Number(s.paidFee || 0));
      if (due >= threshold) {
        updates[`${s.id}/appAccess`] = "Disabled";
        locked++;
      } else {
        updates[`${s.id}/appAccess`] = "Enabled";
        unlocked++;
      }
    });
    if (Object.keys(updates).length) {
      await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students`).update(updates);
      EduSaaS.log("FEE_DEFAULTER_LOCK", `Locked ${locked}, Unlocked ${unlocked} (Threshold ₹${threshold})`);
      EduSaaS.toast(`Auto-Lock Applied: ${locked} Locked, ${unlocked} Active`);
    }
    EduSaaS.closeModal();
  },

  openPromoteModal() {
    if (!EduSaaS.canWrite()) return;
    const batches = Object.values(EduSaaS.data.batches || {});
    if (batches.length < 2) return EduSaaS.toast("Batch promote karne ke liye kam se kam 2 batches banayein");
    EduSaaS.modal("Promote Batch Students", `
      <div class="form-grid">
        <div class="form-group"><label>From Batch</label><select id="pmFrom">${batches.map(b => `<option value="${EduSaaS.esc(b.name)}">${EduSaaS.esc(b.name)}</option>`).join("")}</select></div>
        <div class="form-group"><label>To New Batch</label><select id="pmTo">${batches.map(b => `<option value="${EduSaaS.esc(b.name)}">${EduSaaS.esc(b.name)}</option>`).join("")}</select></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="StudentsMod.promoteBatch()">Promote All Active</button>
      </div>
    `, "460px");
  },

  async promoteBatch() {
    const fromB = document.getElementById("pmFrom").value;
    const toB = document.getElementById("pmTo").value;
    if (fromB === toB) return EduSaaS.toast("Alag target batch select karein");
    const targetBatch = Object.values(EduSaaS.data.batches || {}).find(b => b.name === toB);
    const list = Object.values(EduSaaS.data.students || {}).filter(s => s.status === "Active" && s.batch === fromB);
    if (!list.length) return EduSaaS.toast("Source batch me koi active student nahi hai");
    const updates = {};
    list.forEach(s => {
      updates[`${s.id}/batch`] = toB;
      if (targetBatch?.course) updates[`${s.id}/course`] = targetBatch.course;
    });
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students`).update(updates);
    EduSaaS.log("BATCH_PROMOTED", `${list.length} students: ${fromB} -> ${toB}`);
    EduSaaS.closeModal();
    EduSaaS.toast(`${list.length} students promoted to ${toB}!`);
  },

  openRenumberModal() {
    if (!EduSaaS.canWrite()) return;
    const students = Object.values(EduSaaS.data.students || {});
    if (!students.length) return EduSaaS.toast("Koi student nahi hai");

    EduSaaS.modal("Serial Roll No Reset (1, 2, 3...)", `
      <p style="font-size:13px;color:var(--muted);margin-bottom:14px;">
        Sabhi <b>${students.length}</b> students ke Roll Number admission order ke hisaab se serial me <b>1, 2, 3...</b> set ho jayenge.
      </p>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="StudentsMod.renumberSerial()">Confirm Serial (1 se)</button>
      </div>
    `, "420px");
  },

  async renumberSerial() {
    const students = Object.values(EduSaaS.data.students || {}).sort((a, b) => {
      const aDate = String(a.admDate || "");
      const bDate = String(b.admDate || "");
      if (aDate !== bDate) return aDate.localeCompare(bDate);
      return String(a.id || "").localeCompare(String(b.id || ""), undefined, { numeric: true });
    });

    const updates = {};
    students.forEach((s, idx) => {
      if (s && s.id) updates[`${s.id}/admNo`] = String(idx + 1);
    });

    if (Object.keys(updates).length) {
      await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students`).update(updates);
      EduSaaS.log("ROLL_SERIAL_RESET", `Assigned serial roll numbers 1 to ${students.length}`);
      EduSaaS.toast(`Serial Roll Numbers 1 se ${students.length} tak set ho gaye`);
    }
    EduSaaS.closeModal();
  },

  exportCSV() {
    const list = Object.values(EduSaaS.data.students || {})
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
    const rows = list.map(s => {
      const net = Math.max(0, Number(s.totalFee || 0) - Number(s.discount || 0));
      const due = Math.max(0, net - Number(s.paidFee || 0));
      return [s.admNo, s.name, s.gender || "Male", s.dob || "", s.father || "", s.mobile, s.parentMobile || "", s.course, s.batch, s.admDate, s.totalFee || 0, s.discount || 0, s.paidFee || 0, due, s.nextFeeDueDate || "", s.status, s.appAccess || "Enabled"];
    });
    EduSaaS.downloadCSV(`students_${EduSaaS.today()}.csv`, ["Roll No","Name","Gender","DOB","Father","Mobile","Parent Mobile","Course","Batch","Adm Date","Total Fee","Discount","Paid","Due","Next Due Date","Status","App Access"], rows);
  },

  downloadSampleImportCSV() {
    const courses = Object.values(EduSaaS.data.courses || {});
    const batches = Object.values(EduSaaS.data.batches || {});
    const defCourse = courses[0]?.name || "Class 12th Science";
    const defBatch = batches[0]?.name || "Morning Batch";
    EduSaaS.downloadCSV("students_import_template.csv",
      ["Name", "Mobile", "Parent Mobile", "Father", "Gender", "DOB", "Course", "Batch", "Total Fee", "Discount", "Next Due Date"],
      [
        ["Rahul Kumar", "9876543210", "9876543211", "Suresh Kumar", "Male", "2008-05-14", defCourse, defBatch, "6000", "0", EduSaaS.today()],
        ["Priya Sharma", "9876543220", "9876543221", "Manoj Sharma", "Female", "2008-09-22", defCourse, defBatch, "6000", "500", EduSaaS.today()]
      ]
    );
  },

  parseCSVLine(line) {
    const out = [];
    let cur = "", inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
        else inQuotes = !inQuotes;
      } else if (ch === "," && !inQuotes) {
        out.push(cur.trim()); cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  },

  openBulkImportModal() {
    if (!EduSaaS.canWrite()) return;
    const activeCnt = Object.values(EduSaaS.data.students || {}).filter(s => s.status === "Active").length;
    const limit = EduSaaS.getStudentLimit();
    const remaining = Math.max(0, limit - activeCnt);
    EduSaaS.modal("Bulk Import Students (Excel / CSV)", `
      <p style="font-size:12.5px;color:var(--muted);margin-bottom:12px;">
        Ek saath 50–500 students upload karein. Serial Roll Numbers (<b>1, 2, 3...</b>) automatically assign ho jayenge.<br/>
        Plan remaining capacity: <b>${remaining} students</b> (${activeCnt}/${limit} used).
      </p>
      <div style="margin-bottom:12px;">
        <button class="btn btn-outline btn-sm" onclick="StudentsMod.downloadSampleImportCSV()">⬇ Download Sample CSV Template</button>
      </div>
      <div class="form-group">
        <label>Select CSV File (.csv)</label>
        <input type="file" id="bulkCsvFile" accept=".csv,text/csv" class="input" />
      </div>
      <div id="bulkImportStatus" style="font-size:12px;color:var(--primary);font-weight:600;margin-top:6px;"></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="StudentsMod.runBulkImport()">Import Students Now</button>
      </div>
    `, "520px");
  },

  runBulkImport() {
    if (!EduSaaS.canWrite()) return;
    const inp = document.getElementById("bulkCsvFile");
    if (!inp || !inp.files || !inp.files[0]) return EduSaaS.toast("Pehle CSV file select karein");

    const reader = new FileReader();
    reader.onload = async (e) => {
      const text = String(e.target.result || "").replace(/^\uFEFF/, "");
      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (lines.length < 2) return EduSaaS.toast("CSV file me kam se kam 1 student row honi chahiye");

      const header = this.parseCSVLine(lines[0]).map(h => h.toLowerCase());
      const col = (names) => header.findIndex(h => names.some(n => h.includes(n)));
      const idxName = col(["name"]);
      const idxMob = col(["mobile", "phone"]);
      const idxPMob = col(["parent"]);
      const idxFather = col(["father"]);
      const idxGender = col(["gender"]);
      const idxDob = col(["dob", "birth"]);
      const idxCourse = col(["course", "class"]);
      const idxBatch = col(["batch"]);
      const idxFee = col(["total fee", "fee"]);
      const idxDisc = col(["discount", "concession"]);
      const idxDueDate = col(["due date", "installment"]);

      if (idxName < 0 || idxMob < 0) return EduSaaS.toast("CSV me 'Name' aur 'Mobile' column zaroori hain");

      const activeCnt = Object.values(EduSaaS.data.students || {}).filter(s => s.status === "Active").length;
      const limit = EduSaaS.getStudentLimit();
      const maxCanAdd = Math.max(0, limit - activeCnt);
      if (maxCanAdd <= 0) return EduSaaS.toast(`Student Limit Reached (${activeCnt}/${limit})`);

      const courses = Object.values(EduSaaS.data.courses || {});
      const batches = Object.values(EduSaaS.data.batches || {});
      const defaultCourse = courses[0]?.name || "General";
      const defaultBatch = batches[0]?.name || "Morning Batch";

      let nextRoll = Number(EduSaaS.generateRollNo()) || 1;
      const updates = {};
      let imported = 0;
      const baseTs = Date.now();

      for (let i = 1; i < lines.length && imported < maxCanAdd; i++) {
        const cols = this.parseCSVLine(lines[i]);
        const name = (cols[idxName] || "").trim();
        const mobile = (cols[idxMob] || "").trim();
        if (!name || !mobile) continue;

        const course = (idxCourse >= 0 && cols[idxCourse]) ? cols[idxCourse] : defaultCourse;
        const batch = (idxBatch >= 0 && cols[idxBatch]) ? cols[idxBatch] : defaultBatch;
        const totalFee = (idxFee >= 0 && cols[idxFee] !== "") ? Number(cols[idxFee] || 0) : this.getCourseFee(course);
        const id = `STU_${baseTs}_${i}`;
        updates[id] = {
          id,
          admNo: String(nextRoll++),
          name,
          mobile,
          parentMobile: idxPMob >= 0 ? (cols[idxPMob] || "") : "",
          father: idxFather >= 0 ? (cols[idxFather] || "") : "",
          gender: (idxGender >= 0 && cols[idxGender]) ? cols[idxGender] : "Male",
          dob: idxDob >= 0 ? (cols[idxDob] || "") : "",
          course,
          batch,
          branch: "Main Branch",
          admDate: EduSaaS.today(),
          totalFee,
          discount: idxDisc >= 0 ? Number(cols[idxDisc] || 0) : 0,
          nextFeeDueDate: idxDueDate >= 0 ? (cols[idxDueDate] || "") : "",
          paidFee: 0,
          status: "Active",
          appAccess: "Enabled",
          photoUrl: ""
        };
        imported++;
      }

      if (!imported) return EduSaaS.toast("Koi valid student row nahi mili");
      await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students`).update(updates);
      EduSaaS.syncCountsToSuperAdmin();
      EduSaaS.log("BULK_CSV_IMPORT", `Imported ${imported} students via CSV`);
      EduSaaS.closeModal();
      EduSaaS.toast(`${imported} students successfully import ho gaye!`);
    };
    reader.readAsText(inp.files[0]);
  }
};

EduSaaS.registerModule({
  id: "students",
  title: "Students",
  shortTitle: "Students",
  icon: "groups",
  featureKey: "core_admissions",
  order: 6,

  render(el, app) {
    const batches = Object.values(app.data.batches || {});
    const list = Object.values(app.data.students || {})
      .filter(s => StudentsMod.statusFilter === "ALL" || (s.status || "Active") === StudentsMod.statusFilter)
      .filter(s => StudentsMod.batchFilter === "ALL" || s.batch === StudentsMod.batchFilter)
      .filter(s => `${s.name} ${s.admNo} ${s.mobile} ${s.father || ''}`.toLowerCase().includes(StudentsMod.search))
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title">Students & Serial Roll Numbers (${list.length})</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-outline btn-sm" onclick="StudentsMod.openBulkImportModal()">Bulk Import CSV</button>
            <button class="btn btn-outline btn-sm" onclick="StudentsMod.exportCSV()">Export CSV</button>
            <button class="btn btn-outline btn-sm" onclick="StudentsMod.openPromoteModal()">Promote Batch</button>
            <button class="btn btn-outline btn-sm" onclick="StudentsMod.openDefaulterLockModal()">Auto-Lock Defaulters</button>
            <button class="btn btn-outline btn-sm" onclick="StudentsMod.openRenumberModal()">Serial Roll (1,2,3...)</button>
            <button class="btn btn-primary btn-sm" onclick="StudentsMod.openAddModal()">+ New Admission</button>
          </div>
        </div>
        <div class="toolbar">
          <input class="input" placeholder="Search name, roll no, mobile..." value="${app.esc(StudentsMod.search)}"
            oninput="StudentsMod.search=this.value.toLowerCase();EduSaaS.renderAll()" style="flex:1;min-width:180px;" />
          <select onchange="StudentsMod.batchFilter=this.value;EduSaaS.renderAll()">
            <option value="ALL">All Batches</option>
            ${batches.map(b => `<option value="${app.esc(b.name)}" ${StudentsMod.batchFilter === b.name ? 'selected' : ''}>${app.esc(b.name)}</option>`).join("")}
          </select>
          <select onchange="StudentsMod.statusFilter=this.value;EduSaaS.renderAll()">
            <option value="Active" ${StudentsMod.statusFilter === 'Active' ? 'selected' : ''}>Active Only</option>
            <option value="Archived" ${StudentsMod.statusFilter === 'Archived' ? 'selected' : ''}>Archived Only</option>
            <option value="ALL" ${StudentsMod.statusFilter === 'ALL' ? 'selected' : ''}>All Students</option>
          </select>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Roll</th><th>Student</th><th>Course & Batch</th><th>Fee (Paid/Net)</th><th>App Access</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${list.map(s => {
                const netFee = Math.max(0, Number(s.totalFee || 0) - Number(s.discount || 0));
                const due = Math.max(0, netFee - Number(s.paidFee || 0));
                const locked = s.appAccess === "Disabled";
                return `<tr>
                  <td><b>${app.esc(s.admNo)}</b></td>
                  <td>
                    <div class="person-cell">
                      <div class="avatar">${s.photoUrl ? `<img src="${app.esc(s.photoUrl)}"/>` : app.esc((s.name || "S")[0])}</div>
                      <div>
                        <b>${app.esc(s.name)}</b> <span style="font-size:10.5px;color:var(--muted);">(${app.esc(s.gender || 'M')})</span>
                        <div style="font-size:11px;color:var(--muted);">${app.esc(s.mobile)}${s.parentMobile ? ' • P: ' + app.esc(s.parentMobile) : ''}</div>
                      </div>
                    </div>
                  </td>
                  <td>${app.esc(s.course)}<div style="font-size:11px;color:var(--muted);">${app.esc(s.batch)}</div></td>
                  <td>₹${s.paidFee || 0} / ₹${netFee} <span class="badge ${due > 0 ? 'b-due' : 'b-paid'}">${due > 0 ? 'Due ₹' + due : 'Paid'}</span></td>
                  <td>
                    <button class="btn ${locked ? 'btn-danger' : 'btn-outline'} btn-sm" onclick="StudentsMod.toggleAppAccess('${s.id}','${locked ? 'Enabled' : 'Disabled'}')">
                      ${locked ? 'Locked' : 'Enabled'}
                    </button>
                  </td>
                  <td><span class="badge b-${(s.status || 'active').toLowerCase()}">${app.esc(s.status || 'Active')}</span></td>
                  <td style="white-space:nowrap;">
                    <button class="btn btn-outline btn-sm" onclick="StudentsMod.openAddModal('${s.id}')">Edit</button>
                    ${s.status === 'Archived'
                      ? `<button class="btn btn-success btn-sm" onclick="StudentsMod.toggleStatus('${s.id}','Active')">Restore</button>`
                      : `<button class="btn btn-danger btn-sm" onclick="StudentsMod.toggleStatus('${s.id}','Archived')">Archive</button>`}
                  </td>
                </tr>`;
              }).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);">No students found</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }
});
