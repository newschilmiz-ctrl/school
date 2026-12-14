EduSaaS.registerModule({
  id: "dashboard",
  title: "Dashboard",
  shortTitle: "Home",
  icon: "dashboard",
  featureKey: null,
  order: 1,

  _buildCashflowMonths(app) {
    if (window.BizExamMod && typeof BizExamMod.computePnlReport === "function") {
      try {
        const rep = BizExamMod.computePnlReport(app, "ALL");
        if (rep && Array.isArray(rep.monthly) && rep.monthly.length) {
          return rep.monthly.slice(0, 6).reverse().map(m => ({
            ym: m.ym,
            label: m.ym ? new Date(m.ym + "-01").toLocaleDateString("en-IN", { month: "short" }) : m.ym,
            income: Number(m.income || 0),
            outflow: Number(m.outflow || 0),
            net: Number(m.net || 0)
          }));
        }
      } catch (_) {}
    }

    // Fallback last 6 months calculation
    const now = new Date();
    const map = {};
    const order = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      order.push(ym);
      map[ym] = {
        ym,
        label: d.toLocaleDateString("en-IN", { month: "short" }),
        income: 0,
        outflow: 0,
        net: 0
      };
    }
    Object.values(app.data.feePayments || {}).filter(p => p.status === "Paid").forEach(p => {
      const ym = String(p.date || "").slice(0, 7);
      if (map[ym]) map[ym].income += Number(p.amount || 0);
    });
    Object.values(app.data.expenses || {}).forEach(x => {
      const ym = String(x.date || "").slice(0, 7);
      if (map[ym]) map[ym].outflow += Number(x.amount || 0);
    });
    return order.map(ym => {
      map[ym].net = map[ym].income - map[ym].outflow;
      return map[ym];
    });
  },

  _renderCashflowSvg(months) {
    if (!months.length) {
      return `<div style="padding:26px 12px;text-align:center;color:var(--muted);font-size:13px;">Abhi fee ya expense data record nahi hai.</div>`;
    }
    const maxVal = Math.max(1000, ...months.map(m => Math.max(m.income, m.outflow)));
    const W = 520;
    const H = 190;
    const padL = 12;
    const padR = 12;
    const padT = 18;
    const padB = 34;
    const plotH = H - padT - padB;
    const slotW = (W - padL - padR) / months.length;
    const barW = Math.min(22, Math.max(10, Math.floor(slotW * 0.28)));
    const gap = 5;

    const fmtCompact = (n) => {
      if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
      if (n >= 1000) return `₹${Math.round(n / 1000)}k`;
      return `₹${n}`;
    };

    const gridLines = [0, 0.5, 1].map(ratio => {
      const y = padT + plotH * (1 - ratio);
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="${ratio === 0 ? '0' : '3 3'}" stroke-width="1" />`;
    }).join("");

    const bars = months.map((m, idx) => {
      const cx = padL + slotW * idx + slotW / 2;
      const inH = Math.max(m.income > 0 ? 4 : 0, Math.round((m.income / maxVal) * plotH));
      const outH = Math.max(m.outflow > 0 ? 4 : 0, Math.round((m.outflow / maxVal) * plotH));
      const inX = cx - barW - gap / 2;
      const outX = cx + gap / 2;
      const inY = padT + plotH - inH;
      const outY = padT + plotH - outH;
      return `
        <g>
          <rect x="${inX.toFixed(1)}" y="${inY.toFixed(1)}" width="${barW}" height="${inH}" rx="4" fill="var(--primary)">
            <title>${m.label}: Collection ₹${m.income.toLocaleString("en-IN")}</title>
          </rect>
          <rect x="${outX.toFixed(1)}" y="${outY.toFixed(1)}" width="${barW}" height="${outH}" rx="4" fill="var(--warning)" opacity="0.88">
            <title>${m.label}: Outflow ₹${m.outflow.toLocaleString("en-IN")}</title>
          </rect>
          ${m.income > 0 ? `<text x="${(inX + barW / 2).toFixed(1)}" y="${Math.max(11, inY - 4).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="var(--muted)">${fmtCompact(m.income)}</text>` : ""}
          <text x="${cx.toFixed(1)}" y="${H - 12}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--muted)">${m.label}</text>
        </g>
      `;
    }).join("");

    return `
      <div style="width:100%;overflow:hidden;">
        <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;" role="img" aria-label="6-Month Fee Collection vs Outflow">
          ${gridLines}
          ${bars}
        </svg>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:8px;padding-top:10px;border-top:1px solid var(--border);font-size:12px;">
        <div style="display:flex;align-items:center;gap:14px;color:var(--muted);font-weight:600;">
          <span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:10px;height:10px;border-radius:3px;background:var(--primary);display:inline-block;"></span>Fee Collection</span>
          <span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:10px;height:10px;border-radius:3px;background:var(--warning);display:inline-block;"></span>Expenses &amp; Outflow</span>
        </div>
        <span style="font-variant-numeric:tabular-nums;font-weight:700;color:var(--text);">
          6M Net: ₹${months.reduce((s, m) => s + m.net, 0).toLocaleString("en-IN")}
        </span>
      </div>
    `;
  },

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

    // Also include overdue EMI installments count if available
    const allInstallments = Object.values(app.data.feeInstallments || {});
    const overdueEmis = allInstallments.filter(em => em && em.status !== "Paid" && em.dueDate && em.dueDate <= todayIso);
    const overdueDisplayCount = Math.max(overdueFees.length, overdueEmis.length);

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
    const cashflowMonths = this._buildCashflowMonths(app);
    const totalPendingTasks = overdueDisplayCount + followUpsDue.length + pendingLeaves.length + pendingDoubts.length + chronicAbsentees.length;

    el.innerHTML = `
      ${needsOwnerPwd ? `
        <div class="banner warn" style="margin-bottom:14px;">
          <div><b>Security Recommendation:</b> Owner Login Password abhi set nahi hai. Fast Email + Password login ke liye apna strong password set karein.</div>
          <button class="btn btn-primary btn-sm" onclick="EduSaaS.switchTab('settings')">Set Owner Password →</button>
        </div>
      ` : ""}

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Active Students</span><span class="kpi-ico material-icons-round" style="background:var(--primary-soft);color:var(--primary);">groups</span></div>
          <div class="kpi-val">${activeStu} <span style="font-size:13px;font-weight:600;color:var(--muted);">/ ${limit}</span></div>
          <div class="kpi-sub">${teachers.length} Faculty • ${batches.length} Batches • ${enquiries.length} Open Leads</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Today Attendance</span><span class="kpi-ico material-icons-round" style="background:var(--success-bg);color:var(--success);">fact_check</span></div>
          <div class="kpi-val">${attPct}%</div>
          <div class="kpi-sub">${todayPresent} Present / ${todayTotalMarked} Marked Today</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Fees Collected</span><span class="kpi-ico material-icons-round" style="background:var(--success-bg);color:var(--success);">payments</span></div>
          <div class="kpi-val">₹${collected.toLocaleString("en-IN")}</div>
          <div class="kpi-sub">${payments.length} Receipts • Net ₹${netProfit.toLocaleString("en-IN")}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Pending Dues</span><span class="kpi-ico material-icons-round" style="background:var(--danger-bg);color:var(--danger);">pending_actions</span></div>
          <div class="kpi-val" style="color:${due > 0 ? 'var(--danger)' : 'var(--success)'};">₹${due.toLocaleString("en-IN")}</div>
          <div class="kpi-sub">Overdue Today: ${overdueDisplayCount} student/EMI</div>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:14px;">
        <div class="card" style="margin-bottom:0;">
          <div class="card-header">
            <div>
              <div class="card-title">6-Month Cashflow (Fees vs Outflow)</div>
              <div style="font-size:12px;color:var(--muted);margin-top:2px;">Monthly collection aur institute expenses ka live comparison</div>
            </div>
            ${app.canAccessTab("expenses") ? `<button class="btn btn-outline btn-sm" onclick="BizExamMod.expSubTab='pnl';EduSaaS.switchTab('expenses')">Full P&amp;L →</button>` : ""}
          </div>
          ${this._renderCashflowSvg(cashflowMonths)}
        </div>

        <div class="card" style="margin-bottom:0;">
          <div class="card-header">
            <div>
              <div class="card-title">Today's Action Hub</div>
              <div style="font-size:12px;color:var(--muted);margin-top:2px;">${app.formatDMY(todayIso)} • Click any row to resolve directly</div>
            </div>
            <span class="badge ${totalPendingTasks > 0 ? 'b-warn' : 'b-active'}">${totalPendingTasks} Action${totalPendingTasks === 1 ? '' : 's'}</span>
          </div>
          <div class="dash-queue">
            <button type="button" class="dash-q-row" onclick="${app.canAccessTab("fees") ? "AttFeeMod.feeSubTab='ledger';AttFeeMod.feeFilter='OVERDUE';EduSaaS.switchTab('fees')" : "EduSaaS.toast('Fees module access nahi hai')"}">
              <div class="dash-q-left">
                <span class="dash-q-ico" style="background:${overdueDisplayCount ? 'var(--danger-bg)' : 'var(--success-bg)'};color:${overdueDisplayCount ? 'var(--danger)' : 'var(--success)'};">
                  <span class="material-icons-round" style="font-size:18px;">account_balance_wallet</span>
                </span>
                <div>
                  <div class="dash-q-title">Overdue Fees &amp; EMI Installments</div>
                  <div class="dash-q-sub">${overdueDisplayCount ? 'WhatsApp reminder bhejein ya fee collect karein' : 'Sabhi installments time par hain'}</div>
                </div>
              </div>
              <span class="dash-q-val" style="color:${overdueDisplayCount ? 'var(--danger)' : 'var(--success)'};">${overdueDisplayCount}</span>
            </button>

            <button type="button" class="dash-q-row" onclick="${app.canAccessTab("enquiries") ? "BizExamMod.enqStatusFilter='TODAY_FOLLOWUP';EduSaaS.switchTab('enquiries')" : "EduSaaS.toast('Enquiries module access nahi hai')"}">
              <div class="dash-q-left">
                <span class="dash-q-ico" style="background:${followUpsDue.length ? 'var(--warning-bg)' : 'var(--success-bg)'};color:${followUpsDue.length ? 'var(--warning)' : 'var(--success)'};">
                  <span class="material-icons-round" style="font-size:18px;">phone_in_talk</span>
                </span>
                <div>
                  <div class="dash-q-title">Enquiry Follow-up Calls Due</div>
                  <div class="dash-q-sub">${followUpsDue.length ? 'Aaj ke hot leads ko counselor call karein' : 'Aaj koi pending follow-up call nahi'}</div>
                </div>
              </div>
              <span class="dash-q-val" style="color:${followUpsDue.length ? 'var(--warning)' : 'var(--success)'};">${followUpsDue.length}</span>
            </button>

            <button type="button" class="dash-q-row" onclick="${app.canAccessTab("attendance") ? "AttFeeMod.attSubTab='leaves';EduSaaS.switchTab('attendance')" : "EduSaaS.toast('Attendance module access nahi hai')"}">
              <div class="dash-q-left">
                <span class="dash-q-ico" style="background:${pendingLeaves.length ? 'var(--warning-bg)' : 'var(--success-bg)'};color:${pendingLeaves.length ? 'var(--warning)' : 'var(--success)'};">
                  <span class="material-icons-round" style="font-size:18px;">event_busy</span>
                </span>
                <div>
                  <div class="dash-q-title">Teacher Leave Approvals</div>
                  <div class="dash-q-sub">${pendingLeaves.length ? 'Faculty leave requests review karein' : 'Koi pending leave request nahi'}</div>
                </div>
              </div>
              <span class="dash-q-val" style="color:${pendingLeaves.length ? 'var(--warning)' : 'var(--success)'};">${pendingLeaves.length}</span>
            </button>

            <button type="button" class="dash-q-row" onclick="${app.canAccessTab("contentops") ? "ContentOpsMod.subTab='doubts';EduSaaS.switchTab('contentops')" : "EduSaaS.toast('Study Ops module access nahi hai')"}">
              <div class="dash-q-left">
                <span class="dash-q-ico" style="background:${pendingDoubts.length ? 'var(--primary-soft)' : 'var(--success-bg)'};color:${pendingDoubts.length ? 'var(--primary)' : 'var(--success)'};">
                  <span class="material-icons-round" style="font-size:18px;">live_help</span>
                </span>
                <div>
                  <div class="dash-q-title">Pending Student Doubts</div>
                  <div class="dash-q-sub">${pendingDoubts.length ? 'Open academic queries ko reply karein' : 'Sabhi student doubts solved hain'}</div>
                </div>
              </div>
              <span class="dash-q-val" style="color:${pendingDoubts.length ? 'var(--primary)' : 'var(--success)'};">${pendingDoubts.length}</span>
            </button>

            <button type="button" class="dash-q-row" onclick="${app.canAccessTab("attendance") ? "EduSaaS.switchTab('attendance')" : "EduSaaS.toast('Attendance module access nahi hai')"}">
              <div class="dash-q-left">
                <span class="dash-q-ico" style="background:${chronicAbsentees.length ? 'var(--danger-bg)' : 'var(--success-bg)'};color:${chronicAbsentees.length ? 'var(--danger)' : 'var(--success)'};">
                  <span class="material-icons-round" style="font-size:18px;">person_off</span>
                </span>
                <div>
                  <div class="dash-q-title">Chronic Absentees (3+ Days)</div>
                  <div class="dash-q-sub">${chronicAbsentees.length ? chronicAbsentees.slice(0, 3).map(s => app.esc(s.name)).join(", ") : 'Sabhi students regular hain'}</div>
                </div>
              </div>
              <span class="dash-q-val" style="color:${chronicAbsentees.length ? 'var(--danger)' : 'var(--success)'};">${chronicAbsentees.length}</span>
            </button>
          </div>
        </div>
      </div>

      ${todayBirthdays.length ? `
        <div class="card" style="background:var(--warning-bg);border-color:var(--warning);margin-bottom:14px;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
            <div style="font-size:13px;color:var(--text);"><b>Today's Student Birthdays:</b> ${todayBirthdays.map(s => `${app.esc(s.name)} (Roll ${app.esc(s.admNo)})`).join(", ")}</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${todayBirthdays.map(s => {
                const ph = (s.mobile || s.parentMobile || "").replace(/\D/g, "").slice(-10);
                const msg = encodeURIComponent(`Happy Birthday ${s.name}! Wishing you a bright future and great success ahead. — ${app.tenantMeta.name}`);
                return `<a class="btn btn-success btn-sm" target="_blank" rel="noopener" href="https://wa.me/91${app.esc(ph)}?text=${msg}">Wish ${app.esc(s.name)}</a>`;
              }).join("")}
            </div>
          </div>
        </div>
      ` : ""}

      <div class="card">
        <div class="card-header">
          <div class="card-title">Quick Actions (${app.esc(app.session.role)})</div>
          <button class="btn btn-outline btn-sm" onclick="EduSaaS.openCommandPalette()">Search Anything (Ctrl+K)</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          ${app.canAccessTab("students") ? `<button class="btn btn-primary btn-sm" onclick="EduSaaS.switchTab('students');setTimeout(()=>StudentsMod.openAddModal(),80)">+ New Admission</button>` : ""}
          ${app.canAccessTab("fees") ? `<button class="btn btn-success btn-sm" onclick="EduSaaS.switchTab('fees');setTimeout(()=>AttFeeMod.openCollectFeeModal(),80)">+ Collect Fee</button>` : ""}
          ${app.canAccessTab("fullexam") ? `<button class="btn btn-outline btn-sm" onclick="EduSaaS.switchTab('fullexam')">OMR Exam Studio</button>` : ""}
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
