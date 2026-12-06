window.StudentsMod = {
  search: "",

  openAddModal() {
    if (!EduSaaS.canWrite()) return;
    const activeCnt = Object.values(EduSaaS.data.students || {}).filter(s => s.status === "Active").length;
    const limit = EduSaaS.getStudentLimit();
    if (activeCnt >= limit) return EduSaaS.toast(`Student Limit Reached (${activeCnt}/${limit})`);

    const courses = Object.values(EduSaaS.data.courses || {});
    const batches = Object.values(EduSaaS.data.batches || {});
    const autoRoll = EduSaaS.generateRollNo();

    EduSaaS.modal("New Student Admission (Auto Roll No)", `
      <div class="form-grid">
        <div class="form-group"><label>Auto Roll Number (Serial) *</label><input class="input" id="smRoll" value="${EduSaaS.esc(autoRoll)}" placeholder="1, 2, 3..." /></div>
        <div class="form-group"><label>Student Name *</label><input class="input" id="smName" placeholder="Rahul Kumar" /></div>
        <div class="form-group"><label>Mobile Number *</label><input class="input" id="smMobile" placeholder="98XXXXXXXX" /></div>
        <div class="form-group"><label>Father Name</label><input class="input" id="smFather" /></div>
        <div class="form-group">
          <label>Course</label>
          <select id="smCourse">
            ${courses.length ? courses.map(c => `<option value="${EduSaaS.esc(c.name)}">${EduSaaS.esc(c.name)}</option>`).join("") : `<option value="General">General</option>`}
          </select>
        </div>
        <div class="form-group">
          <label>Batch</label>
          <select id="smBatch">
            ${batches.length ? batches.map(b => `<option value="${EduSaaS.esc(b.name)}">${EduSaaS.esc(b.name)}</option>`).join("") : `<option value="Morning Batch">Morning Batch</option>`}
          </select>
        </div>
        <div class="form-group"><label>Total Fees (₹)</label><input type="number" class="input" id="smFee" value="3000" /></div>
        <div class="form-group"><label>Passport Photo (~35KB)</label><input type="file" id="smPhoto" accept="image/*" class="input" /></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="StudentsMod.save()">Save Admission</button>
      </div>
    `);
  },

  async save() {
    const name = document.getElementById("smName").value.trim();
    const mobile = document.getElementById("smMobile").value.trim();
    if (!name || !mobile) return EduSaaS.toast("Name aur Mobile zaroori hain");

    const admNo = document.getElementById("smRoll").value.trim() || EduSaaS.generateRollNo();
    const duplicate = Object.values(EduSaaS.data.students || {}).find(
      s => String(s.admNo ?? "").trim() === admNo
    );
    if (duplicate) {
      return EduSaaS.toast(`Roll No "${admNo}" pehle se ${duplicate.name} ko assigned hai`);
    }

    let photoUrl = "";
    const fileInp = document.getElementById("smPhoto");
    if (fileInp.files && fileInp.files[0]) {
      EduSaaS.toast("Compressing & uploading photo...");
      photoUrl = await EduSaaS.uploadImage(fileInp.files[0], true);
    }

    const id = "STU_" + Date.now();
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students/${id}`).set({
      id, admNo, name, mobile,
      father: document.getElementById("smFather").value.trim(),
      course: document.getElementById("smCourse").value,
      batch: document.getElementById("smBatch").value,
      admDate: EduSaaS.today(),
      totalFee: Number(document.getElementById("smFee").value || 0),
      paidFee: 0, status: "Active", photoUrl
    });

    EduSaaS.syncCountsToSuperAdmin();
    EduSaaS.log("STUDENT_ADMITTED", `${name} (Roll No: ${admNo})`);
    EduSaaS.closeModal();
    EduSaaS.toast(`Admitted with Roll No: ${admNo}`);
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
      if (s && s.id) {
        updates[`${s.id}/admNo`] = String(idx + 1);
      }
    });

    if (Object.keys(updates).length) {
      await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students`).update(updates);
      EduSaaS.log("ROLL_SERIAL_RESET", `Assigned serial roll numbers 1 to ${students.length}`);
      EduSaaS.toast(`Serial Roll Numbers 1 se ${students.length} tak set ho gaye`);
    }
    EduSaaS.closeModal();
  },

  archive(id) {
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/students/${id}/status`).set("Archived").then(() => {
      EduSaaS.syncCountsToSuperAdmin();
      EduSaaS.toast("Student archived");
    });
  }
};

EduSaaS.registerModule({
  id: "students",
  title: "Students",
  shortTitle: "Students",
  icon: "groups",
  featureKey: "core_admissions",
  order: 2,

  render(el, app) {
    const list = Object.values(app.data.students || {})
      .filter(s => `${s.name} ${s.admNo} ${s.mobile}`.toLowerCase().includes(StudentsMod.search))
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title">Students & Auto Roll Numbers</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-outline btn-sm" onclick="StudentsMod.openRenumberModal()">Serial Roll (1,2,3...)</button>
            <button class="btn btn-primary btn-sm" onclick="StudentsMod.openAddModal()">+ New Admission</button>
          </div>
        </div>
        <div class="toolbar">
          <input class="input" placeholder="Search name, roll no, mobile..." value="${app.esc(StudentsMod.search)}"
            oninput="StudentsMod.search=this.value.toLowerCase();app.renderAll()" style="flex:1;" />
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Auto Roll No</th><th>Student</th><th>Course & Batch</th><th>Fee (Paid/Total)</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${list.map(s => {
                const due = Math.max(0, Number(s.totalFee || 0) - Number(s.paidFee || 0));
                return `<tr>
                  <td><b>${app.esc(s.admNo)}</b></td>
                  <td>
                    <div class="person-cell">
                      <div class="avatar">${s.photoUrl ? `<img src="${app.esc(s.photoUrl)}"/>` : app.esc((s.name || "S")[0])}</div>
                      <div><b>${app.esc(s.name)}</b><div style="font-size:11px;color:var(--muted);">${app.esc(s.mobile)}</div></div>
                    </div>
                  </td>
                  <td>${app.esc(s.course)} (${app.esc(s.batch)})</td>
                  <td>₹${s.paidFee || 0} / ₹${s.totalFee || 0} <span class="badge ${due > 0 ? 'b-due' : 'b-paid'}">${due > 0 ? 'Due ₹' + due : 'Paid'}</span></td>
                  <td><span class="badge b-${(s.status || 'active').toLowerCase()}">${app.esc(s.status)}</span></td>
                  <td><button class="btn btn-danger btn-sm" onclick="StudentsMod.archive('${s.id}')">Archive</button></td>
                </tr>`;
              }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No students yet</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }
});
