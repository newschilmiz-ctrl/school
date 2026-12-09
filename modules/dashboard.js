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
    const todayIso = app.today();
    const todayMMdd = todayIso.slice(5); // MM-DD

    const activeStu = activeStudents.length;
    const collected = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const totalExp = expenses.reduce((s, x) => s + Number(x.amount || 0), 0);
    const netProfit = collected - totalExp;
    const due = activeStudents.reduce((s, x) => {
      const netFee = Math.max(0, Number(x.totalFee || 0) - Number(x.discount || 0));
      return s + Math.max(0, netFee - Number(x.paidFee || 0));
    }, 0);

    const overdueFees = activeStudents.filter(x => {
      const netFee = Math.max(0, Number(x.totalFee || 0) - Number(x.discount || 0));
      const d = Math.max(0, netFee - Number(x.paidFee || 0));
      return d > 0 && x.nextFeeDueDate && x.nextFeeDueDate <= todayIso;
    });

    const todayBirthdays = activeStudents.filter(s => s.dob && String(s.dob).slice(5) === todayMMdd);
    const pendingLeaves = Object.values(app.data.teacherLeaves || {}).filter(l => (l.status || "Pending") === "Pending");
    const pendingDoubts = Object.values(app.data.doubts || {}).filter(d => d.status !== "Solved");
    const followUpsDue = enquiries.filter(e => e.followUpDate && e.followUpDate <= todayIso);

    // Chronic absentees: students absent >= 3 times across last 7 recorded attendance dates
    const attDates = Object.keys(app.data.attendance || {}).sort().slice(-7);
    const absCounts = {};
    attDates.forEach(dt => {
      Object.values((app.data.attendance || {})[dt] || {}).forEach(batchMap => {
        Object.entries(batchMap || {}).forEach(([stuId, st]) => {
          if (st === "Absent") absCounts[stuId] = (absCounts[stuId] || 0) + 1;
        });
      });
    });
    const chronicAbsentees = activeStudents.filter(s => (absCounts[s.id] || 0) >= 3);

    const todayAttObj = (app.data.attendance || {})[todayIso] || {};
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
    const needsOwnerPwd = app.session.role === "Owner Admin" && !(app.data.settings && app.data.settings.ownerPasswordHash);

    el.innerHTML = `
      ${needsOwnerPwd ? `
        <div class="banner warn" style="margin-bottom:14px;">
          <div><b>Security Recommendation:</b> Owner Login Password abhi set nahi hai. Fast Email + Password login ke liye apna strong password set karein.</div>
          <button class="btn btn-primary btn-sm" onclick="EduSaaS.switchTab('settings')">Set Owner Password →</button>
        </div>
      ` : ""}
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
          <div class="kpi-sub">Overdue Today: ${overdueFees.length} students</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Faculty &amp; Batches</span><span class="kpi-ico material-icons-round" style="background:#ede9fe;color:#7c3aed;">person_pin</span></div>
          <div class="kpi-val">${teachers.length} / ${batches.length}</div>
          <div class="kpi-sub">Open Leads: ${enquiries.length}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">Smart Coaching Alerts &amp; Daily Action Items</div>
          <span class="badge b-blue">${app.formatDMY(todayIso)}</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;">
          <div style="border:1px solid var(--border);border-radius:10px;padding:12px;">
            <div style="font-size:12px;color:var(--muted);font-weight:600;">Overdue Fee Installments</div>
            <div style="font-size:20px;font-weight:800;color:${overdueFees.length ? 'var(--danger)' : 'var(--success)'};margin:3px 0;">${overdueFees.length}</div>
            ${app.canAccessTab("fees") ? `<button class="btn btn-outline btn-sm" onclick="AttFeeMod.feeFilter='OVERDUE';EduSaaS.switchTab('fees')">View Overdue →</button>` : ''}
          </div>
          <div style="border:1px solid var(--border);border-radius:10px;padding:12px;">
            <div style="font-size:12px;color:var(--muted);font-weight:600;">Teacher Leave Approvals</div>
            <div style="font-size:20px;font-weight:800;color:${pendingLeaves.length ? 'var(--warning)' : 'var(--success)'};margin:3px 0;">${pendingLeaves.length}</div>
            ${app.canAccessTab("attendance") ? `<button class="btn btn-outline btn-sm" onclick="AttFeeMod.attSubTab='leaves';EduSaaS.switchTab('attendance')">Review Leaves →</button>` : ''}
          </div>
          <div style="border:1px solid var(--border);border-radius:10px;padding:12px;">
            <div style="font-size:12px;color:var(--muted);font-weight:600;">Pending Student Doubts</div>
            <div style="font-size:20px;font-weight:800;color:${pendingDoubts.length ? 'var(--primary)' : 'var(--success)'};margin:3px 0;">${pendingDoubts.length}</div>
            ${app.canAccessTab("contentops") ? `<button class="btn btn-outline btn-sm" onclick="ContentOpsMod.subTab='doubts';EduSaaS.switchTab('contentops')">Open Doubts →</button>` : ''}
          </div>
          <div style="border:1px solid var(--border);border-radius:10px;padding:12px;">
            <div style="font-size:12px;color:var(--muted);font-weight:600;">Enquiry Follow-ups Due</div>
            <div style="font-size:20px;font-weight:800;color:${followUpsDue.length ? 'var(--danger)' : 'var(--success)'};margin:3px 0;">${followUpsDue.length}</div>
            ${app.canAccessTab("enquiries") ? `<button class="btn btn-outline btn-sm" onclick="BizExamMod.enqStatusFilter='TODAY_FOLLOWUP';EduSaaS.switchTab('enquiries')">Call Leads →</button>` : ''}
          </div>
          <div style="border:1px solid var(--border);border-radius:10px;padding:12px;">
            <div style="font-size:12px;color:var(--muted);font-weight:600;">Chronic Absentees (3+ Days)</div>
            <div style="font-size:20px;font-weight:800;color:${chronicAbsentees.length ? 'var(--danger)' : 'var(--success)'};margin:3px 0;">${chronicAbsentees.length}</div>
            <div style="font-size:11px;color:var(--muted);">${chronicAbsentees.slice(0, 2).map(s => app.esc(s.name)).join(", ") || "All regular"}</div>
          </div>
        </div>

        ${todayBirthdays.length ? `
          <div style="margin-top:12px;padding:10px 12px;border-radius:10px;background:#fefce8;border:1px solid #fde68a;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
            <div style="font-size:13px;"><b>Today's Student Birthdays:</b> ${todayBirthdays.map(s => `${app.esc(s.name)} (Roll ${app.esc(s.admNo)})`).join(", ")}</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${todayBirthdays.map(s => {
                const ph = (s.mobile || s.parentMobile || "").replace(/\D/g, "").slice(-10);
                const msg = encodeURIComponent(`Happy Birthday ${s.name}! Wishing you a bright future and great success ahead. — ${app.tenantMeta.name}`);
                return `<a class="btn btn-success btn-sm" target="_blank" rel="noopener" href="https://wa.me/91${app.esc(ph)}?text=${msg}">Wish ${app.esc(s.name)}</a>`;
              }).join("")}
            </div>
          </div>
        ` : ""}
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">Quick Actions (${app.esc(app.session.role)})</div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          ${app.canAccessTab("students") ? `<button class="btn btn-primary btn-sm" onclick="EduSaaS.switchTab('students');setTimeout(()=>StudentsMod.openAddModal(),80)">+ New Admission</button>` : ""}
          ${app.canAccessTab("fees") ? `<button class="btn btn-success btn-sm" onclick="EduSaaS.switchTab('fees');setTimeout(()=>AttFeeMod.openCollectFeeModal(),80)">+ Collect Fee</button>` : ""}
          ${app.canAccessTab("coupons") ? `<button class="btn btn-outline btn-sm" onclick="EduSaaS.switchTab('coupons');setTimeout(()=>CouponsMod.openCreateModal(),80)">+ Create Coupon</button>` : ""}
          ${app.canAccessTab("enquiries") ? `<button class="btn btn-outline btn-sm" onclick="EduSaaS.switchTab('enquiries');setTimeout(()=>BizExamMod.openShareAdmissionModal(),80)">Share Online Form QR</button>` : ""}
          ${app.canAccessTab("attendance") ? `<button class="btn btn-outline btn-sm" onclick="EduSaaS.switchTab('attendance')">Mark Attendance</button>` : ""}
          ${app.canAccessTab("printstudio") ? `<button class="btn btn-outline btn-sm" onclick="PrintStudioMod.subTab='admit';EduSaaS.switchTab('printstudio')">Print Admit Cards</button>` : ""}
          ${app.canAccessTab("contentops") ? `<button class="btn btn-outline btn-sm" onclick="ContentOpsMod.subTab='syllabus';EduSaaS.switchTab('contentops')">Syllabus Tracker</button>` : ""}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">Subscription Plan &amp; Capacity (${app.esc(app.tenantMeta.planName)})</div>
          <span class="badge b-active">${pct}% Used • Expires ${app.esc(app.formatDMY(app.tenantMeta.expiry))}</span>
        </div>
        <div class="prog-track"><div class="prog-bar ${pct >= 90 ? 'danger' : pct >= 75 ? 'warn' : ''}" style="width:${pct}%"></div></div>
      </div>
    `;
  }
});
