/* =========================================================================
   MODULE: CENTRAL CHAPTER-WISE QUESTION BANK (modules/question-bank.js)
   Permanent reusable Subject -> Chapter repository for Objective MCQs &
   Subjective Questions with 1-Click Import into OMR / Board / CBT Exams.
   ========================================================================= */
window.QuestionBankMod = {
  search: "",
  subjectFilter: "ALL",
  chapterFilter: "ALL",
  typeFilter: "ALL", // ALL | mcq | subjective
  diffFilter: "ALL", // ALL | Easy | Medium | Hard
  selectedIds: {},

  _pickerState: {
    mode: "mcq",
    subject: "ALL",
    chapter: "ALL",
    search: "",
    selected: {},
    onConfirm: null
  },

  getAllItems(app = EduSaaS) {
    return Object.values((app.data && app.data.questionBank) || {})
      .filter(x => x && typeof x === "object")
      .sort((a, b) => (b.ts || 0) - (a.ts || 0));
  },

  getSubjects(items) {
    const set = new Set();
    (items || []).forEach(x => { if (x.subject) set.add(String(x.subject).trim()); });
    Object.values(EduSaaS.data.courses || {}).forEach(c => {
      String(c.subjects || "").split(",").map(s => s.trim()).filter(Boolean).forEach(s => set.add(s));
    });
    return Array.from(set).sort();
  },

  getChapters(items, subjectFilter = "ALL") {
    const set = new Set();
    (items || []).forEach(x => {
      if (subjectFilter !== "ALL" && String(x.subject || "").trim() !== subjectFilter) return;
      if (x.chapter) set.add(String(x.chapter).trim());
    });
    return Array.from(set).sort();
  },

  toggleSelect(id, checked) {
    if (checked) this.selectedIds[id] = true;
    else delete this.selectedIds[id];
    EduSaaS.renderAll();
  },

  toggleSelectAllFiltered(ids, checked) {
    (ids || []).forEach(id => {
      if (checked) this.selectedIds[id] = true;
      else delete this.selectedIds[id];
    });
    EduSaaS.renderAll();
  },

  clearSelection() {
    this.selectedIds = {};
    EduSaaS.renderAll();
  },

  openAddEditModal(editId = "") {
    if (!EduSaaS.canWrite()) return;
    const item = editId ? ((EduSaaS.data.questionBank || {})[editId] || null) : null;
    const all = this.getAllItems();
    const subjects = this.getSubjects(all);
    const chapters = this.getChapters(all, "ALL");
    const qType = item?.type || "mcq";

    EduSaaS.modal(item ? "Edit Question Bank Item" : "Add Question to Central Bank", `
      <div class="form-grid">
        <div class="form-group">
          <label>Subject *</label>
          <input class="input" id="qbmSub" list="qbmSubList" value="${EduSaaS.esc(item?.subject || (this.subjectFilter !== "ALL" ? this.subjectFilter : ""))}" placeholder="e.g. Physics, Hindi, Maths" />
          <datalist id="qbmSubList">${subjects.map(s => `<option value="${EduSaaS.esc(s)}"></option>`).join("")}</datalist>
        </div>
        <div class="form-group">
          <label>Chapter / Topic *</label>
          <input class="input" id="qbmChap" list="qbmChapList" value="${EduSaaS.esc(item?.chapter || (this.chapterFilter !== "ALL" ? this.chapterFilter : ""))}" placeholder="e.g. Chapter 1: Electrostatics" />
          <datalist id="qbmChapList">${chapters.map(c => `<option value="${EduSaaS.esc(c)}"></option>`).join("")}</datalist>
        </div>
        <div class="form-group">
          <label>Question Type</label>
          <select id="qbmType" onchange="QuestionBankMod._toggleModalTypeFields(this.value)">
            <option value="mcq" ${qType === "mcq" ? "selected" : ""}>Objective (MCQ)</option>
            <option value="subjective" ${qType === "subjective" ? "selected" : ""}>Subjective (Short / Long)</option>
          </select>
        </div>
        <div class="form-group">
          <label>Difficulty &amp; Marks</label>
          <div style="display:flex;gap:6px;">
            <select id="qbmDiff" style="flex:1;">
              ${["Easy", "Medium", "Hard"].map(d => `<option value="${d}" ${(item?.difficulty || "Medium") === d ? "selected" : ""}>${d}</option>`).join("")}
            </select>
            <input type="number" class="input" id="qbmMarks" style="width:76px;" value="${Number(item?.marks || (qType === "subjective" ? 2 : 1))}" min="1" />
          </div>
        </div>
        <div class="form-group full">
          <label>Question Text * <span style="font-weight:400;color:var(--muted);">(Supports x^2, H_2O, \\frac{a}{b})</span></label>
          <textarea id="qbmText" rows="2" placeholder="Prashn yahan likhein...">${EduSaaS.esc(item?.q || "")}</textarea>
        </div>
      </div>

      <div id="qbmMcqFields" style="display:${qType === "mcq" ? "block" : "none"};margin-top:6px;">
        <div class="form-grid">
          <div class="form-group"><label>Option (A) *</label><input class="input" id="qbmA" value="${EduSaaS.esc(item?.A || "")}" /></div>
          <div class="form-group"><label>Option (B) *</label><input class="input" id="qbmB" value="${EduSaaS.esc(item?.B || "")}" /></div>
          <div class="form-group"><label>Option (C)</label><input class="input" id="qbmC" value="${EduSaaS.esc(item?.C || "")}" /></div>
          <div class="form-group"><label>Option (D)</label><input class="input" id="qbmD" value="${EduSaaS.esc(item?.D || "")}" /></div>
          <div class="form-group">
            <label>Correct Answer</label>
            <select id="qbmAns">
              ${["A", "B", "C", "D"].map(o => `<option value="${o}" ${(item?.ans || "A") === o ? "selected" : ""}>${o}</option>`).join("")}
            </select>
          </div>
          <div class="form-group"><label>Diagram URL (Optional)</label><input class="input" id="qbmImg" value="${EduSaaS.esc(item?.imageUrl || "")}" placeholder="https://..." /></div>
          <div class="form-group full"><label>Solution / Explanation (Optional)</label><input class="input" id="qbmExp" value="${EduSaaS.esc(item?.exp || "")}" placeholder="Short formula or explanation" /></div>
        </div>
      </div>

      <div id="qbmSubjFields" style="display:${qType === "subjective" ? "block" : "none"};margin-top:6px;">
        <div class="form-grid">
          <div class="form-group">
            <label>Subjective Category</label>
            <select id="qbmSubjCat">
              <option value="short" ${(item?.category || "short") === "short" ? "selected" : ""}>Short Answer (लघु उत्तरीय)</option>
              <option value="long" ${item?.category === "long" ? "selected" : ""}>Long Answer (दीर्घ उत्तरीय)</option>
            </select>
          </div>
          <div class="form-group"><label>Diagram URL (Optional)</label><input class="input" id="qbmSubjImg" value="${EduSaaS.esc(item?.imageUrl || "")}" placeholder="https://..." /></div>
          <div class="form-group full"><label>OR / अथवा Alternative Question (Optional)</label><textarea id="qbmOr" rows="2" placeholder="Agar OR me dusra prashn dena ho...">${EduSaaS.esc(item?.orQ || "")}</textarea></div>
        </div>
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button type="button" class="btn btn-primary" onclick="QuestionBankMod.saveItem('${EduSaaS.esc(editId)}')">${item ? "Update Question" : "Save to Bank"}</button>
      </div>
    `, "640px");
  },

  _toggleModalTypeFields(val) {
    const m = document.getElementById("qbmMcqFields");
    const s = document.getElementById("qbmSubjFields");
    if (m) m.style.display = val === "mcq" ? "block" : "none";
    if (s) s.style.display = val === "subjective" ? "block" : "none";
  },

  async saveItem(editId = "") {
    if (!EduSaaS.canWrite()) return;
    const subject = (document.getElementById("qbmSub")?.value || "").trim();
    const chapter = (document.getElementById("qbmChap")?.value || "").trim() || "General";
    const type = document.getElementById("qbmType")?.value || "mcq";
    const difficulty = document.getElementById("qbmDiff")?.value || "Medium";
    const marks = Math.max(1, Number(document.getElementById("qbmMarks")?.value || 1));
    const q = (document.getElementById("qbmText")?.value || "").trim();
    if (!subject || !q) return EduSaaS.toast("Subject aur Question Text zaroori hai.");

    const id = editId || ("QB_" + Date.now() + "_" + Math.floor(Math.random() * 1000));
    const payload = {
      id, subject, chapter, type, difficulty, marks, q,
      updatedAt: EduSaaS.today(),
      ts: Date.now()
    };

    if (type === "mcq") {
      payload.A = (document.getElementById("qbmA")?.value || "").trim();
      payload.B = (document.getElementById("qbmB")?.value || "").trim();
      payload.C = (document.getElementById("qbmC")?.value || "").trim();
      payload.D = (document.getElementById("qbmD")?.value || "").trim();
      payload.ans = document.getElementById("qbmAns")?.value || "A";
      payload.exp = (document.getElementById("qbmExp")?.value || "").trim();
      payload.imageUrl = (document.getElementById("qbmImg")?.value || "").trim();
      if (!payload.A || !payload.B) return EduSaaS.toast("Kam se kam Option A aur B dalein.");
    } else {
      payload.category = document.getElementById("qbmSubjCat")?.value || "short";
      payload.orQ = (document.getElementById("qbmOr")?.value || "").trim();
      payload.imageUrl = (document.getElementById("qbmSubjImg")?.value || "").trim();
    }

    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/questionBank/${id}`).set(payload);
    EduSaaS.log("QUESTION_BANK_SAVE", `${subject} / ${chapter} (${type.toUpperCase()})`);
    EduSaaS.closeModal();
    EduSaaS.toast(editId ? "Question updated!" : "Question added to Central Bank!");
  },

  async deleteItem(id) {
    if (!EduSaaS.canWrite()) return;
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/questionBank/${id}`).remove();
    delete this.selectedIds[id];
    EduSaaS.toast("Question deleted from Bank");
  },

  /* Pull questions from an existing OMR / Mixed exam into Central Bank */
  openImportFromExamModal() {
    if (!EduSaaS.canWrite()) return;
    const exams = Object.values(EduSaaS.data.fullExams || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    if (!exams.length) return EduSaaS.toast("Pehle Offline/OMR Exam me koi exam banayein.");

    EduSaaS.modal("Save Existing Exam Questions into Central Bank", `
      <div class="form-grid">
        <div class="form-group full">
          <label>Select Source Exam *</label>
          <select id="qbImpExamSel">
            ${exams.map(ex => {
              const mCnt = Array.isArray(ex.masterQuestions) ? ex.masterQuestions.length : Object.keys(ex.masterQuestions || {}).length;
              const sCnt = Array.isArray(ex.subjectiveQuestions) ? ex.subjectiveQuestions.length : Object.keys(ex.subjectiveQuestions || {}).length;
              return `<option value="${EduSaaS.esc(ex.id)}">${EduSaaS.esc(ex.title || ex.name)} (${EduSaaS.esc(ex.subject || "General")} · ${mCnt} MCQ, ${sCnt} Subj)</option>`;
            }).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Tag Subject *</label>
          <input class="input" id="qbImpSub" value="${EduSaaS.esc(exams[0]?.subject || "")}" placeholder="e.g. Hindi, Physics" />
        </div>
        <div class="form-group">
          <label>Tag Chapter / Topic *</label>
          <input class="input" id="qbImpChap" value="Full Syllabus" placeholder="e.g. Chapter 1" />
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button type="button" class="btn btn-primary" onclick="QuestionBankMod.runImportFromExam()">Save All to Bank</button>
      </div>
    `, "520px");
  },

  async runImportFromExam(explicitExamId = "", explicitSub = "", explicitChap = "") {
    if (!EduSaaS.canWrite()) return;
    const exId = explicitExamId || document.getElementById("qbImpExamSel")?.value;
    const ex = (EduSaaS.data.fullExams || {})[exId];
    if (!ex) return EduSaaS.toast("Exam select karein");
    const subject = (explicitSub || document.getElementById("qbImpSub")?.value || ex.subject || "General").trim();
    const chapter = (explicitChap || document.getElementById("qbImpChap")?.value || ex.title || "General").trim();

    const existingTexts = new Set(this.getAllItems().map(x => String(x.q || "").trim().toLowerCase()));
    const updates = {};
    let added = 0;

    const mcqs = Array.isArray(ex.masterQuestions) ? ex.masterQuestions : Object.values(ex.masterQuestions || {});
    mcqs.forEach((m, i) => {
      const txt = String(m?.q || "").trim();
      if (!txt || existingTexts.has(txt.toLowerCase())) return;
      existingTexts.add(txt.toLowerCase());
      const id = `QB_${Date.now()}_M${i}_${Math.floor(Math.random() * 999)}`;
      updates[id] = {
        id, subject, chapter, type: "mcq", difficulty: "Medium",
        marks: Number(m.marks || ex.marksPerQ || 1),
        q: txt, A: m.A || "", B: m.B || "", C: m.C || "", D: m.D || "",
        ans: m.ans || "A", exp: m.exp || "", imageUrl: m.imageUrl || "",
        updatedAt: EduSaaS.today(), ts: Date.now() + i
      };
      added++;
    });

    const subjs = Array.isArray(ex.subjectiveQuestions) ? ex.subjectiveQuestions : Object.values(ex.subjectiveQuestions || {});
    subjs.forEach((s, i) => {
      const txt = String(s?.q || "").trim();
      if (!txt || existingTexts.has(txt.toLowerCase())) return;
      existingTexts.add(txt.toLowerCase());
      const id = `QB_${Date.now()}_S${i}_${Math.floor(Math.random() * 999)}`;
      updates[id] = {
        id, subject, chapter, type: "subjective", difficulty: "Medium",
        category: s.category || "short",
        marks: Number(s.marks || (s.category === "long" ? 5 : 2)),
        q: txt, orQ: s.orQ || "", imageUrl: s.imageUrl || "",
        updatedAt: EduSaaS.today(), ts: Date.now() + 1000 + i
      };
      added++;
    });

    if (!added) {
      if (!explicitExamId) EduSaaS.closeModal();
      return EduSaaS.toast("Saare questions pehle se Question Bank me saved hain!");
    }
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/questionBank`).update(updates);
    EduSaaS.log("QUESTION_BANK_IMPORT", `Imported ${added} questions from ${ex.title || ex.name}`);
    if (!explicitExamId) EduSaaS.closeModal();
    EduSaaS.toast(`${added} unique questions Central Bank me save ho gaye!`);
  },

  /* Bulk Push Selected Questions into an Offline/OMR Exam or Online CBT Test */
  openPushToExamModal() {
    if (!EduSaaS.canWrite()) return;
    const selIds = Object.keys(this.selectedIds || {}).filter(id => (EduSaaS.data.questionBank || {})[id]);
    if (!selIds.length) return EduSaaS.toast("Pehle checkbox tick karke questions select karein.");
    const selItems = selIds.map(id => EduSaaS.data.questionBank[id]);
    const mcqCnt = selItems.filter(x => x.type !== "subjective").length;
    const subjCnt = selItems.filter(x => x.type === "subjective").length;

    const fullExams = Object.values(EduSaaS.data.fullExams || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const cbtTests = Object.values(EduSaaS.data.mcqTests || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0));

    EduSaaS.modal(`Push ${selItems.length} Question(s) to Exam`, `
      <div style="font-size:12.5px;color:var(--muted);margin-bottom:12px;">
        Selected: <b>${mcqCnt} Objective MCQ</b> · <b>${subjCnt} Subjective</b>
      </div>
      <div class="form-group">
        <label>Target Exam Type</label>
        <select id="qbPushDest" onchange="QuestionBankMod._refreshPushTargetList(this.value)">
          <option value="fullexam">Offline / OMR / Board Exam Paper (${fullExams.length})</option>
          <option value="cbt">Online CBT Exam (${cbtTests.length} · MCQs only)</option>
        </select>
      </div>
      <div class="form-group" id="qbPushFullBox">
        <label>Select Offline / OMR Exam</label>
        <select id="qbPushFullSel">
          ${fullExams.map(ex => `<option value="${EduSaaS.esc(ex.id)}">${EduSaaS.esc(ex.title || ex.name)} (${EduSaaS.esc(ex.subject || "")})</option>`).join("") || `<option value="">No OMR exams created yet</option>`}
        </select>
      </div>
      <div class="form-group" id="qbPushCbtBox" style="display:none;">
        <label>Select Online CBT Exam</label>
        <select id="qbPushCbtSel">
          ${cbtTests.map(t => `<option value="${EduSaaS.esc(t.id)}">${EduSaaS.esc(t.title)} (${EduSaaS.esc(t.batch || "All")})</option>`).join("") || `<option value="">No CBT exams created yet</option>`}
        </select>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
        <button type="button" class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button type="button" class="btn btn-primary" onclick="QuestionBankMod.executePushToExam()">Add to Selected Exam</button>
      </div>
    `, "500px");
  },

  _refreshPushTargetList(dest) {
    const f = document.getElementById("qbPushFullBox");
    const c = document.getElementById("qbPushCbtBox");
    if (f) f.style.display = dest === "fullexam" ? "block" : "none";
    if (c) c.style.display = dest === "cbt" ? "block" : "none";
  },

  async executePushToExam() {
    if (!EduSaaS.canWrite()) return;
    const selIds = Object.keys(this.selectedIds || {}).filter(id => (EduSaaS.data.questionBank || {})[id]);
    const selItems = selIds.map(id => EduSaaS.data.questionBank[id]);
    const dest = document.getElementById("qbPushDest")?.value || "fullexam";

    if (dest === "fullexam") {
      const exId = document.getElementById("qbPushFullSel")?.value;
      const ex = (EduSaaS.data.fullExams || {})[exId];
      if (!ex) return EduSaaS.toast("Valid OMR Exam select karein");
      const curMcq = Array.isArray(ex.masterQuestions) ? [...ex.masterQuestions] : Object.values(ex.masterQuestions || {});
      const curSubj = Array.isArray(ex.subjectiveQuestions) ? [...ex.subjectiveQuestions] : Object.values(ex.subjectiveQuestions || {});
      let mAdd = 0, sAdd = 0;

      selItems.forEach(item => {
        if (item.type === "subjective") {
          curSubj.push({
            id: "SQ_" + Date.now() + "_" + Math.floor(Math.random() * 999),
            q: item.q, orQ: item.orQ || "", category: item.category || "short",
            marks: Number(item.marks || 2), imageUrl: item.imageUrl || ""
          });
          sAdd++;
        } else {
          curMcq.push({
            q: item.q, A: item.A || "", B: item.B || "", C: item.C || "", D: item.D || "",
            ans: item.ans || "A", marks: Number(item.marks || 1),
            exp: item.exp || "", imageUrl: item.imageUrl || ""
          });
          mAdd++;
        }
      });

      const ref = EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/fullExams/${exId}`);
      await ref.update({
        masterQuestions: curMcq,
        subjectiveQuestions: curSubj,
        totalQuestions: Math.max(Number(ex.totalQuestions || 0), curMcq.length)
      });
      if (mAdd > 0) {
        const keyMap = {};
        curMcq.forEach((m, i) => { keyMap[i + 1] = m.ans || "A"; });
        await ref.child("answerKey").set(keyMap);
      }
      this.selectedIds = {};
      EduSaaS.closeModal();
      EduSaaS.toast(`Added ${mAdd} MCQ & ${sAdd} Subjective Q(s) to ${ex.title || ex.name}!`);
      return;
    }

    // Online CBT Exam
    const tId = document.getElementById("qbPushCbtSel")?.value;
    const t = (EduSaaS.data.mcqTests || {})[tId];
    if (!t) return EduSaaS.toast("Valid CBT Exam select karein");
    const mcqs = selItems.filter(x => x.type !== "subjective");
    if (!mcqs.length) return EduSaaS.toast("CBT Exam me sirf Objective MCQ add ho sakte hain.");
    const curQs = Array.isArray(t.questions) ? [...t.questions] : Object.values(t.questions || {});
    const curKeys = { ...((EduSaaS.data.examKeys || {})[tId] || {}) };
    mcqs.forEach(m => {
      const idx = curQs.length;
      curQs.push({
        q: m.q, A: m.A || "", B: m.B || "", C: m.C || "", D: m.D || "",
        section: m.subject || "General", marks: Number(m.marks || t.defaultMarks || 2)
      });
      curKeys[idx] = { ans: m.ans || "A", exp: m.exp || "" };
    });
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/mcqTests/${tId}/questions`).set(curQs);
    await EduSaaS.db.ref(`${EduSaaS.TENANT_ROOT}/${EduSaaS.session.tenantId}/examKeys/${tId}`).set(curKeys);
    this.selectedIds = {};
    EduSaaS.closeModal();
    EduSaaS.toast(`${mcqs.length} MCQ(s) CBT Exam "${t.title}" me add ho gaye!`);
  },

  /* Reusable Picker Modal invoked directly from Question Paper Studio (Step 3) */
  openPickerModal({ mode = "mcq", defaultSubject = "", onConfirm }) {
    const all = this.getAllItems().filter(x => (mode === "subjective" ? x.type === "subjective" : x.type !== "subjective"));
    if (!all.length) {
      EduSaaS.toast(`Central Question Bank me abhi koi ${mode === "subjective" ? "Subjective" : "MCQ"} question nahi hai. Pehle Question Bank tab me questions add ya import karein.`);
      return;
    }
    const subjects = this.getSubjects(all);
    const matchedSub = subjects.find(s => s.toLowerCase() === String(defaultSubject || "").toLowerCase()) || "ALL";
    this._pickerState = {
      mode,
      subject: matchedSub,
      chapter: "ALL",
      search: "",
      selected: {},
      onConfirm
    };
    this._renderPickerModal();
  },

  _renderPickerModal() {
    const st = this._pickerState;
    const all = this.getAllItems().filter(x => (st.mode === "subjective" ? x.type === "subjective" : x.type !== "subjective"));
    const subjects = this.getSubjects(all);
    const chapters = this.getChapters(all, st.subject);
    const q = (st.search || "").toLowerCase();
    const filtered = all.filter(x => {
      if (st.subject !== "ALL" && String(x.subject || "").trim() !== st.subject) return false;
      if (st.chapter !== "ALL" && String(x.chapter || "").trim() !== st.chapter) return false;
      if (q && !`${x.q} ${x.chapter} ${x.subject} ${x.A || ""} ${x.B || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const selCount = Object.keys(st.selected).length;

    EduSaaS.modal(`Import ${st.mode === "subjective" ? "Subjective" : "Objective MCQ"} from Question Bank`, `
      <div class="toolbar" style="margin-bottom:10px;">
        <select onchange="QuestionBankMod._pickerState.subject=this.value;QuestionBankMod._pickerState.chapter='ALL';QuestionBankMod._renderPickerModal()">
          <option value="ALL">All Subjects</option>
          ${subjects.map(s => `<option value="${EduSaaS.esc(s)}" ${st.subject === s ? "selected" : ""}>${EduSaaS.esc(s)}</option>`).join("")}
        </select>
        <select onchange="QuestionBankMod._pickerState.chapter=this.value;QuestionBankMod._renderPickerModal()">
          <option value="ALL">All Chapters</option>
          ${chapters.map(c => `<option value="${EduSaaS.esc(c)}" ${st.chapter === c ? "selected" : ""}>${EduSaaS.esc(c)}</option>`).join("")}
        </select>
        <input class="input" style="flex:1;min-width:150px;" placeholder="Search question..." value="${EduSaaS.esc(st.search)}" oninput="QuestionBankMod._pickerState.search=this.value;QuestionBankMod._renderPickerModal()" />
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-size:12px;">
        <span>Showing <b>${filtered.length}</b> · Selected: <b style="color:var(--primary);">${selCount}</b></span>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-outline btn-sm" onclick="QuestionBankMod._pickerSelectFiltered(true)">Select All Shown</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="QuestionBankMod._pickerSelectFiltered(false)">Clear</button>
        </div>
      </div>
      <div style="max-height:310px;overflow-y:auto;border:1px solid var(--border);border-radius:8px;">
        ${filtered.map(item => {
          const checked = Boolean(st.selected[item.id]);
          return `
            <label style="display:flex;gap:10px;align-items:flex-start;padding:9px 11px;border-bottom:1px solid var(--border);cursor:pointer;background:${checked ? '#eff6ff' : '#fff'};">
              <input type="checkbox" ${checked ? "checked" : ""} onchange="QuestionBankMod._pickerToggle('${item.id}',this.checked)" style="margin-top:3px;" />
              <div style="flex:1;min-width:0;font-size:12.5px;">
                <div style="font-weight:700;color:var(--text);">${EduSaaS.esc(item.q)}</div>
                <div style="font-size:11px;color:var(--muted);margin-top:2px;">
                  ${EduSaaS.esc(item.subject)} · ${EduSaaS.esc(item.chapter)} · ${EduSaaS.esc(item.difficulty || "Medium")} · ${item.marks || 1}M
                  ${item.type !== "subjective" ? ` · Key: <b>${EduSaaS.esc(item.ans || "A")}</b>` : ` · ${EduSaaS.esc(item.category || "short")}`}
                </div>
              </div>
            </label>
          `;
        }).join("") || `<div style="padding:20px;text-align:center;color:var(--muted);font-size:12.5px;">No matching questions in bank.</div>`}
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn btn-outline" onclick="EduSaaS.closeModal()">Cancel</button>
        <button type="button" class="btn btn-primary" ${selCount ? "" : "disabled"} onclick="QuestionBankMod._confirmPicker()">Import ${selCount} Question(s)</button>
      </div>
    `, "720px");
  },

  _pickerToggle(id, checked) {
    if (checked) this._pickerState.selected[id] = true;
    else delete this._pickerState.selected[id];
    this._renderPickerModal();
  },

  _pickerSelectFiltered(selectAll) {
    const st = this._pickerState;
    if (!selectAll) {
      st.selected = {};
      return this._renderPickerModal();
    }
    const all = this.getAllItems().filter(x => (st.mode === "subjective" ? x.type === "subjective" : x.type !== "subjective"));
    const q = (st.search || "").toLowerCase();
    all.forEach(x => {
      if (st.subject !== "ALL" && String(x.subject || "").trim() !== st.subject) return;
      if (st.chapter !== "ALL" && String(x.chapter || "").trim() !== st.chapter) return;
      if (q && !`${x.q} ${x.chapter} ${x.subject} ${x.A || ""} ${x.B || ""}`.toLowerCase().includes(q)) return;
      st.selected[x.id] = true;
    });
    this._renderPickerModal();
  },

  async _confirmPicker() {
    const st = this._pickerState;
    const chosen = Object.keys(st.selected).map(id => (EduSaaS.data.questionBank || {})[id]).filter(Boolean);
    EduSaaS.closeModal();
    if (chosen.length && typeof st.onConfirm === "function") {
      await st.onConfirm(chosen);
    }
  },

  exportBankJSON() {
    const items = this.getAllItems();
    if (!items.length) return EduSaaS.toast("Question Bank abhi khali hai");
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `question-bank-${EduSaaS.today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    EduSaaS.toast(`Exported ${items.length} questions!`);
  }
};

EduSaaS.registerModule({
  id: "questionbank",
  title: "Question Bank",
  shortTitle: "Q-Bank",
  icon: "library_books",
  featureKey: null,
  order: 11.5,
  render(el, app) {
    const all = QuestionBankMod.getAllItems(app);
    const subjects = QuestionBankMod.getSubjects(all);
    const chapters = QuestionBankMod.getChapters(all, QuestionBankMod.subjectFilter);
    const q = (QuestionBankMod.search || "").toLowerCase();

    const filtered = all.filter(x => {
      if (QuestionBankMod.subjectFilter !== "ALL" && String(x.subject || "").trim() !== QuestionBankMod.subjectFilter) return false;
      if (QuestionBankMod.chapterFilter !== "ALL" && String(x.chapter || "").trim() !== QuestionBankMod.chapterFilter) return false;
      if (QuestionBankMod.typeFilter !== "ALL" && (x.type || "mcq") !== QuestionBankMod.typeFilter) return false;
      if (QuestionBankMod.diffFilter !== "ALL" && (x.difficulty || "Medium") !== QuestionBankMod.diffFilter) return false;
      if (q && !`${x.q} ${x.subject} ${x.chapter} ${x.A || ""} ${x.B || ""} ${x.C || ""} ${x.D || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const mcqCount = all.filter(x => x.type !== "subjective").length;
    const subjCount = all.filter(x => x.type === "subjective").length;
    const chapterCount = QuestionBankMod.getChapters(all, "ALL").length;
    const selCount = Object.keys(QuestionBankMod.selectedIds || {}).filter(id => (app.data.questionBank || {})[id]).length;
    const filteredIds = filtered.map(x => x.id);
    const allShownSelected = filteredIds.length > 0 && filteredIds.every(id => QuestionBankMod.selectedIds[id]);

    el.innerHTML = `
      <div class="kpi-grid" style="margin-bottom:14px;">
        <div class="kpi-card"><div class="kpi-label">Total Bank Questions</div><div class="kpi-val" style="font-variant-numeric:tabular-nums;">${all.length}</div><div style="font-size:11px;color:var(--muted);">${mcqCount} MCQ · ${subjCount} Subjective</div></div>
        <div class="kpi-card"><div class="kpi-label">Subjects Covered</div><div class="kpi-val" style="color:var(--primary);font-variant-numeric:tabular-nums;">${subjects.length}</div></div>
        <div class="kpi-card"><div class="kpi-label">Chapters / Topics</div><div class="kpi-val" style="color:#16a34a;font-variant-numeric:tabular-nums;">${chapterCount}</div></div>
        <div class="kpi-card"><div class="kpi-label">Selected for Exam</div><div class="kpi-val" style="color:#d97706;font-variant-numeric:tabular-nums;">${selCount}</div></div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Central Chapter-wise Question Bank</div>
            <div style="font-size:12px;color:var(--muted);margin-top:2px;">Ek baar save karein — kisi bhi OMR, Board ya Online CBT exam me 1-click reuse karein</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${selCount > 0 ? `<button class="btn btn-success btn-sm" onclick="QuestionBankMod.openPushToExamModal()">Push ${selCount} to Exam →</button>` : ""}
            <button class="btn btn-outline btn-sm" onclick="QuestionBankMod.openImportFromExamModal()">Pull from Exam</button>
            <button class="btn btn-outline btn-sm" onclick="QuestionBankMod.exportBankJSON()">Export JSON</button>
            <button class="btn btn-primary btn-sm" onclick="QuestionBankMod.openAddEditModal()">+ Add Question</button>
          </div>
        </div>

        <div class="toolbar">
          <input class="input" style="flex:1;min-width:170px;" placeholder="Search question, chapter, options..." value="${app.esc(QuestionBankMod.search)}" oninput="QuestionBankMod.search=this.value;EduSaaS.renderAll()" />
          <select onchange="QuestionBankMod.subjectFilter=this.value;QuestionBankMod.chapterFilter='ALL';EduSaaS.renderAll()">
            <option value="ALL">All Subjects</option>
            ${subjects.map(s => `<option value="${app.esc(s)}" ${QuestionBankMod.subjectFilter === s ? "selected" : ""}>${app.esc(s)}</option>`).join("")}
          </select>
          <select onchange="QuestionBankMod.chapterFilter=this.value;EduSaaS.renderAll()">
            <option value="ALL">All Chapters</option>
            ${chapters.map(c => `<option value="${app.esc(c)}" ${QuestionBankMod.chapterFilter === c ? "selected" : ""}>${app.esc(c)}</option>`).join("")}
          </select>
          <select onchange="QuestionBankMod.typeFilter=this.value;EduSaaS.renderAll()">
            <option value="ALL" ${QuestionBankMod.typeFilter === "ALL" ? "selected" : ""}>All Types</option>
            <option value="mcq" ${QuestionBankMod.typeFilter === "mcq" ? "selected" : ""}>Objective MCQ</option>
            <option value="subjective" ${QuestionBankMod.typeFilter === "subjective" ? "selected" : ""}>Subjective</option>
          </select>
          <select onchange="QuestionBankMod.diffFilter=this.value;EduSaaS.renderAll()">
            <option value="ALL" ${QuestionBankMod.diffFilter === "ALL" ? "selected" : ""}>All Difficulty</option>
            <option value="Easy" ${QuestionBankMod.diffFilter === "Easy" ? "selected" : ""}>Easy</option>
            <option value="Medium" ${QuestionBankMod.diffFilter === "Medium" ? "selected" : ""}>Medium</option>
            <option value="Hard" ${QuestionBankMod.diffFilter === "Hard" ? "selected" : ""}>Hard</option>
          </select>
        </div>

        <div class="table-wrap"><table>
          <thead>
            <tr>
              <th style="width:32px;"><input type="checkbox" ${allShownSelected ? "checked" : ""} onchange='QuestionBankMod.toggleSelectAllFiltered(${JSON.stringify(filteredIds)}, this.checked)' /></th>
              <th>Subject &amp; Chapter</th>
              <th>Question &amp; Options</th>
              <th>Type / Key</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>${filtered.map(item => {
            const isSel = Boolean(QuestionBankMod.selectedIds[item.id]);
            const fmt = (t) => window.YouNexPaperEngine ? window.YouNexPaperEngine.formatMathHtml(t) : app.esc(t);
            return `<tr>
              <td><input type="checkbox" ${isSel ? "checked" : ""} onchange="QuestionBankMod.toggleSelect('${item.id}',this.checked)" /></td>
              <td>
                <b>${app.esc(item.subject || "General")}</b>
                <div style="font-size:11px;color:var(--muted);">${app.esc(item.chapter || "General")} · ${app.esc(item.difficulty || "Medium")}</div>
              </td>
              <td style="white-space:normal;min-width:250px;">
                <div style="font-weight:700;">${fmt(item.q)}</div>
                ${item.type !== "subjective"
                  ? `<div style="font-size:11.5px;color:var(--muted);margin-top:3px;">(A) ${fmt(item.A)} · (B) ${fmt(item.B)}${item.C ? ` · (C) ${fmt(item.C)}` : ""}${item.D ? ` · (D) ${fmt(item.D)}` : ""}</div>`
                  : (item.orQ ? `<div style="font-size:11px;color:var(--muted);margin-top:2px;"><b>OR:</b> ${fmt(item.orQ)}</div>` : "")}
              </td>
              <td style="font-variant-numeric:tabular-nums;">
                <div style="font-size:12px;font-weight:700;color:${item.type === 'subjective' ? '#7c3aed' : '#2563eb'};">${item.type === "subjective" ? `Subj (${item.category || "short"})` : `MCQ · Ans ${app.esc(item.ans || "A")}`}</div>
                <div style="font-size:11px;color:var(--muted);">${Number(item.marks || 1)} Marks</div>
              </td>
              <td style="white-space:nowrap;">
                <button class="btn btn-outline btn-sm" onclick="QuestionBankMod.openAddEditModal('${item.id}')">Edit</button>
                <button class="btn btn-danger btn-sm" onclick="QuestionBankMod.deleteItem('${item.id}')">Delete</button>
              </td>
            </tr>`;
          }).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:24px;">Question Bank khali hai. "+ Add Question" ya "Pull from Exam" se chapter-wise questions save karein.</td></tr>`}</tbody>
        </table></div>
      </div>
    `;
  }
});
