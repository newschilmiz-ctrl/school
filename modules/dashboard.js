EduSaaS.registerModule({
  id: "dashboard",
  title: "Dashboard",
  shortTitle: "Home",
  icon: "dashboard",
  featureKey: null,
  order: 1,

  render(el, app) {
    const students = Object.values(app.data.students || {});
    const activeStudents = students.filter(s => s.status === "Active");
    const teachers = Object.values(app.data.teachers || {}).filter(t => t.status !== "Inactive");
    const batches = Object.values(app.data.batches || {});
    const payments = Object.values(app.data.feePayments || {}).filter(p => p.status === "Paid");
    const expenses = Object.values(app.data.expenses || {});
    const enquiries = Object.values(app.data.enquiries || {}).filter(e => e.status !== "Converted" && e.status !== "Closed");

    const activeStu = activeStudents.length;
    const collected = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const totalExp = expenses.reduce((s, x) => s + Number(x.amount || 0), 0);
    const netProfit = collected - totalExp;
    const due = activeStudents.reduce((s, x) => {
      const netFee = Math.max(0, Number(x.totalFee || 0) - Number(x.discount || 0));
      return s + Math.max(0, netFee - Number(x.paidFee || 0));
    }, 0);

    const todayAttObj = (app.data.attendance || {})[app.today()] || {};
    let todayPresent = 0;
    let todayTotalMarked = 0;
    Object.values(todayAttObj).forEach(batchMap => {
      Object.values(batchMap || {}).forEach(st => {
        todayTotalMarked++;
        if (st === "Present" || st === "Late") todayPresent++;
      });
    });
    const attPct = todayTotalMarked ? Math.round((todayPresent / todayTotalMarked) * 100) : 0;

    const limit = app.getStudentLimit();
    const pct = Math.min(100, Math.round((activeStu / Math.max(1, limit)) * 100));

    el.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Active Students</span><span class="kpi-ico material-icons-round" style="background:#eff6ff;color:#1a56db;">groups</span></div>
          <div class="kpi-val">${activeStu} / ${limit}</div>
          <div class="kpi-sub">Total Registered: ${students.length}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Today Attendance</span><span class="kpi-ico material-icons-round" style="background:#ecfdf5;color:#059669;">fact_check</span></div>
          <div class="kpi-val">${attPct}%</div>
          <div class="kpi-sub">${todayPresent} Present / ${todayTotalMarked} Marked</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Fees Collected</span><span class="kpi-ico material-icons-round" style="background:#d1fae5;color:#059669;">payments</span></div>
          <div class="kpi-val">₹${collected.toLocaleString("en-IN")}</div>
          <div class="kpi-sub">Receipts: ${payments.length} • Net: ₹${netProfit.toLocaleString("en-IN")}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Pending Dues</span><span class="kpi-ico material-icons-round" style="background:#fef3c7;color:#d97706;">pending_actions</span></div>
          <div class="kpi-val" style="color:var(--danger);">₹${due.toLocaleString("en-IN")}</div>
          <div class="kpi-sub">Active Students Due</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Faculty & Batches</span><span class="kpi-ico material-icons-round" style="background:#ede9fe;color:#7c3aed;">person_pin</span></div>
          <div class="kpi-val">${teachers.length} / ${batches.length}</div>
          <div class="kpi-sub">Open Leads: ${enquiries.length}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">Quick Actions (${app.esc(app.session.role)})</div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          ${app.canAccessTab("students") ? `<button class="btn btn-primary btn-sm" onclick="EduSaaS.switchTab('students');setTimeout(()=>StudentsMod.openAddModal(),80)">+ New Admission</button>` : ""}
          ${app.canAccessTab("fees") ? `<button class="btn btn-success btn-sm" onclick="EduSaaS.switchTab('fees');setTimeout(()=>AttFeeMod.openCollectFeeModal(),80)">+ Collect Fee</button>` : ""}
          ${app.canAccessTab("attendance") ? `<button class="btn btn-outline btn-sm" onclick="EduSaaS.switchTab('attendance')">Mark Attendance</button>` : ""}
          ${app.canAccessTab("contentops") ? `<button class="btn btn-outline btn-sm" onclick="EduSaaS.switchTab('contentops')">Publish Notice / Notes</button>` : ""}
          ${app.canAccessTab("enquiries") ? `<button class="btn btn-outline btn-sm" onclick="EduSaaS.switchTab('enquiries')">Admission Leads (${enquiries.length})</button>` : ""}
          ${app.canAccessTab("fullexam") ? `<button class="btn btn-outline btn-sm" onclick="EduSaaS.switchTab('fullexam')">Exam Full Control</button>` : ""}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">Subscription Plan & Capacity (${app.esc(app.tenantMeta.planName)})</div>
          <span class="badge b-active">${pct}% Used • Expires ${app.esc(app.formatDMY(app.tenantMeta.expiry))}</span>
        </div>
        <div class="prog-track"><div class="prog-bar ${pct >= 90 ? 'danger' : pct >= 75 ? 'warn' : ''}" style="width:${pct}%"></div></div>
      </div>
    `;
  }
});
