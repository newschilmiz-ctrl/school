/* ==========================================================================
   SSC GD & All-Exam Complete Chapter-Wise & Topic-Wise Library — PART 1
   Subjects: 1. Arithmetic Math  |  2. Advance Math  |  3. Reasoning
   Language: Simple Hindi / Hinglish (Zero-to-Hero Concept + Trick + PYQ)
   ========================================================================== */

window.SSCGD_LIBRARY_PART1 = [
  {
    id: "arithmetic",
    name: "Arithmetic Math",
    nameHi: "अंकगणित (Zero-to-Hero)",
    icon: "calculate",
    color: "#1d4ed8",
    targetNote: "SSC GD, MTS, CHSL, Railway me sabse zyada sawal (14–16 Qs) yahin se aate hain. Bilkul basic se start karo.",
    chapters: [
      {
        id: "ar_num",
        num: "01",
        title: "Number System & Simplification (संख्या पद्धति और सरलीकरण)",
        weight: "2–3 Qs",
        level: "Foundation",
        topics: [
          {
            id: "ar_num_1",
            title: "VBODMAS Rule (सरलीकरण का सही क्रम)",
            concept: "Calculation karte samay hamesha is kram ko follow karo: V = Vinculum (Bar line), B = Bracket ( ) { } [ ], O = Of (का = गुणा), D = Divide (÷), M = Multiply (×), A = Add (+), S = Subtract (-). Agar kram toda to answer galat aayega.",
            trick: "Order: Bar (—) → ( ) → Of (का) → ÷ → × → + → -\nYaad rakho: 'Of' (का) hamesha Divide (÷) se PEHLE solve hota hai!",
            example: "Q: 36 ÷ 4 of 3 + 5 × 2 = ?\nSol: Pehle '4 of 3' = 12. Phir 36 ÷ 12 = 3. Phir 5 × 2 = 10. Total = 3 + 10 = 13."
          },
          {
            id: "ar_num_2",
            title: "Divisibility Rules (विभाज्यता नियम: 2, 3, 4, 5, 8, 9, 11)",
            concept: "Bina bhag diye pata lagana ki sankhya kisse kategi: 3 aur 9 ke liye saare ankon ka yog (sum of digits) check karo. 4 ke liye aakhiri 2 ank aur 8 ke liye aakhiri 3 ank check karo. 11 ke liye Odd-place aur Even-place ke ankon ke yog ka antar 0 ya 11 hona chahiye.",
            trick: "72 se katna = 8 aur 9 dono se katna.\n88 se katna = 8 aur 11 dono se katna.\n99 se katna = 9 aur 11 dono se katna.",
            example: "Q: Agar 45*2 sankhya 9 se poori kat ti hai to * ki jagah kya aayega?\nSol: Ankon ka yog = 4+5+2 = 11. Agla 9 ka gunaj 18 hai → 18 - 11 = 7 (Answer: 7)."
          },
          {
            id: "ar_num_3",
            title: "Unit Digit (इकाई अंक) & Remainder Basics",
            concept: "Unit digit nikalne ke liye sirf aakhiri ank par dhyan do. 0, 1, 5, 6 ki kitni bhi power ho unit digit wahi rehta hai. Baaki ankon (2,3,4,7,8,9) me power ko 4 se bhag do aur jo shesh (remainder) bache wahi power lagao (0 bache to power 4 lagao).",
            trick: "No-Change Digits: 0, 1, 5, 6 (Same Unit Digit)\nPower ÷ 4 → Remainder 1,2,3 (or 4 if rem=0)",
            example: "Q: (237)^45 ka ikai ank (Unit Digit) kya hoga?\nSol: 45 ÷ 4 → Remainder = 1. Sirf 7¹ = 7 (Answer: 7)."
          }
        ]
      },
      {
        id: "ar_lcm",
        num: "02",
        title: "LCM & HCF (लघुत्तम और महत्तम समापवर्त्य)",
        weight: "1–2 Qs",
        level: "Foundation",
        topics: [
          {
            id: "ar_lcm_1",
            title: "Golden Relation & Fraction LCM/HCF",
            concept: "LCM sabse chhoti sankhya hoti hai jo sabse kat jaye, aur HCF sabse badi sankhya hoti hai jo sabko kaat de. Do sankhyaon ka gunanphal hamesha unke LCM aur HCF ke gunanphal ke barabar hota hai.",
            trick: "1st No. × 2nd No. = LCM × HCF\nFractions ka LCM = (Ansh ka LCM) / (Har ka HCF)\nFractions ka HCF = (Ansh ka HCF) / (Har ka LCM)",
            example: "Q: 2/3, 4/9 aur 8/15 ka LCM nikalo.\nSol: Ansh (2,4,8) ka LCM = 8; Har (3,9,15) ka HCF = 3 → Answer = 8/3."
          },
          {
            id: "ar_lcm_2",
            title: "Bell / Traffic Light & Remainder Type Questions",
            concept: "Jab sawal bole '3 ghantiyan ek saath kab bajengi' ya 'chhoti se chhoti sankhya jisme har baar remainder r bache', to hamesha LCM nikalo. Agar bole 'badi se badi sankhya jo bhag de sake', to HCF nikalo.",
            trick: "Chhoti sankhya + same remainder r = LCM + r\nCommon diff d = (divisor - rem) → Ans = LCM - d",
            example: "Q: 3 ghantiyan 10, 12, 15 second me bajti hain. Dobara ek saath kab bajengi?\nSol: LCM(10, 12, 15) = 60 seconds = 1 minute baad."
          }
        ]
      },
      {
        id: "ar_perc",
        num: "03",
        title: "Percentage (प्रतिशत — पूरे अंकगणित की जान)",
        weight: "2–3 Qs",
        level: "Core Pillar",
        topics: [
          {
            id: "ar_perc_1",
            title: "Fraction-to-Percentage Conversion & Basic Calculation",
            concept: "Percentage (%) ka seedha matlab '100 me se kitna' hota hai. Fraction values yaad kar lene se lamba guna-bhag khatam ho jata hai. Jaise 25% = 1/4, 20% = 1/5, 12.5% = 1/8, 16.67% = 1/6.",
            trick: "10% = aakhiri 0 hatao | 5% = 10% ka aadha\n% Increase/Decrease = (Antar / Purani Value) × 100",
            example: "Q: 640 ka 12.5% kitna hoga?\nSol: 12.5% = 1/8. Seedha 640 ÷ 8 = 80!"
          },
          {
            id: "ar_perc_2",
            title: "Price-Consumption & Successive % Change",
            concept: "Agar cheeni ka daam badh jaye aur kharch same rakhna ho to khapat (consumption) kitni kam karni hogi — iske liye AB-Rule best hai. Do baar lagatar % change ho to Successive formula lagao.",
            trick: "Daam x% badha → Khapat kami = [x / (100 + x)] × 100\nSuccessive Change = a + b + (a × b) / 100 (kami ke liye minus lagao)",
            example: "Q: Cheeni ka daam 25% badh gaya. Khapat kitne % kam karein ki kharch na badhe?\nSol: (25 / 125) × 100 = 20%."
          },
          {
            id: "ar_perc_3",
            title: "Election (चुनाव) & Pass-Fail Questions",
            concept: "Chunav me total vote 100% maano. Agar jeetne wale ko 60% mile to haarne wale ko 40% milenge — jeet ka antar 20% hoga. Pass-fail me dono students ke passing marks barabar rakh do.",
            trick: "Pass% Difference = Marks Difference → 100% = Total Marks",
            example: "Q: Ek student ko 30% mila aur 20 marks se fail hua; doosre ko 40% mila jo pass se 10 zyada tha. Total marks?\nSol: 40% - 30% = 10% = 20 + 10 = 30 marks → 100% = 300 marks."
          }
        ]
      },
      {
        id: "ar_ratio",
        num: "04",
        title: "Ratio, Proportion & Partnership (अनुपात और साझेदारी)",
        weight: "2–3 Qs",
        level: "Core Pillar",
        topics: [
          {
            id: "ar_ratio_1",
            title: "Combining Ratios (A:B:C) & Proportional Formulas",
            concept: "Jab A:B aur B:C alag diye hon to B ko dono me barabar bana lo (ya ulta-N trick lagao). SSC GD me Mean, Third aur Fourth Proportion se direct 1 sawal aata hai.",
            trick: "Mean Proportion (मध्यानुपाती) = √(a × b)\nThird Proportion (तृतीयानुपाती) = b² / a\nFourth Proportion (चतुर्थानुपाती) = (b × c) / a",
            example: "Q: 4 aur 16 ka Mean Proportion aur Third Proportion nikalo.\nSol: Mean = √(4×16) = 8. Third = 16² / 4 = 256 / 4 = 64."
          },
          {
            id: "ar_ratio_2",
            title: "Coins Ratio & Partnership (साझेदारी)",
            concept: "Partnership me profit hamesha (Invested Money × Time) ke ratio me bat ta hai. Coins wale sawal me sikko ki sankhya ko unke moolya (₹1, 50p, 25p) se guna karke total rupees ke barabar kar do.",
            trick: "Profit Ratio = (Capital₁ × Time₁) : (Capital₂ × Time₂)",
            example: "Q: A ne ₹4000 6 mahine ke liye aur B ne ₹6000 8 mahine ke liye lagaye. Profit ratio?\nSol: (4000×6) : (6000×8) = 24 : 48 = 1 : 2."
          }
        ]
      },
      {
        id: "ar_avg",
        num: "05",
        title: "Average & Ages (औसत और आयु)",
        weight: "1–2 Qs",
        level: "Easy Scoring",
        topics: [
          {
            id: "ar_avg_1",
            title: "Average Basics, Consecutive Numbers & Replacement",
            concept: "Average matlab sabko barabar baantna. Lagatar sankhyaon (jaise 2,4,6,8,10 ya 11,12,13,14,15) ka average hamesha beech wali sankhya hoti hai. Kisi ke jaane/aane par purana yog aur naya yog ghata do.",
            trick: "Total Sum = Average × Count\nLagatar AP Series Average = (First + Last) / 2\nReplacement: Naya vyakti = Purana + (Count × Avg Badhotri)",
            example: "Q: 8 logo ka ausat wazan 2 kg badh gaya jab 50 kg wale ki jagah naya aadmi aaya. Naye ka wazan?\nSol: 50 + (8 × 2) = 50 + 16 = 66 kg!"
          },
          {
            id: "ar_avg_2",
            title: "Problems on Ages (आयु संबंधी प्रश्न)",
            concept: "Do logo ki umra ka antar (Age Difference) hamesha zindagi bhar barabar rehta hai — chahe 10 saal pehle ho ya 10 saal baad. Bas dono ratios ka antar barabar bana lo.",
            trick: "Present Ratio aur Future Ratio ka vertical gap barabar karo → 1 unit ki value nikalo.",
            example: "Q: A aur B ki vartaman aayu 3:4 hai. 5 saal baad 4:5 ho jayegi. A ki umra?\nSol: Ratio +1 badha = 5 saal. Isliye A = 3 × 5 = 15 saal."
          }
        ]
      },
      {
        id: "ar_pl",
        num: "06",
        title: "Profit & Loss (लाभ और हानि)",
        weight: "2–3 Qs",
        level: "High Weightage",
        topics: [
          {
            id: "ar_pl_1",
            title: "CP, SP, Profit/Loss % & Article-Based Questions",
            concept: "CP = Kharid Mulya (hamesha 100% maano), SP = Bikri Mulya. Profit ya Loss % hamesha CP par calculate hota hai. Jab sawal kahe '10 vastuon ka CP = 8 vastuon ke SP ke barabar', to ratio ulta ho jata hai (CP=8, SP=10).",
            trick: "Profit% = [(SP - CP) / CP] × 100\nAgar x ka CP = y ka SP → Profit% = [(x - y) / y] × 100",
            example: "Q: 15 kalam ka CP, 12 kalam ke SP ke barabar hai. Labh %?\nSol: CP = 12, SP = 15 → Profit = 3 → (3 / 12) × 100 = 25%."
          },
          {
            id: "ar_pl_2",
            title: "Same SP Trick & Dishonest Shopkeeper (बेईमान दुकानदार)",
            concept: "Jab do cheezein SAME Selling Price par bechi jayein — ek par x% profit aur doosre par x% loss — to hamesha LOSS hi hota hai! Beimaan dukandar kam wazan tolta hai to profit hamesha 'Tole gaye wazan' par nikalta hai.",
            trick: "Same SP (+x% & -x%) → Hamesha Loss = x² / 100 %\nDishonest Profit% = (Kam Tola / Asli Tola) × 100",
            example: "Q: Ek dukandar 1 kg ki jagah 800 gm tolta hai. Labh %?\nSol: Kam tola = 200 gm. Asli tola = 800 gm → (200/800) × 100 = 25%."
          }
        ]
      },
      {
        id: "ar_disc",
        num: "07",
        title: "Discount & Marked Price (बट्टा और अंकित मूल्य)",
        weight: "1–2 Qs",
        level: "Direct Formula",
        topics: [
          {
            id: "ar_disc_1",
            title: "Successive Discount & CP–MP Direct Ratio",
            concept: "Discount hamesha MP (Ankit Mulya) par diya jata hai. Exam ka sabse famous sawal: 'D% discount dekar bhi P% profit kamana hai to CP aur MP ka ratio kya hoga?'",
            trick: "CP / MP = (100 - Discount%) / (100 + Profit%)\nEkal Batta (2 discounts) = x + y - (x × y) / 100\nBuy X Get Y Free → Discount% = [Y / (X + Y)] × 100",
            example: "Q: 20% discount dekar 20% profit kamana hai. CP ₹400 hai to MP kya rakhein?\nSol: CP : MP = (100-20) : (100+20) = 80 : 120 = 2 : 3. 2 = 400 → 3 = ₹600!"
          }
        ]
      },
      {
        id: "ar_sici",
        num: "08",
        title: "Simple & Compound Interest (साधारण व चक्रवृद्धि ब्याज)",
        weight: "2 Qs",
        level: "High Weightage",
        topics: [
          {
            id: "ar_sici_1",
            title: "Simple Interest (SI) & Times Trick",
            concept: "Sadharan byaj har saal barabar milta hai. Agar rate R% aur samay T saal ho to kul byaj = (R × T)%. Agar koi dhan T saal me n-guna ho jaye to rate seedhe formula se nikalo.",
            trick: "SI = (P × R × T) / 100\nn-Guna Trick: R × T = (n - 1) × 100",
            example: "Q: Koi dhan 10 saal me 3 guna ho jata hai. Sadharan byaj ki dar (Rate) kya hai?\nSol: R × 10 = (3 - 1) × 100 = 200 → R = 20%."
          },
          {
            id: "ar_sici_2",
            title: "Compound Interest (CI) & 2-Year/3-Year Difference",
            concept: "CI me pichle saal ke byaj par bhi byaj lagta hai. Half-yearly (छमाही) me Rate aadha (R/2) aur Time dugna (2T) kar do. Quarterly (तिमाही) me Rate/4 aur Time×4.",
            trick: "2-Yr Effective CI% = 2R + R²/100\n2-Yr (CI - SI) = P × (R/100)²\n3-Yr (CI - SI) = P × (R/100)² × (300 + R)/100",
            example: "Q: ₹8000 par 5% dar se 2 saal ke CI aur SI ka antar?\nSol: 8000 × (5/100) × (5/100) = 8000 × 1/400 = ₹20."
          }
        ]
      },
      {
        id: "ar_tw",
        num: "09",
        title: "Time & Work + Pipe & Cistern (समय, कार्य और नल-टंकी)",
        weight: "2 Qs",
        level: "Super Scoring",
        topics: [
          {
            id: "ar_tw_1",
            title: "LCM Method, Efficiency & MDH Formula",
            concept: "Sabhi ke dino ka LCM = Total Work maano. Efficiency (1 din ka kaam) = Total Work ÷ Din. Pipe & Cistern bhi 100% same hai — bas khali karne wale pipe ki efficiency minus (-) me lo!",
            trick: "A+B Together = (x × y) / (x + y)\nKhali karne wala pipe ho to: (x × y) / (y - x)\nMDH: (M₁ × D₁ × H₁) / W₁ = (M₂ × D₂ × H₂) / W₂",
            example: "Q: Pipe A tanki 12 ghante me bharta hai, Pipe B 18 ghante me khali karta hai. Dono kholein to?\nSol: LCM = 36. A = +3, B = -2 → Net = +1/hr → Total = 36 ghante."
          }
        ]
      },
      {
        id: "ar_tsd",
        num: "10",
        title: "Time, Speed, Distance, Train & Boat (चाल, समय, दूरी)",
        weight: "2 Qs",
        level: "Core Pillar",
        topics: [
          {
            id: "ar_tsd_1",
            title: "Speed Conversion, Average Speed & Relative Speed",
            concept: "Ek hi disha (Same direction) me do gaadiyan chal rahi hon to Relative Speed = S₁ - S₂. Vipreet disha (Opposite) me Relative Speed = S₁ + S₂. Train jab khambhe ko paar kare to doori = Train ki lambai; Platform ko paar kare to Train + Platform.",
            trick: "km/h → m/s : × (5/18)   |   m/s → km/h : × (18/5)\nAverage Speed (same dist) = (2 × S₁ × S₂) / (S₁ + S₂)",
            example: "Q: Ek car 40 km/h se jati hai aur 60 km/h se wapas aati hai. Average Speed?\nSol: (2 × 40 × 60) / (40 + 60) = 4800 / 100 = 48 km/h."
          },
          {
            id: "ar_tsd_2",
            title: "Boat & Stream (नाव और धारा)",
            concept: "Shant jal me naav ki chaal = B, Dhara ki chaal = W. Dhara ke saath (Downstream) speed judti hai (D = B + W). Dhara ke vipreet (Upstream) speed ghat ti hai (U = B - W).",
            trick: "Boat Speed (B) = (D + U) / 2\nStream Speed (W) = (D - U) / 2",
            example: "Q: Naav dhara ke saath 14 km/h aur vipreet 8 km/h chalti hai. Shant jal me naav ki chaal?\nSol: B = (14 + 8) / 2 = 11 km/h."
          }
        ]
      },
      {
        id: "ar_mix",
        num: "11",
        title: "Mixture, Alligation & Data Interpretation (मिश्रण और DI)",
        weight: "1–2 Qs",
        level: "Moderate",
        topics: [
          {
            id: "ar_mix_1",
            title: "Alligation Cross Method & Replacement",
            concept: "Jab do sasti aur mehangi cheezon ko milakar ek beech ka rate banana ho to Alligation Cross lagao: Sasta (Left), Mehanga (Right), Beech ka Mean (Center). Tirchha (Cross) ghata kar Quantity ka ratio mil jata hai!",
            trick: "Ratio = (Mehanga - Mean) : (Mean - Sasta)\nBar-bar nikal kar paani milana: Bacha Doodh = Total × (1 - x/Total)ⁿ",
            example: "Q: ₹20/kg aur ₹30/kg chawal kis anupat me milayein ki mishran ₹24/kg ho?\nSol: (30 - 24) : (24 - 20) = 6 : 4 = 3 : 2."
          },
          {
            id: "ar_mix_2",
            title: "Pie Chart & Bar Graph (DI)",
            concept: "Pie Chart me poora circle 100% ya 360° hota hai. Isliye 1% = 3.6° aur 10% = 36°. DI ke 90% sawal sirf Percentage, Average aur Ratio par aadharit hote hain.",
            trick: "Degree se % = (Degree / 360) × 100\n% se Degree = % × 3.6",
            example: "Q: Pie chart me 72° kitne pratishat ke barabar hoga?\nSol: (72 / 360) × 100 = 20%."
          }
        ]
      }
    ]
  },

  {
    id: "advance",
    name: "Advance Math",
    nameHi: "एडवांस गणित (Formulas & Shortcuts)",
    icon: "architecture",
    color: "#0b0d12",
    targetNote: "SSC GD me Mensuration (2D/3D) aur CHSL/CGL/Railway me Algebra, Geometry, Trigonometry se direct formula sawal aate hain.",
    chapters: [
      {
        id: "adv_m2d",
        num: "01",
        title: "Mensuration 2D (क्षेत्रमिति — समतल आकृतियाँ)",
        weight: "1–2 Qs",
        level: "Must-Do SSC GD",
        topics: [
          {
            id: "adv_m2d_1",
            title: "Triangle, Square, Rectangle, Rhombus & Trapezium",
            concept: "2D figures me sirf Area (क्षेत्रफल) aur Perimeter (परिमाप = saari bhujaon ka yog) nikalna hota hai. Right Triangle me Pythagoras Triplets (3-4-5, 5-12-13, 8-15-17, 7-24-25) yaad rakho — 5 second me answer aayega!",
            trick: "Rectangle: Area = l×b, Diagonal = √(l²+b²)\nSquare: Area = a² = d²/2, Diagonal = a√2\nEquilateral Δ: Area = (√3/4)a², Height = (√3/2)a\nRhombus: Area = ½ × d₁ × d₂  |  Trapezium: ½ × (a+b) × h",
            example: "Q: Ek samchaturbhuj (Rhombus) ke vikarna 12 cm aur 16 cm hain. Kshetrafal?\nSol: Area = ½ × 12 × 16 = 96 cm²."
          },
          {
            id: "adv_m2d_2",
            title: "Circle & Sector (वृत्त और त्रिज्यखंड)",
            concept: "Circle me π = 22/7 use karo jab tak 3.14 na bola jaye. Standard Circle (r = 7) yaad kar lo: r = 7 par Circumference = 44 aur Area = 154 hota hai! Agar r dugna (14) ho to Area 4 guna (154×4 = 616) ho jata hai.",
            trick: "r = 7 → Paridhi (2πr) = 44, Area (πr²) = 154\nSemi-Circle Perimeter = πr + 2r = (36/7)r\nSector Area = (θ/360) × πr²",
            example: "Q: 14 cm trijya wale vritt ka kshetrafal bina calculation?\nSol: r = 7 ka 2 guna hai → Area = 154 × 2² = 154 × 4 = 616 cm²!"
          }
        ]
      },
      {
        id: "adv_m3d",
        num: "02",
        title: "Mensuration 3D (आयतन और पृष्ठीय क्षेत्रफल)",
        weight: "1–2 Qs",
        level: "Must-Do SSC GD",
        topics: [
          {
            id: "adv_m3d_1",
            title: "Cube, Cuboid, Cylinder, Cone & Sphere Formulas",
            concept: "3D me 3 cheezein puchhte hain: Volume (आयतन), CSA/LSA (वक्र पृष्ठ = diwaron ka area), aur TSA (सम्पूर्ण पृष्ठ = chhat + farsh sahit). Jab ek cheez pighla kar doosri banayi jaye to hamesha dono ka VOLUME barabar hota hai!",
            trick: "Cube: Vol = a³, TSA = 6a², Diag = a√3\nCuboid: Vol = lbh, TSA = 2(lb+bh+hl)\nCylinder: Vol = πr²h, CSA = 2πrh\nCone: Vol = ⅓πr²h, CSA = πrl (l = √(r²+h²))\nSphere: Vol = (4/3)πr³, SA = 4πr²  |  Hemisphere: Vol = (2/3)πr³, TSA = 3πr²",
            example: "Q: 6 cm trijya wale gole (Sphere) ko pighla kar 2 cm trijya ki kitni goliyan banengi?\nSol: Sankhya = R³ / r³ = 6³ / 2³ = 216 / 8 = 27 goliyan!"
          }
        ]
      },
      {
        id: "adv_alg",
        num: "03",
        title: "Algebra (बीजगणित — Direct Identity Tricks)",
        weight: "1–2 Qs",
        level: "CHSL / Railway / CGL",
        topics: [
          {
            id: "adv_alg_1",
            title: "x + 1/x Golden Shortcuts & Basic Identities",
            concept: "Exam me Algebra ke 80% sawal sirf x + 1/x ke shortcuts par aate hain. Value putting (jaise a=1, b=1 rakh kar check karna) bhi bahut fast kaam karta hai.",
            trick: "Agar x + 1/x = k:\n• x² + 1/x² = k² - 2\n• x³ + 1/x³ = k³ - 3k\nAgar x - 1/x = k:\n• x² + 1/x² = k² + 2\n• x³ - 1/x³ = k³ + 3k",
            example: "Q: Agar x + 1/x = 5, to x² + 1/x² aur x³ + 1/x³ nikalo.\nSol: Square = 5² - 2 = 23. Cube = 5³ - 3(5) = 125 - 15 = 110."
          }
        ]
      },
      {
        id: "adv_geo",
        num: "04",
        title: "Geometry Essentials (ज्यामिति के पक्के नियम)",
        weight: "1–2 Qs",
        level: "CHSL / Railway / CGL",
        topics: [
          {
            id: "adv_geo_1",
            title: "Lines, Triangles, Polygons & Circle Theorems",
            concept: "Triangle ke teeno konon ka yog 180° aur bahari kon (Exterior angle) andar ke do vipreet konon ke yog ke barabar hota hai. Kisi bhi bahubhuj (Polygon) ke sabhi bahari konon ka yog hamesha 360° hota hai.",
            trick: "Polygon Interior Angle Sum = (n - 2) × 180°\nDiagonals (विकर्ण) = n(n - 3) / 2\nCircle: Kendra par bana kon = Paridhi par bane kon ka 2 guna (2θ)\nCyclic Quadrilateral: Aamne-samne ke konon ka yog = 180°",
            example: "Q: Ek Ashtbhuj (Octagon, n=8) me kul kitne vikarna (Diagonals) honge?\nSol: 8 × (8 - 3) / 2 = 4 × 5 = 20 diagonals."
          }
        ]
      },
      {
        id: "adv_trig",
        num: "05",
        title: "Trigonometry & Height-Distance (त्रिकोणमिति)",
        weight: "1–2 Qs",
        level: "CHSL / Railway / CGL",
        topics: [
          {
            id: "adv_trig_1",
            title: "Trigonometric Ratios, Identities & Angle Values",
            concept: "Yaad rakhne ka desi mantra: 'Pandit Badri Prasad / Har Har Bole' (P/H = sin, B/H = cos, P/B = tan). Aur Complementary angles: agar A + B = 90°, to sinA = cosB aur tanA × tanB = 1.",
            trick: "sin²θ + cos²θ = 1 | sec²θ - tan²θ = 1 | cosec²θ - cot²θ = 1\nValues: sin30°=½, sin45°=1/√2, sin60°=√3/2, tan45°=1\nHeight-Distance Ratios: 30°-60°-90° = 1 : √3 : 2  |  45°-45°-90° = 1 : 1 : √2",
            example: "Q: tan 20° × tan 70° + sin²30° + cos²30° = ?\nSol: 20°+70°=90° → tan20°×tan70° = 1. Aur sin²30°+cos²30° = 1. Total = 2."
          }
        ]
      },
      {
        id: "adv_ap",
        num: "06",
        title: "AP/GP Series & Coordinate Geometry Basics",
        weight: "1 Q",
        level: "Railway / SSC",
        topics: [
          {
            id: "adv_ap_1",
            title: "Arithmetic Progression & Distance Formula",
            concept: "Agar sankhyaon me barabar antar (d) ho to wo AP hai. Coordinate geometry me do binduon (x₁,y₁) aur (x₂,y₂) ke beech ki doori seedhe Pythagoras se nikalti hai.",
            trick: "AP nth term: Tₙ = a + (n-1)d  |  Sum = (n/2)(First + Last)\n1 se n tak yog = n(n+1)/2  |  Pehle n odd ka yog = n²\nDistance = √[(x₂-x₁)² + (y₂-y₁)²]  |  Midpoint = ((x₁+x₂)/2, (y₁+y₂)/2)",
            example: "Q: Pehli 15 visham (Odd) sankhyaon ka yog kya hoga?\nSol: Seedha n² = 15² = 225!"
          }
        ]
      }
    ]
  },

  {
    id: "reasoning",
    name: "Reasoning",
    nameHi: "तर्कशक्ति (Full 20/20 Scoring)",
    icon: "psychology",
    color: "#047857",
    targetNote: "Sabse kam mehnat me 18–20/20 score dene wala subject. Har topic ki bas 1 trick samajh lo.",
    chapters: [
      {
        id: "re_code",
        num: "01",
        title: "Coding-Decoding & Alphabet Position",
        weight: "2–3 Qs",
        level: "Guaranteed Marks",
        topics: [
          {
            id: "re_code_1",
            title: "EJOTY Rule & Opposite Letter Pairs",
            concept: "A=1 se Z=26 tak position yaad hote hi Coding-Decoding aur Letter Series 10 second me banenge. Opposite pairs ka yog hamesha 27 hota hai (A(1) + Z(26) = 27).",
            trick: "EJOTY: E=5, J=10, O=15, T=20, Y=25\nOpposites: A-Z (Azad), B-Y (Boy), C-X (Six), D-W (Dew), E-V (Even), F-U (Fun), G-T (GT Road), H-S (High School), I-R (Indian Rail), J-Q (Jungle Queen), K-P (PK), L-O (Love), M-N (Man)",
            example: "Q: Agar PEN = 35, to HEN = ?\nSol: P(16)+E(5)+N(14) = 35. Isliye H(8)+E(5)+N(14) = 27."
          }
        ]
      },
      {
        id: "re_ser",
        num: "02",
        title: "Number Series, Analogy & Classification",
        weight: "4–5 Qs",
        level: "Highest Weightage",
        topics: [
          {
            id: "re_ser_1",
            title: "Step-by-Step Series Cracking Method",
            concept: "Number series me ghabrao mat — 3 step check karo: (1) Sankhya dheere badh rahi hai? Difference nikalo (aur zaroorat pade to Double Difference). (2) Tezi se badh rahi hai? Multiply (×2±1) ya Square/Cube check karo. (3) Upar-neeche ja rahi hai? Alternate series check karo!",
            trick: "Prime Numbers yaad rakho: 2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31\nCommon Pattern: n²±1, n³±1, n²+n",
            example: "Q: 2, 6, 12, 20, 30, ?\nSol: Gap hai +4, +6, +8, +10, agla +12 → 30 + 12 = 42 (ya 1×2, 2×3, 3×4, 4×5, 5×6, 6×7 = 42)."
          }
        ]
      },
      {
        id: "re_blood",
        num: "03",
        title: "Blood Relation & Direction Distance",
        weight: "2 Qs",
        level: "Easy Scoring",
        topics: [
          {
            id: "re_blood_1",
            title: "Family Tree Method & Pointing Problems",
            concept: "Male ke liye (+) aur Female ke liye (-) lagao. Pati-Patni ke beech (=), Bhai-Behen ke beech (—), aur Mata-Pita ko ek generation upar banao. 'Pointing to a photo' me hamesha 'Mere (My)' shabd se start karo!",
            trick: "Generation Gap: Dada/Nana (+2) → Pita/Mata (+1) → Main/Bhai (0) → Beta/Beti (-1)",
            example: "Q: 'Wah mere pita ki behen ka iklauta beta hai.' Rishta?\nSol: Pita ki behen = Bua → Bua ka beta = Fufera Bhai (Cousin)."
          },
          {
            id: "re_blood_2",
            title: "Direction, Shadow & Pythagoras Distance",
            concept: "Paper par upar North, neeche South, right East, left West. Right turn = 90° Clockwise, Left turn = 90° Anti-clockwise. Subah (Morning) suraj East me hota hai isliye parchhayi (Shadow) West me banti hai; Shaam ko East me.",
            trick: "1 Right + 1 Left = Cancel (Same Direction)\n4 Right ya 4 Left = Same Direction | 2 Right = Opposite Direction",
            example: "Q: Ram 3 km North gaya phir Right mud kar 4 km chala. Shuruat se sidhi doori?\nSol: Pythagoras (3-4-5 triplet) → √(3²+4²) = 5 km North-East."
          }
        ]
      },
      {
        id: "re_syl",
        num: "04",
        title: "Syllogism, Sitting Arrangement & Ranking",
        weight: "3–4 Qs",
        level: "High Weightage",
        topics: [
          {
            id: "re_syl_1",
            title: "Syllogism (कथन और निष्कर्ष — Venn Diagram Rule)",
            concept: "Statement ko 100% sach maano (chahe likha ho 'Sabhi kutte billi hain'). Minimum overlapping Venn diagram banao. Jo conclusion har halat me sahi ho wahi true hoga. Positive statements se negative conclusion kabhi nahi nikalta!",
            trick: "Either-Or ke 3 niyam: (1) Dono galat hon, (2) Subject-Object same hon, (3) Ek Positive aur ek Negative (Some + No ya Some + Some Not).",
            example: "Q: Sabhi A, B hain. Sabhi B, C hain. Nishkarsh: (1) Sabhi A, C hain (✓) (2) Kuch C, A hain (✓) (3) Sabhi C, A hain (✗)."
          },
          {
            id: "re_syl_2",
            title: "Ranking & Sitting Arrangement Tricks",
            concept: "Line me ek hi vyakti ka Left aur Right dono se rank pata ho to Total = Left + Right - 1. Circular table me agar sab center ki taraf dekh rahe hon to Right = Anti-clockwise aur Left = Clockwise hota hai.",
            trick: "Total Students = Left Rank + Right Rank - 1\nRight Rank = Total - Left Rank + 1",
            example: "Q: Ek line me Ravi upar se 12ve aur neeche se 19ve number par hai. Kul log?\nSol: 12 + 19 - 1 = 30 log."
          }
        ]
      },
      {
        id: "re_dice",
        num: "05",
        title: "Dice, Clock, Calendar & Non-Verbal",
        weight: "3–4 Qs",
        level: "Quick Tricks",
        topics: [
          {
            id: "re_dice_1",
            title: "Dice (पासा) & Figure Counting",
            concept: "Standard Dice me opposite faces ka yog 7 hota hai. Do dice me agar 1 number common ho to us common number se dono dice me Clockwise ghum jao — aamne-samne aane wale numbers opposite honge! 2 number common hon to bache hue dono opposite hote hain.",
            trick: "Triangle Counting (1 vertex se n lines): n(n+1)/2 × horizontal parts\nClock Angle = |30H - 5.5M|\nMirror Image: Left ↔ Right badalta hai | Water Image: Top ↔ Bottom badalta hai",
            example: "Q: 3 bajkar 20 minute par ghadi ki dono suiyon ke beech kitne degree ka kon hoga?\nSol: |30(3) - 5.5(20)| = |90 - 110| = 20°!"
          }
        ]
      }
    ]
  }
];
