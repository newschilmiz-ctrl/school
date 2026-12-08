/* =========================================================================
   MODULE PACK 4: ENQUIRY CRM, ONLINE MCQ/CBT, EXPENSES & PAYROLL, SETTINGS
   ========================================================================= */
window.BizExamMod = {
  enqStatusFilter: "All",
  enqSearch: "",
  expSubTab: "expenses",
  expCatFilter: "All",
  payrollMonth: new Date().toISOString().slice(0, 7),

  /* ---------------- 1. ADMISSION ENQUIRY CRM ---------------- */
  addEnquiry() {
    if (!EduSaaS.canWrite()) return;
    const name = document.getElementById("eqName").value.trim();
    const mob = document.getElementById("eqMob").value.trim();
    if (!name || !mob) return EduSaaS.toast("Student Name aur Mobile dalein.");
    const id = "ENQ_" + Date.now();
    const course = document.getElementById("eqCourse").value.trim();
    const note = (document.getElementById("eqNote")?.value || "").trim();
    const followUpDate = document.getElementById("eqFollowDate")?.value || "";
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/enquiries/${id}`).set({
      id, name, mobile: mob, course, note, followUpDate, source: "Office", status: "Hot Lead", date: EduSaaS.today(), ts: Date.now()
    }).then(() => {
      EduSaaS.log("Add Enquiry", `${name} (${course || "General"})`);
      EduSaaS.toast("Enquiry lead saved!");
    });
  },

  openShareAdmissionModal() {
    const tid = EduSaaS.session.tenantId;
    const url = `${location.origin}/admission?t=${encodeURIComponent(tid)}`;
    EduSaaS.modal("Shareable Online Admission & Enquiry Form", `
      <p style="font-size:13px;color:var(--muted);margin-bottom:12px;">
        Is link ya QR code ko WhatsApp Status, Instagram Bio ya coaching pamphlet par lagayein. Student jab form bharega to lead seedha aapke <b>Admission Enquiries CRM</b> me aa jayegi!
      </p>
      <div class="form-group">
        <label>Your Institute's Public Form Link</label>
        <div style="display:flex;gap:8px;">
          <input class="input" id="pubAdmLink" value="${EduSaaS.esc(url)}" readonly />
          <button class="btn btn-primary btn-sm" onclick="navigator.clipboard.writeText(document.getElementById('pubAdmLink').value).then(()=>EduSaaS.toast('Link copied!'))">Copy Link</button>
        </div>
      </div>
      <div style="display:flex;flex-direction:column;align-items:center;padding:14px;background:#f8fafc;border:1px solid var(--border);border-radius:12px;margin:12px 0;">
        <div id="admFormQrBox"></div>
        <div style="font-size:11.5px;color:var(--muted);margin-top:8px;">Scan to open Online Admission Form for <b>${EduSaaS.esc(EduSaaS.tenantMeta.name)}</b></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="${EduSaaS.esc(url)}">Open Form Preview</a>
        <button class="btn btn-primary btn-sm" onclick="EduSaaS.closeModal()">Done</button>
      </div>
    `, "500px");
    setTimeout(() => {
      const box = document.getElementById("admFormQrBox");
      if (box && typeof QRCode !== "undefined") new QRCode(box, { text: url, width: 150, height: 150 });
    }, 60);
  },

  updateEnquiryStatus(id, status) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/enquiries/${id}/status`).set(status).then(() => {
      EduSaaS.log("Enquiry Status", `${id} -> ${status}`);
      EduSaaS.toast(`Status updated: ${status}`);
    });
  },

  convertEnquiryToStudent(id) {
    if (!EduSaaS.canWrite()) return;
    const e = (EduSaaS.data.enquiries || {})[id];
    if (!e) return;
    EduSaaS.switchTab("students");
    setTimeout(() => {
      if (window.StudentsMod && typeof StudentsMod.openAddModal === "function") {
        StudentsMod.openAddModal("", { enqId: e.id, name: e.name, mobile: e.mobile, course: e.course });
      }
    }, 90);
  },

  exportEnquiriesCSV() {
    const list = Object.values(EduSaaS.data.enquiries || {}).reverse();
    if (!list.length) return EduSaaS.toast("Export karne ke liye koi enquiry nahi hai.");
    EduSaaS.downloadCSV(
      `enquiries-${EduSaaS.today()}.csv`,
      ["Date", "Name", "Mobile", "Interested Course", "Status", "Note"],
      list.map(e => [e.date || "", e.name || "", e.mobile || "", e.course || "", e.status || "Hot Lead", e.note || ""])
    );
  },

  confirmDeleteNode(node, id, label) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.modal("Confirm Delete", `
      <p style="font-size:13px;color:var(--muted);margin-bottom:14px;">Kya aap <b>${EduSaaS.esc(label)}</b> ko permanently delete karna chahte hain?</p>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-danger" onclick="BizExamMod.executeDelete('${node}','${id}','${EduSaaS.esc(label).replace(/'/g, "")}')">Delete</button>
      </div>
    `, "400px");
  },

  executeDelete(node, id, label) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/${node}/${id}`).remove().then(() => {
      EduSaaS.log(`Delete ${node}`, label);
      EduSaaS.closeModal();
      EduSaaS.toast(`${label} deleted!`);
    });
  },

  /* ---------------- 2. ONLINE MCQ / CBT ENGINE ---------------- */
  openCreateMcqModal() {
    if (!EduSaaS.canWrite()) return;
    const batches = Object.values(EduSaaS.data.batches || {});
    EduSaaS.modal("Create Online MCQ / CBT Test", `
      <div class="form-grid">
        <div class="form-group"><label>Test Title *</label><input class="input" id="mqTitle" placeholder="SSC GD Mock Test #1" /></div>
        <div class="form-group"><label>Target Batch</label>
          <select id="mqBatch">
            <option value="All Batches">All Batches</option>
            ${batches.map(b => `<option value="${EduSaaS.esc(b.name)}">${EduSaaS.esc(b.name)}</option>`).join("")}
          </select>
        </div>
        <div class="form-group"><label>Duration (Minutes)</label><input type="number" class="input" id="mqTime" value="30" min="5" /></div>
        <div class="form-group"><label>Negative Marking (per wrong MCQ)</label><input type="number" step="0.05" class="input" id="mqNeg" value="0.25" /></div>
        <div class="form-group"><label>Anti-Cheat Mode</label>
          <select id="mqAnti">
            <option value="strict">Strict (Fullscreen + Shuffle + Auto-Submit on Tab Switch)</option>
            <option value="basic">Standard (Timer + Tab-Switch Log)</option>
          </select>
        </div>
        <div class="form-group"><label>Max Tab Switches (Strict)</label><input type="number" class="input" id="mqMaxTab" value="3" min="1" max="10" /></div>
        <div class="form-group"><label>Schedule Start (Optional)</label><input type="datetime-local" class="input" id="mqStartAt" /></div>
        <div class="form-group"><label>Schedule End (Optional)</label><input type="datetime-local" class="input" id="mqEndAt" /></div>
      </div>
      <div style="font-size:11.5px;color:var(--muted);margin-top:6px;">Test pehle <b>Draft</b> me create hoga — questions add karne ke baad <b>Publish</b> dabayein.</div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="BizExamMod.saveMcqTest()">Create Draft Test</button>
      </div>
    `);
  },

  saveMcqTest() {
    if (!EduSaaS.canWrite()) return;
    const title = document.getElementById("mqTitle").value.trim();
    if (!title) return EduSaaS.toast("Test title likhein.");
    const id = "MCQ_" + Date.now();
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/mcqTests/${id}`).set({
      id,
      title,
      batch: document.getElementById("mqBatch").value || "All Batches",
      durationMin: Math.max(5, Number(document.getElementById("mqTime").value || 30)),
      negativeMark: Number(document.getElementById("mqNeg").value || 0),
      antiCheat: document.getElementById("mqAnti")?.value || "strict",
      maxTabSwitches: Math.max(1, Number(document.getElementById("mqMaxTab")?.value || 3)),
      startAt: document.getElementById("mqStartAt")?.value || "",
      endAt: document.getElementById("mqEndAt")?.value || "",
      showSolutions: true,
      published: false,
      status: "Draft",
      date: EduSaaS.today(),
      questions: []
    }).then(() => {
      EduSaaS.log("Create MCQ Test", title);
      EduSaaS.closeModal();
      EduSaaS.toast("Draft Test created! Ab Questions add karke Publish karein.");
    });
  },

  toggleMcqPublish(testId, current) {
    if (!EduSaaS.canWrite()) return;
    const test = (EduSaaS.data.mcqTests || {})[testId];
    const qCnt = test ? (Array.isArray(test.questions) ? test.questions.length : Object.keys(test.questions || {}).length) : 0;
    if (!current && qCnt === 0) {
      return EduSaaS.toast("Publish karne se pehle kam se kam 1 question add karein!");
    }
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/mcqTests/${testId}`).update({
      published: !current,
      status: !current ? "Live" : "Draft"
    }).then(() => {
      EduSaaS.toast(!current ? "MCQ Test Published & Live for Students!" : "MCQ Test set to Draft");
    });
  },

  openAddQuestionModal(testId) {
    const test = (EduSaaS.data.mcqTests || {})[testId];
    if (!test) return;
    const qList = Array.isArray(test.questions) ? test.questions : Object.values(test.questions || {});
    const keyMap = ((EduSaaS.data.examKeys || {})[testId]) || {};
    EduSaaS.modal(`Manage Questions — ${test.title} (${qList.length} Qs)`, `
      <div class="form-group"><label>Question *</label><textarea id="qText" rows="2" placeholder="Bharat ka samvidhan kab lagu hua?"></textarea></div>
      <div class="form-grid">
        <div class="form-group"><label>Option A *</label><input class="input" id="qA" /></div>
        <div class="form-group"><label>Option B *</label><input class="input" id="qB" /></div>
        <div class="form-group"><label>Option C</label><input class="input" id="qC" /></div>
        <div class="form-group"><label>Option D</label><input class="input" id="qD" /></div>
        <div class="form-group"><label>Correct Answer</label>
          <select id="qAns"><option value="A">Option A</option><option value="B">Option B</option><option value="C">Option C</option><option value="D">Option D</option></select>
        </div>
        <div class="form-group"><label>Marks</label><input type="number" class="input" id="qMarks" value="1" /></div>
        <div class="form-group full"><label>Solution / Explanation (Shown after Submit)</label><input class="input" id="qExp" placeholder="Short explanation / trick (Optional)" /></div>
      </div>
      <button class="btn btn-primary" style="width:100%;margin-bottom:14px;" onclick="BizExamMod.saveQuestion('${testId}')">+ Add Question to Test</button>
      ${qList.length ? `
        <div style="border-top:1px solid var(--border);padding-top:10px;max-height:220px;overflow-y:auto;">
          <div style="font-size:12px;font-weight:700;margin-bottom:6px;">Added Questions (${qList.length}):</div>
          ${qList.map((item, idx) => {
            const kAns = keyMap[idx]?.ans || item.ans || "-";
            return `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 8px;border:1px solid var(--border);border-radius:8px;margin-bottom:6px;font-size:12px;">
              <div><b>Q${idx + 1}.</b> ${EduSaaS.esc(item.q)} <span class="badge b-green" style="margin-left:4px;">Ans: ${EduSaaS.esc(kAns)}</span></div>
              <button class="btn btn-danger btn-sm" onclick="BizExamMod.deleteQuestion('${testId}', ${idx})">✕</button>
            </div>`;
          }).join("")}
        </div>
      ` : ""}
    `, "640px");
  },

  saveQuestion(testId) {
    if (!EduSaaS.canWrite()) return;
    const test = (EduSaaS.data.mcqTests || {})[testId];
    if (!test) return;
    const q = document.getElementById("qText").value.trim();
    const A = document.getElementById("qA").value.trim();
    const B = document.getElementById("qB").value.trim();
    if (!q || !A || !B) return EduSaaS.toast("Question aur kam se kam Option A & B zaroori hain.");
    const qList = Array.isArray(test.questions) ? [...test.questions] : Object.values(test.questions || {});
    const ans = document.getElementById("qAns").value;
    const exp = (document.getElementById("qExp")?.value || "").trim();
    const idx = qList.length;

    qList.push({
      type: "mcq",
      q, A, B,
      C: document.getElementById("qC").value.trim(),
      D: document.getElementById("qD").value.trim(),
      marks: Number(document.getElementById("qMarks").value || 1)
    });

    const tid = EduSaaS.session.tenantId;
    Promise.all([
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/mcqTests/${testId}/questions`).set(qList),
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/examKeys/${testId}/${idx}`).set({ ans, exp, type: "mcq", marks: Number(document.getElementById("qMarks").value || 1) })
    ]).then(() => {
      EduSaaS.toast(`Question #${qList.length} added! (Answer Key saved separately)`);
      setTimeout(() => this.openAddQuestionModal(testId), 120);
    });
  },

  deleteQuestion(testId, idx) {
    if (!EduSaaS.canWrite()) return;
    const test = (EduSaaS.data.mcqTests || {})[testId];
    if (!test) return;
    const qList = Array.isArray(test.questions) ? [...test.questions] : Object.values(test.questions || {});
    const oldKeys = ((EduSaaS.data.examKeys || {})[testId]) || {};
    const nextKeys = {};
    let kIdx = 0;
    qList.forEach((item, i) => {
      if (i === idx) return;
      nextKeys[kIdx] = oldKeys[i] || { ans: item.ans || "", exp: item.exp || "", type: item.type || "mcq", marks: Number(item.marks || 1) };
      kIdx++;
    });
    qList.splice(idx, 1);
    const tid = EduSaaS.session.tenantId;
    Promise.all([
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/mcqTests/${testId}/questions`).set(qList),
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/examKeys/${testId}`).set(nextKeys)
    ]).then(() => {
      EduSaaS.toast("Question removed!");
      setTimeout(() => this.openAddQuestionModal(testId), 120);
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

  /* ---------------- 3. EXPENSES & TEACHER PAYROLL ---------------- */
  addExpense() {
    if (!EduSaaS.canWrite()) return;
    const title = document.getElementById("exTitle").value.trim();
    const amt = Number(document.getElementById("exAmt").value || 0);
    if (!title || amt <= 0) return EduSaaS.toast("Expense Title aur valid Amount dalein.");
    const id = "EXP_" + Date.now();
    const cat = document.getElementById("exCat").value;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/expenses/${id}`).set({
      id, title, category: cat, amount: amt, date: EduSaaS.today(), ts: Date.now()
    }).then(() => {
      EduSaaS.log("Add Expense", `${title} — ₹${amt} (${cat})`);
      EduSaaS.toast("Expense recorded!");
    });
  },

  exportExpensesCSV() {
    const exps = Object.values(EduSaaS.data.expenses || {}).reverse();
    if (!exps.length) return EduSaaS.toast("Export karne ke liye koi expense nahi hai.");
    EduSaaS.downloadCSV(
      `expenses-${EduSaaS.today()}.csv`,
      ["Date", "Title", "Category", "Amount"],
      exps.map(x => [x.date || "", x.title || "", x.category || "", x.amount || 0])
    );
  },

  countTeacherPresentDays(teacherId, monthYYYYMM) {
    const map = (EduSaaS.data.teacherAttendance || {})[teacherId] || {};
    let present = 0;
    Object.keys(map).forEach(dt => {
      if (dt.startsWith(monthYYYYMM)) {
        const st = map[dt]?.status || map[dt];
        if (st === "Present" || st === "P") present++;
      }
    });
    return present;
  },

  openPaySalaryModal(teacherId) {
    if (!EduSaaS.canWrite()) return;
    const t = (EduSaaS.data.teachers || {})[teacherId];
    if (!t) return;
    const month = this.payrollMonth;
    const presentDays = this.countTeacherPresentDays(teacherId, month);
    const baseSalary = Number(t.monthlySalary || 0);

    EduSaaS.modal(`Pay Teacher Salary — ${t.name}`, `
      <div style="font-size:12.5px;background:#f8fafc;border:1px solid var(--border);border-radius:8px;padding:10px;margin-bottom:12px;">
        <b>Month:</b> ${EduSaaS.esc(month)} &nbsp;|&nbsp; <b>Attendance Present:</b> ${presentDays} days &nbsp;|&nbsp; <b>Base Monthly Salary:</b> ₹${baseSalary}
      </div>
      <div class="form-grid">
        <div class="form-group full"><label>Salary Calculation Mode</label>
          <select id="salCalcType" onchange="BizExamMod.toggleSalMode(${baseSalary})">
            <option value="monthly">Fixed Monthly Salary</option>
            <option value="lecture">Per-Lecture / Per-Class Basis</option>
          </select>
        </div>
        <div class="form-group" id="salLecCountWrap" style="display:none;"><label>Total Lectures Taken</label><input type="number" class="input" id="salLectures" value="${presentDays}" oninput="BizExamMod.recalcSalaryNet()" /></div>
        <div class="form-group" id="salLecRateWrap" style="display:none;"><label>Rate Per Lecture (₹)</label><input type="number" class="input" id="salLecRate" value="300" oninput="BizExamMod.recalcSalaryNet()" /></div>
        <div class="form-group"><label>Basic / Calculated Salary (₹)</label><input type="number" class="input" id="salBase" value="${baseSalary}" oninput="BizExamMod.recalcSalaryNet()" /></div>
        <div class="form-group"><label>Bonus / Extra Class (₹)</label><input type="number" class="input" id="salBonus" value="0" oninput="BizExamMod.recalcSalaryNet()" /></div>
        <div class="form-group"><label>Deduction / Leave Cut (₹)</label><input type="number" class="input" id="salDed" value="0" oninput="BizExamMod.recalcSalaryNet()" /></div>
        <div class="form-group"><label>Net Payable (₹) *</label><input type="number" class="input" id="salNet" value="${baseSalary}" style="font-weight:800;color:var(--success);" /></div>
        <div class="form-group"><label>Payment Mode</label>
          <select id="salMode"><option value="UPI">UPI</option><option value="Bank Transfer">Bank Transfer</option><option value="Cash">Cash</option><option value="Cheque">Cheque</option></select>
        </div>
        <div class="form-group"><label>Remarks</label><input class="input" id="salNote" placeholder="Salary for ${EduSaaS.esc(month)}" value="Salary for ${EduSaaS.esc(month)}" /></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-success" onclick="BizExamMod.confirmPaySalary('${teacherId}')">Pay &amp; Record Expense</button>
      </div>
    `, "580px");
  },

  toggleSalMode(defaultBase) {
    const mode = document.getElementById("salCalcType")?.value || "monthly";
    const isLec = mode === "lecture";
    const w1 = document.getElementById("salLecCountWrap");
    const w2 = document.getElementById("salLecRateWrap");
    if (w1) w1.style.display = isLec ? "block" : "none";
    if (w2) w2.style.display = isLec ? "block" : "none";
    const baseEl = document.getElementById("salBase");
    if (!isLec && baseEl) baseEl.value = defaultBase;
    this.recalcSalaryNet();
  },

  recalcSalaryNet() {
    const mode = document.getElementById("salCalcType")?.value || "monthly";
    const baseEl = document.getElementById("salBase");
    if (mode === "lecture" && baseEl) {
      const cnt = Number(document.getElementById("salLectures")?.value || 0);
      const rate = Number(document.getElementById("salLecRate")?.value || 0);
      baseEl.value = cnt * rate;
    }
    const base = Number(baseEl?.value || 0);
    const bonus = Number(document.getElementById("salBonus")?.value || 0);
    const ded = Number(document.getElementById("salDed")?.value || 0);
    const netEl = document.getElementById("salNet");
    if (netEl) netEl.value = Math.max(0, base + bonus - ded);
  },

  confirmPaySalary(teacherId) {
    if (!EduSaaS.canWrite()) return;
    const t = (EduSaaS.data.teachers || {})[teacherId];
    if (!t) return;
    const base = Number(document.getElementById("salBase").value || 0);
    const bonus = Number(document.getElementById("salBonus").value || 0);
    const deduction = Number(document.getElementById("salDed").value || 0);
    const netAmount = Number(document.getElementById("salNet").value || 0);
    const mode = document.getElementById("salMode").value;
    const note = document.getElementById("salNote").value.trim();
    if (netAmount <= 0) return EduSaaS.toast("Valid Net Salary amount dalein.");

    const month = this.payrollMonth;
    const presentDays = this.countTeacherPresentDays(teacherId, month);
    const payId = "SAL_" + Date.now();
    const expId = "EXP_SAL_" + Date.now();
    const tid = EduSaaS.session.tenantId;

    const salObj = {
      id: payId,
      teacherId,
      teacherName: t.name,
      subject: t.subject || "",
      month,
      presentDays,
      base,
      bonus,
      deduction,
      netAmount,
      mode,
      note,
      date: EduSaaS.today(),
      ts: Date.now()
    };

    const updates = {};
    updates[`${EduSaaS.TENANT_ROOT}/${tid}/salaryPayments/${payId}`] = salObj;
    updates[`${EduSaaS.TENANT_ROOT}/${tid}/expenses/${expId}`] = {
      id: expId,
      title: `Salary: ${t.name} (${month})`,
      category: "Teacher Salary",
      amount: netAmount,
      date: EduSaaS.today(),
      salaryPaymentId: payId,
      ts: Date.now()
    };

    EduSaaS.db.ref().update(updates).then(() => {
      EduSaaS.log("Pay Salary", `${t.name} (${month}) — ₹${netAmount} via ${mode}`);
      EduSaaS.closeModal();
      EduSaaS.toast(`Salary ₹${netAmount} paid & added to Expenses!`);
    });
  },

  printSalarySlip(payId) {
    const p = (EduSaaS.data.salaryPayments || {})[payId];
    if (!p) return;
    const m = EduSaaS.tenantMeta || {};
    const logo = m.logoUrl
      ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:52px;height:52px;border-radius:8px;object-fit:cover;"/>`
      : "";
    EduSaaS.printA4(`
      <div style="border:2px solid #0f172a;padding:24px;font-family:Inter,sans-serif;max-width:700px;margin:0 auto;">
        <div style="display:flex;align-items:center;gap:14px;border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:16px;">
          ${logo}
          <div style="flex:1;">
            <h2 style="margin:0;font-size:20px;">${EduSaaS.esc(m.name || "Coaching Institute")}</h2>
            <div style="font-size:12px;color:#475569;">${EduSaaS.esc(m.city || "")} ${m.mobile ? "• " + EduSaaS.esc(m.mobile) : ""}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-weight:800;font-size:14px;color:#1e3a8a;">SALARY SLIP</div>
            <div style="font-size:11px;color:#475569;">Month: ${EduSaaS.esc(p.month)}</div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
          <tr><td style="padding:6px 0;"><b>Teacher Name:</b> ${EduSaaS.esc(p.teacherName)}</td><td style="padding:6px 0;"><b>Slip ID:</b> ${EduSaaS.esc(p.id)}</td></tr>
          <tr><td style="padding:6px 0;"><b>Subject:</b> ${EduSaaS.esc(p.subject || "-")}</td><td style="padding:6px 0;"><b>Pay Date:</b> ${EduSaaS.formatDMY(p.date)}</td></tr>
          <tr><td style="padding:6px 0;"><b>Attendance Present:</b> ${p.presentDays || 0} Days</td><td style="padding:6px 0;"><b>Payment Mode:</b> ${EduSaaS.esc(p.mode || "Cash")}</td></tr>
        </table>
        <table style="width:100%;border-collapse:collapse;font-size:13px;border:1px solid #cbd5e1;">
          <tr style="background:#f8fafc;"><th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Particulars</th><th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Amount (₹)</th></tr>
          <tr><td style="padding:8px;border:1px solid #cbd5e1;">Basic Monthly Salary</td><td style="text-align:right;padding:8px;border:1px solid #cbd5e1;">₹${p.base || 0}</td></tr>
          <tr><td style="padding:8px;border:1px solid #cbd5e1;">Bonus / Extra Classes</td><td style="text-align:right;padding:8px;border:1px solid #cbd5e1;">+ ₹${p.bonus || 0}</td></tr>
          <tr><td style="padding:8px;border:1px solid #cbd5e1;">Deductions / Leave Cut</td><td style="text-align:right;padding:8px;border:1px solid #cbd5e1;">- ₹${p.deduction || 0}</td></tr>
          <tr style="background:#eff6ff;font-weight:800;"><td style="padding:10px;border:1px solid #cbd5e1;">Net Salary Paid</td><td style="text-align:right;padding:10px;border:1px solid #cbd5e1;font-size:15px;">₹${p.netAmount}</td></tr>
        </table>
        <div style="display:flex;justify-content:space-between;margin-top:46px;font-size:12px;">
          <div>Teacher Signature</div>
          <div><b>Authorised Signatory (${EduSaaS.esc(m.name || "")})</b></div>
        </div>
      </div>
    `);
  },

  /* ---------------- 4. SETTINGS, LOGO, OWNER PIN & SUPPORT ---------------- */
  async uploadLogo(inp) {
    if (!EduSaaS.canWrite()) return;
    if (!inp.files || !inp.files[0]) return;
    EduSaaS.toast("Compressing & uploading Institute Logo...");
    try {
      const url = await EduSaaS.uploadImage(inp.files[0], true);
      await EduSaaS.db.ref(`${EduSaaS.SAAS_ROOT}/coachings/${EduSaaS.session.tenantId}/logoUrl`).set(url);
      EduSaaS.log("Update Logo", "Institute Logo updated");
      EduSaaS.toast("Institute Logo updated across all Receipts, ID Cards & Notices!");
    } catch (err) {
      EduSaaS.toast("Logo upload failed: " + (err.message || "Error"));
    }
  },

  saveInstituteDetails() {
    if (!EduSaaS.canWrite()) return;
    const name = document.getElementById("stCName").value.trim();
    const city = document.getElementById("stCCity").value.trim();
    const mobile = document.getElementById("stCMob").value.trim();
    if (!name) return EduSaaS.toast("Coaching Name empty nahi ho sakta.");
    EduSaaS.db.ref(`${EduSaaS.SAAS_ROOT}/coachings/${EduSaaS.session.tenantId}`).update({ name, city, mobile }).then(() => {
      EduSaaS.log("Update Institute Profile", `${name} (${city})`);
      EduSaaS.toast("Institute profile saved!");
    });
  },

  saveOwnerPin() {
    if (!EduSaaS.canWrite()) return;
    if (EduSaaS.session.role !== "Owner Admin") return EduSaaS.toast("Sirf Owner Admin Security PIN badal sakte hain.");
    const pin = (document.getElementById("stOwnerPin")?.value || "").trim();
    if (pin && pin.length < 4) return EduSaaS.toast("Security PIN kam se kam 4 digits ka rakhein (ya remove karne ke liye blank chhod kar Clear dabayein).");
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/settings/ownerPin`).set(pin).then(() => {
      EduSaaS.log("Owner Security PIN", pin ? "Owner PIN updated" : "Owner PIN removed");
      EduSaaS.toast(pin ? "Owner Security PIN set ho gaya!" : "Owner Security PIN hataya gaya.");
    });
  },

  submitSupportTicket() {
    const subj = (document.getElementById("supSubj")?.value || "").trim();
    const msg = (document.getElementById("supMsg")?.value || "").trim();
    const priority = document.getElementById("supPrio")?.value || "Normal";
    if (!subj || !msg) return EduSaaS.toast("Ticket Subject aur Message dono likhein.");
    const m = EduSaaS.tenantMeta || {};
    const id = "TKT-" + Math.floor(1000 + Math.random() * 8999);
    EduSaaS.db.ref(`${EduSaaS.SAAS_ROOT}/tickets/${id}`).set({
      id,
      coachingId: m.id || EduSaaS.session.tenantId,
      coachingName: m.name || EduSaaS.session.tenantId,
      subject: subj,
      priority,
      status: "Open",
      createdAt: EduSaaS.nowStamp(),
      replies: [{ sender: m.owner || EduSaaS.session.staffName || "Owner", text: msg, time: EduSaaS.nowStamp(), isAdmin: false }]
    }).then(() => {
      EduSaaS.log("Support Ticket", `${id}: ${subj}`);
      document.getElementById("supSubj").value = "";
      document.getElementById("supMsg").value = "";
      EduSaaS.toast(`Ticket ${id} Super Admin ko bhej diya gaya!`);
    });
  },

  downloadFullBackupJSON() {
    const payload = {
      exportedAt: new Date().toISOString(),
      tenantId: EduSaaS.session.tenantId,
      institute: EduSaaS.tenantMeta,
      data: EduSaaS.data
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `younex-backup-${EduSaaS.session.tenantId}-${EduSaaS.today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    EduSaaS.log("DATA_BACKUP", "Downloaded full institute JSON backup");
    EduSaaS.toast("Full coaching data backup download ho gaya!");
  }
};

/* =========================================================================
   REGISTER MODULE 2: ADMISSION ENQUIRIES CRM
   ========================================================================= */
EduSaaS.registerModule({
  id: "enquiries",
  title: "Admission Enquiries",
  shortTitle: "Leads",
  icon: "support_agent",
  featureKey: "enquiry_crm",
  order: 2,
  render(el, app) {
    const all = Object.values(app.data.enquiries || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const courses = Object.values(app.data.courses || {});
    const fStatus = BizExamMod.enqStatusFilter;
    const q = (BizExamMod.enqSearch || "").toLowerCase();

    const hotCnt = all.filter(e => (e.status || "Hot Lead") === "Hot Lead").length;
    const demoCnt = all.filter(e => e.status === "Demo Done").length;
    const convCnt = all.filter(e => e.status === "Converted").length;
    const todayIso = app.today();
    const followTodayCnt = all.filter(e => e.followUpDate && e.followUpDate <= todayIso && e.status !== "Converted" && e.status !== "Closed").length;

    const list = all.filter(e => {
      const st = e.status || "Hot Lead";
      const okSt = fStatus === "All"
        ? true
        : fStatus === "TODAY_FOLLOWUP"
          ? (e.followUpDate && e.followUpDate <= todayIso && st !== "Converted" && st !== "Closed")
          : st === fStatus;
      const okQ = !q || (e.name || "").toLowerCase().includes(q) || (e.mobile || "").includes(q) || (e.course || "").toLowerCase().includes(q);
      return okSt && okQ;
    });

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title">Admission Enquiry &amp; Demo Class CRM</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <span class="badge b-red">Hot: ${hotCnt}</span>
            <span class="badge b-yellow">Demo: ${demoCnt}</span>
            <span class="badge b-green">Converted: ${convCnt}</span>
            <button class="btn btn-primary btn-sm" onclick="BizExamMod.openShareAdmissionModal()">Share Online Form &amp; QR</button>
            <button class="btn btn-outline btn-sm" onclick="BizExamMod.exportEnquiriesCSV()">Export CSV</button>
          </div>
        </div>
        <div class="toolbar">
          <input class="input" id="eqName" placeholder="Student Name *" />
          <input class="input" id="eqMob" placeholder="Mobile Number *" />
          <input class="input" id="eqCourse" list="eqCourseList" placeholder="Interested Course" />
          <datalist id="eqCourseList">${courses.map(c => `<option value="${app.esc(c.name)}"></option>`).join("")}</datalist>
          <input type="date" class="input" id="eqFollowDate" title="Next Follow-up Date" />
          <input class="input" id="eqNote" placeholder="Follow-up Note (Optional)" />
          <button class="btn btn-primary" onclick="BizExamMod.addEnquiry()">+ Add Lead</button>
        </div>
        <div class="toolbar">
          <input class="input" style="max-width:260px;" placeholder="Search leads..." value="${app.esc(BizExamMod.enqSearch)}" oninput="BizExamMod.enqSearch=this.value;EduSaaS.renderAll();" />
          <select style="max-width:220px;" onchange="BizExamMod.enqStatusFilter=this.value;EduSaaS.renderAll();">
            <option value="All" ${fStatus === "All" ? "selected" : ""}>All Status (${all.length})</option>
            <option value="TODAY_FOLLOWUP" ${fStatus === "TODAY_FOLLOWUP" ? "selected" : ""}>Follow-up Due Today (${followTodayCnt})</option>
            <option value="Hot Lead" ${fStatus === "Hot Lead" ? "selected" : ""}>Hot Lead</option>
            <option value="Demo Done" ${fStatus === "Demo Done" ? "selected" : ""}>Demo Done</option>
            <option value="Converted" ${fStatus === "Converted" ? "selected" : ""}>Converted</option>
            <option value="Closed" ${fStatus === "Closed" ? "selected" : ""}>Closed</option>
          </select>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Date &amp; Follow-up</th><th>Student</th><th>Mobile</th><th>Course &amp; Note</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>${list.map(e => {
            const st = e.status || "Hot Lead";
            const waText = encodeURIComponent(`Namaste ${e.name}, ${app.tenantMeta.name || "humare institute"} me ${e.course || "aapke course"} ke new batch ki jankari ke liye call/message karein.`);
            return `<tr>
              <td>
                ${app.formatDMY(e.date)}
                ${e.source === "Online Form" ? `<div><span class="badge b-blue">Online Form</span></div>` : ""}
                ${e.followUpDate && st !== "Converted" && st !== "Closed" ? `<div style="font-size:10.5px;margin-top:2px;"><span class="badge ${e.followUpDate <= todayIso ? 'b-red' : 'b-yellow'}">Call: ${app.formatDMY(e.followUpDate)}</span></div>` : ""}
              </td>
              <td><b>${app.esc(e.name)}</b></td>
              <td>${app.esc(e.mobile)}</td>
              <td>${app.esc(e.course || "-")}${e.note ? `<div style="font-size:11px;color:var(--muted);">${app.esc(e.note)}</div>` : ""}</td>
              <td>
                <select class="input" style="padding:4px 8px;font-size:12px;width:auto;" onchange="BizExamMod.updateEnquiryStatus('${e.id}', this.value)">
                  ${["Hot Lead", "Demo Done", "Converted", "Closed"].map(opt => `<option value="${opt}" ${st === opt ? "selected" : ""}>${opt}</option>`).join("")}
                </select>
              </td>
              <td style="display:flex;gap:6px;flex-wrap:wrap;">
                ${st !== "Converted" ? `<button class="btn btn-primary btn-sm" onclick="BizExamMod.convertEnquiryToStudent('${e.id}')">Admit →</button>` : `<span class="badge b-green">Admitted</span>`}
                <a class="btn btn-success btn-sm" target="_blank" rel="noopener" href="https://wa.me/91${app.esc((e.mobile || '').replace(/\D/g, '').slice(-10))}?text=${waText}">WhatsApp</a>
                <button class="btn btn-danger btn-sm" onclick="BizExamMod.confirmDeleteNode('enquiries','${e.id}','${app.esc(e.name).replace(/'/g, "")}')">Delete</button>
              </td>
            </tr>`;
          }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No enquiries found.</td></tr>`}</tbody>
        </table></div>
      </div>`;
  }
});

/* =========================================================================
   REGISTER MODULE 12: ONLINE MCQ & CBT ENGINE
   ========================================================================= */
EduSaaS.registerModule({
  id: "mcq",
  title: "Online MCQ & CBT",
  shortTitle: "MCQ Test",
  icon: "quiz",
  featureKey: "online_mcq",
  order: 12,
  render(el, app) {
    const tests = Object.values(app.data.mcqTests || {}).reverse();
    el.innerHTML = `<div class="card">
      <div class="card-header">
        <div class="card-title">Online MCQ / CBT Test Engine (Synced with Student App)</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn btn-outline btn-sm" onclick="BizExamMod.printA4OmrSheet(50)">Quick 50-Q OMR</button>
          <button class="btn btn-outline btn-sm" onclick="BizExamMod.printA4OmrSheet(100)">Quick 100-Q OMR</button>
          <button class="btn btn-primary btn-sm" onclick="BizExamMod.openCreateMcqModal()">+ Create MCQ Test</button>
        </div>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Test Title</th><th>Batch</th><th>Timer</th><th>Neg. Mark</th><th>Questions</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>${tests.map(t => {
          const qCnt = Array.isArray(t.questions) ? t.questions.length : Object.keys(t.questions || {}).length;
          const pub = t.published !== false;
          return `<tr>
            <td><b>${app.esc(t.title)}</b></td>
            <td><span class="badge b-blue">${app.esc(t.batch || "All Batches")}</span></td>
            <td>${t.durationMin || 30} min</td>
            <td>-${t.negativeMark || 0}</td>
            <td><b>${qCnt} Qs</b></td>
            <td><span class="badge ${pub ? "b-green" : "b-yellow"}">${pub ? "Live" : "Draft"}</span></td>
            <td style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" onclick="BizExamMod.openAddQuestionModal('${t.id}')">Questions (${qCnt})</button>
              <button class="btn btn-outline btn-sm" onclick="BizExamMod.toggleMcqPublish('${t.id}', ${pub})">${pub ? "Hide" : "Publish"}</button>
              <button class="btn btn-danger btn-sm" onclick="BizExamMod.confirmDeleteNode('mcqTests','${t.id}','${app.esc(t.title).replace(/'/g, "")}')">Delete</button>
            </td>
          </tr>`;
        }).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);">No online MCQ tests yet. Click "+ Create MCQ Test" to start.</td></tr>`}</tbody>
      </table></div></div>`;
  }
});

/* =========================================================================
   REGISTER MODULE 15: EXPENSES & TEACHER PAYROLL
   ========================================================================= */
EduSaaS.registerModule({
  id: "expenses",
  title: "Expenses & Payroll",
  shortTitle: "Expenses",
  icon: "account_balance_wallet",
  featureKey: "expense_payroll",
  order: 15,
  render(el, app) {
    const tab = BizExamMod.expSubTab;
    const allExps = Object.values(app.data.expenses || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const totalExp = allExps.reduce((s, x) => s + Number(x.amount || 0), 0);
    const totalFee = Object.values(app.data.feePayments || {}).filter(p => p.status === "Paid").reduce((s, p) => s + Number(p.amount || 0), 0);
    const netProfit = totalFee - totalExp;

    let bodyHtml = "";

    if (tab === "expenses") {
      const cat = BizExamMod.expCatFilter;
      const filtered = allExps.filter(x => cat === "All" || x.category === cat);
      bodyHtml = `
        <div class="kpi-grid" style="margin-bottom:14px;">
          <div class="kpi-card"><div class="kpi-label">Total Fee Income</div><div class="kpi-val" style="color:var(--success);">₹${totalFee}</div></div>
          <div class="kpi-card"><div class="kpi-label">Total Expenses</div><div class="kpi-val" style="color:var(--danger);">₹${totalExp}</div></div>
          <div class="kpi-card"><div class="kpi-label">Net Profit / Balance</div><div class="kpi-val" style="color:${netProfit >= 0 ? "var(--primary)" : "var(--danger)"};">₹${netProfit}</div></div>
        </div>
        <div class="card">
          <div class="card-header">
            <div class="card-title">Coaching Expenses Ledger</div>
            <button class="btn btn-outline btn-sm" onclick="BizExamMod.exportExpensesCSV()">Export CSV</button>
          </div>
          <div class="toolbar">
            <input class="input" id="exTitle" placeholder="Expense Title (Rent / Bill / Printing)" />
            <select id="exCat">
              <option value="Teacher Salary">Teacher Salary</option>
              <option value="Room Rent">Room Rent</option>
              <option value="Electricity & Internet">Electricity & Internet</option>
              <option value="Printing & Stationery">Printing & Stationery</option>
              <option value="Marketing & Ads">Marketing & Ads</option>
              <option value="Other">Other</option>
            </select>
            <input type="number" class="input" id="exAmt" placeholder="Amount ₹" />
            <button class="btn btn-primary" onclick="BizExamMod.addExpense()">+ Add Expense</button>
          </div>
          <div class="toolbar">
            <select style="max-width:220px;" onchange="BizExamMod.expCatFilter=this.value;EduSaaS.renderAll();">
              <option value="All" ${cat === "All" ? "selected" : ""}>All Categories (${allExps.length})</option>
              ${["Teacher Salary", "Room Rent", "Electricity & Internet", "Printing & Stationery", "Marketing & Ads", "Other"].map(c => `<option value="${c}" ${cat === c ? "selected" : ""}>${c}</option>`).join("")}
            </select>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Date</th><th>Title</th><th>Category</th><th>Amount</th><th>Action</th></tr></thead>
            <tbody>${filtered.map(x => `
              <tr>
                <td>${app.formatDMY(x.date)}</td>
                <td><b>${app.esc(x.title)}</b></td>
                <td><span class="badge b-gray">${app.esc(x.category)}</span></td>
                <td style="color:var(--danger);font-weight:700;">₹${x.amount}</td>
                <td><button class="btn btn-danger btn-sm" onclick="BizExamMod.confirmDeleteNode('expenses','${x.id}','${app.esc(x.title).replace(/'/g, "")}')">Delete</button></td>
              </tr>
            `).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">No expenses recorded yet.</td></tr>`}</tbody>
          </table></div>
        </div>`;
    } else {
      const month = BizExamMod.payrollMonth;
      const teachers = Object.values(app.data.teachers || {}).filter(t => t.status !== "Inactive");
      const salPays = Object.values(app.data.salaryPayments || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0));
      const paidMap = {};
      salPays.forEach(p => { if (p.month === month) paidMap[p.teacherId] = p; });

      bodyHtml = `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Monthly Teacher Salary / Payroll Manager</div>
            <div style="display:flex;align-items:center;gap:8px;">
              <label style="font-size:12px;font-weight:600;">Month:</label>
              <input type="month" class="input" style="width:auto;" value="${app.esc(month)}" onchange="BizExamMod.payrollMonth=this.value;EduSaaS.renderAll();" />
            </div>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Teacher</th><th>Subject</th><th>Present (${app.esc(month)})</th><th>Monthly Salary</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>${teachers.map(t => {
              const pDays = BizExamMod.countTeacherPresentDays(t.id, month);
              const paidRec = paidMap[t.id];
              return `<tr>
                <td><b>${app.esc(t.name)}</b><br/><span style="font-size:11px;color:var(--muted);">${app.esc(t.mobile || "")}</span></td>
                <td>${app.esc(t.subject || "-")}</td>
                <td><span class="badge b-blue">${pDays} Days</span></td>
                <td><b>₹${Number(t.monthlySalary || 0)}</b></td>
                <td>${paidRec ? `<span class="badge b-green">Paid ₹${paidRec.netAmount}</span>` : `<span class="badge b-yellow">Pending</span>`}</td>
                <td style="display:flex;gap:6px;">
                  ${paidRec
                    ? `<button class="btn btn-outline btn-sm" onclick="BizExamMod.printSalarySlip('${paidRec.id}')">Print Slip</button>`
                    : `<button class="btn btn-success btn-sm" onclick="BizExamMod.openPaySalaryModal('${t.id}')">Pay Salary</button>`}
                </td>
              </tr>`;
            }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No active teachers found. Teachers tab me Monthly Salary set karein.</td></tr>`}</tbody>
          </table></div>
        </div>
        <div class="card">
          <div class="card-header"><div class="card-title">Salary Payment History (${salPays.length})</div></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Date</th><th>Month</th><th>Teacher</th><th>Mode</th><th>Net Paid</th><th>Action</th></tr></thead>
            <tbody>${salPays.map(p => `
              <tr>
                <td>${app.formatDMY(p.date)}</td>
                <td><span class="badge b-blue">${app.esc(p.month)}</span></td>
                <td><b>${app.esc(p.teacherName)}</b></td>
                <td>${app.esc(p.mode || "Cash")}</td>
                <td style="font-weight:700;color:var(--success);">₹${p.netAmount}</td>
                <td><button class="btn btn-outline btn-sm" onclick="BizExamMod.printSalarySlip('${p.id}')">Salary Slip</button></td>
              </tr>
            `).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">Abhi koi salary payment record nahi hai.</td></tr>`}</tbody>
          </table></div>
        </div>`;
    }

    el.innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
        <button class="btn ${tab === "expenses" ? "btn-primary" : "btn-outline"} btn-sm" onclick="BizExamMod.expSubTab='expenses';EduSaaS.renderAll();">1. Coaching Expenses & Profit</button>
        <button class="btn ${tab === "payroll" ? "btn-primary" : "btn-outline"} btn-sm" onclick="BizExamMod.expSubTab='payroll';EduSaaS.renderAll();">2. Teacher Salary / Payroll</button>
      </div>
      ${bodyHtml}
    `;
  }
});

/* =========================================================================
   REGISTER MODULE 17: SETTINGS, OWNER PIN & SUBSCRIPTION SUPPORT
   ========================================================================= */
EduSaaS.registerModule({
  id: "settings",
  title: "Settings, PIN & Plan",
  shortTitle: "Settings",
  icon: "settings",
  featureKey: null,
  order: 17,
  render(el, app) {
    const m = app.tenantMeta || {};
    const ownerPin = (app.data.settings && app.data.settings.ownerPin) ? app.data.settings.ownerPin : "";
    const activeStu = Object.values(app.data.students || {}).filter(s => s.status === "Active").length;
    const limit = app.getStudentLimit();

    el.innerHTML = `
      <div class="card">
        <div class="card-header"><div class="card-title">1. Institute Profile & Brand Logo (Auto-applied to Receipts, ID Cards & Notices)</div></div>
        <div class="form-group">
          <label>Upload Institute Logo (Auto-compressed ~35KB)</label>
          <div style="display:flex;align-items:center;gap:12px;">
            ${m.logoUrl ? `<img src="${app.esc(m.logoUrl)}" style="width:54px;height:54px;border-radius:10px;object-fit:cover;border:1px solid var(--border);"/>` : ""}
            <input type="file" accept="image/*" class="input" onchange="BizExamMod.uploadLogo(this)" />
          </div>
        </div>
        <div class="form-grid">
          <div class="form-group"><label>Coaching Name *</label><input class="input" id="stCName" value="${app.esc(m.name || '')}" /></div>
          <div class="form-group"><label>City / Full Address</label><input class="input" id="stCCity" value="${app.esc(m.city || '')}" /></div>
          <div class="form-group"><label>Official Mobile</label><input class="input" id="stCMob" value="${app.esc(m.mobile || '')}" /></div>
          <div class="form-group"><label>Tenant ID</label><input class="input" value="${app.esc(m.id || app.session.tenantId)}" disabled /></div>
        </div>
        <button class="btn btn-primary" onclick="BizExamMod.saveInstituteDetails()">Save Institute Details</button>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">2. Owner Login Security PIN</div>
          <span class="badge ${ownerPin ? "b-green" : "b-yellow"}">${ownerPin ? "PIN Lock Enabled" : "No PIN Set"}</span>
        </div>
        <p style="font-size:12.5px;color:var(--muted);margin-bottom:12px;">
          Security PIN set karne ke baad Owner login karte waqt Tenant ID + Mobile/Email ke sath yeh PIN dalna zaroori hoga.
        </p>
        <div class="toolbar">
          <input type="password" class="input" style="max-width:260px;" id="stOwnerPin" value="${app.esc(ownerPin)}" placeholder="4-6 digit Security PIN (e.g. 2580)" />
          <button class="btn btn-primary" onclick="BizExamMod.saveOwnerPin()">Save Owner PIN</button>
          ${ownerPin ? `<button class="btn btn-outline" onclick="document.getElementById('stOwnerPin').value='';BizExamMod.saveOwnerPin();">Remove PIN</button>` : ""}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">3. Subscription Plan & Super Admin Support Ticket</div>
          <span class="badge ${app.isLocked() ? "b-red" : "b-green"}">${app.esc(m.status || "Active")}</span>
        </div>
        <div class="kpi-grid" style="margin-bottom:14px;">
          <div class="kpi-card"><div class="kpi-label">Active Plan</div><div class="kpi-val" style="font-size:18px;">${app.esc(m.planName || "Launch")}</div></div>
          <div class="kpi-card"><div class="kpi-label">Plan Expiry</div><div class="kpi-val" style="font-size:18px;">${app.formatDMY(m.expiry || "-")}</div></div>
          <div class="kpi-card"><div class="kpi-label">Student Capacity</div><div class="kpi-val" style="font-size:18px;">${activeStu} / ${limit}</div></div>
        </div>
        <div class="form-grid">
          <div class="form-group"><label>Ticket Subject (Renewal / Upgrade / Help) *</label><input class="input" id="supSubj" placeholder="Upgrade to Pro Plan / Renew Subscription / Support" /></div>
          <div class="form-group"><label>Priority</label>
            <select id="supPrio"><option value="Normal">Normal</option><option value="High">High (Urgent)</option></select>
          </div>
        </div>
        <div class="form-group"><label>Message for Super Admin *</label><textarea id="supMsg" rows="3" placeholder="Apni request ya payment reference details likhein..."></textarea></div>
        <button class="btn btn-primary" onclick="BizExamMod.submitSupportTicket()">Send Request to Super Admin</button>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">4. Coaching Data Backup (1-Click Full JSON Export)</div>
          <span class="badge b-blue">Safe Local Copy</span>
        </div>
        <p style="font-size:12.5px;color:var(--muted);margin-bottom:12px;">
          Apne institute ke saare Students, Fees, Receipts, Attendance, Exams, Notices aur Staff records ka complete backup ek click me JSON file me download karein.
        </p>
        <button class="btn btn-outline" onclick="BizExamMod.downloadFullBackupJSON()"><span class="material-icons-round" style="font-size:17px;">download</span> Download Full Institute Backup (.json)</button>
      </div>`;
  }
});
