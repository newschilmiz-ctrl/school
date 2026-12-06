/* =========================================================================
   MODULE PACK 3: A4 PRINT STUDIO (BATCH STUDENT ID CARDS + CERTIFICATES)
   ========================================================================= */
window.PrintStudioMod = {
  subTab: "idcards", // idcards | certificates
  idBatch: "ALL",

  printBatchIdCards() {
    if (!EduSaaS.hasFeature("id_card_studio")) {
      return EduSaaS.toast("A4 Student ID Cards Basic/Growth/Pro Plan me available hai!");
    }
    const m = EduSaaS.tenantMeta;
    const stus = Object.values(EduSaaS.data.students || {})
      .filter(s => s.status === "Active" && (this.idBatch === "ALL" || s.batch === this.idBatch))
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
    if (!stus.length) return EduSaaS.toast("Koi active student nahi mila");

    const logo = m.logoUrl ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:28px;height:28px;border-radius:6px;object-fit:cover;"/>` : "";
    const cardsHtml = stus.map(s => {
      const initial = EduSaaS.esc((s.name || "S").trim()[0].toUpperCase());
      const photoBlock = s.photoUrl
        ? `<img src="${EduSaaS.esc(s.photoUrl)}" style="width:46px;height:52px;border-radius:6px;object-fit:cover;border:1px solid #cbd5e1;" />`
        : `<div style="width:46px;height:52px;border-radius:6px;border:1px solid #cbd5e1;background:#eff6ff;color:#1a56db;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;">${initial}</div>`;
      return `
        <div style="border:1.5px solid #1e3a8a;border-radius:10px;padding:10px;background:#fff;display:flex;flex-direction:column;justify-content:space-between;height:56mm;box-sizing:border-box;">
          <div style="display:flex;align-items:center;gap:7px;border-bottom:1.5px solid #1a56db;padding-bottom:5px;">
            ${logo}
            <div style="min-width:0;">
              <div style="font-size:11px;font-weight:800;color:#0f172a;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${EduSaaS.esc(m.name)}</div>
              <div style="font-size:8.5px;color:#475569;">${EduSaaS.esc(m.city || '')} • ${EduSaaS.esc(m.mobile || '')}</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;margin:6px 0;">
            ${photoBlock}
            <div style="font-size:9.5px;line-height:1.45;flex:1;min-width:0;">
              <div style="font-weight:800;font-size:10.5px;color:#1a56db;">${EduSaaS.esc(s.name)}</div>
              <div><b>Roll:</b> ${EduSaaS.esc(s.admNo)}</div>
              <div><b>Batch:</b> ${EduSaaS.esc(s.batch)}</div>
              <div><b>Mob:</b> ${EduSaaS.esc(s.mobile)}</div>
            </div>
            <div class="id-qr-slot" data-qr="STU:${EduSaaS.esc(s.id)}|ROLL:${EduSaaS.esc(s.admNo)}"></div>
          </div>
          <div style="background:#0f172a;color:#fff;font-size:8px;text-align:center;padding:2px;border-radius:4px;font-weight:700;">
            STUDENT IDENTITY CARD • VALID ${new Date().getFullYear()}-${String(new Date().getFullYear() + 1).slice(-2)}
          </div>
        </div>
      `;
    }).join("");

    EduSaaS.printA4(`
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8mm;font-family:Inter,sans-serif;">
        ${cardsHtml}
      </div>
    `);

    setTimeout(() => {
      document.querySelectorAll(".id-qr-slot").forEach(el => {
        new QRCode(el, { text: el.dataset.qr, width: 46, height: 46 });
      });
    }, 80);
  },

  printCertificate(stuId, awardTitle) {
    if (!EduSaaS.hasFeature("topper_certificates")) {
      return EduSaaS.toast("A4 Certificates Pro Plan me available hai!");
    }
    const s = (EduSaaS.data.students || {})[stuId];
    if (!s) return EduSaaS.toast("Student select karein");
    const m = EduSaaS.tenantMeta;
    const logo = m.logoUrl ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:70px;height:70px;object-fit:cover;border-radius:12px;"/>` : "";
    EduSaaS.printA4(`
      <div style="border:6px double #1e3a8a;padding:16mm;min-height:265mm;text-align:center;font-family:Inter,sans-serif;display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          ${logo}
          <h1 style="font-size:26px;margin:8px 0 4px;color:#0f172a;text-transform:uppercase;">${EduSaaS.esc(m.name)}</h1>
          <p style="font-size:13px;color:#475569;">${EduSaaS.esc(m.city || '')}</p>
          <div style="margin:24px 0 14px;font-size:28px;font-weight:800;color:#b45309;letter-spacing:2px;">CERTIFICATE OF ACHIEVEMENT</div>
          <p style="font-size:15px;color:#334155;">This is proudly awarded to</p>
          <div style="font-size:26px;font-weight:800;color:#1a56db;border-bottom:2px solid #cbd5e1;display:inline-block;padding:4px 28px;margin:10px 0;">${EduSaaS.esc(s.name)}</div>
          <p style="font-size:14.5px;line-height:1.8;max-width:150mm;margin:14px auto;">
            Roll No: <b>${EduSaaS.esc(s.admNo)}</b>, Batch: <b>${EduSaaS.esc(s.batch)}</b> for outstanding performance in <b>${EduSaaS.esc(awardTitle)}</b>.
          </p>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:40px;">
          <div style="font-size:12px;">Date: <b>${EduSaaS.formatDMY(EduSaaS.today())}</b></div>
          <div id="certQrDiv"></div>
          <div style="border-top:1.5px solid #0f172a;padding-top:5px;font-weight:700;font-size:13px;">Director Signature</div>
        </div>
      </div>
    `);
    setTimeout(() => {
      const box = document.getElementById("certQrDiv");
      if (box) new QRCode(box, { text: `CERT:${s.admNo}|${m.name}`, width: 68, height: 68 });
    }, 60);
  }
};

EduSaaS.registerModule({
  id: "printstudio",
  title: "A4 Print Studio",
  shortTitle: "Print",
  icon: "badge",
  featureKey: "id_card_studio",
  order: 14,
  render(el, app) {
    const batches = Object.values(app.data.batches || {});
    const stus = Object.values(app.data.students || {})
      .filter(s => s.status === "Active")
      .sort((a, b) => String(a.admNo ?? "").localeCompare(String(b.admNo ?? ""), undefined, { numeric: true }));
    const certUnlocked = app.hasFeature("topper_certificates");

    el.innerHTML = `<div class="card">
      <div class="card-header">
        <div class="card-title">A4 Print Studio (ID Cards & Certificates)</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn ${PrintStudioMod.subTab === 'idcards' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="PrintStudioMod.subTab='idcards';app.renderAll()">1. Batch ID Cards</button>
          <button class="btn ${PrintStudioMod.subTab === 'certificates' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="PrintStudioMod.subTab='certificates';app.renderAll()">2. A4 Certificates ${certUnlocked ? '' : '(PRO)'}</button>
        </div>
      </div>

      ${PrintStudioMod.subTab === "idcards" ? `
        <div class="toolbar">
          <select onchange="PrintStudioMod.idBatch=this.value">
            <option value="ALL" ${PrintStudioMod.idBatch === 'ALL' ? 'selected' : ''}>All Active Batches</option>
            ${batches.map(b => `<option value="${app.esc(b.name)}" ${PrintStudioMod.idBatch === b.name ? 'selected' : ''}>${app.esc(b.name)}</option>`).join("")}
          </select>
          <button class="btn btn-primary" onclick="PrintStudioMod.printBatchIdCards()">
            <span class="material-icons-round">print</span> Generate & Print A4 ID Cards
          </button>
        </div>
        <p style="font-size:12.5px;color:var(--muted);">Har ID card par Student Photo (ya Initial Avatar), Serial Roll Number, Institute Logo aur QR Attendance Code automatic print hoga.</p>
      ` : !certUnlocked ? `
        <div class="locked-box">
          <div class="locked-ico"><span class="material-icons-round" style="font-size:30px;">lock</span></div>
          <h3 style="font-size:16px;font-weight:800;margin-bottom:6px;">A4 Topper Certificates — Pro Plan</h3>
          <p style="font-size:13px;color:var(--muted);margin-bottom:12px;">1-Click A4 Certificates Pro plan me shamil hain.</p>
          <button class="btn btn-primary" onclick="EduSaaS.requestUpgrade('A4 Topper Certificates')">Request Plan Upgrade</button>
        </div>
      ` : `
        <div class="form-grid">
          <div class="form-group"><label>Select Student</label><select id="certStu">${stus.map(s => `<option value="${app.esc(s.id)}">Roll ${app.esc(s.admNo)} — ${app.esc(s.name)}</option>`).join("") || '<option value="">No active students</option>'}</select></div>
          <div class="form-group"><label>Award / Course Title</label><input class="input" id="certAward" value="Weekly Mock Test — Rank #1 Topper" /></div>
        </div>
        <button class="btn btn-primary" onclick="PrintStudioMod.printCertificate(document.getElementById('certStu').value, document.getElementById('certAward').value)">Print A4 Certificate</button>
      `}
    </div>`;
  }
});
