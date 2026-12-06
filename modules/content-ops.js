/* =========================================================================
   MODULE PACK 5: NOTICES, NOTES, HOMEWORK, STAFF RBAC, BRANCHES & AUDIT LOGS
   ========================================================================= */
window.ContentOpsMod = {
  subTab: "notices",
  adminSubTab: "staff",
  matBatchFilter: "All",
  logSearch: "",
  noticeDraft: {
    ref: "",
    date: "",
    batch: "All Batches",
    signatory: "Director / Principal",
    heading: "IMPORTANT NOTICE / आवश्यक सूचना",
    body: "सभी विद्यार्थियों को सूचित किया जाता है कि कल सुबह 7:00 बजे से विशेष टेस्ट आयोजित किया जाएगा। सभी छात्र समय पर उपस्थित हों।"
  },

  setSubTab(t) {
    this.subTab = t;
    EduSaaS.renderAll();
  },

  setAdminSubTab(t) {
    this.adminSubTab = t;
    EduSaaS.renderAll();
  },

  /* ---------------- 1. NOTICE BOARD & A4 NOTICE MAKER ---------------- */
  readNoticeForm() {
    const ref = (document.getElementById("ntRef")?.value || "").trim() || `NOT-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`;
    const date = document.getElementById("ntDate")?.value || EduSaaS.today();
    const batch = document.getElementById("ntBatch")?.value || "All Batches";
    const signatory = (document.getElementById("ntSignatory")?.value || "").trim() || "Director / Principal";
    const heading = (document.getElementById("ntHeading")?.value || "").trim();
    const body = (document.getElementById("ntBody")?.value || "").trim();
    this.noticeDraft = { ref, date, batch, signatory, heading, body };
    return this.noticeDraft;
  },

  publishNotice() {
    if (!EduSaaS.canWrite()) return;
    const d = this.readNoticeForm();
    if (!d.heading || !d.body) return EduSaaS.toast("Notice Heading aur Matter dono likhein.");
    const id = "NOTIF_" + Date.now();
    const payload = {
      id,
      ref: d.ref,
      title: d.heading,
      msg: d.body,
      batch: d.batch,
      signatory: d.signatory,
      date: d.date,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      postedBy: EduSaaS.session.staffName || EduSaaS.session.role || "Admin",
      ts: Date.now()
    };
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/notifications/${id}`).set(payload).then(() => {
      EduSaaS.log("Publish Notice", `${d.heading} (${d.batch})`);
      EduSaaS.toast("Notice Student & Teacher App me live publish ho gaya!");
    });
  },

  resolveNoticeData(existingId = "") {
    if (existingId && (EduSaaS.data.notifications || {})[existingId]) {
      const n = EduSaaS.data.notifications[existingId];
      return {
        ref: n.ref || n.id,
        date: n.date || EduSaaS.today(),
        batch: n.batch || "All Batches",
        signatory: n.signatory || "Director / Principal",
        heading: n.title || "NOTICE",
        body: n.msg || ""
      };
    }
    return this.readNoticeForm();
  },

  buildA4NoticeHtml(d, m, isPreview = false) {
    const logo = m.logoUrl
      ? `<img src="${EduSaaS.esc(m.logoUrl)}" referrerpolicy="no-referrer" alt="Logo" style="width:62px;height:62px;border-radius:10px;object-fit:cover;border:1px solid #cbd5e1;background:#fff;flex-shrink:0;" />`
      : `<div style="width:62px;height:62px;border-radius:10px;background:#0f172a;color:#ffffff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:21px;letter-spacing:0.03em;flex-shrink:0;">${EduSaaS.esc((m.name || "YN").slice(0, 2).toUpperCase())}</div>`;

    const metaParts = [
      m.city ? EduSaaS.esc(m.city) : "",
      m.mobile ? `Mob: ${EduSaaS.esc(m.mobile)}` : "",
      m.email ? EduSaaS.esc(m.email) : ""
    ].filter(Boolean).join(" &nbsp;·&nbsp; ");

    const minH = isPreview ? "720px" : "265mm";

    return `
      <div style="border:1.8px solid #0f172a;padding:3mm;background:#ffffff;box-sizing:border-box;font-family:'Plus Jakarta Sans','Noto Sans Devanagari',sans-serif;color:#0f172a;">
        <div style="border:0.7px solid #cbd5e1;padding:7mm 9mm 6mm;min-height:${minH};display:flex;flex-direction:column;justify-content:space-between;box-sizing:border-box;">
          <div>
            <div style="height:3.5px;background:#0f172a;border-radius:1px;"></div>
            <div style="height:1.5px;background:#b45309;margin-top:1.5px;margin-bottom:5.5mm;"></div>

            <div style="display:flex;align-items:center;gap:14px;padding-bottom:4.5mm;">
              ${logo}
              <div style="flex:1;min-width:0;text-align:center;">
                <h1 style="margin:0;font-size:21px;font-weight:800;color:#0f172a;letter-spacing:0.02em;text-transform:uppercase;line-height:1.2;">${EduSaaS.esc(m.name || "Coaching Institute")}</h1>
                ${metaParts ? `<div style="font-size:11.5px;color:#475569;margin-top:4px;font-variant-numeric:tabular-nums;">${metaParts}</div>` : ""}
              </div>
              <div style="text-align:right;flex-shrink:0;border:1px solid #cbd5e1;border-radius:6px;padding:5px 9px;background:#f8fafc;">
                <div style="font-size:9px;font-weight:800;color:#0f172a;letter-spacing:0.1em;">OFFICIAL</div>
                <div style="font-size:10px;font-weight:700;color:#b45309;margin-top:1px;">सूचना पत्र</div>
              </div>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;background:#f8fafc;border-top:1.2px solid #0f172a;border-bottom:1.2px solid #0f172a;padding:2.4mm 4mm;font-size:11.5px;color:#1e293b;margin-bottom:6mm;font-variant-numeric:tabular-nums;">
              <div><span style="color:#64748b;font-weight:600;">Ref. No.:</span> <b>${EduSaaS.esc(d.ref)}</b></div>
              <div><span style="color:#64748b;font-weight:600;">For:</span> <b>${EduSaaS.esc(d.batch)}</b></div>
              <div><span style="color:#64748b;font-weight:600;">Date:</span> <b>${EduSaaS.formatDMY(d.date)}</b></div>
            </div>

            <div style="text-align:center;margin:2mm 0 6mm;">
              <div style="font-size:10px;font-weight:700;letter-spacing:0.18em;color:#b45309;text-transform:uppercase;margin-bottom:4px;">NOTICE · आवश्यक सूचना</div>
              <div style="display:inline-block;font-size:17.5px;font-weight:800;color:#0f172a;line-height:1.35;padding:0 12px 6px;border-bottom:1.5px solid #0f172a;max-width:92%;">
                ${EduSaaS.esc(d.heading)}
              </div>
            </div>

            <div style="padding:2mm 3mm;font-size:14.2px;line-height:1.95;color:#1e293b;white-space:pre-wrap;text-align:left;">${EduSaaS.esc(d.body)}</div>
          </div>

          <div style="margin-top:10mm;">
            <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:16px;padding-top:5mm;border-top:1px dashed #cbd5e1;">
              <div>
                <div style="width:34mm;height:17mm;border:1px dashed #cbd5e1;border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:700;color:#94a3b8;letter-spacing:0.08em;text-transform:uppercase;">
                  Institute Seal
                </div>
                <div style="font-size:9.5px;color:#64748b;margin-top:4px;">Published on Notice Board &amp; Student App</div>
              </div>
              <div style="text-align:center;">
                <div style="font-size:10.5px;font-weight:600;color:#475569;margin-bottom:11mm;">By Order / आदेशानुसार</div>
                <div style="min-width:48mm;border-top:1.2px solid #0f172a;padding-top:4px;">
                  <div style="font-size:12px;font-weight:800;color:#0f172a;">${EduSaaS.esc(d.signatory || "Director / Principal")}</div>
                  <div style="font-size:10.5px;color:#475569;margin-top:1px;">${EduSaaS.esc(m.name || "")}</div>
                </div>
              </div>
            </div>

            <div style="margin-top:4.5mm;padding-top:2.5mm;border-top:0.7px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;font-size:9.5px;color:#64748b;font-variant-numeric:tabular-nums;">
              <span>${EduSaaS.esc(m.name || "Coaching ERP")}${m.city ? " · " + EduSaaS.esc(m.city) : ""}</span>
              <span>Ref: ${EduSaaS.esc(d.ref)} · ${EduSaaS.formatDMY(d.date)}</span>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  previewA4Notice(existingId = "") {
    const m = EduSaaS.tenantMeta || {};
    const d = this.resolveNoticeData(existingId);
    if (!d.heading || !d.body) return EduSaaS.toast("Preview ke liye Heading aur Matter dalein.");
    EduSaaS.modal("A4 Official Notice Preview", `
      <div style="background:#f1f5f9;padding:12px;border-radius:10px;overflow-x:auto;">
        <div style="max-width:680px;margin:0 auto;">
          ${this.buildA4NoticeHtml(d, m, true)}
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Close</button>
        <button class="btn btn-primary" onclick="EduSaaS.closeModal();ContentOpsMod.printA4Notice('${EduSaaS.esc(existingId)}')">
          <span class="material-icons-round">print</span> Print / Save A4 PDF
        </button>
      </div>
    `, "760px");
  },

  printA4Notice(existingId = "") {
    const m = EduSaaS.tenantMeta || {};
    const d = this.resolveNoticeData(existingId);
    if (!d.heading || !d.body) return EduSaaS.toast("Print karne ke liye Heading aur Matter dalein.");
    EduSaaS.printA4(this.buildA4NoticeHtml(d, m, false), `Notice-${d.ref || d.date}`);
  },

  deleteNode(node, id, label) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.modal("Confirm Delete", `
      <p style="font-size:13px;color:var(--muted);margin-bottom:14px;">Kya aap <b>${EduSaaS.esc(label)}</b> ko permanently delete karna chahte hain?</p>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-danger" onclick="ContentOpsMod.confirmDelete('${node}','${id}','${EduSaaS.esc(label).replace(/'/g, "")}')">Delete</button>
      </div>
    `, "400px");
  },

  confirmDelete(node, id, label) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/${node}/${id}`).remove().then(() => {
      EduSaaS.log(`Delete ${node}`, label);
      EduSaaS.closeModal();
      EduSaaS.toast(`${label} deleted!`);
    });
  },

  /* ---------------- 2. STUDY NOTES & VIDEO LECTURES ---------------- */
  openMaterialModal() {
    if (!EduSaaS.canWrite()) return;
    const batches = Object.values(EduSaaS.data.batches || {});
    const courses = Object.values(EduSaaS.data.courses || {});
    EduSaaS.modal("Upload Study Material / Video Lecture", `
      <div class="form-grid">
        <div class="form-group"><label>Title *</label><input class="input" id="mtTitle" placeholder="Polity Chapter 1 Notes / Lecture" /></div>
        <div class="form-group"><label>Type</label>
          <select id="mtType">
            <option value="PDF">PDF Notes</option>
            <option value="Video">YouTube / Video Lecture</option>
            <option value="Image">Handwritten Image</option>
            <option value="Link">Drive / Web Link</option>
          </select>
        </div>
        <div class="form-group"><label>Target Batch</label>
          <select id="mtBatch">
            <option value="All Batches">All Batches</option>
            ${batches.map(b => `<option value="${EduSaaS.esc(b.name)}">${EduSaaS.esc(b.name)}</option>`).join("")}
          </select>
        </div>
        <div class="form-group"><label>Course / Class</label>
          <select id="mtClass">
            <option value="">General</option>
            ${courses.map(c => `<option value="${EduSaaS.esc(c.name)}">${EduSaaS.esc(c.name)}</option>`).join("")}
          </select>
        </div>
        <div class="form-group"><label>Subject *</label><input class="input" id="mtSub" placeholder="Mathematics / Polity / Science" /></div>
        <div class="form-group"><label>Chapter / Topic</label><input class="input" id="mtChap" placeholder="Chapter 1: Number System" /></div>
      </div>
      <div class="form-group"><label>URL (YouTube / Google Drive / Direct PDF Link)</label><input class="input" id="mtUrl" placeholder="https://youtube.com/... or https://drive.google.com/..." /></div>
      <div class="form-group"><label>OR Upload PDF / Image File directly</label><input type="file" id="mtFile" class="input" accept=".pdf,image/*" /></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" id="btnSaveMat" onclick="ContentOpsMod.saveMaterial()">Publish Material</button>
      </div>
    `, "600px");
  },

  async saveMaterial() {
    if (!EduSaaS.canWrite()) return;
    const title = document.getElementById("mtTitle").value.trim();
    const subject = document.getElementById("mtSub").value.trim() || "General";
    const type = document.getElementById("mtType").value;
    let url = document.getElementById("mtUrl").value.trim();
    const fileInp = document.getElementById("mtFile");
    if (!title) return EduSaaS.toast("Material Title likhein.");
    if (!url && (!fileInp.files || !fileInp.files[0])) return EduSaaS.toast("Link dalein ya PDF/Image file upload karein.");

    const btn = document.getElementById("btnSaveMat");
    if (btn) { btn.disabled = true; btn.textContent = "Uploading..."; }

    try {
      if (fileInp.files && fileInp.files[0]) {
        const f = fileInp.files[0];
        const isImg = f.type.startsWith("image/");
        EduSaaS.toast("Uploading file to cloud...");
        url = await EduSaaS.uploadImage(f, isImg);
      }
      const id = "MAT_" + Date.now();
      const chapter = document.getElementById("mtChap").value.trim() || "Unit 1";
      await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/materials/${id}`).set({
        id,
        title,
        className: document.getElementById("mtClass").value || "",
        subject,
        chapter,
        topic: chapter,
        type,
        batch: document.getElementById("mtBatch").value || "All Batches",
        url,
        published: true,
        views: 0,
        uploadedBy: EduSaaS.session.staffName || EduSaaS.session.role || "Admin",
        date: EduSaaS.today()
      });
      EduSaaS.log("Upload Material", `${title} (${type})`);
      EduSaaS.closeModal();
      EduSaaS.toast("Study Material Student App me live ho gaya!");
    } catch (err) {
      if (btn) { btn.disabled = false; btn.textContent = "Publish Material"; }
      EduSaaS.toast("Upload failed: " + (err.message || "Error"));
    }
  },

  toggleMaterialPublish(id, current) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/materials/${id}/published`).set(!current).then(() => {
      EduSaaS.toast(!current ? "Material Published!" : "Material moved to Draft");
    });
  },

  /* ---------------- 3. HOMEWORK MANAGER ---------------- */
  openHomeworkModal() {
    if (!EduSaaS.canWrite()) return;
    const batches = Object.values(EduSaaS.data.batches || {});
    EduSaaS.modal("Assign Homework to Batch", `
      <div class="form-grid">
        <div class="form-group"><label>Homework Title *</label><input class="input" id="hwTitle" placeholder="Exercise 2.1 — Q1 to Q15" /></div>
        <div class="form-group"><label>Target Batch *</label>
          <select id="hwBatch">
            <option value="All Batches">All Batches</option>
            ${batches.map(b => `<option value="${EduSaaS.esc(b.name)}">${EduSaaS.esc(b.name)}</option>`).join("")}
          </select>
        </div>
        <div class="form-group"><label>Subject *</label><input class="input" id="hwSub" placeholder="Maths / Physics / English" /></div>
        <div class="form-group"><label>Chapter</label><input class="input" id="hwChap" placeholder="Chapter 2" /></div>
        <div class="form-group"><label>Due Date *</label><input type="date" class="input" id="hwDue" value="${EduSaaS.today()}" /></div>
        <div class="form-group"><label>Max Marks</label><input type="number" class="input" id="hwMarks" value="10" /></div>
        <div class="form-group"><label>Late Submission</label>
          <select id="hwLate"><option value="Allowed">Allowed</option><option value="Strict">Not Allowed (Strict)</option></select>
        </div>
        <div class="form-group"><label>Attachment URL (Optional)</label><input class="input" id="hwUrl" placeholder="https://..." /></div>
      </div>
      <div class="form-group"><label>Instructions / Description</label><textarea id="hwDesc" rows="3" placeholder="Copy me neat & clean solve karke upload karein..."></textarea></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="ContentOpsMod.saveHomework()">Assign Homework</button>
      </div>
    `, "600px");
  },

  saveHomework() {
    if (!EduSaaS.canWrite()) return;
    const title = document.getElementById("hwTitle").value.trim();
    const subject = document.getElementById("hwSub").value.trim() || "General";
    const due = document.getElementById("hwDue").value || EduSaaS.today();
    if (!title) return EduSaaS.toast("Homework title likhein.");
    const id = "HW_" + Date.now();
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/homework/${id}`).set({
      id,
      title,
      batch: document.getElementById("hwBatch").value || "All Batches",
      subject,
      chapter: document.getElementById("hwChap").value.trim() || "",
      due,
      maxMarks: Number(document.getElementById("hwMarks").value || 10),
      latePolicy: document.getElementById("hwLate").value || "Allowed",
      desc: document.getElementById("hwDesc").value.trim(),
      fileUrl: document.getElementById("hwUrl").value.trim(),
      assignedBy: EduSaaS.session.staffName || EduSaaS.session.role || "Admin",
      checkedCount: 0,
      date: EduSaaS.today()
    }).then(() => {
      EduSaaS.log("Assign Homework", `${title} (${due})`);
      EduSaaS.closeModal();
      EduSaaS.toast("Homework Student App me assign ho gaya!");
    });
  },

  /* ---------------- 3B. SYLLABUS PROGRESS TRACKER (SYNCED WITH STUDENT APP) ---------------- */
  sylBatchFilter: "ALL",

  addSyllabusChapter() {
    if (!EduSaaS.canWrite()) return;
    const batch = document.getElementById("syBatch")?.value || "All Batches";
    const subject = (document.getElementById("sySub")?.value || "").trim();
    const chapter = (document.getElementById("syChap")?.value || "").trim();
    const topic = (document.getElementById("syTopic")?.value || "").trim();
    if (!subject || !chapter) return EduSaaS.toast("Subject aur Chapter name dalein.");
    const id = "LP_" + Date.now();
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/lessonPlans/ADMIN/${id}`).set({
      id, batch, subject, chapter, topic, status: "Planned",
      ownerKey: "ADMIN", updatedBy: EduSaaS.session.staffName || EduSaaS.session.role, date: EduSaaS.today()
    }).then(() => {
      EduSaaS.log("Syllabus Add", `${batch}: ${subject} - ${chapter}`);
      EduSaaS.toast("Chapter syllabus me add ho gaya (Student App synced)!");
    });
  },

  updateSyllabusStatus(ownerKey, lpId, status) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/lessonPlans/${ownerKey}/${lpId}/status`).set(status).then(() => {
      EduSaaS.log("Syllabus Status", `${lpId} -> ${status}`);
      EduSaaS.toast(`Chapter marked ${status}`);
    });
  },

  deleteSyllabusItem(ownerKey, lpId) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/lessonPlans/${ownerKey}/${lpId}`).remove().then(() => {
      EduSaaS.toast("Syllabus chapter removed");
    });
  },

  /* ---------------- 3C. STUDENT DOUBTS SUPERVISION & REPLY ---------------- */
  openDoubtReplyModal(doubtId) {
    if (!EduSaaS.canWrite()) return;
    const d = (EduSaaS.data.doubts || {})[doubtId];
    if (!d) return;
    EduSaaS.modal(`Reply to Student Doubt — ${d.studentName || 'Student'}`, `
      <div style="background:#f8fafc;border:1px solid var(--border);border-radius:8px;padding:10px;font-size:13px;margin-bottom:12px;">
        <div style="font-size:11.5px;color:var(--muted);margin-bottom:4px;"><b>${EduSaaS.esc(d.subject || 'General')}</b> • Batch: ${EduSaaS.esc(d.batch || '')}</div>
        <b>Question:</b> ${EduSaaS.esc(d.question || d.text || '')}
      </div>
      <div class="form-group">
        <label>Solution / Reply *</label>
        <textarea id="adDoubtReply" rows="4" placeholder="Clear step-by-step explanation likhein...">${EduSaaS.esc(d.reply || d.answer || '')}</textarea>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-success" onclick="ContentOpsMod.saveDoubtReply('${doubtId}')">Send Reply &amp; Mark Solved</button>
      </div>
    `, "540px");
  },

  saveDoubtReply(doubtId) {
    if (!EduSaaS.canWrite()) return;
    const reply = (document.getElementById("adDoubtReply")?.value || "").trim();
    if (!reply) return EduSaaS.toast("Reply text likhein");
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/doubts/${doubtId}`).update({
      reply,
      answer: reply,
      repliedBy: EduSaaS.session.staffName || EduSaaS.session.role || "Admin",
      repliedAt: EduSaaS.nowStamp(),
      status: "Solved"
    }).then(() => {
      EduSaaS.log("Doubt Solved", `Replied to doubt ${doubtId}`);
      EduSaaS.closeModal();
      EduSaaS.toast("Doubt solved & synced to Student App!");
    });
  },

  /* ---------------- 4. STAFF ACCOUNTS & RBAC ---------------- */
  openStaffModal(editId = "") {
    if (!EduSaaS.canWrite()) return;
    if (EduSaaS.session.role !== "Owner Admin" && EduSaaS.session.role !== "Branch Manager") {
      return EduSaaS.toast("Sirf Owner Admin ya Branch Manager staff manage kar sakte hain.");
    }
    const st = editId ? (EduSaaS.data.staff || {})[editId] : null;
    const branches = Object.values(EduSaaS.data.branches || {});
    EduSaaS.modal(st ? `Edit Staff — ${st.name}` : "Add Staff Account (RBAC)", `
      <div class="form-grid">
        <div class="form-group"><label>Staff Full Name *</label><input class="input" id="sfName" value="${EduSaaS.esc(st?.name || '')}" placeholder="Sunil Verma" /></div>
        <div class="form-group"><label>Role & Permissions *</label>
          <select id="sfRole">
            ${["Branch Manager", "Accountant", "Teacher"].map(r => `<option value="${r}" ${st?.role === r ? "selected" : ""}>${r}</option>`).join("")}
          </select>
        </div>
        <div class="form-group"><label>Mobile Number (Login ID) *</label><input class="input" id="sfMob" value="${EduSaaS.esc(st?.mobile || '')}" placeholder="9876543210" /></div>
        <div class="form-group"><label>Email (Optional Login ID)</label><input class="input" id="sfEmail" value="${EduSaaS.esc(st?.email || '')}" placeholder="staff@coaching.com" /></div>
        <div class="form-group"><label>Login Security PIN *</label><input class="input" id="sfPin" value="${EduSaaS.esc(st?.pin || '')}" placeholder="4-6 digit PIN (e.g. 4321)" /></div>
        <div class="form-group"><label>Branch</label>
          <select id="sfBranch">
            <option value="Main Branch">Main Branch</option>
            ${branches.map(b => `<option value="${EduSaaS.esc(b.name)}" ${st?.branch === b.name ? "selected" : ""}>${EduSaaS.esc(b.name)}</option>`).join("")}
          </select>
        </div>
      </div>
      <div style="font-size:11.5px;color:var(--muted);background:#f8fafc;border:1px solid var(--border);border-radius:8px;padding:9px;margin-bottom:12px;">
        <b>Role Permissions:</b> Branch Manager (All ops except Settings/PIN) • Accountant (Fees, Expenses, Students, Enquiries) • Teacher (Batches, Attendance, Exams, MCQ, Notes & HW).
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="ContentOpsMod.saveStaff('${editId}')">${st ? "Update Staff" : "Create Staff Account"}</button>
      </div>
    `, "580px");
  },

  saveStaff(editId = "") {
    if (!EduSaaS.canWrite()) return;
    const name = document.getElementById("sfName").value.trim();
    const mobile = document.getElementById("sfMob").value.trim();
    const pin = document.getElementById("sfPin").value.trim();
    if (!name || !mobile || !pin) return EduSaaS.toast("Name, Mobile aur Security PIN zaroori hain.");
    const id = editId || ("STF_" + Date.now());
    const existing = editId ? (EduSaaS.data.staff || {})[editId] : null;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/staff/${id}`).set({
      id,
      name,
      role: document.getElementById("sfRole").value,
      mobile,
      email: document.getElementById("sfEmail").value.trim().toLowerCase(),
      pin,
      branch: document.getElementById("sfBranch").value || "Main Branch",
      status: existing?.status || "Active",
      createdAt: existing?.createdAt || EduSaaS.today()
    }).then(() => {
      EduSaaS.log(editId ? "Update Staff" : "Create Staff", `${name} (${document.getElementById("sfRole").value})`);
      EduSaaS.closeModal();
      EduSaaS.toast(editId ? "Staff updated!" : "Staff account created! Ab wo apne Mobile + PIN se login kar sakte hain.");
    });
  },

  toggleStaffStatus(id, current) {
    if (!EduSaaS.canWrite()) return;
    const next = current === "Active" ? "Inactive" : "Active";
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/staff/${id}/status`).set(next).then(() => {
      EduSaaS.log("Staff Status", `${id} -> ${next}`);
      EduSaaS.toast(`Staff status: ${next}`);
    });
  },

  /* ---------------- 5. MULTI-BRANCH MANAGER ---------------- */
  addBranch() {
    if (!EduSaaS.canWrite()) return;
    const name = document.getElementById("brName").value.trim();
    if (!name) return EduSaaS.toast("Branch name dalein.");
    const id = "BR_" + Date.now();
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/branches/${id}`).set({
      id,
      name,
      city: document.getElementById("brCity").value.trim(),
      manager: document.getElementById("brMgr").value.trim(),
      mobile: document.getElementById("brMob").value.trim(),
      createdAt: EduSaaS.today()
    }).then(() => {
      EduSaaS.log("Add Branch", name);
      EduSaaS.toast("New branch added!");
    });
  },

  /* ---------------- 6. AUDIT LOGS CSV ---------------- */
  exportLogsCSV() {
    const logs = Object.values(EduSaaS.data.logs || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    if (!logs.length) return EduSaaS.toast("Export karne ke liye koi log nahi hai.");
    EduSaaS.downloadCSV(
      `audit-logs-${EduSaaS.today()}.csv`,
      ["Time", "Actor", "Role", "Action", "Details"],
      logs.map(l => [l.time || "", l.actor || "", l.role || "", l.action || "", l.details || ""])
    );
  }
};

/* =========================================================================
   REGISTER MODULE 13: NOTICES, NOTES & HOMEWORK
   ========================================================================= */
EduSaaS.registerModule({
  id: "contentops",
  title: "Notices, Notes & HW",
  shortTitle: "Notes",
  icon: "campaign",
  featureKey: "notice_maker",
  order: 13,
  render(el, app) {
    const tab = ContentOpsMod.subTab;
    const batches = Object.values(app.data.batches || {});
    const notices = Object.values(app.data.notifications || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const materials = Object.values(app.data.materials || {}).reverse();
    const homeworks = Object.values(app.data.homework || {}).reverse();
    const doubts = Object.values(app.data.doubts || {}).reverse();
    const pendingDoubts = doubts.filter(d => d.status !== "Solved").length;

    const syllabusRows = [];
    Object.entries(app.data.lessonPlans || {}).forEach(([ownerKey, group]) => {
      Object.entries(group || {}).forEach(([lpId, item]) => {
        if (item && typeof item === "object") syllabusRows.push({ ...item, _ownerKey: ownerKey, _lpId: lpId });
      });
    });

    let bodyHtml = "";

    if (tab === "notices") {
      const d = ContentOpsMod.noticeDraft;
      const defaultRef = d.ref || `NOT-${new Date().getFullYear()}-${String(notices.length + 1).padStart(3, "0")}`;
      const defaultDate = d.date || app.today();
      bodyHtml = `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Live App Notice Publisher & Branded A4 Notice Maker</div>
            <span class="badge b-blue">${notices.length} Published</span>
          </div>
          <div class="form-grid">
            <div class="form-group"><label>Notice Ref. No.</label><input class="input" id="ntRef" value="${app.esc(defaultRef)}" /></div>
            <div class="form-group"><label>Date</label><input type="date" class="input" id="ntDate" value="${app.esc(defaultDate)}" /></div>
            <div class="form-group"><label>Target Batch (Student App Sync)</label>
              <select id="ntBatch">
                <option value="All Batches" ${d.batch === "All Batches" ? "selected" : ""}>All Batches (Everyone)</option>
                ${batches.map(b => `<option value="${app.esc(b.name)}" ${d.batch === b.name ? "selected" : ""}>${app.esc(b.name)}</option>`).join("")}
              </select>
            </div>
            <div class="form-group"><label>Signatory Designation</label><input class="input" id="ntSignatory" value="${app.esc(d.signatory || 'Director / Principal')}" placeholder="Director / Principal" /></div>
            <div class="form-group full"><label>Notice Heading *</label><input class="input" id="ntHeading" value="${app.esc(d.heading)}" placeholder="Holiday / Exam Schedule / Fee Reminder" /></div>
          </div>
          <div class="form-group"><label>Notice Matter (Hindi / English) *</label><textarea id="ntBody" rows="4">${app.esc(d.body)}</textarea></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary" onclick="ContentOpsMod.publishNotice()"><span class="material-icons-round" style="font-size:17px;">send</span> Publish to Student &amp; Teacher Apps</button>
            <button class="btn btn-outline" onclick="ContentOpsMod.previewA4Notice()"><span class="material-icons-round" style="font-size:17px;">visibility</span> Preview A4 Notice</button>
            <button class="btn btn-outline" onclick="ContentOpsMod.printA4Notice()"><span class="material-icons-round" style="font-size:17px;">print</span> Print / Save A4 PDF</button>
          </div>
        </div>
        <div class="card">
          <div class="card-header"><div class="card-title">Published Notices History (Live on Student App Home)</div></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Date</th><th>Heading &amp; Matter</th><th>Target Batch</th><th>Posted By</th><th>Action</th></tr></thead>
            <tbody>${notices.map(n => `
              <tr>
                <td>${app.formatDMY(n.date)}<br/><span style="font-size:11px;color:var(--muted);">${app.esc(n.time || "")}</span></td>
                <td><b>${app.esc(n.title)}</b><div style="font-size:12px;color:var(--muted);max-width:360px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${app.esc(n.msg)}</div></td>
                <td><span class="badge b-blue">${app.esc(n.batch || "All Batches")}</span></td>
                <td>${app.esc(n.postedBy || "Admin")}</td>
                <td style="display:flex;gap:6px;">
                  <button class="btn btn-outline btn-sm" onclick="ContentOpsMod.previewA4Notice('${n.id}')">Preview</button>
                  <button class="btn btn-outline btn-sm" onclick="ContentOpsMod.printA4Notice('${n.id}')">Print A4</button>
                  <button class="btn btn-danger btn-sm" onclick="ContentOpsMod.deleteNode('notifications','${n.id}','${app.esc(n.title).replace(/'/g, "")}')">Delete</button>
                </td>
              </tr>
            `).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">Abhi koi notice publish nahi hua hai.</td></tr>`}</tbody>
          </table></div>
        </div>`;
    } else if (tab === "materials") {
      const fBatch = ContentOpsMod.matBatchFilter;
      const filtered = materials.filter(m => fBatch === "All" || m.batch === fBatch);
      bodyHtml = `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Study Notes, PDF & Video Lectures (Synced with Student App)</div>
            <button class="btn btn-primary btn-sm" onclick="ContentOpsMod.openMaterialModal()">+ Upload Notes / Video</button>
          </div>
          <div class="toolbar">
            <select style="max-width:240px;" onchange="ContentOpsMod.matBatchFilter=this.value;EduSaaS.renderAll();">
              <option value="All" ${fBatch === "All" ? "selected" : ""}>All Batches (${materials.length})</option>
              <option value="All Batches" ${fBatch === "All Batches" ? "selected" : ""}>Common (All Batches)</option>
              ${batches.map(b => `<option value="${app.esc(b.name)}" ${fBatch === b.name ? "selected" : ""}>${app.esc(b.name)}</option>`).join("")}
            </select>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Date</th><th>Title & Chapter</th><th>Subject</th><th>Batch</th><th>Type</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>${filtered.map(m => `
              <tr>
                <td>${app.formatDMY(m.date)}</td>
                <td><b>${app.esc(m.title)}</b><br/><span style="font-size:11px;color:var(--muted);">${app.esc(m.chapter || m.topic || "")}</span></td>
                <td>${app.esc(m.subject || "-")}</td>
                <td><span class="badge b-blue">${app.esc(m.batch || "All Batches")}</span></td>
                <td><span class="badge b-gray">${app.esc(m.type || "PDF")}</span></td>
                <td><span class="badge ${m.published !== false ? "b-green" : "b-yellow"}">${m.published !== false ? "Published" : "Draft"}</span></td>
                <td style="display:flex;gap:6px;flex-wrap:wrap;">
                  ${m.url ? `<a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="${app.esc(m.url)}">Open</a>` : ""}
                  <button class="btn btn-outline btn-sm" onclick="ContentOpsMod.toggleMaterialPublish('${m.id}', ${m.published !== false})">${m.published !== false ? "Hide" : "Publish"}</button>
                  <button class="btn btn-danger btn-sm" onclick="ContentOpsMod.deleteNode('materials','${m.id}','${app.esc(m.title).replace(/'/g, "")}')">Delete</button>
                </td>
              </tr>
            `).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);">No study notes or videos uploaded yet.</td></tr>`}</tbody>
          </table></div>
        </div>`;
    } else if (tab === "homework") {
      bodyHtml = `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Homework & Assignments Manager (Synced with Student App)</div>
            <button class="btn btn-primary btn-sm" onclick="ContentOpsMod.openHomeworkModal()">+ Assign Homework</button>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Due Date</th><th>Title & Instructions</th><th>Batch</th><th>Subject</th><th>Max Marks</th><th>Action</th></tr></thead>
            <tbody>${homeworks.map(h => `
              <tr>
                <td><b>${app.formatDMY(h.due)}</b><br/><span style="font-size:11px;color:var(--muted);">${app.esc(h.latePolicy || "Allowed")}</span></td>
                <td><b>${app.esc(h.title)}</b><div style="font-size:11.5px;color:var(--muted);max-width:300px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${app.esc(h.desc || h.chapter || "")}</div></td>
                <td><span class="badge b-blue">${app.esc(h.batch || "All Batches")}</span></td>
                <td>${app.esc(h.subject || "-")}</td>
                <td><b>${Number(h.maxMarks || 10)}</b></td>
                <td style="display:flex;gap:6px;">
                  ${h.fileUrl ? `<a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="${app.esc(h.fileUrl)}">File</a>` : ""}
                  <button class="btn btn-danger btn-sm" onclick="ContentOpsMod.deleteNode('homework','${h.id}','${app.esc(h.title).replace(/'/g, "")}')">Delete</button>
                </td>
              </tr>
            `).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">Abhi koi homework assign nahi kiya gaya hai.</td></tr>`}</tbody>
          </table></div>
        </div>`;
    } else if (tab === "syllabus") {
      const fB = ContentOpsMod.sylBatchFilter;
      const filteredSyl = syllabusRows.filter(r => fB === "ALL" || r.batch === fB);
      const doneCnt = filteredSyl.filter(r => r.status === "Completed").length;
      const sylPct = filteredSyl.length ? Math.round((doneCnt / filteredSyl.length) * 100) : 0;
      bodyHtml = `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Chapter-wise Syllabus Progress Tracker (Student App Synced)</div>
            <span class="badge ${sylPct >= 75 ? 'b-green' : 'b-blue'}">${doneCnt}/${filteredSyl.length} Completed (${sylPct}%)</span>
          </div>
          <div class="prog-track" style="margin-bottom:14px;"><div class="prog-bar" style="width:${sylPct}%"></div></div>
          <div class="toolbar">
            <select id="syBatch">
              ${batches.map(b => `<option value="${app.esc(b.name)}">${app.esc(b.name)}</option>`).join("") || '<option value="Morning Batch">Morning Batch</option>'}
            </select>
            <input class="input" id="sySub" placeholder="Subject (e.g. Physics / Maths)" />
            <input class="input" id="syChap" placeholder="Chapter Name *" />
            <input class="input" id="syTopic" placeholder="Key Topics (Optional)" />
            <button class="btn btn-primary" onclick="ContentOpsMod.addSyllabusChapter()">+ Add Chapter</button>
          </div>
          <div class="toolbar">
            <select style="max-width:220px;" onchange="ContentOpsMod.sylBatchFilter=this.value;EduSaaS.renderAll();">
              <option value="ALL" ${fB === "ALL" ? "selected" : ""}>Filter: All Batches (${syllabusRows.length})</option>
              ${batches.map(b => `<option value="${app.esc(b.name)}" ${fB === b.name ? "selected" : ""}>${app.esc(b.name)}</option>`).join("")}
            </select>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Batch</th><th>Subject</th><th>Chapter &amp; Topics</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>${filteredSyl.map(r => `
              <tr>
                <td><span class="badge b-blue">${app.esc(r.batch || 'General')}</span></td>
                <td><b>${app.esc(r.subject || '')}</b></td>
                <td><b>${app.esc(r.chapter || '')}</b>${r.topic ? `<div style="font-size:11px;color:var(--muted);">${app.esc(r.topic)}</div>` : ''}</td>
                <td>
                  <select class="input" style="padding:4px 8px;font-size:12px;width:auto;" onchange="ContentOpsMod.updateSyllabusStatus('${app.esc(r._ownerKey)}','${app.esc(r._lpId)}',this.value)">
                    ${["Planned", "In Progress", "Completed"].map(st => `<option value="${st}" ${(r.status || 'Planned') === st ? 'selected' : ''}>${st}</option>`).join("")}
                  </select>
                </td>
                <td><button class="btn btn-danger btn-sm" onclick="ContentOpsMod.deleteSyllabusItem('${app.esc(r._ownerKey)}','${app.esc(r._lpId)}')">Delete</button></td>
              </tr>
            `).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">Abhi koi syllabus chapter add nahi hua hai.</td></tr>`}</tbody>
          </table></div>
        </div>`;
    } else if (tab === "doubts") {
      bodyHtml = `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Student Doubts Supervision &amp; Direct Reply</div>
            <span class="badge ${pendingDoubts > 0 ? 'b-red' : 'b-green'}">${pendingDoubts} Pending • ${doubts.length - pendingDoubts} Solved</span>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Student &amp; Batch</th><th>Subject</th><th>Question / Doubt</th><th>Status &amp; Reply</th><th>Action</th></tr></thead>
            <tbody>${doubts.map(d => {
              const solved = d.status === "Solved";
              return `<tr>
                <td><b>${app.esc(d.studentName || 'Student')}</b><div style="font-size:11px;color:var(--muted);">${app.esc(d.batch || '')}</div></td>
                <td>${app.esc(d.subject || 'General')}</td>
                <td style="max-width:280px;white-space:normal;">${app.esc(d.question || d.text || '')}</td>
                <td style="max-width:240px;white-space:normal;">
                  <span class="badge ${solved ? 'b-green' : 'b-red'}">${app.esc(d.status || 'Pending')}</span>
                  ${d.reply || d.answer ? `<div style="font-size:11.5px;color:var(--muted);margin-top:3px;">${app.esc(d.reply || d.answer)}</div>` : ''}
                </td>
                <td style="white-space:nowrap;">
                  <button class="btn ${solved ? 'btn-outline' : 'btn-primary'} btn-sm" onclick="ContentOpsMod.openDoubtReplyModal('${d.id}')">${solved ? 'Edit Reply' : 'Reply Now'}</button>
                  <button class="btn btn-danger btn-sm" onclick="ContentOpsMod.deleteNode('doubts','${d.id}','Doubt')">Delete</button>
                </td>
              </tr>`;
            }).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">Abhi kisi student ne doubt nahi pucha hai.</td></tr>`}</tbody>
          </table></div>
        </div>`;
    }

    el.innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
        <button class="btn ${tab === "notices" ? "btn-primary" : "btn-outline"} btn-sm" onclick="ContentOpsMod.setSubTab('notices')">1. Notice Board (${notices.length})</button>
        <button class="btn ${tab === "materials" ? "btn-primary" : "btn-outline"} btn-sm" onclick="ContentOpsMod.setSubTab('materials')">2. Notes &amp; Videos (${materials.length})</button>
        <button class="btn ${tab === "homework" ? "btn-primary" : "btn-outline"} btn-sm" onclick="ContentOpsMod.setSubTab('homework')">3. Homework (${homeworks.length})</button>
        <button class="btn ${tab === "syllabus" ? "btn-primary" : "btn-outline"} btn-sm" onclick="ContentOpsMod.setSubTab('syllabus')">4. Syllabus (${syllabusRows.length})</button>
        <button class="btn ${tab === "doubts" ? "btn-primary" : "btn-outline"} btn-sm" onclick="ContentOpsMod.setSubTab('doubts')">5. Student Doubts ${pendingDoubts ? `(${pendingDoubts})` : ''}</button>
      </div>
      ${bodyHtml}
    `;
  }
});

/* =========================================================================
   REGISTER MODULE 16: STAFF RBAC, MULTI-BRANCH & ACTIVITY AUDIT LOGS
   ========================================================================= */
EduSaaS.registerModule({
  id: "adminops",
  title: "Staff, Branches & Logs",
  shortTitle: "Staff",
  icon: "admin_panel_settings",
  featureKey: null,
  order: 16,
  render(el, app) {
    const tab = ContentOpsMod.adminSubTab;
    const staffList = Object.values(app.data.staff || {}).reverse();
    const branches = Object.values(app.data.branches || {});
    const allLogs = Object.values(app.data.logs || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0));

    let bodyHtml = "";

    if (tab === "staff") {
      bodyHtml = `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Staff Accounts & Role-Based Access Control (RBAC)</div>
            <button class="btn btn-primary btn-sm" onclick="ContentOpsMod.openStaffModal()">+ Add Staff Account</button>
          </div>
          <div style="font-size:12px;color:var(--muted);margin-bottom:12px;">
            Yaha banaye gaye Staff apne <b>Tenant ID (${app.esc(app.session.tenantId)})</b> + <b>Mobile/Email</b> + <b>PIN</b> se Coaching Admin Portal me sirf apne role ke sections access kar sakte hain.
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Name</th><th>Role</th><th>Mobile / Email</th><th>PIN</th><th>Branch</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>${staffList.map(st => `
              <tr>
                <td><b>${app.esc(st.name)}</b></td>
                <td><span class="badge b-blue">${app.esc(st.role)}</span></td>
                <td>${app.esc(st.mobile)}<br/><span style="font-size:11px;color:var(--muted);">${app.esc(st.email || "")}</span></td>
                <td><code>${app.esc(st.pin || "—")}</code></td>
                <td>${app.esc(st.branch || "Main Branch")}</td>
                <td><span class="badge ${st.status === "Inactive" ? "b-red" : "b-green"}">${app.esc(st.status || "Active")}</span></td>
                <td style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="btn btn-outline btn-sm" onclick="ContentOpsMod.openStaffModal('${st.id}')">Edit</button>
                  <button class="btn btn-outline btn-sm" onclick="ContentOpsMod.toggleStaffStatus('${st.id}','${app.esc(st.status || "Active")}')">${st.status === "Inactive" ? "Enable" : "Disable"}</button>
                  <button class="btn btn-danger btn-sm" onclick="ContentOpsMod.deleteNode('staff','${st.id}','${app.esc(st.name).replace(/'/g, "")}')">Delete</button>
                </td>
              </tr>
            `).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);">Abhi koi staff account nahi hai. Accountant, Branch Manager ya Teacher login banane ke liye "+ Add Staff Account" dabayein.</td></tr>`}</tbody>
          </table></div>
        </div>`;
    } else if (tab === "branches") {
      if (!app.hasFeature("fee_defaulter_lock")) {
        bodyHtml = `
          <div class="locked-box">
            <div class="locked-ico"><span class="material-icons-round" style="font-size:30px;">domain</span></div>
            <h3 style="font-size:17px;font-weight:800;margin-bottom:6px;">Multi-Branch Manager — Pro Plan Feature</h3>
            <p style="font-size:13px;color:var(--muted);max-width:440px;margin:0 auto 14px;">Multiple coaching branches manage karne ke liye Pro Plan unlock karein. Main Branch default active rehta hai.</p>
            <button class="btn btn-primary" onclick="EduSaaS.requestUpgrade('Multi-Branch Manager')">Request Upgrade</button>
          </div>`;
      } else {
        bodyHtml = `
          <div class="card">
            <div class="card-header"><div class="card-title">Coaching Branches Manager (Auto-links to Batches & Students)</div></div>
            <div class="toolbar">
              <input class="input" id="brName" placeholder="Branch Name (e.g. City Center Branch)" />
              <input class="input" id="brCity" placeholder="Address / Area" />
              <input class="input" id="brMgr" placeholder="Branch Manager Name" />
              <input class="input" id="brMob" placeholder="Contact Mobile" />
              <button class="btn btn-primary" onclick="ContentOpsMod.addBranch()">+ Add Branch</button>
            </div>
            <div class="table-wrap"><table>
              <thead><tr><th>Branch Name</th><th>Address / City</th><th>Manager</th><th>Mobile</th><th>Action</th></tr></thead>
              <tbody>
                <tr><td><b>Main Branch</b> <span class="badge b-green">Default</span></td><td>${app.esc(app.tenantMeta.city || "-")}</td><td>${app.esc(app.tenantMeta.owner || "Owner")}</td><td>${app.esc(app.tenantMeta.mobile || "-")}</td><td><span class="badge b-gray">Primary</span></td></tr>
                ${branches.map(b => `
                  <tr>
                    <td><b>${app.esc(b.name)}</b></td>
                    <td>${app.esc(b.city || "-")}</td>
                    <td>${app.esc(b.manager || "-")}</td>
                    <td>${app.esc(b.mobile || "-")}</td>
                    <td><button class="btn btn-danger btn-sm" onclick="ContentOpsMod.deleteNode('branches','${b.id}','${app.esc(b.name).replace(/'/g, "")}')">Delete</button></td>
                  </tr>
                `).join("")}
              </tbody>
            </table></div>
          </div>`;
      }
    } else {
      const q = (ContentOpsMod.logSearch || "").toLowerCase();
      const filteredLogs = allLogs.filter(l =>
        !q ||
        (l.action || "").toLowerCase().includes(q) ||
        (l.details || "").toLowerCase().includes(q) ||
        (l.actor || "").toLowerCase().includes(q) ||
        (l.role || "").toLowerCase().includes(q)
      ).slice(0, 150);

      bodyHtml = `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Activity Audit Logs (${allLogs.length} Events)</div>
            <button class="btn btn-outline btn-sm" onclick="ContentOpsMod.exportLogsCSV()">Export Logs CSV</button>
          </div>
          <div class="toolbar">
            <input class="input" placeholder="Search by Action, Staff Name, Role or Details..." value="${app.esc(ContentOpsMod.logSearch)}" oninput="ContentOpsMod.logSearch=this.value;EduSaaS.renderAll();" />
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Timestamp</th><th>Actor</th><th>Role</th><th>Action</th><th>Details</th></tr></thead>
            <tbody>${filteredLogs.map(l => `
              <tr>
                <td style="font-size:12px;white-space:nowrap;">${app.esc(l.time || "")}</td>
                <td><b>${app.esc(l.actor || l.role || "Admin")}</b></td>
                <td><span class="badge b-gray">${app.esc(l.role || "Owner Admin")}</span></td>
                <td><span class="badge b-blue">${app.esc(l.action || "")}</span></td>
                <td style="font-size:12.5px;">${app.esc(l.details || "")}</td>
              </tr>
            `).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">No matching audit logs found.</td></tr>`}</tbody>
          </table></div>
        </div>`;
    }

    el.innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
        <button class="btn ${tab === "staff" ? "btn-primary" : "btn-outline"} btn-sm" onclick="ContentOpsMod.setAdminSubTab('staff')">1. Staff Accounts & RBAC (${staffList.length})</button>
        <button class="btn ${tab === "branches" ? "btn-primary" : "btn-outline"} btn-sm" onclick="ContentOpsMod.setAdminSubTab('branches')">2. Multi-Branch (${branches.length + 1})</button>
        <button class="btn ${tab === "logs" ? "btn-primary" : "btn-outline"} btn-sm" onclick="ContentOpsMod.setAdminSubTab('logs')">3. Audit Logs (${allLogs.length})</button>
      </div>
      ${bodyHtml}
    `;
  }
});
