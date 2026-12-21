/* =========================================================================
   MODULE PACK 4: ENQUIRY CRM, ONLINE MCQ/CBT, EXPENSES & PAYROLL, SETTINGS
   ========================================================================= */
window.BizExamMod = {
  enqStatusFilter: "All",
  enqSearch: "",
  enqCounselorFilter: "ALL",
  expSubTab: "expenses", // expenses | payroll | pnl
  expCatFilter: "All",
  payrollMonth: new Date().toISOString().slice(0, 7),
  pnlPeriod: "ALL", // ALL or YYYY-MM
  _restorePayload: null,

  /* ---------------- 1. ADMISSION ENQUIRY CRM & FOLLOW-UP TRACKER ---------------- */
  addEnquiry() {
    if (!EduSaaS.canWrite()) return;
    const name = document.getElementById("eqName").value.trim();
    const mob = document.getElementById("eqMob").value.trim();
    if (!name || !mob) return EduSaaS.toast("Student Name aur Mobile dalein.");
    const id = "ENQ_" + Date.now();
    const course = document.getElementById("eqCourse").value.trim();
    const note = (document.getElementById("eqNote")?.value || "").trim();
    const followUpDate = document.getElementById("eqFollowDate")?.value || "";
    const assignedTo = (document.getElementById("eqCounselor")?.value || EduSaaS.session?.staffName || EduSaaS.session?.role || "Owner Admin").trim();
    const followUpHistory = note ? [{ date: EduSaaS.today(), time: EduSaaS.nowStamp(), by: assignedTo, note, nextDate: followUpDate }] : [];
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/enquiries/${id}`).set({
      id, name, mobile: mob, course, note, followUpDate, assignedTo, followUpHistory,
      source: "Office", status: "Hot Lead", date: EduSaaS.today(), ts: Date.now()
    }).then(() => {
      EduSaaS.log("Add Enquiry", `${name} (${course || "General"}) -> ${assignedTo}`);
      EduSaaS.toast("Enquiry lead saved!");
    });
  },

  _shiftDaysIso(days) {
    const d = new Date();
    d.setDate(d.getDate() + Number(days || 0));
    const pad = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  },

  openEnquiryFollowUpModal(enqId) {
    if (!EduSaaS.canWrite()) return;
    const e = (EduSaaS.data.enquiries || {})[enqId];
    if (!e) return;
    const staffNames = [
      "Owner Admin",
      ...Object.values(EduSaaS.data.staff || {}).map(s => s.name).filter(Boolean),
      ...Object.values(EduSaaS.data.teachers || {}).map(t => t.name).filter(Boolean)
    ];
    const uniqueStaff = Array.from(new Set(staffNames));
    const hist = Array.isArray(e.followUpHistory) ? e.followUpHistory : Object.values(e.followUpHistory || {});
    const tomorrow = this._shiftDaysIso(1);
    const plus3 = this._shiftDaysIso(3);

    EduSaaS.modal(`Follow-up Call Log — ${e.name}`, `
      <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px;">
        Mobile: <b style="color:var(--text);">${EduSaaS.esc(e.mobile)}</b> · Course: <b style="color:var(--text);">${EduSaaS.esc(e.course || "General")}</b> · Current: <b style="color:var(--text);">${EduSaaS.esc(e.status || "Hot Lead")}</b>
      </div>
      <div class="form-grid">
        <div class="form-group">
          <label>Lead Status</label>
          <select id="fuStatus">
            ${["Hot Lead", "Demo Done", "Converted", "Closed"].map(opt => `<option value="${opt}" ${(e.status || "Hot Lead") === opt ? "selected" : ""}>${opt}</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Assigned Counselor</label>
          <select id="fuCounselor">
            ${uniqueStaff.map(nm => `<option value="${EduSaaS.esc(nm)}" ${(e.assignedTo || "Owner Admin") === nm ? "selected" : ""}>${EduSaaS.esc(nm)}</option>`).join("")}
          </select>
        </div>
        <div class="form-group full">
          <label>Next Follow-up Date (Leave blank if Converted/Closed)</label>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <input type="date" class="input" style="flex:1;min-width:160px;" id="fuNextDate" value="${EduSaaS.esc(e.followUpDate || tomorrow)}" />
            <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('fuNextDate').value='${tomorrow}'">Tomorrow</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('fuNextDate').value='${plus3}'">+3 Days</button>
          </div>
        </div>
        <div class="form-group full">
          <label>Call Outcome / Follow-up Note *</label>
          <textarea id="fuNote" rows="2" placeholder="Student/parent se kya baat hui? Demo date ya fee discussion note karein..."></textarea>
        </div>
      </div>
      ${hist.length ? `
        <div style="margin-top:10px;border-top:1px solid var(--border);padding-top:10px;">
          <div style="font-size:12px;font-weight:700;margin-bottom:6px;">Previous Call History (${hist.length})</div>
          <div style="max-height:150px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;">
            ${hist.slice().reverse().map(h => `
              <div style="padding:7px 9px;border:1px solid var(--border);border-radius:7px;font-size:11.5px;background:var(--surface-2);">
                <div style="display:flex;justify-content:space-between;color:var(--muted);margin-bottom:2px;">
                  <span><b>${EduSaaS.esc(h.by || "Staff")}</b> · ${EduSaaS.esc(h.time || EduSaaS.formatDMY(h.date || ""))}</span>
                  ${h.nextDate ? `<span>Next: ${EduSaaS.formatDMY(h.nextDate)}</span>` : ""}
                </div>
                <div style="color:var(--text);">${EduSaaS.esc(h.note || "")}</div>
              </div>
            `).join("")}
          </div>
        </div>
      ` : ""}
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button type="button" class="btn btn-primary" onclick="BizExamMod.saveEnquiryFollowUp('${e.id}')">Save Call Log</button>
      </div>
    `, "560px");
  },

  async saveEnquiryFollowUp(enqId) {
    if (!EduSaaS.canWrite()) return;
    const e = (EduSaaS.data.enquiries || {})[enqId];
    if (!e) return;
    const status = document.getElementById("fuStatus")?.value || e.status || "Hot Lead";
    const assignedTo = document.getElementById("fuCounselor")?.value || e.assignedTo || "Owner Admin";
    const nextDateRaw = document.getElementById("fuNextDate")?.value || "";
    const followUpDate = (status === "Converted" || status === "Closed") ? "" : nextDateRaw;
    const note = (document.getElementById("fuNote")?.value || "").trim();
    const prevHist = Array.isArray(e.followUpHistory) ? e.followUpHistory : Object.values(e.followUpHistory || {});
    const newEntry = {
      date: EduSaaS.today(),
      time: EduSaaS.nowStamp(),
      by: EduSaaS.session?.staffName || assignedTo,
      note: note || `Status updated to ${status}`,
      nextDate: followUpDate
    };
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/enquiries/${enqId}`).update({
      status,
      assignedTo,
      followUpDate,
      note: note || e.note || "",
      lastFollowUpAt: EduSaaS.nowStamp(),
      followUpHistory: [...prevHist, newEntry]
    });
    EduSaaS.log("ENQUIRY_FOLLOWUP", `${e.name} (${status}) -> ${followUpDate || "Done"}`);
    EduSaaS.closeModal();
    EduSaaS.toast("Follow-up call log saved!");
  },

  openShareAdmissionModal() {
    const tid = EduSaaS.session.tenantId;
    const url = `${location.origin}/admission?t=${encodeURIComponent(tid)}`;
    EduSaaS.modal("Shareable Online Admission & Enquiry Form", `
      <p style="font-size:13px;color:var(--muted);margin-bottom:12px;">
        Is link ya QR code ko WhatsApp Status, Instagram Bio ya coaching pamphlet par lagayein. Student jab form bharega to lead seedha aapke <b>Admission Enquiries CRM</b> me aa jayegi!
      </p>
      <div class="form-group">
        <label>Your Institute's Public Form Link</label>
        <div style="display:flex;gap:8px;">
          <input class="input" id="pubAdmLink" value="${EduSaaS.esc(url)}" readonly />
          <button class="btn btn-primary btn-sm" onclick="navigator.clipboard.writeText(document.getElementById('pubAdmLink').value).then(()=>EduSaaS.toast('Link copied!'))">Copy Link</button>
        </div>
      </div>
      <div style="display:flex;flex-direction:column;align-items:center;padding:14px;background:var(--surface-2);border:1px solid var(--border);border-radius:12px;margin:12px 0;">
        <div id="admFormQrBox" style="padding:8px;background:#fff;border-radius:8px;"></div>
        <div style="font-size:11.5px;color:var(--muted);margin-top:8px;">Scan to open Online Admission Form for <b>${EduSaaS.esc(EduSaaS.tenantMeta.name)}</b></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <a class="btn btn-outline btn-sm" target="_blank" rel="noopener" href="${EduSaaS.esc(url)}">Open Form Preview</a>
        <button class="btn btn-primary btn-sm" onclick="EduSaaS.closeModal()">Done</button>
      </div>
    `, "500px");
    setTimeout(() => {
      const box = document.getElementById("admFormQrBox");
      if (box && typeof QRCode !== "undefined") new QRCode(box, { text: url, width: 150, height: 150 });
    }, 60);
  },

  updateEnquiryStatus(id, status) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/enquiries/${id}/status`).set(status).then(() => {
      EduSaaS.log("Enquiry Status", `${id} -> ${status}`);
      EduSaaS.toast(`Status updated: ${status}`);
    });
  },

  convertEnquiryToStudent(id) {
    if (!EduSaaS.canWrite()) return;
    const e = (EduSaaS.data.enquiries || {})[id];
    if (!e) return;
    EduSaaS.switchTab("students");
    setTimeout(() => {
      if (window.StudentsMod && typeof StudentsMod.openAddModal === "function") {
        StudentsMod.openAddModal("", { enqId: e.id, name: e.name, mobile: e.mobile, course: e.course, couponCode: e.couponCode || "" });
      }
    }, 90);
  },

  exportEnquiriesCSV() {
    const list = Object.values(EduSaaS.data.enquiries || {}).reverse();
    if (!list.length) return EduSaaS.toast("Export karne ke liye koi enquiry nahi hai.");
    EduSaaS.downloadCSV(
      `enquiries-${EduSaaS.today()}.csv`,
      ["Date", "Name", "Mobile", "Interested Course", "Status", "Note"],
      list.map(e => [e.date || "", e.name || "", e.mobile || "", e.course || "", e.status || "Hot Lead", e.note || ""])
    );
  },

  confirmDeleteNode(node, id, label) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.modal("Confirm Delete", `
      <p style="font-size:13px;color:var(--muted);margin-bottom:14px;">Kya aap <b>${EduSaaS.esc(label)}</b> ko permanently delete karna chahte hain?</p>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-danger" onclick="BizExamMod.executeDelete('${node}','${id}','${EduSaaS.esc(label).replace(/'/g, "")}')">Delete</button>
      </div>
    `, "400px");
  },

  executeDelete(node, id, label) {
    if (!EduSaaS.canWrite()) return;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/${node}/${id}`).remove().then(() => {
      EduSaaS.log(`Delete ${node}`, label);
      EduSaaS.closeModal();
      EduSaaS.toast(`${label} deleted!`);
    });
  },

  /* ---------------- 2. SSC-STYLE ONLINE CBT EXAM ENGINE ---------------- */
  cbtModalTab: "manual", // manual | json | list
  cbtSubTab: "exams",    // exams | monitor
  cbtMonitorTestId: "",
  cbtSearch: "",
  cbtFilter: "all",      // all | live | draft | ended
  cbtLastSection: "General Awareness",
  cbtEditingQIdx: null,
  _parsedJsonPreview: null,

  _toLocalInputValue(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
    if (isNaN(d.getTime())) return "";
    const pad = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  },

  _formatSchedLabel(isoLocal) {
    if (!isoLocal) return "Anytime";
    const d = new Date(isoLocal);
    if (isNaN(d.getTime())) return String(isoLocal).replace("T", " ");
    return d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true });
  },

  _getExamScheduleBadge(t) {
    if (t.published === false || t.status === "Draft") {
      return { text: "Draft", cls: "b-yellow" };
    }
    if (t.status === "Ended") return { text: "Ended", cls: "b-red" };
    if (t.status === "Paused") return { text: "Paused", cls: "b-yellow" };
    const now = Date.now();
    const st = t.startAt ? new Date(t.startAt).getTime() : NaN;
    const en = t.endAt ? new Date(t.endAt).getTime() : NaN;
    if (!isNaN(st) && now < st) return { text: "Upcoming", cls: "b-blue" };
    if (!isNaN(en) && now >= en) return { text: "Schedule Ended", cls: "b-red" };
    return { text: "Live Now", cls: "b-green" };
  },

  _syncModalEndTime() {
    const startVal = document.getElementById("mqStartAt")?.value;
    const durMin = Math.max(5, Number(document.getElementById("mqTime")?.value || 60));
    const endEl = document.getElementById("mqEndAt");
    if (!startVal || !endEl) return;
    const st = new Date(startVal);
    if (isNaN(st.getTime())) return;
    const autoEnd = new Date(st.getTime() + durMin * 60000);
    endEl.value = this._toLocalInputValue(autoEnd);
  },

  openCreateMcqModal(editId = "") {
    if (!EduSaaS.canWrite()) return;
    const batches = Object.values(EduSaaS.data.batches || {});
    const existing = editId ? (EduSaaS.data.mcqTests || {})[editId] : null;
    const defaultStart = existing ? (existing.startAt || "") : this._toLocalInputValue(new Date(Date.now() + 15 * 60000));
    const defaultDur = existing ? Number(existing.durationMin || 60) : 60;
    const defaultEnd = existing
      ? (existing.endAt || "")
      : this._toLocalInputValue(new Date(Date.now() + (15 + defaultDur) * 60000));

    EduSaaS.modal(existing ? `Edit CBT Exam — ${existing.title}` : "Create SSC Style CBT Exam", `
      <div class="form-grid">
        <div class="form-group full">
          <label>Exam Title *</label>
          <input class="input" id="mqTitle" value="${EduSaaS.esc(existing?.title || "")}" placeholder="e.g., SSC GD Full Mock Test #1" />
        </div>
        <div class="form-group">
          <label>Target Batch</label>
          <select id="mqBatch">
            <option value="All Batches" ${(existing?.batch || "All Batches") === "All Batches" ? "selected" : ""}>All Batches</option>
            ${batches.map(b => `<option value="${EduSaaS.esc(b.name)}" ${existing?.batch === b.name ? "selected" : ""}>${EduSaaS.esc(b.name)}</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Exam Duration (Minutes) *</label>
          <input type="number" class="input" id="mqTime" value="${defaultDur}" min="5" oninput="BizExamMod._syncModalEndTime()" />
        </div>
        <div class="form-group">
          <label>Schedule Start Date &amp; Time</label>
          <input type="datetime-local" class="input" id="mqStartAt" value="${EduSaaS.esc(defaultStart)}" onchange="BizExamMod._syncModalEndTime()" />
        </div>
        <div class="form-group">
          <label>Schedule End Date &amp; Time (Auto-Submit)</label>
          <input type="datetime-local" class="input" id="mqEndAt" value="${EduSaaS.esc(defaultEnd)}" />
        </div>
        <div class="form-group">
          <label>Default Marks / Question</label>
          <input type="number" step="0.5" class="input" id="mqMarks" value="${existing?.defaultMarks ?? 2}" min="0.5" />
        </div>
        <div class="form-group">
          <label>Negative Marking (Wrong Answer)</label>
          <input type="number" step="0.05" class="input" id="mqNeg" value="${existing?.negativeMark ?? 0.5}" min="0" />
        </div>
        <div class="form-group full">
          <label>Exam Security</label>
          <select id="mqAnti">
            <option value="basic" ${(existing?.antiCheat || "basic") === "basic" ? "selected" : ""}>Standard SSC CBT (Countdown + Auto-Submit on Schedule End + Tab Log)</option>
            <option value="strict" ${existing?.antiCheat === "strict" ? "selected" : ""}>Strict SSC CBT (Fullscreen + Auto-Submit on 3 Tab Switches)</option>
          </select>
        </div>
      </div>
      <div style="font-size:12px;color:var(--muted);background:var(--surface-2);border:1px solid var(--border);border-radius:8px;padding:9px 11px;margin-top:4px;line-height:1.5;">
        <b>SSC Exam Rule:</b> Student ko upcoming exam me countdown timer dikhega, start time par main CBT panel khulega, aur schedule end time par exam auto-submit hoga. <b>Result turant nahi dikhega</b> — jab aap <b>Publish Result</b> click karenge tabhi student apna score dekh sakega.
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="BizExamMod.saveMcqTest('${editId}')">${existing ? "Save Changes" : "Create & Add Questions →"}</button>
      </div>
    `, "560px");
  },

  saveMcqTest(editId = "") {
    if (!EduSaaS.canWrite()) return;
    const title = document.getElementById("mqTitle").value.trim();
    if (!title) return EduSaaS.toast("Exam title likhein.");
    const startAt = document.getElementById("mqStartAt")?.value || "";
    const endAt = document.getElementById("mqEndAt")?.value || "";
    if (startAt && endAt && new Date(endAt).getTime() <= new Date(startAt).getTime()) {
      return EduSaaS.toast("Schedule End Time, Start Time ke baad ka hona chahiye.");
    }

    const durationMin = Math.max(5, Number(document.getElementById("mqTime").value || 60));
    const defaultMarks = Math.max(0.5, Number(document.getElementById("mqMarks")?.value || 2));
    const negativeMark = Math.max(0, Number(document.getElementById("mqNeg").value || 0));
    const antiCheat = document.getElementById("mqAnti")?.value || "basic";
    const batch = document.getElementById("mqBatch").value || "All Batches";

    if (editId) {
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/mcqTests/${editId}`).update({
        title, batch, durationMin, defaultMarks, negativeMark, antiCheat, startAt, endAt
      }).then(() => {
        EduSaaS.log("Update CBT Exam", title);
        EduSaaS.closeModal();
        EduSaaS.toast("CBT Exam schedule & settings updated!");
      });
      return;
    }

    const id = "MCQ_" + Date.now();
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/mcqTests/${id}`).set({
      id,
      title,
      batch,
      examPattern: "ssc",
      durationMin,
      defaultMarks,
      negativeMark,
      antiCheat,
      maxTabSwitches: 3,
      startAt,
      endAt,
      showSolutions: true,
      published: false,
      resultPublished: false,
      status: "Draft",
      date: EduSaaS.today(),
      questions: []
    }).then(() => {
      EduSaaS.log("Create CBT Exam", title);
      EduSaaS.closeModal();
      EduSaaS.toast("CBT Exam created! Ab questions (Manual ya JSON) add karein.");
      setTimeout(() => this.openAddQuestionModal(id, "manual"), 140);
    });
  },

  toggleMcqPublish(testId, current) {
    if (!EduSaaS.canWrite()) return;
    const test = (EduSaaS.data.mcqTests || {})[testId];
    const qCnt = test ? (Array.isArray(test.questions) ? test.questions.length : Object.keys(test.questions || {}).length) : 0;
    if (!current && qCnt === 0) {
      return EduSaaS.toast("Publish karne se pehle kam se kam 1 question add karein!");
    }
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/mcqTests/${testId}`).update({
      published: !current,
      status: !current ? "Live" : "Draft"
    }).then(() => {
      EduSaaS.toast(!current ? "CBT Exam Published! Students ko Upcoming/Live list me dikh raha hai." : "CBT Exam moved to Draft");
    });
  },

  toggleMcqResultPublish(testId, currentlyPublished, reopenModal = false) {
    if (!EduSaaS.canWrite()) return;
    const nextState = !currentlyPublished;
    return EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/mcqTests/${testId}`).update({
      resultPublished: nextState,
      resultPublishedAt: nextState ? EduSaaS.nowStamp() : ""
    }).then(() => {
      if (EduSaaS.data.mcqTests && EduSaaS.data.mcqTests[testId]) {
        EduSaaS.data.mcqTests[testId].resultPublished = nextState;
      }
      EduSaaS.log(nextState ? "Publish CBT Result" : "Hide CBT Result", testId);
      if (nextState && window.YouNexOtp && typeof window.YouNexOtp.sendBatchNotifications === "function") {
        const t = (EduSaaS.data.mcqTests || {})[testId] || {};
        const subsMap = (EduSaaS.data.mcqSubmissions || {})[testId] || {};
        const allStus = EduSaaS.data.students || {};
        const instName = EduSaaS.session?.coachingName || EduSaaS.tenantMeta?.name || "Coaching Institute";
        const loginUrl = `${window.location.origin}/student-app/?tenant=${encodeURIComponent(EduSaaS.session?.tenantId || "")}`;
        const subRows = Object.entries(subsMap)
          .map(([sid, sub]) => ({ sid, stu: allStus[sid], score: Number(sub?.score ?? 0), max: Number(sub?.maxMarks || t.totalMarks || 0) }))
          .sort((a, b) => b.score - a.score);
        let rank = 0, lastScore = null;
        const emailItems = [];
        subRows.forEach((r, idx) => {
          if (r.score !== lastScore) { rank = idx + 1; lastScore = r.score; }
          if (r.stu && r.stu.email) {
            emailItems.push({
              email: r.stu.email,
              template: "exam_result_published",
              instituteName: instName,
              data: {
                studentName: r.stu.name,
                rollNo: r.stu.admNo || "",
                examName: t.title || "Online CBT Exam",
                subject: t.subject || "",
                batch: t.batch || r.stu.batch || "",
                score: r.max > 0 ? `${r.score} / ${r.max}` : String(r.score),
                rank: `#${rank}`,
                loginUrl
              }
            });
          }
        });
        if (emailItems.length) {
          const noEmailCnt = subRows.length - emailItems.length;
          EduSaaS.toast(`Result Published! ${emailItems.length} students ko scorecard email bheja ja raha hai...`);
          window.YouNexOtp.sendBatchNotifications(emailItems).then(r => {
            const parts = [`CBT Result Emails Sent: ${r.sentCount}/${r.total}`];
            if (r.failedCount) parts.push(`Failed: ${r.failedCount}${r.error ? ` (${r.error})` : ""}`);
            if (noEmailCnt) parts.push(`${noEmailCnt} ka Email missing`);
            EduSaaS.toast(parts.join(" · "));
          }).catch(err => {
            EduSaaS.toast(`Result published, par email fail: ${(err && err.message) || "Network error"}`);
          });
        } else {
          EduSaaS.toast("Result Published! Ab students apna Score, Rank aur Answer Key dekh sakte hain.");
        }
      } else {
        EduSaaS.toast(nextState ? "Result Published! Ab students apna Score, Rank aur Answer Key dekh sakte hain." : "Result hidden from students.");
      }
      if (reopenModal) this.openCbtResultsModal(testId);
    });
  },

  confirmControlCbtExam(testId, status) {
    if (!EduSaaS.canWrite()) return;
    const t = (EduSaaS.data.mcqTests || {})[testId];
    if (!t) return;
    if (status === "Live") return this.controlCbtExam(testId, "Live");
    const msg = status === "Ended"
      ? `Kya aap <b>${EduSaaS.esc(t.title)}</b> ko abhi END karna chahte hain? Sabhi live students ka exam turant auto-submit ho jayega.`
      : `Kya aap <b>${EduSaaS.esc(t.title)}</b> ko PAUSE karna chahte hain? Live students ka timer pause ho jayega.`;
    EduSaaS.modal(status === "Ended" ? "Confirm End Live CBT" : "Confirm Pause Live CBT", `
      <p style="font-size:13px;line-height:1.6;">${msg}</p>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn ${status === "Ended" ? "btn-danger" : "btn-warning"}" onclick="EduSaaS.closeModal();BizExamMod.controlCbtExam('${testId}','${status}')">Yes, ${status === "Ended" ? "End Now" : "Pause Exam"}</button>
      </div>
    `, "440px");
  },

  controlCbtExam(testId, status) {
    if (!EduSaaS.canWrite()) return;
    const t = (EduSaaS.data.mcqTests || {})[testId];
    if (!t) return;
    const updates = { status };
    if (status === "Paused") {
      updates.pausedAt = Date.now();
    } else if (status === "Live" && t.pausedAt) {
      updates.pausedTotalMs = Number(t.pausedTotalMs || 0) + Math.max(0, Date.now() - Number(t.pausedAt));
      updates.pausedAt = null;
    } else if (status === "Ended") {
      updates.endedAt = Date.now();
    }
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/mcqTests/${testId}`).update(updates).then(() => {
      EduSaaS.log("CBT Live Control", `${t.title} -> ${status}`);
      EduSaaS.toast(`Live Exam Status: ${status} (Synced to Students!)`);
    });
  },

  extendCbtExamTime(testId, extraMin) {
    if (!EduSaaS.canWrite()) return;
    const t = (EduSaaS.data.mcqTests || {})[testId];
    if (!t) return;
    const nextDur = Number(t.durationMin || 60) + extraMin;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/mcqTests/${testId}`).update({
      durationMin: nextDur,
      lastExtendedAt: Date.now()
    }).then(() => {
      EduSaaS.log("Extend CBT Time", `${t.title} +${extraMin}m`);
      EduSaaS.toast(`+${extraMin} minutes added live! New duration: ${nextDur} min`);
    });
  },

  async printCbtQuestionPaper(testId, outputMode = "pdf") {
    const t = (EduSaaS.data.mcqTests || {})[testId];
    if (!t) return;
    const m = EduSaaS.tenantMeta || {};
    const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
    if (!qs.length) return EduSaaS.toast("Download karne ke liye pehle questions add karein.");

    const fmt = (txt) => window.YouNexPaperEngine ? window.YouNexPaperEngine.formatMathHtml(txt) : EduSaaS.esc(txt);
    const perPage = 12;
    const totalPages = Math.max(1, Math.ceil(qs.length / perPage));
    const sheets = [];

    for (let p = 0; p < totalPages; p++) {
      const slice = qs.slice(p * perPage, (p + 1) * perPage);
      const isLast = p === totalPages - 1;
      sheets.push(`
        <div class="yn-pdf-sheet" style="width:200mm;min-height:286mm;margin:0 auto;padding:10mm;box-sizing:border-box;border:1.8px solid #0f172a;background:#fff;color:#0f172a;font-family:'DM Sans','Noto Sans Devanagari',Arial,sans-serif;page-break-after:${isLast ? 'auto' : 'always'};break-after:${isLast ? 'auto' : 'page'};display:flex;flex-direction:column;">
          ${p === 0 ? `
            <div style="text-align:center;border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:12px;">
              <h1 style="margin:0;font-size:20px;text-transform:uppercase;">${EduSaaS.esc(m.name || "Institute")}</h1>
              <div style="font-size:13.5px;font-weight:800;margin-top:3px;">${EduSaaS.esc(t.title)}</div>
              <div style="font-size:11.5px;color:#334155;margin-top:2px;">Batch: ${EduSaaS.esc(t.batch || "All Batches")} | Duration: ${t.durationMin || 60} Min | Marking: +${t.defaultMarks ?? 2} / -${t.negativeMark || 0} | Total Qs: ${qs.length}</div>
            </div>
          ` : `
            <div style="display:flex;justify-content:space-between;border-bottom:1.2px solid #0f172a;padding-bottom:4px;margin-bottom:10px;font-size:11px;font-weight:700;">
              <span>${EduSaaS.esc(m.name || "Institute")} · ${EduSaaS.esc(t.title)}</span>
              <span>Page ${p + 1}/${totalPages}</span>
            </div>
          `}
          <div style="flex:1;">
            ${slice.map((q, idx) => {
              const qNum = p * perPage + idx + 1;
              return `
                <div style="margin-bottom:10px;font-size:12px;line-height:1.4;break-inside:avoid;">
                  <div><b>Q${qNum}.</b> ${fmt(q.q)} <span style="float:right;font-size:10.5px;color:#475569;font-weight:700;">[${EduSaaS.esc(q.section || "General")} · ${q.marks || t.defaultMarks || 2}M]</span></div>
                  ${q.type === "mcq" || !q.type ? `
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:3px 10px;margin-top:4px;padding-left:18px;font-size:11.5px;">
                      <div><b>(A)</b> ${fmt(q.A || "")}</div>
                      <div><b>(B)</b> ${fmt(q.B || "")}</div>
                      ${q.C ? `<div><b>(C)</b> ${fmt(q.C)}</div>` : ""}
                      ${q.D ? `<div><b>(D)</b> ${fmt(q.D)}</div>` : ""}
                    </div>
                  ` : `<div style="margin-top:6px;border-bottom:1px dashed #94a3b8;height:26px;"></div>`}
                </div>
              `;
            }).join("")}
          </div>
          <div style="margin-top:auto;padding-top:6px;border-top:1px solid #cbd5e1;display:flex;justify-content:space-between;font-size:10px;color:#475569;font-weight:600;">
            <span>${EduSaaS.esc(m.name || "Institute")} · Official Question Paper</span>
            <span>Page ${p + 1} of ${totalPages}</span>
          </div>
        </div>
      `);
    }

    const styleHtml = `<style>@page { size: A4 portrait; margin: 5mm; } .yn-frac{display:inline-flex;flex-direction:column;align-items:center;vertical-align:middle;line-height:1.05;margin:0 2px;font-size:.88em;} .yn-fnum{border-bottom:1px solid currentColor;padding:0 3px 1px;} .yn-fden{padding:1px 3px 0;} .yn-sqrt{display:inline-flex;align-items:baseline;} .yn-rad{border-top:1px solid currentColor;padding:0 2px;margin-left:1px;}</style>`;
    const bodyHtml = sheets.join("");
    const fileTitle = `${t.title || "CBT_Test"}_QuestionPaper_HD`;

    if (outputMode !== "print" && window.YouNexPdfEngine && window.YouNexPdfEngine.isHtmlPdfReady()) {
      await window.YouNexPdfEngine.downloadHtmlSheetsAsPdf({
        styleHtml,
        bodyHtml,
        filename: `${fileTitle}.pdf`,
        orientation: "portrait",
        sheetSelector: ".yn-pdf-sheet",
        marginMm: 4,
        loaderLabel: "Generating 300-DPI Question Paper PDF..."
      });
      return;
    }

    await EduSaaS.printA4(styleHtml + bodyHtml, fileTitle);
  },

  handleCbtRowAction(testId, action, selectEl) {
    if (selectEl) selectEl.value = "";
    const t = (EduSaaS.data.mcqTests || {})[testId];
    if (!t || !action) return;
    if (action === "json") this.openAddQuestionModal(testId, "json");
    else if (action === "edit") this.openCreateMcqModal(testId);
    else if (action === "result") this.toggleMcqResultPublish(testId, t.resultPublished === true);
    else if (action === "rank") this.openCbtResultsModal(testId);
    else if (action === "monitor") {
      this.cbtMonitorTestId = testId;
      this.cbtSubTab = "monitor";
      EduSaaS.renderAll();
    } else if (action === "paper") this.printCbtQuestionPaper(testId);
    else if (action === "delete") this.confirmDeleteNode("mcqTests", testId, t.title || "CBT Exam");
  },

  openCbtResultsModal(testId) {
    const test = (EduSaaS.data.mcqTests || {})[testId];
    if (!test) return;
    const attMap = (EduSaaS.data.examAttempts || {})[testId] || {};
    const students = EduSaaS.data.students || {};
    const rows = Object.entries(attMap).map(([sid, a]) => ({
      sid,
      name: students[sid]?.name || a.studentName || sid,
      rollNo: students[sid]?.admNo || "—",
      batch: students[sid]?.batch || "—",
      score: Number(a.score || 0),
      totalMarks: Number(a.totalMarks || 0),
      correct: Number(a.correct || 0),
      wrong: Number(a.wrong || 0),
      skipped: Number(a.skipped || 0),
      reason: a.submitReason || "Submitted",
      submittedAt: a.submittedAt || "—"
    })).sort((a, b) => b.score - a.score);

    const isResPub = test.resultPublished === true;
    EduSaaS.modal(`CBT Results & Merit List — ${test.title}`, `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
        <div style="font-size:12.5px;color:var(--muted);">
          Total Submissions: <b>${rows.length}</b> · Result Status: <b style="color:${isResPub ? 'var(--success)' : '#b45309'};">${isResPub ? 'Published to Students' : 'Hidden (Not Published)'}</b>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn ${isResPub ? 'btn-outline' : 'btn-success'} btn-sm" onclick="BizExamMod.toggleMcqResultPublish('${testId}', ${isResPub}, true)">
            ${isResPub ? "Hide Result" : "Publish Result to Students"}
          </button>
          ${rows.length ? `<button class="btn btn-outline btn-sm" onclick="BizExamMod.exportCbtResultsCSV('${testId}')">Export CSV</button>` : ""}
        </div>
      </div>
      <div class="table-wrap" style="max-height:380px;overflow-y:auto;"><table>
        <thead><tr><th>Rank</th><th>Student</th><th>Score</th><th>Right / Wrong / Skip</th><th>Submitted</th></tr></thead>
        <tbody>${rows.map((r, i) => `<tr>
          <td><b>#${i + 1}</b></td>
          <td><b>${EduSaaS.esc(r.name)}</b><div style="font-size:11px;color:var(--muted);">Roll: ${EduSaaS.esc(r.rollNo)} · ${EduSaaS.esc(r.batch)}</div></td>
          <td><b>${r.score} / ${r.totalMarks || "—"}</b></td>
          <td><span style="color:var(--success);font-weight:700;">${r.correct}✓</span> · <span style="color:var(--danger);font-weight:700;">${r.wrong}✕</span> · ${r.skipped}</td>
          <td style="font-size:11.5px;">${EduSaaS.esc(r.submittedAt)}<div style="color:var(--muted);">${EduSaaS.esc(r.reason)}</div></td>
        </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">Abhi kisi student ne yeh CBT exam submit nahi kiya hai.</td></tr>`}</tbody>
      </table></div>
    `, "700px");
  },

  exportCbtResultsCSV(testId) {
    const test = (EduSaaS.data.mcqTests || {})[testId];
    const attMap = (EduSaaS.data.examAttempts || {})[testId] || {};
    const students = EduSaaS.data.students || {};
    const rows = Object.entries(attMap).map(([sid, a]) => ({
      name: students[sid]?.name || a.studentName || sid,
      rollNo: students[sid]?.admNo || "",
      batch: students[sid]?.batch || "",
      score: Number(a.score || 0),
      totalMarks: Number(a.totalMarks || 0),
      correct: Number(a.correct || 0),
      wrong: Number(a.wrong || 0),
      skipped: Number(a.skipped || 0),
      reason: a.submitReason || "",
      submittedAt: a.submittedAt || ""
    })).sort((a, b) => b.score - a.score);
    if (!rows.length) return EduSaaS.toast("Export karne ke liye koi result nahi hai.");
    EduSaaS.downloadCSV(
      `cbt-results-${testId}.csv`,
      ["Rank", "Student Name", "Roll No", "Batch", "Score", "Total Marks", "Correct", "Wrong", "Skipped", "Submit Reason", "Submitted At"],
      rows.map((r, i) => [i + 1, r.name, r.rollNo, r.batch, r.score, r.totalMarks, r.correct, r.wrong, r.skipped, r.reason, r.submittedAt])
    );
  },

  _normalizeJsonQuestions(rawText, defaultMarks = 2) {
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (e) {
      return { ok: false, error: `JSON Syntax Error: ${e.message}` };
    }
    const arr = Array.isArray(parsed)
      ? parsed
      : (parsed && Array.isArray(parsed.questions) ? parsed.questions : null);
    if (!arr || !arr.length) {
      return { ok: false, error: 'JSON me questions ka array hona chahiye (e.g. [ { "q": "...", "A": "...", "B": "...", "C": "...", "D": "...", "ans": "A" } ]).' };
    }

    const valid = [];
    const errors = [];
    arr.forEach((item, idx) => {
      if (!item || typeof item !== "object") {
        errors.push(`Item #${idx + 1}: Invalid object`);
        return;
      }
      const qText = String(item.q ?? item.question ?? item.text ?? "").trim();
      let A = "", B = "", C = "", D = "";
      if (Array.isArray(item.options)) {
        A = String(item.options[0] ?? "").trim();
        B = String(item.options[1] ?? "").trim();
        C = String(item.options[2] ?? "").trim();
        D = String(item.options[3] ?? "").trim();
      } else if (item.options && typeof item.options === "object") {
        A = String(item.options.A ?? item.options.a ?? "").trim();
        B = String(item.options.B ?? item.options.b ?? "").trim();
        C = String(item.options.C ?? item.options.c ?? "").trim();
        D = String(item.options.D ?? item.options.d ?? "").trim();
      } else {
        A = String(item.A ?? item.a ?? item.optionA ?? "").trim();
        B = String(item.B ?? item.b ?? item.optionB ?? "").trim();
        C = String(item.C ?? item.c ?? item.optionC ?? "").trim();
        D = String(item.D ?? item.d ?? item.optionD ?? "").trim();
      }

      if (!qText || !A || !B) {
        errors.push(`Item #${idx + 1}: Question aur kam se kam Option A & B zaroori hain.`);
        return;
      }

      let rawAns = item.ans ?? item.answer ?? item.correct ?? item.correctOption ?? "A";
      let ans = "A";
      if (typeof rawAns === "number" && rawAns >= 0 && rawAns <= 3) {
        ans = ["A", "B", "C", "D"][rawAns];
      } else {
        const up = String(rawAns).trim().toUpperCase();
        if (["A", "B", "C", "D"].includes(up)) ans = up;
        else if (["1", "2", "3", "4"].includes(up)) ans = ["A", "B", "C", "D"][Number(up) - 1];
        else {
          const matchIdx = [A, B, C, D].findIndex(o => o && o.toUpperCase() === up);
          ans = matchIdx >= 0 ? ["A", "B", "C", "D"][matchIdx] : "A";
        }
      }

      const section = String(item.section ?? item.subject ?? item.part ?? "General").trim() || "General";
      const marks = Math.max(0.5, Number(item.marks ?? defaultMarks ?? 2));
      const exp = String(item.exp ?? item.explanation ?? item.solution ?? "").trim();

      valid.push({
        questionObj: { type: "mcq", section, q: qText, A, B, C, D, marks },
        keyObj: { ans, exp, type: "mcq", marks }
      });
    });

    if (!valid.length) {
      return { ok: false, error: errors[0] || "Koi valid MCQ question nahi mila." };
    }
    return { ok: true, valid, errors };
  },

  loadSampleJson() {
    const sample = [
      {
        section: "General Awareness",
        q: "भारत का संविधान किस तारीख को लागू हुआ था?",
        A: "15 अगस्त 1947",
        B: "26 जनवरी 1950",
        C: "26 नवंबर 1949",
        D: "2 अक्टूबर 1950",
        ans: "B",
        marks: 2,
        exp: "भारतीय संविधान 26 जनवरी 1950 को पूर्ण रूप से लागू हुआ था।"
      },
      {
        section: "General Intelligence & Reasoning",
        q: "Find the next number in the series: 2, 6, 12, 20, 30, ?",
        A: "40",
        B: "42",
        C: "44",
        D: "46",
        ans: "B",
        marks: 2,
        exp: "Differences increase by 2: +4, +6, +8, +10, +12 → 30 + 12 = 42."
      },
      {
        section: "Quantitative Aptitude",
        q: "यदि किसी वस्तु का क्रय मूल्य ₹400 है और 25% लाभ पर बेची जाती है, तो विक्रय मूल्य क्या होगा?",
        A: "₹450",
        B: "₹480",
        C: "₹500",
        D: "₹525",
        ans: "C",
        marks: 2,
        exp: "SP = 400 × 125 / 100 = ₹500."
      },
      {
        section: "English / Hindi",
        q: "Choose the synonym of 'ABUNDANT':",
        A: "Scarce",
        B: "Plentiful",
        C: "Empty",
        D: "Tiny",
        ans: "B",
        marks: 2,
        exp: "Abundant means existing in large quantities (Plentiful)."
      }
    ];
    const ta = document.getElementById("cbtJsonInput");
    if (ta) {
      ta.value = JSON.stringify(sample, null, 2);
      this.previewJsonQuestions();
    }
  },

  handleJsonFileUpload(inp) {
    const f = inp && inp.files && inp.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = e => {
      const ta = document.getElementById("cbtJsonInput");
      if (ta) {
        ta.value = String(e.target.result || "");
        this.previewJsonQuestions();
      }
    };
    reader.readAsText(f);
    inp.value = "";
  },

  previewJsonQuestions(defaultMarks = 2) {
    const ta = document.getElementById("cbtJsonInput");
    const box = document.getElementById("cbtJsonStatus");
    if (!ta || !box) return null;
    const raw = ta.value.trim();
    if (!raw) {
      box.innerHTML = `<span style="color:var(--muted);">JSON paste karein ya .json file upload karein.</span>`;
      return null;
    }
    const res = this._normalizeJsonQuestions(raw, defaultMarks);
    if (!res.ok) {
      box.innerHTML = `<div class="yn-callout yn-callout-danger" style="padding:8px 10px;font-size:12px;"><b>Error:</b> ${EduSaaS.esc(res.error)}</div>`;
      return null;
    }
    const secCounts = {};
    res.valid.forEach(v => { secCounts[v.questionObj.section] = (secCounts[v.questionObj.section] || 0) + 1; });
    const secSummary = Object.entries(secCounts).map(([k, v]) => `${EduSaaS.esc(k)} (${v})`).join(" · ");
    box.innerHTML = `<div class="yn-callout yn-callout-success" style="padding:8px 10px;font-size:12px;">
      <b>Ready to Import: ${res.valid.length} Valid Questions</b><br/>
      <span style="color:var(--text-soft);">Sections: ${secSummary}</span>
      ${res.errors.length ? `<div style="color:var(--warning-text);margin-top:4px;">Skipped ${res.errors.length} invalid item(s): ${EduSaaS.esc(res.errors[0])}</div>` : ""}
    </div>`;
    return res;
  },

  async importJsonQuestions(testId) {
    if (!EduSaaS.canWrite()) return;
    const test = (EduSaaS.data.mcqTests || {})[testId];
    if (!test) return;
    const res = this.previewJsonQuestions(test.defaultMarks || 2);
    if (!res || !res.ok) return EduSaaS.toast("Pehle valid JSON paste karein.");

    const mode = document.getElementById("cbtJsonMode")?.value || "append";
    const existingQs = mode === "replace" ? [] : (Array.isArray(test.questions) ? [...test.questions] : Object.values(test.questions || {}));
    const existingKeys = mode === "replace" ? {} : { ...(((EduSaaS.data.examKeys || {})[testId]) || {}) };

    res.valid.forEach(item => {
      const idx = existingQs.length;
      existingQs.push(item.questionObj);
      existingKeys[idx] = item.keyObj;
    });

    const tid = EduSaaS.session.tenantId;
    if (window.YouNexLoader) window.YouNexLoader.startTask(`Importing ${res.valid.length} JSON Questions...`, { initialPct: 24 });
    try {
      await Promise.all([
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/mcqTests/${testId}/questions`).set(existingQs),
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/examKeys/${testId}`).set(existingKeys)
      ]);
      if (window.YouNexLoader) window.YouNexLoader.endTask(`Imported ${res.valid.length} Questions`);
      EduSaaS.log("JSON Import CBT", `${test.title} (+${res.valid.length} Qs)`);
      EduSaaS.toast(`${res.valid.length} questions successfully imported!`);
      setTimeout(() => this.openAddQuestionModal(testId, "list"), 150);
    } catch (err) {
      if (window.YouNexLoader) window.YouNexLoader.failTask();
      EduSaaS.toast("Import Error: " + (err.message || "Try again"));
    }
  },

  exportTestJson(testId) {
    const test = (EduSaaS.data.mcqTests || {})[testId];
    if (!test) return;
    const qList = Array.isArray(test.questions) ? test.questions : Object.values(test.questions || {});
    const keyMap = ((EduSaaS.data.examKeys || {})[testId]) || {};
    const out = qList.map((item, i) => ({
      section: item.section || "General",
      q: item.q || "",
      A: item.A || "",
      B: item.B || "",
      C: item.C || "",
      D: item.D || "",
      ans: keyMap[i]?.ans || item.ans || "A",
      marks: Number(item.marks || test.defaultMarks || 2),
      exp: keyMap[i]?.exp || item.exp || ""
    }));
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(test.title || "cbt-questions").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  },

  filterAdminSavedQuestions() {
    const qTerm = (document.getElementById("cbtSavedQSearch")?.value || "").trim().toLowerCase();
    const secVal = document.getElementById("cbtSavedQSec")?.value || "";
    document.querySelectorAll("#cbtSavedQWrap .cbt-sq-row").forEach(row => {
      const okText = !qTerm || (row.dataset.text || "").includes(qTerm);
      const okSec = !secVal || row.dataset.sec === secVal;
      row.style.display = okText && okSec ? "flex" : "none";
    });
  },

  openAddQuestionModal(testId, activeTab = "", editIdx = null) {
    const test = (EduSaaS.data.mcqTests || {})[testId];
    if (!test) return;
    if (activeTab) this.cbtModalTab = activeTab;
    this.cbtEditingQIdx = editIdx;
    const tab = this.cbtModalTab || "manual";
    const qList = Array.isArray(test.questions) ? test.questions : Object.values(test.questions || {});
    const keyMap = ((EduSaaS.data.examKeys || {})[testId]) || {};
    const defMarks = test.defaultMarks ?? 2;
    const editQ = editIdx !== null && qList[editIdx] ? qList[editIdx] : null;
    const editKey = editIdx !== null ? (keyMap[editIdx] || {}) : {};
    const sections = [...new Set(qList.map(q => String(q.section || "General").trim() || "General"))];

    const tabBar = `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;padding-bottom:10px;border-bottom:1px solid var(--border);">
        <button class="btn ${tab === 'manual' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="BizExamMod.openAddQuestionModal('${testId}','manual',null)">${editQ ? `Editing Q.${editIdx + 1}` : "+ Manual Add"}</button>
        <button class="btn ${tab === 'json' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="BizExamMod.openAddQuestionModal('${testId}','json',null)">JSON Bulk Import</button>
        <button class="btn ${tab === 'list' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="BizExamMod.openAddQuestionModal('${testId}','list',null)">Saved Questions (${qList.length})</button>
        ${qList.length ? `<button class="btn btn-outline btn-sm" style="margin-left:auto;" onclick="BizExamMod.exportTestJson('${testId}')">Download JSON</button>` : ""}
      </div>
    `;

    let body = "";
    if (tab === "manual") {
      const secDefault = editQ?.section || this.cbtLastSection || "General Awareness";
      const ansDefault = (editKey.ans || editQ?.ans || "A").toUpperCase();
      body = `
        <div class="form-grid">
          <div class="form-group">
            <label>Section / Subject (SSC Tabs)</label>
            <input class="input" id="qSection" list="sscSecList" value="${EduSaaS.esc(secDefault)}" placeholder="e.g. Reasoning / Maths / GK / English" />
            <datalist id="sscSecList">
              <option value="General Intelligence & Reasoning"></option>
              <option value="General Awareness"></option>
              <option value="Quantitative Aptitude"></option>
              <option value="English / Hindi"></option>
              <option value="General"></option>
            </datalist>
          </div>
          <div class="form-group">
            <label>Marks</label>
            <input type="number" step="0.5" class="input" id="qMarks" value="${editQ?.marks ?? defMarks}" />
          </div>
          <div class="form-group full">
            <label>Question Text *</label>
            <textarea id="qText" rows="2" placeholder="Sawal yahan likhein (Hindi ya English me)...">${EduSaaS.esc(editQ?.q || "")}</textarea>
          </div>
          <div class="form-group"><label>Option A *</label><input class="input" id="qA" value="${EduSaaS.esc(editQ?.A || "")}" /></div>
          <div class="form-group"><label>Option B *</label><input class="input" id="qB" value="${EduSaaS.esc(editQ?.B || "")}" /></div>
          <div class="form-group"><label>Option C</label><input class="input" id="qC" value="${EduSaaS.esc(editQ?.C || "")}" /></div>
          <div class="form-group"><label>Option D</label><input class="input" id="qD" value="${EduSaaS.esc(editQ?.D || "")}" /></div>
          <div class="form-group"><label>Correct Answer *</label>
            <select id="qAns">
              ${["A", "B", "C", "D"].map(o => `<option value="${o}" ${ansDefault === o ? "selected" : ""}>Option ${o}</option>`).join("")}
            </select>
          </div>
          <div class="form-group"><label>Solution / Trick (Optional)</label><input class="input" id="qExp" value="${EduSaaS.esc(editKey.exp || editQ?.exp || "")}" placeholder="Result publish ke baad student ko dikhega" /></div>
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:6px;">
          ${editQ ? `<button class="btn btn-outline" onclick="BizExamMod.openAddQuestionModal('${testId}','list',null)">Cancel Edit</button>` : ""}
          <button class="btn btn-primary" style="${editQ ? "" : "width:100%;"}" onclick="BizExamMod.saveQuestion('${testId}')">${editQ ? `Update Question #${editIdx + 1}` : "+ Add Question to Exam"}</button>
        </div>
      `;
    } else if (tab === "json") {
      body = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <div style="font-size:12.5px;color:var(--muted);">Ek sath 20, 50 ya 100+ questions JSON format me paste ya upload karein.</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-outline btn-sm" onclick="BizExamMod.loadSampleJson()">Load Sample JSON</button>
            <label class="btn btn-outline btn-sm" style="cursor:pointer;">
              Upload .json File
              <input type="file" accept=".json,application/json" style="display:none;" onchange="BizExamMod.handleJsonFileUpload(this)" />
            </label>
          </div>
        </div>
        <textarea id="cbtJsonInput" class="input" rows="10" style="width:100%;font-family:'JetBrains Mono',monospace;font-size:12px;line-height:1.5;" placeholder='[
  {
    "section": "General Awareness",
    "q": "Question text here...",
    "A": "Option 1",
    "B": "Option 2",
    "C": "Option 3",
    "D": "Option 4",
    "ans": "B",
    "marks": 2,
    "exp": "Optional explanation"
  }
]' oninput="BizExamMod.previewJsonQuestions(${defMarks})"></textarea>
        <div id="cbtJsonStatus" style="margin:8px 0 10px;font-size:12px;color:var(--muted);">
          Supported keys: <code>q / question</code>, <code>A, B, C, D</code> (ya <code>options: [...]</code>), <code>ans / answer</code>, <code>section</code>, <code>marks</code>, <code>exp</code>.
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <select id="cbtJsonMode" style="width:auto;font-size:12px;">
            <option value="append">Append (Existing questions ke baad jodein)</option>
            <option value="replace">Replace (Purane hata kar naye dalein)</option>
          </select>
          <button class="btn btn-primary" onclick="BizExamMod.importJsonQuestions('${testId}')">Import JSON Questions</button>
        </div>
      `;
    } else {
      body = qList.length ? `
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
          <input id="cbtSavedQSearch" class="input" style="flex:1;min-width:170px;" placeholder="Question search karein..." oninput="BizExamMod.filterAdminSavedQuestions()" />
          ${sections.length > 1 ? `
            <select id="cbtSavedQSec" onchange="BizExamMod.filterAdminSavedQuestions()">
              <option value="">All Sections (${qList.length})</option>
              ${sections.map(s => `<option value="${EduSaaS.esc(s)}">${EduSaaS.esc(s)}</option>`).join("")}
            </select>
          ` : ""}
        </div>
        <div id="cbtSavedQWrap" style="max-height:360px;overflow-y:auto;">
          ${qList.map((item, idx) => {
            const kAns = keyMap[idx]?.ans || item.ans || "-";
            const sec = String(item.section || "General").trim() || "General";
            return `
            <div class="cbt-sq-row" data-sec="${EduSaaS.esc(sec)}" data-text="${EduSaaS.esc(`${sec} ${item.q || ""}`).toLowerCase()}" style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding:9px 10px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px;font-size:12.5px;">
              <div style="min-width:0;flex:1;">
                <div style="font-size:11px;color:var(--muted);margin-bottom:2px;">
                  <b>Q${idx + 1}</b> · ${EduSaaS.esc(sec)} · +${item.marks || defMarks} Marks · <b style="color:var(--success);">Ans: ${EduSaaS.esc(kAns)}</b>
                </div>
                <div style="font-weight:600;color:var(--text);">${EduSaaS.esc(item.q)}</div>
                <div style="font-size:11.5px;color:var(--muted);margin-top:3px;">
                  (A) ${EduSaaS.esc(item.A || "")} &nbsp; (B) ${EduSaaS.esc(item.B || "")} ${item.C ? `&nbsp; (C) ${EduSaaS.esc(item.C)}` : ""} ${item.D ? `&nbsp; (D) ${EduSaaS.esc(item.D)}` : ""}
                </div>
              </div>
              <div style="display:flex;gap:4px;flex-shrink:0;">
                <button class="btn btn-outline btn-sm" onclick="BizExamMod.openAddQuestionModal('${testId}','manual',${idx})">Edit</button>
                <button class="btn btn-danger btn-sm" onclick="BizExamMod.deleteQuestion('${testId}', ${idx})">✕</button>
              </div>
            </div>`;
          }).join("")}
        </div>
      ` : `<div style="text-align:center;padding:28px 12px;color:var(--muted);font-size:13px;">Abhi koi question add nahi hua hai. Upar <b>+ Manual Add</b> ya <b>JSON Bulk Import</b> tab use karein.</div>`;
    }

    EduSaaS.modal(`Questions — ${test.title} (${qList.length} Qs)`, tabBar + body, "680px");
  },

  saveQuestion(testId) {
    if (!EduSaaS.canWrite()) return;
    const test = (EduSaaS.data.mcqTests || {})[testId];
    if (!test) return;
    const q = document.getElementById("qText").value.trim();
    const A = document.getElementById("qA").value.trim();
    const B = document.getElementById("qB").value.trim();
    if (!q || !A || !B) return EduSaaS.toast("Question aur kam se kam Option A & B zaroori hain.");
    const qList = Array.isArray(test.questions) ? [...test.questions] : Object.values(test.questions || {});
    const ans = document.getElementById("qAns").value;
    const exp = (document.getElementById("qExp")?.value || "").trim();
    const section = (document.getElementById("qSection")?.value || "").trim() || "General";
    this.cbtLastSection = section;
    const marks = Math.max(0.5, Number(document.getElementById("qMarks").value || test.defaultMarks || 2));
    const isEdit = this.cbtEditingQIdx !== null && qList[this.cbtEditingQIdx];
    const idx = isEdit ? this.cbtEditingQIdx : qList.length;

    const qObj = {
      type: "mcq",
      section,
      q, A, B,
      C: document.getElementById("qC").value.trim(),
      D: document.getElementById("qD").value.trim(),
      marks
    };
    if (isEdit) qList[idx] = qObj;
    else qList.push(qObj);

    const tid = EduSaaS.session.tenantId;
    Promise.all([
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/mcqTests/${testId}/questions`).set(qList),
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/examKeys/${testId}/${idx}`).set({ ans, exp, type: "mcq", marks })
    ]).then(() => {
      this.cbtEditingQIdx = null;
      EduSaaS.toast(isEdit ? `Question #${idx + 1} updated!` : `Question #${qList.length} added! (Answer Key secured)`);
      setTimeout(() => this.openAddQuestionModal(testId, isEdit ? "list" : "manual", null), 120);
    });
  },

  deleteQuestion(testId, idx) {
    if (!EduSaaS.canWrite()) return;
    const test = (EduSaaS.data.mcqTests || {})[testId];
    if (!test) return;
    const qList = Array.isArray(test.questions) ? [...test.questions] : Object.values(test.questions || {});
    const oldKeys = ((EduSaaS.data.examKeys || {})[testId]) || {};
    const nextKeys = {};
    let kIdx = 0;
    qList.forEach((item, i) => {
      if (i === idx) return;
      nextKeys[kIdx] = oldKeys[i] || { ans: item.ans || "", exp: item.exp || "", type: item.type || "mcq", marks: Number(item.marks || 1) };
      kIdx++;
    });
    qList.splice(idx, 1);
    const tid = EduSaaS.session.tenantId;
    Promise.all([
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/mcqTests/${testId}/questions`).set(qList),
      EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/examKeys/${testId}`).set(nextKeys)
    ]).then(() => {
      EduSaaS.toast("Question removed!");
      setTimeout(() => this.openAddQuestionModal(testId, "list", null), 120);
    });
  },

  async printA4OmrSheet(qCount = 50, theme = "bseb_pink") {
    if (!EduSaaS.hasFeature("omr_generator")) return EduSaaS.toast("OMR Sheet Generator Growth/Pro Plan me hai!");
    const m = EduSaaS.tenantMeta || {};
    if (window.YouNexOmrEngine) {
      EduSaaS.toast(`Preparing Blank A4 OMR Sheet (${qCount} Qs)...`);
      const offscreen = document.createElement("canvas");
      await window.YouNexOmrEngine.renderBsebProOmr(offscreen, {
        numQuestions: qCount,
        student: null,
        isBlank: true,
        theme,
        title: m.name || "COACHING INSTITUTE",
        examSubtitle: "OMR ANSWER SHEET • ओ०एम०आर० उत्तर पत्रक",
        totalMarks: qCount,
        examDate: EduSaaS.today(),
        logoUrl: m.logoUrl || "",
        serialCode: "BLANK",
        qrPayload: `Q|BLANK|${qCount}|A|QUICK|B2`
      });
      const dataUrl = offscreen.toDataURL("image/png");
      EduSaaS.printA4(
        window.YouNexOmrEngine.getA4PrintStyleTag() +
        window.YouNexOmrEngine.buildA4PrintPageHtml(dataUrl, true)
      );
      return;
    }

    const logo = m.logoUrl ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:46px;height:46px;border-radius:8px;object-fit:cover;"/>` : "";
    let rows = "";
    for (let i = 1; i <= qCount; i++) {
      rows += `<div style="display:flex;align-items:center;gap:6px;font-size:11px;padding:3px 6px;border-bottom:1px solid #f1f5f9;">
        <b style="width:24px;">${i}.</b>
        ${["A", "B", "C", "D"].map(opt => `<span style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border:1.2px solid #0f172a;border-radius:50%;font-size:9px;font-weight:700;">${opt}</span>`).join("")}
      </div>`;
    }
    EduSaaS.printA4(`
      <div style="border:2px solid #0f172a;padding:14px;font-family:Inter,sans-serif;">
        <div style="display:flex;align-items:center;gap:12px;border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:10px;">
          ${logo}<div><h2 style="margin:0;font-size:18px;">${EduSaaS.esc(m.name)} — OMR ANSWER SHEET (${qCount} Qs)</h2><div style="font-size:11px;">Name: ______________________ Roll No: ______________ Date: __________</div></div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;">${rows}</div>
      </div>
    `);
  },

  /* ---------------- 3. EXPENSES & TEACHER PAYROLL ---------------- */
  addExpense() {
    if (!EduSaaS.canWrite()) return;
    const title = document.getElementById("exTitle").value.trim();
    const amt = Number(document.getElementById("exAmt").value || 0);
    if (!title || amt <= 0) return EduSaaS.toast("Expense Title aur valid Amount dalein.");
    const id = "EXP_" + Date.now();
    const cat = document.getElementById("exCat").value;
    EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/expenses/${id}`).set({
      id, title, category: cat, amount: amt, date: EduSaaS.today(), ts: Date.now()
    }).then(() => {
      EduSaaS.log("Add Expense", `${title} — ₹${amt} (${cat})`);
      EduSaaS.toast("Expense recorded!");
    });
  },

  exportExpensesCSV() {
    const exps = Object.values(EduSaaS.data.expenses || {}).reverse();
    if (!exps.length) return EduSaaS.toast("Export karne ke liye koi expense nahi hai.");
    EduSaaS.downloadCSV(
      `expenses-${EduSaaS.today()}.csv`,
      ["Date", "Title", "Category", "Amount"],
      exps.map(x => [x.date || "", x.title || "", x.category || "", x.amount || 0])
    );
  },

  countTeacherPresentDays(teacherId, monthYYYYMM) {
    const map = (EduSaaS.data.teacherAttendance || {})[teacherId] || {};
    let present = 0;
    Object.keys(map).forEach(dt => {
      if (dt.startsWith(monthYYYYMM)) {
        const st = map[dt]?.status || map[dt];
        if (st === "Present" || st === "P") present++;
      }
    });
    return present;
  },

  openPaySalaryModal(teacherId) {
    if (!EduSaaS.canWrite()) return;
    const t = (EduSaaS.data.teachers || {})[teacherId];
    if (!t) return;
    const month = this.payrollMonth;
    const presentDays = this.countTeacherPresentDays(teacherId, month);
    const baseSalary = Number(t.monthlySalary || 0);

    EduSaaS.modal(`Pay Teacher Salary — ${t.name}`, `
      <div style="font-size:12.5px;background:var(--surface-2);border:1px solid var(--border);border-radius:8px;padding:10px;margin-bottom:12px;">
        <b>Month:</b> ${EduSaaS.esc(month)} &nbsp;|&nbsp; <b>Attendance Present:</b> ${presentDays} days &nbsp;|&nbsp; <b>Base Monthly Salary:</b> ₹${baseSalary}
      </div>
      <div class="form-grid">
        <div class="form-group full"><label>Salary Calculation Mode</label>
          <select id="salCalcType" onchange="BizExamMod.toggleSalMode(${baseSalary})">
            <option value="monthly">Fixed Monthly Salary</option>
            <option value="lecture">Per-Lecture / Per-Class Basis</option>
          </select>
        </div>
        <div class="form-group" id="salLecCountWrap" style="display:none;"><label>Total Lectures Taken</label><input type="number" class="input" id="salLectures" value="${presentDays}" oninput="BizExamMod.recalcSalaryNet()" /></div>
        <div class="form-group" id="salLecRateWrap" style="display:none;"><label>Rate Per Lecture (₹)</label><input type="number" class="input" id="salLecRate" value="300" oninput="BizExamMod.recalcSalaryNet()" /></div>
        <div class="form-group"><label>Basic / Calculated Salary (₹)</label><input type="number" class="input" id="salBase" value="${baseSalary}" oninput="BizExamMod.recalcSalaryNet()" /></div>
        <div class="form-group"><label>Bonus / Extra Class (₹)</label><input type="number" class="input" id="salBonus" value="0" oninput="BizExamMod.recalcSalaryNet()" /></div>
        <div class="form-group"><label>Deduction / Leave Cut (₹)</label><input type="number" class="input" id="salDed" value="0" oninput="BizExamMod.recalcSalaryNet()" /></div>
        <div class="form-group"><label>Net Payable (₹) *</label><input type="number" class="input" id="salNet" value="${baseSalary}" style="font-weight:800;color:var(--success);" /></div>
        <div class="form-group"><label>Payment Mode</label>
          <select id="salMode"><option value="UPI">UPI</option><option value="Bank Transfer">Bank Transfer</option><option value="Cash">Cash</option><option value="Cheque">Cheque</option></select>
        </div>
        <div class="form-group"><label>Remarks</label><input class="input" id="salNote" placeholder="Salary for ${EduSaaS.esc(month)}" value="Salary for ${EduSaaS.esc(month)}" /></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button class="btn btn-success" onclick="BizExamMod.confirmPaySalary('${teacherId}')">Pay &amp; Record Expense</button>
      </div>
    `, "580px");
  },

  toggleSalMode(defaultBase) {
    const mode = document.getElementById("salCalcType")?.value || "monthly";
    const isLec = mode === "lecture";
    const w1 = document.getElementById("salLecCountWrap");
    const w2 = document.getElementById("salLecRateWrap");
    if (w1) w1.style.display = isLec ? "block" : "none";
    if (w2) w2.style.display = isLec ? "block" : "none";
    const baseEl = document.getElementById("salBase");
    if (!isLec && baseEl) baseEl.value = defaultBase;
    this.recalcSalaryNet();
  },

  recalcSalaryNet() {
    const mode = document.getElementById("salCalcType")?.value || "monthly";
    const baseEl = document.getElementById("salBase");
    if (mode === "lecture" && baseEl) {
      const cnt = Number(document.getElementById("salLectures")?.value || 0);
      const rate = Number(document.getElementById("salLecRate")?.value || 0);
      baseEl.value = cnt * rate;
    }
    const base = Number(baseEl?.value || 0);
    const bonus = Number(document.getElementById("salBonus")?.value || 0);
    const ded = Number(document.getElementById("salDed")?.value || 0);
    const netEl = document.getElementById("salNet");
    if (netEl) netEl.value = Math.max(0, base + bonus - ded);
  },

  confirmPaySalary(teacherId) {
    if (!EduSaaS.canWrite()) return;
    const t = (EduSaaS.data.teachers || {})[teacherId];
    if (!t) return;
    const base = Number(document.getElementById("salBase").value || 0);
    const bonus = Number(document.getElementById("salBonus").value || 0);
    const deduction = Number(document.getElementById("salDed").value || 0);
    const netAmount = Number(document.getElementById("salNet").value || 0);
    const mode = document.getElementById("salMode").value;
    const note = document.getElementById("salNote").value.trim();
    if (netAmount <= 0) return EduSaaS.toast("Valid Net Salary amount dalein.");

    const month = this.payrollMonth;
    const presentDays = this.countTeacherPresentDays(teacherId, month);
    const payId = "SAL_" + Date.now();
    const expId = "EXP_SAL_" + Date.now();
    const tid = EduSaaS.session.tenantId;

    const salObj = {
      id: payId,
      teacherId,
      teacherName: t.name,
      subject: t.subject || "",
      month,
      presentDays,
      base,
      bonus,
      deduction,
      netAmount,
      mode,
      note,
      date: EduSaaS.today(),
      ts: Date.now()
    };

    const updates = {};
    updates[`${EduSaaS.TENANT_ROOT}/${tid}/salaryPayments/${payId}`] = salObj;
    updates[`${EduSaaS.TENANT_ROOT}/${tid}/expenses/${expId}`] = {
      id: expId,
      title: `Salary: ${t.name} (${month})`,
      category: "Teacher Salary",
      amount: netAmount,
      date: EduSaaS.today(),
      salaryPaymentId: payId,
      ts: Date.now()
    };

    EduSaaS.db.ref().update(updates).then(() => {
      EduSaaS.log("Pay Salary", `${t.name} (${month}) — ₹${netAmount} via ${mode}`);
      EduSaaS.closeModal();
      EduSaaS.toast(`Salary ₹${netAmount} paid & added to Expenses!`);
    });
  },

  printSalarySlip(payId) {
    const p = (EduSaaS.data.salaryPayments || {})[payId];
    if (!p) return;
    const m = EduSaaS.tenantMeta || {};
    const logo = m.logoUrl
      ? `<img src="${EduSaaS.esc(m.logoUrl)}" style="width:52px;height:52px;border-radius:8px;object-fit:cover;"/>`
      : "";
    EduSaaS.printA4(`
      <div style="border:2px solid #0f172a;padding:24px;font-family:Inter,sans-serif;max-width:700px;margin:0 auto;">
        <div style="display:flex;align-items:center;gap:14px;border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:16px;">
          ${logo}
          <div style="flex:1;">
            <h2 style="margin:0;font-size:20px;">${EduSaaS.esc(m.name || "Coaching Institute")}</h2>
            <div style="font-size:12px;color:#475569;">${EduSaaS.esc(m.city || "")} ${m.mobile ? "• " + EduSaaS.esc(m.mobile) : ""}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-weight:800;font-size:14px;color:#1e3a8a;">SALARY SLIP</div>
            <div style="font-size:11px;color:#475569;">Month: ${EduSaaS.esc(p.month)}</div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
          <tr><td style="padding:6px 0;"><b>Teacher Name:</b> ${EduSaaS.esc(p.teacherName)}</td><td style="padding:6px 0;"><b>Slip ID:</b> ${EduSaaS.esc(p.id)}</td></tr>
          <tr><td style="padding:6px 0;"><b>Subject:</b> ${EduSaaS.esc(p.subject || "-")}</td><td style="padding:6px 0;"><b>Pay Date:</b> ${EduSaaS.formatDMY(p.date)}</td></tr>
          <tr><td style="padding:6px 0;"><b>Attendance Present:</b> ${p.presentDays || 0} Days</td><td style="padding:6px 0;"><b>Payment Mode:</b> ${EduSaaS.esc(p.mode || "Cash")}</td></tr>
        </table>
        <table style="width:100%;border-collapse:collapse;font-size:13px;border:1px solid #cbd5e1;">
          <tr style="background:#f8fafc;"><th style="text-align:left;padding:8px;border:1px solid #cbd5e1;">Particulars</th><th style="text-align:right;padding:8px;border:1px solid #cbd5e1;">Amount (₹)</th></tr>
          <tr><td style="padding:8px;border:1px solid #cbd5e1;">Basic Monthly Salary</td><td style="text-align:right;padding:8px;border:1px solid #cbd5e1;">₹${p.base || 0}</td></tr>
          <tr><td style="padding:8px;border:1px solid #cbd5e1;">Bonus / Extra Classes</td><td style="text-align:right;padding:8px;border:1px solid #cbd5e1;">+ ₹${p.bonus || 0}</td></tr>
          <tr><td style="padding:8px;border:1px solid #cbd5e1;">Deductions / Leave Cut</td><td style="text-align:right;padding:8px;border:1px solid #cbd5e1;">- ₹${p.deduction || 0}</td></tr>
          <tr style="background:#eff6ff;font-weight:800;"><td style="padding:10px;border:1px solid #cbd5e1;">Net Salary Paid</td><td style="text-align:right;padding:10px;border:1px solid #cbd5e1;font-size:15px;">₹${p.netAmount}</td></tr>
        </table>
        <div style="display:flex;justify-content:space-between;margin-top:46px;font-size:12px;">
          <div>Teacher Signature</div>
          <div><b>Authorised Signatory (${EduSaaS.esc(m.name || "")})</b></div>
        </div>
      </div>
    `);
  },

  /* ---------------- 4. SETTINGS, LOGO, OWNER PIN & SUPPORT ---------------- */
  async uploadLogo(inp) {
    if (!EduSaaS.canWrite()) return;
    if (!inp.files || !inp.files[0]) return;
    EduSaaS.toast("Compressing & uploading Institute Logo...");
    try {
      const url = await EduSaaS.uploadImage(inp.files[0], true);
      await EduSaaS.db.ref(`${EduSaaS.SAAS_ROOT}/coachings/${EduSaaS.session.tenantId}/logoUrl`).set(url);
      EduSaaS.log("Update Logo", "Institute Logo updated");
      EduSaaS.toast("Institute Logo updated across all Receipts, ID Cards & Notices!");
    } catch (err) {
      EduSaaS.toast("Logo upload failed: " + (err.message || "Error"));
    }
  },

  saveInstituteDetails() {
    if (!EduSaaS.canWrite()) return;
    const name = document.getElementById("stCName").value.trim();
    const city = document.getElementById("stCCity").value.trim();
    const mobile = document.getElementById("stCMob").value.trim();
    if (!name) return EduSaaS.toast("Coaching Name empty nahi ho sakta.");
    EduSaaS.db.ref(`${EduSaaS.SAAS_ROOT}/coachings/${EduSaaS.session.tenantId}`).update({ name, city, mobile }).then(() => {
      if (window.YouNexAuth && typeof window.YouNexAuth.syncTenantDirectory === "function") {
        window.YouNexAuth.syncTenantDirectory(EduSaaS.session.tenantId, { ...(EduSaaS.tenantMeta || {}), name, city, mobile }, EduSaaS.data).catch(() => {});
      }
      EduSaaS.log("Update Institute Profile", `${name} (${city})`);
      EduSaaS.toast("Institute profile saved!");
    });
  },

  async saveOwnerPassword() {
    if (!EduSaaS.canWrite()) return;
    if (EduSaaS.session.role !== "Owner Admin") return EduSaaS.toast("Sirf Owner Admin login password badal sakte hain.");
    const pwd = document.getElementById("stOwnerPwd")?.value || "";
    const confirmPwd = document.getElementById("stOwnerPwdConfirm")?.value || "";
    if (pwd.length < 6) return EduSaaS.toast("Password kam se kam 6 characters ka rakhein.");
    if (pwd !== confirmPwd) return EduSaaS.toast("Dono passwords match nahi kar rahe hain.");
    try {
      const hash = await window.YouNexAuth.hashPassword(pwd);
      await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/settings/ownerPasswordHash`).set(hash);
      EduSaaS.log("Owner Login Password", "Owner login password updated");
      EduSaaS.toast("Owner Login Password safely save ho gaya!");
    } catch (e) {
      EduSaaS.toast("Password save failed: " + (e.message || "Error"));
    }
  },

  async syncEmailLoginDirectory() {
    if (!window.YouNexAuth || typeof window.YouNexAuth.syncTenantDirectory !== "function") {
      return EduSaaS.toast("Auth directory engine available nahi hai.");
    }
    EduSaaS.toast("Syncing all Staff, Teacher & Student login emails...");
    try {
      const count = await window.YouNexAuth.syncTenantDirectory(EduSaaS.session.tenantId, EduSaaS.tenantMeta, EduSaaS.data);
      EduSaaS.log("Email Login Sync", `Synced ${count} accounts to login directory`);
      EduSaaS.toast(`${count} accounts Email Login directory me sync ho gaye!`);
    } catch (e) {
      EduSaaS.toast("Sync failed: " + (e.message || "Error"));
    }
  },

  saveOwnerPin() {
    return this.saveOwnerPassword();
  },

  setHideScanMarks(enabled) {
    const hidden = Boolean(enabled);
    if (window.YouNexLiveMonitor && typeof window.YouNexLiveMonitor.setHideMarks === "function") {
      window.YouNexLiveMonitor.setHideMarks(hidden);
    } else {
      if (!EduSaaS.data.settings) EduSaaS.data.settings = {};
      EduSaaS.data.settings.hideScanMarks = hidden;
      const tid = EduSaaS.session?.tenantId;
      if (EduSaaS.db && typeof EduSaaS.db.ref === "function" && tid && (!EduSaaS.canWrite || EduSaaS.canWrite())) {
        EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${tid}/settings/hideScanMarks`).set(hidden).catch(() => {});
      }
      EduSaaS.toast(hidden ? "Marks Hidden (Privacy Mode ON)" : "Marks Visible (Privacy Mode OFF)");
    }
    EduSaaS.renderAll();
  },

  toggleHideScanMarks() {
    const cur = Boolean(
      window.YouNexLiveMonitor?.isMarksHidden?.() ||
      window.YouNexLiveMonitorUtils?.isMarksPrivacyEnabled?.(EduSaaS.data?.settings)
    );
    return this.setHideScanMarks(!cur);
  },

  submitSupportTicket() {
    const subj = (document.getElementById("supSubj")?.value || "").trim();
    const msg = (document.getElementById("supMsg")?.value || "").trim();
    const priority = document.getElementById("supPrio")?.value || "Normal";
    if (!subj || !msg) return EduSaaS.toast("Ticket Subject aur Message dono likhein.");
    const m = EduSaaS.tenantMeta || {};
    const id = "TKT-" + Math.floor(1000 + Math.random() * 8999);
    EduSaaS.db.ref(`${EduSaaS.SAAS_ROOT}/tickets/${id}`).set({
      id,
      coachingId: m.id || EduSaaS.session.tenantId,
      coachingName: m.name || EduSaaS.session.tenantId,
      subject: subj,
      priority,
      status: "Open",
      createdAt: EduSaaS.nowStamp(),
      replies: [{ sender: m.owner || EduSaaS.session.staffName || "Owner", text: msg, time: EduSaaS.nowStamp(), isAdmin: false }]
    }).then(() => {
      EduSaaS.log("Support Ticket", `${id}: ${subj}`);
      document.getElementById("supSubj").value = "";
      document.getElementById("supMsg").value = "";
      EduSaaS.toast(`Ticket ${id} Super Admin ko bhej diya gaya!`);
    });
  },

  downloadFullBackupJSON() {
    const payload = {
      exportedAt: new Date().toISOString(),
      tenantId: EduSaaS.session.tenantId,
      institute: EduSaaS.tenantMeta,
      data: EduSaaS.data
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `younex-backup-${EduSaaS.session.tenantId}-${EduSaaS.today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    EduSaaS.log("DATA_BACKUP", "Downloaded full institute JSON backup");
    EduSaaS.toast("Full coaching data backup download ho gaya!");
  },

  /* ---------------- SAFE JSON BACKUP RESTORE ---------------- */
  _ALLOWED_RESTORE_NODES: [
    "students", "teachers", "courses", "batches", "timetable",
    "attendance", "teacherAttendance", "teacherLeaves", "feePayments", "feeInstallments",
    "enquiries", "expenses", "exams", "fullExams", "mcqTests", "examKeys", "examAttempts",
    "examMonitoring", "results", "notices", "notifications", "materials", "liveClasses",
    "recordedLectures", "homework", "doubts", "lessonPlans", "holidays",
    "salaryPayments", "branches", "staff", "coupons", "questionBank"
  ],

  openRestoreBackupModal() {
    if (!EduSaaS.canWrite()) return;
    if ((EduSaaS.session.role || "Owner Admin") !== "Owner Admin") {
      return EduSaaS.toast("Sirf Owner Admin hi data restore kar sakte hain.");
    }
    this._restorePayload = null;
    EduSaaS.modal("Restore Institute Data from JSON Backup", `
      <p style="font-size:12.5px;color:var(--muted);margin-bottom:12px;">
        Pehle se download ki gayi <b>younex-backup-*.json</b> file select karein. Restore karne se pehle aapko saare records ka preview dikhega. Subscription aur plan settings safe rehte hain.
      </p>
      <div class="form-group">
        <label>Select Backup JSON File *</label>
        <input type="file" accept=".json,application/json" class="input" id="restoreFileInp" onchange="BizExamMod.handleBackupFileSelect(this)" />
      </div>
      <div id="restorePreviewBox" style="display:none;margin:10px 0;padding:12px;border:1px solid var(--border);border-radius:8px;background:var(--surface-2);font-size:12px;"></div>
      <div id="restoreControlsBox" style="display:none;">
        <div class="form-grid" style="margin-bottom:10px;">
          <div class="form-group">
            <label>Restore Mode</label>
            <select id="restoreModeSel">
              <option value="merge" selected>Safe Merge (Existing records safe, missing add honge)</option>
              <option value="replace">Full Replace (Backup data current data ko replace karega)</option>
            </select>
          </div>
          <div class="form-group">
            <label>Type <b>RESTORE</b> to Confirm *</label>
            <input class="input" id="restoreConfirmTxt" placeholder="RESTORE" style="text-transform:uppercase;" />
          </div>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button type="button" class="btn btn-danger" id="restoreSubmitBtn" disabled onclick="BizExamMod.executeRestoreBackup()">Restore Backup</button>
      </div>
    `, "600px");
  },

  handleBackupFileSelect(inp) {
    const file = inp?.files?.[0];
    const previewEl = document.getElementById("restorePreviewBox");
    const ctrlEl = document.getElementById("restoreControlsBox");
    const submitBtn = document.getElementById("restoreSubmitBtn");
    this._restorePayload = null;
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      EduSaaS.toast("Backup file 25MB se badi hai");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        const dataObj = parsed && typeof parsed.data === "object" && parsed.data !== null ? parsed.data : null;
        if (!dataObj) throw new Error("Invalid backup format (missing data object)");
        const safeData = {};
        const counts = [];
        this._ALLOWED_RESTORE_NODES.forEach(k => {
          if (dataObj[k] && typeof dataObj[k] === "object") {
            const n = Object.keys(dataObj[k]).length;
            if (n > 0) {
              safeData[k] = dataObj[k];
              counts.push(`${k}: <b>${n}</b>`);
            }
          }
        });
        if (!counts.length) throw new Error("Backup file me koi valid records nahi mile");
        this._restorePayload = {
          exportedAt: parsed.exportedAt || "",
          sourceTenant: parsed.tenantId || "",
          instituteName: parsed.institute?.name || "",
          data: safeData
        };
        if (previewEl) {
          previewEl.style.display = "block";
          previewEl.innerHTML = `
            <div style="font-weight:700;color:#16a34a;margin-bottom:6px;">Valid Backup Detected ${parsed.institute?.name ? `— ${EduSaaS.esc(parsed.institute.name)}` : ""}</div>
            <div style="color:var(--muted);margin-bottom:6px;">Exported: ${EduSaaS.esc(parsed.exportedAt ? parsed.exportedAt.slice(0, 19).replace("T", " ") : "Unknown")} · Source ID: ${EduSaaS.esc(parsed.tenantId || "-")}</div>
            <div style="line-height:1.7;">${counts.join(" · ")}</div>
          `;
        }
        if (ctrlEl) ctrlEl.style.display = "block";
        if (submitBtn) submitBtn.disabled = false;
      } catch (err) {
        this._restorePayload = null;
        if (previewEl) {
          previewEl.style.display = "block";
          previewEl.innerHTML = `<div style="color:#dc2626;font-weight:700;">Invalid Backup File: ${EduSaaS.esc(err?.message || "JSON parse error")}</div>`;
        }
        if (ctrlEl) ctrlEl.style.display = "none";
        if (submitBtn) submitBtn.disabled = true;
      }
    };
    reader.readAsText(file);
  },

  async executeRestoreBackup() {
    if (!EduSaaS.canWrite() || !this._restorePayload) return;
    const confirmTxt = String(document.getElementById("restoreConfirmTxt")?.value || "").trim().toUpperCase();
    if (confirmTxt !== "RESTORE") {
      return EduSaaS.toast('Confirm karne ke liye box me "RESTORE" type karein.');
    }
    const mode = document.getElementById("restoreModeSel")?.value || "merge";
    const baseRef = EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}`);
    const safeData = this._restorePayload.data;
    const nodeKeys = Object.keys(safeData);
    const btn = document.getElementById("restoreSubmitBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Restoring..."; }

    try {
      for (const node of nodeKeys) {
        if (mode === "replace") {
          await baseRef.child(node).set(safeData[node]);
        } else {
          const existing = EduSaaS.data[node] || {};
          const merged = { ...safeData[node], ...existing };
          await baseRef.child(node).set(merged);
        }
      }
      EduSaaS.log("DATA_RESTORE", `${mode.toUpperCase()} restored ${nodeKeys.length} modules from backup`);
      this._restorePayload = null;
      EduSaaS.closeModal();
      EduSaaS.toast(`Backup successfully restored (${nodeKeys.length} sections, mode: ${mode})!`);
    } catch (err) {
      if (btn) { btn.disabled = false; btn.textContent = "Restore Backup"; }
      EduSaaS.toast(`Restore failed: ${err?.message || "Database error"}`);
    }
  },

  /* ---------------- PROFIT & LOSS + BATCH REVENUE ANALYTICS ---------------- */
  computePnlReport(app, period = "ALL") {
    const paidFees = Object.values(app.data.feePayments || {}).filter(p => (p.status || "Paid") === "Paid");
    const exps = Object.values(app.data.expenses || {});
    const sals = Object.values(app.data.salaryPayments || {});
    const stus = Object.values(app.data.students || {}).filter(s => s.status !== "Archived");

    const inPeriod = (dt) => {
      if (!period || period === "ALL") return true;
      return String(dt || "").startsWith(period);
    };

    // Note: Salary payments often auto-log an expense with category "Teacher Salary" — avoid double counting!
    const nonSalaryExps = exps.filter(x => x.category !== "Teacher Salary");
    const salaryFromExpOnly = exps.filter(x => x.category === "Teacher Salary");
    const hasSalTable = sals.length > 0;

    const monthMap = {};
    const ensureM = (ym) => {
      const k = (ym && /^\d{4}-\d{2}$/.test(ym)) ? ym : "Unknown";
      if (!monthMap[k]) monthMap[k] = { month: k, income: 0, expense: 0, salary: 0, profit: 0 };
      return monthMap[k];
    };

    paidFees.forEach(p => { ensureM(String(p.date || "").slice(0, 7)).income += Number(p.amount || 0); });
    nonSalaryExps.forEach(x => { ensureM(String(x.date || "").slice(0, 7)).expense += Number(x.amount || 0); });
    if (hasSalTable) {
      sals.forEach(s => { ensureM(String(s.month || s.date || "").slice(0, 7)).salary += Number(s.netAmount || s.amount || 0); });
    } else {
      salaryFromExpOnly.forEach(x => { ensureM(String(x.date || "").slice(0, 7)).salary += Number(x.amount || 0); });
    }

    const monthlyRows = Object.values(monthMap)
      .filter(m => m.month !== "Unknown")
      .map(m => {
        const totalOut = m.expense + m.salary;
        const profit = m.income - totalOut;
        const margin = m.income > 0 ? Math.round((profit / m.income) * 100) : 0;
        return { ...m, totalOut, profit, margin };
      })
      .sort((a, b) => b.month.localeCompare(a.month));

    const periodIncome = paidFees.filter(p => inPeriod(p.date)).reduce((a, p) => a + Number(p.amount || 0), 0);
    const periodOpExp = nonSalaryExps.filter(x => inPeriod(x.date)).reduce((a, x) => a + Number(x.amount || 0), 0);
    const periodSalary = hasSalTable
      ? sals.filter(s => inPeriod(s.month || s.date)).reduce((a, s) => a + Number(s.netAmount || s.amount || 0), 0)
      : salaryFromExpOnly.filter(x => inPeriod(x.date)).reduce((a, x) => a + Number(x.amount || 0), 0);
    const periodOutflow = periodOpExp + periodSalary;
    const periodProfit = periodIncome - periodOutflow;
    const periodMargin = periodIncome > 0 ? Math.round((periodProfit / periodIncome) * 100) : 0;

    // Batch-wise revenue & collection breakdown
    const batchMap = {};
    stus.forEach(s => {
      const b = s.batch || "Unassigned";
      if (!batchMap[b]) batchMap[b] = { batch: b, students: 0, netFee: 0, collected: 0, due: 0 };
      const net = Math.max(0, Number(s.totalFee || 0) - Number(s.discount || 0));
      const paid = Number(s.paidFee || 0);
      batchMap[b].students++;
      batchMap[b].netFee += net;
      batchMap[b].collected += paid;
      batchMap[b].due += Math.max(0, net - paid);
    });
    const batchRows = Object.values(batchMap)
      .map(b => ({ ...b, pct: b.netFee > 0 ? Math.round((b.collected / b.netFee) * 100) : 0 }))
      .sort((a, b) => b.collected - a.collected);

    return {
      periodIncome, periodOpExp, periodSalary, periodOutflow, periodProfit, periodMargin,
      monthlyRows, batchRows, availableMonths: monthlyRows.map(m => m.month)
    };
  },

  _buildPnlBarChartSvg(monthlyRows) {
    const pts = (monthlyRows || []).slice(0, 6).reverse();
    if (!pts.length) {
      return `<div style="padding:18px;text-align:center;color:var(--muted);font-size:12.5px;border:1px dashed var(--border);border-radius:8px;">Monthly Income vs Expense chart ke liye fee ya expense entries add karein.</div>`;
    }
    const maxVal = Math.max(1000, ...pts.map(p => Math.max(p.income, p.totalOut)));
    const W = 600, H = 170, padL = 52, padR = 16, padT = 16, padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const grpW = plotW / pts.length;
    const barW = Math.min(26, grpW * 0.3);

    return `
      <div style="border:1px solid var(--border);border-radius:8px;padding:12px;background:var(--surface);margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
          <div style="font-size:12.5px;font-weight:700;">6-Month Income vs Outflow (Fees vs Expenses + Payroll)</div>
          <div style="font-size:11px;color:var(--muted);display:flex;gap:12px;">
            <span><b style="color:var(--success);">■</b> Fee Income</span>
            <span><b style="color:var(--danger);">■</b> Expenses + Salary</span>
          </div>
        </div>
        <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;">
          ${[0, 0.5, 1].map(f => {
            const y = padT + plotH * (1 - f);
            const v = Math.round(maxVal * f);
            return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border)" stroke-dasharray="${f === 0 ? '' : '3 3'}" />
              <text x="${padL - 6}" y="${y + 3}" text-anchor="end" font-size="9.5" fill="var(--muted)">₹${v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v}</text>`;
          }).join("")}
          ${pts.map((p, i) => {
            const cx = padL + grpW * i + grpW / 2;
            const hInc = (p.income / maxVal) * plotH;
            const hOut = (p.totalOut / maxVal) * plotH;
            return `
              <rect x="${(cx - barW - 2).toFixed(1)}" y="${(padT + plotH - hInc).toFixed(1)}" width="${barW.toFixed(1)}" height="${hInc.toFixed(1)}" rx="3" fill="var(--success)" />
              <rect x="${(cx + 2).toFixed(1)}" y="${(padT + plotH - hOut).toFixed(1)}" width="${barW.toFixed(1)}" height="${hOut.toFixed(1)}" rx="3" fill="var(--danger)" />
              <text x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="9.5" fill="var(--muted)">${EduSaaS.esc(p.month)}</text>
            `;
          }).join("")}
        </svg>
      </div>
    `;
  },

  exportPnlCSV() {
    const r = this.computePnlReport(EduSaaS, this.pnlPeriod);
    if (!r.monthlyRows.length) return EduSaaS.toast("Export karne ke liye P&L data nahi hai");
    EduSaaS.downloadCSV(
      `profit_loss_report_${EduSaaS.today()}.csv`,
      ["Month", "Fee Income (₹)", "Operating Expenses (₹)", "Teacher Salary (₹)", "Total Outflow (₹)", "Net Profit (₹)", "Margin %"],
      r.monthlyRows.map(m => [m.month, m.income, m.expense, m.salary, m.totalOut, m.profit, m.margin + "%"])
    );
  },

  printPnlReport() {
    const r = this.computePnlReport(EduSaaS, this.pnlPeriod);
    const m = EduSaaS.tenantMeta || {};
    EduSaaS.printA4(`
      <div style="font-family:'DM Sans',Arial,sans-serif;color:#0f172a;padding:18px;border:1.5px solid #0f172a;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px;">
          <div>
            <h1 style="margin:0;font-size:20px;text-transform:uppercase;">${EduSaaS.esc(m.name || "COACHING INSTITUTE")}</h1>
            <div style="font-size:12px;color:#475569;">Financial Profit &amp; Loss + Batch Revenue Report (${this.pnlPeriod === "ALL" ? "All Time" : this.pnlPeriod})</div>
          </div>
          <div style="text-align:right;font-size:11.5px;">Generated: <b>${EduSaaS.formatDMY(EduSaaS.today())}</b></div>
        </div>
        <table style="width:100%;border-collapse:collapse;margin-bottom:16px;font-size:12.5px;">
          <tr style="background:#f1f5f9;">
            <th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">Fee Income</th>
            <th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">Operating Expenses</th>
            <th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">Teacher Payroll</th>
            <th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">Net Profit</th>
            <th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">Margin</th>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px;font-weight:700;color:#15803d;">₹${r.periodIncome.toLocaleString("en-IN")}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;color:#b91c1c;">₹${r.periodOpExp.toLocaleString("en-IN")}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;color:#b91c1c;">₹${r.periodSalary.toLocaleString("en-IN")}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;font-weight:700;color:${r.periodProfit >= 0 ? '#1d4ed8' : '#b91c1c'};">₹${r.periodProfit.toLocaleString("en-IN")}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;font-weight:700;">${r.periodMargin}%</td>
          </tr>
        </table>
        <h3 style="font-size:14px;margin:12px 0 6px;">1. Month-wise Profit &amp; Loss Breakdown</h3>
        <table style="width:100%;border-collapse:collapse;margin-bottom:16px;font-size:12px;">
          <tr style="background:#f8fafc;">
            <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Month</th>
            <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Fee Income</th>
            <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Expenses</th>
            <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Salary</th>
            <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Net Profit</th>
          </tr>
          ${r.monthlyRows.map(x => `<tr>
            <td style="border:1px solid #cbd5e1;padding:6px;"><b>${EduSaaS.esc(x.month)}</b></td>
            <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">₹${x.income.toLocaleString("en-IN")}</td>
            <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">₹${x.expense.toLocaleString("en-IN")}</td>
            <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">₹${x.salary.toLocaleString("en-IN")}</td>
            <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;font-weight:700;">₹${x.profit.toLocaleString("en-IN")} (${x.margin}%)</td>
          </tr>`).join("")}
        </table>
        <h3 style="font-size:14px;margin:12px 0 6px;">2. Batch-wise Revenue &amp; Collection Efficiency</h3>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <tr style="background:#f8fafc;">
            <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">Batch</th>
            <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Students</th>
            <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Net Fee</th>
            <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Collected</th>
            <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Pending Due</th>
          </tr>
          ${r.batchRows.map(b => `<tr>
            <td style="border:1px solid #cbd5e1;padding:6px;"><b>${EduSaaS.esc(b.batch)}</b></td>
            <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${b.students}</td>
            <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">₹${b.netFee.toLocaleString("en-IN")}</td>
            <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;font-weight:700;">₹${b.collected.toLocaleString("en-IN")} (${b.pct}%)</td>
            <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">₹${b.due.toLocaleString("en-IN")}</td>
          </tr>`).join("")}
        </table>
      </div>
    `);
  }
};

/* =========================================================================
   REGISTER MODULE 2: ADMISSION ENQUIRIES CRM
   ========================================================================= */
EduSaaS.registerModule({
  id: "enquiries",
  title: "Admission Enquiries",
  shortTitle: "Leads",
  icon: "support_agent",
  featureKey: "enquiry_crm",
  order: 2,
  render(el, app) {
    const all = Object.values(app.data.enquiries || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const courses = Object.values(app.data.courses || {});
    const fStatus = BizExamMod.enqStatusFilter;
    const fCounselor = BizExamMod.enqCounselorFilter || "ALL";
    const q = (BizExamMod.enqSearch || "").toLowerCase();

    const hotCnt = all.filter(e => (e.status || "Hot Lead") === "Hot Lead").length;
    const demoCnt = all.filter(e => e.status === "Demo Done").length;
    const convCnt = all.filter(e => e.status === "Converted").length;
    const convRate = all.length > 0 ? Math.round((convCnt / all.length) * 100) : 0;
    const todayIso = app.today();
    const next7Iso = BizExamMod._shiftDaysIso(7);
    const followTodayCnt = all.filter(e => e.followUpDate && e.followUpDate <= todayIso && e.status !== "Converted" && e.status !== "Closed").length;
    const followNext7Cnt = all.filter(e => e.followUpDate && e.followUpDate > todayIso && e.followUpDate <= next7Iso && e.status !== "Converted" && e.status !== "Closed").length;

    const counselorSet = new Set(["Owner Admin"]);
    Object.values(app.data.staff || {}).forEach(s => { if (s.name) counselorSet.add(s.name); });
    all.forEach(e => { if (e.assignedTo) counselorSet.add(e.assignedTo); });
    const counselors = Array.from(counselorSet);

    // Counselor-wise conversion summary
    const counselorStats = {};
    all.forEach(e => {
      const cName = e.assignedTo || "Owner Admin";
      if (!counselorStats[cName]) counselorStats[cName] = { name: cName, total: 0, converted: 0, dueToday: 0 };
      counselorStats[cName].total++;
      if (e.status === "Converted") counselorStats[cName].converted++;
      if (e.followUpDate && e.followUpDate <= todayIso && e.status !== "Converted" && e.status !== "Closed") counselorStats[cName].dueToday++;
    });
    const counselorRows = Object.values(counselorStats).sort((a, b) => b.converted - a.converted || b.total - a.total);

    const list = all.filter(e => {
      const st = e.status || "Hot Lead";
      const okSt = fStatus === "All"
        ? true
        : fStatus === "TODAY_FOLLOWUP"
          ? (e.followUpDate && e.followUpDate <= todayIso && st !== "Converted" && st !== "Closed")
          : fStatus === "NEXT7_FOLLOWUP"
            ? (e.followUpDate && e.followUpDate > todayIso && e.followUpDate <= next7Iso && st !== "Converted" && st !== "Closed")
            : st === fStatus;
      const okC = fCounselor === "ALL" || (e.assignedTo || "Owner Admin") === fCounselor;
      const okQ = !q || (e.name || "").toLowerCase().includes(q) || (e.mobile || "").includes(q) || (e.course || "").toLowerCase().includes(q);
      return okSt && okC && okQ;
    });

    el.innerHTML = `
      <div class="kpi-grid" style="margin-bottom:14px;">
        <div class="kpi-card"><div class="kpi-label">Total Leads</div><div class="kpi-val" style="font-variant-numeric:tabular-nums;">${all.length}</div><div style="font-size:11px;color:var(--muted);">Hot ${hotCnt} · Demo ${demoCnt}</div></div>
        <div class="kpi-card"><div class="kpi-label">Calls Due / Overdue Today</div><div class="kpi-val" style="color:${followTodayCnt > 0 ? 'var(--danger)' : 'var(--success)'};font-variant-numeric:tabular-nums;">${followTodayCnt}</div><div style="font-size:11px;color:var(--muted);">${followTodayCnt > 0 ? 'Action needed today' : 'All caught up'}</div></div>
        <div class="kpi-card"><div class="kpi-label">Upcoming (Next 7 Days)</div><div class="kpi-val" style="color:#d97706;font-variant-numeric:tabular-nums;">${followNext7Cnt}</div><div style="font-size:11px;color:var(--muted);">Scheduled callbacks</div></div>
        <div class="kpi-card"><div class="kpi-label">Admission Conversion</div><div class="kpi-val" style="color:var(--success);font-variant-numeric:tabular-nums;">${convRate}%</div><div style="font-size:11px;color:var(--muted);">${convCnt} of ${all.length} admitted</div></div>
      </div>

      ${followTodayCnt > 0 ? `
        <div class="yn-callout yn-callout-danger" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
          <div style="font-size:12.5px;">
            <b>Today's Call Reminder:</b> ${followTodayCnt} lead(s) have follow-ups due today or overdue.
          </div>
          <button class="btn btn-danger btn-sm" onclick="BizExamMod.enqStatusFilter='TODAY_FOLLOWUP';EduSaaS.renderAll()">Show Pending Calls (${followTodayCnt})</button>
        </div>
      ` : ""}

      <div class="card">
        <div class="card-header">
          <div class="card-title">Admission Enquiry, Follow-up Schedule &amp; Conversion Tracker</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <button class="btn btn-primary btn-sm" onclick="BizExamMod.openShareAdmissionModal()">Share Online Form &amp; QR</button>
            <button class="btn btn-outline btn-sm" onclick="BizExamMod.exportEnquiriesCSV()">Export CSV</button>
          </div>
        </div>
        <div class="toolbar">
          <input class="input" id="eqName" placeholder="Student Name *" />
          <input class="input" id="eqMob" placeholder="Mobile Number *" />
          <input class="input" id="eqCourse" list="eqCourseList" placeholder="Interested Course" />
          <datalist id="eqCourseList">${courses.map(c => `<option value="${app.esc(c.name)}"></option>`).join("")}</datalist>
          <select id="eqCounselor" title="Assign Counselor">
            ${counselors.map(nm => `<option value="${app.esc(nm)}">${app.esc(nm)}</option>`).join("")}
          </select>
          <input type="date" class="input" id="eqFollowDate" title="Next Follow-up Date" value="${BizExamMod._shiftDaysIso(1)}" />
          <input class="input" id="eqNote" placeholder="Follow-up Note (Optional)" />
          <button class="btn btn-primary" onclick="BizExamMod.addEnquiry()">+ Add Lead</button>
        </div>
        <div class="toolbar">
          <input class="input" style="max-width:240px;" placeholder="Search leads..." value="${app.esc(BizExamMod.enqSearch)}" oninput="BizExamMod.enqSearch=this.value;EduSaaS.renderAll();" />
          <select style="max-width:230px;" onchange="BizExamMod.enqStatusFilter=this.value;EduSaaS.renderAll();">
            <option value="All" ${fStatus === "All" ? "selected" : ""}>All Status (${all.length})</option>
            <option value="TODAY_FOLLOWUP" ${fStatus === "TODAY_FOLLOWUP" ? "selected" : ""}>Due / Overdue Today (${followTodayCnt})</option>
            <option value="NEXT7_FOLLOWUP" ${fStatus === "NEXT7_FOLLOWUP" ? "selected" : ""}>Next 7 Days Calls (${followNext7Cnt})</option>
            <option value="Hot Lead" ${fStatus === "Hot Lead" ? "selected" : ""}>Hot Lead</option>
            <option value="Demo Done" ${fStatus === "Demo Done" ? "selected" : ""}>Demo Done</option>
            <option value="Converted" ${fStatus === "Converted" ? "selected" : ""}>Converted</option>
            <option value="Closed" ${fStatus === "Closed" ? "selected" : ""}>Closed</option>
          </select>
          <select style="max-width:200px;" onchange="BizExamMod.enqCounselorFilter=this.value;EduSaaS.renderAll();">
            <option value="ALL">All Counselors</option>
            ${counselors.map(nm => `<option value="${app.esc(nm)}" ${fCounselor === nm ? "selected" : ""}>${app.esc(nm)}</option>`).join("")}
          </select>
        </div>
        <div class="table-wrap erp-desk-table"><table>
          <thead><tr><th>Date &amp; Follow-up</th><th>Student &amp; Counselor</th><th>Mobile</th><th>Course &amp; Call Notes</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>${list.map(e => {
            const st = e.status || "Hot Lead";
            const hist = Array.isArray(e.followUpHistory) ? e.followUpHistory : Object.values(e.followUpHistory || {});
            const isOver = e.followUpDate && e.followUpDate <= todayIso && st !== "Converted" && st !== "Closed";
            const waText = encodeURIComponent(`Namaste ${e.name}, ${app.tenantMeta.name || "humare institute"} me ${e.course || "aapke course"} ke new batch ki jankari ke liye call/message karein.`);
            const waUrl = `https://wa.me/91${app.esc((e.mobile || '').replace(/\D/g, '').slice(-10))}?text=${waText}`;
            return `<tr>
              <td style="font-variant-numeric:tabular-nums;">
                ${app.formatDMY(e.date)}
                ${e.source === "Online Form" ? `<div style="font-size:11px;color:var(--primary);font-weight:600;">Online Form</div>` : ""}
                ${e.followUpDate && st !== "Converted" && st !== "Closed" ? `<div style="font-size:11px;margin-top:2px;font-weight:700;color:${isOver ? 'var(--danger)' : 'var(--warning)'};">${isOver ? 'Overdue/Today · ' : 'Call · '}${app.formatDMY(e.followUpDate)}</div>` : ""}
              </td>
              <td>
                <b>${app.esc(e.name)}</b>
                <div style="font-size:11px;color:var(--muted);">Counselor: ${app.esc(e.assignedTo || "Owner Admin")}${hist.length ? ` · ${hist.length} call(s)` : ""}</div>
              </td>
              <td style="font-variant-numeric:tabular-nums;">${app.esc(e.mobile)}</td>
              <td>${app.esc(e.course || "-")}${e.note ? `<div style="font-size:11px;color:var(--muted);">${app.esc(e.note)}</div>` : ""}</td>
              <td>
                <select class="input" style="padding:4px 8px;font-size:12px;width:auto;" onchange="BizExamMod.updateEnquiryStatus('${e.id}', this.value)">
                  ${["Hot Lead", "Demo Done", "Converted", "Closed"].map(opt => `<option value="${opt}" ${st === opt ? "selected" : ""}>${opt}</option>`).join("")}
                </select>
              </td>
              <td style="white-space:nowrap;">
                <div class="row-act-wrap">
                  <button class="btn btn-primary btn-sm" onclick="BizExamMod.openEnquiryFollowUpModal('${e.id}')">Log Call</button>
                  <button type="button" class="row-menu-btn" onclick="EduSaaS.toggleRowMenu(this, event)" aria-label="More lead actions">
                    <span class="material-icons-round" style="font-size:18px;">more_vert</span>
                  </button>
                  <div class="row-menu-pop">
                    ${st !== "Converted" ? `<button type="button" class="row-menu-item" onclick="BizExamMod.convertEnquiryToStudent('${e.id}')"><span class="material-icons-round" style="font-size:16px;">person_add</span>Admit to Student →</button>` : `<div class="row-menu-item" style="color:var(--success);cursor:default;"><span class="material-icons-round" style="font-size:16px;">verified</span>Already Admitted</div>`}
                    <a class="row-menu-item" target="_blank" rel="noopener" href="${waUrl}"><span class="material-icons-round" style="font-size:16px;">chat</span>WhatsApp Lead</a>
                    <button type="button" class="row-menu-item danger" onclick="BizExamMod.confirmDeleteNode('enquiries','${e.id}','${app.esc(e.name).replace(/'/g, "")}')"><span class="material-icons-round" style="font-size:16px;">delete</span>Delete Lead</button>
                  </div>
                </div>
              </td>
            </tr>`;
          }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No enquiries found.</td></tr>`}</tbody>
        </table></div>

        <div class="erp-mob-cards">
          ${list.map(e => {
            const st = e.status || "Hot Lead";
            const hist = Array.isArray(e.followUpHistory) ? e.followUpHistory : Object.values(e.followUpHistory || {});
            const isOver = e.followUpDate && e.followUpDate <= todayIso && st !== "Converted" && st !== "Closed";
            const waText = encodeURIComponent(`Namaste ${e.name}, ${app.tenantMeta.name || "humare institute"} me ${e.course || "aapke course"} ke new batch ki jankari ke liye call/message karein.`);
            const waUrl = `https://wa.me/91${app.esc((e.mobile || '').replace(/\D/g, '').slice(-10))}?text=${waText}`;
            return `
              <div class="erp-mcard">
                <div class="erp-mcard-head">
                  <div>
                    <div class="erp-mcard-title">${app.esc(e.name)}</div>
                    <div class="erp-mcard-sub">${app.esc(e.mobile)} • ${app.esc(e.course || '-')}</div>
                    <div class="erp-mcard-sub">Counselor: ${app.esc(e.assignedTo || "Owner Admin")}${hist.length ? ` • ${hist.length} call(s)` : ""}</div>
                  </div>
                  <select class="input" style="padding:4px 8px;font-size:11.5px;width:auto;min-height:34px;" onchange="BizExamMod.updateEnquiryStatus('${e.id}', this.value)">
                    ${["Hot Lead", "Demo Done", "Converted", "Closed"].map(opt => `<option value="${opt}" ${st === opt ? "selected" : ""}>${opt}</option>`).join("")}
                  </select>
                </div>
                ${e.note || (e.followUpDate && st !== "Converted" && st !== "Closed") ? `
                  <div style="font-size:12px;color:var(--muted);padding-top:6px;border-top:1px solid var(--border);display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                    <span>${app.esc(e.note || "No call note yet")}</span>
                    ${e.followUpDate && st !== "Converted" && st !== "Closed" ? `<b style="color:${isOver ? 'var(--danger)' : 'var(--warning)'};">${isOver ? 'Due/Today: ' : 'Call: '}${app.formatDMY(e.followUpDate)}</b>` : ""}
                  </div>
                ` : ""}
                <div class="erp-mcard-acts">
                  <button class="btn btn-primary btn-sm" onclick="BizExamMod.openEnquiryFollowUpModal('${e.id}')">Log Call</button>
                  ${st !== "Converted" ? `<button class="btn btn-outline btn-sm" onclick="BizExamMod.convertEnquiryToStudent('${e.id}')">Admit →</button>` : ""}
                  <a class="btn btn-success btn-sm" target="_blank" rel="noopener" href="${waUrl}">WhatsApp</a>
                </div>
              </div>
            `;
          }).join("") || `<div class="erp-mcard" style="text-align:center;color:var(--muted);">No enquiries found.</div>`}
        </div>
      </div>

      ${counselorRows.length > 0 ? `
        <div class="card">
          <div class="card-header"><div class="card-title">Counselor-wise Lead Conversion Performance</div></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Counselor</th><th>Total Leads</th><th>Converted</th><th>Pending Calls Today</th><th>Conversion %</th></tr></thead>
            <tbody>${counselorRows.map(c => {
              const rate = c.total > 0 ? Math.round((c.converted / c.total) * 100) : 0;
              return `<tr>
                <td><b>${app.esc(c.name)}</b></td>
                <td style="font-variant-numeric:tabular-nums;">${c.total}</td>
                <td style="font-variant-numeric:tabular-nums;color:#16a34a;font-weight:700;">${c.converted}</td>
                <td style="font-variant-numeric:tabular-nums;color:${c.dueToday > 0 ? '#dc2626' : 'var(--muted)'};font-weight:700;">${c.dueToday}</td>
                <td style="font-variant-numeric:tabular-nums;font-weight:700;">${rate}%</td>
              </tr>`;
            }).join("")}</tbody>
          </table></div>
        </div>
      ` : ""}`;
  }
});

/* =========================================================================
   REGISTER MODULE 12: SSC STYLE ONLINE CBT EXAM ENGINE (SIMPLE & CLEAN)
   ========================================================================= */
EduSaaS.registerModule({
  id: "mcq",
  title: "SSC CBT Exam Panel",
  shortTitle: "CBT Exam",
  icon: "quiz",
  featureKey: "online_mcq",
  order: 12,
  render(el, app) {
    const tests = Object.values(app.data.mcqTests || {}).reverse();
    const attempts = app.data.examAttempts || {};
    if (!BizExamMod.cbtMonitorTestId && tests[0]) BizExamMod.cbtMonitorTestId = tests[0].id;

    const totalSubs = tests.reduce((acc, t) => acc + Object.keys(attempts[t.id] || {}).length, 0);
    const liveTests = tests.filter(t => {
      const b = BizExamMod._getExamScheduleBadge(t);
      return b.text === "Live Now" || b.text === "Upcoming";
    }).length;
    const pubResults = tests.filter(t => t.resultPublished === true).length;

    let mainBody = "";
    if (BizExamMod.cbtSubTab === "monitor") {
      const curTest = (app.data.mcqTests || {})[BizExamMod.cbtMonitorTestId];
      const monMap = (app.data.examMonitoring || {})[BizExamMod.cbtMonitorTestId] || {};
      const entries = Object.values(monMap);

      mainBody = `
        <div class="toolbar" style="align-items:center;">
          <select onchange="BizExamMod.cbtMonitorTestId=this.value;EduSaaS.renderAll()">
            ${tests.map(t => `<option value="${t.id}" ${t.id === BizExamMod.cbtMonitorTestId ? "selected" : ""}>${app.esc(t.title)} (${app.esc(BizExamMod._getExamScheduleBadge(t).text)})</option>`).join("") || `<option value="">No CBT Exams</option>`}
          </select>
          ${curTest ? `
            <button class="btn btn-success btn-sm" onclick="BizExamMod.confirmControlCbtExam('${curTest.id}','Live')">Resume / Live</button>
            <button class="btn btn-warning btn-sm" onclick="BizExamMod.confirmControlCbtExam('${curTest.id}','Paused')">Pause Exam</button>
            <button class="btn btn-danger btn-sm" onclick="BizExamMod.confirmControlCbtExam('${curTest.id}','Ended')">End Now</button>
            <button class="btn btn-outline btn-sm" onclick="BizExamMod.extendCbtExamTime('${curTest.id}', 10)">+10 Min Extend</button>
          ` : ""}
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Student</th><th>Live Status</th><th>Tab Switches</th><th>Started</th><th>Last Heartbeat</th></tr></thead>
          <tbody>${entries.map(m => `<tr>
            <td><b>${app.esc(m.studentName)}</b></td>
            <td><span class="badge ${m.status === "Submitted" ? "b-green" : m.status === "Paused" ? "b-yellow" : "b-blue"}">${app.esc(m.status || "Active")}</span></td>
            <td><span class="badge ${(m.tabSwitches || 0) >= 2 ? "b-red" : "b-gray"}">${m.tabSwitches || 0} Switches</span></td>
            <td>${m.startedAt ? new Date(m.startedAt).toLocaleTimeString() : "—"}</td>
            <td>${app.esc(m.lastSeen || "—")}</td>
          </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:24px;">Is CBT exam me abhi koi student live nahi hai.</td></tr>`}</tbody>
        </table></div>
      `;
    } else {
      const qTerm = (BizExamMod.cbtSearch || "").trim().toLowerCase();
      const filteredTests = tests.filter(t => {
        const badge = BizExamMod._getExamScheduleBadge(t);
        if (BizExamMod.cbtFilter === "live" && badge.text !== "Live Now" && badge.text !== "Upcoming") return false;
        if (BizExamMod.cbtFilter === "draft" && badge.text !== "Draft") return false;
        if (BizExamMod.cbtFilter === "ended" && badge.text !== "Ended" && badge.text !== "Schedule Ended") return false;
        if (qTerm && !`${t.title || ""} ${t.batch || ""}`.toLowerCase().includes(qTerm)) return false;
        return true;
      });

      mainBody = `
        <div class="toolbar" style="align-items:center;">
          <input class="input" style="flex:1;min-width:190px;" placeholder="Exam naam ya batch search karein..." value="${app.esc(BizExamMod.cbtSearch)}" oninput="BizExamMod.cbtSearch=this.value;EduSaaS.renderAll()" />
          <div class="seg-bar">
            <button class="seg-pill ${BizExamMod.cbtFilter === "all" ? "active" : ""}" onclick="BizExamMod.cbtFilter='all';EduSaaS.renderAll()">All (${tests.length})</button>
            <button class="seg-pill ${BizExamMod.cbtFilter === "live" ? "active" : ""}" onclick="BizExamMod.cbtFilter='live';EduSaaS.renderAll()">Live / Upcoming (${liveTests})</button>
            <button class="seg-pill ${BizExamMod.cbtFilter === "draft" ? "active" : ""}" onclick="BizExamMod.cbtFilter='draft';EduSaaS.renderAll()">Draft</button>
            <button class="seg-pill ${BizExamMod.cbtFilter === "ended" ? "active" : ""}" onclick="BizExamMod.cbtFilter='ended';EduSaaS.renderAll()">Ended</button>
          </div>
        </div>

        <div class="table-wrap"><table>
          <thead>
            <tr>
              <th>Exam &amp; Schedule</th>
              <th>Batch &amp; Marking</th>
              <th>Questions &amp; Attempts</th>
              <th>Status &amp; Result</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>${filteredTests.map(t => {
            const qCnt = Array.isArray(t.questions) ? t.questions.length : Object.keys(t.questions || {}).length;
            const pub = t.published !== false && t.status !== "Draft";
            const resPub = t.resultPublished === true;
            const subCnt = Object.keys(attempts[t.id] || {}).length;
            const statusObj = BizExamMod._getExamScheduleBadge(t);
            return `<tr>
              <td>
                <b>${app.esc(t.title)}</b>
                <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">
                  ${t.startAt ? `Start: ${app.esc(BizExamMod._formatSchedLabel(t.startAt))}` : "Start: Anytime"}
                  ${t.endAt ? ` · End: ${app.esc(BizExamMod._formatSchedLabel(t.endAt))}` : ""}
                </div>
              </td>
              <td>
                <div><b>${app.esc(t.batch || "All Batches")}</b></div>
                <div style="font-size:11.5px;color:var(--muted);">${t.durationMin || 60} min · +${t.defaultMarks ?? 2} / -${t.negativeMark || 0}</div>
              </td>
              <td>
                <b>${qCnt} Qs</b>
                <div style="font-size:11.5px;color:var(--muted);">${subCnt} Submitted</div>
              </td>
              <td>
                <span class="badge ${statusObj.cls}">${statusObj.text}</span>
                <div style="font-size:11px;font-weight:600;margin-top:3px;color:${resPub ? "var(--success)" : "var(--muted)"};">
                  ${resPub ? "Result Published" : "Result Hidden"}
                </div>
              </td>
              <td>
                <div class="exam-row-acts">
                  <button class="btn btn-primary btn-sm" onclick="BizExamMod.openAddQuestionModal('${t.id}','manual')">Questions</button>
                  <button class="btn ${pub ? "btn-outline" : "btn-success"} btn-sm" onclick="BizExamMod.toggleMcqPublish('${t.id}', ${pub})">${pub ? "Unpublish" : "Publish"}</button>
                  <select class="exam-more-sel" aria-label="More Exam Actions" onchange="BizExamMod.handleCbtRowAction('${t.id}', this.value, this)">
                    <option value="">More ▾</option>
                    <option value="json">JSON Bulk Import</option>
                    <option value="edit">Edit / Schedule</option>
                    <option value="result">${resPub ? "Hide Result" : "Publish Result"}</option>
                    <option value="rank">Rank & Merit (${subCnt})</option>
                    <option value="monitor">Live Monitor</option>
                    <option value="paper">Print A4 Paper</option>
                    <option value="delete">Delete Exam</option>
                  </select>
                </div>
              </td>
            </tr>`;
          }).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:26px;">Is filter me koi CBT exam nahi mila.</td></tr>`}</tbody>
        </table></div>
      `;
    }

    el.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Total CBT Exams</div><div class="kpi-val">${tests.length}</div></div>
        <div class="kpi-card"><div class="kpi-label">Live / Scheduled</div><div class="kpi-val" style="color:var(--primary);">${liveTests}</div></div>
        <div class="kpi-card"><div class="kpi-label">Total Submissions</div><div class="kpi-val" style="color:var(--success);">${totalSubs}</div></div>
        <div class="kpi-card"><div class="kpi-label">Published Results</div><div class="kpi-val" style="color:var(--purple);">${pubResults}</div></div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">SSC Style CBT Examination Manager</div>
            <div style="font-size:12px;color:var(--muted);margin-top:2px;">
              Exam schedule, Question Bank, Live Proctoring aur Result Publish control ek hi jagah
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn ${BizExamMod.cbtSubTab === "exams" ? "btn-primary" : "btn-outline"} btn-sm" onclick="BizExamMod.cbtSubTab='exams';EduSaaS.renderAll()">Exams List</button>
            <button class="btn ${BizExamMod.cbtSubTab === "monitor" ? "btn-primary" : "btn-outline"} btn-sm" onclick="BizExamMod.cbtSubTab='monitor';EduSaaS.renderAll()">Live Monitor</button>
            <button class="btn btn-success btn-sm" onclick="BizExamMod.openCreateMcqModal()">+ Create CBT Exam</button>
          </div>
        </div>
        ${mainBody}
      </div>
    `;
  }
});

/* =========================================================================
   REGISTER MODULE 15: EXPENSES & TEACHER PAYROLL
   ========================================================================= */
EduSaaS.registerModule({
  id: "expenses",
  title: "Expenses & Payroll",
  shortTitle: "Expenses",
  icon: "account_balance_wallet",
  featureKey: "expense_payroll",
  order: 15,
  render(el, app) {
    const tab = BizExamMod.expSubTab;
    const allExps = Object.values(app.data.expenses || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const totalExp = allExps.reduce((s, x) => s + Number(x.amount || 0), 0);
    const totalFee = Object.values(app.data.feePayments || {}).filter(p => p.status === "Paid").reduce((s, p) => s + Number(p.amount || 0), 0);
    const netProfit = totalFee - totalExp;

    let bodyHtml = "";

    if (tab === "expenses") {
      const cat = BizExamMod.expCatFilter;
      const filtered = allExps.filter(x => cat === "All" || x.category === cat);
      bodyHtml = `
        <div class="kpi-grid" style="margin-bottom:14px;">
          <div class="kpi-card"><div class="kpi-label">Total Fee Income</div><div class="kpi-val" style="color:var(--success);">₹${totalFee}</div></div>
          <div class="kpi-card"><div class="kpi-label">Total Expenses</div><div class="kpi-val" style="color:var(--danger);">₹${totalExp}</div></div>
          <div class="kpi-card"><div class="kpi-label">Net Profit / Balance</div><div class="kpi-val" style="color:${netProfit >= 0 ? "var(--primary)" : "var(--danger)"};">₹${netProfit}</div></div>
        </div>
        <div class="card">
          <div class="card-header">
            <div class="card-title">Coaching Expenses Ledger</div>
            <button class="btn btn-outline btn-sm" onclick="BizExamMod.exportExpensesCSV()">Export CSV</button>
          </div>
          <div class="toolbar">
            <input class="input" id="exTitle" placeholder="Expense Title (Rent / Bill / Printing)" />
            <select id="exCat">
              <option value="Teacher Salary">Teacher Salary</option>
              <option value="Room Rent">Room Rent</option>
              <option value="Electricity & Internet">Electricity & Internet</option>
              <option value="Printing & Stationery">Printing & Stationery</option>
              <option value="Marketing & Ads">Marketing & Ads</option>
              <option value="Other">Other</option>
            </select>
            <input type="number" class="input" id="exAmt" placeholder="Amount ₹" />
            <button class="btn btn-primary" onclick="BizExamMod.addExpense()">+ Add Expense</button>
          </div>
          <div class="toolbar">
            <select style="max-width:220px;" onchange="BizExamMod.expCatFilter=this.value;EduSaaS.renderAll();">
              <option value="All" ${cat === "All" ? "selected" : ""}>All Categories (${allExps.length})</option>
              ${["Teacher Salary", "Room Rent", "Electricity & Internet", "Printing & Stationery", "Marketing & Ads", "Other"].map(c => `<option value="${c}" ${cat === c ? "selected" : ""}>${c}</option>`).join("")}
            </select>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Date</th><th>Title</th><th>Category</th><th>Amount</th><th>Action</th></tr></thead>
            <tbody>${filtered.map(x => `
              <tr>
                <td>${app.formatDMY(x.date)}</td>
                <td><b>${app.esc(x.title)}</b></td>
                <td><span class="badge b-gray">${app.esc(x.category)}</span></td>
                <td style="color:var(--danger);font-weight:700;">₹${x.amount}</td>
                <td><button class="btn btn-danger btn-sm" onclick="BizExamMod.confirmDeleteNode('expenses','${x.id}','${app.esc(x.title).replace(/'/g, "")}')">Delete</button></td>
              </tr>
            `).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">No expenses recorded yet.</td></tr>`}</tbody>
          </table></div>
        </div>`;
    } else {
      const month = BizExamMod.payrollMonth;
      const teachers = Object.values(app.data.teachers || {}).filter(t => t.status !== "Inactive");
      const salPays = Object.values(app.data.salaryPayments || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0));
      const paidMap = {};
      salPays.forEach(p => { if (p.month === month) paidMap[p.teacherId] = p; });

      bodyHtml = `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Monthly Teacher Salary / Payroll Manager</div>
            <div style="display:flex;align-items:center;gap:8px;">
              <label style="font-size:12px;font-weight:600;">Month:</label>
              <input type="month" class="input" style="width:auto;" value="${app.esc(month)}" onchange="BizExamMod.payrollMonth=this.value;EduSaaS.renderAll();" />
            </div>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Teacher</th><th>Subject</th><th>Present (${app.esc(month)})</th><th>Monthly Salary</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>${teachers.map(t => {
              const pDays = BizExamMod.countTeacherPresentDays(t.id, month);
              const paidRec = paidMap[t.id];
              return `<tr>
                <td><b>${app.esc(t.name)}</b><br/><span style="font-size:11px;color:var(--muted);">${app.esc(t.mobile || "")}</span></td>
                <td>${app.esc(t.subject || "-")}</td>
                <td><span class="badge b-blue">${pDays} Days</span></td>
                <td><b>₹${Number(t.monthlySalary || 0)}</b></td>
                <td>${paidRec ? `<span class="badge b-green">Paid ₹${paidRec.netAmount}</span>` : `<span class="badge b-yellow">Pending</span>`}</td>
                <td style="display:flex;gap:6px;">
                  ${paidRec
                    ? `<button class="btn btn-outline btn-sm" onclick="BizExamMod.printSalarySlip('${paidRec.id}')">Print Slip</button>`
                    : `<button class="btn btn-success btn-sm" onclick="BizExamMod.openPaySalaryModal('${t.id}')">Pay Salary</button>`}
                </td>
              </tr>`;
            }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No active teachers found. Teachers tab me Monthly Salary set karein.</td></tr>`}</tbody>
          </table></div>
        </div>
        <div class="card">
          <div class="card-header"><div class="card-title">Salary Payment History (${salPays.length})</div></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Date</th><th>Month</th><th>Teacher</th><th>Mode</th><th>Net Paid</th><th>Action</th></tr></thead>
            <tbody>${salPays.map(p => `
              <tr>
                <td>${app.formatDMY(p.date)}</td>
                <td><span class="badge b-blue">${app.esc(p.month)}</span></td>
                <td><b>${app.esc(p.teacherName)}</b></td>
                <td>${app.esc(p.mode || "Cash")}</td>
                <td style="font-weight:700;color:var(--success);">₹${p.netAmount}</td>
                <td><button class="btn btn-outline btn-sm" onclick="BizExamMod.printSalarySlip('${p.id}')">Salary Slip</button></td>
              </tr>
            `).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">Abhi koi salary payment record nahi hai.</td></tr>`}</tbody>
          </table></div>
        </div>`;
    }

    if (tab === "pnl") {
      const r = BizExamMod.computePnlReport(app, BizExamMod.pnlPeriod);
      bodyHtml = `
        <div class="card">
          <div class="card-header">
            <div class="card-title">Profit &amp; Loss Statement &amp; Batch-wise Revenue</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
              <select class="input" style="width:auto;padding:5px 10px;font-size:12px;" onchange="BizExamMod.pnlPeriod=this.value;EduSaaS.renderAll()">
                <option value="ALL" ${BizExamMod.pnlPeriod === "ALL" ? "selected" : ""}>All Time</option>
                ${r.availableMonths.map(ym => `<option value="${app.esc(ym)}" ${BizExamMod.pnlPeriod === ym ? "selected" : ""}>${app.esc(ym)}</option>`).join("")}
              </select>
              <button class="btn btn-outline btn-sm" onclick="BizExamMod.exportPnlCSV()">Export CSV</button>
              <button class="btn btn-primary btn-sm" onclick="BizExamMod.printPnlReport()">Print / Save PDF</button>
            </div>
          </div>

          <div class="kpi-grid" style="margin-bottom:14px;">
            <div class="kpi-card"><div class="kpi-label">Fee Collection Income</div><div class="kpi-val" style="color:var(--success);font-variant-numeric:tabular-nums;">₹${r.periodIncome.toLocaleString("en-IN")}</div></div>
            <div class="kpi-card"><div class="kpi-label">Expenses + Payroll</div><div class="kpi-val" style="color:var(--danger);font-variant-numeric:tabular-nums;">₹${r.periodOutflow.toLocaleString("en-IN")}</div><div style="font-size:11px;color:var(--muted);">Ops ₹${r.periodOpExp.toLocaleString("en-IN")} · Sal ₹${r.periodSalary.toLocaleString("en-IN")}</div></div>
            <div class="kpi-card"><div class="kpi-label">Net Profit / Loss</div><div class="kpi-val" style="color:${r.periodProfit >= 0 ? 'var(--primary)' : 'var(--danger)'};font-variant-numeric:tabular-nums;">₹${r.periodProfit.toLocaleString("en-IN")}</div></div>
            <div class="kpi-card"><div class="kpi-label">Profit Margin</div><div class="kpi-val" style="color:${r.periodMargin >= 0 ? '#16a34a' : '#dc2626'};font-variant-numeric:tabular-nums;">${r.periodMargin}%</div></div>
          </div>

          ${BizExamMod._buildPnlBarChartSvg(r.monthlyRows)}

          <div style="font-size:13px;font-weight:700;margin-bottom:8px;">Month-wise Financial Summary</div>
          <div class="table-wrap" style="margin-bottom:18px;"><table>
            <thead><tr><th>Month</th><th>Fee Income</th><th>Operating Exp.</th><th>Teacher Salary</th><th>Net Profit</th><th>Margin %</th></tr></thead>
            <tbody>${r.monthlyRows.map(m => `<tr>
              <td style="font-variant-numeric:tabular-nums;"><b>${app.esc(m.month)}</b></td>
              <td style="font-variant-numeric:tabular-nums;color:#16a34a;font-weight:700;">₹${m.income.toLocaleString("en-IN")}</td>
              <td style="font-variant-numeric:tabular-nums;">₹${m.expense.toLocaleString("en-IN")}</td>
              <td style="font-variant-numeric:tabular-nums;">₹${m.salary.toLocaleString("en-IN")}</td>
              <td style="font-variant-numeric:tabular-nums;font-weight:700;color:${m.profit >= 0 ? '#2563eb' : '#dc2626'};">₹${m.profit.toLocaleString("en-IN")}</td>
              <td style="font-variant-numeric:tabular-nums;font-weight:700;">${m.margin}%</td>
            </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No monthly financial records yet.</td></tr>`}</tbody>
          </table></div>

          <div style="font-size:13px;font-weight:700;margin-bottom:8px;">Batch-wise Revenue &amp; Fee Collection Efficiency</div>
          <div class="table-wrap"><table>
            <thead><tr><th>Batch</th><th>Active Students</th><th>Total Net Fee</th><th>Collected</th><th>Pending Due</th><th>Collection %</th></tr></thead>
            <tbody>${r.batchRows.map(b => `<tr>
              <td><b>${app.esc(b.batch)}</b></td>
              <td style="font-variant-numeric:tabular-nums;">${b.students}</td>
              <td style="font-variant-numeric:tabular-nums;">₹${b.netFee.toLocaleString("en-IN")}</td>
              <td style="font-variant-numeric:tabular-nums;color:#16a34a;font-weight:700;">₹${b.collected.toLocaleString("en-IN")}</td>
              <td style="font-variant-numeric:tabular-nums;color:${b.due > 0 ? '#dc2626' : 'var(--muted)'};font-weight:700;">₹${b.due.toLocaleString("en-IN")}</td>
              <td style="font-variant-numeric:tabular-nums;font-weight:700;color:${b.pct >= 75 ? '#16a34a' : '#d97706'};">${b.pct}%</td>
            </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No active batch revenue data yet.</td></tr>`}</tbody>
          </table></div>
        </div>
      `;
    }

    el.innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
        <button class="btn ${tab === "expenses" ? "btn-primary" : "btn-outline"} btn-sm" onclick="BizExamMod.expSubTab='expenses';EduSaaS.renderAll();">1. Coaching Expenses</button>
        <button class="btn ${tab === "payroll" ? "btn-primary" : "btn-outline"} btn-sm" onclick="BizExamMod.expSubTab='payroll';EduSaaS.renderAll();">2. Teacher Payroll</button>
        <button class="btn ${tab === "pnl" ? "btn-primary" : "btn-outline"} btn-sm" onclick="BizExamMod.expSubTab='pnl';EduSaaS.renderAll();">3. Profit &amp; Loss &amp; Batch Revenue</button>
      </div>
      ${bodyHtml}
    `;
  }
});

/* =========================================================================
   REGISTER MODULE 17: SETTINGS, OWNER PIN & SUBSCRIPTION SUPPORT
   ========================================================================= */
EduSaaS.registerModule({
  id: "settings",
  title: "Settings, Security & Plan",
  shortTitle: "Settings",
  icon: "settings",
  featureKey: null,
  order: 17,
  render(el, app) {
    const m = app.tenantMeta || {};
    const hasOwnerPwd = Boolean(app.data.settings && app.data.settings.ownerPasswordHash);
    const activeStu = Object.values(app.data.students || {}).filter(s => s.status === "Active").length;
    const limit = app.getStudentLimit();

    el.innerHTML = `
      <div class="card">
        <div class="card-header"><div class="card-title">1. Institute Profile & Brand Logo (Auto-applied to Receipts, ID Cards & Notices)</div></div>
        <div class="form-group">
          <label>Upload Institute Logo (Auto-compressed ~35KB)</label>
          <div style="display:flex;align-items:center;gap:12px;">
            ${m.logoUrl ? `<img src="${app.esc(m.logoUrl)}" style="width:54px;height:54px;border-radius:10px;object-fit:cover;border:1px solid var(--border);"/>` : ""}
            <input type="file" accept="image/*" class="input" onchange="BizExamMod.uploadLogo(this)" />
          </div>
        </div>
        <div class="form-grid">
          <div class="form-group"><label>Coaching Name *</label><input class="input" id="stCName" value="${app.esc(m.name || '')}" /></div>
          <div class="form-group"><label>City / Full Address</label><input class="input" id="stCCity" value="${app.esc(m.city || '')}" /></div>
          <div class="form-group"><label>Official Mobile</label><input class="input" id="stCMob" value="${app.esc(m.mobile || '')}" /></div>
          <div class="form-group"><label>Registered Owner Email (Login ID)</label><input class="input" value="${app.esc(m.email || '')}" disabled /></div>
        </div>
        <button class="btn btn-primary" onclick="BizExamMod.saveInstituteDetails()">Save Institute Details</button>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">2. Owner Login Password &amp; Email Login Sync</div>
          <span class="badge ${hasOwnerPwd ? "b-green" : "b-yellow"}">${hasOwnerPwd ? "Password Active" : "Email OTP Only"}</span>
        </div>
        <p style="font-size:12.5px;color:var(--muted);margin-bottom:12px;">
          Ab Owner, Staff, Teachers aur Students bina Tenant ID ke seedha apne <b>Email + Password</b> ya <b>Email OTP</b> se login kar sakte hain. Password hamesha encrypted hash me save hota hai.
        </p>
        <div class="toolbar" style="flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <input type="password" class="input" style="max-width:220px;" id="stOwnerPwd" placeholder="New Password (min 6 chars)" autocomplete="new-password" />
          <input type="password" class="input" style="max-width:220px;" id="stOwnerPwdConfirm" placeholder="Confirm Password" autocomplete="new-password" />
          <button class="btn btn-primary" onclick="BizExamMod.saveOwnerPassword()">${hasOwnerPwd ? "Update Owner Password" : "Set Owner Password"}</button>
        </div>
        <div style="padding-top:10px;border-top:1px dashed var(--border);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <span style="font-size:12px;color:var(--muted);">Agar kisi purane Staff, Teacher ya Student ka email login me show na ho, to 1-click sync chalayein:</span>
          <button class="btn btn-outline btn-sm" onclick="BizExamMod.syncEmailLoginDirectory()"><span class="material-icons-round" style="font-size:16px;">sync</span> Sync All Coaching Emails</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">3. Subscription Plan & Super Admin Support Ticket</div>
          <span class="badge ${app.isLocked() ? "b-red" : "b-green"}">${app.esc(m.status || "Active")}</span>
        </div>
        <div class="kpi-grid" style="margin-bottom:14px;">
          <div class="kpi-card"><div class="kpi-label">Active Plan</div><div class="kpi-val" style="font-size:18px;">${app.esc(m.planName || "Launch")}</div></div>
          <div class="kpi-card"><div class="kpi-label">Plan Expiry</div><div class="kpi-val" style="font-size:18px;">${app.formatDMY(m.expiry || "-")}</div></div>
          <div class="kpi-card"><div class="kpi-label">Student Capacity</div><div class="kpi-val" style="font-size:18px;">${activeStu} / ${limit}</div></div>
        </div>
        <div class="form-grid">
          <div class="form-group"><label>Ticket Subject (Renewal / Upgrade / Help) *</label><input class="input" id="supSubj" placeholder="Upgrade to Pro Plan / Renew Subscription / Support" /></div>
          <div class="form-group"><label>Priority</label>
            <select id="supPrio"><option value="Normal">Normal</option><option value="High">High (Urgent)</option></select>
          </div>
        </div>
        <div class="form-group"><label>Message for Super Admin *</label><textarea id="supMsg" rows="3" placeholder="Apni request ya payment reference details likhein..."></textarea></div>
        <button class="btn btn-primary" onclick="BizExamMod.submitSupportTicket()">Send Request to Super Admin</button>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">4. Coaching Data Backup &amp; Safe Restore (.json)</div>
          <span style="font-size:12px;color:var(--muted);font-weight:600;">Export &amp; Recovery</span>
        </div>
        <p style="font-size:12.5px;color:var(--muted);margin-bottom:12px;">
          Apne institute ke saare Students, Fees, EMI Plans, Receipts, Attendance, Exams, Question Bank aur Staff records ka complete backup download karein — ya zaroorat padne par safe preview ke sath wapas restore karein.
        </p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-outline" onclick="BizExamMod.downloadFullBackupJSON()"><span class="material-icons-round" style="font-size:17px;">download</span> Download Full Backup (.json)</button>
          <button class="btn btn-primary" onclick="BizExamMod.openRestoreBackupModal()"><span class="material-icons-round" style="font-size:17px;">restore</span> Restore from Backup (.json)</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">5. Public Institute Website, Result Portal &amp; Custom Domain</div>
          <span class="badge ${m.customDomain && m.customDomainStatus === 'Active' ? 'b-green' : 'b-blue'}">${m.customDomain ? app.esc(m.customDomain) + ' (' + app.esc(m.customDomainStatus || 'Active') + ')' : 'Standard URL Active'}</span>
        </div>
        <p style="font-size:12.5px;color:var(--muted);margin-bottom:12px;">
          Apne students aur parents ke sath direct portal links share karein. Online Admission form se aane wali enquiries seedha <b>Admission Enquiries</b> me save hoti hain.
        </p>
        ${(() => {
          const origin = location.origin;
          const tid = encodeURIComponent(m.id || app.session.tenantId || "");
          const links = [
            { lbl: "White-Label Institute Website & Online Admission", url: `${origin}/i/${tid}` },
            { lbl: "Public Result & Admit Card Portal (No Login)", url: `${origin}/results?t=${tid}` },
            { lbl: "Student App Direct Login Link", url: `${origin}/student-app/?t=${tid}` },
            { lbl: "Teacher App Direct Login Link", url: `${origin}/teacher-app/?t=${tid}` }
          ];
          return links.map(item => `
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:9px 11px;border:1px solid var(--border);border-radius:9px;margin-bottom:8px;background:var(--surface-2);">
              <div style="min-width:0;flex:1;">
                <div style="font-size:12px;font-weight:700;color:var(--text);">${item.lbl}</div>
                <div style="font-size:11.5px;color:var(--muted);font-family:monospace;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${app.esc(item.url)}</div>
              </div>
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn btn-outline btn-sm" onclick="navigator.clipboard&&navigator.clipboard.writeText('${app.esc(item.url)}').then(()=>EduSaaS.toast('Link copied!'))">Copy Link</button>
                <a class="btn btn-primary btn-sm" target="_blank" rel="noopener" href="${app.esc(item.url)}">Open</a>
              </div>
            </div>
          `).join("");
        })()}
        <div style="margin-top:12px;padding:12px;border:1px dashed var(--border);border-radius:10px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
          <div style="font-size:12.5px;color:var(--muted);line-height:1.55;">
            <b>Custom Domain Mapping (White-Label):</b> Apne coaching domain (e.g. <code>portal.yourcoaching.in</code>) ko CNAME <code>cname.vercel-dns.com</code> par point karke Super Admin se activate karwayein.
          </div>
          <button type="button" class="btn btn-outline btn-sm" onclick="EduSaaS.requestUpgrade('Custom Domain Mapping Setup')">Request Custom Domain</button>
        </div>
      </div>

      ${(() => {
        const hideScanMarks = Boolean(
          window.YouNexLiveMonitorUtils
            ? window.YouNexLiveMonitorUtils.isMarksPrivacyEnabled(app.data.settings)
            : (app.data.settings && app.data.settings.hideScanMarks === true)
        );
        return `
          <div class="card" id="settingsExamSection">
            <div class="card-header">
              <div class="card-title">6. Examination &amp; Scanner Privacy</div>
              <span class="badge ${hideScanMarks ? "b-blue" : "b-green"}">${hideScanMarks ? "Privacy ON · Marks Hidden" : "Marks Visible"}</span>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;padding:12px 14px;border:1px solid var(--border);border-radius:10px;background:var(--surface-2,#f8fafc);">
              <div style="min-width:0;flex:1;">
                <div style="font-size:13.5px;font-weight:800;color:var(--text);">Hide Student Marks in Scanner &amp; Live Monitor</div>
                <div style="font-size:12px;color:var(--muted);margin-top:3px;line-height:1.45;">
                  ON karne par OMR Scanner, Rapid Batch popup, Live Monitor table aur toasts me student score, right/wrong count aur marks hide rahenge (privacy ke liye). Saved results database me safe rahenge.
                </div>
              </div>
              <button
                id="stToggleHideMarksBtn"
                type="button"
                class="btn ${hideScanMarks ? "btn-primary" : "btn-outline"}"
                aria-pressed="${hideScanMarks ? "true" : "false"}"
                onclick="BizExamMod.toggleHideScanMarks()"
                style="min-width:148px;justify-content:center;flex-shrink:0;"
              >
                <span class="material-icons-round" style="font-size:17px;">${hideScanMarks ? "visibility_off" : "visibility"}</span>
                ${hideScanMarks ? "Hide Marks: ON" : "Hide Marks: OFF"}
              </button>
            </div>
          </div>
        `;
      })()}`;
  }
});
