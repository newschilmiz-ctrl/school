window.StudentsMod = {
  search: "",
  statusFilter: "Active",
  batchFilter: "ALL",
  activeSubTab: "students", // "students" | "admissions" | "corrections"
  admStatusFilter: "Pending Approval",
  corStatusFilter: "Pending",

  COR_LABELS: {
    name: "Student Name",
    mobile: "Student Mobile",
    email: "Email ID",
    parentMobile: "Parent Mobile",
    father: "Father's Name",
    mother: "Mother's Name",
    gender: "Gender",
    dob: "Date of Birth",
    course: "Course",
    batch: "Batch",
    subjects: "Selected Subjects",
    address: "City / Address",
    photoUrl: "Passport Photo"
  },

  getSubjectsForCourse(courseName) {
    if (window.AdmissionFormPdf && typeof window.AdmissionFormPdf.getSubjectsForCourse === "function") {
      return window.AdmissionFormPdf.getSubjectsForCourse(courseName, EduSaaS.data.courses || {}, EduSaaS.data.batches || {});
    }
    const courses = Object.values(EduSaaS.data.courses || {});
    const c = courses.find(x => String(x.name || "").trim().toLowerCase() === String(courseName || "").trim().toLowerCase());
    const raw = c ? (Array.isArray(c.subjectsList) && c.subjectsList.length ? c.subjectsList : c.subjects) : "";
    const list = Array.isArray(raw) ? raw : String(raw || "").split(",").map(x => x.trim()).filter(Boolean);
    return list;
  },

  parseSelectedSubjects(raw) {
    if (window.AdmissionFormPdf && typeof window.AdmissionFormPdf.parseSelectedSubjects === "function") {
      return window.AdmissionFormPdf.parseSelectedSubjects(raw);
    }
    const arr = Array.isArray(raw) ? raw : String(raw || "").split(",");
    return Array.from(new Set(arr.map(x => String(x || "").trim()).filter(Boolean)));
  },

  buildModalSubjectsHtml(courseName, selectedRaw = []) {
    const courseSubs = this.getSubjectsForCourse(courseName);
    const chosen = this.parseSelectedSubjects(selectedRaw);
    const pool = [...courseSubs];
    chosen.forEach(s => {
      if (!pool.some(x => x.toLowerCase() === s.toLowerCase())) pool.push(s);
    });
    if (!pool.length) {
      return `<div style="font-size:12px;color:var(--muted);">Is course me koi subject configure nahi hai.</div>`;
    }
    const chosenSet = new Set(chosen.map(s => s.toLowerCase()));
    return `
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:6px;">
        ${pool.map(sub => {
          const checked = chosenSet.has(sub.toLowerCase());
          return `
            <label style="display:flex;align-items:center;gap:6px;padding:6px 8px;border:1px solid ${checked ? "var(--primary)" : "var(--border)"};border-radius:7px;background:${checked ? "var(--primary-soft, #eff6ff)" : "#fff"};font-size:12px;font-weight:${checked ? "700" : "500"};cursor:pointer;">
              <input type="checkbox" class="sm-sub-chk" value="${EduSaaS.esc(sub)}" ${checked ? "checked" : ""}
                onchange="StudentsMod.toggleAllSubjectsHint()" style="width:auto;min-height:auto;" />
              <span>${EduSaaS.esc(sub)}</span>
            </label>
          `;
        }).join("")}
      </div>
    `;
  },

  toggleAllSubjectsHint(forceState = null) {
    const box = document.getElementById("smSubjectsGrid");
    if (!box) return;
    const boxes = Array.from(box.querySelectorAll("input.sm-sub-chk"));
    if (forceState === true || forceState === false) {
      boxes.forEach(ch => { ch.checked = forceState; });
    }
    boxes.forEach(ch => {
      const lbl = ch.closest("label");
      if (lbl) {
        lbl.style.borderColor = ch.checked ? "var(--primary)" : "var(--border)";
        lbl.style.background = ch.checked ? "var(--primary-soft, #eff6ff)" : "#fff";
        lbl.style.fontWeight = ch.checked ? "700" : "500";
      }
    });
    const cntEl = document.getElementById("smSubCount");
    if (cntEl) cntEl.textContent = `${boxes.filter(b => b.checked).length} selected`;
  },

  getModalSelectedSubjects() {
    const box = document.getElementById("smSubjectsGrid");
    if (!box) return [];
    return Array.from(box.querySelectorAll("input.sm-sub-chk:checked"))
      .map(el => String(el.value || "").trim())
      .filter(Boolean);
  },

  getCourseFee(courseName) {
    const c = Object.values(EduSaaS.data.courses || {}).find(x => x.name === courseName);
    return c ? Number(c.fee || 0) : 3000;
  },

  buildInstituteTrackerUrl(refNo) {
    const tid = EduSaaS.session?.tenantId || "";
    const base = `${location.origin}/institute?t=${encodeURIComponent(tid)}`;
    return refNo ? `${base}&track=${encodeURIComponent(refNo)}#tracker` : `${base}#tracker`;
  },

  buildStudentAppUrl() {
    const tid = EduSaaS.session?.tenantId || "";
    return `${location.origin}/student-app/?t=${encodeURIComponent(tid)}`;
  },

  onAdminEmailChanged() {
    const badge = document.getElementById("smEmailVerFlag");
    const btn = document.getElementById("smVerifyEmailBtn");
    if (badge) badge.value = "0";
    if (btn) {
      btn.textContent = "Verify OTP";
      btn.className = "btn btn-outline btn-sm";
    }
  },

  async verifyStudentEmailInAdmin() {
    const inp = document.getElementById("smEmail");
    const badge = document.getElementById("smEmailVerFlag");
    const email = (inp?.value || "").trim().toLowerCase();
    if (!window.YouNexOtp || !window.YouNexOtp.isValidEmail(email)) {
      return EduSaaS.toast("Pehle valid Email ID enter karein");
    }
    const cfg = await window.YouNexOtp.getConfig(true);
    if (!cfg || !cfg.enabled || !window.YouNexOtp.isValidScriptUrl(cfg.scriptUrl)) {
      return EduSaaS.toast("Email OTP service Super Admin me active/configure nahi hai");
    }
    const res = await window.YouNexOtp.openVerifyModal({
      email,
      purpose: "Student Admission Verification",
      title: "Verify Student Email via OTP",
      subtitle: "Student ke email par bheja gaya 6-digit OTP enter karein.",
      instituteName: EduSaaS.session?.coachingName || "",
      institute: EduSaaS.tenantMeta || {}
    });
    if (res && res.verified) {
      if (badge) badge.value = "1";
      const btn = document.getElementById("smVerifyEmailBtn");
      if (btn) {
        btn.textContent = "✓ Verified";
        btn.className = "btn btn-success btn-sm";
      }
      EduSaaS.toast("Student email verified!");
    }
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
      infoEl.style.background = "var(--warning-bg)";
      infoEl.style.borderColor = "var(--warning-border)";
      infoEl.style.color = "var(--warning-text)";
      infoEl.textContent = `${code}: ${res.reason}`;
      return;
    }
    discEl.value = res.discount;
    infoEl.style.background = "var(--success-bg)";
    infoEl.style.borderColor = "var(--success-border)";
    infoEl.style.color = "var(--success-text)";
    infoEl.innerHTML = `Coupon <b>${EduSaaS.esc(code)}</b> applied: Course Fee ₹${baseFee.toLocaleString("en-IN")} − Discount ₹${res.discount.toLocaleString("en-IN")} = <b>Net Payable ₹${res.finalFee.toLocaleString("en-IN")}</b>`;
  },

  openApproveOnlineAdmissionModal(refNo) {
    if (!EduSaaS.canWrite()) return;
    const adm = (EduSaaS.data.onlineAdmissions || {})[refNo];
    if (!adm) return EduSaaS.toast("Online admission record nahi mila");
    if (adm.status === "Approved") return EduSaaS.toast(`Already approved (Roll No: ${adm.assignedRollNo || "-"})`);

    this.openAddModal("", {
      refNo: adm.refNo || refNo,
      enqId: adm.refNo || refNo,
      name: adm.name || "",
      mobile: adm.mobile || "",
      parentMobile: adm.parentMobile || "",
      email: adm.email || "",
      emailVerified: Boolean(adm.emailVerified),
      father: adm.father || "",
      mother: adm.mother || "",
      gender: adm.gender || "Male",
      dob: adm.dob || "",
      course: adm.course || "",
      batch: adm.preferredBatch || "",
      selectedSubjects: Array.isArray(adm.selectedSubjects) && adm.selectedSubjects.length ? adm.selectedSubjects : (adm.subjects || []),
      address: adm.address || adm.city || "",
      photoUrl: adm.photoUrl || "",
      photoPublicId: adm.photoPublicId || "",
      couponCode: adm.couponCode || "",
      discount: Number(adm.discountAmount || 0)
    });
  },

  buildBatchOptionsHtml(courseName, selectedBatch = "") {
    const allBatches = Object.values(EduSaaS.data.batches || {}).filter(
      b => (b.status || "Running") !== "Archived" || b.name === selectedBatch
    );
    if (!allBatches.length) return `<option value="Morning Batch">Morning Batch</option>`;

    const matching = allBatches.filter(b => b.course === courseName);
    const others = allBatches.filter(b => b.course !== courseName);
    const fmt = (b) => {
      const meta = [b.batchCode, b.timing].filter(Boolean).join(" · ");
      return `<option value="${EduSaaS.esc(b.name)}" ${selectedBatch === b.name ? "selected" : ""}>${EduSaaS.esc(b.name)}${meta ? ` (${EduSaaS.esc(meta)})` : ""}</option>`;
    };

    if (matching.length && others.length) {
      return `<optgroup label="${EduSaaS.esc(courseName)} Batches">${matching.map(fmt).join("")}</optgroup><optgroup label="Other Batches">${others.map(fmt).join("")}</optgroup>`;
    }
    return (matching.length ? matching : allBatches).map(fmt).join("");
  },

  _lastAutoRoll: "",

  onCourseChangeInModal(courseName) {
    const isNew = !document.getElementById("smId")?.value;
    if (isNew) {
      const feeEl = document.getElementById("smFee");
      if (feeEl) feeEl.value = this.getCourseFee(courseName);

      const rollEl = document.getElementById("smRoll");
      if (rollEl) {
        const curRoll = String(rollEl.value || "").trim();
        if (!curRoll || curRoll === String(this._lastAutoRoll || "")) {
          const nextRoll = EduSaaS.generateRollNo(courseName);
          rollEl.value = nextRoll;
          this._lastAutoRoll = nextRoll;
        }
      }
    }
    const batchSel = document.getElementById("smBatch");
    if (batchSel) {
      const allBatches = Object.values(EduSaaS.data.batches || {}).filter(b => (b.status || "Running") !== "Archived");
      const matching = allBatches.filter(b => b.course === courseName);
      const currentVal = batchSel.value;
      const keepCurrent = matching.some(b => b.name === currentVal);
      const nextVal = keepCurrent ? currentVal : (matching[0]?.name || currentVal);
      batchSel.innerHTML = this.buildBatchOptionsHtml(courseName, nextVal);
    }
    const subGrid = document.getElementById("smSubjectsGrid");
    if (subGrid) {
      // Do not auto-select all subjects on course switch; let admin/student choose explicitly
      subGrid.innerHTML = this.buildModalSubjectsHtml(courseName, []);
      this.toggleAllSubjectsHint();
    }
    this.applyAdmissionCoupon();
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
    const defaultCourse = s ? s.course : (prefill?.course || (courses[0] ? courses[0].name : "General"));
    const autoRoll = s ? s.admNo : EduSaaS.generateRollNo(defaultCourse);
    this._lastAutoRoll = s ? "" : autoRoll;
    const matchingBatches = batches.filter(b => b.course === defaultCourse && (b.status || "Running") !== "Archived");
    const defaultBatch = s
      ? s.batch
      : (prefill?.batch && batches.some(b => b.name === prefill.batch)
          ? prefill.batch
          : (matchingBatches[0]?.name || (batches[0] ? batches[0].name : "Morning Batch")));
    const defaultFee = s ? Number(s.totalFee || 0) : this.getCourseFee(defaultCourse);
    const defaultDiscount = s ? Number(s.discount || 0) : Number(prefill?.discount || 0);
    const defaultEmail = s ? (s.email || "") : (prefill?.email || "");
    const isEmailVerified = s ? Boolean(s.emailVerified) : Boolean(prefill?.emailVerified);
    const isApprovingOnline = Boolean(!s && prefill?.refNo);
    const rawPreSubs = s
      ? (Array.isArray(s.selectedSubjects) && s.selectedSubjects.length ? s.selectedSubjects : (s.subjects || ""))
      : (prefill?.selectedSubjects || prefill?.subjects || "");
    const parsedPreSubs = this.parseSelectedSubjects(rawPreSubs);
    // Keep saved subjects for existing/online admissions; leave blank (0 selected) for fresh manual entry
    const initialSelectedSubs = parsedPreSubs;
    const existingPhotoUrl = s ? (s.photoUrl || "") : (prefill?.photoUrl || "");
    const existingPhotoPublicId = s ? (s.photoPublicId || "") : (prefill?.photoPublicId || "");

    EduSaaS.modal(
      s ? `Edit Student — ${s.name}` : (isApprovingOnline ? `Approve Online Admission — ${prefill.refNo}` : "New Student Admission (Serial Roll No)"),
      `
      <input type="hidden" id="smId" value="${EduSaaS.esc(editId)}" />
      <input type="hidden" id="smExistingPhoto" value="${EduSaaS.esc(existingPhotoUrl)}" />
      <input type="hidden" id="smExistingPhotoPublicId" value="${EduSaaS.esc(existingPhotoPublicId)}" />
      <input type="hidden" id="smPrefillEnqId" value="${EduSaaS.esc(prefill?.enqId || '')}" />
      <input type="hidden" id="smOnlineRefNo" value="${EduSaaS.esc(s ? (s.onlineRefNo || '') : (prefill?.refNo || ''))}" />
      <input type="hidden" id="smEmailVerFlag" value="${isEmailVerified ? '1' : '0'}" />
      ${isApprovingOnline ? `
        <div class="yn-callout yn-callout-info" style="margin-bottom:12px;">
          Review online application <b>${EduSaaS.esc(prefill.refNo)}</b>. Click <b>Approve &amp; Send Roll No Email</b> below to confirm admission and automatically email the student's Official Roll Number.
        </div>
      ` : ""}
      <div class="form-grid">
        <div class="form-group"><label>Auto Roll Number (Serial) *</label><input class="input" id="smRoll" value="${EduSaaS.esc(autoRoll)}" placeholder="1, 2, 3..." /></div>
        <div class="form-group"><label>Student Name *</label><input class="input" id="smName" value="${EduSaaS.esc(s ? s.name : (prefill?.name || ''))}" placeholder="Rahul Kumar" /></div>
        <div class="form-group"><label>Student Mobile *</label><input class="input" id="smMobile" value="${EduSaaS.esc(s ? s.mobile : (prefill?.mobile || ''))}" placeholder="98XXXXXXXX" /></div>
        <div class="form-group"><label>Parent / Guardian Mobile</label><input class="input" id="smParentMob" value="${EduSaaS.esc(s ? (s.parentMobile || '') : (prefill?.parentMobile || ''))}" placeholder="For WhatsApp Alerts" /></div>
        <div class="form-group full">
          <label id="smEmailLabel">Student / Parent Email ID (For Roll No &amp; Admission Confirmation)</label>
          <div style="display:flex;gap:8px;align-items:center;">
            <input class="input" type="email" id="smEmail" value="${EduSaaS.esc(defaultEmail)}" placeholder="e.g. student@gmail.com" oninput="StudentsMod.onAdminEmailChanged()" style="flex:1;" />
            <button type="button" id="smVerifyEmailBtn" class="btn ${isEmailVerified ? 'btn-success' : 'btn-outline'} btn-sm" style="display:none;" onclick="StudentsMod.verifyStudentEmailInAdmin()">
              ${isEmailVerified ? '✓ Verified' : 'Verify OTP'}
            </button>
          </div>
        </div>
        <div class="form-group"><label>Father Name</label><input class="input" id="smFather" value="${EduSaaS.esc(s ? (s.father || '') : (prefill?.father || ''))}" /></div>
        <div class="form-group"><label>Mother Name</label><input class="input" id="smMother" value="${EduSaaS.esc(s ? (s.mother || '') : (prefill?.mother || ''))}" /></div>
        <div class="form-group"><label>Gender</label>
          <select id="smGender">
            <option value="Male" ${(s ? s.gender : (prefill?.gender || 'Male')) === 'Male' ? 'selected' : ''}>Male</option>
            <option value="Female" ${(s ? s.gender : prefill?.gender) === 'Female' ? 'selected' : ''}>Female</option>
            <option value="Other" ${(s ? s.gender : prefill?.gender) === 'Other' ? 'selected' : ''}>Other</option>
          </select>
        </div>
        <div class="form-group"><label>Date of Birth (Birthday Wish)</label><input type="date" class="input" id="smDob" value="${EduSaaS.esc(s ? (s.dob || '') : (prefill?.dob || ''))}" /></div>
        <div class="form-group">
          <label>Course</label>
          <select id="smCourse" onchange="StudentsMod.onCourseChangeInModal(this.value)">
            ${courses.length ? courses.map(c => `<option value="${EduSaaS.esc(c.name)}" ${defaultCourse === c.name ? 'selected' : ''}>${EduSaaS.esc(c.name)} (₹${c.fee || 0})</option>`).join("") : `<option value="${EduSaaS.esc(defaultCourse)}">${EduSaaS.esc(defaultCourse)}</option>`}
          </select>
        </div>
        <div class="form-group">
          <label>Batch</label>
          <select id="smBatch">
            ${this.buildBatchOptionsHtml(defaultCourse, defaultBatch)}
          </select>
        </div>
        <div class="form-group full">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
            <label style="margin:0;">Student Subjects (Fetched from Course) · <span id="smSubCount" style="color:var(--primary);font-weight:700;">${initialSelectedSubs.length} selected</span></label>
            <div style="display:flex;gap:6px;">
              <button type="button" class="btn btn-outline btn-sm" style="min-height:24px;padding:2px 8px;font-size:11px;" onclick="StudentsMod.toggleAllSubjectsHint(true)">Select All</button>
              <button type="button" class="btn btn-outline btn-sm" style="min-height:24px;padding:2px 8px;font-size:11px;" onclick="StudentsMod.toggleAllSubjectsHint(false)">Clear</button>
            </div>
          </div>
          <div id="smSubjectsGrid" style="padding:8px;border:1px solid var(--border);border-radius:8px;background:var(--surface-2, #f8fafc);">
            ${this.buildModalSubjectsHtml(defaultCourse, initialSelectedSubs)}
          </div>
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
        <div class="form-group"><label>Discount / Concession (₹)</label><input type="number" class="input" id="smDiscount" value="${defaultDiscount}" /></div>
        <div class="form-group"><label>Next Fee Due Date (Installment)</label><input type="date" class="input" id="smDueDate" value="${EduSaaS.esc(s ? (s.nextFeeDueDate || '') : '')}" /></div>
        <div class="form-group full" id="smCouponInfo" style="display:none;padding:9px 12px;border:1px solid var(--success-border);border-radius:8px;font-size:12.5px;"></div>
        <div class="form-group full"><label>City / Address</label><input class="input" id="smAddress" value="${EduSaaS.esc(s ? (s.address || '') : (prefill?.address || ''))}" placeholder="Village / Locality, City" /></div>
        <div class="form-group"><label>Student App Access</label>
          <select id="smAppAccess">
            <option value="Enabled" ${!s || (s.appAccess || 'Enabled') === 'Enabled' ? 'selected' : ''}>Enabled</option>
            <option value="Disabled" ${s && s.appAccess === 'Disabled' ? 'selected' : ''}>Disabled (Locked)</option>
          </select>
        </div>
        <div class="form-group"><label>${s && s.passwordHash ? 'Reset App Password (Blank = Keep Current)' : 'Set App Password (Optional, min 6 chars)'}</label><input type="password" class="input" id="smPwd" placeholder="${s && s.passwordHash ? 'Leave blank to keep existing' : 'Blank = Student uses Email OTP'}" autocomplete="new-password" /></div>
        ${branches.length ? `<div class="form-group"><label>Branch</label><select id="smBranch"><option value="Main Branch">Main Branch</option>${branches.map(br => `<option value="${EduSaaS.esc(br.name)}" ${s && s.branch === br.name ? 'selected' : ''}>${EduSaaS.esc(br.name)}</option>`).join("")}</select></div>` : `<input type="hidden" id="smBranch" value="${EduSaaS.esc(s ? (s.branch || 'Main Branch') : 'Main Branch')}" />`}
        <div class="form-group full">
          <label>Passport Photo (Auto ≤5KB) ${existingPhotoUrl ? '(Replace to auto-delete old photo from cloud)' : ''}</label>
          <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:10px;border:1px dashed var(--border);border-radius:10px;background:var(--surface-2, #f8fafc);">
            <div id="smPhotoPreviewBox" style="width:62px;height:78px;border-radius:6px;border:1px solid var(--border);background:#fff;overflow:hidden;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:10.5px;color:var(--muted);text-align:center;">
              ${existingPhotoUrl ? `<img src="${EduSaaS.esc(existingPhotoUrl)}" alt="Photo" style="width:100%;height:100%;object-fit:cover;" />` : '3.5×4.5<br/>Photo'}
            </div>
            <div style="flex:1;min-width:190px;display:flex;flex-direction:column;gap:7px;">
              <input type="file" id="smPhoto" accept="image/*" class="input" onchange="StudentsMod.onAdminPhotoSelected(this)" />
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                <button type="button" class="btn btn-outline btn-sm" onclick="StudentsMod.captureAdminPhoto()">
                  <span class="material-icons-round" style="font-size:15px;">photo_camera</span> Camera
                </button>
                <button type="button" class="btn btn-outline btn-sm" id="smCropPhotoBtn" style="display:${existingPhotoUrl ? 'inline-flex' : 'none'};" onclick="StudentsMod.cropAdminPhoto()">
                  <span class="material-icons-round" style="font-size:15px;">crop</span> Crop
                </button>
                <span id="smPhotoSizeBadge" style="font-size:11px;font-weight:700;color:var(--success-text, #047857);"></span>
              </div>
            </div>
          </div>
        </div>
        ${!s ? `
          <div class="form-group full yn-callout yn-callout-success">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin:0;color:var(--success-text);font-weight:600;">
              <input type="checkbox" id="smSendConfirmEmail" checked style="width:auto;min-height:auto;" />
              Auto-send Admission Confirmation Email + Official PDF Slip to Student
            </label>
          </div>
        ` : ""}
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;flex-wrap:wrap;">
        <button type="button" class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        ${s
          ? `<button type="button" class="btn btn-outline" onclick="StudentsMod.downloadPhysicalFormPdf('${EduSaaS.esc(s.id)}')"><span class="material-icons-round" style="font-size:16px;">download</span> Download Form PDF</button>`
          : `<button type="button" class="btn btn-outline" onclick="StudentsMod.save({ downloadForm: true })"><span class="material-icons-round" style="font-size:16px;">download</span> Save &amp; Download Form</button>`}
        <button type="button" class="btn btn-primary" onclick="StudentsMod.save()">${s ? 'Update Student' : (isApprovingOnline ? 'Approve & Send Roll No Email' : 'Save Admission')}</button>
      </div>
    `, "650px");
    this._pendingAdminPhotoSource = null;
    this._syncAdminEmailOtpUi();
    if ((s && s.couponCode) || prefill?.couponCode) {
      setTimeout(() => this.applyAdmissionCoupon(), 40);
    }
  },

  async _syncAdminEmailOtpUi() {
    const btn = document.getElementById("smVerifyEmailBtn");
    const lbl = document.getElementById("smEmailLabel");
    if (!btn) return;
    let otpOn = false;
    if (window.YouNexOtp && typeof window.YouNexOtp.isFlowEnabled === "function") {
      try { otpOn = await window.YouNexOtp.isFlowEnabled("onlineAdmission", true); } catch (_) { otpOn = false; }
    }
    btn.style.display = otpOn ? "" : "none";
    if (lbl) {
      lbl.textContent = otpOn
        ? "Student / Parent Email ID (For OTP, Roll No & Admission Confirmation)"
        : "Student / Parent Email ID (For Roll No & Admission Confirmation)";
    }
  },

  _applyAdminCroppedPhoto(result) {
    if (!result || !result.file) return;
    const fileInp = document.getElementById("smPhoto");
    if (window.YouNexPhotoTool) {
      window.YouNexPhotoTool.assignFileToInput(fileInp, result.file);
    }
    this._pendingAdminPhotoSource = result.dataUrl || result.file;
    const box = document.getElementById("smPhotoPreviewBox");
    if (box) box.innerHTML = `<img src="${result.dataUrl}" alt="Photo" style="width:100%;height:100%;object-fit:cover;" />`;
    const cropBtn = document.getElementById("smCropPhotoBtn");
    if (cropBtn) cropBtn.style.display = "inline-flex";
    const badge = document.getElementById("smPhotoSizeBadge");
    if (badge) badge.textContent = `✓ ${result.sizeKB} KB (${result.width}×${result.height})`;
  },

  async onAdminPhotoSelected(inp) {
    const f = inp && inp.files && inp.files[0];
    if (!f) return;
    if (window.YouNexPhotoTool && typeof window.YouNexPhotoTool.openCropper === "function") {
      const res = await window.YouNexPhotoTool.openCropper(f, {
        title: "Crop Student Passport Photo",
        targetKB: 5,
        maxDim: 220,
        fileName: f.name || "student_photo.jpg",
        onError: (msg) => EduSaaS.toast(msg)
      });
      if (res) {
        this._applyAdminCroppedPhoto(res);
      } else {
        inp.value = "";
      }
      return;
    }
    const r = new FileReader();
    r.onload = () => {
      const box = document.getElementById("smPhotoPreviewBox");
      if (box) box.innerHTML = `<img src="${r.result}" alt="Photo" style="width:100%;height:100%;object-fit:cover;" />`;
    };
    r.readAsDataURL(f);
  },

  async captureAdminPhoto() {
    if (!window.YouNexPhotoTool) return EduSaaS.toast("Camera tool load nahi hua.");
    const res = await window.YouNexPhotoTool.openCamera({
      title: "Capture Student Passport Photo",
      targetKB: 5,
      maxDim: 220,
      autoCrop: true
    });
    if (res) this._applyAdminCroppedPhoto(res);
  },

  async cropAdminPhoto() {
    if (!window.YouNexPhotoTool) return;
    const fileInp = document.getElementById("smPhoto");
    const src = (fileInp && fileInp.files && fileInp.files[0]) || this._pendingAdminPhotoSource || document.getElementById("smExistingPhoto")?.value || "";
    if (!src) return EduSaaS.toast("Pehle photo upload ya capture karein.");
    const res = await window.YouNexPhotoTool.openCropper(src, {
      title: "Crop Student Passport Photo",
      targetKB: 5,
      maxDim: 220,
      fileName: "student_photo.jpg",
      onError: (msg) => EduSaaS.toast(msg)
    });
    if (res) this._applyAdminCroppedPhoto(res);
  },

  openPhysicalFormModal(recordOrId = "") {
    if (window.AdmissionFormPdf && typeof window.AdmissionFormPdf.openModal === "function") {
      window.AdmissionFormPdf.openModal(recordOrId);
    } else {
      EduSaaS.toast("Admission Form module load ho raha hai...");
    }
  },

  async downloadPhysicalFormPdf(recordOrId = "") {
    if (window.AdmissionFormPdf && typeof window.AdmissionFormPdf.downloadPdf === "function") {
      return await window.AdmissionFormPdf.downloadPdf(recordOrId);
    }
    EduSaaS.toast("Admission Form PDF engine ready nahi hai");
    return false;
  },

  _getConfirmLetterMeta(refOrRoll = "") {
    const tm = EduSaaS.tenantMeta || {};
    return {
      instituteName: tm.name || EduSaaS.session?.coachingName || "Coaching Institute",
      address: tm.address || "",
      city: tm.city || "",
      mobile: tm.mobile || "",
      email: tm.email || "",
      logoUrl: tm.logoUrl || "",
      batches: EduSaaS.data?.batches || {},
      today: EduSaaS.today ? EduSaaS.today() : "",
      trackerUrl: refOrRoll && typeof this.buildInstituteTrackerUrl === "function"
        ? this.buildInstituteTrackerUrl(refOrRoll)
        : ""
    };
  },

  resolveConfirmLetterRecord(recordOrId) {
    if (!recordOrId) return null;
    if (typeof recordOrId === "object") return recordOrId;
    const raw = String(recordOrId).trim();
    if (raw.startsWith("ADM:")) {
      const refNo = raw.slice(4);
      const adm = (EduSaaS.data?.onlineAdmissions || {})[refNo];
      if (!adm) return null;
      const linkedStu = adm.studentId ? (EduSaaS.data?.students || {})[adm.studentId] : null;
      return linkedStu || {
        ...adm,
        admNo: adm.assignedRollNo || adm.rollNo || "PENDING",
        onlineRefNo: adm.refNo || refNo,
        batch: adm.assignedBatch || adm.preferredBatch || "",
        admDate: adm.approvedDate || adm.date || ""
      };
    }
    return (EduSaaS.data?.students || {})[raw] || null;
  },

  async printConfirmLetter(recordOrId, mode = "single") {
    if (!window.YouNexConfirmLetter || typeof window.YouNexConfirmLetter.printLetters !== "function") {
      EduSaaS.toast("Confirmation Letter engine load ho raha hai...");
      return false;
    }
    const stu = this.resolveConfirmLetterRecord(recordOrId);
    if (!stu) {
      EduSaaS.toast("Student record nahi mila");
      return false;
    }
    const meta = this._getConfirmLetterMeta(stu.onlineRefNo || stu.admNo || "");
    const title = `Confirm_Letter_${String(stu.admNo || stu.name || "Student").replace(/[^a-zA-Z0-9_-]+/g, "_")}`;
    return await window.YouNexConfirmLetter.printLetters([stu], mode, meta, title);
  },

  openAdmissionApprovedDialog(stu) {
    if (!stu) return;
    this._lastApprovedRecord = stu;
    const e = EduSaaS.esc;
    const roll = stu.admNo || stu.assignedRollNo || "—";
    const batch = stu.batch || "—";
    const netFee = Math.max(0, Number(stu.totalFee || 0) - Number(stu.discount || 0));
    const paidFee = Math.max(0, Number(stu.paidFee || 0));
    const dueFee = Math.max(0, netFee - paidFee);
    EduSaaS.modal("Admission Approved", `
      <div style="text-align:center;padding:6px 4px 12px;">
        <div style="width:46px;height:46px;margin:0 auto 10px;border-radius:50%;background:rgba(22,163,74,.12);color:#15803d;display:flex;align-items:center;justify-content:center;">
          <span class="material-icons-round" style="font-size:26px;">verified</span>
        </div>
        <div style="font-size:16px;font-weight:800;color:var(--text);">${e(stu.name || "Student")}</div>
        <div style="font-size:12.5px;color:var(--muted);margin-top:3px;">
          Roll No: <b style="color:var(--text);font-family:monospace;">${e(roll)}</b> · ${e(stu.course || "—")} · ${e(batch)}
        </div>
        <div style="display:inline-flex;gap:14px;margin-top:10px;padding:7px 12px;border:1px solid var(--border);border-radius:8px;background:var(--bg);font-size:12px;font-variant-numeric:tabular-nums;">
          <span>Net: <b>₹${netFee.toLocaleString("en-IN")}</b></span>
          <span>Paid: <b style="color:#15803d;">₹${paidFee.toLocaleString("en-IN")}</b></span>
          <span>Due: <b style="color:${dueFee > 0 ? "#b91c1c" : "#15803d"};">${dueFee > 0 ? "₹" + dueFee.toLocaleString("en-IN") : "PAID"}</b></span>
        </div>
        <div style="font-size:11.5px;color:var(--muted);margin-top:10px;">
          Ek A4 page par <b>Student Copy + Office Copy</b> print karne ke liye niche click karein.
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;padding-top:10px;border-top:1px solid var(--border);">
        <button type="button" class="btn btn-primary" onclick="StudentsMod.printConfirmLetter(StudentsMod._lastApprovedRecord,'single')">
          <span class="material-icons-round" style="font-size:16px;">print</span> Print Letter (2-in-1 A4)
        </button>
        <button type="button" class="btn btn-outline" onclick="StudentsMod.downloadPhysicalFormPdf(StudentsMod._lastApprovedRecord)">
          <span class="material-icons-round" style="font-size:16px;">download</span> Download Form PDF
        </button>
        <button type="button" class="btn btn-outline" onclick="EduSaaS.closeModal()">Done</button>
      </div>
    `, "460px");
  },

  _getBulkLetterCandidates(source = "students", batchVal = "ALL") {
    if (source === "online") {
      return Object.values(EduSaaS.data?.onlineAdmissions || {})
        .filter(a => (a.status || "") === "Approved")
        .map(a => this.resolveConfirmLetterRecord(`ADM:${a.refNo || a.id}`))
        .filter(Boolean)
        .filter(s => batchVal === "ALL" || (s.batch || s.assignedBatch || "") === batchVal)
        .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
    }
    return Object.values(EduSaaS.data?.students || {})
      .filter(s => (s.status || "Active") !== "Archived")
      .filter(s => batchVal === "ALL" || s.batch === batchVal)
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
  },

  openBulkConfirmLetterModal(defaultSource = "students") {
    this._bulkLetterSource = defaultSource;
    this._bulkLetterBatch = "ALL";
    this._renderBulkConfirmLetterModal();
  },

  _renderBulkConfirmLetterModal() {
    const e = EduSaaS.esc;
    const source = this._bulkLetterSource || "students";
    const batchVal = this._bulkLetterBatch || "ALL";
    const batches = Object.values(EduSaaS.data?.batches || {});
    const list = this._getBulkLetterCandidates(source, batchVal);

    const rowsHtml = list.map(s => `
      <label style="display:flex;align-items:center;gap:10px;padding:7px 9px;border-bottom:1px solid var(--border);cursor:pointer;font-size:12.5px;">
        <input type="checkbox" class="yn-cl-bulk-chk" value="${e(s.id || s.onlineRefNo || "")}" checked />
        <b style="font-family:monospace;min-width:48px;">${e(s.admNo || "—")}</b>
        <div style="min-width:0;flex:1;">
          <div style="font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${e(s.name || "—")}</div>
          <div style="font-size:11px;color:var(--muted);">${e(s.course || "—")} · ${e(s.batch || "—")}</div>
        </div>
      </label>
    `).join("") || `<div style="padding:18px;text-align:center;color:var(--muted);font-size:12.5px;">Koi approved student nahi mila.</div>`;

    EduSaaS.modal("Print Confirmation Letters (2 per A4)", `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <select id="clBulkSource" onchange="StudentsMod._bulkLetterSource=this.value;StudentsMod._renderBulkConfirmLetterModal()" style="flex:1;min-width:155px;">
          <option value="students" ${source === "students" ? "selected" : ""}>Enrolled Students</option>
          <option value="online" ${source === "online" ? "selected" : ""}>Approved Online Apps</option>
        </select>
        <select id="clBulkBatch" onchange="StudentsMod._bulkLetterBatch=this.value;StudentsMod._renderBulkConfirmLetterModal()" style="flex:1;min-width:140px;">
          <option value="ALL">All Batches</option>
          ${batches.map(b => `<option value="${e(b.name)}" ${batchVal === b.name ? "selected" : ""}>${e(b.name)}</option>`).join("")}
        </select>
      </div>
      <div style="display:flex;flex-direction:column;gap:5px;padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--bg);margin-bottom:10px;font-size:12px;">
        <label style="display:flex;align-items:center;gap:7px;cursor:pointer;">
          <input type="radio" name="clBulkMode" value="bulk" checked />
          <span><b>2 Different Students per A4</b> (Paper Saver — recommended for batch)</span>
        </label>
        <label style="display:flex;align-items:center;gap:7px;cursor:pointer;">
          <input type="radio" name="clBulkMode" value="single" />
          <span><b>1 Student per A4</b> (Student Copy + Office Copy)</span>
        </label>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:12px;">
        <span style="color:var(--muted);">Students (${list.length})</span>
        <span style="display:flex;gap:8px;">
          <button type="button" class="btn btn-outline btn-sm" onclick="document.querySelectorAll('.yn-cl-bulk-chk').forEach(c=>c.checked=true)">Select All</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="document.querySelectorAll('.yn-cl-bulk-chk').forEach(c=>c.checked=false)">Clear</button>
        </span>
      </div>
      <div style="max-height:240px;overflow-y:auto;border:1px solid var(--border);border-radius:8px;background:#fff;margin-bottom:12px;">
        ${rowsHtml}
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button type="button" class="btn btn-primary" onclick="StudentsMod.executeBulkConfirmLetters()">
          <span class="material-icons-round" style="font-size:16px;">print</span> Print Letters (2/A4)
        </button>
      </div>
    `, "540px");
  },

  async executeBulkConfirmLetters() {
    if (!window.YouNexConfirmLetter || typeof window.YouNexConfirmLetter.printLetters !== "function") {
      EduSaaS.toast("Confirmation Letter engine load ho raha hai...");
      return false;
    }
    const source = this._bulkLetterSource || "students";
    const batchVal = this._bulkLetterBatch || "ALL";
    const list = this._getBulkLetterCandidates(source, batchVal);
    const checked = new Set(Array.from(document.querySelectorAll(".yn-cl-bulk-chk:checked")).map(el => el.value));
    const selected = list.filter(s => checked.has(String(s.id || s.onlineRefNo || "")));
    if (!selected.length) {
      EduSaaS.toast("Kam se kam 1 student select karein");
      return false;
    }
    const mode = document.querySelector("input[name='clBulkMode']:checked")?.value || "bulk";
    const meta = this._getConfirmLetterMeta("");
    EduSaaS.closeModal();
    return await window.YouNexConfirmLetter.printLetters(selected, mode, meta, `Confirm_Letters_${selected.length}_Students`);
  },

  async save(options = {}) {
    if (!EduSaaS.canWrite()) return;
    const editId = document.getElementById("smId").value.trim();
    const existingStu = editId ? (EduSaaS.data.students || {})[editId] : null;
    const name = document.getElementById("smName").value.trim();
    const mobile = document.getElementById("smMobile").value.trim();
    const email = (document.getElementById("smEmail")?.value || "").trim().toLowerCase();
    if (!name || !mobile) return EduSaaS.toast("Name aur Mobile zaroori hain");
    if (email && window.YouNexOtp && !window.YouNexOtp.isValidEmail(email)) {
      return EduSaaS.toast("Valid Email ID dalein ya blank chhodein");
    }

    const selectedCourseForRoll = document.getElementById("smCourse")?.value || "General";
    const admNo = document.getElementById("smRoll").value.trim() || EduSaaS.generateRollNo(selectedCourseForRoll);
    const duplicate = (window.YouNexAdmissionHelpers && typeof window.YouNexAdmissionHelpers.findDuplicateRollInCourse === "function")
      ? window.YouNexAdmissionHelpers.findDuplicateRollInCourse(EduSaaS.data.students || {}, admNo, selectedCourseForRoll, editId)
      : Object.values(EduSaaS.data.students || {}).find(
          s => s.id !== editId
            && String(s.course || "").trim().toLowerCase() === String(selectedCourseForRoll || "").trim().toLowerCase()
            && String(s.admNo ?? "").trim() === admNo
        );
    if (duplicate) {
      return EduSaaS.toast(`Roll No "${admNo}" is course (${selectedCourseForRoll}) me pehle se ${duplicate.name} ko assigned hai`);
    }

    const oldPhotoUrl = document.getElementById("smExistingPhoto")?.value || "";
    const oldPhotoPublicId = document.getElementById("smExistingPhotoPublicId")?.value || "";
    let photoUrl = oldPhotoUrl;
    let photoPublicId = oldPhotoPublicId;
    let replacedOldPhoto = false;
    const fileInp = document.getElementById("smPhoto");
    if (fileInp && fileInp.files && fileInp.files[0]) {
      EduSaaS.toast("Compressing photo (≤5KB) & uploading...");
      const upMeta = typeof EduSaaS.uploadStudentPhoto === "function"
        ? await EduSaaS.uploadStudentPhoto(fileInp.files[0])
        : { url: await EduSaaS.uploadImage(fileInp.files[0], true, { maxDim: 220, targetKB: 5 }), publicId: "" };
      photoUrl = upMeta.url || "";
      photoPublicId = upMeta.publicId || (window.YouNexDB?.extractCloudinaryPublicId ? window.YouNexDB.extractCloudinaryPublicId(photoUrl) : "");
      if (oldPhotoUrl && oldPhotoUrl !== photoUrl) {
        replacedOldPhoto = true;
      }
    }

    const id = editId || "STU_" + Date.now();
    const appliedCouponCode = (document.getElementById("smCoupon")?.value || "").trim();
    const prevCouponCode = existingStu ? (existingStu.couponCode || "") : "";
    const onlineRefNo = (document.getElementById("smOnlineRefNo")?.value || "").trim();
    const emailVerified = document.getElementById("smEmailVerFlag")?.value === "1";
    const totalFee = Number(document.getElementById("smFee").value || 0);
    const discount = Number(document.getElementById("smDiscount").value || 0);
    const netFee = Math.max(0, totalFee - discount);
    const course = document.getElementById("smCourse").value;
    const batch = document.getElementById("smBatch").value;
    const today = EduSaaS.today();

    const rawPwd = document.getElementById("smPwd")?.value || "";
    if (rawPwd && rawPwd.length < 6) {
      return EduSaaS.toast("Student App Password kam se kam 6 characters ka hona chahiye.");
    }
    let passwordHash = existingStu ? (existingStu.passwordHash || "") : "";
    if (rawPwd && window.YouNexAuth) {
      passwordHash = await window.YouNexAuth.hashPassword(rawPwd);
    }

    const appAccessVal = document.getElementById("smAppAccess").value;
    const stuStatus = existingStu?.status || "Active";
    const fatherVal = document.getElementById("smFather").value.trim();
    const motherVal = (document.getElementById("smMother")?.value || "").trim();
    const addressVal = (document.getElementById("smAddress")?.value || "").trim();
    const genderVal = document.getElementById("smGender").value;
    const dobVal = document.getElementById("smDob")?.value || "";
    const parentMobVal = document.getElementById("smParentMob").value.trim();
    const selectedSubjects = this.getModalSelectedSubjects();
    const subjectsStr = selectedSubjects.join(", ");

    const savedStudentRecord = {
      ...(existingStu || {}),
      id,
      admNo,
      onlineRefNo: onlineRefNo || existingStu?.onlineRefNo || "",
      name,
      mobile,
      email,
      emailVerified,
      parentMobile: parentMobVal,
      father: fatherVal,
      mother: motherVal,
      address: addressVal,
      gender: genderVal,
      course,
      batch,
      selectedSubjects,
      subjects: subjectsStr,
      branch: document.getElementById("smBranch")?.value || "Main Branch",
      admDate: existingStu?.admDate || today,
      totalFee,
      discount,
      couponCode: appliedCouponCode,
      nextFeeDueDate: document.getElementById("smDueDate")?.value || "",
      dob: dobVal,
      paidFee: existingStu ? Number(existingStu.paidFee || 0) : 0,
      status: stuStatus,
      appAccess: appAccessVal,
      passwordHash,
      photoUrl,
      photoPublicId
    };

    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students/${id}`).set(savedStudentRecord);

    // Auto-delete previous Cloudinary photo when replaced so storage never fills up
    if (replacedOldPhoto && window.YouNexDB && typeof window.YouNexDB.deleteCloudinaryAsset === "function") {
      const oldAssetRef = oldPhotoPublicId || oldPhotoUrl;
      if (oldAssetRef) {
        window.YouNexDB.deleteCloudinaryAsset(oldAssetRef, {
          tenantId: EduSaaS.session.tenantId,
          isDemo: Boolean(EduSaaS.isDemo)
        }).catch(() => {});
      }
    }

    if (window.YouNexAuth) {
      const prevEmail = existingStu && existingStu.email ? String(existingStu.email).trim().toLowerCase() : "";
      if (prevEmail && prevEmail !== email) {
        await window.YouNexAuth.unregisterAccount({
          email: prevEmail,
          tenantId: EduSaaS.session.tenantId,
          portal: "student",
          accountId: id
        });
      }
      if (email && window.YouNexAuth.isValidEmail(email)) {
        const isInactive = stuStatus === "Archived" || stuStatus === "Inactive" || appAccessVal === "Disabled";
        await window.YouNexAuth.registerAccount({
          email,
          tenantId: EduSaaS.session.tenantId,
          coachingName: EduSaaS.tenantMeta?.name || EduSaaS.session.tenantId,
          portal: "student",
          role: "Student",
          accountId: id,
          name,
          admNo,
          status: isInactive ? "Inactive" : "Active"
        });
      }
    }

    if (appliedCouponCode && appliedCouponCode !== prevCouponCode && window.CouponsMod) {
      CouponsMod.incrementUsage(appliedCouponCode);
    }

    const prefillEnqId = document.getElementById("smPrefillEnqId")?.value;
    if (prefillEnqId) {
      await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/enquiries/${prefillEnqId}/status`).set("Converted");
    }

    if (onlineRefNo && !editId) {
      await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/onlineAdmissions/${onlineRefNo}`).update({
        status: "Approved",
        assignedRollNo: admNo,
        assignedBatch: batch,
        course,
        selectedSubjects,
        subjects: subjectsStr,
        photoUrl,
        photoPublicId,
        studentId: id,
        approvedDate: today,
        approvedAt: Date.now(),
        adminRemark: `Approved & allotted Roll No ${admNo}`
      });
    }

    // Auto-send Admission Confirmed + Official PDF Slip Email (or Student Updated email on edit)
    let emailToast = "";
    const shouldSendMail = !editId && email && (document.getElementById("smSendConfirmEmail")?.checked !== false);
    if (shouldSendMail && window.YouNexOtp && typeof window.YouNexOtp.sendNotificationEmail === "function") {
      const mRes = await window.YouNexOtp.sendNotificationEmail({
        email,
        template: "admission_approved",
        instituteName: EduSaaS.tenantMeta?.name || EduSaaS.session?.coachingName || "",
        data: {
          refNo: onlineRefNo || ("ROLL-" + admNo),
          rollNo: admNo,
          tenantId: EduSaaS.session?.tenantId || "",
          studentName: name,
          photoUrl: photoUrl || "",
          father: fatherVal,
          mother: motherVal,
          mobile,
          dob: dobVal,
          gender: genderVal,
          address: addressVal,
          course,
          batch,
          date: today,
          city: EduSaaS.tenantMeta?.city || "",
          helpline: EduSaaS.tenantMeta?.mobile || "",
          feeSummary: `Net Payable ₹${netFee.toLocaleString("en-IN")}${discount > 0 ? ` (Discount ₹${discount.toLocaleString("en-IN")})` : ""}`,
          trackerUrl: this.buildInstituteTrackerUrl(onlineRefNo || admNo),
          loginUrl: this.buildStudentAppUrl()
        }
      });
      if (mRes && mRes.sent) {
        emailToast = ` • Confirmation Email${mRes.pdfAttached ? " + Official PDF" : ""} sent to ${mRes.maskedEmail || email}`;
      } else {
        emailToast = ` • Email fail: ${(mRes && mRes.error) || "Delivery error"}`;
      }
    } else if (!editId && !email) {
      emailToast = " (Email ID blank tha — Confirmation PDF skip hua)";
    } else if (editId && email && existingStu && window.YouNexOtp && typeof window.YouNexOtp.sendNotificationEmail === "function") {
      const updatedFields = [];
      if (existingStu.name !== name) updatedFields.push("Name");
      if (existingStu.admNo !== admNo) updatedFields.push("Roll No");
      if (existingStu.course !== course) updatedFields.push("Course");
      if (existingStu.batch !== batch) updatedFields.push("Batch");
      if (existingStu.mobile !== mobile) updatedFields.push("Mobile");
      if ((existingStu.father || "") !== fatherVal) updatedFields.push("Father's Name");
      if ((existingStu.address || "") !== addressVal) updatedFields.push("Address");
      if (updatedFields.length) {
        window.YouNexOtp.sendNotificationEmail({
          email,
          template: "student_updated",
          instituteName: EduSaaS.tenantMeta?.name || EduSaaS.session?.coachingName || "",
          data: {
            studentName: name,
            rollNo: admNo,
            course,
            batch,
            date: today,
            changesSummary: `Updated fields: ${updatedFields.join(", ")}`,
            loginUrl: this.buildStudentAppUrl()
          }
        }).then(r => {
          if (r && !r.sent) EduSaaS.toast(`Profile update email fail: ${r.error || "Delivery error"}`);
        }).catch(() => {});
      }
    }

    EduSaaS.syncCountsToSuperAdmin();
    EduSaaS.log(editId ? "STUDENT_UPDATED" : (onlineRefNo ? "ONLINE_ADMISSION_APPROVED" : "STUDENT_ADMITTED"), `${name} (Roll No: ${admNo})`);
    EduSaaS.closeModal();
    EduSaaS.toast((editId ? `Updated ${name} (Roll No: ${admNo})` : `Admitted with Roll No: ${admNo}`) + emailToast);
    if (options && options.downloadForm) {
      await this.downloadPhysicalFormPdf(savedStudentRecord);
    }
    if (!editId) {
      this.openAdmissionApprovedDialog(savedStudentRecord);
    }
  },

  async resendRollNoEmail(refNo) {
    const adm = (EduSaaS.data.onlineAdmissions || {})[refNo];
    if (!adm || !adm.email) return EduSaaS.toast("Student email available nahi hai");
    if (!window.YouNexOtp || typeof window.YouNexOtp.sendNotificationEmail !== "function") {
      return EduSaaS.toast("Email mailer loaded nahi hai");
    }
    const stu = adm.studentId ? (EduSaaS.data.students || {})[adm.studentId] : null;
    const rollNo = stu?.admNo || adm.assignedRollNo || "";
    const netFee = stu ? Math.max(0, Number(stu.totalFee || 0) - Number(stu.discount || 0)) : Number(adm.finalFee || 0);
    const res = await window.YouNexOtp.sendNotificationEmail({
      email: stu?.email || adm.email,
      template: "admission_approved",
      instituteName: EduSaaS.tenantMeta?.name || EduSaaS.session?.coachingName || "",
      data: {
        refNo: adm.refNo || refNo,
        rollNo,
        tenantId: EduSaaS.session?.tenantId || "",
        studentName: stu?.name || adm.name,
        photoUrl: stu?.photoUrl || adm.photoUrl || "",
        father: stu?.father || adm.father || "",
        mother: stu?.mother || adm.mother || "",
        mobile: stu?.mobile || adm.mobile || "",
        dob: stu?.dob || adm.dob || "",
        gender: stu?.gender || adm.gender || "",
        address: stu?.address || adm.address || adm.city || "",
        course: stu?.course || adm.course,
        batch: stu?.batch || adm.assignedBatch || adm.preferredBatch,
        date: stu?.admDate || adm.approvedDate || EduSaaS.today(),
        city: EduSaaS.tenantMeta?.city || "",
        helpline: EduSaaS.tenantMeta?.mobile || "",
        feeSummary: netFee > 0 ? `Net Payable ₹${netFee.toLocaleString("en-IN")}` : "",
        trackerUrl: this.buildInstituteTrackerUrl(adm.refNo || refNo),
        loginUrl: this.buildStudentAppUrl()
      }
    });
    if (res && res.sent) {
      EduSaaS.toast(`Confirmation email${res.pdfAttached ? " + Official PDF" : ""} resent to ${res.maskedEmail || adm.email}`);
    } else {
      EduSaaS.toast(res?.error || "Email send nahi ho saka — Super Admin me Apps Script v4.0 check karein");
    }
  },

  openRejectAdmissionModal(refNo) {
    if (!EduSaaS.canWrite()) return;
    const adm = (EduSaaS.data.onlineAdmissions || {})[refNo];
    if (!adm) return;
    EduSaaS.modal(`Reject Online Admission — ${refNo}`, `
      <p style="font-size:13px;color:var(--muted);margin-bottom:10px;">
        Student <b>${EduSaaS.esc(adm.name)}</b> (${EduSaaS.esc(adm.course)}) ki online admission reject karne ka reason likhein. Ye student ke tracker aur email par dikhega.
      </p>
      <div class="form-group">
        <label>Rejection Remark / Reason *</label>
        <textarea class="input" id="rejAdmRemark" placeholder="e.g. Batch seats full / Incomplete details — please contact office"></textarea>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-danger" onclick="StudentsMod.confirmRejectAdmission('${EduSaaS.esc(refNo)}')">Confirm Reject</button>
      </div>
    `, "460px");
  },

  async confirmRejectAdmission(refNo) {
    if (!EduSaaS.canWrite()) return;
    const adm = (EduSaaS.data.onlineAdmissions || {})[refNo];
    if (!adm) return;
    const remark = (document.getElementById("rejAdmRemark")?.value || "").trim() || "Please contact coaching office for details.";

    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/onlineAdmissions/${refNo}`).update({
      status: "Rejected",
      adminRemark: remark,
      rejectedDate: EduSaaS.today(),
      rejectedAt: Date.now()
    });
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/enquiries/${refNo}/status`).set("Closed");

    let rejMailNote = "";
    if (adm.email && window.YouNexOtp && typeof window.YouNexOtp.sendNotificationEmail === "function") {
      const rRes = await window.YouNexOtp.sendNotificationEmail({
        email: adm.email,
        template: "admission_rejected",
        instituteName: EduSaaS.tenantMeta?.name || EduSaaS.session?.coachingName || "",
        data: {
          refNo,
          studentName: adm.name,
          course: adm.course,
          remark,
          trackerUrl: this.buildInstituteTrackerUrl(refNo)
        }
      });
      rejMailNote = (rRes && rRes.sent) ? " • Email sent!" : ` • Email fail: ${(rRes && rRes.error) || "Error"}`;
    }

    EduSaaS.log("ONLINE_ADMISSION_REJECTED", `${refNo} (${adm.name})`);
    EduSaaS.closeModal();
    EduSaaS.toast(`Application ${refNo} rejected` + rejMailNote);
  },

  async approveCorrection(corId) {
    if (!EduSaaS.canWrite()) return;
    const cor = (EduSaaS.data.correctionRequests || {})[corId];
    if (!cor) return EduSaaS.toast("Correction request nahi mili");
    if (cor.status !== "Pending") return EduSaaS.toast(`Already ${cor.status}`);

    const tid = EduSaaS.session.tenantId;
    const changes = cor.changes || {};
    const stuUpdates = {};
    const admUpdates = {};

    const allowedFields = ["name", "mobile", "email", "parentMobile", "father", "mother", "gender", "dob", "course", "batch", "subjects", "address", "photoUrl", "photoPublicId"];
    allowedFields.forEach((key) => {
      if (changes[key] && typeof changes[key].next !== "undefined") {
        const val = String(changes[key].next);
        stuUpdates[key] = val;
        if (key === "subjects") {
          const parsedSubs = this.parseSelectedSubjects(val);
          stuUpdates.selectedSubjects = parsedSubs;
          admUpdates.subjects = val;
          admUpdates.selectedSubjects = parsedSubs;
        } else if (key === "batch") {
          admUpdates.preferredBatch = val;
          admUpdates.assignedBatch = val;
        } else if (key === "address") {
          admUpdates.address = val;
          admUpdates.city = val;
        } else {
          admUpdates[key] = val;
        }
      }
    });

    // Apply to active student record if linked
    let targetStuId = cor.studentId || "";
    if (!targetStuId && cor.rollNo) {
      const found = Object.values(EduSaaS.data.students || {}).find(s => String(s.admNo || "") === String(cor.rollNo));
      if (found) targetStuId = found.id;
    }
    let oldReplacedPhotoRef = "";
    if (targetStuId && (EduSaaS.data.students || {})[targetStuId] && Object.keys(stuUpdates).length) {
      const prevStu = (EduSaaS.data.students || {})[targetStuId];
      if (stuUpdates.photoUrl && prevStu.photoUrl && prevStu.photoUrl !== stuUpdates.photoUrl) {
        oldReplacedPhotoRef = prevStu.photoPublicId || prevStu.photoUrl;
      }
      await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/students/${targetStuId}`).update(stuUpdates);
      if (oldReplacedPhotoRef && window.YouNexDB && typeof window.YouNexDB.deleteCloudinaryAsset === "function") {
        window.YouNexDB.deleteCloudinaryAsset(oldReplacedPhotoRef, {
          tenantId: tid,
          isDemo: Boolean(EduSaaS.isDemo)
        }).catch(() => {});
      }
      if (window.YouNexAuth && (stuUpdates.email || stuUpdates.name)) {
        const oldEm = String(prevStu.email || "").trim().toLowerCase();
        const newEm = String(stuUpdates.email || prevStu.email || "").trim().toLowerCase();
        if (oldEm && oldEm !== newEm) {
          await window.YouNexAuth.unregisterAccount({ email: oldEm, tenantId: tid, portal: "student", accountId: targetStuId });
        }
        if (newEm && window.YouNexAuth.isValidEmail(newEm)) {
          const isInactive = prevStu.status === "Archived" || prevStu.status === "Inactive" || prevStu.appAccess === "Disabled";
          await window.YouNexAuth.registerAccount({
            email: newEm,
            tenantId: tid,
            coachingName: EduSaaS.tenantMeta?.name || tid,
            portal: "student",
            role: "Student",
            accountId: targetStuId,
            name: stuUpdates.name || prevStu.name || "Student",
            admNo: prevStu.admNo || "",
            status: isInactive ? "Inactive" : "Active"
          });
        }
      }
    }

    // Apply to onlineAdmissions record if linked
    if (cor.refNo && (EduSaaS.data.onlineAdmissions || {})[cor.refNo] && Object.keys(admUpdates).length) {
      await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/onlineAdmissions/${cor.refNo}`).update(admUpdates);
    }

    const resolvedDate = EduSaaS.today();
    const approveRemark = "Approved & applied to official student record";
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/correctionRequests/${corId}`).update({
      status: "Approved",
      adminRemark: approveRemark,
      resolvedDate,
      resolvedAt: Date.now()
    });

    const targetEmail = stuUpdates.email || cor.email || "";
    const changedLabels = Object.keys(changes).map(k => this.COR_LABELS[k] || k).join(", ");
    let corMailNote = "";
    if (targetEmail && window.YouNexOtp && typeof window.YouNexOtp.sendNotificationEmail === "function") {
      const linkedStu = targetStuId ? (EduSaaS.data.students || {})[targetStuId] : null;
      const cRes = await window.YouNexOtp.sendNotificationEmail({
        email: targetEmail,
        template: "correction_approved",
        instituteName: EduSaaS.tenantMeta?.name || EduSaaS.session?.coachingName || "",
        data: {
          corId,
          refNo: cor.refNo || cor.rollNo,
          rollNo: cor.rollNo || linkedStu?.admNo || "",
          studentName: stuUpdates.name || cor.studentName,
          photoUrl: stuUpdates.photoUrl || linkedStu?.photoUrl || "",
          changesSummary: changedLabels,
          remark: approveRemark,
          date: resolvedDate,
          city: EduSaaS.tenantMeta?.city || "",
          helpline: EduSaaS.tenantMeta?.mobile || "",
          trackerUrl: this.buildInstituteTrackerUrl(corId)
        }
      });
      if (cRes && cRes.sent) corMailNote = cRes.pdfAttached ? " • Confirmation PDF emailed!" : " • Email sent!";
      else corMailNote = ` • Email fail: ${(cRes && cRes.error) || "Delivery error"}`;
    } else if (!targetEmail) {
      corMailNote = " (Student ka Email ID save nahi tha)";
    }

    EduSaaS.log("CORRECTION_APPROVED", `${corId} (${cor.studentName})`);
    EduSaaS.toast(`Correction ${corId} approved & applied!` + corMailNote);
  },

  openRejectCorrectionModal(corId) {
    if (!EduSaaS.canWrite()) return;
    const cor = (EduSaaS.data.correctionRequests || {})[corId];
    if (!cor) return;
    EduSaaS.modal(`Reject Correction Request — ${corId}`, `
      <div class="form-group">
        <label>Rejection Reason / Note</label>
        <textarea class="input" id="rejCorRemark" placeholder="e.g. Supporting ID proof required at office"></textarea>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-danger" onclick="StudentsMod.confirmRejectCorrection('${EduSaaS.esc(corId)}')">Confirm Reject</button>
      </div>
    `, "440px");
  },

  async confirmRejectCorrection(corId) {
    if (!EduSaaS.canWrite()) return;
    const cor = (EduSaaS.data.correctionRequests || {})[corId];
    const remark = (document.getElementById("rejCorRemark")?.value || "").trim() || "Rejected by Coaching Admin";
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/correctionRequests/${corId}`).update({
      status: "Rejected",
      adminRemark: remark,
      resolvedDate: EduSaaS.today(),
      resolvedAt: Date.now()
    });
    let corRejNote = "";
    if (cor && cor.email && window.YouNexOtp && typeof window.YouNexOtp.sendNotificationEmail === "function") {
      const changedLabels = Object.keys(cor.changes || {}).map(k => this.COR_LABELS[k] || k).join(", ");
      const crRes = await window.YouNexOtp.sendNotificationEmail({
        email: cor.email,
        template: "correction_rejected",
        instituteName: EduSaaS.tenantMeta?.name || EduSaaS.session?.coachingName || "",
        data: {
          corId,
          refNo: cor.refNo || cor.rollNo,
          studentName: cor.studentName,
          changesSummary: changedLabels,
          remark,
          trackerUrl: this.buildInstituteTrackerUrl(corId)
        }
      });
      corRejNote = (crRes && crRes.sent) ? " • Email sent!" : ` • Email fail: ${(crRes && crRes.error) || "Error"}`;
    }
    EduSaaS.log("CORRECTION_REJECTED", corId);
    EduSaaS.closeModal();
    EduSaaS.toast(`Correction ${corId} rejected` + corRejNote);
  },

  toggleStatus(id, nextStatus) {
    if (!EduSaaS.canWrite()) return;
    if (nextStatus === "Active") {
      const activeCnt = Object.values(EduSaaS.data.students || {}).filter(s => s.status === "Active").length;
      const limit = EduSaaS.getStudentLimit();
      if (activeCnt >= limit) return EduSaaS.toast(`Student Limit Reached (${activeCnt}/${limit})`);
    }
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students/${id}/status`).set(nextStatus).then(() => {
      const st = (EduSaaS.data.students || {})[id];
      if (st && st.email && window.YouNexAuth) {
        const isInactive = nextStatus === "Archived" || nextStatus === "Inactive" || st.appAccess === "Disabled";
        window.YouNexAuth.registerAccount({
          email: st.email,
          tenantId: EduSaaS.session.tenantId,
          coachingName: EduSaaS.tenantMeta?.name || EduSaaS.session.tenantId,
          portal: "student",
          role: "Student",
          accountId: id,
          name: st.name || "Student",
          admNo: st.admNo || "",
          status: isInactive ? "Inactive" : "Active"
        }).catch(() => {});
      }
      EduSaaS.syncCountsToSuperAdmin();
      EduSaaS.log("STUDENT_STATUS", `${id} -> ${nextStatus}`);
      EduSaaS.toast(nextStatus === "Active" ? "Student restored!" : "Student archived");
    });
  },

  toggleAppAccess(id, nextState) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students/${id}/appAccess`).set(nextState).then(() => {
      const st = (EduSaaS.data.students || {})[id];
      if (st && st.email && window.YouNexAuth) {
        const isInactive = st.status === "Archived" || st.status === "Inactive" || nextState === "Disabled";
        window.YouNexAuth.registerAccount({
          email: st.email,
          tenantId: EduSaaS.session.tenantId,
          coachingName: EduSaaS.tenantMeta?.name || EduSaaS.session.tenantId,
          portal: "student",
          role: "Student",
          accountId: id,
          name: st.name || "Student",
          admNo: st.admNo || "",
          status: isInactive ? "Inactive" : "Active"
        }).catch(() => {});
      }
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

    const toNotify = list.filter(s => String(s.email || "").trim());
    const noEmailCnt = list.length - toNotify.length;
    if (toNotify.length && window.YouNexOtp && typeof window.YouNexOtp.sendBatchNotifications === "function") {
      const instName = EduSaaS.session?.coachingName || EduSaaS.tenantMeta?.name || "Coaching Institute";
      const loginUrl = this.buildStudentAppUrl();
      const today = EduSaaS.formatDMY(EduSaaS.today());
      window.YouNexOtp.sendBatchNotifications(toNotify.map(s => ({
        email: s.email,
        template: "student_updated",
        instituteName: instName,
        data: {
          studentName: s.name,
          rollNo: s.admNo || "",
          course: targetBatch?.course || s.course || "",
          batch: toB,
          date: today,
          changesSummary: `Promoted from ${fromB} to ${toB}`,
          loginUrl
        }
      }))).then(r => {
        const parts = [`Promotion Emails Sent: ${r.sentCount}/${r.total}`];
        if (r.failedCount) parts.push(`Failed: ${r.failedCount}${r.error ? ` (${r.error})` : ""}`);
        if (noEmailCnt) parts.push(`${noEmailCnt} ka Email ID missing`);
        EduSaaS.toast(parts.join(" · "));
      }).catch(() => {});
    }
  },

  openRenumberModal() {
    if (!EduSaaS.canWrite()) return;
    const students = Object.values(EduSaaS.data.students || {});
    if (!students.length) return EduSaaS.toast("Koi student nahi hai");

    EduSaaS.modal("Course-Wise Serial Roll No Reset (1, 2, 3...)", `
      <p style="font-size:13px;color:var(--muted);margin-bottom:14px;">
        Sabhi <b>${students.length}</b> students ke Roll Number unke course ke andar admission order ke hisaab se har course me <b>1, 2, 3...</b> (new serial) set ho jayenge.
      </p>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="StudentsMod.renumberSerial()">Confirm Course-Wise Serial</button>
      </div>
    `, "440px");
  },

  async renumberSerial() {
    const res = (window.YouNexAdmissionHelpers && typeof window.YouNexAdmissionHelpers.buildCourseSerialRenumberUpdates === "function")
      ? window.YouNexAdmissionHelpers.buildCourseSerialRenumberUpdates(EduSaaS.data.students || {})
      : (() => {
          const all = Object.values(EduSaaS.data.students || {});
          const groups = new Map();
          all.forEach((s) => {
            if (!s || !s.id) return;
            const key = String(s.course || "").trim().toLowerCase() || "__default__";
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(s);
          });
          const updates = {};
          let totalCount = 0;
          groups.forEach((arr) => {
            arr.sort((a, b) => {
              const aDate = String(a.admDate || "");
              const bDate = String(b.admDate || "");
              if (aDate !== bDate) return aDate.localeCompare(bDate);
              return String(a.id || "").localeCompare(String(b.id || ""), undefined, { numeric: true });
            });
            arr.forEach((s, idx) => { updates[`${s.id}/admNo`] = String(idx + 1); totalCount++; });
          });
          return { updates, courseCounts: {}, totalCount };
        })();

    if (Object.keys(res.updates).length) {
      await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students`).update(res.updates);
      const coursesNum = Object.keys(res.courseCounts || {}).length;
      EduSaaS.log("ROLL_SERIAL_RESET", `Assigned course-wise serial roll numbers across ${coursesNum || 1} course(s) (${res.totalCount} students)`);
      EduSaaS.toast(`Har course me Roll Numbers 1 se serial wise set ho gaye (${res.totalCount} students)`);
    }
    EduSaaS.closeModal();
  },

  exportCSV() {
    const list = Object.values(EduSaaS.data.students || {})
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
    const rows = list.map(s => {
      const net = Math.max(0, Number(s.totalFee || 0) - Number(s.discount || 0));
      const due = Math.max(0, net - Number(s.paidFee || 0));
      return [s.admNo, s.name, s.email || "", s.gender || "Male", s.dob || "", s.father || "", s.mother || "", s.mobile, s.parentMobile || "", s.address || "", s.course, s.batch, s.admDate, s.totalFee || 0, s.discount || 0, s.paidFee || 0, due, s.nextFeeDueDate || "", s.status, s.appAccess || "Enabled"];
    });
    EduSaaS.downloadCSV(`students_${EduSaaS.today()}.csv`, ["Roll No","Name","Email","Gender","DOB","Father","Mother","Mobile","Parent Mobile","Address","Course","Batch","Adm Date","Total Fee","Discount","Paid","Due","Next Due Date","Status","App Access"], rows);
  },

  downloadSampleImportCSV() {
    const courses = Object.values(EduSaaS.data.courses || {});
    const batches = Object.values(EduSaaS.data.batches || {});
    const defCourse = courses[0]?.name || "Class 12th Science";
    const defBatch = batches[0]?.name || "Morning Batch";
    EduSaaS.downloadCSV("students_import_template.csv",
      ["Name", "Mobile", "Email", "Parent Mobile", "Father", "Mother", "Gender", "DOB", "Address", "Course", "Batch", "Total Fee", "Discount", "Next Due Date"],
      [
        ["Rahul Kumar", "9876543210", "rahul@gmail.com", "9876543211", "Suresh Kumar", "Sunita Devi", "Male", "2008-05-14", "Patna", defCourse, defBatch, "6000", "0", EduSaaS.today()],
        ["Priya Sharma", "9876543220", "priya@gmail.com", "9876543221", "Manoj Sharma", "Meena Sharma", "Female", "2008-09-22", "Gaya", defCourse, defBatch, "6000", "500", EduSaaS.today()]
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
      const idxEmail = col(["email", "mail"]);
      const idxPMob = col(["parent"]);
      const idxFather = col(["father"]);
      const idxMother = col(["mother"]);
      const idxGender = col(["gender"]);
      const idxDob = col(["dob", "birth"]);
      const idxAddress = col(["address", "city"]);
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

      const nextRollByCourse = {};
      const getNextCourseRoll = (courseName) => {
        const key = String(courseName || "").trim().toLowerCase() || "__default__";
        if (nextRollByCourse[key] === undefined) {
          nextRollByCourse[key] = Number(EduSaaS.generateRollNo(courseName)) || 1;
        }
        const assigned = String(nextRollByCourse[key]);
        nextRollByCourse[key]++;
        return assigned;
      };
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
          admNo: getNextCourseRoll(course),
          name,
          mobile,
          email: idxEmail >= 0 ? (cols[idxEmail] || "").trim().toLowerCase() : "",
          parentMobile: idxPMob >= 0 ? (cols[idxPMob] || "") : "",
          father: idxFather >= 0 ? (cols[idxFather] || "") : "",
          mother: idxMother >= 0 ? (cols[idxMother] || "") : "",
          address: idxAddress >= 0 ? (cols[idxAddress] || "") : "",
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
  },

  renderOnlineAdmissionsTab(app) {
    const allAdm = Object.values(app.data.onlineAdmissions || {})
      .sort((a, b) => Number(b.ts || b.submittedAt || 0) - Number(a.ts || a.submittedAt || 0));
    const list = allAdm
      .filter(a => this.admStatusFilter === "ALL" || (a.status || "Pending Approval") === this.admStatusFilter)
      .filter(a => `${a.refNo || a.id} ${a.name} ${a.mobile} ${a.email || ""} ${a.father || ""} ${a.course || ""}`.toLowerCase().includes(this.search));

    return `
      <div class="toolbar">
        <input class="input" placeholder="Search Ref No, name, email, mobile..." value="${app.esc(this.search)}"
          oninput="StudentsMod.search=this.value.toLowerCase();EduSaaS.renderAll()" style="flex:1;min-width:180px;" />
        <select onchange="StudentsMod.admStatusFilter=this.value;EduSaaS.renderAll()">
          <option value="Pending Approval" ${this.admStatusFilter === "Pending Approval" ? "selected" : ""}>Pending Approval</option>
          <option value="Approved" ${this.admStatusFilter === "Approved" ? "selected" : ""}>Approved</option>
          <option value="Rejected" ${this.admStatusFilter === "Rejected" ? "selected" : ""}>Rejected</option>
          <option value="ALL" ${this.admStatusFilter === "ALL" ? "selected" : ""}>All Applications</option>
        </select>
        <button type="button" class="btn btn-outline btn-sm" onclick="StudentsMod.openBulkConfirmLetterModal('online')" title="Print 2 approved confirmation letters per A4 page">
          <span class="material-icons-round" style="font-size:15px;">print</span> Bulk Letters (2/A4)
        </button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Ref No &amp; Date</th>
              <th>Applicant Details</th>
              <th>Course &amp; Batch</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${list.map(a => {
              const refNo = a.refNo || a.id;
              const st = a.status || "Pending Approval";
              const badgeCls = st === "Approved" ? "b-paid" : (st === "Rejected" ? "b-due" : "b-active");
              return `
                <tr>
                  <td>
                    <b style="font-family:monospace;">${app.esc(refNo)}</b>
                    <div style="font-size:11px;color:var(--muted);">${app.esc(a.date || "")}</div>
                  </td>
                  <td>
                    <div class="person-cell">
                      <div class="avatar">${a.photoUrl ? `<img src="${app.esc(a.photoUrl)}"/>` : app.esc((a.name || "S")[0])}</div>
                      <div>
                        <b>${app.esc(a.name)}</b> <span style="font-size:10.5px;color:var(--muted);">(${app.esc(a.gender || "M")})</span>
                        <div style="font-size:11px;color:var(--muted);">F: ${app.esc(a.father || "-")}${a.mother ? " • M: " + app.esc(a.mother) : ""}</div>
                        <div style="font-size:11px;color:var(--muted);">${app.esc(a.mobile)} • ${app.esc(a.email || "No email")}${a.emailVerified ? ' <span style="color:#15803d;font-weight:700;">✓OTP</span>' : ""}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <b>${app.esc(a.course || "-")}</b>
                    <div style="font-size:11px;color:var(--muted);">${app.esc(a.assignedBatch || a.preferredBatch || "-")}</div>
                    ${(Array.isArray(a.selectedSubjects) && a.selectedSubjects.length) || a.subjects ? `<div style="font-size:11px;color:var(--primary);font-weight:600;margin-top:2px;">Subjects: ${app.esc(Array.isArray(a.selectedSubjects) ? a.selectedSubjects.join(", ") : a.subjects)}</div>` : ""}
                    ${a.couponCode ? `<div style="font-size:11px;color:#15803d;font-weight:600;">Coupon: ${app.esc(a.couponCode)}</div>` : ""}
                  </td>
                  <td>
                    <span class="badge ${badgeCls}">${app.esc(st)}</span>
                    ${a.assignedRollNo ? `<div style="font-size:11.5px;font-weight:700;color:#15803d;margin-top:3px;">Roll No: ${app.esc(a.assignedRollNo)}</div>` : ""}
                    ${a.adminRemark && st === "Rejected" ? `<div style="font-size:11px;color:#b91c1c;margin-top:2px;max-width:180px;">${app.esc(a.adminRemark)}</div>` : ""}
                  </td>
                  <td style="white-space:nowrap;">
                    ${st === "Pending Approval" ? `
                      <button class="btn btn-primary btn-sm" onclick="StudentsMod.openApproveOnlineAdmissionModal('${app.esc(refNo)}')">Approve &amp; Roll No</button>
                      <button class="btn btn-outline btn-sm" onclick="StudentsMod.openPhysicalFormModal('ADM:${app.esc(refNo)}')">Form PDF</button>
                      <button class="btn btn-danger btn-sm" onclick="StudentsMod.openRejectAdmissionModal('${app.esc(refNo)}')">Reject</button>
                    ` : st === "Approved" ? `
                      <button class="btn btn-primary btn-sm" onclick="StudentsMod.printConfirmLetter('${app.esc(a.studentId || ('ADM:' + refNo))}','single')">Letter</button>
                      <button class="btn btn-outline btn-sm" onclick="StudentsMod.openPhysicalFormModal('${app.esc(a.studentId || ('ADM:' + refNo))}')">Form PDF</button>
                      <button class="btn btn-outline btn-sm" onclick="StudentsMod.resendRollNoEmail('${app.esc(refNo)}')">Resend Email</button>
                    ` : `<span style="font-size:11.5px;color:var(--muted);">Closed</span>`}
                  </td>
                </tr>
              `;
            }).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:20px;">No online admission applications found</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  },

  renderCorrectionRequestsTab(app) {
    const allCor = Object.values(app.data.correctionRequests || {})
      .sort((a, b) => Number(b.ts || 0) - Number(a.ts || 0));
    const list = allCor
      .filter(c => this.corStatusFilter === "ALL" || (c.status || "Pending") === this.corStatusFilter)
      .filter(c => `${c.id} ${c.studentName || ""} ${c.refNo || ""} ${c.rollNo || ""} ${c.email || ""}`.toLowerCase().includes(this.search));

    return `
      <div class="toolbar">
        <input class="input" placeholder="Search Correction ID, student, ref no, roll no..." value="${app.esc(this.search)}"
          oninput="StudentsMod.search=this.value.toLowerCase();EduSaaS.renderAll()" style="flex:1;min-width:180px;" />
        <select onchange="StudentsMod.corStatusFilter=this.value;EduSaaS.renderAll()">
          <option value="Pending" ${this.corStatusFilter === "Pending" ? "selected" : ""}>Pending Review</option>
          <option value="Approved" ${this.corStatusFilter === "Approved" ? "selected" : ""}>Approved</option>
          <option value="Rejected" ${this.corStatusFilter === "Rejected" ? "selected" : ""}>Rejected</option>
          <option value="ALL" ${this.corStatusFilter === "ALL" ? "selected" : ""}>All Requests</option>
        </select>
      </div>
      <div style="display:flex;flex-direction:column;gap:12px;">
        ${list.map(c => {
          const st = c.status || "Pending";
          const badgeCls = st === "Approved" ? "b-paid" : (st === "Rejected" ? "b-due" : "b-active");
          const changes = c.changes || {};
          const keys = Object.keys(changes);
          return `
            <div style="border:1px solid var(--border);border-radius:10px;padding:14px 16px;background:var(--surface);">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
                <div>
                  <b style="font-family:monospace;">${app.esc(c.id)}</b> · <b>${app.esc(c.studentName || "Student")}</b>
                  <span style="font-size:12px;color:var(--muted);">
                    ${c.refNo ? " • Ref: " + app.esc(c.refNo) : ""}${c.rollNo ? " • Roll No: " + app.esc(c.rollNo) : ""}
                  </span>
                  <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">
                    ${app.esc(c.email || "-")}${c.emailVerified ? ' <span style="color:#15803d;font-weight:700;">✓ OTP Verified</span>' : ""} • Submitted: ${app.esc(c.date || "-")}
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span class="badge ${badgeCls}">${app.esc(st)}</span>
                  ${st === "Pending" ? `
                    <button class="btn btn-primary btn-sm" onclick="StudentsMod.approveCorrection('${app.esc(c.id)}')">Approve &amp; Apply</button>
                    <button class="btn btn-danger btn-sm" onclick="StudentsMod.openRejectCorrectionModal('${app.esc(c.id)}')">Reject</button>
                  ` : ""}
                </div>
              </div>
              <div style="font-size:12.5px;color:var(--text);margin-bottom:10px;">
                <b>Student Reason:</b> ${app.esc(c.reason || "-")}
              </div>
              <div style="background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:10px 12px;font-size:12.5px;">
                ${keys.map(k => {
                  const lbl = this.COR_LABELS[k] || k;
                  if (k === "photoUrl") {
                    return `<div style="display:flex;align-items:center;gap:10px;padding:4px 0;">
                      <b>${app.esc(lbl)}:</b>
                      ${changes[k].old ? `<img src="${app.esc(changes[k].old)}" style="width:36px;height:36px;border-radius:6px;object-fit:cover;opacity:.65;" />` : `<span style="color:var(--muted);">(None)</span>`}
                      <span>→</span>
                      ${changes[k].next ? `<img src="${app.esc(changes[k].next)}" style="width:40px;height:40px;border-radius:6px;object-fit:cover;border:2px solid #16a34a;" />` : `<span style="color:var(--muted);">(Removed)</span>`}
                    </div>`;
                  }
                  return `<div style="padding:4px 0;border-bottom:1px dashed var(--border);">
                    <b>${app.esc(lbl)}:</b>
                    <span style="color:#b91c1c;text-decoration:line-through;margin:0 4px;">${app.esc(changes[k].old || "(Empty)")}</span>
                    <span>→</span>
                    <span style="color:#15803d;font-weight:700;margin-left:4px;">${app.esc(changes[k].next || "(Empty)")}</span>
                  </div>`;
                }).join("")}
              </div>
              ${c.adminRemark ? `<div style="font-size:11.5px;color:var(--muted);margin-top:8px;"><b>Admin Remark:</b> ${app.esc(c.adminRemark)}</div>` : ""}
            </div>
          `;
        }).join("") || `<div style="text-align:center;color:var(--muted);padding:24px;">No form correction requests found</div>`}
      </div>
    `;
  },

  /* ---------------- STUDENT 360° PROFILE & PERFORMANCE VIEW ---------------- */
  _profileTab: "overview",
  _profileStuId: "",

  _collectStudent360Data(stuId) {
    const app = EduSaaS;
    const stu = (app.data.students || {})[stuId];
    if (!stu) return null;

    // 1. Attendance Summary + Monthly Breakdown
    let attPresent = 0, attLate = 0, attAbsent = 0, attHoliday = 0;
    const monthlyMap = {};
    const recentAtt = [];
    Object.entries(app.data.attendance || {}).forEach(([dt, dayObj]) => {
      Object.entries(dayObj || {}).forEach(([bName, bObj]) => {
        if (bObj && bObj[stuId]) {
          const st = bObj[stuId];
          const ym = String(dt).slice(0, 7);
          if (!monthlyMap[ym]) monthlyMap[ym] = { month: ym, present: 0, late: 0, absent: 0, holiday: 0, total: 0 };
          if (st === "Present") { attPresent++; monthlyMap[ym].present++; monthlyMap[ym].total++; }
          else if (st === "Late") { attLate++; monthlyMap[ym].late++; monthlyMap[ym].total++; }
          else if (st === "Absent") { attAbsent++; monthlyMap[ym].absent++; monthlyMap[ym].total++; }
          else if (st === "Holiday") { attHoliday++; monthlyMap[ym].holiday++; }
          recentAtt.push({ date: dt, batch: bName, status: st });
        }
      });
    });
    const attTotal = attPresent + attLate + attAbsent;
    const attPct = attTotal > 0 ? Math.round(((attPresent + attLate) / attTotal) * 100) : 0;
    const monthlyAtt = Object.values(monthlyMap).sort((a, b) => b.month.localeCompare(a.month));
    recentAtt.sort((a, b) => b.date.localeCompare(a.date));

    // 2. Unified Exam History (Offline/OMR Full Exams + Online CBT Tests)
    const examRecords = [];
    Object.values(app.data.fullExams || {}).forEach(ex => {
      const r = (ex.results || {})[stuId];
      const subSc = (ex.subjectiveScores || {})[stuId];
      if (!r && subSc === undefined) return;
      const objMarks = r ? Number(r.marks || r.score || 0) : 0;
      const subjMarks = subSc !== undefined && subSc !== null && subSc !== "" ? Number(subSc) : 0;
      const got = objMarks + subjMarks;
      const maxM = Math.max(1, Number(ex.totalMarks || (Number(ex.totalQuestions || 50) * Number(ex.marksPerQ || 1))));
      const pct = Math.max(0, Math.min(100, Math.round((got / maxM) * 100)));
      examRecords.push({
        title: ex.title || ex.name || "OMR Exam",
        subject: ex.subject || "",
        type: ex.examMode === "mixed" ? "Board Mixed" : "OMR Exam",
        date: ex.date || ex.createdAt || "",
        marks: got,
        maxMarks: maxM,
        pct,
        meta: r ? `Set ${r.set || "A"} · ✓${r.correct || 0} ✕${r.wrong || 0}` : "Subjective Score"
      });
    });

    const attempts = app.data.examAttempts || {};
    Object.values(app.data.mcqTests || {}).forEach(t => {
      const a = (attempts[t.id] || {})[stuId];
      if (!a) return;
      const got = Number(a.score ?? a.marks ?? 0);
      const qCnt = Array.isArray(t.questions) ? t.questions.length : Object.keys(t.questions || {}).length;
      const maxM = Math.max(1, Number(a.totalMarks || t.totalMarks || (qCnt * Number(t.defaultMarks || 2)) || 100));
      const pct = Math.max(0, Math.min(100, Math.round((got / maxM) * 100)));
      examRecords.push({
        title: t.title || "CBT Test",
        subject: t.batch || "",
        type: "CBT Online",
        date: a.submittedAt ? String(a.submittedAt).slice(0, 10) : (t.startAt ? String(t.startAt).slice(0, 10) : ""),
        marks: got,
        maxMarks: maxM,
        pct,
        meta: `✓${a.correct || 0} ✕${a.wrong || 0}`
      });
    });

    examRecords.sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
    const avgExamPct = examRecords.length
      ? Math.round(examRecords.reduce((s, r) => s + r.pct, 0) / examRecords.length)
      : 0;

    // 3. Fees, Receipts & EMI Schedule
    const netFee = Math.max(0, Number(stu.totalFee || 0) - Number(stu.discount || 0));
    const paidFee = Number(stu.paidFee || 0);
    const dueFee = Math.max(0, netFee - paidFee);
    const receipts = Object.values(app.data.feePayments || {})
      .filter(p => p.studentId === stuId)
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
    const emis = window.AttFeeMod && typeof AttFeeMod.getStudentInstallments === "function"
      ? AttFeeMod.getStudentInstallments(stuId)
      : [];

    // 4. Homework & Doubts count for this student
    const doubtsCount = Object.values(app.data.doubts || {}).filter(d => d.studentId === stuId).length;

    return {
      stu, attPresent, attLate, attAbsent, attTotal, attPct, monthlyAtt, recentAtt,
      examRecords, avgExamPct, netFee, paidFee, dueFee, receipts, emis, doubtsCount
    };
  },

  _buildExamTrendSvg(records) {
    if (!records || !records.length) {
      return `<div style="padding:20px;text-align:center;color:var(--muted);font-size:12.5px;border:1px dashed var(--border);border-radius:8px;">Abhi tak is student ka koi OMR ya CBT exam record nahi hai.</div>`;
    }
    const pts = records.slice(-10);
    const W = 540, H = 155, padL = 34, padR = 16, padT = 18, padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const coords = pts.map((r, i) => {
      const x = pts.length === 1 ? padL + plotW / 2 : padL + (i / (pts.length - 1)) * plotW;
      const y = padT + plotH - (Math.max(0, Math.min(100, r.pct)) / 100) * plotH;
      return { x, y, r };
    });
    const poly = coords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
    const area = `${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} ${poly} ${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)}`;
    const yTicks = [0, 50, 100];

    return `
      <div style="border:1px solid var(--border);border-radius:8px;padding:10px 12px;background:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <div style="font-size:12px;font-weight:700;color:var(--text);">Exam Performance Trend (Last ${pts.length} Tests)</div>
          <div style="font-size:11px;color:var(--muted);font-variant-numeric:tabular-nums;">OMR + CBT Score %</div>
        </div>
        <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;overflow:visible;">
          ${yTicks.map(v => {
            const y = padT + plotH - (v / 100) * plotH;
            return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="${v === 0 ? '' : '3 3'}" />
              <text x="${padL - 6}" y="${y + 3}" text-anchor="end" font-size="9.5" fill="#64748b">${v}%</text>`;
          }).join("")}
          <polygon points="${area}" fill="rgba(37,99,235,0.09)" />
          ${coords.length > 1 ? `<polyline points="${poly}" fill="none" stroke="#2563eb" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />` : ""}
          ${coords.map(c => {
            const lbl = String(c.r.title || "Test").slice(0, 10);
            const col = c.r.pct >= 75 ? "#16a34a" : c.r.pct >= 45 ? "#2563eb" : "#dc2626";
            return `
              <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4" fill="#fff" stroke="${col}" stroke-width="2.2" />
              <text x="${c.x.toFixed(1)}" y="${(c.y - 8).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${col}">${c.r.pct}%</text>
              <text x="${c.x.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="9" fill="#64748b">${EduSaaS.esc(lbl)}</text>
            `;
          }).join("")}
        </svg>
      </div>
    `;
  },

  openStudentProfile360(stuId, tab = "overview") {
    this._profileStuId = stuId;
    this._profileTab = tab || "overview";
    const d = this._collectStudent360Data(stuId);
    if (!d) return EduSaaS.toast("Student record nahi mila");
    const { stu } = d;
    const pPhone = (stu.parentMobile || stu.mobile || "").replace(/\D/g, "").slice(-10);
    const activeTab = this._profileTab;

    const bodyHtml = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid var(--border);margin-bottom:12px;">
        <div style="display:flex;align-items:center;gap:12px;">
          <div class="avatar" style="width:52px;height:52px;font-size:19px;">${stu.photoUrl ? `<img src="${EduSaaS.esc(stu.photoUrl)}" alt="${EduSaaS.esc(stu.name)}" referrerpolicy="no-referrer" />` : EduSaaS.esc((stu.name || "S")[0])}</div>
          <div>
            <div style="font-size:16px;font-weight:800;color:var(--text);">${EduSaaS.esc(stu.name)} <span style="font-size:12px;font-weight:600;color:var(--muted);">· Roll ${EduSaaS.esc(stu.admNo)}</span></div>
            <div style="font-size:12px;color:var(--muted);margin-top:2px;">
              ${EduSaaS.esc(stu.course || "-")} · ${EduSaaS.esc(stu.batch || "-")} · ${EduSaaS.esc(stu.status || "Active")}
            </div>
            <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">
              Father: <b>${EduSaaS.esc(stu.father || "-")}</b> · Mob: <b>${EduSaaS.esc(stu.mobile || "-")}</b>${stu.parentMobile ? ` · Parent: <b>${EduSaaS.esc(stu.parentMobile)}</b>` : ""}
            </div>
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${pPhone ? `<a class="btn btn-success btn-sm" target="_blank" rel="noopener" href="https://wa.me/91${EduSaaS.esc(pPhone)}">WhatsApp Parent</a>` : ""}
          <button type="button" class="btn btn-outline btn-sm" onclick="StudentsMod.printConfirmLetter('${stu.id}','single')">Letter (2/A4)</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="StudentsMod.openPhysicalFormModal('${stu.id}')">Admission Form</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="StudentsMod.openAddModal('${stu.id}')">Edit Profile</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="EduSaaS.closeModal();EduSaaS.switchTab('fees');setTimeout(()=>AttFeeMod.openCollectFeeModal('${stu.id}'),80)">Collect Fee</button>
        </div>
      </div>

      <div class="kpi-grid" style="margin-bottom:12px;">
        <div class="kpi-card"><div class="kpi-label">Attendance</div><div class="kpi-val" style="font-size:19px;font-variant-numeric:tabular-nums;color:${d.attPct >= 75 ? '#16a34a' : '#dc2626'};">${d.attPct}%</div><div style="font-size:11px;color:var(--muted);">${d.attPresent + d.attLate}/${d.attTotal} days</div></div>
        <div class="kpi-card"><div class="kpi-label">Exam Average</div><div class="kpi-val" style="font-size:19px;font-variant-numeric:tabular-nums;color:#2563eb;">${d.avgExamPct}%</div><div style="font-size:11px;color:var(--muted);">${d.examRecords.length} tests taken</div></div>
        <div class="kpi-card"><div class="kpi-label">Fee Paid</div><div class="kpi-val" style="font-size:19px;font-variant-numeric:tabular-nums;color:#16a34a;">₹${d.paidFee.toLocaleString("en-IN")}</div><div style="font-size:11px;color:var(--muted);">of ₹${d.netFee.toLocaleString("en-IN")} net</div></div>
        <div class="kpi-card"><div class="kpi-label">Balance Due</div><div class="kpi-val" style="font-size:19px;font-variant-numeric:tabular-nums;color:${d.dueFee > 0 ? '#dc2626' : '#16a34a'};">₹${d.dueFee.toLocaleString("en-IN")}</div><div style="font-size:11px;color:var(--muted);">${stu.nextFeeDueDate ? 'Due ' + EduSaaS.formatDMY(stu.nextFeeDueDate) : (d.dueFee > 0 ? 'Pending' : 'Cleared')}</div></div>
      </div>

      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;border-bottom:1px solid var(--border);padding-bottom:8px;">
        <button type="button" class="btn ${activeTab === 'overview' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="StudentsMod.openStudentProfile360('${stu.id}','overview')">Overview &amp; Graph</button>
        <button type="button" class="btn ${activeTab === 'exams' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="StudentsMod.openStudentProfile360('${stu.id}','exams')">Exams (${d.examRecords.length})</button>
        <button type="button" class="btn ${activeTab === 'attendance' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="StudentsMod.openStudentProfile360('${stu.id}','attendance')">Attendance (${d.attTotal})</button>
        <button type="button" class="btn ${activeTab === 'fees' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="StudentsMod.openStudentProfile360('${stu.id}','fees')">Fees &amp; EMI (${d.receipts.length})</button>
      </div>

      ${activeTab === "overview" ? `
        ${this._buildExamTrendSvg(d.examRecords)}
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin-top:12px;font-size:12.5px;">
          <div style="border:1px solid var(--border);border-radius:8px;padding:10px 12px;">
            <div style="font-weight:700;margin-bottom:6px;">Personal &amp; Admission Info</div>
            <div style="line-height:1.75;color:var(--muted);">
              Email: <b style="color:var(--text);">${EduSaaS.esc(stu.email || "Not set")}</b><br/>
              Gender / DOB: <b style="color:var(--text);">${EduSaaS.esc(stu.gender || "M")} · ${stu.dob ? EduSaaS.formatDMY(stu.dob) : "-"}</b><br/>
              Subjects: <b style="color:var(--text);">${EduSaaS.esc((Array.isArray(stu.selectedSubjects) && stu.selectedSubjects.length ? stu.selectedSubjects.join(", ") : stu.subjects) || "All Course Subjects")}</b><br/>
              Admission Date: <b style="color:var(--text);">${stu.admissionDate || stu.admDate ? EduSaaS.formatDMY(stu.admissionDate || stu.admDate) : "-"}</b><br/>
              Address: <b style="color:var(--text);">${EduSaaS.esc(stu.address || "-")}</b>
            </div>
          </div>
          <div style="border:1px solid var(--border);border-radius:8px;padding:10px 12px;">
            <div style="font-weight:700;margin-bottom:6px;">Quick Academic Status</div>
            <div style="line-height:1.75;color:var(--muted);">
              App Access: <b style="color:${stu.appAccess === 'Disabled' ? '#dc2626' : '#16a34a'};">${EduSaaS.esc(stu.appAccess || "Enabled")}</b><br/>
              EMI Schedule: <b style="color:var(--text);">${d.emis.length ? `${d.emis.filter(e => e.status === "Paid").length}/${d.emis.length} Paid` : "Not Scheduled"}</b><br/>
              Doubts Asked: <b style="color:var(--text);">${d.doubtsCount}</b><br/>
              Attendance Record: <b style="color:var(--text);">${d.attPresent} P · ${d.attLate} L · ${d.attAbsent} A</b>
            </div>
          </div>
        </div>
      ` : activeTab === "exams" ? `
        <div class="table-wrap" style="max-height:310px;overflow-y:auto;"><table>
          <thead><tr><th>Date</th><th>Exam</th><th>Type</th><th>Score</th><th>%</th><th>Breakdown</th></tr></thead>
          <tbody>${d.examRecords.slice().reverse().map(r => `<tr>
            <td style="font-variant-numeric:tabular-nums;">${r.date ? EduSaaS.formatDMY(r.date) : "-"}</td>
            <td><b>${EduSaaS.esc(r.title)}</b>${r.subject ? `<div style="font-size:11px;color:var(--muted);">${EduSaaS.esc(r.subject)}</div>` : ""}</td>
            <td style="font-size:12px;">${EduSaaS.esc(r.type)}</td>
            <td style="font-variant-numeric:tabular-nums;font-weight:700;">${r.marks} / ${r.maxMarks}</td>
            <td style="font-variant-numeric:tabular-nums;font-weight:700;color:${r.pct >= 75 ? '#16a34a' : r.pct >= 45 ? '#2563eb' : '#dc2626'};">${r.pct}%</td>
            <td style="font-size:11.5px;color:var(--muted);">${EduSaaS.esc(r.meta)}</td>
          </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:18px;">Abhi koi exam attempt record nahi hai.</td></tr>`}</tbody>
        </table></div>
      ` : activeTab === "attendance" ? `
        <div class="table-wrap" style="max-height:190px;overflow-y:auto;margin-bottom:12px;"><table>
          <thead><tr><th>Month</th><th>Present</th><th>Late</th><th>Absent</th><th>Total</th><th>%</th></tr></thead>
          <tbody>${d.monthlyAtt.map(m => {
            const p = m.total > 0 ? Math.round(((m.present + m.late) / m.total) * 100) : 0;
            return `<tr>
              <td style="font-variant-numeric:tabular-nums;"><b>${EduSaaS.esc(m.month)}</b></td>
              <td style="color:#16a34a;font-weight:700;font-variant-numeric:tabular-nums;">${m.present}</td>
              <td style="font-variant-numeric:tabular-nums;">${m.late}</td>
              <td style="color:#dc2626;font-weight:700;font-variant-numeric:tabular-nums;">${m.absent}</td>
              <td style="font-variant-numeric:tabular-nums;">${m.total}</td>
              <td style="font-weight:700;color:${p >= 75 ? '#16a34a' : '#dc2626'};font-variant-numeric:tabular-nums;">${p}%</td>
            </tr>`;
          }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:14px;">Abhi koi attendance mark nahi hui hai.</td></tr>`}</tbody>
        </table></div>
        <div style="font-size:12px;font-weight:700;margin-bottom:6px;">Recent Attendance Log (Last 15 Days)</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;font-size:11.5px;">
          ${d.recentAtt.slice(0, 15).map(r => `<span style="padding:4px 8px;border:1px solid var(--border);border-radius:6px;font-variant-numeric:tabular-nums;">${EduSaaS.formatDMY(r.date)} · <b style="color:${r.status === 'Present' ? '#16a34a' : r.status === 'Absent' ? '#dc2626' : r.status === 'Holiday' ? '#2563eb' : '#d97706'};">${EduSaaS.esc(r.status)}</b></span>`).join("") || `<span style="color:var(--muted);">No recent entries</span>`}
        </div>
      ` : `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
          <div style="font-size:12.5px;font-weight:700;">Scheduled EMI Installments (${d.emis.length})</div>
          <button type="button" class="btn btn-outline btn-sm" onclick="EduSaaS.closeModal();EduSaaS.switchTab('fees');setTimeout(()=>AttFeeMod.openInstallmentPlanModal('${stu.id}'),80)">Manage EMI Schedule</button>
        </div>
        ${d.emis.length ? `
          <div class="table-wrap" style="margin-bottom:12px;"><table>
            <thead><tr><th>Installment</th><th>Due Date</th><th>Amount</th><th>Paid</th><th>Status</th></tr></thead>
            <tbody>${d.emis.map(em => `<tr>
              <td><b>${EduSaaS.esc(em.label)}</b></td>
              <td style="font-variant-numeric:tabular-nums;">${EduSaaS.formatDMY(em.dueDate)}</td>
              <td style="font-variant-numeric:tabular-nums;">₹${em.amount.toLocaleString("en-IN")}</td>
              <td style="font-variant-numeric:tabular-nums;color:#16a34a;font-weight:700;">₹${em.paidAmount.toLocaleString("en-IN")}</td>
              <td style="font-weight:700;color:${em.status === 'Paid' ? '#16a34a' : '#d97706'};">${EduSaaS.esc(em.status)}</td>
            </tr>`).join("")}</tbody>
          </table></div>
        ` : `<div style="font-size:12px;color:var(--muted);margin-bottom:12px;">Koi EMI schedule set nahi hai.</div>`}
        <div style="font-size:12.5px;font-weight:700;margin-bottom:6px;">Payment Receipts (${d.receipts.length})</div>
        <div class="table-wrap" style="max-height:200px;overflow-y:auto;"><table>
          <thead><tr><th>Receipt #</th><th>Date</th><th>Mode</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>${d.receipts.map(p => `<tr>
            <td style="font-variant-numeric:tabular-nums;"><b>${EduSaaS.esc(p.id)}</b></td>
            <td>${EduSaaS.formatDMY(p.date)}</td>
            <td>${EduSaaS.esc(p.mode)}</td>
            <td style="font-variant-numeric:tabular-nums;font-weight:700;">₹${Number(p.amount || 0).toLocaleString("en-IN")}</td>
            <td style="font-weight:700;color:${p.status === 'Cancelled' ? '#dc2626' : '#16a34a'};">${EduSaaS.esc(p.status || "Paid")}</td>
            <td><button type="button" class="btn btn-outline btn-sm" onclick="AttFeeMod.printReceipt('${p.id}')">Print</button></td>
          </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:14px;">Abhi koi fee receipt nahi hai.</td></tr>`}</tbody>
        </table></div>
      `}
    `;

    EduSaaS.modal(`Student 360° Profile — ${stu.name}`, bodyHtml, "860px");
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
    const pendingAdmCount = Object.values(app.data.onlineAdmissions || {}).filter(a => (a.status || "Pending Approval") === "Pending Approval").length;
    const pendingCorCount = Object.values(app.data.correctionRequests || {}).filter(c => (c.status || "Pending") === "Pending").length;

    const list = Object.values(app.data.students || {})
      .filter(s => StudentsMod.statusFilter === "ALL" || (s.status || "Active") === StudentsMod.statusFilter)
      .filter(s => StudentsMod.batchFilter === "ALL" || s.batch === StudentsMod.batchFilter)
      .filter(s => `${s.name} ${s.admNo} ${s.mobile} ${s.email || ''} ${s.father || ''}`.toLowerCase().includes(StudentsMod.search))
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));

    const subTab = StudentsMod.activeSubTab || "students";

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Students &amp; Admissions</div>
            <div class="card-sub">${Object.keys(app.data.students || {}).length} enrolled · ${pendingAdmCount} pending admission${pendingAdmCount === 1 ? '' : 's'}</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <div class="row-act-wrap">
              <button type="button" class="btn btn-outline btn-sm" onclick="EduSaaS.toggleRowMenu(this, event)">
                <span class="material-icons-round" style="font-size:16px;">tune</span> Batch Tools
                <span class="material-icons-round" style="font-size:16px;">expand_more</span>
              </button>
              <div class="row-menu-pop">
                <button type="button" class="row-menu-item" onclick="StudentsMod.openBulkConfirmLetterModal('students')"><span class="material-icons-round" style="font-size:16px;">print</span>Confirm Letters (2/A4)</button>
                <button type="button" class="row-menu-item" onclick="StudentsMod.openPhysicalFormModal()"><span class="material-icons-round" style="font-size:16px;">description</span>Blank Physical Form PDF</button>
                <button type="button" class="row-menu-item" onclick="StudentsMod.openBulkImportModal()"><span class="material-icons-round" style="font-size:16px;">upload_file</span>Bulk Import CSV</button>
                <button type="button" class="row-menu-item" onclick="StudentsMod.exportCSV()"><span class="material-icons-round" style="font-size:16px;">download</span>Export Students CSV</button>
                <button type="button" class="row-menu-item" onclick="StudentsMod.openPromoteModal()"><span class="material-icons-round" style="font-size:16px;">upgrade</span>Promote Batch</button>
                <button type="button" class="row-menu-item" onclick="StudentsMod.openDefaulterLockModal()"><span class="material-icons-round" style="font-size:16px;">lock</span>Auto-Lock Defaulters</button>
                <button type="button" class="row-menu-item" onclick="StudentsMod.openRenumberModal()"><span class="material-icons-round" style="font-size:16px;">format_list_numbered</span>Serial Roll Numbers</button>
              </div>
            </div>
            <button type="button" class="btn btn-outline btn-sm" onclick="StudentsMod.openPhysicalFormModal()">
              <span class="material-icons-round" style="font-size:16px;">description</span> Physical Form
            </button>
            <button class="btn btn-primary btn-sm" onclick="StudentsMod.openAddModal()">+ New Admission</button>
          </div>
        </div>

        <div style="margin-bottom:14px;">
          <div class="seg-bar">
            <button type="button" class="seg-pill ${subTab === 'students' ? 'active' : ''}" onclick="StudentsMod.activeSubTab='students';EduSaaS.renderAll()">
              All Students (${Object.keys(app.data.students || {}).length})
            </button>
            <button type="button" class="seg-pill ${subTab === 'admissions' ? 'active' : ''}" onclick="StudentsMod.activeSubTab='admissions';EduSaaS.renderAll()">
              Online Admissions ${pendingAdmCount > 0 ? `<span style="margin-left:5px;padding:1px 6px;border-radius:4px;background:var(--danger);color:#fff;font-size:10.5px;">${pendingAdmCount}</span>` : `(${Object.keys(app.data.onlineAdmissions || {}).length})`}
            </button>
            <button type="button" class="seg-pill ${subTab === 'corrections' ? 'active' : ''}" onclick="StudentsMod.activeSubTab='corrections';EduSaaS.renderAll()">
              Form Corrections ${pendingCorCount > 0 ? `<span style="margin-left:5px;padding:1px 6px;border-radius:4px;background:var(--warning);color:#fff;font-size:10.5px;">${pendingCorCount}</span>` : `(${Object.keys(app.data.correctionRequests || {}).length})`}
            </button>
          </div>
        </div>

        ${subTab === "admissions" ? StudentsMod.renderOnlineAdmissionsTab(app)
          : subTab === "corrections" ? StudentsMod.renderCorrectionRequestsTab(app)
          : `
          <div class="toolbar">
            <input class="input" placeholder="Search name, roll no, mobile, email..." value="${app.esc(StudentsMod.search)}"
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
          <div class="table-wrap erp-desk-table">
            <table>
              <thead><tr><th>Roll</th><th>Student</th><th>Course &amp; Batch</th><th>Fee (Paid/Net)</th><th>App Access</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                ${list.map(s => {
                  const netFee = Math.max(0, Number(s.totalFee || 0) - Number(s.discount || 0));
                  const due = Math.max(0, netFee - Number(s.paidFee || 0));
                  const locked = s.appAccess === "Disabled";
                  return `<tr>
                    <td><b>${app.esc(s.admNo)}</b></td>
                    <td>
                      <div class="person-cell" style="cursor:pointer;" onclick="StudentsMod.openStudentProfile360('${s.id}')" title="Open 360° Student Profile">
                        <div class="avatar">${s.photoUrl ? `<img src="${app.esc(s.photoUrl)}"/>` : app.esc((s.name || "S")[0])}</div>
                        <div>
                          <b style="color:var(--primary);text-decoration:underline;text-underline-offset:2px;">${app.esc(s.name)}</b> <span style="font-size:10.5px;color:var(--muted);">(${app.esc(s.gender || 'M')})</span>
                          <div style="font-size:11px;color:var(--muted);">${app.esc(s.mobile)}${s.parentMobile ? ' • P: ' + app.esc(s.parentMobile) : ''}</div>
                          ${s.email ? `<div style="font-size:11px;color:var(--muted);">${app.esc(s.email)}${s.emailVerified ? ' <span style="color:var(--success);font-weight:700;">✓</span>' : ''}</div>` : ''}
                        </div>
                      </div>
                    </td>
                    <td>${app.esc(s.course)}<div style="font-size:11px;color:var(--muted);">${app.esc(s.batch)}</div>${(Array.isArray(s.selectedSubjects) && s.selectedSubjects.length) || s.subjects ? `<div style="font-size:10.5px;color:var(--primary);font-weight:600;max-width:210px;white-space:normal;">${app.esc(Array.isArray(s.selectedSubjects) ? s.selectedSubjects.join(", ") : s.subjects)}</div>` : ""}</td>
                    <td style="font-variant-numeric:tabular-nums;">₹${Number(s.paidFee || 0).toLocaleString("en-IN")} / ₹${netFee.toLocaleString("en-IN")} <span style="font-size:11.5px;font-weight:700;color:${due > 0 ? 'var(--danger)' : 'var(--success)'};margin-left:4px;">${due > 0 ? 'Due ₹' + due.toLocaleString("en-IN") : 'Paid'}</span></td>
                    <td>
                      <span class="badge ${locked ? 'b-danger' : 'b-active'}">${locked ? 'Locked' : 'Enabled'}</span>
                    </td>
                    <td><span class="badge b-${(s.status || 'active').toLowerCase()}">${app.esc(s.status || 'Active')}</span></td>
                    <td style="white-space:nowrap;">
                      <div class="row-act-wrap">
                        <button class="btn btn-primary btn-sm" onclick="StudentsMod.openStudentProfile360('${s.id}')">360° View</button>
                        <button type="button" class="row-menu-btn" onclick="EduSaaS.toggleRowMenu(this, event)" aria-label="More student actions">
                          <span class="material-icons-round" style="font-size:18px;">more_vert</span>
                        </button>
                        <div class="row-menu-pop">
                          <button type="button" class="row-menu-item" onclick="StudentsMod.printConfirmLetter('${s.id}','single')"><span class="material-icons-round" style="font-size:16px;">print</span>Confirm Letter (2/A4)</button>
                          <button type="button" class="row-menu-item" onclick="StudentsMod.openPhysicalFormModal('${s.id}')"><span class="material-icons-round" style="font-size:16px;">description</span>Admission Form PDF</button>
                          ${app.canAccessTab("fees") ? `<button type="button" class="row-menu-item" onclick="AttFeeMod.openCollectFeeModal('${s.id}')"><span class="material-icons-round" style="font-size:16px;">payments</span>Collect Fee</button>` : ""}
                          <button type="button" class="row-menu-item" onclick="StudentsMod.openAddModal('${s.id}')"><span class="material-icons-round" style="font-size:16px;">edit</span>Edit Student</button>
                          <button type="button" class="row-menu-item" onclick="StudentsMod.toggleAppAccess('${s.id}','${locked ? 'Enabled' : 'Disabled'}')"><span class="material-icons-round" style="font-size:16px;">${locked ? 'lock_open' : 'lock'}</span>${locked ? 'Enable App Access' : 'Lock App Access'}</button>
                          ${s.status === 'Archived'
                            ? `<button type="button" class="row-menu-item" onclick="StudentsMod.toggleStatus('${s.id}','Active')"><span class="material-icons-round" style="font-size:16px;">restore</span>Restore Student</button>`
                            : `<button type="button" class="row-menu-item danger" onclick="StudentsMod.toggleStatus('${s.id}','Archived')"><span class="material-icons-round" style="font-size:16px;">archive</span>Archive Student</button>`}
                        </div>
                      </div>
                    </td>
                  </tr>`;
                }).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);">No students found</td></tr>`}
              </tbody>
            </table>
          </div>

          <div class="erp-mob-cards">
            ${list.map(s => {
              const netFee = Math.max(0, Number(s.totalFee || 0) - Number(s.discount || 0));
              const due = Math.max(0, netFee - Number(s.paidFee || 0));
              const locked = s.appAccess === "Disabled";
              return `
                <div class="erp-mcard">
                  <div class="erp-mcard-head">
                    <div class="person-cell" style="cursor:pointer;min-width:0;" onclick="StudentsMod.openStudentProfile360('${s.id}')">
                      <div class="avatar">${s.photoUrl ? `<img src="${app.esc(s.photoUrl)}"/>` : app.esc((s.name || "S")[0])}</div>
                      <div style="min-width:0;">
                        <div class="erp-mcard-title">${app.esc(s.name)}</div>
                        <div class="erp-mcard-sub">Roll ${app.esc(s.admNo)} • ${app.esc(s.mobile || '-')}</div>
                        <div class="erp-mcard-sub">${app.esc(s.course || '-')} • ${app.esc(s.batch || '-')}</div>
                      </div>
                    </div>
                    <span class="badge ${locked ? 'b-danger' : 'b-' + (s.status || 'active').toLowerCase()}">${locked ? 'Locked' : app.esc(s.status || 'Active')}</span>
                  </div>
                  <div class="erp-mcard-stats">
                    <div><div class="erp-mcard-slbl">Net Fee</div><div class="erp-mcard-sval">₹${netFee.toLocaleString("en-IN")}</div></div>
                    <div><div class="erp-mcard-slbl">Paid</div><div class="erp-mcard-sval" style="color:var(--success);">₹${Number(s.paidFee || 0).toLocaleString("en-IN")}</div></div>
                    <div><div class="erp-mcard-slbl">Balance</div><div class="erp-mcard-sval" style="color:${due > 0 ? 'var(--danger)' : 'var(--success)'};">${due > 0 ? '₹' + due.toLocaleString("en-IN") : 'Paid'}</div></div>
                  </div>
                  <div class="erp-mcard-acts">
                    <button class="btn btn-primary btn-sm" onclick="StudentsMod.openStudentProfile360('${s.id}')">360° Profile</button>
                    <button class="btn btn-outline btn-sm" onclick="StudentsMod.printConfirmLetter('${s.id}','single')">Letter</button>
                    <button class="btn btn-outline btn-sm" onclick="StudentsMod.openPhysicalFormModal('${s.id}')">Form PDF</button>
                    ${app.canAccessTab("fees") ? `<button class="btn btn-success btn-sm" onclick="AttFeeMod.openCollectFeeModal('${s.id}')">+ Fee</button>` : ""}
                    <button class="btn btn-outline btn-sm" onclick="StudentsMod.openAddModal('${s.id}')">Edit</button>
                  </div>
                </div>
              `;
            }).join("") || `<div class="erp-mcard" style="text-align:center;color:var(--muted);">No students found</div>`}
          </div>
        `}
      </div>
    `;
  }
});
