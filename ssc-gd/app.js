/* ==========================================================================
   SSC GD Mission Hub — Personal Preparation & Weak-Math Rescue Engine
   All personal progress auto-saves locally in browser localStorage.
   ========================================================================== */

const STORAGE_KEY = "sscgd_personal_prep_v1";

const DAILY_TASKS = [
  { id: "d_calc", title: "15 Min: Calculation Warmup (Tables 12–20 + Squares 1–30)", meta: "Subah uthte hi Speed Math Gym me 20 sawal solve karo. Weak Math ka 50% darr isi se khatam hoga.", slot: "Morning" },
  { id: "d_math", title: "1.5 Hour: Zero-to-Hero Math (Sirf 1 Topic + 15 Easy Sawal)", meta: "Bina haste hue 1 chapter ke basic concepts aur solved examples samjho, phir copy par khud banao.", slot: "Math Focus" },
  { id: "d_reas", title: "45 Min: Reasoning Practice (20 Qs Timed)", meta: "Reasoning SSC GD ka sabse easy scoring subject hai — target 18–20/20.", slot: "High Score" },
  { id: "d_hindi", title: "45 Min: Hindi Grammar + 1 Gadyansh (20 Qs)", meta: "Vilom, Paryayvachi, Muhavare aur Vartani roz 15-15 revise karo. Target 18+/20.", slot: "High Score" },
  { id: "d_gk", title: "45 Min: Static GK + Current Affairs (Lucent / PYQ)", meta: "Dance, Festivals, Articles, History dates aur pichle 6 mahine ke current affairs.", slot: "GK/GS" },
  { id: "d_run", title: "30 Min: Physical Fitness (Running / Stamina)", meta: "Male: 5 km in 24 min | Female: 1.6 km in 8.5 min. Roz thoda daudna aadat banao.", slot: "PET Prep" }
];

const MATH_CHAPTERS = [
  {
    id: "m_bodmas",
    num: "01",
    level: "Week 1 · Sabse Aasan",
    weight: "2–3 Qs",
    title: "BODMAS & Simplification (Saralikaran)",
    concept: "Sabse pehle yahan se start karo! Isme koi mushkil concept nahi — sirf sahi order me jod, ghatav, guna, bhag karna hota hai: B = Bracket (), O = Of (का), D = Divide (÷), M = Multiply (×), A = Add (+), S = Subtract (-). Galti hamesha order todne se hoti hai.",
    formula: "Order: ( )  →  Of (का)  →  ÷  →  ×  →  +  →  -\nTip: Pehle bracket ke andar ka solve karo, phir divide, phir multiply!",
    examples: [
      { q: "Q1: 48 ÷ 6 × 4 + 12 - 5 = ?", sol: "Step 1: 48 ÷ 6 = 8\nStep 2: 8 × 4 = 32\nStep 3: 32 + 12 - 5 = 39 (Answer: 39)" },
      { q: "Q2: (15 + 9) ÷ 4 + 3 × 5 = ?", sol: "Step 1: Bracket (15 + 9) = 24\nStep 2: 24 ÷ 4 = 6 aur 3 × 5 = 15\nStep 3: 6 + 15 = 21 (Answer: 21)" }
    ]
  },
  {
    id: "m_lcm",
    num: "02",
    level: "Week 1 · Foundation",
    weight: "1–2 Qs",
    title: "LCM & HCF (Lasapa aur Masapa)",
    concept: "LCM matlab sabse chhoti sankhya jo di gayi sabhi sankhyaon se kat jaye. HCF matlab sabse badi sankhya jo sabhi sankhyaon ko kaat de. SSC GD me 90% sawal sirf ek golden formula par aate hain.",
    formula: "First Number × Second Number = LCM × HCF\nBhinno (Fractions) ka LCM = (Ansh ka LCM) / (Har ka HCF)",
    examples: [
      { q: "Q1: Do sankhyaon ka LCM 120 aur HCF 6 hai. Ek sankhya 24 hai to doosri kya hogi?", sol: "24 × x = 120 × 6\nx = (120 × 6) / 24 = 5 × 6 = 30 (Answer: 30)" },
      { q: "Q2: 12, 15 aur 20 ka LCM nikalo.", sol: "20 ka pahada padho: 20, 40, 60.\n60 teenon (12, 15, 20) se poora kat ta hai! (Answer: 60)" }
    ]
  },
  {
    id: "m_perc",
    num: "03",
    level: "Week 2 · Math Ki Jaan",
    weight: "2–3 Qs",
    title: "Percentage (Pratishat) — Sabse Zaroori Chapter",
    concept: "Agar Percentage samajh gaye to Profit/Loss, Discount, SI, CI sab aasan ho jayega! '%' ka matlab bas '100 me se' hota hai. 10% nikalne ke liye aakhiri zero hata do (ya 1 ank baad decimal lagao).",
    formula: "x% of y = (x × y) / 100\n% Badhotri / Kami = (Antar / Purani Value) × 100\nSuccessive Change = a + b + (a×b)/100",
    examples: [
      { q: "Q1: 450 ka 20% kitna hoga?", sol: "10% of 450 = 45.\nTo 20% = 45 × 2 = 90! (Bina pen chalaye answer: 90)" },
      { q: "Q2: Ek vastu ka daam ₹500 se badhkar ₹600 ho gaya. Kitne % badha?", sol: "Antar = 600 - 500 = 100.\n% Badhotri = (100 / 500) × 100 = 20% (Answer: 20%)" }
    ]
  },
  {
    id: "m_ratio",
    num: "04",
    level: "Week 2 · Easy Scoring",
    weight: "2–3 Qs",
    title: "Ratio & Proportion (Anupat aur Samanupat)",
    concept: "Ratio matlab kisi cheez ko hisson (parts) me baantna. Agar A:B = 2:3 aur kul ₹500 hain, to kul hisse = 2+3 = 5. 1 hissa = 500/5 = ₹100. A = ₹200, B = ₹300.",
    formula: "A:B aur B:C diya ho to ulta N (Z-trick) se A:B:C nikalo.\nMadhyanupati (Mean Proportion) = √(a × b)\nTritiyanupati (Third Proportion) = b² / a",
    examples: [
      { q: "Q1: ₹1200 ko Ram aur Shyam me 3:5 ke anupat me baanto. Ram ko kitna milega?", sol: "Kul hisse = 3 + 5 = 8.\n1 hissa = 1200 / 8 = 150.\nRam (3 hisse) = 3 × 150 = ₹450." },
      { q: "Q2: 9 aur 16 ka Madhyanupati (Mean Proportion) kya hoga?", sol: "√(9 × 16) = √144 = 12 (Answer: 12)" }
    ]
  },
  {
    id: "m_avg",
    num: "05",
    level: "Week 2 · Guaranteed Marks",
    weight: "1–2 Qs",
    title: "Average (Ausat)",
    concept: "Average ka matlab sabko barabar baantna hota hai. Agar 5 doston ke paas alag-alag paise hain, sabko jod kar 5 se bhag de do — wahi Average hai.",
    formula: "Average = (Sabhi sankhyaon ka Yog) / (Kul Sankhya)\nKul Yog = Average × Kul Sankhya\nLagatar sankhyaon ka Average = (Pehli + Aakhiri) / 2",
    examples: [
      { q: "Q1: 12, 18, 24, 30 aur 36 ka Average kya hoga?", sol: "Ye barabar antar (+6) wali sankhyaen hain.\nSeedha beech wali sankhya = 24 ya (12+36)/2 = 24!" },
      { q: "Q2: 5 sankhyaon ka ausat 20 hai. Ek nayi sankhya aane se ausat 22 ho gaya. Nayi sankhya kya hai?", sol: "Pehle yog = 5 × 20 = 100.\nNaya yog = 6 × 22 = 132.\nNayi sankhya = 132 - 100 = 32." }
    ]
  },
  {
    id: "m_pl",
    num: "06",
    level: "Week 3 · High Weightage",
    weight: "2–3 Qs",
    title: "Profit & Loss (Labh aur Hani)",
    concept: "CP = Kharid Mulya (Cost Price), SP = Bikri Mulya (Selling Price). Hamesha yaad rakho: Profit% aur Loss% dono hamesha CP (Kharid Mulya) par hi nikala jata hai!",
    formula: "Profit% = ((SP - CP) / CP) × 100\nLoss% = ((CP - SP) / CP) × 100\nSP = CP × (100 + Profit%) / 100",
    examples: [
      { q: "Q1: ₹400 me kharid kar ₹500 me becha. Profit % kitna?", sol: "Profit = 500 - 400 = ₹100.\nProfit% = (100 / 400) × 100 = 25%." },
      { q: "Q2: ₹800 ki vastu par 20% labh kamane ke liye kitne me bechna hoga?", sol: "10% of 800 = 80 → 20% = 160.\nSP = 800 + 160 = ₹960." }
    ]
  },
  {
    id: "m_disc",
    num: "07",
    level: "Week 3 · Direct Formula",
    weight: "1–2 Qs",
    title: "Discount (Batta / Chhoot)",
    concept: "Discount hamesha MP (Ankit Mulya / MRP) par milta hai. SSC GD me do lagatar discount (Successive Discount) ka 1 sawal har shift me aata hai.",
    formula: "SP = MP × (100 - Discount%) / 100\nDo lagatar chhoot (x% aur y%) ka ekal batta = x + y - (x × y) / 100",
    examples: [
      { q: "Q1: 20% aur 10% ki do lagatar chhoot kis ek chhoot ke barabar hai?", sol: "20 + 10 - (20 × 10)/100 = 30 - 2 = 28% (Answer: 28%)" },
      { q: "Q2: ₹1500 MRP wali shirt par 20% discount hai. Daam kitna hoga?", sol: "20% of 1500 = 300.\nSP = 1500 - 300 = ₹1200." }
    ]
  },
  {
    id: "m_si",
    num: "08",
    level: "Week 3 · Easy Formula",
    weight: "1–2 Qs",
    title: "Simple Interest (Sadharan Byaj)",
    concept: "Sadharan byaj har saal ek jaisa milta hai. Agar rate 10% hai aur time 3 saal, to seedha 10 × 3 = 30% byaj milega!",
    formula: "SI = (P × R × T) / 100\nTotal Amount (Mishradhan) = P + SI\nShortcut: Total Byaj % = R × T",
    examples: [
      { q: "Q1: ₹5000 par 8% warshik dar se 3 saal ka SI kitna hoga?", sol: "SI = (5000 × 8 × 3) / 100 = 50 × 24 = ₹1200." },
      { q: "Q2: Kitne samay me ₹2000 par 10% dar se ₹600 byaj milega?", sol: "T = (SI × 100) / (P × R) = (600 × 100) / (2000 × 10) = 3 saal." }
    ]
  },
  {
    id: "m_ci",
    num: "09",
    level: "Week 3 · Smart Trick",
    weight: "1–2 Qs",
    title: "Compound Interest (Chakravriddhi Byaj)",
    concept: "CI matlab 'byaj par bhi byaj'. SSC GD me zyada tar 2 saal ya 3 saal ka aasan sawal aata hai. 2 saal ke liye 'Effective Rate Trick' sabse fast hai!",
    formula: "2 Saal ka Effective CI% = 2R + (R² / 100)\n2 Saal ka (CI - SI) Antar = P × (R / 100)²",
    examples: [
      { q: "Q1: ₹10,000 par 10% dar se 2 saal ka CI kitna hoga?", sol: "2 saal CI% = 2(10) + (100/100) = 21%.\n21% of 10,000 = ₹2,100!" },
      { q: "Q2: ₹5000 par 10% dar se 2 saal ke CI aur SI ka antar?", sol: "Antar = 5000 × (10/100)² = 5000 × 1/100 = ₹50." }
    ]
  },
  {
    id: "m_tw",
    num: "10",
    level: "Week 4 · Super Scoring",
    weight: "2 Qs",
    title: "Time & Work (Samay aur Karya)",
    concept: "Bas LCM method seekh lo — sabse easy chapter ban jayega! Dono ke dino ka LCM = Total Work maan lo. Ek din ka kaam = Total Work / Din.",
    formula: "A = x din, B = y din → Dono milkar = (x × y) / (x + y) din\nMDH Formula: (M₁ × D₁ × H₁) / W₁ = (M₂ × D₂ × H₂) / W₂",
    examples: [
      { q: "Q1: A ek kaam 10 din me aur B 15 din me karta hai. Dono milkar kitne din me karenge?", sol: "Shortcut: (10 × 15) / (10 + 15) = 150 / 25 = 6 din!" },
      { q: "Q2: 12 aadmi ek kaam 8 din me karte hain to 16 aadmi kitne din me karenge?", sol: "12 × 8 = 16 × D₂ → D₂ = 96 / 16 = 6 din." }
    ]
  },
  {
    id: "m_tsd",
    num: "11",
    level: "Week 4 · Important",
    weight: "2 Qs",
    title: "Time, Speed & Distance + Train",
    concept: "Sirf unit conversion yaad rakho: km/h ko m/s me badalne ke liye 5/18 se guna karo, aur m/s ko km/h ke liye 18/5 se.",
    formula: "Speed = Distance / Time\nkm/h → m/s : × (5/18)   |   m/s → km/h : × (18/5)\nAverage Speed (same distance) = (2 × S₁ × S₂) / (S₁ + S₂)",
    examples: [
      { q: "Q1: 72 km/h ki speed ko m/s me badlo.", sol: "72 × (5 / 18) = 4 × 5 = 20 m/s." },
      { q: "Q2: 150m lambi train 54 km/h se ek khambhe ko kitne second me paar karegi?", sol: "Speed = 54 × 5/18 = 15 m/s.\nTime = 150 / 15 = 10 seconds." }
    ]
  },
  {
    id: "m_mens",
    num: "12",
    level: "Week 4 · Formula Direct",
    weight: "2 Qs",
    title: "Mensuration 2D & 3D (Kshetramiti)",
    concept: "Weak Math walon ke liye ye FREE ke 4 marks hain kyunki SSC GD me iske sawal 100% seedhe formula par aate hain — koi ghumav nahi hota!",
    formula: "Rectangle Area = l × b  |  Square Area = a²  |  Circle Area = πr²\nCube Volume = a³  |  Cylinder Volume = πr²h  |  Sphere Volume = (4/3)πr³",
    examples: [
      { q: "Q1: Ek vritt (Circle) ki trijya (r) 7 cm hai. Kshetrafal (Area) nikalo.", sol: "Area = πr² = (22/7) × 7 × 7 = 22 × 7 = 154 cm²." },
      { q: "Q2: Ek ghan (Cube) ki bhuja 5 cm hai. Aayatan (Volume) kya hoga?", sol: "Volume = a³ = 5 × 5 × 5 = 125 cm³." }
    ]
  }
];

const SYLLABUS_DATA = [
  {
    id: "hindi",
    title: "General Hindi (20 Qs · 40 Marks)",
    target: "Target: 18+ Qs (Sabse Aasan)",
    topics: [
      "Vilom Shabd (विलोम शब्द)",
      "Paryayvachi Shabd (पर्यायवाची)",
      "Muhavare aur Lokoktiyan (मुहावरे)",
      "Vakyansh ke liye Ek Shabd",
      "Vartani Shuddhi (वर्तनी शुद्धि)",
      "Vakya Shuddhi (वाक्य त्रुटि)",
      "Rikth Sthan Purti (Fill in the Blanks)",
      "Gadyansh / Cloze Test (5 Qs Guaranteed!)"
    ]
  },
  {
    id: "reasoning",
    title: "General Intelligence & Reasoning (20 Qs · 40 Marks)",
    target: "Target: 18+ Qs (High Speed)",
    topics: [
      "Coding - Decoding (2–3 Qs)",
      "Number Series & Letter Series (2–3 Qs)",
      "Analogy & Classification (2 Qs)",
      "Mathematical Operations (BODMAS Signs)",
      "Syllogism (कथन और निष्कर्ष)",
      "Blood Relation & Dictionary Order",
      "Sitting Arrangement (Circular / Linear)",
      "Mirror Image, Paper Folding & Embedded Figure"
    ]
  },
  {
    id: "math",
    title: "Elementary Mathematics (20 Qs · 40 Marks)",
    target: "Target: 12–15 Qs (Weak Math Safe Plan)",
    topics: [
      "BODMAS & Simplification (2–3 Qs)",
      "LCM & HCF (1–2 Qs)",
      "Percentage (2–3 Qs)",
      "Ratio & Proportion (2–3 Qs)",
      "Average (1–2 Qs)",
      "Profit, Loss & Discount (3–4 Qs)",
      "Simple & Compound Interest (2 Qs)",
      "Time & Work / Pipe & Cistern (2 Qs)",
      "Time, Speed, Distance & Train (2 Qs)",
      "Mensuration 2D & 3D Formulas (2 Qs)"
    ]
  },
  {
    id: "gk",
    title: "General Knowledge & Awareness (20 Qs · 40 Marks)",
    target: "Target: 11–13 Qs (Smart Study)",
    topics: [
      "Static GK: Folk Dances, Festivals & Temples",
      "Static GK: Sports, Awards, Books & Authors",
      "Indian Polity: Constitution, Fundamental Rights & Articles",
      "Indian History: Ancient, Medieval & Modern (1857–1947)",
      "Indian Geography: Rivers, National Parks, States & Capitals",
      "Economics: 5-Year Plans, Census 2011 (Janaganana)",
      "General Science: Vitamins, Diseases, SI Units & Formulas",
      "Current Affairs (Last 6 Months: Appointments, Sports, Schemes)"
    ]
  }
];

const QUIZ_SETS = {
  math_easy: {
    title: "Weak-Math Starter CBT (10 Qs)",
    minutes: 10,
    questions: [
      { q: "36 ÷ 6 × 3 + 8 - 4 ka maan kya hoga?", opts: ["20", "22", "24", "18"], ans: 1, exp: "BODMAS: 36÷6 = 6 → 6×3 = 18 → 18+8-4 = 22." },
      { q: "600 ka 15% kitna hoga?", opts: ["75", "80", "90", "95"], ans: 2, exp: "10% of 600 = 60, 5% = 30. Total 15% = 60 + 30 = 90." },
      { q: "Ek vastu ₹500 me kharid kar ₹625 me bechi gayi. Labh % kitna hai?", opts: ["20%", "25%", "15%", "30%"], ans: 1, exp: "Labh = 625 - 500 = 125. Labh% = (125 / 500) × 100 = 25%." },
      { q: "20% aur 10% ki do lagatar chhoot kis ek chhoot ke barabar hai?", opts: ["30%", "28%", "27%", "25%"], ans: 1, exp: "Formula: 20 + 10 - (20×10)/100 = 30 - 2 = 28%." },
      { q: "A ek kaam 12 din me aur B 24 din me karta hai. Dono milkar kitne din me karenge?", opts: ["6 din", "8 din", "9 din", "10 din"], ans: 1, exp: "(12 × 24) / (12 + 24) = 288 / 36 = 8 din." },
      { q: "Do sankhyaon ka LCM 90 aur HCF 5 hai. Ek sankhya 15 hai to doosri kya hogi?", opts: ["25", "30", "35", "45"], ans: 1, exp: "15 × x = 90 × 5 → x = 450 / 15 = 30." },
      { q: "₹4000 par 5% dar se 3 saal ka Sadharan Byaj (SI) kitna hoga?", opts: ["₹500", "₹600", "₹650", "₹750"], ans: 1, exp: "SI = (4000 × 5 × 3) / 100 = 40 × 15 = ₹600." },
      { q: "90 km/h ki chaal ko m/s me badalne par kya aayega?", opts: ["20 m/s", "25 m/s", "30 m/s", "15 m/s"], ans: 1, exp: "90 × (5/18) = 5 × 5 = 25 m/s." },
      { q: "10, 20, 30, 40 aur 50 ka Ausat (Average) kya hoga?", opts: ["25", "30", "35", "28"], ans: 1, exp: "Lagatar barabar antar hai, isliye beech wali sankhya 30 hi ausat hai." },
      { q: "Ek vritt (Circle) ki trijya 7 cm hai. Uska kshetrafal (Area) kya hoga?", opts: ["144 cm²", "154 cm²", "164 cm²", "132 cm²"], ans: 1, exp: "Area = (22/7) × 7 × 7 = 154 cm²." }
    ]
  },
  hindi_score: {
    title: "Hindi Scoring CBT (8 Qs)",
    minutes: 6,
    questions: [
      { q: "'आलोक' शब्द का सही विलोम (Antonym) क्या होगा?", opts: ["प्रकाश", "अंधकार", "उजाला", "दिन"], ans: 1, exp: "आलोक का अर्थ प्रकाश होता है, इसलिए इसका विलोम 'अंधकार' या 'तिमिर' होता है।" },
      { q: "'नौ दो ग्यारह होना' मुहावरे का सही अर्थ है:", opts: ["जोड़ना", "भाग जाना", "गिनती करना", "छुप जाना"], ans: 1, exp: "'नौ दो ग्यारह होना' का अर्थ तुरंत भाग जाना होता है।" },
      { q: "निम्नलिखित में से शुद्ध वर्तनी (Correct Spelling) चुनिए:", opts: ["कवयत्री", "कवयित्री", "कविइत्री", "कवियित्री"], ans: 1, exp: "सही शुद्ध वर्तनी 'कवयित्री' होती है (SSC GD में बार-बार पूछा जाता है)।" },
      { q: "'जिसके समान कोई दूसरा न हो' — वाक्यांश के लिए एक शब्द:", opts: ["अद्वितीय", "अमर", "अदृश्य", "अतुलनीय"], ans: 0, exp: "जिसके समान कोई दूसरा न हो उसे 'अद्वितीय' कहते हैं।" },
      { q: "'कमल' शब्द का पर्यायवाची निम्न में से कौन सा नहीं है?", opts: ["पंकज", "नीरज", "जलज", "जलद"], ans: 3, exp: "'जलद' (द = देने वाला) बादल का पर्यायवाची है, जबकि पंकज, नीरज, जलज कमल के हैं।" },
      { q: "'आँख का तारा होना' मुहावरे का अर्थ है:", opts: ["बहुत प्यारा होना", "धोखा देना", "नींद आना", "गुस्सा होना"], ans: 0, exp: "आँख का तारा होना = अत्यंत प्रिय / बहुत प्यारा होना।" },
      { q: "'स्थावर' शब्द का विलोम शब्द क्या है?", opts: ["स्थिर", "जंगम", "अचल", "कठोर"], ans: 1, exp: "स्थावर (जो एक जगह स्थिर हो) का विलोम 'जंगम' (जो चल सके) होता है।" },
      { q: "'जो सब कुछ जानता हो' उसे क्या कहते हैं?", opts: ["अल्पज्ञ", "सर्वज्ञ", "मर्मज्ञ", "विशेषज्ञ"], ans: 1, exp: "सब कुछ जानने वाला = सर्वज्ञ।" }
    ]
  },
  reasoning_fast: {
    title: "Reasoning Speed CBT (8 Qs)",
    minutes: 7,
    questions: [
      { q: "Series poori karo: 4, 9, 16, 25, 36, ?", opts: ["42", "45", "49", "64"], ans: 2, exp: "Ye lagatar Squares hain: 2², 3², 4², 5², 6², agla 7² = 49." },
      { q: "Agar CAT = 24 aur DOG = 26, to BAT = ?", opts: ["21", "23", "25", "22"], ans: 1, exp: "Alphabet position jod do: B(2) + A(1) + T(20) = 23." },
      { q: "Bharat : Nayi Dilli :: Japan : ?", opts: ["Beijing", "Tokyo", "Seoul", "Bangkok"], ans: 1, exp: "Bharat ki rajdhani Nayi Dilli hai, Japan ki rajdhani Tokyo hai." },
      { q: "Series: 5, 11, 23, 47, ?", opts: ["94", "95", "96", "92"], ans: 1, exp: "Pattern hai (×2 + 1): 5×2+1=11, 11×2+1=23, 23×2+1=47, 47×2+1 = 95." },
      { q: "Bejod (Odd One Out) chuno: 27, 64, 125, 144", opts: ["27", "64", "125", "144"], ans: 3, exp: "27(3³), 64(4³), 125(5³) cubes hain, jabki 144 (12²) square hai." },
      { q: "Agar '+' ka matlab '×' aur '÷' ka matlab '+' ho, to: 12 ÷ 4 + 3 = ?", opts: ["24", "48", "20", "19"], ans: 0, exp: "Naye chinnh: 12 + 4 × 3 = 12 + 12 = 24 (BODMAS lagao!)." },
      { q: "Ek ladke ki or ishara karte hue Ram ne kaha 'Wah mere pita ke iklaute bete ka beta hai'. Ladka Ram ka kaun hai?", opts: ["Bhai", "Beta", "Bhatija", "Chacha"], ans: 1, exp: "Mere pita ka iklauta beta = khud Ram. Uska beta = Ram ka Beta!" },
      { q: "Letter Series: B, E, H, K, ?", opts: ["M", "N", "O", "P"], ans: 1, exp: "Har baar +3 ho raha hai: B(2)→E(5)→H(8)→K(11)→N(14)." }
    ]
  },
  gk_static: {
    title: "GK/GS Static PYQ CBT (8 Qs)",
    minutes: 5,
    questions: [
      { q: "Bharatiya Samvidhan ke kis Article me 'Asprishyata ka Ant' (Untouchability) diya gaya hai?", opts: ["Article 14", "Article 17", "Article 19", "Article 21"], ans: 1, exp: "Article 17 = Untouchability (छुआछूत का अंत). SSC GD ka favorite sawal!" },
      { q: "'Bihu' kis rajya ka pramukh lok-nritya aur tyohar hai?", opts: ["Bihar", "Assam", "Odisha", "Punjab"], ans: 1, exp: "Bihu Assam rajya ka sabse pramukh tyohar aur nritya hai." },
      { q: "2011 ki Janaganana (Census) ke anusaar Bharat me sabse adhik saksharta (Literacy) wala rajya?", opts: ["Goa", "Kerala", "Maharashtra", "Mizoram"], ans: 1, exp: "Census 2011: Sabse zyada literacy Kerala (~94%) aur sabse kam Bihar." },
      { q: "Vitamin C ki kami se kaun sa rog hota hai?", opts: ["Rickets", "Scurvy", "Beri-Beri", "Night Blindness"], ans: 1, exp: "Vitamin A=Ratondhi, B=Beri-Beri, C=Scurvy, D=Rickets." },
      { q: "Bharat ki sabse lambi nadi kaun si hai?", opts: ["Yamuna", "Ganga", "Godavari", "Brahmaputra"], ans: 1, exp: "Ganga (2525 km) Bharat ki sabse lambi nadi hai." },
      { q: "Kuchipudi shastriya nritya kis rajya se sambandhit hai?", opts: ["Tamil Nadu", "Andhra Pradesh", "Kerala", "Karnataka"], ans: 1, exp: "Kuchipudi = Andhra Pradesh, Bharatnatyam = Tamil Nadu, Kathakali = Kerala." },
      { q: "Paniyat ka Pratham Yuddha (First Battle of Panipat) kab hua tha?", opts: ["1526", "1556", "1761", "1576"], ans: 0, exp: "1526 me Babur aur Ibrahim Lodi ke beech hua tha." },
      { q: "Bal (Force) ka SI matrak (Unit) kya hota hai?", opts: ["Joule", "Watt", "Newton", "Pascal"], ans: 2, exp: "Force = Newton, Work/Energy = Joule, Power = Watt, Pressure = Pascal." }
    ]
  }
};

const SSCGD = {
  activeTab: "dashboard",
  state: {
    dailyLog: {},         // { "2026-12-06": ["d_calc", ...] }
    masteredMath: [],     // ["m_bodmas", ...]
    syllabusDone: [],     // ["hindi::0", ...]
    gymStats: { solved: 0, correct: 0 },
    mocks: [],            // [{ id, date, name, math, reas, hindi, gk, total }]
    runs: [],             // [{ id, date, km, mins }]
    openChapter: "m_bodmas",
    targetExamDate: ""
  },
  drillMode: "tables",
  currentDrill: null,
  quizState: null,
  quizTimerId: null,

  today() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  },

  esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  },

  loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.state = {
          ...this.state,
          ...parsed,
          dailyLog: parsed.dailyLog || {},
          masteredMath: parsed.masteredMath || [],
          syllabusDone: parsed.syllabusDone || [],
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
      math: "Zero-to-Hero Math Rescue",
      gym: "Daily 10-Min Speed Math Gym",
      syllabus: "4-Subject SSC GD Syllabus",
      quiz: "SSC GD CBT Practice Test",
      formulas: "Formulas, Tables & Tricks",
      tracker: "Mock Score & 5km Running Tracker"
    };
    document.getElementById("topTitle").textContent = titles[tabId] || "SSC GD Mission";
    this.toggleSidebar(false);
    this.renderAll();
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

  toggleChapterOpen(chId) {
    this.state.openChapter = this.state.openChapter === chId ? "" : chId;
    this.renderMath();
  },

  toggleChapterMastered(chId, ev) {
    if (ev) ev.stopPropagation();
    const s = new Set(this.state.masteredMath);
    if (s.has(chId)) s.delete(chId);
    else {
      s.add(chId);
      this.toast("Badhiya! Ek aur Math chapter complete ho gaya.");
    }
    this.state.masteredMath = Array.from(s);
    this.saveState();
    this.renderAll();
  },

  toggleSyllabusTopic(key) {
    const s = new Set(this.state.syllabusDone);
    if (s.has(key)) s.delete(key);
    else s.add(key);
    this.state.syllabusDone = Array.from(s);
    this.saveState();
    this.renderAll();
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
      const a = this.rand(12, 20);
      const b = this.rand(3, 9);
      q = `${a} × ${b} = ?`;
      ans = a * b;
      hint = `Break karo: (${a - 10} × ${b}) + (10 × ${b}) = ${(a - 10) * b} + ${10 * b} = ${ans}`;
    } else if (m === "squares") {
      const n = this.rand(11, 30);
      q = `${n}² = ?`;
      ans = n * n;
      hint = `${n} × ${n} = ${ans}`;
    } else if (m === "percent") {
      const pcts = [10, 20, 25, 50, 15, 30];
      const p = pcts[this.rand(0, pcts.length - 1)];
      const base = this.rand(2, 18) * 20;
      q = `${p}% of ${base} = ?`;
      ans = (p * base) / 100;
      hint = `10% of ${base} = ${base / 10}. Isse ${p}% = (${p} × ${base}) / 100 = ${ans}`;
    } else if (m === "bodmas") {
      const div = this.rand(2, 9);
      const quot = this.rand(3, 12);
      const mul = this.rand(2, 6);
      const add = this.rand(4, 25);
      q = `${div * quot} ÷ ${div} × ${mul} + ${add} = ?`;
      ans = quot * mul + add;
      hint = `Pehle divide: ${div * quot}÷${div}=${quot}, phir multiply: ${quot}×${mul}=${quot * mul}, phir +${add} = ${ans}`;
    } else {
      const pick = this.rand(1, 3);
      if (pick === 1) {
        const cp = this.rand(2, 10) * 100;
        const p = [10, 20, 25][this.rand(0, 2)];
        q = `CP ₹${cp}, Profit ${p}% → SP = ?`;
        ans = cp + (cp * p) / 100;
        hint = `${p}% of ${cp} = ${(cp * p) / 100}. SP = ${cp} + ${(cp * p) / 100} = ${ans}`;
      } else if (pick === 2) {
        const kmh = [18, 36, 54, 72, 90, 108][this.rand(0, 5)];
        q = `${kmh} km/h = ? m/s`;
        ans = (kmh * 5) / 18;
        hint = `${kmh} × (5/18) = ${ans} m/s`;
      } else {
        const a = this.rand(10, 40);
        const b = this.rand(10, 40);
        const c = a + b;
        q = `${a} + ${b} + 15 = ?`;
        ans = c + 15;
        hint = `${a} + ${b} = ${c}, phir + 15 = ${ans}`;
      }
    }
    this.currentDrill = { q, ans, hint, checked: false, ok: false };
  },

  checkDrill() {
    const inp = document.getElementById("drillAnsInput");
    if (!inp || !this.currentDrill) return;
    const raw = inp.value.trim();
    if (!raw) return;
    const userVal = Number(raw);
    const ok = Math.abs(userVal - this.currentDrill.ans) < 0.01;
    this.state.gymStats.solved++;
    if (ok) this.state.gymStats.correct++;
    this.saveState();

    const fb = document.getElementById("drillFeedback");
    fb.style.display = "block";
    if (ok) {
      fb.style.background = "var(--success-bg)";
      fb.style.color = "var(--success)";
      fb.textContent = `Bilkul Sahi! Answer = ${this.currentDrill.ans}. Agla sawal load ho raha hai...`;
      setTimeout(() => {
        this.generateDrill();
        this.renderGym();
        const nextInp = document.getElementById("drillAnsInput");
        if (nextInp) nextInp.focus();
      }, 650);
    } else {
      fb.style.background = "var(--danger-bg)";
      fb.style.color = "var(--danger)";
      fb.textContent = `Galat hua (${raw}). Sahi jawab = ${this.currentDrill.ans} | Trick: ${this.currentDrill.hint}`;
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
      if (this.quizState.secLeft <= 0) {
        this.submitQuiz();
      }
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
    a.download = `ssc-gd-prep-backup-${this.today()}.json`;
    a.click();
    this.toast("Personal study backup download ho gaya!");
  },

  /* ================= RENDERERS ================= */
  renderAll() {
    const streak = this.getStreak();
    document.getElementById("topStreakText").textContent = `${streak} Day Streak`;
    this.renderDashboard();
    this.renderMath();
    this.renderGym();
    this.renderSyllabus();
    this.renderQuiz();
    this.renderFormulas();
    this.renderTracker();
  },

  renderDashboard() {
    const el = document.getElementById("sec-dashboard");
    const todayDone = new Set(this.state.dailyLog[this.today()] || []);
    const todayPct = Math.round((todayDone.size / DAILY_TASKS.length) * 100);
    const mathPct = Math.round((this.state.masteredMath.length / MATH_CHAPTERS.length) * 100);
    const bestMock = this.state.mocks.length ? Math.max(...this.state.mocks.map(m => m.total)) : 0;
    const streak = this.getStreak();

    el.innerHTML = `
      <div class="hero-banner">
        <div>
          <div class="kicker">Weak Math Selection Formula · SSC GD Constable</div>
          <h2 class="hero-h2">Math kamzor hai? Tension mat lo — smart strategy se 125+/160 pakka hai.</h2>
          <p class="hero-p">
            SSC GD me <strong>Hindi (40 marks)</strong> aur <strong>Reasoning (40 marks)</strong> sabse aasan hain — in dono me 72+ marks laao, aur Math me sirf <strong>12 basic chapters</strong> (BODMAS, %, Ratio, Average, Profit-Loss, Mensuration formula) pakke kar lo. Difficult chapters chhod kar bhi selection confirm hota hai!
          </p>
        </div>
        <div class="score-box">
          <div class="score-box-title">Smart Target Breakdown (160 Marks)</div>
          <div class="score-row"><span>Hindi (Easy Scoring)</span><span class="mono">18/20 · 36 M</span></div>
          <div class="score-row"><span>Reasoning (Speed)</span><span class="mono">18/20 · 36 M</span></div>
          <div class="score-row"><span>Weak-Math Safe Plan</span><span class="mono">13/20 · 26 M</span></div>
          <div class="score-row"><span>GK / GS (Static + CA)</span><span class="mono">13/20 · 26 M</span></div>
          <div class="score-row"><span>Total Selection Score</span><span class="mono">62/80 · 124/160</span></div>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Study Streak</div>
          <div class="kpi-val">${streak} Days</div>
          <div class="kpi-sub">Roz 1 task bhi tick karo</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Today's Routine</div>
          <div class="kpi-val">${todayPct}%</div>
          <div class="kpi-sub">${todayDone.size} / ${DAILY_TASKS.length} targets done</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Math Chapters Mastered</div>
          <div class="kpi-val">${this.state.masteredMath.length}/${MATH_CHAPTERS.length}</div>
          <div class="kpi-sub">${mathPct}% Zero-to-Hero complete</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Best Mock Score</div>
          <div class="kpi-val">${bestMock || "—"}<span style="font-size:13px;color:var(--muted);">/160</span></div>
          <div class="kpi-sub">${this.state.mocks.length} mock tests logged</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title"><span class="material-icons-round" style="color:var(--primary);">today</span>Aaj Ka 4-Hour Study Plan (${this.today()})</div>
              <div class="card-sub">Har task complete karke tick karo — streak apne aap badhegi</div>
            </div>
            <span class="tag ${todayPct === 100 ? 'tag-green' : 'tag-blue'}">${todayPct}% Done</span>
          </div>
          <div class="prog-track" style="margin-bottom:14px;"><div class="prog-fill ${todayPct === 100 ? 'green' : ''}" style="width:${todayPct}%"></div></div>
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

        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title"><span class="material-icons-round" style="color:var(--primary);">route</span>Weak-Math 30-Day Rescue Order</div>
              <div class="card-sub">Bilkul isi kram (order) me padhna — sabse aasan se shuru</div>
            </div>
          </div>

          <div class="check-list">
            <div class="check-row" style="cursor:default;">
              <span class="tag tag-blue">Week 1</span>
              <div>
                <div class="check-title">Calculation Darr Khatam Karo</div>
                <div class="check-meta">Tables 1–20, Squares 1–30, Cubes 1–15, BODMAS &amp; LCM/HCF. Roz 15 min Speed Math Gym chalao.</div>
              </div>
            </div>
            <div class="check-row" style="cursor:default;">
              <span class="tag tag-blue">Week 2</span>
              <div>
                <div class="check-title">Math Ki 3 Pillars (50% Paper)</div>
                <div class="check-meta">Percentage → Ratio &amp; Proportion → Average. Ye 3 chapters aa gaye to pura arithmetic easy ho jayega.</div>
              </div>
            </div>
            <div class="check-row" style="cursor:default;">
              <span class="tag tag-blue">Week 3</span>
              <div>
                <div class="check-title">Direct Formula Scoring (6–7 Qs)</div>
                <div class="check-meta">Profit &amp; Loss → Discount → Simple Interest → Compound Interest (2-Year Trick).</div>
              </div>
            </div>
            <div class="check-row" style="cursor:default;">
              <span class="tag tag-green">Week 4</span>
              <div>
                <div class="check-title">Bonus Marks + Full Mock Start</div>
                <div class="check-meta">Time &amp; Work (LCM trick), Speed/Distance (5/18 trick), Mensuration direct formulas + har Sunday 1 full mock!</div>
              </div>
            </div>
          </div>

          <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" onclick="SSCGD.switchTab('math')">Start Chapter 01 (BODMAS)</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="SSCGD.switchTab('quiz')">Take Weak-Math Mini Test</button>
          </div>
        </div>
      </div>
    `;
  },

  renderMath() {
    const el = document.getElementById("sec-math");
    const doneSet = new Set(this.state.masteredMath);
    const pct = Math.round((doneSet.size / MATH_CHAPTERS.length) * 100);

    el.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Zero-to-Hero Math Course (Weak Students Edition)</div>
            <div class="card-sub">Har chapter me: Simple Hinglish Concept + SSC GD Trick + 2 Solved Examples. Roz sirf 1 chapter karo!</div>
          </div>
          <span class="tag tag-blue">${doneSet.size} / ${MATH_CHAPTERS.length} Mastered (${pct}%)</span>
        </div>
        <div class="prog-track" style="margin-bottom:16px;"><div class="prog-fill green" style="width:${pct}%"></div></div>

        <div class="chapter-list">
          ${MATH_CHAPTERS.map(ch => {
            const isOpen = this.state.openChapter === ch.id;
            const isMastered = doneSet.has(ch.id);
            return `
              <div class="chapter-card ${isOpen ? 'open' : ''} ${isMastered ? 'mastered' : ''}">
                <div class="chapter-head" onclick="SSCGD.toggleChapterOpen('${ch.id}')">
                  <div class="chapter-left">
                    <span class="chapter-num">${ch.num}</span>
                    <div>
                      <div class="chapter-title">${this.esc(ch.title)}</div>
                      <div style="font-size:12px;color:var(--muted);margin-top:2px;">${this.esc(ch.level)} · Exam Weight: <strong>${this.esc(ch.weight)}</strong></div>
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                    ${isMastered ? `<span class="tag tag-green">Mastered</span>` : `<span class="tag tag-gray">Pending</span>`}
                    <span class="material-icons-round" style="color:var(--muted);">${isOpen ? 'expand_less' : 'expand_more'}</span>
                  </div>
                </div>
                <div class="chapter-body">
                  <div class="concept-box"><strong>Asaan Bhasha Me Samjho:</strong><br/>${this.esc(ch.concept)}</div>
                  <div class="formula-strip">${this.esc(ch.formula).replace(/\n/g, "<br/>")}</div>
                  <div class="example-grid">
                    ${ch.examples.map(ex => `
                      <div class="example-card">
                        <div class="example-q">${this.esc(ex.q)}</div>
                        <div class="example-sol">${this.esc(ex.sol).replace(/\n/g, "<br/>")}</div>
                      </div>
                    `).join("")}
                  </div>
                  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                    <button type="button" class="btn ${isMastered ? 'btn-outline' : 'btn-primary'} btn-sm" onclick="SSCGD.toggleChapterMastered('${ch.id}', event)">
                      <span class="material-icons-round">${isMastered ? 'check_circle' : 'task_alt'}</span>
                      ${isMastered ? 'Completed (Undo)' : 'Mark Chapter Mastered'}
                    </button>
                    <button type="button" class="btn btn-outline btn-sm" onclick="SSCGD.switchTab('gym')">
                      <span class="material-icons-round">bolt</span> Practice Calculation Speed
                    </button>
                  </div>
                </div>
              </div>
            `;
          }).join("")}
        </div>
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
      { id: "mixed", label: "SSC GD Easy Mix" }
    ];

    el.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title"><span class="material-icons-round" style="color:var(--primary);">bolt</span>Daily 10-Min Speed Math Gym</div>
            <div class="card-sub">Roz sirf 20–25 calculation sawal bina calculator ke solve karo — 15 din me math speed double hogi!</div>
          </div>
          <span class="tag tag-blue" id="gymLiveStats">Solved: ${this.state.gymStats.solved} · Accuracy: ${acc}%</span>
        </div>

        <div class="drill-tabs">
          ${modes.map(m => `
            <button type="button" class="drill-tab ${this.drillMode === m.id ? 'active' : ''}" onclick="SSCGD.setDrillMode('${m.id}')">${m.label}</button>
          `).join("")}
        </div>

        <div class="drill-arena">
          <div class="tag tag-gray">NO CALCULATOR · MENTAL MATH</div>
          <div class="drill-q">${this.esc(this.currentDrill.q)}</div>
          <div class="drill-input-row">
            <input type="number" step="any" class="input drill-input" id="drillAnsInput" placeholder="Answer" onkeydown="if(event.key==='Enter')SSCGD.checkDrill()" />
            <button type="button" class="btn btn-primary" onclick="SSCGD.checkDrill()">Check</button>
          </div>
          <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" onclick="SSCGD.nextDrill()">Skip / Next Question →</button>
          </div>
          <div id="drillFeedback" class="drill-feedback"></div>
        </div>
      </div>
    `;
  },

  renderSyllabus() {
    const el = document.getElementById("sec-syllabus");
    const doneSet = new Set(this.state.syllabusDone);

    el.innerHTML = `
      <div class="grid-2">
        ${SYLLABUS_DATA.map(sub => {
          const doneCount = sub.topics.filter((_, idx) => doneSet.has(`${sub.id}::${idx}`)).length;
          const pct = Math.round((doneCount / sub.topics.length) * 100);
          return `
            <div class="card">
              <div class="card-head">
                <div>
                  <div class="card-title">${this.esc(sub.title)}</div>
                  <div class="card-sub">${this.esc(sub.target)}</div>
                </div>
                <span class="tag ${pct === 100 ? 'tag-green' : 'tag-blue'}">${doneCount}/${sub.topics.length} (${pct}%)</span>
              </div>
              <div class="prog-track" style="margin-bottom:12px;"><div class="prog-fill ${pct === 100 ? 'green' : ''}" style="width:${pct}%"></div></div>
              <div class="check-list">
                ${sub.topics.map((t, idx) => {
                  const key = `${sub.id}::${idx}`;
                  const checked = doneSet.has(key);
                  return `
                    <label class="check-row ${checked ? 'done' : ''}" style="padding:9px 11px;">
                      <input type="checkbox" ${checked ? 'checked' : ''} onchange="SSCGD.toggleSyllabusTopic('${key}')" />
                      <span class="check-title" style="font-size:13px;">${this.esc(t)}</span>
                    </label>
                  `;
                }).join("")}
              </div>
            </div>
          `;
        }).join("")}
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
              <div class="card-title">SSC GD Real CBT Practice Sets (+2 Correct / -0.25 Wrong)</div>
              <div class="card-sub">Har test ke baad Hindi/Hinglish me step-by-step solution milega — galti se seekho!</div>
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
              <div class="card-sub">SSC GD Marking Scheme: +2 Correct, -0.25 Negative Marking</div>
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
                <div style="font-size:12.5px;color:var(--primary-dark);"><strong>Trick / Solution:</strong> ${this.esc(q.exp)}</div>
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
            <div class="card-sub">Ye 3 cheezein yaad ho gayi to SSC GD ka half math calculation bina pen chalaye ho jayega</div>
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
              <div class="card-sub">Har Sunday Testbook / RWA / PYQ mock do aur yahan score record karo</div>
            </div>
          </div>
          <form onsubmit="SSCGD.addMockLog(event)">
            <div class="form-grid" style="margin-bottom:10px;">
              <div class="field" style="grid-column:1 / -1;">
                <label>Mock Name</label>
                <input class="input" id="mockName" placeholder="e.g., Sunday PYQ Mock #1" />
              </div>
              <div class="field"><label>Math (/40)</label><input type="number" step="0.25" max="40" min="0" class="input" id="mockMath" placeholder="22" required /></div>
              <div class="field"><label>Reasoning (/40)</label><input type="number" step="0.25" max="40" min="0" class="input" id="mockReas" placeholder="34" required /></div>
              <div class="field"><label>Hindi (/40)</label><input type="number" step="0.25" max="40" min="0" class="input" id="mockHindi" placeholder="36" required /></div>
              <div class="field"><label>GK / GS (/40)</label><input type="number" step="0.25" max="40" min="0" class="input" id="mockGk" placeholder="20" required /></div>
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
          ` : `<p class="card-sub" style="margin-top:14px;">Abhi koi mock log nahi hai — pehla mock score add karte hi progress graph dikhega.</p>`}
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
          ` : `<p class="card-sub">Pehla running log add karo (chahe 1 km ya 2 km se shuru karo).</p>`}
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
    this.loadState();
    this.generateDrill();
    this.renderAll();
  }
};

window.addEventListener("DOMContentLoaded", () => SSCGD.init());
