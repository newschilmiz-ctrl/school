/* =========================================================================
   TEACHER APP MODULE 3: ONLINE EXAM SUITE PRO (CBT, ANTI-CHEAT, LIVE SYNC,
   DRAFT/SCHEDULE WINDOW, SEPARATE ANSWER KEYS & SUBJECTIVE COPY CHECKING)
   ========================================================================= */
window.TeaExamMod = {
  subTab: "exams", // exams | monitor | subjective | results
  activeTestId: "",
  searchQ: "",
  statusFilter: "all", // all | live | draft | ended
  lastSection: "General Awareness",
  editingQIdx: null,

  /* --- 1. CREATE / EDIT ONLINE CBT EXAM --- */
  openCreateTestModal(editTestId) {
    if (!TeacherApp.canWrite()) return;
    if (!TeacherApp.hasPerm("canCreateExam")) return TeacherApp.toast("Admin ne aapko Exam create karne ki permission nahi di hai.");
    const existing = editTestId ? (TeacherApp.data.mcqTests || {})[editTestId] : null;
    const batches = TeacherApp.getMyBatches();
    const subjects = TeacherApp.getMySubjects();
    const isEdit = Boolean(existing);

    TeacherApp.modal(isEdit ? `Edit Online Exam — ${existing.title}` : "Create Online Exam (Draft Mode + Anti-Cheat)", `
      <div class="form-grid">
        <div class="form-group"><label>Exam Title *</label><input class="input" id="teTitle" value="${TeacherApp.esc(existing?.title || "")}" placeholder="Physics Weekly CBT Mock #4" /></div>
        <div class="form-group"><label>Subject</label>
          <select id="teSub">
            ${subjects.map(s => `<option value="${TeacherApp.esc(s)}" ${existing?.subject === s ? "selected" : ""}>${TeacherApp.esc(s)}</option>`).join("")}
            ${existing?.subject && !subjects.includes(existing.subject) ? `<option value="${TeacherApp.esc(existing.subject)}" selected>${TeacherApp.esc(existing.subject)}</option>` : ""}
          </select>
        </div>
        <div class="form-group"><label>Target Batch</label>
          <select id="teBatch">
            <option value="All Batches" ${!existing || existing.batch === "All Batches" ? "selected" : ""}>All Batches</option>
            ${batches.map(b => `<option value="${TeacherApp.esc(b)}" ${existing?.batch === b ? "selected" : ""}>${TeacherApp.esc(b)}</option>`).join("")}
          </select>
        </div>
        <div class="form-group"><label>Exam Mode</label>
          <select id="teType">
            <option value="mcq" ${!existing || existing.examType === "mcq" ? "selected" : ""}>Objective MCQ / True-False</option>
            <option value="mixed" ${existing?.examType === "mixed" ? "selected" : ""}>Mixed (MCQ + Subjective Manual Check)</option>
          </select>
        </div>
        <div class="form-group"><label>Duration (Minutes)</label><input type="number" class="input" id="teDur" value="${existing?.durationMin || 60}" min="5" /></div>
        <div class="form-group"><label>Default Marks / Question</label><input type="number" step="0.5" class="input" id="teDefMarks" value="${existing?.defaultMarks || 2}" min="0.5" /></div>
        <div class="form-group"><label>Negative Marking (MCQ only)</label><input type="number" step="0.25" class="input" id="teNeg" value="${existing?.negativeMark ?? 0.5}" min="0" /></div>
        <div class="form-group"><label>Max Tab Switches (Strict)</label><input type="number" class="input" id="teMaxTab" value="${existing?.maxTabSwitches || 3}" min="1" max="10" /></div>
        <div class="form-group full"><label>Anti-Cheat Security</label>
          <select id="teAnti">
            <option value="strict" ${!existing || existing.antiCheat === "strict" ? "selected" : ""}>Strict (Fullscreen + Question Shuffle + Auto-Submit)</option>
            <option value="basic" ${existing?.antiCheat === "basic" ? "selected" : ""}>Standard (Refresh-Proof Timer + Tab Log)</option>
          </select>
        </div>
        <div class="form-group"><label>Schedule Start (Optional)</label><input type="datetime-local" class="input" id="teStartAt" value="${TeacherApp.esc(existing?.startAt || "")}" /></div>
        <div class="form-group"><label>Schedule End (Optional)</label><input type="datetime-local" class="input" id="teEndAt" value="${TeacherApp.esc(existing?.endAt || "")}" /></div>
      </div>
      ${!isEdit ? `<div style="font-size:11.5px;color:var(--muted);margin-top:6px;">Exam pehle <b>Draft</b> me banega. Questions add karne ke baad <b>Publish / Go Live</b> dabayein.</div>` : ""}
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="TeacherApp.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="TeaExamMod.saveTest('${editTestId || ""}')">${isEdit ? "Save Changes" : "Create Draft Exam"}</button>
      </div>
    `);
  },

  saveTest(editTestId) {
    const title = document.getElementById("teTitle").value.trim();
    if (!title) return TeacherApp.toast("Exam title likhein");
    const startAt = document.getElementById("teStartAt")?.value || "";
    const endAt = document.getElementById("teEndAt")?.value || "";
    if (startAt && endAt && new Date(endAt).getTime() <= new Date(startAt).getTime()) {
      return TeacherApp.toast("Schedule End Time, Start Time se baad ka hona chahiye.");
    }

    const payload = {
      title,
      subject: document.getElementById("teSub").value,
      batch: document.getElementById("teBatch").value,
      examType: document.getElementById("teType").value,
      durationMin: Math.max(5, Number(document.getElementById("teDur").value || 60)),
      defaultMarks: Math.max(0.5, Number(document.getElementById("teDefMarks")?.value || 2)),
      negativeMark: Math.max(0, Number(document.getElementById("teNeg").value || 0)),
      antiCheat: document.getElementById("teAnti").value,
      maxTabSwitches: Math.max(1, Number(document.getElementById("teMaxTab")?.value || 3)),
      startAt,
      endAt
    };

    if (editTestId) {
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/mcqTests/${editTestId}`).update(payload).then(() => {
        TeacherApp.log("Update Exam", title);
        TeacherApp.closeModal();
        TeacherApp.toast("Exam details & schedule updated!");
      });
      return;
    }

    const id = "MCQ_" + Date.now();
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/mcqTests/${id}`).set({
      id,
      ...payload,
      showSolutions: true,
      published: false,
      resultPublished: false,
      examPattern: "ssc",
      status: "Draft",
      createdBy: TeacherApp.me.name,
      date: TeacherApp.today(),
      questions: []
    }).then(() => {
      TeacherApp.log("Create Exam", `${title} (Draft)`);
      TeacherApp.closeModal();
      TeacherApp.toast("Draft Exam created! Ab Questions add karke Publish karein.");
    });
  },

  deleteTest(testId) {
    if (!TeacherApp.canWrite()) return;
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t) return;
    TeacherApp.modal("Confirm Delete Exam", `
      <p style="font-size:13px;color:var(--text);line-height:1.6;">
        Kya aap <b>${TeacherApp.esc(t.title)}</b> ko permanently delete karna chahte hain? Iske questions aur answer keys bhi delete ho jayenge.
      </p>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button class="btn btn-outline" onclick="TeacherApp.closeModal()">Cancel</button>
        <button class="btn btn-danger" onclick="TeaExamMod.confirmDeleteTest('${testId}')">Yes, Delete Exam</button>
      </div>
    `, "440px");
  },

  async confirmDeleteTest(testId) {
    const tid = TeacherApp.session.tenantId;
    await Promise.all([
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/mcqTests/${testId}`).remove(),
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/examKeys/${testId}`).remove()
    ]);
    if (this.activeTestId === testId) this.activeTestId = "";
    TeacherApp.log("Delete Exam", testId);
    TeacherApp.closeModal();
    TeacherApp.toast("Exam deleted permanently.");
  },

  handleRowMoreAction(testId, action, selectEl) {
    if (selectEl) selectEl.value = "";
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t || !action) return;
    if (action === "json") this.openAddQuestionModal(testId, "json");
    else if (action === "edit") this.openCreateTestModal(testId);
    else if (action === "result") this.toggleResultPublish(testId, t.resultPublished === true);
    else if (action === "paper") this.printQuestionPaper(testId);
    else if (action === "monitor") {
      this.activeTestId = testId;
      this.subTab = "monitor";
      TeacherApp.renderAll();
    } else if (action === "ranks") {
      this.activeTestId = testId;
      this.subTab = "results";
      TeacherApp.renderAll();
    } else if (action === "delete") this.deleteTest(testId);
  },

  togglePublishExam(testId, currentlyPublished) {
    if (!TeacherApp.canWrite()) return;
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t) return;
    const qCnt = Array.isArray(t.questions) ? t.questions.length : Object.keys(t.questions || {}).length;
    if (!currentlyPublished && qCnt === 0) {
      return TeacherApp.toast("Kam se kam 1 question add karne ke baad hi Publish karein!");
    }
    const nextPub = !currentlyPublished;
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/mcqTests/${testId}`).update({
      published: nextPub,
      status: nextPub ? "Live" : "Draft"
    }).then(() => {
      TeacherApp.log(nextPub ? "Publish Exam" : "Unpublish Exam", t.title);
      TeacherApp.toast(nextPub ? "Exam is now LIVE for students!" : "Exam moved to Draft");
    });
  },

  toggleResultPublish(testId, currentlyPublished) {
    if (!TeacherApp.canWrite()) return;
    const nextState = !currentlyPublished;
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/mcqTests/${testId}`).update({
      resultPublished: nextState,
      resultPublishedAt: nextState ? TeacherApp.nowStamp() : ""
    }).then(() => {
      TeacherApp.log(nextState ? "Publish CBT Result" : "Hide CBT Result", testId);
      TeacherApp.toast(nextState ? "Result Published! Students ab Score aur Answer Key dekh sakte hain." : "Result hidden from students.");
    });
  },

  /* --- 2. UNIFIED 3-TAB QUESTION BUILDER (MANUAL/EDIT + JSON BULK + SAVED LIST) --- */
  syncAnswerControl(type, presetVal) {
    const optsWrap = document.getElementById("tqOptsWrap");
    const ansWrap = document.getElementById("tqAnsWrap");
    if (optsWrap) optsWrap.style.display = type === "mcq" ? "grid" : "none";
    if (!ansWrap) return;
    const val = presetVal !== undefined ? String(presetVal) : (type === "tf" ? "True" : type === "mcq" ? "A" : "");
    if (type === "mcq") {
      ansWrap.innerHTML = `<label>Correct Option *</label>
        <select id="tqAns">
          ${["A", "B", "C", "D"].map(o => `<option value="${o}" ${val.toUpperCase() === o ? "selected" : ""}>Option ${o}</option>`).join("")}
        </select>`;
    } else if (type === "tf") {
      ansWrap.innerHTML = `<label>Correct Answer *</label>
        <select id="tqAns">
          <option value="True" ${val !== "False" ? "selected" : ""}>True</option>
          <option value="False" ${val === "False" ? "selected" : ""}>False</option>
        </select>`;
    } else {
      ansWrap.innerHTML = `<label>Model Answer (Reference for Copy Check)</label>
        <input class="input" id="tqAns" value="${TeacherApp.esc(val)}" placeholder="Key points / expected answer..." />`;
    }
  },

  switchQModalTab(tab) {
    ["manual", "json", "saved"].forEach(k => {
      const pane = document.getElementById("tqPane_" + k);
      const btn = document.getElementById("tqTabBtn_" + k);
      if (pane) pane.style.display = k === tab ? "block" : "none";
      if (btn) btn.classList.toggle("active", k === tab);
    });
  },

  loadSampleJson() {
    const ta = document.getElementById("teaJsonInput");
    if (!ta) return;
    ta.value = JSON.stringify([
      {
        section: "General Awareness",
        q: "Bharat ke Samvidhan ka kaunsa Article 'Right to Equality' se sambandhit hai?",
        A: "Article 12",
        B: "Article 14",
        C: "Article 19",
        D: "Article 21",
        ans: "B",
        marks: 2,
        exp: "Article 14 sabhi nagrikon ko kanoon ke samaksh samanta deta hai."
      },
      {
        section: "Quantitative Aptitude",
        q: "Agar kisi sankhya ka 25%, 45 hai, to us sankhya ka 40% kitna hoga?",
        A: "64",
        B: "72",
        C: "80",
        D: "90",
        ans: "B",
        marks: 2,
        exp: "Number = 45 / 0.25 = 180; 40% of 180 = 72."
      }
    ], null, 2);
    this.previewJsonValidation();
  },

  handleJsonFileUpload(inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ta = document.getElementById("teaJsonInput");
      if (ta) {
        ta.value = String(reader.result || "");
        this.previewJsonValidation();
      }
    };
    reader.readAsText(file);
  },

  previewJsonValidation() {
    const box = document.getElementById("teaJsonPreview");
    const raw = (document.getElementById("teaJsonInput")?.value || "").trim();
    if (!box) return;
    if (!raw) { box.innerHTML = ""; return; }
    try {
      const parsed = JSON.parse(raw);
      const arr = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.questions) ? parsed.questions : []);
      const valid = arr.filter(it => it && (it.q || it.question)).length;
      box.innerHTML = valid
        ? `<div style="padding:7px 10px;border-radius:8px;background:var(--success-bg);color:var(--success);font-size:12px;font-weight:700;">Valid JSON: ${valid} questions ready to import.</div>`
        : `<div style="padding:7px 10px;border-radius:8px;background:var(--warning-bg);color:var(--warning);font-size:12px;font-weight:700;">Array mila lekin valid questions (q field) nahi mile.</div>`;
    } catch (e) {
      box.innerHTML = `<div style="padding:7px 10px;border-radius:8px;background:var(--danger-bg);color:var(--danger);font-size:12px;font-weight:700;">JSON Syntax Error: ${TeacherApp.esc(e.message)}</div>`;
    }
  },

  async openAddQuestionModal(testId, initialTab = "manual", editIdx = null) {
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t) return;
    this.editingQIdx = editIdx;
    const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
    let keyMap = {};
    try {
      const snap = await TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/examKeys/${testId}`).once("value");
      keyMap = snap.val() || {};
    } catch (_) {}

    const editQ = editIdx !== null && qs[editIdx] ? qs[editIdx] : null;
    const editKey = editIdx !== null ? (keyMap[editIdx] || {}) : {};
    const defSection = editQ?.section || this.lastSection || t.subject || "General Awareness";
    const defType = editQ?.type || "mcq";
    const defMarks = editQ?.marks || t.defaultMarks || 2;
    const defAns = editKey.ans || editQ?.ans || (defType === "tf" ? "True" : defType === "mcq" ? "A" : "");
    const defExp = editKey.exp || editQ?.exp || "";

    TeacherApp.modal(`Question Bank — ${t.title} (${qs.length} Qs)`, `
      <div class="q-modal-tabs" role="tablist">
        <button type="button" id="tqTabBtn_manual" class="q-modal-tab ${initialTab === "manual" ? "active" : ""}" onclick="TeaExamMod.switchQModalTab('manual')">${editQ ? `Edit Q.${editIdx + 1}` : "+ Manual Add"}</button>
        <button type="button" id="tqTabBtn_json" class="q-modal-tab ${initialTab === "json" ? "active" : ""}" onclick="TeaExamMod.switchQModalTab('json')">JSON Bulk Import</button>
        <button type="button" id="tqTabBtn_saved" class="q-modal-tab ${initialTab === "saved" ? "active" : ""}" onclick="TeaExamMod.switchQModalTab('saved')">Saved (${qs.length})</button>
      </div>

      <!-- TAB 1: MANUAL ADD / EDIT -->
      <div id="tqPane_manual" style="display:${initialTab === "manual" ? "block" : "none"};">
        <div class="form-grid">
          <div class="form-group"><label>Section / Subject (SSC Tab)</label>
            <input class="input" id="tqSection" list="teaSecSuggest" value="${TeacherApp.esc(defSection)}" placeholder="e.g. Quantitative Aptitude" />
            <datalist id="teaSecSuggest">
              <option value="General Intelligence & Reasoning"></option>
              <option value="General Awareness"></option>
              <option value="Quantitative Aptitude"></option>
              <option value="English Comprehension"></option>
              <option value="Physics"></option>
              <option value="Chemistry"></option>
              <option value="Mathematics"></option>
            </datalist>
          </div>
          <div class="form-group"><label>Question Type</label>
            <select id="tqType" onchange="TeaExamMod.syncAnswerControl(this.value)">
              <option value="mcq" ${defType === "mcq" ? "selected" : ""}>Multiple Choice (MCQ — Auto Graded)</option>
              <option value="tf" ${defType === "tf" ? "selected" : ""}>True / False (Auto Graded)</option>
              <option value="short" ${defType === "short" ? "selected" : ""}>Short Answer (Manual Check)</option>
              <option value="long" ${defType === "long" ? "selected" : ""}>Long Answer (Manual Check)</option>
            </select>
          </div>
          <div class="form-group"><label>Marks</label><input type="number" step="0.5" class="input" id="tqMarks" value="${defMarks}" min="0.5" /></div>
          <div class="form-group" id="tqAnsWrap"></div>
          <div class="form-group full"><label>Question Text *</label><textarea id="tqText" rows="2" placeholder="Prashn likhein...">${TeacherApp.esc(editQ?.q || "")}</textarea></div>
        </div>
        <div id="tqOptsWrap" class="form-grid" style="display:${defType === "mcq" ? "grid" : "none"};">
          <div class="form-group"><label>Option A *</label><input class="input" id="tqA" value="${TeacherApp.esc(editQ?.A || "")}" /></div>
          <div class="form-group"><label>Option B *</label><input class="input" id="tqB" value="${TeacherApp.esc(editQ?.B || "")}" /></div>
          <div class="form-group"><label>Option C</label><input class="input" id="tqC" value="${TeacherApp.esc(editQ?.C || "")}" /></div>
          <div class="form-group"><label>Option D</label><input class="input" id="tqD" value="${TeacherApp.esc(editQ?.D || "")}" /></div>
        </div>
        <div class="form-group"><label>Explanation / Solution (Optional)</label><input class="input" id="tqExp" value="${TeacherApp.esc(defExp)}" placeholder="Shown to student after result publish" /></div>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px;">
          ${editQ ? `<button class="btn btn-outline" onclick="TeaExamMod.openAddQuestionModal('${testId}','manual',null)">Cancel Edit</button>` : ""}
          <button class="btn btn-primary" onclick="TeaExamMod.saveQuestion('${testId}')">${editQ ? `Update Q.${editIdx + 1}` : "+ Add Question to Exam"}</button>
        </div>
      </div>

      <!-- TAB 2: JSON BULK IMPORT -->
      <div id="tqPane_json" style="display:${initialTab === "json" ? "block" : "none"};">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" onclick="TeaExamMod.loadSampleJson()">Load Sample JSON</button>
            <label class="btn btn-outline btn-sm" style="cursor:pointer;">
              Upload .json File
              <input type="file" accept=".json,application/json" style="display:none;" onchange="TeaExamMod.handleJsonFileUpload(this)" />
            </label>
          </div>
          <select id="teaJsonMode" style="padding:5px 8px;font-size:12px;">
            <option value="append">Append to Existing (${qs.length})</option>
            <option value="replace">Replace All Questions</option>
          </select>
        </div>
        <textarea id="teaJsonInput" class="input" rows="9" style="width:100%;font-family:'JetBrains Mono',monospace;font-size:12px;" oninput="TeaExamMod.previewJsonValidation()" placeholder='[{"section":"General Awareness","q":"Question?","A":"Opt 1","B":"Opt 2","C":"Opt 3","D":"Opt 4","ans":"A","marks":2,"exp":"Solution"}]'></textarea>
        <div id="teaJsonPreview" style="margin-top:8px;"></div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
          <button class="btn btn-outline btn-sm" onclick="TeacherApp.closeModal()">Close</button>
          <button class="btn btn-primary btn-sm" onclick="TeaExamMod.importJsonQuestions('${testId}')">Import Questions</button>
        </div>
      </div>

      <!-- TAB 3: SAVED QUESTIONS -->
      <div id="tqPane_saved" style="display:${initialTab === "saved" ? "block" : "none"};">
        <div style="margin-bottom:8px;">
          <input class="input" style="width:100%;" placeholder="Saved questions search karein..." oninput="TeaExamMod.filterSavedQuestions(this.value)" />
        </div>
        <div id="teaSavedQList" style="max-height:360px;overflow-y:auto;">
          ${qs.map((q, i) => {
            const ansVal = keyMap[i]?.ans || q.ans || "—";
            return `<div class="tea-saved-q-row" data-qtext="${TeacherApp.esc(`${q.section || ""} ${q.q || ""}`).toLowerCase()}" style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;padding:8px 6px;border-bottom:1px solid var(--border);font-size:12px;">
              <div style="min-width:0;flex:1;">
                <div style="font-size:11px;color:var(--muted);margin-bottom:2px;">Q${i + 1} · ${TeacherApp.esc(q.section || "General")} · ${TeacherApp.esc((q.type || "mcq").toUpperCase())} · ${q.marks || 1}M</div>
                <div style="font-weight:600;color:var(--text);line-height:1.4;">${TeacherApp.esc(q.q)}</div>
                <div style="font-size:11px;color:var(--success);margin-top:2px;font-weight:700;">Ans: ${TeacherApp.esc(ansVal)}</div>
              </div>
              <div style="display:flex;gap:4px;flex-shrink:0;">
                <button class="btn btn-outline btn-sm" onclick="TeaExamMod.openAddQuestionModal('${testId}','manual',${i})">Edit</button>
                <button class="btn btn-danger btn-sm" onclick="TeaExamMod.deleteQuestion('${testId}', ${i})">✕</button>
              </div>
            </div>`;
          }).join("") || '<div style="font-size:12.5px;color:var(--muted);padding:16px;text-align:center;">Abhi koi question add nahi hua hai.</div>'}
        </div>
      </div>
    `, "680px");

    this.syncAnswerControl(defType, defAns);
  },

  filterSavedQuestions(q) {
    const term = String(q || "").trim().toLowerCase();
    document.querySelectorAll("#teaSavedQList .tea-saved-q-row").forEach(row => {
      row.style.display = !term || (row.dataset.qtext || "").includes(term) ? "flex" : "none";
    });
  },

  openJsonImportModal(testId) {
    this.openAddQuestionModal(testId, "json");
  },

  async importJsonQuestions(testId) {
    if (!TeacherApp.canWrite()) return;
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t) return;
    const raw = (document.getElementById("teaJsonInput")?.value || "").trim();
    if (!raw) return TeacherApp.toast("JSON paste karein.");
    let parsed;
    try { parsed = JSON.parse(raw); } catch (e) { return TeacherApp.toast("Invalid JSON: " + e.message); }
    const arr = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.questions) ? parsed.questions : []);
    if (!arr.length) return TeacherApp.toast("JSON me valid questions array nahi mila.");

    const mode = document.getElementById("teaJsonMode")?.value || "append";
    const tid = TeacherApp.session.tenantId;
    const qs = mode === "replace" ? [] : (Array.isArray(t.questions) ? [...t.questions] : Object.values(t.questions || {}));
    let keyMap = {};
    if (mode !== "replace") {
      try {
        const snap = await TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/examKeys/${testId}`).once("value");
        keyMap = snap.val() || {};
      } catch (_) {}
    }

    let added = 0;
    arr.forEach(item => {
      if (!item || typeof item !== "object") return;
      const q = String(item.q ?? item.question ?? "").trim();
      const type = ["mcq", "tf", "short", "long"].includes(item.type) ? item.type : "mcq";
      const A = String(Array.isArray(item.options) ? item.options[0] : (item.A ?? item.a ?? "")).trim();
      const B = String(Array.isArray(item.options) ? item.options[1] : (item.B ?? item.b ?? "")).trim();
      const C = String(Array.isArray(item.options) ? item.options[2] : (item.C ?? item.c ?? "")).trim();
      const D = String(Array.isArray(item.options) ? item.options[3] : (item.D ?? item.d ?? "")).trim();
      if (!q || (type === "mcq" && (!A || !B))) return;
      const marks = Math.max(0.5, Number(item.marks ?? t.defaultMarks ?? 2));
      const section = String(item.section ?? item.subject ?? t.subject ?? "General").trim() || "General";
      let ans = String(item.ans ?? item.answer ?? (type === "tf" ? "True" : "A")).trim();
      if (type === "mcq") {
        const up = ans.toUpperCase();
        ans = ["A", "B", "C", "D"].includes(up) ? up : "A";
      }
      const exp = String(item.exp ?? item.explanation ?? "").trim();
      const idx = qs.length;
      qs.push({ type, section, q, A, B, C, D, marks });
      keyMap[idx] = { ans, exp, type, marks };
      added++;
    });

    if (!added) return TeacherApp.toast("Koi valid question nahi mila.");
    await Promise.all([
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/mcqTests/${testId}/questions`).set(qs),
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/examKeys/${testId}`).set(keyMap)
    ]);
    TeacherApp.toast(`${added} questions JSON se import ho gaye!`);
    this.openAddQuestionModal(testId, "saved");
  },

  async saveQuestion(testId) {
    if (!TeacherApp.canWrite()) return;
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t) return;
    const q = document.getElementById("tqText").value.trim();
    if (!q) return TeacherApp.toast("Question likhein");
    const section = (document.getElementById("tqSection")?.value || "").trim() || t.subject || "General";
    this.lastSection = section;
    const type = document.getElementById("tqType").value;
    const marks = Math.max(0.5, Number(document.getElementById("tqMarks").value || t.defaultMarks || 2));
    const A = type === "mcq" ? document.getElementById("tqA").value.trim() : "";
    const B = type === "mcq" ? document.getElementById("tqB").value.trim() : "";
    const C = type === "mcq" ? document.getElementById("tqC").value.trim() : "";
    const D = type === "mcq" ? document.getElementById("tqD").value.trim() : "";
    if (type === "mcq" && (!A || !B)) return TeacherApp.toast("Option A aur Option B zaroori hain.");
    const ans = (document.getElementById("tqAns")?.value || "").trim() || (type === "tf" ? "True" : "A");
    const exp = (document.getElementById("tqExp")?.value || "").trim();

    const qs = Array.isArray(t.questions) ? [...t.questions] : Object.values(t.questions || {});
    const isEdit = this.editingQIdx !== null && qs[this.editingQIdx];
    const idx = isEdit ? this.editingQIdx : qs.length;

    const qObj = { type, section, q, A, B, C, D, marks };
    if (isEdit) qs[idx] = qObj;
    else qs.push(qObj);

    const tid = TeacherApp.session.tenantId;
    await Promise.all([
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/mcqTests/${testId}/questions`).set(qs),
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/examKeys/${testId}/${idx}`).set({ ans, exp, type, marks })
    ]);
    this.editingQIdx = null;
    TeacherApp.toast(isEdit ? `Q.${idx + 1} updated!` : `Q.${qs.length} added! (Answer Key secured)`);
    this.openAddQuestionModal(testId, isEdit ? "saved" : "manual");
  },

  async deleteQuestion(testId, idx) {
    if (!TeacherApp.canWrite()) return;
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t) return;
    const tid = TeacherApp.session.tenantId;
    const qs = Array.isArray(t.questions) ? [...t.questions] : Object.values(t.questions || {});
    const oldSnap = await TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/examKeys/${testId}`).once("value");
    const oldKeys = oldSnap.val() || {};
    const nextKeys = {};
    let kIdx = 0;
    qs.forEach((item, i) => {
      if (i === idx) return;
      nextKeys[kIdx] = oldKeys[i] || { ans: item.ans || "", exp: item.exp || "", type: item.type || "mcq", marks: Number(item.marks || 1) };
      kIdx++;
    });
    qs.splice(idx, 1);
    await Promise.all([
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/mcqTests/${testId}/questions`).set(qs),
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/examKeys/${testId}`).set(nextKeys)
    ]);
    TeacherApp.toast("Question removed");
    this.openAddQuestionModal(testId, "saved");
  },

  /* --- 3. LIVE EXAM MONITOR CONTROLS (WITH CONFIRMATION GUARD) --- */
  confirmControlExam(testId, status) {
    if (!TeacherApp.canWrite()) return;
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t) return;
    if (status === "Live") return this.controlExam(testId, "Live");
    const msg = status === "Ended"
      ? `Kya aap <b>${TeacherApp.esc(t.title)}</b> ko abhi END karna chahte hain? Jo students abhi exam de rahe hain unka paper turant auto-submit ho jayega.`
      : `Kya aap <b>${TeacherApp.esc(t.title)}</b> ko PAUSE karna chahte hain? Sabhi live students ka timer aur screen pause ho jayega.`;
    TeacherApp.modal(status === "Ended" ? "Confirm End Live Exam" : "Confirm Pause Live Exam", `
      <p style="font-size:13px;line-height:1.6;">${msg}</p>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button class="btn btn-outline" onclick="TeacherApp.closeModal()">Cancel</button>
        <button class="btn ${status === "Ended" ? "btn-danger" : "btn-warning"}" onclick="TeacherApp.closeModal();TeaExamMod.controlExam('${testId}','${status}')">Yes, ${status === "Ended" ? "End Now" : "Pause Exam"}</button>
      </div>
    `, "440px");
  },

  controlExam(testId, status) {
    if (!TeacherApp.canWrite()) return;
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t) return;
    const updates = { status };
    if (status === "Paused") {
      updates.pausedAt = Date.now();
    } else if (status === "Live" && t.pausedAt) {
      const elapsedPause = Math.max(0, Date.now() - Number(t.pausedAt));
      updates.pausedTotalMs = Number(t.pausedTotalMs || 0) + elapsedPause;
      updates.pausedAt = null;
    } else if (status === "Ended") {
      updates.endedAt = Date.now();
    }
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/mcqTests/${testId}`).update(updates).then(() => {
      TeacherApp.log("Exam Live Control", `${t.title} -> ${status}`);
      TeacherApp.toast(`Live Exam Status: ${status} (Synced to Students!)`);
    });
  },

  extendExamTime(testId, extraMin) {
    if (!TeacherApp.canWrite()) return;
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t) return;
    const nextDur = Number(t.durationMin || 30) + extraMin;
    TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/mcqTests/${testId}`).update({
      durationMin: nextDur,
      lastExtendedAt: Date.now()
    }).then(() => {
      TeacherApp.log("Extend Exam Time", `${t.title} +${extraMin}m`);
      TeacherApp.toast(`+${extraMin} minutes added live! New duration: ${nextDur} min`);
    });
  },

  /* --- 4. MANUAL SUBJECTIVE COPY-CHECKING ENGINE --- */
  async openSubjectiveCheckModal(testId, stuId) {
    const t = (TeacherApp.data.mcqTests || {})[testId];
    const att = ((TeacherApp.data.examAttempts || {})[testId] || {})[stuId];
    const stu = (TeacherApp.data.students || {})[stuId];
    if (!t || !att) return TeacherApp.toast("Attempt not found");

    const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
    let keyMap = {};
    try {
      const snap = await TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${TeacherApp.session.tenantId}/examKeys/${testId}`).once("value");
      keyMap = snap.val() || {};
    } catch (_) {}

    const subjItems = [];
    qs.forEach((q, idx) => {
      if (q.type === "short" || q.type === "long") {
        subjItems.push({
          idx,
          q,
          modelAns: keyMap[idx]?.ans || q.ans || "—",
          stuAns: (att.subjectiveAnswers && att.subjectiveAnswers[idx] !== undefined)
            ? att.subjectiveAnswers[idx]
            : ((att.answers && att.answers[idx]) || ""),
          prevMarks: (att.subjectiveGrades && att.subjectiveGrades[idx] !== undefined) ? att.subjectiveGrades[idx] : ""
        });
      }
    });

    if (!subjItems.length) return TeacherApp.toast("Is exam me koi subjective question nahi hai.");

    TeacherApp.modal(`Check Subjective Copy — ${stu?.name || stuId}`, `
      <div style="font-size:12px;color:var(--muted);margin-bottom:10px;">
        Objective Auto-Score: <b>${Number(att.objectiveScore ?? att.score ?? 0)}</b> · Subjective Questions: <b>${subjItems.length}</b>
      </div>
      <div style="max-height:360px;overflow-y:auto;">
        ${subjItems.map(item => `
          <div style="border:1px solid var(--border);border-radius:10px;padding:10px;margin-bottom:10px;background:#f8fafc;">
            <div style="font-size:13px;font-weight:700;">Q${item.idx + 1}. ${TeacherApp.esc(item.q.q)} <span class="badge b-blue">Max ${item.q.marks || 1}M</span></div>
            <div style="font-size:11.5px;color:#059669;margin-top:4px;"><b>Model Answer:</b> ${TeacherApp.esc(item.modelAns)}</div>
            <div style="margin-top:6px;padding:8px;background:#fff;border:1px solid #cbd5e1;border-radius:6px;font-size:12.5px;white-space:pre-wrap;">
              <b>Student Answer:</b><br/>${TeacherApp.esc(item.stuAns || "(Not Attempted)")}
            </div>
            <div style="display:flex;align-items:center;gap:8px;margin-top:8px;">
              <label style="font-size:12px;font-weight:700;">Award Marks (0 – ${item.q.marks || 1}):</label>
              <input type="number" step="0.5" min="0" max="${item.q.marks || 1}" class="input subj-grade-inp" data-qidx="${item.idx}" value="${item.prevMarks !== "" ? item.prevMarks : 0}" style="width:90px;" />
            </div>
          </div>
        `).join("")}
      </div>
      <div class="form-group" style="margin-top:8px;">
        <label>Teacher Remarks / Feedback</label>
        <input class="input" id="subjRemarks" value="${TeacherApp.esc(att.teacherRemarks || '')}" placeholder="Well written / Revise formula..." />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="TeacherApp.closeModal()">Cancel</button>
        <button class="btn btn-success" onclick="TeaExamMod.saveSubjectiveGrades('${testId}','${stuId}')">Save &amp; Finalize Marks</button>
      </div>
    `, "640px");
  },

  async saveSubjectiveGrades(testId, stuId) {
    if (!TeacherApp.canWrite()) return;
    const att = ((TeacherApp.data.examAttempts || {})[testId] || {})[stuId];
    if (!att) return;

    const grades = {};
    let subjTotal = 0;
    document.querySelectorAll(".subj-grade-inp").forEach(inp => {
      const idx = inp.dataset.qidx;
      const val = Math.max(0, Math.min(Number(inp.max || 100), Number(inp.value || 0)));
      grades[idx] = val;
      subjTotal += val;
    });

    const objScore = Number(att.objectiveScore ?? 0);
    const finalScore = Math.round((objScore + subjTotal) * 100) / 100;
    const remarks = (document.getElementById("subjRemarks")?.value || "").trim();
    const tid = TeacherApp.session.tenantId;

    await Promise.all([
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/examAttempts/${testId}/${stuId}`).update({
        subjectiveGrades: grades,
        subjectiveScore: subjTotal,
        score: finalScore,
        teacherRemarks: remarks,
        evaluationStatus: "Evaluated",
        checkedBy: TeacherApp.me.name,
        checkedAt: TeacherApp.nowStamp()
      }),
      TeacherApp.db.ref(`${TeacherApp.TENANT_ROOT}/${tid}/results/${testId}/${stuId}`).set(finalScore)
    ]);

    TeacherApp.log("Subjective Copy Checked", `${testId} | ${stuId} -> ${finalScore}`);
    TeacherApp.closeModal();
    TeacherApp.toast(`Copy Checked! Final Score: ${finalScore}`);
  },

  /* --- 5. PRINTABLE A4 QUESTION PAPER & MARKSHEET --- */
  async printQuestionPaper(testId, outputMode = "pdf") {
    const t = (TeacherApp.data.mcqTests || {})[testId];
    if (!t) return;
    const m = TeacherApp.tenantMeta || {};
    const qs = Array.isArray(t.questions) ? t.questions : Object.values(t.questions || {});
    if (!qs.length) return TeacherApp.toast("Download karne ke liye pehle questions add karein.");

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
              <h1 style="margin:0;font-size:20px;text-transform:uppercase;">${TeacherApp.esc(m.name || "Institute")}</h1>
              <div style="font-size:13.5px;font-weight:800;margin-top:3px;">${TeacherApp.esc(t.title)} — ${TeacherApp.esc(t.subject || '')}</div>
              <div style="font-size:11.5px;color:#334155;margin-top:2px;">Batch: ${TeacherApp.esc(t.batch)} | Duration: ${t.durationMin} Min | Negative: -${t.negativeMark || 0} | Date: ${TeacherApp.formatDMY(t.date)}</div>
            </div>
          ` : `
            <div style="display:flex;justify-content:space-between;border-bottom:1.2px solid #0f172a;padding-bottom:4px;margin-bottom:10px;font-size:11px;font-weight:700;">
              <span>${TeacherApp.esc(m.name || "Institute")} · ${TeacherApp.esc(t.title)}</span>
              <span>Page ${p + 1}/${totalPages}</span>
            </div>
          `}
          <div style="flex:1;">
            ${slice.map((q, idx) => {
              const qNum = p * perPage + idx + 1;
              return `
                <div style="margin-bottom:10px;font-size:12px;line-height:1.4;break-inside:avoid;">
                  <div><b>Q${qNum}.</b> ${TeacherApp.esc(q.q)} <span style="float:right;font-size:10.5px;color:#475569;font-weight:700;">[${q.marks || 1} Marks]</span></div>
                  ${q.type === "mcq" || !q.type ? `
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:3px 10px;margin-top:4px;padding-left:18px;font-size:11.5px;">
                      <div><b>(A)</b> ${TeacherApp.esc(q.A || '')}</div>
                      <div><b>(B)</b> ${TeacherApp.esc(q.B || '')}</div>
                      <div><b>(C)</b> ${TeacherApp.esc(q.C || '')}</div>
                      <div><b>(D)</b> ${TeacherApp.esc(q.D || '')}</div>
                    </div>
                  ` : `<div style="margin-top:6px;border-bottom:1px dashed #94a3b8;height:26px;"></div>`}
                </div>
              `;
            }).join("")}
          </div>
          <div style="margin-top:auto;padding-top:6px;border-top:1px solid #cbd5e1;display:flex;justify-content:space-between;font-size:10px;color:#475569;font-weight:600;">
            <span>${TeacherApp.esc(m.name || "Institute")} · Question Paper</span>
            <span>Page ${p + 1} of ${totalPages}</span>
          </div>
        </div>
      `);
    }

    const styleHtml = `<style>@page { size: A4 portrait; margin: 5mm; }</style>`;
    const bodyHtml = sheets.join("");
    const fileTitle = `${t.title || "Test"}_QuestionPaper_HD`;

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

    TeacherApp.printA4(styleHtml + bodyHtml);
  },

  printMarksheet(testId, stuId) {
    const t = (TeacherApp.data.mcqTests || {})[testId];
    const s = (TeacherApp.data.students || {})[stuId];
    const att = ((TeacherApp.data.examAttempts || {})[testId] || {})[stuId];
    if (!t || !s || !att) return;
    const m = TeacherApp.tenantMeta;
    const maxM = Number(att.totalMarks || (Array.isArray(t.questions) ? t.questions.reduce((a, q) => a + Number(q.marks || 1), 0) : 100));
    const pct = maxM ? Math.round((Number(att.score || 0) / maxM) * 100) : 0;

    TeacherApp.printA4(`
      <div style="border:2px solid #0f172a;padding:24px;font-family:'DM Sans','Noto Sans Devanagari',sans-serif;">
        <div style="text-align:center;border-bottom:2px solid #1a56db;padding-bottom:10px;margin-bottom:16px;">
          <h1 style="margin:0;font-size:21px;text-transform:uppercase;">${TeacherApp.esc(m.name)}</h1>
          <div style="font-size:13px;font-weight:700;color:#1a56db;margin-top:4px;">OFFICIAL EXAMINATION MARKSHEET</div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:16px;line-height:1.7;">
          <div>
            <div><b>Student:</b> ${TeacherApp.esc(s.name)}</div>
            <div><b>Roll No:</b> ${TeacherApp.esc(s.admNo)} | <b>Batch:</b> ${TeacherApp.esc(s.batch)}</div>
            <div><b>Exam:</b> ${TeacherApp.esc(t.title)} (${TeacherApp.esc(t.subject || '')})</div>
          </div>
          <div id="msQrBox"></div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;">
          <tr style="background:#f1f5f9;"><th style="border:1px solid #cbd5e1;padding:8px;">Obtained Marks</th><th style="border:1px solid #cbd5e1;padding:8px;">Total Marks</th><th style="border:1px solid #cbd5e1;padding:8px;">Percentage</th><th style="border:1px solid #cbd5e1;padding:8px;">Status</th></tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:10px;text-align:center;font-size:17px;"><b>${att.score}</b></td>
            <td style="border:1px solid #cbd5e1;padding:10px;text-align:center;">${maxM}</td>
            <td style="border:1px solid #cbd5e1;padding:10px;text-align:center;"><b>${pct}%</b></td>
            <td style="border:1px solid #cbd5e1;padding:10px;text-align:center;color:${pct >= 33 ? '#059669' : '#dc2626'};"><b>${pct >= 33 ? 'PASS' : 'NEEDS IMPROVEMENT'}</b></td>
          </tr>
        </table>
        <div style="display:flex;justify-content:space-between;margin-top:40px;font-size:12px;">
          <div>Evaluated By: <b>${TeacherApp.esc(TeacherApp.me.name)}</b></div>
          <div><b>Controller of Examinations</b></div>
        </div>
      </div>
    `);
    setTimeout(() => {
      const box = document.getElementById("msQrBox");
      if (box && typeof QRCode !== "undefined") new QRCode(box, { text: `MARKSHEET:${s.admNo}|${att.score}/${maxM}`, width: 64, height: 64 });
    }, 60);
  }
};

/* =========================================================================
   REGISTER MODULE 4: EXAM & RESULT SUITE PRO
   ========================================================================= */
TeacherApp.registerModule({
  id: "exams",
  title: "Exams & Results PRO",
  shortTitle: "Exams",
  icon: "quiz",
  proKey: "online_mcq",
  order: 4,
  render(el, app) {
    if (!app.hasProFeature("online_mcq")) {
      el.innerHTML = `<div class="card"><div class="locked-box">
        <div class="locked-ico"><span class="material-icons-round" style="font-size:30px;">lock</span></div>
        <h3 style="font-size:16px;font-weight:800;margin-bottom:6px;">Online Exam Suite — PRO Plan</h3>
        <p style="font-size:13px;color:var(--muted);">CBT Online Exams, Anti-Cheat Live Monitor aur Auto Ranker Growth/Pro plan me available hain.</p>
      </div></div>`;
      return;
    }

    const tests = Object.values(app.data.mcqTests || {}).reverse();
    if (!TeaExamMod.activeTestId && tests[0]) TeaExamMod.activeTestId = tests[0].id;
    const curTest = (app.data.mcqTests || {})[TeaExamMod.activeTestId];
    const tab = TeaExamMod.subTab;

    let pendingSubjCount = 0;
    Object.values(app.data.examAttempts || {}).forEach(stuMap => {
      Object.values(stuMap || {}).forEach(att => {
        if (att && att.evaluationStatus === "Pending Manual Check") pendingSubjCount++;
      });
    });

    const liveCount = tests.filter(t => t.published !== false && t.status !== "Ended" && t.status !== "Draft").length;
    const draftCount = tests.filter(t => t.published === false || t.status === "Draft").length;

    let bodyHtml = "";

    if (tab === "exams") {
      const qTerm = (TeaExamMod.searchQ || "").trim().toLowerCase();
      const filteredTests = tests.filter(t => {
        const isPub = t.published !== false && t.status !== "Draft";
        const isEnded = t.status === "Ended";
        if (TeaExamMod.statusFilter === "live" && (!isPub || isEnded)) return false;
        if (TeaExamMod.statusFilter === "draft" && isPub) return false;
        if (TeaExamMod.statusFilter === "ended" && !isEnded) return false;
        if (qTerm && !`${t.title || ""} ${t.subject || ""} ${t.batch || ""}`.toLowerCase().includes(qTerm)) return false;
        return true;
      });

      bodyHtml = `
        <div class="toolbar" style="align-items:center;">
          <input class="input" style="flex:1;min-width:190px;" placeholder="Exam title, subject ya batch search karein..." value="${app.esc(TeaExamMod.searchQ)}" oninput="TeaExamMod.searchQ=this.value;TeacherApp.renderAll()" />
          <div class="seg-bar" style="margin:0;">
            <button class="seg-pill ${TeaExamMod.statusFilter === "all" ? "active" : ""}" onclick="TeaExamMod.statusFilter='all';TeacherApp.renderAll()">All (${tests.length})</button>
            <button class="seg-pill ${TeaExamMod.statusFilter === "live" ? "active" : ""}" onclick="TeaExamMod.statusFilter='live';TeacherApp.renderAll()">Live (${liveCount})</button>
            <button class="seg-pill ${TeaExamMod.statusFilter === "draft" ? "active" : ""}" onclick="TeaExamMod.statusFilter='draft';TeacherApp.renderAll()">Draft (${draftCount})</button>
            <button class="seg-pill ${TeaExamMod.statusFilter === "ended" ? "active" : ""}" onclick="TeaExamMod.statusFilter='ended';TeacherApp.renderAll()">Ended</button>
          </div>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Exam &amp; Details</th><th>Batch</th><th>Timer / Neg</th><th>Questions</th><th>Status &amp; Result</th><th>Actions</th></tr></thead>
          <tbody>${filteredTests.map(t => {
            const qCnt = Array.isArray(t.questions) ? t.questions.length : Object.keys(t.questions || {}).length;
            const isPub = t.published !== false && t.status !== "Draft";
            const resPub = t.resultPublished === true;
            return `<tr>
              <td>
                <b>${app.esc(t.title)}</b>
                <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">
                  ${app.esc(t.subject || "General")} · ${t.antiCheat === "strict" ? "Strict Proctoring" : "Standard"}${t.startAt ? ` · ${app.esc(t.startAt.replace("T", " "))}` : ""}
                </div>
              </td>
              <td>${app.esc(t.batch)}</td>
              <td>${t.durationMin}m / -${t.negativeMark || 0}</td>
              <td><b>${qCnt} Qs</b></td>
              <td>
                <span class="badge ${!isPub ? "b-amber" : t.status === "Ended" ? "b-red" : t.status === "Paused" ? "b-amber" : "b-green"}">${!isPub ? "Draft" : (t.status || "Live")}</span>
                <div style="font-size:11px;color:${resPub ? "var(--success)" : "var(--muted)"};margin-top:3px;font-weight:600;">${resPub ? "Result Published" : "Result Hidden"}</div>
              </td>
              <td>
                <div class="exam-row-acts">
                  <button class="btn btn-primary btn-sm" onclick="TeaExamMod.openAddQuestionModal('${t.id}','manual')">Questions</button>
                  <button class="btn ${isPub ? "btn-outline" : "btn-success"} btn-sm" onclick="TeaExamMod.togglePublishExam('${t.id}', ${isPub})">${isPub ? "Unpublish" : "Publish"}</button>
                  <select class="exam-more-sel" aria-label="More Exam Actions" onchange="TeaExamMod.handleRowMoreAction('${t.id}', this.value, this)">
                    <option value="">More ▾</option>
                    <option value="json">JSON Import</option>
                    <option value="edit">Edit / Schedule</option>
                    <option value="result">${resPub ? "Hide Result" : "Publish Result"}</option>
                    <option value="monitor">Live Monitor</option>
                    <option value="ranks">Ranks & Marksheets</option>
                    <option value="paper">Print A4 Paper</option>
                    <option value="delete">Delete Exam</option>
                  </select>
                </div>
              </td>
            </tr>`;
          }).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:18px;">Is filter me koi exam nahi mila.</td></tr>`}</tbody>
        </table></div>
      `;
    } else if (tab === "monitor") {
      const monMap = (app.data.examMonitoring || {})[TeaExamMod.activeTestId] || {};
      const entries = Object.values(monMap);
      bodyHtml = `
        <div class="toolbar">
          <select onchange="TeaExamMod.activeTestId=this.value;TeacherApp.renderAll()">
            ${tests.map(t => `<option value="${t.id}" ${t.id === TeaExamMod.activeTestId ? 'selected' : ''}>${app.esc(t.title)} (${app.esc(t.status || (t.published ? 'Live' : 'Draft'))})</option>`).join("")}
          </select>
          ${curTest ? `
            <button class="btn btn-success btn-sm" onclick="TeaExamMod.confirmControlExam('${curTest.id}','Live')">Resume / Live</button>
            <button class="btn btn-warning btn-sm" onclick="TeaExamMod.confirmControlExam('${curTest.id}','Paused')">Pause Exam</button>
            <button class="btn btn-danger btn-sm" onclick="TeaExamMod.confirmControlExam('${curTest.id}','Ended')">End Now</button>
            <button class="btn btn-outline btn-sm" onclick="TeaExamMod.extendExamTime('${curTest.id}',10)">+10 Min Extend</button>
          ` : ""}
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Student</th><th>Status</th><th>Tab Switches</th><th>Started</th><th>Last Heartbeat</th></tr></thead>
          <tbody>${entries.map(m => `<tr>
            <td><b>${app.esc(m.studentName)}</b></td>
            <td><span class="badge ${m.status === 'Submitted' ? 'b-green' : m.status === 'Paused' ? 'b-amber' : 'b-blue'}">${app.esc(m.status)}</span></td>
            <td><span class="badge ${(m.tabSwitches || 0) >= 2 ? 'b-red' : 'b-gray'}">${m.tabSwitches || 0} Switches</span></td>
            <td>${m.startedAt ? new Date(m.startedAt).toLocaleTimeString() : '—'}</td>
            <td>${app.esc(m.lastSeen || '—')}</td>
          </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:18px;">Koi student abhi is exam me live nahi hai.</td></tr>`}</tbody>
        </table></div>
      `;
    } else if (tab === "subjective") {
      const rows = [];
      tests.forEach(t => {
        const stuMap = (app.data.examAttempts || {})[t.id] || {};
        Object.entries(stuMap).forEach(([stuId, att]) => {
          if (att && (att.hasSubjective || att.evaluationStatus === "Pending Manual Check")) {
            const stu = (app.data.students || {})[stuId] || { name: att.studentName || stuId, admNo: "—" };
            rows.push({ test: t, stuId, stu, att });
          }
        });
      });
      bodyHtml = `
        <p style="font-size:12.5px;color:var(--muted);margin-bottom:10px;">Short aur Long subjective answers ko yahan manually check karke final score publish karein (subjective par negative marking nahi lagti).</p>
        <div class="table-wrap"><table>
          <thead><tr><th>Exam</th><th>Student</th><th>Objective Score</th><th>Subjective Score</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>${rows.map(r => `<tr>
            <td><b>${app.esc(r.test.title)}</b></td>
            <td><b>${app.esc(r.stu.name)}</b> <span style="font-size:11px;color:var(--muted);">(${app.esc(r.stu.admNo)})</span></td>
            <td>${r.att.objectiveScore ?? 0}</td>
            <td><b>${r.att.subjectiveScore !== undefined ? r.att.subjectiveScore : 'Pending'}</b></td>
            <td><span class="badge ${r.att.evaluationStatus === 'Evaluated' ? 'b-green' : 'b-amber'}">${app.esc(r.att.evaluationStatus || 'Pending')}</span></td>
            <td><button class="btn btn-primary btn-sm" onclick="TeaExamMod.openSubjectiveCheckModal('${r.test.id}','${r.stuId}')">Check Copy</button></td>
          </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:18px;">Koi subjective copy checking pending nahi hai.</td></tr>`}</tbody>
        </table></div>
      `;
    } else {
      const attMap = (app.data.examAttempts || {})[TeaExamMod.activeTestId] || {};
      const ranked = Object.entries(attMap).map(([sid, a]) => ({
        sid,
        stu: (app.data.students || {})[sid] || { name: a.studentName || sid, admNo: "-" },
        ...a
      })).sort((a, b) => Number(b.score || 0) - Number(a.score || 0));

      bodyHtml = `
        <div class="toolbar">
          <select onchange="TeaExamMod.activeTestId=this.value;TeacherApp.renderAll()">
            ${tests.map(t => `<option value="${t.id}" ${t.id === TeaExamMod.activeTestId ? 'selected' : ''}>${app.esc(t.title)}</option>`).join("")}
          </select>
          ${curTest ? `<button class="btn ${curTest.resultPublished ? "btn-outline" : "btn-success"} btn-sm" onclick="TeaExamMod.toggleResultPublish('${curTest.id}', ${curTest.resultPublished === true})">${curTest.resultPublished ? "Hide Result" : "Publish Result"}</button>` : ""}
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Rank</th><th>Student</th><th>Score</th><th>Correct / Wrong</th><th>Eval Status</th><th>Marksheet</th></tr></thead>
          <tbody>${ranked.map((r, i) => `<tr>
            <td><b>#${i + 1}</b></td>
            <td><b>${app.esc(r.stu.name)}</b> (${app.esc(r.stu.admNo)})</td>
            <td><b>${r.score}</b> / ${r.totalMarks || '—'}</td>
            <td><span style="color:var(--success);font-weight:700;">${r.correct || 0}✓</span> / <span style="color:var(--danger);font-weight:700;">${r.wrong || 0}✕</span></td>
            <td><span class="badge ${r.evaluationStatus === 'Pending Manual Check' ? 'b-amber' : 'b-green'}">${app.esc(r.evaluationStatus || 'Evaluated')}</span></td>
            <td style="display:flex;gap:4px;">
              ${r.hasSubjective ? `<button class="btn btn-outline btn-sm" onclick="TeaExamMod.openSubjectiveCheckModal('${TeaExamMod.activeTestId}','${r.sid}')">Check</button>` : ""}
              <button class="btn btn-primary btn-sm" onclick="TeaExamMod.printMarksheet('${TeaExamMod.activeTestId}','${r.sid}')">A4 Marksheet</button>
            </td>
          </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:18px;">Abhi kisi student ne yeh exam submit nahi kiya hai.</td></tr>`}</tbody>
        </table></div>
      `;
    }

    el.innerHTML = `<div class="card">
      <div class="card-header">
        <div class="card-title">Online Exam Suite PRO</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn ${tab === 'exams' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="TeaExamMod.subTab='exams';TeacherApp.renderAll()">Exams</button>
          <button class="btn ${tab === 'monitor' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="TeaExamMod.subTab='monitor';TeacherApp.renderAll()">Live Monitor</button>
          <button class="btn ${tab === 'subjective' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="TeaExamMod.subTab='subjective';TeacherApp.renderAll()">Copy Check ${pendingSubjCount ? `(${pendingSubjCount})` : ''}</button>
          <button class="btn ${tab === 'results' ? 'btn-primary' : 'btn-outline'} btn-sm" onclick="TeaExamMod.subTab='results';TeacherApp.renderAll()">Ranks &amp; Marksheets</button>
          <button class="btn btn-success btn-sm" onclick="TeaExamMod.openCreateTestModal()">+ New Exam</button>
        </div>
      </div>
      ${bodyHtml}
    </div>`;
  }
});
