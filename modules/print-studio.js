/* =========================================================================
   MODULE PACK 3: A4 ID CARDS, A4 NOTICE MAKER & A4 TOPPER CERTIFICATES
   ========================================================================= */
window.PrintStudioMod = {
  idBatch: "ALL",

  printBatchIdCards() {
    const m = EduSaaS.tenantMeta;
    const stus = Object.values(EduSaaS.data.students || {}).filter(s =>
      s.status === "Active" && (this.idBatch === "ALL" || s.batch === this.idBatch)
    );
    if (!stus.length) return EduSaaS.toast("Koi active student nahi mila");

    const logo = m.logoUrl ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:28px;height:28px;border-radius:6px;object-fit:cover;"/>` : "";
    const cardsHtml = stus.map(s => `
      <div style="border:1.5px solid #1e3a8a;border-radius:10px;padding:10px;background:#fff;display:flex;flex-direction:column;justify-content:space-between;height:56mm;box-sizing:border-box;">
        <div style="display:flex;align-items:center;gap:7px;border-bottom:1.5px solid #1a56db;padding-bottom:5px;">
          ${logo}
          <div style="min-width:0;">
            <div style="font-size:11px;font-weight:800;color:#0f172a;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${EduSaaS.esc(m.name)}</div>
            <div style="font-size:8.5px;color:#475569;">${EduSaaS.esc(m.city || '')} • ${EduSaaS.esc(m.mobile || '')}</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;margin:6px 0;">
          <img src="${EduSaaS.esc(s.photoUrl || 'https://via.placeholder.com/60?text=STU')}" style="width:46px;height:52px;border-radius:6px;object-fit:cover;border:1px solid #cbd5e1;" />
          <div style="font-size:9.5px;line-height:1.45;flex:1;min-width:0;">
            <div style="font-weight:800;font-size:10.5px;color:#1a56db;">${EduSaaS.esc(s.name)}</div>
            <div><b>Roll:</b> ${EduSaaS.esc(s.admNo)}</div>
            <div><b>Batch:</b> ${EduSaaS.esc(s.batch)}</div>
            <div><b>Mob:</b> ${EduSaaS.esc(s.mobile)}</div>
          </div>
          <div class="id-qr-slot" data-qr="STU:${EduSaaS.esc(s.id)}|ROLL:${EduSaaS.esc(s.admNo)}"></div>
        </div>
        <div style="background:#0f172a;color:#fff;font-size:8px;text-align:center;padding:2px;border-radius:4px;font-weight:700;">
          STUDENT IDENTITY CARD • VALID 2026-27
        </div>
      </div>
    `).join("");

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

  printA4Notice() {
    const m = EduSaaS.tenantMeta;
    const logo = m.logoUrl ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:64px;height:64px;object-fit:cover;border-radius:10px;border:1px solid #cbd5e1;"/>` : "";
    const ref = document.getElementById("nmRef").value;
    const dt = EduSaaS.formatDMY(document.getElementById("nmDate").value);
    const subj = document.getElementById("nmSubj").value;
    const body = document.getElementById("nmBody").innerHTML;

    EduSaaS.printA4(`
      <div style="border:2px solid #0f172a;padding:12mm;min-height:270mm;display:flex;flex-direction:column;justify-content:space-between;font-family:Inter,'Noto Sans Devanagari',sans-serif;">
        <div>
          <div style="display:flex;align-items:center;gap:14px;border-bottom:2.5px solid #1a56db;padding-bottom:10px;margin-bottom:12px;">
            ${logo}
            <div><h1 style="font-size:23px;margin:0;text-transform:uppercase;">${EduSaaS.esc(m.name)}</h1><p style="font-size:12px;color:#334155;">${EduSaaS.esc(m.city || '')} • Mob: ${EduSaaS.esc(m.mobile || '')}</p></div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:600;margin-bottom:14px;"><span>Ref: ${EduSaaS.esc(ref)}</span><span>Date: ${dt}</span></div>
          <div style="text-align:center;margin-bottom:12px;"><span style="background:#0f172a;color:#fff;padding:5px 20px;border-radius:4px;font-weight:800;letter-spacing:1px;">IMPORTANT NOTICE / सूचना</span></div>
          <div style="text-align:center;font-weight:700;font-size:16px;text-decoration:underline;margin-bottom:16px;">${EduSaaS.esc(subj)}</div>
          <div style="font-size:15px;line-height:1.75;white-space:pre-wrap;">${body}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:30px;">
          <div style="border:1px dashed #94a3b8;padding:14px 22px;font-size:11px;color:#64748b;">Institute Seal</div>
          <div style="text-align:center;"><div style="border-top:1.5px solid #0f172a;padding-top:4px;font-weight:700;">${EduSaaS.esc(m.owner || 'Director')}</div><div style="font-size:11.5px;">Director / Principal</div></div>
        </div>
      </div>
    `);
  },

  printCertificate(stuId, awardTitle) {
    const s = (EduSaaS.data.students || {})[stuId];
    if (!s) return;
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
  id: "idcards", title: "A4 Student ID Cards", shortTitle: "ID Cards", icon: "badge", featureKey: "id_card_studio", order: 9,
  render(el, app) {
    const batches = Object.values(app.data.batches || {});
    el.innerHTML = `<div class="card">
      <div class="card-header"><div class="card-title">A4 Batch Student ID Card Studio (8 Cards / Page)</div></div>
      <div class="toolbar">
        <select onchange="PrintStudioMod.idBatch=this.value">
          <option value="ALL">All Active Batches</option>
          ${batches.map(b => `<option value="${app.esc(b.name)}">${app.esc(b.name)}</option>`).join("")}
        </select>
        <button class="btn btn-primary" onclick="PrintStudioMod.printBatchIdCards()">
          <span class="material-icons-round">print</span> Generate & Print A4 ID Cards
        </button>
      </div>
      <p style="font-size:12.5px;color:var(--muted);">Har ID card par Student Photo, Auto Roll Number, Institute Logo aur QR Attendance Code automatic print hoga.</p>
    </div>`;
  }
});

EduSaaS.registerModule({
  id: "noticemaker", title: "Notice Maker (A4)", shortTitle: "Notice", icon: "article", featureKey: "notice_maker", order: 10,
  render(el, app) {
    el.innerHTML = `<div class="card">
      <div class="card-header">
        <div class="card-title">Full-Fit A4 Notice Maker (With Institute Logo)</div>
        <button class="btn btn-primary btn-sm" onclick="PrintStudioMod.printA4Notice()"><span class="material-icons-round">print</span> Print / Save A4 PDF</button>
      </div>
      <div class="form-grid">
        <div class="form-group"><label>Notice Ref No.</label><input class="input" id="nmRef" value="NTC/${new Date().getFullYear()}/01" /></div>
        <div class="form-group"><label>Date</label><input type="date" class="input" id="nmDate" value="${app.today()}" /></div>
        <div class="form-group full"><label>Notice Subject / Heading</label><input class="input" id="nmSubj" value="कोचिंग संस्थान में आगामी परीक्षा एवं अवकाश के संबंध में सूचना" /></div>
        <div class="form-group full">
          <label>Notice Matter (Hindi / English me likhein)</label>
          <div id="nmBody" contenteditable="true" style="min-height:170px;border:1px solid var(--border);border-radius:10px;padding:12px;font-size:14px;line-height:1.7;background:#fff;">सभी छात्र-छात्राओं को सूचित किया जाता है कि इस रविवार को सुबह 08:00 बजे से साप्ताहिक जाँच परीक्षा आयोजित की जाएगी। सभी विद्यार्थी अपना ID Card लेकर समय पर उपस्थित हों।</div>
        </div>
      </div>
    </div>`;
  }
});

EduSaaS.registerModule({
  id: "certificates", title: "A4 Certificates", shortTitle: "Certs", icon: "workspace_premium", featureKey: "topper_certificates", order: 11,
  render(el, app) {
    const stus = Object.values(app.data.students || {}).filter(s => s.status === "Active");
    el.innerHTML = `<div class="card">
      <div class="card-header"><div class="card-title">1-Click A4 Topper & Course Certificate Generator</div></div>
      <div class="form-grid">
        <div class="form-group"><label>Select Student</label><select id="certStu">${stus.map(s => `<option value="${app.esc(s.id)}">${app.esc(s.admNo)} — ${app.esc(s.name)}</option>`).join("")}</select></div>
        <div class="form-group"><label>Award / Course Title</label><input class="input" id="certAward" value="Weekly Mock Test — Rank #1 Topper" /></div>
      </div>
      <button class="btn btn-primary" onclick="PrintStudioMod.printCertificate(document.getElementById('certStu').value, document.getElementById('certAward').value)">Print A4 Certificate</button>
    </div>`;
  }
});
