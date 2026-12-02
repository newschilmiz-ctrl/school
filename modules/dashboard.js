EduSaaS.registerModule({
  id: "dashboard",
  title: "Dashboard",
  shortTitle: "Home",
  icon: "dashboard",
  featureKey: null, // Always unlocked
  order: 1,

  render(el, app) {
    const students = Object.values(app.data.students || {});
    const teachers = Object.values(app.data.teachers || {});
    const batches = Object.values(app.data.batches || {});
    const payments = Object.values(app.data.feePayments || {}).filter(p => p.status === "Paid");

    const activeStu = students.filter(s => s.status === "Active").length;
    const collected = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const due = students.reduce((s, x) => s + Math.max(0, Number(x.totalFee || 0) - Number(x.paidFee || 0)), 0);
    const limit = app.getStudentLimit();
    const pct = Math.min(100, Math.round((activeStu / limit) * 100));

    el.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Active Students</span><span class="kpi-ico material-icons-round" style="background:#eff6ff;color:#1a56db;">groups</span></div>
          <div class="kpi-val">${activeStu} / ${limit}</div>
          <div class="kpi-sub">Total Registered: ${students.length}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Faculty & Batches</span><span class="kpi-ico material-icons-round" style="background:#ede9fe;color:#7c3aed;">person_pin</span></div>
          <div class="kpi-val">${teachers.length} / ${batches.length}</div>
          <div class="kpi-sub">Teachers / Batches</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Fees Collected</span><span class="kpi-ico material-icons-round" style="background:#d1fae5;color:#059669;">payments</span></div>
          <div class="kpi-val">₹${collected.toLocaleString("en-IN")}</div>
          <div class="kpi-sub">Verified Receipts: ${payments.length}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Pending Dues</span><span class="kpi-ico material-icons-round" style="background:#fef3c7;color:#d97706;">pending_actions</span></div>
          <div class="kpi-val" style="color:var(--danger);">₹${due.toLocaleString("en-IN")}</div>
          <div class="kpi-sub">Plan Expiry: ${app.esc(app.tenantMeta.expiry)}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">Subscription Plan & Capacity (${app.esc(app.tenantMeta.planName)})</div>
          <span class="badge b-active">${pct}% Used</span>
        </div>
        <div class="prog-track"><div class="prog-bar ${pct >= 90 ? 'danger' : pct >= 75 ? 'warn' : ''}" style="width:${pct}%"></div></div>
      </div>
    `;
  }
});
