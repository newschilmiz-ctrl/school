/* =========================================================================
   STUDENT MODULE 2: HOMEWORK, SUBJECTIVE WRITING, DOUBT BOX & LIVE CLASSES
   ========================================================================= */
window.StuWorkMod = {
  openSubmitHwModal(hwId) {
    const hw = (StudentApp.data.homework || {})[hwId];
    if (!hw) return;
    const prev = ((StudentApp.data.homeworkSubmissions || {})[hwId] || {})[StudentApp.me.id] || {};
    StudentApp.modal(`Submit Homework — ${hw.title}`, `
      <p style="font-size:12px;color:var(--muted);margin-bottom:10px;">
        Subject: <b>${StudentApp.esc(hw.subject)}</b> • Due Date: <b>${StudentApp.formatDMY(hw.due)}</b> • Max Marks: <b>${hw.maxMarks || 20}</b>
      </p>
      <div class="form-group"><label>Written Answer / Summary</label><textarea id="shwText" rows="3" placeholder="Apna uttar yahan likhein ya copy ki photo upload karein...">${StudentApp.esc(prev.textAnswer || '')}</textarea></div>
      <div class="form-group"><label>Upload Handwritten Answer Image / PDF (Cloudinary)</label><input type="file" id="shwFile" accept="image/*,.pdf" class="input" /></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="StudentApp.closeModal()">Cancel</button>
        <button class="btn btn-primary" id="shwBtn" onclick="StuWorkMod.submitHomework('${hwId}')">Submit Assignment</button>
      </div>
    `);
  },

  async submitHomework(hwId) {
    const txt = document.getElementById("shwText").value.trim();
    const f = document.getElementById("shwFile");
    if (!txt && (!f.files || !f.files[0])) return StudentApp.toast("Answer text likhein ya photo/PDF upload karein");

    const btn = document.getElementById("shwBtn");
    btn.disabled = true; btn.textContent = "Uploading...";
    try {
      let fileUrl = "";
      if (f.files && f.files[0]) fileUrl = await StudentApp.uploadFile(f.files[0], true);
      await StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/homeworkSubmissions/${hwId}/${StudentApp.me.id}`).set({
        studentId: StudentApp.me.id, studentName: StudentApp.me.name, admNo: StudentApp.me.admNo,
        textAnswer: txt, fileUrl, status: "Submitted", submittedAt: StudentApp.nowStamp()
      });
      StudentApp.closeModal();
      StudentApp.toast("Homework submitted to Teacher!");
    } catch (e) { StudentApp.toast("Error: " + e.message); }
    finally { btn.disabled = false; btn.textContent = "Submit Assignment"; }
  },

  async askDoubt() {
    const qText = document.getElementById("dbQText").value.trim();
    if (!qText) return StudentApp.toast("Apna doubt/prashn likhein");
    const btn = document.getElementById("dbAskBtn");
    btn.disabled = true; btn.textContent = "Sending...";
    try {
      let questionImg = "";
      const f = document.getElementById("dbQFile");
      if (f.files && f.files[0]) questionImg = await StudentApp.uploadFile(f.files[0], true);
      const id = "DBT_" + Date.now();
      await StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/doubts/${id}`).set({
        id, studentId: StudentApp.me.id, studentName: StudentApp.me.name, admNo: StudentApp.me.admNo,
        batch: StudentApp.me.batch, subject: document.getElementById("dbSub").value,
        chapter: document.getElementById("dbChap").value.trim(), questionText: qText,
        questionImg, status: "Open", createdAt: StudentApp.nowStamp()
      });
      document.getElementById("dbQText").value = "";
      document.getElementById("dbChap").value = "";
      document.getElementById("dbQFile").value = "";
      StudentApp.toast("Doubt sent to Subject Teacher!");
    } finally { btn.disabled = false; btn.textContent = "Ask Teacher"; }
  },

  reopenDoubt(id) {
    StudentApp.db.ref(`${StudentApp.TENANT_ROOT}/${StudentApp.session.tenantId}/doubts/${id}/status`).set("Reopened")
      .then(() => StudentApp.toast("Doubt reopened for Teacher follow-up"));
  },

  activeLiveId: "",

  openLivePlayer(id) {
    this.activeLiveId = String(id || "");
    StudentApp.renderAll();
    const wrap = document.getElementById("stuLiveTheater");
    if (wrap && typeof wrap.scrollIntoView === "function") {
      setTimeout(() => wrap.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    }
  },

  closeLivePlayer() {
    this.activeLiveId = "__CLOSED__";
    StudentApp.renderAll();
  },

  askLiveDoubt(subject, chapter) {
    StudentApp.switchTab("doubts");
    setTimeout(() => {
      const subEl = document.getElementById("dbSub");
      const chapEl = document.getElementById("dbChap");
      if (subEl && subject) {
        const opt = Array.from(subEl.options).find(o => o.value === subject || o.text === subject);
        if (opt) subEl.value = opt.value;
      }
      if (chapEl && chapter) chapEl.value = chapter;
    }, 80);
  }
};

/* Homework & Subjective Answer Writing */
StudentApp.registerModule({
  id: "homework", title: "Homework & Writing", titleHi: "होमवर्क और उत्तर लेखन", shortTitle: "Homework", icon: "assignment", order: 6,
  render(el, app) {
    const batch = app.me.batch || "";
    const hwList = Object.values(app.data.homework || {}).filter(h => h.batch === batch).reverse();
    const subs = app.data.homeworkSubmissions || {};

    el.innerHTML = `<div class="card">
      <div class="card-header"><div class="card-title">Homework & Subjective Answer Sheet Submission</div></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Subject & Title</th><th>Due Date</th><th>Worksheet</th><th>My Status & Marks</th><th>Action</th></tr></thead>
        <tbody>${hwList.map(h => {
          const mySub = (subs[h.id] || {})[app.me.id];
          const status = mySub ? mySub.status : "Pending";
          return `<tr>
            <td><b>${app.esc(h.subject)}</b>: ${app.esc(h.title)}</td>
            <td>${app.formatDMY(h.due)}</td>
            <td>${h.fileUrl ? `<a class="btn btn-outline btn-sm" href="${app.esc(h.fileUrl)}" target="_blank">View Paper</a>` : "—"}</td>
            <td>
              <span class="badge ${status === 'Checked' ? 'b-green' : status === 'Submitted' ? 'b-blue' : 'b-amber'}">${status}</span>
              ${mySub && mySub.marks !== undefined ? ` <b>(${mySub.marks}/${h.maxMarks || 20})</b>` : ""}
              ${mySub && mySub.feedback ? `<div style="font-size:11px;color:var(--muted);">Note: ${app.esc(mySub.feedback)}</div>` : ""}
            </td>
            <td><button class="btn btn-primary btn-sm" onclick="StuWorkMod.openSubmitHwModal('${h.id}')">${mySub ? 'Resubmit' : 'Upload Answer'}</button></td>
          </tr>`;
        }).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">No homework assigned yet.</td></tr>`}</tbody>
      </table></div></div>`;
  }
});

/* Doubt Solving System */
StudentApp.registerModule({
  id: "doubts", title: "Ask Doubt", titleHi: "डाउट पूछें", shortTitle: "Doubts", icon: "help_center", order: 7,
  render(el, app) {
    const myDoubts = Object.values(app.data.doubts || {}).filter(d => d.studentId === app.me.id).reverse();
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><div class="card-title">Ask a Doubt to Faculty (Text / Question Photo / PDF)</div></div>
        <div class="form-grid">
          <div class="form-group"><label>Subject</label><select id="dbSub">${app.getMySubjects().map(s => `<option>${app.esc(s)}</option>`).join("")}</select></div>
          <div class="form-group"><label>Chapter Name</label><input class="input" id="dbChap" placeholder="e.g., Trigonometry" /></div>
          <div class="form-group full"><label>Your Question / Doubt *</label><textarea id="dbQText" rows="2" placeholder="Apna prashn likhein..."></textarea></div>
          <div class="form-group full"><label>Upload Question Photo / PDF (Optional)</label><input type="file" id="dbQFile" accept="image/*,.pdf" class="input" /></div>
        </div>
        <button class="btn btn-primary" id="dbAskBtn" onclick="StuWorkMod.askDoubt()">Ask Teacher</button>
      </div>

      <div class="card">
        <div class="card-header"><div class="card-title">My Doubts & Teacher Solutions (${myDoubts.length})</div></div>
        ${myDoubts.map(d => `<div style="padding:11px 0;border-bottom:1px solid var(--border);">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span><span class="badge b-purple">${app.esc(d.subject)}</span> <b>${app.esc(d.chapter || '')}</b></span>
            <span class="badge ${d.status === 'Solved' ? 'b-green' : 'b-amber'}">${app.esc(d.status)}</span>
          </div>
          <div style="font-size:13px;margin:6px 0;"><b>Q:</b> ${app.esc(d.questionText)}</div>
          ${d.answerText ? `<div style="background:var(--primary-soft);padding:9px 11px;border-radius:9px;font-size:12.5px;margin-top:6px;">
            <b>Teacher Solution (${app.esc(d.solvedBy || 'Faculty')}):</b> ${app.esc(d.answerText)}
            ${d.answerFile ? `<div style="margin-top:5px;"><a href="${app.esc(d.answerFile)}" target="_blank" style="color:var(--primary);font-weight:700;">View Solution Image / PDF</a></div>` : ""}
          </div>` : ""}
          ${d.status === "Solved" ? `<button class="btn btn-outline btn-sm" style="margin-top:6px;" onclick="StuWorkMod.reopenDoubt('${d.id}')">Reopen Doubt</button>` : ""}
        </div>`).join("") || `<div style="font-size:13px;color:var(--muted);">No doubts asked yet.</div>`}
      </div>
    `;
  }
});

/* Live Online Classes — 100% Free YouTube In-App Live Classroom */
StudentApp.registerModule({
  id: "liveclasses", title: "Live Classes", titleHi: "लाइव क्लास", shortTitle: "Live", icon: "videocam", order: 8,
  render(el, app) {
    if (typeof app.isFeeLocked === "function" && app.isFeeLocked()) {
      el.innerHTML = `<div class="card" style="text-align:center;padding:30px;">
        <span class="material-icons-round" style="font-size:40px;color:var(--danger);">lock</span>
        <h3 style="margin:8px 0;">Live Classes Locked</h3>
        <p style="font-size:13px;color:var(--muted);margin-bottom:12px;">आपकी ₹${app.getMyDueFee()} कोर्स फीस बकाया है। ऑफिस में फीस जमा करते ही सभी लाइव क्लासेस अनलॉक हो जाएंगी।</p>
        <button class="btn btn-primary" onclick="StudentApp.switchTab('fees')">View Fee Ledger</button>
      </div>`;
      return;
    }

    const vid = window.YouNexVideo;
    const batch = app.me.batch || "";
    const statusOrder = { "Live Now": 0, "Scheduled": 1, "Ended": 2 };
    const classes = Object.values(app.data.liveClasses || {})
      .filter(c => c && (!c.batch || c.batch === "All Batches" || c.batch === batch))
      .sort((a, b) => {
        const sa = statusOrder[a.status || "Live Now"] ?? 1;
        const sb = statusOrder[b.status || "Live Now"] ?? 1;
        if (sa !== sb) return sa - sb;
        return Number(b.ts || 0) - Number(a.ts || 0);
      });

    const getYtId = (c) => vid ? vid.extractYouTubeId(c.youtubeId || c.youtubeUrl || c.meetUrl || "") : "";
    const isSafeUrl = (u) => vid ? vid.isSafeVideoUrl(u) : /^https?:\/\//i.test(String(u || ""));

    let activeCls = null;
    if (StuWorkMod.activeLiveId && StuWorkMod.activeLiveId !== "__CLOSED__") {
      activeCls = classes.find(c => c.id === StuWorkMod.activeLiveId && getYtId(c));
    } else if (StuWorkMod.activeLiveId !== "__CLOSED__") {
      activeCls = classes.find(c => (c.status || "Live Now") === "Live Now" && getYtId(c)) || null;
    }

    const activeYtId = activeCls ? getYtId(activeCls) : "";
    const wmText = `${app.me.name || "Student"}${app.me.admNo ? " • Roll " + app.me.admNo : ""}${app.tenantMeta.name ? " • " + app.tenantMeta.name : ""}`;

    const theaterHtml = activeCls && activeYtId ? `
      <div class="card" id="stuLiveTheater" style="border:1.5px solid ${(activeCls.status || 'Live Now') === 'Live Now' ? '#ef4444' : 'var(--border)'};padding:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="badge ${(activeCls.status || 'Live Now') === 'Live Now' ? 'b-red' : activeCls.status === 'Scheduled' ? 'b-amber' : 'b-blue'}">
              ${(activeCls.status || "Live Now") === "Live Now" ? "● LIVE NOW" : app.esc(activeCls.status || "Class")}
            </span>
            <span class="badge b-purple">${app.esc(activeCls.subject || "General")}</span>
            ${activeCls.chapter ? `<span style="font-size:12px;color:var(--muted);font-weight:600;">${app.esc(activeCls.chapter)}</span>` : ""}
          </div>
          <button class="btn btn-outline btn-sm" onclick="StuWorkMod.closeLivePlayer()">Close Player</button>
        </div>

        ${vid.buildPlayerHtml({
          videoId: activeYtId,
          title: activeCls.topic || "Live Class",
          isLive: (activeCls.status || "Live Now") === "Live Now",
          autoplay: StuWorkMod.activeLiveId === activeCls.id,
          watermarkText: wmText
        })}

        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;">
          <div>
            <div style="font-size:15.5px;font-weight:800;color:var(--text);">${app.esc(activeCls.topic || "Live Session")}</div>
            <div style="font-size:12px;color:var(--muted);margin-top:2px;">
              Faculty: <b>${app.esc(activeCls.teacher || "Faculty")}</b> • Batch: ${app.esc(activeCls.batch || "All Batches")}
              ${activeCls.scheduleText ? ` • ${app.esc(activeCls.scheduleText)}` : activeCls.startedAt ? ` • ${app.esc(activeCls.startedAt)}` : ""}
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${activeCls.notesUrl && isSafeUrl(activeCls.notesUrl) ? `<a class="btn btn-outline btn-sm" href="${app.esc(activeCls.notesUrl)}" target="_blank" rel="noopener noreferrer"><span class="material-icons-round" style="font-size:16px;">description</span> Class Notes</a>` : ""}
            <button class="btn btn-primary btn-sm" data-sub="${app.esc(activeCls.subject || "")}" data-chap="${app.esc(activeCls.chapter || "")}" onclick="StuWorkMod.askLiveDoubt(this.dataset.sub,this.dataset.chap)">
              <span class="material-icons-round" style="font-size:16px;">help_center</span> Ask Live Doubt
            </button>
          </div>
        </div>
      </div>
    ` : "";

    const liveCount = classes.filter(c => (c.status || "Live Now") === "Live Now").length;

    el.innerHTML = `
      ${theaterHtml}

      <div class="card">
        <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div>
            <div class="card-title">Live Online Classroom ${liveCount ? `<span class="badge b-red" style="margin-left:6px;">${liveCount} Live</span>` : ""}</div>
            <div style="font-size:12px;color:var(--muted);margin-top:2px;">YouTube Live classes seedha isi app me dekhein — koi external redirect nahi.</div>
          </div>
          <button class="btn btn-outline btn-sm" onclick="StuStudyMod.studyTab='videos';StudentApp.switchTab('study')">
            <span class="material-icons-round" style="font-size:16px;">play_circle</span> Recorded Lectures
          </button>
        </div>

        ${classes.length ? `
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px;">
            ${classes.map(c => {
              const ytId = getYtId(c);
              const thumb = ytId && vid ? vid.getThumbUrl(ytId) : "";
              const st = c.status || "Live Now";
              const isLive = st === "Live Now";
              const isPlaying = activeCls && activeCls.id === c.id;
              const safeMeet = !ytId && isSafeUrl(c.meetUrl) ? c.meetUrl : "";
              const safeNotes = isSafeUrl(c.notesUrl) ? c.notesUrl : "";
              return `<div style="border:1.5px solid ${isPlaying ? 'var(--primary)' : isLive ? '#fca5a5' : 'var(--border)'};border-radius:12px;overflow:hidden;background:var(--surface);display:flex;flex-direction:column;">
                <div style="position:relative;aspect-ratio:16/9;background:#0f172a;overflow:hidden;cursor:${ytId ? 'pointer' : 'default'};" ${ytId ? `onclick="StuWorkMod.openLivePlayer('${app.esc(c.id)}')"` : ""}>
                  ${thumb ? `<img src="${thumb}" alt="${app.esc(c.topic || 'Live Class')}" style="width:100%;height:100%;object-fit:cover;opacity:0.92;" loading="lazy" />` : `<div style="width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#e2e8f0;gap:6px;"><span class="material-icons-round" style="font-size:38px;color:#60a5fa;">videocam</span><span style="font-size:11.5px;font-weight:700;">${app.esc(c.platform === "meeting" ? "Live Meeting Link" : "Live Classroom")}</span></div>`}
                  <span style="position:absolute;top:8px;left:8px;padding:3px 8px;border-radius:6px;font-size:10.5px;font-weight:800;color:#fff;background:${isLive ? '#dc2626' : st === 'Scheduled' ? '#d97706' : '#475569'};">
                    ${isLive ? "● LIVE NOW" : app.esc(st)}
                  </span>
                  ${ytId ? `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(2,6,23,0.18);"><span class="material-icons-round" style="font-size:44px;color:rgba(255,255,255,0.92);text-shadow:0 4px 12px rgba(0,0,0,0.45);">play_circle_filled</span></div>` : ""}
                </div>
                <div style="padding:11px;display:flex;flex-direction:column;gap:6px;flex:1;">
                  <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                    <span class="badge b-purple">${app.esc(c.subject || "General")}</span>
                    ${c.chapter ? `<span style="font-size:11px;color:var(--muted);">${app.esc(c.chapter)}</span>` : ""}
                  </div>
                  <div style="font-weight:800;font-size:13.5px;line-height:1.35;">${app.esc(c.topic || "Live Class")}</div>
                  <div style="font-size:11.5px;color:var(--muted);">${app.esc(c.teacher || "Faculty")} • ${app.esc(c.scheduleText || c.startedAt || "")}</div>
                  <div style="margin-top:auto;padding-top:6px;display:flex;gap:6px;flex-wrap:wrap;">
                    ${ytId ? `<button class="btn ${isLive ? 'btn-danger' : 'btn-primary'} btn-sm" style="flex:1;" onclick="StuWorkMod.openLivePlayer('${app.esc(c.id)}')">${isPlaying ? "Playing Now" : isLive ? "▶ Watch Live in App" : st === "Ended" ? "▶ Watch Replay" : "▶ Open Class"}</button>` : safeMeet ? `<a class="btn btn-success btn-sm" style="flex:1;text-align:center;" href="${app.esc(safeMeet)}" target="_blank" rel="noopener noreferrer">Join Meeting</a>` : `<span style="font-size:11.5px;color:var(--muted);">Link coming soon</span>`}
                    ${safeNotes ? `<a class="btn btn-outline btn-sm" href="${app.esc(safeNotes)}" target="_blank" rel="noopener noreferrer" title="Class Notes">Notes</a>` : ""}
                  </div>
                </div>
              </div>`;
            }).join("")}
          </div>
        ` : `
          <div style="text-align:center;padding:28px 16px;color:var(--muted);">
            <span class="material-icons-round" style="font-size:36px;opacity:0.45;">live_tv</span>
            <div style="font-size:13.5px;font-weight:700;margin-top:6px;color:var(--text);">Abhi koi Live Class schedule nahi hai</div>
            <div style="font-size:12px;margin-top:4px;">Tab tak aap apne batch ke Chapter-Wise Recorded Lectures dekh sakte hain.</div>
            <button class="btn btn-primary btn-sm" style="margin-top:12px;" onclick="StuStudyMod.studyTab='videos';StudentApp.switchTab('study')">Open Recorded Lectures</button>
          </div>
        `}
      </div>
    `;
  }
});
