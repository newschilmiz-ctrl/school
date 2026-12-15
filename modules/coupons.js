/* =========================================================================
   COACHING ADMIN COUPONS & PROMO OFFERS MODULE (modules/coupons.js)
   Course-wise & institute-wide discount coupons with live auto-calculation
   ========================================================================= */
window.CouponsMod = {
  sanitizeCode(raw) {
    return String(raw || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24);
  },

  computeDiscount(coupon, baseFee, courseName = "") {
    const fee = Math.max(0, Number(baseFee || 0));
    if (!coupon || coupon.status !== "Active") {
      return { valid: false, reason: "Coupon is inactive", discount: 0, finalFee: fee };
    }
    const today = EduSaaS.today();
    if (coupon.expiry && coupon.expiry < today) {
      return { valid: false, reason: "Coupon expired", discount: 0, finalFee: fee };
    }
    if (Number(coupon.maxUses || 0) > 0 && Number(coupon.usedCount || 0) >= Number(coupon.maxUses)) {
      return { valid: false, reason: "Usage limit reached", discount: 0, finalFee: fee };
    }
    if (coupon.applicableCourse && coupon.applicableCourse !== "ALL" && courseName && coupon.applicableCourse !== courseName) {
      return { valid: false, reason: `Valid on ${coupon.applicableCourse} only`, discount: 0, finalFee: fee };
    }
    if (Number(coupon.minFee || 0) > 0 && fee < Number(coupon.minFee)) {
      return { valid: false, reason: `Min course fee ₹${Number(coupon.minFee).toLocaleString("en-IN")} required`, discount: 0, finalFee: fee };
    }
    let disc = coupon.type === "percent"
      ? Math.round((fee * Number(coupon.value || 0)) / 100)
      : Number(coupon.value || 0);
    if (coupon.type === "percent" && Number(coupon.maxDiscount || 0) > 0) {
      disc = Math.min(disc, Number(coupon.maxDiscount));
    }
    disc = Math.max(0, Math.min(disc, fee));
    return { valid: true, reason: "", discount: disc, finalFee: Math.max(0, fee - disc) };
  },

  getActiveCoupons(courseName = "") {
    const today = EduSaaS.today();
    return Object.values(EduSaaS.data.coupons || {}).filter(c => {
      if (!c || c.status !== "Active") return false;
      if (c.expiry && c.expiry < today) return false;
      if (Number(c.maxUses || 0) > 0 && Number(c.usedCount || 0) >= Number(c.maxUses)) return false;
      if (courseName && c.applicableCourse && c.applicableCourse !== "ALL" && c.applicableCourse !== courseName) return false;
      return true;
    }).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  },

  incrementUsage(code) {
    const clean = this.sanitizeCode(code);
    if (!clean) return;
    const c = (EduSaaS.data.coupons || {})[clean];
    if (!c) return;
    const nextUses = Number(c.usedCount || 0) + 1;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/coupons/${clean}/usedCount`).set(nextUses);
  },

  generateRandomCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let out = "OFF";
    for (let i = 0; i < 5; i++) out += chars[Math.floor(Math.random() * chars.length)];
    const el = document.getElementById("ccCode");
    if (el) el.value = out;
  },

  toggleCapField() {
    const type = document.getElementById("ccType")?.value || "percent";
    const lbl = document.getElementById("ccValueLabel");
    const wrap = document.getElementById("ccCapWrap");
    if (lbl) lbl.textContent = type === "percent" ? "Discount Percentage (%) *" : "Flat Discount Amount (₹) *";
    if (wrap) wrap.style.display = type === "percent" ? "" : "none";
    this.updateLiveCalc();
  },

  updateLiveCalc() {
    const box = document.getElementById("ccLiveCalc");
    if (!box) return;
    const courseVal = document.getElementById("ccCourse")?.value || "ALL";
    const type = document.getElementById("ccType")?.value || "percent";
    const value = Number(document.getElementById("ccValue")?.value || 0);
    const maxDisc = type === "percent" ? Math.max(0, Number(document.getElementById("ccMaxDisc")?.value || 0)) : 0;
    const minFee = Math.max(0, Number(document.getElementById("ccMinFee")?.value || 0));

    if (value <= 0) {
      box.style.display = "none";
      return;
    }

    const calcFee = (fee) => {
      if (minFee > 0 && fee < minFee) return { eligible: false, disc: 0, final: fee };
      let d = type === "percent" ? Math.round((fee * value) / 100) : value;
      if (type === "percent" && maxDisc > 0) d = Math.min(d, maxDisc);
      d = Math.max(0, Math.min(d, fee));
      return { eligible: true, disc: d, final: Math.max(0, fee - d) };
    };

    const courses = Object.values(EduSaaS.data.courses || {});
    if (courseVal !== "ALL") {
      const c = courses.find(x => x.name === courseVal);
      const baseFee = Number(c?.fee || 0);
      if (baseFee <= 0) {
        box.style.display = "block";
        box.innerHTML = `<div style="font-size:12.5px;color:#475569;">Selected course <b>${EduSaaS.esc(courseVal)}</b> ka fee ₹0 hai — admission ke time fee dalne par ${type === "percent" ? value + "% OFF" : "₹" + value + " OFF"} automatically calculate hoga.</div>`;
        return;
      }
      const r = calcFee(baseFee);
      box.style.display = "block";
      box.innerHTML = r.eligible ? `
        <div style="font-size:11px;font-weight:700;color:#15803d;text-transform:uppercase;letter-spacing:.04em;margin-bottom:6px;">Auto Discount Calculation — ${EduSaaS.esc(courseVal)}</div>
        <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;font-size:13.5px;">
          <div>Course Fee: <strong style="font-family:monospace;">₹${baseFee.toLocaleString("en-IN")}</strong></div>
          <div>Discount (${type === "percent" ? value + "%" : "Flat"}): <strong style="font-family:monospace;color:#dc2626;">− ₹${r.disc.toLocaleString("en-IN")}</strong></div>
          <div>Final Student Fee: <strong style="font-family:monospace;font-size:16px;color:#15803d;">₹${r.final.toLocaleString("en-IN")}</strong></div>
        </div>
      ` : `<div style="font-size:12.5px;color:#b45309;font-weight:600;">${EduSaaS.esc(courseVal)} (₹${baseFee.toLocaleString("en-IN")}) is below Min Course Fee ₹${minFee.toLocaleString("en-IN")}.</div>`;
      return;
    }

    if (!courses.length) {
      box.style.display = "block";
      box.innerHTML = `<div style="font-size:12.5px;color:#15803d;font-weight:600;">${type === "percent" ? value + "% OFF" : "Flat ₹" + value.toLocaleString("en-IN") + " OFF"} automatically calculate hoga jab admission/fee select karenge.</div>`;
      return;
    }

    box.style.display = "block";
    box.innerHTML = `
      <div style="font-size:11px;font-weight:700;color:#15803d;text-transform:uppercase;letter-spacing:.04em;margin-bottom:8px;">Live Discount Preview Across All Courses (${type === "percent" ? value + "% OFF" : "Flat ₹" + value.toLocaleString("en-IN") + " OFF"})</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:8px;">
        ${courses.map(c => {
          const fee = Number(c.fee || 0);
          const r = calcFee(fee);
          return `<div style="background:#fff;border:1px solid #dcfce7;border-radius:8px;padding:8px 10px;font-size:12px;">
            <div style="font-weight:700;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${EduSaaS.esc(c.name)}</div>
            ${fee > 0
              ? (r.eligible
                ? `<div style="font-family:monospace;margin-top:3px;"><span style="color:#94a3b8;text-decoration:line-through;">₹${fee.toLocaleString("en-IN")}</span> → <strong style="color:#15803d;">₹${r.final.toLocaleString("en-IN")}</strong> <span style="color:#dc2626;">(−₹${r.disc.toLocaleString("en-IN")})</span></div>`
                : `<div style="font-size:11px;color:#94a3b8;margin-top:3px;">Below min ₹${minFee.toLocaleString("en-IN")}</div>`)
              : `<div style="font-size:11px;color:#94a3b8;margin-top:3px;">Fee not set</div>`}
          </div>`;
        }).join("")}
      </div>
    `;
  },

  fillPreset(kind) {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    const exp = d.toISOString().slice(0, 10);
    if (kind === "earlybird") {
      document.getElementById("ccCode").value = "EARLYBIRD20";
      document.getElementById("ccTitle").value = "Early Bird Admission Offer — 20% OFF";
      document.getElementById("ccType").value = "percent";
      document.getElementById("ccValue").value = "20";
      document.getElementById("ccMaxDisc").value = "2000";
      document.getElementById("ccMinFee").value = "1000";
      document.getElementById("ccMaxUses").value = "25";
      document.getElementById("ccShowBanner").checked = true;
    } else if (kind === "scholar") {
      document.getElementById("ccCode").value = "SCHOLAR500";
      document.getElementById("ccTitle").value = "Merit Scholarship Concession — Flat ₹500 OFF";
      document.getElementById("ccType").value = "flat";
      document.getElementById("ccValue").value = "500";
      document.getElementById("ccMaxDisc").value = "0";
      document.getElementById("ccMinFee").value = "1500";
      document.getElementById("ccMaxUses").value = "50";
      document.getElementById("ccShowBanner").checked = false;
    } else {
      document.getElementById("ccCode").value = "FESTIVE15";
      document.getElementById("ccTitle").value = "Festival Admission Discount — 15% OFF";
      document.getElementById("ccType").value = "percent";
      document.getElementById("ccValue").value = "15";
      document.getElementById("ccMaxDisc").value = "1500";
      document.getElementById("ccMinFee").value = "0";
      document.getElementById("ccMaxUses").value = "40";
      document.getElementById("ccShowBanner").checked = true;
    }
    document.getElementById("ccExpiry").value = exp;
    document.getElementById("ccStatus").value = "Active";
    this.toggleCapField();
  },

  openCreateModal(editCode = "") {
    if (!EduSaaS.canWrite()) return;
    const c = editCode ? (EduSaaS.data.coupons || {})[editCode] : null;
    const courses = Object.values(EduSaaS.data.courses || {});
    const defExp = (() => {
      const d = new Date();
      d.setDate(d.getDate() + 30);
      return d.toISOString().slice(0, 10);
    })();
    const curType = c ? (c.type || "percent") : "percent";
    const curCourse = c ? (c.applicableCourse || "ALL") : "ALL";

    EduSaaS.modal(c ? `Edit Coupon — ${c.code}` : "Create Coupon & Offer (Auto Discount Calculator)", `
      ${!c ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
        <button type="button" class="btn btn-outline btn-sm" onclick="CouponsMod.fillPreset('earlybird')">Preset: EARLYBIRD20</button>
        <button type="button" class="btn btn-outline btn-sm" onclick="CouponsMod.fillPreset('scholar')">Preset: SCHOLAR500</button>
        <button type="button" class="btn btn-outline btn-sm" onclick="CouponsMod.fillPreset('festive')">Preset: FESTIVE15</button>
      </div>` : ""}
      <div class="form-grid">
        <div class="form-group">
          <label>Coupon Code *</label>
          <div style="display:flex;gap:6px;">
            <input class="input" id="ccCode" value="${EduSaaS.esc(c ? c.code : '')}" ${c ? 'readonly' : ''} placeholder="e.g. EARLYBIRD20" style="text-transform:uppercase;font-family:monospace;font-weight:700;" />
            ${!c ? `<button type="button" class="btn btn-outline btn-sm" onclick="CouponsMod.generateRandomCode()">Auto</button>` : ""}
          </div>
        </div>
        <div class="form-group">
          <label>Offer Title / Description *</label>
          <input class="input" id="ccTitle" value="${EduSaaS.esc(c ? c.title : '')}" placeholder="e.g. New Batch 20% Scholarship Offer" />
        </div>
        <div class="form-group full">
          <label>Select Course / Fee Plan (Auto-Calculate Discount) *</label>
          <select id="ccCourse" onchange="CouponsMod.updateLiveCalc()">
            <option value="ALL" ${curCourse === "ALL" ? "selected" : ""}>All Courses (Har Course par Valid)</option>
            ${courses.map(cr => `<option value="${EduSaaS.esc(cr.name)}" ${curCourse === cr.name ? "selected" : ""}>${EduSaaS.esc(cr.name)} — ₹${Number(cr.fee || 0).toLocaleString("en-IN")}${cr.duration ? ` (${EduSaaS.esc(cr.duration)})` : ""}</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Discount Type</label>
          <select id="ccType" onchange="CouponsMod.toggleCapField()">
            <option value="percent" ${curType === "percent" ? "selected" : ""}>Percentage (% OFF)</option>
            <option value="flat" ${curType === "flat" ? "selected" : ""}>Flat Amount (₹ OFF)</option>
          </select>
        </div>
        <div class="form-group">
          <label id="ccValueLabel">${curType === "percent" ? "Discount Percentage (%) *" : "Flat Discount Amount (₹) *"}</label>
          <input type="number" class="input" id="ccValue" min="1" value="${c ? Number(c.value || '') : ''}" placeholder="${curType === "percent" ? "e.g. 20" : "e.g. 500"}" oninput="CouponsMod.updateLiveCalc()" />
        </div>
        <div class="form-group" id="ccCapWrap" style="${curType === "percent" ? "" : "display:none;"}">
          <label>Max Discount Cap (₹, 0 = No Limit)</label>
          <input type="number" class="input" id="ccMaxDisc" min="0" value="${c ? Number(c.maxDiscount || 0) : 0}" oninput="CouponsMod.updateLiveCalc()" />
        </div>
        <div class="form-group">
          <label>Min Course Fee (₹, 0 = Any)</label>
          <input type="number" class="input" id="ccMinFee" min="0" value="${c ? Number(c.minFee || 0) : 0}" oninput="CouponsMod.updateLiveCalc()" />
        </div>
        <div class="form-group">
          <label>Max Student Uses (0 = Unlimited)</label>
          <input type="number" class="input" id="ccMaxUses" min="0" value="${c ? Number(c.maxUses || 0) : 30}" />
        </div>
        <div class="form-group">
          <label>Expiry Date *</label>
          <input type="date" class="input" id="ccExpiry" value="${EduSaaS.esc(c ? (c.expiry || defExp) : defExp)}" />
        </div>
        <div class="form-group">
          <label>Status</label>
          <select id="ccStatus">
            <option value="Active" ${!c || c.status === "Active" ? "selected" : ""}>Active</option>
            <option value="Paused" ${c && c.status === "Paused" ? "selected" : ""}>Paused</option>
          </select>
        </div>
      </div>

      <div id="ccLiveCalc" class="yn-callout yn-callout-success" style="display:none;padding:12px 14px;border-radius:10px;margin:12px 0;"></div>

      <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:var(--text);cursor:pointer;margin:10px 0 14px;padding:10px 12px;background:var(--surface-2);border:1px solid var(--border);border-radius:8px;">
        <input type="checkbox" id="ccShowBanner" ${c && c.showBanner ? "checked" : ""} style="width:16px;height:16px;" />
        Show as Live Offer Banner on Institute Public Website
      </label>

      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button type="button" class="btn btn-primary" onclick="CouponsMod.saveCoupon()">${c ? "Update Coupon" : "Save Coupon Offer"}</button>
      </div>
    `, "640px");

    setTimeout(() => this.updateLiveCalc(), 40);
  },

  async saveCoupon() {
    if (!EduSaaS.canWrite()) return;
    const code = this.sanitizeCode(document.getElementById("ccCode")?.value);
    const title = (document.getElementById("ccTitle")?.value || "").trim();
    const applicableCourse = document.getElementById("ccCourse")?.value || "ALL";
    const type = document.getElementById("ccType")?.value || "percent";
    const value = Number(document.getElementById("ccValue")?.value || 0);
    const maxDiscount = type === "percent" ? Math.max(0, Number(document.getElementById("ccMaxDisc")?.value || 0)) : 0;
    const minFee = Math.max(0, Number(document.getElementById("ccMinFee")?.value || 0));
    const maxUses = Math.max(0, Number(document.getElementById("ccMaxUses")?.value || 0));
    const expiry = document.getElementById("ccExpiry")?.value || "";
    const status = document.getElementById("ccStatus")?.value || "Active";
    const showBanner = Boolean(document.getElementById("ccShowBanner")?.checked);

    if (!code || code.length < 3) return EduSaaS.toast("Valid Coupon Code dalein (min 3 characters, e.g. EARLYBIRD20)");
    if (!title) return EduSaaS.toast("Offer Title likhein");
    if (value <= 0 || (type === "percent" && value > 95)) {
      return EduSaaS.toast(type === "percent" ? "Percentage 1% se 95% ke beech dalein" : "Valid Flat Discount amount dalein");
    }
    if (!expiry) return EduSaaS.toast("Expiry Date select karein");

    const existing = (EduSaaS.data.coupons || {})[code] || {};
    const payload = {
      code,
      title,
      applicableCourse,
      type,
      value,
      maxDiscount,
      minFee,
      maxUses,
      usedCount: Number(existing.usedCount || 0),
      expiry,
      status,
      showBanner,
      createdAt: existing.createdAt || EduSaaS.today(),
      updatedAt: Date.now()
    };

    try {
      await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/coupons/${code}`).set(payload);
      EduSaaS.log("COUPON_SAVED", `${code} (${type === "percent" ? value + "% OFF" : "₹" + value + " OFF"} — ${applicableCourse})`);
      EduSaaS.closeModal();
      EduSaaS.toast(`Coupon ${code} saved!`);
    } catch (e) {
      EduSaaS.toast("Save failed: " + (e.message || e));
    }
  },

  async toggleStatus(code) {
    if (!EduSaaS.canWrite()) return;
    const c = (EduSaaS.data.coupons || {})[code];
    if (!c) return;
    const next = c.status === "Active" ? "Paused" : "Active";
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/coupons/${code}/status`).set(next);
    EduSaaS.log("COUPON_STATUS", `${code} -> ${next}`);
    EduSaaS.toast(`Coupon ${code}: ${next}`);
  },

  deleteCoupon(code) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.modal("Delete Coupon Offer?", `
      <p style="font-size:13px;color:var(--muted);margin-bottom:14px;">
        Coupon <b>${EduSaaS.esc(code)}</b> permanently delete karna hai?
      </p>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-danger" onclick="CouponsMod.confirmDelete('${EduSaaS.esc(code)}')">Delete</button>
      </div>
    `, "400px");
  },

  async confirmDelete(code) {
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/coupons/${code}`).remove();
    EduSaaS.log("COUPON_DELETED", code);
    EduSaaS.closeModal();
    EduSaaS.toast(`Coupon ${code} deleted`);
  },

  copyWhatsAppPromo(code) {
    const c = (EduSaaS.data.coupons || {})[code];
    if (!c) return;
    const instName = EduSaaS.tenantMeta?.name || "Our Coaching Institute";
    const tid = EduSaaS.session.tenantId;
    const isWL = window.YouNexDB && window.YouNexDB.isWhiteLabelTenant(EduSaaS.tenantMeta);
    const baseUrl = isWL && EduSaaS.tenantMeta.customDomain
      ? `https://${EduSaaS.tenantMeta.customDomain}/institute?coupon=${encodeURIComponent(code)}#programs`
      : `${location.origin}/institute?t=${encodeURIComponent(tid)}&coupon=${encodeURIComponent(code)}#programs`;
    const discText = c.type === "percent" ? `${c.value}% OFF` : `₹${Number(c.value).toLocaleString("en-IN")} OFF`;
    const courseLine = c.applicableCourse && c.applicableCourse !== "ALL" ? `\nApplicable Course: ${c.applicableCourse}` : "\nValid on: All Courses";
    const msg = `Special Admission Offer — *${instName}*!\n\n${c.title}\nUse Coupon Code: *${code}* (${discText})${courseLine}\nValid Till: ${EduSaaS.formatDMY(c.expiry)}\n\nApply online with auto discount:\n${baseUrl}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(msg).then(() => EduSaaS.toast(`WhatsApp promo link copied for ${code}!`));
    } else {
      EduSaaS.toast(`Code: ${code} — ${baseUrl}`);
    }
  }
};

EduSaaS.registerModule({
  id: "coupons",
  title: "Coupons & Offers",
  shortTitle: "Offers",
  icon: "local_offer",
  featureKey: null,
  order: 13,
  render(el, app) {
    const today = app.today();
    const list = Object.values(app.data.coupons || {}).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const courses = Object.values(app.data.courses || {});
    const activeList = list.filter(c => c.status === "Active" && (!c.expiry || c.expiry >= today) && (!Number(c.maxUses) || Number(c.usedCount || 0) < Number(c.maxUses)));
    const totalUses = list.reduce((acc, c) => acc + Number(c.usedCount || 0), 0);
    const bannerCp = activeList.find(c => c.showBanner);

    el.innerHTML = `
      <div class="kpi-grid" style="margin-bottom:16px;">
        <div class="kpi-card">
          <div class="kpi-label">Total Coupons</div>
          <div class="kpi-val">${list.length}</div>
          <div class="kpi-sub">Admission &amp; festival offers</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Active Offers</div>
          <div class="kpi-val" style="color:var(--success);">${activeList.length}</div>
          <div class="kpi-sub">Ready for students</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Total Redemptions</div>
          <div class="kpi-val">${totalUses}</div>
          <div class="kpi-sub">Used in admissions &amp; fees</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Website Offer Banner</div>
          <div class="kpi-val" style="font-size:17px;">${bannerCp ? app.esc(bannerCp.code) : "None"}</div>
          <div class="kpi-sub">Live on Institute Website</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Coaching Coupons &amp; Scholarship Offers</div>
            <div style="font-size:12px;color:var(--muted);margin-top:2px;">
              Course/Fee Plan select karke % ya ₹ discount dalein — automatic discounted fee calculate hogi. New Admission, Fee Collection aur Institute Website par live apply hota hai.
            </div>
          </div>
          <button class="btn btn-primary btn-sm" onclick="CouponsMod.openCreateModal()">
            <span class="material-icons-round">add</span> Create Coupon
          </button>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Coupon Code</th>
                <th>Offer &amp; Course Plan</th>
                <th>Discount</th>
                <th>Auto-Calc Preview</th>
                <th>Usage</th>
                <th>Expiry</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${list.length ? list.map(c => {
                const isExpired = c.expiry && c.expiry < today;
                const isFull = Number(c.maxUses || 0) > 0 && Number(c.usedCount || 0) >= Number(c.maxUses);
                const effStatus = isExpired ? "Expired" : isFull ? "Limit Full" : (c.status || "Active");
                const stCls = effStatus === "Active" ? "b-paid" : effStatus === "Paused" ? "b-info" : "b-due";
                const discText = c.type === "percent"
                  ? `${c.value}% OFF${Number(c.maxDiscount) > 0 ? ` (Max ₹${Number(c.maxDiscount).toLocaleString("en-IN")})` : ""}`
                  : `Flat ₹${Number(c.value).toLocaleString("en-IN")} OFF`;
                const usageStr = Number(c.maxUses || 0) > 0 ? `${Number(c.usedCount || 0)} / ${c.maxUses}` : `${Number(c.usedCount || 0)} / ∞`;

                let sampleHtml = `<span style="color:var(--muted);font-size:12px;">All Courses</span>`;
                if (c.applicableCourse && c.applicableCourse !== "ALL") {
                  const matched = courses.find(x => x.name === c.applicableCourse);
                  if (matched && Number(matched.fee) > 0) {
                    const res = CouponsMod.computeDiscount({ ...c, status: "Active", expiry: "2099-12-31", maxUses: 0 }, matched.fee, matched.name);
                    sampleHtml = `<span style="font-family:monospace;font-size:12px;"><span style="color:#94a3b8;text-decoration:line-through;">₹${Number(matched.fee).toLocaleString("en-IN")}</span> → <b style="color:var(--success);">₹${res.finalFee.toLocaleString("en-IN")}</b></span>`;
                  }
                } else if (courses.length && Number(courses[0].fee) > 0) {
                  const cr = courses[0];
                  const res = CouponsMod.computeDiscount({ ...c, status: "Active", expiry: "2099-12-31", maxUses: 0 }, cr.fee, cr.name);
                  sampleHtml = `<span style="font-family:monospace;font-size:11.5px;" title="${app.esc(cr.name)}">e.g. ₹${Number(cr.fee).toLocaleString("en-IN")} → <b style="color:var(--success);">₹${res.finalFee.toLocaleString("en-IN")}</b></span>`;
                }

                return `<tr>
                  <td>
                    <div style="font-family:monospace;font-weight:800;font-size:14px;color:var(--primary);">${app.esc(c.code)}</div>
                    ${c.showBanner ? `<div style="font-size:10.5px;color:var(--success);font-weight:700;">Website Banner</div>` : ""}
                  </td>
                  <td>
                    <div style="font-weight:700;">${app.esc(c.title)}</div>
                    <div style="font-size:11.5px;color:var(--muted);">Course: ${app.esc(c.applicableCourse === "ALL" ? "All Courses" : c.applicableCourse)}${Number(c.minFee) > 0 ? ` · Min ₹${Number(c.minFee).toLocaleString("en-IN")}` : ""}</div>
                  </td>
                  <td style="font-family:monospace;font-weight:700;">${app.esc(discText)}</td>
                  <td>${sampleHtml}</td>
                  <td style="font-family:monospace;">${app.esc(usageStr)}</td>
                  <td style="font-family:monospace;">${app.esc(app.formatDMY(c.expiry) || "—")}</td>
                  <td><span class="badge ${stCls}">${app.esc(effStatus)}</span></td>
                  <td style="white-space:nowrap;">
                    <button class="btn btn-outline btn-sm" onclick="CouponsMod.copyWhatsAppPromo('${app.esc(c.code)}')">WhatsApp</button>
                    <button class="btn btn-outline btn-sm" onclick="CouponsMod.openCreateModal('${app.esc(c.code)}')">Edit</button>
                    <button class="btn btn-outline btn-sm" onclick="CouponsMod.toggleStatus('${app.esc(c.code)}')">${c.status === "Active" ? "Pause" : "Activate"}</button>
                    <button class="btn btn-danger btn-sm" onclick="CouponsMod.deleteCoupon('${app.esc(c.code)}')">Del</button>
                  </td>
                </tr>`;
              }).join("") : `<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:24px;">Abhi koi coupon nahi bana hai. Upar <b>"+ Create Coupon"</b> par click karein, course select karein aur % discount dalte hi fee auto-calculate ho jayegi!</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }
});
