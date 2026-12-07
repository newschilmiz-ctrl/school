/* ==========================================================================
   SSC GD & All-Exam Mission Hub — 8-Subject Chapter/Topic Study Engine
   Subjects: Arithmetic, Advance Math, Reasoning, Science, Polity, History,
             Geography, Static GK — all with Hindi/Hinglish Concepts & Tricks
   ========================================================================== */

const STORAGE_KEY = "sscgd_personal_prep_v2";

const DAILY_TASKS = [
  { id: "d_calc", title: "15 Min: Calculation Warmup (Tables 12–20 + Squares 1–30)", meta: "Subah uthte hi Speed Math Gym me 20 sawal solve karo. Weak Math ka 50% darr isi se khatam hoga.", slot: "Morning" },
  { id: "d_math", title: "1.5 Hour: Arithmetic / Advance Math (1 Chapter + Concepts)", meta: "8-Subject Syllabus me Arithmetic ke 1 chapter ke saare topics aur solved examples copy par banao.", slot: "Math Focus" },
  { id: "d_reas", title: "45 Min: Reasoning (1 Topic + 20 Qs Timed)", meta: "Reasoning sabse fast full-marks subject hai — target 18–20/20.", slot: "High Score" },
  { id: "d_gs", title: "1 Hour: Science / Polity / History / Geography (1 Chapter)", meta: "Roz 1 GS chapter ke topics padho aur tricky points ko Bookmark (★) kar lo.", slot: "GS Core" },
  { id: "d_static", title: "30 Min: Static GK + Hindi Revision", meta: "Dance, Festivals, Temples, Articles, Vilom/Muhavare roz revise karo.", slot: "Bonus Marks" },
  { id: "d_run", title: "30 Min: Physical Fitness (5 km Running Prep)", meta: "Male: 5 km in 24 min | Female: 1.6 km in 8.5 min.", slot: "PET Prep" }
];

const QUIZ_SETS = {
  arithmetic: {
    title: "Arithmetic Math CBT (10 Qs)",
    minutes: 10,
    questions: [
      { q: "36 ÷ 4 of 3 + 5 × 2 ka maan kya hoga?", opts: ["13", "28", "19", "16"], ans: 0, exp: "VBODMAS: Pehle '4 of 3' = 12 → 36÷12 = 3 → 3 + 10 = 13." },
      { q: "Cheeni ka daam 25% badh gaya. Khapat kitne % kam karein ki kharch na badhe?", opts: ["25%", "20%", "16.67%", "15%"], ans: 1, exp: "AB-Rule: [25 / (100+25)] × 100 = (25/125)×100 = 20%." },
      { q: "15 kalam ka CP, 12 kalam ke SP ke barabar hai. Labh % kya hoga?", opts: ["20%", "25%", "15%", "30%"], ans: 1, exp: "CP=12, SP=15 → Labh = 3 → (3/12)×100 = 25%." },
      { q: "20% aur 10% ki do lagatar chhoot kis ekal batte (Single Discount) ke barabar hai?", opts: ["30%", "28%", "27%", "25%"], ans: 1, exp: "20 + 10 - (20×10)/100 = 30 - 2 = 28%." },
      { q: "A ek kaam 12 din me aur B 24 din me karta hai. Dono milkar kitne din me karenge?", opts: ["6 din", "8 din", "9 din", "10 din"], ans: 1, exp: "(12×24)/(12+24) = 288/36 = 8 din." },
      { q: "Do sankhyaon ka LCM 90 aur HCF 5 hai. Ek sankhya 15 hai to doosri?", opts: ["25", "30", "35", "45"], ans: 1, exp: "15 × x = 90 × 5 → x = 30." },
      { q: "₹8000 par 5% dar se 2 saal ke CI aur SI ka antar kitna hoga?", opts: ["₹15", "₹20", "₹25", "₹40"], ans: 1, exp: "2-Yr (CI-SI) = 8000 × (5/100)² = 8000 / 400 = ₹20." },
      { q: "Ek car 40 km/h se jati hai aur 60 km/h se wapas aati hai. Average Speed?", opts: ["50 km/h", "48 km/h", "45 km/h", "52 km/h"], ans: 1, exp: "(2×40×60)/(40+60) = 4800/100 = 48 km/h." },
      { q: "Naav dhara ke saath 14 km/h aur vipreet 8 km/h chalti hai. Shant jal me naav ki chaal?", opts: ["10 km/h", "11 km/h", "12 km/h", "9 km/h"], ans: 1, exp: "Boat Speed = (14 + 8) / 2 = 11 km/h." },
      { q: "4 aur 16 ka Madhyanupati (Mean Proportion) kya hoga?", opts: ["6", "8", "10", "12"], ans: 1, exp: "Mean Proportion = √(4 × 16) = √64 = 8." }
    ]
  },
  advance: {
    title: "Advance Math CBT (8 Qs)",
    minutes: 8,
    questions: [
      { q: "14 cm trijya (Radius) wale vritt (Circle) ka kshetrafal kya hoga?", opts: ["154 cm²", "308 cm²", "616 cm²", "440 cm²"], ans: 2, exp: "r=7 par Area=154. Yahan r dugna (14) hai → Area = 154 × 4 = 616 cm²." },
      { q: "Agar x + 1/x = 5 hai, to x² + 1/x² ka maan kya hoga?", opts: ["25", "23", "27", "21"], ans: 1, exp: "Formula: k² - 2 = 5² - 2 = 23." },
      { q: "6 cm trijya wale gole (Sphere) ko pighla kar 2 cm trijya ki kitni goliyan banengi?", opts: ["9", "18", "27", "36"], ans: 2, exp: "Sankhya = R³/r³ = 6³/2³ = 216/8 = 27." },
      { q: "Ek samchaturbhuj (Rhombus) ke vikarna 12 cm aur 16 cm hain. Kshetrafal?", opts: ["96 cm²", "192 cm²", "84 cm²", "64 cm²"], ans: 0, exp: "Area = ½ × d₁ × d₂ = ½ × 12 × 16 = 96 cm²." },
      { q: "Ashtbhuj (Octagon, n=8) me kul kitne vikarna (Diagonals) hote hain?", opts: ["16", "20", "24", "14"], ans: 1, exp: "n(n-3)/2 = 8×5/2 = 20." },
      { q: "tan 20° × tan 70° + sin²30° + cos²30° ka maan kya hoga?", opts: ["1", "2", "0", "3"], ans: 1, exp: "tan20°×tan70° = 1 (20+70=90°) aur sin²30°+cos²30° = 1 → 1+1 = 2." },
      { q: "Pehli 15 visham (Odd) sankhyaon ka yog kitna hoga?", opts: ["210", "225", "240", "195"], ans: 1, exp: "Pehli n odd numbers ka yog = n² = 15² = 225." },
      { q: "Ek ghan (Cube) ki bhuja 5 cm hai. Uska sampurna prishthiya kshetrafal (TSA)?", opts: ["125 cm²", "150 cm²", "100 cm²", "175 cm²"], ans: 1, exp: "Cube TSA = 6a² = 6 × 25 = 150 cm²." }
    ]
  },
  reasoning: {
    title: "Reasoning Full-Speed CBT (8 Qs)",
    minutes: 7,
    questions: [
      { q: "Series poori karo: 2, 6, 12, 20, 30, ?", opts: ["38", "40", "42", "44"], ans: 2, exp: "Gap: +4, +6, +8, +10, agla +12 → 30 + 12 = 42." },
      { q: "Agar PEN = 35, to HEN = ?", opts: ["25", "27", "29", "31"], ans: 1, exp: "H(8) + E(5) + N(14) = 27." },
      { q: "3 bajkar 20 minute par ghadi ki suiyon ke beech kitne degree ka kon hoga?", opts: ["15°", "20°", "25°", "30°"], ans: 1, exp: "|30H - 5.5M| = |90 - 110| = 20°." },
      { q: "Ek line me Ravi upar se 12ve aur neeche se 19ve number par hai. Kul log?", opts: ["29", "30", "31", "32"], ans: 1, exp: "Total = 12 + 19 - 1 = 30." },
      { q: "Ram 3 km North gaya phir Right mud kar 4 km chala. Shuruat se sidhi doori?", opts: ["7 km", "5 km", "6 km", "4 km"], ans: 1, exp: "3-4-5 Pythagoras triplet → 5 km." },
      { q: "Odd One Out chuno: 27, 64, 125, 144", opts: ["27", "64", "125", "144"], ans: 3, exp: "27(3³), 64(4³), 125(5³) cubes hain, jabki 144 (12²) square hai." },
      { q: "Series: 5, 11, 23, 47, ?", opts: ["94", "95", "96", "92"], ans: 1, exp: "Pattern (×2 + 1): 47 × 2 + 1 = 95." },
      { q: "Letter Series: B, E, H, K, ?", opts: ["M", "N", "O", "P"], ans: 1, exp: "+3 gap: K(11) + 3 = N(14)." }
    ]
  },
  science_polity: {
    title: "Science + Polity PYQ CBT (10 Qs)",
    minutes: 7,
    questions: [
      { q: "Gaadiyon ke Side/Rear-View Mirror me kaun sa darpan lagta hai?", opts: ["Concave", "Convex", "Plane", "Cylindrical"], ans: 1, exp: "Convex Mirror (उत्तल दर्पण) bada area seedha aur chhota dikhata hai." },
      { q: "Peetal (Brass) kin do dhatuon ka mishran hai?", opts: ["Cu + Sn", "Cu + Zn", "Pb + Sn", "Fe + Cr"], ans: 1, exp: "Trick 'पिताजी' = पीतल = तांबा (Cu) + जिंक (Zn)." },
      { q: "Rakt ka thakka (Blood Clotting) na jamna kis Vitamin ki kami se hota hai?", opts: ["Vitamin A", "Vitamin C", "Vitamin D", "Vitamin K"], ans: 3, exp: "Vitamin K (Phylloquinone) ki kami se blood clotting ruk jati hai." },
      { q: "Koshika ka Powerhouse kise kaha jata hai?", opts: ["Ribosome", "Lysosome", "Mitochondria", "Golgi Body"], ans: 2, exp: "Mitochondria ko Powerhouse of Cell aur Lysosome ko Suicidal Bag kehte hain." },
      { q: "Khane ka soda (Baking Soda) ka chemical formula kya hai?", opts: ["Na₂CO₃", "NaHCO₃", "CaOCl₂", "NaOH"], ans: 1, exp: "Baking Soda = Sodium Bicarbonate (NaHCO₃)." },
      { q: "Dr. B.R. Ambedkar ne kis Article ko 'Samvidhan ki Aatma' kaha?", opts: ["Article 14", "Article 17", "Article 21", "Article 32"], ans: 3, exp: "Article 32 (Right to Constitutional Remedies)." },
      { q: "Voting ki umra 21 se 18 saal kis samvidhan sanshodhan se ki gayi?", opts: ["42nd", "44th", "61st", "73rd"], ans: 2, exp: "61st Constitutional Amendment Act (1989)." },
      { q: "Gram Panchayat ka gathan kis Article me diya gaya hai?", opts: ["Article 36", "Article 40", "Article 44", "Article 50"], ans: 1, exp: "Article 40 (DPSP) me Gram Panchayat ka gathan hai." },
      { q: "Dal-Badal kanoon (Anti-Defection Law) kis Schedule me hai?", opts: ["8th", "9th", "10th", "11th"], ans: 2, exp: "10th Schedule (52nd Amendment 1985)." },
      { q: "Joint Sitting (Art 108) ki adhyakshta kaun karta hai?", opts: ["President", "Prime Minister", "Lok Sabha Speaker", "Vice President"], ans: 2, exp: "Bulata President hai, par Adhyakshta Lok Sabha Speaker karta hai." }
    ]
  },
  hist_geo_static: {
    title: "History + Geography + Static GK CBT (10 Qs)",
    minutes: 7,
    questions: [
      { q: "Sindhu Ghati Sabhyata ka pramukh Bandargah (Dockyard) kahan mila?", opts: ["Harappa", "Mohenjodaro", "Lothal", "Kalibangan"], ans: 2, exp: "Lothal (Gujarat, Bhogwa nadi ke kinare)." },
      { q: "1857 ki kranti me Bihar (Jagdishpur) se netritva kisne kiya?", opts: ["Nana Saheb", "Veer Kunwar Singh", "Tatya Tope", "Mangal Pandey"], ans: 1, exp: "Jagdishpur (Bihar) se Veer Kunwar Singh ne netritva kiya." },
      { q: "Mahatma Gandhi ka Bharat me pehla Satyagraha kaun sa tha?", opts: ["Kheda", "Champaran", "Ahmedabad", "Dandi"], ans: 1, exp: "Champaran Satyagraha, Bihar (1917)." },
      { q: "Bharat ki sabse lambi antarrashtriya seema kis desh se lagti hai?", opts: ["China", "Pakistan", "Bangladesh", "Nepal"], ans: 2, exp: "Bangladesh (4,096 km) — Trick 'बचपन में MBA'." },
      { q: "Duniya ka ekmatra Floating National Park (Keibul Lamjao) kahan hai?", opts: ["Assam", "Manipur", "Sikkim", "Odisha"], ans: 1, exp: "Keibul Lamjao National Park, Loktak Lake, Manipur." },
      { q: "Census 2011 ke anusaar sabse adhik jansankhya ghanatva (Density) wala rajya?", opts: ["UP", "West Bengal", "Bihar", "Kerala"], ans: 2, exp: "Bihar (1,106 person/sq.km) sabse zyada density wala rajya hai." },
      { q: "'Sattriya' shastriya nritya kis rajya se sambandhit hai?", opts: ["Manipur", "Assam", "Odisha", "Kerala"], ans: 1, exp: "Sattriya Assam ka classical dance hai (Srimanta Sankardev)." },
      { q: "'Hornbill Festival' kis rajya me manaya jata hai?", opts: ["Mizoram", "Nagaland", "Meghalaya", "Tripura"], ans: 1, exp: "Hornbill Festival Nagaland (1–10 Dec) me manaya jata hai." },
      { q: "Ustad Bismillah Khan ka sambandh kis vadyayantra se tha?", opts: ["Tabla", "Sitar", "Shehnai", "Santoor"], ans: 2, exp: "Ustad Bismillah Khan = Shehnai (Bharat Ratna 2001)." },
      { q: "UNESCO ka mukhyalaya (Headquarters) kahan sthit hai?", opts: ["Geneva", "New York", "Paris", "Vienna"], ans: 2, exp: "UNESCO HQ = Paris (France)." }
    ]
  }
};

const SSCGD = {
  activeTab: "dashboard",
  activeSubjectId: "arithmetic",
  searchQuery: "",
  statusFilter: "all", // all | pending | done
  openChapterMap: { arithmetic: "ar_num" },
  library: [],
  state: {
    dailyLog: {},
    topicsDone: [],
    bookmarks: [],
    gymStats: { solved: 0, correct: 0 },
    mocks: [],
    runs: []
  },
  drillMode: "tables",
  currentDrill: null,
  quizState: null,
  quizTimerId: null,

  today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  },

  esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  },

  loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem("sscgd_personal_prep_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        this.state = {
          dailyLog: parsed.dailyLog || {},
          topicsDone: parsed.topicsDone || [],
          bookmarks: parsed.bookmarks || [],
          gymStats: parsed.gymStats || { solved: 0, correct: 0 },
          mocks: parsed.mocks || [],
          runs: parsed.runs || []
        };
      }
    } catch (_) {}
  },

  saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (_) {}
  },

  toast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.style.display = "block";
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { el.style.display = "none"; }, 2600);
  },

  toggleSidebar(open) {
    document.getElementById("sidebar").classList.toggle("open", open);
    document.getElementById("overlay").classList.toggle("open", open);
  },

  switchTab(tabId) {
    this.activeTab = tabId;
    document.querySelectorAll(".nav-item").forEach(b => b.classList.toggle("active", b.dataset.tab === tabId));
    document.querySelectorAll(".bnav-item").forEach(b => b.classList.toggle("active", b.dataset.btab === tabId));
    document.querySelectorAll(".section").forEach(s => s.classList.toggle("active", s.id === "sec-" + tabId));
    const titles = {
      dashboard: "Today & 90-Day Roadmap",
      library: "8-Subject Chapter & Topic Full Syllabus",
      bookmarks: "Quick Revision Bookmarks",
      gym: "Daily 10-Min Speed Math Gym",
      quiz: "SSC GD & All-Exam CBT Tests",
      formulas: "Formulas, Tables & Tricks",
      tracker: "Mock Score & 5km Running Tracker"
    };
    document.getElementById("topTitle").textContent = titles[tabId] || "SSC GD Mission";
    this.toggleSidebar(false);
    this.renderAll();
  },

  openSubject(subjectId) {
    this.activeSubjectId = subjectId;
    const sub = this.library.find(s => s.id === subjectId);
    if (sub && sub.chapters.length && !this.openChapterMap[subjectId]) {
      this.openChapterMap[subjectId] = sub.chapters[0].id;
    }
    this.searchQuery = "";
    this.switchTab("library");
  },

  getSubjectStats(sub) {
    const doneSet = new Set(this.state.topicsDone);
    let total = 0, done = 0;
    sub.chapters.forEach(ch => {
      ch.topics.forEach(tp => {
        total++;
        if (doneSet.has(tp.id)) done++;
      });
    });
    return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
  },

  getOverallStats() {
    let total = 0, done = 0, chapters = 0;
    this.library.forEach(sub => {
      chapters += sub.chapters.length;
      const st = this.getSubjectStats(sub);
      total += st.total;
      done += st.done;
    });
    return { total, done, chapters, pct: total ? Math.round((done / total) * 100) : 0 };
  },

  getStreak() {
    let streak = 0;
    const d = new Date();
    for (let i = 0; i < 365; i++) {
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const list = this.state.dailyLog[k] || [];
      if (list.length > 0) {
        streak++;
        d.setDate(d.getDate() - 1);
      } else if (i === 0) {
        d.setDate(d.getDate() - 1);
      } else {
        break;
      }
    }
    return streak;
  },

  toggleDailyTask(taskId) {
    const t = this.today();
    const arr = new Set(this.state.dailyLog[t] || []);
    if (arr.has(taskId)) arr.delete(taskId);
    else arr.add(taskId);
    this.state.dailyLog[t] = Array.from(arr);
    this.saveState();
    this.renderAll();
  },

  toggleTopicDone(topicId) {
    const s = new Set(this.state.topicsDone);
    if (s.has(topicId)) s.delete(topicId);
    else {
      s.add(topicId);
      this.toast("Topic complete mark ho gaya!");
    }
    this.state.topicsDone = Array.from(s);
    this.saveState();
    this.renderAll();
  },

  toggleBookmark(topicId) {
    const s = new Set(this.state.bookmarks);
    if (s.has(topicId)) {
      s.delete(topicId);
      this.toast("Revision bookmark hata diya gaya.");
    } else {
      s.add(topicId);
      this.toast("Quick Revision Bookmarks me save ho gaya!");
    }
    this.state.bookmarks = Array.from(s);
    this.saveState();
    this.renderAll();
  },

  toggleChapter(subId, chId) {
    this.openChapterMap[subId] = this.openChapterMap[subId] === chId ? "" : chId;
    this.renderLibrary();
  },

  setSearch(val) {
    this.searchQuery = val;
    this.renderLibrary();
  },

  setStatusFilter(val) {
    this.statusFilter = val;
    this.renderLibrary();
  },

  /* ================= SPEED MATH GYM ================= */
  setDrillMode(mode) {
    this.drillMode = mode;
    this.generateDrill();
    this.renderGym();
  },

  rand(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  },

  generateDrill() {
    const m = this.drillMode;
    let q = "", ans = 0, hint = "";
    if (m === "tables") {
      const a = this.rand(12, 20), b = this.rand(3, 9);
      q = `${a} × ${b} = ?`;
      ans = a * b;
      hint = `(${a - 10} × ${b}) + (10 × ${b}) = ${(a - 10) * b} + ${10 * b} = ${ans}`;
    } else if (m === "squares") {
      const n = this.rand(11, 30);
      q = `${n}² = ?`;
      ans = n * n;
      hint = `${n} × ${n} = ${ans}`;
    } else if (m === "percent") {
      const pcts = [10, 15, 20, 25, 30, 50];
      const p = pcts[this.rand(0, pcts.length - 1)];
      const base = this.rand(2, 18) * 20;
      q = `${p}% of ${base} = ?`;
      ans = (p * base) / 100;
      hint = `(${p} × ${base}) / 100 = ${ans}`;
    } else if (m === "bodmas") {
      const div = this.rand(2, 9), quot = this.rand(3, 12), mul = this.rand(2, 6), add = this.rand(4, 25);
      q = `${div * quot} ÷ ${div} × ${mul} + ${add} = ?`;
      ans = quot * mul + add;
      hint = `${div * quot}÷${div}=${quot}, phir ×${mul}=${quot * mul}, phir +${add} = ${ans}`;
    } else {
      const pick = this.rand(1, 3);
      if (pick === 1) {
        const cp = this.rand(2, 10) * 100, p = [10, 20, 25][this.rand(0, 2)];
        q = `CP ₹${cp}, Profit ${p}% → SP = ?`;
        ans = cp + (cp * p) / 100;
        hint = `${p}% of ${cp} = ${(cp * p) / 100}. SP = ${ans}`;
      } else if (pick === 2) {
        const kmh = [18, 36, 54, 72, 90, 108][this.rand(0, 5)];
        q = `${kmh} km/h = ? m/s`;
        ans = (kmh * 5) / 18;
        hint = `${kmh} × (5/18) = ${ans} m/s`;
      } else {
        const k = this.rand(3, 12);
        q = `x + 1/x = ${k} → x² + 1/x² = ?`;
        ans = k * k - 2;
        hint = `k² - 2 = ${k}² - 2 = ${ans}`;
      }
    }
    this.currentDrill = { q, ans, hint };
  },

  checkDrill() {
    const inp = document.getElementById("drillAnsInput");
    if (!inp || !this.currentDrill) return;
    const raw = inp.value.trim();
    if (!raw) return;
    const ok = Math.abs(Number(raw) - this.currentDrill.ans) < 0.01;
    this.state.gymStats.solved++;
    if (ok) this.state.gymStats.correct++;
    this.saveState();

    const fb = document.getElementById("drillFeedback");
    fb.style.display = "block";
    if (ok) {
      fb.style.background = "var(--success-bg)";
      fb.style.color = "var(--success)";
      fb.textContent = `Bilkul Sahi! Answer = ${this.currentDrill.ans}. Agla sawal...`;
      setTimeout(() => {
        this.generateDrill();
        this.renderGym();
        const nextInp = document.getElementById("drillAnsInput");
        if (nextInp) nextInp.focus();
      }, 650);
    } else {
      fb.style.background = "var(--danger-bg)";
      fb.style.color = "var(--danger)";
      fb.textContent = `Galat (${raw}). Sahi jawab = ${this.currentDrill.ans} | Trick: ${this.currentDrill.hint}`;
    }
    const statEl = document.getElementById("gymLiveStats");
    if (statEl) {
      const acc = this.state.gymStats.solved ? Math.round((this.state.gymStats.correct / this.state.gymStats.solved) * 100) : 0;
      statEl.textContent = `Solved: ${this.state.gymStats.solved} · Accuracy: ${acc}%`;
    }
  },

  nextDrill() {
    this.generateDrill();
    this.renderGym();
    const inp = document.getElementById("drillAnsInput");
    if (inp) inp.focus();
  },

  /* ================= CBT PRACTICE QUIZ ================= */
  startQuiz(setKey) {
    const set = QUIZ_SETS[setKey];
    if (!set) return;
    clearInterval(this.quizTimerId);
    this.quizState = {
      key: setKey,
      title: set.title,
      questions: set.questions,
      answers: {},
      idx: 0,
      submitted: false,
      secLeft: set.minutes * 60
    };
    this.quizTimerId = setInterval(() => {
      if (!this.quizState || this.quizState.submitted) {
        clearInterval(this.quizTimerId);
        return;
      }
      this.quizState.secLeft--;
      const tEl = document.getElementById("quizTimerText");
      if (tEl) tEl.textContent = this.fmtTime(this.quizState.secLeft);
      if (this.quizState.secLeft <= 0) this.submitQuiz();
    }, 1000);
    this.renderQuiz();
  },

  fmtTime(sec) {
    const s = Math.max(0, sec);
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  },

  selectQuizOpt(optIdx) {
    if (!this.quizState || this.quizState.submitted) return;
    this.quizState.answers[this.quizState.idx] = optIdx;
    this.renderQuiz();
  },

  navQuiz(delta) {
    if (!this.quizState) return;
    const next = this.quizState.idx + delta;
    if (next >= 0 && next < this.quizState.questions.length) {
      this.quizState.idx = next;
      this.renderQuiz();
    }
  },

  submitQuiz() {
    if (!this.quizState) return;
    clearInterval(this.quizTimerId);
    this.quizState.submitted = true;
    this.renderQuiz();
  },

  closeQuiz() {
    clearInterval(this.quizTimerId);
    this.quizState = null;
    this.renderQuiz();
  },

  /* ================= MOCK & RUNNING LOGS ================= */
  addMockLog(ev) {
    ev.preventDefault();
    const name = document.getElementById("mockName").value.trim() || `Mock #${this.state.mocks.length + 1}`;
    const math = Number(document.getElementById("mockMath").value) || 0;
    const reas = Number(document.getElementById("mockReas").value) || 0;
    const hindi = Number(document.getElementById("mockHindi").value) || 0;
    const gk = Number(document.getElementById("mockGk").value) || 0;
    const total = Number((math + reas + hindi + gk).toFixed(2));
    this.state.mocks.unshift({ id: "M_" + Date.now(), date: this.today(), name, math, reas, hindi, gk, total });
    this.saveState();
    this.toast(`Mock score saved: ${total}/160`);
    this.renderAll();
  },

  deleteMock(id) {
    this.state.mocks = this.state.mocks.filter(m => m.id !== id);
    this.saveState();
    this.renderAll();
  },

  addRunLog(ev) {
    ev.preventDefault();
    const km = Number(document.getElementById("runKm").value) || 0;
    const mins = Number(document.getElementById("runMins").value) || 0;
    if (km <= 0 || mins <= 0) return this.toast("Sahi distance (km) aur time (min) dalein.");
    this.state.runs.unshift({ id: "R_" + Date.now(), date: this.today(), km, mins });
    this.saveState();
    this.toast("Running record save ho gaya!");
    this.renderTracker();
  },

  deleteRun(id) {
    this.state.runs = this.state.runs.filter(r => r.id !== id);
    this.saveState();
    this.renderTracker();
  },

  exportBackup() {
    const blob = new Blob([JSON.stringify(this.state, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `ssc-gd-8subject-backup-${this.today()}.json`;
    a.click();
    this.toast("Personal study backup download ho gaya!");
  },

  /* ================= RENDERERS ================= */
  renderAll() {
    document.getElementById("topStreakText").textContent = `${this.getStreak()} Day Streak`;
    this.renderDashboard();
    this.renderLibrary();
    this.renderBookmarks();
    this.renderGym();
    this.renderQuiz();
    this.renderFormulas();
    this.renderTracker();
  },

  renderDashboard() {
    const el = document.getElementById("sec-dashboard");
    const todayDone = new Set(this.state.dailyLog[this.today()] || []);
    const todayPct = Math.round((todayDone.size / DAILY_TASKS.length) * 100);
    const overall = this.getOverallStats();
    const bestMock = this.state.mocks.length ? Math.max(...this.state.mocks.map(m => m.total)) : 0;

    el.innerHTML = `
      <div class="hero-banner">
        <div>
          <div class="kicker">Complete 8-Subject Chapter &amp; Topic Study System</div>
          <h2 class="hero-h2">Har subject, har chapter, har topic — Hindi/Hinglish concept + exam trick ek jagah.</h2>
          <p class="hero-p">
            Chahe <strong>SSC GD, MTS, CHSL, Railway ya State Police</strong> ho — Arithmetic, Advance Math, Reasoning, Science, Polity, History, Geography aur Static GK ko topic-by-topic complete karo. Har topic ke saath exam shortcut aur solved PYQ diya gaya hai.
          </p>
        </div>
        <div class="score-box">
          <div class="score-box-title">SSC GD Smart Score Formula (160)</div>
          <div class="score-row"><span>Hindi + Reasoning</span><span class="mono">36/40 · 72 M</span></div>
          <div class="score-row"><span>Arithmetic + Mensuration</span><span class="mono">14/20 · 28 M</span></div>
          <div class="score-row"><span>Sci + Polity + Hist + Geo + Static</span><span class="mono">13/20 · 26 M</span></div>
          <div class="score-row"><span>Selection Target Score</span><span class="mono">63/80 · 126/160</span></div>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">8-Subject Mastery</div>
          <div class="kpi-val">${overall.done}/${overall.total}</div>
          <div class="kpi-sub">${overall.pct}% topics across ${overall.chapters} chapters</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Today's Routine</div>
          <div class="kpi-val">${todayPct}%</div>
          <div class="kpi-sub">${todayDone.size} / ${DAILY_TASKS.length} targets done</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Revision Bookmarks</div>
          <div class="kpi-val">${this.state.bookmarks.length}</div>
          <div class="kpi-sub">Starred tricky topics</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Best Mock Score</div>
          <div class="kpi-val">${bestMock || "—"}<span style="font-size:13px;color:var(--muted);">/160</span></div>
          <div class="kpi-sub">${this.state.mocks.length} mocks recorded</div>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">8-Subject Full Syllabus (Click Any Subject to Study)</div>
            <div class="card-sub">Har subject chapter-wise aur topic-wise detailed concepts ke saath ready hai</div>
          </div>
          <span class="tag tag-blue">${overall.pct}% Overall Complete</span>
        </div>
        <div class="subject-grid">
          ${this.library.map(sub => {
            const st = this.getSubjectStats(sub);
            return `
              <button type="button" class="subject-tile" onclick="SSCGD.openSubject('${sub.id}')">
                <div class="subject-tile-top">
                  <span class="subject-ico" style="background:${sub.color};"><span class="material-icons-round" style="font-size:19px;">${sub.icon}</span></span>
                  <span class="tag ${st.pct === 100 ? 'tag-green' : 'tag-gray'}">${st.done}/${st.total}</span>
                </div>
                <div class="subject-name">${this.esc(sub.name)}</div>
                <div class="subject-hi">${sub.chapters.length} Chapters · ${st.pct}% Done</div>
                <div class="prog-track"><div class="prog-fill ${st.pct === 100 ? 'green' : ''}" style="width:${st.pct}%;background:${sub.color};"></div></div>
              </button>
            `;
          }).join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title"><span class="material-icons-round" style="color:var(--primary);">today</span>Aaj Ka Study Checklist (${this.today()})</div>
            <div class="card-sub">Roz tick karo — study streak apne aap badhegi</div>
          </div>
          <span class="tag ${todayPct === 100 ? 'tag-green' : 'tag-blue'}">${todayPct}% Done</span>
        </div>
        <div class="prog-track" style="margin-bottom:12px;"><div class="prog-fill ${todayPct === 100 ? 'green' : ''}" style="width:${todayPct}%"></div></div>
        <div class="check-list">
          ${DAILY_TASKS.map(t => {
            const checked = todayDone.has(t.id);
            return `
              <label class="check-row ${checked ? 'done' : ''}">
                <input type="checkbox" ${checked ? 'checked' : ''} onchange="SSCGD.toggleDailyTask('${t.id}')" />
                <div style="flex:1;">
                  <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap;">
                    <span class="check-title">${this.esc(t.title)}</span>
                    <span class="tag tag-gray">${this.esc(t.slot)}</span>
                  </div>
                  <div class="check-meta">${this.esc(t.meta)}</div>
                </div>
              </label>
            `;
          }).join("")}
        </div>
      </div>
    `;
  },

  renderTopicCard(tp, subName, chTitle) {
    const doneSet = new Set(this.state.topicsDone);
    const bmSet = new Set(this.state.bookmarks);
    const isDone = doneSet.has(tp.id);
    const isBm = bmSet.has(tp.id);
    return `
      <div class="topic-card ${isDone ? 'topic-done' : ''}">
        <div class="topic-top">
          <label class="topic-check-label">
            <input type="checkbox" ${isDone ? 'checked' : ''} onchange="SSCGD.toggleTopicDone('${tp.id}')" />
            <div>
              <div class="topic-title">${this.esc(tp.title)}</div>
              ${subName ? `<div style="font-size:11.5px;color:var(--muted);margin-top:2px;">${this.esc(subName)} · ${this.esc(chTitle)}</div>` : ""}
            </div>
          </label>
          <button type="button" class="bm-btn ${isBm ? 'saved' : ''}" onclick="SSCGD.toggleBookmark('${tp.id}')">
            <span class="material-icons-round" style="font-size:15px;">${isBm ? 'bookmark' : 'bookmark_border'}</span>
            ${isBm ? 'Saved' : 'Revise'}
          </button>
        </div>

        <span class="topic-label-tag">Concept (Hindi / Hinglish)</span>
        <div class="topic-concept">${this.esc(tp.concept)}</div>

        <span class="topic-label-tag">Exam Formula / Memory Trick</span>
        <div class="topic-trick">${this.esc(tp.trick)}</div>

        <span class="topic-label-tag">Solved Exam Example (PYQ Pattern)</span>
        <div class="topic-example">${this.esc(tp.example)}</div>
      </div>
    `;
  },

  renderLibrary() {
    const el = document.getElementById("sec-library");
    if (!el.querySelector("#libBodyHost")) {
      el.innerHTML = `
        <div class="card">
          <div class="search-toolbar">
            <div class="search-wrap">
              <span class="material-icons-round">search</span>
              <input class="input" id="libSearchInput" placeholder="Search across all 8 subjects (e.g., BODMAS, Article 32, Vitamin K, 1857, Rivers, Bihu)..." oninput="SSCGD.setSearch(this.value)" />
            </div>
            <select class="input" id="libStatusFilter" onchange="SSCGD.setStatusFilter(this.value)" aria-label="Filter status">
              <option value="all">All Topics</option>
              <option value="pending">Pending Only</option>
              <option value="done">Completed Only</option>
            </select>
          </div>
          <div id="libTabsHost"></div>
          <div id="libBodyHost"></div>
        </div>
      `;
    }
    const inp = document.getElementById("libSearchInput");
    if (inp && inp.value !== this.searchQuery) inp.value = this.searchQuery;
    const sel = document.getElementById("libStatusFilter");
    if (sel) sel.value = this.statusFilter;
    this.renderLibraryBody();
  },

  renderLibraryBody() {
    const tabsHost = document.getElementById("libTabsHost");
    const bodyHost = document.getElementById("libBodyHost");
    if (!tabsHost || !bodyHost) return;

    const q = this.searchQuery.trim().toLowerCase();
    const doneSet = new Set(this.state.topicsDone);

    tabsHost.innerHTML = `
      <div class="subject-tabs" role="tablist">
        ${this.library.map(sub => {
          const st = this.getSubjectStats(sub);
          return `
            <button type="button" class="subject-tab ${!q && this.activeSubjectId === sub.id ? 'active' : ''}" onclick="SSCGD.openSubject('${sub.id}')">
              <span>${this.esc(sub.name)}</span>
              <span class="tab-cnt">${st.done}/${st.total}</span>
            </button>
          `;
        }).join("")}
      </div>
    `;

    if (q) {
      const hits = [];
      this.library.forEach(sub => {
        sub.chapters.forEach(ch => {
          ch.topics.forEach(tp => {
            const hay = `${sub.name} ${sub.nameHi} ${ch.title} ${tp.title} ${tp.concept} ${tp.trick} ${tp.example}`.toLowerCase();
            if (hay.includes(q)) hits.push({ sub, ch, tp });
          });
        });
      });
      bodyHost.innerHTML = `
        <div style="margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div style="font-size:13.5px;font-weight:700;">Global Search Results for "${this.esc(this.searchQuery)}" (${hits.length} topics found)</div>
          <button type="button" class="btn btn-outline btn-sm" onclick="SSCGD.setSearch('');document.getElementById('libSearchInput').value='';">Clear Search</button>
        </div>
        ${hits.length
          ? `<div class="topic-stack">${hits.map(h => this.renderTopicCard(h.tp, h.sub.name, h.ch.title)).join("")}</div>`
          : `<div class="concept-box">Koi matching topic nahi mila. Example search: <strong>BODMAS</strong>, <strong>Article 17</strong>, <strong>Vitamin</strong>, <strong>1857</strong>, <strong>Bihu</strong>, <strong>Census</strong>, <strong>Mensuration</strong>.</div>`}
      `;
      return;
    }

    const activeSub = this.library.find(s => s.id === this.activeSubjectId) || this.library[0];
    if (!activeSub) { bodyHost.innerHTML = ""; return; }
    const subStats = this.getSubjectStats(activeSub);

    bodyHost.innerHTML = `
      <div style="background:var(--bg);border:1px solid var(--border);border-radius:10px;padding:13px 15px;margin-bottom:14px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
        <div>
          <div style="font-family:'Plus Jakarta Sans','Noto Sans Devanagari',sans-serif;font-size:16px;font-weight:800;color:var(--ink);">${this.esc(activeSub.name)} — ${this.esc(activeSub.nameHi)}</div>
          <div style="font-size:12.5px;color:var(--text-sec);margin-top:3px;">${this.esc(activeSub.targetNote)}</div>
        </div>
        <span class="tag tag-blue">${subStats.done}/${subStats.total} Topics (${subStats.pct}%)</span>
      </div>

      <div class="chapter-list">
        ${activeSub.chapters.map(ch => {
          const visibleTopics = ch.topics.filter(tp => {
            if (this.statusFilter === "done") return doneSet.has(tp.id);
            if (this.statusFilter === "pending") return !doneSet.has(tp.id);
            return true;
          });
          if (!visibleTopics.length) return "";
          const chDone = ch.topics.filter(tp => doneSet.has(tp.id)).length;
          const isAllDone = chDone === ch.topics.length;
          const isOpen = this.openChapterMap[activeSub.id] === ch.id;
          return `
            <div class="chapter-card ${isOpen ? 'open' : ''} ${isAllDone ? 'mastered' : ''}">
              <div class="chapter-head" onclick="SSCGD.toggleChapter('${activeSub.id}', '${ch.id}')">
                <div class="chapter-left">
                  <span class="chapter-num" style="background:${activeSub.color}18;color:${activeSub.color};">${ch.num}</span>
                  <div>
                    <div class="chapter-title">${this.esc(ch.title)}</div>
                    <div style="font-size:12px;color:var(--muted);margin-top:2px;">${this.esc(ch.level)} · Weightage: <strong>${this.esc(ch.weight)}</strong> · ${ch.topics.length} Topics</div>
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                  <span class="tag ${isAllDone ? 'tag-green' : 'tag-gray'}">${chDone}/${ch.topics.length}</span>
                  <span class="material-icons-round" style="color:var(--muted);">${isOpen ? 'expand_less' : 'expand_more'}</span>
                </div>
              </div>
              <div class="chapter-body">
                <div class="topic-stack">
                  ${visibleTopics.map(tp => this.renderTopicCard(tp, "", "")).join("")}
                </div>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;
  },

  renderBookmarks() {
    const el = document.getElementById("sec-bookmarks");
    const bmSet = new Set(this.state.bookmarks);
    const saved = [];
    this.library.forEach(sub => {
      sub.chapters.forEach(ch => {
        ch.topics.forEach(tp => {
          if (bmSet.has(tp.id)) saved.push({ sub, ch, tp });
        });
      });
    });

    el.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title"><span class="material-icons-round" style="color:var(--warning);">bookmark</span>Quick Revision Bookmarks (${saved.length})</div>
            <div class="card-sub">Jo topics mushkil ya exam se pehle revise karne layak lagte hain unhe "Revise" button se yahan save rakho</div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" onclick="SSCGD.switchTab('library')">Browse 8-Subject Syllabus</button>
        </div>
        ${saved.length
          ? `<div class="topic-stack">${saved.map(x => this.renderTopicCard(x.tp, x.sub.name, x.ch.title)).join("")}</div>`
          : `<div class="concept-box">Abhi koi bookmark saved nahi hai. <strong>8-Subject Syllabus</strong> me kisi bhi topic par <strong>"Revise"</strong> dabao — wo exam ke aakhiri week ke liye yahan jama ho jayega!</div>`}
      </div>
    `;
  },

  renderGym() {
    const el = document.getElementById("sec-gym");
    if (!this.currentDrill) this.generateDrill();
    const acc = this.state.gymStats.solved ? Math.round((this.state.gymStats.correct / this.state.gymStats.solved) * 100) : 0;
    const modes = [
      { id: "tables", label: "Tables (12–20)" },
      { id: "squares", label: "Squares (11–30)" },
      { id: "percent", label: "Quick Percentage" },
      { id: "bodmas", label: "BODMAS Drill" },
      { id: "mixed", label: "SSC Exam Mix" }
    ];

    el.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title"><span class="material-icons-round" style="color:var(--primary);">bolt</span>Daily 10-Min Speed Math Gym</div>
            <div class="card-sub">Roz 20–25 sawal bina calculator solve karo — calculation speed aur confidence dono double honge</div>
          </div>
          <span class="tag tag-blue" id="gymLiveStats">Solved: ${this.state.gymStats.solved} · Accuracy: ${acc}%</span>
        </div>

        <div class="drill-tabs">
          ${modes.map(m => `<button type="button" class="drill-tab ${this.drillMode === m.id ? 'active' : ''}" onclick="SSCGD.setDrillMode('${m.id}')">${m.label}</button>`).join("")}
        </div>

        <div class="drill-arena">
          <div class="tag tag-gray">NO CALCULATOR · MENTAL MATH</div>
          <div class="drill-q">${this.esc(this.currentDrill.q)}</div>
          <div class="drill-input-row">
            <input type="number" step="any" class="input drill-input" id="drillAnsInput" placeholder="Answer" onkeydown="if(event.key==='Enter')SSCGD.checkDrill()" />
            <button type="button" class="btn btn-primary" onclick="SSCGD.checkDrill()">Check</button>
          </div>
          <button type="button" class="btn btn-outline btn-sm" onclick="SSCGD.nextDrill()">Skip / Next Question →</button>
          <div id="drillFeedback" class="drill-feedback"></div>
        </div>
      </div>
    `;
  },

  renderQuiz() {
    const el = document.getElementById("sec-quiz");
    if (!this.quizState) {
      el.innerHTML = `
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Subject-Wise Real CBT Practice Tests (+2 / -0.25)</div>
              <div class="card-sub">Har subject padhne ke baad turant CBT test do aur step-by-step Hindi/Hinglish solution dekho</div>
            </div>
          </div>
          <div class="grid-2">
            ${Object.entries(QUIZ_SETS).map(([key, set]) => `
              <div class="card" style="margin-bottom:0;background:var(--bg);">
                <div class="tag tag-blue" style="margin-bottom:8px;">${set.questions.length} Qs · ${set.minutes} Min · ${set.questions.length * 2} Marks</div>
                <div style="font-family:'Plus Jakarta Sans',sans-serif;font-size:15.5px;font-weight:800;margin-bottom:12px;">${this.esc(set.title)}</div>
                <button type="button" class="btn btn-primary btn-sm" onclick="SSCGD.startQuiz('${key}')">
                  <span class="material-icons-round">play_arrow</span> Start CBT Test
                </button>
              </div>
            `).join("")}
          </div>
        </div>
      `;
      return;
    }

    const qs = this.quizState;
    if (qs.submitted) {
      let correct = 0, wrong = 0, skipped = 0;
      qs.questions.forEach((q, i) => {
        if (qs.answers[i] === undefined) skipped++;
        else if (qs.answers[i] === q.ans) correct++;
        else wrong++;
      });
      const score = Number((correct * 2 - wrong * 0.25).toFixed(2));
      const maxScore = qs.questions.length * 2;
      el.innerHTML = `
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Result: ${this.esc(qs.title)}</div>
              <div class="card-sub">Marking Scheme: +2 Correct, -0.25 Wrong</div>
            </div>
            <button type="button" class="btn btn-outline btn-sm" onclick="SSCGD.closeQuiz()">← All Practice Sets</button>
          </div>
          <div class="kpi-grid">
            <div class="kpi-card"><div class="kpi-label">Final Score</div><div class="kpi-val" style="color:var(--primary);">${score} / ${maxScore}</div></div>
            <div class="kpi-card"><div class="kpi-label">Correct (+2)</div><div class="kpi-val" style="color:var(--success);">${correct}</div></div>
            <div class="kpi-card"><div class="kpi-label">Wrong (-0.25)</div><div class="kpi-val" style="color:var(--danger);">${wrong}</div></div>
            <div class="kpi-card"><div class="kpi-label">Skipped</div><div class="kpi-val">${skipped}</div></div>
          </div>
          <h3 style="font-size:15px;font-weight:800;margin:8px 0 12px;">Step-by-Step Solution Review</h3>
          ${qs.questions.map((q, i) => {
            const ua = qs.answers[i];
            const isOk = ua === q.ans;
            return `
              <div class="concept-box" style="border-left:3px solid ${ua === undefined ? '#9ca3af' : (isOk ? 'var(--success)' : 'var(--danger)')};">
                <div style="font-weight:700;color:var(--ink);margin-bottom:6px;">Q${i + 1}. ${this.esc(q.q)}</div>
                <div style="font-size:12.5px;margin-bottom:4px;">
                  Tumhara Jawab: <strong>${ua === undefined ? 'Skipped' : this.esc(q.opts[ua])}</strong> ·
                  Sahi Jawab: <strong style="color:var(--success);">${this.esc(q.opts[q.ans])}</strong>
                </div>
                <div style="font-size:12.5px;color:var(--primary-dark);"><strong>Solution:</strong> ${this.esc(q.exp)}</div>
              </div>
            `;
          }).join("")}
        </div>
      `;
      return;
    }

    const q = qs.questions[qs.idx];
    const selected = qs.answers[qs.idx];
    const keys = ["A", "B", "C", "D"];
    el.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">${this.esc(qs.title)}</div>
            <div class="card-sub">Question ${qs.idx + 1} of ${qs.questions.length} · +2 / -0.25</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="tag tag-amber" id="quizTimerText">${this.fmtTime(qs.secLeft)}</span>
            <button type="button" class="btn btn-ink btn-sm" onclick="SSCGD.submitQuiz()">Submit Test</button>
          </div>
        </div>
        <div style="font-family:'Plus Jakarta Sans','Noto Sans Devanagari',sans-serif;font-size:17px;font-weight:700;line-height:1.5;margin:10px 0 18px;">
          Q${qs.idx + 1}. ${this.esc(q.q)}
        </div>
        <div>
          ${q.opts.map((opt, idx) => `
            <button type="button" class="quiz-opt ${selected === idx ? 'selected' : ''}" onclick="SSCGD.selectQuizOpt(${idx})">
              <span class="opt-key">${keys[idx]}</span>
              <span>${this.esc(opt)}</span>
            </button>
          `).join("")}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-sm" ${qs.idx === 0 ? 'disabled' : ''} onclick="SSCGD.navQuiz(-1)">← Previous</button>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${qs.questions.map((_, i) => `
              <button type="button" class="btn btn-sm ${i === qs.idx ? 'btn-primary' : (qs.answers[i] !== undefined ? 'btn-ink' : 'btn-outline')}" style="min-width:34px;padding:0;" onclick="SSCGD.quizState.idx=${i};SSCGD.renderQuiz();">${i + 1}</button>
            `).join("")}
          </div>
          ${qs.idx < qs.questions.length - 1
            ? `<button type="button" class="btn btn-primary btn-sm" onclick="SSCGD.navQuiz(1)">Next →</button>`
            : `<button type="button" class="btn btn-primary btn-sm" onclick="SSCGD.submitQuiz()">Finish &amp; See Result</button>`}
        </div>
      </div>
    `;
  },

  renderFormulas() {
    const el = document.getElementById("sec-formulas");
    const squares = [];
    for (let i = 11; i <= 30; i++) squares.push(`${i}² = ${i * i}`);
    const cubes = [];
    for (let i = 2; i <= 15; i++) cubes.push(`${i}³ = ${i * i * i}`);
    const fracs = [
      ["1/2", "50%"], ["1/3", "33.33%"], ["1/4", "25%"], ["1/5", "20%"],
      ["1/6", "16.67%"], ["1/7", "14.28%"], ["1/8", "12.5%"], ["1/9", "11.11%"],
      ["1/10", "10%"], ["1/11", "9.09%"], ["1/12", "8.33%"], ["1/16", "6.25%"]
    ];

    el.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Pocket Calculation Cheat Sheet (Roz Subah 5 Min Padho)</div>
            <div class="card-sub">Squares, Cubes, Fractions aur Tables yaad hote hi Math aur Reasoning speed double hogi</div>
          </div>
        </div>
        <div class="cheat-grid">
          <div class="cheat-card">
            <h4>Squares (11² to 20²)</h4>
            ${squares.slice(0, 10).map(s => `<div class="cheat-line"><span>${s.split(" = ")[0]}</span><strong>${s.split(" = ")[1]}</strong></div>`).join("")}
          </div>
          <div class="cheat-card">
            <h4>Squares (21² to 30²)</h4>
            ${squares.slice(10).map(s => `<div class="cheat-line"><span>${s.split(" = ")[0]}</span><strong>${s.split(" = ")[1]}</strong></div>`).join("")}
          </div>
          <div class="cheat-card">
            <h4>Cubes (2³ to 15³)</h4>
            ${cubes.map(s => `<div class="cheat-line"><span>${s.split(" = ")[0]}</span><strong>${s.split(" = ")[1]}</strong></div>`).join("")}
          </div>
          <div class="cheat-card">
            <h4>Fraction → Percentage</h4>
            ${fracs.map(([f, p]) => `<div class="cheat-line"><span>${f}</span><strong>${p}</strong></div>`).join("")}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><div class="card-title">Important Tables (13, 14, 16, 17, 18, 19)</div></div>
        <div class="cheat-grid">
          ${[13, 14, 16, 17, 18, 19].map(n => `
            <div class="cheat-card">
              <h4>Table of ${n}</h4>
              ${[2,3,4,5,6,7,8,9].map(m => `<div class="cheat-line"><span>${n} × ${m}</span><strong>${n * m}</strong></div>`).join("")}
            </div>
          `).join("")}
        </div>
      </div>
    `;
  },

  renderTracker() {
    const el = document.getElementById("sec-tracker");
    const recentMocks = this.state.mocks.slice(0, 8).reverse();

    el.innerHTML = `
      <div class="grid-2">
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Log Full Mock Test Score (Out of 160)</div>
              <div class="card-sub">Har Sunday mock do aur score progress track karo</div>
            </div>
          </div>
          <form onsubmit="SSCGD.addMockLog(event)">
            <div class="form-grid" style="margin-bottom:10px;">
              <div class="field" style="grid-column:1 / -1;"><label>Mock Name</label><input class="input" id="mockName" placeholder="e.g., Sunday PYQ Mock #1" /></div>
              <div class="field"><label>Math (/40)</label><input type="number" step="0.25" max="40" min="0" class="input" id="mockMath" placeholder="24" required /></div>
              <div class="field"><label>Reasoning (/40)</label><input type="number" step="0.25" max="40" min="0" class="input" id="mockReas" placeholder="36" required /></div>
              <div class="field"><label>Hindi (/40)</label><input type="number" step="0.25" max="40" min="0" class="input" id="mockHindi" placeholder="36" required /></div>
              <div class="field"><label>GK / GS (/40)</label><input type="number" step="0.25" max="40" min="0" class="input" id="mockGk" placeholder="24" required /></div>
            </div>
            <button type="submit" class="btn btn-primary btn-sm"><span class="material-icons-round">add</span> Save Mock Score</button>
          </form>

          ${recentMocks.length ? `
            <div style="margin-top:18px;">
              <div style="font-size:12px;font-weight:700;color:var(--muted);margin-bottom:6px;">SCORE PROGRESS CHART (OUT OF 160)</div>
              <div class="mock-bars">
                ${recentMocks.map(m => {
                  const h = Math.max(8, Math.min(100, Math.round((m.total / 160) * 100)));
                  return `
                    <div class="mock-col">
                      <div class="mock-bar" style="height:${h}%;background:${m.total >= 120 ? 'var(--success)' : 'var(--primary)'};"><span>${m.total}</span></div>
                      <div style="font-size:10.5px;color:var(--muted);">${this.esc(m.date.slice(5))}</div>
                    </div>
                  `;
                }).join("")}
              </div>
            </div>
          ` : `<p class="card-sub" style="margin-top:14px;">Pehla mock score add karte hi progress graph dikhega.</p>`}
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Physical (PET / PST) Standards &amp; 5km Log</div>
              <div class="card-sub">Written ke saath running stamina banana zaroori hai</div>
            </div>
          </div>

          <div class="cheat-card" style="margin-bottom:14px;">
            <h4>SSC GD Official Physical Target</h4>
            <div class="cheat-line"><span>Male Running</span><strong>5 km in 24 min</strong></div>
            <div class="cheat-line"><span>Male Height / Chest</span><strong>170 cm · 80/85 cm</strong></div>
            <div class="cheat-line"><span>Female Running</span><strong>1.6 km in 8.5 min</strong></div>
            <div class="cheat-line"><span>Female Height</span><strong>157 cm</strong></div>
          </div>

          <form onsubmit="SSCGD.addRunLog(event)" style="margin-bottom:14px;">
            <div class="form-grid" style="margin-bottom:10px;">
              <div class="field"><label>Distance (km)</label><input type="number" step="0.1" class="input" id="runKm" placeholder="5.0" required /></div>
              <div class="field"><label>Time Taken (min)</label><input type="number" step="0.1" class="input" id="runMins" placeholder="25.5" required /></div>
            </div>
            <button type="submit" class="btn btn-ink btn-sm"><span class="material-icons-round">directions_run</span> Log Running Time</button>
          </form>

          ${this.state.runs.length ? `
            <div class="table-wrap">
              <table>
                <thead><tr><th>Date</th><th>Distance</th><th>Time</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  ${this.state.runs.slice(0, 6).map(r => `
                    <tr>
                      <td class="mono">${this.esc(r.date)}</td>
                      <td class="mono">${r.km} km</td>
                      <td class="mono">${r.mins} min</td>
                      <td>${r.km >= 5 && r.mins <= 24 ? `<span class="tag tag-green">Cleared!</span>` : `<span class="tag tag-amber">Keep Going</span>`}</td>
                      <td><button type="button" class="btn btn-outline btn-sm" style="min-height:28px;padding:2px 8px;" onclick="SSCGD.deleteRun('${r.id}')">×</button></td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          ` : `<p class="card-sub">Pehla running log add karo.</p>`}
        </div>
      </div>

      ${this.state.mocks.length ? `
        <div class="card">
          <div class="card-head"><div class="card-title">Mock Test History</div></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Mock Name</th><th>Math</th><th>Reasoning</th><th>Hindi</th><th>GK/GS</th><th>Total / 160</th><th>Action</th></tr></thead>
              <tbody>
                ${this.state.mocks.map(m => `
                  <tr>
                    <td class="mono">${this.esc(m.date)}</td>
                    <td><strong>${this.esc(m.name)}</strong></td>
                    <td class="mono">${m.math}</td>
                    <td class="mono">${m.reas}</td>
                    <td class="mono">${m.hindi}</td>
                    <td class="mono">${m.gk}</td>
                    <td><span class="tag ${m.total >= 120 ? 'tag-green' : 'tag-blue'}">${m.total} / 160</span></td>
                    <td><button type="button" class="btn btn-outline btn-sm" style="min-height:28px;padding:2px 8px;" onclick="SSCGD.deleteMock('${m.id}')">Delete</button></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      ` : ""}
    `;
  },

  init() {
    this.library = [
      ...(window.SSCGD_LIBRARY_PART1 || []),
      ...(window.SSCGD_LIBRARY_PART2 || []),
      ...(window.SSCGD_LIBRARY_PART3 || [])
    ];
    this.loadState();
    this.generateDrill();
    this.renderAll();
  }
};

window.addEventListener("DOMContentLoaded", () => SSCGD.init());
