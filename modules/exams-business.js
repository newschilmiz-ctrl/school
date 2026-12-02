/* =========================================================================
   MODULE PACK 4: ONLINE MCQ ENGINE, OMR SHEET, NOTES, CRM, EXPENSES & LOGO
   ========================================================================= */
window.BizExamMod = {
  /* ---------------- ONLINE MCQ TEST SYSTEM ---------------- */
  openCreateMcqModal() {
    if (!EduSaaS.canWrite()) return;
    const batches = Object.values(EduSaaS.data.batches || {});
    EduSaaS.modal("Create Online MCQ / CBT Test", `
      <div class="form-grid">
        <div class="form-group"><label>Test Title *</label><input class="input" id="mqTitle" placeholder="SSC GD Mock Test #1" /></div>
        <div class="form-group"><label>Target Batch</label><select id="mqBatch">${batches.map(b => `<option value="${EduSaaS.esc(b.name)}">${EduSaaS.esc(b.name)}</option>`).join("") || '<option value="All Batches">All Batches</option>'}</select></div>
        <div class="form-group"><label>Duration (Minutes)</label><input type="number" class="input" id="mqTime" value="30" /></div>
        <div class="form-group"><label>Negative Marking (per wrong)</label><input type="number" step="0.05" class="input" id="mqNeg" value="0.25" /></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="BizExamMod.saveMcqTest()">Create Test</button>
      </div>
    `);
  },

  saveMcqTest() {
    const title = document.getElementById("mqTitle").value.trim();
    if (!title) return EduSaaS.toast("Test title likhein");
    const id = "MCQ_" + Date.now();
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/mcqTests/${id}`).set({
      id, title, batch: document.getElementById("mqBatch").value,
      durationMin: Number(document.getElementById("mqTime").value || 30),
      negativeMark: Number(document.getElementById("mqNeg").value || 0),
      published: true, questions: []
    }).then(() => { EduSaaS.closeModal(); EduSaaS.toast("MCQ Test created! Ab Questions add karein."); });
  },

  openAddQuestionModal(testId) {
    const test = (EduSaaS.data.mcqTests || {})[testId];
    if (!test) return;
    const qList = Array.isArray(test.questions) ? test.questions : Object.values(test.questions || {});
    EduSaaS.modal(`Add MCQ Questions — ${test.title} (${qList.length} Qs)`, `
      <div class="form-group"><label>Question *</label><textarea id="qText" rows="2" placeholder="Bharat ka samvidhan kab lagu hua?"></textarea></div>
      <div class="form-grid">
        <div class="form-group"><label>Option A *</label><input class="input" id="qA" /></div>
        <div class="form-group"><label>Option B *</label><input class="input" id="qB" /></div>
        <div class="form-group"><label>Option C *</label><input class="input" id="qC" /></div>
        <div class="form-group"><label>Option D *</label><input class="input" id="qD" /></div>
        <div class="form-group"><label>Correct Answer</label><select id="qAns"><option value="A">Option A</option><option value="B">Option B</option><option value="C">Option C</option><option value="D">Option D</option></select></div>
        <div class="form-group"><label>Marks</label><input type="number" class="input" id="qMarks" value="1" /></div>
      </div>
      <button class="btn btn-primary" style="width:100%;" onclick="BizExamMod.saveQuestion('${testId}')">+ Add Question to Test</button>
    `);
  },

  saveQuestion(testId) {
    const test = (EduSaaS.data.mcqTests || {})[testId];
    const q = document.getElementById("qText").value.trim();
    const A = document.getElementById("qA").value.trim();
    const B = document.getElementById("qB").value.trim();
    if (!q || !A || !B) return EduSaaS.toast("Question aur Options zaroori hain");
    const qList = Array.isArray(test.questions) ? [...test.questions] : Object.values(test.questions || {});
    qList.push({
      q, A, B, C: document.getElementById("qC").value.trim(), D: document.getElementById("qD").value.trim(),
      ans: document.getElementById("qAns").value, marks: Number(document.getElementById("qMarks").value || 1)
    });
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/mcqTests/${testId}/questions`).set(qList).then(() => {
      EduSaaS.toast(`Question #${qList.length} added!`);
      this.openAddQuestionModal(testId);
    });
  },

  printA4OmrSheet(qCount = 50) {
    if (!EduSaaS.hasFeature("omr_generator")) return EduSaaS.toast("OMR Sheet Generator Growth/Pro Plan me hai!");
    const m = EduSaaS.tenantMeta;
    const logo = m.logoUrl ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:46px;height:46px;border-radius:8px;object-fit:cover;"/>` : "";
    let rows = "";
    for (let i = 1; i <= qCount; i++) {
      rows += `<div style="display:flex;align-items:center;gap:6px;font-size:11px;padding:3px 6px;border-bottom:1px solid #f1f5f9;">
        <b style="width:24px;">${i}.</b>
        ${["A", "B", "C", "D"].map(opt => `<span style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border:1.2px solid #0f172a;border-radius:50%;font-size:9px;font-weight:700;">${opt}</span>`).join("")}
      </div>`;
    }
    EduSaaS.printA4(`
      <div style="border:2px solid #0f172a;padding:14px;font-family:Inter,sans-serif;">
        <div style="display:flex;align-items:center;gap:12px;border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:10px;">
          ${logo}<div><h2 style="margin:0;font-size:18px;">${EduSaaS.esc(m.name)} — OMR ANSWER SHEET (${qCount} Qs)</h2><div style="font-size:11px;">Name: ______________________ Roll No: ______________ Date: __________</div></div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;">${rows}</div>
      </div>
    `);
  },

  /* ---------------- ENQUIRY CRM & EXPENSES ---------------- */
  addEnquiry() {
    const name = document.getElementById("eqName").value.trim();
    const mob = document.getElementById("eqMob").value.trim();
    if (!name || !mob) return EduSaaS.toast("Name aur Mobile dalein");
    const id = "ENQ_" + Date.now();
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/enquiries/${id}`).set({
      id, name, mobile: mob, course: document.getElementById("eqCourse").value.trim(), status: "Hot Lead", date: EduSaaS.today()
    }).then(() => { document.getElementById("eqName").value = ""; document.getElementById("eqMob").value = ""; EduSaaS.toast("Enquiry saved!"); });
  },

  addExpense() {
    const title = document.getElementById("exTitle").value.trim();
    const amt = Number(document.getElementById("exAmt").value || 0);
    if (!title || amt <= 0) return EduSaaS.toast("Title aur Amount dalein");
    const id = "EXP_" + Date.now();
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/expenses/${id}`).set({
      id, title, category: document.getElementById("exCat").value, amount: amt, date: EduSaaS.today()
    }).then(() => { document.getElementById("exTitle").value = ""; document.getElementById("exAmt").value = ""; EduSaaS.toast("Expense recorded!"); });
  },

  /* ---------------- INSTITUTE LOGO & SETTINGS ---------------- */
  async uploadLogo(inp) {
    if (!inp.files || !inp.files[0]) return;
    EduSaaS.toast("Compressing & uploading Institute Logo...");
    const url = await EduSaaS.uploadImage(inp.files[0], true);
    await EduSaaS.db.ref(`${EduSaaS.SAAS_ROOT}/coachings/${EduSaaS.session.tenantId}/logoUrl`).set(url);
    EduSaaS.toast("Institute Logo updated across all Receipts, ID Cards & Notices!");
  }
};

/* Register Online MCQ + OMR Module */
EduSaaS.registerModule({
  id: "mcq", title: "Online MCQ & OMR", shortTitle: "MCQ Test", icon: "quiz", featureKey: "online_mcq", order: 12,
  render(el, app) {
    const tests = Object.values(app.data.mcqTests || {}).reverse();
    el.innerHTML = `<div class="card">
      <div class="card-header">
        <div class="card-title">Online MCQ / CBT Test Engine & A4 OMR Sheet</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn btn-outline btn-sm" onclick="BizExamMod.printA4OmrSheet(50)">Print 50-Q OMR</button>
          <button class="btn btn-outline btn-sm" onclick="BizExamMod.printA4OmrSheet(100)">Print 100-Q OMR</button>
          <button class="btn btn-primary btn-sm" onclick="BizExamMod.openCreateMcqModal()">+ Create MCQ Test</button>
        </div>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Test Title</th><th>Batch</th><th>Timer</th><th>Neg. Mark</th><th>Questions</th><th>Action</th></tr></thead>
        <tbody>${tests.map(t => {
          const qCnt = Array.isArray(t.questions) ? t.questions.length : Object.keys(t.questions || {}).length;
          return `<tr><td><b>${app.esc(t.title)}</b></td><td>${app.esc(t.batch)}</td><td>${t.durationMin} min</td><td>-${t.negativeMark}</td><td><b>${qCnt} Qs</b></td>
          <td><button class="btn btn-primary btn-sm" onclick="BizExamMod.openAddQuestionModal('${t.id}')">+ Add Questions</button></td></tr>`;
        }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No online MCQ tests yet</td></tr>`}</tbody>
      </table></div></div>`;
  }
});

/* Register Enquiry CRM */
EduSaaS.registerModule({
  id: "enquiries", title: "Admission Enquiries", shortTitle: "Leads", icon: "support_agent", featureKey: "enquiry_crm", order: 13,
  render(el, app) {
    const list = Object.values(app.data.enquiries || {}).reverse();
    el.innerHTML = `<div class="card">
      <div class="card-header"><div class="card-title">Admission Enquiry & Demo Class CRM</div></div>
      <div class="toolbar">
        <input class="input" id="eqName" placeholder="Student Name" />
        <input class="input" id="eqMob" placeholder="Mobile Number" />
        <input class="input" id="eqCourse" placeholder="Interested Course" />
        <button class="btn btn-primary" onclick="BizExamMod.addEnquiry()">+ Add Lead</button>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Date</th><th>Name</th><th>Mobile</th><th>Course</th><th>WhatsApp</th></tr></thead>
        <tbody>${list.map(e => `<tr><td>${app.formatDMY(e.date)}</td><td><b>${app.esc(e.name)}</b></td><td>${app.esc(e.mobile)}</td><td>${app.esc(e.course)}</td>
        <td><a class="btn btn-success btn-sm" target="_blank" href="https://wa.me/91${app.esc((e.mobile||'').replace(/\D/g,''))}">Follow Up</a></td></tr>`).join("")}</tbody>
      </table></div></div>`;
  }
});

/* Register Expenses & Profit Ledger */
EduSaaS.registerModule({
  id: "expenses", title: "Expenses & Profit", shortTitle: "Expenses", icon: "account_balance_wallet", featureKey: "expense_payroll", order: 14,
  render(el, app) {
    const exps = Object.values(app.data.expenses || {}).reverse();
    const totalExp = exps.reduce((s, x) => s + Number(x.amount || 0), 0);
    const totalFee = Object.values(app.data.feePayments || {}).filter(p => p.status === "Paid").reduce((s, p) => s + Number(p.amount || 0), 0);
    el.innerHTML = `<div class="card">
      <div class="card-header"><div class="card-title">Coaching Expenses & Net Profit (Income: ₹${totalFee} | Expense: ₹${totalExp} | Net: ₹${totalFee - totalExp})</div></div>
      <div class="toolbar">
        <input class="input" id="exTitle" placeholder="Expense Title (Rent / Salary / Bill)" />
        <select id="exCat"><option value="Teacher Salary">Teacher Salary</option><option value="Room Rent">Room Rent</option><option value="Electricity & Internet">Electricity & Internet</option><option value="Printing">Printing</option></select>
        <input type="number" class="input" id="exAmt" placeholder="Amount ₹" />
        <button class="btn btn-primary" onclick="BizExamMod.addExpense()">+ Add Expense</button>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Date</th><th>Title</th><th>Category</th><th>Amount</th></tr></thead>
        <tbody>${exps.map(x => `<tr><td>${app.formatDMY(x.date)}</td><td><b>${app.esc(x.title)}</b></td><td>${app.esc(x.category)}</td><td style="color:var(--danger);font-weight:700;">₹${x.amount}</td></tr>`).join("")}</tbody>
      </table></div></div>`;
  }
});

/* Register Settings & Institute Logo Upload */
EduSaaS.registerModule({
  id: "settings", title: "Settings & Logo", shortTitle: "Settings", icon: "settings", featureKey: null, order: 15,
  render(el, app) {
    const m = app.tenantMeta;
    el.innerHTML = `<div class="card">
      <div class="card-header"><div class="card-title">Institute Profile & Logo (Auto-applied to Receipts, ID Cards & Notices)</div></div>
      <div class="form-group">
        <label>Upload Institute Logo (Auto-compressed ~35KB)</label>
        <div style="display:flex;align-items:center;gap:12px;">
          ${m.logoUrl ? `<img src="${app.esc(m.logoUrl)}" style="width:54px;height:54px;border-radius:10px;object-fit:cover;border:1px solid var(--border);"/>` : ""}
          <input type="file" accept="image/*" class="input" onchange="BizExamMod.uploadLogo(this)" />
        </div>
      </div>
      <div class="form-grid">
        <div class="form-group"><label>Coaching Name</label><input class="input" id="stCName" value="${app.esc(m.name || '')}" /></div>
        <div class="form-group"><label>City / Address</label><input class="input" id="stCCity" value="${app.esc(m.city || '')}" /></div>
        <div class="form-group"><label>Mobile</label><input class="input" id="stCMob" value="${app.esc(m.mobile || '')}" /></div>
        <div class="form-group"><label>Subscription Plan</label><input class="input" value="${app.esc(m.planName || '')} (Expires: ${app.esc(m.expiry || '')})" disabled /></div>
      </div>
      <button class="btn btn-primary" onclick="EduSaaS.db.ref(EduSaaS.SAAS_ROOT+'/coachings/'+EduSaaS.session.tenantId).update({name:document.getElementById('stCName').value,city:document.getElementById('stCCity').value,mobile:document.getElementById('stCMob').value}).then(()=>EduSaaS.toast('Profile saved!'))">Save Institute Details</button>
    </div>`;
  }
});
