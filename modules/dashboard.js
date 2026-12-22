window.YouNexGuide = {
  _storageKey(app) {
    const tid = String(app?.session?.tenantId || app?.tenantMeta?.id || "default").toUpperCase();
    return `yn_setup_guide_hidden_${tid}`;
  },

  isHidden(app) {
    try { return localStorage.getItem(this._storageKey(app)) === "1"; } catch (_) { return false; }
  },

  setHidden(flag) {
    try {
      const key = this._storageKey(window.EduSaaS);
      if (flag) localStorage.setItem(key, "1");
      else localStorage.removeItem(key);
    } catch (_) {}
    if (window.EduSaaS) window.EduSaaS.renderAll();
  },

  getPortalLinks(app) {
    const origin = (typeof location !== "undefined" && location.origin) ? location.origin : "";
    const isDemo = Boolean(app?.session?.isDemo);
    const tid = String(app?.session?.tenantId || app?.tenantMeta?.id || "").trim().toUpperCase();
    const q = isDemo ? "?demo=1" : (tid ? `?t=${encodeURIComponent(tid)}` : "");
    return [
      { label: "Online Admission Form", desc: "Students seedha form bhar ke PDF download karein", url: `${origin}/admission${q}`, icon: "how_to_reg" },
      { label: "Institute Website", desc: "Courses, Batches, Tracker & Form Correction page", url: `${origin}/institute${q}`, icon: "language" },
      { label: "Student App", desc: "Notes, Homework, Attendance, Fees & CBT Tests", url: `${origin}/student-app/${q}`, icon: "school" },
      { label: "Teacher App", desc: "Attendance, Doubts, OMR Marks & Class Notes", url: `${origin}/teacher-app/${q}`, icon: "co_present" },
      { label: "Results & Admit Card", desc: "Roll No + Mobile last 4 digits se instant scorecard", url: `${origin}/results${q}`, icon: "emoji_events" }
    ];
  },

  copyLink(url, label) {
    const done = () => { if (window.EduSaaS) window.EduSaaS.toast(`${label} link copied!`); };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(url).then(done).catch(() => {
        try {
          const ta = document.createElement("textarea");
          ta.value = url;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
          done();
        } catch (_) {
          if (window.EduSaaS) window.EduSaaS.toast("Copy failed — URL manually select karein.");
        }
      });
    } else if (window.EduSaaS) {
      window.EduSaaS.toast("Copy failed — URL manually select karein.");
    }
  },

  computeSteps(app) {
    const courses = Object.values(app.data.courses || {});
    const batches = Object.values(app.data.batches || {});
    const students = Object.values(app.data.students || {});
    const hasAtt = Object.keys(app.data.attendance || {}).length > 0;
    const hasFees = Object.keys(app.data.feePayments || {}).length > 0;
    const hasPwd = Boolean(app.data.settings && app.data.settings.ownerPasswordHash);
    const hasProfile = Boolean(app.tenantMeta?.mobile || app.tenantMeta?.logoUrl || hasPwd);

    return [
      {
        id: "profile",
        done: hasProfile && (app.session.role !== "Owner Admin" || hasPwd),
        title: "Institute Profile & Admin Password",
        sub: hasPwd ? "Institute contact details & login security ready" : "Logo, helpline number aur Owner login password set karein",
        cta: "Open Settings",
        icon: "settings",
        run: "EduSaaS.switchTab('settings')"
      },
      {
        id: "course",
        done: courses.length > 0,
        title: "Create First Course & Subjects",
        sub: courses.length ? `${courses.length} course ready (e.g. Class 12th, SSC)` : "Fee aur subjects set karein — admission form auto-fetch karega",
        cta: "+ Add Course",
        icon: "menu_book",
        run: "EduSaaS.switchTab('courses');if(window.AcadMod)AcadMod.openCourseModal()"
      },
      {
        id: "batch",
        done: batches.length > 0,
        title: "Create First Batch (Live Timing)",
        sub: batches.length ? `${batches.length} batch ready with schedule` : "Timing dalein (jaise 7:00 AM - 10:00 AM) — admission me auto-select hoga",
        cta: "+ Add Batch",
        icon: "layers",
        run: "EduSaaS.switchTab('batches');if(window.AcadMod)AcadMod.openBatchModal()"
      },
      {
        id: "student",
        done: students.length > 0,
        title: "Add First Student (Auto Roll No 1)",
        sub: students.length ? `${students.length} student enrolled` : "Har naye course me roll number automatically 1, 2, 3 se start hoga",
        cta: "+ New Admission",
        icon: "person_add",
        run: "EduSaaS.switchTab('students');if(window.StudentsMod)StudentsMod.openAddModal()"
      },
      {
        id: "ops",
        done: hasAtt || hasFees,
        title: "Mark Attendance or Collect Fee",
        sub: (hasAtt || hasFees) ? "Daily attendance & fee tracking active" : "Pehli daily attendance lagayein ya fee receipt generate karein",
        cta: "Mark Attendance",
        icon: "fact_check",
        run: "EduSaaS.switchTab('attendance')"
      }
    ];
  },

  renderChecklistCard(app) {
    const steps = this.computeSteps(app);
    const doneCount = steps.filter(s => s.done).length;
    const allDone = doneCount === steps.length;
    if (allDone || this.isHidden(app)) return "";

    const nextStep = steps.find(s => !s.done) || steps[0];
    const pct = Math.round((doneCount / steps.length) * 100);
    return `
      <div class="yn-setup-strip" role="region" aria-label="Setup progress">
        <div class="yn-setup-left">
          <span class="material-icons-round yn-setup-ico">checklist</span>
          <span class="yn-setup-label">Setup <b>${doneCount}/${steps.length}</b></span>
          <div class="yn-setup-track" aria-hidden="true"><div class="yn-setup-fill" style="width:${pct}%"></div></div>
          <span class="yn-setup-next">Next: ${app.esc(nextStep.title)}</span>
        </div>
        <div class="yn-setup-actions">
          <button type="button" class="btn btn-primary btn-sm" onclick="${nextStep.run}">${app.esc(nextStep.cta)}</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="YouNexGuide.openModal()">Guide</button>
          <button type="button" class="yn-setup-close" title="Hide setup bar" aria-label="Hide setup bar" onclick="YouNexGuide.setHidden(true)">
            <span class="material-icons-round">close</span>
          </button>
        </div>
      </div>
    `;
  },

  openModal() {
    const app = window.EduSaaS;
    if (!app) return;
    const steps = this.computeSteps(app);
    const doneCount = steps.filter(s => s.done).length;
    const links = this.getPortalLinks(app);
    const isHidden = this.isHidden(app);

    const html = `
      <div class="yn-guide-wrap">
        <div class="yn-guide-roadmap">
          <b>Simple Roadmap:</b> Coaching ERP ko <b>3 hisso</b> me samjhein —
          <b>(1) Setup</b> (Course → Batch → Student),
          <b>(2) Roz Ka Kaam</b> (Attendance → Fees → Notes), aur
          <b>(3) Exam Studio</b> (Paper → OMR → Scan → Result).
          Quick jump ke liye <b>Search (Ctrl+K)</b> dabayein.
        </div>

        <div>
          <div class="yn-guide-sec-lbl">Step 1 — Day-1 Setup (${doneCount}/${steps.length} Complete)</div>
          <div class="yn-guide-list">
            ${steps.map((st, idx) => `
              <div class="yn-guide-row">
                <div class="yn-guide-row-left">
                  <span class="material-icons-round yn-guide-row-ico ${st.done ? 'is-done' : ''}">${st.done ? 'check_circle' : st.icon}</span>
                  <div class="yn-guide-row-body">
                    <div class="yn-guide-row-title">${idx + 1}. ${app.esc(st.title)}</div>
                    <div class="yn-guide-row-sub">${app.esc(st.sub)}</div>
                  </div>
                </div>
                <button type="button" class="btn btn-outline btn-sm" onclick="EduSaaS.closeModal();${st.run}">${st.done ? 'Open' : app.esc(st.cta)}</button>
              </div>
            `).join("")}
          </div>
        </div>

        <div class="yn-guide-split">
          <div class="yn-guide-note">
            <div class="yn-guide-note-title">
              <span class="material-icons-round">today</span> Roz Ka Kaam (Daily)
            </div>
            <div class="yn-guide-note-body">
              • <b>Attendance:</b> Batch chunein → P/A/L/H lagayein → Absent parent alert.<br/>
              • <b>Fees &amp; Receipts:</b> Installment record karein &amp; PDF receipt dein.<br/>
              • <b>Enquiries:</b> Leads &amp; follow-up calls track karein.
            </div>
          </div>
          <div class="yn-guide-note">
            <div class="yn-guide-note-title">
              <span class="material-icons-round">assignment_turned_in</span> Offline &amp; OMR Exam Flow
            </div>
            <div class="yn-guide-note-body">
              1. <b>Exam Banayein</b> → Seating &amp; Admit Card.<br/>
              2. <b>Question Paper</b> (1, 2, 3 Top→Bottom) &amp; QR OMR print.<br/>
              3. Phone se <b>OMR Scan</b> → Laptop <b>Live Monitor</b> par marks table.
            </div>
          </div>
        </div>

        <div>
          <div class="yn-guide-sec-lbl">Shareable Portal Links (1-Click Copy for WhatsApp)</div>
          <div class="yn-guide-list">
            ${links.map(lk => `
              <div class="yn-guide-row">
                <div class="yn-guide-row-left">
                  <span class="material-icons-round yn-guide-row-ico">${lk.icon}</span>
                  <div class="yn-guide-row-body">
                    <div class="yn-guide-row-title">${app.esc(lk.label)}</div>
                    <div class="yn-guide-row-sub yn-ellipsis">${app.esc(lk.desc)}</div>
                  </div>
                </div>
                <button type="button" class="btn btn-outline btn-sm" onclick="YouNexGuide.copyLink('${app.esc(lk.url)}','${app.esc(lk.label)}')">Copy Link</button>
              </div>
            `).join("")}
          </div>
        </div>

        <div class="yn-guide-foot">
          ${doneCount < steps.length
            ? `<button type="button" class="btn btn-outline btn-sm" onclick="YouNexGuide.setHidden(${!isHidden});EduSaaS.closeModal()">${isHidden ? 'Show Setup Bar' : 'Hide Setup Bar'}</button>`
            : `<span class="yn-guide-done-txt">All 5 setup steps complete!</span>`}
          <button type="button" class="btn btn-primary btn-sm" onclick="EduSaaS.closeModal()">Got It</button>
        </div>
      </div>
    `;
    app.modal("Admin Quick Guide & Setup Help", html, "640px");
  }
};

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
      return `<div style="padding:28px 12px;text-align:center;color:var(--muted);font-size:13px;">No fee or expense records yet.</div>`;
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
          ${m.income > 0 ? `<text x="${(inX + barW / 2).toFixed(1)}" y="${Math.max(12, inY - 6).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="600" font-family="'IBM Plex Mono',monospace" fill="var(--muted)">${fmtCompact(m.income)}</text>` : ""}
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
        <div class="banner warn" style="margin-bottom:16px;">
          <div><b>Security Notice:</b> Owner login password is not set yet. Set a strong password to enable fast email sign-in.</div>
          <button class="btn btn-primary btn-sm" onclick="EduSaaS.switchTab('settings')">Set Password</button>
        </div>
      ` : ""}

      ${window.YouNexGuide ? window.YouNexGuide.renderChecklistCard(app) : ""}

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Active Students</span><span class="kpi-ico material-icons-round" style="background:var(--primary-soft);color:var(--primary);">groups</span></div>
          <div class="kpi-val">${activeStu} <span style="font-size:13px;font-weight:600;color:var(--muted);">/ ${limit}</span></div>
          <div class="kpi-sub">${teachers.length} Faculty · ${batches.length} Batches · ${enquiries.length} Open Leads</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Today's Attendance</span><span class="kpi-ico material-icons-round" style="background:var(--success-bg);color:var(--success);">fact_check</span></div>
          <div class="kpi-val">${attPct}%</div>
          <div class="kpi-sub">${todayPresent} present of ${todayTotalMarked} marked today</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Fees Collected</span><span class="kpi-ico material-icons-round" style="background:var(--success-bg);color:var(--success);">payments</span></div>
          <div class="kpi-val">₹${collected.toLocaleString("en-IN")}</div>
          <div class="kpi-sub">${payments.length} Receipts · Net ₹${netProfit.toLocaleString("en-IN")}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span class="kpi-label">Pending Dues</span><span class="kpi-ico material-icons-round" style="background:var(--danger-bg);color:var(--danger);">pending_actions</span></div>
          <div class="kpi-val" style="color:${due > 0 ? 'var(--danger)' : 'var(--success)'};">₹${due.toLocaleString("en-IN")}</div>
          <div class="kpi-sub">${overdueDisplayCount} overdue account${overdueDisplayCount === 1 ? '' : 's'} today</div>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:16px;">
        <div class="card" style="margin-bottom:0;">
          <div class="card-header">
            <div>
              <div class="card-title">6-Month Cashflow</div>
              <div class="card-sub">Monthly fee collection vs institute expenses</div>
            </div>
            ${app.canAccessTab("expenses") ? `<button class="btn btn-outline btn-sm" onclick="BizExamMod.expSubTab='pnl';EduSaaS.switchTab('expenses')">Full P&amp;L</button>` : ""}
          </div>
          ${this._renderCashflowSvg(cashflowMonths)}
        </div>

        <div class="card" style="margin-bottom:0;">
          <div class="card-header">
            <div>
              <div class="card-title">Today's Action Queue</div>
              <div class="card-sub">${app.formatDMY(todayIso)} · Click any item to resolve</div>
            </div>
            <span style="font-size:12px;font-weight:700;font-variant-numeric:tabular-nums;color:${totalPendingTasks > 0 ? 'var(--warning-text)' : 'var(--success-text)'};">${totalPendingTasks} pending</span>
          </div>
          <div class="dash-queue">
            <button type="button" class="dash-q-row" onclick="${app.canAccessTab("fees") ? "AttFeeMod.feeSubTab='ledger';AttFeeMod.feeFilter='OVERDUE';EduSaaS.switchTab('fees')" : "EduSaaS.toast('Fees module access denied')"}">
              <div class="dash-q-left">
                <span class="dash-q-ico" style="background:${overdueDisplayCount ? 'var(--danger-bg)' : 'var(--success-bg)'};color:${overdueDisplayCount ? 'var(--danger)' : 'var(--success)'};">
                  <span class="material-icons-round" style="font-size:18px;">account_balance_wallet</span>
                </span>
                <div>
                  <div class="dash-q-title">Overdue Fees &amp; EMI Installments</div>
                  <div class="dash-q-sub">${overdueDisplayCount ? 'Send reminders or record pending payments' : 'All installments are on schedule'}</div>
                </div>
              </div>
              <span class="dash-q-val" style="color:${overdueDisplayCount ? 'var(--danger)' : 'var(--success)'};">${overdueDisplayCount}</span>
            </button>

            <button type="button" class="dash-q-row" onclick="${app.canAccessTab("enquiries") ? "BizExamMod.enqStatusFilter='TODAY_FOLLOWUP';EduSaaS.switchTab('enquiries')" : "EduSaaS.toast('Enquiries module access denied')"}">
              <div class="dash-q-left">
                <span class="dash-q-ico" style="background:${followUpsDue.length ? 'var(--warning-bg)' : 'var(--success-bg)'};color:${followUpsDue.length ? 'var(--warning)' : 'var(--success)'};">
                  <span class="material-icons-round" style="font-size:18px;">phone_in_talk</span>
                </span>
                <div>
                  <div class="dash-q-title">Enquiry Follow-up Calls Due</div>
                  <div class="dash-q-sub">${followUpsDue.length ? 'Call scheduled prospective leads today' : 'No pending follow-up calls today'}</div>
                </div>
              </div>
              <span class="dash-q-val" style="color:${followUpsDue.length ? 'var(--warning)' : 'var(--success)'};">${followUpsDue.length}</span>
            </button>

            <button type="button" class="dash-q-row" onclick="${app.canAccessTab("attendance") ? "AttFeeMod.attSubTab='leaves';EduSaaS.switchTab('attendance')" : "EduSaaS.toast('Attendance module access denied')"}">
              <div class="dash-q-left">
                <span class="dash-q-ico" style="background:${pendingLeaves.length ? 'var(--warning-bg)' : 'var(--success-bg)'};color:${pendingLeaves.length ? 'var(--warning)' : 'var(--success)'};">
                  <span class="material-icons-round" style="font-size:18px;">event_busy</span>
                </span>
                <div>
                  <div class="dash-q-title">Teacher Leave Approvals</div>
                  <div class="dash-q-sub">${pendingLeaves.length ? 'Review pending faculty leave requests' : 'No pending leave requests'}</div>
                </div>
              </div>
              <span class="dash-q-val" style="color:${pendingLeaves.length ? 'var(--warning)' : 'var(--success)'};">${pendingLeaves.length}</span>
            </button>

            <button type="button" class="dash-q-row" onclick="${app.canAccessTab("contentops") ? "ContentOpsMod.subTab='doubts';EduSaaS.switchTab('contentops')" : "EduSaaS.toast('Notices & Notes module access denied')"}">
              <div class="dash-q-left">
                <span class="dash-q-ico" style="background:${pendingDoubts.length ? 'var(--primary-soft)' : 'var(--success-bg)'};color:${pendingDoubts.length ? 'var(--primary)' : 'var(--success)'};">
                  <span class="material-icons-round" style="font-size:18px;">live_help</span>
                </span>
                <div>
                  <div class="dash-q-title">Open Student Doubts</div>
                  <div class="dash-q-sub">${pendingDoubts.length ? 'Reply to unresolved academic questions' : 'All student doubts are resolved'}</div>
                </div>
              </div>
              <span class="dash-q-val" style="color:${pendingDoubts.length ? 'var(--primary)' : 'var(--success)'};">${pendingDoubts.length}</span>
            </button>

            <button type="button" class="dash-q-row" onclick="${app.canAccessTab("attendance") ? "EduSaaS.switchTab('attendance')" : "EduSaaS.toast('Attendance module access denied')"}">
              <div class="dash-q-left">
                <span class="dash-q-ico" style="background:${chronicAbsentees.length ? 'var(--danger-bg)' : 'var(--success-bg)'};color:${chronicAbsentees.length ? 'var(--danger)' : 'var(--success)'};">
                  <span class="material-icons-round" style="font-size:18px;">person_off</span>
                </span>
                <div>
                  <div class="dash-q-title">Frequent Absentees (3+ Days)</div>
                  <div class="dash-q-sub">${chronicAbsentees.length ? chronicAbsentees.slice(0, 3).map(s => app.esc(s.name)).join(", ") : 'All students have regular attendance'}</div>
                </div>
              </div>
              <span class="dash-q-val" style="color:${chronicAbsentees.length ? 'var(--danger)' : 'var(--success)'};">${chronicAbsentees.length}</span>
            </button>
          </div>
        </div>
      </div>

      ${todayBirthdays.length ? `
        <div class="yn-callout yn-callout-warn" style="margin-bottom:16px;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
            <div style="font-size:13px;"><b>Today's Student Birthdays:</b> ${todayBirthdays.map(s => `${app.esc(s.name)} (Roll ${app.esc(s.admNo)})`).join(", ")}</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${todayBirthdays.map(s => {
                const ph = (s.mobile || s.parentMobile || "").replace(/\D/g, "").slice(-10);
                const msg = encodeURIComponent(`Happy Birthday ${s.name}! Wishing you a bright future and great success ahead. — ${app.tenantMeta.name}`);
                return `<a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="https://wa.me/91${app.esc(ph)}?text=${msg}">Wish ${app.esc(s.name)}</a>`;
              }).join("")}
            </div>
          </div>
        </div>
      ` : ""}

      <div class="card">
        <div class="card-header" style="margin-bottom:10px;">
          <div>
            <div class="card-title">Subscription &amp; Capacity</div>
            <div class="card-sub">${app.esc(app.tenantMeta.planName)} Plan · ${activeStu} / ${limit} active students · Valid until ${app.esc(app.formatDMY(app.tenantMeta.expiry))}</div>
          </div>
          <span style="font-size:12.5px;font-weight:700;font-variant-numeric:tabular-nums;color:${pct >= 90 ? 'var(--danger)' : pct >= 75 ? 'var(--warning-text)' : 'var(--text-soft)'};">${pct}% Used</span>
        </div>
        <div class="prog-track"><div class="prog-bar ${pct >= 90 ? 'danger' : pct >= 75 ? 'warn' : ''}" style="width:${pct}%"></div></div>
      </div>
    `;
  }
});
