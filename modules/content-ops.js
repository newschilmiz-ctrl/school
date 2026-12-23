/* =========================================================================
   MODULE PACK 5: NOTICES, NOTES, HOMEWORK, STAFF RBAC, BRANCHES & AUDIT LOGS
   ========================================================================= */
window.ContentOpsMod = {
  subTab: "notices",
  adminSubTab: "staff",
  matBatchFilter: "All",
  logSearch: "",
  logCategory: "ALL",
  logDateFrom: "",
  logDateTo: "",
  waSentIds: {},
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
      if (window.YouNexOtp && typeof window.YouNexOtp.sendBatchNotifications === "function") {
        const instName = EduSaaS.session?.coachingName || EduSaaS.tenantMeta?.name || "Coaching Institute";
        const loginUrl = `${window.location.origin}/student-app/?tenant=${encodeURIComponent(EduSaaS.session?.tenantId || "")}`;
        const eligibleStus = Object.values(EduSaaS.data.students || {}).filter(s =>
          s.status === "Active" && (d.batch === "All Batches" || !d.batch || s.batch === d.batch)
        );
        const targetStus = eligibleStus.filter(s => String(s.email || "").trim());
        const noEmailCnt = eligibleStus.length - targetStus.length;
        if (targetStus.length) {
          EduSaaS.toast(`Notice live publish ho gaya! ${targetStus.length} students ko email bheja ja raha hai...`);
          window.YouNexOtp.sendBatchNotifications(targetStus.map(s => ({
            email: s.email,
            template: "general_notice",
            instituteName: instName,
            data: {
              studentName: s.name,
              title: d.heading,
              message: d.body,
              batch: d.batch,
              date: EduSaaS.formatDMY(d.date),
              signatory: d.signatory,
              loginUrl
            }
          }))).then(r => {
            const parts = [`Notice Emails Sent: ${r.sentCount}/${r.total}`];
            if (r.failedCount) parts.push(`Failed: ${r.failedCount}${r.error ? ` (${r.error})` : ""}`);
            if (noEmailCnt) parts.push(`${noEmailCnt} students ka Email ID missing`);
            EduSaaS.toast(parts.join(" · "));
          }).catch(err => {
            EduSaaS.toast(`Notice publish hua, par batch email fail: ${(err && err.message) || "Network error"}`);
          });
          return;
        } else if (noEmailCnt > 0) {
          EduSaaS.toast(`Notice live publish ho gaya! (${noEmailCnt} students ka Email ID save nahi hai)`);
          return;
        }
      }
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
      <div style="background:var(--surface-2);padding:12px;border-radius:10px;overflow-x:auto;">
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
      <div class="form-group"><label>OR Upload PDF / Image Notes directly (Images auto ≤30KB)</label><input type="file" id="mtFile" class="input" accept=".pdf,image/*" /></div>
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
        EduSaaS.toast(isImg ? "Compressing notes image (≤30KB) & uploading..." : "Uploading PDF to cloud...");
        url = await EduSaaS.uploadImage(f, isImg, { maxDim: 1000, targetKB: 30, label: "Compressing notes (≤30KB)..." });
      }
      const id = "MAT_" + Date.now();
      const chapter = document.getElementById("mtChap").value.trim() || "Unit 1";
      const ytId = window.YouNexVideo ? window.YouNexVideo.extractYouTubeId(url) : "";
      await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/materials/${id}`).set({
        id,
        title,
        className: document.getElementById("mtClass").value || "",
        subject,
        chapter,
        topic: chapter,
        type: ytId ? "Video" : type,
        batch: document.getElementById("mtBatch").value || "All Batches",
        url,
        youtubeId: ytId,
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

  /* ---------------- 2B. YOUTUBE LIVE & RECORDED LECTURES (ADMIN) ---------------- */
  publishAdminLiveClass() {
    if (!EduSaaS.canWrite()) return;
    const platform = document.getElementById("admLcPlatform")?.value || "youtube";
    const batch = document.getElementById("admLcBatch")?.value || "All Batches";
    const subject = (document.getElementById("admLcSub")?.value || "").trim() || "General";
    const chapter = (document.getElementById("admLcChap")?.value || "").trim();
    const topic = (document.getElementById("admLcTopic")?.value || "").trim();
    const status = document.getElementById("admLcStatus")?.value || "Live Now";
    const rawUrl = (document.getElementById("admLcUrl")?.value || "").trim();
    const notesUrl = (document.getElementById("admLcNotes")?.value || "").trim();
    if (!topic) return EduSaaS.toast("Live Class Topic likhein.");

    let youtubeId = "";
    let meetUrl = "";
    if (platform === "youtube") {
      youtubeId = window.YouNexVideo ? window.YouNexVideo.extractYouTubeId(rawUrl) : "";
      if (!youtubeId) return EduSaaS.toast("Valid YouTube Live URL ya Video ID paste karein.");
      meetUrl = window.YouNexVideo.getWatchUrl(youtubeId);
    } else {
      if (!rawUrl || !(window.YouNexVideo && window.YouNexVideo.isSafeVideoUrl(rawUrl))) {
        return EduSaaS.toast("Valid https:// Google Meet ya Zoom URL paste karein.");
      }
      meetUrl = rawUrl;
    }
    if (notesUrl && !window.YouNexVideo.isSafeVideoUrl(notesUrl)) {
      return EduSaaS.toast("Notes link valid https:// URL hona chahiye.");
    }

    const id = "LC_" + Date.now();
    const actor = EduSaaS.session.staffName || EduSaaS.tenantMeta?.owner || "Admin";
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/liveClasses/${id}`).set({
      id, batch, subject, chapter, topic, platform, youtubeId, meetUrl, notesUrl,
      teacher: actor, date: EduSaaS.today(), startedAt: EduSaaS.nowStamp(), status, ts: Date.now()
    }).then(() => {
      const nid = "NTF_" + Date.now();
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/notifications/${nid}`).set({
        id: nid, time: EduSaaS.nowStamp(), ts: Date.now(), date: EduSaaS.today(), batch,
        type: "Live Class",
        title: `${status === "Live Now" ? "🔴 LIVE NOW" : "📅 Live Class Scheduled"}: ${topic}`,
        msg: `${subject}${chapter ? " (" + chapter + ")" : ""} — Student App ke Live Classes tab me join karein.`,
        postedBy: actor
      });
      EduSaaS.log("LIVE_CLASS_PUBLISHED", `${topic} (${batch})`);
      EduSaaS.toast("Live Class publish ho gayi!");
    });
  },

  setAdminLiveStatus(id, nextStatus) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/liveClasses/${id}/status`).set(nextStatus)
      .then(() => EduSaaS.toast(`Live Class status: ${nextStatus}`));
  },

  convertAdminLiveToRecorded(liveId) {
    if (!EduSaaS.canWrite()) return;
    const lc = (EduSaaS.data.liveClasses || {})[liveId];
    if (!lc) return;
    const ytId = lc.youtubeId || (window.YouNexVideo ? window.YouNexVideo.extractYouTubeId(lc.meetUrl) : "");
    if (!ytId) return EduSaaS.toast("Sirf YouTube Live classes ko 1-click me Recorded Lecture banaya ja sakta hai.");
    const lecId = "LEC_" + Date.now();
    Promise.all([
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/liveClasses/${liveId}`).update({ status: "Ended", savedAsRecordedId: lecId }),
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/recordedLectures/${lecId}`).set({
        id: lecId,
        title: lc.topic || `${lc.subject} Recorded Class`,
        subject: lc.subject || "General",
        chapter: lc.chapter || "Live Class Recordings",
        batch: lc.batch || "All Batches",
        youtubeId: ytId,
        url: window.YouNexVideo.getWatchUrl(ytId),
        notesUrl: lc.notesUrl || "",
        duration: "Live Replay",
        fromLive: true,
        teacher: lc.teacher || EduSaaS.session.staffName || "Faculty",
        date: lc.date || EduSaaS.today(),
        published: true,
        ts: Date.now()
      })
    ]).then(() => {
      EduSaaS.log("LIVE_SAVED_RECORDED", `${lc.topic} -> ${lecId}`);
      EduSaaS.toast("Live Class Recorded Lectures me save ho gayi!");
    });
  },

  publishAdminRecordedLecture() {
    if (!EduSaaS.canWrite()) return;
    const batch = document.getElementById("admRlBatch")?.value || "All Batches";
    const subject = (document.getElementById("admRlSub")?.value || "").trim() || "General";
    const chapter = (document.getElementById("admRlChap")?.value || "").trim() || "Chapter 1";
    const title = (document.getElementById("admRlTitle")?.value || "").trim();
    const duration = (document.getElementById("admRlDur")?.value || "").trim();
    const rawUrl = (document.getElementById("admRlUrl")?.value || "").trim();
    const notesUrl = (document.getElementById("admRlNotes")?.value || "").trim();
    if (!title) return EduSaaS.toast("Lecture Title likhein.");
    const ytId = window.YouNexVideo ? window.YouNexVideo.extractYouTubeId(rawUrl) : "";
    if (!ytId) return EduSaaS.toast("Valid YouTube Unlisted URL ya Video ID paste karein.");
    if (notesUrl && !window.YouNexVideo.isSafeVideoUrl(notesUrl)) {
      return EduSaaS.toast("Notes link valid https:// URL hona chahiye.");
    }
    const id = "LEC_" + Date.now();
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/recordedLectures/${id}`).set({
      id, title, subject, chapter, batch, youtubeId: ytId,
      url: window.YouNexVideo.getWatchUrl(ytId),
      notesUrl, duration, fromLive: false,
      teacher: EduSaaS.session.staffName || EduSaaS.tenantMeta?.owner || "Admin",
      date: EduSaaS.today(), published: true, ts: Date.now()
    }).then(() => {
      EduSaaS.log("RECORDED_LECTURE_ADDED", `${title} (${subject} • ${chapter})`);
      EduSaaS.toast("YouTube Recorded Lecture publish ho gaya!");
    });
  },

  toggleAdminLecturePublish(id, current) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/recordedLectures/${id}/published`).set(!current)
      .then(() => EduSaaS.toast(!current ? "Lecture Published!" : "Lecture Hidden"));
  },

  previewYouTubeModal(title, ytId, isLive = false) {
    if (!window.YouNexVideo || !ytId) return;
    EduSaaS.modal(title || "YouTube Video Preview", `
      ${window.YouNexVideo.buildPlayerHtml({
        videoId: ytId, title, isLive, autoplay: false,
        watermarkText: EduSaaS.tenantMeta?.name || "You Nex"
      })}
      <div style="display:flex;justify-content:flex-end;margin-top:12px;">
        <button class="btn btn-outline btn-sm" onclick="EduSaaS.closeModal()">Close</button>
      </div>
    `, "760px");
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
      <div style="background:var(--surface-2);border:1px solid var(--border);border-radius:8px;padding:10px;font-size:13px;margin-bottom:12px;">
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
        <div class="form-group"><label>Mobile Number *</label><input class="input" id="sfMob" value="${EduSaaS.esc(st?.mobile || '')}" placeholder="9876543210" /></div>
        <div class="form-group"><label>Staff Email (Login ID) *</label><input type="email" class="input" id="sfEmail" value="${EduSaaS.esc(st?.email || '')}" placeholder="staff@coaching.com" /></div>
        <div class="form-group"><label>${st && st.passwordHash ? 'Reset Login Password (Blank = Keep Current)' : 'Set Login Password (Optional, min 6 chars)'}</label><input type="password" class="input" id="sfPwd" placeholder="${st && st.passwordHash ? 'Leave blank to keep existing' : 'Blank = Staff uses Email OTP'}" autocomplete="new-password" /></div>
        <div class="form-group"><label>Branch</label>
          <select id="sfBranch">
            <option value="Main Branch">Main Branch</option>
            ${branches.map(b => `<option value="${EduSaaS.esc(b.name)}" ${st?.branch === b.name ? "selected" : ""}>${EduSaaS.esc(b.name)}</option>`).join("")}
          </select>
        </div>
      </div>
      <div style="font-size:11.5px;color:var(--muted);background:var(--surface-2);border:1px solid var(--border);border-radius:8px;padding:9px;margin-bottom:12px;">
        <b>Role Permissions:</b> Branch Manager (All ops except Settings/Password) • Accountant (Fees, Expenses, Students, Enquiries) • Teacher (Batches, Attendance, Exams, MCQ, Notes & HW).
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="ContentOpsMod.saveStaff('${editId}')">${st ? "Update Staff" : "Create Staff Account"}</button>
      </div>
    `, "580px");
  },

  async saveStaff(editId = "") {
    if (!EduSaaS.canWrite()) return;
    const name = document.getElementById("sfName").value.trim();
    const mobile = document.getElementById("sfMob").value.trim();
    const email = (document.getElementById("sfEmail").value || "").trim().toLowerCase();
    const rawPwd = document.getElementById("sfPwd")?.value || "";
    const role = document.getElementById("sfRole").value;
    if (!name || !mobile || !email) return EduSaaS.toast("Name, Mobile aur Email zaroori hain.");
    if (window.YouNexAuth && !window.YouNexAuth.isValidEmail(email)) {
      return EduSaaS.toast("Staff login ke liye valid Email Address enter karein.");
    }
    if (rawPwd && rawPwd.length < 6) {
      return EduSaaS.toast("Staff Login Password kam se kam 6 characters ka hona chahiye.");
    }

    const id = editId || ("STF_" + Date.now());
    const existing = editId ? (EduSaaS.data.staff || {})[editId] : null;
    let passwordHash = existing ? (existing.passwordHash || "") : "";
    if (rawPwd && window.YouNexAuth) {
      passwordHash = await window.YouNexAuth.hashPassword(rawPwd);
    }

    const status = existing?.status || "Active";
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/staff/${id}`).set({
      ...(existing || {}),
      id,
      name,
      role,
      mobile,
      email,
      passwordHash,
      branch: document.getElementById("sfBranch").value || "Main Branch",
      status,
      createdAt: existing?.createdAt || EduSaaS.today()
    });

    if (window.YouNexAuth) {
      if (existing && existing.email && existing.email.toLowerCase() !== email) {
        await window.YouNexAuth.unregisterAccount({
          email: existing.email,
          tenantId: EduSaaS.session.tenantId,
          portal: "admin",
          accountId: id
        });
      }
      await window.YouNexAuth.registerAccount({
        email,
        tenantId: EduSaaS.session.tenantId,
        coachingName: EduSaaS.tenantMeta?.name || EduSaaS.session.tenantId,
        portal: "admin",
        role,
        accountId: id,
        name,
        status
      });
    }

    EduSaaS.log(editId ? "Update Staff" : "Create Staff", `${name} (${role})`);
    EduSaaS.closeModal();
    EduSaaS.toast(editId ? "Staff updated!" : "Staff account created! Ab wo apne Email + Password ya Email OTP se login kar sakte hain.");
  },

  toggleStaffStatus(id, current) {
    if (!EduSaaS.canWrite()) return;
    const next = current === "Active" ? "Inactive" : "Active";
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/staff/${id}/status`).set(next).then(() => {
      const st = (EduSaaS.data.staff || {})[id];
      if (st && st.email && window.YouNexAuth) {
        window.YouNexAuth.registerAccount({
          email: st.email,
          tenantId: EduSaaS.session.tenantId,
          coachingName: EduSaaS.tenantMeta?.name || EduSaaS.session.tenantId,
          portal: "admin",
          role: st.role || "Branch Manager",
          accountId: id,
          name: st.name || "Staff",
          status: next
        }).catch(() => {});
      }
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

  /* ---------------- 5B. WHATSAPP BATCH BROADCAST QUEUE ---------------- */
  openWhatsAppBroadcastModal() {
    const batches = Object.values(EduSaaS.data.batches || {});
    const inst = EduSaaS.tenantMeta?.name || "Institute";
    const defaultMsg = `*${inst} — Official Update*\nDear Student/Parent, please check the latest notice & exam schedule in your Student App.\nPortal: ${location.origin}/student-app/?t=${encodeURIComponent(EduSaaS.session.tenantId || "")}`;
    this.waSentIds = {};
    EduSaaS.modal("WhatsApp Batch Broadcast Queue", `
      <div class="form-grid">
        <div class="form-group">
          <label>Target Audience</label>
          <select class="input" id="waBcTarget" onchange="ContentOpsMod.renderWaQueue()">
            <option value="ALL">All Active Students</option>
            <option value="DEFAULTERS">Fee Due Students Only</option>
            ${batches.map(b => `<option value="${EduSaaS.esc(b.name)}">Batch: ${EduSaaS.esc(b.name)}</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Quick Message Template</label>
          <select class="input" id="waBcTpl" onchange="ContentOpsMod.applyWaTemplate(this.value)">
            <option value="notice">General Notice / Class Update</option>
            <option value="fee">Fee Due Installment Reminder</option>
            <option value="cbt">SSC CBT Online Exam Schedule</option>
            <option value="result">Published Exam Result Alert</option>
          </select>
        </div>
        <div class="form-group full">
          <label>Broadcast Message (Use {name}, {roll}, {due} placeholders)</label>
          <textarea class="input" id="waBcMsg" rows="3" oninput="ContentOpsMod.renderWaQueue()">${EduSaaS.esc(defaultMsg)}</textarea>
        </div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
        <div id="waBcSummary" style="font-size:12px;font-weight:700;color:var(--primary);">Loading recipients...</div>
        <button type="button" class="btn btn-outline btn-sm" onclick="navigator.clipboard&&navigator.clipboard.writeText(document.getElementById('waBcMsg').value).then(()=>EduSaaS.toast('Broadcast message copied!'))">Copy Text</button>
      </div>
      <div id="waBcQueueBox" style="max-height:280px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;"></div>
    `, "680px");
    setTimeout(() => this.renderWaQueue(), 30);
  },

  applyWaTemplate(type) {
    const inst = EduSaaS.tenantMeta?.name || "Institute";
    const tid = encodeURIComponent(EduSaaS.session.tenantId || "");
    const el = document.getElementById("waBcMsg");
    if (!el) return;
    if (type === "fee") {
      el.value = `Namaste, *${inst}* se reminder: Student *{name}* (Roll {roll}) ki ₹{due} course fee due hai. Kripya samay par jama karein.`;
    } else if (type === "cbt") {
      el.value = `*${inst} — SSC CBT Exam Alert*\nDear {name} (Roll {roll}), aapka upcoming SSC CBT Online Test schedule ho gaya hai. Login karein: ${location.origin}/student-app/?t=${tid}`;
    } else if (type === "result") {
      el.value = `*${inst} — Result Published*\nDear {name} (Roll {roll}), aapka exam result publish ho gaya hai. Score card & rank yaha dekhein: ${location.origin}/results?t=${tid}`;
    } else {
      el.value = `*${inst} — Official Notice*\nDear {name} (Roll {roll}), kripya Student App me naya notice aur class schedule check karein: ${location.origin}/student-app/?t=${tid}`;
    }
    this.renderWaQueue();
  },

  _getWaRecipients() {
    const target = document.getElementById("waBcTarget")?.value || "ALL";
    const stus = Object.values(EduSaaS.data.students || {}).filter(s => (s.status || "Active") === "Active");
    return stus.filter(s => {
      const phone = String(s.parentMobile || s.mobile || "").replace(/\D/g, "").slice(-10);
      if (phone.length < 10) return false;
      if (target === "DEFAULTERS") {
        const net = Math.max(0, Number(s.totalFee || 0) - Number(s.discount || 0));
        return Math.max(0, net - Number(s.paidFee || 0)) > 0;
      }
      if (target !== "ALL") return s.batch === target;
      return true;
    });
  },

  renderWaQueue() {
    const box = document.getElementById("waBcQueueBox");
    const sum = document.getElementById("waBcSummary");
    if (!box || !sum) return;
    const list = this._getWaRecipients();
    const sentCnt = list.filter(s => this.waSentIds[s.id]).length;
    sum.textContent = `Recipients Ready: ${list.length} · Sent: ${sentCnt}/${list.length}`;
    if (!list.length) {
      box.innerHTML = `<div style="padding:18px;text-align:center;font-size:12.5px;color:var(--muted);">No matching students with valid 10-digit mobile numbers.</div>`;
      return;
    }
    box.innerHTML = `<table style="width:100%;font-size:12.5px;">
      <thead><tr><th>Student</th><th>Batch</th><th>Phone</th><th>Action</th></tr></thead>
      <tbody>${list.map(s => {
        const phone = String(s.parentMobile || s.mobile || "").replace(/\D/g, "").slice(-10);
        const sent = Boolean(this.waSentIds[s.id]);
        return `<tr>
          <td><b>${EduSaaS.esc(s.name)}</b> <span style="color:var(--muted);">(Roll ${EduSaaS.esc(s.admNo)})</span></td>
          <td>${EduSaaS.esc(s.batch || "—")}</td>
          <td style="font-family:monospace;">${EduSaaS.esc(phone)}</td>
          <td><button type="button" class="btn ${sent ? 'btn-success' : 'btn-primary'} btn-sm" onclick="ContentOpsMod.sendWaBroadcastRow('${s.id}')">${sent ? 'Sent ✓' : 'Send WhatsApp'}</button></td>
        </tr>`;
      }).join("")}</tbody>
    </table>`;
  },

  sendWaBroadcastRow(stuId) {
    const s = (EduSaaS.data.students || {})[stuId];
    if (!s) return;
    const phone = String(s.parentMobile || s.mobile || "").replace(/\D/g, "").slice(-10);
    const net = Math.max(0, Number(s.totalFee || 0) - Number(s.discount || 0));
    const due = Math.max(0, net - Number(s.paidFee || 0));
    const raw = document.getElementById("waBcMsg")?.value || "";
    const text = raw
      .replace(/\{name\}/gi, s.name || "Student")
      .replace(/\{roll\}/gi, s.admNo || "")
      .replace(/\{due\}/gi, String(due));
    this.waSentIds[stuId] = true;
    this.renderWaQueue();
    EduSaaS.openExternalUrl(`https://wa.me/91${phone}?text=${encodeURIComponent(text)}`);
    EduSaaS.log("WHATSAPP_BROADCAST", `Sent to ${s.name} (Roll ${s.admNo})`);
  },

  /* ---------------- 5C. MULTI-BRANCH ANALYTICS & PROFITABILITY ---------------- */
  computeBranchAnalytics() {
    const branches = Object.values(EduSaaS.data.branches || {});
    const branchNames = ["Main Branch", ...branches.map(b => b.name).filter(n => n && n !== "Main Branch")];
    const batches = Object.values(EduSaaS.data.batches || {});
    const batchBranchMap = {};
    batches.forEach(b => { batchBranchMap[b.name] = b.branch || "Main Branch"; });

    const students = Object.values(EduSaaS.data.students || {});
    const teachers = Object.values(EduSaaS.data.teachers || {});
    const staff = Object.values(EduSaaS.data.staff || {});
    const expenses = Object.values(EduSaaS.data.expenses || {});
    const attendance = EduSaaS.data.attendance || {};

    // Ensure any custom branch name referenced on student/expense also appears
    students.forEach(s => {
      const bn = s.branch || batchBranchMap[s.batch] || "Main Branch";
      if (!branchNames.includes(bn)) branchNames.push(bn);
    });

    return branchNames.map(bName => {
      const meta = branches.find(b => b.name === bName);
      const bStus = students.filter(s => (s.branch || batchBranchMap[s.batch] || "Main Branch") === bName);
      const activeStus = bStus.filter(s => (s.status || "Active") === "Active");
      const grossFee = activeStus.reduce((acc, s) => acc + Math.max(0, Number(s.totalFee || 0) - Number(s.discount || 0)), 0);
      const collected = activeStus.reduce((acc, s) => acc + Number(s.paidFee || 0), 0);
      const due = Math.max(0, grossFee - collected);
      const colPct = grossFee > 0 ? Math.round((collected / grossFee) * 100) : 0;

      const bExp = expenses
        .filter(x => (x.branch || "Main Branch") === bName)
        .reduce((acc, x) => acc + Number(x.amount || 0), 0);
      const netSurplus = collected - bExp;

      const bTea = teachers.filter(t => (t.branch || "Main Branch") === bName && t.status !== "Inactive").length;
      const bStaff = staff.filter(st => (st.branch || "Main Branch") === bName && st.status !== "Inactive").length;

      // Branch attendance % across recorded dates
      let attTotal = 0, attPresent = 0;
      const bBatches = new Set(batches.filter(b => (b.branch || "Main Branch") === bName).map(b => b.name));
      Object.values(attendance).forEach(dateObj => {
        Object.entries(dateObj || {}).forEach(([batName, rec]) => {
          if (bBatches.has(batName) || (bName === "Main Branch" && !batchBranchMap[batName])) {
            Object.values(rec || {}).forEach(st => {
              attTotal++;
              if (st === "Present" || st === "Late") attPresent++;
            });
          }
        });
      });
      const attPct = attTotal > 0 ? Math.round((attPresent / attTotal) * 100) : 0;

      return {
        name: bName,
        city: meta ? (meta.city || "-") : (EduSaaS.tenantMeta?.city || "-"),
        manager: meta ? (meta.manager || "-") : (EduSaaS.tenantMeta?.owner || "Owner"),
        activeStudents: activeStus.length,
        totalStudents: bStus.length,
        teamCount: bTea + bStaff,
        grossFee,
        collected,
        due,
        colPct,
        expenses: bExp,
        netSurplus,
        attPct
      };
    });
  },

  exportBranchAnalyticsCSV() {
    const rows = this.computeBranchAnalytics();
    EduSaaS.downloadCSV(
      `multi-branch-analytics-${EduSaaS.today()}.csv`,
      ["Branch", "Manager", "Active Students", "Staff & Faculty", "Net Fee Expected", "Fee Collected", "Fee Due", "Collection %", "Expenses", "Net Surplus", "Attendance %"],
      rows.map(r => [r.name, r.manager, r.activeStudents, r.teamCount, r.grossFee, r.collected, r.due, r.colPct + "%", r.expenses, r.netSurplus, r.attPct + "%"])
    );
  },

  printExecutiveBranchReport() {
    const rows = this.computeBranchAnalytics();
    const m = EduSaaS.tenantMeta || {};
    const totCol = rows.reduce((a, r) => a + r.collected, 0);
    const totDue = rows.reduce((a, r) => a + r.due, 0);
    const totExp = rows.reduce((a, r) => a + r.expenses, 0);
    const totNet = totCol - totExp;
    const footer = typeof EduSaaS.getPrintBrandFooter === "function" ? EduSaaS.getPrintBrandFooter() : "";

    EduSaaS.printA4(`
      <div style="font-family:'Plus Jakarta Sans',sans-serif;padding:10px;">
        <div style="border-bottom:2px solid #1d4ed8;padding-bottom:10px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:flex-end;">
          <div>
            <h1 style="font-size:20px;margin:0;text-transform:uppercase;">${EduSaaS.esc(m.name || "Institute")}</h1>
            <div style="font-size:12px;color:#475569;">Executive Multi-Branch Financial &amp; Operations Report</div>
          </div>
          <div style="font-size:12px;text-align:right;">Generated: <b>${EduSaaS.formatDMY(EduSaaS.today())}</b><br/>Branches: <b>${rows.length}</b></div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:16px;font-size:12.5px;">
          <div style="border:1px solid #cbd5e1;padding:10px;border-radius:8px;"><div style="color:#64748b;">Total Collected</div><b style="font-size:16px;color:#15803d;">₹${totCol.toLocaleString("en-IN")}</b></div>
          <div style="border:1px solid #cbd5e1;padding:10px;border-radius:8px;"><div style="color:#64748b;">Total Fee Due</div><b style="font-size:16px;color:#b91c1c;">₹${totDue.toLocaleString("en-IN")}</b></div>
          <div style="border:1px solid #cbd5e1;padding:10px;border-radius:8px;"><div style="color:#64748b;">Total Expenses</div><b style="font-size:16px;">₹${totExp.toLocaleString("en-IN")}</b></div>
          <div style="border:1px solid #cbd5e1;padding:10px;border-radius:8px;"><div style="color:#64748b;">Net Surplus</div><b style="font-size:16px;color:#1d4ed8;">₹${totNet.toLocaleString("en-IN")}</b></div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="background:#f1f5f9;">
              <th style="border:1px solid #cbd5e1;padding:7px;text-align:left;">Branch</th>
              <th style="border:1px solid #cbd5e1;padding:7px;text-align:right;">Students</th>
              <th style="border:1px solid #cbd5e1;padding:7px;text-align:right;">Collected</th>
              <th style="border:1px solid #cbd5e1;padding:7px;text-align:right;">Due</th>
              <th style="border:1px solid #cbd5e1;padding:7px;text-align:right;">Expenses</th>
              <th style="border:1px solid #cbd5e1;padding:7px;text-align:right;">Net Surplus</th>
              <th style="border:1px solid #cbd5e1;padding:7px;text-align:right;">Att %</th>
            </tr>
          </thead>
          <tbody>${rows.map(r => `
            <tr>
              <td style="border:1px solid #cbd5e1;padding:7px;"><b>${EduSaaS.esc(r.name)}</b><br/><span style="color:#64748b;font-size:10.5px;">Mgr: ${EduSaaS.esc(r.manager)}</span></td>
              <td style="border:1px solid #cbd5e1;padding:7px;text-align:right;">${r.activeStudents}</td>
              <td style="border:1px solid #cbd5e1;padding:7px;text-align:right;color:#15803d;"><b>₹${r.collected.toLocaleString("en-IN")}</b> (${r.colPct}%)</td>
              <td style="border:1px solid #cbd5e1;padding:7px;text-align:right;color:#b91c1c;">₹${r.due.toLocaleString("en-IN")}</td>
              <td style="border:1px solid #cbd5e1;padding:7px;text-align:right;">₹${r.expenses.toLocaleString("en-IN")}</td>
              <td style="border:1px solid #cbd5e1;padding:7px;text-align:right;"><b>₹${r.netSurplus.toLocaleString("en-IN")}</b></td>
              <td style="border:1px solid #cbd5e1;padding:7px;text-align:right;">${r.attPct}%</td>
            </tr>
          `).join("")}</tbody>
        </table>
        ${footer}
      </div>
    `);
  },

  /* ---------------- 6. AUDIT REPORTS & FILTERED EXPORT ---------------- */
  _classifyLogCategory(action) {
    const a = String(action || "").toUpperCase();
    if (/FEE|RECEIPT|SALARY|PAYROLL|EXPENSE/.test(a)) return "FINANCE";
    if (/EXAM|CBT|OMR|TEST|RESULT|QUESTION/.test(a)) return "EXAMS";
    if (/STUDENT|ADMISSION|ATTENDANCE|BATCH|PROMOTE|LOCK/.test(a)) return "ACADEMICS";
    if (/STAFF|BRANCH|PIN|SETTING|DOMAIN|DELETE|ARCHIVE/.test(a)) return "ADMIN";
    return "OTHER";
  },

  getFilteredAuditLogs() {
    const allLogs = Object.values(EduSaaS.data.logs || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const q = (this.logSearch || "").trim().toLowerCase();
    const cat = this.logCategory || "ALL";
    const fromMs = this.logDateFrom ? new Date(this.logDateFrom + "T00:00:00").getTime() : 0;
    const toMs = this.logDateTo ? new Date(this.logDateTo + "T23:59:59").getTime() : 0;
    return allLogs.filter(l => {
      if (cat !== "ALL" && this._classifyLogCategory(l.action) !== cat) return false;
      if (fromMs && l.ts && l.ts < fromMs) return false;
      if (toMs && l.ts && l.ts > toMs) return false;
      if (q) {
        const hay = `${l.action || ""} ${l.details || ""} ${l.actor || ""} ${l.role || ""} ${l.time || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  },

  exportLogsCSV() {
    const logs = this.getFilteredAuditLogs();
    if (!logs.length) return EduSaaS.toast("Export karne ke liye koi matching log nahi hai.");
    EduSaaS.downloadCSV(
      `audit-report-${EduSaaS.today()}.csv`,
      ["Timestamp", "Category", "Actor", "Role", "Action", "Details"],
      logs.map(l => [l.time || "", this._classifyLogCategory(l.action), l.actor || "", l.role || "", l.action || "", l.details || ""])
    );
  },

  printAuditReportA4() {
    const logs = this.getFilteredAuditLogs().slice(0, 200);
    if (!logs.length) return EduSaaS.toast("Print karne ke liye koi matching log nahi hai.");
    const m = EduSaaS.tenantMeta || {};
    const footer = typeof EduSaaS.getPrintBrandFooter === "function" ? EduSaaS.getPrintBrandFooter() : "";
    EduSaaS.printA4(`
      <div style="font-family:'Plus Jakarta Sans',sans-serif;padding:8px;">
        <div style="border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:12px;display:flex;justify-content:space-between;">
          <div>
            <h1 style="font-size:18px;margin:0;">${EduSaaS.esc(m.name || "Institute")} — Audit Trail Report</h1>
            <div style="font-size:11.5px;color:#475569;">Category: ${EduSaaS.esc(this.logCategory)} · Records: ${logs.length}</div>
          </div>
          <div style="font-size:11.5px;">Printed: ${EduSaaS.formatDMY(EduSaaS.today())}</div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:11px;">
          <thead><tr style="background:#f1f5f9;">
            <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Time</th>
            <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Actor &amp; Role</th>
            <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Action</th>
            <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Details</th>
          </tr></thead>
          <tbody>${logs.map(l => `
            <tr>
              <td style="border:1px solid #cbd5e1;padding:5px;white-space:nowrap;">${EduSaaS.esc(l.time || "")}</td>
              <td style="border:1px solid #cbd5e1;padding:5px;"><b>${EduSaaS.esc(l.actor || "Admin")}</b> (${EduSaaS.esc(l.role || "Owner")})</td>
              <td style="border:1px solid #cbd5e1;padding:5px;"><b>${EduSaaS.esc(l.action || "")}</b></td>
              <td style="border:1px solid #cbd5e1;padding:5px;">${EduSaaS.esc(l.details || "")}</td>
            </tr>
          `).join("")}</tbody>
        </table>
        ${footer}
      </div>
    `);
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
            <button class="btn btn-primary" onclick="ContentOpsMod.publishNotice()"><span class="material-icons-round" style="font-size:17px;">send</span> Publish Notice</button>
            <button class="btn btn-outline" onclick="ContentOpsMod.openWhatsAppBroadcastModal()"><span class="material-icons-round" style="font-size:17px;">campaign</span> WhatsApp Broadcast</button>
            <button class="btn btn-outline" onclick="ContentOpsMod.previewA4Notice()"><span class="material-icons-round" style="font-size:17px;">visibility</span> Preview A4</button>
            <button class="btn btn-outline" onclick="ContentOpsMod.printA4Notice()"><span class="material-icons-round" style="font-size:17px;">print</span> Print A4 PDF</button>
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

    const liveClasses = Object.values(app.data.liveClasses || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const recordedLectures = Object.values(app.data.recordedLectures || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0));

    if (tab === "videohub") {
      bodyHtml = `
        <div class="grid-2">
          <div class="card">
            <div class="card-header">
              <div class="card-title">Start / Schedule YouTube Live Class (Free)</div>
              <span class="badge b-red">In-App Player</span>
            </div>
            <div class="form-grid">
              <div class="form-group"><label>Platform</label>
                <select id="admLcPlatform">
                  <option value="youtube">YouTube Live (Unlisted — In-App)</option>
                  <option value="meet">Google Meet / Zoom Link</option>
                </select>
              </div>
              <div class="form-group"><label>Target Batch</label>
                <select id="admLcBatch">
                  <option value="All Batches">All Batches</option>
                  ${batches.map(b => `<option value="${app.esc(b.name)}">${app.esc(b.name)}</option>`).join("")}
                </select>
              </div>
              <div class="form-group"><label>Subject *</label><input class="input" id="admLcSub" placeholder="Physics / Maths / GK" /></div>
              <div class="form-group"><label>Chapter</label><input class="input" id="admLcChap" placeholder="Chapter 2" /></div>
              <div class="form-group"><label>Live Topic *</label><input class="input" id="admLcTopic" placeholder="Live Revision Class" /></div>
              <div class="form-group"><label>Status</label>
                <select id="admLcStatus">
                  <option value="Live Now">🔴 Live Now</option>
                  <option value="Scheduled">📅 Scheduled</option>
                </select>
              </div>
              <div class="form-group full"><label>YouTube Live URL / Video ID *</label><input class="input" id="admLcUrl" placeholder="https://youtube.com/live/..." /></div>
              <div class="form-group full"><label>Class Notes PDF URL (Optional)</label><input class="input" id="admLcNotes" placeholder="https://..." /></div>
            </div>
            <button class="btn btn-primary" onclick="ContentOpsMod.publishAdminLiveClass()">Publish Live Class</button>
          </div>

          <div class="card">
            <div class="card-header">
              <div class="card-title">Add Chapter-Wise Recorded Lecture (YouTube)</div>
              <span class="badge b-blue">Student App Sync</span>
            </div>
            <div class="form-grid">
              <div class="form-group"><label>Target Batch</label>
                <select id="admRlBatch">
                  <option value="All Batches">All Batches</option>
                  ${batches.map(b => `<option value="${app.esc(b.name)}">${app.esc(b.name)}</option>`).join("")}
                </select>
              </div>
              <div class="form-group"><label>Subject *</label><input class="input" id="admRlSub" placeholder="Mathematics / Science" /></div>
              <div class="form-group"><label>Chapter Name *</label><input class="input" id="admRlChap" placeholder="Chapter 1: Matrices" /></div>
              <div class="form-group"><label>Duration</label><input class="input" id="admRlDur" placeholder="45 min" /></div>
              <div class="form-group full"><label>Lecture Title *</label><input class="input" id="admRlTitle" placeholder="Lecture 1 — Full Concept & Questions" /></div>
              <div class="form-group full"><label>YouTube Unlisted Video Link / ID *</label><input class="input" id="admRlUrl" placeholder="https://youtu.be/... ya https://youtube.com/watch?v=..." /></div>
              <div class="form-group full"><label>Notes PDF Link (Optional)</label><input class="input" id="admRlNotes" placeholder="https://..." /></div>
            </div>
            <button class="btn btn-primary" onclick="ContentOpsMod.publishAdminRecordedLecture()">Publish Recorded Lecture</button>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><div class="card-title">Live Classes (${liveClasses.length}) — 1-Click Save as Recorded</div></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Topic &amp; Subject</th><th>Batch</th><th>Faculty</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>${liveClasses.map(c => {
              const ytId = c.youtubeId || (window.YouNexVideo ? window.YouNexVideo.extractYouTubeId(c.meetUrl) : "");
              const stCls = c.status === "Live Now" ? "b-red" : c.status === "Scheduled" ? "b-yellow" : "b-gray";
              return `<tr>
                <td><b>${app.esc(c.topic)}</b><div style="font-size:11px;color:var(--muted);">${app.esc(c.subject || '')}${c.chapter ? ' • ' + app.esc(c.chapter) : ''}</div></td>
                <td><span class="badge b-blue">${app.esc(c.batch || 'All Batches')}</span></td>
                <td>${app.esc(c.teacher || 'Faculty')}</td>
                <td><span class="badge ${stCls}">${app.esc(c.status || 'Live Now')}</span></td>
                <td style="display:flex;gap:6px;flex-wrap:wrap;">
                  ${ytId ? `<button class="btn btn-outline btn-sm" onclick="ContentOpsMod.previewYouTubeModal('${app.esc(c.topic).replace(/'/g, "")}','${app.esc(ytId)}',${c.status === "Live Now"})">Preview</button>` : ""}
                  ${c.status === "Live Now" ? `<button class="btn btn-outline btn-sm" onclick="ContentOpsMod.setAdminLiveStatus('${c.id}','Ended')">End</button>` : `<button class="btn btn-success btn-sm" onclick="ContentOpsMod.setAdminLiveStatus('${c.id}','Live Now')">Go Live</button>`}
                  ${ytId && !c.savedAsRecordedId ? `<button class="btn btn-primary btn-sm" onclick="ContentOpsMod.convertAdminLiveToRecorded('${c.id}')">Save as Recorded</button>` : (c.savedAsRecordedId ? `<span class="badge b-green">✓ Recorded</span>` : "")}
                  <button class="btn btn-danger btn-sm" onclick="ContentOpsMod.deleteNode('liveClasses','${c.id}','${app.esc(c.topic).replace(/'/g, "")}')">Delete</button>
                </td>
              </tr>`;
            }).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">Abhi koi Live Class nahi hai.</td></tr>`}</tbody>
          </table></div>
        </div>

        <div class="card">
          <div class="card-header"><div class="card-title">Chapter-Wise Recorded Lectures (${recordedLectures.length})</div></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Lecture</th><th>Subject &amp; Chapter</th><th>Batch</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>${recordedLectures.map(l => {
              const thumb = window.YouNexVideo ? window.YouNexVideo.getThumbUrl(l.youtubeId) : "";
              return `<tr>
                <td>
                  <div style="display:flex;align-items:center;gap:10px;">
                    ${thumb ? `<img src="${app.esc(thumb)}" alt="" style="width:64px;height:38px;object-fit:cover;border-radius:6px;border:1px solid var(--border);flex-shrink:0;" />` : ""}
                    <div><b>${app.esc(l.title)}</b><div style="font-size:11px;color:var(--muted);">${l.duration ? app.esc(l.duration) + ' • ' : ''}${app.formatDMY(l.date)}${l.fromLive ? ' • Live Replay' : ''}</div></div>
                  </div>
                </td>
                <td><b>${app.esc(l.subject || 'General')}</b><div style="font-size:11px;color:var(--muted);">${app.esc(l.chapter || '')}</div></td>
                <td><span class="badge b-blue">${app.esc(l.batch || 'All Batches')}</span></td>
                <td><span class="badge ${l.published !== false ? 'b-green' : 'b-yellow'}">${l.published !== false ? 'Published' : 'Hidden'}</span></td>
                <td style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="btn btn-outline btn-sm" onclick="ContentOpsMod.previewYouTubeModal('${app.esc(l.title).replace(/'/g, "")}','${app.esc(l.youtubeId)}',false)">Play</button>
                  <button class="btn btn-outline btn-sm" onclick="ContentOpsMod.toggleAdminLecturePublish('${l.id}',${l.published !== false})">${l.published !== false ? 'Hide' : 'Publish'}</button>
                  <button class="btn btn-danger btn-sm" onclick="ContentOpsMod.deleteNode('recordedLectures','${l.id}','${app.esc(l.title).replace(/'/g, "")}')">Delete</button>
                </td>
              </tr>`;
            }).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">Abhi koi Recorded Lecture add nahi hua hai.</td></tr>`}</tbody>
          </table></div>
        </div>
      `;
    }

    el.innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
        <button class="btn ${tab === "notices" ? "btn-primary" : "btn-outline"} btn-sm" onclick="ContentOpsMod.setSubTab('notices')">1. Notice Board (${notices.length})</button>
        <button class="btn ${tab === "materials" ? "btn-primary" : "btn-outline"} btn-sm" onclick="ContentOpsMod.setSubTab('materials')">2. Notes &amp; PDFs (${materials.length})</button>
        <button class="btn ${tab === "videohub" ? "btn-primary" : "btn-outline"} btn-sm" onclick="ContentOpsMod.setSubTab('videohub')">3. Live &amp; Recorded YouTube (${liveClasses.length + recordedLectures.length})</button>
        <button class="btn ${tab === "homework" ? "btn-primary" : "btn-outline"} btn-sm" onclick="ContentOpsMod.setSubTab('homework')">4. Homework (${homeworks.length})</button>
        <button class="btn ${tab === "syllabus" ? "btn-primary" : "btn-outline"} btn-sm" onclick="ContentOpsMod.setSubTab('syllabus')">5. Syllabus (${syllabusRows.length})</button>
        <button class="btn ${tab === "doubts" ? "btn-primary" : "btn-outline"} btn-sm" onclick="ContentOpsMod.setSubTab('doubts')">6. Student Doubts ${pendingDoubts ? `(${pendingDoubts})` : ''}</button>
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
            Yaha banaye gaye Staff bina Tenant ID ke seedha apne registered <b>Email + Password</b> ya <b>Email OTP</b> se Coaching Admin Portal me apne role ke sections access kar sakte hain.
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Name</th><th>Role</th><th>Email / Mobile</th><th>Login Auth</th><th>Branch</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>${staffList.map(st => `
              <tr>
                <td><b>${app.esc(st.name)}</b></td>
                <td><span class="badge b-blue">${app.esc(st.role)}</span></td>
                <td><b>${app.esc(st.email || "No Email")}</b><br/><span style="font-size:11px;color:var(--muted);">${app.esc(st.mobile || "")}</span></td>
                <td><span class="badge ${st.passwordHash ? "b-green" : "b-yellow"}">${st.passwordHash ? "Password + OTP" : "Email OTP Only"}</span></td>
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
      const bStats = ContentOpsMod.computeBranchAnalytics();
      const totCol = bStats.reduce((a, r) => a + r.collected, 0);
      const totDue = bStats.reduce((a, r) => a + r.due, 0);
      const totExp = bStats.reduce((a, r) => a + r.expenses, 0);
      const totNet = totCol - totExp;
      const maxCol = Math.max(1, ...bStats.map(r => r.collected + r.due));
      const multiUnlocked = app.hasFeature("fee_defaulter_lock");

      bodyHtml = `
        <div class="kpi-grid">
          <div class="kpi-card"><div class="kpi-label">Active Branches</div><div class="kpi-val">${bStats.length}</div><div class="kpi-sub">Combined multi-campus view</div></div>
          <div class="kpi-card"><div class="kpi-label">Combined Collection</div><div class="kpi-val" style="color:var(--success);">₹${totCol.toLocaleString("en-IN")}</div><div class="kpi-sub">Due: ₹${totDue.toLocaleString("en-IN")}</div></div>
          <div class="kpi-card"><div class="kpi-label">Combined Expenses</div><div class="kpi-val">₹${totExp.toLocaleString("en-IN")}</div><div class="kpi-sub">Across all branches</div></div>
          <div class="kpi-card"><div class="kpi-label">Net Branch Surplus</div><div class="kpi-val" style="color:${totNet >= 0 ? 'var(--primary)' : 'var(--danger)'};">₹${totNet.toLocaleString("en-IN")}</div><div class="kpi-sub">Collection minus expenses</div></div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="card-title">Multi-Branch Analytics &amp; Profitability Comparison</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" onclick="ContentOpsMod.exportBranchAnalyticsCSV()">Export CSV</button>
              <button class="btn btn-primary btn-sm" onclick="ContentOpsMod.printExecutiveBranchReport()">Print A4 Executive Report</button>
            </div>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Branch &amp; Manager</th><th>Students</th><th>Team</th><th>Collected</th><th>Fee Due</th><th>Expenses</th><th>Net Surplus</th><th>Att %</th></tr></thead>
            <tbody>${bStats.map(r => `
              <tr>
                <td><b>${app.esc(r.name)}</b><div style="font-size:11px;color:var(--muted);">${app.esc(r.manager)} · ${app.esc(r.city)}</div></td>
                <td><b>${r.activeStudents}</b></td>
                <td>${r.teamCount}</td>
                <td>
                  <div style="font-weight:700;color:var(--success);">₹${r.collected.toLocaleString("en-IN")} <span style="font-size:11px;color:var(--muted);">(${r.colPct}%)</span></div>
                  <div class="prog-track" style="height:5px;width:96px;margin:3px 0 0;"><div class="prog-bar" style="width:${Math.round((r.collected / maxCol) * 100)}%;background:var(--success);"></div></div>
                </td>
                <td style="color:var(--danger);font-weight:700;">₹${r.due.toLocaleString("en-IN")}</td>
                <td>₹${r.expenses.toLocaleString("en-IN")}</td>
                <td style="font-weight:800;color:${r.netSurplus >= 0 ? 'var(--primary)' : 'var(--danger)'};">₹${r.netSurplus.toLocaleString("en-IN")}</td>
                <td><span class="badge ${r.attPct >= 75 ? 'b-green' : 'b-yellow'}">${r.attPct}%</span></td>
              </tr>
            `).join("")}</tbody>
          </table></div>
        </div>

        ${multiUnlocked ? `
          <div class="card">
            <div class="card-header"><div class="card-title">Manage Coaching Branches (Auto-links to Batches, Staff &amp; Students)</div></div>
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
          </div>` : `
          <div class="locked-box">
            <div class="locked-ico"><span class="material-icons-round" style="font-size:30px;">domain</span></div>
            <h3 style="font-size:17px;font-weight:800;margin-bottom:6px;">Add Extra Branches — Pro Plan Feature</h3>
            <p style="font-size:13px;color:var(--muted);max-width:440px;margin:0 auto 14px;">Main Branch analytics live hain. Multiple extra branches add karne ke liye Pro Plan unlock karein.</p>
            <button class="btn btn-primary" onclick="EduSaaS.requestUpgrade('Multi-Branch Manager')">Request Upgrade</button>
          </div>`}`;
    } else {
      const filteredLogs = ContentOpsMod.getFilteredAuditLogs();
      const finCnt = allLogs.filter(l => ContentOpsMod._classifyLogCategory(l.action) === "FINANCE").length;
      const exmCnt = allLogs.filter(l => ContentOpsMod._classifyLogCategory(l.action) === "EXAMS").length;
      const actorCnt = new Set(allLogs.map(l => l.actor || l.role || "Admin")).size;

      bodyHtml = `
        <div class="kpi-grid">
          <div class="kpi-card"><div class="kpi-label">Total Audit Events</div><div class="kpi-val">${allLogs.length}</div><div class="kpi-sub">Matching filter: ${filteredLogs.length}</div></div>
          <div class="kpi-card"><div class="kpi-label">Financial Actions</div><div class="kpi-val" style="color:var(--success);">${finCnt}</div><div class="kpi-sub">Fees, receipts, payroll &amp; expenses</div></div>
          <div class="kpi-card"><div class="kpi-label">Exam &amp; CBT Actions</div><div class="kpi-val" style="color:var(--primary);">${exmCnt}</div><div class="kpi-sub">CBT publish, OMR &amp; results</div></div>
          <div class="kpi-card"><div class="kpi-label">Active Staff Actors</div><div class="kpi-val">${actorCnt}</div><div class="kpi-sub">Distinct operators logged</div></div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="card-title">Security &amp; Operations Audit Reports</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" onclick="ContentOpsMod.exportLogsCSV()">Export Filtered CSV</button>
              <button class="btn btn-primary btn-sm" onclick="ContentOpsMod.printAuditReportA4()">Print A4 Audit Report</button>
            </div>
          </div>
          <div class="toolbar">
            <input class="input" placeholder="Search action, staff name, role or details..." value="${app.esc(ContentOpsMod.logSearch)}" oninput="ContentOpsMod.logSearch=this.value;EduSaaS.renderAll();" style="flex:1;min-width:180px;" />
            <select onchange="ContentOpsMod.logCategory=this.value;EduSaaS.renderAll();">
              <option value="ALL" ${ContentOpsMod.logCategory === 'ALL' ? 'selected' : ''}>All Categories</option>
              <option value="FINANCE" ${ContentOpsMod.logCategory === 'FINANCE' ? 'selected' : ''}>Fees, Payroll &amp; Expenses</option>
              <option value="ACADEMICS" ${ContentOpsMod.logCategory === 'ACADEMICS' ? 'selected' : ''}>Students &amp; Attendance</option>
              <option value="EXAMS" ${ContentOpsMod.logCategory === 'EXAMS' ? 'selected' : ''}>Exams, OMR &amp; CBT</option>
              <option value="ADMIN" ${ContentOpsMod.logCategory === 'ADMIN' ? 'selected' : ''}>Staff, Branches &amp; Admin</option>
            </select>
            <input type="date" class="input" title="From Date" value="${app.esc(ContentOpsMod.logDateFrom)}" onchange="ContentOpsMod.logDateFrom=this.value;EduSaaS.renderAll();" />
            <input type="date" class="input" title="To Date" value="${app.esc(ContentOpsMod.logDateTo)}" onchange="ContentOpsMod.logDateTo=this.value;EduSaaS.renderAll();" />
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Timestamp</th><th>Category</th><th>Actor</th><th>Role</th><th>Action</th><th>Details</th></tr></thead>
            <tbody>${filteredLogs.slice(0, 180).map(l => `
              <tr>
                <td style="font-size:12px;white-space:nowrap;">${app.esc(l.time || "")}</td>
                <td><span class="badge b-gray">${ContentOpsMod._classifyLogCategory(l.action)}</span></td>
                <td><b>${app.esc(l.actor || l.role || "Admin")}</b></td>
                <td><span class="badge b-gray">${app.esc(l.role || "Owner Admin")}</span></td>
                <td><span class="badge b-blue">${app.esc(l.action || "")}</span></td>
                <td style="font-size:12.5px;">${app.esc(l.details || "")}</td>
              </tr>
            `).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No matching audit logs found.</td></tr>`}</tbody>
          </table></div>
        </div>`;
    }

    el.innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
        <button class="btn ${tab === "staff" ? "btn-primary" : "btn-outline"} btn-sm" onclick="ContentOpsMod.setAdminSubTab('staff')">1. Staff Accounts &amp; RBAC (${staffList.length})</button>
        <button class="btn ${tab === "branches" ? "btn-primary" : "btn-outline"} btn-sm" onclick="ContentOpsMod.setAdminSubTab('branches')">2. Multi-Branch Analytics (${branches.length + 1})</button>
        <button class="btn ${tab === "logs" ? "btn-primary" : "btn-outline"} btn-sm" onclick="ContentOpsMod.setAdminSubTab('logs')">3. Audit Reports (${allLogs.length})</button>
      </div>
      ${bodyHtml}
    `;
  }
});
